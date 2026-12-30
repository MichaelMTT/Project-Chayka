"""Packs the parts of MakeHuman that the coach creator and drawn portraits use.

    python packaging/heads.py <makehuman checkout> <system assets folder>

Both are CC0 (see docs/ASSETS.md). Writes src/renderer/sim/heads/data. Needs numpy and Pillow, and is
only run when the heads change: the result is committed.
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

repo, system = sys.argv[1:3]
D = os.path.join(repo, "makehuman", "data")
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "renderer", "sim", "heads", "data")
os.makedirs(OUT, exist_ok=True)


def read_obj(path):
    v, t, f, groups, g = [], [], [], [], ""
    for line in open(path, encoding="utf8", errors="ignore"):
        a = line.split()
        if not a:
            continue
        if a[0] == "v":
            v.append([float(x) for x in a[1:4]])
        elif a[0] == "vt":
            t.append([float(x) for x in a[1:3]])
        elif a[0] == "g":
            g = a[1]
        elif a[0] == "f":
            c = [tuple(int(y or 0) - 1 for y in (x.split("/") + ["0"])[:2]) for x in a[1:]]
            for i in range(1, len(c) - 1):
                f.append((c[0], c[i], c[i + 1]))
                groups.append(g)
    return np.array(v), np.array(t), np.array(f), np.array(groups)


V, T, F, G = read_obj(D + "/3dobjs/base.obj")


def target(name):
    out = np.zeros_like(V)
    a = [l.split() for l in open(f"{D}/targets/{name}.target", encoding="utf8") if l.strip() and l[0] != "#"]
    for i, x, y, z in a:
        out[int(i)] = float(x), float(y), float(z)
    return out


class Wear:
    """A mesh that follows the body: each vertex hangs on three of the body's."""

    def __init__(self, folder):
        path = glob.glob(folder + "/*.mhclo")[0]
        self.refs, self.off, self.scale, self.hides, mode = [], [], [None] * 3, set(), ""
        for line in open(path, encoding="utf8", errors="ignore"):
            a = line.split()
            if not a or a[0][0] == "#":
                continue
            if a[0] == "obj_file":
                self.obj = a[1]
            elif a[0] in ("x_scale", "y_scale", "z_scale"):
                self.scale["xyz".index(a[0][0])] = [int(a[1]), int(a[2]), float(a[3])]
            elif a[0] == "verts":
                mode = "v"
            elif a[0] == "delete_verts":
                mode = "d"
            elif not a[0].isdigit():
                continue  # some files name the material in the middle of the list
            elif mode == "v":
                one = len(a) == 1
                self.refs.append([int(a[0]), 0, 0, 1, 0, 0] if one else [*map(int, a[:3]), *map(float, a[3:6])])
                self.off.append([0, 0, 0] if one else [float(x) for x in a[6:9]])
            elif mode == "d":
                i = 0
                while i < len(a):
                    if i + 2 < len(a) and a[i + 1] == "-":
                        self.hides.update(range(int(a[i]), int(a[i + 2]) + 1))
                        i += 3
                    else:
                        self.hides.add(int(a[i]))
                        i += 1
        self.refs, self.off = np.array(self.refs), np.array(self.off)
        _, self.uv, self.faces, _ = read_obj(os.path.join(folder, self.obj))

    def fit(self, p):
        i, w = self.refs[:, :3].astype(int), self.refs[:, 3:]
        k = [abs(p[s[0], a] - p[s[1], a]) / s[2] if s else 1 for a, s in enumerate(self.scale)]
        return (p[i] * w[:, :, None]).sum(1) + self.off * k


# Shapes. `macro` ones are mixed by build and age, the others are sliders from -1 to 1.
macro = {}
for sex, s in (("male", "m"), ("female", "f")):
    for age in ("young", "old"):
        for e, n in (("a", "caucasian"), ("b", "african"), ("c", "asian")):
            macro[f"{s}-{e}-{age}"] = f"macrodetails/{n}-{sex}-{age}"
        for m in ("averagemuscle", "maxmuscle"):
            for w in ("averageweight", "maxweight", "minweight"):
                macro[f"{s}-{m[:3]}-{w[:3]}-{age}"] = f"macrodetails/universal-{sex}-{age}-{m}-{w}"
