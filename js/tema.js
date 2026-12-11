/* ==========================================================================
   SAT-ITM · tema.js
   Tokens de diseno para JavaScript (espejo de las variables de css/estilos.css)
   y el UNICO tema de ECharts de la aplicacion.
   No contiene logica de calculo.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};

  var T = {
    marca: '#0C215B', marcaTinte: '#EEF1F8',
    fondo: '#F8FAFC', superficie: '#FFFFFF', sutil: '#F1F5F9',
    borde: '#E2E8F0', bordeFuerte: '#CBD5E1',
    texto: '#0F172A', texto2: '#475569', texto3: '#64748B', texto4: '#94A3B8',
    fuente: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',

    // Escala de riesgo atenuada, distinguible con daltonismo (se acompana siempre de texto y forma).
    riesgo: { verde: '#2E8B74', amarillo: '#E0B23E', naranja: '#D97B2E', rojo: '#B83D3D' },
    riesgoTexto: { verde: 'Bajo', amarillo: 'Moderado', naranja: 'Alto', rojo: 'Muy alto' },
    riesgoOrden: ['rojo', 'naranja', 'amarillo', 'verde'],

    // Paleta categorica de 8 colores apagados.
    categorica: ['#2F5D9E', '#E08E45', '#3C9D8F', '#C45A75', '#8170B8', '#9AA33F', '#5FA8D3', '#8D6E63'],
    // Secuencial para mapas de calor (pizarra -> azul acero).
    secuencial: ['#F1F5F9', '#D3DEEE', '#A9BEDD', '#7698C5', '#4A73AB', '#2F5D9E', '#1D3E70'],
    // Secuencial de riesgo, construida solo con tokens de la escala de riesgo.
    secuencialRiesgo: ['#F1F5F9', '#FBF3DC', '#FBEBDD', '#D97B2E', '#B83D3D', '#8A2828'],
    // Divergente para correlaciones.
    divergente: ['#B83D3D', '#E9B7A8', '#F1F5F9', '#A9BEDD', '#2F5D9E'],

    serie: '#2F5D9E',          // serie unica principal
    serieSecundaria: '#CBD5E1', // resto de la base, contexto
    evento: '#E08E45',
    alerta: '#B83D3D'
  };
  SAT.TEMA = T;

  /* La paleta de datos.js (Okabe-Ito) solo la usaba la capa de presentacion.
     Se sustituye aqui por los tokens del sistema de diseno. La aritmetica no
     depende de ella. */
  if (SAT.PALETA) {
    SAT.PALETA.categorica = T.categorica.slice();
    SAT.PALETA.azul = T.serie;
    SAT.PALETA.gris = T.texto3;
    SAT.PALETA.alerta = T.alerta;
    SAT.PALETA.favorable = T.riesgo.verde;
  }

  function hexA(hex, a) {
    var n = parseInt(String(hex).slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  T.hexA = hexA;

  var eje = {
    axisLine: { show: true, lineStyle: { color: T.bordeFuerte } },
    axisTick: { show: false },
    axisLabel: { color: T.texto3, fontSize: 11, fontFamily: T.fuente, hideOverlap: true },
    splitLine: { show: true, lineStyle: { color: T.sutil, type: [4, 3] } },
    nameTextStyle: { color: T.texto3, fontSize: 11, fontFamily: T.fuente }
  };
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  var ejeCat = copia(eje); ejeCat.splitLine.show = false;
  var ejeVal = copia(eje); ejeVal.axisLine.show = false;

  T.echarts = {
    color: T.categorica,
    backgroundColor: 'transparent',
    textStyle: { fontFamily: T.fuente, color: T.texto2 },
    title: { show: false },
    grid: { left: 8, right: 16, top: 52, bottom: 8, containLabel: true },
    legend: {
      top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, itemGap: 16,
      textStyle: { color: T.texto2, fontSize: 12, fontFamily: T.fuente }
    },
    tooltip: {
      backgroundColor: T.texto, borderColor: T.texto, borderWidth: 0, padding: [8, 12],
      textStyle: { color: '#F8FAFC', fontSize: 12, fontFamily: T.fuente },
      extraCssText: 'border-radius:8px;box-shadow:0 8px 24px rgba(15,23,42,.18);',
      axisPointer: { lineStyle: { color: T.bordeFuerte }, crossStyle: { color: T.bordeFuerte },
        shadowStyle: { color: 'rgba(148,163,184,.12)' } }
    },
    categoryAxis: ejeCat,
    valueAxis: ejeVal,
    line: { symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.25 }, smooth: false },
    bar: { barMaxWidth: 36, itemStyle: { borderRadius: [3, 3, 0, 0] } },
    visualMap: { textStyle: { color: T.texto3, fontSize: 11 } }
  };

  if (global.echarts && global.echarts.registerTheme) {
    global.echarts.registerTheme('sat', T.echarts);
  }
})(window);
