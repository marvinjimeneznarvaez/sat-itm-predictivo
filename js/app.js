/* ==========================================================================
   SAT-ITM · app.js
   Orquestador: carga de datos (descriptivos y predictivos), enrutador por
   fragmento (#/inicio, #/explorar, ...), insignias de origen de los datos,
   barra de filtros por seccion y descargas. Rutas de archivos siempre
   relativas, para funcionar en la subruta de GitHub Pages.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var F = SAT.filtros, G = SAT.graficos, UI = SAT.ui, V = SAT.vistas;

  var RUTAS = ['inicio', 'explorar', 'pronosticos', 'riesgo', 'alertas', 'simulador', 'metodologia'];
  var TITULOS = { inicio: 'Inicio', explorar: 'Explorar', pronosticos: 'Pronósticos', riesgo: 'Riesgo',
    alertas: 'Alertas', simulador: 'Simulador', metodologia: 'Metodología' };
  var est = { meta: null, hechos: null, socio: null, flujos: null, numericas: null, idx: null, filtros: null,
    origen: '', pred: null, ruta: null };
  SAT.estado = est;

  function $(id) { return document.getElementById(id); }

  /* =====================================================================
     Arranque
     ===================================================================== */
  function arrancar() {
    UI.mejorarInfos(document);
    if (location.protocol === 'file:') { errorFile(); return; }
    Promise.all([SAT.cargar(), SAT.prediccion.cargar()]).then(function (r) {
      var d = r[0];
      est.origen = d.origen;
      est.meta = d.meta; est.hechos = d.hechos; est.socio = d.socio;
      est.flujos = d.flujos; est.numericas = d.numericas;
      est.idx = SAT.indexa(est.meta, est.hechos);
      est.filtros = F.filtrosIniciales(est.meta);
      F.recalcularDerivados(est);
      est.pred = r[1];
      $('cargando').hidden = true;
      $('contenido').hidden = false;
      $('pie').hidden = false;
      marcarOrigen();
      conectar();
      navegar(true);
    }).catch(mostrarError);
  }

  function marcarOrigen() {
    var a = est.pred.archivos;
    var demoDesc = est.origen.indexOf('datos-demo') >= 0;
    var demos = [];
    if (demoDesc) demos.push('descriptivos');
    var demoModelo = ['metricas', 'importancia', 'riesgo_agregado', 'simulador'].some(function (k) { return a[k] && a[k].demo; });
    var demoPron = a.pronosticos && a.pronosticos.demo;
    if (demoModelo) demos.push('modelo');
    if (demoPron) demos.push('pronóstico');
    var ins = $('insignia-origen');
    ins.className = 'insignia' + (demos.length ? ' insignia--demo' : '');
    ins.textContent = demos.length ? 'Datos de demostración' : 'Datos v' + (est.meta.version || '');
    ins.title = demos.length ? 'Cifras simuladas en: ' + demos.join(', ') + '. Ninguna corresponde a estudiantes reales.'
      : 'Datos publicados, versión ' + (est.meta.version || 's/v');
    function insignia(sel, demo, falta) {
      Array.prototype.forEach.call(document.querySelectorAll('[data-origen="' + sel + '"]'), function (n) {
        n.hidden = !demo && !falta;
        n.className = 'insignia' + (demo ? ' insignia--demo' : '');
        n.textContent = falta ? 'Sin publicar' : 'Datos de demostración';
        n.title = demo ? 'Cifras simuladas que cumplen el contrato de datos. Se reemplazan al publicar los resultados.' : '';
      });
    }
    insignia('modelo', demoModelo, !a.riesgo_agregado && !a.simulador);
    insignia('pronostico', demoPron, !a.pronosticos);
    $('pie-version').textContent = est.meta.version || 's/v';
    $('pie-umbral').textContent = String(est.meta.suprimido_umbral);
    $('pie-origen').textContent = 'descriptivos ' + est.origen + ' · modelo ' + (demoModelo ? 'datos-demo/' : 'datos/') +
      ' · pronóstico ' + (demoPron ? 'datos-demo/' : 'datos/');
  }

  function mostrarError(e) {
    $('cargando').hidden = true;
    $('error').hidden = false;
    $('error-detalle').textContent = String(e && e.message ? e.message : e);
  }
  function errorFile() {
    $('cargando').hidden = true;
    $('error').hidden = false;
    $('error-titulo').textContent = 'Hay que abrir la aplicación desde un servidor';
    $('error-detalle').textContent = 'La página se abrió con doble clic (file://). Por seguridad el navegador bloquea la lectura de los datos en ese modo.';
  }

  /* =====================================================================
     Enrutador
     ===================================================================== */
  function rutaActual() {
    var r = String(location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return RUTAS.indexOf(r) >= 0 ? r : 'inicio';
  }

  function navegar(inicial) {
    var r = rutaActual();
    var anterior = est.ruta;
    if (anterior === 'alertas' && r !== 'alertas') V.salirAlertas();
    est.ruta = r;
    UI.cerrarFlotantes(false);
    RUTAS.forEach(function (x) { $('vista-' + x).hidden = x !== r; });
    Array.prototype.forEach.call(document.querySelectorAll('.navegacion a'), function (a) {
      if (a.getAttribute('data-ruta') === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = TITULOS[r] + ' · SAT-ITM';

    var barra = $('barra-filtros');
    if (r === 'explorar' || r === 'riesgo') {
      barra.hidden = false;
      F.construir(est, barra, alCambiarFiltros, r === 'explorar' ? 'completo' : 'riesgo');
    } else {
      barra.hidden = true;
    }
    if (!inicial) {
      global.scrollTo(0, 0);
      var h = document.querySelector('#vista-' + r + ' h1');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    }
    pintar(r);
    setTimeout(G.redimensionar, 40);
  }

  function pintar(r) {
    try {
      if (r === 'inicio') V.inicio();
      else if (r === 'explorar') SAT.explorar.refrescar();
      else if (r === 'pronosticos') V.pronosticos();
      else if (r === 'riesgo') V.riesgo();
      else if (r === 'alertas') V.alertas();
      else if (r === 'simulador') V.simulador();
      else if (r === 'metodologia') V.metodologia();
    } catch (e) {
      if (global.console) console.error(e);
      var c = document.querySelector('#vista-' + r);
      if (c) c.appendChild(UI.aviso('atencion', 'No se pudo dibujar esta sección: ' + UI.esc(e.message || e)));
    }
  }

  function alCambiarFiltros() {
    if (est.ruta === 'explorar') SAT.explorar.refrescar();
    else if (est.ruta === 'riesgo') V.riesgo();
  }
  SAT.refrescar = alCambiarFiltros;

  /* =====================================================================
     Conexiones globales
     ===================================================================== */
  function conectar() {
    global.addEventListener('hashchange', function () { navegar(false); });
    global.addEventListener('resize', UI.debounce(G.redimensionar, 160));
    document.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-png]');
      if (b) G.descargarPNG(b.getAttribute('data-png'), b.getAttribute('data-nombre'));
    });
    // Al cerrar o recargar la pagina, la lista descifrada tambien se descarta.
    global.addEventListener('pagehide', function () { V.salirAlertas(); });
  }

  document.addEventListener('DOMContentLoaded', arrancar);

})(window);
