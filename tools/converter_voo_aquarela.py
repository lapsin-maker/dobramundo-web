"""Converte as aquarelas do voo do Dobramundo (Python) para WebP em public/art/voo/.

Uso (com Pillow):
    python -X utf8 tools/converter_voo_aquarela.py [pasta_do_projeto_python]

A pasta padrao e ../dobramundo (ao lado deste repositorio web). Gera:
- fundos: assets/watercolor_prepared/{amazonia,caatinga}_{0,1,2}.png -> fundo_{bioma}_{n}.webp
- chao: assets/watercolor/terrain_tiles_v3.png (grade 2x2) -> chao_{negro,solimoes,solo,verde}.webp
- margens: assets/watercolor/banks_{bioma}.png (grade 4x3, 12 celulas) -> margem_{bioma}_{i:02d}.webp,
  aparadas pelo canal alfa (limiar 30), com alfa zerado abaixo de 90, só a maior mancha (a grade corta
  pedaços do vizinho), altura limitada a 420 px e a cor da borda levada para a parte transparente
- public/art/voo/manifesto.json com as medidas das margens e as listas de fundos e chao.
So le arquivos locais.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "voo"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo"
BIOMAS = ("amazonia", "caatinga")
NOMES_CHAO = ("negro", "solimoes", "solo", "verde")
ALFA_MINIMO_RECORTE = 30
ALFA_MINIMO_LIMPEZA = 90
ALTURA_MARGEM_MAXIMA = 420
QUALIDADE_FUNDO = 82
QUALIDADE_CHAO = 85
QUALIDADE_MARGEM = 85
QUALIDADE_ALFA_MARGEM = 90


def salvar(img: Image.Image, destino: Path, qualidade: int, **extras: int | bool) -> int:
    img.save(destino, "WEBP", quality=qualidade, method=6, **extras)
    return destino.stat().st_size


def converter_fundos(origem: Path, manifesto_bytes: dict[str, int]) -> list[str]:
    nomes: list[str] = []
    for bioma in BIOMAS:
        for n in range(3):
            fonte = origem / "assets" / "watercolor_prepared" / f"{bioma}_{n}.png"
            if not fonte.exists():
                raise SystemExit(f"Fundo ausente: {fonte}")
            with Image.open(fonte) as img:
                img = img.convert("RGB")
                nome = f"fundo_{bioma}_{n}"
                destino = SAIDA / f"{nome}.webp"
                manifesto_bytes[f"{nome}.webp"] = salvar(img, destino, QUALIDADE_FUNDO)
                nomes.append(nome)
    return nomes


def converter_chao(origem: Path, manifesto_bytes: dict[str, int]) -> list[str]:
    fonte = origem / "assets" / "watercolor" / "terrain_tiles_v3.png"
    if not fonte.exists():
        raise SystemExit(f"Chao ausente: {fonte}")
    nomes: list[str] = []
    with Image.open(fonte) as grade:
        grade = grade.convert("RGB")
        largura, altura = grade.size
        for indice, nome_cel in enumerate(NOMES_CHAO):
            col, linha = indice % 2, indice // 2
            celula = grade.crop(
                (
                    col * largura // 2,
                    linha * altura // 2,
                    (col + 1) * largura // 2,
                    (linha + 1) * altura // 2,
                )
            )
            celula = celula.resize((512, 512), Image.LANCZOS)
            nome = f"chao_{nome_cel}"
            destino = SAIDA / f"{nome}.webp"
            manifesto_bytes[f"{nome}.webp"] = salvar(celula, destino, QUALIDADE_CHAO)
            nomes.append(nome)
    return nomes


def maior_desenho(celula: Image.Image) -> Image.Image:
    """Fica só com a maior mancha conectada do alfa: a grade do atlas corta pedaços do vizinho."""
    mascara = celula.getchannel("A").point(lambda v: 255 if v >= ALFA_MINIMO_LIMPEZA else 0)
    # junta folhas e galhos soltos do mesmo desenho antes de separar as manchas
    unida = mascara.filter(ImageFilter.MaxFilter(7))
    marcada = unida.copy()
    largura, altura = marcada.size
    dados = marcada.load()
    maior, area_maior, rotulo = 0, 0, 1
    for y in range(0, altura, 2):
        for x in range(0, largura, 2):
            if dados[x, y] != 255:
                continue
            ImageDraw.floodfill(marcada, (x, y), rotulo)
            area = marcada.histogram()[rotulo]
            if area > area_maior:
                maior, area_maior = rotulo, area
            rotulo += 1
            if rotulo == 255:  # nunca acontece nos atlas atuais; não arrisca confundir com o branco
                raise SystemExit("Manchas demais numa célula de margem")
    if maior == 0:
        return celula
    manter = marcada.point(lambda v: 255 if v == maior else 0)
    r, g, b, a = celula.split()
    a = ImageChops.multiply(a, manter)
    limpa = Image.merge("RGBA", (r, g, b, a))
    caixa = a.point(lambda v: 255 if v > 0 else 0).getbbox()
    return limpa.crop(caixa) if caixa is not None else limpa


def borrar(matriz: np.ndarray, raio: int) -> np.ndarray:
    """Média em caixa de lado 2*raio+1 (separável, por somas acumuladas), com a borda repetida."""
    saida = matriz
    for eixo in (0, 1):
        pad = [(0, 0)] * saida.ndim
        pad[eixo] = (raio + 1, raio)
        acumulada = np.cumsum(np.pad(saida, pad, mode="edge"), axis=eixo)
        n = saida.shape[eixo]
        frente = np.take(acumulada, range(2 * raio + 1, 2 * raio + 1 + n), axis=eixo)
        tras = np.take(acumulada, range(0, n), axis=eixo)
        saida = (frente - tras) / (2 * raio + 1)
    return saida


def sangrar_cor(celula: Image.Image) -> Image.Image:
    """Leva a cor da borda do desenho para a parte transparente (o alfa não muda).

    Sem isso o fundo branco escondido sob o alfa vaza na borda quando a textura é reduzida (mipmaps)
    e as peças distantes ganham um halo claro.
    """
    rgba = np.asarray(celula, dtype=np.float32)
    rgb, alfa = rgba[..., :3], rgba[..., 3:] / 255.0
    solido = (alfa > 0).astype(np.float32)
    soma = rgb * solido
    peso = solido.copy()
    preenchido = rgb * solido
    tem = solido[..., 0] > 0
    for raio in (2, 4, 8, 16, 32):
        borrado_rgb = borrar(soma, raio)
        borrado_peso = borrar(peso, raio)
        novo = (~tem) & (borrado_peso[..., 0] > 1e-4)
        preenchido[novo] = borrado_rgb[novo] / borrado_peso[novo]
        tem = tem | novo
    rgba[..., :3] = np.where(solido > 0, rgb, preenchido)
    return Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), "RGBA")


def converter_margens(origem: Path, manifesto_bytes: dict[str, int]) -> dict[str, dict[str, int]]:
    medidas: dict[str, dict[str, int]] = {}
    for bioma in BIOMAS:
        fonte = origem / "assets" / "watercolor" / f"banks_{bioma}.png"
        if not fonte.exists():
            raise SystemExit(f"Margens ausentes: {fonte}")
        with Image.open(fonte) as grade:
            grade = grade.convert("RGBA")
            largura, altura = grade.size
            for indice in range(12):
                col, linha = indice % 4, indice // 4
                celula = grade.crop(
                    (
                        col * largura // 4,
                        linha * altura // 3,
                        (col + 1) * largura // 4,
                        (linha + 1) * altura // 3,
                    )
                )
                alfa = celula.getchannel("A")
                caixa = alfa.point(lambda v: 255 if v >= ALFA_MINIMO_RECORTE else 0).getbbox()
                if caixa is None:
                    raise SystemExit(f"Celula {indice} de banks_{bioma}.png esta vazia")
                celula = celula.crop(caixa)
                # limpa a franja colorida: alfa baixo vira transparente
                r, g, b, a = celula.split()
                a = a.point(lambda v: 0 if v < ALFA_MINIMO_LIMPEZA else v)
                celula = maior_desenho(Image.merge("RGBA", (r, g, b, a)))
                if celula.height > ALTURA_MARGEM_MAXIMA:
                    nova = (round(celula.width * ALTURA_MARGEM_MAXIMA / celula.height), ALTURA_MARGEM_MAXIMA)
                    celula = celula.resize(nova, Image.LANCZOS)
                celula = sangrar_cor(celula)
                nome = f"margem_{bioma}_{indice:02d}"
                destino = SAIDA / f"{nome}.webp"
                manifesto_bytes[f"{nome}.webp"] = salvar(
                    celula,
                    destino,
                    QUALIDADE_MARGEM,
                    lossless=False,
                    alpha_quality=QUALIDADE_ALFA_MARGEM,
                    exact=True,  # guarda a cor sob o alfa zero (a sangria acima)
                )
                medidas[nome] = {"largura": celula.width, "altura": celula.height}
    return medidas


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    SAIDA.mkdir(parents=True, exist_ok=True)
    tamanhos: dict[str, int] = {}
    fundos = converter_fundos(origem, tamanhos)
    chao = converter_chao(origem, tamanhos)
    margens = converter_margens(origem, tamanhos)
    manifesto: dict[str, object] = {**margens, "fundos": fundos, "chao": chao}
    (SAIDA / "manifesto.json").write_text(
        json.dumps(manifesto, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    tamanhos["manifesto.json"] = (SAIDA / "manifesto.json").stat().st_size
    total = 0
    for nome in sorted(tamanhos):
        tamanho = tamanhos[nome]
        total += tamanho
        print(f"{nome}\t{tamanho / 1024:.1f} KB")
    print(f"{len(tamanhos)} arquivos, total {total / 1024:.1f} KB")


if __name__ == "__main__":
    main()
