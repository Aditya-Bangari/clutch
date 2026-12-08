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

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else "."
MODE = argv[1] if len(argv) > 1 else "preview"

# ---------------------------------------------------------------- scene reset
scene = bpy.context.scene
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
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


def prism(name, pts_px, thick, mat, bev=0.025, seg=3, yoff=0.0):
    """Extrude a side-profile polygon along Y."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, yoff - thick / 2, z)) for x, z in (P(*p) for p in pts_px)]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [g for g in r["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, thick, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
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
TEX_DIR = os.path.join(os.path.dirname(os.path.abspath(OUT)), "textures")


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
        bump.inputs["Strength"].default_value = 0.6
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


def wood_mat(name, scale=0.36):
    m, n, l = new_mat(name)
    bsdf = n["Principled BSDF"]
    tex = n.new("ShaderNodeTexImage")
    tex.image = GIRIH
    l.new(proj_coords(n, l, scale), tex.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    field, strap_top = ramp.color_ramp.elements
    field.color = (0.10, 0.038, 0.014, 1)  # deep field
    strap_top.position = 0.75
    strap_top.color = (0.58, 0.30, 0.11, 1)  # raised strap
    ramp.color_ramp.elements.new(0.12).color = (0.16, 0.065, 0.025, 1)
    l.new(tex.outputs["Color"], ramp.inputs["Fac"])
    l.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.55
    bsdf.inputs["Coat Weight"].default_value = 0.08
    bsdf.inputs["Coat Roughness"].default_value = 0.35
    bump = n.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = 0.06
    l.new(tex.outputs["Color"], bump.inputs["Height"])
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
GOLD_ENGRAVED = gold_mat("GoldEngraved", SCROLL, scale=0.32, rough=0.22)
WOOD = wood_mat("GirihWood")
BAKELITE = plain_mat("Bakelite", (0.06, 0.025, 0.018, 1), rough=0.32, coat=0.4)
DARK = plain_mat("DarkSteel", (0.02, 0.02, 0.022, 1), rough=0.5, metal=1.0)

# ---------------------------------------------------------------- the rifle
RW = 0.46  # receiver width (depth)
FACE = -RW / 2  # camera-facing side (camera sits at -Y)

# Receiver body
prism("Receiver", smooth_round(
    [(540, 228), (890, 228), (890, 322), (872, 334), (560, 334), (540, 306)], 5),
    RW, GOLD, bev=0.03)
# Top cover (dust cover) — rounded top
prism("TopCover", smooth_round(
    [(598, 232), (598, 207), (612, 199), (868, 204), (886, 216), (886, 232)], 7),
    RW * 0.92, GOLD, bev=0.07, seg=5)
# Rear sight block + leaf
prism("RearSightBlock", smooth_round(
    [(540, 228), (540, 196), (556, 186), (600, 186), (600, 228)], 4), RW * 0.7, GOLD, bev=0.03)
prism("RearSightLeaf", [(552, 186), (602, 183), (602, 178), (556, 180)], RW * 0.45, GOLD, bev=0.008, seg=2)
prism("TrunnionPlate", smooth_round([(546, 238), (604, 238), (604, 316), (556, 316), (546, 300)], 5),
      0.02, GOLD_ENGRAVED, bev=0.006, seg=2, yoff=FACE - 0.008)
# Selector lever (camera side)
prism("Selector", smooth_round([(700, 250), (845, 260), (848, 271), (700, 261)], 3),
      0.03, GOLD, bev=0.008, seg=2, yoff=FACE - 0.012)
# Charging handle
prism("BoltCarrier", smooth_round([(770, 233), (850, 233), (850, 247), (770, 247)], 3),
      0.02, GOLD, bev=0.006, seg=2, yoff=FACE - 0.01)
cyl("ChargingRod", 846, 872, 240, 0.03, GOLD, yoff=FACE - 0.035)
cyl("ChargingKnob", 868, 886, 240, 0.05, GOLD, yoff=FACE - 0.05)
# Ejection port shadow + receiver rivets
prism("EjectionPort", [(772, 249), (848, 249), (848, 258), (772, 258)], 0.01, DARK, bev=0, yoff=FACE - 0.002)
for i, (rx, ry) in enumerate([(620, 300), (650, 300), (735, 300), (765, 300), (575, 245), (575, 290)]):
    rivet(f"Rivet{i}", rx, ry, FACE - 0.004, GOLD)

# Barrel group
cyl("Barrel", 30, 545, 232, 0.085, GOLD, seg=64)
cyl("MuzzleNut", 16, 56, 232, 0.11, GOLD, seg=64, bev=0.015)
cyl("MuzzleThread", 56, 66, 232, 0.095, GOLD, seg=64, bev=0.005)
# Front sight: base collar + round protective hood + post
prism("FrontSightBase", smooth_round([(62, 268), (62, 216), (72, 206), (126, 206), (134, 216), (134, 252), (116, 270)], 8),
      0.30, GOLD, bev=0.04, seg=4)
hood = [(97 + 27 * math.cos(math.radians(a)), 184 - 27 * math.sin(math.radians(a)))
        for a in range(-48, 229, 8)]
tube_curve("FrontSightHood", hood, 0.06, GOLD)
prism("FrontSightPost", smooth_round([(93, 212), (93, 170), (101, 170), (101, 212)], 2),
      0.05, GOLD, bev=0.008, seg=2)
# Gas block bridges barrel and gas tube, angled front
prism("GasBlock", smooth_round(
    [(240, 180), (284, 180), (290, 188), (290, 252), (246, 252), (232, 236)], 8),
    0.34, GOLD, bev=0.04, seg=4)
cyl("GasTube", 284, 400, 194, 0.105, GOLD, seg=48)
cyl("CleaningRod", 64, 385, 266, 0.03, GOLD, seg=24, bev=0.005)
cyl("BayonetLug", 150, 176, 258, 0.045, GOLD, seg=24)

# Handguards — girih wood, pillowy like real laminate
prism("UpperHandguard", smooth_round([(404, 172), (540, 176), (540, 212), (404, 212)], 14),
      0.40, WOOD, bev=0.12, seg=6)
prism("LowerHandguard", smooth_round(
    [(400, 214), (596, 214), (596, 302), (570, 308), (520, 300), (470, 304), (418, 298), (400, 276)], 14),
    0.58, WOOD, bev=0.12, seg=6)
prism("HandguardRetainer", smooth_round([(388, 168), (404, 168), (404, 304), (388, 304)], 4),
      0.60, GOLD, bev=0.025)

# Magazine — curved banana, engraved gold
front = qbez((598, 306), (592, 450), (532, 548), 18)
back = qbez((702, 306), (700, 456), (630, 560), 18)
mag_pts = front + list(reversed(back))
prism("Magazine", mag_pts, 0.34, GOLD_ENGRAVED, bev=0.035, seg=4)
for i in range(17):  # tight ribs along the front spine
    t = 0.05 + i * 0.052
    a = 1 - t
    px = a * a * 598 + 2 * a * t * 592 + t * t * 532
    py = a * a * 306 + 2 * a * t * 450 + t * t * 548
    prism(f"MagRib{i}", smooth_round([(px - 2, py - 2.5), (px + 16, py - 2.5), (px + 16, py + 2.5), (px - 2, py + 2.5)], 2),
          0.355, GOLD, bev=0.008, seg=2)
prism("MagLip", smooth_round([(596, 300), (704, 300), (704, 314), (596, 314)], 3), 0.36, GOLD, bev=0.015)

# Trigger guard + trigger + mag release
tube_curve("TriggerGuard", [(724, 334), (728, 362), (742, 370), (792, 370), (804, 360), (806, 334)], 0.022, GOLD)
prism("Trigger", smooth_round([(760, 334), (772, 334), (778, 356), (770, 362), (764, 352)], 3),
      0.08, GOLD, bev=0.008, seg=2)
prism("MagRelease", smooth_round([(706, 330), (722, 330), (726, 360), (712, 362)], 3), 0.12, GOLD, bev=0.01)

# Pistol grip — bakelite
prism("PistolGrip", smooth_round(
    [(796, 330), (842, 330), (872, 428), (866, 444), (830, 446), (818, 432)], 10),
    0.40, BAKELITE, bev=0.06, seg=5)

# Stock — girih wood with gold butt plate
prism("Stock", smooth_round([(884, 234), (1082, 262), (1082, 390), (884, 334)], 8),
      0.46, WOOD, bev=0.06, seg=5)
prism("ButtPlate", smooth_round([(1080, 258), (1098, 258), (1098, 394), (1080, 394)], 5),
      0.5, GOLD, bev=0.03)
prism("StockTang", smooth_round([(878, 228), (905, 232), (905, 340), (878, 334)], 3), 0.48, GOLD, bev=0.02)

# Centre the rifle on the root and give it a slight 3/4 turn
bbox = [Vector(c) for ob in root.children for c in (ob.matrix_world @ Vector(v) for v in ob.bound_box)]
cx = (min(v.x for v in bbox) + max(v.x for v in bbox)) / 2
cz = (min(v.z for v in bbox) + max(v.z for v in bbox)) / 2
for ob in root.children:
    ob.location.x -= cx
    ob.location.z -= cz
root.rotation_euler = (radians(-2), 0, radians(-7))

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
bg.inputs["Strength"].default_value = 0.6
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

# ---------------------------------------------------------------- camera & render
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 128
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0, -50, 0.3)
cam.rotation_euler = (radians(90.3), 0, 0)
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

import os  # noqa: E402

os.makedirs(OUT, exist_ok=True)
r.filepath = os.path.join(OUT, f"ak47_{MODE}.png")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "..", "ak47.blend"))
bpy.ops.render.render(write_still=True)
print("WROTE", r.filepath)
