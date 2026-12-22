"""Skeleton, skin weights and fighting moves for Tarn (T-pose body, original character).

  blender -b --python scripts/rig_tarn.py -- --parts assets/models-src/tarn/parts.glb --out assets/models-src/tarn/rigged.blend [--debug <dir>]

Then scripts/add_extra_bones.py adds the wing and tail bones and writes the game file.
Bones use Mixamo's names. Attack clips are timed to MOVES in src/app/game/fighter.ts: contact happens as the hitbox goes live.
Units are body heights; he faces -Y, his left is +X. Rotations are (forward lean, lean to his left, turn to his left) in degrees.
Hands and feet are placed with IK, so planted feet stay planted.
"""
import bpy, bmesh, sys, os, math, heapq, json
import numpy as np
from collections import defaultdict
from mathutils import Matrix, Vector, Quaternion
argv = sys.argv[sys.argv.index('--')+1:]
def arg(n, d=None): return argv[argv.index(n)+1] if n in argv else d
OUT, DEBUG, FPS = os.path.abspath(arg('--out')), arg('--debug'), 60
STYLE, ONLY = arg('--style'), set(filter(None, arg('--only', '').split(',')))    # --style mma: another way of fighting, see scripts/styles; --only: just these clips, to look at them
def log(*a): print('[tarn]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(arg('--parts')))
sc = bpy.context.scene; sc.render.fps = FPS
body = bpy.data.objects['Body']
body.data.transform(body.matrix_world); body.parent = None; body.matrix_world = Matrix.Identity(4)
P = np.array([v.co for v in body.data.vertices])
_, wid = np.unique(np.round(P/2e-5).astype(np.int64), axis=0, return_inverse=True); wid = wid.ravel()
Q = np.zeros((wid.max()+1, 3)); Q[wid] = P; NW = len(Q)
adj = defaultdict(set)
for e in body.data.edges:
    i, j = int(wid[e.vertices[0]]), int(wid[e.vertices[1]])
    if i != j: adj[i].add(j); adj[j].add(i)
def geo(seed, limit):
    d = {seed: 0.0}; h = [(0.0, seed)]
    while h:
        a, i = heapq.heappop(h)
        if a > d[i]: continue
        for j in adj[i]:
            c = a+float(np.linalg.norm(Q[i]-Q[j]))
            if c < limit and c < d.get(j, 9): d[j] = c; heapq.heappush(h, (c, j))
    return d

# ------------------------------------------------------------------ skeleton (measured from the model)
V = Vector
SIDES = (('Left', 1), ('Right', -1))
REST = {'Hips': (0, 0, .52), 'Spine': (0, 0, .565), 'Spine1': (0, 0, .62), 'Spine2': (0, .01, .685), 'Neck': (0, .025, .82), 'Head': (0, .005, .88), 'HeadTop': (0, -.01, 1)}
REST = {k: V(v) for k, v in REST.items()}
BONES = [('Hips', None, 'Hips', 'Spine'), ('Spine', 'Hips', 'Spine', 'Spine1'), ('Spine1', 'Spine', 'Spine1', 'Spine2'), ('Spine2', 'Spine1', 'Spine2', 'Neck'), ('Neck', 'Spine2', 'Neck', 'Head'), ('Head', 'Neck', 'Head', 'HeadTop')]
LIMB = {'Shoulder': (.025, .03, .81), 'Arm': (.115, .034, .79), 'ForeArm': (.222, .05, .777), 'Hand': (.326, .042, .776), 'Knuckle': (.392, .033, .772),
        'UpLeg': (.06, 0, .50), 'Leg': (.092, .005, .29), 'Foot': (.106, .042, .125), 'ToeBase': (.148, -.045, .025), 'ToeEnd': (.158, -.105, .015)}
TIPS = {'Thumb': (.389, -.03, .718), 'Index': (.447, .007, .731), 'Middle': (.449, .04, .729), 'Ring': (.426, .066, .715)}          # three fingers and a thumb
# the studio can move his points (assets/rig-points/tarn.json): each joint goes as far as its point was dragged from where this script had it (scripts/tarn_points.json)
MOVED = {}
if arg('--points') and os.path.exists(arg('--points')):
    base, now = (json.load(open(f))['points'] for f in (os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tarn_points.json'), arg('--points')))
    MOVED = {k: V((now[k][0]-b[0], b[2]-now[k][2], now[k][1]-b[1])) for k, b in base.items() if k in now}
    MOVED = {k: v for k, v in MOVED.items() if v.length > 1e-5}; log('points moved in the studio:', ', '.join(MOVED) or 'none')
def moved(k): return MOVED.get(k, V((0, 0, 0)))
for k, share in (('Neck', .5), ('Head', 1)): REST[k] = REST[k]+moved('chin')*share
REST['Hips'] = REST['Hips']+moved('groin')
POINT = {'Shoulder': ('shoulder', .4), 'Arm': ('shoulder', 1), 'ForeArm': ('elbow', 1), 'Hand': ('wrist', 1), 'Knuckle': ('wrist', .6), 'UpLeg': ('groin', 1), 'Leg': ('knee', 1), 'Foot': ('ankle', 1)}
FINGERV = {}
for S, sg in SIDES:
    for k, v in LIMB.items():
        p, share = POINT.get(k, ('', 0)); REST[S+k] = V((v[0]*sg, v[1], v[2]))+moved(p if p == 'groin' else f'{p}_{S[0]}')*share
    ch = ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'Knuckle']
    BONES += [(S+ch[i], 'Spine2' if i == 0 else S+ch[i-1], S+ch[i], S+ch[i+1]) for i in range(4)]
    ch = ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'ToeEnd']
    BONES += [(S+ch[i], 'Hips' if i == 0 else S+ch[i-1], S+ch[i], S+ch[i+1]) for i in range(4)]
    fields = {}
    for f, t in TIPS.items():
        t = V((t[0]*sg, t[1], t[2]))+moved(('thumb_' if f == 'Thumb' else 'finger_')+S[0])
        fields[f] = geo(int(np.linalg.norm(Q-np.array(t), axis=1).argmin()), .085)
    for f, d in fields.items():
        mine = {i: x for i, x in d.items() if all(x <= o.get(i, 9) for g, o in fields.items() if g != f)}
        cuts = (.064, .043, .023, 0) if f != 'Thumb' else (.070, .046, .024, 0)
        pts = [np.mean([Q[i] for i, x in mine.items() if abs(x-c) < .005], axis=0) for c in cuts]
        for i in range(3):
            n = f'{S}Hand{f}{i+1}'; REST[n] = V(pts[i]); BONES.append((n, S+'Hand' if i == 0 else f'{S}Hand{f}{i}', n, (n, V(pts[i+1]))))
        for i, x in mine.items():
            if x < cuts[0]: FINGERV[i] = (f'{S}Hand{f}', x, cuts)
HEAD = {b[0]: REST[b[2]] for b in BONES}
TAIL = {b[0]: (b[3][1] if isinstance(b[3], tuple) else REST[b[3]]) for b in BONES}
PARENT = {b[0]: b[1] for b in BONES}; NAMES = [b[0] for b in BONES]
ad_ = bpy.data.armatures.new('tarn'); rig = bpy.data.objects.new('tarn_rig', ad_); sc.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n in NAMES:
    b = ad_.edit_bones.new(n); b.head = HEAD[n]; b.tail = TAIL[n]
    if PARENT[n]: b.parent = ad_.edit_bones[PARENT[n]]
bpy.ops.object.mode_set(mode='OBJECT')
RQ = {b.name: b.matrix_local.to_quaternion() for b in ad_.bones}

# ------------------------------------------------------------------ weights: heat diffusion on a welded copy, hands by finger
wm = bpy.data.meshes.new('w'); bm = bmesh.new(); vs = [bm.verts.new(q) for q in Q]
for pl in body.data.polygons:
    c = [int(wid[i]) for i in pl.vertices]
    if len(set(c)) == len(c):
        try: bm.faces.new([vs[i] for i in c])
        except ValueError: pass
bm.to_mesh(wm); bm.free(); wo = bpy.data.objects.new('w', wm); sc.collection.objects.link(wo)
# the heat solver gives up on loose or overlapping pieces (chain, hair, claws), so solve on a clean solid shell and read the result off it
bpy.ops.object.select_all(action='DESELECT'); wo.select_set(True); bpy.context.view_layer.objects.active = wo
md = wo.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .0065; md.adaptivity = 0; bpy.ops.object.modifier_apply(modifier='r')
SHELL = np.array([v.co for v in wo.data.vertices])
bpy.ops.object.select_all(action='DESELECT'); wo.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
for b in ad_.bones: b.use_deform = 'Hand' not in b.name or b.name.endswith('Hand')
wo.scale = rig.scale = (10, 10, 10); bpy.context.view_layer.update()              # it also fails on very small models
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
rig.scale = (1, 1, 1); bpy.context.view_layer.update()
W = np.zeros((len(SHELL), len(NAMES))); gi = [NAMES.index(g.name) if g.name in NAMES else -1 for g in wo.vertex_groups]
for v in wo.data.vertices:
    for g in v.groups:
        if gi[g.group] >= 0: W[v.index, gi[g.group]] = g.weight
for b in ad_.bones: b.use_deform = True
from mathutils.kdtree import KDTree
kd = KDTree(len(SHELL)); [kd.insert(q, i) for i, q in enumerate(SHELL)]; kd.balance(); S_ = W; W = np.zeros((NW, len(NAMES)))
for i, q in enumerate(Q):
    for _, j, d in kd.find_n(q, 4): W[i] += S_[j]/(d+1e-4)
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
ok = W.sum(1) > .05; log('heat weights reached %d of %d points' % (ok.sum(), NW))
def seg(p, a, b):
    a, b = np.array(a), np.array(b); ab = b-a; t = np.clip((p-a)@ab/(ab@ab), 0, 1); return np.linalg.norm(p-(a+t[:, None]*ab), axis=1)
if ok.mean() < .6:                                          # heat failed on this mesh: nearest bone, then smoothing
    log('falling back to nearest-bone weights'); W[:] = 0; ok[:] = False
heat = ok.mean() > .6
main = [i for i, n in enumerate(NAMES) if 'Hand' not in n or n.endswith('Hand')]
if (~ok).any():
    D = np.stack([seg(Q[~ok], HEAD[NAMES[i]], TAIL[NAMES[i]]) for i in main], 1); W[~ok] = 0; W[np.nonzero(~ok)[0], np.array(main)[D.argmin(1)]] = 1
E = np.array([(i, j) for i in adj for j in adj[i]]); deg = np.maximum(np.bincount(E[:, 0], minlength=NW), 1)[:, None]
def smooth(n, mask=None):
    global W
    for _ in range(n):
        a = np.zeros_like(W); np.add.at(a, E[:, 0], W[E[:, 1]]); N = .5*W+.5*a/deg; W = N if mask is None else np.where(mask[:, None], N, W)
sided = np.array([1 if n.startswith('Left') else -1 if n.startswith('Right') else 0 for n in NAMES])
W[(Q[:, 0] > .012)[:, None] & (sided == -1)[None]] = 0; W[(Q[:, 0] < -.012)[:, None] & (sided == 1)[None]] = 0
ix = {n: i for i, n in enumerate(NAMES)}
headish = ((Q[:, 2] > .875) | (Q[:, 2] > .848) & (Q[:, 1] < -.05)) & (np.abs(Q[:, 0]) < .1); W[headish] = 0; W[headish, ix['Head']] = 1
W /= np.maximum(W.sum(1, keepdims=True), 1e-9); smooth(4 if heat else 14)
hand = np.zeros(NW, bool)
for i, (n, x, cuts) in FINGERV.items():
    W[i] = 0; W[i, ix[n+('1' if x > cuts[1] else '2' if x > cuts[2] else '3')]] = 1; hand[i] = True
for s in (1, -1):
    m = (Q[:, 0]*s > .019+abs(REST[('Left' if s > 0 else 'Right')+'Hand'].x)) & (Q[:, 2] > .6) & ~hand; W[m] = 0; W[m, ix[('Left' if s > 0 else 'Right')+'Hand']] = 1
smooth(3, (np.abs(Q[:, 0]) > .32) & (Q[:, 2] > .6))
top = np.argsort(-W, 1)[:, :4]; K = np.zeros_like(W, bool); np.put_along_axis(K, top, True, 1); W = np.where(K & (W > .01), W, 0); W /= W.sum(1, keepdims=True)
bpy.data.objects.remove(wo)
for j, n in enumerate(NAMES):
    vg = body.vertex_groups.new(name=n); col = W[wid, j]
    for i in np.nonzero(col)[0]: vg.add([int(i)], float(col[i]), 'REPLACE')
body.parent = rig; body.modifiers.new('Armature', 'ARMATURE').object = rig

# ------------------------------------------------------------------ pose solver
R = math.radians
def rot(e): return Matrix.Rotation(R(e[2]), 3, 'Z') @ Matrix.Rotation(R(e[0]), 3, 'X') @ Matrix.Rotation(R(e[1]), 3, 'Y')
def frame(d, side):
    d = V(d).normalized(); s = V(side); s = (s-d*s.dot(d)).normalized(); return Matrix((d, s, d.cross(s))).transposed()
def bring(d0, s0, d1, s1): return frame(d1, s1) @ frame(d0, s0).transposed()
def ik(a, target, l1, l2, pole):
    """-> elbow or knee, wrist or ankle, and the axis it bends about. Limbs are turned by that axis, not by the pole: a shin that swings past the pole would spin half a turn."""
    d = target-a; L = min(max(d.length, abs(l1-l2)+.02), (l1+l2)*.997); u = d.normalized(); p = V(pole); p = (p-u*p.dot(u)).normalized()
    c = (l1*l1+L*L-l2*l2)/(2*l1*L); return a+u*l1*c+p*l1*math.sqrt(max(0, 1-c*c)), a+u*L, u.cross(p)
ID = Matrix.Identity(3)
def blend(qs):
    if len(qs) == 1: return qs[0][1]
    if len(qs) == 2 and 0 <= qs[1][0] <= 1: return qs[0][1].slerp(qs[1][1], qs[1][0])
    s = Quaternion((0, 0, 0, 0)); ref = max(qs, key=lambda x: x[0])[1]              # the flowing clips mix up to four poses
    for w, q in qs: s = s+q*(w if q.dot(ref) >= 0 else -w)
    return s.normalized()
TWIST = {}                                                    # how far each forearm was turned a frame ago: half a turn one way or the other is the same hand, but not the same arm
def solve(k):
    """k: hp hips offset, hr/cr/dr hips/chest/head rotation, la/ra, lf/rf limbs, fl/fr fists -> {bone: rotation from rest}, hips offset"""
    A = {}; pos = {}
    Rh, Rc, Rd = rot(k['hr']), rot(k['cr']), rot(k['dr']); qh, qc, qd = (m.to_quaternion() for m in (Rh, Rc, Rd))
    A['Hips'] = Rh; A['Spine'] = qh.slerp(qc, .33).to_matrix(); A['Spine1'] = qh.slerp(qc, .7).to_matrix(); A['Spine2'] = Rc; A['Neck'] = qc.slerp(qd, .5).to_matrix(); A['Head'] = Rd
    pos['Hips'] = REST['Hips']+V(k['hp'])
    def child(n): pos[n] = pos[PARENT[n]]+A[PARENT[n]] @ (HEAD[n]-HEAD[PARENT[n]])
    for n in ('Spine', 'Spine1', 'Spine2', 'Neck', 'Head'): child(n)
    chest = lambda p: pos['Spine2']+Rc @ (V(p)-REST['Spine2'])
    pelvis = lambda p: pos['Hips']+Rh @ (V(p)-REST['Hips'])
    for S, sg, ak, fk, fist in (('Left', 1, 'la', 'lf', 'fl'), ('Right', -1, 'ra', 'rf', 'fr')):
        tgt, pole, fd, pd = V(), V(), V(), V()
        for w, (sp, t, po, f, p) in k[ak]:
            m = Rc if sp == 'c' else ID; tgt += w*(chest(t) if sp == 'c' else V(t)+V((k['hp'][0], k['hp'][1], k['hp'][2]+.05)))
            pole += w*(m @ V(po)); fd += w*(m @ V(f)); pd += w*(m @ V(p))
        sh, ar, fo, ha = S+'Shoulder', S+'Arm', S+'ForeArm', S+'Hand'
        child(sh); push = Rc @ (HEAD[ar]-HEAD[sh]); d = tgt-(pos[sh]+push)               # the collarbone gives a little toward the target
        A[sh] = push.rotation_difference(push+d*.12).to_matrix() @ Rc; child(ar)
        el, wr, bend = ik(pos[ar], tgt, (HEAD[fo]-HEAD[ar]).length, (HEAD[ha]-HEAD[fo]).length, pole)
        back = V((0, 1, 0)); d_, e_ = HEAD[fo]-HEAD[ar], HEAD[ha]-HEAD[fo]; A[ar] = bring(d_, d_.cross(back), el-pos[ar], bend); A[fo] = bring(e_, e_.cross(back), wr-el, bend)
        A[ha] = bring(V((sg, 0, 0)), V((0, 0, -1)), fd, pd); ax = (wr-el).normalized()
        tw = (A[ha] @ A[fo].transposed()).to_quaternion(); ang = 2*math.atan2(V((tw.x, tw.y, tw.z)).dot(ax), tw.w); ang = math.atan2(math.sin(ang), math.cos(ang))
        if S in TWIST: ang += 2*math.pi*round((TWIST[S]-ang)/(2*math.pi)); ang = ang if abs(ang) < 3.8 else math.atan2(math.sin(ang), math.cos(ang))
        TWIST[S] = ang
        A[fo] = Matrix.Rotation(ang*.55, 3, ax) @ A[fo]
        a, n, w = V((sg, 0, 0)), V((0, 0, -1)), V((0, -1, 0)); c = max(-.25, min(1, k[fist])); axis = a.cross(n)
        for f in TIPS:
            for i in range(3):
                b = f'{S}Hand{f}{i+1}'; d0 = (TAIL[b]-HEAD[b]).normalized()
                if f == 'Thumb':
                    d1 = ((.75, .55, .35), (.35, .75, -.45), (.05, .5, -.85))[i]
                    q = Quaternion().slerp(d0.rotation_difference((a*d1[0]+n*d1[1]+w*d1[2]).normalized()), max(c, 0))
                else:                                                                      # curl about the knuckle line, closing the gaps sideways
                    th = R((72, 165, 235)[i]); t0 = math.atan2(d0.dot(n), d0.dot(a)); flat = a*math.cos(t0)+n*math.sin(t0)
                    q = Quaternion(axis, (th-t0)*c*(1 if c > 0 else .6)) @ Quaternion().slerp(d0.rotation_difference(flat), max(c, 0))
                A[b] = A[ha] @ q.to_matrix()
        ul, lo, ft, to = S+'UpLeg', S+'Leg', S+'Foot', S+'ToeBase'; child(ul); kn, fq, tq, ends = V(), [], [], []
        for w, (sp, p, e, po) in k[fk]:
            m = rot(e)
            if sp == 'h': m = Rh @ m; p_ = pelvis(p); po_ = Rh @ V(po)
            elif sp == 'k': p_ = V(p); po_ = V(po)
            else: p_ = V(p)+m @ (HEAD[ft]-HEAD[to]); po_ = rot((0, 0, e[2])) @ V(po)
            tm = m if sp != 'w' else rot((min(0, e[0]), 0, e[2])); q, t = m.to_quaternion(), tm.to_quaternion()
            ends.append((w, p_)); kn += w*po_
            fq.append((w, q)); tq.append((w, t))
        F, T = blend(fq), blend(tq)
        an = sum((w*p_ for w, p_ in ends), V())
        if len(ends) == 2 and any(s[1][0] != 'w' for s in k[fk]):                   # a leg in the air swings round the hip; on a straight line the knee would fold and stretch
            (_, a_), (w, b_) = ends; w = min(max(w, 0), 1); a_, b_ = a_-pos[ul], b_-pos[ul]; d = a_.normalized().slerp(b_.normalized(), w, a_.normalized()); an = pos[ul]+d*(a_.length+(b_.length-a_.length)*w)
        F_, T_ = F.to_matrix(), T.to_matrix(); low = an.z+(F_ @ (HEAD[to]-HEAD[ft])).z
        an.z += max(0, .018-min(low, low+(T_ @ (TAIL[to]-HEAD[to])).z+.012))                                  # toes stay on top of the floor
        el, wr, bend = ik(pos[ul], an, (HEAD[lo]-HEAD[ul]).length, (HEAD[ft]-HEAD[lo]).length, kn); fwd = V((0, -1, 0))
        d_, e_ = HEAD[lo]-HEAD[ul], HEAD[ft]-HEAD[lo]; A[ul] = bring(d_, d_.cross(fwd), el-pos[ul], bend); A[lo] = bring(e_, e_.cross(fwd), wr-el, bend)
        c = k.get('pt', (0, 0))[0 if sg > 0 else 1]                                  # pointed foot, in line with the shin
        c = min(c, 1)
        if c > 0: q = A[lo].to_quaternion() @ Quaternion((1, 0, 0), R(38)); F = F.slerp(q, c); T = T.slerp(q, c)
        A[ft] = F.to_matrix(); A[to] = T.to_matrix()
    return A, V(k['hp'])

# ------------------------------------------------------------------ poses
def arm(sg, sp, p, pole=(.5, .35, -1), f=(0, -1, 0), n=(0, 0, -1)):              # written for the left arm, mirrored for the right
    mx = lambda v: (v[0]*sg, v[1], v[2]); return (sp, mx(p), mx(pole), mx(f), mx(n))
la = lambda *a, **k: arm(1, *a, **k)
ra = lambda *a, **k: arm(-1, *a, **k)
def ft(sp, p, e=(0, 0, 0), pole=(0, -1, 0)): return (sp, p, e, pole)              # w: ball of the foot, world; k: ankle, world; h: ankle, from the hips
UPF = (-.1, -.75, .65); IN = (-1, -.2, -.3); FWD = (0, -1, 0); DN = (0, 0, -1)
# Muay Thai stance: tall and fairly square, weight on the back leg, lead hand feeling forward, both hands at the brow
G = dict(hp=(-.005, .012, -.035), hr=(3, 0, -18), cr=(8, 0, -20), dr=(8, 0, -4), fl=.9, fr=1,
         la=la('w', (.075, -.215, .77), f=UPF, n=IN), ra=ra('w', (.075, -.115, .765), f=UPF, n=IN),
         lf=ft('w', (.075, -.13, .025), (10, 0, -4)), rf=ft('w', (-.09, .09, .025), (12, 0, -34)), pt=(0, 0))
def g(**k): return {**G, **k}
sin = lambda x: math.sin(2*math.pi*x); cos = lambda x: math.cos(2*math.pi*x)
def ease(u): return .5-.5*math.cos(math.pi*u)

def guard(u):
    b = sin(u); tap = max(0, sin(2*u))                                            # the light lead foot keeps the rhythm
    return g(hp=(-.005+.005*sin(u), .012, -.037-.006*cos(2*u)), cr=(8+1.5*b, 1.5*b, -20), la=la('w', (.075, -.215+.012*sin(2*u), .77+.008*cos(2*u)), f=UPF, n=IN), ra=ra('w', (.075, -.115, .765+.006*cos(2*u+.15)), f=UPF, n=IN),
             lf=ft('w', (.075, -.13, .025+.014*tap), (10+10*tap, 0, -4)))
def idle(u):
    """Between exchanges he lurks: hunched, chin down and cocked, looking up from under the brow, arms loose, rocking slowly from foot to foot."""
    s1, s2, br = sin(u), sin(u-.12), sin(3*u); dip = .5-.5*cos(2*u)
    LOOSE = dict(pole=(.55, .8, .1), n=(-1, .1, 0))
    return g(hp=(-.004+.017*s1, .016, -.058-.008*dip), hr=(9, 3.5*s1, -16+3*s1), cr=(28+1.6*br, -5*s2, -16+7*s2), dr=(21+3*dip, 11*sin(u-.2), -2+15*sin(u-.22)), fl=.38+.12*br, fr=.45-.12*br,
             la=la('w', (.165+.014*s2, -.155+.014*sin(u-.25), .492+.004*br), f=(-.12, -.35, -1), **LOOSE), ra=ra('w', (.165-.014*s2, -.085+.014*sin(u-.3), .487+.004*br), f=(-.12, -.3, -1), **LOOSE),
             lf=ft('w', (.075, -.13, .025), (4, 0, -4)), rf=ft('w', (-.09, .09, .025), (9, 0, -34)))
def walk(sign):
    """He walks on the balls of his feet: toes touch down first, the raised ankle sinks as it takes his weight, then springs him forward."""
    LAND, SINK, PUSH = 20, -7, 40
    def fn(u):
        def foot(x0, y0, yaw, ph):
            x = ph % 1; amp = .13; x = x if sign > 0 else 1-x                            # walking back is the same step in reverse
            if x < .6:
                t = x/.6; pitch = LAND+(SINK-LAND)*ease(t/.4) if t < .4 else SINK+(PUSH-SINK)*((t-.4)/.6)**2
                return ft('w', (x0, y0-amp+2*amp*t, .025), (pitch, 0, yaw))
            t = (x-.6)/.4; pitch = PUSH+(LAND-PUSH)*ease(t)+16*math.sin(math.pi*t)
            return ft('w', (x0, y0+amp-2*amp*ease(t), .025+.06*math.sin(math.pi*t)), (pitch, 0, yaw))
        return g(hp=(.010*sin(u), -.015, -.062-.011*cos(2*u-.3)), hr=(8*sign+3, 2*sin(u), -20+7*sin(u)), cr=(13+3*sign, 0, -30-5*sin(u)), lf=foot(.07, -.06, -6, u), rf=foot(-.075, .04, -24, u+.5))
    return fn

TRAIL = dict(pole=(.4, 1, 0), f=(.3, .8, -.5), n=(-.8, 0, -.3))
DASH = g(hp=(0, -.06, -.09), hr=(34, 0, -8), cr=(46, 0, -10), dr=(12, 0, 0), fl=.1, fr=.1, la=la('c', (.24, .16, .66), **TRAIL), ra=ra('c', (.24, .16, .66), **TRAIL),
         lf=ft('k', (.07, -.13, .17), (15, 0, 0)), rf=ft('k', (-.07, .27, .19), (62, 0, 0)))
OUTW = dict(pole=(.3, .8, -.5), f=(.7, -.6, -.2))
AIR = dict(pt=(0, 0), hp=(0, 0, 0), hr=(10, 0, -10), cr=(12, 0, -12), dr=(4, 0, 0), fl=.15, fr=.15, la=la('c', (.27, -.05, .72), **OUTW), ra=ra('c', (.27, -.05, .72), **OUTW),
           lf=ft('h', (.085, -.11, .235), (30, 0, 0)), rf=ft('h', (-.08, .10, .17), (55, 0, 0)))
def hover(u): return {**AIR, 'hp': (0, 0, .012*sin(u)), 'la': la('c', (.27, -.05, .72+.02*sin(u)), **OUTW), 'ra': ra('c', (.27, -.05, .72+.02*sin(u)), **OUTW),
                      'lf': ft('h', (.085, -.11, .235+.012*sin(u+.2)), (30, 0, 0)), 'rf': ft('h', (-.08, .10, .17+.012*sin(u+.35)), (55, 0, 0))}
JAB = g(hp=(0, -.05, -.05), hr=(6, 0, -38), cr=(12, 4, -58), dr=(6, 0, -4), la=la('w', (.02, -.36, .80), f=FWD, n=DN), ra=ra('w', (.06, -.115, .80), f=UPF, n=IN), lf=ft('w', (.08, -.18, .025), (0, 0, -8)))
# sok tat: the rear elbow slices across at chin height, fist tucked to the chest
ELB0 = g(hp=(0, -.02, -.07), hr=(8, 0, -26), cr=(12, -6, -40), ra=ra('w', (.12, -.05, .80), pole=(1, .3, .1), f=(-.3, -.9, .2), n=DN))
ELB = g(hp=(.01, -.10, -.045), hr=(8, 0, 40), cr=(12, -6, 66), dr=(8, 0, 8), ra=ra('w', (-.02, -.17, .81), pole=(0, -1, .15), f=(-.95, .3, .1), n=DN), la=la('w', (.09, -.13, .82), f=UPF, n=IN),
        lf=ft('w', (.08, -.19, .025), (0, 0, 4)), rf=ft('w', (-.08, .04, .025), (44, 0, 14)))
# khao trong: hands pull the head down while the rear knee drives up through the middle, hips thrown forward
UP0 = g(hp=(0, -.05, -.07), hr=(10, 0, -14), cr=(16, 0, -10), dr=(4, 0, 0), fl=.4, fr=.4, la=la('w', (.05, -.33, .86), f=(-.1, -.8, .3), n=DN), ra=ra('w', (.05, -.32, .86), f=(-.1, -.8, .3), n=DN),
        lf=ft('w', (.05, -.15, .025), (8, 0, 6)), rf=ft('k', (-.09, .10, .24), (62, 0, 0)))
UP1 = g(pt=(0, .9), hp=(.01, -.13, .015), hr=(-16, 0, 26), cr=(-12, 0, 18), dr=(8, 0, 4), fl=.7, fr=.7, la=la('w', (.06, -.20, .66), f=(0, -.8, -.3), n=DN), ra=ra('w', (.07, -.18, .65), f=(0, -.8, -.3), n=DN),
        lf=ft('w', (.05, -.15, .025), (34, 0, 14)), rf=ft('k', (-.03, -.21, .44), (66, 0, 6), (0, -1, 1)))
# te tat: step out, throw the hip over, land with the shin, whip through; the rear arm swings down as the counterweight
KG = dict(la=la('c', (.05, -.17, .84), f=UPF, n=IN))
SWING = dict(pole=(.4, 1, 0), f=(.4, .2, -.9), n=(-.8, 0, 0))
K0 = g(pt=(0, .4), hp=(.03, -.03, -.05), hr=(4, 6, 6), cr=(10, 4, -14), dr=(6, 0, -4), rf=ft('k', (-.13, .06, .24), (50, 0, 10), (-.2, -1, .2)), lf=ft('w', (.09, -.13, .025), (12, 0, 40)), ra=ra('c', (.14, -.14, .78), f=UPF, n=IN), **KG)
KT = g(pt=(0, .9), hp=(.03, -.06, -.02), hr=(-4, 28, 44), cr=(2, 16, 26), dr=(6, 6, 2), rf=ft('k', (-.335, -.15, .47), (34, 50, 40), (-.3, -1, .5)), lf=ft('w', (.09, -.13, .025), (24, 0, 80)), ra=ra('c', (.22, -.10, .68), **SWING), **KG)
K1 = g(pt=(0, 1), hp=(.03, -.09, .005), hr=(-10, 48, 82), cr=(-6, 32, 60), dr=(4, 14, 10), rf=ft('k', (-.05, -.475, .72), (22, 78, 14), (.45, -.3, .7)), lf=ft('w', (.09, -.13, .025), (32, 0, 122)), ra=ra('c', (.20, .07, .59), **SWING), **KG)
K2 = {**K1, 'hr': (-8, 50, 96), 'cr': (-4, 32, 74), 'rf': ft('k', (.10, -.44, .70), (22, 78, 32), (.45, -.3, .7)), 'lf': ft('w', (.09, -.13, .025), (32, 0, 132))}
K3 = g(pt=(0, .7), hp=(.03, -.05, -.03), hr=(4, 16, 40), cr=(8, 10, 24), rf=ft('k', (-.06, -.20, .36), (46, 10, 24), (0, -1, .5)), lf=ft('w', (.09, -.13, .025), (16, 0, 60)), ra=ra('c', (.12, -.14, .76), f=UPF, n=IN), **KG)
# khao loi: the flying knee
DIVE = {**AIR, 'pt': (.8, .9), 'hp': (0, -.05, 0), 'hr': (-6, 0, 22), 'cr': (10, 0, 14), 'dr': (8, 0, 0), 'rf': ft('h', (-.05, -.16, .40), (64, 0, 0), (0, -1, 1)), 'lf': ft('h', (.075, .13, .19), (66, 0, 0)),
        'la': la('c', (.05, -.18, .82), f=UPF, n=IN), 'ra': ra('c', (.21, .05, .60), **SWING), 'fl': 1, 'fr': 1}

R0 = g(hp=(0, .02, -.13), hr=(20, 0, -20), cr=(30, 0, -22), dr=(-4, 0, 0))
R1 = {**DIVE, 'hp': (0, -.12, .07)}
RUP = {**R1, 'hp': (0, -.10, .12), 'cr': (-6, 0, -24), 'ra': ra('c', (.09, -.02, .99), pole=(.5, -.6, .8), f=(-.3, .2, 1), n=(0, 1, 0)), 'rf': ft('h', (-.06, -.13, .28), (50, 0, 0), (0, -1, .4))}
R2 = {**R1, 'hp': (0, -.13, -.02), 'hr': (16, 0, 24), 'cr': (32, 0, 46), 'dr': (14, 0, 0), 'ra': ra('c', (.06, -.10, .84), pole=(0, -1, -.35), f=(-.4, .3, .85), n=(-.3, 1, 0)),
      'rf': ft('w', (-.06, -.16, .025), (20, 0, 0)), 'lf': ft('w', (.07, .12, .025), (46, 0, 0)), 'pt': (0, 0)}
SHUT = dict(pole=(.6, -.3, -1), f=(-.25, -.1, 1), n=(0, 1, 0))
# yok bang: lead shin comes up to check the kick behind a closed high guard
BLOCK = g(hp=(-.045, .015, -.02), hr=(-2, -4, -12), cr=(16, -3, -14), dr=(18, 0, -6), la=la('w', (.03, -.185, .85), **SHUT), ra=ra('w', (.03, -.15, .84), **SHUT),
          lf=ft('k', (.10, -.15, .33), (38, 0, -14), (.35, -1, .7)), rf=ft('w', (-.055, .04, .025), (8, 0, -24)))
HIT = g(hp=(0, .06, -.05), hr=(-8, 0, -20), cr=(-20, -8, -4), dr=(-30, -10, 22), fl=.3, fr=.3, la=la('c', (.25, -.06, .66), f=(.6, -.5, -.6)), ra=ra('c', (.24, -.08, .68), f=(.6, -.5, -.6)))
FLUNG = dict(pole=(.3, .6, -.6), f=(.4, -.7, .5))
LAUNCH = dict(pt=(0, 0), hp=(0, .02, 0), hr=(-48, 0, -10), cr=(-66, 0, -6), dr=(-50, 0, 6), fl=.1, fr=.1, la=la('c', (.24, -.12, .84), **FLUNG), ra=ra('c', (.22, -.14, .80), **FLUNG), lf=ft('h', (.09, -.22, .24), (20, 0, 0)), rf=ft('h', (-.08, -.12, .17), (35, 0, 0)))
LIMP = dict(pole=(.3, .5, -.8), f=(.9, 0, -.4), n=(0, 1, 0))
DOWN = dict(pt=(0, 0), hp=(0, -.10, -.405), hr=(-86, 0, 0), cr=(-88, 0, 0), dr=(-80, 0, 16), fl=.3, fr=.3, la=la('c', (.30, .06, .68), **LIMP), ra=ra('c', (.28, .06, .66), **LIMP), lf=ft('h', (.13, -.12, .17), (20, 0, 10)), rf=ft('h', (-.12, .02, .11), (45, 0, -15)))
RISE = g(hp=(0, .02, -.24), hr=(24, 0, -20), cr=(44, 0, -26), dr=(14, 0, -8), fl=.2, fr=.6, la=la('w', (.13, -.20, .30), pole=(.6, .6, -.2), f=(0, -.6, -.8), n=(0, .8, -.6)), ra=ra('w', (.10, -.12, .56), f=(0, -.8, -.3), n=(-1, 0, 0)))
HANG = dict(pole=(.4, 1, 0), f=(0, -.2, -1), n=(-1, 0, 0))
STAND = dict(pt=(0, 0), hp=(0, 0, -.012), hr=(0, 0, -8), cr=(-2, 0, -10), dr=(-6, 0, 0), fl=1, fr=1, la=la('c', (.17, -.03, .585), **HANG), ra=ra('c', (.17, -.03, .585), **HANG), lf=ft('w', (.115, -.07, .025), (0, 0, 8)), rf=ft('w', (-.115, -.02, .025), (0, 0, -14)))
SHOW = dict(f=(0, -.3, 1), n=FWD)
def fists(u): f = .6-.6*cos(u)-.2; return {**STAND, 'fl': f, 'fr': f, 'la': la('c', (.09, -.16, .72), **SHOW), 'ra': ra('c', (.09, -.16, .72), **SHOW)}

GG = guard(0)                                                                    # every strike starts and ends with the hands up
# bored: roll the shoulders while the wings swing round into a cloak, then look about, sigh and tap a foot
TUCK = dict(pole=(.12, 1, 0), f=(0, -.2, -1), n=(-1, 0, 0))                        # elbows in, so the cloak can lie close
INSIDE = dict(la=la('c', (.128, -.03, .575), **TUCK), ra=ra('c', (.128, -.03, .575), **TUCK), fl=.45, fr=.45)
SLOUCH = {**STAND, **INSIDE, 'hp': (-.028, .005, -.02), 'hr': (0, -4, -5), 'cr': (3, 4, -6), 'dr': (6, -3, -4), 'lf': ft('w', (.11, -.085, .025), (0, 0, 12)), 'rf': ft('w', (-.085, .005, .025), (0, 0, -16))}
def bored_look(turn, nod, tilt=0, **k): return {**SLOUCH, 'dr': (nod, tilt, turn), 'cr': (3, 4, -6+turn*.18), **k}
ROLL = {**SLOUCH, 'hp': (0, 0, -.01), 'hr': (-3, 0, -8), 'cr': (-14, 0, -8), 'dr': (-14, 0, -4), 'la': la('c', (.21, .03, .60), **HANG), 'ra': ra('c', (.21, .03, .60), **HANG)}
def tap(p): return {**bored_look(-14, 12, 5), 'lf': ft('w', (.11, -.085, .025), (p, 0, 12))}
BORED = [(0, GG, 's'), (.2, {**ROLL, 'lf': ft('w', (.095, -.105, .05), (18, 0, 6)), 'rf': GG['rf'], 'cr': (-2, 0, -12)}, 's'), (.45, {**ROLL, 'rf': ft('w', (-.088, .04, .05), (18, 0, -24))}, 's'), (.7, ROLL, 's'), (1.5, SLOUCH, 's'),
         (2.1, bored_look(40, 4, -4), 's'), (3.1, bored_look(44, 2, -5), 's'), (3.7, bored_look(-38, 5, 4), 's'), (4.6, bored_look(-42, 3, 5), 's'),
         (5.2, {**bored_look(0, -12), 'cr': (-5, 4, -6)}, 's'), (5.9, {**bored_look(-6, 26, 3), 'cr': (13, 4, -6), 'hp': (-.028, .005, -.03)}, 's'), (6.4, tap(0), 's')]
BORED += [(6.4+.17*(i+1), tap(16 if i % 2 == 0 else 0), 's') for i in range(8)]
BORED += [(8.3, SLOUCH, 's'), (8.75, {**ROLL, 'lf': ft('w', (.09, -.11, .045), (16, 0, 4))}, 's'), (9.0, {**ROLL, 'cr': (-4, 0, -14), 'lf': GG['lf'], 'rf': ft('w', (-.088, .05, .045), (18, 0, -26))}, 's'), (9.3, GG, 's')]
# emote: hunch up, burst open with arms (and wings, moved by the game) thrown wide, bounce on the beat, then pump a fist
WIDE = dict(lf=ft('w', (.14, -.075, .025), (6, 0, 12)), rf=ft('w', (-.14, .03, .025), (6, 0, -24)))
OPEN = dict(pole=(.2, 1, -.5), f=(1, -.25, .35), n=(0, -1, 0))
H0 = g(hp=(0, .02, -.15), hr=(26, 0, -4), cr=(44, 0, -4), dr=(40, 0, 0), fl=1, fr=1, la=la('c', (.07, -.13, .70), f=(-.4, -.4, .8), n=(-.3, .9, 0)), ra=ra('c', (.07, -.12, .68), f=(-.4, -.4, .8), n=(-.3, .9, 0)), **WIDE)
H1 = g(hp=(0, -.01, -.035), hr=(-8, 0, 0), cr=(-22, 0, 0), dr=(-20, 0, 0), fl=-.1, fr=-.1, la=la('c', (.33, .01, .85), **OPEN), ra=ra('c', (.33, .01, .85), **OPEN), **WIDE)
H2 = {**H1, 'hp': (0, 0, -.10), 'hr': (2, 0, 0), 'cr': (-8, 0, 0), 'dr': (12, 0, 0), 'la': la('c', (.325, -.03, .80), **OPEN), 'ra': ra('c', (.325, -.03, .80), **OPEN)}
PUMP = dict(pole=(.8, -.2, -.2), f=(-.1, -.2, 1), n=FWD)
H3 = {**H1, 'hp': (.015, 0, -.035), 'hr': (0, 3, 4), 'cr': (-2, 5, 6), 'dr': (-4, 5, 0), 'fr': 1, 'ra': ra('c', (.15, -.06, 1.0), **PUMP), 'la': la('c', (.30, -.04, .72), **OPEN)}
H4 = {**H3, 'hp': (-.015, 0, -.105), 'hr': (12, -3, 4), 'cr': (20, -5, 8), 'dr': (30, -4, 0), 'ra': ra('c', (.14, -.16, .88), **PUMP), 'la': la('c', (.29, -.08, .68), **OPEN)}
BEAT = 60/140/2
EMOTE = [(0, GG, 's'), (.17, {**H0, 'hp': (-.02, .02, -.09), 'cr': (28, 0, -12), 'dr': (20, 0, 0), 'rf': GG['rf'], 'lf': ft('w', (.115, -.10, .06), (24, 0, 6))}, 's'),
         (.34, {**H0, 'rf': ft('w', (-.12, .055, .055), (28, 0, -28))}, 's'), (.44, H0, 's'), (.62, {**H0, 'hp': (0, .02, -.165)}, 's'), (.76, H1, 'o')]
EMOTE += [(.76+BEAT*(i+1), H2 if i % 2 == 0 else H1, 's') for i in range(6)]
EMOTE += [(.76+BEAT*(i+7), H4 if i % 2 == 0 else H3, 's') for i in range(6)]
EMOTE += [(3.55, {**GG, 'lf': ft('w', (.10, -.10, .05), (20, 0, 4)), 'rf': ft('w', (-.11, .06, .025), (14, 0, -30))}, 's'), (3.8, GG, 's')]
# victory: he rages like it is his own concert, both arms going: stomping headbangs, two tucked jumps, a scream leaning back. 140 beats a minute.
# Then the finale the game directs (src/app/game/finale.ts): leap, soar to a tower, haul its point off, carry it, hurl it at the camera, soar away.
STOMP = dict(lf=ft('w', (.15, -.09, .025), (4, 0, 14)), rf=ft('w', (-.15, .03, .025), (4, 0, -26)))
HAMMER = dict(pole=(.9, .2, -.4), f=(-.15, -.7, .6), n=(-.6, .1, -.6))
COIL = dict(pole=(.7, .7, -.4), f=(-.3, -.5, .8), n=(-.5, .8, .1))
FISTUP = dict(pole=(.8, .1, -.3), f=(-.1, -.15, 1), n=(-.2, -1, 0))
BACK = dict(pole=(.4, 1, 0), f=(.3, .5, -.8), n=(-.8, 0, 0))
RD = g(hp=(.02, .03, -.17), hr=(28, 5, 6), cr=(50, 7, 14), dr=(62, 4, 8), fl=1, fr=1, ra=ra('c', (.20, -.25, .68), **HAMMER), la=la('c', (.24, -.10, .66), **COIL), **STOMP)
RD2 = {**RD, 'hp': (-.025, .03, -.175), 'hr': (28, -5, -10), 'cr': (50, -7, -12), 'dr': (62, -4, -10), 'la': la('c', (.20, -.25, .68), **HAMMER), 'ra': ra('c', (.24, -.10, .66), **COIL)}
RUL = {**RD, 'pt': (.7, 0), 'hp': (-.05, .01, -.05), 'hr': (10, -6, 0), 'cr': (12, -8, 2), 'dr': (-6, -6, 4), 'ra': ra('c', (.24, -.08, .93), **FISTUP), 'la': la('c', (.17, -.05, 1.02), **FISTUP), 'lf': ft('k', (.13, -.13, .30), (45, 0, 10))}
RUR = {**RD, 'pt': (0, .7), 'hp': (.05, .01, -.05), 'hr': (10, 6, 0), 'cr': (12, 8, -2), 'dr': (-6, 6, -4), 'ra': ra('c', (.17, -.05, 1.02), **FISTUP), 'la': la('c', (.24, -.08, .93), **FISTUP), 'rf': ft('k', (-.13, -.10, .30), (45, 0, -10))}
RC = {**RD, 'hp': (0, .035, -.21), 'hr': (34, 0, 0), 'cr': (56, 0, 0), 'dr': (40, 0, 0), 'ra': ra('c', (.24, .10, .60), **BACK), 'la': la('c', (.24, .10, .60), **BACK)}
RJ = {**RD, 'pt': (1, 1), 'hp': (0, -.01, .12), 'hr': (4, 0, 0), 'cr': (4, 4, 6), 'dr': (-14, 6, 6), 'ra': ra('c', (.14, -.04, 1.04), **FISTUP), 'la': la('c', (.20, -.04, 1.0), **FISTUP), 'lf': ft('h', (.12, -.12, .30), (50, 0, 8)), 'rf': ft('h', (-.12, .04, .27), (60, 0, -10))}
RJ2 = {**RJ, 'hp': (0, -.01, .135), 'cr': (4, -5, -8), 'dr': (-14, -6, -8), 'la': la('c', (.14, -.04, 1.04), **FISTUP), 'ra': ra('c', (.20, -.04, 1.0), **FISTUP), 'lf': ft('h', (.12, .04, .27), (60, 0, 8)), 'rf': ft('h', (-.12, -.12, .30), (50, 0, -10))}
CLAWS = dict(pole=(.2, 1, -.5), f=(1, -.25, .35), n=(0, -1, 0))
RS = {**RD, 'hp': (0, -.045, -.10), 'hr': (-14, 0, 0), 'cr': (-34, 3, 6), 'dr': (-46, 6, 4), 'fl': -.1, 'fr': -.1, 'la': la('c', (.33, .02, .84), **CLAWS), 'ra': ra('c', (.33, .02, .84), **CLAWS)}
RS2 = {**RS, 'hp': (0, -.05, -.125), 'cr': (-38, -3, 2), 'dr': (-50, -5, 0), 'la': la('c', (.32, -.02, .90), **CLAWS), 'ra': ra('c', (.32, -.02, .90), **CLAWS)}
LEAP0 = {**RC, 'hp': (0, .02, -.24), 'dr': (10, 0, 0)}
LEAP1 = {**RJ, 'hp': (0, -.02, .05), 'hr': (6, 0, 0), 'cr': (-4, 0, 0), 'dr': (-24, 0, 0), 'fl': .3, 'fr': .3, 'la': la('c', (.26, .14, .62), **BACK), 'ra': ra('c', (.26, .14, .62), **BACK), 'lf': ft('h', (.08, .02, .10), (60, 0, 4)), 'rf': ft('h', (-.08, .05, .11), (62, 0, -4))}
REACH = dict(pole=(.6, .8, .1), f=(.45, -.7, .45), n=(-.2, -.4, -1))
def soar(u): return {**LEAP1, 'hp': (0, 0, .006*sin(u)), 'hr': (0, 1.5*sin(u), 0), 'cr': (-10+1.5*cos(u), 2*sin(u), 0), 'dr': (-50, 3*sin(u), 0), 'fl': .15, 'fr': .15, 'la': la('c', (.31, -.03, .83+.006*sin(u)), **REACH), 'ra': ra('c', (.31, -.03, .83+.006*cos(u)), **REACH),
                     'lf': ft('h', (.07, .06, .10+.006*sin(u)), (64, 0, 4)), 'rf': ft('h', (-.07, .13, .16-.006*sin(u)), (76, 0, -4))}
# The finale: he digs his claws into the tower's foot, rocks it loose, tears it off, walks it round and hurls it. Feet stay planted; the hips lead
# and everything else follows (see LAG). `on` keeps the hands on one spot in the world while the body works.
CLAW = dict(pole=(.9, .3, -.5), f=(-.05, -.35, 1), n=FWD)
def on(p, **k):
    h = k['hp']; q = (p[0], p[1]-h[1], p[2]-h[2]-.05)
    return {**RD, 'fl': .35, 'fr': .35, **k, 'la': la('w', (q[0]-h[0], q[1], q[2]), **CLAW), 'ra': ra('w', (q[0]+h[0], q[1], q[2]), **CLAW)}
STONE = (.15, -.30, .84)
BASE = dict(lf=ft('w', (.15, -.09, .025), (6, 0, 16)), rf=ft('w', (-.16, .10, .025), (10, 0, -30)))
T0 = on(STONE, hp=(0, -.02, -.06), hr=(8, 0, 0), cr=(14, 0, 0), dr=(-6, 0, 0), **BASE)
T1 = on(STONE, hp=(0, .01, -.15), hr=(20, 0, 0), cr=(26, 0, 0), dr=(6, 0, 0), **BASE)
TL = on(STONE, hp=(.055, .0, -.13), hr=(2, 8, 16), cr=(-4, 14, 14), dr=(-14, 12, 10), **BASE)
TR = on(STONE, hp=(-.055, .0, -.12), hr=(2, -8, -18), cr=(-6, -14, -16), dr=(-18, -12, -12), **BASE)
TS = on(STONE, hp=(0, .03, -.19), hr=(26, 0, 0), cr=(30, 0, 0), dr=(26, 0, 0), **BASE)
TP = on(STONE, hp=(0, -.08, -.10), hr=(-10, 0, 0), cr=(-22, 0, 0), dr=(-34, 0, 0), **BASE)
TP2 = on(STONE, hp=(0, -.09, -.05), hr=(-14, 2, 2), cr=(-28, 3, 3), dr=(-42, 4, 0), **BASE)
BACKF = ft('w', (-.15, .20, .025), (14, 0, -34))
TF = on((.15, -.30, .92), hp=(0, .05, -.10), hr=(-4, 0, -4), cr=(-16, 0, -4), dr=(-14, 0, 0), lf=BASE['lf'], rf=BACKF)
RIP = [(0, T0, 'c'), (.22, T1, 'c'), (.62, TL, 'c'), (1.02, TR, 'c'), (1.42, TS, 'c'), (1.62, {**TS, 'hp': (0, .03, -.20)}, 'c'), (1.92, TP, 'c'), (2.08, TP2, 'c'), (2.42, TF, 'c'), (2.8, {**TF, 'hp': (0, .03, -.12)}, 'c')]
# the load goes up on straight arms; two heavy steps bring him round, the knees giving at each one
PALM = dict(pole=(.9, .2, .2), f=(-.1, .35, 1), n=(0, -.9, .4))
def load(y, z, x=.14): return dict(la=la('c', (x, y, z), **PALM), ra=ra('c', (x, y, z), **PALM), fl=.3, fr=.3)
U0 = {**TF, 'hp': (0, .03, -.12)}
U1 = {**RD, **load(-.20, 1.0), 'hp': (-.05, .02, -.09), 'hr': (0, -6, 10), 'cr': (-8, -8, 14), 'dr': (-8, 0, 20), 'pt': (.2, 0), 'lf': ft('w', (.16, -.02, .10), (24, 0, 30)), 'rf': ft('w', (-.15, .10, .025), (10, 0, -20))}
U2 = {**U1, **load(-.15, 1.04), 'hp': (.03, 0, -.15), 'hr': (6, 4, 4), 'cr': (0, 6, 4), 'dr': (0, 0, 14), 'pt': (0, 0), 'lf': ft('w', (.16, -.08, .025), (6, 0, 14)), 'rf': ft('w', (-.15, .11, .025), (16, 0, -24))}
U3 = {**U2, **load(-.12, 1.06), 'hp': (.05, .01, -.08), 'hr': (0, 6, 6), 'cr': (-8, 8, 8), 'dr': (0, 0, 8), 'pt': (0, .2), 'rf': ft('w', (-.16, .06, .10), (28, 0, -10))}
U4 = {**U3, **load(-.10, 1.07), 'hp': (0, .02, -.15), 'hr': (4, 0, -6), 'cr': (-4, 0, -4), 'dr': (4, 0, 0), 'pt': (0, 0), 'rf': ft('w', (-.15, .15, .025), (12, 0, -36))}
HAUL = [(0, U0, 'c'), (.3, U1, 'c'), (.55, U2, 'c'), (.85, U3, 'c'), (1.15, U4, 'c')]
# weight sinks onto the back leg, the body bends like a bow, then hips, chest, arms and head go one after another; he staggers a step after it
W1 = {**U4, **load(-.02, 1.08), 'hp': (-.03, .09, -.14), 'hr': (-8, 0, -18), 'cr': (-26, 0, -22), 'dr': (-4, 0, 6), 'lf': ft('w', (.13, -.12, .07), (4, 0, 6))}
W2 = {**W1, **load(.04, 1.07), 'hp': (-.035, .11, -.15), 'hr': (-10, 0, -20), 'cr': (-34, 0, -26), 'dr': (-2, 0, 10), 'lf': ft('w', (.12, -.22, .10), (-10, 0, 2))}
W3 = {**W2, **load(.03, 1.07), 'hp': (.01, -.03, -.13), 'hr': (0, 0, 4), 'cr': (-26, 0, -8), 'dr': (4, 0, 4), 'lf': ft('w', (.12, -.34, .025), (0, 0, 0)), 'rf': ft('w', (-.15, .15, .025), (30, 0, -26))}
W4 = {**W3, **load(-.20, 1.04), 'hp': (.03, -.17, -.12), 'hr': (18, 0, 16), 'cr': (22, 0, 14), 'dr': (2, 0, 0), 'fl': -.1, 'fr': -.1, 'rf': ft('w', (-.14, .12, .035), (52, 0, -16))}
SPENT = dict(pole=(.7, .7, -.1), f=(.1, -.6, -.8), n=(-.3, .5, -.6))
W5 = {**W4, 'hp': (.03, -.25, -.17), 'hr': (34, 0, 22), 'cr': (58, 0, 24), 'dr': (14, 0, 6), 'la': la('c', (.16, -.28, .66), **SPENT), 'ra': ra('c', (.12, -.30, .62), **SPENT), 'rf': ft('w', (-.13, .02, .08), (58, 0, -10))}
W6 = {**W5, 'hp': (-.03, -.30, -.20), 'hr': (30, 0, -8), 'cr': (50, 0, -14), 'dr': (2, 0, 0), 'la': la('c', (.20, -.18, .58), **SPENT), 'ra': ra('c', (.21, -.10, .56), **SPENT), 'fl': .3, 'fr': .3, 'rf': ft('w', (-.16, -.36, .025), (4, 0, -14)), 'lf': ft('w', (.12, -.34, .025), (18, 0, 6))}
W7 = {**W6, 'hp': (-.01, -.27, -.13), 'hr': (20, 0, -6), 'cr': (32, 0, -8), 'dr': (-2, 0, 0)}
HURL = [(0, U4, 'c'), (.32, W1, 'c'), (.62, W2, 'c'), (.80, W3, 'c'), (.94, W4, 'c'), (1.12, W5, 'c'), (1.42, W6, 'c'), (2.0, W7, 'c'), (2.2, W7, 'c')]
# he coils and springs off the roof
WIND = dict(pole=(.4, 1, 0), f=(.3, .5, -.8), n=(-.8, 0, 0))
V0 = {**W7, 'hp': (0, -.05, -.13), 'lf': ft('w', (.14, -.09, .025), (6, 0, 10)), 'rf': ft('w', (-.14, .0, .025), (8, 0, -12))}
V1 = {**V0, 'hp': (0, .0, -.27), 'hr': (36, 0, 0), 'cr': (56, 0, 0), 'dr': (2, 0, 0), 'la': la('c', (.22, .16, .62), **WIND), 'ra': ra('c', (.22, .16, .62), **WIND), 'lf': ft('w', (.14, -.09, .025), (12, 0, 10)), 'rf': ft('w', (-.14, .0, .025), (14, 0, -12))}
V2 = {**V1, 'pt': (.8, .8), 'hp': (0, -.05, .03), 'hr': (6, 0, 0), 'cr': (-6, 0, 0), 'dr': (-26, 0, 0), 'la': la('c', (.22, -.10, 1.0), **CLAWS), 'ra': ra('c', (.22, -.10, 1.0), **CLAWS), 'lf': ft('w', (.12, -.02, .05), (60, 0, 6)), 'rf': ft('w', (-.12, .04, .05), (62, 0, -6))}
SPRING = [(0, V0, 'c'), (.34, V1, 'c'), (.42, V1, 's'), (.58, V2, 'o'), (.95, soar(0), 's')]
RAGE = [RD, RUL, RD2, RUR, RD, RUL, RD2, RC, RJ, RC, RJ2, RC, RS, RS2, RS, RS2, RD]
RAGE = [(i*BEAT, q, 's' if q in (RS, RS2) else 'o' if q in (RUL, RUR, RJ, RJ2) else 'i') for i, q in enumerate(RAGE)]
# name: (seconds, loop, function of 0..1) or (seconds, False, [(time, pose, easing)]); how it gets there: i a blow that lands, c a slow flowing clip (all of its keys), anything else just passes through
CLIPS = {
    'stance': (1.4, True, guard), 'idle': (6.0, True, idle), 'walk_fwd': (.62, True, walk(1)), 'walk_back': (.7, True, walk(-1)), 'air': (1.2, True, hover), 'victory': (16*BEAT, True, RAGE), 'soar': (4, True, soar),
    'leap': (.5, False, [(0, RD, 's'), (.2, LEAP0, 's'), (.36, {**LEAP0, 'hp': (0, .02, -.255)}, 's'), (.5, LEAP1, 'o')]), 'hands_open_close': (2, True, fists),
    'rip': (2.8, False, RIP), 'turn': (1.15, False, HAUL), 'hurl': (2.2, False, HURL), 'spring': (.95, False, SPRING),
    'emote': (3.8, False, EMOTE), 'bored': (9.3, False, BORED),
    'dash': (.18, False, [(0, GG, 's'), (.07, DASH, 'o'), (.18, DASH, 's')]),
    'step_l': (.2, False, [(0, GG, 's'), (.09, g(hp=(.05, 0, -.09), hr=(8, 12, -24), rf=ft('w', (-.03, .09, .06), (30, 0, -30)), lf=ft('w', (.17, -.12, .025), (0, 0, 0))), 'o'), (.2, GG, 's')]),
    'step_r': (.2, False, [(0, GG, 's'), (.09, g(hp=(-.05, 0, -.09), hr=(8, -12, -24), lf=ft('w', (.03, -.13, .06), (20, 0, -8)), rf=ft('w', (-.18, .10, .025), (10, 0, -40))), 'o'), (.2, GG, 's')]),
    'l1': (.32, False, [(0, GG, 's'), (.07, JAB, 'i'), (.14, JAB, 's'), (.32, GG, 's')]),
    'l2': (.34, False, [(0, GG, 's'), (.035, ELB0, 's'), (.08, ELB, 'i'), (.15, ELB, 's'), (.34, GG, 's')]),
    'l3': (.5, False, [(0, GG, 's'), (.06, UP0, 'o'), (.12, UP1, 'i'), (.24, UP1, 's'), (.36, UP0, 's'), (.5, GG, 's')]),
    'heavy': (.7, False, [(0, GG, 's'), (.10, K0, 's'), (.19, KT, 'a'), (.25, K1, 'l'), (.34, K2, 'o'), (.37, K2, 's'), (.52, K3, 's'), (.7, GG, 's')]),
    'air_attack': (.44, False, [(0, AIR, 's'), (.08, DIVE, 'i'), (.32, DIVE, 's'), (.44, AIR, 's')]),
    'rush': (1.1, False, [(0, GG, 's'), (.2, R0, 's'), (.26, R0, 's'), (.33, R1, 'o'), (.46, R1, 's'), (.55, RUP, 's'), (.63, R2, 'i'), (.76, R2, 's'), (1.1, GG, 's')]),
    'block': (.1, False, [(0, GG, 's'), (.1, BLOCK, 'o')]),
    'hit': (.4, False, [(0, GG, 's'), (.06, HIT, 'o'), (.16, HIT, 's'), (.4, GG, 's')]),
    'launched': (.5, False, [(0, HIT, 's'), (.16, LAUNCH, 'o'), (.5, {**LAUNCH, 'hr': (-58, 0, -10), 'cr': (-74, 0, -6)}, 's')]),
    'down': (.3, False, [(0, LAUNCH, 's'), (.12, DOWN, 'i'), (.2, {**DOWN, 'hp': (0, -.10, -.385)}, 's'), (.3, DOWN, 's')]),
    'getup': (.45, False, [(0, DOWN, 's'), (.22, RISE, 's'), (.45, GG, 's')]),
}
SHOTS = {'stance': (0, .35), 'idle': (0,), 'walk_fwd': (.1, .4), 'dash': (.1,), 'air': (0,), 'l1': (.1,), 'l2': (.1,), 'l3': (.06, .16), 'heavy': (.15, .28), 'air_attack': (.15,), 'rush': (.25, .4, .66), 'block': (.1,), 'hit': (.1,), 'launched': (.3,), 'down': (.3,), 'getup': (.22,), 'victory': (0, .22, 1.5, 1.72, 2.6), 'soar': (0,), 'rip': (.22, .62, 1.02, 1.6, 2.08, 2.5), 'turn': (.3, .55, .85, 1.15), 'hurl': (.32, .62, .8, .94, 1.12, 1.42, 2.0), 'spring': (.38, .58), 'leap': (.3, .5), 'bored': (.6, 2.6, 5.9), 'emote': (.5, .8, .97, 2.05, 2.26)}
# more moves: the ways to get about for everybody, then a fighting style that replaces his own (scripts/styles)
def use(name):
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'styles', name+'.py'); exec(compile(open(f, encoding='utf8').read(), f, 'exec'), globals())
use('movement'); use('ranged'); use('combat')
strings(GG, k1=round_kick(GG, .34), k2=round_kick(GG, .60, 4), heavy=round_kick(GG, .78, 8))
if STYLE: use(STYLE)
if ONLY: CLIPS = {n: c for n, c in CLIPS.items() if n in ONLY}
LIMBS = ('la', 'ra', 'lf', 'rf')
# in flowing clips the hips lead and the rest trails behind, seconds
LAG = {'cr': .03, 'dr': .07, 'la': .05, 'ra': .055, 'fl': .05, 'fr': .05}
def flow(keys, t):
    """A curve through all the keys. A part that is the same in two neighbours rests there, so planted feet and gripping hands stay put."""
    out = {}
    for n in keys[0][1]:
        s = min(max(t-LAG.get(n, 0), 0), keys[-1][0]); i = next(i for i in range(len(keys)-1) if s <= keys[i+1][0]+1e-6)
        (t1, a, _), (t2, b, _) = keys[i], keys[i+1]; h = t2-t1; u = (s-t1)/h; w = {}
        def add(k, x): w[k] = w.get(k, 0)+x
        add(i, 2*u**3-3*u*u+1); add(i+1, 3*u*u-2*u**3)
        for k, f in ((i, u**3-2*u*u+u), (i+1, u**3-u*u)):
            if 0 < k < len(keys)-1 and keys[k-1][1][n] != keys[k][1][n] != keys[k+1][1][n]:
                m = f*h/(keys[k+1][0]-keys[k-1][0]); add(k+1, m); add(k-1, -m)
        P = [(x, keys[k][1][n]) for k, x in w.items()]
        if n in LIMBS: out[n] = [(x, q) for x, q in P if abs(x) > 1e-6]
        elif isinstance(a[n], tuple): out[n] = tuple(sum(x*q[j] for x, q in P) for j in range(len(a[n])))
        else: out[n] = sum(x*q for x, q in P)
    return out
