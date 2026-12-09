"""
Clutch's AK-pattern rifle, built from scratch in Blender from real-world AKM
proportions (public dimensions of the real rifle), NOT from any game asset.
Every part is a side profile extruded to its real thickness, then bevelled.

Each skin zone has its own material slot (Metal, Wood, Grip, Magazine), so a
skin is just a different set of materials. Skins live in SKINS below.

Run (renders + .blend go to Desktop/renders, versioned):
  blender -b --python build.py -- <version> <skin> [<skin> ...]
  e.g. blender -b --python build.py -- v7 factory gold
"""
import math
import sys

import bmesh
import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else ["v7", "factory"]
VERSION, SKIN_NAMES = ARGS[0], ARGS[1:] or ["factory"]
OUT = "C:/Users/user/Desktop/renders"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = scene.collection

# ---------------------------------------------------------------- materials

MATS = {}


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    MATS[name] = m
    return m


for zone in ("Metal", "Wood", "Grip", "Magazine", "Dark"):
    material(zone)


def set_principled(m, color, metallic, rough, coat=0.0, wood=False, scale=1.0):
    """Rebuild a zone's node tree: principled BSDF, optional procedural wood grain."""
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Coat Weight"].default_value = coat
    # Fine noise breaks up perfectly uniform reflections (real finish is never uniform)
    tex = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 900.0 * scale
    noise.inputs["Detail"].default_value = 6.0
    nt.links.new(tex.outputs["Object"], noise.inputs["Vector"])
    rmap = nt.nodes.new("ShaderNodeMapRange")
    rmap.inputs["To Min"].default_value = rough * 0.85
    rmap.inputs["To Max"].default_value = min(1.0, rough * 1.15)
    nt.links.new(noise.outputs["Fac"], rmap.inputs["Value"])
    nt.links.new(rmap.outputs["Result"], bsdf.inputs["Roughness"])
    if wood:
        # Grain runs along the part (X): stretched noise + wave bands
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (1.0, 14.0, 14.0)
        nt.links.new(tex.outputs["Object"], mapping.inputs["Vector"])
        wave = nt.nodes.new("ShaderNodeTexWave")
        wave.wave_type = "BANDS"
        wave.bands_direction = "Z"
        wave.inputs["Scale"].default_value = 3.5
        wave.inputs["Distortion"].default_value = 14.0
        wave.inputs["Detail"].default_value = 8.0
        wave.inputs["Detail Roughness"].default_value = 0.7
        nt.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (*[c * 0.7 for c in color], 1)
        ramp.color_ramp.elements[1].color = (*color, 1)
        nt.links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1)


SKINS = {
    # Blued steel, laminated reddish wood, bakelite grip: the real AKM look
    "factory": {
        "Metal": dict(color=(0.03, 0.031, 0.035), metallic=1.0, rough=0.32),
        "Wood": dict(color=(0.11, 0.028, 0.009), metallic=0.0, rough=0.4, coat=0.3, wood=True),
        "Grip": dict(color=(0.055, 0.014, 0.006), metallic=0.0, rough=0.32, coat=0.2),
        "Magazine": dict(color=(0.02, 0.021, 0.024), metallic=1.0, rough=0.38),
        "Dark": dict(color=(0.006, 0.006, 0.007), metallic=0.6, rough=0.6),
    },
    # The current site look: polished gold + walnut
    "gold": {
        "Metal": dict(color=(0.95, 0.66, 0.30), metallic=1.0, rough=0.2),
        "Wood": dict(color=(0.10, 0.035, 0.012), metallic=0.0, rough=0.35, coat=0.5, wood=True),
        "Grip": dict(color=(0.09, 0.03, 0.01), metallic=0.0, rough=0.3, coat=0.4, wood=True),
        "Magazine": dict(color=(0.95, 0.66, 0.30), metallic=1.0, rough=0.22),
        "Dark": dict(color=(0.01, 0.008, 0.006), metallic=0.5, rough=0.5),
    },
    # Clutch brand: graphite metal, amber magazine and grip
    "clutch": {
        "Metal": dict(color=(0.05, 0.055, 0.065), metallic=1.0, rough=0.3),
        "Wood": dict(color=(0.018, 0.019, 0.022), metallic=0.0, rough=0.5),
        "Grip": dict(color=(0.62, 0.22, 0.02), metallic=0.0, rough=0.38),
        "Magazine": dict(color=(0.62, 0.22, 0.02), metallic=0.0, rough=0.32, coat=0.3),
        "Dark": dict(color=(0.006, 0.006, 0.007), metallic=0.6, rough=0.6),
    },
}


