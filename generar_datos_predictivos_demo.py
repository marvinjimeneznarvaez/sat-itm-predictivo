# -*- coding: utf-8 -*-
"""
Genera datos SIMULADOS de las secciones predictivas, conformes a
`App Descriptiva/CONTRATO_PREDICCION.md` y `App Descriptiva/CONTRATO_PRONOSTICO.md`.

NINGUNA cifra procede de estudiantes reales: todo sale de un generador
pseudoaleatorio con semilla fija. Solo se toman de `meta.json` los catalogos
(nombres de facultades y programas, modalidades y niveles), que no son datos
personales, para que los indices de los archivos simulados sean validos con el
catalogo que la aplicacion tenga cargado.

Salida:
  datos-demo/modelo/metricas.json
  datos-demo/modelo/importancia.json
  datos-demo/modelo/riesgo_agregado.json
  datos-demo/modelo/simulador.json          (con 5 casos_prueba evaluados aqui)
  datos-demo/modelo/lista.cifrada.demo.json (AES-256-GCM, contrasena de prueba)
  datos-demo/pronostico/pronosticos.json

Uso (necesita el paquete `cryptography`):
  ..\\..\\.venv\\Scripts\\python.exe -I generar_datos_predictivos_demo.py

Semantica del simulador (la misma que implementa js/prediccion.js):
  * `variable[i]` es el indice en `variables` (o -1 en una hoja).
  * Regla de division: si el valor falta (null) va a la izquierda cuando
    `nan_izq[i]` es verdadero; si no, `x <= umbral` va a la izquierda.
  * `izq`/`der` son identificadores de `nodo`; -1 en las hojas.
  * puntaje = base + suma de `valor` de la hoja de cada arbol;
    enlace logit -> p = 1 / (1 + e^-puntaje); despues interpolacion lineal en
    `calibracion` (x, y), con recorte en los extremos (como numpy.interp).
  * Categoricas: el valor es el codigo = posicion en `categorias`.
"""
import base64
import json
import math
import os
import random
from datetime import datetime
from pathlib import Path
from statistics import NormalDist

SEMILLA = 20261210
rng = random.Random(SEMILLA)
N01 = NormalDist()

RAIZ = Path(__file__).resolve().parent
SAL_MOD = RAIZ / "datos-demo" / "modelo"
SAL_PRO = RAIZ / "datos-demo" / "pronostico"
SAL_MOD.mkdir(parents=True, exist_ok=True)
SAL_PRO.mkdir(parents=True, exist_ok=True)

CONTRASENA_PRUEBA = "prueba-sat-itm-2026"   # solo para datos simulados
ITERACIONES = 600_000
GENERADO = datetime(2026, 12, 10, 9, 0, 0).isoformat()


def guardar(ruta, obj):
    with open(ruta, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"  {ruta.relative_to(RAIZ)}  ({ruta.stat().st_size:,} B)")


def r4(x):
    return round(float(x), 4)


# --------------------------------------------------------------------------
# Catalogos (solo nombres; sin datos de personas)
# --------------------------------------------------------------------------
ruta_meta = RAIZ / "datos" / "meta.json"
if not ruta_meta.exists():
    ruta_meta = RAIZ / "datos-demo" / "meta.json"
META = json.loads(ruta_meta.read_text(encoding="utf-8"))
FACS = [i for i, f in enumerate(META["facultades"]) if "sin dato" not in f["nombre"]]
PROGS = []
for i, p in enumerate(META["programas"]):
    if "__suprimido__" in str(p["id"]) or "sin dato" in str(p["nombre"]):
        continue
    fac = p["facultad"]
    if isinstance(fac, str):
        fac = [f["id"] for f in META["facultades"]].index(fac)
    if fac in FACS:
        PROGS.append((i, fac, p["nombre"]))
MODS = [i for i, m in enumerate(META["modalidades"]) if "sin dato" not in str(m)]
NIVS = [i for i, n in enumerate(META["niveles"]) if isinstance(n, int)]
NIVEL1 = META["niveles"].index(1) if 1 in META["niveles"] else NIVS[0]
print(f"Catalogo: {ruta_meta.relative_to(RAIZ)} · {len(FACS)} facultades · {len(PROGS)} programas")

UMBRALES = {"rojo": 0.55, "naranja": 0.40, "amarillo": 0.25}


