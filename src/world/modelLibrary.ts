/**
 * Biblioteca dos modelos low-poly (GLB): carrega sob demanda, guarda em cache e entrega a
 * geometria já assada (nós aplicados, cores por vértice) para as malhas instanciadas. O
 * GLTFLoader entra por importação dinâmica: sai do pacote inicial e só chega com o primeiro modelo.
 */

import { Box3, Float32BufferAttribute } from "three";
import type { BufferGeometry, Mesh, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface ModelPart {
  /** Nome do nó do GLB (skin, shirt, hair_curto, main...). */
  name: string;
  geometry: BufferGeometry;
}

export interface LoadedModel {
  name: string;
  parts: ModelPart[];
  /** Todas as partes numa geometria só (cenário e obstáculos). */
  merged: BufferGeometry;
  box: Box3;
  /** Altura em metros (do GLB) e centro da base. */
  height: number;
}

/** Lê o GLB do endereço e devolve a cena. Trocável nos testes. */
export type SceneLoader = (url: string) => Promise<Object3D>;

async function defaultLoader(url: string): Promise<Object3D> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync(url);
  return gltf.scene;
}

/** Deixa só posição, normal e cor (RGB float), sem índice: dá para fundir qualquer par de partes. */
function normalize(source: BufferGeometry, emit: number): BufferGeometry {
  const geometry = source.index !== null ? source.toNonIndexed() : source.clone();
  for (const key of Object.keys(geometry.attributes)) {
    if (key !== "position" && key !== "normal" && key !== "color") geometry.deleteAttribute(key);
  }
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const old = geometry.getAttribute("color");
  const glow = 1 + emit * 1.5;
  for (let i = 0; i < count; i++) {
    const r = old !== undefined ? old.getX(i) : 1;
    const g = old !== undefined ? old.getY(i) : 1;
    const b = old !== undefined ? old.getZ(i) : 1;
    colors[i * 3] = r * glow;
    colors[i * 3 + 1] = g * glow;
    colors[i * 3 + 2] = b * glow;
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  if (geometry.getAttribute("normal") === undefined) geometry.computeVertexNormals();
  return geometry;
}

function emitOf(mesh: Mesh): number {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const extras = (material?.userData as { emit?: unknown } | undefined)?.emit;
  return typeof extras === "number" ? extras : 0;
}

/** Junta as malhas da cena por nome de nó, com o transform de cada nó já aplicado. */
export function extractModel(name: string, scene: Object3D): LoadedModel {
  scene.updateMatrixWorld(true);
  const groups = new Map<string, BufferGeometry[]>();
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const geometry = normalize(mesh.geometry, emitOf(mesh));
    geometry.applyMatrix4(mesh.matrixWorld);
    const part = mesh.name !== "" ? mesh.name : (mesh.parent?.name ?? "main");
    const list = groups.get(part) ?? [];
    list.push(geometry);
    groups.set(part, list);
  });
  const parts: ModelPart[] = [];
  for (const [part, list] of groups) {
    const geometry = list.length === 1 ? (list[0] as BufferGeometry) : mergeGeometries(list, false);
    if (geometry === null) throw new Error(`modelo ${name}: não consegui juntar a parte ${part}`);
    parts.push({ name: part, geometry });
  }
  if (parts.length === 0) throw new Error(`modelo ${name}: sem malhas`);
  const merged =
    parts.length === 1
      ? (parts[0] as ModelPart).geometry
      : mergeGeometries(
          parts.map((p) => p.geometry),
          false,
        );
  if (merged === null) throw new Error(`modelo ${name}: não consegui juntar as partes`);
  merged.computeBoundingBox();
  const box = (merged.boundingBox as Box3).clone();
  return { name, parts, merged, box, height: Math.max(0.01, box.max.y - box.min.y) };
}

export class ModelLibrary {
  private readonly models = new Map<string, LoadedModel>();
  private readonly pending = new Map<string, Promise<void>>();
  private readonly failed = new Set<string>();
  /** Sobe a cada modelo novo: quem desenha compara para saber que há o que atualizar. */
  version = 0;

  constructor(
    private readonly baseUrl: string = `${import.meta.env.BASE_URL}models/lowpoly/`,
    private readonly load: SceneLoader = defaultLoader,
  ) {}

  has(name: string): boolean {
    return this.models.has(name);
  }

  get(name: string): LoadedModel | undefined {
    return this.models.get(name);
  }

  hasFailed(name: string): boolean {
    return this.failed.has(name);
  }

  /** Carrega o que falta; nunca rejeita (um GLB que falha só fica de fora e a silhueta procedural segue). */
  ensure(names: readonly string[]): Promise<void> {
    const all = names.map((name) => this.one(name));
    return Promise.all(all).then(() => undefined);
  }

  private one(name: string): Promise<void> {
    if (this.models.has(name) || this.failed.has(name)) return Promise.resolve();
    const running = this.pending.get(name);
    if (running !== undefined) return running;
    const job = this.load(`${this.baseUrl}${name}.glb`)
      .then((scene) => {
        this.models.set(name, extractModel(name, scene));
        this.version += 1;
      })
      .catch((error: unknown) => {
        this.failed.add(name);
        console.warn(`Modelo ${name} não carregou; uso a silhueta procedural.`, error);
      })
      .finally(() => {
        this.pending.delete(name);
      });
    this.pending.set(name, job);
    return job;
  }

  dispose(): void {
    for (const model of this.models.values()) {
      for (const part of model.parts) part.geometry.dispose();
      model.merged.dispose();
    }
    this.models.clear();
  }
}
