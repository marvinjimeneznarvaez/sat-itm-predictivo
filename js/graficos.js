/* ==========================================================================
   SAT-ITM · graficos.js
   Envoltorio de Apache ECharts con el tema unico 'sat' (js/tema.js) y las
   reglas de calidad: eje desde cero en barras, periodos provisionales
   punteados, marcas de anomalias y atipicos, cifras con coma decimal,
   descarga PNG con titulo y fuente, y redimensionado.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var G = SAT.graficos = {};
  var T = SAT.TEMA;
  var registro = {};   // id -> {titulo, sub}

  /* ---------------------------------------------------------------------
     Formato
     --------------------------------------------------------------------- */
  var fN = (global.Intl && Intl.NumberFormat) ? new Intl.NumberFormat('es-CO') : null;
  function num(v) { return (v === null || v === undefined || isNaN(v)) ? '—' : (fN ? fN.format(Math.round(v)) : String(Math.round(v))); }
  function pct(v, d) {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return v.toFixed(d === undefined ? 1 : d).replace('.', ',') + ' %';
  }
  function dec(v, d) { return (v === null || v === undefined || isNaN(v)) ? '—' : v.toFixed(d === undefined ? 1 : d).replace('.', ','); }
  G.fmt = { num: num, pct: pct, dec: dec };

  function ejeNum(v) {
    if (Math.abs(v) >= 1000) return num(v);
    return String(Math.round(v * 100) / 100).replace('.', ',');
  }

  /* ---------------------------------------------------------------------
     Instancias
     --------------------------------------------------------------------- */
  function instancia(id) {
    var nodo = typeof id === 'string' ? document.getElementById(id) : id;
    if (!nodo) return null;
    if (!global.echarts) {
      nodo.innerHTML = '<p class="sin-dato">No se pudo cargar la librería de gráficos desde internet. Revise la conexión.</p>';
      return null;
    }
    var i = global.echarts.getInstanceByDom(nodo);
    if (!i) i = global.echarts.init(nodo, 'sat', { renderer: 'canvas' });
    return i;
  }
  G.instancia = instancia;

  function dibuja(id, opcion, d) {
    var i = instancia(id);
    if (!i) return null;
    if (d && (d.titulo || d.sub)) registro[typeof id === 'string' ? id : id.id] = { titulo: d.titulo, sub: d.sub };
    opcion.animationDuration = 450;
    i.setOption(opcion, true);
    return i;
  }
  G.dibuja = dibuja;

  G.vacio = function (id, texto) {
    var nodo = document.getElementById(id);
    if (!nodo) return;
    var i = global.echarts && global.echarts.getInstanceByDom(nodo);
    if (i) i.dispose();
    nodo.innerHTML = '<p class="sin-dato">' + (texto || 'Sin datos para la selección actual.') + '</p>';
  };

  G.redimensionar = function () {
    if (!global.echarts) return;
    Array.prototype.forEach.call(document.querySelectorAll('[_echarts_instance_]'), function (n) {
      if (n.offsetWidth === 0) return;
      var i = global.echarts.getInstanceByDom(n);
      if (i) i.resize();
    });
  };

  /** PNG a doble resolucion con titulo, subtitulo y pie de fuente. */
  G.descargarPNG = function (id, nombre, titulo, sub) {
    var nodo = document.getElementById(id);
    var i = nodo && global.echarts && global.echarts.getInstanceByDom(nodo);
    if (!i) return;
    var r = registro[id] || {};
    titulo = titulo || r.titulo || nombre;
    sub = sub || r.sub || '';
    var url = i.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#FFFFFF' });
    var img = new Image();
    img.onload = function () {
      var pad = 48, cab = sub ? 132 : 92, pieAlto = 56;
      var c = document.createElement('canvas');
      c.width = img.width + 2 * pad; c.height = img.height + cab + pieAlto;
      var x = c.getContext('2d');
      x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = T.texto; x.font = '600 32px Inter, Arial, sans-serif';
      x.fillText(titulo, pad, 64);
      if (sub) {
        x.fillStyle = T.texto3; x.font = '400 22px Inter, Arial, sans-serif';
        x.fillText(String(sub).replace(/<[^>]+>/g, '').slice(0, 170), pad, 104);
      }
      x.drawImage(img, pad, cab);
      x.fillStyle = T.texto3; x.font = '400 20px Inter, Arial, sans-serif';
      x.fillText('SAT-ITM · Instituto Tecnológico Metropolitano · Versión 1 · datos en proceso de validación',
        pad, c.height - 22);
      var a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = (nombre || 'sat-itm-grafico') + '.png';
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); }, 300);
    };
    img.src = url;
  };

  /* ---------------------------------------------------------------------
     Marcas temporales: fuentes, anomalias, atipicos y provisionales
     --------------------------------------------------------------------- */
  function indicesProvisionales(meta, periodos, extra) {
    var set = {}; ((meta && meta.periodos_provisionales) || []).forEach(function (p) { set[p] = 1; });
    var out = [];
    periodos.forEach(function (p, i) { if (set[p]) out.push(i); });
    ((extra && extra.provisionales) || []).forEach(function (i) { if (out.indexOf(i) < 0) out.push(i); });
    return out.sort(function (a, b) { return a - b; });
  }
  G.indicesProvisionales = indicesProvisionales;

  function marcas(meta, periodos, extra) {
    var areas = [], lineas = [];
    var pos = {}; periodos.forEach(function (p, i) { pos[p] = i; });
    ((meta && meta.fuentes_serie) || []).forEach(function (fu, k) {
      var i0 = pos[fu.desde], i1 = pos[fu.hasta];
      if (i0 === undefined) i0 = 0;
      if (i1 === undefined) i1 = periodos.length - 1;
      if (i1 < i0) return;
      areas.push([{ xAxis: periodos[i0], name: 'Fuente: ' + fu.etiqueta,
        itemStyle: { color: k % 2 === 0 ? 'rgba(148,163,184,.08)' : 'rgba(148,163,184,.03)' },
        label: { color: T.texto3, fontSize: 10, position: 'insideTop' } }, { xAxis: periodos[i1] }]);
    });
    ((extra && extra.anomalias) || []).forEach(function (a) {
      areas.push([{ xAxis: periodos[a.indice], name: 'anomalía de origen',
        itemStyle: { color: 'rgba(224,178,62,.16)' }, label: { color: '#6E520C', fontSize: 10, position: 'insideTop' } },
        { xAxis: periodos[a.indice] }]);
    });
    ((meta && meta.periodos_atipicos) || []).forEach(function (a) {
      if (pos[a.periodo] === undefined) return;
      lineas.push({ xAxis: a.periodo, name: 'atípico', label: { formatter: 'atípico' } });
    });
    ((extra && extra.atipicos) || []).forEach(function (a) {
      lineas.push({ xAxis: periodos[a.indice],
        label: { formatter: 'atípico (z ' + (a.z > 0 ? '+' : '') + dec(a.z, 1) + ')' } });
    });
    var o = {};
    if (areas.length) o.markArea = { silent: true, data: areas };
    if (lineas.length) {
      o.markLine = { silent: true, symbol: 'none', data: lineas,
        lineStyle: { color: T.alerta, type: 'dashed', width: 1.2 },
        label: { color: T.alerta, fontSize: 10, position: 'insideEndTop' } };
    }
    return o;
  }
  G.marcas = marcas;

  /** Linea que dibuja punteado el tramo provisional, con marcador hueco. */
  function lineaConProvisional(y, nombre, color, provis, extra) {
    var s = { type: 'line', name: nombre, data: y, connectNulls: false,
      itemStyle: { color: color }, lineStyle: { color: color, width: 2.25 }, symbolSize: 6 };
    Object.keys(extra || {}).forEach(function (k) { s[k] = extra[k]; });
    if (!provis.length) return [s];
    var corte = Math.min.apply(null, provis);
    s.data = y.map(function (v, i) { return i <= corte ? v : null; });
    var p = { type: 'line', name: nombre + ' (provisional)', data: y.map(function (v, i) { return i >= corte ? v : null; }),
      connectNulls: false, symbol: 'emptyCircle', symbolSize: 7,
      itemStyle: { color: color }, lineStyle: { color: color, width: 2.25, type: 'dashed' } };
    if (extra && extra.yAxisIndex !== undefined) p.yAxisIndex = extra.yAxisIndex;
    if (extra && extra.xAxisIndex !== undefined) p.xAxisIndex = extra.xAxisIndex;
    return [s, p];
  }
  G.lineaConProvisional = lineaConProvisional;

  function tooltipEje(unidades) {
    return {
      trigger: 'axis', axisPointer: { type: 'line' },
      formatter: function (ps) {
        if (!ps.length) return '';
        var h = '<div style="font-weight:600;margin-bottom:4px">' + ps[0].axisValueLabel + '</div>';
        var vistos = {};
        ps.forEach(function (p) {
          if (p.value === null || p.value === undefined || p.value === '-') return;
          var nombre = String(p.seriesName).replace(' (provisional)', '');
          if (vistos[nombre]) return; vistos[nombre] = 1;
          var u = (unidades && unidades[p.seriesName] !== undefined) ? unidades[p.seriesName]
            : (unidades && unidades.defecto !== undefined ? unidades.defecto : '');
          var v = Array.isArray(p.value) ? p.value[1] : p.value;
          h += '<div style="display:flex;justify-content:space-between;gap:16px">' + p.marker + nombre +
            '<b style="font-variant-numeric:tabular-nums">' + (u === '%' ? pct(v) : num(v)) + '</b></div>';
        });
        return h;
      }
    };
  }

  /* =====================================================================
     Combinado: barras apiladas de conteos + linea de tasa
     ===================================================================== */
  G.comboApilado = function (id, d) {
    var provis = indicesProvisionales(d.meta, d.periodos, d.marcas);
    var linea = lineaConProvisional(d.tasa, 'Tasa', T.marca, provis, { yAxisIndex: 1, z: 5 });
    var m = marcas(d.meta, d.periodos, d.marcas);
    var resto = { type: 'bar', name: d.etiquetaResto, stack: 'c', data: d.resto,
      itemStyle: { color: T.serieSecundaria, borderRadius: 0 }, barMaxWidth: 34 };
    Object.keys(m).forEach(function (k) { resto[k] = m[k]; });
    var unidades = { defecto: '' }; unidades.Tasa = '%'; unidades['Tasa (provisional)'] = '%';
    dibuja(id, {
      legend: {},
      tooltip: tooltipEje(unidades),
      xAxis: { type: 'category', data: d.periodos },
      yAxis: [
        { type: 'value', name: 'Estudiantes', min: 0, axisLabel: { formatter: ejeNum } },
        { type: 'value', name: 'Tasa (%)', min: 0, splitLine: { show: false },
          axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } }
      ],
      series: [resto,
        { type: 'bar', name: d.etiquetaEvento, stack: 'c', data: d.evento,
          itemStyle: { color: T.evento, borderRadius: [3, 3, 0, 0] }, barMaxWidth: 34 }].concat(linea)
    }, d);
  };

  /** Dos paneles alineados: tasa arriba y conteos abajo, mismo eje temporal. */
  G.panelesAlineados = function (id, d) {
    var provis = indicesProvisionales(d.meta, d.periodos, d.marcas);
    var linea = lineaConProvisional(d.tasa, 'Tasa', T.marca, provis, { xAxisIndex: 0, yAxisIndex: 0 });
    var m = marcas(d.meta, d.periodos, d.marcas);
    Object.keys(m).forEach(function (k) { linea[0][k] = m[k]; });
    var unidades = { defecto: '' }; unidades.Tasa = '%'; unidades['Tasa (provisional)'] = '%';
    dibuja(id, {
      legend: {},
      tooltip: tooltipEje(unidades),
      axisPointer: { link: [{ xAxisIndex: 'all' }] },
      grid: [{ left: 8, right: 16, top: 52, height: '36%', containLabel: true },
             { left: 8, right: 16, top: '58%', bottom: 8, containLabel: true }],
      xAxis: [{ type: 'category', data: d.periodos, gridIndex: 0, axisLabel: { show: false } },
              { type: 'category', data: d.periodos, gridIndex: 1 }],
      yAxis: [{ type: 'value', gridIndex: 0, name: 'Tasa (%)', min: 0, axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } },
              { type: 'value', gridIndex: 1, name: 'Estudiantes', min: 0, axisLabel: { formatter: ejeNum } }],
      series: linea.concat([
        { type: 'bar', name: d.etiquetaResto, stack: 'c', xAxisIndex: 1, yAxisIndex: 1, data: d.resto,
          itemStyle: { color: T.serieSecundaria, borderRadius: 0 } },
        { type: 'bar', name: d.etiquetaEvento, stack: 'c', xAxisIndex: 1, yAxisIndex: 1, data: d.evento,
          itemStyle: { color: T.evento } }])
    }, d);
  };

  /** Varias lineas, una por categoria. */
  G.lineasMultiples = function (id, d) {
    var provis = indicesProvisionales(d.meta, d.periodos, d.marcas);
    var unidad = d.unidad === undefined ? '%' : d.unidad;
    var series = [];
    d.series.forEach(function (s, k) {
      var color = T.categorica[k % T.categorica.length];
      series = series.concat(lineaConProvisional(s.valores, s.nombre, color, provis));
    });
    if (!series.length) { G.vacio(id); return; }
    var m = marcas(d.meta, d.periodos, d.marcas);
    Object.keys(m).forEach(function (k) { series[0][k] = m[k]; });
    var muchas = d.series.length > 8;
    dibuja(id, {
      legend: { type: 'scroll', show: true },
      tooltip: tooltipEje({ defecto: unidad }),
      xAxis: { type: 'category', data: d.periodos },
      yAxis: { type: 'value', name: d.tituloY || (unidad === '%' ? 'Tasa (%)' : ''), min: 0,
        axisLabel: { formatter: function (v) { return ejeNum(v) + (unidad === '%' ? ' %' : ''); } } },
      series: series
    }, d);
  };

  /** Barras ordenadas por magnitud, horizontales. En gris las de n < 30. */
  G.barrasOrdenadas = function (id, d) {
    var filas = d.categorias.map(function (c, i) {
      return { c: c, v: d.valores[i], n: d.ns ? d.ns[i] : null };
    }).filter(function (f) { return f.v !== null && f.v !== undefined && !isNaN(f.v); });
    if (!filas.length) { G.vacio(id); return; }
    if (d.ordenar !== false) filas.sort(function (a, b) { return b.v - a.v; });
    filas.reverse();
    var nodo = document.getElementById(id);
    if (nodo && filas.length > 12) nodo.style.height = Math.min(1400, 120 + 26 * filas.length) + 'px';
    else if (nodo) nodo.style.height = '';
    dibuja(id, {
      tooltip: { trigger: 'item', formatter: function (p) {
        var f = filas[p.dataIndex];
        return '<b>' + f.c + '</b><br>' + pct(f.v) + (f.n !== null ? ' · base ' + num(f.n) : '') +
          (f.n !== null && f.n < 30 ? '<br><i>Menos de 30 observaciones: cifra inestable</i>' : '');
      } },
      grid: { top: 8, right: 56 },
      xAxis: { type: 'value', min: 0, name: d.tituloX || '', nameLocation: 'middle', nameGap: 28,
        axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } },
      yAxis: { type: 'category', data: filas.map(function (f) { return f.c; }),
        axisLabel: { width: 260, overflow: 'truncate', color: T.texto2 } },
      series: [{ type: 'bar', barMaxWidth: 18,
        data: filas.map(function (f) {
          return { value: f.v, itemStyle: { color: (f.n !== null && f.n < 30) ? T.texto4 : T.serie,
            borderRadius: [0, 3, 3, 0] } };
        }),
        label: { show: true, position: 'right', color: T.texto2, fontSize: 11,
          formatter: function (p) { return pct(p.value); } } }]
    }, d);
  };

  /** Barras de conteo con linea de tasa en eje secundario. */
  G.barrasConLinea = function (id, d) {
    var unidades = { defecto: '' }; unidades.Tasa = '%';
    dibuja(id, {
      legend: {},
      tooltip: tooltipEje(unidades),
      xAxis: { type: 'category', data: d.categorias, name: d.tituloX || '', nameLocation: 'middle', nameGap: 28 },
      yAxis: [{ type: 'value', name: d.etiquetaConteo, min: 0, axisLabel: { formatter: ejeNum } },
              { type: 'value', name: 'Tasa (%)', min: 0, splitLine: { show: false },
                axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } }],
      series: [
        { type: 'bar', name: d.etiquetaConteo, data: d.conteos, itemStyle: { color: T.serieSecundaria } },
        { type: 'line', name: 'Tasa', yAxisIndex: 1, data: d.tasas, itemStyle: { color: T.marca },
          lineStyle: { color: T.marca, width: 2.25 },
          label: { show: true, position: 'top', fontSize: 10, color: T.texto2, formatter: function (p) { return pct(p.value, 0); } } }
      ]
    }, d);
  };

  /** Barras agrupadas: categorias en el eje, una serie por semestre. */
  G.barrasAgrupadas = function (id, d) {
    var unidades = { defecto: '%' };
    dibuja(id, {
      legend: { type: 'scroll' },
      tooltip: tooltipEje(unidades),
      grid: { bottom: 8 },
      xAxis: { type: 'category', data: d.categorias,
        axisLabel: { interval: 0, width: 110, overflow: 'truncate', rotate: d.categorias.length > 5 ? 30 : 0 } },
      yAxis: { type: 'value', min: 0, name: 'Tasa (%)', axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } },
      series: d.series.map(function (s, k) {
        return { type: 'bar', name: s.nombre, data: s.valores, barMaxWidth: 14,
          itemStyle: { color: T.secuencial[Math.min(T.secuencial.length - 1, 2 + Math.round(k * (T.secuencial.length - 3) / Math.max(1, d.series.length - 1)))] } };
      })
    }, d);
  };

  /** Mapa de calor. z[fila][columna]; null = sin base (celda vacia). */
  G.mapaCalor = function (id, d) {
    var datos = [], max = 0, min = Infinity;
    d.z.forEach(function (fila, i) {
      fila.forEach(function (v, j) {
        if (v === null || v === undefined || isNaN(v)) return;
        datos.push([j, i, v]); if (v > max) max = v; if (v < min) min = v;
      });
    });
    if (!datos.length) { G.vacio(id); return; }
    var unidad = d.unidad || '';
    dibuja(id, {
      tooltip: { formatter: function (p) {
        return '<b>' + d.y[p.value[1]] + '</b> · ' + d.x[p.value[0]] + '<br>' +
          (unidad === '%' ? pct(p.value[2]) : (d.formato ? d.formato(p.value[2]) : num(p.value[2])));
      } },
      grid: { top: 8, right: 16, bottom: 56 },
      xAxis: { type: 'category', data: d.x, splitArea: { show: false }, axisLine: { show: false },
        axisLabel: { interval: 0, rotate: d.x.length > 8 ? 40 : 0 } },
      yAxis: { type: 'category', data: d.y, axisLine: { show: false },
        axisLabel: { width: 170, overflow: 'truncate' } },
      visualMap: { min: d.min !== undefined ? d.min : Math.min(0, min), max: d.max !== undefined ? d.max : max,
        calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 160, itemWidth: 10,
        inRange: { color: d.colores || T.secuencial },
        formatter: function (v) { return unidad === '%' ? pct(v, 0) : (d.formato ? d.formato(v) : num(v)); } },
      series: [{ type: 'heatmap', data: datos,
        itemStyle: { borderColor: '#FFFFFF', borderWidth: 2, borderRadius: 3 },
        label: { show: d.x.length * d.y.length <= 160, fontSize: 10,
          formatter: function (p) { return unidad === '%' ? dec(p.value[2], 0) : (d.formato ? d.formato(p.value[2]) : num(p.value[2])); },
          color: T.texto },
        emphasis: { itemStyle: { borderColor: T.texto, borderWidth: 1 } } }]
    }, d);
  };

  /** Diagramas de cajas con los cinco numeros publicados. */
  G.cajas = function (id, d) {
    if (!d.grupos.length) { G.vacio(id); return; }
    dibuja(id, {
      tooltip: { trigger: 'item', formatter: function (p) {
        var g = d.grupos[p.dataIndex];
        return '<b>' + g.nombre + '</b> · n = ' + num(g.n) + '<br>Máx ' + dec(g.max, 2) + '<br>Q3 ' + dec(g.q3, 2) +
          '<br>Mediana ' + dec(g.mediana, 2) + '<br>Q1 ' + dec(g.q1, 2) + '<br>Mín ' + dec(g.min, 2) +
          '<br>Media ' + dec(g.media, 2);
      } },
      grid: { top: 24 },
      xAxis: { type: 'category', data: d.grupos.map(function (g) { return g.nombre; }),
        axisLabel: { interval: 0, width: 120, overflow: 'truncate' } },
      yAxis: { type: 'value', name: d.tituloY, scale: true },
      series: [{ type: 'boxplot', data: d.grupos.map(function (g, k) {
        return { value: [g.min, g.q1, g.mediana, g.q3, g.max],
          itemStyle: { color: T.hexA(T.categorica[k % T.categorica.length], 0.16),
            borderColor: T.categorica[k % T.categorica.length], borderWidth: 1.6 } };
      }), boxWidth: [16, 48] },
      { type: 'scatter', name: 'Media', symbol: 'diamond', symbolSize: 9, itemStyle: { color: T.texto },
        data: d.grupos.map(function (g) { return g.media; }), tooltip: { show: false } }]
    }, d);
  };

  /** Histogramas comparados, en porcentaje dentro de cada grupo. */
  G.histograma = function (id, d) {
    dibuja(id, {
      legend: {},
      tooltip: { trigger: 'axis', valueFormatter: function (v) { return pct(v); } },
      xAxis: { type: 'value', name: d.tituloX, nameLocation: 'middle', nameGap: 28, scale: true },
      yAxis: { type: 'value', min: 0, name: '% del grupo', axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } },
      series: d.series.map(function (s, k) {
        var tot = s.conteos.reduce(function (a, b) { return a + b; }, 0) || 1;
        var color = T.categorica[k % T.categorica.length];
        return { type: 'line', step: 'middle', name: s.nombre, symbol: 'none',
          lineStyle: { color: color, width: 1.8 }, itemStyle: { color: color },
          areaStyle: { color: T.hexA(color, 0.12) },
          data: s.conteos.map(function (c, i) {
            return [Math.round(((s.bordes[i] + s.bordes[i + 1]) / 2) * 1000) / 1000, 100 * c / tot];
          }) };
      })
    }, d);
  };

  /** Diagrama de flujos (Sankey). */
  G.sankey = function (id, d) {
    var nodos = d.etiquetas.map(function (e, i) { return { name: e, itemStyle: { color: d.colores[i], borderColor: d.colores[i] } }; });
    var enlaces = d.origen.map(function (o, i) {
      return { source: d.etiquetas[o], target: d.etiquetas[d.destino[i]], value: d.valor[i] };
    });
    dibuja(id, {
      tooltip: { trigger: 'item', formatter: function (p) {
        if (p.dataType === 'edge') return p.data.source.replace('Desde: ', '') + ' → ' + p.data.target.replace('Hacia: ', '') + '<br><b>' + num(p.data.value) + '</b> estudiantes';
        return '<b>' + p.name + '</b><br>' + num(p.value) + ' estudiantes';
      } },
      series: [{ type: 'sankey', left: 8, right: 160, top: 16, bottom: 16, nodeWidth: 14, nodeGap: 10,
        draggable: false, data: nodos, links: enlaces, emphasis: { focus: 'adjacency' },
        lineStyle: { color: 'source', opacity: 0.28, curveness: 0.5 },
        label: { color: T.texto, fontSize: 12 } }]
    }, d);
  };

  /** Una barra apilada unica (reparto). Se comparan longitudes, no angulos. */
  G.barraApiladaUnica = function (id, d) {
    var tot = d.partes.reduce(function (a, p) { return a + (p.valor || 0); }, 0) || 1;
    var colores = [T.serieSecundaria, T.evento, T.categorica[2], T.categorica[3]];
    dibuja(id, {
      legend: { bottom: 0, top: 'auto' },
      tooltip: { trigger: 'item', formatter: function (p) { return '<b>' + p.seriesName + '</b><br>' + num(p.value) + ' · ' + pct(100 * p.value / tot); } },
      grid: { top: 8, bottom: 40, left: 8, right: 8, containLabel: false },
      xAxis: { type: 'value', max: tot, show: false },
      yAxis: { type: 'category', data: [''], show: false },
      series: d.partes.map(function (p, k) {
        return { type: 'bar', name: p.nombre, stack: 'u', data: [p.valor], barWidth: 56,
          itemStyle: { color: colores[k % colores.length], borderRadius: 0 },
          label: { show: p.valor / tot > 0.06, position: 'inside', fontSize: 13, fontWeight: 600,
            color: k === 0 ? T.texto : '#FFFFFF', formatter: function () { return pct(100 * p.valor / tot); } } };
      })
    }, d);
  };

  /** Mini-tendencia (sin ejes). */
  G.chispa = function (nodo, valores, color, opciones) {
    opciones = opciones || {};
    var limpio = valores.map(function (v) { return v === null || v === undefined || isNaN(v) ? null : v; });
    var vals = limpio.filter(function (v) { return v !== null; });
    if (!vals.length) return;
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), r = (mx - mn) || 1;
    var iu = limpio.length - 1; while (iu > 0 && limpio[iu] === null) iu--;
    dibuja(nodo, {
      animation: false,
      grid: { left: 2, right: 2, top: 4, bottom: 2, containLabel: false },
      tooltip: { show: false },
      xAxis: { type: 'category', show: false, boundaryGap: false, data: (opciones.x || limpio.map(function (_, i) { return i; })) },
      yAxis: { type: 'value', show: false, min: mn - r * 0.15, max: mx + r * 0.15 },
      series: [{ type: 'line', data: limpio, symbol: 'none', smooth: false, connectNulls: false,
        lineStyle: { color: color || T.serie, width: 1.8 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [{ offset: 0, color: T.hexA(color || T.serie, 0.18) }, { offset: 1, color: T.hexA(color || T.serie, 0) }] } },
        markPoint: { symbol: 'circle', symbolSize: 6, itemStyle: { color: color || T.serie },
          data: [{ coord: [iu, limpio[iu]] }], label: { show: false } } }]
    });
  };

  /**
   * Abanico de pronostico: historia solida, media punteada, bandas 80 y 95 %.
   * d: {periodos, historico[], horizonte[], media[], li80[], ls80[], li95[], ls95[], unidad, atenuado}
   */
  G.abanico = function (id, d) {
    var nH = d.historico.length, nF = d.media.length;
    var x = d.periodos.concat(d.horizonte);
    function relleno(arr) {   // historia en blanco, pronostico con el valor
      var out = []; for (var i = 0; i < nH; i++) out.push(i === nH - 1 ? d.historico[nH - 1] : null);
      return out.concat(arr);
    }
    // Bandas: arrancan en el ultimo valor observado con ancho cero, para que el abanico se abra desde «hoy».
    function relleno0(arr, ultimo) { var out = []; for (var i = 0; i < nH; i++) out.push(i === nH - 1 ? ultimo : null); return out.concat(arr); }
    var hU = d.historico[nH - 1];
    var base95 = relleno0(d.li95, hU);
    var ancho95 = relleno0(d.ls95.map(function (v, i) { return v - d.li95[i]; }), 0);
    var base80 = relleno0(d.li80, hU);
    var ancho80 = relleno0(d.ls80.map(function (v, i) { return v - d.li80[i]; }), 0);
    var hist = d.historico.concat(new Array(nF).fill(null));
    var color = d.atenuado ? T.texto4 : T.serie;
    var op = d.atenuado ? 0.55 : 1;
    var unidad = d.unidad || '';
    function f(v) { return unidad === '%' ? pct(v) : num(v); }
    dibuja(id, {
      legend: { data: ['Observado', 'Pronóstico (media)', 'Intervalo 80 %', 'Intervalo 95 %'] },
      tooltip: { trigger: 'axis', formatter: function (ps) {
        var i = ps[0].dataIndex, h = '<div style="font-weight:600;margin-bottom:4px">' + x[i] + '</div>';
        if (i < nH) return h + 'Observado: <b>' + f(d.historico[i]) + '</b>';
        var k = i - nH;
        return h + 'Pronóstico: <b>' + f(d.media[k]) + '</b><br>80 %: ' + f(d.li80[k]) + ' – ' + f(d.ls80[k]) +
          '<br>95 %: ' + f(d.li95[k]) + ' – ' + f(d.ls95[k]);
      } },
      xAxis: { type: 'category', data: x, boundaryGap: false },
      yAxis: { type: 'value', min: 0, name: unidad === '%' ? 'Tasa (%)' : 'Ausentes',
        axisLabel: { formatter: function (v) { return ejeNum(v) + (unidad === '%' ? ' %' : ''); } } },
      series: [
        { type: 'line', name: 'b95', stack: 'b95', data: base95, symbol: 'none', lineStyle: { opacity: 0 }, tooltip: { show: false }, silent: true },
        { type: 'line', name: 'Intervalo 95 %', stack: 'b95', data: ancho95, symbol: 'none', lineStyle: { opacity: 0 },
          areaStyle: { color: T.hexA(color, 0.12 * op) }, itemStyle: { color: T.hexA(color, 0.25 * op) }, silent: true },
        { type: 'line', name: 'b80', stack: 'b80', data: base80, symbol: 'none', lineStyle: { opacity: 0 }, tooltip: { show: false }, silent: true },
        { type: 'line', name: 'Intervalo 80 %', stack: 'b80', data: ancho80, symbol: 'none', lineStyle: { opacity: 0 },
          areaStyle: { color: T.hexA(color, 0.24 * op) }, itemStyle: { color: T.hexA(color, 0.45 * op) }, silent: true },
        { type: 'line', name: 'Observado', data: hist, symbolSize: 6, itemStyle: { color: d.atenuado ? T.texto3 : T.texto },
          lineStyle: { color: d.atenuado ? T.texto3 : T.texto, width: 2 } },
        { type: 'line', name: 'Pronóstico (media)', data: relleno(d.media), symbol: 'emptyCircle', symbolSize: 7,
          itemStyle: { color: color }, lineStyle: { color: color, width: 2.25, type: 'dashed' },
          markLine: { silent: true, symbol: 'none', data: [{ xAxis: d.periodos[nH - 1] }],
            lineStyle: { color: T.bordeFuerte, type: 'solid' }, label: { formatter: 'hoy', color: T.texto3, fontSize: 10 } } }
      ]
    }, d);
  };

  /** Barras horizontales apiladas por semaforo (una fila por categoria). */
  G.barrasSemaforo = function (id, d) {
    var orden = ['verde', 'amarillo', 'naranja', 'rojo'];
    dibuja(id, {
      legend: { data: orden.map(function (s) { return T.riesgoTexto[s]; }) },
      tooltip: tooltipEje({ defecto: d.porcentaje ? '%' : '' }),
      grid: { top: 36, right: 24 },
      xAxis: { type: 'value', min: 0, max: d.porcentaje ? 100 : null,
        axisLabel: { formatter: function (v) { return ejeNum(v) + (d.porcentaje ? ' %' : ''); } } },
      yAxis: { type: 'category', data: d.categorias, axisLabel: { width: 220, overflow: 'truncate' } },
      series: orden.map(function (s) {
        return { type: 'bar', stack: 's', name: T.riesgoTexto[s], data: d.valores[s], barMaxWidth: 22,
          itemStyle: { color: T.riesgo[s], borderRadius: 0, borderColor: '#FFFFFF', borderWidth: 1 } };
      })
    }, d);
  };

  /** Curva generica x-y (ROC, captura, calibracion) con diagonal de referencia. */
  G.curva = function (id, d) {
    var series = d.series.map(function (s, k) {
      return { type: 'line', name: s.nombre, data: s.x.map(function (v, i) { return [v, s.y[i]]; }),
        symbol: s.puntos ? 'circle' : 'none', symbolSize: s.puntos ? 7 : 0, smooth: false,
        itemStyle: { color: s.color || T.categorica[k] }, lineStyle: { color: s.color || T.categorica[k], width: 2.25 },
        areaStyle: s.area ? { color: T.hexA(s.color || T.categorica[k], 0.08) } : null };
    });
    if (d.diagonal) {
      series.push({ type: 'line', name: d.diagonal, data: [[0, 0], [1, 1]], symbol: 'none', silent: true,
        lineStyle: { color: T.texto4, type: 'dashed', width: 1.2 }, itemStyle: { color: T.texto4 } });
    }
    if (d.marca) {
      series[0].markLine = { silent: true, symbol: 'none', data: [{ xAxis: d.marca.x }],
        lineStyle: { color: T.texto3, type: 'dashed' }, label: { formatter: d.marca.texto, color: T.texto2, fontSize: 11 } };
    }
    dibuja(id, {
      legend: {},
      tooltip: { trigger: 'axis', formatter: function (ps) {
        return ps.filter(function (p) { return p.seriesName !== d.diagonal; }).map(function (p) {
          return p.marker + p.seriesName + ': ' + (d.pct ? pct(100 * p.value[0], 0) + ' → <b>' + pct(100 * p.value[1], 1) + '</b>'
            : dec(p.value[0], 2) + ' → <b>' + dec(p.value[1], 3) + '</b>');
        }).join('<br>');
      } },
      xAxis: { type: 'value', min: 0, max: 1, name: d.ejeX, nameLocation: 'middle', nameGap: 28,
        axisLabel: { formatter: function (v) { return d.pct ? Math.round(v * 100) + ' %' : dec(v, 1); } } },
      yAxis: { type: 'value', min: 0, max: 1, name: d.ejeY, nameTextStyle: { align: 'left' },
        axisLabel: { formatter: function (v) { return d.pct ? Math.round(v * 100) + ' %' : dec(v, 1); } } },
      series: series
    }, d);
  };

  /** Barras horizontales simples (importancia, sensibilidad). */
  G.barrasH = function (id, d) {
    var nodo = document.getElementById(id);
    if (nodo && d.categorias.length > 10) nodo.style.height = (100 + 30 * d.categorias.length) + 'px';
    dibuja(id, {
      tooltip: { trigger: 'item', formatter: d.tooltip || function (p) { return '<b>' + p.name + '</b><br>' + dec(p.value, 3); } },
      grid: { top: 8, right: 64, left: 8 },
      xAxis: { type: 'value', min: d.min, max: d.max, axisLabel: { formatter: d.formatoEje || function (v) { return ejeNum(v); } } },
      yAxis: { type: 'category', data: d.categorias, inverse: true, axisLabel: { width: 260, overflow: 'truncate', color: T.texto2 } },
      series: [{ type: 'bar', barMaxWidth: 16,
        data: d.valores.map(function (v, i) {
          return { value: v, itemStyle: { color: d.colores ? d.colores[i] : T.serie,
            borderRadius: v >= 0 ? [0, 3, 3, 0] : [3, 0, 0, 3] } };
        }),
        label: { show: true, position: 'right', color: T.texto2, fontSize: 11,
          formatter: d.formatoEtiqueta || function (p) { return dec(p.value, 3); } } }]
    }, d);
  };

  /** Barras de rango (tornado): de min a max por variable, con el valor actual. */
  G.tornado = function (id, d) {
    var nodo = document.getElementById(id);
    if (nodo) nodo.style.height = Math.max(220, 90 + 34 * d.categorias.length) + 'px';
    dibuja(id, {
      tooltip: { trigger: 'item', formatter: function (p) {
        var i = p.dataIndex;
        return '<b>' + d.categorias[i] + '</b><br>' + d.textos[i];
      } },
      grid: { top: 16, right: 40, left: 8 },
      xAxis: { type: 'value', min: 0, max: function (v) { return Math.min(100, Math.ceil((v.max + 5) / 10) * 10); },
        axisLabel: { formatter: function (v) { return ejeNum(v) + ' %'; } } },
      yAxis: { type: 'category', data: d.categorias, inverse: true, axisLabel: { width: 240, overflow: 'truncate', color: T.texto2 } },
      series: [
        { type: 'bar', stack: 't', data: d.minimos, itemStyle: { color: 'transparent' }, silent: true, tooltip: { show: false }, barMaxWidth: 14 },
        { type: 'bar', stack: 't', data: d.rangos, barMaxWidth: 14,
          itemStyle: { color: T.hexA(T.serie, 0.35), borderRadius: 3 } },
        { type: 'scatter', data: d.actual, symbol: 'rect', symbolSize: [3, 20], itemStyle: { color: T.texto }, tooltip: { show: false },
          markLine: d.referencia !== undefined ? { silent: true, symbol: 'none', data: [{ xAxis: d.referencia }],
            lineStyle: { color: T.marca, type: 'dashed' }, label: { formatter: 'perfil actual', color: T.marca, fontSize: 10 } } : null }
      ]
    }, d);
  };

})(window);