both = lambda s: [s.replace("*", "l"), s.replace("*", "r")]
details = {
    "width": (["head/head-scale-horiz-decr"], ["head/head-scale-horiz-incr"]),
    "jaw": (["chin/chin-bones-decr", "head/head-invertedtriangular"], ["chin/chin-bones-incr", "head/head-square"]),
    "chin": (["chin/chin-height-decr"], ["chin/chin-height-incr"]),
    "chinWidth": (["chin/chin-width-decr"], ["chin/chin-width-incr"]),
    "cheeks": (both("cheek/*-cheek-bones-decr"), both("cheek/*-cheek-bones-incr")),
    "fullness": (["head/head-fat-decr"] + both("cheek/*-cheek-volume-decr"), ["head/head-fat-incr"] + both("cheek/*-cheek-volume-incr")),
    "forehead": (["forehead/forehead-scale-vert-decr"], ["forehead/forehead-scale-vert-incr"]),
    "eyes": (both("eyes/*-eye-scale-decr"), both("eyes/*-eye-scale-incr")),
    "gap": (both("eyes/*-eye-trans-in"), both("eyes/*-eye-trans-out")),
    "tilt": (both("eyes/*-eye-corner2-down"), both("eyes/*-eye-corner2-up")),
    "lids": (both("eyes/*-eye-height2-incr"), both("eyes/*-eye-height2-decr")),
    "arch": (["eyebrows/eyebrows-angle-down"], ["eyebrows/eyebrows-angle-up"]),
    "noseWidth": (["nose/nose-scale-horiz-decr"], ["nose/nose-scale-horiz-incr"]),
    "noseLength": (["nose/nose-scale-vert-decr"], ["nose/nose-scale-vert-incr"]),
    "noseTip": (["nose/nose-point-down"], ["nose/nose-point-up"]),
    "noseBridge": (["nose/nose-hump-decr"], ["nose/nose-hump-incr"]),
    "mouth": (["mouth/mouth-scale-horiz-decr"], ["mouth/mouth-scale-horiz-incr"]),
    "lips": (["mouth/mouth-lowerlip-height-decr", "mouth/mouth-upperlip-height-decr"], ["mouth/mouth-lowerlip-height-incr", "mouth/mouth-upperlip-height-incr"]),
    "smile": (["mouth/mouth-angles-down"], ["expression/units/caucasian/mouth-corner-puller"]),
    "ears": (both("ears/*-ear-scale-decr"), both("ears/*-ear-scale-incr")),
    "earsOut": (both("ears/*-ear-wing-decr"), both("ears/*-ear-wing-incr")),
    "neck": (["neck/neck-scale-horiz-decr"], ["neck/neck-scale-horiz-incr", "neck/neck-scale-depth-incr"]),
}
shapes = {k: target(v) for k, v in macro.items()}
for k, (less, more) in details.items():
    shapes[k + "-"] = sum(target(x) for x in less)
    shapes[k + "+"] = sum(target(x) for x in more)

rest = V + shapes["m-a-young"]
top = rest[F[G == "body"][:, :, 0].ravel()][:, 1].max()
CUT = top - 7.2
wears = {
    "eye": "eyes/high-poly", "lash": "eyelashes/eyelashes01",
    "suit": "clothes/male_elegantsuit01", "sweater": "clothes/male_casualsuit02",
    **{"brow" + n: "eyebrows/eyebrow0" + n for n in ("01", "04", "08", "09", "12")},
    **{h: "hair/" + h for h in ("ponytail01", "long01")},
}
wears = {k: Wear(os.path.join(system, v) if os.path.isdir(os.path.join(system, v)) else os.path.join(D, v)) for k, v in wears.items()}

body = F[G == "body"]
body = body[(rest[body[:, :, 0]][:, :, 1] > CUT).all(1)]
used = set(body[:, :, 0].ravel())
for w in wears.values():
    p = w.fit(rest)
    w.faces = w.faces[(p[w.faces[:, :, 0]][:, :, 1] > CUT).all(1)]
    keep = np.unique(w.faces[:, :, 0])
    used.update(w.refs[keep, :3].astype(int).ravel())
    for s in w.scale:
        if s:
            used.update(s[:2])
used = np.array(sorted(used))
new = np.full(len(V), -1)
new[used] = np.arange(len(used))

blob, head = bytearray(), {"shapes": {}, "wears": {}}


def put(a, kind):
    a = np.ascontiguousarray(a, kind)
    while len(blob) % 4:
        blob.append(0)
    at = len(blob)
    blob.extend(a.tobytes())
    return [kind, at, a.size]


def corners(faces, uv):
    u, ix = np.unique(faces.reshape(-1, 2), axis=0, return_inverse=True)
    return u[:, 0], uv[u[:, 1]], ix.reshape(-1)


