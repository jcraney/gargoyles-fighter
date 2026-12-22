"""Give a model a Mixamo-style skeleton from points placed by hand in the rig studio (the ?studio page).

  blender -b --python scripts/rig_from_points.py -- --in <model.glb> --points <points.json> --out <rig.blend>

points.json holds {"points": {name: [x, y, z]}} in the model's own glTF coordinates (y up, z forward, its left is +x).
Needed:   chin groin, and for L and R: shoulder elbow wrist knee ankle
Optional: finger_L/R and thumb_L/R (tips); wing_root/top/tip_L/R; tail_base tail_mid tail_tip
Bones use Mixamo's names plus Wing_{L,R}_{Root,Mid,Tip} and Tail_01..04.
"""
import bpy, bmesh, sys, os, json, math, heapq
import numpy as np
from collections import defaultdict
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
argv = sys.argv[sys.argv.index('--')+1:]
def arg(n, d=None): return argv[argv.index(n)+1] if n in argv else d
def log(*a): print('[rig]', *a, flush=True)
def die(m): log('STOPPED:', m); sys.exit(1)
G = {k: np.array([v[0], -v[2], v[1]], float) for k, v in json.load(open(arg('--points')))['points'].items() if v}
need = ['chin', 'groin'] + [f'{n}_{s}' for n in ('shoulder', 'elbow', 'wrist', 'knee', 'ankle') for s in 'LR']
if any(n not in G for n in need): die('missing points: ' + ', '.join(n for n in need if n not in G))

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(arg('--in')))
sc = bpy.context.scene; ms = [o for o in sc.objects if o.type == 'MESH']
if not ms: die('no mesh in the file')
if any(o.type == 'ARMATURE' for o in sc.objects): die('this file already has a skeleton; start from the plain model')
for o in ms:
    w = o.matrix_world.copy(); o.data = o.data.copy(); o.parent = None; o.data.transform(w); o.matrix_world = Matrix.Identity(4)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1: bpy.ops.object.join()
body = bpy.context.view_layer.objects.active; body.name = 'Body'
for o in list(sc.objects):
    if o is not body: bpy.data.objects.remove(o)