# in a strike it is the other way round: the fist is on time and the hips and chest are ahead of it, the head comes last. Seconds, at the middle of the clip
LEAD = {'hp': .016, 'hr': .020, 'cr': .010, 'dr': -.018}
def onward(a, b, k):
    """A little further the way he was going, from a through b. Planted feet and gripping hands stay."""
    far = lambda x, y: tuple(q+(q-p)*k for p, q in zip(x, y)); q = {}
    for n in b:
        if n in LIMBS: q[n] = (b[n][0], far(a[n][1], b[n][1]), *b[n][2:]) if a[n][0] == b[n][0] and not (n in ('lf', 'rf') and b[n][0] == 'w') else b[n]
        elif n in ('hp', 'pt', 'fl', 'fr'): q[n] = b[n]
        else: q[n] = far(a[n], b[n])
    return q
READY = {}
def ready_keys(src, loop, dur):
    """No pose is held dead still: a hold drifts on. In a loop the curve knows what comes before the start and after the end."""
    if id(src) in READY: return READY[id(src)]
    ks = [(src[0][0], src[0][1], src[0][2])]
    for i in range(1, len(src)):
        t, p, e = src[i]
        if p == src[i-1][1] and i > 1 and i < len(src)-1: p = onward(ks[-2][1], ks[-1][1], .06 if t-src[i-1][0] < .3 else .03)
        ks.append((t, p, e))
    if loop: ks = [(ks[-2][0]-dur, *ks[-2][1:])]+ks+[(ks[1][0]+dur, *ks[1][1:])]
    READY[id(src)] = ks; return ks
