# SAT-ITM · Sistema de Alertas Tempranas · versión 1

Sitio estático: HTML, CSS y JavaScript de navegador. **No necesita Node.js, ni npm, ni compilación.**
Dependencias externas, solo por CDN: **Apache ECharts 5.5.1** (cdnjs) y la fuente **Inter** (Google Fonts).

Secciones: Inicio · Explorar · Pronósticos · Riesgo · Alertas · Simulador · Metodología.
La navegación usa el fragmento de la dirección (`#/inicio`, `#/riesgo`…), así que funciona en la subruta
de GitHub Pages sin configuración.

---

## Cómo verlo en este equipo

Hay que servirlo por HTTP (con doble clic el navegador bloquea la lectura de los JSON):

```
cd "C:\ProyectosClaude\SAT-ITM\App Descriptiva\app"
python -m http.server 8000
```

| Qué | Dirección |
|---|---|
| Aplicación | <http://localhost:8000/> |
| Pruebas | <http://localhost:8000/pruebas/pruebas.html> |

La sección **Alertas** necesita `localhost` o HTTPS: el descifrado usa Web Crypto, que el navegador solo
habilita en contextos seguros. Con los datos de demostración la contraseña de prueba es la del contrato.

---

## Qué datos usa

Cada archivo se busca primero en `datos/` y, si no existe, en `datos-demo/`. Cuando algo sale de
`datos-demo/`, la cabecera muestra la insignia **«Datos de demostración»** y cada sección afectada lleva la suya.

| Archivo | Real | Demostración | Contrato |
|---|---|---|---|
| Descriptivos (`meta`, `hechos`, `socio`, `flujos`, `numericas`) | `datos/` | `datos-demo/` | `CONTRATO_DATOS.md` |
| `modelo/metricas.json`, `importancia.json`, `riesgo_agregado.json`, `simulador.json` | `datos/modelo/` | `datos-demo/modelo/` | `CONTRATO_PREDICCION.md` |
| Lista cifrada | `datos/modelo/lista.cifrada.json` | `datos-demo/modelo/lista.cifrada.demo.json` | `CONTRATO_PREDICCION.md` |
| `pronostico/pronosticos.json` | `datos/pronostico/` | `datos-demo/pronostico/` | `CONTRATO_PRONOSTICO.md` |

Los datos de demostración son **simulados** (semilla fija). Para regenerarlos:

```
python -I generar_datos_demo.py                                   (descriptivos)
..\..\.venv\Scripts\python.exe -I generar_datos_predictivos_demo.py   (modelo, pronóstico y lista cifrada)
```

El segundo usa el paquete `cryptography` para cifrar la lista simulada y solo toma de `datos/meta.json`
los nombres de facultades y programas, para que los índices sean válidos.

### Semántica del simulador (la que implementa `js/prediccion.js`)

- `variable[i]` es el índice en `variables` (o -1 en una hoja); `izq`/`der` son identificadores de `nodo`.
- Si el valor falta, va a la izquierda cuando `nan_izq[i]` es verdadero; si no, `x <= umbral` va a la izquierda.
- puntaje = `base` + suma de las hojas; enlace logit; después interpolación lineal en `calibracion`
  con recorte en los extremos (como `numpy.interp`).
- Lineal: `coeficientes[id]` numérico multiplica el valor; un objeto `{código: coeficiente}` se usa para categóricas.
- Categóricas: el valor es el código = posición en `categorias`.
- La sección Simulador y las pruebas verifican los `casos_prueba` con error menor de 1e-6.

---

## Pruebas

1. **En el navegador**: <http://localhost:8000/pruebas/pruebas.html>. La barra queda verde si todo pasa.
   Grupos 1-9: motor de tasas, filtros, tablas y CSV. 10: integración con los datos publicados.
   11: simulador (árboles, lineal, calibración, semáforo, sensibilidad). 12: coherencia del abanico y
   reconciliación del pronóstico. 13: casos de prueba del simulador publicado, abanico y reconciliación
   del pronóstico publicado, y descifrado (contraseña correcta, incorrecta, caja alterada y que nada se
   guarde en el almacenamiento del navegador).
2. **Sintaxis sin Node.js**: `python -I pruebas/comprobar_sintaxis.py` (ver `pruebas/README_sintaxis.md`).
3. **Motor contra cifras publicadas**: `python -I pruebas/verificar_motor.py`.

---

## Publicar en GitHub Pages

Todas las rutas son relativas. Copiar el contenido de `app/` en la raíz del repositorio y activar
*Settings → Pages → Deploy from a branch → main / (root)*. `robots.txt` y la etiqueta
`<meta name="robots" content="noindex, nofollow, noarchive">` piden a los buscadores no indexar el sitio.

---

## Estructura

```
app/
  index.html                 estructura, navegación y textos fijos
  css/estilos.css            sistema de diseño (tokens de color, tipografía, espaciado)
  js/datos.js                carga y motor de tasas (sin cambios de cálculo)
  js/tema.js                 tokens para JS y el tema único de ECharts
  js/ui.js                   componentes: popovers (i), menús, segmentados, tarjetas, avisos, semáforo
  js/filtros.js              barra de filtros compacta y funciones puras del estado de filtros
  js/graficos.js             gráficos ECharts y descarga PNG con título y fuente
  js/tablas.js               tablas, contingencia, correlaciones y CSV
  js/prediccion.js           lógica predictiva pura: descifrado, simulador, verificaciones
  js/explorar.js             sección Explorar
  js/predictivas.js          Pronósticos, Riesgo, Alertas y Simulador
  js/inicio.js               portada ejecutiva
  js/metodologia.js          página de Metodología
  js/app.js                  arranque, enrutador e insignias de origen
  img/logo_itm_blanco.png    logo en negativo para el encabezado azul (derivado de logo_itm_alt.png)
```

## Decisiones de diseño

- **Color.** Base en grises pizarra; el azul ITM `#0C215B` es el único color de marca (encabezado, botón
  primario, estado activo). Riesgo en verde, ámbar, naranja y rojo atenuados, siempre acompañados de
  texto y de una forma distinta (círculo, rombo, triángulo, cuadrado) para que se lean con daltonismo.
- **Privacidad de la lista.** Se descifra en el navegador y vive solo en memoria: no se escribe en
  `localStorage`, `sessionStorage` ni cookies, y se borra al salir de la sección o cerrar la página.
- **Se conservan** todas las reglas del tablero anterior: censura, periodos provisionales, anomalías,
  supresión de grupos menores de 5, cifras inestables con n < 30, eje desde cero y fórmula al pie.
