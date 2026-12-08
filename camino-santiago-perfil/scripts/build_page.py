#!/usr/bin/env python3
"""Construye la página HTML del perfil a partir del JSON que devuelve gronze_extract.js.

Uso:
  python3 build_page.py datos.json                         # solo imprime el resumen por etapas
  python3 build_page.py datos.json salida.html [--page pagina.json]

datos.json puede ser el texto que devuelve gronzeProfile() tal cual, ese texto entre comillas, o el
archivo en que la herramienta guarda un resultado largo del navegador ([{"type":"text","text":...}]):
se busca el primer objeto JSON con "stages" y se ignora el texto que lo rodea.

pagina.json (opcional) puede llevar:
  title       nombre corto para la pestaña (2-4 palabras)
  h1          titular: la conclusión principal del perfil, no una etiqueta
  lead        una o dos frases que resumen el terreno
  stops       lista de nombres de poblaciones a marcar como paradas extra
  stop_label  texto de la leyenda para esas paradas (por defecto "Parada extra propuesta")
  labels      poblaciones que rotular en la vista de todo el tramo, de más a menos importante (ciudades,
              puertos); útil con más de 6 etapas, cuando no caben todos los nombres
  short       {"Nombre largo": "Corto"} para las etiquetas del gráfico
  note        frase extra al pie (por ejemplo, de dónde salen las paradas extra)

Comprueba que cada etapa tiene round(km*10)+1 altitudes y avisa de saltos raros entre etapas,
así se detecta enseguida un JSON copiado a medias.
"""
import argparse
import html
import json
import pathlib
import re
import sys
import unicodedata

HERE = pathlib.Path(__file__).resolve().parent
TEMPLATE = HERE.parent / "assets" / "template.html"


def km(v):
    return f"{v:.1f}".replace(".", ",")


def entero(v):
    v = int(round(v))
    return f"{v:,}".replace(",", ".") if abs(v) >= 10000 else str(v)


