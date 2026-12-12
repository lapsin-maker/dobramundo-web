"""Pinta as peças de frente sobre os pontos de referência das duas aquarelas do menu."""

from __future__ import annotations

from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageColor, ImageDraw

# Centros das íris na base, antes da margem. A linha dos olhos dá escala e inclinação.
OLHOS = {
    "front_standing": ((93.5, 96), (156, 93)),
    "front_seated": ((72, 93), (132.3, 87.5)),
}
CORES = {
    "castanhos": "#6a3e28", "azuis": "#2785bd", "verdes": "#34855a",
    "mel": "#ba7a25", "violeta": "#8357aa", "cinza": "#687783",
}
MARGEM = (64, 112)
ESCALA = 5
SEPIA = "#522b24"
ANIL = "#172f40"
LUZ = "#fff3cd"
OURO = ("#ffed92", "#dc8128")
TURQUESA = ("#84e2d2", "#14718a")
CORAL = ("#ff9870", "#b62830")


def _iris(base, centros, cor):
    """Troca só o pigmento castanho; pupila, cílios e reflexos vêm da própria pintura."""
    camada = Image.new("RGBA", base.size)
    tinta = np.array(ImageColor.getrgb(cor), dtype=np.float32) / 125
    for cx, cy in centros:
        x, y = round(cx) - 11, round(cy) - 11
        rgb = np.asarray(base.crop((x, y, x + 22, y + 22)), dtype=np.float32)[..., :3]
        vermelho, _, azul = rgb.transpose(2, 0, 1)
        yy, xx = np.ogrid[y:y + 22, x:x + 22]
        raio = np.hypot((xx + .5 - cx) / 9.6, (yy + .5 - cy) / 10.5)
        pigmento = (vermelho - azul).clip(0)
        alfa = ((1.04 - raio) * 8).clip(0, 1) * (pigmento / 36).clip(0, 1)
        pixels = np.empty((22, 22, 4), dtype=np.uint8)
        pixels[..., :3] = (azul[..., None] + pigmento[..., None] * tinta).clip(0, 255)
        pixels[..., 3] = np.rint(alfa * 255)
        camada.paste(Image.fromarray(pixels), (x, y))
    return camada