def semaforo(p):
    if p >= UMBRALES["rojo"]:
        return "rojo"
    if p >= UMBRALES["naranja"]:
        return "naranja"
    if p >= UMBRALES["amarillo"]:
        return "amarillo"
    return "verde"


# ==========================================================================
# 1. metricas.json
# ==========================================================================
def curva_binormal(a, b, n=101):
    fpr, tpr = [], []
    for k in range(n):
        x = k / (n - 1)
        if x <= 0:
            y = 0.0
        elif x >= 1:
            y = 1.0
        else:
            y = N01.cdf(a + b * N01.inv_cdf(x))
        fpr.append(r4(x))
        tpr.append(r4(y))
    return fpr, tpr


PREV = 0.214
A_BIN, B_BIN = 1.10, 0.95
fpr, tpr = curva_binormal(A_BIN, B_BIN)
# Curva de captura: % de ausentes detectados al intervenir el k % de mayor riesgo.
cap_x, cap_y = [], []
for k in range(101):
    q = k / 100
    # se busca el umbral cuyo porcentaje intervenido es q
    lo, hi = -8.0, 8.0
    for _ in range(60):
        c = (lo + hi) / 2
        fp = 1 - N01.cdf(c)
        tp = N01.cdf(A_BIN + B_BIN * N01.inv_cdf(min(max(fp, 1e-12), 1 - 1e-12)))
        inter = PREV * tp + (1 - PREV) * fp
        if inter > q:
            lo = c
        else:
            hi = c
    fp = 1 - N01.cdf((lo + hi) / 2)
    tp = N01.cdf(A_BIN + B_BIN * N01.inv_cdf(min(max(fp, 1e-12), 1 - 1e-12)))
    cap_x.append(q)
    cap_y.append(r4(0 if q == 0 else (1 if q == 1 else tp)))
recall20 = cap_y[20]

calib_x = [0.05, 0.12, 0.18, 0.24, 0.31, 0.38, 0.46, 0.55, 0.65, 0.78]
calib_y = [r4(min(max(x + rng.gauss(0, 0.018), 0), 1)) for x in calib_x]
calib_n = [3900, 3300, 2700, 2100, 1700, 1300, 950, 700, 450, 260]

ALGS = ["Regresión logística Elastic Net", "Random Forest balanceado", "LightGBM", "XGBoost", "EBM"]
BLOQUES = ["B0", "B1", "B2", "B3"]
OBJS = ["ausencia_t1", "desercion"]
resultados = []
for o in OBJS:
    for b_i, b in enumerate(BLOQUES):
        for a_i, a in enumerate(ALGS):
            base_r = 0.40 + 0.035 * b_i + [0.0, 0.02, 0.045, 0.04, 0.035][a_i] - (0.03 if o == "desercion" else 0)
            v = base_r + rng.gauss(0, 0.008)
            resultados.append({
                "algoritmo": a, "bloque": b, "objetivo": o,
                "recall_20": r4(v), "ic95": [r4(v - 0.028), r4(v + 0.028)],
                "auc_roc": r4(0.70 + 0.02 * b_i + [0, .01, .025, .022, .02][a_i] + rng.gauss(0, 0.004)),
            })

metricas = {
    "version": "1.0", "generado": GENERADO, "demo": True,
    "objetivo": "ausencia_t1",
    "modelo": {"algoritmo": "LightGBM", "bloque": "B2", "calibracion": "isotonica"},
    "prueba_final": {"periodo": "2025-02", "n": 26000, "prevalencia": PREV},
    "metricas": [
        {"id": "recall_20", "etiqueta": "Detección en el 20 % de mayor riesgo", "valor": recall20,
         "ic95": [r4(recall20 - 0.021), r4(recall20 + 0.021)]},
        {"id": "auc_roc", "etiqueta": "AUC-ROC", "valor": 0.781, "ic95": [0.774, 0.788]},
        {"id": "auc_pr", "etiqueta": "AUC-PR", "valor": 0.512, "ic95": [0.498, 0.527]},
        {"id": "brier", "etiqueta": "Brier", "valor": 0.139, "ic95": [0.136, 0.142]},
    ],
    "curva_captura": {"pct_intervenido": cap_x, "pct_detectado": cap_y},
    "curva_roc": {"fpr": fpr, "tpr": tpr},
    "calibracion": {"prob_media": calib_x, "frecuencia_observada": calib_y, "n": calib_n},
    "por_estrato": [
        {"estrato": "Nivel 1", "n": 5200, "recall_20": 0.33, "auc_roc": 0.664},
        {"estrato": "Niveles 2 y más", "n": 20800, "recall_20": 0.52, "auc_roc": 0.802},
    ],
    "experimento": {
        "factores": {"algoritmo": ALGS, "bloque": BLOQUES, "objetivo": OBJS},
        "resultados": resultados,
        "friedman": {"estadistico": 11.42, "p": 0.022},
    },
    "objetivos_adicionales": [
        {"objetivo": "desercion", "recall_20": 0.47, "auc_roc": 0.765, "ic95_recall": [0.445, 0.495]}
    ],
}

