"""Measure how smooth the moves of a set are, and name the moments that are not.

  blender -b --python scripts/check_moves.py -- --set assets/moves/mma.blend [--json out.json]

Everything is in body heights (hips to head top = about .5) and seconds, sampled 60 times a second:
  jump     a hand, foot, knee, elbow or the head moves further in one frame than a body can
  flip     a joint turns more than 50 degrees in one frame
  shudder  speed goes up, down and up again within a few frames
  seam     a loop that does not end where it begins, or changes speed there
  floor    a foot goes through the ground
"""
import bpy, sys, os, json, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--')+1:]; arg = lambda n, d=None: argv[argv.index(n)+1] if n in argv else d
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(arg('--set')))
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); sc = bpy.context.scene; sc.render.fps = 60                # what rig_tarn.py draws at; a file with only moves in it does not say
if rig.name not in sc.objects: sc.collection.objects.link(rig)
short = lambda n: n.split(':')[-1]; B = {short(b.name): b.name for b in rig.pose.bones}
WATCH = [n for n in ('Hips', 'Head', *(s+j for s in ('Left', 'Right') for j in ('Hand', 'ForeArm', 'Foot', 'Leg', 'ToeBase'))) if n in B]
TURN = [n for n in B if not n.startswith(('Wing', 'Tail', 'Membrane')) and not any(k in n for k in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky', 'Knuckle', 'Finger'))]
LOOPS = {'idle', 'stance', 'walk_fwd', 'walk_back', 'air', 'run', 'run4', 'crawl', 'climb', 'perch', 'glide', 'chase'}; FREE = LOOPS-{'idle', 'stance'} | {'dash', 'launched'}
rest = rig.data.bones; H = max((rig.matrix_world @ b.tail_local).z for b in rest); LOW = {n: (rig.matrix_world @ rest[B[n]].head_local).z/H for n in WATCH if 'Toe' in n}
ad = rig.animation_data_create(); [ad.nla_tracks.remove(t) for t in list(ad.nla_tracks)]
SUB = 60; out = {}; total = 0
for act in sorted(bpy.data.actions, key=lambda a: a.name):
    ad.action = act
    if act.slots and ad.action_slot is None: ad.action_slot = act.slots[0]
    a, b = act.frame_range; fps = sc.render.fps; n = max(2, round((b-a)/fps*SUB)); P = []; Q = []
    for i in range(n+1):
        f = a+(b-a)*i/n; sc.frame_set(int(f), subframe=f-int(f))
        P.append({w: (rig.matrix_world @ rig.pose.bones[B[w]].head)/H for w in WATCH}); Q.append({w: rig.pose.bones[B[w]].matrix_basis.to_quaternion() for w in TURN})
    bad = []; add = lambda kind, i, who, v: bad.append((kind, round(i/SUB, 3), who, round(v, 3)))
    for w in WATCH:
        V = [(P[i+1][w]-P[i][w]) for i in range(n)]; S = [v.length for v in V]
        for i, s in enumerate(S):
            if s > (.26 if 'Hand' in w or 'Foot' in w or 'Toe' in w else .12 if w in ('Head', 'Hips') else .20): add('jump', i, w, s)
        for i in range(1, n-2):                                                       # there and back within two frames, and not small
            if V[i].dot(V[i-1]) < 0 and V[i].dot(V[i+1]) < 0 and min(S[i-1:i+2]) > .008: add('shudder', i, w, S[i])
        if w in LOW:
            z = min((P[i][w].z, i) for i in range(n+1))
            if z[0] < LOW[w]-.03 and act.name not in ('air', 'glide', 'climb'): add('floor', z[1], w, z[0]-LOW[w])
        if act.name in LOOPS and n > 4:
            gap = (P[n][w]-P[0][w]).length; turn = (V[0]-V[-1]).length
            if gap > .004: add('seam', n, w, gap)
            elif turn > (.012 if w in ('Hips', 'Head') or 'Hand' in w or 'Arm' in w else .06):            # a foot that sets down at the seam stops there, as it should
                add('seam', n, w+' speed', turn)
    for w in TURN:
        t = max((math.degrees(Q[i][w].rotation_difference(Q[i+1][w]).angle), i) for i in range(n))
        if min(t[0], 360-t[0]) > 50: add('flip', t[1], w, min(t[0], 360-t[0]))
    if bad: out[act.name] = bad; total += len(bad)
name = os.path.basename(arg('--set'))[:-6]
print(f'[check] {name}: {len(bpy.data.actions)} moves, {total} rough moments')
for clip, bad in out.items():
    kinds = {}
    for k, t, w, v in bad:
        if k not in kinds or abs(v) > abs(kinds[k][2]): kinds[k] = (t, w, v, 0)
    print(f'[check]   {clip}: '+'; '.join(f'{k} x{sum(b[0] == k for b in bad)} worst {v[1]} {v[2]} at {v[0]} s' for k, v in kinds.items()))
if arg('--json'): json.dump(out, open(arg('--json'), 'w'), indent=1)
