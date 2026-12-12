/** Pool de instâncias: uma malha com capacidade fixa; por quadro só se reescrevem as matrizes. */

import { Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { BufferAttribute, BufferGeometry, Material } from "three";

const position = new Vector3();
const quaternion = new Quaternion();
const scale = new Vector3();
const matrix = new Matrix4();
const identity = new Quaternion();
const eulerScratch = new Euler();

export class InstancePool {
  readonly mesh: InstancedMesh;
  /** Contorno (casco invertido) opcional, escrito junto com a malha. */
  readonly outline: InstancedMesh | null;
  readonly capacity: number;
  private used = 0;

  constructor(
    geometry: BufferGeometry,
    material: Material,
    capacity: number,
    outlineMaterial: Material | null = null,
    private readonly outlineScale = 1.12,
  ) {
    this.capacity = capacity;
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceColor = null;
    this.mesh.setColorAt(0, new Color(1, 1, 1)); // aloca instanceColor
    this.outline = outlineMaterial === null ? null : new InstancedMesh(geometry, outlineMaterial, capacity);
    if (this.outline !== null) {
      this.outline.frustumCulled = false;
      this.outline.count = 0;
    }
  }

  get count(): number {
    return this.used;
  }

  begin(): void {
    this.used = 0;
  }

  /** Acrescenta uma instância (rotação euler Y e X/Z opcionais); ignora o excesso. */
  add(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: Color,
    rotY = 0,
    rotX = 0,
    rotZ = 0,
  ): void {
    if (this.used >= this.capacity) return;
    position.set(x, y, z);
    scale.set(sx, sy, sz);
    if (rotY === 0 && rotX === 0 && rotZ === 0) quaternion.copy(identity);
    else quaternion.setFromEuler(eulerScratch.set(rotX, rotY, rotZ));
    matrix.compose(position, quaternion, scale);
    this.mesh.setMatrixAt(this.used, matrix);
    this.mesh.setColorAt(this.used, color);
    if (this.outline !== null) {
      scale.multiplyScalar(this.outlineScale);
      matrix.compose(position, quaternion, scale);
      this.outline.setMatrixAt(this.used, matrix);
    }
    this.used += 1;
  }

  end(): void {
    const used = this.used;
    this.mesh.count = used;
    this.mesh.visible = used > 0; // sem instância, nem chega a pedir o desenho
    if (this.outline !== null) this.outline.count = used;
    // nada desenhado: não há o que subir
    if (used === 0) return;
    // só o prefixo usado vai para a GPU; malha invisível (ex.: contorno desligado) o three só sobe ao reaparecer
    flagPrefix(this.mesh.instanceMatrix, used);
    if (this.mesh.instanceColor) flagPrefix(this.mesh.instanceColor, used);
    if (this.outline !== null) flagPrefix(this.outline.instanceMatrix, used);
  }

  setOutlineVisible(visible: boolean): void {
    if (this.outline !== null) this.outline.visible = visible;
  }

  dispose(): void {
    this.mesh.dispose();
    this.outline?.dispose();
  }
}

/** Marca para envio só as `used` primeiras instâncias; o three limpa as faixas após o envio. */
function flagPrefix(attr: BufferAttribute, used: number): void {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, used * attr.itemSize);
  attr.needsUpdate = true;
}