P = np.empty(len(body.data.vertices)*3); body.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); floor = P[:, 2].min()
H = (G['chin'][2]-floor)/.86                                         # body height without horns or raised wings
_, wid = np.unique(np.round(P/(H*2e-5)).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel()
Q = np.zeros((wid.max()+1, 3)); Q[wid] = P; NW = len(Q)
ed = np.empty(len(body.data.edges)*2, np.int64); body.data.edges.foreach_get('vertices', ed); ed = wid[ed.reshape(-1, 2)]; ed = ed[ed[:, 0] != ed[:, 1]]
adj = defaultdict(set)
for i, j in ed: adj[int(i)].add(int(j)); adj[int(j)].add(int(i))
log('points', len(P), 'height', round(H, 3))

# ------------------------------------------------------------------ skeleton
V = lambda a: Vector([float(x) for x in a]); lerp = lambda a, b, t: a+(b-a)*t
SIDES = (('Left', 'L', 1), ('Right', 'R', -1)); B = []               # (bone, parent, head, tail)
cx = (G['shoulder_L'][0]+G['shoulder_R'][0])/2; mid = lambda y, z: np.array([cx, y, z])
def trunk_y(z):
    m = (np.abs(Q[:, 2]-z) < .015*H) & (np.abs(Q[:, 0]-cx) < .04*H); return np.percentile(Q[m][:, 1], 3) if m.sum() > 5 else G['groin'][1]-.07*H
sy = (G['shoulder_L'][1]+G['shoulder_R'][1])/2; shz = (G['shoulder_L'][2]+G['shoulder_R'][2])/2; gy = G['groin'][1]
hips = mid(gy, G['groin'][2]+.045*H); neck = mid(lerp(sy, G['chin'][1], .3), shz+.25*(G['chin'][2]-shz)+.01*H); head = mid(lerp(sy, G['chin'][1], .55), G['chin'][2]+.015*H)
sp = [lerp(hips, neck, t) for t in (.17, .38, .62)]
for p in sp: p[1] = max(p[1], trunk_y(p[2])+.05*H)
chain = [hips, *sp, neck, head, head+np.array([0, 0, .125*H])]; names = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head']
B += [(n, names[i-1] if i else None, chain[i], chain[i+1]) for i, n in enumerate(names)]
for S, s, sg in SIDES:
    sh, el, wr, kn, an = (G[f'{n}_{s}'] for n in ('shoulder', 'elbow', 'wrist', 'knee', 'ankle'))
    tip = G.get(f'finger_{s}'); d = (wr-el)/np.linalg.norm(wr-el); end = tip if tip is not None else wr+d*.09*H; kk = lerp(wr, end, .48)
    B += [(S+'Shoulder', 'Spine2', np.array([lerp(cx, sh[0], .22), sh[1], shz+.012*H]), sh), (S+'Arm', S+'Shoulder', sh, el), (S+'ForeArm', S+'Arm', el, wr), (S+'Hand', S+'ForeArm', wr, kk)]
    if tip is not None:                                              # all fingers curl together, on Mixamo's middle-finger bones
        c = [kk, lerp(kk, tip, .4), lerp(kk, tip, .72), tip]; B += [(f'{S}HandMiddle{i+1}', S+'Hand' if i == 0 else f'{S}HandMiddle{i}', c[i], c[i+1]) for i in range(3)]
    if f'thumb_{s}' in G:
        t0 = lerp(wr, end, .12); t1 = G[f'thumb_{s}']; c = [lerp(t0, t1, x) for x in (.25, .55, .8, 1)]; B += [(f'{S}HandThumb{i+1}', S+'Hand' if i == 0 else f'{S}HandThumb{i}', c[i], c[i+1]) for i in range(3)]
    hx = cx+sg*min(abs(kn[0]-cx)*.85+.005*H, .085*H); hip = np.array([hx, gy, G['groin'][2]+.03*H])
    m = (Q[:, 2] < an[2]) & (np.abs(Q[:, 0]-an[0]) < .07*H) & (Q[:, 1] < an[1]+.03*H); toe = Q[m][:, 1].min() if m.sum() > 5 else an[1]-.12*H
    fx = np.median(Q[m & (Q[:, 1] < lerp(an[1], toe, .6))][:, 0]) if m.sum() > 5 else an[0]
    ball, te = np.array([lerp(an[0], fx, .6), lerp(an[1], toe, .62), floor+.022*H]), np.array([fx, toe+.005*H, floor+.015*H])
    B += [(S+'UpLeg', 'Hips', hip, kn), (S+'Leg', S+'UpLeg', kn, an), (S+'Foot', S+'Leg', an, ball), (S+'ToeBase', S+'Foot', ball, te)]
BODY = [b[0] for b in B]; LINES = {}
for S, s, sg in SIDES:
    if all(f'wing_{n}_{s}' in G for n in ('root', 'top', 'tip')):
        r, t, e = (G[f'wing_{n}_{s}'] for n in ('root', 'top', 'tip')); pts = [r, t, lerp(t, e, .5), e]; nm = [f'Wing_{s}_{x}' for x in ('Root', 'Mid', 'Tip')]
        B += [(nm[i], 'Spine2' if i == 0 else nm[i-1], pts[i], pts[i+1]) for i in range(3)]; LINES['wing'+s] = (nm, pts)
if all(n in G for n in ('tail_base', 'tail_mid', 'tail_tip')):
    a, b, c = G['tail_base'], G['tail_mid'], G['tail_tip']; ctl = 2*b-(a+c)/2; pts = [(1-t)**2*a+2*t*(1-t)*ctl+t*t*c for t in (0, .25, .5, .75, 1)]
    for i in (1, 2, 3):                                              # three dots cannot follow every curve: move the joints between them to the middle of the tail
        ax = pts[i+1]-pts[i-1]; ax /= np.linalg.norm(ax); m = (np.abs((Q-pts[i])@ax) < .012*H) & (np.linalg.norm(Q-pts[i], axis=1) < .12*H); left = set(np.nonzero(m)[0].tolist()); rings = []
        while left:
            todo = [left.pop()]; one = list(todo)
            while todo:
                for j in adj[todo.pop()]:
                    if j in left: left.remove(j); todo.append(j); one.append(j)
            rings.append(Q[one])
        rings = [x for x in rings if len(x) > 7 and np.linalg.norm(x-x.mean(0), axis=1).max() < .07*H]
        if rings: x = min(rings, key=lambda x: np.linalg.norm(x-pts[i], axis=1).min()); pts[i] = (x.min(0)+x.max(0))/2
    nm = [f'Tail_{i:02d}' for i in range(1, 5)]
    B += [(nm[i], 'Hips' if i == 0 else nm[i-1], pts[i], pts[i+1]) for i in range(4)]; LINES['tail'] = (nm, pts)
NAMES = [b[0] for b in B]; ix = {n: i for i, n in enumerate(NAMES)}; HD = {b[0]: b[2] for b in B}; TL = {b[0]: b[3] for b in B}
arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm); sc.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, p, h, t in B:
    b = arm.edit_bones.new(n); b.head = V(h); b.tail = V(t)
    if (b.tail-b.head).length < .004*H: b.tail = b.head+Vector((0, 0, .01*H))
    if p: b.parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

