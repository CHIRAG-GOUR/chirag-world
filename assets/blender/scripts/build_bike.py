"""
Build Chirag's motorcycle: a modern-classic 1200 cc parallel-twin roadster (round headlamp, twin clocks,
knee-padded tank, finned barrels, peashooter pipes, laced wheels, twin shocks). Original design: no
manufacturer names, logos or badges. Livery: orange tank with a light-blue top panel.

    G:\\blender.exe -b --python assets/blender/scripts/build_bike.py -- public/models/bike.glb [preview.png]

Bike faces -Y in Blender (= +Z in glTF / three.js), Z up, ground at z = 0, centred between the axles.
Nodes the game drives:
  Steer    pivot on the steering head; its local Z (glTF local Y) is the steering axis
  Wheel_F  child of Steer, pivot on the front axle, spins about X
  Wheel_R  pivot on the rear axle, spins about X
  Stand    side stand (hidden while riding)
  Seat     empty where the rider's hips go; Pipe_L / Pipe_R empties at the muffler tips
Materials the game reads: M_Lamp (headlamp), M_Tail (tail lamp).
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.join(ROOT, argv[0] if argv else "public/models/bike.glb")
PREVIEW = argv[1] if len(argv) > 1 else None
OUT_BLEND = os.path.join(ROOT, "assets", "blender", "source", "bike.blend")

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m)

TAU = math.tau
FA, RA = -0.73, 0.72            # axle y (front is -Y)
RF, RR = 0.335, 0.33            # tyre outer radius front / rear
HEAD = Vector((0, -0.50, 1.00))  # steering head (top of the fork axis)
AXLE_F = Vector((0, FA, RF))
FORK_U = (HEAD - AXLE_F).normalized()  # up the fork
FORK_L = (HEAD - AXLE_F).length


# ---------------------------------------------------------------- materials
def mat(name, rgb, rough=0.5, metal=0.0, coat=0.0, emit=None, emit_k=0.0, tex=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.04
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_k
    if tex is not None:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = tex
        nt.links.new(n.outputs["Color"], b.inputs["Base Color"])
        if emit:
            nt.links.new(n.outputs["Color"], b.inputs["Emission Color"])
    return m


def dial_texture(size=256):
    """Clock face: black dial, white ticks and numerals-free scale, orange needle."""
    img = bpy.data.images.new("T_Dial", size, size)
    px = [0.0] * (size * size * 4)
    c = size / 2
    for y in range(size):
        for x in range(size):
            dx, dy = x - c + 0.5, y - c + 0.5
            r = math.hypot(dx, dy) / c
            a = math.atan2(dy, dx)
            col = (0.03, 0.03, 0.035)
            if r > 0.98:
                col = (0.2, 0.2, 0.2)
            else:
                ang = (math.degrees(-a) + 360 + 225) % 360  # 0 at lower left, sweeping clockwise over the top
                if ang <= 270:
                    k = ang / 270 * 26
                    major = abs(k - round(k)) < 0.06 and round(k) % 2 == 0
                    minor = abs(k - round(k)) < 0.05
                    if (major and 0.72 < r < 0.9) or (minor and 0.8 < r < 0.9):
                        col = (0.95, 0.95, 0.92)
                    if ang > 215 and 0.86 < r < 0.92:
                        col = (0.85, 0.1, 0.08)  # red zone
                na = math.radians(-(60 - 225))  # needle at rest-ish
                nd = abs(math.sin(a - na)) * r
                if r < 0.75 and nd < 0.018 and math.cos(a - na) > 0:
                    col = (1.0, 0.45, 0.05)
                if r < 0.08:
                    col = (0.6, 0.6, 0.62)
            i = (y * size + x) * 4
            px[i:i + 4] = (*col, 1.0)
    img.pixels = px
    img.pack()
    return img


M = {
    "orange": mat("M_Paint", (0.93, 0.26, 0.02), 0.22, 0.15, coat=1.0),
    "blue": mat("M_Paint2", (0.55, 0.78, 0.86), 0.22, 0.12, coat=1.0),
    "pin": mat("M_Pinstripe", (0.02, 0.02, 0.02), 0.3, 0.2, coat=1.0),
    "gloss": mat("M_GlossBlack", (0.012, 0.012, 0.014), 0.2, 0.2, coat=1.0),
    "black": mat("M_Frame", (0.015, 0.015, 0.017), 0.38, 0.35),
    "engine": mat("M_Engine", (0.04, 0.04, 0.045), 0.45, 0.6),
    "alu": mat("M_Alu", (0.62, 0.63, 0.65), 0.28, 1.0),
    "brushed": mat("M_Brushed", (0.75, 0.75, 0.76), 0.18, 1.0),
    "chrome": mat("M_Chrome", (0.92, 0.92, 0.94), 0.05, 1.0),
    "rubber": mat("M_Rubber", (0.018, 0.018, 0.018), 0.85),
    "tyre": mat("M_Tyre", (0.022, 0.022, 0.022), 0.8),
    "seat": mat("M_Seat", (0.025, 0.022, 0.02), 0.62),
    "stitch": mat("M_Stitch", (0.25, 0.24, 0.22), 0.7),
    "glass": mat("M_Glass", (0.6, 0.62, 0.65), 0.03, 0.5, coat=1.0),
    "lamp": mat("M_Lamp", (0.95, 0.93, 0.88), 0.05, 0.0, emit=(1.0, 0.96, 0.86), emit_k=0.8),
    "tail": mat("M_Tail", (0.35, 0.01, 0.01), 0.15, 0.0, emit=(1.0, 0.05, 0.03), emit_k=0.6),
    "amber": mat("M_Amber", (0.9, 0.45, 0.02), 0.15, 0.0, emit=(1.0, 0.5, 0.05), emit_k=0.3),
    "disc": mat("M_Disc", (0.5, 0.5, 0.52), 0.3, 1.0),
    "chain": mat("M_Chain", (0.12, 0.12, 0.13), 0.4, 0.9),
    "plate": mat("M_Plate", (0.85, 0.84, 0.8), 0.6),
    "radiator": mat("M_Radiator", (0.05, 0.05, 0.055), 0.6, 0.5),
}
M["dial"] = mat("M_Dial", (1, 1, 1), 0.3, 0.0, emit=(1, 1, 1), emit_k=0.35, tex=dial_texture())


# ---------------------------------------------------------------- helpers
def finish(name, bm, material, smooth=True, parent=None, weighted=False):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    mats = material if isinstance(material, (list, tuple)) else [material]
    for k in mats:
        me.materials.append(M[k])
    if weighted:
        mod = o.modifiers.new("wn", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
    if parent:
        attach(o, parent)
    return o


def attach(o, parent):
    """Parent keeping the world transform."""
    o.parent = parent
    o.matrix_parent_inverse = parent.matrix_world.inverted()


def empty(name, loc, parent=None, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    bpy.context.view_layer.update()
    if parent:
        attach(e, parent)
    return e


def frame_to(p0, p1):
    """Matrix taking local +Z (length 1) onto the segment p0 -> p1."""
    d = p1 - p0
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return Matrix.Translation(p0) @ q.to_matrix().to_4x4()


def lathe(name, profile, material, p0, p1, segs=32, parent=None, arc=(0.0, TAU), cap=True):
    """Revolve `profile` [(radius, t)] round the axis p0 -> p1, t in metres from p0.
    For an axis along +X, angle 0 points down (-Z), pi/2 to the rear (+Y), pi up, 3pi/2 forward."""
    bm = bmesh.new()
    mw = frame_to(Vector(p0), Vector(p1))
    full = abs(arc[1] - arc[0] - TAU) < 1e-6
    n = segs if full else segs + 1
    rings = []
    for k in range(n):
        a = arc[0] + (arc[1] - arc[0]) * k / segs
        ring = [bm.verts.new(mw @ Vector((r * math.cos(a), r * math.sin(a), t))) for r, t in profile]
        rings.append(ring)
    for k in range(segs):
        r0, r1 = rings[k], rings[(k + 1) % n]
        for i in range(len(profile) - 1):
            try:
                bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
            except ValueError:
                pass
    if cap and full:
        for i in (0, len(profile) - 1):
            if profile[i][0] > 1e-4:
                ring = [rings[k][i] for k in range(segs)]
                try:
                    bm.faces.new(ring if i else list(reversed(ring)))
                except ValueError:
                    pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(name, bm, material, parent=parent)


def tube(name, p0, p1, r, material, parent=None, segs=16):
    L = (Vector(p1) - Vector(p0)).length
    return lathe(name, [(0, 0), (r, 0), (r, L), (0, L)], material, p0, p1, segs, parent)


def pipe(name, pts, r, material, parent=None, res=10, closed=False):
    """Smooth tube through points (auto bezier handles), converted to a mesh."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = 4
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    sp.use_cyclic_u = closed
    tmp = bpy.data.objects.new(name + "_c", cu)
    bpy.context.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp, do_unlink=True)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    return finish(name, bm, material, parent=parent)


