"""Fit animations onto a rigged model and write the game file: the built-in move set, Mixamo clips, or both.

  blender -b --python scripts/fit_mixamo.py -- --rig <rig.blend> --clips <folder of .fbx> --moves <moves.json> --out <model.glb> [--set assets/moves/muay-thai.blend]

--set puts the built-in fighting moves on first (scripts/export_moves.py makes that file); moves.json then replaces single ones.

The folder needs one file downloaded "With Skin" (any Mixamo character, any animation): it shows what Mixamo's T-pose looks like.
Everything else can be "Without Skin", as long as it was downloaded for that same character.
moves.json maps a game move to a file: {"l1": "Jab.fbx"} or {"l1": {"file": "Combo.fbx", "from": 0.2, "to": 1.1, "contact": 0.5}} (seconds).
Strikes are re-timed so that the blow lands when the game's hitbox opens (MOVES in src/app/game/fighter.ts).
Models that stand on the balls of their feet are spotted by their high ankle: they step toes-first instead of rolling over a heel.
Moves the model already has are kept unless moves.json replaces them. A "check" clip that bends every joint is always added.
"""
import bpy, sys, os, json, math, glob
from mathutils import Matrix, Vector, Quaternion
argv = sys.argv[sys.argv.index('--')+1:]
def arg(n, d=None): return argv[argv.index(n)+1] if n in argv else d
def log(*a): print('[fit]', *a, flush=True)
FPS = 60
# move: (total seconds, moment of contact); None = keep the clip's own length
TIMES = {'idle': None, 'walk_fwd': None, 'walk_back': None, 'air': None, 'victory': None, 'emote': None, 'bored': None, 'dash': (.18, None), 'step_l': (.2, None), 'step_r': (.2, None),
         'l1': (.32, .09), 'l2': (.34, .09), 'l3': (.5, .13), 'l4': (.36, .1), 'l5': (.39, .11), 'k1': (.41, .12), 'k2': (.49, .15), 'juggle': (.38, .1), 'spike': (.54, .16), 'chase': None,
         'hit_l': (.4, None), 'hit_r': (.4, None), 'hit_body': (.4, None), 'heavy': (.7, .26), 'air_attack': (.44, .1), 'rush': (1.1, .34), 'block': (.1, None), 'hit': (.4, None),
         'launched': (.5, None), 'down': (.3, None), 'getup': (.45, None),
         'run': None, 'run4': None, 'crawl': None, 'climb': None, 'perch': None, 'glide': None, 'flurry': None, 'shoot': (.18, None), 'signal': (1., None),
         'fire_rifle': (.86, .2), 'fire_pistol': (.7, .2), 'fire_arm': (.54, .2), 'cast': (.62, .2), 'palm': (.56, .17), 'toss': (1.25, None), 'stance': None}
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(arg('--rig')))
sc = bpy.context.scene; sc.render.fps = FPS; rig = next(o for o in sc.objects if o.type == 'ARMATURE'); bones = rig.data.bones
ad = rig.animation_data_create(); ad.action = None
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'; pb.matrix_basis = Matrix.Identity(4)
short = lambda n: n.split(':')[-1]
T0 = {b.name: b.matrix_local.to_quaternion() for b in bones}; HEAD = {b.name: b.head_local.copy() for b in bones}
ORDER = [b.name for b in bones]; PAR = {b.name: b.parent.name if b.parent else None for b in bones}
NEXT = {f'{S}{a}': f'{S}{b}' for S in ('Left', 'Right') for a, b in (('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'))}
LEG = (HEAD['LeftUpLeg']-HEAD['LeftLeg']).length+(HEAD['LeftLeg']-HEAD['LeftFoot']).length

