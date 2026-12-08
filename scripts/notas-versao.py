#!/usr/bin/env python3
"""Texto da página de uma versão (Releases do GitHub), a partir do CHANGELOG.md.

Uso:
  python3 scripts/notas-versao.py v1.5.1                   -> só a seção da versão no CHANGELOG
  python3 scripts/notas-versao.py v1.5.1 --com-instrucoes  -> instruções de uso atuais + a seção
                                                              (usado pelo .github/workflows/release.yml)
Sai com erro se o CHANGELOG não tiver a seção da versão: escreva a seção antes de criar a tag.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MARCA = "<!-- changelog -->"   # marca o começo da parte que vem do CHANGELOG (para trocar sem duplicar)


def secao(tag):
    texto = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    partes = re.split(r"^## ", texto, flags=re.M)
    for p in partes[1:]:
        titulo, _, corpo = p.partition("\n")
        if titulo.split()[0] == tag:
            return titulo.strip(), corpo.strip()
    return None


def notas(tag):
    s = secao(tag)
    if not s:
        return None
    titulo, corpo = s
    data = titulo.split("—", 1)[1].strip() if "—" in titulo else ""
    return f"{MARCA}\n## O que mudou nesta versão{f' ({data})' if data else ''}\n\n{corpo}\n\nTodas as versões: [CHANGELOG.md](https://github.com/LuccaBueno/photoview/blob/main/CHANGELOG.md)\n"


def main():
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) != 1:
        sys.exit(__doc__)
    tag = args[0]
    n = notas(tag)
    if n is None:
        sys.exit(f"CHANGELOG.md não tem a seção '## {tag} — data'. Escreva o que mudou nesta versão antes de publicar.")
    if "--com-instrucoes" in sys.argv:
        n = (ROOT / ".github" / "release-como-usar.md").read_text(encoding="utf-8").strip() + "\n\n" + n
    print(n, end="")


if __name__ == "__main__":
    main()