def rbox(name, size, loc, material, bevel=0.01, rot=(0, 0, 0), parent=None, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, profile=0.5, affect="EDGES", clamp_overlap=True)
    R = Matrix.Translation(Vector(loc)) @ (Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"))
    bmesh.ops.transform(bm, matrix=R, verts=bm.verts)
    return finish(name, bm, material, parent=parent, weighted=True)


def box_between(name, p0, p1, w, h, material, parent=None, bevel=0.006):
    """Rectangular section beam from p0 to p1 (w across x, h vertical-ish)."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    o = rbox(name, (w, d.length, h), (0, 0, 0), material, bevel)
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    o.matrix_world = Matrix.Translation((p0 + p1) / 2) @ q.to_matrix().to_4x4()
    if parent:
        attach(o, parent)
    return o


def loft(name, rings, material, parent=None, mats=None):
    """Skin consecutive closed rings (same vertex count); caps both ends. mats(face_center) -> material index."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(list(reversed(vs[0])))
    bm.faces.new(vs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if mats:
        for f in bm.faces:
            f.material_index = mats(f.calc_center_median())
    return finish(name, bm, material, parent=parent)


def subsurf(o, levels=1):
    m = o.modifiers.new("sub", "SUBSURF")
    m.levels = m.render_levels = levels
    return o


def superellipse(cx, cz, w, ht, hb, n=32, e=2.6, y=0.0, tunnel=0.0):
    """Ring in the x/z plane at y: rounded-square section, separate top / bottom heights, optional frame tunnel."""
    pts = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        x = cx + w * math.copysign(abs(c) ** (2 / e), c)
        h = ht if s >= 0 else hb
        z = cz + h * math.copysign(abs(s) ** (2 / e), s)
        if s < 0 and tunnel:
            z += tunnel * max(0.0, 1 - abs(x - cx) / (w * 0.45)) ** 2  # concave underside over the frame
        pts.append(Vector((x, y, z)))
    return pts


def mirror_x(pts):
    return [Vector((-p[0], p[1], p[2])) for p in pts]


# ---------------------------------------------------------------- root + steering pivot
root = empty("Bike", (0, 0, 0))
steer = empty("Steer", HEAD, root, rot=(-math.atan2(FORK_U.y, FORK_U.z), 0, 0))
assert (steer.matrix_world.to_3x3() @ Vector((0, 0, 1)) - FORK_U).length < 1e-4


def fork_pt(s, x=0.0):
    """Point s metres up the fork axis from the front axle, x across."""
    return AXLE_F + FORK_U * s + Vector((x, 0, 0))


# ---------------------------------------------------------------- wheels
def wheel(name, y, r_out, rim_r, width, parent, front):
    hub = Vector((0, y, r_out))
    w = empty(name, hub, parent)
    X = Vector((1, 0, 0))
    a0, a1 = hub - X * 0.5, hub + X * 0.5  # lathe axis along x through the hub (t measured from a0)
    # tyre: rounded section, sidewall bead and a centre tread groove
    rc, hw = (r_out + rim_r) / 2, width / 2
    prof = []
    for i in range(25):
        a = -math.pi / 2 + math.pi * i / 24
        rr = rc + (r_out - rc) * math.cos(a) ** 0.8 if math.cos(a) > 0 else rc
        groove = 0.004 if i in (9, 15) else 0.0  # two tread grooves round the crown
        prof.append((rim_r + (rr - rim_r) * (0.15 + 0.85 * (math.cos(a) ** 0.6 if math.cos(a) > 0 else 0)) - groove, 0.5 + hw * math.sin(a)))
    prof = [(rim_r - 0.004, 0.5 - hw * 0.8)] + prof + [(rim_r - 0.004, 0.5 + hw * 0.8)]
    lathe(f"{name}_Tyre", prof, "tyre", a0, a1, 72, w, cap=False)  # open centre: spokes and rim show through
    # rim: polished channel with raised lips
    rp = [(rim_r - 0.022, 0.5 - hw * 0.62), (rim_r + 0.006, 0.5 - hw * 0.66), (rim_r + 0.004, 0.5 - hw * 0.5),
          (rim_r - 0.01, 0.5 - hw * 0.3), (rim_r - 0.014, 0.5), (rim_r - 0.01, 0.5 + hw * 0.3),
          (rim_r + 0.004, 0.5 + hw * 0.5), (rim_r + 0.006, 0.5 + hw * 0.66), (rim_r - 0.022, 0.5 + hw * 0.62)]
    lathe(f"{name}_Rim", rp, "chrome", a0, a1, 72, w, cap=False)
    # hub with spoke flanges
    hp = [(0.018, 0.5 - 0.09), (0.03, 0.5 - 0.09), (0.03, 0.5 - 0.07), (0.068, 0.5 - 0.055), (0.068, 0.5 - 0.045),
          (0.045, 0.5 - 0.04), (0.04, 0.5), (0.045, 0.5 + 0.04), (0.068, 0.5 + 0.045), (0.068, 0.5 + 0.055),
          (0.03, 0.5 + 0.07), (0.03, 0.5 + 0.09), (0.018, 0.5 + 0.09)]
    lathe(f"{name}_Hub", hp, "alu", a0, a1, 32, w)
    # 36 tangentially laced spokes, crossing in pairs
    bm = bmesh.new()
    for k in range(36):
        side = 1 if k % 2 else -1
        ang = TAU * k / 36
        lean = side * (0.42 if (k // 2) % 2 else -0.42)
        p_hub = hub + Vector((side * 0.05, math.cos(ang) * 0.062, math.sin(ang) * 0.062))
        p_rim = hub + Vector((side * 0.012, math.cos(ang + lean) * (rim_r - 0.016), math.sin(ang + lean) * (rim_r - 0.016)))
        d = p_rim - p_hub
        g = bmesh.ops.create_cone(bm, cap_ends=False, segments=6, radius1=0.0022, radius2=0.0022, depth=d.length)
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        bmesh.ops.transform(bm, verts=g["verts"], matrix=Matrix.Translation((p_hub + p_rim) / 2) @ q.to_matrix().to_4x4())
        g = bmesh.ops.create_cube(bm, size=0.009)  # nipple at the rim
        bmesh.ops.translate(bm, verts=g["verts"], vec=p_rim)
    finish(f"{name}_Spokes", bm, "chrome", parent=w)
    # brake disc (right side, -x) with drilled holes, and on the rear a sprocket on the left
    dr = 0.155 if front else 0.125
    dx = -0.075 if front else -0.07
    lathe(f"{name}_Disc", [(dr * 0.7, 0.5 + dx - 0.0025), (dr, 0.5 + dx - 0.0025), (dr, 0.5 + dx + 0.0025), (dr * 0.7, 0.5 + dx + 0.0025), (dr * 0.7, 0.5 + dx - 0.0025)], "disc", a0, a1, 64, w, cap=False)
    for k in range(6):  # floating-disc carrier arms
        ang = TAU * k / 6
        tube(f"{name}_Arm{k}", hub + Vector((dx, math.cos(ang) * 0.04, math.sin(ang) * 0.04)), hub + Vector((dx, math.cos(ang) * dr * 0.72, math.sin(ang) * dr * 0.72)), 0.006, "alu", w, 8)
    bm = bmesh.new()
    for ring_r, cnt in ((dr * 0.8, 18), (dr * 0.9, 18)):
        for k in range(cnt):
            ang = TAU * k / cnt + (0.17 if ring_r > dr * 0.85 else 0)
            g = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.0045, radius2=0.0045, depth=0.0062)
            bmesh.ops.rotate(bm, verts=g["verts"], cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
            bmesh.ops.translate(bm, verts=g["verts"], vec=hub + Vector((dx, math.cos(ang) * ring_r, math.sin(ang) * ring_r)))
    finish(f"{name}_DiscHoles", bm, "black", parent=w)
    if not front:
        bm = bmesh.new()
        teeth, r0, r1 = 42, 0.105, 0.113
        ring_pts = []
        for k in range(teeth * 2):
            ang = TAU * k / (teeth * 2)
            rr = r1 if k % 2 else r0
            ring_pts.append(hub + Vector((0.075, math.cos(ang) * rr, math.sin(ang) * rr)))
        top = [bm.verts.new(p) for p in ring_pts]
        f = bm.faces.new(top)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)], vec=Vector((0.006, 0, 0)))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(f"{name}_Sprocket", bm, "chain", smooth=False, parent=w)
    return w


wheel_f = wheel("Wheel_F", FA, RF, 0.232, 0.11, steer, True)
wheel_r = wheel("Wheel_R", RA, RR, 0.218, 0.15, root, False)

# ---------------------------------------------------------------- front end (all children of Steer)
for side in (-1, 1):
    x = side * 0.1
    lathe(f"Stanchion_{side}", [(0, 0), (0.021, 0), (0.021, FORK_L - 0.36), (0.0, FORK_L - 0.36)], "chrome", fork_pt(0.36, x), fork_pt(FORK_L + 0.02, x), 20, steer)
    gaiter = [(0.0, 0.0)]
    for i in range(15):
        gaiter.append((0.031 if i % 2 else 0.037, 0.012 + i * 0.011))
    gaiter.append((0.0, 0.17))
    lathe(f"Gaiter_{side}", gaiter, "rubber", fork_pt(0.19, x), fork_pt(0.36, x), 20, steer)
    lathe(f"ForkLeg_{side}", [(0, 0), (0.026, 0), (0.033, 0.03), (0.033, 0.2), (0.026, 0.22), (0, 0.22)], "black", fork_pt(-0.03, x), fork_pt(0.19, x), 20, steer)
    tube(f"AxleCap_{side}", fork_pt(0, x) + Vector((side * 0.01, 0, 0)), fork_pt(0, x) + Vector((side * 0.03, 0, 0)), 0.016, "alu", steer)
# triple clamps + caliper (on the right leg, behind the disc)
for s, h in ((FORK_L + 0.005, 0.03), (FORK_L - 0.12, 0.035)):
    c = fork_pt(s)
    o = rbox(f"Clamp_{s:.2f}", (0.29, 0.085, h), c, "alu", 0.012, parent=steer)
rbox("Caliper_F", (0.032, 0.09, 0.055), fork_pt(0.05, -0.1) + Vector((0.02, 0.1, 0.07)), "gloss", 0.01, rot=(0.6, 0, 0), parent=steer)
# front mudguard: short black blade
lathe("Fender_F", [(0.365, -0.065), (0.372, -0.05), (0.375, 0.0), (0.372, 0.05), (0.365, 0.065)], "gloss",
      AXLE_F, AXLE_F + Vector((1, 0, 0)), 48, steer, arc=(0.85 * math.pi, 1.5 * math.pi), cap=False)
for side in (-1, 1):
    pipe(f"FenderStay_{side}", [fork_pt(0.0, side * 0.075), fork_pt(0.0, side * 0.075) + Vector((0, -0.06, 0.29)), fork_pt(0.0, side * 0.075) + Vector((0, -0.2, 0.25))], 0.005, "black", steer)
# headlamp: chrome bucket, glass, reflector, LED ring; ears to the bottom clamp; amber indicators
LAMP = Vector((0, -0.705, 0.96))
FWD = Vector((0, -1, 0))
lathe("Headlamp_Bucket", [(0.0, -0.12), (0.05, -0.115), (0.08, -0.09), (0.096, -0.05), (0.1, -0.01), (0.1, 0.0), (0.094, 0.003)], "chrome", LAMP, LAMP + FWD, 40, steer)
lathe("Headlamp_Reflector", [(0.012, -0.06), (0.05, -0.045), (0.085, -0.01), (0.09, -0.002)], "chrome", LAMP, LAMP + FWD, 40, steer, cap=False)
lathe("Headlamp_Lamp", [(0.0, -0.05), (0.018, -0.05), (0.02, -0.03), (0.0, -0.028)], "lamp", LAMP, LAMP + FWD, 20, steer)
lathe("Headlamp_Ring", [(0.064, -0.004), (0.074, -0.004), (0.074, 0.002), (0.064, 0.002)], "lamp", LAMP, LAMP + FWD, 40, steer)
lathe("Headlamp_Glass", [(0.0, 0.016), (0.04, 0.013), (0.07, 0.007), (0.092, 0.0)], "glass", LAMP, LAMP + FWD, 40, steer, cap=False)
lathe("Headlamp_Bezel", [(0.088, -0.004), (0.103, -0.002), (0.103, 0.006), (0.09, 0.008)], "chrome", LAMP, LAMP + FWD, 40, steer)
for side in (-1, 1):
    pipe(f"LampEar_{side}", [LAMP + Vector((side * 0.098, 0.02, 0)), LAMP + Vector((side * 0.12, 0.1, -0.03)), fork_pt(FORK_L - 0.12, side * 0.12)], 0.009, "black", steer)
    ind = LAMP + Vector((side * 0.2, 0.06, -0.05))
    pipe(f"IndStalk_F{side}", [LAMP + Vector((side * 0.11, 0.08, -0.04)), ind + Vector((side * -0.02, 0.0, 0))], 0.006, "black", steer)
    lathe(f"Indicator_F{side}", [(0.0, -0.03), (0.018, -0.028), (0.022, 0.0), (0.016, 0.02), (0.0, 0.022)], "amber", ind + Vector((0, 0.02, 0)), ind + Vector((0, 0.02, 0)) + FWD, 16, steer)
# handlebar: rises from the top clamp and sweeps back to the rider; grips, levers, switch pods, mirrors, clocks
top = fork_pt(FORK_L + 0.03)
bar = [Vector((-0.38, 0.12, 0.1)), Vector((-0.27, 0.06, 0.095)), Vector((-0.14, -0.005, 0.07)), Vector((0, -0.012, 0.065)),
       Vector((0.14, -0.005, 0.07)), Vector((0.27, 0.06, 0.095)), Vector((0.38, 0.12, 0.1))]
pipe("Handlebar", [top + v for v in bar], 0.0115, "chrome", steer, res=16)
for side in (-1, 1):
    for k in (-1, 1):
        tube(f"BarRiser_{side}{k}", top + Vector((side * 0.045, k * 0.012, -0.01)), top + Vector((side * 0.045, k * 0.012, 0.07)), 0.012, "alu", steer)
    g0, g1 = top + Vector((side * 0.3, 0.085, 0.098)), top + Vector((side * 0.41, 0.13, 0.1))
    grip = [(0, 0)] + [(0.0175 if i % 2 else 0.0195, 0.006 + i * 0.0085) for i in range(14)] + [(0.017, 0.122), (0, 0.124)]
    lathe(f"Grip_{side}", grip, "rubber", g0, g0 + (g1 - g0).normalized(), 20, steer)
    rbox(f"Switch_{side}", (0.05, 0.045, 0.04), top + Vector((side * 0.265, 0.065, 0.1)), "black", 0.012, parent=steer)
    pipe(f"Lever_{side}", [top + Vector((side * 0.25, 0.04, 0.1)), top + Vector((side * 0.31, 0.0, 0.09)), top + Vector((side * 0.4, 0.035, 0.085))], 0.0055, "alu", steer)
    stalk = [top + Vector((side * 0.235, 0.07, 0.11)), top + Vector((side * 0.27, 0.09, 0.25)), top + Vector((side * 0.33, 0.1, 0.32))]
    pipe(f"MirrorStalk_{side}", stalk, 0.0055, "chrome", steer)
    mc = stalk[-1] + Vector((side * 0.02, 0, 0.02))
    lathe(f"Mirror_{side}", [(0.0, -0.02), (0.035, -0.017), (0.048, -0.004), (0.05, 0.0)], "chrome", mc, mc + Vector((0, 1, 0)), 28, steer)
    lathe(f"MirrorGlass_{side}", [(0.0, 0.001), (0.046, 0.0)], "glass", mc, mc + Vector((0, 1, 0)), 28, steer)
rbox("Reservoir", (0.04, 0.03, 0.025), top + Vector((-0.2, 0.06, 0.13)), "black", 0.008, parent=steer)
for side in (-1, 1):
    gc = top + Vector((side * 0.075, 0.03, 0.16))
    aim = Vector((0, 0.55, 0.85)).normalized()
    lathe(f"Clock_{side}", [(0.0, -0.05), (0.04, -0.05), (0.046, -0.03), (0.048, 0.0), (0.044, 0.004)], "chrome", gc, gc + aim, 32, steer)
    lathe(f"ClockFace_{side}", [(0.0, 0.001), (0.043, 0.0)], "dial", gc, gc + aim, 32, steer)
    lathe(f"ClockGlass_{side}", [(0.0, 0.007), (0.044, 0.004)], "glass", gc, gc + aim, 32, steer, cap=False)
rbox("ClockBracket", (0.2, 0.05, 0.012), top + Vector((0, 0.02, 0.12)), "black", 0.004, parent=steer)

# UV the clock faces so the dial texture maps flat across them
for side in (-1, 1):
    o = bpy.data.objects[f"ClockFace_{side}"]
    me = o.data
    uv = me.uv_layers.new(name="UVMap")
    c = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
    aim = Vector((0, 0.55, 0.85)).normalized()
    ux = Vector((1, 0, 0))
    uy = aim.cross(ux).normalized()
    for loop in me.loops:
        p = me.vertices[loop.vertex_index].co - c
        uv.data[loop.index].uv = (0.5 + p.dot(ux) / 0.088, 0.5 - p.dot(uy) / 0.088)

# ---------------------------------------------------------------- tank (lofted, two-tone)
tank_rings = []
N = 26
for i in range(N + 1):
    t = i / N
    y = -0.47 + t * 0.6
    front = math.sin(min(1.0, t / 0.16) * math.pi / 2) ** 0.55
    back = math.sin(min(1.0, (1 - t) / 0.14) * math.pi / 2) ** 0.5
    w = (0.172 - 0.07 * t ** 1.6) * front * back + 0.004
    ztop = 1.045 + 0.05 * math.sin(math.pi * min(1, t * 1.25)) - 0.08 * t ** 2
    zbot = 0.86 + 0.02 * (1 - t)
    zc = (ztop + zbot) / 2 - 0.01
    tank_rings.append(superellipse(0, zc, w, (ztop - zc) * front ** 0.3 * back ** 0.4 + 0.004, (zc - zbot) * front ** 0.3 * back ** 0.4 + 0.004, 40, 2.8, y, tunnel=0.035))


def tank_mat(c):
    # light-blue top panel, a fine black pinstripe where it meets the orange flanks
    up = (c.z - 0.955) / max(1e-4, math.hypot(c.x, c.z - 0.955))
    if up > 0.72:
        return 1
    if up > 0.62:
        return 2
    return 0


tank = subsurf(loft("Tank", tank_rings, ["orange", "blue", "pin"], root, mats=tank_mat), 1)
for side in (-1, 1):
    bm = bmesh.new()  # rubber knee pad: a flattened ellipsoid let into the tank flank
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=1.0)
    bmesh.ops.scale(bm, vec=Vector((0.012, 0.085, 0.05)), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector((side * 0.148, -0.13, 0.955)), verts=bm.verts)
    finish(f"KneePad_{side}", bm, "rubber", parent=root)
    lathe(f"TankBadge_{side}", [(0.0, 0.0), (0.022, 0.0), (0.024, 0.004), (0.0, 0.006)], "chrome",
          Vector((side * 0.165, -0.34, 0.99)), Vector((side * 1.165, -0.34, 0.99)), 24, root)
