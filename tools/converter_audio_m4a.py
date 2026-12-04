"""Gera cópias em M4A (AAC) dos áudios OGG de public/audio/, para navegadores que não tocam Ogg Vorbis
(Safari antigo no iPhone, iPad e Mac).

Uso (precisa do ffmpeg no PATH, ou o caminho dele em FFMPEG):
    python -X utf8 tools/converter_audio_m4a.py

O jogo pede o OGG sempre que o navegador toca; o M4A é só a reserva (src/audio/audio.ts). Músicas a
48 kb/s e efeitos a 40 kb/s (os originais são mono a 22 kHz), com os mesmos canais do original.
Só lê e grava arquivos locais.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
PASTA = RAIZ / "public" / "audio"


def ffmpeg() -> str:
    caminho = os.environ.get("FFMPEG") or shutil.which("ffmpeg")
    if not caminho:
        raise SystemExit("ffmpeg não encontrado: instale-o ou indique o caminho em FFMPEG")
    return caminho


def converter() -> int:
    exe = ffmpeg()
    fontes = sorted(PASTA.glob("*.ogg"))
    if not fontes:
        raise SystemExit(f"Nenhum .ogg em {PASTA}")
    total = 0
    for fonte in fontes:
        destino = fonte.with_suffix(".m4a")
        taxa = "48k" if fonte.stem.startswith("musica_") else "40k"
        subprocess.run(
            [
                *(exe, "-v", "error", "-y", "-i", str(fonte), "-map_metadata", "-1"),
                *("-c:a", "aac", "-b:a", taxa, "-movflags", "+faststart", str(destino)),
            ],
            check=True,
        )
        total += destino.stat().st_size
        print(f"{destino.name:28} {destino.stat().st_size / 1024:7.1f} KB")
    print(f"Total: {total / 1024:.1f} KB ({len(fontes)} arquivos)")
    return 0


if __name__ == "__main__":
    sys.exit(converter())
