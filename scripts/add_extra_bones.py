"""Add wing, tail and glide-membrane bones to a character that Mixamo has already rigged.

  blender -b --python scripts/add_extra_bones.py -- --rigged <mixamo with-skin .fbx, or a rigged .blend> --parts <parts .blend or .glb>
        --clips <folder of without-skin .fbx> --out assets/models/rigged/<id>.glb [--debug <folder>]

The parts file is the model as cut up in Blender before the Mixamo upload, with objects named:
  Body                       what was uploaded to Mixamo; used here to line the parts up, and for its materials
  Wing_L, Wing_R             each gets Wing_<side>_Root, _Mid, _Tip on the upper spine. With a wing_joints.json next to the parts file
                             (his left wing: Arm, F1, F2... as lists of points) they get Wing_<side>_Root, _Arm and _F1_1.. for every finger
  Tail                       gets Tail_01..04 on the hips
  Membrane_L, Membrane_R     arm-to-leg skin: gets Membrane_<side>_01..03 along its free edge
Use whichever apply. L is the character's own left. All of them are optional except Body.

Each clip file becomes an animation named after the file ("Fighting Idle.fbx" -> "fighting_idle").
"""
import bpy, sys, os, re, math, glob, json
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d=None): return argv[argv.index(n) + 1] if n in argv else d
RIGGED, PARTS, CLIPS, OUT, DEBUG = arg('--rigged'), arg('--parts'), arg('--clips'), arg('--out'), arg('--debug')
def log(*a): print('[bones]', *a, flush=True)
def die(m): log('STOPPED:', m); sys.exit(1)
if not (RIGGED and PARTS and OUT): die('need --rigged, --parts and --out')
for f in (RIGGED, PARTS):
    if not os.path.exists(f): die('file not found: ' + f)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.render.fps = int(arg('--fps', 30))
def imported(fn):
    before = set(bpy.data.objects); fn(); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in before]
def import_fbx(p):
    p = os.path.abspath(p)
    return imported(lambda: bpy.ops.import_scene.fbx(filepath=p) if 'fbx' in dir(bpy.ops.import_scene) else bpy.ops.wm.fbx_import(filepath=p))
def import_parts(p):
    p = os.path.abspath(p)
    if p.lower().endswith('.blend'):
        def fn():
            with bpy.data.libraries.load(p) as (src, dst): dst.objects = src.objects
            for o in dst.objects:
                if o: scene.collection.objects.link(o)
        return imported(fn)
    return imported(lambda: bpy.ops.import_scene.gltf(filepath=p))
def slug(p): return re.sub(r'[^a-z0-9]+', '_', os.path.splitext(os.path.basename(p))[0].lower()).strip('_')
def coords(o):
    a = np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    m = np.array(o.matrix_world); return a @ m[:3, :3].T + m[:3, 3]

# ------------------------------------------------------------------ the Mixamo character
objs = import_parts(RIGGED) if RIGGED.lower().endswith('.blend') else import_fbx(RIGGED)      # a .blend keeps the clips it already has
rig = next((o for o in objs if o.type == 'ARMATURE'), None)
skins = [o for o in objs if o.type == 'MESH' and len(o.vertex_groups)]
if not rig or not skins: die('no skinned character in ' + RIGGED + ' (download it "With Skin")')
def bone(short):
    return next((b.name for b in rig.data.bones if b.name.split(':')[-1] == short), None) or die('the skeleton has no bone called ' + short)
rig.data.pose_position = 'REST'; bpy.context.view_layer.update()
BW = np.concatenate([coords(o) for o in skins])
H = np.ptp(BW[:, 2]); log('character height', round(float(H), 3), 'bones', len(rig.data.bones))
RW = rig.matrix_world.copy()
def at(short, end='head'): return np.array(RW @ getattr(rig.data.bones[bone(short)], end + '_local'))

