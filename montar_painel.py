"""Gera o HTML portátil com os arquivos do projeto."""

import base64
import html
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

RAIZ = Path(__file__).resolve().parent
SRC = RAIZ / "src"
DESTINO = RAIZ / "Painel_Indicadores.html"


def ler(caminho):
    return (SRC / caminho).read_text(encoding="utf-8-sig")


def json_html(valor):
    return json.dumps(valor, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")


def fontes():
    def embutir(match):
        arquivo = (SRC / "fonts" / match[1]).read_bytes()
        return "url(data:font/woff2;base64," + base64.b64encode(arquivo).decode("ascii") + ")"

    licencas = "\n\n".join(ler(f"fonts/OFL-{fonte}.txt")
                           for fonte in ("archivo", "ibmplexmono", "ibmplexsans"))
    css = re.sub(r"url\(([a-z0-9-]+\.woff2)\)", embutir, ler("fonts/fonts.css"))
    return "/*\n" + licencas + "\n*/\n" + css


def biblioteca(codigo, licenca):
    return f"/*\n{ler(licenca).strip()}\n*/\n" + ler(codigo)


def exemplos():
    config = json.loads(ler("indicadores.json"))
    bases = {}
    for item in config:
        nome = item["exemplo"]
        if Path(nome).name != nome or Path(nome).suffix.lower() != ".csv":
            raise ValueError("Cada exemplo deve indicar um arquivo CSV da pasta dados.")
        bases[item["id"]] = {"name": nome, "csv": (RAIZ / "dados" / nome).read_text(encoding="utf-8-sig")}
    return config, bases


def montar():
    config, bases = exemplos()
    partes = {
        "FONTES": fontes(),
        "ESTILOS": ler("estilos.css"),
        "INDICADORES": json_html(config),
        "EXEMPLOS": json_html(bases),
        "NOME_PQC": html.escape("Exemplo fictício · " + bases["pqc"]["name"]),
        "NOME_FPY": html.escape("Exemplo fictício · " + bases["fpy"]["name"]),
        "D3": biblioteca("vendor/d3.min.js", "vendor/LICENSE-d3.txt"),
        "JSZIP": biblioteca("vendor/jszip.min.js", "vendor/LICENSE.txt"),
        "PQC": ler("pqc.js"),
        "FPY": ler("fpy.js"),
        "DADOS": ler("dados.js"),
        "INTERFACE": ler("interface.js"),
    }
    template = ler("painel.html")
    marcadores = re.findall(r"\{\{([A-Z][A-Z0-9_]*)\}\}", template)
    if sorted(marcadores) != sorted(partes):
        raise ValueError("Os marcadores do HTML devem corresponder aos arquivos da montagem.")
    painel = re.sub(r"\{\{([A-Z][A-Z0-9_]*)\}\}", lambda m: partes[m[1]], template)

    temporario = None
    try:
        with NamedTemporaryFile(dir=RAIZ, suffix=".tmp", delete=False) as arquivo:
            temporario = Path(arquivo.name)
            arquivo.write(painel.encode("utf-8"))
        temporario.replace(DESTINO)
    finally:
        if temporario is not None:
            temporario.unlink(missing_ok=True)
    print(DESTINO.name)


if __name__ == "__main__":
    montar()
