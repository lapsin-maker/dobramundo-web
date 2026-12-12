/**
 * Desenhos da era final (EF_*) como recortes de papel em pé no cenário 3D (puro, testável). A versão
 * Python desenha cada um como sprite de altura fixa, sempre de frente para a câmera e espelhado do
 * lado direito da pista; aqui cada desenho vira uma placa com a proporção do arquivo. Quais nomes
 * viram recorte, os tamanhos e a conta de céu (veículo do horizonte e adornos) ficam neste módulo.
 */

import type { Biome } from "../content";
import { biomeSpriteNames } from "../content";
import { CAMERA_HEIGHT, DECOR_CYCLE, FOV, HORIZON_Y, WIDTH } from "../rules/config";

/** Largura e altura, em pixels, de cada desenho (public/art/era_final/manifesto.json; um teste confere). */
export const CUTOUT_SIZES: Readonly<Record<string, readonly [number, number]>> = {
  EF_ApartamentosExo: [482, 479],
  EF_ArcoTrepadeira: [504, 273],
  EF_ArvoreArtNouveau: [296, 275],
  EF_BalaoSolar: [237, 351],
  EF_BancoJardim: [236, 171],
  EF_Bicicletario: [254, 202],
  EF_BondeVLT: [504, 110],
  EF_CanteiroBiorretencao: [504, 202],
  EF_CentroComunitario: [494, 302],
  EF_Compostor: [504, 252],
  EF_Dirigivel: [504, 197],
  EF_EdificioArtNouveau: [495, 421],
  EF_EscolaTaipa: [381, 197],
  EF_Floreira: [192, 163],
  EF_FotoBiorreator: [100, 503],
  EF_HubMobilidade: [477, 231],
  EF_LotusSolar: [504, 275],
  EF_MercadoBambu: [504, 227],
  EF_PassarelaFauna: [504, 247],
  EF_PergolaPraca: [504, 247],
  EF_PosteSolar: [66, 247],
  EF_ResidencialTerracos: [503, 422],
  EF_TorreEolica: [122, 491],
  EF_TorreWarka: [134, 492],
  EF_TotemSinal: [94, 247],
  EF_ViadutoPomar: [504, 318],
};

export function isCutout(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(CUTOUT_SIZES, name);
}

/** Largura dividida pela altura do desenho (1 se o nome não for um recorte). */
export function cutoutAspect(name: string): number {
  const size = CUTOUT_SIZES[name];
  return size === undefined ? 1 : size[0] / size[1];
}

/** Largura e altura no mundo de um recorte cuja altura (já multiplicada pelo crescimento) é `height`. */
export function cutoutExtent(name: string, height: number): { width: number; height: number } {
  return { width: height * cutoutAspect(name), height };
}

function sorted(names: Iterable<string>): string[] {
  return [...new Set(names)].sort();
}

/** Desenhos que as margens do bioma podem usar (listas de cenário, cada estágio e o marco), em ordem. */
export function sceneryCutouts(biome: Biome): string[] {
  const lists = [
    biome.industrialMid,
    biome.industrialMargin,
    biome.greenMid,
    biome.greenMargin,
    biome.restored,
    biome.solarMid,
    biome.solarMargin,
    [biome.landmark],
  ];
  return sorted(lists.flatMap((specs) => specs.map(([name]) => name)).filter(isCutout));
}

/** Desenhos do céu do bioma: veículo do horizonte e adornos (dirigível, balões). */
export function skyCutouts(biome: Biome): string[] {
  return sorted([biome.horizonVehicle[0], ...biome.skyDecor.map((d) => d.sprite)].filter(isCutout));
}

/** Desenhos que viram obstáculo (estágio solarpunk): a placa em pé é o próprio obstáculo. Vale também na qualidade baixa. */
export function obstacleCutouts(biome: Biome): string[] {
  const names: string[] = [];
  for (const table of [biome.industrialObstacles, biome.solarObstacles]) {
    for (const specs of Object.values(table)) for (const spec of specs) names.push(spec.sprite);
  }
  return sorted(names.filter(isCutout));
}

/** Desenhos das silhuetas do horizonte (as três listas de silhuetas do bioma). */
export function skylineCutouts(biome: Biome): string[] {
  const lists = [biome.industrialSkyline, biome.greenSkyline, biome.solarSkyline];
  return sorted(lists.flatMap((layout) => layout.map(([name]) => name)).filter(isCutout));
}

/** Tudo o que o voo do bioma precisa carregar como desenho. */
export function cutoutsForBiome(biome: Biome): string[] {
  return sorted([...sceneryCutouts(biome), ...skyCutouts(biome), ...obstacleCutouts(biome), ...skylineCutouts(biome)]);
}

/** Todo nome de recorte que aparece em algum trecho de `biomeSpriteNames` (conferência dos testes). */
export function cutoutNamesOf(biome: Biome): string[] {
  return biomeSpriteNames(biome).filter(isCutout);
}

// ---------------------------------------------------------------- céu

/** Profundidade em que o veículo do horizonte e os adornos são colocados (depois das silhuetas, já na névoa do fim da pista). */
export const SKY_CUTOUT_Z = 2500;
/** O Python começa o desenho 350 px à esquerda da tela e repete a cada DECOR_CYCLE. */
const CYCLE_LEFT = 350;

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/**
 * Posição horizontal na tela de referência (pixel do centro) de um item que anda `speed` px/s e
 * tem paralaxe `parallax`, como em SkyBackdrop.draw_sky_decor/draw_horizon_vehicle do Python.
 */
export function skyCenterPx(
  base: number,
  speed: number,
  time: number,
  camX: number,
  parallax: number,
  width: number,
): number {
  const left = mod(mod(base + speed * time, DECOR_CYCLE) - camX * parallax, DECOR_CYCLE) - CYCLE_LEFT;
  return left + width / 2;
}

/** Ponto do mundo (x e y do centro) para um pixel de referência no plano de profundidade z. */
export function skyWorldPoint(camX: number, px: number, py: number, z: number): { x: number; y: number } {
  return skyWorldPointInto({ x: 0, y: 0 }, camX, px, py, z);
}

/** Como `skyWorldPoint`, escrevendo em `out` (sem alocar no quadro). */
export function skyWorldPointInto<T extends { x: number; y: number }>(
  out: T,
  camX: number,
  px: number,
  py: number,
  z: number,
): T {
  const k = z / FOV;
  out.x = camX + (px - WIDTH / 2) * k;
  out.y = CAMERA_HEIGHT - (py - HORIZON_Y) * k;
  return out;
}

/** Posição inicial (px) do adorno de índice i entre `count`, como no Python. */
export function skyDecorStart(i: number, count: number): number {
  return (i * DECOR_CYCLE) / Math.max(1, count) + 120 * i;
}

/**
 * Opacidade do veículo do horizonte: num desafio com barco (Manaus) ou bonde (Petrolina), ele aparece
 * um pouco mais (×1,15), como `draw_horizon_vehicle` no Python.
 */
export function horizonVehicleAmount(name: string, amount: number, tags: readonly string[]): number {
  const themed = (name.startsWith("AM_") && tags.includes("boat")) || (name === "EF_BondeVLT" && tags.includes("tram"));
  return themed ? Math.min(1, amount * 1.15) : amount;
}

/**
 * Veículo do horizonte que é modelo 3D (barco de Manaus): largura e altura de referência em pixels,
 * com a proporção do modelo (comprimento / altura, lado a lado como o sprite do Python).
 */
export function horizonModelExtent(aspect: number, height: number): { width: number; height: number } {
  return { width: height * aspect, height };
}