# ------------------------------------------------------------------ line the parts up with it
parts = {re.sub(r'\.\d+$', '', o.name).lower(): o for o in import_parts(PARTS) if o.type == 'MESH'}
log('parts found:', ', '.join(o.name for o in parts.values()))
if 'body' not in parts: die('the parts file needs an object named Body')
pb_ = coords(parts['body'])
size_a, size_b = np.ptp(pb_, axis=0), np.ptp(BW, axis=0)
scale = size_b[2] / size_a[2]
if np.abs(size_a*scale/size_b - 1).max() > 0.06: log('WARNING: Body and the Mixamo mesh have different proportions; the parts may sit slightly off')
FIT = Matrix.Translation(Vector((BW.min(0)+BW.max(0))/2)) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector((pb_.min(0)+pb_.max(0))/2))
if len(skins) == 1 and len(skins[0].data.materials) == len(parts['body'].data.materials):
    for i, m in enumerate(parts['body'].data.materials): skins[0].data.materials[i] = m      # Mixamo drops some texture maps

# body vertices and their weights, so a seam moves exactly like the body next to it
kd = KDTree(len(BW)); BG = []
for o in skins:
    names = [g.name for g in o.vertex_groups]
    for v in o.data.vertices: BG.append({names[g.group]: g.weight for g in v.groups if g.weight > 0})
for i, p in enumerate(BW): kd.insert(p, i)
kd.balance()

def seg(P, a, b):
    ab = b-a; t = np.clip((P-a) @ ab / max(ab @ ab, 1e-12), 0, 1); return np.linalg.norm(P-(a+t[:, None]*ab), axis=1)
def edges(o):
    e = np.empty(len(o.data.edges)*2, dtype=np.int64); o.data.edges.foreach_get('vertices', e); return e.reshape(-1, 2)
def weld(P):
    _, w = np.unique(np.round(P/(H*2e-5)).astype(np.int64), axis=0, return_inverse=True); return w.ravel()
def along(P, w, e, seeds):
    """Distance over the surface from the seeds, across UV seams."""
    n = w.max()+1; q = np.zeros((n, 3)); q[w] = P; e = w[e]; L = np.linalg.norm(q[e[:, 0]]-q[e[:, 1]], axis=1)
    d = np.full(n, np.inf); d[w[seeds]] = 0
    for _ in range(20000):
        b = d.copy(); np.minimum.at(d, e[:, 1], b[e[:, 0]]+L); np.minimum.at(d, e[:, 0], b[e[:, 1]]+L)
        if not (d < b-1e-9).any(): break
    d = d[w]; bad = np.isinf(d)
    if bad.any(): d[bad] = np.linalg.norm(P[bad]-P[seeds].mean(0), axis=1)
    return d
def smooth(W, w, e, n):
    m = w.max()+1; e = w[e]; Q = np.zeros((m, W.shape[1])); Q[w] = W; deg = np.maximum(np.bincount(e.ravel(), minlength=m), 1)[:, None]
    for _ in range(n):
        a = np.zeros_like(Q); np.add.at(a, e[:, 0], Q[e[:, 1]]); np.add.at(a, e[:, 1], Q[e[:, 0]]); Q = 0.5*Q + 0.5*a/deg
    return Q[w]

jf = os.path.join(os.path.dirname(os.path.abspath(PARTS)), 'wing_joints.json'); JOINTS = json.load(open(jf)) if os.path.exists(jf) else None
# points dragged in the rig studio (Tarn): the joints nearest to a point go along with it
DRAG = {}
if arg('--points') and arg('--base'):
    now, base = (json.load(open(arg(a)))['points'] for a in ('--points', '--base')); vec = lambda p: np.array([p[0], -p[2], p[1]])
    DRAG = {k: (vec(base[k]), vec(now[k])-vec(base[k])) for k in base if k in now}
def dragged(p, names):
    use = [DRAG[n] for n in names if n in DRAG]
    if not any(np.abs(d).max() > 1e-5 for _, d in use): return p
    w = np.array([1/(((p-b)**2).sum()+1e-5) for b, _ in use]); return p+(w[:, None]*np.array([d for _, d in use])).sum(0)/w.sum()
NEW, SKIN = [], []          # (bone, parent, head, tail) in world space; (object, points, bone names, weights, seam blend)
def body_dist(P):
    return np.array([kd.find(p)[2] for p in P])

