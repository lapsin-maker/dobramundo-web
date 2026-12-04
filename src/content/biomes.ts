// Fases do jogo: cada uma é uma cidade brasileira no seu bioma.
//
// Toda fase tem três estágios de paisagem (GDD, seção 4), que se sucedem aos
// 33,3% e 66,7% de transformação: 0 cidade industrial (dieselpunk), 1 despertar
// ecológico, 2 cidade solarpunk. As listas de cenário são [nome do sprite, altura
// no mundo] e seguem ordem fixa, sem sorteio. Os dados abaixo já estão expandidos
// (o Python monta industrial_mid e as tabelas de obstáculos por funções).

import { gate, low, obstacleTable, rgb, tower } from "./items";
import type { Color, ObstacleTable } from "./items";

export type Spec = readonly [string, number];
export type Specs = readonly Spec[];
export type SkylineLayout = readonly (readonly [string, number])[];

export interface StageLook {
  readonly name: string;
  readonly skyTop: Color;
  readonly skyHorizon: Color;
  readonly ground: Color; // chão liso de reserva (sem textura)
  readonly roadEven: Color;
  readonly roadOdd: Color;
  readonly laneLine: Color;
  readonly accent: Color; // cor de destaque do HUD e dos menus neste estágio
}

export interface SkyDecor {
  readonly sprite: string;
  readonly top: number; // px
  readonly height: number; // px
  readonly speed: number; // px/s
  readonly parallax: number;
}

export interface Biome {
  readonly key: string;
  readonly name: string; // nome do bioma
  readonly city: string;
  readonly state: string;
  readonly stages: readonly [StageLook, StageLook, StageLook];
  readonly pollutedHaze: Color;
  // estágio 0: cidade industrial
  readonly industrialMid: Specs;
  readonly industrialMargin: Specs;
  readonly industrialObstacles: ObstacleTable;
  // estágio 1: despertar ecológico
  readonly greenMid: Specs;
  readonly greenMargin: Specs;
  readonly restored: Specs;
  readonly greenSkyline: SkylineLayout;
  readonly greenGround: string;
  // estágio 2: cidade solarpunk
  readonly solarMid: Specs;
  readonly solarMargin: Specs;
  readonly landmark: Spec;
  readonly solarSkyline: SkylineLayout;
  readonly solarObstacles: ObstacleTable;
  readonly solarGround: string;
  readonly solarRoad: string | null; // textura da pista no estágio 3 (null = cor lisa)
  readonly horizonVehicle: readonly [string, number, number, number]; // sprite, altura px, velocidade, paralaxe
  readonly skyDecor: readonly SkyDecor[];
  readonly river: boolean; // a pista é um rio (Amazônia: Rio Negro)
  readonly mapPoint: readonly [number, number]; // longitude, latitude da cidade (mapa)
  readonly requiredParts: Readonly<Record<string, number>>; // peças exigidas para a 3ª estrela
  readonly music: string; // prefixo das trilhas em assets/audio
  readonly industrialSkyline: SkylineLayout; // silhuetas regionais no horizonte do estágio industrial
}

/** Bioma anunciado para versões futuras (aparece bloqueado no mapa). */
export interface LockedBiome {
  readonly key: string;
  readonly name: string;
  readonly color: Color;
}

