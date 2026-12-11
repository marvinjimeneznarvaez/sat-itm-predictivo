/* ==========================================================================
   SAT-ITM · metodologia.js
   Pagina de Metodologia: definiciones y criterios de calculo, ficha del
   modelo (metricas con IC 95 %, curvas, desempeno en nivel 1, diseno de
   experimentos, importancia), metodo de pronostico y limitaciones de la v1.
   Todas las cifras se leen de los JSON publicados; ninguna se escribe a mano.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var V = SAT.vistas = SAT.vistas || {};
  var G = SAT.graficos, T = SAT.tablas, UI = SAT.ui, TM = SAT.TEMA;
  var el = UI.el, fmt = G.fmt;
  function $(id) { return document.getElementById(id); }
  function p100(v, d) { return v === null || v === undefined ? '—' : fmt.pct(100 * v, d === undefined ? 1 : d); }
  function d3(v) { return v === null || v === undefined ? '—' : fmt.dec(v, 3); }
  function seccion(id, titulo, hijos) {
    return el('section', { id: id, clase: 'seccion', 'aria-labelledby': id + '-t' },
      [el('h2', { id: id + '-t', texto: titulo, style: 'font-size:18px;margin:8px 0 16px' })].concat(hijos));
  }
  function prosa(html) { return el('div', { clase: 'prosa', html: html }); }

  var OBJETIVOS = { ausencia_t1: 'Ausencia en el semestre siguiente', desercion: 'Deserción (dos semestres sin matrícula)' };

  V.metodologia = function () {
    var cont = $('metodologia-contenido');
    if (cont.getAttribute('data-listo') === '1') { setTimeout(G.redimensionar, 20); return; }
    cont.innerHTML = '';
    var e = SAT.estado, pred = e.pred;
    var indice = el('nav', { clase: 'indice-metodologia', 'aria-label': 'Contenido de la página' }, [
      el('a', { href: '#/metodologia', 'data-ancla': 'm-limitaciones', texto: 'Limitaciones de la v1' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-definiciones', texto: 'Definiciones' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-tratamientos', texto: 'Criterios de cálculo' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-modelo', texto: 'Ficha del modelo' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-experimento', texto: 'Diseño de experimentos' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-pronostico', texto: 'Pronóstico' }),
      el('a', { href: '#/metodologia', 'data-ancla': 'm-datos', texto: 'Protección de datos' })]);
    indice.addEventListener('click', function (ev) {
      var a = ev.target.closest('a[data-ancla]');
      if (!a) return;
      ev.preventDefault();
      var d = $(a.getAttribute('data-ancla'));
      if (d) { d.scrollIntoView({ behavior: 'smooth', block: 'start' }); d.setAttribute('tabindex', '-1'); d.focus({ preventScroll: true }); }
    });
    var cuerpo = el('div');
    var rej = el('div', { clase: 'rejilla', style: 'grid-template-columns:200px minmax(0,1fr);align-items:start;gap:32px' }, [indice, cuerpo]);
    cont.appendChild(rej);
    if (global.innerWidth < 960) rej.style.gridTemplateColumns = 'minmax(0,1fr)';

    cuerpo.appendChild(limitaciones(pred));
    cuerpo.appendChild(definiciones(e));
    cuerpo.appendChild(tratamientos(e));
    var graficos = [];
    cuerpo.appendChild(fichaModelo(pred, graficos));
    cuerpo.appendChild(experimento(pred, graficos));
    cuerpo.appendChild(pronostico(pred));
    cuerpo.appendChild(proteccion(e));
    graficos.forEach(function (f) { f(); });
    cont.setAttribute('data-listo', '1');
    setTimeout(G.redimensionar, 30);
  };

  /* --------------------------------------------------------------------- */
  function definiciones(e) {
    var filas = [];
    (e.meta.metodologias || []).forEach(function (m) {
      var t = SAT.TEXTOS_METODOLOGIA[m.id] || {};
      filas.push(el('div', { clase: 'tarjeta tarjeta--plana' }, [el('div', { clase: 'tarjeta__cuerpo' }, [
        el('h3', { texto: t.titulo || m.nombre }),
        el('p', { clase: 'texto-2', style: 'margin-top:6px', texto: t.corto || m.descripcion || '' }),
        t.porque ? el('p', { clase: 'texto-3', style: 'margin-top:8px', texto: t.porque }) : null,
        m.cobertura ? el('p', { clase: 'pequeno texto-3', style: 'margin-top:8px', texto: 'Cobertura en los datos: ' + m.cobertura }) : null])]));
    });
    var estados = el('div');
    T.dibuja(estados, { columnas: ['Estado', 'Significado en el cálculo'], filas: [
      ['Matriculado', { texto: 'Inscrito en el semestre t. Forma parte de la base.', clase: 'izq' }],
      ['Ausente', { texto: 'Matriculado en t que no se matricula en t+1 sin haber terminado.', clase: 'izq' }],
      ['Desertor', { texto: 'Dos o más semestres consecutivos sin matrícula, sin importar el motivo. Se registra en el último semestre matriculado.', clase: 'izq' }],
      ['Reingreso', { texto: 'Vuelve tras uno o más semestres de ausencia. Conserva su historial.', clase: 'izq' }],
      ['Graduado', { texto: 'No es desertor y sale de la población en riesgo.', clase: 'izq' }],
      ['Salida por bajo rendimiento o pérdida del derecho', { texto: 'No volvió y cerró el semestre con estado de bajo rendimiento o pérdida del derecho al programa. Un primer bajo rendimiento no expulsa; se reporta aparte porque la acción indicada es académica.', clase: 'izq' }],
      ['Sin confirmar (censurado)', { texto: 'Aún no hay semestres suficientes para saber si desertó. Fuera del numerador y de la base.', clase: 'izq' }]
    ] });
    return seccion('m-definiciones', 'Definiciones', [
      prosa('<p>El sistema mide dos fenómenos distintos. El <b>ausentismo</b> es no matricularse el semestre siguiente; la <b>deserción</b> exige dos semestres consecutivos sin matrícula. Cada cifra se rotula con el <b>semestre base</b> t: los ausentes de t son los matriculados en t que no vuelven en t+1.</p>'),
      el('div', { clase: 'rejilla rejilla--3', style: 'margin-top:16px' }, filas),
      el('div', { style: 'margin-top:16px' }, [estados])]);
  }

  function tratamientos(e) {
    var filas = (e.meta.tratamientos || []).map(function (t) {
      var x = SAT.TEXTOS_TRATAMIENTO[t.id] || {};
      var impl = SAT.ETIQUETA_IMPLEMENTADO[t.implementado || 'si'];
      return el('div', { clase: 'tarjeta tarjeta--plana' }, [el('div', { clase: 'tarjeta__cuerpo' }, [
        el('h3', { texto: SAT.etiquetaTratamiento(t) }),
        el('p', { clase: 'texto-2', style: 'margin-top:6px', texto: x.corto || '' }),
        x.porque ? el('p', { clase: 'texto-3', style: 'margin-top:8px', texto: x.porque }) : null,
        t.nota ? el('p', { clase: 'pequeno texto-3', style: 'margin-top:8px', texto: 'Nota técnica: ' + t.nota }) : null,
        impl ? el('p', { clase: 'pequeno', style: 'margin-top:8px;color:#6E520C', texto: impl }) : null])]);
    });
    return seccion('m-tratamientos', 'Criterios de cálculo', [
      prosa('<p>Los criterios siguientes cambian quién cuenta como evento o como base. Se pueden modificar en <b>Explorar › Tratamientos</b> para ver cuánto mueve cada uno la cifra.</p>' +
        '<p><b>Supresión.</b> Ningún grupo con menos de ' + e.meta.suprimido_umbral + ' estudiantes se desglosa, para evitar la reidentificación. Esos estudiantes siguen contando en los totales; con un filtro de dimensión activo quedan fuera y la aplicación lo avisa.</p>' +
        '<p><b>Cifras inestables.</b> Con menos de 30 observaciones no se muestran decimales y se marca la cifra. Las tasas llevan margen de error al 95 %.</p>'),
      el('div', { clase: 'rejilla rejilla--2', style: 'margin-top:16px' }, filas)]);
  }

  /* --------------------------------------------------------------------- */
  var ETQ_SIN = 'Sin salidas por bajo rendimiento o pérdida del derecho';
  var POR_QUE_SIN = 'Por qué importa: parte de lo que el modelo anticipa son salidas que impone el reglamento académico; sin ellas se ve cuánto anticipa el resto de la ausencia.';

  function descBloques(b) {
    var partes = String(b || '').split('+');
    var d = { B0: 'historial académico y demográfico del semestre anterior', B1: 'notas (asignaturas reprobadas, reprobación por inasistencia, créditos)',
      B2: 'atenciones del área de Permanencia', B3: 'caracterización socioeconómica (subexperimento)' };
    return partes.map(function (x) { return d[x] || x; }).join(' + ');
  }
  function bloquesDe(m) { return m.modelo.bloques_incluidos || m.modelo.bloque; }
  function fmtValor(id, v) { return id === 'recall_20' ? p100(v) : d3(v); }
  function fmtIC(id, ic) { return ic && ic.length === 2 ? fmtValor(id, ic[0]) + ' – ' + fmtValor(id, ic[1]) : 'sin IC publicado'; }
  function fmtP(p) { return p === null || p === undefined ? '—' : (p < 0.001 ? 'p < 0,001' : 'p = ' + fmt.dec(p, 3)); }
  V.metricasModelo = function (m) {
    var sin = SAT.prediccion.metricasSinExclusion(m);
    return (m.metricas || []).map(function (x) {
      var s = sin && sin.porId[x.id];
      return { id: x.id, etiqueta: x.etiqueta, valor: x.valor, ic95: x.ic95, sin: s || null };
    });
  };
  V.fmtMetrica = { valor: fmtValor, ic: fmtIC };

  function fichaModelo(pred, graficos) {
    var m = pred.metricas;
    if (!m) return seccion('m-modelo', 'Ficha del modelo', [UI.aviso('atencion', 'La ficha del modelo se publicará con los resultados del experimento.')]);
    var demo = (pred.archivos.metricas || {}).demo;
    var sin = SAT.prediccion.metricasSinExclusion(m);
    var cab = el('dl', { clase: 'lista-definiciones' }, [
      el('dt', { texto: 'Qué predice' }), el('dd', { texto: OBJETIVOS[m.objetivo] || m.objetivo }),
      el('dt', { texto: 'Algoritmo elegido' }), el('dd', { texto: m.modelo.algoritmo + ' · variables ' + bloquesDe(m) + (m.modelo.n_variables ? ' (' + m.modelo.n_variables + ')' : '') }),
      el('dt', { texto: 'Variables' }), el('dd', { texto: descBloques(bloquesDe(m)) }),
      el('dt', { texto: 'Calibración' }), el('dd', { texto: m.modelo.calibracion === 'isotonica' ? 'Isotónica' : m.modelo.calibracion }),
      el('dt', { texto: 'Prueba final' }), el('dd', { texto: m.prueba_final.periodo + ' · n = ' + fmt.num(m.prueba_final.n) +
        ' · prevalencia ' + p100(m.prueba_final.prevalencia) + (m.prueba_final.entrenamiento_hasta ? ' · entrenado hasta ' + m.prueba_final.entrenamiento_hasta : '') }),
      el('dt', { texto: 'Momento de la predicción' }), el('dd', { texto: 'Inicio del semestre t, con información hasta t−1' })]);

    // Metricas con y sin las salidas reglamentarias, siempre con IC 95 %.
    var filasM = V.metricasModelo(m).map(function (x) {
      return [{ texto: x.etiqueta, titulo: explicaMetrica(x.id) },
        fmtValor(x.id, x.valor), fmtIC(x.id, x.ic95),
        x.sin ? fmtValor(x.id, x.sin.valor) : { texto: 'pendiente', clase: 'celda-suprimida' },
        x.sin ? fmtIC(x.id, x.sin.ic95) : { texto: 'pendiente', clase: 'celda-suprimida' }];
    });
    var tablaM = el('div');
    T.dibuja(tablaM, { columnas: ['Métrica', 'Todos los casos', 'IC 95 %', ETQ_SIN, 'IC 95 %'], filas: filasM,
      leyenda: 'Todos los casos: n = ' + fmt.num(m.prueba_final.n) + ', prevalencia ' + p100(m.prueba_final.prevalencia) + '. ' +
        (sin ? ETQ_SIN + (sin.n ? ': n = ' + fmt.num(sin.n) : '') + (sin.prevalencia !== null ? ', prevalencia ' + p100(sin.prevalencia) : '') + '. '
          : 'Las métricas sin esas salidas están pendientes de publicación. ') + POR_QUE_SIN });

    var r20 = (m.metricas || []).filter(function (x) { return x.id === 'recall_20'; })[0];
    var s20 = sin && sin.porId.recall_20, sAuc = sin && sin.porId.auc_roc;
    var hijos = [
      demo ? UI.aviso('atencion', '<b>Cifras de demostración.</b> Esta ficha muestra datos simulados hasta que se publiquen los resultados del experimento.') : null,
      prosa('<p>El modelo estima, para cada estudiante matriculado, la probabilidad de no matricularse el semestre siguiente. La métrica principal es la <b>detección en el 20 % de mayor riesgo</b>: qué parte de los ausentes reales queda dentro del grupo que Permanencia puede atender.' +
        (r20 ? ' Atender al 20 % de mayor riesgo alcanza al <b>' + p100(r20.valor) + '</b> (IC 95 %: ' + fmtIC('recall_20', r20.ic95) + ') de quienes no volvieron.' : '') +
        ' Una parte de ellos cerró el semestre con estado de bajo rendimiento o pérdida del derecho al programa' +
        (s20 ? '; sin esos casos, la detección es del <b>' + p100(s20.valor) + '</b> (' + fmtIC('recall_20', s20.ic95) + ')' + (sAuc ? ' y el AUC-ROC de ' + d3(sAuc.valor) + ' (' + fmtIC('auc_roc', sAuc.ic95) + ')' : '') + '.'
          : '; las métricas sin esos casos están <b>pendientes</b>.') + '</p><p>' + POR_QUE_SIN + '</p>'),
      el('div', { style: 'margin-top:16px' }, [cab]),
      el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Métricas en la prueba final', sub: 'Con todos los casos y sin las salidas por bajo rendimiento o pérdida del derecho, con su IC 95 %.', cuerpo: tablaM })])];

    var rej = el('div', { clase: 'rejilla rejilla--3', style: 'margin-top:16px' });
    rej.appendChild(UI.tarjeta({ titulo: 'Curva de captura', info: 'Porcentaje de ausentes detectados según el porcentaje de estudiantes atendidos, de mayor a menor riesgo. La diagonal es atender al azar.',
      cuerpo: el('div', { clase: 'grafico', id: 'g-m-captura' }) }));
    rej.appendChild(UI.tarjeta({ titulo: 'Curva ROC', info: 'Tasa de verdaderos positivos frente a falsos positivos para todos los umbrales. El área bajo la curva es el AUC-ROC.',
      cuerpo: el('div', { clase: 'grafico', id: 'g-m-roc' }) }));
    rej.appendChild(UI.tarjeta({ titulo: 'Calibración', info: 'Cada punto agrupa estudiantes con probabilidad parecida: si cae sobre la diagonal, la probabilidad predicha coincide con la frecuencia observada. Sin bandas de incertidumbre publicadas para esta curva.',
      cuerpo: el('div', { clase: 'grafico', id: 'g-m-calibracion' }) }));
    hijos.push(rej);
    graficos.push(function () {
      var c = m.curva_captura;
      G.curva('g-m-captura', { series: [{ nombre: 'Modelo', x: c.pct_intervenido, y: c.pct_detectado, color: TM.serie, area: true }],
        diagonal: 'Al azar', pct: true, ejeX: '% atendido', ejeY: '% de ausentes detectados',
        marca: { x: 0.2, texto: '20 %' }, titulo: 'Curva de captura', sub: 'Prueba final ' + m.prueba_final.periodo });
      G.curva('g-m-roc', { series: [{ nombre: 'Modelo', x: m.curva_roc.fpr, y: m.curva_roc.tpr, color: TM.serie }],
        diagonal: 'Al azar', ejeX: 'Falsos positivos', ejeY: 'Verdaderos positivos', titulo: 'Curva ROC', sub: 'Prueba final ' + m.prueba_final.periodo });
      G.curva('g-m-calibracion', { series: [{ nombre: 'Observado', x: m.calibracion.prob_media, y: m.calibracion.frecuencia_observada, color: TM.categorica[1], puntos: true }],
        diagonal: 'Calibración perfecta', ejeX: 'Probabilidad predicha', ejeY: 'Frecuencia observada', titulo: 'Calibración', sub: 'Prueba final ' + m.prueba_final.periodo });
    });

    // Estratos, con IC 95 %.
    if ((m.por_estrato || []).length) {
      var te = el('div');
      var n1 = m.por_estrato.filter(function (s) { return /1/.test(s.estrato) && !/m[aá]s/.test(s.estrato); })[0];
      T.dibuja(te, { columnas: ['Estrato', 'n', 'Prevalencia', 'Detección en el 20 %', 'IC 95 %', 'AUC-ROC', 'IC 95 %'],
        filas: m.por_estrato.map(function (s) {
          return [s.estrato, fmt.num(s.n), typeof s.prevalencia === 'number' ? p100(s.prevalencia) : '—',
            p100(s.recall_20), fmtIC('recall_20', s.recall_20_ic95), d3(s.auc_roc), fmtIC('auc_roc', s.auc_roc_ic95)];
        }),
        leyenda: n1 && typeof n1.prevalencia === 'number' ? 'El nivel 1 concentra la mayor tasa de ausencia (' + p100(n1.prevalencia, 0) + ') y es donde el modelo distingue peor: sus estudiantes no tienen historial previo en la institución.' : null });
      hijos.push(el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Desempeño por estrato', sub: 'El nivel 1 se reporta aparte.', cuerpo: te })]));
    }
    // Importancia: sin variables sensibles y sin lectura direccional.
    var imp = pred.importancia;
    if (imp && (imp.variables || []).length) {
      var vs = imp.variables.filter(function (v) { return !v.sensible; }).sort(function (a, b) { return b.importancia - a.importancia; });
      var nSens = imp.variables.length - vs.length;
      hijos.push(el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Importancia de las variables en el modelo',
        info: 'Cuánto usa el modelo cada variable para ordenar a los estudiantes según su riesgo. No indica dirección del efecto, ni asociación causal, ni qué intervenir.',
        sub: 'Uso de cada variable en el modelo; no indica dirección ni causa.' + (nSens ? ' Las variables sensibles no se muestran.' : ''),
        acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG('g-m-importancia', 'sat-itm_importancia'); })],
        cuerpo: el('div', { clase: 'grafico', id: 'g-m-importancia' }) })]));
      graficos.push(function () {
        G.barrasH('g-m-importancia', { categorias: vs.map(function (v) { return v.etiqueta; }),
          valores: vs.map(function (v) { return v.importancia; }),
          formatoEtiqueta: function (p) { return fmt.dec(p.value, 3); }, titulo: 'Importancia de las variables en el modelo', sub: 'Uso en el modelo; no indica dirección ni causa' });
      });
    }
    // Otros objetivos, con IC 95 %.
    if ((m.objetivos_adicionales || []).length) {
      var to = el('div');
      T.dibuja(to, { columnas: ['Objetivo', 'Prueba', 'Detección en el 20 %', 'IC 95 %', 'AUC-ROC', 'IC 95 %'],
        filas: m.objetivos_adicionales.map(function (o) {
          return [OBJETIVOS[o.objetivo] || o.objetivo, (o.periodo_prueba || '—') + (o.n ? ' · n = ' + fmt.num(o.n) : ''),
            p100(o.recall_20), fmtIC('recall_20', o.ic95_recall), d3(o.auc_roc), fmtIC('auc_roc', o.ic95_auc)];
        }) });
      hijos.push(el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Otros objetivos evaluados', cuerpo: to })]));
    }
    return seccion('m-modelo', 'Ficha del modelo', hijos);
  }

  function explicaMetrica(id) {
    return { recall_20: 'De todos los estudiantes que no volvieron, qué porcentaje estaba en el 20 % que el modelo marcó como de mayor riesgo. Mayor es mejor.',
      auc_roc: 'Probabilidad de que un ausente reciba más riesgo que un no ausente elegido al azar. 0,5 es azar; 1 es perfecto.',
      auc_pr: 'Área bajo la curva de precisión y exhaustividad. Se compara con la prevalencia, que es su valor al azar.',
      brier: 'Error cuadrático medio de la probabilidad. Menor es mejor; mide a la vez discriminación y calibración.' }[id] || '';
  }

  /* --------------------------------------------------------------------- */
  function experimento(pred, graficos) {
    var m = pred.metricas;
    if (!m || !m.experimento) return el('div');
    var x = m.experimento, objs = x.factores.objetivo || [];
    var obj = objs.indexOf(m.objetivo) >= 0 ? m.objetivo : objs[0];
    var res = x.resultados.filter(function (r) { return r.objetivo === obj; });
    var conResultados = function (a) { return x.resultados.some(function (r) { return r.algoritmo === a; }); };
    var algs = x.factores.algoritmo.filter(conResultados);
    var recortados = x.factores.algoritmo.filter(function (a) { return !conResultados(a); });
    var bloques = x.factores.bloque;
    var tabla = el('div');
    T.dibuja(tabla, { columnas: ['Algoritmo', 'Variables', 'Objetivo', 'Detección en el 20 %', 'IC 95 %', 'AUC-ROC', 'IC 95 %'],
      filas: x.resultados.slice().sort(function (a, b) { return b.recall_20 - a.recall_20; }).map(function (r) {
        return [r.algoritmo, r.bloque, { texto: OBJETIVOS[r.objetivo] || r.objetivo, clase: 'izq' },
          p100(r.recall_20), fmtIC('recall_20', r.ic95), d3(r.auc_roc), fmtIC('auc_roc', r.auc_roc_ic95)];
      }) });
    graficos.push(function () {
      G.mapaCalor('g-m-doe', { x: bloques, y: algs, unidad: '%',
        z: algs.map(function (a) { return bloques.map(function (b) {
          var r = res.filter(function (q) { return q.algoritmo === a && q.bloque === b; })[0];
          return r ? 100 * r.recall_20 : null; }); }),
        titulo: 'Detección en el 20 % por algoritmo y variables', sub: OBJETIVOS[obj] || obj });
    });
    var fr = x.friedman || {};
    return seccion('m-experimento', 'Diseño de experimentos', [
      prosa('<p>El modelo no se eligió de antemano: salió de un experimento con dos factores, <b>algoritmo</b> y <b>conjunto de variables</b> (acumulativo), evaluado por separado para cada objetivo, porque cada uno tiene su propia etiqueta y su propio periodo de prueba. ' +
        'Se usó validación temporal de origen móvil: se entrena con semestres anteriores y se prueba en el siguiente disponible; para deserción el entrenamiento termina un semestre antes, por el rezago de la etiqueta. La prueba final (' + UI.esc(m.prueba_final.periodo) + ') se reservó hasta el final.</p>' +
        '<p>Se descartaron las configuraciones dominadas; pasaron a ajuste los dos mejores algoritmos del conjunto de variables elegido.' +
        (recortados.length ? ' Sin resultados (recortado por tiempo): ' + UI.esc(recortados.join(', ')) + '.' : '') + '</p>' +
        '<ul>' + bloques.map(function (b) { return '<li><b>' + UI.esc(b) + '</b>: ' + UI.esc(descBloques(b)) + '</li>'; }).join('') + '</ul>' +
        (fr.estadistico !== undefined ? '<p>Prueba de Friedman entre configuraciones' + (fr.bloques ? ' (bloques: ' + UI.esc(fr.bloques) + ')' : '') + ': estadístico ' + fmt.dec(fr.estadistico, 2) + ', ' + fmtP(fr.p) + '.</p>' : '')),
      el('div', { clase: 'rejilla rejilla--2', style: 'margin-top:16px' }, [
        UI.tarjeta({ titulo: 'Detección en el 20 % · ' + (OBJETIVOS[obj] || obj), sub: 'Algoritmo × conjunto de variables.',
          acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG('g-m-doe', 'sat-itm_diseno-experimentos'); })],
          cuerpo: el('div', { clase: 'grafico', id: 'g-m-doe' }) }),
        UI.tarjeta({ titulo: 'Todos los ensayos', sub: 'Ordenados por detección en el 20 %, con IC 95 %.',
          acciones: [UI.botonDescarga('CSV', function () {
            T.descargarCSV('sat-itm_diseno-experimentos', ['algoritmo', 'variables', 'objetivo', 'recall_20', 'ic95_inf', 'ic95_sup', 'auc_roc', 'auc_ic95_inf', 'auc_ic95_sup'],
              x.resultados.map(function (r) { var a = r.auc_roc_ic95 || [null, null]; return [r.algoritmo, r.bloque, r.objetivo, r.recall_20, r.ic95[0], r.ic95[1], r.auc_roc, a[0], a[1]]; }));
          })],
          cuerpo: el('div', { style: 'max-height:360px;overflow:auto' }, [tabla]) })])]);
  }

  /* --------------------------------------------------------------------- */
  function pronostico(pred) {
    var p = pred.pronosticos;
    if (!p) return seccion('m-pronostico', 'Pronóstico', [UI.aviso('atencion', 'La metodología del pronóstico se publicará con sus resultados.')]);
    var t = el('div');
    T.dibuja(t, { columnas: ['Nivel', 'Método', 'MASE medio', 'Cobertura 80 %', 'Cobertura 95 %', 'Series'],
      filas: (p.comparacion_metodos || []).map(function (c) {
        return [c.nivel.charAt(0).toUpperCase() + c.nivel.slice(1), { texto: V.nombreMetodo ? V.nombreMetodo(c.metodo) : c.metodo, clase: 'izq' },
          fmt.dec(c.mase_medio, 2), p100(c.cobertura80, 0), p100(c.cobertura95, 0), fmt.num(c.n_series)];
      }), leyenda: 'Menor MASE es mejor; el ingenuo estacional es la referencia de cada nivel. La cobertura observada debería acercarse al 80 % y al 95 %.' });
    var recon = { 'bottom-up': 'de abajo hacia arriba (los programas suman la facultad y las facultades el total)',
      ols: 'por mínimos cuadrados ordinarios', wls: 'por mínimos cuadrados ponderados' }[p.reconciliacion] || p.reconciliacion;
    return seccion('m-pronostico', 'Pronóstico de ausentes', [
      prosa('<p>Se pronostica el número de ausentes y la tasa para los próximos ' + p.horizonte.length + ' semestres (' + p.horizonte.join(', ') +
        ') en tres niveles: institucional, facultad y programa. Los candidatos son el ingenuo estacional (referencia), suavizamiento exponencial, ARIMA estacional de periodo 2, Theta y su combinación; se elige el método por nivel según el error de <b>backtesting</b> de origen móvil.</p>' +
        '<p><b>Coherencia:</b> reconciliación ' + UI.esc(recon) + '. <b>Pandemia:</b> ' + UI.esc(p.tratamiento_pandemia || '—') + '</p>' +
        (p.nota_cobertura ? '<p><b>Cobertura.</b> ' + UI.esc(p.nota_cobertura) + '</p>' : '') +
        (p.nota_tasa ? '<p><b>Tasa.</b> ' + UI.esc(p.nota_tasa) + '</p>' : '') +
        (p.regla_confiabilidad ? '<p><b>Regla de confiabilidad publicada:</b> ' + UI.esc(p.regla_confiabilidad) + '</p>' : '') +
        '<p><b>Confiabilidad.</b> Se mide la <b>habilidad</b> frente al pronóstico ingenuo estacional: 1 − MASE del método ÷ MASE del ingenuo, ambos en el backtesting. ' +
        '<b>Baja</b> si la habilidad es 0 o negativa, si el intervalo del 95 % cubrió menos del 80 % de las veces, si la serie tiene menos de 8 periodos o menos de 10 ausentes en promedio; <b>media</b> si la habilidad es menor de 0,15 o la cobertura del 95 % menor de 0,90; <b>alta</b> en el resto. Las de confiabilidad baja se muestran atenuadas. Los programas con menos de 5 ausentes en promedio se agregan a «Otros programas». ' + UI.esc(p.advertencia || '') + '</p>'),
      el('div', { style: 'margin-top:16px' }, [UI.tarjeta({ titulo: 'Comparación de métodos en el backtesting', cuerpo: t })])]);
  }

  function proteccion(e) {
    return seccion('m-datos', 'Protección de datos', [prosa(
      '<p>El sitio publica solo <b>agregados</b>. Ningún archivo público contiene una fila por estudiante, salvo la lista de alertas, que está <b>cifrada</b>: es como una caja fuerte publicada que solo se abre con la contraseña, y se abre en el navegador de quien la escribe. La contraseña nunca viaja a ningún servidor y la lista descifrada no se guarda: se borra al salir de la sección.</p>' +
      '<p>La lista identifica a cada estudiante con un <b>código interno</b> (EST-000123), nunca con su documento. La tabla que traduce el código está solo en el equipo del proyecto. Las variables sensibles (etnia, discapacidad, salud y las sensibles de la caracterización) pueden entrar al modelo, pero <b>nunca se muestran como factor individual</b>.</p>' +
      '<p>Cifrado: AES-256-GCM con clave derivada por PBKDF2-SHA256 (el número de iteraciones va en la cabecera del archivo cifrado), mediante la API criptográfica estándar del navegador. Por eso la contraseña debe ser larga: cualquiera puede descargar la caja e intentar adivinarla sin límite de intentos.</p>')]);
  }

  /** Limitaciones de la v1. Las cifras salen de los JSON; si faltan, se dice «pendiente». */
  function limitaciones(pred) {
    var ra = pred.riesgo_agregado, m = pred.metricas, co = ra && ra.cohorte;
    var n1 = m && (m.por_estrato || []).filter(function (s) { return /1/.test(s.estrato) && !/m[aá]s/.test(s.estrato); })[0];
    var des = m && (m.objetivos_adicionales || []).filter(function (o) { return o.objetivo === 'desercion'; })[0];
    var demo = (pred.archivos.riesgo_agregado || {}).demo || (pred.archivos.metricas || {}).demo;
    var items = [
      '<li><b>Datos en proceso de validación.</b> Las cifras pueden cambiar cuando se cierren las preguntas abiertas con las dependencias, por ejemplo el criterio de fin de pensum y la lista oficial de programas cerrados.</li>',
      '<li><b>Estudiantes sin historia.</b> ' + (co && typeof co.sin_historia_en_el_panel === 'number'
        ? 'De los ' + fmt.num(co.n) + ' matriculados de ' + UI.esc(ra.periodo_base) + ' (fuente: ' + UI.esc(String(co.fuente || 'archivo de matriculados').replace(/[()]/g, '')) + '), ' + fmt.num(co.sin_historia_en_el_panel) +
          ' no tienen historia previa en el panel' + (co.sin_historia_por_antiguedad && co.sin_historia_por_antiguedad.Nuevo ? ', casi todos nuevos (' + fmt.num(co.sin_historia_por_antiguedad.Nuevo) + ')' : '') +
          '. Para ellos el modelo tiene menos información' + (typeof co.sin_historia_prob_media === 'number' ? ' y les asigna una probabilidad media de ' + p100(co.sin_historia_prob_media) + ', frente a ' + p100(co.con_historia_prob_media) + ' en los demás' : '') + '.'
        : 'Cifras pendientes de publicación.') + '</li>',
      '<li><b>El semáforo es relativo.</b> Se asigna por percentiles de la población: siempre queda en rojo el 10 % de mayor riesgo, sea cual sea el riesgo absoluto. Los colores ordenan a los estudiantes; no son umbrales fijos de riesgo.</li>',
      '<li><b>Nivel 1.</b> ' + (n1 ? 'Los estudiantes de primer semestre no tienen historial en la institución. Allí la detección en el 20 % es del ' + p100(n1.recall_20) + ' (IC 95 %: ' + V.fmtMetrica.ic('recall_20', n1.recall_20_ic95) + ') y el AUC-ROC de ' + d3(n1.auc_roc) + ' (' + V.fmtMetrica.ic('auc_roc', n1.auc_roc_ic95) + '), por debajo del resto.' : 'Desempeño pendiente de publicación.') + '</li>',
      '<li><b>Situación académica reglamentaria.</b> Una parte importante de lo que el modelo anticipa son salidas por bajo rendimiento o pérdida del derecho al programa. Para esos estudiantes la acción indicada es académica.</li>',
      '<li><b>Un solo semestre de prueba.</b> Los intervalos de confianza describen la incertidumbre en ' + (m ? UI.esc(m.prueba_final.periodo) : 'la prueba final') + '; no recogen la variación entre semestres.</li>',
      des ? '<li><b>El objetivo deserción es más débil:</b> AUC-ROC de ' + d3(des.auc_roc) + ' (' + V.fmtMetrica.ic('auc_roc', des.ic95_auc) + ').</li>' : '',
      '<li><b>Historia corta del pronóstico.</b> ' + (pred.pronosticos ? pred.pronosticos.historia.length + ' semestres por serie' : 'Pocas observaciones por serie') + ': los intervalos son anchos y los de programas pequeños son poco confiables.</li>',
      '<li><b>Asociación, no causalidad.</b> La importancia de las variables, los factores de cada estudiante y el simulador describen el modelo. No indican qué pasaría si se interviniera una variable.</li>',
      '<li><b>Acceso.</b> Quien tenga la contraseña ve toda la lista; los roles por facultad o programa llegan en una versión posterior.</li>',
      '<li><b>Alojamiento.</b> El sitio y la lista cifrada se alojan en servidores fuera de Colombia. La consulta jurídica sobre esa transferencia está abierta.</li>'
    ];
    return seccion('m-limitaciones', 'Limitaciones de la versión 1', [
      el('div', { clase: 'tarjeta tarjeta--resaltada' }, [el('div', { clase: 'tarjeta__cuerpo' }, [
        demo ? UI.aviso('atencion', 'Algunas cifras de esta lista provienen de datos de demostración.') : null,
        prosa('<ul>' + items.join('') + '</ul>')])])]);
  }

})(window);