TALL = HEAD['Head'].z-min(HEAD['LeftToeBase'].z, HEAD['RightToeBase'].z)
TIPTOE = min(HEAD[S+'Foot'].z-HEAD[S+'ToeBase'].z for S in ('Left', 'Right')) > .055*TALL
if TIPTOE: log('high ankles: this one walks on the balls of the feet')
def level_feet(D, ground):
    """Human clips land on the heel with the toes up. On a raised foot that would lift the only part touching the floor."""
    for n in D:
        if ('Foot' in n or 'Toe' in n):
            w = ground['Left' if n.startswith('Left') else 'Right']; f = D[n] @ Vector((0, -1, 0))
            if w > 0 and f.z > 0: D[n] = Quaternion().slerp(f.rotation_difference(Vector((f.x, f.y, 0)).normalized()), w) @ D[n]
def soles(D, A, off):
    """Height of each ball of the foot above where it rests, for a pose."""
    W, pos = {}, {}
    for n in ORDER:
        p = PAR[n]; W[n] = D[n] @ A[n] if n in D else (W[p] if p else Quaternion())
        pos[n] = pos[p]+W[p] @ (HEAD[n]-HEAD[p]) if p else HEAD[n]+off
    return [pos[S+'ToeBase'].z-HEAD[S+'ToeBase'].z for S in ('Left', 'Right')]

def tpose(direction, ORDER=ORDER, PAR=PAR, HEAD=HEAD):
    """Per bone: the turn that takes the rest pose (ours, unless told otherwise) to a T-pose whose limbs point along direction[bone]."""
    A = {}
    for n in ORDER:
        base = A[PAR[n]].copy() if PAR[n] and (n in NEXT or any(k in n for k in ('Hand', 'Foot', 'Toe'))) and PAR[n] not in ('Hips', 'Spine2') and 'Shoulder' not in PAR[n] else Quaternion()
        if 'Foot' in n or 'Toe' in n: base = Quaternion()                                    # soles are flat in both
        if n in NEXT and n in direction:
            d = base @ (HEAD[NEXT[n]]-HEAD[n]).normalized(); base = d.rotation_difference(direction[n]) @ base
        A[n] = base
    return A
def write(name, frames, loop=False):
    """frames: list of ({bone: world turn from the T-pose}, hips offset)"""
    old = ad.nla_tracks.get(name)
    if old: ad.nla_tracks.remove(old)
    if name in bpy.data.actions: bpy.data.actions.remove(bpy.data.actions[name])
    act = bpy.data.actions.new(name); act.use_fake_user = True; ad.action = act; last = {}
    for f, (D, off, A) in enumerate(frames):
        W = {}
        for n in ORDER:
            p = PAR[n]; W[n] = D[n] @ A[n] if n in D else (W[p].copy() if p else Quaternion())
            if n.startswith(('Wing_', 'Tail_')): continue                                    # the game moves these
            q = T0[n].inverted() @ ((W[p].inverted() @ W[n]) if p else W[n]) @ T0[n]
            if n in last and last[n].dot(q) < 0: q.negate()
            last[n] = q; pb = rig.pose.bones[n]; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=f+1)
            if not p: pb.location = T0[n].inverted() @ off; pb.keyframe_insert('location', frame=f+1)
    tr = ad.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 1, act); tr.mute = True; ad.action = None
    if hasattr(st, 'action_slot') and st.action_slot is None: st.action_slot = act.slots[0]

PLAIN_T = {f'{S}{a}': Vector(((1 if S == 'Left' else -1), 0, 0)) if 'Arm' in a else Vector((0, 0, -1)) for S in ('Left', 'Right') for a in ('Arm', 'ForeArm', 'UpLeg', 'Leg')}
def on_floor(move, D, A, o, where, rest, leg, ground):
    """Different leg proportions: keep the lower foot as far off the floor as it was."""
    w = max(ground.values())
    if w > 0 and move not in ('launched', 'down'):
        low = min(where[S+k].z-rest[S+k].z for S in ('Left', 'Right') for k in ('Foot', 'ToeBase') if S+k in where)
        o.z += w*(max(0, low)*LEG/leg-min(soles(D, A, o)))