lathe("FillerCap", [(0.0, 0.0), (0.038, 0.0), (0.04, 0.01), (0.034, 0.018), (0.0, 0.02)], "brushed", Vector((0, -0.31, 1.085)), Vector((0, -0.31, 2.085)), 28, root)

# ---------------------------------------------------------------- seat (lofted bench, stitched piping)
seat_rings = []
for i in range(21):
    t = i / 20
    y = 0.08 + t * 0.62
    w = 0.145 - 0.02 * t + (0.02 if 0.25 < t < 0.6 else 0) * math.sin((t - 0.25) / 0.35 * math.pi)
    ztop = 0.905 + 0.035 * max(0, t - 0.6) / 0.4 - 0.015 * math.sin(math.pi * min(1, t / 0.55))
    end = math.sin(min(1.0, t / 0.08, (1 - t) / 0.08) * math.pi / 2) ** 0.4
    seat_rings.append(superellipse(0, 0.85, w * end + 0.003, (ztop - 0.85) * end + 0.003, 0.05 * end + 0.003, 32, 3.2, y))
seat = subsurf(loft("Seat", seat_rings, "seat", root), 1)
for side in (-1, 1):
    pipe(f"SeatPiping_{side}", [Vector((side * (0.138 - 0.01 * t), 0.12 + t * 0.55, 0.888 + 0.03 * max(0, t - 0.6))) for t in (0, 0.25, 0.5, 0.75, 1.0)], 0.0035, "stitch", root)