for key, o in parts.items():
    if key == 'body': continue
    o.data = o.data.copy(); o.data.transform(FIT @ o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4)
    P = coords(o); w, e = weld(P), edges(o); dist = body_dist(P)
    seeds = np.nonzero(dist <= max(np.percentile(dist, 2), dist.min()+0.004*H))[0]
    if dist.min() < 1e-4*H: seeds = np.nonzero(dist < 1.5e-3*H)[0]      # cut from one model: the seam matches exactly, and an arm close by must not count
    m = re.match(r'(wing|membrane)_([lr])$', key); side = m and m[2].upper()
    if m and (np.median(P[:, 0]) > 0) != (side == 'L'): log('WARNING:', o.name, 'is on the other side of the body; L should be the character\'s own left')
    if m and m[1] == 'wing' and JOINTS:
        mir = 1 if side == 'L' else -1; J = {k: [np.array(FIT @ Vector((p[0]*mir, p[1], p[2]))) for p in v] for k, v in JOINTS.items()}
        J = {k: [dragged(p, [f'wing_{x}_{side}' for x in ('root', 'top', 'tip')]) for p in v] for k, v in J.items()}
        chain = [(f'Wing_{side}_Root', bone('Spine2'), J['Arm'][0], J['Arm'][1]), (f'Wing_{side}_Arm', f'Wing_{side}_Root', J['Arm'][1], J['Arm'][2])]
        for k, v in J.items():
            if k != 'Arm': chain += [(f'Wing_{side}_{k}_{i+1}', f'Wing_{side}_{k}_{i}' if i else f'Wing_{side}_Arm', v[i], v[i+1]) for i in range(len(v)-2)]
            if k != 'Arm': chain[-1] = (*chain[-1][:3], v[-1])                      # the last bone carries the claw
        NEW += chain; names = [c[0] for c in chain]
        D = np.stack([seg(P, c[2], c[3]) for c in chain], 1); W = 1/(D+.006*H)**2.5        # skin between two fingers is shared by both
        W = smooth(W/W.sum(1, keepdims=True), w, e, 6); g = along(P, w, e, seeds); blend = np.clip(1-g/(0.06*H), 0, 1)
    elif m and m[1] == 'wing':
        root = P[seeds].mean(0); reach = np.linalg.norm(P-root, axis=1); top = P[P[:, 2] >= np.percentile(P[:, 2], 98.5)].mean(0)
        far = reach + np.linalg.norm(P-top, axis=1); tip = P[far >= np.percentile(far, 99.3)].mean(0)
        if np.linalg.norm(top-tip) < 0.2*np.linalg.norm(tip-root): top = root + (tip-root)*0.4       # wing modelled pointing up
        half = (top+tip)/2; pts = [root, top, half, tip]; names = [f'Wing_{side}_{x}' for x in ('Root', 'Mid', 'Tip')]
        NEW += [(names[i], bone('Spine2') if i == 0 else names[i-1], pts[i], pts[i+1]) for i in range(3)]
        D = np.stack([seg(P, pts[i], pts[i+1]) for i in range(3)], 1); W = np.exp(-((D-D.min(1, keepdims=True))/(0.05*H))**2)
        W = smooth(W/W.sum(1, keepdims=True), w, e, 12); g = along(P, w, e, seeds); blend = np.clip(1-g/(0.06*H), 0, 1)
    elif key == 'tail':
        g = along(P, w, e, seeds); gm = np.percentile(g, 99.5)
        pts = [P[seeds].mean(0)] + [P[np.abs(g-q*gm) < 0.05*gm].mean(0) for q in (0.25, 0.5, 0.75)] + [P[g > 0.96*gm].mean(0)]
        pts = [dragged(p, ['tail_base', 'tail_mid', 'tail_tip']) for p in pts]; names = [f'Tail_{i:02d}' for i in range(1, 5)]
        NEW += [(names[i], bone('Hips') if i == 0 else names[i-1], pts[i], pts[i+1]) for i in range(4)]
        u = np.clip(g/gm*4-0.5, 0, 3); W = np.stack([np.clip(1-np.abs(u-i), 0, 1) for i in range(4)], 1); W /= W.sum(1, keepdims=True); blend = np.clip(1-g/(0.05*H), 0, 1)
    elif m:
        S = 'Left' if side == 'L' else 'Right'; hand, foot = at(S+'Hand'), at(S+'Foot')
        g = along(P, w, e, seeds); names = [f'Membrane_{side}_{i:02d}' for i in (1, 2, 3)]; ends = foot-hand; pts = []
        t = np.clip((P-hand) @ ends/(ends @ ends), 0, 1); out = np.abs(P[:, 0])
        for q in (0.25, 0.5, 0.75):                                                     # outermost skin at each level is the free edge
            sel = np.abs(t-q) < 0.05; pts.append(P[sel][out[sel] >= np.percentile(out[sel], 92)].mean(0) if sel.any() else hand+ends*q)
        for nme, p in zip(names, pts): NEW.append((nme, bone('Spine1'), p, p+np.array([0, 0, 0.03*H])))
        # blend by distance between the body the skin is attached to and the free edge
        de = np.stack([np.linalg.norm(P-p, axis=1) for p in pts], 1); W = 1/(de+0.01*H)**2; W /= W.sum(1, keepdims=True)
        db = dist; blend = np.clip(de.min(1)/(de.min(1)+1.6*db+1e-9), 0, 1); W = smooth(W, w, e, 6)
        blend = np.where(db < 0.012*H, 1.0, smooth(blend[:, None], w, e, 8)[:, 0])
    else: log('skipped', o.name, '(name not recognised)'); continue
    SKIN.append((o, names, W, blend, P))
    log(f'{o.name}: {len(P)} verts, bones {names[0]}..{names[-1]}')