# ==========================================================================
# 2. importancia.json
# ==========================================================================
importancia = {"version": "1.0", "generado": GENERADO, "demo": True, "variables": [
    {"id": "promedio_acum_lag1", "etiqueta": "Promedio acumulado (semestre anterior)", "bloque": "B0", "importancia": 0.214, "sentido": "-"},
    {"id": "reprobadas_lag1", "etiqueta": "Asignaturas reprobadas el semestre anterior", "bloque": "B1", "importancia": 0.162, "sentido": "+"},
    {"id": "primer_semestre", "etiqueta": "Primer semestre en el programa", "bloque": "B0", "importancia": 0.121, "sentido": "+"},
    {"id": "creditos_lag1", "etiqueta": "Créditos matriculados el semestre anterior", "bloque": "B1", "importancia": 0.098, "sentido": "-"},
    {"id": "ausencias_previas", "etiqueta": "Ausencias previas registradas", "bloque": "B0", "importancia": 0.087, "sentido": "+"},
    {"id": "nivel", "etiqueta": "Nivel en el plan de estudios", "bloque": "B0", "importancia": 0.071, "sentido": "mixto"},
    {"id": "reprob_inasistencia_lag1", "etiqueta": "Reprobación por inasistencia", "bloque": "B1", "importancia": 0.066, "sentido": "+"},
    {"id": "atenciones_lag1", "etiqueta": "Atenciones de Permanencia (semestre anterior)", "bloque": "B2", "importancia": 0.052, "sentido": "mixto"},
    {"id": "edad", "etiqueta": "Edad", "bloque": "B0", "importancia": 0.044, "sentido": "+"},
    {"id": "modalidad_virtual", "etiqueta": "Modalidad virtual", "bloque": "B0", "importancia": 0.038, "sentido": "+"},
    {"id": "jornada", "etiqueta": "Jornada", "bloque": "B0", "importancia": 0.027, "sentido": "mixto"},
    {"id": "estrato", "etiqueta": "Estrato socioeconómico", "bloque": "B0", "importancia": 0.019, "sentido": "-"},
]}

# ==========================================================================
# 3. riesgo_agregado.json
# ==========================================================================
cols = ["facultad", "programa", "modalidad", "nivel", "n", "prob_media",
        "n_rojo", "n_naranja", "n_amarillo", "n_verde", "ausentes_esperados"]
ra = {k: [] for k in cols}
for (ip, fac, _nom) in PROGS:
    mod = rng.choice(MODS)
    tam = rng.choice([1.0, 1.0, 1.5, 2.5, 0.4])
    for niv in NIVS:
        valor_niv = META["niveles"][niv]
        if valor_niv == 0 or valor_niv > 10:
            continue
        n = int(max(0, rng.gauss(62 * tam * (1.4 if valor_niv == 1 else 1) / (1 + 0.08 * valor_niv), 14)))
        if n < 5:
            continue   # supresion n < 5
        pm = min(0.9, max(0.04, (0.36 if valor_niv == 1 else 0.17 - 0.006 * valor_niv) + rng.gauss(0, 0.04)))
        # reparto por semaforo coherente con la probabilidad media
        w_r = max(0.0, pm - 0.12) * 0.55
        w_n = 0.10 + 0.2 * pm
        w_a = 0.20 + 0.1 * pm
        w_v = max(0.05, 1 - w_r - w_n - w_a)
        tot = w_r + w_n + w_a + w_v
        nr, nn, na = int(n * w_r / tot), int(n * w_n / tot), int(n * w_a / tot)
        nv = n - nr - nn - na
        for k, v in zip(cols, [fac, ip, mod, niv, n, r4(pm), nr, nn, na, nv, round(n * pm, 2)]):
            ra[k].append(v)
