"""Exporta as camadas do piloto pintado em voo (pose back_seated) para recolorir no web.

Uso (com o venv do jogo Python, que tem pygame; Pillow e numpy vem do ambiente):
    C:\\Users\\jvito\\Documents\\ExerGame_JAM_2026\\dobramundo\\.venv\\Scripts\\python.exe -X utf8 tools/exportar_piloto_voo.py [pasta_do_projeto_python]

A pasta padrao e ../dobramundo (ao lado deste repositorio web). Gera em public/art/voo/piloto/:
- piloto_base.webp: base pintada RGBA da pose back_seated, sem recolorir.
- piloto_mascaras.webp: lossless; R = 255 onde e pele, G = 255 onde e roupa, B = 0, A = 255.
- piloto_cabelo_{estilo}_frente.webp: cabelo de costas em cinza, tingido no jogo.
  A camada tem 64 px de margem de cada lado e 112 px acima da base.
- piloto_aparelho_{tras|frente}.webp e piloto_acessorio_{chave}_{tras|frente}.webp, somente
  quando a peca muda o desenho do voo. No voo, os acessorios nao aparecem (so o aparelho).
- piloto.json: medidas, cores de referencia, corte do voo, tabelas de cores e fallbacks.

Nao altera nenhum arquivo do repositorio Python.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Dict, Iterable, Optional, Tuple

os.environ["SDL_VIDEODRIVER"] = "dummy"

import numpy as np
import pygame
from PIL import Image

import cabelos_piloto

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "voo" / "piloto"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo"
POSE = "back_seated"
VISAO = "flight"
CORTE_VOO = 0.66
QUALIDADE = 90
PELE_SEM_ESCOLHA = (243, 230, 210)
ROUPA_FALLBACK = (239, 226, 194)
COR_CABELO_FALLBACK = (105, 76, 58)


def carregar_motor(origem: Path):
    """Importa os modulos do projeto Python a partir da pasta informada."""
    if not (origem / "dobramundo").is_dir():
        raise SystemExit(f"Projeto Python nao encontrado: {origem}")
    sys.path.insert(0, str(origem))
    from dobramundo.content import pilot as conteudo
    from dobramundo.engine import painted_pilot as pintado
    from dobramundo.engine.assets import Assets

    return pintado, Assets, conteudo


def para_pil(superficie: pygame.Surface) -> Image.Image:
    return Image.frombytes("RGBA", superficie.get_size(), pygame.image.tobytes(superficie, "RGBA"))


def salvar_webp(imagem: Image.Image, destino: Path, lossless: bool = False) -> int:
    imagem.save(destino, "WEBP", quality=QUALIDADE, lossless=lossless, exact=True, method=6)
    return destino.stat().st_size


def reduzir_para_base(camada: pygame.Surface, tamanho: Tuple[int, int]) -> pygame.Surface:
    """Mesmo caminho de compose(): a camada 3x e levada para o tamanho da base."""
    tela = pygame.Surface(camada.get_size(), pygame.SRCALPHA)
    tela.blit(camada, (0, 0))
    return pygame.transform.smoothscale(tela, tamanho)


def mascaras_pele_roupa(pele: pygame.Surface, roupa: pygame.Surface) -> Image.Image:
    """R = pele, G = roupa, usando o canal alfa das mascaras do _palette_layers."""
    alfa_pele = np.array(para_pil(pele))[:, :, 3]
    alfa_roupa = np.array(para_pil(roupa))[:, :, 3]
    arranjo = np.zeros((alfa_pele.shape[0], alfa_pele.shape[1], 4), dtype=np.uint8)
    arranjo[:, :, 0] = alfa_pele
    arranjo[:, :, 1] = alfa_roupa
    arranjo[:, :, 3] = 255
    return Image.fromarray(arranjo, "RGBA")


def registrar_camadas(
    pasta: Path, arquivos: Dict[str, int], prefixo: str, chaves: Iterable[str], *, com_tras: tuple[str, ...] = ()
) -> Dict[str, Dict[str, Optional[str]]]:
    """Registra apenas as peças da exportação atual, sem varrer arquivos antigos da pasta."""
    grupo = {}
    for chave in chaves:
        frente = f"{prefixo}_{chave}_frente.webp"
        tras = f"{prefixo}_{chave}_tras.webp" if chave in com_tras else None
        arquivos[frente] = (pasta / frente).stat().st_size
        if tras is not None:
            arquivos[tras] = (pasta / tras).stat().st_size
        grupo[chave] = {"tras": tras, "frente": frente}
    return grupo


def camada_diferenca(pintado, tamanho, look_sem: dict, look_com: dict) -> Dict[str, Optional[Image.Image]]:
    """Pixels que mudam quando a peca e acrescentada: alfa vem da renderizacao com a peca."""
    sem_tras, sem_frente = pintado._painted_overlays(
        tamanho, POSE, look_sem, PELE_SEM_ESCOLHA, True, VISAO, 0, None, None, None
    )
    com_tras, com_frente = pintado._painted_overlays(
        tamanho, POSE, look_com, PELE_SEM_ESCOLHA, True, VISAO, 0, None, None, None
    )
    saida: Dict[str, Optional[Image.Image]] = {}
    for lado, antes, depois in (("tras", sem_tras, com_tras), ("frente", sem_frente, com_frente)):
        a = np.array(para_pil(antes))
        b = np.array(para_pil(depois))
        mudou = np.any(a != b, axis=2)
        if not mudou.any():
            saida[lado] = None
            continue
        recorte = b.copy()
        recorte[~mudou] = 0
        saida[lado] = Image.fromarray(recorte, "RGBA")
    return saida


def padding_mobilidade(largura: int, tipo: str) -> int:
    """Mesma conta de PaintedPilot.compose: cadeira 0.24, andador 0.30 da largura da base."""
    return round(largura * (0.24 if tipo == "cadeira" else 0.30))


def camada_mobilidade(pintado, sprites: dict, tipo: str, tamanho, conteudo):
    """Cadeira ou andador do voo, no canvas com padding, como _mobility_layer desenha."""
    look = dict(conteudo.DEFAULT_PILOT)
    look[tipo] = "sim"
    padding = padding_mobilidade(tamanho[0], tipo)
    arte = pintado._mobility_layer(sprites, POSE, look, tamanho, padding)
    if arte is None:
        raise SystemExit(f"Arte de {tipo} ausente no atlas de mobilidade")
    return reduzir_para_base(arte, (tamanho[0] + 2 * padding, tamanho[1])), padding


def tabela_cores(opcoes) -> Dict[str, Optional[list]]:
    return {o.key: (list(o.color) if o.color is not None else None) for o in opcoes}


def main() -> None:
    origem = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ORIGEM_PADRAO.resolve()
    pintado, Assets, conteudo = carregar_motor(origem)
    pygame.display.set_mode((1, 1))

    motor = pintado.PaintedPilot(Assets())
    fonte = motor.sprites[POSE]
    largura, altura = fonte.get_size()
    tamanho = (largura, altura)
    pele_mask, roupa_mask = motor.palette[POSE][2], motor.palette[POSE][3]
    SAIDA.mkdir(parents=True, exist_ok=True)
    arquivos: Dict[str, int] = {}

    arquivos["piloto_base.webp"] = salvar_webp(para_pil(fonte), SAIDA / "piloto_base.webp")
    arquivos["piloto_mascaras.webp"] = salvar_webp(
        mascaras_pele_roupa(pele_mask, roupa_mask), SAIDA / "piloto_mascaras.webp", lossless=True
    )

    cabelos_piloto.gerar(origem / "assets" / "watercolor", menu=None, voo=SAIDA)
    cabelos = registrar_camadas(SAIDA, arquivos, "piloto_cabelo", pintado.HAIR_ORDER)

    look_base = dict(conteudo.DEFAULT_PILOT)
    look_base["cabelo"] = "sem_escolha"
    look_base["acessorio"] = "nenhum"
    acessorios: Dict[str, Dict[str, Optional[str]]] = {}
    sem_efeito_em_voo = []
    pecas = [("aparelho", o.key) for o in conteudo.HEARING_AID if o.key != "nao"]
    pecas += [("acessorio", o.key) for o in conteudo.ACCESSORIES if o.key != "nenhum"]
    for campo, chave in pecas:
        com = dict(look_base)
        com[campo] = chave
        camadas = camada_diferenca(pintado, tamanho, look_base, com)
        nome_peca = "aparelho" if campo == "aparelho" else f"acessorio_{chave}"
        entrada = {"tras": None, "frente": None}
        for lado, camada in camadas.items():
            if camada is None:
                continue
            nome = f"piloto_{nome_peca}_{lado}.webp"
            arquivos[nome] = salvar_webp(camada, SAIDA / nome)
            entrada[lado] = nome
        if entrada["tras"] is None and entrada["frente"] is None:
            sem_efeito_em_voo.append(nome_peca)
        else:
            acessorios[nome_peca] = entrada

    mobilidade: Dict[str, dict] = {}
    for tipo in ("cadeira", "andador"):
        camada, padding = camada_mobilidade(pintado, motor.mobility_sprites, tipo, tamanho, conteudo)
        nome = f"piloto_{tipo}.webp"
        arquivos[nome] = salvar_webp(para_pil(camada), SAIDA / nome)
        mobilidade[tipo] = {
            "padding": padding,
            "camada": nome,
            "ordem": "atras",
            "largura": largura + 2 * padding,
            "altura": altura,
        }

    manifesto = {
        "pose": POSE,
        "visao": VISAO,
        "padding": 0,
        "largura": largura,
        "altura": altura,
        "skin_key": list(motor.skin_key),
        "shirt_key": list(motor.shirt_key),
        "corte_voo": CORTE_VOO,
        "altura_corte": round(altura * CORTE_VOO),
        "arquivos": sorted(arquivos),
        "cabelo": cabelos,
        "pecas_separadas": acessorios,
        "pecas_sem_efeito_em_voo": sem_efeito_em_voo,
        "mobilidade": mobilidade,
        "posicao_com_padding": {
            "base": "x = padding (a base recolorida de 210 px entra no canvas largura + 2*padding)",
            "cabelo_e_aparelho": "gerados pelo compose com o mesmo padding; sao a camada de 210 px deslocada em x = padding (conferido na validacao)",
            "mobilidade": "camada ja no canvas largura + 2*padding; vai atras da base (ordem atras)",
            "padding_fora_de_mobilidade": 0,
        },
        "recoloracao": {
            "luminancia": "round(0.299*r + 0.587*g + 0.114*b) sobre a base; difere do pygame.transform.grayscale em no maximo 1 nivel",
            "pele": "canal pele = luminancia tingida por skin_key -> escolha de pele, multiplicada pela mascara R",
            "roupa": "canal roupa = luminancia tingida por shirt_key -> escolha de roupa, multiplicada pela mascara G",
            "composicao": "base recolorida, depois camada de cabelo de tras (vazia no voo), depois camada de frente, depois pecas",
        },
        "tingimento_cabelo": "canal_saida = cinza * round(c * 255 / max(c)) / 255, por canal; alfa inalterado",
        "fallbacks": {
            "pele_sem_escolha": list(PELE_SEM_ESCOLHA),
            "roupa_sem_escolha_ou_desconhecida": list(ROUPA_FALLBACK),
            "cor_cabelo_sem_escolha": list(COR_CABELO_FALLBACK),
            "cabelo_sem_escolha": "nenhuma camada de cabelo (arquivos nao existem)",
            "cor_cabelo_ao_mapear_hair_sem_camada": "cabelo sem camada cai no desenho procedural, nao exportado",
        },
        "tabelas": {
            "pele": tabela_cores(conteudo.SKIN_CHOICES),
            "roupa": tabela_cores(conteudo.SHIRT_COLORS),
            "cor_cabelo": tabela_cores(conteudo.HAIR_COLORS),
        },
    }
    caminho_manifesto = SAIDA / "piloto.json"
    with open(caminho_manifesto, "w", encoding="utf-8", newline="\n") as arq:
        json.dump(manifesto, arq, ensure_ascii=False, indent=2)
        arq.write("\n")

    print(f"Base {largura}x{altura}, pasta {SAIDA}")
    for nome in sorted(arquivos):
        print(f"  {nome}: {arquivos[nome]} bytes")
    print(f"  piloto.json: {caminho_manifesto.stat().st_size} bytes")
    print(f"Pecas sem efeito no voo: {sem_efeito_em_voo}")


if __name__ == "__main__":
    main()