# ------------------------------------------------------------------ which part of the surface belongs to body, wings, tail
def seg(p, a, b):
    ab = b-a; t = np.clip((p-a)@ab/max(ab@ab, 1e-12), 0, 1); return np.linalg.norm(p-(a+t[:, None]*ab), axis=1)
RAD = {'Hips': .11, 'Spine': .10, 'Spine1': .10, 'Spine2': .11, 'Neck': .06, 'Head': .09, 'Shoulder': .06, 'Arm': .055, 'ForeArm': .045, 'Hand': .05, 'UpLeg': .085, 'Leg': .06, 'Foot': .06, 'ToeBase': .06}
def radius(n): k = n.replace('Left', '').replace('Right', ''); return RAD.get(k, .03)*H
DB = np.stack([seg(Q, HD[n], TL[n])/radius(n) for n in BODY], 1)
# Being close to a bone is not enough: a wing behind the arm, or shorts beside a hand, are close too. Skin belongs to a bone that is INSIDE it:
# the straight line from just under the skin to the bone never comes out into the open air.
from mathutils.bvhtree import BVHTree
LIMB = ['torso', 'armL', 'armR', 'legL', 'legR', *LINES]; li = {n: i for i, n in enumerate(LIMB)}
def limb(n):
    s = 'L' if n.startswith('Left') else 'R'; k = n.replace('Left', '').replace('Right', '')
    return li['arm'+s] if k.startswith(('Arm', 'ForeArm', 'Hand')) else li['leg'+s] if k in ('UpLeg', 'Leg', 'Foot', 'ToeBase') else 0
FACES = []
for pl in body.data.polygons:
    c = [int(wid[i]) for i in pl.vertices]
    if len(set(c)) == len(c): FACES.append(c)
NRM = np.zeros((NW, 3)); AREA = np.zeros(NW)
for c in FACES: n = np.cross(Q[c[1]]-Q[c[0]], Q[c[2]]-Q[c[0]]); NRM[c] += n; AREA[c] += np.linalg.norm(n)
thin = np.linalg.norm(NRM, axis=1) < .35*AREA                        # front and back share the point: a membrane without thickness holds no bone
NRM /= np.maximum(np.linalg.norm(NRM, axis=1, keepdims=True), 1e-12); bvh = BVHTree.FromPolygons([tuple(q) for q in Q], FACES)
def stays_in(o, to):
    d = to-o; dl = float(np.linalg.norm(d)); u = V(d/max(dl, 1e-12)); at = V(o); deep = 1
    for _ in range(12):
        hit, n, _, far = bvh.ray_cast(at, u, dl)
        if hit is None: return True
        deep += -1 if n.dot(u) > 0 else 1                            # out of one solid, or into another one (a wing root buried in the shoulder)
        if deep <= 0: return False
        at = hit+u*2e-5*H; dl -= far+2e-5*H
        if dl <= 0: return True
    return True
