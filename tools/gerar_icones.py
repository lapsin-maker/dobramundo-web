"""Gera os ícones do PWA a partir de public/icone.png (rodar com o Python do .venv e Pillow).

Saída em public/icones/: icone-192.png, icone-512.png e icone-maskable-512.png (ícone a 66% do
quadro, em fundo cor de papel, dentro da zona segura de 80% que o Android pode recortar).
"""

from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
ORIGEM = RAIZ / "public" / "icone.png"
DESTINO = RAIZ / "public" / "icones"
PAPEL = (243, 234, 216, 255)  # --papel do jogo


def redimensionar(imagem: Image.Image, lado: int) -> Image.Image:
    return imagem.resize((lado, lado), Image.LANCZOS)


def main() -> None:
    DESTINO.mkdir(exist_ok=True)
    icone = Image.open(ORIGEM).convert("RGBA")
    for lado in (192, 512):
        redimensionar(icone, lado).save(DESTINO / f"icone-{lado}.png", optimize=True)

    lado = 512
    fundo = Image.new("RGBA", (lado, lado), PAPEL)
    miolo = redimensionar(icone, round(lado * 0.66))
    posicao = ((lado - miolo.width) // 2, (lado - miolo.height) // 2)
    fundo.alpha_composite(miolo, posicao)
    fundo.convert("RGB").save(DESTINO / "icone-maskable-512.png", optimize=True)
    print(f"ícones em {DESTINO}")


if __name__ == "__main__":
    main()