def uvs(t):
    return put(np.clip(t, 0, 1) * 65535, "<u2")


head["count"] = len(used)
head["base"] = put(V[used], "<f4")
head["rest"] = put(rest[used], "<f4")
ear = np.abs(target("ears/l-ear-scale-incr") + target("ears/r-ear-scale-incr")).sum(1)
head["ear"] = put(np.clip(ear[used] / ear.max() * 4, 0, 1) * 255, "<u1")
for k, d in shapes.items():
    d = d[used]
    on = np.nonzero(np.abs(d).sum(1) > 4e-4)[0]
    size = max(1e-6, np.abs(d).max())
    head["shapes"][k] = {"size": size, "at": put(on, "<u2"), "by": put(np.round(d[on] / size * 32767), "<i2")}
v, t, ix = corners(body, T)
hide = np.zeros(len(V), int)
for bit, k in enumerate(("suit", "sweater")):
    hide[[x for x in wears[k].hides if x < len(V)]] |= 1 << bit
tri = hide[body[:, :, 0]]
head["body"] = {"v": put(new[v], "<u2"), "uv": uvs(t), "i": put(ix, "<u2"), "hide": put(tri[:, 0] | tri[:, 1] | tri[:, 2], "<u1")}
for k, w in wears.items():
    v, t, ix = corners(w.faces, w.uv)
    keep, at = np.unique(v, return_inverse=True)
    head["wears"][k] = {
        "refs": put(new[w.refs[keep, :3].astype(int)], "<u2"), "w": put(w.refs[keep, 3:], "<f4"), "off": put(w.off[keep], "<f4"),
        "scale": [s and [int(new[s[0]]), int(new[s[1]]), s[2]] for s in w.scale],
        "v": put(at, "<u2"), "uv": uvs(t % 1 if k not in ("eye",) else t), "i": put(ix, "<u2"),
    }
text = json.dumps(head, separators=(",", ":")).encode()
text += b" " * (-len(text) % 4)
with open(OUT + "/heads.bin", "wb") as f:
    f.write(len(text).to_bytes(4, "little") + text + bytes(blob))


SKIN = (1240, 340, 2048, 1780)  # the head and neck on a 2048 skin picture


def picture(path, name, size, quality=82, box=None):
    im = Image.open(path)
    im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
    if box:
        im = im.crop(box)
    if max(im.size) > size:
        im = im.resize((size, round(size * im.size[1] / im.size[0])), Image.LANCZOS)
    im.save(f"{OUT}/{name}.webp", quality=quality, alpha_quality=88, method=6, exact=True)


one = lambda p: glob.glob(os.path.join(system, p))[0]
for age in ("young", "middleage", "old"):
    picture(one(f"skins/{age}_caucasian_male/*.png"), age + "-light", 1536, 86, SKIN)
    picture(one(f"skins/{age}_african_male/*.png"), age + "-dark", 1536, 86, SKIN)
    picture(one(f"skins/{age}_caucasian_female/*.png"), age + "-light-f", 1536, 86, SKIN)
    picture(one(f"skins/{age}_african_female/*.png"), age + "-dark-f", 1536, 86, SKIN)
picture(one("eyes/materials/brown_eye.png"), "eye", 512, 88)
picture(one("eyelashes/eyelashes01/*.png"), "lash", 256)
picture(one("clothes/male_elegantsuit01/*_diffuse.png"), "suit", 1024)
for n in ("01", "04", "08", "09", "12"):
    picture(one(f"eyebrows/eyebrow0{n}/*.png"), "brow" + n, 512)
for h in ("ponytail01", "long01"):
    picture(one(f"hair/{h}/*_diffuse.png"), h, 1024, 80)
n = lambda p: sum(os.path.getsize(x) for x in glob.glob(OUT + p)) // 1024
print("vertices", len(used), "faces", len(body), "KB", n("/heads.bin"), n("/*.webp"))
eye = wears["eye"].fit(rest)
print("eye", eye.mean(0), "top", top, "x", np.abs(eye[:, 0]).mean(), "size", eye.max(0), eye.min(0))
for l in ("ears/l-ear-scale-incr", "nose/nose-point-up", "chin/chin-height-incr", "mouth/mouth-scale-horiz-incr"):
    d = np.abs(target(l)).sum(1); q = rest[d > d.max() * 0.5]; print(l, q.min(0).round(2), q.max(0).round(2))
