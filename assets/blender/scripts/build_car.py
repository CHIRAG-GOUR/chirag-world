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
    "paint": mat("M_Paint", (0.95, 0.62, 0.02), 0.22, 0.35, coat=1.0),
    "glass": mat("M_Glass", (0.03, 0.035, 0.04), 0.04, 0.6, coat=1.0),
    "black": mat("M_Trim", (0.02, 0.02, 0.022), 0.45, 0.2),
    "mesh": mat("M_Mesh", (0.015, 0.015, 0.016), 0.6, 0.5),
    "tyre": mat("M_Tyre", (0.025, 0.025, 0.025), 0.85),
    "rim": mat("M_Rim", (0.55, 0.56, 0.58), 0.22, 1.0),
    "disc": mat("M_Disc", (0.35, 0.35, 0.36), 0.35, 1.0),
    "caliper": mat("M_Caliper", (0.02, 0.02, 0.02), 0.4, 0.3),
    "chrome": mat("M_Chrome", (0.9, 0.9, 0.92), 0.08, 1.0),
    "head": mat("M_Head", (0.85, 0.88, 0.92), 0.05, 0.3, emit=(1.0, 0.96, 0.86), emit_k=0.6),
    "brake": mat("M_Brake", (0.35, 0.02, 0.02), 0.15, 0.1, emit=(1.0, 0.05, 0.03), emit_k=0.4),
    "indicator": mat("M_Indicator", (0.6, 0.3, 0.02), 0.2, 0.1, emit=(1.0, 0.5, 0.05), emit_k=0.2),
    "interior": mat("M_Interior", (0.05, 0.045, 0.04), 0.7),
    "seat": mat("M_Seat", (0.08, 0.05, 0.03), 0.6),
}

# ------------------------------------------------------------------ body loft
# Half cross-section (x >= 0), bottom centre -> top centre: P0 bottom, P1 floor edge, P2 sill tuck, P3 shoulder
# crease, P4 deck/belt edge, P5 hood/roof side, P6 centre. Segments k = 0..5 join P(k) -> P(k+1).
# key columns: y, z_bottom, w_bottom, w_max, z_shoulder, w_deck, z_deck, w_roof, z_centre
KEYS = [
    (-2.16, 0.22, 0.55, 0.80, 0.40, 0.74, 0.46, 0.36, 0.50),
    (-2.06, 0.15, 0.74, 0.90, 0.46, 0.84, 0.56, 0.44, 0.60),
    (-1.80, 0.13, 0.82, 0.95, 0.55, 0.88, 0.66, 0.52, 0.70),
    (-1.30, 0.12, 0.82, 0.96, 0.59, 0.89, 0.73, 0.58, 0.77),
    (-0.95, 0.12, 0.82, 0.95, 0.60, 0.88, 0.78, 0.62, 0.81),
    (-0.45, 0.12, 0.82, 0.94, 0.61, 0.87, 0.83, 0.60, 1.02),
    (-0.10, 0.12, 0.82, 0.93, 0.62, 0.86, 0.85, 0.56, 1.15),
    (0.40, 0.12, 0.82, 0.94, 0.64, 0.87, 0.87, 0.56, 1.16),
    (0.85, 0.12, 0.82, 0.97, 0.67, 0.90, 0.90, 0.64, 1.04),
    (1.40, 0.13, 0.82, 0.98, 0.69, 0.91, 0.93, 0.70, 0.99),
    (1.95, 0.17, 0.78, 0.96, 0.70, 0.89, 0.93, 0.72, 0.97),
    (2.14, 0.25, 0.72, 0.94, 0.70, 0.87, 0.91, 0.70, 0.94),
]
STEPS = 48
NOSE, TAIL = KEYS[0][0], KEYS[-1][0]


def lerp_key(y):
    for a, b in zip(KEYS, KEYS[1:]):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            t = t * t * (3 - 2 * t)
            return [a[i] + (b[i] - a[i]) * t for i in range(9)]
    return list(KEYS[0] if y < NOSE else KEYS[-1])


def section(y):
    _, zb, wb, wm, zs, wd, zd, wr, zr = lerp_key(y)
    return [(0.0, zb), (wb, zb), (wm, zb + 0.13), (wm, zs), (wd, zd), (wr, zr - 0.03), (0.0, zr)]


# body material slots
SLOTS = ["paint", "glass", "mesh", "head", "brake", "black"]
SI = {n: i for i, n in enumerate(SLOTS)}


def region(k, yc):
    """Material for a loft face from its segment k and station centre yc."""
    if k == 4 and -0.9 < yc < 0.62:
        return "glass"  # side windows
    if k == 5 and (-0.93 < yc < -0.14 or 0.44 < yc < 0.85):
        return "glass"  # windshield, rear window
    if k == 5 and 0.95 < yc < 1.85:
        return "mesh"  # louvred engine cover
    if k == 4 and -2.13 < yc < -1.74:
        return "head"  # slanted headlights on the wing tops
    if k == 3 and yc > 1.93:
        return "brake"  # wrap-around tail-light corners
    if k == 2 and 0.5 < yc < 0.95:
        return "mesh"  # big side intake ahead of the rear wheel
    return "paint"


