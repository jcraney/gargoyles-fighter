"""Rig and animate one fighter model in Blender (headless).

  blender -b --python scripts/blender_rig_and_animate.py -- \
      --in assets/models/brooklyn.glb --out assets/models/rigged/brooklyn.glb \
      --id brooklyn [--config scripts/rig_config.json] [--debug <dir>]

Archetypes (from rig_config.json, key "archetype"):
  gargoyle   biped + Wing_{L,R}_{Root,Mid,Tip} + Tail_01..04, soft weights
  lexington  biped + tail, arm membranes follow the arm and spine bones
  exo        gargoyle skeleton, rigid weights, mechanical motion
  humanoid   biped, soft weights
  armored    biped, near-rigid weights (narrow blend bands at the joints)
Hands: every archetype also gets Fingers_{L,R}_01..03 (all fingers curl together, so it works for
three-, four- and five-fingered hands) and Thumb_{L,R}_01..02. Poses drive them with 'Fist_L' /
'Fist_R': 0 = as modelled, 1 = closed fist, below 0 = spread open. Turn off with "fingers": false.

Conventions: Blender Z up, the model faces -Y (glTF +Z, the game's forward axis), the
character's left is +X, feet on Z = 0. All landmark numbers are fractions of model height.
"""
import bpy, sys, json, math, os
import numpy as np
from mathutils import Quaternion, Vector, Euler

# ----------------------------------------------------------------------------- arguments
argv = sys.argv[sys.argv.index('--') + 1:]
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
SRC, DST, CID = arg('--in'), arg('--out'), arg('--id')
DEBUG = arg('--debug')
CFG_ALL = json.load(open(arg('--config'))) if arg('--config') else {}
CFG = {**CFG_ALL.get('_default', {}), **CFG_ALL.get(CID, {})}
ARCH = CFG.get('archetype', 'humanoid')
HAS_WINGS = ARCH in ('gargoyle', 'exo') and CFG.get('wings', True)
HAS_TAIL = ARCH in ('gargoyle', 'exo', 'lexington') and CFG.get('tail', True)
ROBOT = ARCH == 'exo'
HAS_FINGERS = CFG.get('fingers', True)
FPS = 30

def log(*a): print('[rig]', *a, flush=True)

# ----------------------------------------------------------------------------- import
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath(SRC))
scene = bpy.context.scene
scene.render.fps = FPS
meshes = [o for o in scene.objects if o.type == 'MESH']
for o in scene.objects: o.select_set(o.type == 'MESH')
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
mesh = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(scene.objects):
    if o is not mesh: bpy.data.objects.remove(o)