# ------------------------------------------------------------------ add the bones
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
inv = RW.inverted(); bpy.ops.object.mode_set(mode='EDIT')
for n, p, h, t in NEW:
    b = rig.data.edit_bones.new(n); b.head = inv @ Vector(h); b.tail = inv @ Vector(t); b.parent = rig.data.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

ref = skins[0]
for o, names, W, blend, P in SKIN:
    o.data.transform(ref.matrix_world.inverted())
    o.parent = ref.parent; o.matrix_parent_inverse = ref.matrix_parent_inverse.copy(); o.matrix_basis = ref.matrix_basis.copy()
    o.vertex_groups.clear(); groups = {}
    allb = list(names) + [b.name for b in rig.data.bones if b.name not in names]; ix = {n: i for i, n in enumerate(allb)}
    T = np.zeros((len(P), len(allb))); T[:, :len(names)] = W*(1-blend[:, None])
    for i in np.nonzero(blend > 0)[0]:
        for n, x in BG[kd.find(P[i])[1]].items(): T[i, ix[n]] += x*float(blend[i])
    w, e, pin = weld(P), edges(o), blend >= 0.999                    # even out the borrowed weights, but keep the seam exact
    for _ in range(12): T = np.where(pin[:, None], T, smooth(T, w, e, 1))
    for i in range(len(P)):
        best = [(allb[j], T[i, j]) for j in np.argsort(-T[i])[:4]]; s = sum(x for _, x in best) or 1
        for n, x in best:
            if x/s < 0.005: continue
            if n not in groups: groups[n] = o.vertex_groups.new(name=n)
            groups[n].add([i], x/s, 'REPLACE')
    md = o.modifiers.new('Armature', 'ARMATURE'); md.object = rig
for o in parts.values():
    if o not in [s[0] for s in SKIN]: bpy.data.objects.remove(o)