ys = [NOSE + (TAIL - NOSE) * i / STEPS for i in range(STEPS + 1)]
bm = bmesh.new()
rings = [[bm.verts.new((x, y, z)) for x, z in section(y)] for y in ys]
NP = len(rings[0])
groups = {}
for i in range(len(rings) - 1):
    yc = (ys[i] + ys[i + 1]) / 2
    for k in range(NP - 1):
        f = bm.faces.new((rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]))
        r = region(k, yc)
        f.material_index = SI[r]
        groups.setdefault(r, []).append(f)
bm.faces.new(list(reversed(rings[0])))
bm.faces.new(rings[-1])
bm.normal_update()
# recess the lights / intakes / engine cover behind a thin black bezel
for r, thick, depth in (("head", 0.012, -0.01), ("brake", 0.01, -0.008), ("mesh", 0.02, -0.035)):
    res = bmesh.ops.inset_region(bm, faces=groups.get(r, []), thickness=thick, depth=depth, use_even_offset=True)
    for f in res["faces"]:
        f.material_index = SI["black"]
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
bev.limit_method, bev.angle_limit, bev.width, bev.segments = "ANGLE", math.radians(28), 0.012, 2
for m in list(body.modifiers):
    bpy.ops.object.modifier_apply(modifier=m.name)

# wheel wells: a closed pocket per wheel (cutter only reaches 0.4 m into the body), walls in black
for y in (FA, RA):
    for s in (1, -1):
        bpy.ops.mesh.primitive_cylinder_add(radius=WR + 0.04, depth=0.5, vertices=48, location=(s * 0.82, y, WR + 0.02), rotation=(0, math.pi / 2, 0))
        cut = bpy.context.object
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


# ------------------------------------------------------------------ nose and tail details (the end caps are flat)
box((0.5, 0.03, 0.09), (0, NOSE - 0.005, 0.31), "mesh", bevel=0.01, name="FrontIntake")
for s in (1, -1):
    box((0.24, 0.03, 0.08), (s * 0.5, NOSE - 0.005, 0.32), "mesh", bevel=0.01)
    box((0.1, 0.02, 0.03), (s * 0.66, NOSE - 0.004, 0.40), "indicator", bevel=0.005)
    box((0.42, 0.03, 0.06), (s * 0.62, TAIL + 0.005, 0.83), "brake", rot=(0, s * 0.06, 0), bevel=0.01, name="Taillight")
    # mirror: body-colour housing on a black stalk at the A-pillar base
    box((0.15, 0.09, 0.08), (s * 0.99, -0.8, 0.87), "paint", bevel=0.025)
    box((0.12, 0.012, 0.06), (s * 0.99, -0.755, 0.87), "black")
    box((0.16, 0.04, 0.03), (s * 0.9, -0.8, 0.83), "black")
    for x in (0.2, 0.32):
        cyl_y(0.045, 0.1, (s * x, TAIL + 0.02, 0.34), "chrome", 20)
        cyl_y(0.032, 0.1, (s * x, TAIL + 0.025, 0.34), "black", 16)
box((1.7, 0.03, 0.32), (0, TAIL + 0.005, 0.57), "mesh", bevel=0.01, name="RearGrille")
box((1.5, 0.3, 0.06), (0, TAIL - 0.1, 0.21), "black", bevel=0.01, name="Diffuser")
box((1.62, 0.12, 0.025), (0, -2.12, 0.16), "black", bevel=0.005, name="Splitter")
for s in (1, -1):
    box((0.03, 2.3, 0.05), (s * 0.93, 0.0, 0.16), "black", bevel=0.01)  # side skirts

# ------------------------------------------------------------------ interior seen through the glass
for s in (1, -1):
    box((0.46, 0.5, 0.12), (s * 0.33, 0.15, 0.42), "seat", bevel=0.04)
    box((0.46, 0.12, 0.55), (s * 0.33, 0.42, 0.66), "seat", rot=(0.25, 0, 0), bevel=0.04)
box((1.7, 0.4, 0.15), (0, -0.62, 0.74), "interior", bevel=0.03, name="Dash")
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
    for k in range(5):                             # five spokes, hub -> lip, slightly dished
        a = k * 2 * math.pi / 5
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x + s * 0.12, y + math.sin(a) * WR * 0.36, WR + math.cos(a) * WR * 0.36), rotation=(-a, 0, 0))
        sp = bpy.context.object
        sp.scale = (0.03, 0.075, WR * 0.66)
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

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("CAR_BUILD", round(os.path.getsize(OUT) / 1024), "KB", "verts", len(body.data.vertices))
