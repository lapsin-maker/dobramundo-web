"""Exporta os modelos low-poly (tools/lowpoly) para .glb (glTF 2.0 binario).

Uso:
    python -X utf8 exportar_glb.py <raiz_do_repo_python> <pasta_de_saida>

Escala e eixos
--------------
O sistema do Python ja e o do glTF: Y para cima, chao em y = 0, frente para +z,
direita para +x, sistema destro, triangulos anti-horarios vistos de fora.
Por isso NAO ha troca de eixos. Escala: 1 unidade do modelo = 1 metro
(os "metros de modelo" do catalogo), sem fator de escala.
Excecao de orientacao: o piloto (pilot.py) olha para -z; mantido como esta.

Geometria
---------
- Sem indices: 3 vertices por triangulo, normal plana (por face) derivada do
  enrolamento. O enrolamento do catalogo NAO e consistente (cilindros saem
  horarios vistos de fora; o rasterizador original inverte normais). Por isso
  todos os materiais sao doubleSided: o three.js inverte a normal nas faces
  vistas por tras, e a iluminacao fica correta dos dois lados.
- POSITION e NORMAL em FLOAT VEC3; COLOR_0 em FLOAT VEC3, LINEAR (a cor da face,
  sRGB 0-255 no Python, e convertida para linear como o glTF exige).
- Um no filho por "parte" da malha (part="" vira "main"); dentro do no, uma
  primitiva por valor de brilho proprio (emit). Material unico por emit:
  baseColor branco (a cor vem do COLOR_0), doubleSided; se emit > 0,
  emissiveFactor = emit (extras.emit guarda o valor). Os nomes das partes
  (skin, shirt, hair_*, chair, walker...) permitem tingir no three.js.
- Ancoras: o repositorio nao define ancoras 3D (anchors.py mede caixas de pixel
  em sprites). Para o piloto, HEAD e TORSO de pilot.py viram nos vazios
  "anchor_head" e "anchor_torso".
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

import numpy as np


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def pad4(b: bytes, fill: bytes) -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


class Builder:
    def __init__(self):
        self.bin = bytearray()
        self.views, self.accessors, self.materials = [], [], []
        self.mat_index = {}

    def _view(self, data: bytes) -> int:
        while len(self.bin) % 4:
            self.bin.append(0)
        self.views.append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data), "target": 34962})
        self.bin += data
        return len(self.views) - 1

    def vec3(self, arr: np.ndarray, with_minmax=False) -> int:
        arr = np.ascontiguousarray(arr, dtype="<f4")
        acc = {"bufferView": self._view(arr.tobytes()), "componentType": 5126, "count": len(arr), "type": "VEC3"}
        if with_minmax:
            acc["min"] = [float(v) for v in arr.min(axis=0)]
            acc["max"] = [float(v) for v in arr.max(axis=0)]
        self.accessors.append(acc)
        return len(self.accessors) - 1

    def material(self, emit: float) -> int:
        key = round(float(emit), 4)
        if key not in self.mat_index:
            m = {
                "name": "emissivo_%g" % key if key > 0 else "difuso",
                "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0, "roughnessFactor": 1.0},
                "doubleSided": True,
                "extras": {"emit": key},
            }
            if key > 0:
                m["emissiveFactor"] = [key, key, key]
            self.materials.append(m)
            self.mat_index[key] = len(self.materials) - 1
        return self.mat_index[key]


def mesh_to_glb(mesh, name: str, anchors=None) -> bytes:
    if len(mesh) == 0:
        raise ValueError("malha vazia")
    b = Builder()
    tris = np.stack(mesh.tris).astype(np.float64)  # N,3,3
    e1, e2 = tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    n = np.cross(e1, e2)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    n = np.where(ln > 1e-12, n / np.where(ln > 1e-12, ln, 1), np.array([0.0, 1.0, 0.0]))
    cols = srgb_to_linear(np.array(mesh.colors, dtype=np.float64))
    emits = np.round(np.array(mesh.emits, dtype=np.float64), 4)
    parts = np.array([p or "main" for p in mesh.parts])

    nodes, meshes, children = [], [], []
    for part in dict.fromkeys(parts.tolist()):
        prims = []
        for emit in sorted(set(emits[parts == part].tolist())):
            sel = (parts == part) & (emits == emit)
            pos = tris[sel].reshape(-1, 3)
            nor = np.repeat(n[sel], 3, axis=0)
            col = np.repeat(cols[sel], 3, axis=0)
            prims.append({
                "attributes": {
                    "POSITION": b.vec3(pos, True),
                    "NORMAL": b.vec3(nor),
                    "COLOR_0": b.vec3(col),
                },
                "material": b.material(emit),
                "mode": 4,
            })
        meshes.append({"name": part, "primitives": prims})
        nodes.append({"name": part, "mesh": len(meshes) - 1})
        children.append(len(nodes) - 1)
    for aname, pos in (anchors or {}).items():
        nodes.append({"name": aname, "translation": [float(v) for v in pos]})
        children.append(len(nodes) - 1)
    nodes.append({"name": name, "children": children})
    root = len(nodes) - 1

    while len(b.bin) % 4:
        b.bin.append(0)
    gltf = {
        "asset": {"version": "2.0", "generator": "exportar_glb.py"},
        "scene": 0,
        "scenes": [{"nodes": [root]}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": b.materials,
        "accessors": b.accessors,
        "bufferViews": b.views,
        "buffers": [{"byteLength": len(b.bin)}],
    }
    js = pad4(json.dumps(gltf, separators=(",", ":")).encode("utf-8"), b" ")
    bn = bytes(b.bin)
    total = 12 + 8 + len(js) + 8 + len(bn)
    return (
        struct.pack("<III", 0x46546C67, 2, total)
        + struct.pack("<II", len(js), 0x4E4F534A) + js
        + struct.pack("<II", len(bn), 0x004E4942) + bn
    )


def walker(kit):
    """Andador de quatro apoios, de frente para -z como o piloto: armação azul-petróleo, empunhaduras
    amarelas, rodinhas na frente e ponteiras atrás. A versão Python pinta o andador num atlas 2D; aqui ele é
    uma peça low-poly do mesmo estilo da cadeira (parte "walker", sem tingimento)."""
    m = kit.Mesh()
    frame, grip, tyre = kit.hexcolor("528b9e"), kit.hexcolor("f6c76a"), kit.hexcolor("2a2a2a")
    hub = kit.hexcolor("efb857")
    top, low = 0.36, -0.45
    front, rear, half = -0.64, -0.16, 0.47
    for side in (-1, 1):
        x = side * half
        m.beam((x, low, front), (x, top, front), 0.06, frame, part="walker")  # perna da frente
        m.beam((x, low, rear), (x, top, rear), 0.06, frame, part="walker")  # perna de trás
        m.beam((x, top, rear), (x, top + 0.02, front), 0.06, frame, part="walker")  # corrimão
        m.beam((x, top + 0.02, front + 0.04), (x, top + 0.02, front - 0.16), 0.09, grip, part="walker")  # empunhadura
        m.beam((x, -0.1, rear), (x, -0.1, front), 0.04, frame, part="walker")  # travessa de baixo
        wheel = kit.chain(kit.translate(x - side * 0.025, low - 0.09, front), kit.rotate_z(90))
        m.cylinder(0.09, 0.05, tyre, 12, at=wheel, part="walker")
        m.cylinder(0.04, 0.06, hub, 8, at=kit.chain(kit.translate(x - side * 0.03, low - 0.09, front), kit.rotate_z(90)), part="walker")
        m.cylinder(0.035, 0.09, tyre, 8, at=kit.translate(x, low - 0.09, rear), part="walker")  # ponteira de borracha
    m.beam((-half, top + 0.02, front), (half, top + 0.02, front), 0.06, frame, part="walker")  # barra da frente
    m.beam((-half, -0.1, front), (half, -0.1, front), 0.05, frame, part="walker")
    return m


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        sys.exit(2)
    repo, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
    sys.path.insert(0, str(repo))
    from tools.lowpoly import models_amazonia, models_caatinga, models_common, pilot  # noqa: F401
    from tools.lowpoly.kit import REGISTRY

    (out / "modelos").mkdir(parents=True, exist_ok=True)
    biome_of = {"models_amazonia": "amazonia", "models_caatinga": "caatinga", "models_common": "comum"}
    jobs = []  # (nome, bioma, construtor, ancoras)
    for name, spec in REGISTRY.items():
        jobs.append((name, biome_of.get(spec.build.__module__.split(".")[-1], "comum"), spec.build, None))
    pil_anchors = {"anchor_head": pilot.HEAD, "anchor_torso": pilot.TORSO}
    for pose in ("sentada", "segura", "lanca"):
        jobs.append((f"PILOTO_corpo_{pose}", "piloto", (lambda p=pose: pilot.body(p)), pil_anchors))
    for opt in pilot.options():
        jobs.append((f"PILOTO_{opt}", "piloto", (lambda o=opt: pilot.options()[o]), pil_anchors))

    from tools.lowpoly import mesh as kit  # noqa: E402

    jobs.append(("PILOTO_walker", "piloto", (lambda: walker(kit)), pil_anchors))

    manifest, failed = [], []
    for name, biome, build, anchors in jobs:
        try:
            mesh = build()
            data = mesh_to_glb(mesh, name, anchors)
            (out / "modelos" / f"{name}.glb").write_bytes(data)
            lo, hi = mesh.bounds()
            manifest.append({
                "nome": name, "bioma": biome, "arquivo": f"modelos/{name}.glb",
                "triangulos": len(mesh), "bytes": len(data),
                "bbox_min": [round(float(v), 4) for v in lo], "bbox_max": [round(float(v), 4) for v in hi],
                "partes": sorted({p or "main" for p in mesh.parts}),
                "ancoras": sorted((anchors or {}).keys()),
            })
        except Exception as e:  # noqa: BLE001
            failed.append({"nome": name, "erro": repr(e)})
            print("FALHOU", name, repr(e))
    (out / "manifesto.json").write_text(
        json.dumps({"unidade": "metro", "eixos": "Y para cima, frente +z (piloto: -z)", "modelos": manifest, "falhas": failed},
                   indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{len(manifest)} exportados, {len(failed)} falhas")


if __name__ == "__main__":
    main()
