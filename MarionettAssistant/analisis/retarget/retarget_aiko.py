#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
M43 · Retarget de Aiko -> esqueleto de Marionett (VRoid).

Convierte las 276 animaciones de Aiko_animaciones.glb al esqueleto de
Marionett y escribe DOS salidas:

  1) Marionett_ar.glb      -> +276 clips (queda 277: anim_01_idle_breath + 276).
                              Usa el descanso de ESTE archivo (viene posed,
                              brazos bajos: 2 nodos difieren del VRM).
  2) Marionett_animset.glb -> biblioteca NUEVA para el mundo (AvatarWebView):
                              53 nodos planos + 276 clips, para
                              THREE.AnimationMixer(vrm.scene) — mecanismo ya
                              probado con anim_01_idle_breath.

Método (retarget local por delta de descanso):
  rotación: q_t = r_t ⊗ inv(r_s) ⊗ q_s
  caderas:  delta local -> frame del padre en mundo -> escalar k -> volver
            al frame del padre destino.  k = media de ratios torso y pierna
            (assert de coherencia <25%).
Se DESCARTAN los canales 'weights' (labios/cejas: la app, Visemas.kt) y
todo canal de rotación sin mapear (assert = 0: Aiko anima 53 huesos + Body).

Sin dependencias (python3 stdlib).  Uso:
  python3 retarget_aiko.py               # dry-run: analiza e imprime
  python3 retarget_aiko.py --apply       # escribe las dos salidas
  python3 retarget_aiko.py --apply --solo-animset
