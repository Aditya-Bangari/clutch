"""
Clutch — gold AK hero asset, built 100% procedurally (no third-party art).

Run headless:
  blender -b --factory-startup -P build_ak47.py -- <out_dir> [preview|final]

Coordinates: traced side-profile in "px" (x right = towards stock, y down),
converted with P(). Muzzle at x≈0, stock end at x≈10.8 units. Y is depth.
Our own patterns (girih strapwork + spiral scrollwork) are generated with numpy.
"""
import math
import os
import sys
from math import radians

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(globals().get("__file__", "build_ak47.py")))
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
# All renders live in one shared folder on the Desktop (versioned names, never overwritten)
OUT = argv[0] if argv else os.path.join(os.path.expanduser("~"), "Desktop", "renders")
VERSION = "v6"
MODE = argv[1] if len(argv) > 1 else "preview"
# LIVE = run inside an open Blender (via the MCP server): build into our own
# scene and leave the user's other scenes alone.
LIVE = not bpy.app.background

# ---------------------------------------------------------------- scene reset
if LIVE:
    scene = bpy.data.scenes.get("AK_Hero") or bpy.data.scenes.new("AK_Hero")
    bpy.context.window.scene = scene
    for ob in list(scene.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
else:
    scene = bpy.context.scene
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
coll = scene.collection

root = bpy.data.objects.new("AK_root", None)
coll.objects.link(root)


def P(px, py):
    return ((px - 20) / 100.0, -(py - 232) / 100.0)


def link(ob, mat=None):
    coll.objects.link(ob)
    ob.parent = root
    if mat is not None:
        ob.data.materials.append(mat)
    return ob


def bevel(ob, width=0.025, seg=3, angle=30):
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width = width
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = radians(angle)
    m.harden_normals = True
    return m


def prism(name, pts_px, thick, mat, bev=0.025, seg=3, yoff=0.0, taper=None):
    """Extrude a side-profile polygon along Y.
    taper=(px0, px1, s0, s1): scale thickness from s0 at x=px0 to s1 at x=px1."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, yoff - thick / 2, z)) for x, z in (P(*p) for p in pts_px)]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, thick, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if taper:
        x0, x1 = P(taper[0], 0)[0], P(taper[1], 0)[0]
        for v in bm.verts:
            t = min(max((v.co.x - x0) / (x1 - x0), 0), 1)
            s = taper[2] + (taper[3] - taper[2]) * t
            v.co.y = yoff + (v.co.y - yoff) * s
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    ob = link(bpy.data.objects.new(name, me), mat)
    if bev:
        bevel(ob, bev, seg)
    return ob


def cyl(name, x0px, x1px, zpx, r, mat, seg=48, yoff=0.0, bev=0.01):
    """Cylinder along X between two px x-positions at height zpx."""
    (x0, z), (x1, _) = P(x0px, zpx), P(x1px, zpx)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=x1 - x0)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=((x0 + x1) / 2, yoff, z))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    ob = link(bpy.data.objects.new(name, me), mat)
    if bev:
        bevel(ob, bev, 2, 40)
    return ob


def rivet(name, xpx, ypx, ysurf, mat, r=0.035):
    x, z = P(xpx, ypx)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=r)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(1, 0.45, 1))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, ysurf, z))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    return link(bpy.data.objects.new(name, me), mat)


def tube_curve(name, pts_px, radius, mat, yoff=0.0):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 4
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts_px) - 1)
    for p, (px, py) in zip(sp.points, pts_px):
        x, z = P(px, py)
        p.co = (x, yoff, z, 1)
    ob = bpy.data.objects.new(name, cu)
    coll.objects.link(ob)
    ob.parent = root
    cu.materials.append(mat)
    return ob


def qbez(p0, p1, p2, n):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c = (1 - t) ** 2, 2 * (1 - t) * t, t * t
        out.append((a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]))
    return out


def smooth_round(pts, r=6, n=4):
    """Round polygon corners (px) — fillet each vertex with a small arc."""
    out = []
    m = len(pts)
    for i in range(m):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[(i + 1) % m])
        a, b = (p0 - p1), (p2 - p1)
        la, lb = a.length, b.length
        rr = min(r, la / 2.2, lb / 2.2)
        if rr < 0.5:
            out.append(tuple(p1))
            continue
        s, e = p1 + a.normalized() * rr, p1 + b.normalized() * rr
        for k in range(n + 1):
            t = k / n
            q = (1 - t) ** 2 * s + 2 * (1 - t) * t * p1 + t * t * e
            out.append((q.x, q.y))
    return out


# ---------------------------------------------------------------- patterns
TEX_DIR = os.path.join(HERE, "textures")


def make_image(name, arr):
    """Write the pattern to textures/<name>.png and load it back from disk."""
    os.makedirs(TEX_DIR, exist_ok=True)
    path = os.path.join(TEX_DIR, f"{name}.png")
    h, w = arr.shape
    tmp = bpy.data.images.new(name + "_tmp", w, h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = arr
    tmp.pixels.foreach_set(rgba.ravel())
    tmp.filepath_raw = path
    tmp.file_format = "PNG"
    tmp.save()
    bpy.data.images.remove(tmp)
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = "Non-Color"
    return img


def strap(d, r, w):
    """Rounded strap profile: 1 on the line, falling off to 0 at width w."""
    return np.clip(1 - np.abs(d - r) / w, 0, 1) ** 0.6


def girih_pattern(size=1024, tiles=4):
    """Interlaced 8-point-star (khatam) strapwork — classic public-domain geometry."""
    y, x = np.mgrid[0:size, 0:size] / size * tiles
    h = np.zeros((size, size), dtype=np.float32)
    s2 = math.sqrt(2)
    # big interlaced 8-point stars on the grid, small stars at the junctions
    for off, r_big, r_in, w in ((0.0, 0.27, 0.12, 0.028), (0.5, 0.13, 0.0, 0.022)):
        u = (x + off) % 1 - 0.5
        v = (y + off) % 1 - 0.5
        ax, ay = np.abs(u), np.abs(v)
        sq = np.maximum(ax, ay)
        dia = (ax + ay) / s2
        h = np.maximum(h, strap(sq, r_big, w))
        h = np.maximum(h, strap(dia, r_big, w))
        if r_in:
            star = np.minimum(sq, dia)
            h = np.maximum(h, 0.85 * strap(star, r_in, 0.022))
        h = np.maximum(h, 0.9 * np.clip(1 - np.hypot(u, v) / 0.035, 0, 1))
    # fine stippling in the fields, like hand-punched leather
    dots = (np.sin(x * math.pi * 2 * 22) * np.sin(y * math.pi * 2 * 22)) > 0.92
    h = np.maximum(h, dots * 0.25)
    return h.astype(np.float32)


def scroll_pattern(size=1024, tiles=4):
    """Arabesque-style vine scroll: a wavy stem with curls budding off it,
    alternating up/down — our own procedural take on classic scrollwork."""
    y, x = np.mgrid[0:size, 0:size] / size * tiles
    u = x % 1 - 0.5
    v = y % 1 - 0.5
    h = np.zeros_like(u, dtype=np.float32)
    # stem: continuous sine across tiles
    stem = 0.16 * np.sin(2 * math.pi * x)
    h = np.maximum(h, strap(v, stem, 0.045) * 1.0)
    for cxp, cyp, flip in ((-0.25, 0.16, 1), (0.25, -0.16, -1)):
        du, dv = u - cxp, (v - cyp) * flip
        r = np.hypot(du, dv) + 1e-4
        th = np.arctan2(dv, du)
        a = (th + 3.2 * np.log(r)) / (2 * math.pi)
        d = np.abs((a % 1) - 0.5)
        curl = np.clip(1 - d / 0.11, 0, 1) ** 0.7
        mask = np.clip((0.27 - r) / 0.03, 0, 1) * np.clip((r - 0.02) / 0.02, 0, 1)
        h = np.maximum(h, curl * mask)
        # teardrop leaf opposite each curl
        lu, lv = u + cxp * 0.2, (v + cyp * 1.6) * flip
        leaf = np.clip(1 - np.hypot(lu * 1.8, lv) / 0.09, 0, 1) ** 0.5
        h = np.maximum(h, leaf * 0.85)
    # border rail top & bottom of each tile row
    h = np.maximum(h, 0.7 * strap(np.abs(v), 0.47, 0.015))
    return h.astype(np.float32)


GIRIH = make_image("girih", girih_pattern())
SCROLL = make_image("scroll", scroll_pattern())


# ---------------------------------------------------------------- materials
def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links


def proj_coords(nodes, links, scale):
    """Side projection: object (x, z) → texture (u, v)."""
    tc = nodes.new("ShaderNodeTexCoord")
    sep = nodes.new("ShaderNodeSeparateXYZ")
    comb = nodes.new("ShaderNodeCombineXYZ")
    mp = nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (scale, scale, 1)
    links.new(tc.outputs["Object"], sep.inputs[0])
    links.new(sep.outputs["X"], comb.inputs["X"])
    links.new(sep.outputs["Z"], comb.inputs["Y"])
    links.new(comb.outputs[0], mp.inputs["Vector"])
    return mp.outputs[0]


def gold_mat(name, engrave=None, scale=1.0, rough=0.2):
    m, n, l = new_mat(name)
    bsdf = n["Principled BSDF"]
    gold = (1.0, 0.62, 0.19, 1)
    bsdf.inputs["Base Color"].default_value = gold
    bsdf.inputs["Metallic"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = rough
    # brushed micro-variation
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 180
    noise.inputs["Detail"].default_value = 4
    rmap = n.new("ShaderNodeMapRange")
    rmap.inputs["To Min"].default_value = rough - 0.05
    rmap.inputs["To Max"].default_value = rough + 0.08
    l.new(noise.outputs["Fac"], rmap.inputs["Value"])
    l.new(rmap.outputs["Result"], bsdf.inputs["Roughness"])
    if engrave is not None:
        tex = n.new("ShaderNodeTexImage")
        tex.image = engrave
        l.new(proj_coords(n, l, scale), tex.inputs["Vector"])
        bump = n.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.4
        bump.inputs["Distance"].default_value = 0.02
        l.new(tex.outputs["Color"], bump.inputs["Height"])
        l.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        # grooves slightly darker/rougher (patina in the engraving)
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (0.55, 0.33, 0.10, 1)
        mix.inputs["B"].default_value = gold
        l.new(tex.outputs["Color"], mix.inputs["Factor"])
        l.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return m


def wood_mat(name, scale=0.5, inlay=True):
    """Dark lacquered walnut with inlaid gold girih strapwork."""
    m, n, l = new_mat(name)
    bsdf = n["Principled BSDF"]
    # walnut grain: stretched wave + noise, running along the rifle
    tc = n.new("ShaderNodeTexCoord")
    mp = n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.6, 6.0, 6.0)
    l.new(tc.outputs["Object"], mp.inputs["Vector"])
    wave = n.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    wave.inputs["Scale"].default_value = 4.0
    wave.inputs["Distortion"].default_value = 6.0
    wave.inputs["Detail"].default_value = 3.0
    wave.inputs["Detail Scale"].default_value = 1.5
    l.new(mp.outputs[0], wave.inputs["Vector"])
    grain = n.new("ShaderNodeValToRGB")
    grain.color_ramp.elements[0].color = (0.035, 0.012, 0.005, 1)
    grain.color_ramp.elements[1].color = (0.15, 0.06, 0.022, 1)
    l.new(wave.outputs["Fac"], grain.inputs["Fac"])
    # inlay mask from the girih pattern
    tex = n.new("ShaderNodeTexImage")
    tex.image = GIRIH
    l.new(proj_coords(n, l, scale), tex.inputs["Vector"])
    mask = n.new("ShaderNodeMapRange")
    mask.inputs["From Min"].default_value = 0.72 if inlay else 2.0  # 2.0 = mask always 0
    mask.inputs["From Max"].default_value = 0.82 if inlay else 3.0
    l.new(tex.outputs["Color"], mask.inputs["Value"])
    col = n.new("ShaderNodeMix")
    col.data_type = "RGBA"
    col.inputs["B"].default_value = (1.0, 0.62, 0.19, 1)
    l.new(mask.outputs["Result"], col.inputs["Factor"])
    l.new(grain.outputs["Color"], col.inputs["A"])
    l.new(col.outputs["Result"], bsdf.inputs["Base Color"])
    l.new(mask.outputs["Result"], bsdf.inputs["Metallic"])
    rough = n.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.42
    rough.inputs["To Max"].default_value = 0.2
    l.new(mask.outputs["Result"], rough.inputs["Value"])
    l.new(rough.outputs["Result"], bsdf.inputs["Roughness"])
    bsdf.inputs["Coat Weight"].default_value = 0.35
    bsdf.inputs["Coat Roughness"].default_value = 0.12
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.02
    l.new(mask.outputs["Result"], bump.inputs["Height"])
    l.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def plain_mat(name, color, rough=0.4, metal=0.0, coat=0.0):
    m, n, _ = new_mat(name)
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = color
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    return m


GOLD = gold_mat("Gold", rough=0.16)
GOLD_SATIN = gold_mat("GoldSatin", rough=0.3)
# Engraving only where a craftsman would put it: framed panels, not tiled everywhere
GOLD_SCROLL = gold_mat("GoldScroll", SCROLL, scale=1.2, rough=0.22)
GOLD_GIRIH = gold_mat("GoldGirih", GIRIH, scale=1.1, rough=0.22)
WOOD = wood_mat("Walnut", inlay=False)
BAKELITE = plain_mat("Bakelite", (0.06, 0.025, 0.018, 1), rough=0.32, coat=0.4)
DARK = plain_mat("DarkSteel", (0.02, 0.02, 0.022, 1), rough=0.5, metal=1.0)


def frame(name, pts_px, yoff, r=0.012):
    """Raised gold bead around an engraved panel."""
    ob = tube_curve(name, pts_px + [pts_px[0]], r, GOLD, yoff=yoff)
    return ob


# ---------------------------------------------------------------- the rifle
RW = 0.46  # receiver width (depth)
FACE = -RW / 2  # camera-facing side (camera sits at -Y)

# Proportions follow a real AK-pattern rifle: barrel section ~43%,
# receiver ~30%, stock ~27% of overall length.

# Receiver body
prism("Receiver", smooth_round(
    [(548, 224), (900, 224), (900, 306), (884, 314), (566, 314), (548, 296)], 5),
    RW, GOLD_SATIN, bev=0.035, seg=4)
# Top cover (dust cover) — rounded top
prism("TopCover", smooth_round(
    [(598, 228), (598, 206), (612, 198), (872, 202), (894, 212), (894, 228)], 7),
    RW * 0.92, GOLD, bev=0.09, seg=6)
# Rear sight block + leaf
prism("RearSightBlock", smooth_round(
    [(540, 224), (540, 200), (552, 190), (600, 188), (600, 224)], 5), RW * 0.7, GOLD, bev=0.04)
prism("RearSightLeaf", [(552, 190), (602, 186), (602, 181), (556, 184)], RW * 0.45, GOLD, bev=0.008, seg=2)
# Engraved side panel with a raised frame (the one "skin" moment on the metal)
panel = smooth_round([(600, 262), (698, 262), (698, 302), (600, 302)], 6)
prism("EngravedPanel", panel, 0.012, GOLD_SCROLL, bev=0.004, seg=2, yoff=FACE - 0.006)
frame("PanelFrame", panel, FACE - 0.012)
# Selector lever (right side): pivots at the rear, sweeps forward
prism("Selector", smooth_round([(706, 244), (850, 252), (854, 263), (706, 255)], 3),
      0.03, GOLD, bev=0.008, seg=2, yoff=FACE - 0.012)
# Charging handle
cyl("ChargingRod", 846, 872, 238, 0.03, GOLD, yoff=FACE - 0.035)
cyl("ChargingKnob", 866, 884, 238, 0.05, GOLD, yoff=FACE - 0.05)
# Ejection port shadow + trunnion rivets
prism("EjectionPort", [(772, 232), (846, 232), (846, 242), (772, 242)], 0.01, DARK, bev=0, yoff=FACE - 0.002)
for i, (rx, ry) in enumerate([(570, 240), (570, 284), (742, 296), (772, 296), (860, 296)]):
    rivet(f"Rivet{i}", rx, ry, FACE - 0.004, GOLD)

# Barrel group
cyl("Barrel", 30, 560, 232, 0.085, GOLD, seg=64)
cyl("MuzzleNut", 16, 56, 232, 0.11, GOLD, seg=64, bev=0.015)
cyl("MuzzleThread", 56, 66, 232, 0.095, GOLD, seg=64, bev=0.005)
# Front sight block: wide at the barrel, narrowing up to the sight
prism("FrontSightBase", smooth_round(
    [(64, 248), (64, 224), (80, 210), (116, 210), (132, 224), (140, 258), (122, 270), (80, 264)], 8),
    0.24, GOLD, bev=0.05, seg=4)
# Hood: a ring open at the top, around the post
hood = [(98 + 20 * math.cos(math.radians(a)), 188 - 20 * math.sin(math.radians(a)))
        for a in range(120, 421, 6)]
tube_curve("FrontSightHood", hood, 0.045, GOLD)
prism("FrontSightPost", smooth_round([(95, 212), (95, 180), (101, 180), (101, 212)], 2),
      0.04, GOLD, bev=0.008, seg=2)
# Gas block: the AK's classic slanted front
prism("GasBlock", smooth_round(
    [(268, 182), (302, 182), (302, 250), (242, 250), (242, 240)], 6),
    0.26, GOLD, bev=0.05, seg=4)
cyl("GasTube", 296, 560, 194, 0.10, GOLD, seg=48)
cyl("CleaningRod", 64, 400, 266, 0.03, GOLD, seg=24, bev=0.005)
cyl("BayonetLug", 150, 176, 258, 0.045, GOLD, seg=24)

# Handguards — lacquered walnut, rounded like real furniture
prism("UpperHandguard", smooth_round([(322, 176), (540, 174), (540, 212), (322, 210)], 14),
      0.36, WOOD, bev=0.13, seg=6)
prism("LowerHandguard", smooth_round(
    [(322, 214), (598, 214), (598, 300), (560, 307), (470, 309), (380, 303), (336, 292), (322, 276)], 16),
    0.56, WOOD, bev=0.16, seg=6, taper=(322, 598, 0.9, 1.0))
prism("HandguardRetainer", smooth_round([(310, 170), (322, 170), (322, 292), (310, 292)], 4),
      0.58, GOLD, bev=0.03, seg=3)

# Magazine — curved banana, polished gold, ribbed sides + floor plate
front = qbez((602, 306), (598, 440), (508, 548), 20)
back = qbez((704, 306), (708, 452), (610, 568), 20)
mag_pts = front + list(reversed(back))
prism("Magazine", mag_pts, 0.32, GOLD, bev=0.04, seg=4)
for i, t in enumerate((0.22, 0.48, 0.74)):  # stamped reinforcing ribs, follow the curve
    a = 1 - t
    fx = a * a * 602 + 2 * a * t * 598 + t * t * 508
    fy = a * a * 306 + 2 * a * t * 440 + t * t * 548
    bx = a * a * 704 + 2 * a * t * 708 + t * t * 610
    by = a * a * 306 + 2 * a * t * 452 + t * t * 568
    tube_curve(f"MagRib{i}", [(fx + 14, fy + 2), (bx - 14, by + 2)], 0.018, GOLD, yoff=-0.165)
prism("MagFloorPlate", smooth_round([(500, 540), (516, 538), (622, 560), (614, 580), (498, 556)], 4),
      0.36, GOLD, bev=0.02, seg=3)
prism("MagLip", smooth_round([(600, 300), (706, 300), (706, 314), (600, 314)], 3), 0.34, GOLD, bev=0.015)

# Trigger guard + trigger + mag release
tube_curve("TriggerGuard", [(724, 314), (728, 344), (742, 352), (794, 352), (806, 342), (808, 314)], 0.022, GOLD)
prism("Trigger", smooth_round([(760, 314), (772, 314), (778, 336), (770, 342), (764, 332)], 3),
      0.08, GOLD, bev=0.008, seg=2)
prism("MagRelease", smooth_round([(708, 310), (722, 310), (726, 338), (712, 340)], 3), 0.12, GOLD, bev=0.01)

# Pistol grip — bakelite, raked
prism("PistolGrip", smooth_round(
    [(800, 310), (848, 310), (888, 432), (882, 452), (842, 456), (826, 440)], 10),
    0.40, BAKELITE, bev=0.1, seg=6)

# Stock — comb drops toward the butt, concave belly, slim at the wrist
prism("Stock", smooth_round(
    [(898, 222), (1214, 268), (1214, 432), (1120, 404), (1000, 352), (898, 312)], 12),
    0.48, WOOD, bev=0.15, seg=6, taper=(898, 1214, 0.7, 1.0))
prism("ButtPlate", smooth_round([(1212, 264), (1228, 264), (1228, 436), (1212, 436)], 5),
      0.5, GOLD, bev=0.03)
prism("StockTang", smooth_round([(892, 220), (918, 224), (918, 318), (892, 314)], 3), 0.48, GOLD, bev=0.02)
# Inlaid girih medallion on the stock
med = [(1100 + 40 * math.cos(math.radians(a)), 340 - 26 * math.sin(math.radians(a))) for a in range(0, 360, 10)]
prism("StockMedallion", med, 0.012, GOLD_GIRIH, bev=0.004, seg=2, yoff=-0.218)
frame("MedallionFrame", med, -0.224, r=0.014)

# Centre the rifle on the root. Mirror X so the muzzle points right and we
# see the AK's right side (selector + charging handle); turn it 3/4 to show depth.
bbox = [Vector(c) for ob in root.children for c in (ob.matrix_world @ Vector(v) for v in ob.bound_box)]
cx = (min(v.x for v in bbox) + max(v.x for v in bbox)) / 2
cz = (min(v.z for v in bbox) + max(v.z for v in bbox)) / 2
for ob in root.children:
    ob.location.x -= cx
    ob.location.z -= cz
root.scale = (-1, 1, 1)
root.rotation_euler = (radians(4), 0, radians(-24))

# ---------------------------------------------------------------- world & lights
world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
wn, wl = world.node_tree.nodes, world.node_tree.links
wn.clear()
tc = wn.new("ShaderNodeTexCoord")
sep = wn.new("ShaderNodeSeparateXYZ")
ramp = wn.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.35
ramp.color_ramp.elements[0].color = (0.010, 0.013, 0.025, 1)
ramp.color_ramp.elements[1].position = 0.75
ramp.color_ramp.elements[1].color = (0.75, 0.70, 0.62, 1)
mid = ramp.color_ramp.elements.new(0.52)
mid.color = (0.07, 0.085, 0.12, 1)
bg = wn.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = 1.0
out = wn.new("ShaderNodeOutputWorld")
wl.new(tc.outputs["Generated"], sep.inputs[0])
wl.new(sep.outputs["Z"], ramp.inputs["Fac"])
wl.new(ramp.outputs["Color"], bg.inputs["Color"])
wl.new(bg.outputs[0], out.inputs[0])


def area(name, loc, rot, size, energy, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, "AREA")
    ld.size = size
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = [radians(a) for a in rot]
    coll.objects.link(ob)
    return ob


area("Key", (-4, -9, 7), (55, 0, -25), 7, 2600, (1.0, 0.95, 0.88))
area("Rim", (3, 8, 5), (-60, 0, 160), 6, 2200, (0.75, 0.85, 1.0))
area("Fill", (6, -10, -3), (100, 0, 30), 8, 500, (0.85, 0.9, 1.0))
area("Top", (0, 0, 10), (0, 0, 0), 12, 900, (1.0, 0.97, 0.9))
def softbox(name, loc, rot, w, h, strength, lo=0.0, hi=1.0):
    """Emissive card with a vertical gradient — gives metal a graded reflection.
    Invisible to the camera, visible in reflections."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(w, h, 1))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = [radians(a) for a in rot]
    ob.visible_camera = False
    coll.objects.link(ob)
    m, n, l = new_mat(name + "Mat")
    n.remove(n["Principled BSDF"])
    tc = n.new("ShaderNodeTexCoord")
    sep = n.new("ShaderNodeSeparateXYZ")
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (lo, lo, lo, 1)
    ramp.color_ramp.elements[1].color = (hi, hi * 0.96, hi * 0.9, 1)
    em = n.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    l.new(tc.outputs["Generated"], sep.inputs[0])
    l.new(sep.outputs["Y"], ramp.inputs["Fac"])
    l.new(ramp.outputs["Color"], em.inputs["Color"])
    l.new(em.outputs[0], n["Material Output"].inputs["Surface"])
    me.materials.append(m)
    return ob


softbox("FrontCard", (0, -24, 1.5), (90, 0, 0), 22, 9, 3.0, lo=0.0, hi=1.0)
softbox("TopStrip", (0, -6, 9), (35, 0, 0), 20, 2.5, 6.0, lo=0.6, hi=1.0)

# Big card where the rifle's side faces reflect toward the camera at this 3/4
# angle (mirror of the view vector about the face normal): front-left, low.
reflect = softbox("ReflectCard", (-15, -13.5, -3), (0, 0, 0), 26, 14, 3.0, lo=0.0, hi=1.0)
reflect.rotation_euler = (-reflect.location).to_track_quat("Z", "Y").to_euler()

# ---------------------------------------------------------------- camera & render
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 85
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0, -33, 5.2)
cam.rotation_euler = (radians(81), 0, 0)
coll.objects.link(cam)
scene.camera = cam

r = scene.render
r.engine = "CYCLES"
r.film_transparent = True
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
if MODE == "final":
    r.resolution_x, r.resolution_y = 2400, 1200
    scene.cycles.samples = 512
else:
    r.resolution_x, r.resolution_y = 1600, 800
    scene.cycles.samples = 128
scene.cycles.use_denoising = True
try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Punchy"
except TypeError:
    pass

# GPU if available
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        devs = [d for d in prefs.devices if d.type == kind]
        if devs:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            print("Rendering on", kind, [d.name for d in devs])
            break
except Exception as e:  # noqa: BLE001
    print("GPU setup failed, using CPU:", e)

os.makedirs(OUT, exist_ok=True)
r.filepath = os.path.join(OUT, f"ak47_{VERSION}_{MODE}.png")
# copy=True: in a live session, don't retarget the user's open file
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "ak47.blend"), copy=LIVE)
if not LIVE:  # live sessions render on demand (blocking the UI is rude)
    bpy.ops.render.render(write_still=True)
    print("WROTE", r.filepath)
