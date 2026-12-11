/* ==========================================================================
   SAT-ITM · predictivas.js
   Secciones Pronosticos, Riesgo, Alertas y Simulador.
   La logica pura esta en js/prediccion.js; aqui solo se dibuja.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var V = SAT.vistas = SAT.vistas || {};
  var P = SAT.prediccion, G = SAT.graficos, T = SAT.tablas, UI = SAT.ui, TM = SAT.TEMA;
  var el = UI.el, fmt = G.fmt;
  function $(id) { return document.getElementById(id); }
  function est() { return SAT.estado; }
  function pctP(p, d) { return p === null || p === undefined || isNaN(p) ? '—' : fmt.pct(100 * p, d === undefined ? 1 : d); }
  function nombrePrograma(i) { var p = est().meta.programas[i]; return p ? p.nombre : 'Programa ' + i; }
  function nombreFacultad(i) { var f = est().meta.facultades[i]; return f ? f.nombre : 'Facultad ' + i; }
  function nombreNivel(i) { var m = est().meta; return m.etiquetasNivel[i] || ('Nivel ' + i); }
  function nombreModalidad(i) { var m = est().meta.modalidades[i]; return m !== undefined ? m : '—'; }
  function sinDatos(cont, que) {
    cont.innerHTML = '';
    cont.appendChild(UI.aviso('atencion', 'Todavía no hay datos de ' + que + ' publicados. Esta sección se activará cuando lleguen.'));
  }

  /* =====================================================================
     PRONOSTICOS
     ===================================================================== */
  var sp = { nivel: 'institucional', facultad: null, id: 'ITM', cantidad: 'ausentes' };

  V.pronosticos = function () {
    var pron = est().pred.pronosticos, cont = $('pronostico-contenido');
    var av = $('pronostico-avisos'); av.innerHTML = '';
    if (!pron) { sinDatos(cont, 'pronóstico'); return; }
    av.appendChild(UI.aviso('atencion', '<b>Series cortas.</b> ' + UI.esc(pron.advertencia ||
      'Series cortas; los intervalos son anchos por honestidad estadística.') +
      ' Ningún pronóstico se muestra sin su intervalo: la cifra central es la más probable, no una promesa.'));
    var S = pron.series || [];
    var facs = S.filter(function (s) { return s.nivel === 'facultad'; });
    if (sp.facultad === null && facs.length) sp.facultad = String(facs[0].id);
    var serie = elegirSerie(S);
    cont.innerHTML = '';

    /* --- Controles --- */
    var controles = el('div', { clase: 'barra-herramientas' });
    controles.appendChild(el('div', { clase: 'campo' }, [el('span', { clase: 'campo__etiqueta', texto: 'Nivel' }),
      UI.segmentado([{ id: 'institucional', etiqueta: 'Institucional' }, { id: 'facultad', etiqueta: 'Facultad' },
        { id: 'programa', etiqueta: 'Programa' }], sp.nivel, function (v) {
          sp.nivel = v; sp.id = v === 'institucional' ? 'ITM' : null; V.pronosticos();
        }, 'Nivel del pronóstico')]));
    if (sp.nivel !== 'institucional') {
      var selF = el('select', { id: 'pr-facultad' });
      facs.forEach(function (f) { selF.appendChild(el('option', { value: String(f.id), texto: f.etiqueta })); });
      selF.value = sp.facultad;
      selF.addEventListener('change', function () { sp.facultad = selF.value; sp.id = null; V.pronosticos(); });
      controles.appendChild(el('div', { clase: 'campo' }, [el('label', { clase: 'campo__etiqueta', 'for': 'pr-facultad', texto: 'Facultad' }), selF]));
    }
    if (sp.nivel === 'programa') {
      var selP = el('select', { id: 'pr-programa' });
      programasDe(S, sp.facultad).forEach(function (s) {
        selP.appendChild(el('option', { value: String(s.id), texto: s.etiqueta + (s.confiabilidad === 'baja' ? ' · confiabilidad baja' : '') }));
      });
      if (serie) selP.value = String(serie.id);
      selP.addEventListener('change', function () { sp.id = selP.value; V.pronosticos(); });
      controles.appendChild(el('div', { clase: 'campo' }, [el('label', { clase: 'campo__etiqueta', 'for': 'pr-programa', texto: 'Programa' }), selP]));
    }
    controles.appendChild(el('div', { clase: 'campo empuja' }, [el('span', { clase: 'campo__etiqueta', texto: 'Mostrar' }),
      UI.segmentado([{ id: 'ausentes', etiqueta: 'Número de ausentes' }, { id: 'tasa', etiqueta: 'Tasa' }], sp.cantidad,
        function (v) { sp.cantidad = v; V.pronosticos(); }, 'Cantidad')]));
    cont.appendChild(controles);
    if (!serie) { cont.appendChild(UI.aviso('info', 'No hay series publicadas para esta selección.')); return; }

    var baja = serie.confiabilidad === 'baja';
    if (baja) {
      cont.appendChild(UI.aviso('atencion', '<b>Confiabilidad baja.</b> ' + UI.esc(serie.nota ||
        'El método no mejora al pronóstico ingenuo en el backtesting, su intervalo cubre poco o la serie tiene pocos casos.') + ' Se muestra atenuada.'));
    }
    var q = sp.cantidad, b = serie.pronostico[q], h = serie.historico[q];
    if (q === 'tasa' && pron.nota_tasa) cont.appendChild(UI.aviso('info', UI.esc(pron.nota_tasa)));
    if (pron.nota_cobertura) cont.appendChild(UI.aviso('info', '<b>Cobertura de los intervalos.</b> ' + UI.esc(pron.nota_cobertura)));
    if (sp.nivel === 'institucional' && q === 'ausentes' && est().pred.riesgo_agregado) {
      var e2 = V.estimacionesAusentes();
      cont.appendChild(el('div', { style: 'margin-bottom:16px' }, [UI.tarjeta({ titulo: 'Contraste con el modelo individual · ' + (e2.periodo || ''),
        cuerpo: V.nodoEstimaciones(e2) })]));
    }
    var unidad = q === 'tasa' ? '%' : '';
    var f = function (v) { return q === 'tasa' ? fmt.pct(v) : fmt.num(v); };

    var rej = el('div', { clase: 'rejilla rejilla--2-1' });
    var idG = 'g-pronostico';
    var titulo = (q === 'tasa' ? 'Tasa de ausentismo' : 'Ausentes') + ' · ' + serie.etiqueta;
    rej.appendChild(UI.tarjeta({ titulo: titulo,
      info: 'Línea sólida: lo observado. Línea punteada: la media pronosticada. Bandas: intervalos de predicción del 80 % (más oscura) y del 95 %. El semestre t se rotula con el semestre base: ausentes de t son los matriculados en t que no vuelven en t+1.',
      sub: 'Observado ' + pron.historia[0] + ' a ' + pron.historia[pron.historia.length - 1] + ' · pronóstico ' +
        pron.horizonte[0] + ' a ' + pron.horizonte[pron.horizonte.length - 1],
      acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG(idG, 'sat-itm_pronostico'); })],
      cuerpo: el('div', { clase: 'grafico grafico--alto', id: idG }) }));

    var h1 = 0;
    var lado = el('dl', { clase: 'lista-definiciones' }, [
      el('dt', { texto: 'Intervalo 80 %' }), el('dd', { texto: f(b.li80[h1]) + ' – ' + f(b.ls80[h1]) }),
      el('dt', { texto: 'Intervalo 95 %' }), el('dd', { texto: f(b.li95[h1]) + ' – ' + f(b.ls95[h1]) }),
      el('dt', { texto: 'Método' }), el('dd', { texto: nombreMetodo(serie.metodo) }),
      el('dt', {}, ['Error de backtesting ', UI.info('MASE: error absoluto medio escalado. Se compara con el MASE del pronóstico ingenuo estacional en el mismo backtesting: menor es mejor.')]),
      el('dd', { texto: 'MASE ' + fmt.dec(serie.backtest.mase, 2) + (typeof serie.backtest.mase_ingenuo === 'number' ? ' · ingenuo ' + fmt.dec(serie.backtest.mase_ingenuo, 2) : '') }),
      typeof serie.backtest.habilidad === 'number' ? el('dt', {}, ['Habilidad frente al ingenuo ', UI.info('1 − MASE del método ÷ MASE del pronóstico ingenuo estacional, ambos en el backtesting. Positiva: el método mejora al ingenuo; 0 o negativa: no lo mejora.')]) : null,
      typeof serie.backtest.habilidad === 'number' ? el('dd', { texto: fmt.pct(100 * serie.backtest.habilidad, 0) }) : null,
      el('dt', {}, ['Cobertura observada ', UI.info('Proporción de veces que el valor real cayó dentro del intervalo en el backtesting. Lo esperado es 80 % y 95 %.')]),
      el('dd', { texto: fmt.pct(100 * serie.backtest.cobertura80, 0) + ' (80 %) · ' + fmt.pct(100 * serie.backtest.cobertura95, 0) + ' (95 %)' }),
      el('dt', { texto: 'Confiabilidad' }), el('dd', {}, [insigniaConfiabilidad(serie.confiabilidad)])
    ]);
    rej.appendChild(UI.tarjeta({ titulo: 'Próximo semestre · ' + pron.horizonte[0], clase: baja ? '' : 'tarjeta--resaltada',
      cuerpo: [el('div', { clase: 'cifra-grande', texto: f(b.media[h1]) }),
        el('p', { clase: 'texto-3', style: 'margin:4px 0 16px', texto: q === 'tasa' ? 'tasa esperada' : 'ausentes esperados' }), lado] }));
    cont.appendChild(rej);
    G.abanico(idG, { periodos: pron.historia, horizonte: pron.horizonte, historico: h,
      media: b.media, li80: b.li80, ls80: b.ls80, li95: b.li95, ls95: b.ls95, unidad: unidad, atenuado: baja,
      titulo: titulo, sub: 'Pronóstico con intervalos de 80 % y 95 %' });

    /* --- Tabla del horizonte --- */
    var cols = ['Semestre', 'Media', 'Intervalo 80 %', 'Intervalo 95 %'];
    var filas = pron.horizonte.map(function (p, k) { return [p, f(b.media[k]), f(b.li80[k]) + ' – ' + f(b.ls80[k]), f(b.li95[k]) + ' – ' + f(b.ls95[k])]; });
    var tabla = el('div');
    T.dibuja(tabla, { columnas: cols, filas: filas });
    cont.appendChild(UI.tarjeta({ titulo: 'Horizonte de pronóstico', sub: 'A más distancia, más ancho el intervalo.',
      acciones: [UI.botonDescarga('CSV', function () {
        T.descargarCSV('sat-itm_pronostico', ['serie', 'nivel', 'semestre', 'cantidad', 'media', 'li80', 'ls80', 'li95', 'ls95', 'metodo', 'confiabilidad'],
          pron.horizonte.map(function (p, k) {
            return [serie.etiqueta, serie.nivel, p, q, b.media[k], b.li80[k], b.ls80[k], b.li95[k], b.ls95[k], serie.metodo, serie.confiabilidad];
          }), ['SAT-ITM · pronóstico de ausentes', 'Advertencia: ' + (pron.advertencia || ''),
            'Origen: ' + (est().pred.archivos.pronosticos || {}).ruta]);
      })], cuerpo: tabla }));

    /* --- Todas las series del nivel --- */
    var delNivel = sp.nivel === 'programa' ? programasDe(S, sp.facultad) : S.filter(function (s) { return s.nivel === sp.nivel; });
    if (delNivel.length > 1) {
      var t2 = el('div');
      T.dibuja(t2, { columnas: ['Serie', 'Media ' + pron.horizonte[0], 'Intervalo 80 %', 'Habilidad', 'Confiabilidad'],
        filas: delNivel.map(function (s) {
          var bb = s.pronostico[q];
          return [{ texto: s.etiqueta, clase: s.confiabilidad === 'baja' ? 'celda-suprimida' : '' },
            { texto: f(bb.media[0]), clase: s.confiabilidad === 'baja' ? 'celda-suprimida' : '' },
            f(bb.li80[0]) + ' – ' + f(bb.ls80[0]),
            typeof s.backtest.habilidad === 'number' ? fmt.pct(100 * s.backtest.habilidad, 0) : 'MASE ' + fmt.dec(s.backtest.mase, 2),
            { texto: etiquetaConfiabilidad(s.confiabilidad), clase: s.confiabilidad === 'baja' ? 'celda-suprimida' : '' }];
        }),
        leyenda: 'En gris, las series de confiabilidad baja: no mejoran al pronóstico ingenuo en el backtesting, su intervalo del 95 % cubrió menos del 80 % de las veces, o tienen pocos datos o menos de 10 ausentes en promedio.' });
      cont.appendChild(UI.tarjeta({ titulo: sp.nivel === 'programa' ? 'Programas de la facultad' : 'Todas las series del nivel',
        sub: 'Próximo semestre.', cuerpo: t2 }));
    }
    setTimeout(G.redimensionar, 20);
  };

  function elegirSerie(S) {
    if (sp.nivel === 'institucional') return S.filter(function (s) { return s.nivel === 'institucional'; })[0] || null;
    if (sp.nivel === 'facultad') return S.filter(function (s) { return s.nivel === 'facultad' && String(s.id) === String(sp.facultad); })[0] || null;
    var l = programasDe(S, sp.facultad);
    var s = l.filter(function (x) { return String(x.id) === String(sp.id); })[0] || l[0] || null;
    if (s) sp.id = String(s.id);
    return s;
  }
  function programasDe(S, fac) {
    return S.filter(function (s) { return s.nivel === 'programa' && String(P.facultadDeSerie(s, est().meta)) === String(fac); })
      .sort(function (a, b) { return String(a.etiqueta).localeCompare(String(b.etiqueta), 'es'); });
  }
  function nombreMetodo(m) {
    return { ets: 'Suavizamiento exponencial (ETS)', arima: 'ARIMA estacional', theta: 'Theta',
      combinacion: 'Combinación de métodos', ingenuo_estacional: 'Ingenuo estacional' }[m] || m;
  }
  V.nombreMetodo = nombreMetodo;
  function etiquetaConfiabilidad(c) { return { alta: 'Alta', media: 'Media', baja: 'Baja' }[c] || c; }
  function insigniaConfiabilidad(c) {
    var cl = c === 'baja' ? 'semaforo semaforo--naranja' : (c === 'media' ? 'semaforo semaforo--amarillo' : 'semaforo semaforo--verde');
    return el('span', { clase: cl, texto: etiquetaConfiabilidad(c) });
  }

  /* =====================================================================
     Dos estimaciones independientes de los ausentes del mismo semestre:
     modelo individual (suma de probabilidades) y pronostico de series.
     ===================================================================== */
  V.estimacionesAusentes = function () {
    var pred = est().pred, ra = pred.riesgo_agregado, pr = pred.pronosticos;
    var inst = pr && (pr.series || []).filter(function (s) { return s.nivel === 'institucional'; })[0];
    var periodo = ra ? ra.periodo_base : (pr ? pr.horizonte[0] : null);
    var modelo = ra ? P.icAusentesEsperados(ra, P.filtrarRiesgo(ra, null), true) : null;
    var serie = null;
    if (inst) {
      var h = Math.max(0, pr.horizonte.indexOf(periodo));
      var b = inst.pronostico.ausentes;
      serie = { media: b.media[h], li80: b.li80[h], ls80: b.ls80[h], li95: b.li95[h], ls95: b.ls95[h], periodo: pr.horizonte[h], nHist: pr.historia.length };
    }
    return { periodo: periodo, modelo: modelo, serie: serie, cmp: P.compararEstimaciones(modelo, serie),
      nModelo: ra ? (ra.total && ra.total.n) || P.agregarRiesgo(P.filtrarRiesgo(ra, null))[0].n : null,
      demoModelo: !!(pred.archivos.riesgo_agregado || {}).demo, demoSerie: !!(pred.archivos.pronosticos || {}).demo };
  };

  V.nodoEstimaciones = function (d) {
    function columna(titulo, cifra, lineas, demo) {
      return el('div', { clase: 'comparador__item' }, [
        el('span', { clase: 'texto-3' }, [titulo, demo ? el('span', { clase: 'insignia insignia--demo', style: 'margin-left:6px;height:20px', texto: 'Demostración' }) : null]),
        el('span', { clase: 'cifra-media', texto: cifra })].concat(lineas.map(function (t) { return el('span', { clase: 'texto-3 pequeno', style: 'display:block', texto: t }); })));
    }
    var m = d.modelo, s = d.serie;
    var cols = el('div', { clase: 'comparador', style: 'margin-top:0' }, [
      m ? columna('Modelo individual', fmt.num(m.media), [
        'IC 95 %: ' + fmt.num(m.li) + ' – ' + fmt.num(m.ls) + (m.metodo === 'aproximado' ? ' (aproximado)' : ''),
        'Suma de las probabilidades de ' + (d.nModelo ? fmt.num(d.nModelo) + ' ' : '') + 'matriculados'], d.demoModelo)
        : columna('Modelo individual', 'pendiente', ['Se publica con el riesgo de la cohorte.'], false),
      s ? columna('Pronóstico de series', fmt.num(s.media), [
        'IC 80 %: ' + fmt.num(s.li80) + ' – ' + fmt.num(s.ls80), 'IC 95 %: ' + fmt.num(s.li95) + ' – ' + fmt.num(s.ls95),
        'Proyección de ' + s.nHist + ' semestres de historia'], d.demoSerie)
        : columna('Pronóstico de series', 'pendiente', ['Se publica con los pronósticos.'], false)]);
    var texto;
    if (d.cmp) {
      var dif = fmt.num(Math.abs(d.cmp.diferencia)) + ' estudiantes (' + fmt.pct(100 * Math.abs(d.cmp.relativa), 0) + ')';
      texto = 'Son <b>dos métodos independientes</b>: uno suma el riesgo estimado de cada estudiante y el otro proyecta la serie histórica de ausentes. ' +
        (d.cmp.dentro80 ? 'Difieren en ' + dif + ' y <b>coinciden dentro del intervalo</b>: la cifra del modelo cae en el intervalo del 80 % del pronóstico. Que dos caminos distintos lleguen al mismo orden de magnitud da confianza.'
          : d.cmp.dentro95 ? 'Difieren en ' + dif + ' y <b>coinciden dentro del intervalo del 95 %</b> del pronóstico. Que dos caminos distintos lleguen al mismo orden de magnitud da confianza.'
          : 'Difieren en ' + dif + ', más de lo que cubre el intervalo del 95 % del pronóstico: conviene revisar ambas antes de usar una sola.') +
        (m && m.metodo === 'aproximado' ? ' El intervalo del modelo solo recoge el azar dado el modelo, no su error, y por eso es más estrecho.' : '');
    } else {
      texto = 'Cuando estén las dos cifras se mostrarán juntas: son dos métodos independientes para el mismo semestre.';
    }
    return el('div', {}, [cols, el('p', { clase: 'texto-2', style: 'margin-top:12px;font-size:13px;line-height:1.55', html: texto })]);
  };

  /** Bloque compacto de desempeño del modelo con y sin las salidas reglamentarias. */
  V.nodoDesempeno = function () {
    var m = est().pred.metricas;
    if (!m) return null;
    var x = V.metricasModelo(m).filter(function (q) { return q.id === 'recall_20'; })[0];
    if (!x) return null;
    var f = V.fmtMetrica;
    return el('div', { style: 'margin-top:20px;padding-top:16px;border-top:1px solid #E2E8F0' }, [
      el('div', { clase: 'kpi__etiqueta' }, ['Detección en el 20 % de mayor riesgo · prueba ' + m.prueba_final.periodo,
        UI.info('Qué parte de los estudiantes que no volvieron estaba en el 20 % que el modelo marcó como de mayor riesgo, con su intervalo de confianza del 95 %.')]),
      el('div', { clase: 'comparador', style: 'margin-top:8px' }, [
        el('div', { clase: 'comparador__item' }, [el('span', { clase: 'texto-3 pequeno', style: 'display:block', texto: 'Todos los casos' }),
          el('span', { clase: 'cifra-media', texto: f.valor(x.id, x.valor) }),
          el('span', { clase: 'texto-3 pequeno', style: 'display:block', texto: 'IC 95 %: ' + f.ic(x.id, x.ic95) })]),
        el('div', { clase: 'comparador__item' }, [el('span', { clase: 'texto-3 pequeno', style: 'display:block', texto: 'Sin salidas por bajo rendimiento o pérdida del derecho' }),
          el('span', { clase: 'cifra-media', texto: x.sin ? f.valor(x.id, x.sin.valor) : 'pendiente' }),
          el('span', { clase: 'texto-3 pequeno', style: 'display:block', texto: x.sin ? 'IC 95 %: ' + f.ic(x.id, x.sin.ic95) : 'Se publicará con su IC 95 %' })])]),
      el('p', { clase: 'texto-3 pequeno', style: 'margin-top:8px', texto: 'Parte de lo que el modelo anticipa son salidas que impone el reglamento académico.' })]);
  };

  /* =====================================================================
     RIESGO
     ===================================================================== */
  var metricaCalor = 'prob';

  V.riesgo = function () {
    var ra = est().pred.riesgo_agregado, cont = $('riesgo-contenido');
    var av = $('riesgo-avisos'); av.innerHTML = '';
    if (!ra) { sinDatos(cont, 'riesgo'); return; }
    $('riesgo-desc').textContent = 'Matriculados de ' + ra.periodo_base + ': riesgo estimado de no matricularse en ' +
      ra.periodo_objetivo + ', agregado por facultad, programa y nivel.';
    var filas = P.filtrarRiesgo(ra, est().filtros);
    var tot = P.agregarRiesgo(filas)[0];
    cont.innerHTML = '';
    if (!tot || !tot.n) { cont.appendChild(UI.aviso('info', 'No hay estudiantes puntuados con estos filtros.')); return; }
    var u = ra.umbrales || {};
    av.appendChild(UI.aviso('info', '<b>El semáforo es relativo:</b> ordena a los estudiantes por percentiles de la población (' + UI.esc(ra.definicion_umbrales || '') +
      '), así que siempre hay un 10 % en rojo, sea cual sea el riesgo absoluto. Los colores no son umbrales fijos de riesgo. ' +
      'En esta cohorte equivalen a probabilidades de ' + pctP(u.rojo, 0) + ' (rojo), ' + pctP(u.naranja, 0) + ' (naranja) y ' + pctP(u.amarillo, 0) + ' (amarillo). ' +
      'Es una estimación del modelo, no un diagnóstico individual. Los grupos con menos de ' + ((ra.supresion && ra.supresion.umbral) || est().meta.suprimido_umbral) + ' estudiantes no se publican.'));

    /* --- Indicadores --- */
    var kp = el('div', { clase: 'rejilla rejilla--4' });
    function k(et, v, pie, info) {
      return el('div', { clase: 'tarjeta kpi' }, [el('div', { clase: 'kpi__etiqueta' }, [et, info ? UI.info(info) : null]),
        el('div', { clase: 'kpi__valor', texto: v }), el('div', { clase: 'kpi__pie', texto: pie })]);
    }
    kp.appendChild(k('Estudiantes puntuados', fmt.num(tot.n), 'Matriculados de ' + ra.periodo_base + ' con los filtros'));
    var f0 = est().filtros, sinFiltros = f0.nivelAgregacion === 'institucional' || f0.nivelAgregacion === 'por_facultad' || f0.nivelAgregacion === 'por_programa';
    sinFiltros = sinFiltros && !f0.modalidadFiltrada && !f0.nivelFiltrado;
    var icE = P.icAusentesEsperados(ra, filas, sinFiltros);
    kp.appendChild(k('Ausentes esperados', fmt.num(icE.media), 'IC 95 %: ' + fmt.num(icE.li) + ' – ' + fmt.num(icE.ls) + (icE.metodo === 'aproximado' ? ' (aproximado)' : ''),
      'Suma de las probabilidades calibradas. Si el modelo está bien calibrado, es el número de estudiantes que se espera que no vuelvan. ' +
      'El intervalo aproxima solo el azar dado el modelo (varianza Poisson-binomial acotada por celdas); no incluye el error del propio modelo.'));
    kp.appendChild(k('Probabilidad media', pctP(tot.probMedia), 'Promedio ponderado por estudiantes'));
    kp.appendChild(k('En rojo o naranja', fmt.num(tot.rojo + tot.naranja), pctP((tot.rojo + tot.naranja) / tot.n) + ' de los puntuados'));
    cont.appendChild(kp);
    if (sinFiltros) {
      var est2 = V.estimacionesAusentes();
      cont.appendChild(el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Ausentes esperados de ' + (est2.periodo || '') + ': dos estimaciones',
        info: 'El modelo individual suma las probabilidades de cada matriculado. El pronóstico de series proyecta la historia de ausentes. Se calculan por caminos independientes.',
        cuerpo: V.nodoEstimaciones(est2) })]));
    }

    /* --- Distribucion por semaforo + por facultad --- */
    var rej = el('div', { clase: 'rejilla rejilla--1-2', style: 'margin-top:16px' });
    rej.appendChild(UI.tarjeta({ titulo: 'Distribución por semáforo', sub: 'Toda la población filtrada.',
      cuerpo: barraRiesgo(tot) }));
    var porFac = P.agregarRiesgo(filas, 'facultad').sort(function (a, b) { return b.probMedia - a.probMedia; });
    var idSF = 'g-riesgo-facultad';
    rej.appendChild(UI.tarjeta({ titulo: 'Semáforo por facultad', sub: 'Porcentaje de estudiantes en cada nivel de riesgo.',
      acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG(idSF, 'sat-itm_riesgo-facultad'); })],
      cuerpo: el('div', { clase: 'grafico', id: idSF }) }));
    cont.appendChild(rej);
    var val = { verde: [], amarillo: [], naranja: [], rojo: [] };
    porFac.forEach(function (g) { ['verde', 'amarillo', 'naranja', 'rojo'].forEach(function (s) { val[s].push(Math.round(1000 * g[s] / g.n) / 10); }); });
    G.barrasSemaforo(idSF, { categorias: porFac.map(function (g) { return nombreFacultad(g.clave); }), valores: val, porcentaje: true,
      titulo: 'Semáforo por facultad', sub: 'Cohorte ' + ra.periodo_base });

    /* --- Mapa de calor facultad x nivel --- */
    var idC = 'g-riesgo-calor';
    var selMet = UI.segmentado([{ id: 'prob', etiqueta: 'Probabilidad media' }, { id: 'alto', etiqueta: '% en rojo o naranja' }],
      metricaCalor, function (v) { metricaCalor = v; V.riesgo(); }, 'Métrica del mapa');
    cont.appendChild(UI.tarjeta({ titulo: 'Facultad × nivel', info: 'Cada celda agrega a los estudiantes de una facultad en un nivel del plan. Celda vacía: sin estudiantes publicables.',
      sub: 'Dónde se concentra el riesgo dentro de cada facultad.',
      acciones: [selMet, UI.botonDescarga('PNG', function () { G.descargarPNG(idC, 'sat-itm_riesgo-facultad-nivel'); })],
      cuerpo: el('div', { clase: 'grafico grafico--alto', id: idC }) }));
    var facsI = porFac.map(function (g) { return g.clave; });
    var nivelesI = []; filas.forEach(function (o) { if (nivelesI.indexOf(o.nivel) < 0) nivelesI.push(o.nivel); });
    nivelesI.sort(function (a, b) { return a - b; });
    var z = facsI.map(function (fa) {
      return nivelesI.map(function (nv) {
        var g = P.agregarRiesgo(filas.filter(function (o) { return o.facultad === fa && o.nivel === nv; }))[0];
        if (!g || !g.n) return null;
        return metricaCalor === 'prob' ? 100 * g.probMedia : 100 * (g.rojo + g.naranja) / g.n;
      });
    });
    G.mapaCalor(idC, { x: nivelesI.map(function (i) { return est().meta.etiquetasNivelCorta[i]; }),
      y: facsI.map(nombreFacultad), z: z, unidad: '%', min: 0,
      colores: TM.secuencialRiesgo,
      titulo: 'Riesgo por facultad y nivel', sub: metricaCalor === 'prob' ? 'Probabilidad media' : '% en rojo o naranja' });

    /* --- Ranking de programas --- */
    var porProg = P.agregarRiesgo(filas, 'programa').sort(function (a, b) { return b.esperados - a.esperados; });
    var idR = 'g-riesgo-ranking', top = porProg.slice(0, 15);
    var tabla = el('div');
    var cols = ['Programa', 'Facultad', 'Estudiantes', 'Prob. media', 'Rojo', 'Naranja', 'Amarillo', 'Verde', 'Ausentes esperados'];
    var facDeProg = {}; filas.forEach(function (o) { facDeProg[o.programa] = o.facultad; });
    T.dibuja(tabla, { columnas: cols, filas: porProg.map(function (g) {
      return [nombrePrograma(g.clave), { texto: nombreFacultad(facDeProg[g.clave]), clase: 'izq' }, fmt.num(g.n), pctP(g.probMedia),
        fmt.num(g.rojo), fmt.num(g.naranja), fmt.num(g.amarillo), fmt.num(g.verde), fmt.dec(g.esperados, 1)];
    }), leyenda: 'Ordenado por ausentes esperados: el número absoluto orienta dónde concentrar la atención; la probabilidad media, dónde es más intenso el riesgo.' });
    var rej2 = el('div', { clase: 'rejilla rejilla--2' });
    rej2.appendChild(UI.tarjeta({ titulo: 'Programas con más ausentes esperados', sub: 'Los 15 primeros.',
      acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG(idR, 'sat-itm_riesgo-ranking'); })],
      cuerpo: el('div', { clase: 'grafico grafico--alto', id: idR }) }));
    rej2.appendChild(UI.tarjeta({ titulo: 'Todos los programas', sub: porProg.length + ' programas con los filtros activos.',
      acciones: [UI.botonDescarga('CSV', function () {
        T.descargarCSV('sat-itm_riesgo-programas', ['programa', 'facultad', 'estudiantes', 'prob_media', 'rojo', 'naranja', 'amarillo', 'verde', 'ausentes_esperados'],
          porProg.map(function (g) { return [nombrePrograma(g.clave), nombreFacultad(facDeProg[g.clave]), g.n, Math.round(g.probMedia * 10000) / 10000, g.rojo, g.naranja, g.amarillo, g.verde, Math.round(g.esperados * 100) / 100]; }),
          ['SAT-ITM · riesgo agregado ' + ra.periodo_base + ' → ' + ra.periodo_objetivo,
           'Filtros: ' + SAT.filtros.textoResumen(est().meta, est().filtros).replace(/<[^>]+>/g, ''),
           'Origen: ' + (est().pred.archivos.riesgo_agregado || {}).ruta]);
      })], cuerpo: el('div', { style: 'max-height:440px;overflow:auto' }, [tabla]) }));
    cont.appendChild(rej2);
    G.barrasH(idR, { categorias: top.map(function (g) { return nombrePrograma(g.clave); }), valores: top.map(function (g) { return g.esperados; }),
      formatoEtiqueta: function (p) { return fmt.dec(p.value, 0); }, formatoEje: function (v) { return fmt.num(v); },
      tooltip: function (p) { var g = top[p.dataIndex]; return '<b>' + p.name + '</b><br>' + fmt.dec(g.esperados, 1) + ' ausentes esperados<br>' + fmt.num(g.n) + ' estudiantes · prob. media ' + pctP(g.probMedia); },
      titulo: 'Programas con más ausentes esperados', sub: 'Cohorte ' + ra.periodo_base });
    setTimeout(G.redimensionar, 20);
  };

  function barraRiesgo(g) {
    var orden = ['rojo', 'naranja', 'amarillo', 'verde'];
    var barra = el('div', { clase: 'barra-riesgo', role: 'img', 'aria-label': orden.map(function (s) {
      return TM.riesgoTexto[s] + ' ' + pctP(g[s] / g.n, 0); }).join(', ') });
    orden.forEach(function (s) {
      if (!g[s]) return;
      barra.appendChild(el('span', { style: 'width:' + (100 * g[s] / g.n) + '%;background:' + TM.riesgo[s] }));
    });
    var ley = el('div', { clase: 'leyenda-riesgo' });
    orden.forEach(function (s) {
      ley.appendChild(el('div', { clase: 'leyenda-riesgo__item' }, [UI.semaforo(s, true),
        el('b', { texto: fmt.num(g[s]) }), el('span', { texto: pctP(g[s] / g.n) })]));
    });
    return el('div', {}, [barra, ley]);
  }
  V.barraRiesgo = barraRiesgo;

  /* =====================================================================
     ALERTAS: lista protegida. Solo en memoria; se borra al salir.
     ===================================================================== */
  var al = { caja: null, cajaInfo: null, filas: null, meta: null, orden: { col: 'prob', dir: -1 }, pagina: 0,
    filtro: { texto: '', facultad: '', programa: '', nivel: '', semaforos: [] } };
  var POR_PAGINA = 50;

  V.alertas = function () {
    var cont = $('alertas-contenido');
    if (al.filas) { pintarLista(); return; }
    $('alertas-acciones').innerHTML = '';
    cont.innerHTML = '';
    cont.appendChild(UI.esqueleto(200));
    P.cargarCaja().then(function (r) {
      al.cajaInfo = r;
      al.caja = r ? r.datos : null;
      marcaOrigenLista(r);
      pintarCandado();
    });
  };

  function marcaOrigenLista(r) {
    var ins = document.querySelector('[data-origen="lista"]');
    if (!ins) return;
    ins.className = 'insignia' + (r && r.demo ? ' insignia--demo' : '');
    ins.textContent = !r ? 'Sin lista publicada' : (r.demo ? 'Datos de demostración' : 'Cifrada');
    ins.hidden = false;
  }

  function pintarCandado() {
    var cont = $('alertas-contenido');
    cont.innerHTML = '';
    if (!al.caja) { sinDatos(cont, 'la lista de alertas'); return; }
    var entrada = el('input', { type: 'password', id: 'clave-lista', autocomplete: 'off', spellcheck: 'false',
      'aria-describedby': 'ayuda-clave error-clave', required: true });
    var error = el('p', { clase: 'mensaje-error', id: 'error-clave', role: 'alert', 'aria-live': 'assertive' });
    var boton = el('button', { type: 'submit', clase: 'boton boton--primario boton--grande boton--bloque', texto: 'Desbloquear' });
    var form = el('form', { novalidate: true }, [
      el('div', { clase: 'campo' }, [el('label', { clase: 'campo__etiqueta', 'for': 'clave-lista', texto: 'Contraseña' }), entrada,
        el('span', { clase: 'campo__ayuda', id: 'ayuda-clave', texto: 'La lista se descifra en este navegador. Nada se envía a ningún servidor ni se guarda.' })]),
      error, boton]);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!entrada.value) { error.textContent = 'Escriba la contraseña.'; entrada.focus(); return; }
      boton.disabled = true; boton.textContent = 'Verificando…'; error.textContent = '';
      var clave = entrada.value;
      entrada.value = '';
      P.descifrar(al.caja, clave).then(function (lista) {
        clave = null;
        al.meta = { periodo_base: lista.periodo_base, periodo_objetivo: lista.periodo_objetivo, version: lista.version };
        al.filas = P.filasLista(lista);
        al.pagina = 0;
        pintarLista();
      }, function (e) {
        clave = null;
        boton.disabled = false; boton.textContent = 'Desbloquear';
        error.textContent = e && e.codigo === 'contrasena' ? 'La contraseña no es correcta.' : (e && e.message ? e.message : 'No se pudo abrir la lista.');
        entrada.focus();
      });
    });
    var tarjeta = el('div', { clase: 'tarjeta desbloqueo' }, [el('div', { clase: 'tarjeta__cuerpo' }, [
      el('div', { clase: 'desbloqueo__icono' }, [UI.icono('candado')]),
      el('h2', { texto: 'Lista protegida' }),
      el('p', { clase: 'texto-3', style: 'margin-top:8px', texto: 'Contiene códigos internos de estudiantes con su nivel de riesgo. Solo personal autorizado.' }),
      form])]);
    cont.appendChild(tarjeta);
    if (al.cajaInfo && al.cajaInfo.demo) {
      cont.appendChild(el('p', { clase: 'texto-3', style: 'text-align:center;margin-top:-16px',
        texto: 'Archivo de demostración: todos los registros son simulados.' }));
    }
    setTimeout(function () { entrada.focus(); }, 30);
  }

  /** Borra la lista de la memoria. Se llama al salir de la seccion. */
  V.salirAlertas = function () {
    if (al.filas) { al.filas.length = 0; }
    al.filas = null; al.meta = null; al.caja = null; al.pagina = 0;
    al.filtro = { texto: '', facultad: '', programa: '', nivel: '', semaforos: [] };
    var c = $('alertas-contenido'); if (c) c.innerHTML = '';
    var a = $('alertas-acciones'); if (a) a.innerHTML = '';
  };

  function filtrarLista() {
    var f = al.filtro, txt = f.texto.trim().toUpperCase();
    var l = al.filas.filter(function (o) {
      if (txt && String(o.codigo).toUpperCase().indexOf(txt) < 0) return false;
      if (f.facultad !== '' && String(o.facultad) !== f.facultad) return false;
      if (f.programa !== '' && String(o.programa) !== f.programa) return false;
      if (f.nivel !== '' && String(o.nivel) !== f.nivel) return false;
      if (f.semaforos.length && f.semaforos.indexOf(o.semaforo) < 0) return false;
      return true;
    });
    var c = al.orden.col, d = al.orden.dir;
    l.sort(function (a, b) {
      var x = a[c], y = b[c];
      if (c === 'programa') { x = nombrePrograma(x); y = nombrePrograma(y); }
      if (typeof x === 'string') return d * x.localeCompare(y, 'es');
      return d * (x - y);
    });
    return l;
  }

  function pintarLista() {
    var cont = $('alertas-contenido');
    var acc = $('alertas-acciones');
    acc.innerHTML = '';
    var cerrar = el('button', { type: 'button', clase: 'boton', texto: 'Cerrar y borrar de la memoria' });
    cerrar.addEventListener('click', function () { V.salirAlertas(); V.alertas(); });
    acc.appendChild(UI.botonDescarga('Descargar CSV', descargarLista, { clase: 'boton' }));
    acc.appendChild(cerrar);

    cont.innerHTML = '';
    var cuentas = { rojo: 0, naranja: 0, amarillo: 0, verde: 0 };
    al.filas.forEach(function (o) { if (cuentas[o.semaforo] !== undefined) cuentas[o.semaforo]++; });
    cont.appendChild(UI.aviso('atencion', '<b>Uso confidencial.</b> Lista de ' + fmt.num(al.filas.length) + ' estudiantes, cohorte ' +
      UI.esc(al.meta.periodo_base) + ', riesgo de ausencia en ' + UI.esc(al.meta.periodo_objetivo) +
      '. Se muestra solo el código interno. Los factores son los de mayor contribución al riesgo en el modelo: orientan la conversación, no son causas. Al salir de esta sección la lista se borra de la memoria.'));

    /* --- Herramientas --- */
    var meta = est().meta;
    var bar = el('div', { clase: 'barra-herramientas', style: 'margin-top:16px' });
    var busca = el('input', { type: 'search', id: 'al-busca', placeholder: 'EST-000123', value: al.filtro.texto, autocomplete: 'off' });
    busca.addEventListener('input', UI.debounce(function () { al.filtro.texto = busca.value; al.pagina = 0; pintarTabla(); }, 150));
    bar.appendChild(el('div', { clase: 'campo' }, [el('label', { clase: 'campo__etiqueta', 'for': 'al-busca', texto: 'Buscar por código' }), busca]));
    var facs = unicos('facultad'), progs = unicos('programa'), nivs = unicos('nivel');
    var selF = selector('al-fac', 'Facultad', facs, nombreFacultad, al.filtro.facultad, function (v) { al.filtro.facultad = v; al.filtro.programa = ''; al.pagina = 0; pintarLista(); });
    var progsVis = progs.filter(function (p) {
      return al.filtro.facultad === '' || al.filas.some(function (o) { return o.programa === p && String(o.facultad) === al.filtro.facultad; });
    });
    var selP = selector('al-prog', 'Programa', progsVis, nombrePrograma, al.filtro.programa, function (v) { al.filtro.programa = v; al.pagina = 0; pintarTabla(); });
    var selN = selector('al-niv', 'Nivel', nivs, function (i) { return meta.etiquetasNivel[i] || i; }, al.filtro.nivel, function (v) { al.filtro.nivel = v; al.pagina = 0; pintarTabla(); });
    bar.appendChild(selF); bar.appendChild(selP); bar.appendChild(selN);
    var grupoS = el('div', { clase: 'campo' }, [el('span', { clase: 'campo__etiqueta', texto: 'Semáforo' })]);
    var chips = el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap', role: 'group', 'aria-label': 'Filtrar por semáforo' });
    ['rojo', 'naranja', 'amarillo', 'verde'].forEach(function (s) {
      var b = el('button', { type: 'button', clase: 'chip', 'aria-pressed': String(al.filtro.semaforos.indexOf(s) >= 0),
        texto: TM.riesgoTexto[s] + ' · ' + fmt.num(cuentas[s]) });
      b.addEventListener('click', function () {
        var k = al.filtro.semaforos.indexOf(s);
        if (k >= 0) al.filtro.semaforos.splice(k, 1); else al.filtro.semaforos.push(s);
        b.setAttribute('aria-pressed', String(k < 0));
        al.pagina = 0; pintarTabla();
      });
      chips.appendChild(b);
    });
    grupoS.appendChild(chips);
    bar.appendChild(grupoS);
    cont.appendChild(bar);
    cont.appendChild(el('div', { id: 'al-tabla' }));
    pintarTabla();
  }

  function unicos(col) {
    var v = []; al.filas.forEach(function (o) { if (v.indexOf(o[col]) < 0) v.push(o[col]); });
    return v.sort(function (a, b) { return a - b; });
  }
  function selector(id, etiqueta, valores, nombre, actual, alCambiar) {
    var s = el('select', { id: id });
    s.appendChild(el('option', { value: '', texto: 'Todos' }));
    valores.map(function (v) { return { v: v, n: String(nombre(v)) }; })
      .sort(function (a, b) { return a.n.localeCompare(b.n, 'es', { numeric: true }); })
      .forEach(function (o) { s.appendChild(el('option', { value: String(o.v), texto: o.n })); });
    s.value = actual;
    s.addEventListener('change', function () { alCambiar(s.value); });
    return el('div', { clase: 'campo' }, [el('label', { clase: 'campo__etiqueta', 'for': id, texto: etiqueta }), s]);
  }

  var COLS_LISTA = [
    { id: 'codigo', texto: 'Código' }, { id: 'programa', texto: 'Programa' }, { id: 'nivel', texto: 'Nivel' },
    { id: 'prob', texto: 'Probabilidad' }, { id: 'semaforo', texto: 'Semáforo', sinOrden: true },
    { id: 'percentil', texto: 'Percentil' }, { id: 'factores', texto: 'Factores principales', sinOrden: true }
  ];

  function pintarTabla() {
    var cont = $('al-tabla'); if (!cont) return;
    var l = filtrarLista();
    var paginas = Math.max(1, Math.ceil(l.length / POR_PAGINA));
    if (al.pagina >= paginas) al.pagina = paginas - 1;
    var vis = l.slice(al.pagina * POR_PAGINA, (al.pagina + 1) * POR_PAGINA);
    var meta = est().meta;
    var tabla = el('table', { clase: 'tabla' });
    tabla.appendChild(el('caption', { clase: 'solo-lectores', texto: 'Estudiantes en riesgo, ' + l.length + ' resultados' }));
    var trh = el('tr');
    COLS_LISTA.forEach(function (c) {
      var th = el('th', { scope: 'col', clase: (c.id === 'codigo' || c.id === 'programa' || c.id === 'factores' || c.id === 'semaforo') ? 'izq' : null });
      if (c.sinOrden) { th.textContent = c.texto; }
      else {
        th.setAttribute('aria-sort', al.orden.col === c.id ? (al.orden.dir > 0 ? 'ascending' : 'descending') : 'none');
        var b = el('button', { type: 'button', texto: c.texto + (al.orden.col === c.id ? (al.orden.dir > 0 ? ' ↑' : ' ↓') : '') });
        b.addEventListener('click', function () {
          al.orden = { col: c.id, dir: al.orden.col === c.id ? -al.orden.dir : (c.id === 'prob' || c.id === 'percentil' ? -1 : 1) };
          pintarTabla();
          var nb = document.querySelector('#al-tabla th[aria-sort="' + (al.orden.dir > 0 ? 'ascending' : 'descending') + '"] button');
          if (nb) nb.focus();
        });
        th.appendChild(b);
      }
      trh.appendChild(th);
    });
    tabla.appendChild(el('thead', {}, [trh]));
    var tb = el('tbody');
    vis.forEach(function (o) {
      var pista = el('span', { clase: 'barra-prob__pista' }, [el('span', { style: 'width:' + Math.round(100 * o.prob) + '%;background:' + (TM.riesgo[o.semaforo] || TM.texto3) })]);
      tb.appendChild(el('tr', {}, [
        el('th', { scope: 'row', clase: 'codigo', texto: o.codigo }),
        el('td', { clase: 'izq' }, [el('div', { texto: nombrePrograma(o.programa) }),
          el('div', { clase: 'texto-3 pequeno', texto: nombreFacultad(o.facultad) + ' · ' + nombreModalidad(o.modalidad) })]),
        el('td', { texto: meta.etiquetasNivelCorta[o.nivel] !== undefined ? meta.etiquetasNivelCorta[o.nivel] : String(o.nivel) }),
        el('td', {}, [el('span', { clase: 'barra-prob' }, [pista, el('span', { texto: pctP(o.prob) })])]),
        el('td', { clase: 'izq' }, [UI.semaforo(o.semaforo)]),
        el('td', { texto: fmt.dec(o.percentil, 1) }),
        el('td', { clase: 'factores' }, [el('ul', {}, (o.factores || []).map(function (x) { return el('li', { texto: x }); }))])
      ]));
    });
    tabla.appendChild(tb);
    cont.innerHTML = '';
    if (!l.length) { cont.appendChild(el('p', { clase: 'sin-dato', texto: 'Ningún estudiante coincide con la búsqueda.' })); return; }
    var envL = el('div', { clase: 'tabla-envoltura' }, [tabla]);
    cont.appendChild(envL);
    T.marcarDesplazable(envL);
    var ant = el('button', { type: 'button', clase: 'boton boton--pequeno', texto: 'Anterior' });
    var sig = el('button', { type: 'button', clase: 'boton boton--pequeno', texto: 'Siguiente' });
    ant.disabled = al.pagina === 0; sig.disabled = al.pagina >= paginas - 1;
    ant.addEventListener('click', function () { al.pagina--; pintarTabla(); });
    sig.addEventListener('click', function () { al.pagina++; pintarTabla(); });
    cont.appendChild(el('div', { clase: 'paginacion' }, [
      el('span', { role: 'status', texto: fmt.num(l.length) + ' de ' + fmt.num(al.filas.length) + ' estudiantes · página ' + (al.pagina + 1) + ' de ' + paginas }),
      el('div', { style: 'display:flex;gap:6px' }, [ant, sig])]));
  }

  function descargarLista() {
    if (!al.filas) return;
    var l = filtrarLista();
    T.descargarCSV('sat-itm_alertas_' + (al.meta.periodo_base || ''),
      ['codigo', 'facultad', 'programa', 'modalidad', 'nivel', 'probabilidad', 'semaforo', 'percentil', 'factor_1', 'factor_2', 'factor_3'],
      l.map(function (o) {
        var f = o.factores || [];
        return [o.codigo, nombreFacultad(o.facultad), nombrePrograma(o.programa), nombreModalidad(o.modalidad),
          est().meta.etiquetasNivelCorta[o.nivel], o.prob, o.semaforo, o.percentil, f[0] || '', f[1] || '', f[2] || ''];
      }), ['USO CONFIDENCIAL · SAT-ITM · lista de alertas ' + al.meta.periodo_base + ' → ' + al.meta.periodo_objetivo,
        'Los factores son contribuciones al riesgo en el modelo, no causas.', 'No reenviar ni publicar.']);
  }

  /* =====================================================================
     SIMULADOR
     ===================================================================== */
  var sim = { valores: null, referencia: null };

  V.simulador = function () {
    var m = est().pred.simulador, cont = $('simulador-contenido');
    if (!m) { sinDatos(cont, 'simulador'); return; }
    if (!sim.valores) reiniciarSim(m);
    var btn = $('sim-reiniciar');
    btn.onclick = function () { reiniciarSim(m); V.simulador(); };
    cont.innerHTML = '';
    var rej = el('div', { clase: 'rejilla rejilla--2-1' });
    var form = el('div', { clase: 'sim-variables' });
    m.variables.forEach(function (v) { form.appendChild(controlVariable(m, v)); });
    rej.appendChild(UI.tarjeta({ titulo: 'Perfil del estudiante', sub: 'Mueva los valores: el resultado se actualiza al instante.', cuerpo: form }));
    var res = el('div', { id: 'sim-resultado' });
    var t = UI.tarjeta({ titulo: 'Riesgo estimado', info: 'Probabilidad calibrada de no matricularse el semestre siguiente, según el modelo. El semáforo usa los mismos umbrales que la lista de alertas.', cuerpo: res, clase: 'tarjeta--resaltada' });
    t.style.alignSelf = 'start'; t.style.position = 'sticky'; t.style.top = '72px';
    rej.appendChild(t);
    cont.appendChild(rej);
    var idS = 'g-sim-sensibilidad';
    cont.appendChild(UI.tarjeta({ titulo: 'Cuánto cambia el riesgo al mover cada variable',
      info: 'Para cada variable editable se recorre todo su rango, dejando las demás en el perfil actual. La barra va del riesgo mínimo al máximo alcanzable; la marca negra es el perfil actual. Describe el modelo, no efectos causales.',
      sub: 'Rango de la probabilidad, de mayor a menor influencia sobre este perfil.',
      acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG(idS, 'sat-itm_simulador-sensibilidad'); })],
      cuerpo: el('div', { clase: 'grafico', id: idS }) }));
    cont.appendChild(verificacion(m));
    actualizarSim();
  };

  function reiniciarSim(m) {
    sim.valores = {};
    m.variables.forEach(function (v) { sim.valores[v.id] = v.defecto; });
    sim.referencia = P.probabilidad(m, sim.valores);
  }

  function formatoVar(v, x) {
    if (x === null || x === undefined) return 'Sin dato';
    if (v.tipo === 'binaria') return x ? 'Sí' : 'No';
    if (v.tipo === 'categorica') return (v.categorias || [])[x] !== undefined ? v.categorias[x] : String(x);
    var d = (String(v.paso || 1).split('.')[1] || '').length;
    return fmt.dec(+x, d);
  }

  function controlVariable(m, v) {
    var id = 'sim-' + v.id;
    var valor = el('span', { clase: 'sim-var__valor', texto: formatoVar(v, sim.valores[v.id]) });
    var cab = el('div', { clase: 'sim-var__cabeza' }, [el('label', { 'for': id, texto: v.etiqueta }), valor]);
    var caja = el('div', { clase: 'sim-var' + (v.editable === false ? ' sim-var--bloqueada' : '') }, [cab]);
    function poner(x) { sim.valores[v.id] = x; valor.textContent = formatoVar(v, x); actualizarSim(); }
    var ctl;
    if (v.tipo === 'binaria') {
      ctl = UI.segmentado([{ id: 0, etiqueta: 'No' }, { id: 1, etiqueta: 'Sí' }], sim.valores[v.id], function (x) { poner(x); }, v.etiqueta, v.editable === false);
      ctl.id = id;
    } else if (v.tipo === 'categorica') {
      ctl = el('select', { id: id });
      (v.categorias || []).forEach(function (c, i) {
        var val = (c && typeof c === 'object') ? c.valor : i, etq = (c && typeof c === 'object') ? c.etiqueta : c;
        ctl.appendChild(el('option', { value: String(val), texto: etq }));
      });
      ctl.value = String(sim.valores[v.id]);
      ctl.disabled = v.editable === false;
      ctl.addEventListener('change', function () { poner(+ctl.value); });
    } else {
      var actual = sim.valores[v.id];
      ctl = el('input', { type: 'range', id: id, min: String(v.min), max: String(v.max), step: String(v.paso || 1),
        value: String(actual === null || actual === undefined ? v.defecto : actual) });
      ctl.disabled = v.editable === false || actual === null || actual === undefined;
      ctl.addEventListener('input', function () { poner(+ctl.value); });
      if (v.editable !== false) {
        var nulo = el('input', { type: 'checkbox', id: id + '-nulo' });
        nulo.checked = actual === null || actual === undefined;
        nulo.addEventListener('change', function () {
          ctl.disabled = nulo.checked;
          poner(nulo.checked ? null : +ctl.value);
        });
        caja.appendChild(ctl);
        caja.appendChild(el('label', { clase: 'casilla', style: 'padding:0' }, [nulo, el('span', { clase: 'sim-var__nota', texto: 'Sin dato (por ejemplo, primer semestre sin historial)' })]));
        return caja;
      }
    }
    caja.appendChild(ctl);
    if (v.editable === false) caja.appendChild(el('span', { clase: 'sim-var__nota', texto: 'Variable protegida: fija en su valor de referencia.' }));
    return caja;
  }

  function actualizarSim() {
    var m = est().pred.simulador, res = $('sim-resultado');
    if (!m || !res) return;
    var p = P.probabilidad(m, sim.valores);
    var s = P.semaforo(p, m.umbrales);
    var dif = p - sim.referencia;
    res.innerHTML = '';
    res.appendChild(el('div', { clase: 'medidor' }, [
      el('div', { clase: 'cifra-grande', texto: pctP(p), 'aria-live': 'polite' }),
      el('div', { style: 'margin-top:8px' }, [UI.semaforo(s)]),
      el('p', { clase: 'texto-3', style: 'margin-top:12px', texto: Math.abs(dif) < 0.0005 ? 'Igual al perfil de referencia (' + pctP(sim.referencia) + ').'
        : (dif > 0 ? '+' : '−') + fmt.dec(Math.abs(100 * dif), 1) + ' pp frente al perfil de referencia (' + pctP(sim.referencia) + ').' })]));
    res.appendChild(escalaUmbrales(p, m.umbrales));
    var sens = P.sensibilidad(m, sim.valores);
    var vfmt = {}; m.variables.forEach(function (v) { vfmt[v.id] = v; });
    G.tornado('g-sim-sensibilidad', {
      categorias: sens.map(function (x) { return x.etiqueta; }),
      minimos: sens.map(function (x) { return 100 * x.min; }),
      rangos: sens.map(function (x) { return 100 * (x.max - x.min); }),
      actual: sens.map(function (x, i) { return [100 * p, i]; }),
      referencia: 100 * p,
      textos: sens.map(function (x) {
        return 'Mínimo ' + pctP(x.min) + ' con ' + formatoVar(vfmt[x.id], x.valorMin) + '<br>Máximo ' + pctP(x.max) +
          ' con ' + formatoVar(vfmt[x.id], x.valorMax) + '<br>Rango: ' + fmt.dec(100 * x.rango, 1) + ' pp';
      }),
      titulo: 'Sensibilidad del riesgo por variable', sub: 'Perfil simulado · riesgo actual ' + pctP(p)
    });
  }

  function escalaUmbrales(p, u) {
    var tramos = [{ s: 'verde', a: 0, b: u.amarillo }, { s: 'amarillo', a: u.amarillo, b: u.naranja },
      { s: 'naranja', a: u.naranja, b: u.rojo }, { s: 'rojo', a: u.rojo, b: 1 }];
    var barra = el('div', { style: 'position:relative;margin-top:16px' });
    var b = el('div', { clase: 'barra-riesgo', 'aria-hidden': 'true' });
    tramos.forEach(function (t) { b.appendChild(el('span', { style: 'width:' + (100 * (t.b - t.a)) + '%;background:' + TM.riesgo[t.s] + ';opacity:.85' })); });
    barra.appendChild(b);
    barra.appendChild(el('div', { 'aria-hidden': 'true', style: 'position:absolute;top:-4px;width:3px;height:20px;border-radius:2px;background:' + TM.texto +
      ';left:calc(' + Math.min(99.5, 100 * p) + '% - 1px)' }));
    var marcas = el('div', { clase: 'pequeno texto-3', style: 'display:flex;justify-content:space-between;margin-top:6px' }, [
      el('span', { texto: '0 %' }), el('span', { texto: 'umbrales ' + pctP(u.amarillo, 0) + ' · ' + pctP(u.naranja, 0) + ' · ' + pctP(u.rojo, 0) }), el('span', { texto: '100 %' })]);
    barra.appendChild(marcas);
    return barra;
  }

  function verificacion(m) {
    var r = P.verificarCasos(m);
    if (!r.length) return el('div');
    var ok = r.filter(function (x) { return x.ok; }).length;
    var maxErr = r.reduce(function (a, x) { return Math.max(a, x.error === null ? Infinity : x.error); }, 0);
    var tabla = el('div');
    T.dibuja(tabla, { columnas: ['Perfil de prueba', 'Esperado (cálculo del modelo)', 'Obtenido en el navegador', 'Diferencia'],
      filas: r.map(function (x) { return [x.perfil, x.esperado === null ? '—' : x.esperado.toFixed(6), x.obtenido.toFixed(6),
        { texto: x.error === null ? '—' : x.error.toExponential(1), clase: x.ok ? '' : 'celda-no-publicable' }]; }) });
    var det = el('details', { clase: 'tarjeta', style: 'margin-top:16px' }, [
      el('summary', { style: 'padding:16px 24px;cursor:pointer;font-weight:600;font-size:14px',
        texto: (ok === r.length ? 'Verificación: ' : 'Atención: ') + ok + ' de ' + r.length + ' perfiles de prueba coinciden con el modelo original (error máximo ' +
          (isFinite(maxErr) ? maxErr.toExponential(1) : '—') + ')' }),
      el('div', { clase: 'tarjeta__cuerpo' }, [tabla])]);
    return det;
  }

})(window);