export const AMAZONIA: Biome = {
  key: "amazonia",
  name: "Amazônia",
  city: "Manaus",
  state: "AM",
  stages: [
    {
      name: "Manaus industrial",
      skyTop: rgb("2a3340"),
      skyHorizon: rgb("7d7366"),
      ground: rgb("2a2622"),
      roadEven: rgb("23272a"),
      roadOdd: rgb("1f2326"),
      laneLine: rgb("5c6a5a"),
      accent: rgb("ff7043"),
    },
    {
      name: "Despertar das águas",
      skyTop: rgb("2f7fc1"),
      skyHorizon: rgb("cfe6a8"),
      ground: rgb("2f6b3a"),
      roadEven: rgb("3a2414"),
      roadOdd: rgb("33200f"),
      laneLine: rgb("c9a46c"),
      accent: rgb("69f0ae"),
    },
    {
      name: "Manaus solarpunk",
      skyTop: rgb("29b6f6"),
      skyHorizon: rgb("fff59d"),
      ground: rgb("3f8f4a"),
      roadEven: rgb("1f8f8c"),
      roadOdd: rgb("1b8381"),
      laneLine: rgb("c8f7ee"),
      accent: rgb("ffd54f"),
    },
  ],
  pollutedHaze: [96, 92, 84],
  industrialMid: [
    ["industrial_tower_a", 400],
    ["fabrica", 186],
    ["AM_Termeletrica", 270],
    ["pressure_tank", 200],
    ["factory_wall_a", 190],
    ["AM_GuindastePorto", 380],
    ["chamine", 310],
    ["fixed_crane", 360],
    ["AM_Containers", 150],
    ["cargo_elevator", 200],
    ["caldeira", 190],
    ["AM_Termeletrica", 270],
    ["industrial_chimney", 320],
    ["factory_wall_b", 190],
    ["AM_GuindastePorto", 380],
    ["tubos_valvula", 190],
    ["industrial_fan", 120],
    ["AM_Containers", 150],
    ["background_silo", 420],
    ["tambores", 119],
    ["AM_Termeletrica", 270],
    ["metal_support", 180],
    ["lixo", 125],
    ["AM_GuindastePorto", 380],
    ["industrial_stairs", 200],
    ["sucata", 145],
    ["AM_Containers", 150],
    ["hangar_door_a", 240],
    ["SCN_CaixaIndustrial_Cenario", 155],
    ["AM_Termeletrica", 270],
    ["power_pylon", 430],
    ["distant_factory", 260],
    ["AM_GuindastePorto", 380],
  ],
  industrialMargin: [
    ["fuel_barrel", 62],
    ["valve_manifold", 88],
    ["rusted_crate", 52],
    ["cable_reel", 78],
    ["steam_pipe_straight", 58],
    ["control_panel", 92],
    ["diesel_generator", 82],
    ["amber_light", 48],
    ["steam_pipe_tee", 74],
    ["boiler_compressor", 96],
    ["steam_pipe_corner", 70],
    ["metal_walkway", 56],
  ],
  industrialObstacles: obstacleTable(
    low("tambores", 110, 150, 100),
    low("cacamba", 105, 165, 96),
    low("AM_Balsa", 100, 190, 88),
    gate("tubos_valvula", 175, 200, 105),
    gate("AM_PassarelaPalafita", 170, 230, 110),
    tower("chamine", 330, 80),
    tower("caldeira", 230, 140),
    tower("AM_ChamineTermeletrica", 330, 62),
  ),
  greenMid: [
    ["AM_Samauma", 430],
    ["AM_Acaizeiro", 310],
    ["AM_Buriti", 330],
    ["AM_Seringueira", 300],
    ["AM_Samauma", 400],
    ["AM_Acaizeiro", 290],
    ["AM_Buriti", 320],
    ["AM_Seringueira", 280],
  ],
  greenMargin: [
    ["AM_Heliconia", 90],
    ["AM_Acaizeiro", 170],
    ["AM_VitoriaRegia", 34],
    ["AM_Buriti", 180],
  ],
  restored: [
    ["AM_Palafita", 170],
    ["AM_CasaFlutuante", 140],
  ],
  greenSkyline: [
    ["AM_Samauma", 76],
    ["AM_Acaizeiro", 58],
    ["AM_Buriti", 62],
    ["AM_Seringueira", 56],
    ["AM_Samauma", 70],
    ["AM_Acaizeiro", 52],
  ],
  greenGround: "grass",
  solarMid: [
    ["EF_ResidencialTerracos", 385],
    ["AM_Samauma", 420],
    ["AM_PalafitaSolar", 200],
    ["AM_Acaizeiro", 300],
    ["EF_ApartamentosExo", 400],
    ["AM_Buriti", 320],
    ["EF_CentroComunitario", 245],
    ["AM_Seringueira", 300],
    ["EF_HubMobilidade", 210],
    ["AM_PalafitaSolar", 200],
    ["EF_EscolaTaipa", 175],
    ["EF_EdificioArtNouveau", 430],
    ["AM_Samauma", 420],
  ],
  solarMargin: [
    ["EF_PosteSolar", 125],
    ["AM_Heliconia", 90],
    ["EF_BancoJardim", 45],
    ["AM_Acaizeiro", 190],
    ["EF_TotemSinal", 86],
    ["AM_BarcoSolar", 100],
    ["EF_PosteSolar", 125],
    ["AM_VitoriaRegia", 34],
    ["EF_Floreira", 40],
    ["AM_Buriti", 200],
    ["EF_Bicicletario", 73],
    ["AM_Heliconia", 80],
    ["EF_ArvoreArtNouveau", 200],
  ],
  landmark: ["AM_TeatroAmazonas", 440],
  solarSkyline: [
    ["EF_ResidencialTerracos", 104],
    ["AM_Samauma", 72],
    ["AM_TeatroAmazonas", 122],
    ["EF_ApartamentosExo", 112],
    ["AM_PonteEstaiada", 84],
    ["EF_MercadoBambu", 50],
    ["AM_Buriti", 62],
    ["EF_CentroComunitario", 64],
    ["EF_TorreEolica", 118],
    ["AM_Acaizeiro", 60],
  ],
  solarObstacles: obstacleTable(
    low("EF_LotusSolar", 100, 146, 82),
    low("EF_Compostor", 100, 170, 88),
    low("AM_VitoriaRegiaSolar", 80, 180, 71),
    gate("EF_PassarelaFauna", 160, 277, 110),
    gate("EF_ArcoTrepadeira", 140, 180, 110),
    gate("AM_PassarelaCopa", 175, 260, 100),
    tower("EF_TorreEolica", 330, 16),
    tower("AM_TorreBioenergia", 320, 58),
    tower("EF_FotoBiorreator", 330, 60),
  ),
  solarGround: "meadow",
  solarRoad: null,
  horizonVehicle: ["AM_BarcoRegional", 22, 40, 0.25],
  skyDecor: [
    { sprite: "EF_Dirigivel", top: 72, height: 44, speed: 14, parallax: 0.1 },
    { sprite: "EF_BalaoSolar", top: 98, height: 46, speed: -6, parallax: 0.14 },
    { sprite: "EF_BalaoSolar", top: 58, height: 26, speed: 4, parallax: 0.08 },
  ],
  river: true,
  mapPoint: [-60.02, -3.1],
  requiredParts: { estabilizador: 1 },
  music: "amazonia",
  industrialSkyline: [
    ["AM_GuindastePorto", 118],
    ["AM_Termeletrica", 86],
    ["AM_Containers", 44],
  ],
};