riesgo = {"version": "1.0", "generado": GENERADO, "demo": True,
          "periodo_base": "2026-01", "periodo_objetivo": "2026-02",
          "umbrales": UMBRALES,
          "definicion_umbrales": "percentiles poblacionales: rojo 10 % superior, naranja 10-20 %, amarillo 20-40 %, verde resto",
          "columnas": cols}
riesgo.update(ra)

# ==========================================================================
# 4. simulador.json (arboles) y casos_prueba evaluados aqui
# ==========================================================================
VARS = [
    {"id": "promedio_acum_lag1", "etiqueta": "Promedio acumulado (semestre anterior)", "tipo": "numerica",
     "min": 0, "max": 5, "paso": 0.1, "categorias": [], "defecto": 3.6, "editable": True},
    {"id": "reprobadas_lag1", "etiqueta": "Asignaturas reprobadas el semestre anterior", "tipo": "numerica",
     "min": 0, "max": 8, "paso": 1, "categorias": [], "defecto": 1, "editable": True},
    {"id": "creditos_lag1", "etiqueta": "Créditos matriculados el semestre anterior", "tipo": "numerica",
     "min": 0, "max": 24, "paso": 1, "categorias": [], "defecto": 15, "editable": True},
    {"id": "nivel", "etiqueta": "Nivel en el plan de estudios", "tipo": "numerica",
     "min": 1, "max": 10, "paso": 1, "categorias": [], "defecto": 3, "editable": True},
    {"id": "primer_semestre", "etiqueta": "Primer semestre en el programa", "tipo": "binaria",
     "min": 0, "max": 1, "paso": 1, "categorias": [], "defecto": 0, "editable": True},
    {"id": "atenciones_lag1", "etiqueta": "Atenciones de Permanencia (semestre anterior)", "tipo": "numerica",
     "min": 0, "max": 10, "paso": 1, "categorias": [], "defecto": 0, "editable": True},
    {"id": "jornada", "etiqueta": "Jornada", "tipo": "categorica",
     "min": 0, "max": 2, "paso": 1, "categorias": ["Diurna", "Nocturna", "Mixta"], "defecto": 0, "editable": True},
    {"id": "variable_sensible_ref", "etiqueta": "Variable sensible (valor de referencia)", "tipo": "binaria",
     "min": 0, "max": 1, "paso": 1, "categorias": [], "defecto": 0, "editable": False},
]
# Sentido del efecto de cada variable sobre el riesgo y umbrales plausibles.
EFECTO = {0: (-1, [2.8, 3.2, 3.6, 4.0]), 1: (+1, [0.5, 1.5, 2.5, 3.5]), 2: (-1, [8, 12, 16]),
          3: (-1, [2.5, 4.5, 6.5]), 4: (+1, [0.5]), 5: (-1, [0.5, 2.5]), 6: (+1, [0.5, 1.5]), 7: (+1, [0.5])}
PESO = {0: 0.20, 1: 0.16, 2: 0.08, 3: 0.06, 4: 0.18, 5: 0.05, 6: 0.04, 7: 0.03}


def hoja(v):
    return v


arboles = []
for t in range(36):
    v1 = rng.choice(list(EFECTO))
    v2 = rng.choice([v for v in EFECTO if v != v1])
    s1, um1 = EFECTO[v1][0], rng.choice(EFECTO[v1][1])
    s2, um2 = EFECTO[v2][0], rng.choice(EFECTO[v2][1])
    lr = 0.9
    def val(a, b):   # a, b: -1 izquierda (<=), +1 derecha (>)
        return round(lr * (PESO[v1] * s1 * a + 0.5 * PESO[v2] * s2 * b) + rng.gauss(0, 0.004), 6)
    arboles.append({
        "nodo": [0, 1, 2, 3, 4, 5, 6],
        "variable": [v1, v2, v2, -1, -1, -1, -1],
        "umbral": [um1, um2, um2, 0, 0, 0, 0],
        "izq": [1, 3, 5, -1, -1, -1, -1],
        "der": [2, 4, 6, -1, -1, -1, -1],
        "valor": [0, 0, 0, val(-1, -1), val(-1, +1), val(+1, -1), val(+1, +1)],
        "nan_izq": [rng.random() < 0.5, rng.random() < 0.5, rng.random() < 0.5, False, False, False, False],
    })