def grounded(where, rest, leg):
    low = {S: min(where[S+k].z-rest[S+k].z for k in ('Foot', 'ToeBase') if S+k in where) for S in ('Left', 'Right')}      # how far each foot is off the floor
    return {S: max(0, min(1, 1.6-low[S]/(.06*leg))) for S in low}

# ------------------------------------------------------------------ joint check
def check():
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)); q = lambda ax, d: Quaternion(ax, math.radians(d))
    A = tpose(PLAIN_T)
    def pose(lift=0, fwd=0, elbow=0, thigh=0, knee=0, curl=0, twist=0, bend=0):
        D = {}
        for n in ORDER:
            if n.startswith(('Wing_', 'Tail_')): continue
            sg = 1 if n.startswith('Left') else -1; t = {'Hips': 0, 'Spine': .33, 'Spine1': .66}.get(n, 1); r = q(Z, twist*t) @ q(X, bend*t); up = r @ q(Z, -sg*fwd) @ q(Y, -sg*lift)
            if n.endswith('UpLeg'): D[n] = q(X, -thigh)
            elif n.endswith('Leg'): D[n] = q(X, knee-thigh)
            elif 'Foot' in n or 'Toe' in n: D[n] = q(X, (knee-thigh)*.4)
            elif 'Hand' in n and n[-1] in '123': D[n] = up @ q(Z, -sg*elbow) @ q(Y, sg*curl*int(n[-1])*(.4 if 'Thumb' in n else 1))
            elif n.endswith(('ForeArm', 'Hand')): D[n] = up @ q(Z, -sg*elbow)
            elif n.endswith('Arm'): D[n] = up
            elif n.endswith('Shoulder'): D[n] = r @ q(Y, -sg*max(lift, 0)*.25)
            else: D[n] = r
        return D
    keys = [dict(), dict(lift=-70), dict(lift=60), dict(fwd=70, elbow=80, curl=65), dict(lift=-60, twist=35), dict(lift=-50, elbow=60, thigh=80, knee=95, bend=15), dict()]
    out = []
    for a, b in zip(keys, keys[1:]):
        for f in range(40):
            u = min(1, f/28); u = .5-.5*math.cos(math.pi*u); k = {n: a.get(n, 0)+(b.get(n, 0)-a.get(n, 0))*u for n in {*a, *b}}; out.append((pose(**k), Vector(), A))
    return out
write('check', check())

# the pose the older models were generated in, before anyone made a T-pose: arms hanging a little out, elbows and knees soft
# (measured from the points placed on Goliath, Angela and Thailog)
def stock():
    hang = (HEAD['LeftForeArm']-HEAD['LeftArm']).normalized().z < -.6
    if hang: return [({n: Quaternion() for n in ORDER if not n.startswith(('Wing_', 'Tail_'))}, Vector(), {n: Quaternion() for n in ORDER})]*30        # made like that: just let go of it
    side = lambda x, y, z: {S: Vector((x*sg, y, z)).normalized() for S, sg in (('Left', 1), ('Right', -1))}
    want = {'Arm': side(.038, .031, -.139), 'ForeArm': side(.056, -.049, -.111), 'UpLeg': side(.012, -.022, -.215), 'Leg': side(.006, .062, -.154)}; A = tpose(PLAIN_T)
    D = {n: Quaternion() for n in ORDER if not n.startswith(('Wing_', 'Tail_'))}
    for S in ('Left', 'Right'):
        for a in want: D[S+a] = PLAIN_T[S+a].rotation_difference(want[a][S])
        for n in ORDER:
            if n.startswith(S+'Hand'): D[n] = D[S+'ForeArm'] @ Quaternion((0, 1, 0), math.radians((1 if S == 'Left' else -1)*(14*int(n[-1]) if n[-1] in '123' else 0)))
    o = Vector(); o.z = -min(soles(D, A, o)); return [(D, o, A)]*30
write('stock', stock())

