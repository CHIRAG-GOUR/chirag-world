"""
Build Chirag's car: a mid-engine V10-era wedge supercar inspired by the 2000s Italian supercars
(cab-forward canopy, slanted headlights, side intakes, mesh tail, quad exhausts). Original design:
no manufacturer names, logos or badges.

    G:\\blender.exe -b --python assets/blender/scripts/build_car.py -- public/models/car.glb

Body = cross-sections lofted along the car, mirrored and subdivided; wheel arches cut with booleans.
Nodes the game drives: Wheel_FL/FR/RL/RR (pivot at hub, spin about X), materials M_Brake (brake lights),
M_Head (headlights). Car faces -Y in Blender = +Z in glTF/three.js, ground at z = 0.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.join(ROOT, argv[0] if argv else "public/models/car.glb")
OUT_BLEND = os.path.join(ROOT, "assets", "blender", "source", "car.blend")

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

WB, TRACK, WR = 2.56, 1.64, 0.335      # wheelbase, track, wheel radius (m)
FA, RA = -1.30, 1.26                    # axle y positions (front is -Y)


def mat(name, rgb, rough=0.5, metal=0.0, coat=0.0, emit=None, emit_k=0.0, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if "Coat Weight" in b.inputs:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.05
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_k
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    return m


M = {
    "paint": mat("M_Paint", (1.0, 0.6, 0.0), 0.18, 0.1, coat=1.0),
    "glass": mat("M_Glass", (0.012, 0.014, 0.016), 0.03, 0.3, coat=1.0),
    "black": mat("M_Trim", (0.02, 0.02, 0.022), 0.45, 0.2),
    "mesh": mat("M_Mesh", (0.015, 0.015, 0.016), 0.6, 0.5),
    "tyre": mat("M_Tyre", (0.025, 0.025, 0.025), 0.85),
    "rim": mat("M_Rim", (0.32, 0.33, 0.35), 0.25, 1.0),
    "disc": mat("M_Disc", (0.35, 0.35, 0.36), 0.35, 1.0),
    "caliper": mat("M_Caliper", (0.02, 0.02, 0.02), 0.4, 0.3),
    "chrome": mat("M_Chrome", (0.9, 0.9, 0.92), 0.08, 1.0),
    "head": mat("M_Head", (0.55, 0.6, 0.66), 0.04, 0.8, emit=(1.0, 0.96, 0.86), emit_k=0.6),
    "brake": mat("M_Brake", (0.35, 0.02, 0.02), 0.15, 0.1, emit=(1.0, 0.05, 0.03), emit_k=0.4),
    "indicator": mat("M_Indicator", (0.6, 0.3, 0.02), 0.2, 0.1, emit=(1.0, 0.5, 0.05), emit_k=0.2),
    "interior": mat("M_Interior", (0.05, 0.045, 0.04), 0.7),
    "seat": mat("M_Seat", (0.08, 0.05, 0.03), 0.6),
}

# ------------------------------------------------------------------ body loft
# Half cross-section (x >= 0), bottom centre -> top centre:
#   P0 bottom centre, P1 floor edge, P2 rocker, P3 side crease, P4 shoulder, P5 beltline / hood edge,
#   P6 roof side / hood inner, P7 centre.  Segment k joins P(k) -> P(k+1).
# Proportions of a 2000s V10 mid-engine wedge: 4.30 x 1.90 x 1.165 m, 2.56 m wheelbase, very low nose
# sloping straight into a long raked windscreen, roof peak behind the driver, fastback engine cover.
# columns: y, z_bottom, w_bottom, w_max, z_crease, w_shoulder, z_shoulder, w_belt, z_belt, w_roof, z_top
KEYS = [
    (-2.16, 0.24, 0.55, 0.80, 0.36, 0.78, 0.40, 0.62, 0.43, 0.30, 0.44),
    (-2.10, 0.17, 0.72, 0.90, 0.40, 0.87, 0.53, 0.70, 0.56, 0.34, 0.58),
    (-1.90, 0.14, 0.80, 0.94, 0.46, 0.91, 0.67, 0.74, 0.69, 0.38, 0.71),
    (-1.30, 0.13, 0.82, 0.955, 0.52, 0.93, 0.80, 0.76, 0.80, 0.42, 0.82),
    (-1.00, 0.13, 0.82, 0.95, 0.53, 0.92, 0.81, 0.75, 0.82, 0.44, 0.85),
    (-0.55, 0.13, 0.82, 0.94, 0.54, 0.90, 0.82, 0.72, 0.85, 0.52, 1.00),
    (-0.10, 0.13, 0.82, 0.93, 0.54, 0.89, 0.80, 0.70, 0.86, 0.56, 1.13),
    (0.25, 0.13, 0.82, 0.935, 0.555, 0.895, 0.81, 0.70, 0.87, 0.56, 1.155),
    (0.60, 0.13, 0.82, 0.95, 0.57, 0.91, 0.83, 0.71, 0.89, 0.58, 1.10),
    (1.00, 0.13, 0.82, 0.97, 0.59, 0.93, 0.86, 0.74, 0.91, 0.62, 1.02),
    (1.45, 0.14, 0.82, 0.98, 0.60, 0.945, 0.89, 0.78, 0.93, 0.66, 0.985),
    (1.90, 0.16, 0.80, 0.965, 0.60, 0.93, 0.90, 0.80, 0.935, 0.70, 0.965),
    (2.08, 0.22, 0.74, 0.93, 0.58, 0.89, 0.88, 0.78, 0.91, 0.68, 0.935),
    (2.14, 0.28, 0.66, 0.88, 0.56, 0.84, 0.84, 0.72, 0.87, 0.62, 0.89),
]
NC = len(KEYS[0])
STEPS = 64
NOSE, TAIL = KEYS[0][0], KEYS[-1][0]


def lerp_key(y):
    for a, b in zip(KEYS, KEYS[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            t = t * t * (3 - 2 * t)
            return [a[i] + (b[i] - a[i]) * t for i in range(NC)]
    return list(KEYS[0] if y < NOSE else KEYS[-1])


def section(y):
    _, zb, wb, wm, zs, wd, zd, wg, zg, wr, zr = lerp_key(y)
    return [(0.0, zb), (wb, zb), (wm, zb + 0.10), (wm, zs), (wd, zd), (wg, zg), (wr, zr - 0.025), (0.0, zr)]


SLOTS = ["paint", "glass", "mesh", "head", "brake", "black"]
SI = {n: i for i, n in enumerate(SLOTS)}


def region(k, yc):
    """Material for a loft face from its segment k and station centre yc."""
    if k == 5 and -0.9 < yc < 0.70:
        return "glass"  # side windows (A-pillar to the buttress)
    if k == 6 and -0.95 < yc < -0.08:
        return "glass"  # long raked windscreen
    if k == 6 and 0.55 < yc < 1.85:
        return "mesh"  # glass engine cover with louvres
    if (k == 4 and -2.12 < yc < -1.80) or (k == 5 and -2.12 < yc < -1.93):
        return "head"  # swept headlights on the front corners
    if (k == 4 and yc > 1.98) or (k == 3 and yc > 2.02):
        return "brake"  # thin wrap-around tail lights
    if k in (1, 2) and yc < -1.95:
        return "mesh"  # big front corner intakes
    if k == 3 and 0.40 < yc < 0.78:
        return "mesh"  # flank intake ahead of the rear wheel
    return "paint"


ys = [NOSE + (TAIL - NOSE) * i / STEPS for i in range(STEPS + 1)]
bm = bmesh.new()
rings = [[bm.verts.new((x, y, z)) for x, z in section(y)] for y in ys]
NP = len(rings[0])
groups = {}
for i in range(len(rings) - 1):
    yc = (ys[i] + ys[i + 1]) / 2
    for k in range(NP - 1):
        f = bm.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]))  # outward normals on +X
        r = region(k, yc)
        f.material_index = SI[r]
        groups.setdefault(r, []).append(f)
bm.faces.new(rings[0])
bm.faces.new(list(reversed(rings[-1])))
bm.normal_update()
# recess lights / intakes / engine cover behind a thin black bezel
for r, thick, depth in (("head", 0.012, -0.012), ("brake", 0.008, -0.006), ("mesh", 0.018, -0.04)):
    res = bmesh.ops.inset_region(bm, faces=groups.get(r, []), thickness=thick, depth=depth, use_even_offset=True)
    for f in res["faces"]:
        f.material_index = SI["black"]
for v in bm.verts:  # insets nudge centreline vertices off x=0; snap them back so the mirror welds a closed body
    if abs(v.co.x) < 0.015:
        v.co.x = 0.0
body_me = bpy.data.meshes.new("Body")
bm.to_mesh(body_me)
bm.free()
body = bpy.data.objects.new("Body", body_me)
bpy.context.collection.objects.link(body)
for n in SLOTS:
    body.data.materials.append(M[n])


def activate(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


activate(body)
mir = body.modifiers.new("Mirror", "MIRROR")
mir.use_clip = mir.use_mirror_merge = True
bev = body.modifiers.new("Bevel", "BEVEL")
bev.limit_method, bev.angle_limit, bev.width, bev.segments = "ANGLE", math.radians(28), 0.01, 2
for m in list(body.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)

# angular (octagonal, flat-topped) wheel arches: a closed pocket per wheel, walls in black
ARCH_R = (WR + 0.05) / math.cos(math.pi / 8)
for y in (FA, RA):
    for s in (1, -1):
        bpy.ops.mesh.primitive_cylinder_add(radius=ARCH_R, depth=0.5, vertices=8, location=(s * 0.82, y, WR + 0.02), rotation=(0, 0, math.pi / 8))
        cut = bpy.context.object
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        cut.rotation_euler = (0, math.pi / 2, 0)
        cut.data.materials.append(M["black"])
        activate(body)
        bo = body.modifiers.new("Arch", "BOOLEAN")
        bo.operation, bo.object, bo.solver = "DIFFERENCE", cut, "EXACT"
        bo.material_mode = "TRANSFER"
        bpy.ops.object.modifier_apply(modifier=bo.name)
        bpy.data.objects.remove(cut, do_unlink=True)
if hasattr(bpy.ops.object, "shade_smooth_by_angle"):
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(32))
else:
    bpy.ops.object.shade_smooth()

parts = [body]


def add(obj, material, name=None):
    obj.data.materials.clear()
    obj.data.materials.append(M[material])
    if name:
        obj.name = name
    parts.append(obj)
    return obj


def box(size, loc, material, rot=(0, 0, 0), bevel=0.0, name=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new("B", "BEVEL")
        b.width, b.segments = bevel, 3
        bpy.ops.object.modifier_apply(modifier=b.name)
    return add(o, material, name)


def cyl_y(r, depth, loc, material, verts=24):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc, rotation=(math.pi / 2, 0, 0))
    return add(bpy.context.object, material)


# ------------------------------------------------------------------ nose and tail details
box((0.5, 0.03, 0.07), (0, NOSE - 0.004, 0.31), "mesh", bevel=0.008, name="FrontIntake")
box((1.5, 0.16, 0.02), (0, NOSE + 0.04, 0.155), "black", bevel=0.005, name="Splitter")
EXHAUSTS = []
for s in (1, -1):
    box((0.09, 0.02, 0.025), (s * 0.6, NOSE + 0.02, 0.385), "indicator", bevel=0.005)
    box((0.46, 0.02, 0.04), (s * 0.6, TAIL + 0.004, 0.785), "brake", bevel=0.006, name="Taillight")  # slim light bar
    # mirror: body-colour housing on a black stalk at the A-pillar base
    box((0.16, 0.085, 0.075), (s * 1.0, -0.78, 0.90), "paint", bevel=0.025)
    box((0.13, 0.01, 0.058), (s * 1.0, -0.737, 0.90), "black")
    box((0.14, 0.035, 0.025), (s * 0.91, -0.80, 0.86), "black")
    # quad exhaust: two pairs at the outer bottom of the rear grille
    for x in (0.44, 0.58):
        cyl_y(0.042, 0.12, (s * x, TAIL + 0.02, 0.33), "chrome", 20)
        cyl_y(0.031, 0.12, (s * x, TAIL + 0.03, 0.33), "black", 16)
        e = bpy.data.objects.new(f"Exhaust_{'L' if s > 0 else 'R'}{0 if x < 0.5 else 1}", None)
        e.location = (s * x, TAIL + 0.09, 0.33)
        bpy.context.collection.objects.link(e)
        EXHAUSTS.append(e)
box((1.62, 0.03, 0.30), (0, TAIL + 0.004, 0.55), "mesh", bevel=0.01, name="RearGrille")
box((1.4, 0.3, 0.06), (0, TAIL - 0.1, 0.22), "black", bevel=0.01, name="Diffuser")
for s in (1, -1):
    box((0.03, 2.2, 0.05), (s * 0.935, 0.0, 0.17), "black", bevel=0.01)  # side skirts

# ------------------------------------------------------------------ interior seen through the glass
for s in (1, -1):
    box((0.46, 0.5, 0.12), (s * 0.33, 0.15, 0.42), "seat", bevel=0.04)
    box((0.46, 0.12, 0.55), (s * 0.33, 0.42, 0.66), "seat", rot=(0.25, 0, 0), bevel=0.04)
box((1.2, 0.35, 0.12), (0, -0.55, 0.66), "interior", bevel=0.03, name="Dash")
bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.022, location=(0.33, -0.36, 0.78), rotation=(math.radians(70), 0, 0))
add(bpy.context.object, "interior", "SteeringWheel")

# ------------------------------------------------------------------ wheels (pivot at the hub, spin about X)
def wheel(name, x, y):
    g = bpy.data.objects.new(name, None)
    g.location = (x, y, WR)
    bpy.context.collection.objects.link(g)
    s = 1 if x > 0 else -1
    objs = []

    def cx(r, depth, dx, material, verts=48):
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=(x + s * dx, y, WR), rotation=(0, math.pi / 2, 0))
        o = bpy.context.object
        objs.append(add(o, material))
        return o

    t = cx(WR, 0.26, 0, "tyre")
    b = t.modifiers.new("B", "BEVEL"); b.width, b.segments = 0.055, 4
    activate(t); bpy.ops.object.modifier_apply(modifier=b.name); bpy.ops.object.shade_smooth()
    cx(WR * 0.74, 0.255, 0.0, "black")             # rim barrel (dark, behind the spokes)
    cx(WR * 0.6, 0.025, 0.04, "disc", 40)          # brake disc
    bpy.ops.mesh.primitive_torus_add(major_radius=WR * 0.705, minor_radius=0.022, major_segments=48, minor_segments=8,
                                     location=(x + s * 0.12, y, WR), rotation=(0, math.pi / 2, 0))
    objs.append(add(bpy.context.object, "rim"))   # polished rim lip
    for k in range(10):                            # five twin spokes, hub -> lip
        a = (k // 2) * 2 * math.pi / 5 + (0.13 if k % 2 else -0.13)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x + s * 0.12, y + math.sin(a) * WR * 0.36, WR + math.cos(a) * WR * 0.36), rotation=(-a, 0, 0))
        sp = bpy.context.object
        sp.scale = (0.03, 0.045, WR * 0.66)
        bpy.ops.object.transform_apply(scale=True)
        objs.append(add(sp, "rim"))
    cx(0.075, 0.05, 0.125, "rim", 24)               # hub
    cx(0.035, 0.02, 0.15, "black", 5)               # centre nut
    for o in objs:
        o.parent = g
        o.matrix_parent_inverse = g.matrix_world.inverted()
    cal = box((0.06, 0.16, 0.1), (x + s * 0.075, y - 0.12, WR + 0.11), "caliper", bevel=0.015, name=f"{name}_Caliper")
    return g, cal


wheels = []
for name, x, y in (("Wheel_FL", TRACK / 2, FA), ("Wheel_FR", -TRACK / 2, FA), ("Wheel_RL", TRACK / 2, RA), ("Wheel_RR", -TRACK / 2, RA)):
    wheels.append(wheel(name, x, y))

# ------------------------------------------------------------------ join static parts, keep wheels separate
static = [p for p in parts if p.parent is None and not p.name.startswith("Wheel_")]
activate(body)
for o in static:
    o.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body = bpy.context.object
body.name = "CarBody"
bpy.ops.object.shade_auto_smooth(angle=math.radians(40)) if hasattr(bpy.ops.object, "shade_auto_smooth") else None

root = bpy.data.objects.new("Car", None)
bpy.context.collection.objects.link(root)
body.parent = root
for g, _ in wheels:
    g.parent = root
for e in EXHAUSTS:
    e.parent = root

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("CAR_BUILD", round(os.path.getsize(OUT) / 1024), "KB", "verts", len(body.data.vertices))
