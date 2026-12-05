"""Converte as aquarelas do voo do Dobramundo (Python) para WebP em public/art/voo/.

Uso (com Pillow):
    python -X utf8 tools/converter_voo_aquarela.py [pasta_do_projeto_python]

A pasta padrao e ../dobramundo (ao lado deste repositorio web). Gera:
- fundos: assets/watercolor_prepared/{amazonia,caatinga}_{0,1,2}.png -> fundo_{bioma}_{n}.webp
- chao: assets/watercolor/terrain_tiles_v3.png (grade 2x2) -> chao_{negro,solimoes,solo,verde}.webp
- margens: assets/watercolor/banks_{bioma}.png (grade 4x3, 12 celulas) -> margem_{bioma}_{i:02d}.webp,
  aparadas pelo canal alfa (limiar 30), com alfa zerado abaixo de 90, só a maior mancha (a grade corta
  pedaços do vizinho), altura limitada a 420 px e a cor da borda levada para a parte transparente
- obstaculos: assets/watercolor/obstacles_refined.png, 6 recortes por retangulo -> obstaculo_{low|gate|tower}_{industrial|solar}
- itens: assets/watercolor/items_refined.png (grade 4x2, 7 itens) -> item_{nome}
- avioes: atlas de voo (watercolor_prepared ou watercolor), 2x2 por atlas, so a maior mancha ->
  aviao_{chave} e aviao_{chave}_papel (mascara do papel, igual a PaintedPlanes._paper_mask)
- avioes do hangar: atlas de menu, mesmas regras -> public/art/menu/aviao_{chave} e aviao_{chave}_papel
- public/art/voo/manifesto.json com as medidas das margens, obstaculos, itens e avioes, e as listas de fundos e chao.
So le arquivos locais.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "voo"
SAIDA_MENU = RAIZ / "public" / "art" / "menu"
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
# (tipo, cenario, caixa x0, y0, x1, y1) no atlas 1536x1024, como em paper_items._obstacle_atlas_cells
CAIXAS_OBSTACULOS = (
    ("low", "industrial", (56, 297, 512, 472)),
    ("gate", "industrial", (548, 174, 1078, 270)),
    ("tower", "industrial", (1258, 23, 1412, 480)),
    ("low", "solar", (31, 655, 512, 953)),
    ("gate", "solar", (548, 646, 1145, 742)),
    ("tower", "solar", (1223, 513, 1455, 977)),
)
LADO_MAXIMO_OBSTACULO = 512
QUALIDADE_OBSTACULO = 85
QUALIDADE_ALFA_OBSTACULO = 90
NOMES_ITENS = ("papel", "plastico", "metal", "vidro", "shield", "magnet", "repair")  # indice 7 da grade fica vazio
LADO_MAXIMO_ITEM = 256
QUALIDADE_ITEM = 85
QUALIDADE_ALFA_ITEM = 90
ATLAS_AVIOES = ("planes_flight_a_clean", "planes_flight_b", "planes_flight_c")  # 4 aviões por atlas (2x2)
ATLAS_AVIOES_MENU = ("planes_menu_a", "planes_menu_b", "planes_menu_c")  # o avião visto no hangar
ALFA_MINIMO_PLANO = 20
LARGURA_MAXIMA_AVIAO = 640
QUALIDADE_AVIAO = 88
QUALIDADE_ALFA_AVIAO = 95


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


def reduzir_lado(img: Image.Image, lado_maximo: int) -> Image.Image:
    """Limita o lado maior (mantém a proporção)."""
    if max(img.size) <= lado_maximo:
        return img
    escala = lado_maximo / max(img.size)
    nova = (max(1, round(img.width * escala)), max(1, round(img.height * escala)))
    return img.resize(nova, Image.LANCZOS)


def maior_componente_8(mascara: np.ndarray) -> np.ndarray:
    """Maior mancha conectada (8 vizinhos) de uma máscara booleana, sem scipy."""
    altura, largura = mascara.shape
    frente = mascara.ravel().tolist()
    visto = bytearray(altura * largura)
    melhor: list[int] = []
    for inicio in np.flatnonzero(mascara.ravel()).tolist():
        if visto[inicio]:
            continue
        visto[inicio] = 1
        pilha = [inicio]
        componente: list[int] = []
        while pilha:
            p = pilha.pop()
            componente.append(p)
            y, x = divmod(p, largura)
            for ny in (y - 1, y, y + 1):
                if ny < 0 or ny >= altura:
                    continue
                for nx in (x - 1, x, x + 1):
                    if nx < 0 or nx >= largura:
                        continue
                    q = ny * largura + nx
                    if frente[q] and not visto[q]:
                        visto[q] = 1
                        pilha.append(q)
        if len(componente) > len(melhor):
            melhor = componente
    saida = np.zeros(altura * largura, dtype=bool)
    saida[melhor] = True
    return saida.reshape(altura, largura)


def mascara_papel(img: Image.Image) -> np.ndarray:
    """Mesma regra de PaintedPlanes._paper_mask: claro (min >= 138), pouco saturado (spread <= 90), alfa >= 20."""
    arr = np.asarray(img, dtype=np.int32)
    rgb, alfa = arr[..., :3], arr[..., 3]
    minimo = rgb.min(axis=-1)
    espalhamento = rgb.max(axis=-1) - minimo
    return (alfa >= 20) & (minimo >= 138) & (espalhamento <= 90)


def converter_obstaculos(origem: Path, manifesto_bytes: dict[str, int]) -> dict[str, dict[str, int]]:
    fonte = origem / "assets" / "watercolor" / "obstacles_refined.png"
    if not fonte.exists():
        raise SystemExit(f"Obstaculos ausentes: {fonte}")
    medidas: dict[str, dict[str, int]] = {}
    with Image.open(fonte) as atlas:
        atlas = atlas.convert("RGBA")
        for tipo, cenario, caixa in CAIXAS_OBSTACULOS:
            recorte = atlas.crop(caixa)  # a caixa inteira: o jogo estica a imagem sobre a caixa de colisão
            r, g, b, a = recorte.split()
            a = a.point(lambda v: 0 if v < ALFA_MINIMO_LIMPEZA else v)
            recorte = reduzir_lado(Image.merge("RGBA", (r, g, b, a)), LADO_MAXIMO_OBSTACULO)
            recorte = sangrar_cor(recorte)
            nome = f"obstaculo_{tipo}_{cenario}"
            destino = SAIDA / f"{nome}.webp"
            manifesto_bytes[f"{nome}.webp"] = salvar(
                recorte,
                destino,
                QUALIDADE_OBSTACULO,
                alpha_quality=QUALIDADE_ALFA_OBSTACULO,
                exact=True,
            )
            medidas[nome] = {"largura": recorte.width, "altura": recorte.height}
    return medidas


def converter_itens(origem: Path, manifesto_bytes: dict[str, int]) -> dict[str, dict[str, int]]:
    fonte = origem / "assets" / "watercolor" / "items_refined.png"
    if not fonte.exists():
        raise SystemExit(f"Itens ausentes: {fonte}")
    medidas: dict[str, dict[str, int]] = {}
    with Image.open(fonte) as grade:
        grade = grade.convert("RGBA")
        largura, altura = grade.size
        for indice, nome_item in enumerate(NOMES_ITENS):
            col, linha = indice % 4, indice // 4
            celula = grade.crop(
                (
                    col * largura // 4,
                    linha * altura // 2,
                    (col + 1) * largura // 4,
                    (linha + 1) * altura // 2,
                )
            )
            r, g, b, a = celula.split()
            a = a.point(lambda v: 0 if v < ALFA_MINIMO_LIMPEZA else v)
            celula = maior_desenho(Image.merge("RGBA", (r, g, b, a)))
            caixa = celula.getchannel("A").getbbox()
            if caixa is not None:
                celula = celula.crop(caixa)
            celula = reduzir_lado(celula, LADO_MAXIMO_ITEM)
            celula = sangrar_cor(celula)
            nome = f"item_{nome_item}"
            destino = SAIDA / f"{nome}.webp"
            manifesto_bytes[f"{nome}.webp"] = salvar(
                celula,
                destino,
                QUALIDADE_ITEM,
                alpha_quality=QUALIDADE_ALFA_ITEM,
                exact=True,
            )
            medidas[nome] = {"largura": celula.width, "altura": celula.height}
    return medidas


def chaves_avioes(origem: Path) -> list[str]:
    """Lê PLANE_MODELS de dobramundo/content/planes.py (a ordem define o atlas de cada avião)."""
    texto = (origem / "dobramundo" / "content" / "planes.py").read_text(encoding="utf-8")
    bloco = texto.split("PLANE_MODELS: List")[1].split("\n]")[0]
    return re.findall(r'\("(\w+)",', bloco)


def achar_atlas(origem: Path, nome: str) -> Path:
    """Procura primeiro em watercolor_prepared, depois em watercolor (mesma ordem do jogo)."""
    for pasta in ("watercolor_prepared", "watercolor"):
        fonte = origem / "assets" / pasta / f"{nome}.png"
        if fonte.exists():
            return fonte
    raise SystemExit(f"Atlas de avioes ausente: {nome}")


def converter_avioes(
    origem: Path,
    manifesto_bytes: dict[str, int],
    atlas_nomes: tuple[str, ...] = ATLAS_AVIOES,
    saida: Path = SAIDA,
) -> dict[str, dict[str, int]]:
    chaves = chaves_avioes(origem)
    if len(chaves) != 11:
        raise SystemExit(f"PLANE_MODELS com {len(chaves)} chaves em vez de 11")
    medidas: dict[str, dict[str, int]] = {}
    prefixo = "" if saida == SAIDA else f"{saida.name}/"
    atlas_lidos: dict[str, Image.Image] = {}
    for indice, chave in enumerate(chaves):
        grupo, posicao = divmod(indice, 4)
        nome_atlas = atlas_nomes[grupo]
        if nome_atlas not in atlas_lidos:
            with Image.open(achar_atlas(origem, nome_atlas)) as atlas:
                atlas_lidos[nome_atlas] = atlas.convert("RGBA")
        atlas = atlas_lidos[nome_atlas]
        cel_w, cel_h = atlas.width // 2, atlas.height // 2
        col, linha = posicao % 2, posicao // 2
        celula = atlas.crop((col * cel_w, linha * cel_h, (col + 1) * cel_w, (linha + 1) * cel_h))
        arr = np.asarray(celula).copy()
        mascara = maior_componente_8(arr[..., 3] >= ALFA_MINIMO_PLANO)
        if not mascara.any():
            raise SystemExit(f"Aviao {chave} sem pixels no atlas {nome_atlas}")
        ys, xs = np.nonzero(mascara)
        caixa = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        arr[..., 3] = np.where(mascara, arr[..., 3], 0)
        img = Image.fromarray(arr).crop(caixa)
        if img.width > LARGURA_MAXIMA_AVIAO:
            nova = (LARGURA_MAXIMA_AVIAO, max(1, round(img.height * LARGURA_MAXIMA_AVIAO / img.width)))
            img = img.resize(nova, Image.LANCZOS)
        img = sangrar_cor(img)
        nome = f"aviao_{chave}"
        manifesto_bytes[f"{prefixo}{nome}.webp"] = salvar(
            img,
            saida / f"{nome}.webp",
            QUALIDADE_AVIAO,
            alpha_quality=QUALIDADE_ALFA_AVIAO,
            exact=True,
        )
        papel = mascara_papel(img)
        mascara_img = np.zeros((img.height, img.width, 4), dtype=np.uint8)
        mascara_img[..., :3] = 255
        mascara_img[..., 3] = np.where(papel, 255, 0)
        nome_papel = f"{nome}_papel"
        manifesto_bytes[f"{prefixo}{nome_papel}.webp"] = salvar(
            Image.fromarray(mascara_img),
            saida / f"{nome_papel}.webp",
            100,
            lossless=True,
            exact=True,
        )
        medidas[chave] = {"largura": img.width, "altura": img.height}
    return medidas


def main() -> None:
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else ORIGEM_PADRAO
    SAIDA.mkdir(parents=True, exist_ok=True)
    tamanhos: dict[str, int] = {}
    fundos = converter_fundos(origem, tamanhos)
    chao = converter_chao(origem, tamanhos)
    margens = converter_margens(origem, tamanhos)
    obstaculos = converter_obstaculos(origem, tamanhos)
    itens = converter_itens(origem, tamanhos)
    avioes = converter_avioes(origem, tamanhos)
    SAIDA_MENU.mkdir(parents=True, exist_ok=True)
    avioes_menu = converter_avioes(origem, tamanhos, ATLAS_AVIOES_MENU, SAIDA_MENU)
    manifesto: dict[str, object] = {
        **margens,
        "fundos": fundos,
        "chao": chao,
        "obstaculos": obstaculos,
        "itens": itens,
        "avioes": avioes,
        "avioes_menu": avioes_menu,
    }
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
