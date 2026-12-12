"""Converte as obras e os moradores da vila do Dobramundo (Python) para WebP com transparencia.

Uso (com Pillow):
    python -X utf8 tools/converter_obras_vila.py [pasta_watercolor]

A pasta padrao e ../dobramundo/assets/watercolor. Le dois atlas:
  - village_props.png (4x2, as oito obras na ordem de engine/village_art.py);
  - villagers_sprint3.png (3x2: calmo, pedido, feliz; duas pessoas).
A terceira moradora usa as camadas de piloto em public/art/menu/piloto e os gestos do primeiro atlas de moradores.
Grava public/art/vila_obras/obra_<chave>.webp e morador_<pessoa>_<pose>.webp (so pedido e feliz, as poses que a
vila usa), recortados na caixa do desenho, e um manifesto.json. So le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import TypedDict

from PIL import Image, ImageChops, ImageDraw, ImageOps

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
TABELA_ALFA = [255 if valor >= ALFA_MINIMO else 0 for valor in range(256)]


class Desenho(TypedDict):
    nome: str
    largura: int
    altura: int
    bytes: int


def recortar(celula: Image.Image) -> Image.Image:
    alfa = celula.getchannel("A").point(TABELA_ALFA)
    caixa = alfa.getbbox()
    return celula.crop(caixa) if caixa else celula


def gravar(img: Image.Image, nome: str, limite: int, por_altura: bool) -> Desenho:
    lado = img.height if por_altura else max(img.size)
    if lado > limite:
        escala = limite / lado
        tamanho = (max(1, round(img.width * escala)), max(1, round(img.height * escala)))
        img = img.resize(tamanho, Image.Resampling.LANCZOS)
    destino = SAIDA / f"{nome}.webp"
    img.save(destino, "WEBP", quality=QUALIDADE, alpha_quality=90, method=6)
    return {"nome": nome, "largura": img.width, "altura": img.height, "bytes": destino.stat().st_size}


def _silhueta(img: Image.Image, contorno: list[tuple[int, int]]) -> Image.Image:
    mascara = Image.new("L", img.size)
    ImageDraw.Draw(mascara).polygon(contorno, fill=255)
    recorte = img.copy()
    recorte.putalpha(ImageChops.multiply(img.getchannel("A"), mascara))
    return recorte


def _pigmento(img: Image.Image, escuro: str, medio: str, claro: str, meio: int) -> Image.Image:
    pintura = ImageOps.colorize(img.convert("L"), escuro, claro, mid=medio, midpoint=meio)
    pintura.putalpha(img.getchannel("A"))
    return pintura


def _rosto(cabeca: Image.Image, origem: tuple[int, int], feliz: bool) -> Image.Image:
    # Óculos, sardas e sorriso nas coordenadas da base, antes de girar em torno do pescoço.
    detalhes = Image.new("RGBA", (244, 166))
    lapis = ImageDraw.Draw(detalhes)
    tinta = "#113740"
    lapis.arc((111, 90, 138, 108), 193, 342, tinta, 4)
    for x, y in ((91, 95), (158, 92)):
        aro = (x - 27, y - 25, x + 27, y + 25)
        lapis.ellipse(aro, outline=tinta, width=5)
        lapis.arc(aro, 209, 290, "#4a988b", 2)
        lapis.arc((x - 20, y - 18, x + 20, y + 18), 202, 226, "#fff6d6", 2)
    for x, y in ((66, 94), (182, 91)):
        lapis.ellipse((x - 4, y - 4, x + 4, y + 4), "#ffca41", tinta, 2)
    for x, y in ((84, 123), (91, 126), (98, 122), (152, 120), (159, 123), (166, 119)):
        lapis.ellipse((x, y, x + 2, y + 2), "#b65730")
    if feliz:
        lapis.polygon([(102, 129), (124, 131), (149, 127), (144, 137), (138, 144),
                       (130, 147), (119, 147), (109, 140)], "#42151b")
        lapis.polygon([(110, 131), (125, 132), (143, 129), (139, 134), (117, 136)], "#fff7dd")
        lapis.polygon([(115, 142), (122, 139), (132, 139), (137, 143), (129, 146), (121, 146)], "#f87464")
    rosto = cabeca.copy()
    rosto.alpha_composite(detalhes, origem)
    centro = (origem[0] + 122, origem[1] + 158)
    return rosto.rotate(-6 if feliz else 3, Image.Resampling.BICUBIC, center=centro)


def _braco(pose: str) -> Image.Image:
    # O ombro é a origem do recorte. O punho e os dedos conservam o alfa da aquarela.
    with Image.open(SAIDA / f"morador_0_{pose}.webp") as fonte:
        if pose == "pedido":
            braco = fonte.convert("RGBA").crop((116, 158, 181, 224))
            borda = [(0, 0), (10, 0), (23, 9), (33, 24), (65, 22), (65, 66), (10, 66), (2, 33)]
            manga = [(0, 0), (42, 0), (30, 25), (23, 21), (17, 22), (11, 27), (7, 35), (8, 42), (0, 46)]
        else:
            braco = fonte.convert("RGBA").crop((114, 80, 207, 185))
            borda = [(0, 70), (25, 61), (47, 40), (47, 0), (93, 0), (93, 105), (13, 105)]
            manga = [(0, 62), (21, 61), (21, 71), (24, 80), (28, 91), (30, 105), (0, 105)]
    braco = _silhueta(braco, borda)
    pele = _pigmento(braco, "#220d12", "#ed8d4e", "#ffe3a2", 140)
    tecido = _pigmento(braco, "#2a1616", "#eba027", "#ffdf65", 205)
    tecido = _silhueta(tecido, manga)
    pele.alpha_composite(tecido)
    return pele.resize((round(braco.width * 1.35), round(braco.height * 1.35)), Image.Resampling.BICUBIC)


def _moradora() -> list[Desenho]:
    # Moldes em pixels das camadas frontais de 244 x 639. Encurtar o tronco e as
    # pernas mantém as proporções das crianças da vila sem achatar rosto ou tênis.
    piloto = SAIDA.parent / "menu" / "piloto"

    def camada(nome: str) -> Image.Image:
        with Image.open(piloto / f"piloto_front_standing_{nome}.webp") as img:
            return img.convert("RGBA")

    base = camada("base")
    cabelo = camada("cabelo_trancas_frente")
    # A camada das tranças inclui a copa inteira. Preserva as margens ao girar a cabeça.
    lateral = (cabelo.width - base.width) // 2
    topo = cabelo.height - base.height
    face = _silhueta(base.crop((0, 0, 244, 166)), [(0, 0), (244, 0), (244, 155), (145, 155),
                                                  (142, 166), (104, 166), (101, 155), (0, 155)])
    limites = cabelo.getbbox()
    if limites is None:
        raise ValueError("Camada de tranças vazia")
    trancas = cabelo.crop((0, 0, cabelo.width, limites[3] + 16))
    cabeca = Image.new("RGBA", trancas.size)
    cabeca.alpha_composite(face, (lateral, topo))
    cabeca.alpha_composite(_pigmento(trancas, "#210f18", "#a74723", "#ffe4a0", 73))

    camisa = _pigmento(base, "#291527", "#f9ae28", "#fff59a", 165)
    corpo = Image.composite(camisa, base, camada("mascaras").getchannel("G"))
    corpo = _silhueta(corpo, [(64, 160), (179, 160), (179, 270), (187, 302), (200, 346),
                             (199, 416), (244, 416), (244, 639), (0, 639), (0, 416),
                             (44, 416), (43, 340), (54, 302), (64, 272)])
    tronco = corpo.crop((0, 160, 244, 365)).resize((244, 137), Image.Resampling.LANCZOS)
    calca = corpo.crop((0, 365, 244, 574)).resize((244, 131), Image.Resampling.LANCZOS)
    tenis = corpo.crop((0, 574, 244, 639)).resize((244, 53), Image.Resampling.LANCZOS)

    desenhos: list[Desenho] = []
    for pose in POSES_USADAS:
        feliz = pose == "feliz"
        cena = Image.new("RGBA", (380, topo + 490))
        braco = _braco(pose)
        x, y = (159, 72) if feliz else (165, 168)
        cena.alpha_composite(braco, (68 + x, topo + y))
        cena.alpha_composite(ImageOps.mirror(braco), (312 - x - braco.width, topo + y + (7 if feliz else 0)))
        cena.alpha_composite(tronco, (68, topo + 160))
        cena.alpha_composite(calca, (68, topo + 297))
        cena.alpha_composite(tenis, (68, topo + 428))
        cena.alpha_composite(_rosto(cabeca, (lateral, topo), feliz), (68 - lateral, 0))
        desenhos.append(gravar(recortar(cena), f"morador_2_{pose}", ALTURA_MORADOR, True))
    return desenhos


def converter(origem: Path) -> list[Desenho]:
    SAIDA.mkdir(parents=True, exist_ok=True)
    manifesto: list[Desenho] = []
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
    manifesto.extend(_moradora())
    return manifesto


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    manifesto = converter(origem)
    total = sum(item["bytes"] for item in manifesto)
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
