"""Converte as estampas dos aviões da versão Python (assets/plane_patterns/*.png, 512 x 512)
para public/art/estampas/<chave>.webp, usadas no hangar e no avião em aquarela do voo.

Uso (na raiz deste repositório):
    python -X utf8 tools/converter_estampas.py [--origem ../dobramundo]
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

LADO = 320
QUALIDADE = 82


def main() -> None:
    raiz = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origem", type=Path, default=raiz.parent / "dobramundo")
    args = parser.parse_args()
    pasta = args.origem / "assets" / "plane_patterns"
    saida = raiz / "public" / "art" / "estampas"
    saida.mkdir(parents=True, exist_ok=True)
    total = 0
    for png in sorted(pasta.glob("*.png")):
        imagem = Image.open(png).convert("RGB").resize((LADO, LADO), Image.LANCZOS)
        destino = saida / f"{png.stem}.webp"
        imagem.save(destino, "WEBP", quality=QUALIDADE, method=6)
        total += destino.stat().st_size
        print(f"{destino.name}: {destino.stat().st_size / 1024:.1f} kB")
    print(f"total: {total / 1024:.0f} kB")


if __name__ == "__main__":
    main()
