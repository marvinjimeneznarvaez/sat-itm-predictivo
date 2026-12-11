/* ==========================================================================
   SAT-ITM · filtros.js
   Barra de filtros compacta construida a partir de meta.json y socio.json.
   - Las funciones puras (estado inicial, derivados, fenomeno de una
     metodologia, resumen) se conservan sin cambios y se prueban en
     pruebas/pruebas.html.
   - La interfaz: controles segmentados para fenomeno y metodologia (siempre
     activos) y chips con menus desplegables para semestres, alcance,
     modalidad, nivel, dimensiones socioeconomicas y tratamientos. Todo se
     aplica al instante. Las explicaciones largas van en iconos (i).
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var F = SAT.filtros = {};

  var est = null, alCambiar = null, contenedorActual = null, modoActual = 'completo';

  /* Creador de elementos. Se define aqui para que las pruebas no dependan de ui.js. */
  function el(tag, attrs, hijos) {
    if (SAT.ui && SAT.ui.el) return SAT.ui.el(tag, attrs, hijos);
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'texto') n.textContent = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k === 'clase') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (hijos || []).forEach(function (h) { if (h) n.appendChild(h); });
    return n;
  }
  F.el = el;

  /* =====================================================================
     Deslizador de dos extremos (semestres)
     ===================================================================== */
  function deslizadorDoble(periodos, p0, p1, onCambio) {
    var max = periodos.length - 1;
    var cont = el('div', { clase: 'rango' });
    var pista = el('div', { clase: 'rango__pista' });
    var activo = el('div', { clase: 'rango__activo' });
    var a = el('input', { type: 'range', min: '0', max: String(max), value: String(p0),
      'aria-label': 'Semestre inicial de la ventana' });
    var b = el('input', { type: 'range', min: '0', max: String(max), value: String(p1),
      'aria-label': 'Semestre final de la ventana' });
    [pista, activo, a, b].forEach(function (x) { cont.appendChild(x); });
    var tIni = el('span'), tFin = el('span');
    var txt = el('div', { clase: 'rango__texto' }, [tIni, tFin]);
    function pinta() {
      var v0 = Math.min(+a.value, +b.value), v1 = Math.max(+a.value, +b.value);
      activo.style.left = (100 * v0 / Math.max(max, 1)) + '%';
      activo.style.width = (100 * (v1 - v0) / Math.max(max, 1)) + '%';
      tIni.textContent = periodos[v0]; tFin.textContent = periodos[v1];
      a.setAttribute('aria-valuetext', periodos[v0]);
      b.setAttribute('aria-valuetext', periodos[v1]);
      return [v0, v1];
    }
    function manejar() { var r = pinta(); onCambio(r[0], r[1]); }
    a.addEventListener('input', manejar);
    b.addEventListener('input', manejar);
    pinta();
    return { nodo: el('div', {}, [cont, txt]), a: a, b: b, pinta: pinta };
  }
  F.deslizadorDoble = deslizadorDoble;

  /* =====================================================================
     Estado derivado (funciones puras, sin cambios de logica)
     ===================================================================== */
  function recalcularDerivados(e) {
    var meta = e.meta, f = e.filtros;
    var progOk = new Uint8Array(meta.programas.length);
    var facOk = new Uint8Array(meta.facultades.length);
    var n = f.nivelAgregacion;

    meta.programas.forEach(function (p, i) {
      var ok = true;
      if (n === 'una_facultad' || n === 'por_programa_facultad') ok = p.facultad === f.facultadSel;
      else if (n === 'un_programa') ok = p.id === f.programaSel;
      progOk[i] = ok ? 1 : 0;
    });
    meta.facultades.forEach(function (fa, i) {
      if (n === 'una_facultad' || n === 'por_programa_facultad') facOk[i] = fa.id === f.facultadSel ? 1 : 0;
      else if (n === 'un_programa') {
        var pr = meta.programas.filter(function (p) { return p.id === f.programaSel; })[0];
        facOk[i] = (pr && pr.facultad === fa.id) ? 1 : 0;
      } else facOk[i] = 1;
    });

    var modOk = new Uint8Array(meta.modalidades.length);
    meta.modalidades.forEach(function (m, i) {
      modOk[i] = (f.modalidades.length === 0 || f.modalidades.indexOf(i) >= 0) ? 1 : 0;
    });
    var nivOk = new Uint8Array(meta.niveles.length);
    for (var k = 0; k < meta.niveles.length; k++) {
      nivOk[k] = (f.niveles.length === 0 || f.niveles.indexOf(k) >= 0) ? 1 : 0;
    }

    f.programasActivos = progOk;
    f.facultadesActivas = facOk;
    f.modalidadesActivas = modOk;
    f.nivelesActivos = nivOk;
    f.modalidadFiltrada = f.modalidades.length > 0 && f.modalidades.length < meta.modalidades.length;
    f.nivelFiltrado = f.niveles.length > 0 && f.niveles.length < meta.niveles.length;
    // El nivel de agregacion restringe la poblacion cuando se fija una facultad
    // o un programa concreto. Comparar facultades o programas no restringe nada.
    f.programaFiltrado = (n === 'una_facultad' || n === 'por_programa_facultad' || n === 'un_programa');
    // Con cualquiera de estos filtros activos, las celdas suprimidas no se pueden
    // atribuir a la categoria elegida y quedan fuera del calculo.
    f.dimensionFiltrada = f.programaFiltrado || f.modalidadFiltrada || f.nivelFiltrado;
    return f;
  }
  F.recalcularDerivados = recalcularDerivados;

  function filtrosIniciales(meta) {
    var trat = {};
    meta.tratamientos.forEach(function (t) { trat[t.id] = t.defecto || (t.opciones || [])[0]; });
    var nPer = meta.periodos.length;
    // Se excluye de la ventana inicial un eventual periodo "(sin dato)".
    var ultimo = nPer - 1;
    while (ultimo > 0 && String(meta.periodos[ultimo]).indexOf('sin dato') >= 0) ultimo--;
    var clas = SAT.clasificaMetodologias(meta);
    return {
      fenomeno: 'ausentismo',
      metodologia: clas.desercion[0] || (meta.metodologias[0] || {}).id,
      p0: Math.max(0, ultimo - 11), p1: ultimo,
      nivelAgregacion: 'institucional',
      facultadSel: (meta.facultades[0] || {}).id || null,
      programaSel: (meta.programas[0] || {}).id || null,
      modalidades: [], niveles: [], socioValores: {}, tratamientos: trat
    };
  }
  F.filtrosIniciales = filtrosIniciales;

  /** Indice del nivel 1 dentro de meta.niveles, sea cual sea su posicion. */
  function indiceNivel1(meta) {
    var i = meta.niveles.indexOf(1);
    return i >= 0 ? i : null;
  }
  F.indiceNivel1 = indiceNivel1;

  /**
   * Fenomeno que corresponde a una metodologia. El selector de metodologia manda
   * y el de fenomeno la sigue. Si el usuario estaba en «Permanencia» y elige la
   * metodologia del ausentismo, se respeta Permanencia: es su complemento y lee
   * la misma particion. Funcion pura.
   */
  function fenomenoDe(meta, idMetodologia, fenomenoActual) {
    var m = SAT.metodologiaPorId(meta, idMetodologia) || {};
    var mideAusencia = (m.estados_evento || []).indexOf('AUSENTE') >= 0;
    if (mideAusencia) {
      return fenomenoActual === 'permanencia' ? 'permanencia' : 'ausentismo';
    }
    return 'desercion';
  }
  F.fenomenoDe = fenomenoDe;

  function nombreCorto(id, m) {
    if (id === 'itm') return 'ITM';
    if (id === 'itm_desercion_anual') return 'Tabla ITM';
    if (id === 'spadies') return 'MEN / SPADIES';
    return (m && m.nombre) || id;
  }
  F.nombreCorto = nombreCorto;

  function metodologiaActual(meta, id) { return SAT.metodologiaPorId(meta, id); }
  F.metodologiaActual = metodologiaActual;

  /** Texto legible de los filtros activos. Funcion pura. */
  function textoResumen(meta, f) {
    var p = [];
    p.push('<b>' + (SAT.FENOMENOS[f.fenomeno] || {}).etiqueta + '</b>');
    var idMet = SAT.particionPara(meta, f.fenomeno, f.metodologia);
    var t = SAT.TEXTOS_METODOLOGIA[idMet] || {};
    var m = SAT.metodologiaPorId(meta, idMet) || {};
    p.push('metodologia <b>' + (t.titulo || m.nombre || idMet) + '</b>');
    p.push('semestres <b>' + meta.periodos[f.p0] + '</b> a <b>' + meta.periodos[f.p1] + '</b>');
    var n = f.nivelAgregacion;
    if (n === 'institucional') p.push('nivel <b>institucional</b>');
    else if (n === 'por_facultad') p.push('<b>comparando facultades</b>');
    else if (n === 'por_programa') p.push('<b>comparando programas</b>');
    else if (n === 'una_facultad' || n === 'por_programa_facultad') {
      var fa = meta.facultades.filter(function (x) { return x.id === f.facultadSel; })[0];
      p.push('facultad <b>' + (fa ? fa.nombre : f.facultadSel) + '</b>');
    } else if (n === 'un_programa') {
      var pr = meta.programas.filter(function (x) { return x.id === f.programaSel; })[0];
      p.push('programa <b>' + (pr ? pr.nombre : f.programaSel) + '</b>');
    }
    p.push(f.modalidades.length
      ? 'modalidad <b>' + f.modalidades.map(function (i) { return meta.modalidades[i]; }).join(', ') + '</b>'
      : 'todas las modalidades');
    p.push(f.niveles.length
      ? 'nivel <b>' + f.niveles.slice().sort(function (a, b) { return a - b; })
          .map(function (i) { return meta.etiquetasNivelCorta[i]; }).join(', ') + '</b>'
      : 'todos los niveles');
    var tr = meta.tratamientos.filter(function (x) { return f.tratamientos[x.id] !== x.defecto; });
    p.push(tr.length
      ? 'tratamientos cambiados: <b>' + tr.map(function (x) { return SAT.etiquetaTratamiento ? SAT.etiquetaTratamiento(x) : x.etiqueta; }).join(', ') + '</b>'
      : 'tratamientos por defecto');
    return p.join(' · ') + '.';
  }
  F.textoResumen = textoResumen;

  function pintarResumen() {
    var n = document.getElementById('resumen-filtros');
    if (n && est) n.innerHTML = textoResumen(est.meta, est.filtros);
  }
  F.pintarResumen = pintarResumen;

  var ETIQUETAS_OPCION = {
    excluir: 'Excluir', incluir: 'Incluir',
    incluir_denominador: 'Solo en el denominador', incluir_ambos: 'Contarlos como evento',
    riesgo_competitivo: 'Evento aparte', contar_desertor: 'Contarlos como evento',
    permanece: 'Permanece'
  };
  F.ETIQUETAS_OPCION = ETIQUETAS_OPCION;

  function casillas(opciones, seleccion, onCambio) {
    var cont = el('div', { clase: 'casillas', role: 'group' });
    opciones.forEach(function (o) {
      var inp = el('input', { type: 'checkbox', value: String(o.id) });
      inp.checked = seleccion.indexOf(o.id) >= 0;
      inp.addEventListener('change', function () {
        var k = seleccion.indexOf(o.id);
        if (inp.checked && k < 0) seleccion.push(o.id);
        if (!inp.checked && k >= 0) seleccion.splice(k, 1);
        onCambio(seleccion);
      });
      cont.appendChild(el('label', { clase: 'casilla' }, [inp, el('span', { texto: o.etiqueta })]));
    });
    return cont;
  }
  F.casillas = casillas;

  /* =====================================================================
     Construccion de la barra
     ===================================================================== */
  var NIVELES_AGREGACION = [
    ['institucional', 'Institucional (todo el ITM)'],
    ['por_facultad', 'Comparar facultades'],
    ['una_facultad', 'Una facultad'],
    ['por_programa', 'Comparar programas'],
    ['por_programa_facultad', 'Programas de una facultad'],
    ['un_programa', 'Un programa']
  ];

  function etiquetaAlcance(meta, f) {
    var n = f.nivelAgregacion;
    if (n === 'una_facultad' || n === 'por_programa_facultad') {
      var fa = meta.facultades.filter(function (x) { return x.id === f.facultadSel; })[0];
      return (n === 'por_programa_facultad' ? 'Programas de ' : '') + (fa ? fa.nombre : '—');
    }
    if (n === 'un_programa') {
      var pr = meta.programas.filter(function (x) { return x.id === f.programaSel; })[0];
      return pr ? pr.nombre : '—';
    }
    var o = NIVELES_AGREGACION.filter(function (x) { return x[0] === n; })[0];
    return o ? o[1].replace(' (todo el ITM)', '') : n;
  }

  function etiquetaNiveles(meta, f) {
    if (!f.niveles.length) return 'Todos';
    var l = f.niveles.slice().sort(function (a, b) { return a - b; })
      .map(function (i) { return meta.etiquetasNivelCorta[i]; });
    return l.length > 4 ? l.length + ' niveles' : l.join(', ');
  }

  /**
   * Construye la barra.
   * @param {Object} estado  estado de la aplicacion (meta, filtros, socio)
   * @param {HTMLElement} contenedor
   * @param {Function} callback  se llama tras cada cambio
   * @param {string} modo  'completo' (Explorar) o 'riesgo' (solo poblacion)
   */
  function construir(estado, contenedor, callback, modo) {
    est = estado; alCambiar = callback; contenedorActual = contenedor;
    modoActual = modo || modoActual || 'completo';
    var UI = SAT.ui;
    var meta = est.meta, f = est.filtros;
    var completo = modoActual === 'completo';
    contenedor.innerHTML = '';
    function emitir() { recalcularDerivados(est); alCambiar(); }
    function rehacer(claveFoco) {
      construir(est, contenedor, alCambiar, modoActual);
      if (claveFoco) {
        var c = contenedor.querySelector('[data-clave="' + claveFoco + '"]');
        if (c) c.focus();
      }
    }
    var sucio = false;
    function marcar() { sucio = true; emitir(); }
    // Al cerrar un menu con cambios se reconstruye la barra para actualizar las etiquetas,
    // salvo que el usuario ya haya abierto otro menu (se hara al cerrar ese).
    function alCerrar(clave) {
      return function () {
        if (!sucio || !contenedor.isConnected || (UI.hayFlotanteAbierto && UI.hayFlotanteAbierto())) return;
        sucio = false; rehacer(clave);
      };
    }

    var fila = el('div', { clase: 'barra-filtros__interior' });
    contenedor.appendChild(fila);

    if (completo) {
      /* --- Fenomeno ------------------------------------------------------- */
      fila.appendChild(UI.segmentado([
        { id: 'ausentismo', etiqueta: 'Ausentismo', titulo: 'No vuelve a matricularse el semestre siguiente' },
        { id: 'desercion', etiqueta: 'Deserción', titulo: 'Abandono confirmado' },
        { id: 'permanencia', etiqueta: 'Permanencia', titulo: 'Complemento del ausentismo' }
      ], f.fenomeno, function (v) { f.fenomeno = v; rehacer(); emitir(); }, 'Fenómeno'));

      /* --- Metodologia: siempre activa, las dos visibles -------------------- */
      var clas = SAT.clasificaMetodologias(meta);
      var opcionesMet = clas.ausentismo.concat(clas.desercion);
      var idActivo = SAT.particionPara(meta, f.fenomeno, f.metodologia);
      var tAct = SAT.TEXTOS_METODOLOGIA[idActivo] || {};
      var mAct = SAT.metodologiaPorId(meta, idActivo) || {};
      var grupoMet = el('div', { clase: 'barra-filtros__grupo' }, [
        el('span', { clase: 'barra-filtros__etiqueta', texto: 'Metodología' }),
        UI.segmentado(opcionesMet.map(function (id) {
          var t = SAT.TEXTOS_METODOLOGIA[id] || {};
          var m = SAT.metodologiaPorId(meta, id) || {};
          return { id: id, etiqueta: nombreCorto(id, m), titulo: t.titulo || m.nombre };
        }), idActivo, function (v) {
          f.fenomeno = fenomenoDe(meta, v, f.fenomeno);
          f.metodologia = v;
          rehacer(); emitir();
        }, 'Metodología de cálculo', opcionesMet.length < 2),
        UI.info('<b>' + UI.esc(tAct.titulo || mAct.nombre || idActivo) + '.</b> ' + UI.esc(tAct.corto || mAct.descripcion || '') +
          (tAct.porque ? '<br><br>' + UI.esc(tAct.porque) : '') +
          (mAct.cobertura ? '<br><br>Cobertura en los datos: ' + UI.esc(mAct.cobertura) + '.' : '') +
          '<br><br>El ausentismo cuenta un semestre sin matrícula y SPADIES exige dos consecutivos: por eso SPADIES siempre da una cifra menor.')
      ]);
      fila.appendChild(grupoMet);
      fila.appendChild(el('span', { clase: 'barra-filtros__divisor', 'aria-hidden': 'true' }));

      /* --- Semestres ------------------------------------------------------ */
      fila.appendChild(UI.desplegable({
        id: 'semestres', clave: 'Semestres', valor: meta.periodos[f.p0] + ' – ' + meta.periodos[f.p1],
        etiquetaAria: 'Ventana de semestres',
        activo: f.p0 !== filtrosIniciales(meta).p0 || f.p1 !== filtrosIniciales(meta).p1,
        alCerrar: alCerrar('semestres'),
        construir: function (panel) {
          panel.appendChild(el('h3', { texto: 'Ventana de semestres' }));
          var desl = deslizadorDoble(meta.periodos, f.p0, f.p1, UI.debounce(function (v0, v1) {
            f.p0 = v0; f.p1 = v1; marcar();
          }, 120));
          panel.appendChild(desl.nodo);
          panel.appendChild(el('p', { clase: 'campo__ayuda', style: 'margin-top:12px',
            texto: 'Arrastre los extremos o use las flechas del teclado.' }));
        }
      }));
    }

    /* --- Alcance (agregacion, facultad, programa) --------------------------- */
    fila.appendChild(UI.desplegable({
      id: 'alcance', clave: 'Alcance', valor: etiquetaAlcance(meta, f), etiquetaAria: 'Alcance: facultad o programa',
      activo: f.nivelAgregacion !== 'institucional', ancho: true, alCerrar: alCerrar('alcance'),
      construir: function (panel) {
        var selAgr = el('select', { id: 'sel-agregacion' });
        NIVELES_AGREGACION.forEach(function (o) { selAgr.appendChild(el('option', { value: o[0], texto: o[1] })); });
        selAgr.value = f.nivelAgregacion;
        var selFac = el('select', { id: 'sel-facultad' });
        meta.facultades.forEach(function (fa) { selFac.appendChild(el('option', { value: fa.id, texto: fa.nombre })); });
        selFac.value = f.facultadSel || '';
        var selProg = el('select', { id: 'sel-programa' });
        function llenarProgramas() {
          selProg.innerHTML = '';
          var lista = meta.programas.filter(function (p) { return String(p.id).indexOf('__suprimido__') < 0; });
          if (f.nivelAgregacion === 'un_programa' && selFac.value) {
            var deFac = lista.filter(function (p) { return p.facultad === selFac.value; });
            if (deFac.length) lista = deFac;
          }
          lista.sort(function (a, b) { return String(a.nombre).localeCompare(String(b.nombre), 'es'); });
          lista.forEach(function (p) { selProg.appendChild(el('option', { value: p.id, texto: p.nombre })); });
          if (lista.length && lista.map(function (p) { return p.id; }).indexOf(f.programaSel) < 0) f.programaSel = lista[0].id;
          selProg.value = f.programaSel;
        }
        function sincronizar() {
          var n = f.nivelAgregacion;
          selFac.disabled = !(n === 'una_facultad' || n === 'por_programa_facultad' || n === 'un_programa');
          selProg.disabled = n !== 'un_programa';
          llenarProgramas();
        }
        selAgr.addEventListener('change', function () { f.nivelAgregacion = selAgr.value; sincronizar(); marcar(); });
        selFac.addEventListener('change', function () { f.facultadSel = selFac.value; llenarProgramas(); marcar(); });
        selProg.addEventListener('change', function () { f.programaSel = selProg.value; marcar(); });
        panel.appendChild(campo('Nivel de agregación', selAgr, 'sel-agregacion'));
        panel.appendChild(campo('Facultad', selFac, 'sel-facultad', 'Se habilita cuando el nivel de agregación la necesita.'));
        panel.appendChild(campo('Programa académico', selProg, 'sel-programa', 'Se limita a los programas de la facultad elegida.'));
        sincronizar();
      }
    }));

    /* --- Modalidad --------------------------------------------------------- */
    fila.appendChild(UI.desplegable({
      id: 'modalidad', clave: 'Modalidad',
      valor: f.modalidades.length ? (f.modalidades.length === 1 ? meta.modalidades[f.modalidades[0]] : f.modalidades.length + ' seleccionadas') : 'Todas',
      activo: f.modalidades.length > 0, ancho: true, alCerrar: alCerrar('modalidad'),
      construir: function (panel) {
        panel.appendChild(el('h3', { texto: 'Modalidad del programa' }));
        panel.appendChild(casillas(meta.modalidades.map(function (m, i) { return { id: i, etiqueta: m }; }),
          f.modalidades, function (l) { f.modalidades = l; marcar(); }));
        panel.appendChild(el('p', { clase: 'campo__ayuda', style: 'margin-top:8px', texto: 'Sin ninguna marcada se incluyen todas.' }));
      }
    }));

    /* --- Nivel del estudiante ---------------------------------------------- */
    var i1 = indiceNivel1(meta);
    fila.appendChild(UI.desplegable({
      id: 'nivel', clave: 'Nivel', valor: etiquetaNiveles(meta, f), activo: f.niveles.length > 0,
      alCerrar: alCerrar('nivel'),
      construir: function (panel) {
        panel.appendChild(el('h3', { texto: 'Nivel del estudiante' }));
        var rej = el('div', { clase: 'rejilla-niveles', role: 'group', 'aria-label': 'Nivel del estudiante' });
        meta.niveles.forEach(function (nv, i) {
          var b = el('button', { type: 'button', texto: meta.etiquetasNivelCorta[i],
            'aria-pressed': String(f.niveles.indexOf(i) >= 0), 'aria-label': meta.etiquetasNivel[i] });
          b.addEventListener('click', function () {
            var k = f.niveles.indexOf(i);
            if (k >= 0) f.niveles.splice(k, 1); else f.niveles.push(i);
            b.setAttribute('aria-pressed', String(f.niveles.indexOf(i) >= 0));
            marcar();
          });
          rej.appendChild(b);
        });
        panel.appendChild(rej);
        panel.appendChild(el('p', { clase: 'campo__ayuda', style: 'margin-top:8px',
          texto: 'Semestre dentro del plan de estudios. Sin ninguno marcado se incluyen todos.' }));
      }
    }));

    /* --- Atajo del nivel 1 ------------------------------------------------- */
    if (i1 !== null) {
      var soloN1 = f.niveles.length === 1 && f.niveles[0] === i1;
      var atajo = el('button', { type: 'button', clase: 'chip', 'aria-pressed': String(soloN1),
        title: 'Es donde se concentra el ausentismo. Un clic lo aísla en toda la aplicación.' },
        [el('span', { clase: 'chip__valor', texto: 'Solo nivel 1' })]);
      atajo.addEventListener('click', function () {
        f.niveles = soloN1 ? [] : [i1]; rehacer(); emitir();
      });
      fila.appendChild(atajo);
    }

    if (completo) {
      /* --- Dimensiones socioeconomicas ------------------------------------- */
      var dims = (est.socio && est.socio.dimensiones) || {};
      var claves = Object.keys(dims);
      var nSel = claves.filter(function (k) { return (f.socioValores[k] || []).length; }).length;
      if (claves.length) {
        fila.appendChild(UI.desplegable({
          id: 'socio', clave: 'Socioeconómicas', valor: nSel ? nSel + ' con selección' : 'Todas',
          activo: nSel > 0, ancho: true, alCerrar: alCerrar('socio'),
          construir: function (panel) {
            panel.appendChild(el('h3', {}, [document.createTextNode('Dimensiones socioeconómicas '),
              UI.info('Eligen qué valores se muestran en Bivariado y Tablas. No restringen la tabla de hechos: los cubos socioeconómicos tienen grano (periodo, facultad, valor, estado).')]));
            claves.forEach(function (k) {
              var d = dims[k];
              if (!f.socioValores[k]) f.socioValores[k] = [];
              var det = el('details', { clase: 'popover__seccion' }, [
                el('summary', { texto: d.etiqueta + (f.socioValores[k].length ? ' (' + f.socioValores[k].length + ')' : ''),
                  style: 'cursor:pointer;font-weight:500;font-size:13px' }),
                casillas(d.valores.map(function (v, i) { return { id: i, etiqueta: v }; }),
                  f.socioValores[k], function (l) { f.socioValores[k] = l; marcar(); })
              ]);
              panel.appendChild(det);
            });
          }
        }));
      }

      /* --- Tratamiento de casos -------------------------------------------- */
      if (meta.tratamientos.length) {
        var cambiados = meta.tratamientos.filter(function (t) { return f.tratamientos[t.id] !== t.defecto; }).length;
        fila.appendChild(UI.desplegable({
          id: 'tratamientos', clave: 'Tratamientos', valor: cambiados ? cambiados + ' cambiados' : 'Por defecto',
          activo: cambiados > 0, ancho: true, alCerrar: alCerrar('tratamientos'),
          construir: function (panel) {
            panel.appendChild(el('h3', {}, [document.createTextNode('Tratamiento de casos '),
              UI.info('Las cifras de distintas dependencias no siempre coinciden. Estos criterios permiten ver cuánto de esa diferencia viene de cada uno.')]));
            meta.tratamientos.forEach(function (t) {
              var txt = SAT.TEXTOS_TRATAMIENTO[t.id] || {};
              var etqOp = t.etiquetas_opciones || ETIQUETAS_OPCION;
              var impl = t.implementado || 'si';
              var notaImpl = SAT.ETIQUETA_IMPLEMENTADO[impl];
              var detalle = UI.esc(txt.corto || '') + (txt.porque ? '<br><br>' + UI.esc(txt.porque) : '') +
                (t.nota ? '<br><br>Nota técnica: ' + UI.esc(t.nota) : '') + (notaImpl ? '<br><br><b>' + UI.esc(notaImpl) + '</b>' : '');
              var sec = el('div', { clase: 'popover__seccion' }, [
                el('div', { clase: 'campo__etiqueta' }, [document.createTextNode(SAT.etiquetaTratamiento(t) + (impl === 'no' ? ' · pendiente' : '')),
                  UI.info(detalle, 'izq')]),
                el('div', { style: 'margin-top:6px' }, [UI.segmentado((t.opciones || []).map(function (o) {
                  return { id: o, etiqueta: etqOp[o] || o.replace(/_/g, ' ') };
                }), f.tratamientos[t.id], function (v) { f.tratamientos[t.id] = v; marcar(); }, SAT.etiquetaTratamiento(t), impl === 'no')])
              ]);
              panel.appendChild(sec);
            });
          }
        }));
      }
    }

    /* --- Reiniciar --------------------------------------------------------- */
    var reiniciar = el('button', { type: 'button', clase: 'boton boton--fantasma boton--pequeno', title: 'Reiniciar todos los filtros' },
      [UI.icono('reinicio'), 'Reiniciar']);
    reiniciar.addEventListener('click', function () {
      est.filtros = filtrosIniciales(meta);
      construir(est, contenedor, alCambiar, modoActual);
      recalcularDerivados(est); alCambiar();
    });
    fila.appendChild(reiniciar);

    /* --- Resumen para lectores de pantalla y chips de lo activo ------------- */
    var resumen = el('div', { clase: 'barra-filtros__resumen' });
    var activos = chipsActivos(meta, f, completo, function () { rehacer(); emitir(); });
    if (activos.length) {
      resumen.appendChild(el('span', { texto: 'Filtros activos:' }));
      activos.forEach(function (c) { resumen.appendChild(c); });
      contenedor.appendChild(resumen);
    }
    contenedor.appendChild(el('div', { clase: 'solo-lectores', id: 'resumen-filtros', role: 'status', 'aria-live': 'polite' }));

    recalcularDerivados(est);
    pintarResumen();
  }
  F.construir = construir;

  F.reconstruir = function () {
    if (est && contenedorActual) construir(est, contenedorActual, alCambiar, modoActual);
  };

  function campo(etiqueta, control, id, ayuda) {
    return el('div', { clase: 'campo' }, [
      el('label', { clase: 'campo__etiqueta', 'for': id, texto: etiqueta }), control,
      ayuda ? el('span', { clase: 'campo__ayuda', texto: ayuda }) : null
    ]);
  }

  /** Chips quitables de los filtros que difieren del estado inicial. */
  function chipsActivos(meta, f, completo, tras) {
    var out = [], ini = filtrosIniciales(meta);
    function chip(texto, quitar) {
      var b = el('button', { type: 'button', 'aria-label': 'Quitar filtro ' + texto, texto: '×' });
      b.addEventListener('click', function () { quitar(); tras(); });
      return el('span', { clase: 'chip-quitar' }, [el('span', { texto: texto }), b]);
    }
    if (completo && (f.p0 !== ini.p0 || f.p1 !== ini.p1)) {
      out.push(chip(meta.periodos[f.p0] + ' – ' + meta.periodos[f.p1], function () { f.p0 = ini.p0; f.p1 = ini.p1; }));
    }
    if (f.nivelAgregacion !== 'institucional') {
      out.push(chip(etiquetaAlcance(meta, f), function () { f.nivelAgregacion = 'institucional'; }));
    }
    if (f.modalidades.length) {
      out.push(chip('Modalidad: ' + f.modalidades.map(function (i) { return meta.modalidades[i]; }).join(', '),
        function () { f.modalidades = []; }));
    }
    if (f.niveles.length) out.push(chip('Nivel: ' + etiquetaNiveles(meta, f), function () { f.niveles = []; }));
    if (completo) {
      Object.keys(f.socioValores || {}).forEach(function (k) {
        var l = f.socioValores[k];
        if (!l || !l.length) return;
        var d = est.socio.dimensiones[k];
        out.push(chip(d.etiqueta + ': ' + l.map(function (i) { return d.valores[i]; }).join(', '),
          function () { f.socioValores[k] = []; }));
      });
      meta.tratamientos.forEach(function (t) {
        if (f.tratamientos[t.id] === t.defecto) return;
        var etq = (t.etiquetas_opciones || ETIQUETAS_OPCION)[f.tratamientos[t.id]] || f.tratamientos[t.id];
        out.push(chip(SAT.etiquetaTratamiento(t) + ': ' + etq, function () { f.tratamientos[t.id] = t.defecto; }));
      });
    }
    return out;
  }

})(window);