def strike(src, t, loop, dur):
    """One curve through all the keys, with speed carried through each of them. 'i' marks a blow that lands: it arrives at full speed and is stopped by what it hits."""
    keys = ready_keys(src, loop, dur); out = {}; bump = 0 if loop else math.sin(math.pi*min(1, max(0, t/dur)))*min(1, dur/.5)
    for n in keys[0][1]:
        s = t if loop else min(max(t+LEAD.get(n, 0)*bump, 0), dur); i = next((i for i in range(len(keys)-1) if s <= keys[i+1][0]+1e-6), len(keys)-2)
        (t1, a, _), (t2, b, e2) = keys[i], keys[i+1]; h = t2-t1; u = (s-t1)/h; w = {}
        def add(k, x): w[k] = w.get(k, 0)+x
        add(i, 2*u**3-3*u*u+1); add(i+1, 3*u*u-2*u**3)
        for k, f in ((i, u**3-2*u*u+u), (i+1, u**3-u*u)):
            if k == i+1 and e2 == 'i' and a[n] != b[n]: add(i+1, 1.25*f); add(i, -1.25*f); continue
            if 0 < k < len(keys)-1 and keys[k-1][1][n] != keys[k][1][n] != keys[k+1][1][n]:
                m = f*h/(keys[k+1][0]-keys[k-1][0])*(.45 if keys[k][2] == 'i' else 1); add(k+1, m); add(k-1, -m)
        P = [(x, keys[k][1][n]) for k, x in w.items()]
        if n in LIMBS:
            if n in ('lf', 'rf') and a[n][0] == b[n][0] == 'w' and max(a[n][1][2], b[n][1][2]) < .05:       # he steps, he does not skate
                up = min(.03, .28*math.dist(a[n][1][:2], b[n][1][:2]))*math.sin(math.pi*min(1, max(0, u)))
                if up > 1e-4: P = [(x, (q[0], (q[1][0], q[1][1], q[1][2]+up), *q[2:])) for x, q in P]
            out[n] = [(x, q) for x, q in P if abs(x) > 1e-6]
        elif isinstance(a[n], tuple): out[n] = tuple(sum(x*q[j] for x, q in P) for j in range(len(a[n])))
        else: out[n] = sum(x*q for x, q in P)
    return out
