"""
Retarget the Quaternius Universal Animation Library (CC0) locomotion onto Chirag's MPFB game_engine rig.

Why: the procedural (Moveset) walk had marching knees and sideways arm swing. These are hand-polished human
locomotion loops (idle / walk / jog / sprint / jump), retargeted - not patched.

Method (no procedural layers):
1. "Matched rest": pose the target so every mapped bone points the way the source rest (T-pose) bone points
   (minimal rotation from the target's own rest, so each bone keeps its anatomical roll).
2. Per frame, every bone takes the source bone's world-space rotation change from its rest:
       R_target(t) = R_source(t) * R_source_rest^-1 * R_target_matched
3. The pelvis follows the source hips, scaled by the leg-length ratio. Clips are in place; the real ground
   speed is measured from the planted foot so the game moves the body exactly as fast as the feet.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

BONE_MAP = {
    "DEF-hips": "pelvis", "DEF-spine.001": "spine_01", "DEF-spine.002": "spine_02", "DEF-spine.003": "spine_03",
    "DEF-neck": "neck_01", "DEF-head": "head",
}
for S, s in (("L", "l"), ("R", "r")):
    BONE_MAP.update({
        f"DEF-shoulder.{S}": f"clavicle_{s}", f"DEF-upper_arm.{S}": f"upperarm_{s}",
        f"DEF-forearm.{S}": f"lowerarm_{s}", f"DEF-hand.{S}": f"hand_{s}",
        f"DEF-thigh.{S}": f"thigh_{s}", f"DEF-shin.{S}": f"calf_{s}", f"DEF-foot.{S}": f"foot_{s}",
        f"DEF-toe.{S}": f"ball_{s}",
    })
    for f in ("index", "middle", "ring", "pinky"):
        for k in (1, 2, 3):
            BONE_MAP[f"DEF-f_{f}.0{k}.{S}"] = f"{f}_0{k}_{s}"
    for k in (1, 2, 3):
        BONE_MAP[f"DEF-thumb.0{k}.{S}"] = f"thumb_0{k}_{s}"

AIMED = ("upperarm_", "lowerarm_", "hand_", "thumb_", "index_", "middle_", "ring_", "pinky_", "thigh_", "calf_")

CLIPS = [  # (name in the game GLB, source action, loops). Idle and jog come from the relaxed Moveset clips.
    ("walk", "Walk_Loop", True),          # ~1.05 m/s casual walk
    ("run", "Jog_Fwd_Loop", True),        # ~5.2 m/s run
    ("sprint", "Sprint_Loop", True),      # ~8 m/s sprint
    ("jump", "Jump_Start", False),
    ("fall", "Jump_Loop", True),
    ("land", "Jump_Land", False),
]
FPS = 30


def _world_rot(arm, pb):
    return (arm.matrix_world @ pb.matrix).to_quaternion()


def _head_world(arm, pb):
    return arm.matrix_world @ pb.head


def _order(arm, names):
    """Mapped target bones, parents before children."""
    def depth(b):
        d = 0
        while b.parent:
            d, b = d + 1, b.parent
        return d
    return sorted(names, key=lambda n: depth(arm.data.bones[n]))


def _set_world(tgt, pb, rot, head=None):
    """Give pose bone pb this world rotation (and optionally head position), keeping unit scale."""
    mw_inv = tgt.matrix_world.inverted()
    h = head if head is not None else _head_world(tgt, pb)
    pb.matrix = mw_inv @ Matrix.LocRotScale(h, rot, Vector((1, 1, 1)))
    bpy.context.view_layer.update()


def import_source(path):
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    src = next(o for o in new if o.type == "ARMATURE")
    for o in new:
        if o is not src:
            bpy.data.objects.remove(o, do_unlink=True)
    src_actions = [a for a in bpy.data.actions if a not in acts_before]
    return src, src_actions


def retarget(tgt, path):
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = FPS, 1.0
    src, src_actions = import_source(path)
    src.animation_data_create()
    tgt.animation_data_create()
    pairs = {s: t for s, t in BONE_MAP.items() if s in src.pose.bones and t in tgt.pose.bones}
    order = _order(tgt, list(pairs.values()))
    inv = {t: s for s, t in pairs.items()}

    # ---- rest references
    src.animation_data.action = None
    for pb in src.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    tgt.animation_data.action = None
    bpy.context.view_layer.objects.active = tgt
    bpy.ops.object.mode_set(mode="POSE")
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    src_rest = {s: _world_rot(src, src.pose.bones[s]) for s in pairs}
    src_hip_rest = _head_world(src, src.pose.bones["DEF-hips"])
    src_leg = src_hip_rest.z - _head_world(src, src.pose.bones["DEF-foot.L"]).z
    tgt_hip_rest = _head_world(tgt, tgt.pose.bones["pelvis"])
    tgt_leg = _head_world(tgt, tgt.pose.bones["thigh_l"]).z - _head_world(tgt, tgt.pose.bones["foot_l"]).z
    src_leg2 = _head_world(src, src.pose.bones["DEF-thigh.L"]).z - _head_world(src, src.pose.bones["DEF-foot.L"]).z
    scale = tgt_leg / src_leg2

    # ---- matched rest: limbs point along their source rest direction (his A-pose arms -> the source T-pose).
    # Torso, neck, head, clavicles and feet keep his own upright rest: those bones follow different direction
    # conventions in the two rigs (e.g. the source hip bone leans back by design), aiming them would hunch him.
    for t in order:
        if not t.startswith(AIMED):
            continue
        s = inv[t]
        sb = src.data.bones[s]
        want = (src.matrix_world.to_3x3() @ (sb.tail_local - sb.head_local)).normalized()
        pb = tgt.pose.bones[t]
        cur = (tgt.matrix_world.to_3x3() @ (pb.tail - pb.head)).normalized()
        q = cur.rotation_difference(want)
        _set_world(tgt, pb, q @ _world_rot(tgt, pb))
    tgt_match = {t: _world_rot(tgt, tgt.pose.bones[t]) for t in order}
    offset = {t: src_rest[inv[t]].inverted() @ tgt_match[t] for t in order}

    info = {}
    for name, action_name, loop in CLIPS:
        sa = bpy.data.actions.get(action_name)
        if sa is None:
            print("WARNING: missing source clip", action_name)
            continue
        src.animation_data.action = sa
        f0, f1 = int(round(sa.frame_range[0])), int(round(sa.frame_range[1]))
        frames = list(range(f0, f1)) if loop and f1 - f0 > 1 else list(range(f0, f1 + 1))
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        tgt.animation_data.action = act
        foot_y, foot_z = {"L": [], "R": []}, {"L": [], "R": []}
        for i, f in enumerate(frames):
            scene.frame_set(f)
            for S in ("L", "R"):
                p = _head_world(src, src.pose.bones[f"DEF-foot.{S}"])
                foot_y[S].append(p.y)
                foot_z[S].append(p.z)
            for t in order:
                pb = tgt.pose.bones[t]
                rot = _world_rot(src, src.pose.bones[inv[t]]) @ offset[t]
                head = None
                if t == "pelvis":
                    d = _head_world(src, src.pose.bones["DEF-hips"]) - src_hip_rest
                    head = tgt_hip_rest + d * scale
                _set_world(tgt, pb, rot, head)
            for t in order:
                pb = tgt.pose.bones[t]
                pb.keyframe_insert("rotation_quaternion", frame=i + 1)
                if t == "pelvis":
                    pb.keyframe_insert("location", frame=i + 1)
        act.use_frame_range = True
        act.frame_start, act.frame_end = 1, len(frames) + (0 if loop else 0)
        # ground speed from the planted foot: while a foot is on the ground it slides backward at walking speed
        # ground speed: a planted foot slides backward (+Y) relative to the in-place body at exactly the
        # travel speed. Take each foot's lowest ~30% frames (contact) and the per-frame slide between
        # consecutive contact frames; the median rejects touchdown/toe-off frames.
        speeds = []
        for S in ("L", "R"):
            zs, ys = foot_z[S], foot_y[S]
            n = len(ys)
            contact = sorted(sorted(range(n), key=lambda k: zs[k])[:max(3, n * 3 // 10)])
            for a_, b_ in zip(contact, contact[1:]):
                if b_ == a_ + 1 and ys[b_] > ys[a_]:
                    speeds.append((ys[b_] - ys[a_]) * FPS)
        speeds.sort()
        v = speeds[len(speeds) // 2] * scale if speeds and name in ("walk", "run", "sprint") else 0.0
        info[name] = {"loop": loop, "seconds": round(len(frames) / FPS, 4), "speed": round(v, 4)}
        tgt.animation_data.action = None

    # ---- clean up: only our clips stay
    bpy.ops.object.mode_set(mode="OBJECT")
    for a in src_actions:
        bpy.data.actions.remove(a)
    bpy.data.objects.remove(src, do_unlink=True)
    for pb in tgt.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    print("RETARGET scale", round(scale, 3), "clips", info)
    return info


def default_source():
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(here, "..", "vendor", "AnimationLibrary_Godot_Standard.glb")
