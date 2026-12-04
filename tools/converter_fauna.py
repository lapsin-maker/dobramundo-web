"""Corta o atlas de fauna aquarelada do Dobramundo (Python) em seis WebP com transparencia.

Uso (com Pillow):
    python -X utf8 tools/converter_fauna.py [atlas.png]

O atlas padrao e ../dobramundo/assets/watercolor/fauna_sprint3.png (grade de 3 colunas por 2 linhas).
Como na versao Python, cada celula e aparada pelo canal alfa (limiar 40). Grava
public/art/fauna/fauna_0.webp a fauna_5.webp e manifesto.json (nome, largura, altura, bytes).
Os desenhos aparecem como encontros ao lado da pista; o voo os carrega por bioma. So le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "fauna"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo" / "assets" / "watercolor" / "fauna_sprint3.png"
COLUNAS, LINHAS = 3, 2
LIMIAR_ALFA = 40
ALTURA_MAXIMA = 256  # o jogo mostra o bicho com ate ~70 px de altura; 256 sobra para telas densas
QUALIDADE = 80


def cortar(origem: Path) -> list[dict[str, object]]:
    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto: list[dict[str, object]] = []
    with Image.open(origem) as atlas:
        atlas = atlas.convert("RGBA")
        largura, altura = atlas.size
        for indice in range(COLUNAS * LINHAS):
            col, linha = indice % COLUNAS, indice // COLUNAS
            celula = atlas.crop(
                (
                    col * largura // COLUNAS,
                    linha * altura // LINHAS,
                    (col + 1) * largura // COLUNAS,
                    (linha + 1) * altura // LINHAS,
                )
            )
            alfa = celula.getchannel("A").point(lambda v: 255 if v >= LIMIAR_ALFA else 0)
            caixa = alfa.getbbox()
            if caixa is None:
                raise SystemExit(f"Celula {indice} do atlas esta vazia")
            celula = celula.crop(caixa)
            if celula.height > ALTURA_MAXIMA:
                nova = (round(celula.width * ALTURA_MAXIMA / celula.height), ALTURA_MAXIMA)
                celula = celula.resize(nova, Image.LANCZOS)
            nome = f"fauna_{indice}"
            destino = SAIDA / f"{nome}.webp"
            celula.save(destino, "WEBP", quality=QUALIDADE, alpha_quality=90, method=6)
            manifesto.append(
                {"nome": nome, "largura": celula.width, "altura": celula.height, "bytes": destino.stat().st_size}
            )
    return manifesto


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    manifesto = cortar(origem)
    total = sum(int(item["bytes"]) for item in manifesto)
    (SAIDA / "manifesto.json").write_text(
        json.dumps({"qualidade": QUALIDADE, "total_bytes": total, "desenhos": manifesto}, ensure_ascii=False, indent=2)
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(manifesto)} desenhos, {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
