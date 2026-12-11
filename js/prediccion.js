/* ==========================================================================
   SAT-ITM · prediccion.js
   Logica de las secciones predictivas, sin dibujo:
     1. Carga de datos/modelo y datos/pronostico con respaldo a datos-demo.
     2. Descifrado de la lista protegida con Web Crypto
        (PBKDF2-SHA256 -> AES-256-GCM, formato de CONTRATO_PREDICCION.md).
     3. Evaluacion del simulador (arboles o combinacion lineal) y calibracion.
     4. Semaforo, sensibilidad por variable y verificaciones de coherencia
        del pronostico (abanico y reconciliacion).
   Todo, salvo la carga, son funciones puras probadas en pruebas/pruebas.html.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var P = SAT.prediccion = {};

  /* =====================================================================
     1. Carga con respaldo por archivo
     ===================================================================== */
  function traer(ruta) {
    return fetch(ruta, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + ruta);
      return r.json();
    });
  }
  P.traer = traer;

  /** Intenta cada ruta en orden; devuelve {datos, ruta, demo} o null si ninguna existe. */
  function traerPrimero(rutas) {
    var i = 0;
    function intento() {
      if (i >= rutas.length) return Promise.resolve(null);
      var r = rutas[i++];
      return traer(r).then(function (d) {
        return { datos: d, ruta: r, demo: r.indexOf('datos-demo/') === 0 };
      }, intento);
    }
    return intento();
  }
  P.traerPrimero = traerPrimero;

  var ARCHIVOS_MODELO = ['metricas', 'importancia', 'riesgo_agregado', 'simulador'];

  /** Carga todo lo predictivo. Nunca rechaza: lo que falte queda en null. */
  P.cargar = function () {
    var trabajos = ARCHIVOS_MODELO.map(function (a) {
      return traerPrimero(['datos/modelo/' + a + '.json', 'datos-demo/modelo/' + a + '.json']);
    });
    trabajos.push(traerPrimero(['datos/pronostico/pronosticos.json', 'datos-demo/pronostico/pronosticos.json']));
    return Promise.all(trabajos).then(function (r) {
      var out = { archivos: {} };
      ARCHIVOS_MODELO.forEach(function (a, k) { out.archivos[a] = r[k]; out[a] = r[k] ? r[k].datos : null; });
      out.archivos.pronosticos = r[4];
      out.pronosticos = r[4] ? r[4].datos : null;
      return out;
    });
  };

  /** Ubica la caja cifrada: primero la real, luego la de demostracion. */
  P.cargarCaja = function () {
    return traerPrimero(['datos/modelo/lista.cifrada.json', 'datos-demo/modelo/lista.cifrada.demo.json']);
  };

  /* =====================================================================
     2. Descifrado (Web Crypto)
     ===================================================================== */
  function b64aBytes(b64) {
    var bin = global.atob(String(b64 || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  P.b64aBytes = b64aBytes;

  /** Comprueba que la caja tiene el formato del contrato. Devuelve la lista de problemas. */
  function validarCaja(c) {
    var p = [];
    if (!c || typeof c !== 'object') return ['la caja no es un objeto JSON'];
    if (c.v !== 1) p.push('version de formato no soportada');
    if (String(c.kdf).toUpperCase() !== 'PBKDF2') p.push('derivacion de clave distinta de PBKDF2');
    if (String(c.hash).toUpperCase().replace('-', '') !== 'SHA256') p.push('hash distinto de SHA-256');
    if (!(c.iter >= 100000)) p.push('numero de iteraciones ausente o demasiado bajo');
    try {
      if (b64aBytes(c.salt).length < 16) p.push('sal menor de 16 bytes');
      if (b64aBytes(c.iv).length !== 12) p.push('vector de inicializacion distinto de 12 bytes');
      if (b64aBytes(c.ct).length < 17) p.push('texto cifrado vacio');
    } catch (e) { p.push('base64 invalido'); }
    return p;
  }
  P.validarCaja = validarCaja;

  /**
   * Descifra la caja con la contrasena. Resuelve con el objeto JSON de la
   * lista; rechaza con un Error cuyo `codigo` es 'contrasena' (clave
   * incorrecta o contenido alterado), 'formato' o 'navegador'.
   * El resultado vive solo en memoria: nunca se guarda en ningun almacenamiento.
   */
  function descifrar(caja, contrasena) {
    var sutil = global.crypto && global.crypto.subtle;
    function error(codigo, msg) { var e = new Error(msg); e.codigo = codigo; return e; }
    if (!sutil) return Promise.reject(error('navegador', 'Este navegador no permite el descifrado seguro (Web Crypto). Use una versión reciente de Edge, Chrome, Firefox o Safari, con HTTPS o localhost.'));
    var problemas = validarCaja(caja);
    if (problemas.length) return Promise.reject(error('formato', 'El archivo protegido no tiene el formato esperado: ' + problemas.join('; ') + '.'));
    var cod = new TextEncoder();
    return sutil.importKey('raw', cod.encode(String(contrasena || '')), { name: 'PBKDF2' }, false, ['deriveKey'])
      .then(function (base) {
        return sutil.deriveKey({ name: 'PBKDF2', salt: b64aBytes(caja.salt), iterations: caja.iter, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      })
      .then(function (clave) {
        return sutil.decrypt({ name: 'AES-GCM', iv: b64aBytes(caja.iv) }, clave, b64aBytes(caja.ct));
      })
      .then(function (plano) {
        try { return JSON.parse(new TextDecoder('utf-8').decode(plano)); }
        catch (e) { throw error('formato', 'El contenido descifrado no es JSON válido.'); }
      }, function () {
        // AES-GCM no distingue clave incorrecta de contenido alterado: ambos fallan la etiqueta.
        throw error('contrasena', 'La contraseña no es correcta.');
      });
  }
  P.descifrar = descifrar;

  /** Convierte la lista descifrada (columnar por filas) en objetos. Funcion pura. */
  P.filasLista = function (lista) {
    var cols = lista.columnas || [];
    return (lista.filas || []).map(function (f) {
      var o = {}; cols.forEach(function (c, i) { o[c] = f[i]; }); return o;
    });
  };

  /* =====================================================================
     3. Simulador
     ===================================================================== */
  /** Interpolacion lineal con recorte en los extremos (como numpy.interp). Funcion pura. */
  function interpolar(x, xs, ys) {
    var n = xs ? xs.length : 0;
    if (!n) return x;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    for (var k = 0; k < n - 1; k++) {
      if (x >= xs[k] && x <= xs[k + 1]) {
        var d = xs[k + 1] - xs[k];
        if (d <= 0) return ys[k + 1];
        return ys[k] + (x - xs[k]) / d * (ys[k + 1] - ys[k]);
      }
    }
    return ys[n - 1];
  }
  P.interpolar = interpolar;

  function esFaltante(v) { return v === null || v === undefined || (typeof v === 'number' && isNaN(v)); }

  /** Vector de entrada en el orden de `variables`, con los valores por defecto. */
  function vector(modelo, valores) {
    valores = valores || {};
    return modelo.variables.map(function (v) {
      return Object.prototype.hasOwnProperty.call(valores, v.id) ? valores[v.id] : v.defecto;
    });
  }
  P.vector = vector;

  /**
   * Hoja de un arbol en arreglos paralelos. `variable[i]` es el indice en
   * `variables` (o su id) y -1 en las hojas; si el valor falta va a la
   * izquierda cuando `nan_izq[i]`; si no, `x <= umbral` va a la izquierda.
   * `izq` y `der` son identificadores de `nodo`. Funcion pura.
   */
  function evaluarArbol(arbol, x, indicePorId, estricto) {
    var pos = arbol._pos;
    if (!pos) {
      pos = {};
      (arbol.nodo || arbol.valor.map(function (_, i) { return i; })).forEach(function (id, i) { pos[id] = i; });
      try { Object.defineProperty(arbol, '_pos', { value: pos, enumerable: false }); } catch (e) { /* objeto congelado */ }
    }
    var i = 0, pasos = 0;
    while (true) {
      var vr = arbol.variable[i];
      if (vr === -1 || vr === null || vr === undefined || arbol.izq[i] === -1) return arbol.valor[i];
      var j = typeof vr === 'number' ? vr : indicePorId[vr];
      var xv = x[j];
      var izq = esFaltante(xv) ? !!(arbol.nan_izq && arbol.nan_izq[i]) : (estricto ? +xv < arbol.umbral[i] : +xv <= arbol.umbral[i]);
      var sig = izq ? arbol.izq[i] : arbol.der[i];
      i = pos[sig];
      if (i === undefined || ++pasos > 10000) throw new Error('Árbol mal formado');
    }
  }
  P.evaluarArbol = evaluarArbol;

  /** Puntaje en la escala del enlace (antes de la funcion inversa). Funcion pura. */
  function puntaje(modelo, valores) {
    var x = vector(modelo, valores);
    var porId = {}; modelo.variables.forEach(function (v, i) { porId[v.id] = i; });
    var s = +modelo.base || 0;
    if (modelo.tipo === 'lineal') {
      var co = modelo.coeficientes || {};
      modelo.variables.forEach(function (v, i) {
        var c = co[v.id], xv = x[i];
        if (c === undefined || c === null) return;
        if (typeof c === 'number') { if (!esFaltante(xv)) s += c * (+xv); }
        else if (typeof c === 'object' && !esFaltante(xv)) {
          // Categorica con un coeficiente por categoria (codigo o etiqueta).
          var etq = (v.categorias || [])[xv];
          var k = c[String(xv)] !== undefined ? c[String(xv)] : (etq !== undefined ? c[etq] : undefined);
          if (typeof k === 'number') s += k;
        }
      });
      return s;
    }
    var estricto = modelo.comparador === '<';
    (modelo.arboles || []).forEach(function (a) { s += evaluarArbol(a, x, porId, estricto); });
    return s;
  }
  P.puntaje = puntaje;

  function inversaEnlace(enlace, s) {
    if (enlace === 'logit' || !enlace) return 1 / (1 + Math.exp(-s));
    return Math.min(1, Math.max(0, s));   // identidad
  }

  /** Probabilidad sin calibrar y calibrada. Funcion pura. */
  function probabilidad(modelo, valores) {
    var cruda = inversaEnlace(modelo.enlace, puntaje(modelo, valores));
    var cal = modelo.calibracion || {};
    return (cal.x && cal.x.length) ? interpolar(cruda, cal.x, cal.y) : cruda;
  }
  P.probabilidad = probabilidad;
  P.probabilidadCruda = function (modelo, valores) { return inversaEnlace(modelo.enlace, puntaje(modelo, valores)); };

  /** Semaforo segun los umbrales (probabilidades) del contrato. Funcion pura. */
  function semaforo(p, u) {
    if (p === null || p === undefined || isNaN(p)) return null;
    if (p >= u.rojo) return 'rojo';
    if (p >= u.naranja) return 'naranja';
    if (p >= u.amarillo) return 'amarillo';
    return 'verde';
  }
  P.semaforo = semaforo;

  /** Valor esperado de un caso de prueba (acepta varios nombres de campo). */
  function esperadoDe(c) {
    var k = ['esperado', 'prob', 'probabilidad', 'prob_calibrada', 'p'];
    for (var i = 0; i < k.length; i++) if (typeof c[k[i]] === 'number') return c[k[i]];
    return null;
  }

  /** Compara la evaluacion en JS contra los casos de prueba del productor. */
  P.verificarCasos = function (modelo, tolerancia) {
    tolerancia = tolerancia || 1e-6;
    return (modelo.casos_prueba || []).map(function (c, i) {
      var esp = esperadoDe(c);
      // El productor puede entregar la entrada como diccionario por id (`valores`)
      // o como arreglo en el orden de `modelo.variables` (`entrada`, con null = faltante).
      var entrada = c.valores;
      if (!entrada && Array.isArray(c.entrada)) {
        entrada = {};
        modelo.variables.forEach(function (v, k) { entrada[v.id] = c.entrada[k]; });
      }
      var obt = probabilidad(modelo, entrada || {});
      var err = esp === null ? null : Math.abs(obt - esp);
      return { perfil: c.perfil || c.nombre || ('Caso ' + (i + 1)), esperado: esp, obtenido: obt, error: err,
        ok: err !== null && err < tolerancia };
    });
  };

  /** Valores que recorre la sensibilidad de una variable. */
  function rejillaVariable(v) {
    if (v.tipo === 'binaria') return [0, 1];
    if (v.tipo === 'categorica') return (v.categorias || []).map(function (_, i) { return i; });
    var lo = +v.min, hi = +v.max, paso = +v.paso || (hi - lo) / 20;
    var n = Math.min(60, Math.max(2, Math.round((hi - lo) / paso)));
    var out = [];
    for (var k = 0; k <= n; k++) out.push(Math.round((lo + (hi - lo) * k / n) * 1e6) / 1e6);
    return out;
  }
  P.rejillaVariable = rejillaVariable;

  /**
   * Cuanto cambia la probabilidad al mover cada variable editable en todo su
   * rango, con las demas fijas en el perfil actual. Funcion pura.
   */
  P.sensibilidad = function (modelo, valores) {
    var base = probabilidad(modelo, valores);
    return modelo.variables.filter(function (v) { return v.editable !== false; }).map(function (v) {
      var mn = Infinity, mx = -Infinity, vMin = null, vMax = null;
      rejillaVariable(v).forEach(function (x) {
        var c = {}; Object.keys(valores || {}).forEach(function (k) { c[k] = valores[k]; });
        c[v.id] = x;
        var p = probabilidad(modelo, c);
        if (p < mn) { mn = p; vMin = x; }
        if (p > mx) { mx = p; vMax = x; }
      });
      return { id: v.id, etiqueta: v.etiqueta, min: mn, max: mx, rango: mx - mn,
        valorMin: vMin, valorMax: vMax, actual: base };
    }).sort(function (a, b) { return b.rango - a.rango; });
  };

  /* =====================================================================
     4. Pronostico: coherencia del abanico y reconciliacion
     ===================================================================== */
  /**
   * Problemas del abanico de una serie (lista vacia si es coherente):
   * longitudes iguales al horizonte, li95 <= li80 <= media <= ls80 <= ls95,
   * ausentes no negativos y tasa entre 0 y 100. Funcion pura.
   */
  P.verificarAbanico = function (serie, nHorizonte) {
    var out = [], tol = 1e-9;
    ['ausentes', 'tasa'].forEach(function (q) {
      var b = serie.pronostico && serie.pronostico[q];
      if (!b) { out.push(q + ': sin pronostico'); return; }
      var k = ['media', 'li80', 'ls80', 'li95', 'ls95'];
      for (var j = 0; j < k.length; j++) {
        if (!b[k[j]] || b[k[j]].length !== nHorizonte) { out.push(q + ': ' + k[j] + ' con longitud distinta del horizonte'); return; }
      }
      for (var h = 0; h < nHorizonte; h++) {
        var s = [b.li95[h], b.li80[h], b.media[h], b.ls80[h], b.ls95[h]];
        for (var i = 0; i < 4; i++) {
          if (!(s[i] <= s[i + 1] + tol)) { out.push(q + ' h=' + (h + 1) + ': intervalos no anidados'); break; }
        }
        if (b.li95[h] < -tol) out.push(q + ' h=' + (h + 1) + ': limite inferior negativo');
        if (q === 'tasa' && b.ls95[h] > 100 + tol) out.push('tasa h=' + (h + 1) + ': limite superior mayor que 100 %');
      }
    });
    return out;
  };

  /** Facultad (indice) a la que pertenece una serie de programa. */
  function facultadDeSerie(s, meta) {
    if (typeof s.facultad === 'number') return s.facultad;
    // El productor puede declarar el padre en la jerarquia (indice de facultad).
    if (s.padre !== undefined && s.padre !== null && s.padre !== 'ITM' && !isNaN(+s.padre)) return +s.padre;
    var id = String(s.id);
    var m = /^otros[:_](\d+)$/.exec(id);
    if (m) return +m[1];
    var p = meta && meta.programas && meta.programas[+id];
    if (!p) return null;
    if (typeof p.facultad_idx === 'number') return p.facultad_idx;
    for (var i = 0; i < meta.facultades.length; i++) if (meta.facultades[i].id === p.facultad) return i;
    return null;
  }
  P.facultadDeSerie = facultadDeSerie;

  /**
   * Comprueba que las medias de los programas suman la facultad y las de las
   * facultades el institucional. Tolerancia absoluta por redondeo. Funcion pura.
   */
  P.verificarReconciliacion = function (pron, meta, tolerancia) {
    tolerancia = tolerancia === undefined ? 0.5 : tolerancia;
    var out = [], S = pron.series || [];
    var inst = S.filter(function (s) { return s.nivel === 'institucional'; })[0];
    var facs = S.filter(function (s) { return s.nivel === 'facultad'; });
    var progs = S.filter(function (s) { return s.nivel === 'programa'; });
    var nH = (pron.horizonte || []).length;
    for (var h = 0; h < nH; h++) {
      if (inst && facs.length) {
        var sf = facs.reduce(function (a, s) { return a + s.pronostico.ausentes.media[h]; }, 0);
        var d = Math.abs(sf - inst.pronostico.ausentes.media[h]);
        if (d > tolerancia) out.push('h=' + (h + 1) + ': facultades suman ' + sf.toFixed(2) + ' y el institucional es ' + inst.pronostico.ausentes.media[h]);
      }
      facs.forEach(function (f) {
        var idF = +f.id;
        var hijos = progs.filter(function (p) { return facultadDeSerie(p, meta) === idF; });
        if (!hijos.length) return;
        var sp = hijos.reduce(function (a, s) { return a + s.pronostico.ausentes.media[h]; }, 0);
        if (Math.abs(sp - f.pronostico.ausentes.media[h]) > tolerancia) {
          out.push('h=' + (h + 1) + ': programas de ' + f.etiqueta + ' suman ' + sp.toFixed(2) + ' frente a ' + f.pronostico.ausentes.media[h]);
        }
      });
    }
    return out;
  };

  /* =====================================================================
     4-bis. Metricas sin las salidas por bajo rendimiento o perdida del derecho
     ===================================================================== */
  /**
   * Normaliza `metricas.sin_exclusion_academica` a {n, prevalencia, porId}.
   * Acepta una lista de metricas como `metricas.metricas`, un objeto con esa
   * lista en `metricas`, o un objeto plano con `recall_20`, `recall_20_ic95`...
   * Devuelve null si el bloque no existe: la interfaz muestra «pendiente» y
   * nunca un numero inventado. Funcion pura.
   */
  P.metricasSinExclusion = function (m) {
    var b = m && m.sin_exclusion_academica;
    if (!b) return null;
    var lista = Array.isArray(b) ? b : (Array.isArray(b.metricas) ? b.metricas : null);
    var porId = {};
    if (lista) {
      lista.forEach(function (x) { if (x && x.id && typeof x.valor === 'number') porId[x.id] = { valor: x.valor, ic95: x.ic95 || null }; });
    } else {
      ['recall_20', 'auc_roc', 'auc_pr', 'brier'].forEach(function (k) {
        if (typeof b[k] === 'number') porId[k] = { valor: b[k], ic95: b[k + '_ic95'] || b['ic95_' + k] || null };
      });
    }
    if (!Object.keys(porId).length) return null;
    return { n: typeof b.n === 'number' ? b.n : null, prevalencia: typeof b.prevalencia === 'number' ? b.prevalencia : null, porId: porId };
  };

  /**
   * Intervalo del 95 % para los ausentes esperados (suma de probabilidades).
   * Si el productor publica un intervalo (`total.ic95` o
   * `total.ausentes_esperados_ic95`) y no hay filtros, se usa ese. Si no, se
   * aproxima con la normal y la varianza de una Poisson-binomial acotada por
   * celdas: sum n·p·(1-p) con p la probabilidad media de la celda. Esa cota es
   * mayor o igual que la varianza exacta (desigualdad de Jensen), asi que el
   * intervalo es conservador. Solo recoge el azar dado el modelo; no el error
   * del modelo. Funcion pura.
   */
  P.icAusentesEsperados = function (ra, filas, sinFiltros) {
    var t = ra && ra.total;
    var icJson = t && (t.ic95 || t.ausentes_esperados_ic95);
    if (sinFiltros && t && typeof t.ausentes_esperados === 'number' && icJson && icJson.length === 2) {
      return { media: t.ausentes_esperados, li: icJson[0], ls: icJson[1], metodo: 'publicado' };
    }
    var media = 0, varianza = 0;
    (filas || []).forEach(function (o) {
      media += o.ausentes_esperados;
      varianza += o.n * o.prob_media * (1 - o.prob_media);
    });
    if (sinFiltros && t && typeof t.ausentes_esperados === 'number') media = t.ausentes_esperados;
    var me = 1.959964 * Math.sqrt(Math.max(varianza, 0));
    return { media: media, li: Math.max(0, media - me), ls: media + me, metodo: 'aproximado' };
  };

  /**
   * Compara dos estimaciones independientes de los ausentes de un semestre:
   * el modelo individual {media, li, ls} y el pronostico de series {media,
   * li80, ls80, li95, ls95}. Funcion pura.
   */
  P.compararEstimaciones = function (modelo, serie) {
    if (!modelo || !serie) return null;
    var dentro80 = modelo.media >= serie.li80 && modelo.media <= serie.ls80;
    var dentro95 = modelo.media >= serie.li95 && modelo.media <= serie.ls95;
    var solapan = modelo.li <= serie.ls95 && modelo.ls >= serie.li95;
    return { diferencia: serie.media - modelo.media, relativa: (serie.media - modelo.media) / serie.media,
      dentro80: dentro80, dentro95: dentro95, solapan: solapan };
  };

  /* =====================================================================
     5. Riesgo agregado
     ===================================================================== */
  /**
   * Filas del riesgo agregado que pasan los filtros de poblacion (facultad,
   * programa, modalidad y nivel), como objetos. Funcion pura.
   */
  P.filtrarRiesgo = function (ra, f) {
    var cols = ra.columnas || [], n = (ra[cols[0]] || []).length, out = [];
    for (var i = 0; i < n; i++) {
      var o = {}; cols.forEach(function (c) { o[c] = ra[c][i]; });
      if (f) {
        if (f.programasActivos && o.programa >= 0 && o.programa < f.programasActivos.length && !f.programasActivos[o.programa]) continue;
        if (f.facultadesActivas && o.facultad >= 0 && o.facultad < f.facultadesActivas.length && !f.facultadesActivas[o.facultad]) continue;
        if (f.modalidadFiltrada && f.modalidadesActivas && !f.modalidadesActivas[o.modalidad]) continue;
        if (f.nivelFiltrado && f.nivelesActivos && !f.nivelesActivos[o.nivel]) continue;
      }
      out.push(o);
    }
    return out;
  };

  /** Suma conteos por una clave (o total si no hay clave). Funcion pura. */
  P.agregarRiesgo = function (filas, clave) {
    var grupos = {}, orden = [];
    filas.forEach(function (o) {
      var k = clave ? o[clave] : 'total';
      if (!grupos[k]) { grupos[k] = { clave: k, n: 0, rojo: 0, naranja: 0, amarillo: 0, verde: 0, esperados: 0, sumaP: 0 }; orden.push(k); }
      var g = grupos[k];
      g.n += o.n; g.rojo += o.n_rojo; g.naranja += o.n_naranja; g.amarillo += o.n_amarillo; g.verde += o.n_verde;
      g.esperados += o.ausentes_esperados; g.sumaP += o.prob_media * o.n;
    });
    return orden.map(function (k) { var g = grupos[k]; g.probMedia = g.n ? g.sumaP / g.n : null; return g; });
  };

})(window);