"""
import argparse
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
DEF_AIKO = "/tmp/m43/Animaciones_3D_AIKO/Aiko_animaciones.glb"
DEF_VRM = os.path.join(REPO, "MarionettAssistant/app/src/main/assets/Marionett.vrm")
DEF_AR = os.path.join(REPO, "MarionettAssistant/app/src/main/assets/Marionett_ar.glb")
DEF_ANIMSET = os.path.join(
    REPO, "MarionettAssistant/app/src/main/assets/Marionett_animset.glb")

# ── Mapa de huesos: rig de la app (Aiko) -> VRoid de Marionett ─────────────
# 23 humanoides (incluye ojos) + 30 dedos = 53.  Aiko anima exactamente
# estos 53 + 'Body' (weights) — el resto de sus272 huesos es estático.
MAP = {
    "Hips": "J_Bip_C_Hips",
    "Spine": "J_Bip_C_Spine",
    "Chest": "J_Bip_C_Chest",
    "Neck": "J_Bip_C_Neck",
    "Head": "J_Bip_C_Head",
    "LeftEye": "J_Adj_L_FaceEye",
    "RightEye": "J_Adj_R_FaceEye",
    "Shoulder.L": "J_Bip_L_Shoulder",
    "Upper_arm.L": "J_Bip_L_UpperArm",
    "Lower_arm.L": "J_Bip_L_LowerArm",
    "Hand.L": "J_Bip_L_Hand",
    "Shoulder.R": "J_Bip_R_Shoulder",
    "Upper_arm.R": "J_Bip_R_UpperArm",
    "Lower_arm.R": "J_Bip_R_LowerArm",
    "Hand.R": "J_Bip_R_Hand",
    "Upper_leg.L": "J_Bip_L_UpperLeg",
    "Lower_leg.L": "J_Bip_L_LowerLeg",
    "Foot.L": "J_Bip_L_Foot",
    "Toe.L": "J_Bip_L_ToeBase",
    "Upper_leg.R": "J_Bip_R_UpperLeg",
    "Lower_leg.R": "J_Bip_R_LowerLeg",
    "Foot.R": "J_Bip_R_Foot",
    "Toe.R": "J_Bip_R_ToeBase",
}
_FING = {"Proximal": 1, "Intermediate": 2, "Distal": 3}
for _side in ("L", "R"):
    for _b, _i in _FING.items():
        for _base in ("Thumb", "Index", "Middle", "Ring", "Little"):
            MAP[f"{_base} {_b}.{_side}"] = f"J_Bip_{_side}_{_base}{_i}"
assert len(MAP) == 53, len(MAP)


# ── GLB mínimo ──────────────────────────────────────────────────────────────
def load_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, _ver, total = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF", f"{path}: no es GLB"
    assert total == len(data), f"{path}: longitud {total} != {len(data)}"
    off, doc, binchunk = 12, None, None
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from("<I4s", data, off)
        off += 8
        chunk = data[off:off + clen]
        if ctype == b"JSON":
            doc = json.loads(chunk.decode("utf-8"))
        elif ctype == b"BIN\x00":
            binchunk = chunk
        off += clen + ((4 - clen % 4) % 4)
    assert doc is not None and binchunk is not None, f"{path}: chunks incompletos"
    return doc, binchunk


def save_glb(path, doc, binchunk):
    j = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    j += b" " * ((4 - len(j) % 4) % 4)
    b = binchunk + b"\x00" * ((4 - len(binchunk) % 4) % 4)
    total = 12 + 8 + len(j) + 8 + len(b)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(j), b"JSON") + j
    out += struct.pack("<I4s", len(b), b"BIN\x00") + b
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(out)
    os.replace(tmp, path)


# ── accessors ───────────────────────────────────────────────────────────────
_CT = {5126: ("f", 4), 5122: ("h", 2), 5123: ("H", 2), 5125: ("I", 4),
       5121: ("B", 1)}
_NT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read_accessor(doc, binchunk, idx):
    acc = doc["accessors"][idx]
    bv = doc["bufferViews"][acc["bufferView"]]
    base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    fmt, sz = _CT[acc["componentType"]]
    n = _NT[acc["type"]]
    stride = bv.get("byteStride") or sz * n
    out = []
    for i in range(acc["count"]):
        vals = struct.unpack_from("<" + str(n) + fmt, binchunk, base + i * stride)
        out.append(list(vals))
    # dequantización: Aiko guarda las rotaciones en int16 normalizado (5122)
    if acc.get("normalized"):
        if acc["componentType"] == 5122:
            out = [[max(v / 32767.0, -1.0) for v in row] for row in out]
        elif acc["componentType"] == 5123:
            out = [[v / 65535.0 for v in row] for row in out]
        else:
            raise AssertionError(
                f"normalized no soportado: componentType {acc['componentType']}")
    return out


# ── cuaterniones / matrices (puro python) ───────────────────────────────────
def qnorm(q):
    n = sum(x * x for x in q) ** 0.5
    assert n > 1e-9, "cuaternión degenerado"
    return [x / n for x in q]


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return [
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ]


def qinv(q):
    x, y, z, w = q
    n = x * x + y * y + z * z + w * w
    assert n > 1e-12
    return [-x / n, -y / n, -z / n, w / n]


def rmat(q):
    x, y, z, w = q
    return [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ]


def mmul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(3)) for j in range(3)]
            for i in range(3)]


def mvec(A, v):
    return [sum(A[i][j] * v[j] for j in range(3)) for i in range(3)]


def mT(A):
    return [[A[j][i] for j in range(3)] for i in range(3)]


def parents_of(doc):
    p = {}
    for i, n in enumerate(doc["nodes"]):
        for c in n.get("children", []):
            p[c] = i
    return p


def world_rot_chain(doc, idx, cache, p):
    if idx in cache:
        return cache[idx]
    n = doc["nodes"][idx]
    R = rmat(n.get("rotation", [0, 0, 0, 1]))
    if idx in p:
        R = mmul(world_rot_chain(doc, p[idx], cache, p), R)
    cache[idx] = R
    return R


def world_pos_chain(doc, idx, pos_cache, rot_cache, p):
    """Posición de descanso en mundo.  pos_cache y rot_cache van SEPARADOS
    (una guarda vectores, el otro matrices)."""
    if idx in pos_cache:
        return pos_cache[idx]
    n = doc["nodes"][idx]
    sc = n.get("scale", [1, 1, 1])
    assert all(abs(s - 1.0) < 1e-3 for s in sc), \
        f"scale no unitario en {n.get('name')}: {sc}"
    t = list(n.get("translation", [0, 0, 0]))
    if idx in p:
        R = world_rot_chain(doc, p[idx], rot_cache, p)
        pt = world_pos_chain(doc, p[idx], pos_cache, rot_cache, p)
        t = [pt[i] + mvec(R, t)[i] for i in range(3)]
    pos_cache[idx] = t
    return t


def dist(a, b):
    return sum((a[i] - b[i]) ** 2 for i in range(3)) ** 0.5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--aiko", default=DEF_AIKO)
    ap.add_argument("--vrm", default=DEF_VRM)
    ap.add_argument("--ar", default=DEF_AR)
    ap.add_argument("--animset", default=DEF_ANIMSET)
    ap.add_argument("--apply", action="store_true", help="escribe las salidas")
    ap.add_argument("--solo-animset", action="store_true")
    args = ap.parse_args()

    for p in (args.aiko, args.vrm, args.ar):
        assert os.path.isfile(p), f"falta archivo: {p}"

    aiko, abin = load_glb(args.aiko)
    vrm, _ = load_glb(args.vrm)
    ar, arbin = load_glb(args.ar)

    a_nodes = aiko["nodes"]
    v_nodes = vrm["nodes"]
    ar_nodes = ar["nodes"]
    a_idx = {n.get("name"): i for i, n in enumerate(a_nodes) if n.get("name")}
    v_idx = {n.get("name"): i for i, n in enumerate(v_nodes) if n.get("name")}
    ar_idx = {n.get("name"): i for i, n in enumerate(ar_nodes) if n.get("name")}

    # ── asserts de existencia del mapa en los TRES esqueletos ───────────────
    for label, idx in (("VRM", v_idx), ("AR", ar_idx)):
        missing = [t for t in MAP.values() if t not in idx]
        assert not missing, f"faltan en {label}: {missing}"
    missing_s = [s for s in MAP if s not in a_idx]
    assert not missing_s, f"faltan en Aiko: {missing_s}"

    # ── escala k de traslación (caderas) ────────────────────────────────────
    pa, pv = parents_of(aiko), parents_of(vrm)
    ca_p, ca_r, cv_p, cv_r = {}, {}, {}, {}
    a_t_h = world_pos_chain(aiko, a_idx["Hips"], ca_p, ca_r, pa)
    a_t_head = world_pos_chain(aiko, a_idx["Head"], ca_p, ca_r, pa)
    a_t_foot = world_pos_chain(aiko, a_idx["Foot.L"], ca_p, ca_r, pa)
    v_t_h = world_pos_chain(vrm, v_idx["J_Bip_C_Hips"], cv_p, cv_r, pv)
    v_t_head = world_pos_chain(vrm, v_idx["J_Bip_C_Head"], cv_p, cv_r, pv)
    v_t_foot = world_pos_chain(vrm, v_idx["J_Bip_L_Foot"], cv_p, cv_r, pv)
    r_torso = dist(v_t_h, v_t_head) / dist(a_t_h, a_t_head)
    r_pierna = dist(v_t_h, v_t_foot) / dist(a_t_h, a_t_foot)
    k = (r_torso + r_pierna) / 2.0
    assert abs(r_torso - r_pierna) / k < 0.25, (
        f"ratios incoherentes: torso={r_torso:.4f} pierna={r_pierna:.4f}")
    Rpa = world_rot_chain(aiko, pa[a_idx["Hips"]], ca_r, pa)  # padre Hips fuente
    Rpv_vrm = world_rot_chain(vrm, pv[v_idx["J_Bip_C_Hips"]], cv_r, pv)
    par_ar = parents_of(ar)
    car_r = {}
    Rpv_ar = world_rot_chain(ar, par_ar[ar_idx["J_Bip_C_Hips"]], car_r, par_ar)

    # ── estado esperado de las salidas ──────────────────────────────────────
    prev_names = [a.get("name") for a in ar.get("animations", [])]
    assert prev_names == ["anim_01_idle_breath"], (
        f"Marionett_ar.glb inesperado: {prev_names[:3]} (¿ya aplicado?)")
    skins_before = [len(s.get("joints", [])) for s in ar.get("skins", [])]
    assert all(j <= 256 for j in skins_before), skins_before

    aiko_names = [c.get("name") for c in aiko["animations"]]
    assert len(aiko_names) == 276, len(aiko_names)
    assert len(set(aiko_names)) == 276, "nombres de clip duplicados"

    # ── construcción de canales para un objetivo concreto ───────────────────
    def build_clips(t_nodes, t_idx, Rpv):
        """Retargetea los 276 clips contra el esqueleto objetivo dado."""
        clips, dropped_w, unmapped, keys = [], 0, 0, 0
        for clip in aiko["animations"]:
            channels = []
            for ch in clip["channels"]:
                tgt = ch["target"]
                path = tgt["path"]
                src_i = tgt["node"]
                src_name = a_nodes[src_i].get("name")
                if path == "weights":
                    dropped_w += 1
                    continue
                assert path in ("rotation", "translation"), path
                if src_name not in MAP:
                    unmapped += 1
                    continue
                dst_name = MAP[src_name]
                dst_i = t_idx[dst_name]
                smp = clip["samplers"][ch["sampler"]]
                assert smp.get("interpolation", "LINEAR") == "LINEAR", \
                    f"{clip['name']}: interpolación no soportada"
                times = read_accessor(aiko, abin, smp["input"])
                vals = read_accessor(aiko, abin, smp["output"])
                assert len(times) == len(vals) and len(times) > 0

                if path == "rotation":
                    r_s = a_nodes[src_i].get("rotation", [0, 0, 0, 1])
                    r_t = t_nodes[dst_i].get("rotation", [0, 0, 0, 1])
                    qi = qinv(r_s)
                    out = [qnorm(qmul(r_t, qmul(qi, q))) for q in vals]
                    atype = "VEC4"
                else:
                    assert src_name == "Hips", f"translation en {src_name}"
                    t_s = a_nodes[src_i].get("translation", [0, 0, 0])
                    t_t = t_nodes[dst_i].get("translation", [0, 0, 0])
                    out = []
                    for vv in vals:
                        d = [vv[i] - t_s[i] for i in range(3)]
                        dw = [x * k for x in mvec(Rpa, d)]
                        dl = mvec(mT(Rpv), dw)
                        out.append([t_t[i] + dl[i] for i in range(3)])
                    atype = "VEC3"
                keys += len(times)
                channels.append({"dst": dst_name, "dst_i": dst_i, "path": path,
                                 "times": times, "vals": out, "atype": atype})
            n_rot = sum(1 for c in channels if c["path"] == "rotation")
            assert n_rot >= 20, f"{clip['name']}: solo {n_rot} rotaciones"
            clips.append({"name": clip["name"], "channels": channels})
        assert unmapped == 0, f"canales de rotación sin mapear: {unmapped}"
        assert len(clips) == 276
        return clips, dropped_w, keys

    # dry-run / stats sobre el VRM (identical salvo2 descansos)
    _, dropped_w, keys = build_clips(v_nodes, v_idx, Rpv_vrm)
    print(f"clips: 276  |  keys totales: {keys}")
    print(f"k escala caderas: {k:.4f} (torso {r_torso:.4f} / "
          f"pierna {r_pierna:.4f})")
    print(f"weights descartados: {dropped_w}")

    if not args.apply:
        print("DRY-RUN: nada escrito (usa --apply para escribir).")
        return 0

    # ── empaquetador ────────────────────────────────────────────────────────
    def pack(clips, base_doc=None, base_bin=None, node_lookup=None):
        """base_doc=append (AR)  |  None=fresco (animset, node_lookup=None).
        node_lookup: callable(dst_name)->índice de node destino en la salida.
        Estructura glTF correcta: los samplers viven DENTRO de
        animation.samplers (indices LOCALES del canal), NO en raíz."""
        if base_doc is None:
            doc = {"asset": {"version": "2.0",
                             "generator": "retarget_aiko.py"},
                   "scene": 0, "scenes": [{"nodes": []}], "nodes": [],
                   "buffers": [{}], "bufferViews": [], "accessors": [],
                   "animations": []}
            bin_out = b""
            created = {}
        else:
            doc = json.loads(json.dumps(base_doc))
            bin_out = base_bin  # chunk BIN viejo (con su pad) intacto
            # la raíz 'samplers' de glTF2 es de TEXTURAS (válida); aseguro
            # que no la piso con samplers de animación
            for s in doc.get("samplers", []):
                assert "input" not in s, "samplers de animación en raíz"
        assert len(doc["buffers"]) == 1
        cur = len(bin_out)

        def add_bytes(b):
            nonlocal bin_out, cur
            apad = (4 - cur % 4) % 4
            bin_out += b"\x00" * apad
            cur += apad
            off = cur
            pad = (4 - len(b) % 4) % 4
            bin_out += b + b"\x00" * pad
            cur += len(b) + pad
            return off

        for clip in clips:
            smp_json = []
            ch_json = []
            for i, c in enumerate(clip["channels"]):
                tbytes = b"".join(struct.pack("<f", x) for row in c["times"]
                                  for x in row)
                vbytes = b"".join(struct.pack("<f", x) for row in c["vals"]
                                  for x in row)
                t_off, v_off = add_bytes(tbytes), add_bytes(vbytes)
                t_bv = len(doc["bufferViews"])
                doc["bufferViews"].append({"buffer": 0, "byteOffset": t_off,
                                           "byteLength": len(tbytes)})
                v_bv = len(doc["bufferViews"])
                doc["bufferViews"].append({"buffer": 0, "byteOffset": v_off,
                                           "byteLength": len(vbytes)})
                t_ac = len(doc["accessors"])
                doc["accessors"].append({
                    "bufferView": t_bv, "componentType": 5126,
                    "count": len(c["times"]), "type": "SCALAR",
                    "min": [min(r[0] for r in c["times"])],
                    "max": [max(r[0] for r in c["times"])],
                })
                v_ac = len(doc["accessors"])
                doc["accessors"].append({
                    "bufferView": v_bv, "componentType": 5126,
                    "count": len(c["vals"]), "type": c["atype"],
                })
                smp_json.append({"input": t_ac, "output": v_ac,
                                 "interpolation": "LINEAR"})
                if node_lookup is None:
                    # animset: node plano por destino
                    if c["dst"] not in created:
                        vn = v_nodes[v_idx[c["dst"]]]
                        nd = {"name": c["dst"]}
                        for kk in ("translation", "rotation", "scale"):
                            if kk in vn:
                                nd[kk] = vn[kk]
                        doc["nodes"].append(nd)
                        doc["scenes"][0]["nodes"].append(len(doc["nodes"]) - 1)
                        created[c["dst"]] = len(doc["nodes"]) - 1
                    target = created[c["dst"]]
                else:
                    target = node_lookup(c["dst"])
                # ÍNDICE LOCAL dentro de animation.samplers
                ch_json.append({"sampler": i,
                                "target": {"node": target, "path": c["path"]}})
            doc["animations"].append({"name": clip["name"],
                                      "samplers": smp_json,
                                      "channels": ch_json})
        doc["buffers"][0]["byteLength"] = len(bin_out)
        return doc, bin_out

    # ── salida 1: Marionett_ar.glb (277) ───────────────────────────────────
    if not args.solo_animset:
        ar_clips, dw1, _ = build_clips(ar_nodes, ar_idx, Rpv_ar)
        ar_doc, ar_bin = pack(ar_clips, base_doc=ar, base_bin=arbin,
                              node_lookup=lambda n: ar_idx[n])
        assert len(ar_doc["animations"]) == 277
        assert [c["name"] for c in ar_doc["animations"]] == \
            ["anim_01_idle_breath"] + aiko_names
        skins_now = [len(s.get("joints", [])) for s in ar_doc["skins"]]
        assert skins_now == skins_before, (skins_now, skins_before)
        assert all(j <= 256 for j in skins_now)
        for clip in ar_doc["animations"][1:]:
            for ch in clip["channels"]:
                ni = ch["target"]["node"]
                assert 0 <= ni < len(ar_doc["nodes"])
        assert ar_bin[:len(arbin)] == arbin, "el BIN original fue tocado"
        save_glb(args.ar, ar_doc, ar_bin)
        print(f"escrito: {args.ar} ({os.path.getsize(args.ar)} bytes, "
              f"{len(ar_doc['animations'])} animaciones)")

    # ── salida 2: Marionett_animset.glb (276) ──────────────────────────────
    as_clips, _, _ = build_clips(v_nodes, v_idx, Rpv_vrm)
    as_doc, as_bin = pack(as_clips, base_doc=None, base_bin=None)
    assert len(as_doc["animations"]) == 276
    assert len(as_doc["nodes"]) == 53, len(as_doc["nodes"])
    assert {n["name"] for n in as_doc["nodes"]} == set(MAP.values())
    for clip in as_doc["animations"]:
        for ch in clip["channels"]:
            assert as_doc["nodes"][ch["target"]["node"]]["name"] in MAP.values()
    save_glb(args.animset, as_doc, as_bin)
    print(f"escrito: {args.animset} ({os.path.getsize(args.animset)} bytes, "
          f"{len(as_doc['animations'])} animaciones, "
          f"{len(as_doc['nodes'])} nodos)")

    # ── verificación final releyendo lo escrito ────────────────────────────
    def check_anim_structure(doc, n_expected):
        assert len(doc["animations"]) == n_expected
        for s in doc.get("samplers", []):  # raíz = solo texturas
            assert "input" not in s, "sampler de animación en la raíz"
        for a in doc["animations"]:
            ns = len(a["samplers"])
            assert ns > 0, f"clip {a.get('name')} sin samplers"
            for ch in a["channels"]:
                assert ch["sampler"] < ns, (
                    f"{a.get('name')}: sampler local {ch['sampler']} >= {ns}")
                assert 0 <= ch["target"]["node"] < len(doc["nodes"])
                for k in ("input", "output"):
                    assert a["samplers"][ch["sampler"]][k] < len(doc["accessors"])

    if not args.solo_animset:
        ar2, _ = load_glb(args.ar)
        check_anim_structure(ar2, 277)
        assert [a.get("name") for a in ar2["animations"]] == \
            ["anim_01_idle_breath"] + aiko_names
        assert [len(s.get("joints", [])) for s in ar2["skins"]] == skins_before
    as2, _ = load_glb(args.animset)
    check_anim_structure(as2, 276)
    assert len(as2["nodes"]) == 53
    print("OK: verificación final (AR=277, animset=276, skins [4,93,44]).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
