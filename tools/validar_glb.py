"""Valida os .glb: python -X utf8 validar.py <pasta_de_saida>"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

out = Path(sys.argv[1])
man = json.loads((out / "manifesto.json").read_text(encoding="utf-8"))
bad = 0
for m in man["modelos"]:
    errs = []
    d = (out / m["arquivo"]).read_bytes()
    magic, ver, total = struct.unpack_from("<III", d, 0)
    if magic != 0x46546C67 or ver != 2 or total != len(d):
        errs.append("cabecalho")
    jl, jt = struct.unpack_from("<II", d, 12)
    if jt != 0x4E4F534A or jl % 4:
        errs.append("chunk JSON")
    g = json.loads(d[20:20 + jl])
    bo = 20 + jl
    bl, bt = struct.unpack_from("<II", d, bo)
    if bt != 0x004E4942 or bl % 4 or bo + 8 + bl != len(d):
        errs.append("chunk BIN")
    blob = d[bo + 8:bo + 8 + bl]
    if g["buffers"][0]["byteLength"] != bl:
        errs.append("buffer length")
    tris = 0
    lo = np.full(3, 1e9)
    hi = np.full(3, -1e9)
    for me in g["meshes"]:
        for p in me["primitives"]:
            cnts = set()
            for k, ai in p["attributes"].items():
                a = g["accessors"][ai]
                bv = g["bufferViews"][a["bufferView"]]
                if bv["byteOffset"] % 4 or a["componentType"] != 5126:
                    errs.append("alinh " + k)
                if bv["byteOffset"] + bv["byteLength"] > bl or bv["byteLength"] != a["count"] * 12:
                    errs.append("view " + k)
                cnts.add(a["count"])
                arr = np.frombuffer(blob, "<f4", a["count"] * 3, bv["byteOffset"]).reshape(-1, 3)
                if not np.isfinite(arr).all():
                    errs.append("nan " + k)
                if k == "POSITION":
                    if not (np.allclose(arr.min(0), a["min"]) and np.allclose(arr.max(0), a["max"])):
                        errs.append("minmax")
                    lo = np.minimum(lo, arr.min(0))
                    hi = np.maximum(hi, arr.max(0))
                if k == "NORMAL" and not np.allclose(np.linalg.norm(arr, axis=1), 1, atol=1e-4):
                    errs.append("normal")
            if len(cnts) != 1 or list(cnts)[0] % 3:
                errs.append("contagens")
            tris += list(cnts)[0] // 3
    if tris != m["triangulos"]:
        errs.append(f"tris {tris}!={m['triangulos']}")
    if not (np.allclose(lo, m["bbox_min"], atol=1e-3) and np.allclose(hi, m["bbox_max"], atol=1e-3)):
        errs.append("bbox manifesto")
    if errs:
        bad += 1
        print("ERRO", m["nome"], errs)
print(f"{len(man['modelos'])} arquivos, {bad} com erro, {len(man['falhas'])} falhas na exportacao")
sys.exit(1 if bad else 0)