export const CAATINGA: Biome = {
  key: "caatinga",
  name: "Caatinga",
  city: "Petrolina",
  state: "PE",
  stages: [
    {
      name: "Petrolina industrial",
      skyTop: rgb("8a6a3a"),
      skyHorizon: rgb("d9b57a"),
      ground: rgb("6b5436"),
      roadEven: rgb("5a4a3a"),
      roadOdd: rgb("52432f"),
      laneLine: rgb("b48a4a"),
      accent: rgb("ff8a3d"),
    },
    {
      name: "Despertar do sertão",
      skyTop: rgb("3a8fd6"),
      skyHorizon: rgb("f2dc9b"),
      ground: rgb("9b7a4a"),
      roadEven: rgb("7a5a3a"),
      roadOdd: rgb("6e5034"),
      laneLine: rgb("e2c27a"),
      accent: rgb("ffca28"),
    },
    {
      name: "Petrolina solarpunk",
      skyTop: rgb("1fa2f0"),
      skyHorizon: rgb("fff2b0"),
      ground: rgb("8fae5a"),
      roadEven: rgb("a1887f"),
      roadOdd: rgb("8d6e63"),
      laneLine: rgb("ffe082"),
      accent: rgb("ffd54f"),
    },
  ],
  pollutedHaze: [176, 140, 86],
  industrialMid: [
    ["industrial_tower_a", 400],
    ["fabrica", 186],
    ["CA_Galpao", 170],
    ["pressure_tank", 200],
    ["factory_wall_a", 190],
    ["CA_TorreTransmissao", 420],
    ["chamine", 310],
    ["fixed_crane", 360],
    ["CA_CaixaDagua", 300],
    ["cargo_elevator", 200],
    ["caldeira", 190],
    ["CA_Galpao", 170],
    ["industrial_chimney", 320],
    ["factory_wall_b", 190],
    ["CA_TorreTransmissao", 420],
    ["tubos_valvula", 190],
    ["industrial_fan", 120],
    ["CA_CaixaDagua", 300],
    ["background_silo", 420],
    ["tambores", 119],
    ["CA_Galpao", 170],
    ["metal_support", 180],
    ["lixo", 125],
    ["CA_TorreTransmissao", 420],
    ["industrial_stairs", 200],
    ["sucata", 145],
    ["CA_CaixaDagua", 300],
    ["hangar_door_a", 240],
    ["SCN_CaixaIndustrial_Cenario", 155],
    ["CA_Galpao", 170],
    ["power_pylon", 430],
    ["distant_factory", 260],
    ["CA_TorreTransmissao", 420],
  ],
  industrialMargin: [
    ["fuel_barrel", 62],
    ["valve_manifold", 88],
    ["rusted_crate", 52],
    ["cable_reel", 78],
    ["steam_pipe_straight", 58],
    ["control_panel", 92],
    ["diesel_generator", 82],
    ["amber_light", 48],
    ["steam_pipe_tee", 74],
    ["boiler_compressor", 96],
    ["steam_pipe_corner", 70],
    ["metal_walkway", 56],
  ],
  industrialObstacles: obstacleTable(
    low("tambores", 110, 150, 100),
    low("cacamba", 105, 165, 96),
    low("CA_CaminhaoPipa", 110, 190, 97),
    low("CA_Carroca", 95, 170, 84),
    gate("tubos_valvula", 175, 200, 105),
    gate("CA_PorticoIrrigacao", 175, 260, 112),
    tower("chamine", 330, 80),
    tower("caldeira", 230, 140),
    tower("CA_TorreTransmissao", 340, 64),
  ),
  greenMid: [
    ["CA_Juazeiro", 260],
    ["CA_Mandacaru", 250],
    ["CA_Carnauba", 340],
    ["CA_Umbuzeiro", 230],
    ["CA_Mandacaru", 280],
    ["CA_Juazeiro", 250],
    ["CA_Carnauba", 320],
    ["CA_Umbuzeiro", 220],
  ],
  greenMargin: [
    ["CA_XiqueXique", 70],
    ["CA_Mandacaru", 140],
    ["CA_Macambira", 50],
    ["CA_XiqueXique", 60],
  ],
  restored: [
    ["CA_CasaTaipa", 130],
    ["CA_CisternaPlacas", 95],
  ],
  greenSkyline: [
    ["CA_Juazeiro", 58],
    ["CA_Mandacaru", 64],
    ["CA_Carnauba", 76],
    ["CA_Umbuzeiro", 52],
    ["CA_Mandacaru", 70],
    ["CA_Juazeiro", 54],
  ],
  greenGround: "dry_soil",
  solarMid: [
    ["EF_ResidencialTerracos", 385],
    ["CA_Mangueira", 250],
    ["CA_UsinaSolar", 100],
    ["CA_Juazeiro", 260],
    ["CA_Aerogerador", 360],
    ["CA_Videira", 110],
    ["EF_CentroComunitario", 245],
    ["CA_Carnauba", 330],
    ["EF_MercadoBambu", 190],
    ["CA_Mandacaru", 270],
    ["EF_EscolaTaipa", 175],
    ["EF_EdificioArtNouveau", 430],
    ["CA_Mangueira", 250],
  ],
  solarMargin: [
    ["EF_PosteSolar", 125],
    ["CA_XiqueXique", 70],
    ["EF_BancoJardim", 45],
    ["CA_Mandacaru", 150],
    ["EF_TotemSinal", 86],
    ["EF_Bicicletario", 73],
    ["EF_PosteSolar", 125],
    ["CA_CisternaPlacas", 80],
    ["EF_Floreira", 40],
    ["CA_Videira", 90],
    ["CA_Umbuzeiro", 170],
    ["EF_BancoJardim", 45],
    ["EF_ArvoreArtNouveau", 200],
  ],
  landmark: ["CA_Carranca", 320],
  solarSkyline: [
    ["EF_ResidencialTerracos", 104],
    ["CA_Aerogerador", 130],
    ["CA_PonteSaoFrancisco", 70],
    ["EF_ApartamentosExo", 112],
    ["CA_Aerogerador", 120],
    ["CA_Mangueira", 62],
    ["EF_CentroComunitario", 64],
    ["CA_Carnauba", 80],
    ["EF_EscolaTaipa", 46],
    ["CA_Aerogerador", 125],
  ],
  solarObstacles: obstacleTable(
    low("CA_CisternaPlacas", 95, 160, 84),
    low("EF_CanteiroBiorretencao", 85, 180, 76),
    low("EF_Compostor", 100, 170, 88),
    gate("CA_PorticoSolar", 175, 260, 104),
    gate("EF_PergolaPraca", 145, 250, 110),
    gate("EF_ViadutoPomar", 187, 250, 110),
    tower("CA_Aerogerador", 330, 16),
    tower("CA_MandacaruGigante", 300, 34),
    tower("EF_TorreWarka", 300, 80),
  ),
  solarGround: "agreste",
  solarRoad: "paver_road",
  horizonVehicle: ["EF_BondeVLT", 17, 46, 0.25],
  skyDecor: [
    { sprite: "EF_Dirigivel", top: 72, height: 44, speed: 14, parallax: 0.1 },
    { sprite: "EF_BalaoSolar", top: 98, height: 46, speed: -6, parallax: 0.14 },
    { sprite: "EF_BalaoSolar", top: 58, height: 26, speed: 4, parallax: 0.08 },
  ],
  river: false,
  mapPoint: [-40.5, -9.39],
  requiredParts: { leme: 1, quilha: 1 },
  music: "caatinga",
  industrialSkyline: [
    ["CA_TorreTransmissao", 130],
    ["CA_CaixaDagua", 96],
    ["CA_Galpao", 58],
  ],
};