mesh.name = CID
me = mesh.data
N = len(me.vertices)
co = np.empty(N * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
co[:, 2] -= co[:, 2].min()                      # feet on the ground
if CFG.get('yaw_deg'):                          # turn models that were exported facing another way
    a = math.radians(CFG['yaw_deg']); c, s = math.cos(a), math.sin(a)
    co[:, :2] = co[:, :2] @ np.array([[c, s], [-s, c]])
me.vertices.foreach_set('co', co.ravel()); me.update()
H = co[:, 2].max()
P = co / H                                      # positions in height fractions
log(CID, ARCH, 'verts', N, 'height', round(H, 4))

# welded graph (the import splits vertices along UV seams)
key = np.round(P / 2e-5).astype(np.int64)
_, wid = np.unique(key, axis=0, return_inverse=True); wid = wid.ravel()
NW = wid.max() + 1
WP = np.zeros((NW, 3)); WP[wid] = P
ed = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', ed)
ed = wid[ed.reshape(-1, 2)]; ed = ed[ed[:, 0] != ed[:, 1]]
E0, E1 = ed[:, 0], ed[:, 1]
ELEN = np.linalg.norm(WP[E0] - WP[E1], axis=1)

# ----------------------------------------------------------------------------- landmarks
def slab(mask): return WP[mask]
X, Y, Z = WP[:, 0], WP[:, 1], WP[:, 2]
L = {}
ht0 = float(Z[np.abs(X) < 0.035].max())                             # centre column top: may be horns or hair
waist = slab((np.abs(X) < 0.05) & (Z > 0.52 * ht0) & (Z < 0.62 * ht0))
y_front, y_back = float(np.percentile(waist[:, 1], 1)), float(np.percentile(waist[:, 1], 99))
if 'torso_depth' in CFG: y_back = y_front + CFG['torso_depth']
yc = (y_front + y_back) / 2
# Shoulder line from the front-half width profile: the highest level that is nearly as wide as the upper arms.
zs = np.arange(0.55, 1.0, 0.01)
fr = Y < yc + 0.01
prof = np.array([np.percentile(np.abs(X[fr & (np.abs(Z - z) < 0.008)]), 99) if (fr & (np.abs(Z - z) < 0.008)).sum() > 8 else 0 for z in zs])
head_levels = prof[(zs > 0.86 * ht0) & (zs < 0.97 * ht0) & (prof > 0)]
head_w = float(np.median(head_levels)) if len(head_levels) else 0.06
z_top = float(zs[(zs < 0.95 * ht0) & (prof > min(max(1.9 * head_w, 0.09), 0.125))].max())
z_sh = CFG.get('shoulder_z') or z_top - 0.035
ht = CFG.get('head_top') or z_sh / 0.82          # skull top by proportion, ignoring horns and hair
chest = slab((np.abs(X) < 0.05) & (Z > 0.70 * ht) & (Z < 0.78 * ht))
ry_chest = max((yc - float(np.percentile(chest[:, 1], 1))) * 1.15, (y_back - y_front) / 2)
ry_waist = (y_back - y_front) / 2 * 1.15
hipz = 0.53 * ht
front = Y < yc + 0.01
sh_band = slab(front & (np.abs(Z - z_sh) < 0.015))
x_sh = CFG.get('shoulder_x') or float(np.percentile(np.abs(sh_band[:, 0]), 99)) - 0.035
def side_pts(mask, sgn): return slab(mask & (X * sgn > 0.02))
J = {}
for sfx, sgn in (('L', 1), ('R', -1)):
    arm_reg = side_pts(front & (Z > 0.36 * ht) & (Z < 0.62 * ht), sgn)
    ext = np.percentile(np.abs(arm_reg[:, 0]), 99.5)
    hand = arm_reg[np.abs(arm_reg[:, 0]) > ext - 0.05].mean(0)
    sh = np.array([sgn * x_sh, yc, z_sh])
    wrist = hand + (sh - hand) / np.linalg.norm(sh - hand) * 0.035
    elbow = (sh + wrist) / 2 + np.array([sgn * 0.01, 0.012, 0])
    foot_reg = side_pts((Z < 0.045) & (Y < yc + 0.06), sgn)
    fx = float(np.median(foot_reg[:, 0])) if len(foot_reg) else sgn * 0.08
    hipx = sgn * min(0.6 * x_sh, abs(fx))
    ankle = np.array([fx, yc + 0.015, 0.075])
    hip = np.array([hipx, yc, hipz - 0.02])
    knee = (hip + ankle) / 2 + np.array([0, -0.02, 0.01])
    J.update({f'sh_{sfx}': sh, f'elbow_{sfx}': elbow, f'wrist_{sfx}': wrist,
              f'hand_{sfx}': wrist + (wrist - elbow) / np.linalg.norm(wrist - elbow) * 0.07,
              f'hip_{sfx}': hip, f'knee_{sfx}': knee, f'ankle_{sfx}': ankle,
              f'ball_{sfx}': np.array([fx, yc - 0.07, 0.02]), f'toe_{sfx}': np.array([fx, yc - 0.13, 0.02])})
c = lambda z: np.array([0.0, yc, z])
J.update(hips=c(hipz), spine=c(hipz + 0.07 * ht), spine1=c(hipz + 0.14 * ht), spine2=c(hipz + 0.215 * ht),
         neck=c(z_sh + 0.03 * ht), head=c(0.875 * ht), head_top=c(ht))
for k, v in CFG.get('joints', {}).items(): J[k] = np.array(v, dtype=float)
log('head_top %.3f (column top %.3f) shoulder z %.3f x %.3f  yc %.3f front %.3f back %.3f' % (ht, ht0, z_sh, x_sh, yc, y_front, y_back))

# bones: name, parent, head, tail, (rx, ry) capsule radii used for body test and weights
R = {'arm': 0.058, 'fore': 0.05, 'hand': 0.055, 'upleg': 0.09, 'leg': 0.072, 'foot': 0.075, 'neck': 0.055, 'head': 0.10}
R.update(CFG.get('radii', {}))
tw = max(x_sh * 1.02, 0.09)
BONES = [
    ('Hips', None, J['hips'], J['spine'], (tw * 0.95, ry_waist * 1.15)),
    ('Spine', 'Hips', J['spine'], J['spine1'], (tw * 0.9, ry_waist)),
    ('Spine1', 'Spine', J['spine1'], J['spine2'], (tw, (ry_waist + ry_chest) / 2)),
    ('Spine2', 'Spine1', J['spine2'], J['neck'], (tw * 1.05, ry_chest)),
    ('Neck', 'Spine2', J['neck'], J['head'], (R['neck'], R['neck'])),
    ('Head', 'Neck', J['head'], J['head_top'], (R['head'], R['head'] * 1.15)),
]
for s in 'LR':
    BONES += [
        (f'Shoulder_{s}', 'Spine2', J['neck'] * [0, 1, 1] + [0.03 * (1 if s == 'L' else -1), 0, -0.03 * ht], J[f'sh_{s}'], (0.05, 0.05)),
        (f'Arm_{s}', f'Shoulder_{s}', J[f'sh_{s}'], J[f'elbow_{s}'], (R['arm'], R['arm'])),
        (f'ForeArm_{s}', f'Arm_{s}', J[f'elbow_{s}'], J[f'wrist_{s}'], (R['fore'], R['fore'])),
        (f'Hand_{s}', f'ForeArm_{s}', J[f'wrist_{s}'], J[f'hand_{s}'], (R['hand'], R['hand'])),
        (f'UpLeg_{s}', 'Hips', J[f'hip_{s}'], J[f'knee_{s}'], (R['upleg'], R['upleg'])),
        (f'Leg_{s}', f'UpLeg_{s}', J[f'knee_{s}'], J[f'ankle_{s}'], (R['leg'], R['leg'])),
        (f'Foot_{s}', f'Leg_{s}', J[f'ankle_{s}'], J[f'ball_{s}'], (R['foot'], R['foot'])),
        (f'Toe_{s}', f'Foot_{s}', J[f'ball_{s}'], J[f'toe_{s}'], (R['foot'] * 0.9, R['foot'] * 0.9)),
    ]

def seg_dist(pts, a, b, rx, ry):
    """Distance from points to segment a-b in a space squashed so the capsule radii become 1."""
    sc = np.array([1 / rx, 1 / ry, 1 / rx])
    p, a2, b2 = pts * sc, a * sc, b * sc
    ab = b2 - a2
    t = np.clip(((p - a2) @ ab) / max(ab @ ab, 1e-12), 0, 1)
    return np.linalg.norm(p - (a2 + t[:, None] * ab), axis=1)

def dists(bones, pts):
    return np.stack([seg_dist(pts, b[2], b[3], b[4][0], b[4][1]) for b in bones], axis=1)

D_body = dists(BONES, WP)
is_body = D_body.min(1) < CFG.get('body_reach', 1.0)

# ----------------------------------------------------------------------------- wings and tail
def components(mask):
    lab = np.where(mask, np.arange(NW), -1)
    em = mask[E0] & mask[E1]; a, b = E0[em], E1[em]
    while True:
        m = np.minimum(lab[a], lab[b]); before = lab.copy()
        np.minimum.at(lab, a, m); np.minimum.at(lab, b, m)
        lab = np.where(mask, lab[lab], -1)            # pointer jumping
        if np.array_equal(lab, before): return lab

def geodesic(mask, seeds):
    d = np.full(NW, np.inf); d[seeds] = 0
    em = mask[E0] & mask[E1]; a, b, l = E0[em], E1[em], ELEN[em]
    while True:
        before = d.copy()
        np.minimum.at(d, b, d[a] + l); np.minimum.at(d, a, d[b] + l)
        if np.allclose(np.where(np.isinf(d), -1, d), np.where(np.isinf(before), -1, before)): return d

cls = np.zeros(NW, dtype=np.int8)          # 0 body, 1 wing L, 2 wing R, 3 tail
if HAS_WINGS or HAS_TAIL:
    lab = components(~is_body)
    ids, counts = np.unique(lab[lab >= 0], return_counts=True)
    best = {}; tails = []
    for i, n in zip(ids, counts):
        if n < 0.004 * NW: continue
        pts = WP[lab == i]; cx, cy, cz = pts.mean(0)
        span = pts[:, 0].max() - pts[:, 0].min()
        log('  part n=%d centroid (%.2f %.2f %.2f) x[%.2f %.2f] z[%.2f %.2f] y[%.2f %.2f]' % (n, cx, cy, cz, pts[:, 0].min(), pts[:, 0].max(), pts[:, 2].min(), pts[:, 2].max(), pts[:, 1].min(), pts[:, 1].max()))
        tall = pts[:, 2].max() - pts[:, 2].min()
        if HAS_WINGS and tall > 0.45 and pts[:, 0].min() < -0.12 and pts[:, 0].max() > 0.12:
            # both wings fused through the back or the hair: split down the middle
            m = lab == i
            wingy = m & ((np.abs(X) > 0.07) | (Y > y_back + 0.05))
            cls[wingy & (X > 0)] = 1; cls[wingy & (X <= 0)] = 2
            continue
        kind = None
        if HAS_WINGS and tall > 0.45 and abs(cx) > 0.08: kind = 1 if cx > 0 else 2
        elif HAS_TAIL and cz < hipz and cy > yc and pts[:, 1].max() > y_back + 0.06 and tall < 0.6: kind = 3
        if kind == 3: tails.append((n, i))
        elif kind and n > best.get(kind, (0, 0))[0]: best[kind] = (n, i)
    for kind, (n, i) in best.items(): cls[lab == i] = kind
    tails.sort(reverse=True)
    for n, i in tails: cls[lab == i] = 3
    main_tail = lab == tails[0][1] if tails else None
    if len(tails) > 1: log('  NOTE: %d separate tails in this model; all follow one tail chain' % len(tails))
    # Bracers, fingers and back muscle poke out of the body capsules and ride along with a wing: give them back.
    near = D_body.argmin(1); dn = D_body.min(1)
    limb = np.array([n.split('_')[0] in ('Arm', 'ForeArm', 'Hand', 'Shoulder', 'UpLeg', 'Leg', 'Foot', 'Toe') for n in [b[0] for b in BONES[:D_body.shape[1]]]])
    back_off = (cls > 0) & (cls < 3) & (dn < np.where(limb[near], CFG.get('limb_reach', 1.9), CFG.get('torso_reach', 1.2)))
    cls[back_off] = 0
    log('  wing L %d  wing R %d  tail %d (welded verts)' % ((cls == 1).sum(), (cls == 2).sum(), (cls == 3).sum()))

def chain_tail():
    m = (cls == 3) & main_tail if main_tail is not None else cls == 3
    if m.sum() < 30: return None
    root = np.array([0, y_back, hipz * 0.92])
    dr = np.linalg.norm(WP - root, axis=1); dr[~m] = np.inf
    seeds = np.where(dr < dr.min() + 0.04)[0]
    g = geodesic(m, seeds); g[np.isinf(g)] = np.nan
    gm = np.nanmax(g)
    pts = [WP[seeds].mean(0) * [0, 1, 1]]
    for q in (0.25, 0.5, 0.75):
        sel = m & (np.abs(g - q * gm) < 0.04 * gm)
        pts.append(WP[sel].mean(0))
    pts.append(WP[m & (g > 0.97 * gm)].mean(0))
    return pts

def chain_wing(k):
    m = cls == k
    if m.sum() < 30: return None
    sgn = 1 if k == 1 else -1
    pts = WP[m]
    anchor = J['spine2'] + [sgn * 0.05, 0.05, 0.03]
    d = np.linalg.norm(pts - anchor, axis=1)
    root = pts[d < np.percentile(d, 3)].mean(0)
    mid = pts[pts[:, 2] > np.percentile(pts[:, 2], 97.5)].mean(0)
    outer = pts[np.abs(pts[:, 0]) > np.median(np.abs(pts[:, 0]))]
    tip = outer[outer[:, 2] < np.percentile(outer[:, 2], 2.5)].mean(0)
    return [root, mid, tip]

TAIL = chain_tail() if HAS_TAIL else None
if TAIL is None: cls[cls == 3] = 0
else:
    for i in range(4):
        BONES.append((f'Tail_{i+1:02d}', 'Hips' if i == 0 else f'Tail_{i:02d}', TAIL[i], TAIL[i + 1], (0.07, 0.07)))
WINGS = {}
for k, s in ((1, 'L'), (2, 'R')):
    w = chain_wing(k) if HAS_WINGS else None
    if w is None: cls[cls == k] = 0; continue
    WINGS[s] = w
    ext = w[2] + (w[2] - w[1]) * 0.12
    BONES += [(f'Wing_{s}_Root', 'Spine2', w[0], w[1], (0.16, 0.16)),
              (f'Wing_{s}_Mid', f'Wing_{s}_Root', w[1], (w[1] + w[2]) / 2, (0.2, 0.2)),
              (f'Wing_{s}_Tip', f'Wing_{s}_Mid', (w[1] + w[2]) / 2, ext, (0.2, 0.2))]

# ----------------------------------------------------------------------------- hands
def unit(v): return v / max(np.linalg.norm(v), 1e-9)
def find_hand(s, sgn):
    wr, el = J[f'wrist_{s}'], J[f'elbow_{s}']
    a0 = unit(wr - el); rel = WP - wr; t = rel @ a0
    perp = np.linalg.norm(rel - t[:, None] * a0, axis=1)
    m = (cls == 0) & (t > -0.01) & (t < 0.26) & (perp < 0.11) & (X * sgn > 0.02)
    at_wrist = m & (np.linalg.norm(rel, axis=1) < 0.06)
    if at_wrist.sum() < 10: return None
    lab = components(m)
    ids, cnt = np.unique(lab[at_wrist], return_counts=True)
    hm = lab == ids[cnt.argmax()]
    Lh = float(np.percentile(t[hm], 99.5))
    if hm.sum() < 60 or not 0.05 < Lh < 0.2: return None
    wr = WP[hm & (t < 0.12 * Lh)].mean(0)                           # centre of the wrist cross-section
    a = unit(WP[hm & (t > 0.8 * Lh)].mean(0) - wr)                  # wrist to fingertips
    rel = WP - wr; t = rel @ a; Lh = float(np.percentile(t[hm], 99.5))
    v = rel - t[:, None] * a
    palm = hm & (t > 0.1 * Lh) & (t < 0.6 * Lh)
    if palm.sum() < 20: return None
    w = np.linalg.svd(v[palm] - v[palm].mean(0), full_matrices=False)[2][0]   # across the palm
    w = unit(w - a * (w @ a)); pw = v @ w
    med = float(np.median(pw[palm])); hi, lo = float(pw[palm].max()) - med, med - float(pw[palm].min())
    if lo > hi: w, pw, med, hi, lo = -w, -pw, -med, lo, hi         # the thumb sticks out on the +w side
    tm = hm & (t < 0.8 * Lh) & (pw > med + 1.2 * lo)
    h = dict(wrist=wr, a=a, L=Lh, mask=hm, t=t, n=unit(sgn * np.cross(a, w)), thumb=None)
    if tm.sum() >= 12 and hi > 1.3 * lo:
        q = pw[tm]; base = WP[tm & (pw <= np.percentile(q, 20))].mean(0); tipT = WP[tm & (pw >= np.percentile(q, 85))].mean(0)
        base = base - w * 0.3 * lo                                  # start the thumb inside the palm edge
        f = ((WP - base) @ unit(tipT - base)) / max(np.linalg.norm(tipT - base), 1e-9)
        h.update(thumb=(base, tipT), tmask=tm, tf=f)
    log('  hand %s: %d verts, length %.3f, thumb %s' % (s, hm.sum(), Lh, 'yes (%d)' % tm.sum() if h['thumb'] else 'not found'))
    return h

HANDS, FIST = {}, {}
FIN_CUT, FIN_DEG, THUMB_DEG = (0.5, 0.68, 0.85, 1.0), CFG.get('fist_deg', (80, 85, 60)), CFG.get('thumb_deg', (60, 55))
if HAS_FINGERS:
    for s, sgn in (('L', 1), ('R', -1)):
        h = find_hand(s, sgn)
        if h is None: log('  hand %s: not found, no finger bones' % s); continue
        HANDS[s] = h; tiny = (1e-3, 1e-3)                           # never wins the capsule test; labelled below
        k = unit(np.cross(h['a'], h['n']))                          # turning about k curls the fingers into the palm
        for i in range(3):
            nm = f'Fingers_{s}_{i+1:02d}'
            BONES.append((nm, f'Hand_{s}' if i == 0 else f'Fingers_{s}_{i:02d}', h['wrist'] + h['a'] * FIN_CUT[i] * h['L'], h['wrist'] + h['a'] * FIN_CUT[i + 1] * h['L'], tiny))
            FIST[nm] = (s, Vector(k), FIN_DEG[i])
        if h['thumb']:
            b, tp = h['thumb']; kt = unit(np.cross(unit(tp - b), unit(0.6 * h['n'] + 0.8 * h['a'])))
            BONES.append((f'Thumb_{s}_01', f'Hand_{s}', b, (b + tp) / 2, tiny)); BONES.append((f'Thumb_{s}_02', f'Thumb_{s}_01', (b + tp) / 2, tp, tiny))
            FIST[f'Thumb_{s}_01'] = (s, Vector(kt), THUMB_DEG[0]); FIST[f'Thumb_{s}_02'] = (s, Vector(kt), THUMB_DEG[1])
NAMES = [b[0] for b in BONES]
NB = len(BONES)
log('bones', NB, 'tail' if TAIL else 'no tail', 'wings ' + ''.join(WINGS))

# ----------------------------------------------------------------------------- weights
RIGID = {'exo': 0.0, 'armored': 0.14}.get(ARCH)
blend = CFG.get('blend', RIGID if RIGID is not None else 0.45)
smooth_iters = CFG.get('smooth', 0 if ARCH == 'exo' else (3 if ARCH == 'armored' else 10))
D = dists(BONES, WP)
allow = np.zeros((NW, NB), dtype=bool)
for j, n in enumerate(NAMES):
    k = 1 if n.startswith('Wing_L') else 2 if n.startswith('Wing_R') else 3 if n.startswith('Tail') else 0
    allow[:, j] = cls == k
D = np.where(allow, D, np.inf)
dmin = D.min(1, keepdims=True)
near = D.argmin(1)
W = (D == dmin).astype(float) if blend <= 0 else np.clip(1 - (D - dmin) / blend, 0, 1) ** 2
W /= W.sum(1, keepdims=True)

# Body: start from the straight-line nearest bone, then drop islands that are cut off from the main area of
# their bone (claws hanging beside a thigh, hair tips near a shoulder) and refill them along the surface.
body = cls == 0
same = body[E0] & body[E1] & (near[E0] == near[E1])
isl = np.where(body, np.arange(NW), -1); a_, b_ = E0[same], E1[same]
while True:
    m = np.minimum(isl[a_], isl[b_]); before = isl.copy()
    np.minimum.at(isl, a_, m); np.minimum.at(isl, b_, m)
    isl = np.where(body, isl[isl], -1)
    if np.array_equal(isl, before): break
size = np.bincount(isl[body], minlength=NW)
biggest = np.zeros(NB)
np.maximum.at(biggest, near[body], size[isl[body]])
seed = body & (size[np.maximum(isl, 0)] >= 0.3 * biggest[near])
gd = np.where(seed, 0.0, np.inf); gl = np.where(seed, near, -1)
em = body[E0] & body[E1]
ea = np.concatenate([E0[em], E1[em]]); eb = np.concatenate([E1[em], E0[em]]); el = np.concatenate([ELEN[em], ELEN[em]])
for _ in range(4000):
    cand = gd[ea] + el
    better = cand < gd[eb] - 1e-12
    if not better.any(): break
    idx = np.nonzero(better)[0]; idx = idx[np.argsort(-cand[idx])]      # last write per vertex = shortest
    gd[eb[idx]] = cand[idx]; gl[eb[idx]] = gl[ea[idx]]
gl = np.where(gl < 0, near, gl)                                        # loose shells: straight-line nearest
for s, h in HANDS.items():                                             # fingers by position along the hand, thumb by its own chain
    fr_ = h['t'] / h['L']; fing = h['mask'] & body & (fr_ >= FIN_CUT[0])
    if h['thumb']: fing &= ~h['tmask']
    for i in range(3): gl[fing & (fr_ >= FIN_CUT[i])] = NAMES.index(f'Fingers_{s}_{i+1:02d}')
    if h['thumb']:
        tmk = h['tmask'] & body
        gl[tmk] = NAMES.index(f'Thumb_{s}_01'); gl[tmk & (h['tf'] >= 0.5)] = NAMES.index(f'Thumb_{s}_02')
onehot = np.zeros_like(W); onehot[np.arange(NW), gl] = 1
W = np.where(body[:, None], onehot, W)
log('  surface labels: %d seeds, %d body verts' % (seed.sum(), body.sum()))

deg = np.zeros(NW); np.add.at(deg, E0, 1); np.add.at(deg, E1, 1); deg = np.maximum(deg, 1)[:, None]
for _ in range(smooth_iters):
    acc = np.zeros_like(W); np.add.at(acc, E0, W[E1]); np.add.at(acc, E1, W[E0])
    W = 0.5 * W + 0.5 * acc / deg
if blend <= 0: W = (W == W.max(1, keepdims=True)).astype(float); W /= W.sum(1, keepdims=True)
top = np.argsort(-W, axis=1)[:, :4]                          # four influences at most
keep = np.zeros_like(W, dtype=bool); np.put_along_axis(keep, top, True, axis=1)
W = np.where(keep & (W > 0.02), W, 0); W /= W.sum(1, keepdims=True)

# ----------------------------------------------------------------------------- armature
arm_data = bpy.data.armatures.new(CID + '_rig'); rig = bpy.data.objects.new(CID + '_rig', arm_data)
scene.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, parent, head, tail, _ in BONES:
    eb = arm_data.edit_bones.new(name)
    eb.head = Vector(head * H); eb.tail = Vector(tail * H)
    if (eb.tail - eb.head).length < 1e-4 * H: eb.tail = eb.head + Vector((0, 0, 0.02 * H))
    if parent: eb.parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
REST = {b.name: b.matrix_local.to_quaternion() for b in arm_data.bones}

Wv = W[wid]
for j, name in enumerate(NAMES):
    vg = mesh.vertex_groups.new(name=name)
    col = Wv[:, j]
    for i in np.nonzero(col)[0]: vg.add([int(i)], float(col[i]), 'REPLACE')
mesh.parent = rig
mod = mesh.modifiers.new('Armature', 'ARMATURE'); mod.object = rig

# ----------------------------------------------------------------------------- animation
def pose(*parts, **kw):
    out = {}
    for p in parts + (kw,):
        for k, v in p.items():
            a = out.get(k, (0, 0, 0)); out[k] = (a[0] + v[0], a[1] + v[1], a[2] + v[2])
    return out

def wings(spread=0, sweep=0, mid=0, lift=0):
    """spread: open outward; sweep: + wraps forward, - trails back; mid: unfold the outer panel; lift: tilt up."""
    return {'Wing_L_Root': (lift, spread, -sweep), 'Wing_R_Root': (lift, -spread, sweep),
            'Wing_L_Mid': (0, -mid, 0), 'Wing_R_Mid': (0, mid, 0), 'Wing_L_Tip': (0, -mid * 0.6, 0), 'Wing_R_Tip': (0, mid * 0.6, 0)}

def tail(sway=0, lift=0, curl=0):
    return {f'Tail_{i+1:02d}': (lift * (0.6 if i == 0 else 0.25) + curl, 0, sway * (0.5 + 0.25 * i)) for i in range(4)}

GUARD = pose({
    'root': (0, 0, -0.035), 'Hips': (4, 0, -20), 'Spine1': (4, 0, -4), 'Spine2': (4, 0, -6), 'Neck': (0, 0, 12), 'Head': (-4, 0, 12),
    'UpLeg_L': (-30, 0, 0), 'Leg_L': (40, 0, 0), 'Foot_L': (-12, 0, 0),
    'UpLeg_R': (6, 0, 0), 'Leg_R': (32, 0, 0), 'Foot_R': (-28, 0, 0),
    'Arm_L': (-48, -10, 0), 'ForeArm_L': (-88, 0, 0), 'Arm_R': (-22, 12, 0), 'ForeArm_R': (-118, 0, 0),
    'Fist_L': (1, 0, 0), 'Fist_R': (1, 0, 0)},
    wings(spread=6, mid=4), tail(lift=-4))
STAND = pose({'Arm_L': (0, 6, 0), 'Arm_R': (0, -6, 0)})
OPEN = {'Fist_L': (-1.3, 0, 0), 'Fist_R': (-1.3, 0, 0)}          # added to GUARD's closed fists: hands spread open
LOOSE = {'Fist_L': (-0.75, 0, 0), 'Fist_R': (-0.75, 0, 0)}
def g(*parts, **kw): return pose(GUARD, *parts, **kw)

def walk_key(ph):
    s, c2 = math.sin(ph), math.cos(ph)
    return g({'root': (0, 0, 0.012 * abs(c2)), 'UpLeg_L': (-22 * s, 0, 0), 'Leg_L': (18 * max(0, c2), 0, 0),
              'UpLeg_R': (22 * s, 0, 0), 'Leg_R': (18 * max(0, -c2), 0, 0), 'Hips': (0, 0, 5 * s), 'Spine2': (0, 0, -6 * s),
              'Arm_L': (6 * s, 0, 0), 'Arm_R': (-6 * s, 0, 0)}, tail(sway=10 * s))
def walk(sign): return [(i / 8, walk_key(sign * i / 8 * 2 * math.pi)) for i in range(9)]

FLAT = {'root': (0, 0.10, -(0.53 * ht - 0.11)), 'Hips': (-86, 0, 0), 'Spine1': (-4, 0, 0), 'Head': (10, 0, 0),
        'Arm_L': (-20, -50, 0), 'Arm_R': (-20, 50, 0), 'ForeArm_L': (-25, 0, 0), 'ForeArm_R': (-25, 0, 0),
        'UpLeg_L': (-12, -10, 0), 'UpLeg_R': (-4, 10, 0), 'Leg_L': (18, 0, 0), 'Leg_R': (8, 0, 0), 'Fist_L': (0.25, 0, 0), 'Fist_R': (0.25, 0, 0)}
CROUCH = g({'root': (0, 0, -0.13), 'Hips': (22, 0, 0), 'UpLeg_L': (-48, 0, 0), 'Leg_L': (70, 0, 0), 'UpLeg_R': (-34, 0, 0), 'Leg_R': (72, 0, 0),
            'Foot_L': (-14, 0, 0), 'Foot_R': (-10, 0, 0)})

CLIPS = [
    dict(name='idle', dur=2.0, loop=True, keys=[(0, GUARD), (1, GUARD)], sway=1.0, sheet=[0.25]),
    dict(name='walk_fwd', dur=0.9, loop=True, keys=walk(1), sway=0.4, sheet=[0.25, 0.75]),
    dict(name='walk_back', dur=1.0, loop=True, keys=walk(-1), sway=0.4, sheet=[0.25]),
    dict(name='dash', dur=0.5, keys=[
        (0, GUARD),
        (0.25, g({'root': (0, -0.02, -0.05), 'Hips': (30, 0, 14), 'Spine2': (10, 0, 0), 'Head': (-22, 0, -8), 'Arm_L': (40, -10, 0), 'ForeArm_L': (60, 0, 0),
                  'Arm_R': (70, 14, 0), 'ForeArm_R': (80, 0, 0), 'UpLeg_L': (-20, 0, 0), 'Leg_L': (10, 0, 0), 'UpLeg_R': (34, 0, 0), 'Leg_R': (20, 0, 0)},
                 wings(spread=18, sweep=-28, mid=10), tail(lift=-22), OPEN)),
        (0.7, g({'root': (0, -0.02, -0.05), 'Hips': (28, 0, 14), 'Spine2': (10, 0, 0), 'Head': (-22, 0, -8), 'Arm_L': (36, -10, 0), 'ForeArm_L': (60, 0, 0),
                 'Arm_R': (66, 14, 0), 'ForeArm_R': (80, 0, 0), 'UpLeg_L': (-16, 0, 0), 'Leg_L': (10, 0, 0), 'UpLeg_R': (30, 0, 0), 'Leg_R': (24, 0, 0)},
                wings(spread=18, sweep=-28, mid=10), tail(lift=-22), OPEN)),
        (1, GUARD)], vib=0.5, sheet=[0.4]),
    dict(name='sidestep', dur=0.5, keys=[
        (0, GUARD),
        (0.3, g({'root': (0.05, 0, -0.07), 'Hips': (0, 10, 0), 'UpLeg_L': (-8, -22, 0), 'Leg_L': (20, 0, 0), 'UpLeg_R': (-6, -8, 0), 'Leg_R': (16, 0, 0)}, wings(spread=14), tail(sway=-18))),
        (0.65, g({'root': (0.03, 0, 0.02), 'Hips': (0, -8, 0), 'UpLeg_L': (0, 10, 0), 'UpLeg_R': (0, 16, 0)}, wings(spread=22, mid=8), tail(sway=16))),
        (1, GUARD)], sheet=[0.3]),
    dict(name='jump_hover', dur=1.0, loop=True, keys=[
        (t, pose({'root': (0, 0, 0.02 * math.sin(2 * math.pi * t)), 'Hips': (8, 0, -10), 'Spine2': (-6, 0, 0), 'Head': (-6, 0, 8),
                  'UpLeg_L': (-52, 0, 0), 'Leg_L': (84, 0, 0), 'Foot_L': (20, 0, 0), 'UpLeg_R': (-14, 0, 0), 'Leg_R': (58, 0, 0), 'Foot_R': (24, 0, 0),
                  'Arm_L': (-30, -34, 0), 'ForeArm_L': (-56, 0, 0), 'Arm_R': (-16, 34, 0), 'ForeArm_R': (-70, 0, 0)},
                 wings(spread=40, mid=16) if ROBOT else wings(spread=26 + 26 * math.sin(2 * math.pi * t), mid=14 + 16 * math.sin(2 * math.pi * t - 0.9)),
                 tail(lift=-16, sway=8 * math.sin(2 * math.pi * t)))) for t in [i / 10 for i in range(11)]],
        vib=1.0, sheet=[0.25, 0.75]),
    dict(name='jab_light', dur=0.4, keys=[
        (0, GUARD),
        (0.3, g({'Hips': (2, 0, 10), 'Spine2': (4, 0, 14), 'Arm_L': (-42, 6, 0), 'ForeArm_L': (84, 0, 0), 'UpLeg_L': (-6, 0, 0)}, tail(sway=-10))),
        (0.5, g({'Hips': (2, 0, 10), 'Spine2': (4, 0, 14), 'Arm_L': (-42, 6, 0), 'ForeArm_L': (84, 0, 0), 'UpLeg_L': (-6, 0, 0)}, tail(sway=-10))),
        (1, GUARD)], sheet=[0.4]),
    dict(name='strike_heavy', dur=0.9, keys=[
        (0, GUARD),
        (0.35, g({'root': (0, 0.02, -0.03), 'Hips': (0, 0, -18), 'Spine1': (0, 0, -10), 'Spine2': (-4, 0, -16), 'Head': (0, 0, 22),
                  'Arm_R': (46, 26, 0), 'ForeArm_R': (10, 0, 0), 'Arm_L': (-10, -10, 0)}, wings(spread=34, mid=18, sweep=-10), tail(sway=28, lift=-10))),
        (0.5, g({'root': (0, -0.05, -0.04), 'Hips': (8, 0, 46), 'Spine1': (4, 0, 12), 'Spine2': (8, 0, 22), 'Head': (0, 0, -40),
                 'Arm_R': (-66, -6, 0), 'ForeArm_R': (112, 0, 0), 'Arm_L': (30, -16, 0), 'ForeArm_L': (-20, 0, 0),
                 'UpLeg_R': (14, 0, 0), 'Leg_R': (-14, 0, 0)}, wings(spread=46, mid=26, sweep=12), tail(sway=-34, lift=-14))),
        (0.68, g({'root': (0, -0.05, -0.04), 'Hips': (8, 0, 44), 'Spine1': (4, 0, 12), 'Spine2': (8, 0, 22), 'Head': (0, 0, -40),
                  'Arm_R': (-62, -6, 0), 'ForeArm_R': (112, 0, 0), 'Arm_L': (30, -16, 0), 'ForeArm_L': (-20, 0, 0),
                  'UpLeg_R': (14, 0, 0), 'Leg_R': (-14, 0, 0)}, wings(spread=42, mid=24, sweep=12), tail(sway=-30, lift=-14))),
        (1, GUARD)], vib=1.0, sheet=[0.35, 0.55]),
    dict(name='kick', dur=0.7, keys=[
        (0, GUARD),
        (0.28, g({'root': (0, 0, 0.02), 'Hips': (-10, 0, 26), 'Spine2': (8, 0, -10), 'Head': (4, 0, -24),
                  'UpLeg_R': (-84, 0, 0), 'Leg_R': (70, 0, 0), 'UpLeg_L': (22, 0, 0), 'Leg_L': (-26, 0, 0), 'Foot_L': (10, 0, 0)}, wings(spread=20, mid=8), tail(sway=20))),
        (0.45, g({'root': (0, 0, 0.02), 'Hips': (-18, 0, 30), 'Spine2': (12, 0, -10), 'Head': (6, 0, -26),
                  'UpLeg_R': (-104, 0, 0), 'Leg_R': (-26, 0, 0), 'Foot_R': (30, 0, 0), 'UpLeg_L': (26, 0, 0), 'Leg_L': (-28, 0, 0), 'Foot_L': (10, 0, 0)},
                 wings(spread=30, mid=14), tail(sway=-24, lift=-10))),
        (0.6, g({'root': (0, 0, 0.02), 'Hips': (-18, 0, 30), 'Spine2': (12, 0, -10), 'Head': (6, 0, -26),
                 'UpLeg_R': (-100, 0, 0), 'Leg_R': (-26, 0, 0), 'Foot_R': (30, 0, 0), 'UpLeg_L': (26, 0, 0), 'Leg_L': (-28, 0, 0), 'Foot_L': (10, 0, 0)},
                wings(spread=30, mid=14), tail(sway=-24, lift=-10))),
        (1, GUARD)], sheet=[0.5]),
    dict(name='block', dur=0.6, keys=[
        (0, GUARD),
        (0.35, g({'root': (0, 0.01, -0.03), 'Hips': (4, 0, 8), 'Spine2': (10, 0, 6), 'Head': (10, 0, -10),
                  'Arm_L': (-20, 26, 0), 'ForeArm_L': (-36, 0, 0), 'Arm_R': (-44, -30, 0), 'ForeArm_R': (-16, 0, 0)}, wings(spread=4, sweep=38, mid=-6), tail(lift=6), OPEN)),
        (1, g({'root': (0, 0.01, -0.03), 'Hips': (4, 0, 8), 'Spine2': (10, 0, 6), 'Head': (10, 0, -10),
               'Arm_L': (-20, 26, 0), 'ForeArm_L': (-36, 0, 0), 'Arm_R': (-44, -30, 0), 'ForeArm_R': (-16, 0, 0)}, wings(spread=4, sweep=38, mid=-6), tail(lift=6), OPEN))],
        sheet=[0.8]),
    dict(name='hit_react', dur=0.5, keys=[
        (0, GUARD),
        (0.25, g({'root': (0, 0.06, -0.01), 'Hips': (-14, 0, 6), 'Spine1': (-12, 0, 0), 'Spine2': (-14, 0, 8), 'Head': (-22, 0, -18),
                  'Arm_L': (30, -30, 0), 'ForeArm_L': (40, 0, 0), 'Arm_R': (10, 34, 0), 'ForeArm_R': (60, 0, 0)}, wings(spread=24, sweep=-14), tail(lift=14), LOOSE)),
        (0.55, g({'root': (0, 0.05, -0.03), 'Hips': (-6, 0, 4), 'Spine2': (-6, 0, 4), 'Head': (-8, 0, -8)}, wings(spread=14), tail(lift=6))),
        (1, GUARD)], vib=0.6, sheet=[0.25]),
    dict(name='knockdown', dur=1.0, keys=[
        (0, GUARD),
        (0.2, g({'root': (0, 0.08, 0.03), 'Hips': (-34, 0, 20), 'Spine2': (-16, 0, 0), 'Head': (-20, 0, -12), 'Arm_L': (20, -50, 0), 'Arm_R': (20, 50, 0),
                 'UpLeg_L': (-20, 0, 0), 'UpLeg_R': (-30, 0, 0)}, wings(spread=40, mid=20), tail(lift=20), OPEN)),
        (0.5, pose(FLAT, {'root': (0, 0, 0.05), 'UpLeg_L': (-30, 0, 0), 'UpLeg_R': (-24, 0, 0), 'Leg_L': (30, 0, 0)}, wings(spread=50, mid=24), tail(curl=14))),
        (0.62, pose(FLAT, wings(spread=56, mid=28), tail(curl=18, sway=20))),
        (1, pose(FLAT, wings(spread=56, mid=28), tail(curl=18, sway=20)))], sheet=[0.2, 0.9]),
    dict(name='getup', dur=1.0, keys=[
        (0, pose(FLAT, wings(spread=56, mid=28), tail(curl=18, sway=20))),
        (0.35, pose({'root': (0, 0.06, -(0.53 * ht - 0.2)), 'Hips': (-40, 0, 0), 'Spine2': (30, 0, 0), 'Head': (10, 0, 0), 'Arm_L': (40, -20, 0), 'Arm_R': (40, 20, 0),
                     'UpLeg_L': (-70, 0, 0), 'Leg_L': (100, 0, 0), 'UpLeg_R': (-60, 0, 0), 'Leg_R': (96, 0, 0)}, wings(spread=36, mid=14), tail(curl=10))),
        (0.7, CROUCH), (1, GUARD)], sheet=[0.35, 0.7]),
    dict(name='special_attack', dur=1.4, keys=[
        (0, GUARD),
        (0.25, pose(CROUCH, {'Hips': (0, 0, 20), 'Spine2': (-6, 0, 0), 'Arm_L': (60, -16, 0), 'ForeArm_L': (10, 0, 0), 'Arm_R': (48, 16, 0), 'ForeArm_R': (16, 0, 0), 'Head': (6, 0, -12)},
                    wings(spread=40, mid=22, lift=-6), tail(lift=-18, sway=14), OPEN)),
        (0.55, pose(CROUCH, {'Hips': (0, 0, 20), 'Spine2': (-8, 0, 0), 'Arm_L': (64, -16, 0), 'ForeArm_L': (10, 0, 0), 'Arm_R': (52, 16, 0), 'ForeArm_R': (16, 0, 0), 'Head': (6, 0, -12)},
                    wings(spread=52, mid=30, lift=-8), tail(lift=-22, sway=-14), OPEN)),
        (0.68, g({'root': (0, -0.07, -0.03), 'Hips': (14, 0, 20), 'Spine1': (6, 0, 0), 'Spine2': (10, 0, 6), 'Head': (-14, 0, -12),
                  'Arm_L': (-34, 22, 0), 'ForeArm_L': (80, 0, 0), 'Arm_R': (-62, -22, 0), 'ForeArm_R': (108, 0, 0), 'UpLeg_R': (16, 0, 0), 'Leg_R': (-16, 0, 0)},
                 wings(spread=58, mid=34, sweep=14), tail(lift=-26))),
        (0.88, g({'root': (0, -0.07, -0.03), 'Hips': (14, 0, 20), 'Spine1': (6, 0, 0), 'Spine2': (10, 0, 6), 'Head': (-14, 0, -12),
                  'Arm_L': (-34, 22, 0), 'ForeArm_L': (80, 0, 0), 'Arm_R': (-62, -22, 0), 'ForeArm_R': (108, 0, 0), 'UpLeg_R': (16, 0, 0), 'Leg_R': (-16, 0, 0)},
                 wings(spread=54, mid=32, sweep=14), tail(lift=-26))),
        (1, GUARD)], vib=1.0, sheet=[0.5, 0.75]),
    dict(name='victory', dur=2.0, loop=True, keys=[
        (t, pose(STAND, {'Spine2': (-6, 0, 0), 'Head': (-8, 0, 0), 'Arm_R': (-150, 16, 0), 'ForeArm_R': (-30, 0, 0), 'Arm_L': (10, -14, 0), 'ForeArm_L': (-30, 0, 0), 'Fist_R': (1, 0, 0), 'Fist_L': (0.3, 0, 0)},
                 wings(spread=44, mid=26), tail(lift=-10))) for t in (0, 1)], sway=1.0, sheet=[0.5]),
    dict(name='hands_open_close', dur=1.6, loop=True, keys=[
        (t, pose(STAND, {'Arm_L': (-38, 0, 0), 'ForeArm_L': (-46, 0, 0), 'Arm_R': (-38, 0, 0), 'ForeArm_R': (-46, 0, 0), 'Fist_L': (f, 0, 0), 'Fist_R': (f, 0, 0)}))
        for t, f in ((0, -0.3), (0.5, 1), (1, -0.3))], sway=0, sheet=[0.0, 0.5]),
]

def ease(u): return 0.5 - 0.5 * math.cos(math.pi * u)
def snap(u): return min(1.0, u / 0.45)                 # reach the target early, then lock
def sample(clip, u):
    keys = clip['keys']
    for (t0, p0), (t1, p1) in zip(keys, keys[1:]):
        if u <= t1 or t1 == keys[-1][0]:
            f = 0 if t1 == t0 else min(1, max(0, (u - t0) / (t1 - t0)))
            f = snap(f) if ROBOT else (f if clip.get('loop') and len(keys) > 3 else ease(f))
            out = {}
            for k in set(p0) | set(p1):
                a, b = p0.get(k, (0, 0, 0)), p1.get(k, (0, 0, 0))
                out[k] = tuple(a[i] + (b[i] - a[i]) * f for i in range(3))
            break
    ph = 2 * math.pi * u * max(1, round(clip['dur'] / 2.0))
    if ROBOT:
        v = clip.get('vib', 0)
        if v:                                         # mechanical vibration, no organic sway
            j = math.sin(u * clip['dur'] * FPS * 2.4) * 0.9 * v
            out = pose(out, {'Spine2': (j * 0.5, 0, 0), 'Wing_L_Root': (0, j, 0), 'Wing_R_Root': (0, -j, 0)})
    else:
        s = clip.get('sway', 0.25)
        out = pose(out, {'Spine1': (1.2 * s * math.sin(ph), 0, 0), 'Spine2': (1.6 * s * math.sin(ph), 0, 0), 'root': (0, 0, 0.004 * s * math.sin(ph))},
                   wings(spread=4 * s * math.sin(ph - 0.6), mid=3 * s * math.sin(ph - 1.2)),
                   {f'Tail_{i+1:02d}': (0, 0, 9 * s * math.sin(ph - 0.7 * i)) for i in range(4)})
    return out

def apply(p):
    for pb in rig.pose.bones:
        rx, ry, rz = p.get(pb.name, (0, 0, 0))
        q = Euler((math.radians(rx), math.radians(ry), math.radians(rz)), 'XYZ').to_quaternion()
        r = REST[pb.name]
        if pb.name in FIST:
            side, axis, deg = FIST[pb.name]
            q = Quaternion(axis, math.radians(deg * max(-0.3, min(1.0, p.get('Fist_' + side, (0, 0, 0))[0]))))
        pb.rotation_quaternion = r.inverted() @ q @ r
        if pb.name == 'Hips':
            pb.location = r.inverted() @ (Vector(p.get('root', (0, 0, 0))) * H)

for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
rig.animation_data_create(); ad = rig.animation_data

# ----------------------------------------------------------------------------- debug renders
def setup_render():
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'
    scene.render.resolution_x = scene.render.resolution_y = 520
    scene.world = bpy.data.worlds.new('w')
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 1.5 * H
    return cam
def aim(cam, az, el=8):
    a, e = math.radians(az), math.radians(el); d = 6 * H
    cam.location = (d * math.sin(a) * math.cos(e), -d * math.cos(a) * math.cos(e), 0.5 * H + d * math.sin(e))
    cam.rotation_euler = (math.pi / 2 - e, 0, a)
def shot(name):
    scene.render.filepath = os.path.join(DEBUG, f'{CID}__{name}.png'); bpy.ops.render.render(write_still=True)

if DEBUG:
    os.makedirs(DEBUG, exist_ok=True)
    cam = setup_render()
    rng = np.random.default_rng(7); pal = rng.uniform(0.15, 1, (NB, 3))
    col = np.concatenate([Wv @ pal, np.ones((N, 1))], axis=1)
    ca = me.color_attributes.new('weights', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', col.ravel())
    me.color_attributes.active_color = ca
    scene.display.shading.color_type = 'VERTEX'
    for az, nm in ((0, 'w_front'), (180, 'w_back'), (90, 'w_side')): aim(cam, az, 0); shot(nm)
    scene.display.shading.color_type = 'TEXTURE'
    me.color_attributes.remove(ca)

if DEBUG and 'L' in HANDS:                         # close-ups of the left hand: open, half, fist
    h = HANDS['L']; cam.data.ortho_scale = 0.34 * H
    tgt = Vector((h['wrist'] + h['a'] * 0.5 * h['L']) * H)
    for amt in (0, 0.5, 1):
        apply({'Fist_L': (amt, 0, 0)})
        for az, nm in ((40, 'front'), (150, 'back')):
            a_, e_ = math.radians(az), math.radians(5); d_ = 6 * H
            cam.location = tgt + Vector((d_ * math.sin(a_) * math.cos(e_), -d_ * math.cos(a_) * math.cos(e_), d_ * math.sin(e_)))
            cam.rotation_euler = (math.pi / 2 - e_, 0, a_); shot('hand_%s_%d' % (nm, round(amt * 100)))
    cam.data.ortho_scale = 1.5 * H
    for pb in rig.pose.bones: pb.rotation_quaternion = Quaternion()

for clip in CLIPS:
    act = bpy.data.actions.new(clip['name']); ad.action = act
    frames = max(2, round(clip['dur'] * FPS))
    for f in range(frames + 1):
        apply(sample(clip, f / frames))
        for pb in rig.pose.bones:
            pb.keyframe_insert('rotation_quaternion', frame=f + 1)
            if pb.name == 'Hips': pb.keyframe_insert('location', frame=f + 1)
    if DEBUG:
        for i, u in enumerate(clip.get('sheet', [])):
            scene.frame_set(1 + round(u * frames)); aim(cam, 35); shot(f"p_{clip['name']}_{i}")
    tr = ad.nla_tracks.new(); tr.name = clip['name']
    tr.strips.new(clip['name'], 1, act); tr.mute = True
    ad.action = None
    for pb in rig.pose.bones: pb.rotation_quaternion = Quaternion(); pb.location = (0, 0, 0)
scene.frame_set(1)
log('clips', [c['name'] for c in CLIPS])

# ----------------------------------------------------------------------------- export
os.makedirs(os.path.dirname(os.path.abspath(DST)), exist_ok=True)
opts = dict(filepath=os.path.abspath(DST), export_format='GLB', export_animations=True, export_animation_mode='NLA_TRACKS',
            export_skins=True, export_yup=True, export_image_format='WEBP', export_force_sampling=True,
            export_anim_slide_to_zero=True, export_optimize_animation_size=True, export_def_bones=False,
            export_all_influences=False, export_morph=False, export_cameras=False, export_lights=False)
valid = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
for o in list(scene.objects):
    if o.type == 'CAMERA': bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(**{k: v for k, v in opts.items() if k in valid})
log('wrote', DST, round(os.path.getsize(DST) / 1e6, 2), 'MB')