def sample(c, t):
    dur, loop, src = c
    if callable(src): p = src(t/dur); return {**p, **{n: [(1, p[n])] for n in LIMBS}}
    return flow(src, t) if all(k[2] == 'c' for k in src) else strike(src, t, loop, dur)
last = {}; FAST = 32
def turns(k):
    """-> what every bone does in this pose, next to the frame before: {bone: rotation}, place of the hips"""
    A, off = solve(k); out = {}
    for n in NAMES:
        q = A[n].to_quaternion(); p = PARENT[n]; loc = (A[p].to_quaternion().inverted() @ q) if p else q; b = rig.pose.bones[n]; q = RQ[n].inverted() @ loc @ RQ[n]
        if n in last and last[n].dot(q) < 0: q.negate()
        last[n] = q; out[n] = q
        if not p: at = RQ[n].inverted() @ off
    return out, at
def calm(frames):
    """No joint turns more than FAST degrees from one frame to the next: what is too much is shared out over the frames around it. First and last stay."""
    for n in NAMES:
        Q_ = [f[0][n] for f in frames]
        for _ in range(200):
            busy = False
            for i in range(len(Q_)-1):
                a = math.degrees(Q_[i].rotation_difference(Q_[i+1]).angle); a = min(a, 360-a)
                if a <= FAST+.5: continue
                busy = True; s = (a-FAST)/a; lo, hi = i > 0, i+1 < len(Q_)-1; p, q = Q_[i].copy(), Q_[i+1].copy()
                if lo: Q_[i] = p.slerp(q, s*(.5 if hi else 1))
                if hi: Q_[i+1] = q.slerp(p, s*(.5 if lo else 1))
            if not busy: break
        for f, q in zip(frames, Q_): f[0][n] = q

