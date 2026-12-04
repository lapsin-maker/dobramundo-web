"""Exporta as tabelas de conteúdo do Dobramundo (Python) para JSON.

Uso (com o Python do repo antigo):
    python tools/exportar_conteudo.py <caminho-do-repo-python> [saida.json]

Grava src/content/__fixtures__/conteudo-python.json, usado pelo teste de paridade
(src/content/content.test.ts). NamedTuple vira objeto com os nomes dos campos;
tupla vira lista; conjunto vira lista ordenada.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any


def converter(valor: Any) -> Any:
    """Converte valores Python em estruturas JSON, preservando os nomes dos campos."""
    if hasattr(valor, "_asdict"):  # NamedTuple
        return {nome: converter(v) for nome, v in valor._asdict().items()}
    if isinstance(valor, dict):
        return {str(k): converter(v) for k, v in valor.items()}
    if isinstance(valor, (list, tuple)):
        return [converter(v) for v in valor]
    if isinstance(valor, (set, frozenset)):
        return sorted(converter(v) for v in valor)
    if valor is None or isinstance(valor, (bool, int, float, str)):
        return valor
    raise TypeError(f"tipo não exportável: {type(valor)!r}")


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    repo = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(repo))
    destino = (
        Path(sys.argv[2])
        if len(sys.argv) > 2
        else Path(__file__).resolve().parent.parent / "src" / "content" / "__fixtures__" / "conteudo-python.json"
    )

    from dobramundo import config
    from dobramundo.content import biomes, items, pilot, planes, progress, story

    # Todas as constantes de config.py que cabem em JSON (física, câmera, ritmo, metas…).
    constantes = {}
    for nome in dir(config):
        if nome.isupper():
            try:
                constantes[nome] = converter(getattr(config, nome))
            except TypeError:
                pass

    dados: dict[str, Any] = {
        "config": constantes,
        "items": {
            "WASTE_TYPES": items.WASTE_TYPES,
            "WASTE_KEYS": items.WASTE_KEYS,
            "WASTE_BY_KEY": items.WASTE_BY_KEY,
            "POWERUP_KINDS": items.POWERUP_KINDS,
            "POWERUP_NAMES": items.POWERUP_NAMES,
            "POWERUP_COLORS": items.POWERUP_COLORS,
            "OBSTACLE_KINDS": items.OBSTACLE_KINDS,
        },
        "planes": {
            "PLANE_MODELS": planes.PLANE_MODELS,
            "PLANE_KEYS": planes.PLANE_KEYS,
            "DEFAULT_PLANE": planes.DEFAULT_PLANE,
            "PLANE_COLORS": planes.PLANE_COLORS,
            "PLANE_COLOR_KEYS": planes.PLANE_COLOR_KEYS,
            "PLANE_PATTERNS": planes.PLANE_PATTERNS,
            "PLANE_PATTERN_KEYS": planes.PLANE_PATTERN_KEYS,
            "FREE_PATTERNS": planes.FREE_PATTERNS,
            "DEFAULT_PATTERN": planes.DEFAULT_PATTERN,
            "PATTERN_PRICES": planes.PATTERN_PRICES,
            "MANEUVER_STYLES": planes.MANEUVER_STYLES,
            "POWERUP_MANEUVERS": planes.POWERUP_MANEUVERS,
            "START_MANEUVER": planes.START_MANEUVER,
            "BUILTIN_MANEUVERS": planes.builtin_maneuvers(),
            "MANEUVERS": planes.load_maneuvers(),
        },
        "progress": {
            "COST_SCALE": progress.COST_SCALE,
            "RESOURCES_PER_WASTE": progress.RESOURCES_PER_WASTE,
            "VILLAGE_UPGRADES": progress.VILLAGE_UPGRADES,
            "VILLAGE_KEYS": progress.VILLAGE_KEYS,
            "VILLAGE_BY_KEY": progress.VILLAGE_BY_KEY,
            "PLANE_PARTS": progress.PLANE_PARTS,
            "PART_KEYS": progress.PART_KEYS,
            "PART_BY_KEY": progress.PART_BY_KEY,
            "MAX_PART_LEVEL": progress.MAX_PART_LEVEL,
            "STAR_THRESHOLDS": progress.STAR_THRESHOLDS,
            "PLANE_STATS_PADRAO": progress.plane_stats({}),
        },
        "biomes": {
            "BIOMES": biomes.BIOMES,
            "BIOME_ORDER": biomes.BIOME_ORDER,
            "LOCKED_BIOMES": biomes.LOCKED_BIOMES,
            "BIOME_MAP_COLORS": biomes.BIOME_MAP_COLORS,
            "SPRITES_POR_BIOMA": {k: biomes.biome_sprite_names(b) for k, b in biomes.BIOMES.items()},
        },
        "story": {
            "PAGE_DURATIONS": story.PAGE_DURATIONS,
            "PAGE_TURN_S": story.PAGE_TURN_S,
            "LAUNCH_GLIDE_S": story.LAUNCH_GLIDE_S,
            "LAUNCH_FADE_S": story.LAUNCH_FADE_S,
            "LAUNCH_CAPTION_S": story.LAUNCH_CAPTION_S,
            "LOGO_APPEAR_S": story.LOGO_APPEAR_S,
            "LOGO_FADE_S": story.LOGO_FADE_S,
        },
        "pilot": {
            "UNSELECTED": pilot.UNSELECTED,
            "SKIN_TONES": pilot.SKIN_TONES,
            "SKIN_CHOICES": pilot.SKIN_CHOICES,
            "HAIR_STYLES": pilot.HAIR_STYLES,
            "HAIR_CHOICES": pilot.HAIR_CHOICES,
            "HAIR_COLORS": pilot.HAIR_COLORS,
            "HAIR_COLOR_CHOICES": pilot.HAIR_COLOR_CHOICES,
            "SHIRT_COLORS": pilot.SHIRT_COLORS,
            "EYE_COLORS": pilot.EYE_COLORS,
            "EYE_CHOICES": pilot.EYE_CHOICES,
            "GLASSES": pilot.GLASSES,
            "ACCESSORIES": pilot.ACCESSORIES,
            "HEARING_AID": pilot.HEARING_AID,
            "WHEELCHAIR": pilot.WHEELCHAIR,
            "WALKER": pilot.WALKER,
            "PILOT_FIELDS": pilot.PILOT_FIELDS,
            "DEFAULT_PILOT": pilot.DEFAULT_PILOT,
        },
    }
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(converter(dados), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"gravado: {destino}")


if __name__ == "__main__":
    main()