for k in range(7):  # horizontal pleats across the rider's part
    y = 0.16 + k * 0.045
    pipe(f"Pleat_{k}", [Vector((-0.11, y, 0.896)), Vector((0, y, 0.901)), Vector((0.11, y, 0.896))], 0.0025, "stitch", root)

# ---------------------------------------------------------------- frame, swingarm, shocks
for side in (-1, 1):
    x = side * 0.1
    pipe(f"Downtube_{side}", [Vector((side * 0.04, -0.47, 0.92)), Vector((side * 0.075, -0.43, 0.6)), Vector((x, -0.34, 0.24)),
                              Vector((x, -0.05, 0.17)), Vector((x, 0.2, 0.26)), Vector((x, 0.26, 0.48)), Vector((x, 0.24, 0.8))], 0.019, "black", root)
    pipe(f"SeatRail_{side}", [Vector((side * 0.07, -0.05, 0.87)), Vector((x, 0.24, 0.81)), Vector((x, 0.6, 0.82)), Vector((side * 0.09, 0.92, 0.84))], 0.016, "black", root)
    box_between(f"Swingarm_{side}", (side * 0.11, 0.26, 0.42), (side * 0.105, RA + 0.02, RR), 0.03, 0.05, "black", root)
    tube(f"AxleCapR_{side}", (side * 0.1, RA, RR), (side * 0.135, RA, RR), 0.015, "alu", root)
    # twin shocks: black body, chrome shaft, black coil spring wound round it
    lo, hi = Vector((side * 0.125, 0.62, 0.38)), Vector((side * 0.125, 0.5, 0.8))
    tube(f"ShockEyeL_{side}", lo, lo + (hi - lo).normalized() * 0.04, 0.018, "alu", root)
    tube(f"ShockShaft_{side}", lo, hi, 0.008, "chrome", root)
    tube(f"ShockBody_{side}", lo + (hi - lo) * 0.45, hi, 0.026, "gloss", root)
    tube(f"ShockCap_{side}", hi - (hi - lo).normalized() * 0.03, hi + (hi - lo).normalized() * 0.01, 0.03, "chrome", root)
    axis = (hi - lo).normalized()
    u = axis.cross(Vector((1, 0, 0))).normalized()
    v = axis.cross(u)
    coil = []
    turns, L = 9, (hi - lo).length * 0.78
    for i in range(turns * 12 + 1):
        a = TAU * i / 12
        p = lo + axis * (0.06 + L * i / (turns * 12)) + (u * math.cos(a) + v * math.sin(a)) * 0.034
        coil.append(p)
    pipe(f"ShockSpring_{side}", coil, 0.0055, "black", root, res=3)