for b in rig.pose.bones: b.rotation_mode = 'QUATERNION'
ad = rig.animation_data_create()
if DEBUG:
    os.makedirs(DEBUG, exist_ok=True); sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'; sc.render.resolution_x = sc.render.resolution_y = 420
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (.4, .41, .45); sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    for o in sc.objects:
        if o.type == 'MESH' and o is not body: o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=3)
    def shot(name, az, tgt=(0, -.05, .5), scale=1.25, el=6):
        r, e = R(az), R(el); cam.location = V(tgt)+5*V((math.sin(r)*math.cos(e), -math.cos(r)*math.cos(e), math.sin(e))); cam.rotation_euler = (math.pi/2-e, 0, r); cam.data.ortho_scale = scale
        sc.render.filepath = os.path.join(DEBUG, name+'.png'); bpy.ops.render.render(write_still=True)
for name, c in CLIPS.items():
    act = bpy.data.actions.new(name); act.use_fake_user = True; ad.action = act; last.clear(); TWIST.clear(); n = round(c[0]*FPS)
    if c[1]: turns(sample(c, c[0]*(n-1)/n))                                       # a loop goes on from its own end
    frames = [turns(sample(c, c[0]*f/n)) for f in range(n+1)]; calm(frames)
    for f, (q, at) in enumerate(frames):
        for b in rig.pose.bones:
            b.rotation_quaternion = q[b.name]
            if b.name == 'Hips': b.location = at
            b.keyframe_insert('rotation_quaternion', frame=f+1)
            if b.name == 'Hips': b.keyframe_insert('location', frame=f+1)
    if DEBUG:
        for i, t in enumerate(SHOTS.get(name, ())):
            sc.frame_set(1+round(t*FPS)); shot(f'{name}_{i}_a', 65); shot(f'{name}_{i}_b', -35)
        if name == 'hands_open_close':
            for i, t in enumerate((0, .5, 1)):
                sc.frame_set(1+round(t*FPS)); shot(f'hand_{i}_a', 20, (.08, -.2, .76), .34); shot(f'hand_{i}_b', 110, (.08, -.2, .76), .34)
    tr = ad.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 1, act); tr.mute = True; ad.action = None
    if hasattr(st, 'action_slot') and st.action_slot is None: st.action_slot = act.slots[0]
for b in rig.pose.bones: b.matrix_basis = Matrix.Identity(4)
for o in list(sc.objects):
    if o not in (rig, body): bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=OUT); log('bones', len(NAMES), 'clips', len(CLIPS), 'wrote', OUT)