# ------------------------------------------------------------------ hands and feet go where they went on the original body
def place(D, A, off):
    W, pos = {}, {}
    for n in ORDER:
        p = PAR[n]; W[n] = D[n] @ A[n] if n in D else (W[p] if p else Quaternion()); pos[n] = pos[p]+W[p] @ (HEAD[n]-HEAD[p]) if p else HEAD[n]+off
    return W, pos
def bend(D, a, b, c, pos, goal):
    """Turn limb a-b-c so that c lands on goal; the elbow or knee keeps pointing where it did."""
    l1, l2 = (HEAD[b]-HEAD[a]).length, (HEAD[c]-HEAD[b]).length; d = goal-pos[a]; L = min(max(d.length, abs(l1-l2)+.02*(l1+l2)), (l1+l2)*.997); u = d.normalized()
    line = (pos[c]-pos[a]).normalized(); out = (pos[b]-pos[a])-line*(pos[b]-pos[a]).dot(line)              # which way the joint stuck out
    out = line.rotation_difference(u) @ out; out = out-u*out.dot(u)
    if out.length < 1e-5: return
    x = (l1*l1+L*L-l2*l2)/(2*l1*L); mid = pos[a]+u*l1*x+out.normalized()*l1*math.sqrt(max(0, 1-x*x)); end = pos[a]+u*L
    D[a] = (pos[b]-pos[a]).rotation_difference(mid-pos[a]) @ D[a]; D[b] = (pos[c]-pos[b]).rotation_difference(end-mid) @ D[b]
def soft(x, a, b): x = max(0, min(1, (x-a)/(b-a))); return x*x*(3-2*x)
def aim(move, D, A, o, src, rest, leg):
    """src, rest: joint positions of the original body, now and at rest. Same joint angles on other proportions would miss the face and slide the feet."""
    kl = LEG/leg; floor = min(HEAD['LeftToeBase'].z, HEAD['RightToeBase'].z); sfloor = min(rest['LeftToeBase'].z, rest['RightToeBase'].z); kt = TALL/(rest['Head'].z-sfloor)
    high = (src['Hips'].z-sfloor)/(rest['Hips'].z-sfloor); stand = floor+(HEAD['Hips'].z-floor)+(src['Hips'].z-rest['Hips'].z)*kl; lie = floor+(src['Hips'].z-sfloor)*kt
    o.z = lie+(stand-lie)*soft(high, .25, .7)-HEAD['Hips'].z                                       # lying down, the hips rest on the back, not on the legs
    W, _ = place(D, A, o); goal = {}
    for S, sg in (('Left', 1), ('Right', -1)):
        ball = S+'ToeBase'; wide = (HEAD[S+'UpLeg'].x-HEAD['Hips'].x)-(rest[S+'UpLeg'].x-rest['Hips'].x)*kl; b = (src[ball]-rest['Hips'])*kl
        b = Vector((HEAD['Hips'].x+b.x+wide, HEAD['Hips'].y+b.y, HEAD[ball].z+(src[ball].z-rest[ball].z)*kl)); goal[S] = b-W[S+'Foot'] @ (HEAD[ball]-HEAD[S+'Foot'])
    for _ in range(3):                                                                               # sink a little when a planted foot is out of reach
        _, pos = place(D, A, o); need = 0
        for S in goal:
            if (src[S+'ToeBase'].z-rest[S+'ToeBase'].z) < .03*leg:
                d = goal[S]-pos[S+'UpLeg']; flat = math.hypot(d.x, d.y); top = LEG*.992
                need = max(need, -d.z-math.sqrt(max(top*top-flat*flat, 0)))
        if need < 1e-4: break
        o.z -= need
    W, pos = place(D, A, o)
    for S in goal: bend(D, S+'UpLeg', S+'Leg', S+'Foot', pos, goal[S])
    W, pos = place(D, A, o); arm = lambda R, S: (R[S+'Arm']-R[S+'ForeArm']).length+(R[S+'ForeArm']-R[S+'Hand']).length
    for S in ('Left', 'Right'):
        sh, he, w = src[S+'Arm'], src['Head'], src[S+'Hand']; ka = arm(HEAD, S)/arm(rest, S)
        near = 1-soft((w-he).length/(rest['Head'].z-sfloor), .19, .34)                                # a guard belongs to the face, a punch to the shoulder
        bend(D, S+'Arm', S+'ForeArm', S+'Hand', pos, (pos[S+'Arm']+(w-sh)*ka).lerp(pos['Head']+(w-he)*kt, near))

