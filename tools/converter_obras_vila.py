"""Converte as obras e os moradores da vila do Dobramundo (Python) para WebP com transparencia.

Uso (com Pillow):
    python -X utf8 tools/converter_obras_vila.py [pasta_watercolor]

A pasta padrao e ../dobramundo/assets/watercolor. Le dois atlas:
  - village_props.png (4x2, as oito obras na ordem de engine/village_art.py);
  - villagers_sprint3.png (3x2: calmo, pedido, feliz; duas pessoas).
Grava public/art/vila_obras/obra_<chave>.webp e morador_<pessoa>_<pose>.webp (so pedido e feliz, as poses que a
vila usa), recortados na caixa do desenho, e um manifesto.json. So le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "vila_obras"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo" / "assets" / "watercolor"

# Ordem fixa do atlas 4x2 (VILLAGE_PROP_ORDER do Python).
OBRAS = ("ponto_troca", "horta", "paineis", "compostor", "cisterna", "bicicletario", "telhado_verde", "turbina")
POSES = ("calmo", "pedido", "feliz")
POSES_USADAS = ("pedido", "feliz")
LADO_OBRA = 480
ALTURA_MORADOR = 360
QUALIDADE = 82
ALFA_MINIMO = 30  # mesmo corte do Python (get_bounding_rect(min_alpha=30))


def recortar(celula: Image.Image) -> Image.Image:
    alfa = celula.getchannel("A").point(lambda v: 255 if v >= ALFA_MINIMO else 0)
    caixa = alfa.getbbox()
    return celula.crop(caixa) if caixa else celula


def gravar(img: Image.Image, nome: str, limite: int, por_altura: bool) -> dict[str, object]:
    lado = img.height if por_altura else max(img.size)
    if lado > limite:
        escala = limite / lado
        img = img.resize((max(1, round(img.width * escala)), max(1, round(img.height * escala))), Image.LANCZOS)
    destino = SAIDA / f"{nome}.webp"
    img.save(destino, "WEBP", quality=QUALIDADE, alpha_quality=90, method=6)
    return {"nome": nome, "largura": img.width, "altura": img.height, "bytes": destino.stat().st_size}


def converter(origem: Path) -> list[dict[str, object]]:
    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto: list[dict[str, object]] = []
    with Image.open(origem / "village_props.png") as atlas:
        atlas = atlas.convert("RGBA")
        w, h = atlas.size
        for i, chave in enumerate(OBRAS):
            col, lin = i % 4, i // 4
            celula = atlas.crop((col * w // 4, lin * h // 2, (col + 1) * w // 4, (lin + 1) * h // 2))
            manifesto.append(gravar(recortar(celula), f"obra_{chave}", LADO_OBRA, False))
    with Image.open(origem / "villagers_sprint3.png") as atlas:
        atlas = atlas.convert("RGBA")
        w, h = atlas.size
        for pessoa in (0, 1):
            for col, pose in enumerate(POSES):
                if pose not in POSES_USADAS:
                    continue
                celula = atlas.crop((col * w // 3, pessoa * h // 2, (col + 1) * w // 3, (pessoa + 1) * h // 2))
                manifesto.append(gravar(recortar(celula), f"morador_{pessoa}_{pose}", ALTURA_MORADOR, True))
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
    for item in manifesto:
        print(f"{item['nome']:28} {item['largura']}x{item['altura']} {item['bytes'] / 1024:6.1f} KB")
    print(f"Total: {total / 1024:.1f} KB ({len(manifesto)} imagens)")


if __name__ == "__main__":
    main()