export const LOCKED_BIOMES: readonly LockedBiome[] = [
  { key: "cerrado", name: "Cerrado", color: rgb("c9b458") },
  { key: "mata_atlantica", name: "Mata Atlântica", color: rgb("3f9a5a") },
  { key: "pantanal", name: "Pantanal", color: rgb("5fb3a6") },
  { key: "pampa", name: "Pampa", color: rgb("a7c96b") },
];

export const BIOME_MAP_COLORS: Readonly<Record<string, Color>> = {
  amazonia: rgb("2e8b57"),
  caatinga: rgb("d9a441"),
  cerrado: rgb("c9b458"),
  mata_atlantica: rgb("3f9a5a"),
  pantanal: rgb("5fb3a6"),
  pampa: rgb("a7c96b"),
};

export const BIOMES: Readonly<Record<string, Biome>> = { amazonia: AMAZONIA, caatinga: CAATINGA };
export const BIOME_ORDER: readonly string[] = ["amazonia", "caatinga"];

/** Todos os sprites de cenário que a fase usa (ordenados, sem repetição). */
export function biomeSpriteNames(biome: Biome): string[] {
  const names = new Set<string>();
  const lists: readonly Specs[] = [
    biome.industrialMid,
    biome.industrialMargin,
    biome.greenMid,
    biome.greenMargin,
    biome.restored,
    biome.solarMid,
    biome.solarMargin,
    [biome.landmark],
    biome.greenSkyline,
    biome.solarSkyline,
  ];
  for (const specs of lists) for (const [name] of specs) names.add(name);
  for (const table of [biome.industrialObstacles, biome.solarObstacles]) {
    for (const specs of Object.values(table)) for (const spec of specs) names.add(spec.sprite);
  }
  names.add(biome.horizonVehicle[0]);
  for (const decor of biome.skyDecor) names.add(decor.sprite);
  return [...names].sort();
}
