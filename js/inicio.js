/* ==========================================================================
   SAT-ITM · inicio.js
   Portada ejecutiva: cuatro indicadores con mini-tendencia, el hallazgo del
   nivel 1, el pronostico del proximo semestre con su intervalo y la
   distribucion del riesgo de la cohorte actual.
   Usa SIEMPRE la vista institucional por defecto (sin filtros) para que la
   portada no cambie segun lo que se haya filtrado en Explorar.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var V = SAT.vistas = SAT.vistas || {};
  var G = SAT.graficos, UI = SAT.ui, F = SAT.filtros, TM = SAT.TEMA, fmt = SAT.fmt;
  var el = UI.el;
  function $(id) { return document.getElementById(id); }

  /** Estado institucional independiente de los filtros del usuario. */
  function estadoBase(fenomeno, metodologia) {
    var e = SAT.estado;
    var b = { meta: e.meta, idx: e.idx, socio: e.socio };
    b.filtros = F.filtrosIniciales(e.meta);
    b.filtros.p0 = 0;
    b.filtros.fenomeno = fenomeno || 'ausentismo';
    if (metodologia) b.filtros.metodologia = metodologia;
    F.recalcularDerivados(b);
    return b;
  }

  function serieTotal(b) {
    var r = SAT.rollup(b, 'ninguna'), f = b.filtros;
    var out = { periodos: [], tasa: [], num: [], den: [] };
    for (var p = f.p0; p <= f.p1; p++) {
      out.periodos.push(b.meta.periodos[p]);
      out.num.push(r.num[0][p]); out.den.push(r.den[0][p]);
      out.tasa.push(SAT.tasaConCensura(r.num[0][p], r.den[0][p], r.cen[0][p]));
    }
    return out;
  }

  function ultimoValido(arr) { for (var i = arr.length - 1; i >= 0; i--) if (arr[i] !== null && arr[i] !== undefined) return i; return -1; }

  function kpi(o) {
    var chispa = el('div', { clase: 'kpi__chispa', 'aria-hidden': 'true' });
    var fila = el('div', { clase: 'kpi__fila' }, [el('span', { clase: 'kpi__valor', texto: o.valor }), o.delta || null]);
    var t = el('div', { clase: 'tarjeta kpi' }, [
      el('div', { clase: 'kpi__etiqueta' }, [o.etiqueta, o.info ? UI.info(o.info) : null]), fila,
      el('div', { clase: 'kpi__pie', texto: o.pie }), chispa]);
    t._chispa = chispa;
    return t;
  }

  function delta(actual, previo, unidad, malo) {
    if (actual === null || previo === null || actual === undefined || previo === undefined) return null;
    var d = actual - previo;
    if (Math.abs(d) < (unidad === 'pp' ? 0.05 : 0.5)) return el('span', { clase: 'delta', texto: 'sin cambio' });
    var empeora = malo === 'sube' ? d > 0 : d < 0;
    var txt = (d > 0 ? '▲ +' : '▼ −') + (unidad === 'pp' ? fmt.dec(Math.abs(d), 1) + ' pp' : fmt.num(Math.abs(d)));
    return el('span', { clase: 'delta ' + (empeora ? 'delta--malo' : 'delta--bueno'), texto: txt,
      title: (empeora ? 'Empeora' : 'Mejora') + ' frente al semestre anterior' });
  }

  V.inicio = function () {
    var e = SAT.estado;
    var aus = serieTotal(estadoBase('ausentismo'));
    var clas = SAT.clasificaMetodologias(e.meta);
    var des = clas.desercion.length ? serieTotal(estadoBase('desercion', clas.desercion[0])) : null;
    var u = ultimoValido(aus.tasa), pu = u - 1;
    var per = aus.periodos[u];
    $('inicio-desc').textContent = 'Ausentismo intersemestral del ITM (metodología institucional), último semestre observado: ' + per +
      '. Lo que pasó, lo que se espera y dónde está el riesgo hoy.';

    /* --- Indicadores --- */
    var cont = $('inicio-kpis'); cont.innerHTML = '';
    var k1 = kpi({ etiqueta: 'Tasa de ausentismo', valor: fmt.pct(aus.tasa[u], aus.den[u]),
      delta: delta(aus.tasa[u], aus.tasa[pu], 'pp', 'sube'), pie: per + ' · ' + fmt.num(aus.num[u]) + ' de ' + fmt.num(aus.den[u]),
      info: 'Matriculados en el semestre que no se matriculan en el siguiente, sobre los matriculados del semestre. Metodología de Permanencia Estudiantil.' });
    var k2 = kpi({ etiqueta: 'Estudiantes ausentes', valor: fmt.num(aus.num[u]),
      delta: delta(aus.num[u], aus.num[pu], 'n', 'sube'), pie: 'No volvieron el semestre siguiente a ' + per });
    var k3 = kpi({ etiqueta: 'Matriculados (base)', valor: fmt.num(aus.den[u]),
      delta: delta(aus.den[u], aus.den[pu], 'n', 'baja'), pie: 'Población en riesgo en ' + per });
    var k4;
    if (des) {
      var ud = ultimoValido(des.tasa);
      k4 = kpi({ etiqueta: 'Deserción MEN / SPADIES', valor: ud >= 0 ? fmt.pct(des.tasa[ud], des.den[ud]) : '—',
        delta: ud > 0 ? delta(des.tasa[ud], des.tasa[ud - 1], 'pp', 'sube') : null,
        pie: ud >= 0 ? 'Último semestre confirmado: ' + des.periodos[ud] : 'Sin semestres confirmados',
        info: 'Dos o más semestres consecutivos sin matrícula. Los dos últimos semestres aún no se pueden confirmar y no se muestran.' });
    }
    [k1, k2, k3, k4].forEach(function (k) { if (k) cont.appendChild(k); });

    /* --- Hallazgo del nivel 1 (ultimo semestre) --- */
    hallazgo(u);
    /* --- Pronostico --- */
    pronostico();
    /* --- Tendencia --- */
    tendencia(aus, des);
    /* --- Riesgo --- */
    riesgo();

    // Las mini-tendencias se dibujan cuando la tarjeta ya tiene ancho.
    setTimeout(function () {
      G.chispa(k1._chispa, aus.tasa, TM.serie);
      G.chispa(k2._chispa, aus.num, TM.evento);
      G.chispa(k3._chispa, aus.den, TM.texto3);
      if (k4 && des) G.chispa(k4._chispa, des.tasa, TM.categorica[3]);
      G.redimensionar();
    }, 0);
  };

  function hallazgo(u) {
    var cont = $('inicio-hallazgo'); cont.innerHTML = '';
    var b = estadoBase('ausentismo');
    b.filtros.p0 = u; b.filtros.p1 = u; F.recalcularDerivados(b);
    var h = SAT.explorar.calcularNivel1(b);
    var cuerpo = el('div', { clase: 'tarjeta__cuerpo' });
    cont.appendChild(cuerpo);
    if (!h) { cuerpo.appendChild(el('p', { clase: 'sin-dato', texto: 'Sin datos del nivel 1.' })); return; }
    var per = SAT.estado.meta.periodos[u];
    cuerpo.appendChild(el('div', { clase: 'hallazgo' }, [
      el('div', { clase: 'hallazgo__icono' }, [UI.icono('chispa')]),
      el('div', {}, [
        el('div', { clase: 'kpi__etiqueta', texto: 'Hallazgo principal · ' + per }),
        el('p', { clase: 'hallazgo__texto', style: 'margin-top:4px', html: 'En el <b>primer semestre</b> el ausentismo es <b>' +
          (h.veces ? fmt.dec(h.veces, 1) + ' veces' : 'mayor que') + '</b> el del resto de niveles: es el nivel con la mayor tasa de ausencia.' })])]));
    cuerpo.appendChild(el('div', { clase: 'comparador' }, [
      el('div', { clase: 'comparador__item' }, [el('span', { clase: 'texto-3', texto: 'Nivel 1' }),
        el('span', { clase: 'cifra-media', texto: fmt.pct(h.n1.tasa, h.n1.den) }),
        el('span', { clase: 'texto-3 pequeno', texto: fmt.num(h.n1.num) + ' de ' + fmt.num(h.n1.den) })]),
      el('div', { clase: 'comparador__item' }, [el('span', { clase: 'texto-3', texto: 'Niveles 2 y siguientes' }),
        el('span', { clase: 'cifra-media', texto: fmt.pct(h.resto.tasa, h.resto.den) }),
        el('span', { clase: 'texto-3 pequeno', texto: fmt.num(h.resto.num) + ' de ' + fmt.num(h.resto.den) })])]));
    var ir = el('button', { type: 'button', clase: 'boton boton--pequeno', style: 'margin-top:16px', texto: 'Ver el nivel 1 en Explorar' });
    ir.addEventListener('click', function () {
      var e = SAT.estado;
      e.filtros.niveles = [h.i1]; F.recalcularDerivados(e);
      location.hash = '#/explorar';
    });
    cuerpo.appendChild(ir);
  }

  function pronostico() {
    var cont = $('inicio-pronostico'); cont.innerHTML = '';
    var d = SAT.vistas.estimacionesAusentes();
    var t0 = UI.tarjeta({ titulo: 'Ausentes esperados · ' + (d.periodo || 'próximo semestre'),
      info: 'Dos estimaciones independientes del número de estudiantes que no volverán: el modelo individual suma el riesgo de cada matriculado; el pronóstico de series proyecta la historia de ausentes.',
      acciones: [el('a', { clase: 'boton boton--fantasma boton--pequeno', href: '#/pronosticos', texto: 'Ver pronósticos' })],
      cuerpo: SAT.vistas.nodoEstimaciones(d) });
    while (t0.firstChild) cont.appendChild(t0.firstChild);
  }

  function tendencia(aus, des) {
    var cont = $('inicio-tendencia'); cont.innerHTML = '';
    var id = 'g-inicio-tendencia';
    var t = UI.tarjeta({ titulo: 'Tendencia institucional',
      sub: 'Tasas por semestre base. Los semestres sin confirmar de SPADIES no se dibujan.',
      acciones: [UI.botonDescarga('PNG', function () { G.descargarPNG(id, 'sat-itm_tendencia-institucional'); })],
      cuerpo: el('div', { clase: 'grafico', id: id }) });
    while (t.firstChild) cont.appendChild(t.firstChild);
    var series = [{ nombre: 'Ausentismo (ITM)', valores: aus.tasa }];
    if (des) series.push({ nombre: 'Deserción (MEN / SPADIES)', valores: des.tasa });
    setTimeout(function () {
      G.lineasMultiples(id, { periodos: aus.periodos, meta: SAT.estado.meta, marcas: {}, series: series,
        titulo: 'Tendencia institucional', sub: 'Ausentismo y deserción por semestre' });
    }, 0);
  }

  function riesgo() {
    var cont = $('inicio-riesgo'); cont.innerHTML = '';
    var ra = SAT.estado.pred.riesgo_agregado;
    if (!ra) {
      cont.appendChild(el('div', { clase: 'tarjeta__cuerpo' }, [el('p', { clase: 'sin-dato', texto: 'El riesgo de la cohorte aún no está publicado.' })]));
      return;
    }
    var g = SAT.prediccion.agregarRiesgo(SAT.prediccion.filtrarRiesgo(ra, null))[0];
    var demo = (SAT.estado.pred.archivos.riesgo_agregado || {}).demo;
    var t = UI.tarjeta({ titulo: 'Riesgo de la cohorte ' + ra.periodo_base,
      info: 'Probabilidad de no matricularse en ' + ra.periodo_objetivo + ' estimada por el modelo para cada matriculado de ' + ra.periodo_base + ', agregada. Semáforo por percentiles de la población.',
      acciones: [demo ? el('span', { clase: 'insignia insignia--demo', texto: 'Demostración' }) : null,
        el('a', { clase: 'boton boton--fantasma boton--pequeno', href: '#/riesgo', texto: 'Ver riesgo' })],
      cuerpo: [el('div', { clase: 'kpi__fila' }, [el('span', { clase: 'cifra-grande', texto: fmt.num(g.n) }),
          el('span', { clase: 'texto-3', texto: 'matriculados puntuados' })]),
        el('div', { style: 'margin-top:20px' }, [SAT.vistas.barraRiesgo(g)]),
        el('p', { clase: 'texto-3 pequeno', style: 'margin-top:12px', texto: 'Semáforo relativo: siempre el 10 % de mayor riesgo queda en rojo; no es un umbral absoluto.' }),
        SAT.vistas.nodoDesempeno()] });
    while (t.firstChild) cont.appendChild(t.firstChild);
  }

})(window);