BASE = -0.45
CAL_X = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
CAL_Y = [0.0, 0.07, 0.15, 0.24, 0.34, 0.45, 0.56, 0.66, 0.76, 0.86, 0.95]


def evaluar(valores):
    """Referencia en Python de la evaluacion que hace js/prediccion.js."""
    x = [valores.get(v["id"], v["defecto"]) for v in VARS]
    s = BASE
    for a in arboles:
        pos = {n: i for i, n in enumerate(a["nodo"])}
        i = 0
        while a["variable"][i] != -1:
            xv = x[a["variable"][i]]
            if xv is None:
                izq = a["nan_izq"][i]
            else:
                izq = xv <= a["umbral"][i]
            i = pos[a["izq"][i] if izq else a["der"][i]]
        s += a["valor"][i]
    p = 1.0 / (1.0 + math.exp(-s))
    # numpy.interp con recorte en los extremos
    if p <= CAL_X[0]:
        return CAL_Y[0]
    if p >= CAL_X[-1]:
        return CAL_Y[-1]
    for k in range(len(CAL_X) - 1):
        if CAL_X[k] <= p <= CAL_X[k + 1]:
            w = (p - CAL_X[k]) / (CAL_X[k + 1] - CAL_X[k])
            return CAL_Y[k] + w * (CAL_Y[k + 1] - CAL_Y[k])
    return CAL_Y[-1]


PERFILES = [
    ("Perfil de referencia", {}),
    ("Primer semestre, sin historial", {"primer_semestre": 1, "nivel": 1, "promedio_acum_lag1": None,
                                        "reprobadas_lag1": None, "creditos_lag1": None}),
    ("Promedio bajo y varias reprobadas", {"promedio_acum_lag1": 2.4, "reprobadas_lag1": 4, "creditos_lag1": 9}),
    ("Avanzado con buen promedio", {"promedio_acum_lag1": 4.3, "reprobadas_lag1": 0, "nivel": 8, "creditos_lag1": 18}),
    ("Jornada nocturna con atenciones", {"jornada": 1, "atenciones_lag1": 3, "promedio_acum_lag1": 3.1}),
]
casos = []
for nombre, cambios in PERFILES:
    valores = {v["id"]: v["defecto"] for v in VARS}
    valores.update(cambios)
    casos.append({"perfil": nombre, "valores": valores, "esperado": evaluar(valores)})

simulador = {"version": "1.0", "generado": GENERADO, "demo": True, "tipo": "arboles",
             "variables": VARS, "base": BASE, "arboles": arboles, "coeficientes": {},
             "enlace": "logit", "calibracion": {"x": CAL_X, "y": CAL_Y},
             "umbrales": UMBRALES, "casos_prueba": casos}

# ==========================================================================
# 5. Lista de riesgo SIMULADA, cifrada con la contrasena de prueba
# ==========================================================================
FACTORES = [
    "Promedio del semestre anterior bajo ({:.1f})", "Reprobó {} asignaturas", "Primer semestre",
    "Pocos créditos matriculados ({})", "Ausencia previa registrada", "Reprobación por inasistencia",
    "Bajo avance en el plan de estudios", "Sin atenciones de Permanencia registradas",
]


def factores_de(p):
    elegidos = rng.sample(range(len(FACTORES)), 3)
    out = []
    for k in elegidos:
        f = FACTORES[k]
        if "{:.1f}" in f:
            out.append(f.format(rng.uniform(1.6, 2.9)).replace(".", ","))
        elif "{}" in f:
            out.append(f.format(rng.randint(2, 6) if "Reprob" in f else rng.randint(3, 9)))
        else:
            out.append(f)
    return out


filas = []
N_LISTA = 600
for k in range(N_LISTA):
    ip, fac, _ = rng.choice(PROGS)
    niv = rng.choice([NIVEL1] * 3 + NIVS[1:8])
    p = min(0.97, max(0.01, rng.betavariate(1.6, 4.2) + (0.12 if niv == NIVEL1 else 0)))
    filas.append([f"EST-{900001 + k:06d}", fac, ip, rng.choice(MODS), niv, round(p, 4), semaforo(p), 0.0,
                  factores_de(p)])
orden = sorted(range(N_LISTA), key=lambda i: filas[i][5])
for rango, i in enumerate(orden):
    filas[i][7] = round(100 * (rango + 1) / N_LISTA, 1)
