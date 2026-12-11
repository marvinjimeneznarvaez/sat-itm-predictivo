/* ==========================================================================
   SAT-ITM · explorar.js
   Seccion Explorar: indicadores de la seleccion, resumen, tendencia,
   comparacion, distribuciones, bivariado, flujos y tablas. Conserva todas las
   reglas de la version anterior: censura, periodos provisionales, anomalias,
   supresion de celdas pequenas, cifras inestables, formula al pie y CSV con
   los filtros activos. Los calculos los hace js/datos.js.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var E = SAT.explorar = {};
  var F = SAT.filtros, G = SAT.graficos, T = SAT.tablas, UI = SAT.ui, fmt = SAT.fmt;

  var UMBRAL_INESTABLE = 30;
  var modoG1 = 'combo';
  var sub = 'resumen';
  var conectado = false;

  function est() { return SAT.estado; }
  function $(id) { return document.getElementById(id); }
  var el = UI.el;
  function capital(s) { return String(s).charAt(0).toUpperCase() + String(s).slice(1); }
  function suma(a, b) { return a + b; }
  function round(v) { return (v === null || v === undefined || isNaN(v)) ? null : Math.round(v * 1000) / 1000; }
  function avisos(id) { var n = $(id); if (n) n.innerHTML = ''; return n; }

  /* =====================================================================
     Conexion de controles (una sola vez)
     ===================================================================== */
  function conectar() {
    if (conectado) return;
    conectado = true;
    var tabs = $('explorar-tabs');
    var botones = Array.prototype.slice.call(tabs.querySelectorAll('button'));
    botones.forEach(function (b) {
      b.addEventListener('click', function () { irA(b.getAttribute('data-sub')); });
      b.addEventListener('keydown', function (ev) {
        var i = botones.indexOf(b);
        if (ev.key === 'ArrowRight') { botones[(i + 1) % botones.length].focus(); ev.preventDefault(); }
        if (ev.key === 'ArrowLeft') { botones[(i - 1 + botones.length) % botones.length].focus(); ev.preventDefault(); }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-g1]'), function (b) {
      b.addEventListener('click', function () {
        modoG1 = b.getAttribute('data-g1');
        Array.prototype.forEach.call(document.querySelectorAll('[data-g1]'), function (x) {
          x.setAttribute('aria-pressed', String(x.getAttribute('data-g1') === modoG1));
        });
        E.refrescar();
      });
    });
    poblarSelectores();
  }

  function irA(id) {
    sub = id;
    Array.prototype.forEach.call($('explorar-tabs').querySelectorAll('button'), function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-sub') === id));
      b.setAttribute('aria-pressed', String(b.getAttribute('data-sub') === id));
    });
    Array.prototype.forEach.call(document.querySelectorAll('#vista-explorar .sub'), function (p) {
      p.hidden = p.id !== 'sub-' + id;
    });
    E.refrescar();
    setTimeout(G.redimensionar, 30);
  }
  E.irA = irA;

  function poblarSelectores() {
    var e = est();
    var dims = (e.socio && e.socio.dimensiones) || {};
    ['sel-dimension', 'sel-dimension-tabla'].forEach(function (id) {
      var s = $(id); if (!s) return;
      s.innerHTML = '';
      Object.keys(dims).forEach(function (k) { s.appendChild(el('option', { value: k, texto: dims[k].etiqueta })); });
      s.addEventListener('change', E.refrescar);
    });
    var sv = $('sel-variable');
    if (sv) {
      sv.innerHTML = '';
      ((e.numericas && e.numericas.variables) || []).forEach(function (v) {
        sv.appendChild(el('option', { value: v, texto: etiquetaVariable(v) }));
      });
      sv.addEventListener('change', E.refrescar);
    }
    if (!e.meta.hayDepartamento) {
      Array.prototype.forEach.call(document.querySelectorAll('option[value="departamento"]'), function (o) { o.remove(); });
    }
    ['sel-agr-tendencia', 'sel-agr-comparacion'].forEach(function (id) {
      var s = $(id); if (s) s.addEventListener('change', E.refrescar);
    });
  }

  /* =====================================================================
     Series
     ===================================================================== */
  function periodosVentana() { var e = est(); return e.meta.periodos.slice(e.filtros.p0, e.filtros.p1 + 1); }

  /** Rollup recortado a la ventana, con tasa que respeta la censura y marcas. */
  function serie(agrupacion) {
    var e = est();
    var r = SAT.rollup(e, agrupacion);
    var p0 = e.filtros.p0, p1 = e.filtros.p1;
    var periodos = e.meta.periodos.slice(p0, p1 + 1);
    var provisionales = [];
    var series = r.categorias.map(function (c, k) {
      var tasas = [], nums = [], dens = [], cens = [];
      for (var p = p0; p <= p1; p++) {
        nums.push(r.num[k][p]); dens.push(r.den[k][p]); cens.push(r.cen[k][p]);
        tasas.push(SAT.tasaConCensura(r.num[k][p], r.den[k][p], r.cen[k][p]));
      }
      return { nombre: c, clave: r.claves[k], tasas: tasas, nums: nums, dens: dens, cens: cens,
        totalNum: nums.reduce(suma, 0), totalDen: dens.reduce(suma, 0), totalCen: cens.reduce(suma, 0) };
    });
    series.forEach(function (s) {
      s.cens.forEach(function (c, i) { if (c > 0 && s.nums[i] > 0 && provisionales.indexOf(i) < 0) provisionales.push(i); });
    });
    var atipicos = [];
    if (!(e.meta.periodos_atipicos || []).length && series.length === 1) atipicos = SAT.atipicosRobustos(series[0].tasas, 3);
    var anomalias = SAT.anomaliasAplicables(periodos, r.metodologia);
    return { periodos: periodos, series: series, suprimidas: r.suprimidas, suprimidasFuera: r.suprimidasFuera,
      desplazamiento: r.desplazamiento, metodologia: r.metodologia, mascaras: r.mascaras,
      marcas: { provisionales: provisionales, atipicos: atipicos, anomalias: anomalias } };
  }
  E.serie = serie;

  function subtitulo(n, extra) {
    var e = est();
    var idMet = SAT.particionPara(e.meta, e.filtros.fenomeno, e.filtros.metodologia);
    var t = SAT.TEXTOS_METODOLOGIA[idMet] || {};
    var m = SAT.metodologiaPorId(e.meta, idMet) || {};
    var p = periodosVentana();
    return 'n = ' + fmt.num(n) + ' estudiantes-semestre · ' + p[0] + ' a ' + p[p.length - 1] +
      ' · ' + (t.titulo || m.nombre || idMet) + (extra ? ' · ' + extra : '');
  }
  function ponerSub(id, texto) { var n = $(id); if (n) n.textContent = texto; }

  function estadosDe(mascaras, cual) {
    var out = [];
    est().meta.estados.forEach(function (e, i) { if (mascaras[cual][i]) out.push(SAT.ETIQUETA_ESTADO[e] || e); });
    return out;
  }

  /** Formula aplicada con los filtros activos, bajo el grafico. */
  function pieFormula(idContenedor, r, s) {
    var cont = $(idContenedor);
    if (!cont) return;
    var fen = SAT.FENOMENOS[est().filtros.fenomeno];
    var tot = SAT.tasa(s.totalNum, s.totalDen);
    var p = r.periodos;
    var ult = s.tasas.length - 1;
    while (ult > 0 && s.tasas[ult] === null) ult--;
    var h = '<b>Tasa = ' + fen.evento + ' (' + fmt.num(s.totalNum) + ') ÷ base (' + fmt.num(s.totalDen) + ') × 100 = ' +
      fmt.pct(tot, s.totalDen) + '</b> en ' + p[0] + ' a ' + p[p.length - 1] + '.';
    if (ult >= 0 && s.tasas[ult] !== null) {
      h += ' En <b>' + p[ult] + '</b>: ' + fmt.num(s.nums[ult]) + ' ÷ ' + fmt.num(s.dens[ult]) + ' = <b>' +
        fmt.pct(s.tasas[ult], s.dens[ult]) + '</b>.';
    }
    h += '<br>Evento: ' + UI.esc(estadosDe(r.mascaras, 'evento').join(', ')) + '. Base: ' +
      UI.esc(estadosDe(r.mascaras, 'denominador').join(', ')) + '.';
    if (s.totalCen > 0) {
      h += '<br>' + fmt.num(s.totalCen) + ' estudiantes quedan <b>sin confirmar</b> (censurados): no entran en el ' +
        'numerador ni en la base, y los semestres afectados se dibujan punteados.';
    }
    cont.innerHTML = h;
  }

  function avisoInestable(n) {
    if (n === null || n === undefined || n >= UMBRAL_INESTABLE) return null;
    return UI.aviso('atencion', '<b>Cifra inestable.</b> La selección tiene ' + fmt.num(n) +
      ' observaciones, menos de 30. No conviene leer la variación como una señal.');
  }

  /* =====================================================================
     Refresco
     ===================================================================== */
  E.refrescar = function () {
    var e = est();
    if (!e || !e.meta) return;
    conectar();
    F.pintarResumen();
    pintarIndicadores();
    ({ resumen: pintarResumen, tendencia: pintarTendencia, comparacion: pintarComparacion,
       distribuciones: pintarDistribuciones, bivariado: pintarBivariado,
       flujos: pintarFlujos, tablas: pintarTablas }[sub] || function () {})();
  };

  /* =====================================================================
     Indicadores de la seleccion
     ===================================================================== */
  function kpi(etiqueta, valor, pie, opciones) {
    opciones = opciones || {};
    var fila = el('div', { clase: 'kpi__fila' }, [el('span', { clase: 'kpi__valor', texto: valor }),
      opciones.delta || null]);
    return el('div', { clase: 'tarjeta kpi' }, [
      el('div', { clase: 'kpi__etiqueta' }, [etiqueta, opciones.info ? UI.info(opciones.info) : null]),
      fila, el('div', { clase: 'kpi__pie', texto: pie })]);
  }

  function pintarIndicadores() {
    var e = est();
    var cont = $('indicadores'); cont.innerHTML = '';
    var r = serie('ninguna'), s = r.series[0];
    var c = SAT.conteoPorEstado(e);
    var iE = {}; e.meta.estados.forEach(function (x, i) { iE[x] = i; });
    var matriculados = (c[iE.MATRICULADO] || 0) + (c[iE.REINGRESO] || 0);
    var ausentes = c[iE.AUSENTE] || 0, desertores = c[iE.DESERTOR] || 0;
    var tasa = SAT.tasa(s.totalNum, s.totalDen), me = SAT.margenError(s.totalNum, s.totalDen);
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];

    cont.appendChild(kpi('Tasa de ' + fen.etiqueta.toLowerCase(), fmt.pct(tasa, s.totalDen),
      (me !== null ? '± ' + fmt.dec(me, 1) + ' pp (IC 95 %) · ' : '') + 'base ' + fmt.num(s.totalDen),
      { info: 'Tasa de toda la ventana de semestres con los filtros activos. El intervalo es el margen de error de una proporción al 95 %.' }));
    cont.appendChild(kpi('Matriculados', fmt.num(matriculados), 'Matriculados y reingresos en la ventana'));
    cont.appendChild(kpi('Ausentes · desertores', (ausentes ? fmt.num(ausentes) : '—') + ' · ' + (desertores ? fmt.num(desertores) : '—'),
      'Raya: el estado no existe en la metodología activa'));

    var ult = s.tasas.length - 1, variacion = null, texto = 'Sin semestre anterior comparable';
    while (ult > 0 && s.tasas[ult] === null) ult--;
    var ant = ult - 1;
    while (ant > 0 && s.tasas[ant] === null) ant--;
    if (ult > 0 && ant >= 0 && s.tasas[ult] !== null && s.tasas[ant] !== null) {
      variacion = s.tasas[ult] - s.tasas[ant];
      texto = r.periodos[ult] + ' frente a ' + r.periodos[ant];
    }
    var malo = variacion !== null && (e.filtros.fenomeno === 'permanencia' ? variacion < 0 : variacion > 0);
    var delta = variacion === null || Math.abs(variacion) < 0.05 ? null
      : el('span', { clase: 'delta ' + (malo ? 'delta--malo' : 'delta--bueno'), texto: malo ? 'empeora' : 'mejora' });
    cont.appendChild(kpi('Variación del último semestre',
      variacion === null ? '—' : (variacion >= 0 ? '+' : '−') + fmt.dec(Math.abs(variacion), 1) + ' pp', texto, { delta: delta }));

    var av = avisos('aviso-n');
    var a = avisoInestable(s.totalDen); if (a) av.appendChild(a);
    if (r.suprimidas > 0) {
      av.appendChild(UI.aviso('info', 'Los grupos con menos de ' + e.meta.suprimido_umbral + ' estudiantes no se desglosan, ' +
        'pero <b>siguen contando en los totales</b>. Aquí son ' + fmt.num(r.suprimidas) + ' registros (' +
        fmt.dec(100 * r.suprimidas / Math.max(s.totalDen, 1), 2) + ' %), agrupados como «' + UI.esc(SAT.ETIQUETA_NO_PUBLICABLE) +
        '»; por eso la suma de las facultades puede no dar exactamente el total.'));
    }
    if (r.suprimidasFuera > 0) {
      av.appendChild(UI.aviso('atencion', 'Con un filtro de facultad, programa, modalidad o nivel activo, <b>' +
        fmt.num(r.suprimidasFuera) + ' registros</b> de grupos menores de ' + e.meta.suprimido_umbral +
        ' estudiantes quedan fuera: su dimensión está oculta y atribuirlos a la categoría elegida la inflaría.'));
    }
  }

  /* =====================================================================
     Resumen
     ===================================================================== */
  function pintarResumen() {
    var e = est();
    var r = serie('ninguna'), s = r.series[0];
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    hallazgoNivel1();
    var sb = subtitulo(s.totalDen, 'eje de conteos desde cero');
    ponerSub('sub-g1', sb);
    var datos = {
      periodos: r.periodos, evento: s.nums,
      resto: s.dens.map(function (d, i) { return Math.max(d - s.nums[i], 0); }),
      tasa: s.tasas, meta: e.meta, marcas: r.marcas,
      etiquetaEvento: capital(fen.evento), etiquetaResto: 'Resto de la base',
      titulo: 'Evolución semestral de ' + fen.etiqueta.toLowerCase(), sub: sb
    };
    if (modoG1 === 'combo') G.comboApilado('g-panorama-g1', datos);
    else G.panelesAlineados('g-panorama-g1', datos);
    pieFormula('formula-panorama-g1', r, s);
    var avA = avisos('aviso-anomalias');
    r.marcas.anomalias.forEach(function (a) { avA.appendChild(UI.aviso('atencion', '<b>' + a.periodo + ':</b> ' + UI.esc(a.nota))); });

    compararMetodologias();

    G.barraApiladaUnica('g-panorama-dona', {
      partes: [{ nombre: 'Resto de la base', valor: Math.max(s.totalDen - s.totalNum, 0) },
               { nombre: capital(fen.evento), valor: s.totalNum }],
      titulo: 'Reparto de la base en la ventana', sub: subtitulo(s.totalDen)
    });

    var rn = serie('nivel');
    var vivos = rn.series.filter(function (x) { return x.totalDen > 0; });
    G.mapaCalor('g-panorama-heatmap', {
      x: rn.periodos, y: vivos.map(function (o) { return o.nombre; }), z: vivos.map(function (o) { return o.tasas; }),
      unidad: '%', titulo: 'Tasa por nivel y semestre',
      sub: subtitulo(vivos.reduce(function (a, o) { return a + o.totalDen; }, 0), 'celda vacía = sin base, no cero')
    });
  }

  /** Hallazgo: tasa del nivel 1 frente al resto, con los filtros activos. */
  function calcularNivel1(e) {
    var i1 = F.indiceNivel1(e.meta);
    if (i1 === null) return null;
    var guardado = e.filtros.niveles;
    e.filtros.niveles = [i1]; F.recalcularDerivados(e);
    var n1 = SAT.rollup(e, 'ninguna');
    e.filtros.niveles = e.meta.niveles.map(function (_, i) { return i; }).filter(function (i) { return i !== i1; });
    F.recalcularDerivados(e);
    var resto = SAT.rollup(e, 'ninguna');
    e.filtros.niveles = guardado; F.recalcularDerivados(e);
    function tot(r) {
      var a = 0, b = 0;
      for (var p = e.filtros.p0; p <= e.filtros.p1; p++) { a += r.num[0][p]; b += r.den[0][p]; }
      return { num: a, den: b, tasa: SAT.tasa(a, b) };
    }
    var a = tot(n1), b = tot(resto);
    if (a.tasa === null || b.tasa === null) return null;
    return { i1: i1, n1: a, resto: b, veces: b.tasa > 0 ? a.tasa / b.tasa : null };
  }
  E.calcularNivel1 = calcularNivel1;

  function hallazgoNivel1() {
    var e = est();
    var cont = avisos('hallazgo');
    var h = calcularNivel1(e);
    if (!h) return;
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var btn = el('button', { clase: 'boton boton--pequeno', type: 'button', texto: 'Aislar el nivel 1' });
    btn.addEventListener('click', function () {
      e.filtros.niveles = [h.i1];
      F.reconstruir(); F.recalcularDerivados(e); E.refrescar();
    });
    cont.appendChild(UI.aviso('info', 'Con los filtros activos, la tasa de <b>' + fen.etiqueta.toLowerCase() + '</b> del <b>nivel 1</b> es <b>' +
      fmt.pct(h.n1.tasa, h.n1.den) + '</b> (' + fmt.num(h.n1.num) + ' de ' + fmt.num(h.n1.den) + ') frente a <b>' +
      fmt.pct(h.resto.tasa, h.resto.den) + '</b> en los demás niveles' +
      (h.veces ? ': <b>' + fmt.dec(h.veces, 1) + ' veces</b> más' : '') + '.', btn));
  }

  function compararMetodologias() {
    var e = est();
    var cont = $('comparar-metodologias'); cont.innerHTML = '';
    var guardadoFen = e.filtros.fenomeno, guardadoMet = e.filtros.metodologia;
    var combos = SAT.todasLasMetodologias(e.meta).map(function (m) { return { fen: m.fenomeno, met: m.id, enFiltro: m.enFiltro }; });
    var cols = ['Metodología', 'Qué mide', 'Eventos', 'Base', 'Tasa', 'IC 95 % (± pp)', 'Cobertura'];
    var filas = [], crudas = [];
    combos.forEach(function (c) {
      e.filtros.fenomeno = c.fen; e.filtros.metodologiaForzada = c.met; e.filtros.metodologia = c.met;
      F.recalcularDerivados(e);
      var s = serie('ninguna').series[0];
      var t = SAT.tasa(s.totalNum, s.totalDen), me = SAT.margenError(s.totalNum, s.totalDen);
      var txt = SAT.TEXTOS_METODOLOGIA[c.met] || {};
      var m = SAT.metodologiaPorId(e.meta, c.met) || {};
      filas.push([(txt.titulo || m.nombre || c.met) + (c.enFiltro ? '' : ' (solo trazabilidad)'),
        { texto: txt.corto || m.descripcion || '', clase: 'izq' },
        fmt.num(s.totalNum), fmt.num(s.totalDen), t === null ? '—' : fmt.pct(t, s.totalDen),
        me === null ? '—' : fmt.dec(me, 2), m.cobertura || '—']);
      crudas.push([txt.titulo || c.met, txt.corto || '', s.totalNum, s.totalDen, round(t), round(me), m.cobertura || '']);
    });
    e.filtros.fenomeno = guardadoFen; e.filtros.metodologia = guardadoMet;
    delete e.filtros.metodologiaForzada;
    F.recalcularDerivados(e);
    T.dibuja(cont, { columnas: cols, filas: filas,
      leyenda: 'La fila «solo trazabilidad» reproduce la cifra oficial de deserción anual del ITM; no es una variante de denominador y por eso no está en el selector.' });
    conectarCSV('csv-metodologias', 'sat-itm_comparacion-metodologias', cols, crudas);
  }

  /* =====================================================================
     Tendencia
     ===================================================================== */
  function etiquetaAgr(a) {
    return { facultad: 'facultad', programa: 'programa', departamento: 'departamento',
      modalidad: 'modalidad del programa', nivel: 'nivel', nivel_formacion: 'nivel de formación', ninguna: 'total' }[a] || a;
  }

  function pintarTendencia() {
    var e = est();
    var agr = $('sel-agr-tendencia').value;
    var r = serie(agr);
    var total = r.series.reduce(function (a, s) { return a + s.totalDen; }, 0);
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var sb = subtitulo(total);
    ponerSub('sub-tendencia-g', sb);
    if (agr === 'ninguna') {
      var s = r.series[0];
      var datos = { periodos: r.periodos, evento: s.nums,
        resto: s.dens.map(function (d, i) { return Math.max(d - s.nums[i], 0); }),
        tasa: s.tasas, meta: e.meta, marcas: r.marcas,
        etiquetaEvento: capital(fen.evento), etiquetaResto: 'Resto de la base',
        titulo: 'Evolución semestral de ' + fen.etiqueta.toLowerCase(), sub: sb };
      if (modoG1 === 'combo') G.comboApilado('g-tendencia-principal', datos);
      else G.panelesAlineados('g-tendencia-principal', datos);
      pieFormula('formula-tendencia', r, s);
    } else {
      G.lineasMultiples('g-tendencia-principal', {
        periodos: r.periodos, meta: e.meta, marcas: r.marcas,
        series: r.series.filter(function (x) { return x.totalDen > 0; }).map(function (x) { return { nombre: x.nombre, valores: x.tasas }; }),
        titulo: 'Tasa de ' + fen.etiqueta.toLowerCase() + ' por ' + etiquetaAgr(agr), sub: sb
      });
      var mayor = r.series.slice().sort(function (a, b) { return b.totalDen - a.totalDen; })[0];
      if (mayor) pieFormula('formula-tendencia', r, mayor);
    }
    G.lineasMultiples('g-tendencia-conteos', {
      periodos: r.periodos, meta: e.meta, marcas: r.marcas, unidad: '', tituloY: 'Estudiantes',
      series: r.series.filter(function (x) { return x.totalNum > 0; }).map(function (x) { return { nombre: x.nombre, valores: x.nums }; }),
      titulo: 'Conteo de ' + fen.evento + ' por semestre', sub: sb
    });
    var av = avisos('aviso-tendencia');
    if (r.marcas.provisionales.length) {
      av.appendChild(UI.aviso('atencion', 'Hay semestres con casos <b>sin confirmar</b>: se dibujan con línea punteada y marcador hueco, porque todavía falta observar el semestre siguiente.'));
    }
    r.marcas.anomalias.forEach(function (a) { av.appendChild(UI.aviso('atencion', '<b>' + a.periodo + ':</b> ' + UI.esc(a.nota))); });
    if (r.marcas.atipicos.length) {
      av.appendChild(UI.aviso('info', 'Detección automática de atípicos (z robusto con mediana y MAD, umbral 3): ' +
        r.marcas.atipicos.map(function (a) { return r.periodos[a.indice]; }).join(', ') + '. Se marcan en el gráfico.'));
    }
  }

  /* =====================================================================
     Comparacion
     ===================================================================== */
  function pintarComparacion() {
    var e = est();
    var agr = $('sel-agr-comparacion').value;
    var r = serie(agr);
    var vivos = r.series.filter(function (s) { return s.totalDen > 0; });
    var total = vivos.reduce(function (a, s) { return a + s.totalDen; }, 0);
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    G.barrasOrdenadas('g-comparacion-barras', {
      categorias: vivos.map(function (s) { return s.nombre; }),
      valores: vivos.map(function (s) { return SAT.tasa(s.totalNum, s.totalDen); }),
      ns: vivos.map(function (s) { return s.totalDen; }),
      titulo: 'Tasa de ' + fen.etiqueta.toLowerCase() + ' por ' + etiquetaAgr(agr), sub: subtitulo(total), tituloX: 'Tasa (%)'
    });
    var mayor = vivos.slice().sort(function (a, b) { return b.totalDen - a.totalDen; })[0];
    if (mayor) pieFormula('formula-comparacion', r, mayor);

    var rn = serie('nivel');
    var vn = rn.series.filter(function (s) { return s.totalDen > 0; });
    G.barrasConLinea('g-comparacion-nivel', {
      categorias: vn.map(function (s) { return s.nombre; }),
      conteos: vn.map(function (s) { return s.totalNum; }),
      tasas: vn.map(function (s) { return SAT.tasa(s.totalNum, s.totalDen); }),
      ns: vn.map(function (s) { return s.totalDen; }),
      etiquetaConteo: capital(fen.evento), titulo: 'Conteo y tasa por nivel del estudiante',
      sub: subtitulo(vn.reduce(function (a, s) { return a + s.totalDen; }, 0))
    });
    tablaNiveles(vn, fen);

    var vg = vivos.slice().sort(function (a, b) { return b.totalDen - a.totalDen; }).slice(0, 10);
    var nPer = r.periodos.length, paso = Math.max(1, Math.ceil(nPer / 6)), idxPer = [];
    for (var i = nPer - 1; i >= 0; i -= paso) idxPer.unshift(i);
    G.barrasAgrupadas('g-comparacion-agrupadas', {
      categorias: vg.map(function (s) { return s.nombre; }),
      series: idxPer.map(function (p) { return { nombre: r.periodos[p], valores: vg.map(function (s) { return s.tasas[p]; }) }; }),
      titulo: 'Tasa por ' + etiquetaAgr(agr) + ' y semestre', sub: subtitulo(total)
    });
  }

  function tablaNiveles(vn, fen) {
    var cols = ['Nivel', capital(fen.evento), 'Base', 'Tasa', 'IC 95 % (± pp)'];
    var filas = vn.map(function (s) {
      var t = SAT.tasa(s.totalNum, s.totalDen), me = SAT.margenError(s.totalNum, s.totalDen);
      return [s.nombre, fmt.num(s.totalNum), fmt.num(s.totalDen), t === null ? '—' : fmt.pct(t, s.totalDen), me === null ? '—' : fmt.dec(me, 2)];
    });
    var crudas = vn.map(function (s) {
      return [s.nombre, s.totalNum, s.totalDen, round(SAT.tasa(s.totalNum, s.totalDen)), round(SAT.margenError(s.totalNum, s.totalDen))];
    });
    T.dibuja($('tabla-niveles'), { columnas: cols, filas: filas });
    conectarCSV('csv-niveles', 'sat-itm_tasa-por-nivel', cols, crudas);
  }

  /* =====================================================================
     Distribuciones
     ===================================================================== */
  function filasNumericas(tabla) {
    var e = est();
    var t = e.numericas && e.numericas[tabla];
    if (!t) return { ci: {}, filas: [] };
    var ci = {}; t.columnas.forEach(function (c, i) { ci[c] = i; });
    var f = e.filtros;
    return { ci: ci, filas: t.filas.filter(function (r) {
      return r[ci.periodo] >= f.p0 && r[ci.periodo] <= f.p1 && (r[ci.facultad] < 0 || f.facultadesActivas[r[ci.facultad]]);
    }) };
  }

  function etiquetaVariable(v) {
    var e = est();
    var et = (e.numericas && e.numericas.etiquetas) || {};
    if (et[v]) return et[v];
    return capital(String(v).replace(/_/g, ' '));
  }

  function pintarDistribuciones() {
    var e = est();
    var variable = $('sel-variable').value;
    var etq = etiquetaVariable(variable);
    var d = filasNumericas('resumenes'), ci = d.ci;
    var porEstado = {};
    d.filas.forEach(function (r) {
      if (r[ci.variable] !== variable) return;
      var x = e.meta.estados[r[ci.estado]] || String(r[ci.estado]);
      (porEstado[x] = porEstado[x] || []).push(r);
    });
    var grupos = Object.keys(porEstado).map(function (x) {
      var g = SAT.combinarResumenes(porEstado[x], ci);
      g.estado = x; g.nombre = SAT.ETIQUETA_ESTADO[x] || x;
      return g;
    }).filter(function (g) { return g.n >= UMBRAL_INESTABLE; }).sort(function (a, b) { return b.n - a.n; });
    var nTot = grupos.reduce(function (a, g) { return a + g.n; }, 0);
    G.cajas('g-dist-cajas', { grupos: grupos, tituloY: etq, titulo: 'Distribución de ' + etq.toLowerCase() + ' por estado',
      sub: subtitulo(nTot) });

    var h = filasNumericas('histogramas');
    var porEstadoH = {};
    h.filas.forEach(function (r) {
      if (r[h.ci.variable] !== variable) return;
      var x = e.meta.estados[r[h.ci.estado]] || String(r[h.ci.estado]);
      (porEstadoH[x] = porEstadoH[x] || []).push(r);
    });
    var seriesH = grupos.slice(0, 3).map(function (g) {
      var c = SAT.combinarHistogramas(porEstadoH[g.estado] || [], h.ci);
      return c ? { nombre: g.nombre, bordes: c.bordes, conteos: c.conteos } : null;
    }).filter(Boolean);
    if (seriesH.length) G.histograma('g-dist-hist', { series: seriesH, tituloX: etq, titulo: 'Histograma de ' + etq.toLowerCase(), sub: subtitulo(nTot) });
    else G.vacio('g-dist-hist');
    tablaResumenes(grupos, etq);
    var av = avisos('aviso-distribuciones');
    av.appendChild(UI.aviso('info', 'Al combinar subgrupos, la media y la desviación se recalculan de forma exacta; los cuartiles son un ' +
      'promedio ponderado (aproximación). Los filtros de programa, modalidad y nivel no aplican en esta vista.' +
      ((e.numericas && e.numericas.nota) ? ' ' + UI.esc(e.numericas.nota) : '')));
  }

  function tablaResumenes(grupos, etq) {
    var cols = ['Estado', 'n', 'Media', 'Desv. típica', 'Mín', 'P05', 'Q1', 'Mediana', 'Q3', 'P95', 'Máx'];
    var filas = grupos.map(function (g) {
      return [g.nombre, fmt.num(g.n), fmt.dec(g.media), fmt.dec(g.de), fmt.dec(g.min), fmt.dec(g.p05), fmt.dec(g.q1),
        fmt.dec(g.mediana), fmt.dec(g.q3), fmt.dec(g.p95), fmt.dec(g.max)];
    });
    var crudas = grupos.map(function (g) {
      return [g.nombre, g.n, round(g.media), round(g.de), round(g.min), round(g.p05), round(g.q1), round(g.mediana),
        round(g.q3), round(g.p95), round(g.max)];
    });
    T.dibuja($('tabla-numericas'), { columnas: cols, filas: filas });
    conectarCSV('csv-numericas', 'sat-itm_descriptivas', cols, crudas);
  }

  /* =====================================================================
     Bivariado
     ===================================================================== */
  function pintarBivariado() {
    var e = est();
    var dim = $('sel-dimension').value;
    var r = SAT.rollupSocio(e, dim);
    var cont = $('tabla-bivariada');
    if (!r) { cont.innerHTML = '<p class="sin-dato">Dimensión no disponible.</p>'; return; }
    if (r.sinCobertura) {
      cont.innerHTML = '<p class="sin-dato">Los cubos socioeconómicos no cubren la metodología «' + UI.esc(r.metodologia) +
        '». Elija otra metodología para ver este cruce.</p>';
      $('chi-cuadrado').textContent = '';
      G.vacio('g-bivariado-calor'); G.vacio('g-bivariado-barras');
      return;
    }
    var sel = e.filtros.socioValores[dim] || [];
    var vis = r.valores.map(function (_, i) { return i; }).filter(function (i) { return (sel.length === 0 || sel.indexOf(i) >= 0) && r.den[i] > 0; });
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var z = vis.map(function (i) { return [r.num[i], Math.max(r.den[i] - r.num[i], 0)]; });
    var c = T.contingencia(z);
    var cols = [r.etiqueta, capital(fen.evento), 'Resto', 'Total fila', '% fila', '% columna', 'Tasa'];
    var filas = vis.map(function (i, k) {
      var t = SAT.tasa(r.num[i], r.den[i]);
      return [r.valores[i], fmt.num(z[k][0]), fmt.num(z[k][1]), fmt.num(c.totalFila[k]),
        fmt.pct(c.pctFila[k][0], c.totalFila[k]), fmt.pct(c.pctCol[k][0], c.totalCol[0]), t === null ? '—' : fmt.pct(t, r.den[i])];
    });
    var crudas = vis.map(function (i, k) {
      return [r.valores[i], z[k][0], z[k][1], c.totalFila[k], round(c.pctFila[k][0]), round(c.pctCol[k][0]), round(SAT.tasa(r.num[i], r.den[i]))];
    });
    T.dibuja(cont, { columnas: cols, filas: filas,
      pie: ['Total', fmt.num(c.totalCol[0]), fmt.num(c.totalCol[1]), fmt.num(c.total), '100,0 %', '100,0 %',
        fmt.pct(SAT.tasa(c.totalCol[0], c.total), c.total)] });
    conectarCSV('csv-bivariado', 'sat-itm_bivariado-' + dim, cols, crudas);
    $('chi-cuadrado').innerHTML = c.gl > 0
      ? 'χ² = <b>' + fmt.dec(c.chi2, 1) + '</b> con ' + c.gl + ' g. l. · V de Cramér = <b>' + fmt.dec(c.v, 3) + '</b> (' +
        (c.v < 0.1 ? 'asociación prácticamente nula' : c.v < 0.2 ? 'asociación débil' : c.v < 0.35 ? 'asociación moderada' : 'asociación fuerte') +
        '). Asociación observada, no causal.' + (r.suprimidas > 0 ? ' ' + fmt.num(r.suprimidas) + ' estudiantes en celdas suprimidas.' : '')
      : '';
    var p0 = e.filtros.p0, p1 = e.filtros.p1;
    G.mapaCalor('g-bivariado-calor', {
      x: periodosVentana(), y: vis.map(function (i) { return r.valores[i]; }),
      z: vis.map(function (i) {
        var fila = [];
        for (var p = p0; p <= p1; p++) fila.push(SAT.tasa(r.porPeriodo[i].num[p], r.porPeriodo[i].den[p]));
        return fila;
      }),
      unidad: '%', titulo: 'Tasa por ' + r.etiqueta.toLowerCase() + ' y semestre', sub: subtitulo(c.total)
    });
    G.barrasOrdenadas('g-bivariado-barras', {
      categorias: vis.map(function (i) { return r.valores[i]; }),
      valores: vis.map(function (i) { return SAT.tasa(r.num[i], r.den[i]); }),
      ns: vis.map(function (i) { return r.den[i]; }),
      titulo: 'Tasa por ' + r.etiqueta.toLowerCase(), sub: subtitulo(c.total), tituloX: 'Tasa (%)'
    });
    correlaciones();
  }

  function correlaciones() {
    var cont = $('tabla-correlaciones');
    var d = filasNumericas('correlaciones');
    if (!d.filas.length) { cont.innerHTML = '<p class="sin-dato">No hay coeficientes publicados para la selección actual.</p>'; return; }
    var ci = d.ci, acc = {};
    d.filas.forEach(function (r) {
      var k = r[ci.var_x] + '|' + r[ci.var_y];
      acc[k] = acc[k] || { n: 0, zp: 0, zs: 0 };
      var n = r[ci.n];
      acc[k].n += n; acc[k].zp += n * fisher(r[ci.pearson]); acc[k].zs += n * fisher(r[ci.spearman]);
    });
    var cols = ['Variable X', 'Variable Y', 'n', 'Pearson r', 'Spearman ρ', 'Lectura'];
    var pares = Object.keys(acc).map(function (k) {
      var p = k.split('|'), a = acc[k];
      return { x: p[0], y: p[1], n: a.n, r: fisherInv(a.zp / a.n), s: fisherInv(a.zs / a.n) };
    }).sort(function (a, b) { return Math.abs(b.r) - Math.abs(a.r); });
    T.dibuja(cont, { columnas: cols, filas: pares.map(function (p) {
      return [etiquetaVariable(p.x), { texto: etiquetaVariable(p.y), clase: 'izq' }, fmt.num(p.n), fmt.dec(p.r, 3), fmt.dec(p.s, 3),
        { texto: T.interpretaR(p.r), clase: 'izq' }];
    }) });
    conectarCSV('csv-correlaciones', 'sat-itm_correlaciones', cols,
      pares.map(function (p) { return [p.x, p.y, p.n, round(p.r), round(p.s), T.interpretaR(p.r)]; }));
  }
  function fisher(r) { r = Math.max(Math.min(r, 0.999999), -0.999999); return 0.5 * Math.log((1 + r) / (1 - r)); }
  function fisherInv(z) { return (Math.exp(2 * z) - 1) / (Math.exp(2 * z) + 1); }

  /* =====================================================================
     Flujos
     ===================================================================== */
  function pintarFlujos() {
    var e = est();
    var fl = e.flujos, av = avisos('aviso-flujos');
    if (!fl || !fl.n || !fl.n.length) { G.vacio('g-flujos', 'No hay transiciones publicadas.'); return; }
    var f = e.filtros, agg = {}, total = 0, suprimidas = 0;
    for (var i = 0; i < fl.n.length; i++) {
      var p = fl.periodo_origen[i];
      if (p < f.p0 || p > f.p1) continue;
      if (fl.facultad[i] < 0) { suprimidas += fl.n[i]; continue; }
      if (!f.facultadesActivas[fl.facultad[i]]) continue;
      var k = fl.estado_origen[i] + '>' + fl.estado_destino[i];
      agg[k] = (agg[k] || 0) + fl.n[i];
      total += fl.n[i];
    }
    var claves = Object.keys(agg).sort(function (a, b) { return agg[b] - agg[a]; });
    if (!claves.length) { G.vacio('g-flujos', 'No hay transiciones en la selección actual.'); return; }
    if (fl.nota || suprimidas) {
      av.appendChild(UI.aviso('info', UI.esc(fl.nota || '') + (suprimidas ? ' ' + fmt.num(suprimidas) + ' estudiantes quedan en celdas suprimidas.' : '')));
    }
    var nodos = [], mapa = {}, colores = [];
    var pal = SAT.TEMA.categorica;
    function nodo(lado, x) {
      var kk = lado + x;
      if (mapa[kk] === undefined) {
        mapa[kk] = nodos.length;
        nodos.push((lado === 'o' ? 'Desde: ' : 'Hacia: ') + (SAT.ETIQUETA_ESTADO[e.meta.estados[x]] || x));
        colores.push(pal[x % pal.length]);
      }
      return mapa[kk];
    }
    var src = [], tgt = [], val = [];
    claves.forEach(function (kk) {
      var par = kk.split('>'), eo = +par[0], ed = +par[1];
      src.push(nodo('o', eo)); tgt.push(nodo('d', ed)); val.push(agg[kk]);
    });
    G.sankey('g-flujos', { etiquetas: nodos, colores: colores, origen: src, destino: tgt, valor: val,
      titulo: 'Transiciones de estado entre semestres', sub: subtitulo(total) });
    var cols = ['Estado de origen', 'Estado de destino', 'Estudiantes', '% del total'];
    T.dibuja($('tabla-flujos'), { columnas: cols, filas: claves.map(function (kk) {
      var par = kk.split('>');
      return [SAT.ETIQUETA_ESTADO[e.meta.estados[+par[0]]] || par[0], { texto: SAT.ETIQUETA_ESTADO[e.meta.estados[+par[1]]] || par[1], clase: 'izq' },
        fmt.num(agg[kk]), fmt.pct(100 * agg[kk] / total, total)];
    }) });
    conectarCSV('csv-flujos', 'sat-itm_transiciones', cols, claves.map(function (kk) {
      var par = kk.split('>');
      return [e.meta.estados[+par[0]], e.meta.estados[+par[1]], agg[kk], round(100 * agg[kk] / total)];
    }));
  }

  /* =====================================================================
     Tablas
     ===================================================================== */
  function pintarTablas() { tablaPorFacultad(); tablaJerarquica(); tablaPorEstado(); tablaPorDimension(); }

  function tablaPorFacultad() {
    var e = est();
    var r = serie('facultad');
    var vivos = r.series.filter(function (s) { return s.totalDen > 0; })
      .sort(function (a, b) { return (SAT.tasa(b.totalNum, b.totalDen) || 0) - (SAT.tasa(a.totalNum, a.totalDen) || 0); });
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var cols = ['Facultad', capital(fen.evento), 'Base', 'Tasa', 'IC 95 % (± pp)'];
    var filas = vivos.map(function (s) {
      var t = SAT.tasa(s.totalNum, s.totalDen), me = SAT.margenError(s.totalNum, s.totalDen);
      var noPub = s.clave === '__no_publicable__';
      return [{ texto: s.nombre, clase: noPub ? 'celda-no-publicable' : '',
          titulo: noPub ? 'Grupos con menos de ' + e.meta.suprimido_umbral + ' estudiantes. Siguen contando en los totales.' : '' },
        fmt.num(s.totalNum), fmt.num(s.totalDen),
        { texto: t === null ? '—' : fmt.pct(t, s.totalDen), clase: s.totalDen < UMBRAL_INESTABLE ? 'celda-suprimida' : '',
          titulo: s.totalDen < UMBRAL_INESTABLE ? 'Menos de 30 observaciones: cifra inestable' : '' },
        me === null ? '—' : fmt.dec(me, 2)];
    });
    var tn = vivos.reduce(function (a, s) { return a + s.totalNum; }, 0);
    var td = vivos.reduce(function (a, s) { return a + s.totalDen; }, 0);
    T.dibuja($('tabla-facultad'), { columnas: cols, filas: filas,
      pie: ['Total', fmt.num(tn), fmt.num(td), fmt.pct(SAT.tasa(tn, td), td), ''],
      leyenda: 'La fila «' + SAT.ETIQUETA_NO_PUBLICABLE + '» recoge los grupos cuya facultad está oculta: está para que el total cuadre.' });
    conectarCSV('csv-facultad', 'sat-itm_por-facultad', cols, vivos.map(function (s) {
      return [s.nombre, s.totalNum, s.totalDen, round(SAT.tasa(s.totalNum, s.totalDen)), round(SAT.margenError(s.totalNum, s.totalDen))];
    }));
  }

  function tablaJerarquica() {
    var e = est();
    var rf = serie('facultad'), rp = serie('programa');
    var facDe = {}; e.meta.programas.forEach(function (p) { facDe[p.id] = p.facultad; });
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var cols = ['Facultad / programa', capital(fen.evento), 'Base', 'Tasa'];
    var filas = [], clases = [], crudas = [];
    var porTasa = function (a, b) { return (SAT.tasa(b.totalNum, b.totalDen) || 0) - (SAT.tasa(a.totalNum, a.totalDen) || 0); };
    rf.series.filter(function (s) { return s.totalDen > 0; }).sort(porTasa).forEach(function (fa) {
      filas.push([fa.nombre, fmt.num(fa.totalNum), fmt.num(fa.totalDen), fmt.pct(SAT.tasa(fa.totalNum, fa.totalDen), fa.totalDen)]);
      clases.push('fila-facultad');
      crudas.push([fa.nombre, fa.totalNum, fa.totalDen, round(SAT.tasa(fa.totalNum, fa.totalDen))]);
      rp.series.filter(function (s) { return facDe[s.clave] === fa.clave && s.totalDen > 0; }).sort(porTasa).forEach(function (pr) {
        var t = SAT.tasa(pr.totalNum, pr.totalDen);
        filas.push([{ texto: pr.nombre, clase: 'jerarquia-2' }, fmt.num(pr.totalNum), fmt.num(pr.totalDen),
          { texto: t === null ? '—' : fmt.pct(t, pr.totalDen), clase: pr.totalDen < UMBRAL_INESTABLE ? 'celda-suprimida' : '' }]);
        clases.push('');
        crudas.push(['  ' + pr.nombre, pr.totalNum, pr.totalDen, round(t)]);
      });
    });
    T.dibuja($('tabla-jerarquica'), { columnas: cols, filas: filas, clasesFila: clases,
      leyenda: 'En gris, las celdas con menos de 30 observaciones.' });
    conectarCSV('csv-jerarquica', 'sat-itm_facultad-programa', cols, crudas);
  }

  function tablaPorEstado() {
    var e = est();
    var c = SAT.conteoPorEstado(e);
    var total = Array.prototype.reduce.call(c, function (a, b) { return a + b; }, 0);
    var pares = e.meta.estados.map(function (x, i) { return { e: x, n: c[i] }; })
      .filter(function (p) { return p.n > 0; }).sort(function (a, b) { return b.n - a.n; });
    var cols = ['Estado del estudiante', 'Estudiantes', '% del total'];
    T.dibuja($('tabla-estados'), { columnas: cols,
      filas: pares.map(function (p) { return [SAT.ETIQUETA_ESTADO[p.e] || p.e, fmt.num(p.n), fmt.pct(100 * p.n / total, total)]; }),
      pie: ['Total', fmt.num(total), '100,0 %'] });
    conectarCSV('csv-estados', 'sat-itm_por-estado', cols, pares.map(function (p) { return [p.e, p.n, round(100 * p.n / total)]; }));
  }

  function tablaPorDimension() {
    var e = est();
    var dim = $('sel-dimension-tabla').value;
    var r = SAT.rollupSocio(e, dim), cont = $('tabla-dimension');
    if (!r) { cont.innerHTML = '<p class="sin-dato">Dimensión no disponible.</p>'; return; }
    if (r.sinCobertura) { cont.innerHTML = '<p class="sin-dato">Los cubos no cubren la metodología activa.</p>'; return; }
    var fen = SAT.FENOMENOS[e.filtros.fenomeno];
    var sel = e.filtros.socioValores[dim] || [];
    var items = r.valores.map(function (v, i) { return { v: v, i: i }; })
      .filter(function (o) { return (sel.length === 0 || sel.indexOf(o.i) >= 0) && r.den[o.i] > 0; })
      .sort(function (a, b) { return (SAT.tasa(r.num[b.i], r.den[b.i]) || 0) - (SAT.tasa(r.num[a.i], r.den[a.i]) || 0); });
    var cols = [r.etiqueta, capital(fen.evento), 'Base', 'Tasa', 'IC 95 % (± pp)'];
    var tn = items.reduce(function (a, o) { return a + r.num[o.i]; }, 0);
    var td = items.reduce(function (a, o) { return a + r.den[o.i]; }, 0);
    T.dibuja(cont, { columnas: cols,
      filas: items.map(function (o) {
        var t = SAT.tasa(r.num[o.i], r.den[o.i]), me = SAT.margenError(r.num[o.i], r.den[o.i]);
        return [o.v, fmt.num(r.num[o.i]), fmt.num(r.den[o.i]), t === null ? '—' : fmt.pct(t, r.den[o.i]), me === null ? '—' : fmt.dec(me, 2)];
      }),
      pie: ['Total', fmt.num(tn), fmt.num(td), fmt.pct(SAT.tasa(tn, td), td), ''],
      leyenda: 'Los filtros de programa, modalidad y nivel no aplican en los cubos socioeconómicos.' });
    conectarCSV('csv-dimension', 'sat-itm_' + dim, cols, items.map(function (o) {
      return [o.v, r.num[o.i], r.den[o.i], round(SAT.tasa(r.num[o.i], r.den[o.i])), round(SAT.margenError(r.num[o.i], r.den[o.i]))];
    }));
  }

  /* =====================================================================
     CSV con los filtros activos
     ===================================================================== */
  function conectarCSV(idBoton, nombre, columnas, filas) {
    var b = $(idBoton); if (!b) return;
    b.onclick = function () {
      var e = est();
      var idMet = SAT.particionPara(e.meta, e.filtros.fenomeno, e.filtros.metodologia);
      var t = SAT.TEXTOS_METODOLOGIA[idMet] || {};
      T.descargarCSV(nombre, columnas, filas, [
        'SAT-ITM · ' + nombre,
        'Filtros: ' + F.textoResumen(e.meta, e.filtros).replace(/<[^>]+>/g, ''),
        'Metodologia: ' + (t.titulo || idMet) + ' — ' + (t.corto || ''),
        'Version de datos: ' + (e.meta.version || 's/v') + ' · origen: ' + e.origen,
        'Celdas con menos de ' + e.meta.suprimido_umbral + ' estudiantes suprimidas por proteccion de datos.'
      ]);
    };
  }
  E.conectarCSV = conectarCSV;

})(window);
