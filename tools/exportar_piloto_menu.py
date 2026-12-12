"""Exporta o piloto da visao de menu (frente, poses front_standing e front_seated) em camadas para o web.

Uso (com o venv do jogo Python, que tem pygame; Pillow e numpy vem do ambiente):
    C:\\Users\\jvito\\Documents\\ExerGame_JAM_2026\\dobramundo\\.venv\\Scripts\\python.exe -X utf8 tools/exportar_piloto_menu.py [pasta_do_projeto_python]

A pasta padrao e ../dobramundo (ao lado deste repositorio web). Reaproveita helpers de
tools/exportar_piloto_voo.py. Gera em public/art/menu/piloto/, para cada pose:
- base RGBA (lossy 90) e mascaras de pele (R) e roupa (G), lossless;
- cabelo atrás e à frente por estilo, em cinza (tingido no jogo);
- íris por cor, óculos por estilo, aparelho auditivo e acessórios, inclusive lenço e abafador;
- cadeira (front_seated) e andador (front_standing) como camadas do canvas com padding.
O cabelo e os detalhes têm 64 px de margem de cada lado e 112 px acima da base.
O piloto_menu.json registra tamanhos, chaves de cor, ordem de desenho e deslocamentos.

Nao altera nenhum arquivo do repositorio Python.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Dict

os.environ["SDL_VIDEODRIVER"] = "dummy"

import numpy as np
import pygame
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cabelos_piloto
import detalhes_piloto
from exportar_piloto_voo import (  # noqa: E402  (reaproveita helpers do voo)
    carregar_motor,
    mascaras_pele_roupa,
    padding_mobilidade,
    para_pil,
    reduzir_para_base,
    registrar_camadas,
    salvar_webp,
    tabela_cores,
)

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "public" / "art" / "menu" / "piloto"
ORIGEM_PADRAO = RAIZ.parent / "dobramundo"
POSES = ("front_standing", "front_seated")
MOBILIDADE_DA_POSE = {"front_standing": "andador", "front_seated": "cadeira"}
PELE_SEM_ESCOLHA = (243, 230, 210)
ROUPA_FALLBACK = (239, 226, 194)
COR_CABELO_FALLBACK = (105, 76, 58)


def camada_mobilidade(pintado, sprites: dict, pose: str, tipo: str, tamanho, conteudo):
    look = dict(conteudo.DEFAULT_PILOT)
    look[tipo] = "sim"
    padding = padding_mobilidade(tamanho[0], tipo)
    arte = pintado._mobility_layer(sprites, pose, look, tamanho, padding)
    if arte is None:
        raise SystemExit(f"Arte de {tipo} ausente para {pose}")
    return reduzir_para_base(arte, (tamanho[0] + 2 * padding, tamanho[1])), padding


def sem_jeans(mascaras: Image.Image, base: Image.Image) -> Image.Image:
    """Tira da máscara da roupa o alto da calça jeans.

    A faixa da roupa no Python (22% a 66% da altura) pega o começo da calça, que na vista do menu
    aparece manchada com a cor da camisa. Fica de fora o que é azul-escuro de jeans.
    """
    m = np.asarray(mascaras.convert("RGB")).copy()
    b = np.asarray(base.convert("RGBA")).astype(int)
    lum = 0.299 * b[..., 0] + 0.587 * b[..., 1] + 0.114 * b[..., 2]
    jeans = (b[..., 0] < 85) & (b[..., 1] < 90) & (lum < 95)
    camisa = (m[..., 1] > 127) & ~jeans
    # pintinhas soltas da máscara (sobre a calça e as mãos) saem; fica o corpo da camisa
    mascara = pygame.mask.Mask((camisa.shape[1], camisa.shape[0]))
    for y, x in zip(*np.nonzero(camisa)):
        mascara.set_at((int(x), int(y)), 1)
    limpa = np.zeros_like(camisa)
    for parte in mascara.connected_components(minimum=200):
        bits = np.array(pygame.surfarray.array_alpha(parte.to_surface(setcolor=(255, 255, 255, 255), unsetcolor=(0, 0, 0, 0)))).T
        limpa |= bits > 0
    m[..., 1] = np.where(limpa, m[..., 1], 0)
    return Image.fromarray(m)


def main() -> None:
    origem = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ORIGEM_PADRAO.resolve()
    pintado, Assets, conteudo = carregar_motor(origem)
    pygame.display.set_mode((1, 1))
    motor = pintado.PaintedPilot(Assets())
    SAIDA.mkdir(parents=True, exist_ok=True)
    arquivos: Dict[str, int] = {}

    poses_manifesto: Dict[str, dict] = {}
    for pose in POSES:
        base = para_pil(motor.sprites[pose])
        nome_base = f"piloto_{pose}_base.webp"
        nome_mascaras = f"piloto_{pose}_mascaras.webp"
        mascaras = sem_jeans(mascaras_pele_roupa(motor.palette[pose][2], motor.palette[pose][3]), base)
        arquivos[nome_base] = salvar_webp(base, SAIDA / nome_base)
        arquivos[nome_mascaras] = salvar_webp(mascaras, SAIDA / nome_mascaras, lossless=True)
        poses_manifesto[pose] = {
            "largura": base.width, "altura": base.height, "base": nome_base, "mascaras": nome_mascaras
        }

    cabelos_piloto.gerar(origem / "assets" / "watercolor", menu=SAIDA, voo=None)
    detalhes_piloto.gerar(SAIDA)
    for pose, entrada in poses_manifesto.items():
        pref = f"piloto_{pose}"
        entrada["cabelo"] = registrar_camadas(SAIDA, arquivos, f"{pref}_cabelo", pintado.HAIR_ORDER, com_tras=("longo",))
        entrada["olhos"] = registrar_camadas(SAIDA, arquivos, f"{pref}_olhos", (o.key for o in conteudo.EYE_COLORS))
        entrada["oculos"] = registrar_camadas(
            SAIDA, arquivos, f"{pref}_oculos", (o.key for o in conteudo.GLASSES if o.key != "nenhum")
        )
        entrada["aparelho"] = registrar_camadas(
            SAIDA, arquivos, f"{pref}_aparelho", (o.key for o in conteudo.HEARING_AID if o.key == "sim")
        )
        entrada["acessorios"] = registrar_camadas(
            SAIDA, arquivos, f"{pref}_acessorio", (o.key for o in conteudo.ACCESSORIES if o.key != "nenhum")
        )
        entrada["pecas_sem_efeito_no_menu"] = []

        tamanho = motor.sprites[pose].get_size()
        largura, altura = tamanho
        tipo = MOBILIDADE_DA_POSE[pose]
        cam, padding = camada_mobilidade(pintado, motor.mobility_sprites, pose, tipo, tamanho, conteudo)
        nome = f"{pref}_{tipo}.webp"
        arquivos[nome] = salvar_webp(para_pil(cam), SAIDA / nome)
        entrada["mobilidade"] = {
            tipo: {"padding": padding, "camada": nome, "ordem": "atras", "largura": largura + 2 * padding, "altura": altura}
        }
        entrada["deslocamento_x"] = {"sem_mobilidade": 0, tipo: padding}
        entrada["skin_key"] = list(motor.skin_key)
        entrada["shirt_key"] = list(motor.shirt_key)

    manifesto = {
        "visao": "menu",
        "poses": poses_manifesto,
        "ordem_blit": [
            "1. Atrás da base: cabelo_tras e depois mobilidade.",
            "2. Base recolorida pelas máscaras de pele e roupa, com deslocamento_x em relação à mobilidade.",
            "3. À frente da base: cabelo_frente, olhos, óculos, aparelho e acessórios, nessa ordem.",
            "O cabelo e os detalhes têm 64 px de margem de cada lado e 112 px acima da base.",
        ],
        "campos_por_pose": {
            "cadeira": ["front_seated"],
            "andador": ["front_standing"],
            "olhos, oculos, aparelho, acessorios, cabelo": ["front_standing", "front_seated"],
        },
        "cores": {
            "pele": tabela_cores(conteudo.SKIN_CHOICES),
            "roupa": tabela_cores(conteudo.SHIRT_COLORS),
            "cor_cabelo": tabela_cores(conteudo.HAIR_COLORS),
            "olhos": tabela_cores(conteudo.EYE_COLORS),
        },
        "fallbacks": {
            "pele_sem_escolha": list(PELE_SEM_ESCOLHA),
            "roupa_desconhecida": list(ROUPA_FALLBACK),
            "cor_cabelo_sem_escolha": list(COR_CABELO_FALLBACK),
            "olhos_sem_escolha": "olhos originais da base, sem camada de íris",
            "cabelo_sem_escolha": "sem camadas de cabelo",
        },
        "dependencias": {
            "pele": "so a recoloracao da base, pelas mascaras R",
            "roupa": "so a recoloracao da base, pelas mascaras G",
            "cor_cabelo": "tingimento dos arquivos de cabelo (tras e frente), cinza * round(c*255/max(c))/255",
            "olhos": "uma camada de íris por cor e pose, independente da pele e do cabelo",
            "oculos": "cor fixa por estilo",
            "aparelho_e_acessorios": "cor fixa; posicao depende so da pose",
        },
        "recoloracao": {
            "luminancia": "round(0.299*r + 0.587*g + 0.114*b) sobre a base; difere do pygame grayscale em no maximo 1 nivel",
            "chaves": "skin_key e shirt_key da pose",
        },
        "pele_e_roupa": "mesma conta da visao flight (tingir_luminancia), com as mascaras da pose",
        "arquivos": sorted(arquivos),
    }
    caminho = SAIDA / "piloto_menu.json"
    with open(caminho, "w", encoding="utf-8", newline="\n") as arq:
        json.dump(manifesto, arq, ensure_ascii=False, indent=2)
        arq.write("\n")

    total = sum(arquivos.values()) + caminho.stat().st_size
    for nome in sorted(arquivos):
        print(f"  {nome}: {arquivos[nome]} bytes")
    print(f"  piloto_menu.json: {caminho.stat().st_size} bytes")
    print(f"Total: {len(arquivos) + 1} arquivos, {total} bytes ({total / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()
