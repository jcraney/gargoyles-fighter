"""Cut Tarn's one-piece model (wings and tail attached) into Body, Wing_L, Wing_R and Tail, and close the holes.

  blender -b --python scripts/cut_tarn.py -- --src assets/models-src/tarn/full2/graded.glb --struts scripts/tarn_struts.json --out assets/models-src/tarn/parts.glb

The parts stay exactly where they were, so the seams line up. Sizes become body heights (top of the horns = 1), feet on Z = 0, facing -Y, his left +X.
wing_joints.json (next to --out) tells add_extra_bones.py where the wing's bones are. cape.ts needs the wing seen flat, stored in uv1 / uv2.
The cut lines below are in the source model's own units (whole model 1 tall), read off horizontal slices.
"""
import bpy, bmesh, sys, os, json
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree
argv = sys.argv[sys.argv.index('--')+1:]
def arg(n, d=None): return argv[argv.index(n)+1] if n in argv else d
OUT = os.path.abspath(arg('--out'))
# across his left wing's root at each height, from behind to in front, just clear of his back: z, x y behind, x y in front
SEAM = np.array([(.660, .060, -.085, .070, -.110), (.700, .086, -.083, .094, -.100), (.720, .097, -.078, .105, -.096), (.740, .114, -.070, .1205, -.087),
                 (.760, .121, -.066, .1275, -.087), (.772, .100, -.070, .1285, -.090), (.782, .082, -.080, .128, -.0945), (.788, .090, -.0965, .120, -.0993), (.792, .070, -.097, .135, -.101), (.800, .070, -.094, .135, -.102)])
# the tail where it leaves the shorts: z, y of the seat, y of the tail's middle, its radius
TAIL_ROOT = np.array([(.40, -.20, -.072, .040), (.43, -.140, -.086, .038), (.44, -.135, -.090, .0365), (.447, -.124, -.093, .034), (.455, -.107, -.096, .032), (.47, -.0975, -.098, .025), (.485, -.0955, -.099, .021), (.50, -.094, -.10, .02)])
INTO = 0
STRUTS = json.load(open(arg('--struts'))) if arg('--struts') else None

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath(arg('--src')))
o = next(x for x in bpy.data.objects if x.type == 'MESH'); w = o.matrix_world.copy(); o.parent = None; o.matrix_world = Matrix.Identity(4); o.data.transform(w)
me = o.data; n = np.empty(len(me.loops)*3); me.corner_normals.foreach_get('vector', n)
a = me.attributes.new('n0', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', n)
bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-6)

def wing_f(sg):
    def f(p):
        x, y, z = p.x*sg, p.y, p.z; ix, iy, ox, oy = (np.interp(z, SEAM[:, 0], SEAM[:, k]) for k in (1, 2, 3, 4))
        dx, dy = ox-ix, oy-iy; l = (dx*dx+dy*dy)**.5; return (-(x-ix)*dy+(y-iy)*dx)/l-INTO                 # to the outside and back of the seam line
    def near(p):                                                    # not past the armpit, or it would cut the arm too
        if not (.665 < p.z < .815 and .04 < p.x*sg and -.125 < p.y < -.045): return False
        ix, iy, ox, oy = (np.interp(p.z, SEAM[:, 0], SEAM[:, k]) for k in (1, 2, 3, 4)); l = ((ox-ix)**2+(oy-iy)**2)**.5
        return ((p.x*sg-ix)*(ox-ix)+(p.y-iy)*(oy-iy))/l < l+(.018 if p.z > .764 else .0015)
    return f, near
def tail_f(p):
    seat, mid, r = (np.interp(p.z, TAIL_ROOT[:, 0], TAIL_ROOT[:, k]) for k in (1, 2, 3)); return min(p.y-seat-.0015, .484-p.z, r-((p.x+.002)**2+(p.y-mid)**2)**.5)
def split(f, near):
    val = {v: f(v.co) for v in bm.verts if near(v.co)}; val = {v: (x if abs(x) > 2e-5 else 2e-5) for v, x in val.items()}; new = []
    for e in [e for e in bm.edges if e.verts[0] in val and e.verts[1] in val]:
        p, q = e.verts; x, y = val[p], val[q]
        if (x < 0) != (y < 0): _, v = bmesh.utils.edge_split(e, p, x/(x-y)); new.append(v)
    ns = set(new)
    for fc in {fc for v in new for fc in v.link_faces}:
        c = [v for v in fc.verts if v in ns]
        if len(c) == 2 and not bm.edges.get(c): bmesh.utils.face_split(fc, c[0], c[1])
    cut = [e for v in new for e in v.link_edges if e.other_vert(v) in ns]; return list(set(cut))
lay = bm.edges.layers.int.new('seam'); gi = bm.faces.layers.int.new('part')
for f, near in (wing_f(1), wing_f(-1), (tail_f, lambda p: .425 < p.z < .505 and abs(p.x) < .05 and -.145 < p.y < -.03)):
    c = split(f, near); ct = {}; [ct.__setitem__(v, ct.get(v, 0)+1) for e in c for v in e.verts]; print('[cut] seam edges', len(c), 'loose ends', [tuple(round(x, 3) for x in v.co) for v, k in ct.items() if k == 1])
    for e in c: e[lay] = 1
def flood(start):
    seen, st = {start}, [start]
    while st:
        fc = st.pop()
        for e in fc.edges:
            if e[lay]: continue
            for g in e.link_faces:
                if g not in seen: seen.add(g); st.append(g)
    return seen
