/* ==========================================================================
   SAT-ITM · ui.js
   Componentes de interfaz reutilizables: elementos, iconos, popovers de
   informacion, menus desplegables accesibles, controles segmentados,
   tarjetas, avisos y chips de semaforo. Sin logica de calculo.
   ========================================================================== */
(function (global) {
  'use strict';
  var SAT = global.SAT = global.SAT || {};
  var UI = SAT.ui = {};
  var SVGNS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, hijos) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'texto') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k === 'clase') n.className = v;
      else if (k === 'al') n.addEventListener('click', v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (hijos || []).forEach(function (h) {
      if (h === null || h === undefined || h === false) return;
      n.appendChild(typeof h === 'string' ? document.createTextNode(h) : h);
    });
    return n;
  }
  UI.el = el;

  function icono(nombre) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    var u = document.createElementNS(SVGNS, 'use');
    u.setAttribute('href', '#i-' + nombre);
    s.appendChild(u);
    return s;
  }
  UI.icono = icono;

  /** Escapa texto para insertarlo en HTML. Funcion pura. */
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  UI.esc = esc;

  UI.debounce = function (fn, ms) {
    var t; return function () { var a = arguments, y = this; clearTimeout(t); t = setTimeout(function () { fn.apply(y, a); }, ms); };
  };

  /* =====================================================================
     Pila de elementos flotantes. Un (i) dentro de un menu abierto se apila
     sobre el sin cerrarlo. Escape cierra el de arriba y devuelve el foco a
     su disparador; un clic fuera cierra todo lo que no contenga el clic.
     ===================================================================== */
  var pila = [];   // [{ panel, disparador, cerrar }]
  function cerrarTope(devolverFoco) {
    var a = pila.pop();
    if (!a) return;
    a.cerrar();
    if (devolverFoco && a.disparador && document.body.contains(a.disparador)) a.disparador.focus();
  }
  /** Cierra, de arriba abajo, los flotantes que no contienen `nodo`. */
  function cerrarHasta(nodo) {
    while (pila.length) {
      var t = pila[pila.length - 1];
      if (nodo && (t.panel.contains(nodo) || t.disparador.contains(nodo))) break;
      pila.pop(); t.cerrar();
    }
  }
  UI.cerrarFlotantes = function () { cerrarHasta(null); };
  UI.hayFlotanteAbierto = function () { return pila.length > 0; };
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && pila.length) { ev.preventDefault(); cerrarTope(true); }
  });
  document.addEventListener('mousedown', function (ev) { if (pila.length) cerrarHasta(ev.target); });

  /** Icono (i) con explicacion emergente, accesible con teclado. */
  var contadorInfo = 0;
  function info(texto, alineacion) {
    var id = 'info-' + (++contadorInfo);
    var cont = el('span', { clase: 'info' });
    var btn = el('button', { type: 'button', clase: 'info__boton', 'aria-label': 'Más información',
      'aria-expanded': 'false', 'aria-controls': id }, [icono('info')]);
    var panel = el('span', { clase: 'info__panel' + (alineacion ? ' info__panel--' + alineacion : ''),
      id: id, role: 'tooltip', hidden: true });
    if (texto && texto.nodeType) panel.appendChild(texto); else panel.innerHTML = String(texto || '');
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var estaba = !panel.hidden;
      cerrarHasta(btn);
      if (estaba) { cerrarTope(false); return; }
      panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
      // Si el panel se sale de la pantalla, se alinea al lado contrario.
      var r = panel.getBoundingClientRect();
      if (r.right > global.innerWidth - 8) panel.className = 'info__panel info__panel--der';
      else if (r.left < 8) panel.className = 'info__panel info__panel--izq';
      pila.push({ panel: panel, disparador: btn, cerrar: function () {
        panel.hidden = true; btn.setAttribute('aria-expanded', 'false');
      } });
    });
    cont.appendChild(btn); cont.appendChild(panel);
    return cont;
  }
  UI.info = info;

  /** Convierte los <span class="info" data-info="..."> del HTML en popovers. */
  UI.mejorarInfos = function (raiz) {
    Array.prototype.forEach.call((raiz || document).querySelectorAll('span.info[data-info]'), function (s) {
      var nuevo = info(s.getAttribute('data-info'));
      s.parentNode.replaceChild(nuevo, s);
    });
  };

  /**
   * Chip con menu desplegable.
   * @param {Object} o {clave, valor, activo, construir(panel, cerrar), ancho, derecha, etiquetaAria}
   */
  var contadorMenu = 0;
  function desplegable(o) {
    var id = 'menu-' + (++contadorMenu);
    var cont = el('div', { clase: 'desplegable' });
    var chip = el('button', { type: 'button', clase: 'chip' + (o.activo ? ' chip--activo' : ''), 'data-clave': o.id || null,
      'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': id,
      'aria-label': o.etiquetaAria || null }, [
      o.clave ? el('span', { clase: 'chip__clave', texto: o.clave }) : null,
      el('span', { clase: 'chip__valor', texto: o.valor }),
      (function () { var s = icono('flecha'); s.setAttribute('class', 'chip__flecha'); return s; })()
    ]);
    var panel = el('div', { clase: 'popover' + (o.ancho ? ' popover--ancho' : '') + (o.derecha ? ' popover--derecha' : ''),
      id: id, role: 'dialog', 'aria-label': o.etiquetaAria || o.clave || o.valor, hidden: true });
    function cerrar() { cerrarHasta(chip); cerrarTope(true); }
    chip.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var estaba = !panel.hidden;
      cerrarHasta(chip);
      if (estaba) { cerrarTope(false); return; }
      panel.innerHTML = '';
      o.construir(panel, cerrar);
      panel.hidden = false; chip.setAttribute('aria-expanded', 'true');
      var r = panel.getBoundingClientRect();
      if (r.right > global.innerWidth - 8) panel.classList.add('popover--derecha');
      pila.push({ panel: panel, disparador: chip, cerrar: function () {
        panel.hidden = true; chip.setAttribute('aria-expanded', 'false');
        if (o.alCerrar) setTimeout(o.alCerrar, 0);
      } });
      var foco = panel.querySelector('button, select, input, [tabindex]');
      if (foco) foco.focus();
    });
    cont.appendChild(chip); cont.appendChild(panel);
    return cont;
  }
  UI.desplegable = desplegable;

  /** Control segmentado (botones excluyentes con aria-pressed). */
  function segmentado(opciones, actual, onSel, etiqueta, deshabilitado) {
    var cont = el('div', { clase: 'segmentado', role: 'group', 'aria-label': etiqueta || null });
    opciones.forEach(function (op) {
      var b = el('button', { type: 'button', texto: op.etiqueta, title: op.titulo || null,
        'aria-pressed': String(op.id === actual) });
      if (deshabilitado) b.disabled = true;
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(cont.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        onSel(op.id);
      });
      cont.appendChild(b);
    });
    return cont;
  }
  UI.segmentado = segmentado;

  /** Aviso con icono. `tipo`: 'info' | 'atencion'. `contenido`: html o nodo. */
  function aviso(tipo, contenido, accion) {
    var cuerpo = el('span');
    if (contenido && contenido.nodeType) cuerpo.appendChild(contenido); else cuerpo.innerHTML = contenido;
    var ic = el('span', { clase: 'aviso__icono' }, [icono(tipo === 'atencion' ? 'alerta' : 'info')]);
    return el('div', { clase: 'aviso' + (tipo === 'atencion' ? ' aviso--atencion' : ''),
      role: tipo === 'atencion' ? 'note' : null }, [ic, cuerpo, accion || null]);
  }
  UI.aviso = aviso;

  /** Tarjeta con cabecera estandar. */
  function tarjeta(o) {
    var titulo = el('h2', { clase: 'tarjeta__titulo' }, [o.titulo, o.info ? info(o.info) : null]);
    var izq = el('div', {}, [titulo, o.sub ? el('p', { clase: 'tarjeta__sub', html: o.sub }) : null]);
    var acc = el('div', { clase: 'tarjeta__acciones' }, o.acciones || []);
    var cuerpo = el('div', { clase: 'tarjeta__cuerpo' });
    if (o.cuerpo) {
      (Array.isArray(o.cuerpo) ? o.cuerpo : [o.cuerpo]).forEach(function (c) {
        if (!c) return;
        if (c.nodeType) cuerpo.appendChild(c); else cuerpo.insertAdjacentHTML('beforeend', c);
      });
    }
    var t = el('div', { clase: 'tarjeta' + (o.clase ? ' ' + o.clase : ''), id: o.id || null },
      [el('div', { clase: 'tarjeta__cabecera' }, [izq, acc]), cuerpo]);
    if (o.pie) t.appendChild(el('div', { clase: 'tarjeta__pie', html: o.pie }));
    return t;
  }
  UI.tarjeta = tarjeta;

  /** Boton pequeno de descarga. */
  UI.botonDescarga = function (texto, alClic, atributos) {
    var a = { type: 'button', clase: 'boton boton--fantasma boton--pequeno', al: alClic };
    Object.keys(atributos || {}).forEach(function (k) { a[k] = atributos[k]; });
    return el('button', a, [icono('descarga'), texto]);
  };

  /** Chip de semaforo: color + forma + texto. */
  UI.semaforo = function (s, corto) {
    var T = SAT.TEMA;
    var nombre = { rojo: 'Rojo', naranja: 'Naranja', amarillo: 'Amarillo', verde: 'Verde' }[s] || s;
    return el('span', { clase: 'semaforo semaforo--' + s,
      title: nombre + ': riesgo ' + (T.riesgoTexto[s] || '').toLowerCase() },
      [corto ? (T.riesgoTexto[s] || nombre) : nombre + ' · ' + (T.riesgoTexto[s] || '')]);
  };

  /** Esqueleto de carga para una tarjeta. */
  UI.esqueleto = function (alto) {
    return el('div', { clase: 'tarjeta' }, [el('div', { clase: 'tarjeta__cuerpo' }, [
      el('div', { clase: 'esqueleto esqueleto--linea', style: 'width:40%' }),
      el('div', { clase: 'esqueleto', style: 'height:' + (alto || 240) + 'px;margin-top:16px' })
    ])]);
  };
})(window);
