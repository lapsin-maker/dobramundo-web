"""Converte os desenhos da era final (EF_*.png) do Dobramundo (Python) para WebP com transparencia.

Uso (com Pillow):
    python -X utf8 tools/converter_era_final.py [pasta_dos_desenhos]

A pasta padrao e ../dobramundo/assets/era_final_sprites. Grava public/art/era_final/EF_*.webp
e public/art/era_final/manifesto.json (nome, largura, altura, bytes). O voo usa esses desenhos
como placas de papel em pe na paisagem solarpunk; a vila, como as obras prontas. So le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "era_final"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo" / "assets" / "era_final_sprites"
QUALIDADE = 82


def converter(origem: Path) -> list[dict[str, object]]:
    fontes = sorted(origem.glob("EF_*.png"))
    if not fontes:
        raise SystemExit(f"Nenhum EF_*.png em {origem}")
    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto: list[dict[str, object]] = []
    for fonte in fontes:
        with Image.open(fonte) as img:
            img = img.convert("RGBA")
            # recorta a margem transparente: a base do desenho fica rente ao chao
            caixa = img.getbbox()
            if caixa is not None:
                img = img.crop(caixa)
            destino = SAIDA / f"{fonte.stem}.webp"
            img.save(destino, "WEBP", quality=QUALIDADE, alpha_quality=90, method=6)
            manifesto.append(
                {"nome": fonte.stem, "largura": img.width, "altura": img.height, "bytes": destino.stat().st_size}
            )
    return manifesto


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    manifesto = converter(origem)
    total = sum(int(item["bytes"]) for item in manifesto)
    (SAIDA / "manifesto.json").write_text(
        json.dumps({"qualidade": QUALIDADE, "total_bytes": total, "desenhos": manifesto}, ensure_ascii=False, indent=2)
        + "\n",
        encoding="utf-8",
    )
    print(f"{len(manifesto)} desenhos, {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