filas.sort(key=lambda f: -f[5])
lista_plana = {"version": "1.0", "generado": GENERADO, "demo": True,
               "periodo_base": "2026-01", "periodo_objetivo": "2026-02",
               "columnas": ["codigo", "facultad", "programa", "modalidad", "nivel", "prob", "semaforo",
                            "percentil", "factores"],
               "filas": filas}


def cifrar(obj, contrasena):
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
    sal, iv = os.urandom(16), os.urandom(12)
    clave = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sal,
                       iterations=ITERACIONES).derive(contrasena.encode("utf-8"))
    texto = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    ct = AESGCM(clave).encrypt(iv, texto, None)   # incluye la etiqueta de 16 B al final
    b64 = lambda b: base64.b64encode(b).decode("ascii")
    return {"v": 1, "kdf": "PBKDF2", "hash": "SHA-256", "iter": ITERACIONES,
            "salt": b64(sal), "iv": b64(iv), "ct": b64(ct)}


# ==========================================================================
# 6. pronosticos.json (reconciliacion de abajo hacia arriba)
# ==========================================================================
HIST = [f"{a}-{s:02d}" for a in range(2020, 2026) for s in (1, 2)]
HOR = ["2026-01", "2026-02", "2027-01", "2027-02"]
Z80, Z95 = 1.2816, 1.96


def serie_programa(escala):
    mat, aus = [], []
    for t in range(len(HIST)):
        m = max(20, int(escala * (1 + 0.012 * t) * (1 + rng.gauss(0, 0.03))))
        tasa = 0.08 + 0.011 * t + (0.015 if t % 2 else 0) + rng.gauss(0, 0.012)
        mat.append(m)
        aus.append(max(0, int(round(m * max(tasa, 0.02)))))
    return mat, aus


def prono(mat, aus):
    nivel = sum(aus[-4:]) / 4
    pend = (sum(aus[-4:]) - sum(aus[-8:-4])) / 16
    media, de = [], []
    sd_res = max(1.0, (sum((aus[i] - aus[i - 2]) ** 2 for i in range(2, len(aus))) / (len(aus) - 2)) ** 0.5)
    for h in range(1, 5):
        media.append(max(0.0, nivel + pend * (h + 1.5) + (0.03 * nivel if h % 2 == 0 else 0)))
        de.append(sd_res * math.sqrt(h) * 0.8)
    return media, de


def bandas(media, de):
    return {"media": [round(m, 2) for m in media],
            "li80": [round(max(0, m - Z80 * d), 2) for m, d in zip(media, de)],
            "ls80": [round(m + Z80 * d, 2) for m, d in zip(media, de)],
            "li95": [round(max(0, m - Z95 * d), 2) for m, d in zip(media, de)],
            "ls95": [round(m + Z95 * d, 2) for m, d in zip(media, de)]}


def bandas_tasa(b, mat_futura):
    return {k: [round(100 * v / m, 3) for v, m in zip(vals, mat_futura)] for k, vals in b.items()}


def confiab(mase, aus):
    media = sum(aus) / len(aus)
    if mase >= 1 or media < 10:
        return "baja"
    return "alta" if mase < 0.7 else "media"


def nueva_serie(nivel, ident, etiqueta, mat, aus, media, de, metodo, facultad=None):
    mase = round(rng.uniform(0.55, 1.15) if nivel == "programa" else rng.uniform(0.5, 0.9), 3)
    mat_f = [round(mat[-2 + (h % 2)] * (1.01 ** (h + 1))) for h in range(4)]
    b = bandas(media, de)
    s = {"nivel": nivel, "id": ident, "etiqueta": etiqueta,
         "historico": {"ausentes": aus, "matriculados": mat,
                       "tasa": [round(100 * a / m, 3) for a, m in zip(aus, mat)]},
         "pronostico": {"ausentes": b, "tasa": bandas_tasa(b, mat_f)},
         "metodo": metodo,
         "backtest": {"mase": mase, "cobertura80": round(rng.uniform(0.7, 0.88), 3),
                      "cobertura95": round(rng.uniform(0.86, 0.97), 3)},
         "confiabilidad": confiab(mase, aus), "nota": ""}
    if facultad is not None:
        s["facultad"] = facultad
    if s["confiabilidad"] == "baja":
        s["nota"] = ("Serie con pocos ausentes o que no supera al pronóstico ingenuo estacional en el "
                     "backtesting; úsese solo como referencia.")
    return s