# ------------------------------------------------------------------ built-in moves
def builtin(path):
    with bpy.data.libraries.load(os.path.abspath(path)) as (src, dst): dst.objects = [o for o in src.objects if o == 'Moves']; dst.actions = src.actions
    them = dst.objects[0]; sc.collection.objects.link(them); them.matrix_world = Matrix.Identity(4); had = them.animation_data_create()
    B = them.data.bones; order = [b.name for b in B]; par = {b.name: b.parent.name if b.parent else None for b in B}
    rest = {b.name: b.head_local.copy() for b in B}; turn = {b.name: b.matrix_local.to_quaternion() for b in B}
    theirs = tpose(PLAIN_T, order, par, rest); A = tpose(PLAIN_T); use = [n for n in ORDER if n in rest and not n.startswith(('Wing_', 'Tail_'))]
    leg = (rest['LeftUpLeg']-rest['LeftLeg']).length+(rest['LeftLeg']-rest['LeftFoot']).length; names = []
    for a in [a for a in dst.actions if a]:
        name = a.name.split('.')[0]; had.action = a; had.action_slot = a.slots[0]; f0, f1 = (int(x) for x in a.frame_range); fr = []
        for f in range(f0, f1+1):
            sc.frame_set(f); P = them.pose.bones
            D = {n: P[n].matrix.to_quaternion() @ turn[n].inverted() @ theirs[n].inverted() for n in use}
            where = {n: P[n].head.copy() for n in use}; o = (P['Hips'].head-rest['Hips'])*(LEG/leg); aim(name, D, A, o, where, rest, leg); fr.append((D, o, A))
        a.name = 'from_'+name; write(name, fr); names.append(name)
    had.action = None; bpy.data.objects.remove(them)
    for a in [a for a in bpy.data.actions if a.name.startswith('from_')]: bpy.data.actions.remove(a)
    log(f'built-in fighting moves: {len(names)}')
if arg('--set'): builtin(arg('--set'))

# ------------------------------------------------------------------ Mixamo clips
def load(path):
    before = set(bpy.data.objects); acts = set(bpy.data.actions); path = os.path.abspath(path)
    if 'fbx' in dir(bpy.ops.import_scene): bpy.ops.import_scene.fbx(filepath=path)
    else: bpy.ops.wm.fbx_import(filepath=path)
    sc.render.fps = FPS; bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in before], acts
def drop(objs, acts):
    for o in objs: bpy.data.objects.remove(o)
    for a in [a for a in bpy.data.actions if a not in acts]: bpy.data.actions.remove(a)
moves = json.load(open(arg('--moves'))) if arg('--moves') and os.path.exists(arg('--moves')) else {}
moves = {k: (v if isinstance(v, dict) else {'file': v}) for k, v in moves.items() if v and k in TIMES}
folder = arg('--clips'); files = sorted(glob.glob(os.path.join(folder, '*.fbx'))) if folder else []
if moves:
    ref = None
    for f in sorted(files, key=lambda f: -os.path.getsize(f)):       # files with a character inside are the big ones
        objs, acts = load(f); src = next((o for o in objs if o.type == 'ARMATURE'), None)
        if src and any(o.type == 'MESH' and len(o.vertex_groups) for o in objs):
            M = src.matrix_world; R = M.to_quaternion()
            S0 = {short(b.name): R @ b.matrix_local.to_quaternion() for b in src.data.bones}; J = {short(b.name): M @ b.head_local for b in src.data.bones}; ref = os.path.basename(f)
        drop(objs, acts)
        if ref: break
    if not ref: log('STOPPED: none of the clips was downloaded "With Skin", so Mixamo\'s T-pose is unknown. Download one animation again with Skin set to "With Skin".'); sys.exit(1)
    log('T-pose taken from', ref); A = tpose({n: (J[c]-J[n]).normalized() for n, c in NEXT.items() if n in J and c in J})
    sleg = (J['LeftUpLeg']-J['LeftLeg']).length+(J['LeftLeg']-J['LeftFoot']).length
