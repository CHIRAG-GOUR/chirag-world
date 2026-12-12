"""Measure each locomotion clip's true ground speed from the planted foot, after AutoWalker
(https://github.com/metedmts/AutoWalker, MIT, metedmts): while a foot is planted it drifts back
relative to the stationary root at exactly the speed the character must travel to stop it sliding.

Mocap needs two changes to the add-on's "most common foot height" rule: use the ball of the foot (the
ankle rolls during a run) and treat it as planted within 3.5 cm of its lowest point, over the longest
unbroken run of frames. Results go into FOOT_GAIT in src/game/player/runtime.ts.

  blender -b --python assets/blender/scripts/autowalker_speeds.py
"""
import bpy

FPS = 60
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath="G:/chirag-world/public/models/chirag.glb")
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def rel(bone, ref, frame):
    """Bone head relative to the reference bone (AutoWalker's get_bone_relative_to_another_on_keyframes)."""
    bpy.context.scene.frame_set(frame)
    pb, rb = arm.pose.bones[bone], arm.pose.bones[ref]
    return ((arm.matrix_world @ rb.matrix).inverted() @ (arm.matrix_world @ pb.matrix)).to_translation()


for name in ("walk", "jog", "run", "sprint"):
    act = bpy.data.actions[name]
    arm.animation_data.action = act
    if len(act.slots):
        arm.animation_data.action_slot = act.slots[0]
    s, e = map(int, act.frame_range)
    speeds = []
    for foot in ("ball_l", "ball_r"):
        pos = {f: rel(foot, "Root", f) for f in range(s, e + 1)}
        lo = min(p.z for p in pos.values())
        runs, cur = [], []
        for f in range(s, e + 1):
            if pos[f].z < lo + 0.035:
                cur.append(f)
            elif cur:
                runs.append(cur); cur = []
        if cur:
            runs.append(cur)
        fr = max(runs, key=len)
        if len(fr) > 2:
            d = pos[fr[0]] - pos[fr[-1]]
            speeds.append((d.x * d.x + d.y * d.y) ** 0.5 / (len(fr) - 1) * FPS)
    print(f"AUTOWALKER {name}: {sum(speeds) / len(speeds):.3f} m/s  (per foot {[round(v, 3) for v in speeds]})")