# ------------------------------------------------------------------ clips
def rest_local(b): return b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local.copy()
def take(src, name):
    """Copy a clip onto our skeleton through absolute joint angles. A "Without Skin" FBX has no bind pose, so Blender
    treats the clip's own opening pose as its rest pose; copying the keys across as they are would lose that pose."""
    ad = src.animation_data
    if not (ad and ad.action): return None
    a0, a1 = (int(round(x)) for x in ad.action.frame_range); old = ad.action
    pairs = [(src.pose.bones[b.name], b.name, rest_local(rig.data.bones[b.name]).inverted() @ rest_local(b)) for b in src.data.bones if b.name in rig.data.bones]
    turned = max(m.to_quaternion().angle for _, _, m in pairs)
    turned = math.degrees(min(turned, 2*math.pi-turned))
    if turned > 1: log(f'{name}: clip rest pose differs by up to {turned:.0f} degrees, corrected')
    path = lambda n, prop: f'pose.bones["{n}"].{prop}'
    data = {}; prev = {}
    for f in range(a0, a1+1):
        scene.frame_set(f)
        for pb, n, m in pairs:
            basis = m @ pb.matrix_basis; q = basis.to_quaternion()
            if n in prev and prev[n].dot(q) < 0: q.negate()
            prev[n] = q
            for i in range(4): data.setdefault((n, 'rotation_quaternion', i), []).append((f-a0+1, q[i]))
            if pb.parent is None:
                for i in range(3): data.setdefault((n, 'location', i), []).append((f-a0+1, basis.translation[i]))
    act = bpy.data.actions.new(name); act.use_fake_user = True
    mine = rig.animation_data_create(); mine.action = act
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    for (n, prop, i), keys in data.items():
        fc = act.fcurve_ensure_for_datablock(rig, path(n, prop), index=i) if hasattr(act, 'fcurve_ensure_for_datablock') else act.fcurves.new(path(n, prop), index=i)
        fc.keyframe_points.add(len(keys)); fc.keyframe_points.foreach_set('co', [x for k in keys for x in k]); fc.update()
    mine.action = None
    for pb in rig.pose.bones: pb.matrix_basis = Matrix.Identity(4)
    if src is rig: bpy.data.actions.remove(old)
    return act, name
clips = []
r_ = None if RIGGED.lower().endswith('.blend') else rig.animation_data and rig.animation_data.action
if r_ and r_.frame_range[1]-r_.frame_range[0] > 2: clips.append(take(rig, slug(RIGGED)))
for f in sorted(glob.glob(os.path.join(CLIPS, '*.fbx'))) if CLIPS else []:
    got = import_fbx(f); src = next((o for o in got if o.type == 'ARMATURE'), None); c = src and take(src, slug(f))
    if not c: log('no motion in', f)
    else:
        missing = {b.name for b in src.data.bones} - {b.name for b in rig.data.bones}
        if missing: log('WARNING:', os.path.basename(f), 'has', len(missing), 'bones this skeleton lacks; download it for this character')
        clips.append(c)
    for o in got: bpy.data.objects.remove(o)
ad = rig.animation_data_create(); ad.action = None
for act, name in clips:
    tr = ad.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 1, act)
    if hasattr(st, 'action_slot') and st.action_slot is None and len(act.slots): st.action_slot = act.slots[0]
    tr.mute = True
log('clips:', ', '.join(t.name for t in ad.nla_tracks) or 'none')
rig.data.pose_position = 'POSE'

if DEBUG:
    os.makedirs(DEBUG, exist_ok=True); scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.color_type = arg('--colour', 'MATERIAL')
    cols = {'skin': (0.1, 0.55, 0.55, 1), 'sail': (0.8, 0.8, 0.35, 1)}
    for m in bpy.data.materials: m.diffuse_color = cols.get(m.name.split('.')[0], (0.6, 0.6, 0.65, 1))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.6*H; cam.data.clip_end = 1000; scene.render.resolution_x = scene.render.resolution_y = 520
    for tr in [None] + list(ad.nla_tracks):
        if tr: tr.mute = False; scene.frame_set(int(sum(tr.strips[0].action.frame_range)/2))
        for az in (30, 150):
            a = math.radians(az); cam.location = (8*H*math.sin(a), -8*H*math.cos(a), 0.55*H); cam.rotation_euler = (math.pi/2, 0, a)
            scene.render.filepath = os.path.join(DEBUG, f'{tr.name if tr else "_rest"}_{az}.png'); bpy.ops.render.render(write_still=True)
        if tr: tr.mute = True
    bpy.data.objects.remove(cam)

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
if arg('--blend'): os.makedirs(os.path.dirname(os.path.abspath(arg('--blend'))), exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg('--blend')))
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS', export_skins=True,
                          export_image_format='WEBP', export_force_sampling=True, export_anim_slide_to_zero=True, export_def_bones=False)
log('wrote', OUT, round(os.path.getsize(OUT)/1e6, 2), 'MB,', len(rig.data.bones), 'bones')