def _papel(tamanho):
    """Grão do papel e manchas maiores de pigmento; a mesma textura em cada exportação."""
    rng = np.random.default_rng(27)
    w, h = tamanho
    grao = rng.normal(0, 6, (h, w))
    for passo, forca in ((3, 5), (11, 6)):
        manchas = rng.normal(0, forca, (h // passo, w // passo)).astype(np.float32)
        grao += np.asarray(Image.fromarray(manchas).resize(tamanho, Image.Resampling.BICUBIC))
    return np.rint(grao).astype(np.int16)


# O ponto de luz fica no alto e ligeiramente à esquerda de cada volume.
_y, _x = np.mgrid[0:1:64j, 0:1:64j]
_LAVADO = np.minimum(1, np.hypot((_x - .36) * 1.1, _y - .18))[..., None]


class _Pincel:
    """Traços e lavados em coordenadas do rosto; curvas quadráticas ou cúbicas."""

    def __init__(self, tela, origem, horizontal, vertical):
        self.tela = tela
        self.origem = origem
        self.h = horizontal
        self.v = vertical

    def local(self, x, y, angulo=0, lado=1):
        c, s = cos(angulo), sin(angulo)
        return _Pincel(self.tela, self.origem + x * self.h + y * self.v,
                       lado * (c * self.h + s * self.v), c * self.v - s * self.h)

    def _pontos(self, caminho):
        pontos = []
        for segmento in caminho:
            controle = [self.origem + self.h * x + self.v * y for x, y in zip(segmento[::2], segmento[1::2])]
            fim = controle[-1]
            if len(controle) > 1:
                inicio = pontos[-1]
                for i in range(1, 24):
                    t, u = i / 24, 1 - i / 24
                    if len(controle) == 2:
                        pontos.append(inicio * u**2 + 2 * controle[0] * u * t + fim * t**2)
                    else:
                        pontos.append(inicio * u**3 + 3 * controle[0] * u**2 * t
                                      + 3 * controle[1] * u * t**2 + fim * t**3)
            pontos.append(fim)
        return [(round(p.real), round(p.imag)) for p in pontos]

    def linha(self, cor, largura, *caminho):
        ImageDraw.Draw(self.tela).line(self._pontos(caminho), cor, round(largura * abs(self.h)), joint="curve")

    def forma(self, cor, *caminho, borda=SEPIA, largura=1.6):
        pontos = self._pontos(caminho)
        x, y = zip(*pontos)
        esq, topo = min(x), min(y)
        tamanho = max(x) - esq + 1, max(y) - topo + 1
        if isinstance(cor, tuple):
            luz, sombra = (np.array(ImageColor.getcolor(c, "RGBA")) for c in cor)
            lavado = (luz + _LAVADO * (sombra - luz)).astype(np.uint8)
            tinta = Image.fromarray(lavado).resize(tamanho, Image.Resampling.BILINEAR)
        else:
            tinta = Image.new("RGBA", tamanho, cor)
        mascara = Image.new("L", tamanho)
        ImageDraw.Draw(mascara).polygon([(a - esq, b - topo) for a, b in pontos], 255)
        tinta.putalpha(ImageChops.multiply(tinta.getchannel("A"), mascara))
        self.tela.alpha_composite(tinta, (esq, topo))
        if borda:
            ImageDraw.Draw(self.tela).line(pontos + [pontos[0]], borda, round(largura * abs(self.h)), joint="curve")

    def oval(self, x, y, rx, ry, cor, borda=SEPIA, largura=1.4):
        self.forma(cor, *((x + rx * cos(i * pi / 32), y + ry * sin(i * pi / 32)) for i in range(64)),
                   borda=borda, largura=largura)


def _bone(p):
    p.oval(-5, -116, 9, 5, TURQUESA, ANIL)
    p.forma(("#ffe889", "#db7227"), (-86, -25), (-90, -77, -60, -115, -6, -115),
            (49, -116, 79, -82, 81, -29), (71, -20, 65, -20), (1, -52, -75, -18),
            (-84, -18, -86, -25), largura=2)
    p.forma(("#fff0a5", "#ec9a32"), (-54, -44), (-54, -86, -32, -112, -6, -115),
            (26, -113, 51, -88, 54, -46), (0, -36), borda="#995223", largura=1.2)
    for lado in (-1, 1):
        painel = p.local(-3, 0, lado=lado)
        painel.linha("#9e5226", 1.2, (3, -114), (48, -104, 69, -82, 72, -39))
        painel.linha("#ffe292", 1.1, (18, -108), (50, -97, 68, -70, 69, -40))
        painel.oval(60, -66, 2.6, 3.4, "#713720", "#fdd27b", 1)
    # Avião de papel bordado no painel central.
    p.forma("#fff7dc", (-23, -84), (21, -95), (3, -66), (-3, -77), borda=ANIL)
    p.forma("#52989f", (-3, -77), (21, -95), (-10, -81), borda=ANIL, largura=1)
    p.forma(("#359597", "#143956"), (-77, -29), (-52, -53, 43, -58, 75, -34),
            (78, -24, 64, -23), (20, -33, -2, -35, -59, -22), (-70, -19, -77, -29), borda=ANIL)
    p.forma(OURO, (-78, -30), (-46, -63, 47, -62, 75, -35), (85, -24, 63, -27),
            (26, -38, -16, -37, -59, -26), (-74, -22, -78, -30))
    p.linha(LUZ, 1.4, (-69, -31), (-32, -42, 26, -44, 72, -31))


def _capacete(p):
    p.forma(("#e49b50", "#743323"), (-86, -5), (-95, -76, -65, -118, -4, -118),
            (61, -118, 88, -70, 80, -6), (79, 1, 64, 1, 62, -5), (51, -39, 50, -42, 0, -42),
            (-45, -42, -58, -34, -66, -3), (-69, 4, -86, 4, -86, -5), largura=2.2)
    p.forma(("#f5bd6c", "#a44822"), (-37, -51), (-46, -92, -27, -118, -5, -118),
            (20, -119, 36, -97, 34, -53), borda="#713323")
    p.linha("#ffd794", 1.3, (-31, -78), (-32, -94, -23, -111, -11, -114))
    p.linha("#4b2923", 5, (-76, -5), (-60, -48, -55, -46, 0, -46), (54, -46, 54, -44, 70, -6))
    p.linha("#ffc883", 1.8, (-74, -6), (-60, -46, -50, -44, 0, -44), (53, -44, 53, -42, 68, -7))
    p.forma(("#946046", "#3b2020"), (-84, -56), (-3, -94, 77, -59), (81, -37),
            (-2, -68, -87, -36), (-84, -56), largura=2)
    p.linha(OURO[0], 1.2, (-83, -51), (-7, -88, 76, -55))
    p.linha(SEPIA, 12, (-14, -66), (0, -78, 14, -66))
    p.linha("#e99739", 8, (-14, -66), (0, -78, 14, -66))
    p.linha(LUZ, 1.6, (-12, -69), (0, -78, 12, -69))
    for lado in (-1, 1):
        q = p.local(34 * lado, -66, lado * .14)
        q.oval(0, 0, 27, 23, ("#ac6941", "#492021"), largura=2)
        q.oval(0, -1, 24, 20, OURO)
        q.oval(0, -1, 20, 16.5, ("#89deda", "#183954"), ANIL, 2)
        q.forma("#ddffff8d", (-18, 0), (-16, -15, 3, -16), (-8, 2), (-16, 6), borda=None)
        q.linha("#fffcdf", 2.1, (-14, -7), (-11, -12, -5, -13))
        q.linha("#68bbbe", 1, (2, 12), (10, 12, 15, 4))
        p.oval(-3 + 72 * lado, -14, 3.4, 3.4, OURO)
        p.oval(67 * lado, -51, 3.3, 3.3, OURO)


def _flor(p):
    q = p.local(50, -55, .29)
    for lado in (-1, 1):
        folha = q.local(0, 0, lado=lado)
        folha.forma(("#c2dd72", "#236e54"), (0, 3), (12, -3, 23, 2, 28, 15),
                    (15, 17, 7, 14, 0, 3), borda="#294b38")
        folha.linha("#f8dc82", 1, (5, 6), (13, 5, 23, 13))
    for i in range(6):
        petala = q.local(0, 0, i * pi / 3)
        petala.forma(("#ffb9a2", "#cf325a"), (0, 3), (-9, -4, -13, -18, -4, -20),
                     (0, -23, 9, -20, 9, -14), (9, -9, 4, 0, 0, 3), borda="#812841", largura=1.3)
        petala.linha("#ffe6c1", 1.3, (-5, -11), (-7, -17, -2, -18))
        petala.linha("#b22c4c", 1, (0, -5), (3, -9, 3, -13))
    q.oval(0, 0, 7.5, 7.5, OURO)
    for x, y in ((-4, 0), (-1, -4), (2, 2), (4, -2)):
        q.oval(x, y, 1.2, 1.2, LUZ, None)


def _tiara(p):
    p.forma(CORAL, (-74, -3), (-94, -125, 81, -146, 69, -6), (65, -5),
            (64, -109, -71, -106, -69, -3), borda="#70273b")
    p.linha("#ffdb98", 1.6, (-73, -23), (-65, -118, 53, -116, 66, -24))
    q = p.local(-43, -77, -.48)
    for lado in (-1, 1):
        laco = q.local(0, 0, lado=lado)
        laco.forma(CORAL, (0, 0), (20, -23, 29, -25, 29, -10), (33, 2, 27, 13, 20, 10),
                   (12, 9, 8, 3, 0, 0), borda="#70273b")
        laco.forma("#922541", (4, 0), (11, -4, 19, -5, 22, -4), (17, -2, 15, 2, 4, 0), borda=None)
        laco.linha("#ffd492", 1.6, (15, -11), (24, -19, 25, -14))
        for x, y in ((22, 4), (11, -6), (25, -8)):
            laco.oval(x, y, 1.4, 1.4, LUZ, None)
    q.oval(0, 0, 7, 8, OURO)


def _coroa(p):
    q = p.local(-4, -69, .035)
    q.forma(OURO, (-56, 3), (-67, -42), (-37, -23), (-30, -52), (-14, -27), (0, -61),
            (16, -27), (34, -52), (40, -22), (67, -41), (55, 4), (2, -9, -56, 3))
    for lado in (-1, 1):
        ponta = q.local(0, 0, lado=lado)
        ponta.forma("#c2632585", (0, -58), (16, -26), (33, -48), (24, -13), (0, -7), borda=None)
        ponta.forma("#fef4bb", (39, -21), (65, -39), (47, -8), borda=None)
        ponta.linha("#a75326", 1, (0, -58), (0, -10), (38, -21), (52, -6))
        ponta.oval(36, -14, 5.5, 5.5, CORAL)
    q.forma(("#fff8c4", "#f2a541"), (-57, -6), (0, -22, 57, -6), (55, 5), (0, -7, -55, 5), (-57, -6))
    q.forma(TURQUESA, (0, -28), (10, -17), (0, -6), (-10, -17))
    q.linha(LUZ, 1.5, (-6, -17), (0, -24))


def _lenco(p):
    q = p.local(-4, 67, .045)
    q.forma(CORAL, (23, 6), (33, -8, 56, -12, 68, -3), (53, 3), (60, 8), (42, 11, 23, 6))
    q.forma(CORAL, (26, 6), (50, 6, 49, 24, 61, 30), (48, 29), (43, 35), (34, 31, 24, 13, 26, 6))
    q.linha("#8b2824", 1.1, (31, 8), (43, 11, 42, 22, 51, 27))
    q.linha(LUZ, 1.3, (31, 5), (46, -4, 58, -3))
    q.forma(("#ff8c51", "#a82029"), (-25, -7), (-12, 1, 11, 1, 25, -6), (34, 9),
            (28, 22, 9, 32, 0, 38), (-12, 31, -31, 21, -36, 10), (-31, -3, -25, -7))
    q.forma("#952131a6", (-32, 10), (-11, 19, 19, 18, 26, 6), (14, 30, -22, 22, -32, 10), borda=None)
    q.linha("#ffd07a", 2, (-32, 10), (-16, 17, 12, 17, 26, 7))
    q.linha("#ffd07a", 1.4, (-22, 17), (-13, 24, -6, 30, 0, 32), (12, 25, 21, 19, 23, 15))
    q.linha("#9d2725", 1.3, (-23, 0), (-10, 8, 9, 9, 19, 4))
    q.oval(28, 7, 9, 10, OURO)
    q.linha(LUZ, 1.5, (23, 8), (22, 3, 27, 1))


def _abafador(p):
    arco = ((-80, 6), (-95, -131, 84, -135, 74, 4))
    p.linha(ANIL, 14, *arco)
    p.linha("#327384", 10, *arco)
    p.linha("#8cd9ce", 2, (-82, -14), (-84, -129, 72, -132, 75, -13))
    for lado in (-1, 1):
        q = p.local(-3 + lado * 76, 14, lado * .16, lado)
        q.oval(-3, 0, 18, 30, ("#497286", "#112037"), ANIL, 2)
        q.oval(6, -1, 14, 26, TURQUESA, ANIL, 2)
        q.linha("#e1ffdf", 1.9, (0, -16), (4, -26, 12, -21, 13, -15))
        q.linha("#103855", 1.2, (1, 18), (9, 25, 14, 15, 15, 8))
        q.oval(7, -1, 6.5, 8.5, OURO, ANIL)
        q.oval(6, -4, 2, 2, LUZ, None)


def _aparelho(p):
    # Gancho sobre a orelha direita da imagem, molde na concha, atrás do trago.
    tubo = ((74, 7), (72, -1, 64, -1, 62, 8), (60, 12, 65, 14, 63, 20))
    p.linha(ANIL, 4.4, *tubo)
    p.linha("#fce0a5", 2.2, *tubo)
    p.forma(TURQUESA, (70, 6), (70, 1, 78, -2, 80, 5), (84, 14, 79, 24, 74, 27),
            (69, 30, 66, 25, 69, 20), (73, 13, 70, 11, 70, 6), borda=ANIL)
    p.linha("#bdfff0", 1.3, (75, 5), (79, 7, 79, 15, 76, 18))
    p.oval(74, 21, 2.5, 3, OURO, ANIL, 1)
    p.oval(62, 20, 4.3, 5.3, TURQUESA, ANIL)
    p.oval(62, 19, 1.6, 1.6, LUZ, None)


def _oculos(p, modelo):
    sol = modelo == "sol"
    redondo = modelo == "redondo"
    aro = SEPIA if redondo else ANIL
    brilho = "#f9b65e" if redondo else "#83c0be"
    p.linha(aro, 4, (-11, -3), (0, -9, 11, -3))
    p.linha(brilho, 1, (-9, -5), (0, -10, 9, -5))
    if sol:
        p.linha(ANIL, 3, (-22, -15), (0, -18, 22, -15))
    for lado in (-1, 1):
        q = p.local(lado * 31, 0, lado=lado)
        q.linha(aro, 4.2, (22, -5), (28, -5, 33, -2, 39 - lado * 3, 4))
        q.linha(brilho, 1.1, (22, -6), (26, -6, 31, -4, 36 - lado * 3, 0))
        if redondo:
            q.oval(0, 0, 22, 22, "#c4f4ff16", aro, 3.4)
            q.linha(brilho, 1, (-16, 15), (0, 30, 16, 15))
        elif sol:
            q.forma(("#122442ee", "#3b7793d8"), (-22, -8), (-19, -19, 11, -20, 22, -16),
                    (29, -11, 25, 9, 17, 16), (8, 25, -20, 16, -22, -8), borda=aro, largura=4)
            q.linha("#eeb064", 1.2, (-17, 6), (-8, 19, 9, 23, 17, 16))
        else:
            q.forma("#a6dfee19", (-23, -9), (-23, -17, -16, -17), (18, -17), (25, -17, 25, -11),
                    (24, 9), (24, 17, 15, 17), (-15, 17), (-23, 17, -23, 9), borda=aro, largura=3.6)
            q.linha(brilho, 1, (-16, 17), (15, 17))
        q.oval(23, -5, 2.2, 2.2, OURO, aro, 1)
        lente = p.local(lado * 31, 0)
        if sol:
            lente.forma("#d8ffff73", (-14, -10), (-4, -14), (-15, 4), (-18, 0), borda=None)
            lente.forma("#d8ffff45", (0, -13), (4, -13), (-11, 9), (-13, 7), borda=None)
        else:
            lente.forma("#fffde690", (-16, -9), (-12, -13), (-9, -13), (-17, -3), borda=None)


def gerar(menu: Path) -> None:
    """Exporta as camadas transparentes no mesmo enquadramento dos cabelos."""
    pecas = {
        "acessorio_bone": _bone, "acessorio_capacete": _capacete, "acessorio_flor": _flor,
        "acessorio_tiara": _tiara, "acessorio_coroa": _coroa, "acessorio_lenco": _lenco,
        "acessorio_abafador": _abafador, "aparelho_sim": _aparelho,
    }
    for pose, centros in OLHOS.items():
        prefixo = f"piloto_{pose}"
        with Image.open(menu / f"{prefixo}_base.webp") as base:
            tamanho = base.width + 2 * MARGEM[0], base.height + MARGEM[1]

            def salvar(chave, imagem, posicao):
                saida = Image.new("RGBA", tamanho)
                saida.paste(imagem, posicao)
                saida.save(menu / f"{prefixo}_{chave}_frente.webp", lossless=True, method=6)

            for chave, cor in CORES.items():
                salvar(f"olhos_{chave}", _iris(base, centros, cor), MARGEM)

        esquerdo, direito = (complex(*xy) for xy in centros)
        origem = (esquerdo + direito) / 2 + complex(*MARGEM)
        eixo = (direito - esquerdo) / 62.5
        w, h = tamanho[0], MARGEM[1] + 220
        papel = _papel((w, h))
        tela = Image.new("RGBA", (w * ESCALA, h * ESCALA))
        pincel = _Pincel(tela, origem * ESCALA, eixo * ESCALA, eixo * ESCALA * 1j)
        for chave in (*pecas, "oculos_redondo", "oculos_quadrado", "oculos_sol"):
            if chave.startswith("oculos_"):
                _oculos(pincel, chave.removeprefix("oculos_"))
            else:
                pecas[chave](pincel)
            x, y, direita, fundo = tela.getbbox()
            # Preserva a grade de pixels da base mesmo quando o traço começa entre pixels.
            x0, y0 = x // ESCALA, y // ESCALA
            x1, y1 = (direita + ESCALA - 1) // ESCALA, (fundo + ESCALA - 1) // ESCALA
            area = tela.crop((x0 * ESCALA, y0 * ESCALA, x1 * ESCALA, y1 * ESCALA))
            tela.paste(0, (x, y, direita, fundo))
            pixels = np.array(area.resize((x1 - x0, y1 - y0), Image.Resampling.BICUBIC))
            pixels[..., :3] = (pixels[..., :3] + papel[y0:y1, x0:x1, None]).clip(0, 255)
            salvar(chave, Image.fromarray(pixels), (x0, y0))