def at(p): p = Vector(p); return min(bm.faces, key=lambda f: (f.calc_center_median()-p).length)
bm.faces.ensure_lookup_table(); fs = list(bm.faces); C = np.array([f.calc_center_median() for f in fs])
low = {s: fs[int(np.argmin(np.where(C[:, 0]*s > .33, C[:, 2], 9)))] for s in (1, -1)}                       # wing skin far out and low
tip = fs[int(np.argmax(C[:, 1]))]                                                                        # the tail reaches furthest back
sets = {'Wing_L': flood(low[1]), 'Wing_R': flood(low[-1]), 'Tail': flood(tip)}
taken = set().union(*sets.values()); sets['Body'] = set(fs)-taken
for k, v in sets.items(): print('[cut]', k, len(v), 'faces')
if sum(len(v) for v in sets.values()) != len(fs): sys.exit('[cut] STOPPED: two parts are still joined')
names = list(sets)
for k, v in sets.items():
    for f in v: f[gi] = names.index(k)
bm.to_mesh(me); bm.free()
z = [p.co for p in me.vertices if abs(p.co.x) < .09 and p.co.z > .8]; TOP = max(p.z for p in z)
torso = [p.co.y for p in me.vertices if abs(p.co.x) < .03 and .52 < p.co.z < .56]; MID = (min(torso)+max(torso))/2
K = 1/TOP; FIT = Matrix.Scale(K, 4) @ Matrix.Translation((0, -MID, 0)); print('[cut] body height %.4f of the model, torso centre y %.4f' % (TOP, MID))

parts = {}
for i, name in enumerate(names):
    q = o.copy(); q.data = me.copy(); q.name = q.data.name = name; bpy.context.scene.collection.objects.link(q); parts[name] = q
    b = bmesh.new(); b.from_mesh(q.data); g = b.faces.layers.int['part']; bmesh.ops.delete(b, geom=[f for f in b.faces if f[g] != i], context='FACES')
    uv, n0 = b.loops.layers.uv[0], b.loops.layers.float_vector['n0']; el = b.edges.layers.int['seam']
    rim = [e for e in b.edges if e[el] and len(e.link_faces) == 1]; ends = {}
    for e in rim:
        for v in e.verts: ends.setdefault(v, []).append(e)
    left = set(rim)
    while left:                                                     # a shallow lid on every hole
        e = left.pop(); loop = [*e.verts]; 
        while True:
            nx = next((x for x in ends[loop[-1]] if x in left), None)
            if not nx: break
            left.discard(nx); loop.append(nx.other_vert(loop[-1]))
        if loop[0] is loop[-1]: loop.pop()
        if len(loop) < 3: continue
        c = sum((v.co for v in loop), Vector())/len(loop); cv = b.verts.new(c); src = loop[0].link_loops[0][uv].uv.copy()
        for p, r in zip(loop, loop[1:]+loop[:1]):
            e2 = b.edges.get((p, r)); order = (r, p, cv)
            if e2 and e2.link_loops and e2.link_loops[0].vert is r: order = (p, r, cv)
            try: f = b.faces.new(order)
            except ValueError: continue
            f.normal_update(); f.material_index = 0
            for l in f.loops: l[uv].uv = src; l[n0] = f.normal
    if name.startswith('Wing'):                                     # small enough triangles for the skin to ripple
        for _ in range(6):
            es = [e for e in b.edges if e.calc_length() > .019]
            if not es: break
            bmesh.ops.subdivide_edges(b, edges=es, cuts=1); bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 3])
    for f in b.faces: f.smooth = True
    b.to_mesh(q.data); b.free(); q.data.transform(FIT)
    m = q.data; v = np.empty(len(m.loops)*3); m.attributes['n0'].data.foreach_get('vector', v); v = v.reshape(-1, 3); v /= np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)
    if name.startswith('Wing'):
        P = np.empty(len(m.vertices)*3); m.vertices.foreach_get('co', P); P = P.reshape(-1, 3); sg = 1 if name.endswith('L') else -1
        kd = KDTree(len(P)); [kd.insert((p[0], 0, p[2]), j) for j, p in enumerate(P)]; kd.balance()
        thick = np.array([np.clip(p[1]-np.mean([P[h[1], 1] for h in kd.find_range((p[0], 0, p[2]), .009)]), -.02, .02) for p in P])
        vi = np.empty(len(m.loops), int); m.loops.foreach_get('vertex_index', vi)
        for nm, u in (('flat_xz', np.stack([P[vi, 0]*sg, P[vi, 2]], 1)), ('flat_depth', np.stack([thick[vi], np.zeros(len(vi))], 1))): m.uv_layers.new(name=nm).data.foreach_set('uv', u.ravel())
        m.uv_layers.active_index = 0
    for x in ('n0', 'seam', 'part'):
        if x in m.attributes: m.attributes.remove(m.attributes[x])
    m.normals_split_custom_set([tuple(x) for x in v]); P = np.array([x.co for x in m.vertices]); print('[cut]', name, P.min(0).round(3), P.max(0).round(3), len(m.polygons), 'faces')
bpy.data.objects.remove(o)
if STRUTS:                                                          # (x, height) on the left wing -> points in the middle of the skin
    P = np.array([x.co for x in parts['Wing_L'].data.vertices])
    def deep(x, z): d = np.hypot(P[:, 0]-x, P[:, 2]-z); return float(P[np.argsort(d)[:30], 1].mean())
    json.dump({k: [(x, deep(x, z), z) for x, z in v] for k, v in STRUTS.items()}, open(os.path.join(os.path.dirname(OUT), 'wing_joints.json'), 'w'), indent=1)
bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in parts.values()]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP'); print('[cut] wrote', OUT, os.path.getsize(OUT))
