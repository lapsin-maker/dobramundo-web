"""Converte as aquarelas preparadas do Dobramundo (Python) para WebP em public/art/.

Uso (com Pillow, que le e grava WebP):
    python -X utf8 tools/converter_aquarelas.py [pasta_das_aquarelas]

A pasta padrao e ../dobramundo/assets/watercolor_prepared. Gera tambem
public/art/manifesto.json (nome, origem, tamanho). Nao baixa nada: so le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo" / "assets" / "watercolor_prepared"

LADO_MAXIMO = 1920
QUALIDADE = 80

# nome de saida -> (arquivo de origem, maior lado, qualidade). Miniaturas: lado menor.
ARTES: dict[str, tuple[str, int, int]] = {
    # vila: os tres estagios que o Python mistura (industrial -> transicao -> final)
    "vila_inicio": ("village_industrial_v3.png", LADO_MAXIMO, QUALIDADE),
    "vila_meio": ("village_transition_v3.png", LADO_MAXIMO, QUALIDADE),
    "vila_final": ("village_final.png", LADO_MAXIMO, QUALIDADE),
    # mapa
    "mapa_pigmento": ("map_pigment_v17.png", LADO_MAXIMO, QUALIDADE),
    "viagem_amazonia": ("travel_amazonia.png", 480, QUALIDADE),
    "viagem_caatinga": ("travel_caatinga.png", 480, QUALIDADE),
    # abertura (quatro paginas)
    "historia_cidade": ("story_city.png", LADO_MAXIMO, QUALIDADE),
    "historia_jornal": ("story_newspaper.png", LADO_MAXIMO, QUALIDADE),
    "historia_dobra": ("story_fold.png", LADO_MAXIMO, QUALIDADE),
    "historia_lancamento": ("story_launch.png", LADO_MAXIMO, QUALIDADE),
    # fundos de papel de perfis, hangar e resultado
    "fundo_amazonia": ("amazonia_0.png", LADO_MAXIMO, 70),
    "fundo_caatinga": ("caatinga_0.png", LADO_MAXIMO, 70),
}


def converter(origem: Path) -> list[dict[str, object]]:
    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto: list[dict[str, object]] = []
    for nome, (arquivo, lado, qualidade) in ARTES.items():
        fonte = origem / arquivo
        if not fonte.is_file():
            raise SystemExit(f"Falta a aquarela de origem: {fonte}")
        with Image.open(fonte) as img:
            img = img.convert("RGB")
            largura0, altura0 = img.size
            escala = min(1.0, lado / max(img.size))
            if escala < 1.0:
                img = img.resize((round(img.width * escala), round(img.height * escala)), Image.LANCZOS)
            destino = SAIDA / f"{nome}.webp"
            img.save(destino, "WEBP", quality=qualidade, method=6)
            manifesto.append(
                {
                    "nome": nome,
                    "arquivo": f"{nome}.webp",
                    "origem": f"assets/watercolor_prepared/{arquivo}",
                    "largura": img.width,
                    "altura": img.height,
                    "largura_origem": largura0,
                    "altura_origem": altura0,
                    "bytes": destino.stat().st_size,
                }
            )
    return manifesto


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    manifesto = converter(origem)
    total = sum(int(item["bytes"]) for item in manifesto)
    (SAIDA / "manifesto.json").write_text(
        json.dumps({"qualidade": QUALIDADE, "total_bytes": total, "imagens": manifesto}, ensure_ascii=False, indent=2)
        + "\n",
        encoding="utf-8",
    )
    for item in manifesto:
        print(f"{item['arquivo']:28} {item['largura']}x{item['altura']} {item['bytes'] / 1024:7.1f} KB")
    print(f"Total: {total / 1024:.1f} KB ({len(manifesto)} imagens)")


if __name__ == "__main__":
    main()
