# SAT-ITM · Sistema de Alertas Tempranas de ausentismo y deserción

Aplicación web del Instituto Tecnológico Metropolitano para describir, pronosticar y
anticipar el ausentismo y la deserción estudiantil. **Versión 1, sobre datos en proceso
de validación.**

## Secciones

- **Inicio:** panorama ejecutivo con los indicadores principales y su tendencia.
- **Explorar:** análisis descriptivo y exploratorio con filtros combinables por facultad,
  programa, modalidad, nivel y variables socioeconómicas, con la metodología de cálculo
  y el tratamiento de casos seleccionables.
- **Pronósticos:** ausentes esperados en los próximos semestres, institucional, por
  facultad y por programa, siempre con su intervalo.
- **Riesgo:** distribución del riesgo de la cohorte actual, agregada.
- **Alertas:** lista de estudiantes en riesgo, protegida con contraseña y cifrada.
- **Simulador:** cómo cambia el riesgo estimado al variar un perfil hipotético.
- **Metodología:** definiciones, desempeño del modelo con intervalos de confianza y
  limitaciones de la versión.

## Protección de datos

El sitio publica únicamente conteos agregados y estadísticos resumen. Los grupos con
menos de 5 estudiantes no se desglosan, aunque siguen contando en los totales. La única
información individual es la lista de alertas: va **cifrada** (AES-256-GCM, con clave
derivada por PBKDF2-SHA256) y usa códigos internos, nunca documentos ni otros
identificadores. Sin la contraseña, el archivo es ilegible.

## Uso

Basta abrir el enlace publicado; no requiere instalación. Para ejecutarlo en local hay
que servirlo por HTTP (`python -m http.server`) y abrir `http://localhost:8000/`.

---

**Autoría.** Análisis estadístico, modelos de inteligencia artificial y desarrollo de la
aplicación: Marvin Luis Jiménez Narváez, Docente Ocasional, Facultad de Ciencias Exactas
y Aplicadas, Instituto Tecnológico Metropolitano.