CAND = [(n, HD[n], TL[n], radius(n), limb(n)) for n in BODY]
if 'tail' in LINES: CAND += [(n, HD[n], TL[n], .045*H, li['tail']) for n in LINES['tail'][0]]
CD = np.stack([seg(Q, h, e)/r for _, h, e, r, _ in CAND], 1); CO = np.argsort(CD, 1)[:, :4]; label = np.full(NW, -1)
for i in np.nonzero(~thin)[0]:
    for j in CO[i]:
        if CD[i, j] > 1.5: break
        _, h, e, _, l = CAND[j]; q = Q[i]; ab = e-h; to = h+ab*np.clip((q-h)@ab/max(ab@ab, 1e-12), 0, 1); d = to-q; dl = np.linalg.norm(d)
        if d @ NRM[i] > -.25*dl: continue                            # the bone is in front of this skin, not behind it
        if stays_in(q-NRM[i]*2e-5*H, to): label[i] = l; break
if LINES:
    inside = label >= 0
    for k, (nm, pts) in LINES.items():
        if k == 'tail': continue
        d = np.min([seg(Q, lerp(pts[0], pts[1], .2) if i == 0 else pts[i], pts[i+1]) for i in range(len(pts)-1)], axis=0); m = (d < .035*H) & (DB.min(1) > .7)
        sg = 1 if k[-1] == 'L' else -1; lo, hi = min(p[2] for p in pts), max(p[2] for p in pts); back = max(HD['Spine2'][1], pts[0][1]-.03*H)
        m |= (Q[:, 1] > back+.05*H) & ((Q[:, 0]-cx)*sg > .05*H) & (Q[:, 2] > lo) & (Q[:, 2] < hi+.05*H) & ((np.abs(Q[:, 0]-cx) > .11*H) | (Q[:, 2] < G['chin'][2]-.05*H))   # membrane hanging behind the back
        if 'tail' in LINES: td = np.min([seg(Q, LINES['tail'][1][i], LINES['tail'][1][i+1]) for i in range(4)], axis=0); m &= (td > .04*H) | (d < .4*td)
        label[m & ~inside] = li[k]
# loose pieces (clothes, chains, a wing that is its own piece) go as one: most of a piece has to agree before a limb may hold any of it
isle = np.full(NW, -1); parts = 0
for i in range(NW):
    if isle[i] >= 0: continue
    todo = [i]; isle[i] = parts
    while todo:
        for j in adj[todo.pop()]:
            if isle[j] < 0: isle[j] = parts; todo.append(j)
    parts += 1
size = np.bincount(isle); seeded = np.bincount(isle[label >= 0], minlength=parts); firm = (seeded > .25*size) & (size > .01*NW)
ids = np.nonzero(firm)[0]
for k in ids:
    m = isle == k; c = np.bincount(label[m & (label >= 0)], minlength=len(LIMB)); label[m & np.isin(label, np.nonzero(c < .03*c.sum())[0])] = -1
def spread(src):
    """Carry labels over the surface to skin that has none."""
    lab = src.copy(); dist = np.where(lab >= 0, 0., np.inf); h = [(0., int(i)) for i in np.nonzero(lab >= 0)[0]]; heapq.heapify(h)
    while h:
        a, i = heapq.heappop(h)
        if a > dist[i]: continue
        for j in adj[i]:
            c = a+float(np.linalg.norm(Q[i]-Q[j]))
            if c < dist[j]-1e-12: dist[j] = c; lab[j] = lab[i]; heapq.heappush(h, (c, j))
    return lab
def tidy(lab):
    """A limb is one patch of skin: drop stray scraps of a label far from its main patch."""
    seen = np.zeros(NW, bool); patch = defaultdict(list)
    for i in range(NW):
        if seen[i] or lab[i] < 0: continue
        todo = [i]; seen[i] = True; one = [i]
        while todo:
            for j in adj[todo.pop()]:
                if not seen[j] and lab[j] == lab[i]: seen[j] = True; todo.append(j); one.append(j)
        patch[int(lab[i])].append(one)
    for l, ps in patch.items():
        big = max(map(len, ps))
        for one in ps:
            if len(one) < .12*big: lab[one] = -1
    return lab
label[~firm[isle]] = -1; label = spread(tidy(spread(label)))
def tree(ids):
    kd = KDTree(len(ids)); [kd.insert(Q[i], int(i)) for i in ids]; kd.balance(); return kd