def cargar(path):
    """Devuelve el objeto de gronzeProfile() esté como esté guardado."""
    dec = json.JSONDecoder()

    def buscar(v, prof=0):
        if prof > 4:
            return None
        if isinstance(v, dict):
            return v if "stages" in v else None
        if isinstance(v, list):
            textos = [x.get("text") for x in v if isinstance(x, dict) and isinstance(x.get("text"), str)]
            if textos and len(textos) == len(v):
                return buscar("".join(textos), prof + 1)
            return None
        if isinstance(v, str):
            for m in re.finditer(r"[{\[\"]", v):  # primer valor JSON del texto que lleve "stages"
                try:
                    obj, _ = dec.raw_decode(v, m.start())
                except ValueError:
                    continue
                r = buscar(obj, prof + 1)
                if r is not None:
                    return r
        return None

    d = buscar(pathlib.Path(path).read_text(encoding="utf-8"))
    if d is None:
        sys.exit(f"No encuentro en {path} el resultado de gronzeProfile() (un JSON con \"stages\").")
    return d


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("datos")
    ap.add_argument("salida", nargs="?", help="HTML a crear; sin él solo se imprime el resumen")
    ap.add_argument("--page", help="JSON con titular, entradilla, paradas extra...")
    a = ap.parse_args()

    d = cargar(a.datos)
    page = json.loads(pathlib.Path(a.page).read_text(encoding="utf-8")) if a.page else {}

    stages = d["stages"]
    errores, avisos = [], list(d.get("warnings") or [])
    for s in stages:
        n = round(s["km"] * 10) + 1
        if not s.get("alts"):
            errores.append(f"Etapa {s['label']}: no tiene altitudes")
        elif len(s["alts"]) != n:
            errores.append(f"Etapa {s['label']}: {len(s['alts'])} altitudes, esperaba {n} (¿JSON copiado a medias?)")
        if not s.get("towns"):
            errores.append(f"Etapa {s['label']}: no tiene poblaciones")
    for p, q in zip(stages, stages[1:]):
        if p.get("alts") and q.get("alts") and abs(p["alts"][-1] - q["alts"][0]) > 60:
            avisos.append(f"Salto de {abs(p['alts'][-1] - q['alts'][0])} m entre el final de {p['label']} y el inicio de {q['label']}")
    if errores:
        print("No genero la página:\n- " + "\n- ".join(errores), file=sys.stderr)
        sys.exit(1)

    total, off, best = 0.0, 0.0, (-1, 0, "")
    for s in stages:
        for j, alt in enumerate(s["alts"]):
            if alt > best[0]:
                best = (alt, off + j / 10, s["label"])
        off = round(off + s["km"], 1)
    total = off
    ups = [s.get("up") for s in stages]
    downs = [s.get("down") for s in stages]
    up = sum(ups) if all(u is not None for u in ups) else None
    down = sum(downs) if all(x is not None for x in downs) else None

    # Resumen por etapa: con esto se escribe el titular sin abrir el JSON entero.
    print(f"{d.get('camino', '')}: {d['from']} → {d['to']}, {len(stages)} etapas, {km(total)} km")
    print("etapa | de → a | km | acum. | subida/bajada | alt. inicio/mín/máx/final | duración | dificultad")
    acum = 0.0
    for s in stages:
        acum = round(acum + s["km"], 1)
        al = s["alts"]
        print(f"{s['label']} | {s['from']} → {s['to']} | {km(s['km'])} | {km(acum)} | "
              f"+{s.get('up')}/−{s.get('down')} | {al[0]}/{min(al)}/{max(al)}/{al[-1]} | {s.get('h') or '?'} | {s.get('diff') or '?'}")
    print(f"Punto más alto: {best[0]} m en el km {km(best[1])} (etapa {best[2]})")
    if up is not None:
        print(f"Subida acumulada +{up} m, bajada −{down} m")
    for alt in d.get("alternatives") or []:
        print(f"Variante elegida: {alt['chosen']}; otras: {'; '.join(alt['others'])}")

    norm = lambda t: "".join(c for c in unicodedata.normalize("NFD", str(t)) if not unicodedata.combining(c)).lower().strip()
    pueblos = {norm(n) for s in stages for _, n in s["towns"]}
    for campo, que in (("stops", "La parada extra"), ("labels", "La población a rotular")):
        for p in page.get(campo) or []:
            if norm(p) not in pueblos:
                avisos.append(f'{que} "{p}" no coincide con ninguna población de Gronze: escríbela como en la tabla de poblaciones')
    if not a.salida:
        for w in avisos:
            print("Aviso: " + w)
        return

    e = lambda t: html.escape(str(t), quote=True)
    origen, destino, camino = d["from"], d["to"], d.get("camino", "Camino de Santiago")
    n = len(stages)
    title = page.get("title") or f"Perfil {origen}–{destino}"
    h1 = page.get("h1") or f"De {origen} a {destino}: {km(total)} km en {n} etapas"
    lead = page.get("lead") or (f"Perfil continuo de {n} etapas de Gronze del {camino}, de {origen} a {destino}, "
                                f"con todas las poblaciones del recorrido y sus distancias.")
    figs = [(f"{km(total)} km", f"de {origen} a {destino}"),
            (f"{best[0]} m", f"punto más alto, km {km(best[1])} (etapa {best[2]})")]
    if up is not None:
        figs.append((f"+{entero(up)} m", "de subida acumulada"))
    if down is not None:
        figs.append((f"−{entero(down)} m", "de bajada acumulada"))
    figs_html = "".join(f"<div><dd>{e(v)}</dd><dt>{e(t)}</dt></div>" for v, t in figs)

    stops = page.get("stops") or []
    stop_label = page.get("stop_label") or "Parada extra propuesta"
    key_stop = (f'<span><i style="background:var(--yellow)"></i>{e(stop_label)}</span>\n' if stops else "")
    source = d.get("source", "https://www.gronze.com")
    note = (f'Distancias, poblaciones, subida, bajada, duración y dificultad: fichas de etapa de '
            f'<a href="{e(source)}">Gronze.com ({e(camino)})</a>. Altitudes: leídas del gráfico de desnivel '
            f'de cada etapa en Gronze, así que son aproximadas (±10&nbsp;m).')
    if page.get("note"):
        note += " " + e(page["note"])
    search = (f"Perfil de altitud continuo del {camino} de {origen} a {destino}, con {n} etapas, sus poblaciones y "
              f"distancias. Se puede ver el tramo entero o ampliar una etapa y pasar el cursor para leer kilómetro "
              f"y altitud. Incluye tablas de etapas y de poblaciones, como la tira de desnivel de una guía del Camino.")

    data = {
        "stages": [{k: s.get(k) for k in ("label", "from", "to", "km", "up", "down", "h", "diff", "towns", "alts")} for s in stages],
        "stops": stops, "stopLabel": stop_label, "short": page.get("short") or {}, "labels": page.get("labels") or [],
        # con más de 6 etapas la vista completa solo marca finales de etapa, paradas y "labels" (igual que la plantilla)
        "capAll": f"Todo el tramo · {km(total)} km en {n} etapas" + ("" if n <= 6 else " · amplía una etapa para ver todas sus poblaciones"),
    }
    data_js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    out = TEMPLATE.read_text(encoding="utf-8")
    for k, val in {"TITLE": e(title), "SEARCH": e(search[:590]), "H1": e(h1), "LEAD": e(lead), "FIGS": figs_html,
                   "KEY_STOP": key_stop, "CAP_ALL": e(data["capAll"]),
                   "SVG_LABEL": e(f"Perfil de altitud de {origen} a {destino}"), "NOTE": note, "DATA": data_js}.items():
        out = out.replace("{{" + k + "}}", val)
    pathlib.Path(a.salida).write_text(out, encoding="utf-8")

    print(f"Página creada: {a.salida}")
    for w in avisos:
        print("Aviso: " + w)


if __name__ == "__main__":
    main()
