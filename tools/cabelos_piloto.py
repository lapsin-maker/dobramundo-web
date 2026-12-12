"""Recorta os dois atlas de aquarela e encaixa os cabelos nas bases do piloto."""

from __future__ import annotations

from math import cos, radians, sin
from pathlib import Path

import numpy as np
from PIL import Image

MARGEM_X = 64
MARGEM_Y = 112

# Cada janela contém um componente inteiro nos dois atlas. As divisórias entre
# as fileiras passam em alturas diferentes, sobretudo acima do moicano e do lenço.
# Janela (esquerda, topo, direita, fundo); encaixes de frente e de costas
# (largura, altura, topo, desvio do centro do rosto), em pixels da base.
ESTILOS = {
    "curto":      ((0, 0, 350, 400),        (180, 125, -23, 0),  (169, 163, -23, 0)),
    "cacheado":   ((350, 0, 720, 360),      (216, 154, -47, 0),  (195, 179, -36, 0)),
    "crespo":     ((720, 0, 1100, 400),     (234, 175, -60, 0),  (218, 196, -50, 0)),
    "longo":      ((1100, 0, 1448, 420),    (236, 236, -17, 0),  (222, 233, -19, 0)),
    "trancas":    ((0, 400, 350, 745),      (206, 222, -18, -1), (196, 244, -14, 0)),
    "coque":      ((350, 360, 720, 711),    (188, 215, -83, 0),  (179, 235, -68, 0)),
    "franja":     ((720, 400, 1060, 686),   (187, 139, -41, 0),  (172, 163, -22, 0)),
    "chiquinhas": ((1060, 420, 1448, 745),  (282, 202, -26, -4), (274, 221, -17, -3)),
    "puffs":      ((0, 745, 425, 1086),     (280, 166, -48, -1), (282, 190, -50, 0)),
    "moicano":    ((425, 711, 720, 1086),   (169, 168, -70, 0),  (153, 210, -66, 0)),
    "hijab":      ((720, 686, 1070, 1086),  (228, 293, -32, 10), (252, 282, -21, 24)),
    "raspado":    ((1100, 745, 1448, 1086), (154, 113, -9, 0),   (148, 149, -8, 0)),
}


def _recortar(atlas: Image.Image, janela: tuple[int, int, int, int]) -> Image.Image:
    arte = atlas.crop(janela).convert("LA")
    # Neste nível de alfa os dois originais têm exatamente 12 componentes.
    # Mantém a transparência dos fios, sem o ruído quase invisível do fundo.
    alfa = np.array(arte.getchannel("A"))
    alfa[alfa < 55] = 0
    arte.putalpha(Image.fromarray(alfa))
    limites = arte.getbbox()
    if limites is None:
        raise ValueError(f"Janela sem cabelo no atlas: {janela}")
    x0, y0, x1, y1 = limites
    return arte.crop((x0 - 2, y0 - 2, x1 + 2, y1 + 2))


def _encaixar(
    arte: Image.Image,
    encaixe: tuple[int, int, int, int],
    cabeca: tuple[int, int, float, float],
    tamanho: tuple[int, int],
) -> Image.Image:
    largura, altura, topo, dx = encaixe
    cx, cy, escala, graus = cabeca
    peca = arte.resize((round(largura * escala), round(altura * escala)), Image.Resampling.BICUBIC)
    # Gira também a posição da peça em torno da cabeça, não em torno do
    # centro do penteado: o coque fica acima do crânio e o lenço cai de lado.
    dy = topo + altura / 2 - 70
    angulo = radians(graus)
    x = cx + escala * (dx * cos(angulo) + dy * sin(angulo))
    y = cy + escala * (dy * cos(angulo) - dx * sin(angulo))
    if graus:
        peca = peca.rotate(graus, Image.Resampling.BICUBIC, expand=True)
    camada = Image.new("RGBA", tamanho)
    camada.paste(peca, (MARGEM_X + round(x - peca.width / 2), MARGEM_Y + round(y - peca.height / 2)))
    return camada


def _tamanho(base: Path) -> tuple[int, int]:
    with Image.open(base) as imagem:
        return imagem.width + 2 * MARGEM_X, imagem.height + MARGEM_Y


def gerar(origem: Path, menu: Path | None, voo: Path | None) -> None:
    """Gera as camadas nas pastas que já contêm as bases. None omite a vista."""
    with Image.open(origem / "pilot_hair_back.png") as costas:
        if voo is not None:
            tamanho = _tamanho(voo / "piloto_base.webp")
            for nome, (janela, _, encaixe) in ESTILOS.items():
                camada = _encaixar(_recortar(costas, janela), encaixe, (104, 70, 1.0, 0.0), tamanho)
                camada.save(voo / f"piloto_cabelo_{nome}_frente.webp", lossless=True, method=6)
        if menu is None:
            return
        nuca = _recortar(costas, ESTILOS["longo"][0])

    # Centro da cabeça, escala em relação à pose em pé e inclinação dos olhos.
    poses = (("front_standing", (120, 70, 1.0, 3.0)), ("front_seated", (98, 65, 0.955, 5.5)))
    with Image.open(origem / "pilot_hair_front.png") as frente:
        for pose, cabeca in poses:
            tamanho = _tamanho(menu / f"piloto_{pose}_base.webp")
            # Só o longo precisa de cabelo entre a nuca e os ombros.
            tras = _encaixar(nuca, (175, 192, -5, 0), cabeca, tamanho)
            tras.save(menu / f"piloto_{pose}_cabelo_longo_tras.webp", lossless=True, method=6)
            for nome, (janela, encaixe, _) in ESTILOS.items():
                camada = _encaixar(_recortar(frente, janela), encaixe, cabeca, tamanho)
                camada.save(menu / f"piloto_{pose}_cabelo_{nome}_frente.webp", lossless=True, method=6)