if (label < 0).all(): die('no skin found around the points; are they on this model?')
if (label < 0).any():
    kd = tree(np.nonzero(label >= 0)[0]); new = label.copy()
    for k in np.unique(isle[label < 0]):
        m = np.nonzero(isle == k)[0]; got = np.array([label[kd.find(Q[i])[1]] for i in m]); c = np.bincount(got, minlength=len(LIMB)); ok = np.nonzero(c >= .2*c.sum())[0]
        if len(ok) < np.count_nonzero(c): kk = tree(np.nonzero(np.isin(label, ok))[0]); got = np.array([label[kk.find(Q[i])[1]] for i in m])
        new[m] = got
    label = new
PN = ['body', *LINES]; part = np.where(label < 5, 0, label-4); is_body = part == 0
log('surface split:', ', '.join(f'{n} {int((label == i).sum())}' for i, n in enumerate(LIMB)))

# ------------------------------------------------------------------ weights: heat for the body, along the bones for wings and tail
def heat(verts, faces):
    """Blender's heat weights for the body bones, solved at a sane size. Returns points (in body heights) and weights."""
    me = bpy.data.meshes.new('w'); bm = bmesh.new(); vs = [bm.verts.new(q/H) for q in verts]
    for c in faces:
        try: bm.faces.new([vs[i] for i in c])
        except ValueError: pass
    bm.to_mesh(me); bm.free(); wo = bpy.data.objects.new('w', me); sc.collection.objects.link(wo)
    bpy.ops.object.select_all(action='DESELECT'); wo.select_set(True); bpy.context.view_layer.objects.active = wo
    md = wo.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .0065; md.adaptivity = 0; bpy.ops.object.modifier_apply(modifier='r')
    bm = bmesh.new(); bm.from_mesh(wo.data); left = set(bm.verts); isles = []            # one loose scrap is enough to make the solver give up
    while left:
        todo = [left.pop()]; one = list(todo)
        while todo:
            for e in todo.pop().link_edges:
                for v in e.verts:
                    if v in left: left.remove(v); todo.append(v); one.append(v)
        isles.append(one)
    big = max(map(len, isles), default=0)
    for one in isles:
        if len(one) < big: [bm.verts.remove(v) for v in one]
    bm.to_mesh(wo.data); bm.free(); C = np.array([v.co for v in wo.data.vertices]).reshape(-1, 3); SW = np.zeros((len(C), len(NAMES)))
    if len(C):
        for b in arm.bones: b.use_deform = b.name in BODY
        wo.scale = (10, 10, 10); rig.scale = (10/H,)*3; bpy.context.view_layer.update(); rig.select_set(True); bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO'); gi = [ix.get(g.name, -1) for g in wo.vertex_groups]
        for v in wo.data.vertices:
            for g in v.groups:
                if gi[g.group] >= 0: SW[v.index, gi[g.group]] = g.weight
        for b in arm.bones: b.use_deform = True
        rig.scale = (1, 1, 1); bpy.context.view_layer.update()
    bpy.data.objects.remove(wo); return C, SW
C, SW = heat(Q, FACES)                                               # on a solid copy: clothes and the leg inside them become one body
good = np.nonzero(SW.sum(1) > .05)[0]; W = np.zeros((NW, len(NAMES))); near = DB.argmin(1)
MAY = {0: ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'Shoulder', 'Arm', 'UpLeg')}   # which bones may move which limb
for s, S in (('L', 'Left'), ('R', 'Right')):
    MAY[li['arm'+s]] = ('Spine2', S+'Shoulder', S+'Arm', S+'ForeArm', S+'Hand'); MAY[li['leg'+s]] = ('Hips', 'Spine', S+'UpLeg', S+'Leg', S+'Foot', S+'ToeBase')
may = np.zeros((len(LIMB), len(NAMES)), bool)
for l, ns in MAY.items():
    for n in NAMES: may[l, ix[n]] = n in ns or (l == 0 and n.replace('Left', '').replace('Right', '') in ns) or (l in (1, 2) and n.startswith(ns[-1]))
if len(good) > .5*max(len(C), 1):
    kd = KDTree(len(good)); [kd.insert(C[i], int(i)) for i in good]; kd.balance()
    for i in np.nonzero(is_body)[0]:
        near4 = kd.find_n(Q[i]/H, 4)
        if near4[0][2] < .03: W[i] = sum(SW[j]/(d+1e-4) for _, j, d in near4); W[i] /= max(W[i].sum(), 1e-9)