for move, m in moves.items():
    path = os.path.join(folder, os.path.basename(m['file']))
    if not os.path.exists(path): log('WARNING:', move, 'skipped, file not found:', m['file']); continue
    before = sc.render.fps; objs, acts = load(path); src = next((o for o in objs if o.type == 'ARMATURE'), None); a = src and src.animation_data and src.animation_data.action
    if not a: log('WARNING:', move, 'skipped, no motion in', m['file']); drop(objs, acts); continue
    f0, f1 = a.frame_range; rate = float(m.get('fps', 0)) or FPS     # the importer rescales keys to the scene's frame rate
    pbs = {short(b.name): b for b in src.pose.bones}; use = [n for n in ORDER if n in pbs and n in S0]; R = src.matrix_world.to_quaternion()
    def at(sec):
        f = min(max(f0+sec*rate, f0), f1); sc.frame_set(int(f), subframe=f-int(f)); M = src.matrix_world
        return {n: (R @ pbs[n].matrix.to_quaternion()) @ S0[n].inverted() for n in use}, (M @ pbs['Hips'].head)-J['Hips'], {n: M @ pbs[n].head for n in ('LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Hips') if n in pbs}
    whole = (f1-f0)/rate; lo, hi = float(m.get('from', 0)), min(float(m.get('to', whole)), whole); T = TIMES[move]; total, hit = T or (hi-lo, None)
    if hit is not None:
        n = max(int((hi-lo)*30), 2); tr = [(lo+(hi-lo)*i/n, at(lo+(hi-lo)*i/n)[2]) for i in range(n+1)]
        contact = m.get('contact')
        if contact is None:                                          # furthest forward reach of a hand or foot, measured from the hips
            contact = max(tr, key=lambda x: max((x[1]['Hips'].y-x[1][k].y) for k in x[1] if 'Hand' in k or 'Foot' in k))[0]
        start = max(lo, contact-max(hit*3, .3)); end = min(hi, contact+max((total-hit)*2, .5)); log(f'{move}: {os.path.basename(path)}, blow lands at {contact:.2f}s')
        warp = lambda t: start+(contact-start)*(t/hit) if t < hit else contact+(end-contact)*((t-hit)/(total-hit))
    else: warp = lambda t: lo+(hi-lo)*t/max(total, 1e-6); log(f'{move}: {os.path.basename(path)}, {hi-lo:.2f}s')
    n = max(round(total*FPS), 1); got = [at(warp(i/FPS if i < n else total)) for i in range(n+1)]
    a0, a1 = got[0][1].copy(), got[-1][1].copy(); fr = []
    for i, (D, off, where) in enumerate(got):                            # travel belongs to the game, so only sway around the spot is kept
        u = i/n; o = off-Vector((a0.x+(a1.x-a0.x)*u, a0.y+(a1.y-a0.y)*u, 0)); o = o*(LEG/sleg)
        ground = grounded(where, J, sleg)
        if TIPTOE: level_feet(D, ground)
        on_floor(move, D, A, o, where, J, sleg, ground)
        fr.append((D, o, A))
    drop(objs, acts); write(move, fr)
sc.frame_set(1)
for pb in rig.pose.bones: pb.matrix_basis = Matrix.Identity(4)
out = os.path.abspath(arg('--out')); os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True, export_image_format='WEBP',
                          export_force_sampling=True, export_anim_slide_to_zero=True, export_def_bones=False)
log('clips:', ', '.join(t.name for t in ad.nla_tracks)); log('wrote', round(os.path.getsize(out)/1e6, 2), 'MB')
