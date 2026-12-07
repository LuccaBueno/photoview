#!/usr/bin/env python3
"""Monta o PhotoView num único arquivo HTML.

Uso:  python3 scripts/build.py
Gera:
  index.html            -> página do GitHub Pages (raiz do repositório), instalável como app
  sw.js                 -> service worker do site (guarda o app para funcionar offline)
  manifest.webmanifest  -> nome, ícones e cores do app instalado
  dist/PhotoView.html   -> arquivo para baixar e abrir offline (sem service worker)

O JavaScript fica dividido por assunto em src/js/*.js e é juntado aqui, em ordem de nome
(00-base.js primeiro, 99-inicio.js por último), num único script dentro da página.
"""
import hashlib
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
PWA = "<!--__PWA__-->"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def write(path, text):
    (ROOT / path).write_text(text, encoding="utf-8")


def app_js():
    files = sorted((ROOT / "src" / "js").glob("*.js"))
    assert files, "nenhum arquivo em src/js/"
    return "\n".join(f"/* ===== src/js/{f.name} ===== */\n" + f.read_text(encoding="utf-8").rstrip("\n") + "\n" for f in files)


def compact_json(path):
    data = json.loads(read(path))
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def build():
    html = read("src/photoview.html")
    parts = {
        "/*__LEAFLET_CSS__*/": read("vendor/leaflet.css") + "\n" + read("vendor/MarkerCluster.css"),
        "__MUNDO__": compact_json("data/mundo-50m.json"),
        "__CIDADES__": compact_json("data/cidades.json"),
        "__PAISES__": compact_json("data/paises-num.json"),
        "/*__APP__*/": app_js(),
    }
    for key, value in parts.items():
        assert html.count(key) == 1, f"marcador {key} não encontrado"
        html = html.replace(key, value)
    assert html.count(PWA) == 1, f"marcador {PWA} não encontrado"

    # site: com manifesto e ícones do app; arquivo baixado: sem nada disso
    site = html.replace(PWA, read("src/pwa-head.html").strip())
    offline = html.replace(PWA + "\n", "").replace(PWA, "")
    (ROOT / "dist").mkdir(exist_ok=True)
    write("index.html", site)
    write("dist/PhotoView.html", offline)

    # service worker: guarda as bibliotecas da página; a versão muda sempre que algo muda
    libs = sorted(set(re.findall(r'<script src="(https://[^"]+)"', html)) | set(re.findall(r'const \w+_LIB = "(https://[^"]+)"', html)))
    # modelos (ex.: reconhecimento de rostos): o service worker guarda na primeira vez que a página pede
    models = sorted(set(re.findall(r'const \w+_MODELS = "(https://[^"]+)"', html)))
    sw_src, manifest = read("src/sw.js"), read("src/manifest.webmanifest")
    json.loads(manifest)
    version = hashlib.sha256((site + sw_src + manifest).encode("utf-8")).hexdigest()[:12]
    write("sw.js", sw_src.replace("__VERSAO__", version).replace("__LIBS__", json.dumps(libs, indent=2)).replace("__MODELOS__", json.dumps(models, indent=2)))
    write("manifest.webmanifest", manifest)

    size = len(html.encode("utf-8")) / 1_048_576
    print(f"OK: index.html, dist/PhotoView.html ({size:.1f} MB), sw.js (versão {version}) e manifest.webmanifest")


if __name__ == "__main__":
    build()