tube("SwingPivot", (-0.13, 0.26, 0.42), (0.13, 0.26, 0.42), 0.02, "alu", root)
box_between("SwingBrace", (-0.1, 0.42, 0.39), (0.1, 0.42, 0.39), 0.035, 0.035, "black", root)
pipe("Backbone", [HEAD + Vector((0, 0.02, -0.03)), Vector((0, -0.25, 0.9)), Vector((0, 0.0, 0.86)), Vector((0, 0.2, 0.82))], 0.026, "black", root)
rbox("Caliper_R", (0.03, 0.08, 0.05), (-0.105, RA - 0.06, RR + 0.11), "gloss", 0.01, rot=(-0.5, 0, 0), parent=root)

# chain: links along the run between the gearbox sprocket and the rear sprocket (left side)
c0, r0 = Vector((0.115, 0.02, 0.36)), 0.045
c1, r1 = Vector((0.115, RA, RR)), 0.109
d = c1 - c0
L = d.length
ang = math.atan2(d.z, d.y)
off = math.asin((r1 - r0) / L)
path = []


def arc_pts(c, r, a0, a1, n):
    return [c + Vector((0, r * math.cos(a0 + (a1 - a0) * k / n), r * math.sin(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


top_a, bot_a = ang + math.pi / 2 + off, ang - math.pi / 2 - off
path += arc_pts(c0, r0, bot_a + TAU, top_a + 0.0 + (TAU if top_a < bot_a else 0), 10)
path += arc_pts(c1, r1, top_a, bot_a, 22)
path.append(path[0])
bm = bmesh.new()
pitch = 0.0159
for a, b in zip(path, path[1:]):
    seg = b - a
    n = max(1, int(seg.length / pitch))
    for k in range(n):
        p = a + seg * (k + 0.5) / n
        q = Vector((0, 1, 0)).rotation_difference(seg.normalized())
        for side in (-1, 1):
            g = bmesh.ops.create_cube(bm, size=1.0)
            bmesh.ops.scale(bm, vec=Vector((0.0018, pitch * 0.95, 0.008)), verts=g["verts"])
            bmesh.ops.transform(bm, verts=g["verts"], matrix=Matrix.Translation(p + Vector((side * 0.0045, 0, 0))) @ q.to_matrix().to_4x4())
finish("Chain", bm, "chain", smooth=False, parent=root)
rbox("ChainGuard", (0.012, 0.56, 0.045), (0.135, 0.38, 0.43), "gloss", 0.006, rot=(0.12, 0, 0), parent=root)

# ---------------------------------------------------------------- engine: 1200 cc parallel twin
ENG = Vector((0, -0.04, 0.0))
rbox("Crankcase", (0.34, 0.44, 0.2), ENG + Vector((0, 0.0, 0.36)), "engine", 0.05, parent=root)
rbox("Sump", (0.24, 0.3, 0.07), ENG + Vector((0, 0.02, 0.24)), "engine", 0.025, parent=root)
rbox("Gearbox", (0.3, 0.2, 0.18), ENG + Vector((0, 0.2, 0.42)), "engine", 0.045, parent=root)
lathe("ClutchCover", [(0.0, 0.0), (0.1, 0.0), (0.12, 0.012), (0.122, 0.03), (0.105, 0.045), (0.05, 0.05), (0.0, 0.052)], "brushed",
      ENG + Vector((-0.165, 0.08, 0.4)), ENG + Vector((-1.165, 0.08, 0.4)), 48, root)
lathe("AlternatorCover", [(0.0, 0.0), (0.085, 0.0), (0.098, 0.012), (0.098, 0.028), (0.075, 0.04), (0.0, 0.043)], "brushed",
      ENG + Vector((0.165, -0.12, 0.37)), ENG + Vector((1.165, -0.12, 0.37)), 48, root)
lathe("SprocketCover", [(0.0, 0.0), (0.065, 0.0), (0.07, 0.015), (0.0, 0.02)], "engine", ENG + Vector((0.16, 0.08, 0.38)), ENG + Vector((1.16, 0.08, 0.38)), 32, root)
TILT = 0.2
cyl = Matrix.Translation(ENG + Vector((0, -0.12, 0.47))) @ Matrix.Rotation(TILT, 4, "X")
fins = bmesh.new()
for k in range(10):
    h = 0.03 + k * 0.021
    g = bmesh.ops.create_cube(fins, size=1.0)
    bmesh.ops.scale(fins, vec=Vector((0.3 - 0.004 * (k % 2), 0.2, 0.0065)), verts=g["verts"])
    bmesh.ops.transform(fins, verts=g["verts"], matrix=cyl @ Matrix.Translation(Vector((0, 0, h))))
finish("CylinderFins", fins, "brushed", smooth=False, parent=root)
o = rbox("CylinderBlock", (0.26, 0.15, 0.24), (0, 0, 0), "engine", 0.02)
o.matrix_world = cyl @ Matrix.Translation(Vector((0, 0, 0.13)))
attach(o, root)
o = rbox("CylinderHead", (0.31, 0.2, 0.075), (0, 0, 0), "brushed", 0.02)
o.matrix_world = cyl @ Matrix.Translation(Vector((0, 0, 0.27)))
attach(o, root)
o = rbox("CamCover", (0.29, 0.17, 0.045), (0, 0, 0), "engine", 0.02)
o.matrix_world = cyl @ Matrix.Translation(Vector((0, 0, 0.325)))
attach(o, root)
for k in range(5):
    o = rbox(f"CamRib_{k}", (0.26, 0.008, 0.01), (0, 0, 0), "brushed", 0.003)
    o.matrix_world = cyl @ Matrix.Translation(Vector((0, -0.06 + k * 0.03, 0.35)))
    attach(o, root)
# throttle bodies styled like twin carbs, with chrome bell-mouth covers
for side in (-1, 1):
    tb0 = ENG + Vector((side * 0.085, 0.0, 0.69))
    lathe(f"ThrottleBody_{side}", [(0.0, 0.0), (0.03, 0.0), (0.032, 0.04), (0.03, 0.09), (0.042, 0.11), (0.042, 0.13), (0.0, 0.135)], "brushed", tb0, tb0 + Vector((0, 1, 0.08)).normalized(), 24, root)
    lathe(f"CarbTop_{side}", [(0.0, 0.0), (0.024, 0.0), (0.026, 0.03), (0.02, 0.045), (0.0, 0.047)], "chrome", tb0 + Vector((0, 0.05, 0.02)), tb0 + Vector((0, 0.05, 1.02)), 20, root)
rbox("Airbox", (0.22, 0.2, 0.17), (0, 0.27, 0.66), "engine", 0.04, parent=root)
# slim radiator between the downtubes, with fins and a shroud
rbox("Radiator", (0.24, 0.045, 0.2), (0, -0.38, 0.5), "radiator", 0.012, rot=(-0.25, 0, 0), parent=root)
for k in range(12):
    rbox(f"RadFin_{k}", (0.006, 0.05, 0.19), (-0.11 + k * 0.02, -0.385, 0.5), "black", 0.0, rot=(-0.25, 0, 0), parent=root)

# exhaust: twin chrome headers sweeping down and back into peashooter mufflers
for side in (-1, 1):
    port = ENG + Vector((side * 0.075, -0.25, 0.68))
    hdr = [port, port + Vector((side * 0.02, -0.08, -0.06)), Vector((side * 0.12, -0.42, 0.44)), Vector((side * 0.16, -0.36, 0.27)),
           Vector((side * 0.185, -0.15, 0.23)), Vector((side * 0.19, 0.06, 0.25))]
    pipe(f"Header_{side}", hdr, 0.022, "chrome", root, res=14)
    p0, p1 = Vector((side * 0.19, 0.04, 0.25)), Vector((side * 0.205, 0.88, 0.36))
    Lm = (p1 - p0).length
    prof = [(0.0, 0.0), (0.023, 0.0), (0.023, 0.06), (0.044, 0.16), (0.046, 0.2), (0.046, Lm - 0.03), (0.044, Lm - 0.01), (0.04, Lm), (0.03, Lm - 0.004), (0.0, Lm - 0.03)]
    lathe(f"Muffler_{side}", prof, "chrome", p0, p1, 32, root)
    lathe(f"MufflerTip_{side}", [(0.0, 0.0), (0.022, 0.0), (0.022, 0.012), (0.0, 0.012)], "black", p0 + (p1 - p0) * (1 - 0.012 / Lm), p1, 20, root)
    pipe(f"MufflerHanger_{side}", [p0 + (p1 - p0) * 0.55 + Vector((0, 0, 0.04)), Vector((side * 0.12, 0.52, 0.47))], 0.008, "black", root)
    empty(f"Pipe_{'L' if side > 0 else 'R'}", p1 + (p1 - p0).normalized() * 0.01, root)

# ---------------------------------------------------------------- side panels, rear end, controls
for side in (-1, 1):
    pts = []
    for i in range(24):
        a = TAU * i / 24
        pts.append(Vector((side * 0.125, 0.3 + 0.1 * math.cos(a), 0.68 + 0.075 * math.sin(a))))
    outer = [Vector((p.x + side * 0.025, p.y, p.z)) for p in pts]
    subsurf(loft(f"SidePanel_{side}", [pts, outer], "gloss", root), 1)
    rbox(f"PanelBadge_{side}", (0.006, 0.07, 0.012), (side * 0.152, 0.3, 0.68), "chrome", 0.003, parent=root)
# rear mudguard, tail lamp, plate holder, rear indicators, grab rail
AXLE_R = Vector((0, RA, RR))
lathe("Fender_R", [(0.37, -0.085), (0.378, -0.07), (0.382, 0.0), (0.378, 0.07), (0.37, 0.085)], "gloss",
      AXLE_R, AXLE_R + Vector((1, 0, 0)), 48, root, arc=(0.42 * math.pi, 1.12 * math.pi), cap=False)
TL = Vector((0, 1.02, 0.78))
lathe("TailLamp", [(0.0, 0.0), (0.04, 0.0), (0.045, 0.02), (0.04, 0.04), (0.0, 0.042)], "tail", TL, TL + Vector((0, 1, 0)), 24, root)
lathe("TailLampBody", [(0.0, -0.05), (0.03, -0.05), (0.046, -0.01), (0.046, 0.0)], "black", TL, TL + Vector((0, 1, 0)), 24, root)
box_between("PlateArm", (0, 0.98, 0.74), (0, 1.07, 0.58), 0.05, 0.012, "black", root)
rbox("Plate", (0.2, 0.004, 0.13), (0, 1.075, 0.55), "plate", 0.004, rot=(-0.12, 0, 0), parent=root)
for side in (-1, 1):
    ind = Vector((side * 0.13, 1.0, 0.7))
    pipe(f"IndStalk_R{side}", [Vector((side * 0.05, 0.98, 0.72)), ind], 0.006, "black", root)
    lathe(f"Indicator_R{side}", [(0.0, -0.022), (0.016, -0.02), (0.02, 0.0), (0.0, 0.02)], "amber", ind, ind + Vector((0, 1, 0)), 16, root)
pipe("GrabRail", [Vector((0.12, 0.5, 0.86)), Vector((0.125, 0.78, 0.885)), Vector((0.08, 0.92, 0.9)), Vector((0, 0.95, 0.905)),
                  Vector((-0.08, 0.92, 0.9)), Vector((-0.125, 0.78, 0.885)), Vector((-0.12, 0.5, 0.86))], 0.011, "chrome", root)
# footpegs, gear lever (left), brake pedal (right), passenger pegs
for side in (-1, 1):
    peg = Vector((side * 0.17, 0.12, 0.33))
    rbox(f"PegHanger_{side}", (0.03, 0.12, 0.06), peg + Vector((-side * 0.03, 0.02, 0.03)), "alu", 0.01, parent=root)
    prof = [(0.0, 0.0)] + [(0.013 if i % 2 else 0.016, 0.005 + i * 0.008) for i in range(12)] + [(0.0, 0.1)]
    lathe(f"Peg_{side}", prof, "rubber", peg, peg + Vector((side, 0, 0)), 16, root)
    ppeg = Vector((side * 0.16, 0.48, 0.44))
    lathe(f"PillionPeg_{side}", [(0.0, 0.0), (0.013, 0.0), (0.013, 0.07), (0.0, 0.072)], "rubber", ppeg, ppeg + Vector((side, 0, 0)), 12, root)
pipe("GearLever", [Vector((0.2, 0.06, 0.36)), Vector((0.21, -0.04, 0.37)), Vector((0.215, -0.13, 0.38))], 0.006, "black", root)
tube("GearPeg", (0.215, -0.13, 0.38), (0.26, -0.13, 0.38), 0.01, "rubber", root)
pipe("BrakePedal", [Vector((-0.19, 0.08, 0.34)), Vector((-0.2, -0.02, 0.31)), Vector((-0.205, -0.12, 0.3))], 0.007, "alu", root)
# side stand on the left (+x), pivoting under the footpeg; foot on the road when parked
stand = empty("Stand", Vector((0.12, 0.08, 0.3)), root)
pipe("StandLeg", [Vector((0.12, 0.08, 0.3)), Vector((0.22, 0.06, 0.15)), Vector((0.3, 0.05, 0.02))], 0.012, "black", stand)
rbox("StandFoot", (0.05, 0.035, 0.01), (0.305, 0.05, 0.012), "black", 0.004, parent=stand)

empty("Seat", Vector((0, 0.28, 0.93)), root)

# ---------------------------------------------------------------- export (+ optional preview render)
bpy.context.view_layer.update()
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)
tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print("BIKE objects", len(bpy.data.objects), "faces", tris)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
for o in bpy.data.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                          export_image_format="WEBP", export_image_quality=85,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
print("BIKE exported", OUT, os.path.getsize(OUT))

if PREVIEW:
    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x, scn.render.resolution_y = 1400, 900
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.75, 0.75, 0.74, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
    scn.world = world
    for e, rot in ((3.0, (0.9, 0.2, 0.6)), (1.5, (0.7, -0.3, -2.4))):
        ld = bpy.data.lights.new("L", "SUN")
        ld.energy = e
        lo = bpy.data.objects.new("L", ld)
        lo.rotation_euler = rot
        scn.collection.objects.link(lo)
    plane = bpy.data.meshes.new("floor")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(plane)
    po = bpy.data.objects.new("floor", plane)
    scn.collection.objects.link(po)
    plane.materials.append(mat("M_Floor", (0.8, 0.8, 0.79), 0.6))
    for name, loc in (("a", (-2.3, -1.9, 1.05)), ("b", (2.4, 0.9, 1.3))):
        cd = bpy.data.cameras.new("C")
        cd.lens = 50
        co = bpy.data.objects.new("C", cd)
        co.location = loc
        d = Vector((0, 0, 0.6)) - Vector(loc)
        co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        scn.collection.objects.link(co)
        scn.camera = co
        scn.render.filepath = PREVIEW.replace(".png", f"_{name}.png")
        bpy.ops.render.render(write_still=True)
    print("BIKE preview written")