series = []
por_fac = {f: [] for f in FACS}
otros = {f: None for f in FACS}
for (ip, fac, nom) in PROGS:
    escala = rng.choice([120, 250, 400, 700, 60, 30])
    mat, aus = serie_programa(escala)
    if sum(aus) / len(aus) < 5:   # regla 4: se agregan a «Otros programas»
        if otros[fac] is None:
            otros[fac] = [[0] * len(HIST), [0] * len(HIST)]
        otros[fac][0] = [a + b for a, b in zip(otros[fac][0], mat)]
        otros[fac][1] = [a + b for a, b in zip(otros[fac][1], aus)]
        continue
    media, de = prono(mat, aus)
    por_fac[fac].append((mat, aus, media, de))
    series.append(nueva_serie("programa", ip, nom, mat, aus, media, de,
                              rng.choice(["ets", "arima", "theta", "combinacion"]), facultad=fac))
for fac in FACS:
    if otros[fac] is not None:
        mat, aus = otros[fac]
        media, de = prono(mat, aus)
        por_fac[fac].append((mat, aus, media, de))
        series.append(nueva_serie("programa", f"otros:{fac}", "Otros programas · " + META["facultades"][fac]["nombre"],
                                  mat, aus, media, de, "ingenuo_estacional", facultad=fac))
inst = None
for fac in FACS:
    comp = por_fac[fac]
    if not comp:
        continue
    mat = [sum(c[0][t] for c in comp) for t in range(len(HIST))]
    aus = [sum(c[1][t] for c in comp) for t in range(len(HIST))]
    media = [sum(c[2][h] for c in comp) for h in range(4)]                    # coherencia exacta
    de = [math.sqrt(sum(c[3][h] ** 2 for c in comp)) * 1.6 for h in range(4)]  # correlacion positiva
    series.append(nueva_serie("facultad", fac, META["facultades"][fac]["nombre"], mat, aus, media, de, "combinacion"))
    if inst is None:
        inst = [mat, aus, media, [d ** 2 for d in de]]
    else:
        inst[0] = [a + b for a, b in zip(inst[0], mat)]
        inst[1] = [a + b for a, b in zip(inst[1], aus)]
        inst[2] = [a + b for a, b in zip(inst[2], media)]
        inst[3] = [a + b ** 2 for a, b in zip(inst[3], de)]
series.insert(0, nueva_serie("institucional", "ITM", "Institucional (todo el ITM)", inst[0], inst[1], inst[2],
                             [math.sqrt(v) * 1.4 for v in inst[3]], "combinacion"))
series[0]["confiabilidad"] = "media"
series[0]["nota"] = ""

comparacion = []
for nivel in ["institucional", "facultad", "programa"]:
    for m, base_m in [("ingenuo_estacional", 1.0), ("ets", 0.78), ("arima", 0.83), ("theta", 0.8), ("combinacion", 0.74)]:
        comparacion.append({"nivel": nivel, "metodo": m,
                            "mase_medio": round(base_m + (0.12 if nivel == "programa" else 0) + rng.gauss(0, 0.03), 3),
                            "cobertura80": round(rng.uniform(0.7, 0.86), 3),
                            "cobertura95": round(rng.uniform(0.86, 0.96), 3),
                            "n_series": sum(1 for s in series if s["nivel"] == nivel)})

pronosticos = {"version": "1.0", "generado": GENERADO, "demo": True,
               "historia": HIST, "horizonte": HOR, "series": series,
               "comparacion_metodos": comparacion, "reconciliacion": "bottom-up",
               "tratamiento_pandemia": "Simulado: variable de intervención para 2020-01 a 2021-02.",
               "advertencia": "Series cortas (12 semestres); los intervalos son anchos por honestidad estadística."}

# ==========================================================================
print("Escribiendo datos simulados:")
guardar(SAL_MOD / "metricas.json", metricas)
guardar(SAL_MOD / "importancia.json", importancia)
guardar(SAL_MOD / "riesgo_agregado.json", riesgo)
guardar(SAL_MOD / "simulador.json", simulador)
guardar(SAL_PRO / "pronosticos.json", pronosticos)
guardar(SAL_MOD / "lista.cifrada.demo.json", cifrar(lista_plana, CONTRASENA_PRUEBA))
for c in casos:
    print(f"  caso de prueba · {c['perfil']}: {c['esperado']:.6f}")