W[~may[label]] = 0; ok = is_body & (W.sum(1) > .35); share = ok.sum()/max(is_body.sum(), 1); log('smooth weights reached %d%% of the body' % round(share*100))
W[ok] /= W[ok].sum(1, keepdims=True); miss = is_body & ~ok
if share > .5 and miss.any():                                        # what is left copies the nearest skin of the same limb
    for l in range(5):
        src, m = np.nonzero(ok & (label == l))[0], np.nonzero(miss & (label == l))[0]
        if not len(m): continue
        if len(src): kk = tree(src); W[m] = W[[kk.find(Q[i])[1] for i in m]]
        else: W[m] = 0; D = np.where(may[l][[ix[n] for n in BODY]], DB[m], 9e9); W[m, D.argmin(1)] = 1
elif miss.any(): log('WARNING: using the simpler nearest-bone method for the rest; check the shoulders and hips'); W[miss] = 0; D = np.where(may[label[miss]][:, [ix[n] for n in BODY]], DB[miss], 9e9); W[np.nonzero(miss)[0], D.argmin(1)] = 1
for S, s, sg in SIDES:                                               # nothing on one side follows the other side's limbs
    other = [ix[n] for n in BODY if n.startswith('Right' if sg > 0 else 'Left')]; m = np.nonzero((Q[:, 0]-cx)*sg > .012*H)[0]; W[np.ix_(m, other)] = 0
empty = is_body & (W.sum(1) < 1e-6); W[np.nonzero(empty)[0], near[empty]] = 1
for k, (nm, pts) in LINES.items():
    m = np.nonzero(part == PN.index(k))[0]; D = np.stack([seg(Q[m], pts[i], pts[i+1]) for i in range(len(nm))], 1); W[m] = 0
    w = np.exp(-((D-D.min(1, keepdims=True))/((.09 if k != 'tail' else .03)*H))**2); W[np.ix_(m, [ix[n] for n in nm])] = w/w.sum(1, keepdims=True)
    if k != 'tail':                                                  # the wing grows out of the back: beside its root it still goes with the chest, further out more and more with the wing
        t = np.clip((np.linalg.norm(Q[m]-pts[0], axis=1)/H-.03)/.13, 0, 1); t = t*t*(3-2*t); W[m] *= t[:, None]; W[m, ix['Spine2']] += 1-t
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); la, lb = label[ed[:, 0]], label[ed[:, 1]]; keep = (la == lb) | (la == 0) | (lb == 0)
for k, (_, pts) in LINES.items():                                    # except round the wing root, where shoulder and wing are one skin and would tear
    if k != 'tail': keep |= (np.linalg.norm(Q[ed]-pts[0], axis=2) < .16*H).all(1)
ed = ed[keep]; E = np.concatenate([ed, ed[:, ::-1]])   # an arm that touches a wing or a leg does not blend into it
deg = np.maximum(np.bincount(E[:, 0], minlength=NW), 1)[:, None]
def smooth(W, n, mask=None):
    for _ in range(n):
        a = np.zeros_like(W); np.add.at(a, E[:, 0], W[E[:, 1]]); N = .5*W+.5*a/deg; W = N if mask is None else np.where(mask[:, None], N, W)
    return W
W = smooth(W, 4 if share > .5 else 14)
if LINES:                                                            # wider blend where wings and tail leave the body
    edge = np.zeros(NW); edge[ed[part[ed[:, 0]] != part[ed[:, 1]]].ravel()] = 1
    for _ in range(6): np.maximum.at(edge, E[:, 0], edge[E[:, 1]])
    W = smooth(W, 10, edge > 0)
top = np.argsort(-W, 1)[:, :4]; K = np.zeros_like(W, bool); np.put_along_axis(K, top, True, 1); W = np.where(K & (W > .01), W, 0); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
body.vertex_groups.clear()
for j, n in enumerate(NAMES):
    vg = body.vertex_groups.new(name=n); col = W[wid, j]
    for i in np.nonzero(col)[0]: vg.add([int(i)], float(col[i]), 'REPLACE')
body.parent = rig; body.modifiers.new('Armature', 'ARMATURE').object = rig
out = os.path.abspath(arg('--out')); os.makedirs(os.path.dirname(out), exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=out); log('skeleton ready:', len(NAMES), 'bones')