def apply_skin(name):
    for zone, p in SKINS[name].items():
        set_principled(MATS[zone], **p)


# ---------------------------------------------------------------- geometry helpers


def finish(ob, mat, bevel, segs=3):
    ob.data.materials.append(MATS[mat])
    for p in ob.data.polygons:
        p.use_smooth = True
    if bevel:
        b = ob.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = segs
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(35)
        b.harden_normals = True
    return ob


def prism(name, pts, a0, a1, mat, axis="Y", bevel=0.0015, segs=3):
    """Extrude a closed 2D outline. axis=Y: pts are (x, z); axis=X: pts are (y, z)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()

    def v(p, a):
        return (p[0], a, p[1]) if axis == "Y" else (a, p[0], p[1])

    lo = [bm.verts.new(v(p, a0)) for p in pts]
    hi = [bm.verts.new(v(p, a1)) for p in pts]
    bm.faces.new(lo)
    bm.faces.new(hi[::-1])
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return finish(ob, mat, bevel, segs)


def side(name, pts, width, mat, y=0.0, **kw):
    """Side-profile part centred on y with a given thickness."""
    return prism(name, pts, y - width / 2, y + width / 2, mat, axis="Y", **kw)


def cyl(name, x0, x1, z, r, mat, y=0.0, axis="X", verts=40, bevel=0.0008):
    """Cylinder from x0 to x1 (axis X) or y0..y1 given as x0/x1 (axis Y)."""
    depth = abs(x1 - x0)
    mid = (x0 + x1) / 2
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth)
    ob = bpy.context.active_object
    ob.name = name
    if axis == "X":
        ob.rotation_euler = (0, math.pi / 2, 0)
        ob.location = (mid, y, z)
    else:
        ob.rotation_euler = (math.pi / 2, 0, 0)
        ob.location = (y, mid, z)
    return finish(ob, mat, bevel, 2)


def rounded_section(w, z0, z1, r, n=10):
    """(y, z) outline of a part seen end-on: flat bottom and sides, rounded top corners."""
    hw = w / 2
    pts = [(-hw, z0), (hw, z0)]
    for k in range(n + 1):  # right top corner, 0 to 90 degrees
        a = k * (math.pi / 2) / n
        pts.append((hw - r + r * math.cos(a), z1 - r + r * math.sin(a)))
    for k in range(n + 1):  # left top corner, 90 to 180 degrees
        a = math.pi / 2 + k * (math.pi / 2) / n
        pts.append((-hw + r + r * math.cos(a), z1 - r + r * math.sin(a)))
    return pts


def arc_strip(p0, heading_deg, radius, length, w_top, w_bot, n=40):
    """Outline of a curved strip (the magazine): centreline arc, width tapering."""
    th0 = math.radians(heading_deg)
    turn = length / radius
    front, back = [], []
    x, z = p0
    centre = []
    for k in range(n + 1):
        t = k / n
        th = th0 + turn * t
        centre.append((x, z, th, w_top + (w_bot - w_top) * t))
        x += math.cos(th) * length / n
        z += math.sin(th) * length / n
    for x, z, th, w in centre:
        nx, nz = math.cos(th + math.pi / 2), math.sin(th + math.pi / 2)
        front.append((x + nx * w / 2, z + nz * w / 2))
        back.append((x - nx * w / 2, z - nz * w / 2))
    return front + back[::-1], centre


# ---------------------------------------------------------------- the rifle
# Units: metres. X = toward the muzzle, Z = up, -Y = the rifle's right side
# (charging handle, selector), which faces the camera.

RW = 0.031  # receiver width
R_SIDE = -RW / 2

# Receiver: stamped sheet body, rear chamfer where the stock tang meets it
side("Receiver", [(0.0, 0.010), (0.006, 0.050), (0.292, 0.050), (0.292, 0.0), (0.012, 0.0)], RW, "Metal", bevel=0.0012)

# Dust cover: rounded top, rear lip, sits on the receiver rails
dc = prism("DustCover", rounded_section(RW + 0.002, 0.047, 0.066, 0.012), 0.012, 0.262, "Metal", axis="X", bevel=0.001)
# Stamped transverse ribs on the dust cover (AKM)
for k, x in enumerate((0.055, 0.085, 0.115)):
    prism(f"DustRib{k}", rounded_section(RW + 0.0035, 0.047, 0.0668, 0.0125), x, x + 0.009, "Metal", axis="X", bevel=0.001)
# Rear lip of the cover (the bit you press)
side("DustCoverLip", [(0.004, 0.048), (0.004, 0.060), (0.016, 0.066), (0.016, 0.048)], 0.012, "Metal")

# Ejection port, bolt carrier and charging handle on the right side
side("EjectionPort", [(0.120, 0.031), (0.120, 0.047), (0.205, 0.047), (0.205, 0.031)], 0.004, "Dark", y=R_SIDE, bevel=0.0005)
side("BoltCarrier", [(0.125, 0.034), (0.125, 0.046), (0.250, 0.046), (0.250, 0.034)], 0.004, "Metal", y=R_SIDE - 0.0005, bevel=0.0006)
cyl("ChargingStem", R_SIDE - 0.002, R_SIDE - 0.020, 0.041, 0.0035, "Metal", y=0.245, axis="Y")
cyl("ChargingKnob", R_SIDE - 0.016, R_SIDE - 0.026, 0.042, 0.0065, "Metal", y=0.247, axis="Y", bevel=0.002)

# Selector lever: long flat lever on the right side with a finger tab
side(
    "Selector",
    [(0.022, 0.036), (0.030, 0.044), (0.150, 0.040), (0.170, 0.036), (0.172, 0.024), (0.163, 0.024), (0.155, 0.031), (0.030, 0.030)],
    0.0022,
    "Metal",
    y=R_SIDE - 0.0012,
    bevel=0.0006,
)
cyl("SelectorPivot", R_SIDE, R_SIDE - 0.004, 0.038, 0.0045, "Metal", y=0.022, axis="Y")

# Rivets (the AKM's stamped-receiver signature)
for k, (x, z) in enumerate([(0.020, 0.010), (0.020, 0.024), (0.120, 0.012), (0.175, 0.012), (0.262, 0.012), (0.262, 0.030), (0.280, 0.012), (0.280, 0.030)]):
    cyl(f"Rivet{k}", R_SIDE, R_SIDE - 0.0015, z, 0.0019, "Metal", y=x, axis="Y", verts=16, bevel=0.0005)

# Magazine well lip and magazine catch
side("MagCatch", [(0.168, 0.0), (0.168, -0.008), (0.182, -0.016), (0.186, -0.010), (0.180, 0.0)], 0.014, "Metal", bevel=0.0008)

# Rear sight block (front trunnion) with the leaf on top
side("RearSightBase", [(0.290, 0.022), (0.290, 0.060), (0.300, 0.068), (0.340, 0.066), (0.348, 0.060), (0.348, 0.022)], 0.027, "Metal", bevel=0.0015)
side("RearSightLeaf", [(0.296, 0.068), (0.296, 0.075), (0.338, 0.071), (0.338, 0.066)], 0.016, "Metal", bevel=0.0006)
side("RearSightNotch", [(0.296, 0.068), (0.296, 0.080), (0.303, 0.080), (0.303, 0.068)], 0.012, "Metal", bevel=0.0006)

# Barrel and gas system: the AK's slanted gas block and long gas tube
BORE_Z = 0.035
cyl("Barrel", 0.300, 0.712, BORE_Z, 0.0098, "Metal")
cyl("GasTube", 0.345, 0.562, 0.066, 0.0102, "Metal")
side("GasBlock", [(0.556, 0.024), (0.556, 0.079), (0.572, 0.079), (0.590, 0.058), (0.590, 0.024)], 0.026, "Metal", bevel=0.002)
cyl("CleaningRod", 0.470, 0.700, 0.017, 0.0032, "Metal", verts=16)

# Handguards (wood): lower with palm swells, upper around the gas tube
side(
    "LowerHandguard",
    [(0.298, 0.047), (0.506, 0.047), (0.508, 0.022), (0.494, 0.008), (0.420, -0.004), (0.335, -0.006), (0.305, -0.002), (0.298, 0.012)],
    0.042,
    "Wood",
    bevel=0.008,
    segs=5,
)
prism("UpperHandguard", rounded_section(0.033, 0.052, 0.082, 0.015), 0.352, 0.528, "Wood", axis="X", bevel=0.004, segs=4)
# Steel ferrule + front retainer bands around the handguards
side("HandguardFerrule", [(0.292, 0.0), (0.292, 0.050), (0.300, 0.050), (0.300, 0.0)], 0.044, "Metal", bevel=0.0015)
side("HandguardRetainer", [(0.506, 0.006), (0.506, 0.050), (0.518, 0.050), (0.518, 0.006)], 0.030, "Metal", bevel=0.002)

# Front sight: tower on the barrel, open-top round hood, post, bayonet lug
side("FrontSightBase", [(0.664, 0.020), (0.664, 0.050), (0.672, 0.060), (0.694, 0.060), (0.702, 0.050), (0.702, 0.020)], 0.020, "Metal", bevel=0.0015)
side("BayonetLug", [(0.664, 0.020), (0.664, 0.010), (0.690, 0.010), (0.700, 0.020)], 0.012, "Metal", bevel=0.001)
hood = []
inner, outer, cz, gap = 0.0105, 0.0135, 0.071, math.radians(70)
start, end = math.pi / 2 + gap / 2, math.pi / 2 - gap / 2 + 2 * math.pi
N = 36
for k in range(N + 1):
    a = start + (end - start) * k / N
    hood.append((outer * math.cos(a), cz + outer * math.sin(a)))
for k in range(N, -1, -1):
    a = start + (end - start) * k / N
    hood.append((inner * math.cos(a), cz + inner * math.sin(a)))
prism("FrontSightHood", hood, 0.672, 0.688, "Metal", axis="X", bevel=0.0006, segs=2)
bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.0016, depth=0.020, location=(0.681, 0, 0.068))
finish(bpy.context.active_object, "Metal", 0.0004, 2).name = "FrontSightPost"

# Slant muzzle brake (AKM): longer at the bottom than the top
side("MuzzleBrake", [(0.704, 0.024), (0.704, 0.046), (0.728, 0.046), (0.742, 0.031), (0.742, 0.024)], 0.024, "Metal", bevel=0.005, segs=4)

# Pistol grip: raked back, finger swell at the front
side(
    "PistolGrip",
    [(0.066, 0.0), (0.108, 0.0), (0.104, -0.022), (0.096, -0.046), (0.090, -0.064), (0.082, -0.098), (0.072, -0.112), (0.044, -0.112), (0.038, -0.100), (0.047, -0.060), (0.058, -0.024)],
    0.030,
    "Grip",
    bevel=0.009,
    segs=5,
)

# Trigger guard: one bent steel strip
guard = bpy.data.curves.new("TriggerGuardCurve", "CURVE")
guard.dimensions = "3D"
sp = guard.splines.new("POLY")
gpts = [(0.112, 0.0), (0.110, -0.014), (0.118, -0.028), (0.135, -0.032), (0.198, -0.032), (0.214, -0.024), (0.220, -0.010), (0.218, 0.0)]
sp.points.add(len(gpts) - 1)
for p, (x, z) in zip(sp.points, gpts):
    p.co = (x, 0.0, z, 1.0)
guard.bevel_mode = "PROFILE"
guard.bevel_depth = 0.0
guard.extrude = 0.0
# Flat strip: a small rectangle profile swept along the path
prof = bpy.data.curves.new("GuardProfile", "CURVE")
psp = prof.splines.new("POLY")
rect = [(-0.0016, -0.0045), (0.0016, -0.0045), (0.0016, 0.0045), (-0.0016, 0.0045)]
psp.points.add(len(rect) - 1)
for p, (a, b) in zip(psp.points, rect):
    p.co = (a, b, 0, 1)
psp.use_cyclic_u = True
profile_ob = bpy.data.objects.new("GuardProfile", prof)
coll.objects.link(profile_ob)
profile_ob.hide_render = True
profile_ob.hide_viewport = True
guard.bevel_mode = "OBJECT"
guard.bevel_object = profile_ob
guard_ob = bpy.data.objects.new("TriggerGuard", guard)
coll.objects.link(guard_ob)
guard_ob.data.materials.append(MATS["Metal"])

# Trigger
side("Trigger", [(0.140, 0.0), (0.147, 0.0), (0.151, -0.010), (0.148, -0.021), (0.141, -0.025), (0.143, -0.012)], 0.006, "Metal", bevel=0.001)

# Magazine: the curved 30-round "banana", ribbed sides, floor plate
mag_pts, centre = arc_strip((0.212, 0.012), -82, 0.40, 0.245, 0.055, 0.062)
side("Magazine", mag_pts, 0.026, "Magazine", bevel=0.003, segs=3)
# Reinforcing ribs pressed into the sides (raised strips following the curve)
for k, frac in enumerate((0.33, 0.62)):
    pts = []
    i0 = int(len(centre) * 0.08)
    i1 = int(len(centre) * 0.92)
    for x, z, th, w in centre[i0:i1]:
        nx, nz = math.cos(th + math.pi / 2), math.sin(th + math.pi / 2)
        off = (frac - 0.5) * w
        pts.append((x + nx * (off + 0.0025), z + nz * (off + 0.0025)))
    back = []
    for x, z, th, w in centre[i0:i1]:
        nx, nz = math.cos(th + math.pi / 2), math.sin(th + math.pi / 2)
        off = (frac - 0.5) * w
        back.append((x + nx * (off - 0.0025), z + nz * (off - 0.0025)))
    side(f"MagRib{k}", pts + back[::-1], 0.0285, "Magazine", bevel=0.0012, segs=2)
# Floor plate, square to the end of the curve
x, z, th, w = centre[-1]
tx, tz = math.cos(th), math.sin(th)
nx, nz = math.cos(th + math.pi / 2), math.sin(th + math.pi / 2)
hw = w / 2 + 0.003
plate = [
    (x + nx * hw - tx * 0.004, z + nz * hw - tz * 0.004),
    (x + nx * hw + tx * 0.006, z + nz * hw + tz * 0.006),
    (x - nx * hw + tx * 0.006, z - nz * hw + tz * 0.006),
    (x - nx * hw - tx * 0.004, z - nz * hw - tz * 0.004),
]
side("MagFloorPlate", plate, 0.030, "Magazine", bevel=0.0015)
# Front locking lug at the top of the magazine
x0, z0 = mag_pts[3]
side("MagLug", [(x0 - 0.004, 0.0), (x0 + 0.007, 0.0), (x0 + 0.007, -0.010), (x0 - 0.004, -0.012)], 0.018, "Magazine", bevel=0.001)

# Stock: fixed AKM stock with real drop, steel butt plate
side(
    "Stock",
    [(0.004, 0.044), (-0.050, 0.036), (-0.258, 0.002), (-0.268, -0.110), (-0.210, -0.096), (-0.090, -0.046), (-0.030, -0.012), (0.008, 0.002)],
    0.036,
    "Wood",
    bevel=0.009,
    segs=5,
)
side("ButtPlate", [(-0.256, 0.004), (-0.264, 0.005), (-0.278, -0.112), (-0.270, -0.113)], 0.040, "Metal", bevel=0.002)
side("StockTang", [(0.000, 0.006), (0.000, 0.046), (0.020, 0.046), (0.020, 0.006)], 0.033, "Metal", bevel=0.0012)

# ---------------------------------------------------------------- stage

# Pivot at the middle of the rifle so turning it keeps it in frame
CENTRE = Vector((0.235, 0.0, -0.02))
LENGTH = 0.742 + 0.276
gun = bpy.data.objects.new("AK47", None)
gun.location = CENTRE
coll.objects.link(gun)
bpy.context.view_layer.update()
for ob in list(coll.objects):
    if ob is not gun and ob.parent is None and ob.type in {"MESH", "CURVE"}:
        ob.parent = gun
        ob.matrix_parent_inverse = gun.matrix_world.inverted()

gun.rotation_euler = (math.radians(3), 0, math.radians(-11))

world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.022, 0.026, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.25


def area(name, loc, energy, size, color=(1, 1, 1)):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = energy
    light.size = size
    light.color = color
    ob = bpy.data.objects.new(name, light)
    ob.location = loc
    coll.objects.link(ob)
    d = Vector((0.23, 0, 0.0)) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob


# Small, strong lights: tight highlights read as polished steel, broad ones as grey plastic
area("Key", (-0.2, -1.1, 0.8), 32, 0.5)
area("Strip", (0.25, -0.9, 0.55), 26, 0.15)  # thin highlight along the top edges
area("Fill", (1.0, -1.3, -0.3), 7, 1.2, (0.8, 0.88, 1.0))
area("Rim", (0.3, 1.0, 0.6), 140, 0.6, (1.0, 0.82, 0.6))
area("Under", (0.2, -0.6, -0.9), 6, 1.0, (0.9, 0.95, 1.0))

cam_data = bpy.data.cameras.new("Camera")
cam_data.lens = 70
cam = bpy.data.objects.new("Camera", cam_data)
coll.objects.link(cam)
# Fit the rifle's length (plus margin) to the frame width
half_fov = math.atan(cam_data.sensor_width / 2 / cam_data.lens)
dist = (LENGTH * 1.12 / 2) / math.tan(half_fov)
view_dir = Vector((0.0, -1.0, 0.16)).normalized()
cam.location = CENTRE + view_dir * dist
target = CENTRE
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.samples = 160
scene.cycles.use_denoising = True
scene.render.resolution_x = 2400
scene.render.resolution_y = 1200
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            if any(d.type == backend for d in prefs.devices):
                for d in prefs.devices:
                    d.use = True
                scene.cycles.device = "GPU"
                break
        except TypeError:
            continue
except Exception:
    pass

bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/ak47_{VERSION}.blend")
for skin in SKIN_NAMES:
    apply_skin(skin)
    scene.render.filepath = f"{OUT}/ak47_{VERSION}_{skin}.png"
    bpy.ops.render.render(write_still=True)
    print("RENDERED", scene.render.filepath, "device:", scene.cycles.device)
