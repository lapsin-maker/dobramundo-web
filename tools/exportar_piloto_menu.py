"""Exporta o piloto da visao de menu (frente, poses front_standing e front_seated) em camadas para o web.

Uso (com o venv do jogo Python, que tem pygame; Pillow e numpy vem do ambiente):
    C:\\Users\\jvito\\Documents\\ExerGame_JAM_2026\\dobramundo\\.venv\\Scripts\\python.exe -X utf8 tools/exportar_piloto_menu.py [pasta_do_projeto_python]

A pasta padrao e ../dobramundo (ao lado deste repositorio web). Reaproveita helpers de
tools/exportar_piloto_voo.py. Gera em public/art/menu/piloto/, para cada pose:
- base RGBA (lossy 90) e mascaras de pele (R) e roupa (G), lossless;
- cabelo tras e frente por estilo, em cinza (tingido no runtime pela cor do cabelo);
- olhos por cor (um arquivo por valor, cor fixa), oculos por estilo, aparelho auditivo e
  acessorios que mudam o desenho do menu (lenco e abafador nao sao desenhados);
- cadeira (front_seated) e andador (front_standing) como camadas do canvas com padding.
E piloto_menu.json com tamanhos, chaves de cor, ordem de blit, deslocamentos e fallbacks.

Nao altera nenhum arquivo do repositorio Python.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Dict, Optional, Tuple

os.environ["SDL_VIDEODRIVER"] = "dummy"

import numpy as np
import pygame
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from exportar_piloto_voo import (  # noqa: E402  (reaproveita helpers do voo)
    carregar_motor,
    mascaras_pele_roupa,
    padding_mobilidade,
    para_pil,
    reduzir_para_base,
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
OLHOS_FALLBACK = (78, 64, 52)


def camada_diferenca(pintado, tamanho, pose: str, look_sem: dict, look_com: dict) -> Dict[str, Optional[Image.Image]]:
    """Pixels que a peca acrescenta ao desenho sem a peca (visao menu, padding 0)."""
    seated = pose.endswith("seated")
    sem = pintado._painted_overlays(tamanho, pose, look_sem, PELE_SEM_ESCOLHA, seated, "menu", 0, None, None, None)
    com = pintado._painted_overlays(tamanho, pose, look_com, PELE_SEM_ESCOLHA, seated, "menu", 0, None, None, None)
    saida: Dict[str, Optional[Image.Image]] = {}
    for lado, antes, depois in zip(("tras", "frente"), sem, com):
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


def camadas_cabelo(pintado, sprites: dict, pose: str, estilo: str, tamanho, conteudo):
    """Cabelo tras e frente da pose, em cinza e no tamanho da base (sem padding)."""
    look = dict(conteudo.DEFAULT_PILOT)
    look["cabelo"] = estilo
    original = pintado._tint_hair
    pintado._tint_hair = lambda fonte, cor: pygame.transform.grayscale(fonte)
    try:
        tras3, frente3 = pintado._hair_layers(sprites, pose, look, tamanho, 0)
    finally:
        pintado._tint_hair = original
    tras = reduzir_para_base(tras3, tamanho) if tras3 is not None else None
    frente = reduzir_para_base(frente3, tamanho) if frente3 is not None else None
    return tras, frente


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

    base_look = dict(conteudo.DEFAULT_PILOT)
    base_look.update(cabelo="sem_escolha", olhos="sem_escolha", oculos="nenhum", aparelho="nao", acessorio="nenhum")

    poses_manifesto: Dict[str, dict] = {}
    for pose in POSES:
        fonte = motor.sprites[pose]
        tamanho = fonte.get_size()
        largura, altura = tamanho
        pref = f"piloto_{pose}"
        entrada: Dict[str, object] = {"largura": largura, "altura": altura}

        nome = f"{pref}_base.webp"
        arquivos[nome] = salvar_webp(para_pil(fonte), SAIDA / nome)
        entrada["base"] = nome
        nome = f"{pref}_mascaras.webp"
        mascaras = sem_jeans(mascaras_pele_roupa(motor.palette[pose][2], motor.palette[pose][3]), para_pil(fonte))
        arquivos[nome] = salvar_webp(mascaras, SAIDA / nome, lossless=True)
        entrada["mascaras"] = nome

        cabelos: Dict[str, dict] = {}
        for estilo in pintado.HAIR_ORDER:
            tras, frente = camadas_cabelo(pintado, motor.hair_sprites, pose, estilo, tamanho, conteudo)
            ent: Dict[str, Optional[str]] = {"tras": None, "frente": None}
            for lado, cam in (("tras", tras), ("frente", frente)):
                if cam is None:
                    continue
                nome = f"{pref}_cabelo_{estilo}_{lado}.webp"
                arquivos[nome] = salvar_webp(para_pil(cam), SAIDA / nome)
                ent[lado] = nome
            cabelos[estilo] = ent
        entrada["cabelo"] = cabelos

        def exportar_grupo(campo: str, opcoes, chave_look: str, rotulo: str) -> Tuple[Dict[str, dict], list]:
            grupo: Dict[str, dict] = {}
            sem_efeito: list = []
            for o in opcoes:
                look = dict(base_look)
                look[chave_look] = o.key
                dif = camada_diferenca(pintado, tamanho, pose, base_look, look)
                ent: Dict[str, Optional[str]] = {"tras": None, "frente": None}
                for lado, cam in dif.items():
                    if cam is None:
                        continue
                    nome = f"{pref}_{rotulo}_{o.key}_{lado}.webp"
                    arquivos[nome] = salvar_webp(cam, SAIDA / nome, lossless=True)
                    ent[lado] = nome
                if ent["tras"] is None and ent["frente"] is None:
                    sem_efeito.append(o.key)
                else:
                    grupo[o.key] = ent
            return grupo, sem_efeito

        entrada["olhos"], _ = exportar_grupo("olhos", [o for o in conteudo.EYE_COLORS], "olhos", "olhos")
        entrada["oculos"], _ = exportar_grupo("oculos", [o for o in conteudo.GLASSES if o.key != "nenhum"], "oculos", "oculos")
        entrada["aparelho"], _ = exportar_grupo("aparelho", [o for o in conteudo.HEARING_AID if o.key == "sim"], "aparelho", "aparelho")
        acess, sem = exportar_grupo("acessorio", [o for o in conteudo.ACCESSORIES if o.key != "nenhum"], "acessorio", "acessorio")
        entrada["acessorios"] = acess
        entrada["pecas_sem_efeito_no_menu"] = sem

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
        poses_manifesto[pose] = entrada

    manifesto = {
        "visao": "menu",
        "poses": poses_manifesto,
        "ordem_blit": [
            "1. tras: cabelo_tras e depois mobilidade (ordem atras), no canvas com padding",
            "2. base recolorida (pele e roupa pelas mascaras) em x = deslocamento_x",
            "3. frente, nesta ordem, todos em x = deslocamento_x: cabelo_frente, olhos, oculos, aparelho, acessorios",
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
            "olhos_sem_escolha": "sem camada de olhos (o desenho usa papel)",
            "cabelo_sem_escolha": "sem camadas de cabelo",
        },
        "dependencias": {
            "pele": "so a recoloracao da base, pelas mascaras R",
            "roupa": "so a recoloracao da base, pelas mascaras G",
            "cor_cabelo": "tingimento dos arquivos de cabelo (tras e frente), cinza * round(c*255/max(c))/255",
            "olhos": "cor fixa por valor (um arquivo por olhos); nao depende de pele nem de cabelo",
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
