/**
 * Biblioteca dos desenhos da era final (WebP com transparência): carrega sob demanda por bioma,
 * guarda a textura em cache e nunca rejeita (um desenho que falha só fica de fora). As texturas
 * ficam fora do pacote inicial: só chegam quando o voo do bioma pede.
 */

import { ImageLoader, LinearMipmapLinearFilter, LinearFilter, SRGBColorSpace, Texture } from "three";

/** Lê a imagem do endereço e devolve a textura. Trocável nos testes. */
export type TextureSource = (url: string) => Promise<Texture>;

/**
 * Como o TextureLoader, mas decodifica o WebP antes (`decode()`), fora do quadro: sem isso a
 * decodificação acontece no primeiro `render` que desenha a textura. Se `decode()` falhar, segue
 * com a imagem como está.
 */
async function loadDecoded(url: string): Promise<Texture> {
  const image = await new ImageLoader().loadAsync(url);
  await image.decode().catch(() => undefined);
  const texture = new Texture(image);
  texture.needsUpdate = true;
  return texture;
}

export class CutoutLibrary {
  private readonly textures = new Map<string, Texture>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();
  /** Sobe a cada desenho novo: quem desenha compara para saber que há o que atualizar. */
  version = 0;

  constructor(
    private readonly anisotropy: number = 1,
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}art/era_final/`,
    private readonly load: TextureSource = loadDecoded,
  ) {}

  has(name: string): boolean {
    return this.textures.has(name);
  }

  get(name: string): Texture | undefined {
    return this.textures.get(name);
  }

  hasFailed(name: string): boolean {
    return this.failed.has(name);
  }

  /** Carrega o que falta; nunca rejeita. */
  ensure(names: readonly string[]): Promise<void> {
    return Promise.all(names.map((name) => this.one(name))).then(() => undefined);
  }

  private one(name: string): Promise<void> {
    if (this.textures.has(name) || this.failed.has(name)) return Promise.resolve();
    const running = this.pending.get(name);
    if (running !== undefined) return running;
    const job = this.load(`${this.baseUrl}${name}.webp`)
      .then((texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = this.anisotropy;
        texture.minFilter = LinearMipmapLinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        this.textures.set(name, texture);
        this.version += 1;
      })
      .catch((error: unknown) => {
        this.failed.add(name);
        console.warn(`Desenho ${name} não carregou; fica sem ele no cenário.`, error);
      })
      .finally(() => {
        this.pending.delete(name);
      });
    this.pending.set(name, job);
    return job;
  }

  dispose(): void {
    for (const texture of this.textures.values()) texture.dispose();
    this.textures.clear();
  }
}
