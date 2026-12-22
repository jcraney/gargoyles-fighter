"""Put Tarn together from his separately generated body, wing and tail.

  blender -b --python scripts/assemble_tarn.py -- --src assets/models-src/tarn/parts_graded --out assets/models-src/tarn/parts.glb [--shots <prefix>]

Sizes and positions are measured from his reference sheet (assets/turnarounds/tarn), in fractions of body height.
Result: objects Body, Wing_L, Wing_R, Tail; faces -Y in Blender, his left is +X, feet on Z = 0.
Tripo's wing is a flat sheet. bow() curves it like a gargoyle's (one long arc, forearm upright, tips coming back to the heels), and wing_joints.json (next to --out) tells add_extra_bones.py where its struts are.
"""
import bpy, sys, os, math, json
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d=None): return argv[argv.index(n) + 1] if n in argv else d
SRC, OUT, SHOTS = arg('--src'), os.path.abspath(arg('--out')), arg('--shots')
WING_BOX = dict(x0=0.038, x1=0.428, z0=0.008, z1=1.076)      # his left wing, seen from the front
WING_SWEEP = 24                                              # degrees: wings angled back
# the wing's own bones, traced on the flat model seen from the front: (x, z)
STRUTS = {'Arm': [(0.058, 0.819), (0.181, 0.876), (0.212, 0.989)],
          'F1': [(0.212, 0.989), (0.382, 0.804), (0.424, 0.543), (0.399, 0.301), (0.358, 0.119), (0.322, 0.019)],
          'F2': [(0.212, 0.989), (0.301, 0.792), (0.316, 0.64), (0.307, 0.502)],
          'F3': [(0.212, 0.989), (0.224, 0.852), (0.207, 0.725), (0.192, 0.628)]}                # no drawn bone here: a hidden one, so the inner skin can fold too
# curves, as slopes in degrees (positive leads backward): outward from the shoulder, down from the shoulder, up from the shoulder
ACROSS = [(0, 0), (.05, 32), (.16, 20), (.30, -12), (.46, -42), (.66, -62)]
DOWNWARD = [(0, 0), (.12, 14), (.30, 8), (.48, -12), (.66, -26), (.85, -34)]
UPWARD = [(0, 0), (.08, 6), (.20, -14), (.34, -30)]
WIDER = 1.22                                                 # the flat sheet is narrow, and a curve takes up width
WING_TRIS = 15000
BILLOW = .02                                                 # how far the skin puffs out between two fingers
CLAW_TURN = -70                                              # degrees: the wrist claw hooks forward and a little inward
bpy.ops.wm.read_factory_settings(use_empty=True)

def co(o):
    a = np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def load(name, obj):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.abspath(os.path.join(SRC, name + '.glb')))
    new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; w = o.matrix_world.copy(); o.parent = None; o.matrix_world = Matrix.Identity(4)
    o.data.transform(w)                                          # exports from Tripo's website already face -Y
    for x in new:
        if x is not o and x.name in bpy.data.objects: bpy.data.objects.remove(x)
    o.name = o.data.name = obj; return o
move = lambda o, m: (o.data.transform(m), o.data.update())

body = load('body', 'Body'); P = co(body); s = 1/np.ptp(P[:, 2])
move(body, Matrix.Scale(s, 4) @ Matrix.Translation((0, 0, -P[:, 2].min()))); P = co(body)
def back(z, x, r=0.02):
    m = (np.abs(P[:, 2]-z) < r) & (np.abs(P[:, 0]-x) < r); return float(P[m][:, 1].max())

import bmesh
wing = load('wing', 'Wing_L'); W = co(wing)
b = WING_BOX; k = (b['z1']-b['z0'])/np.ptp(W[:, 2])
print('[tarn] wing width: sheet %.3f, model %.3f' % (b['x1']-b['x0'], np.ptp(W[:, 0])*k))
move(wing, Matrix.Translation((b['x0'], 0, b['z0'])) @ Matrix.Scale(k, 4) @ Matrix.Translation((-W[:, 0].min(), 0, -W[:, 2].min()))); W = co(wing)
root = W[W[:, 0] < b['x0']+0.06].mean(0); y = back(root[2], 0.06)
def ramp(table):
    """Integrate a slope table: distance -> (distance along the axis, distance backward, angle)."""
    s = np.linspace(0, table[-1][0]*1.2, 400); a = np.radians(np.interp(s, *zip(*table))); ds = s[1]
    go = lambda f: np.concatenate([[0], np.cumsum((f[1:]+f[:-1])/2*ds)]); X, N = go(np.cos(a)), go(np.sin(a))
    return lambda q: (np.interp(q, s, X), np.interp(q, s, N), np.interp(q, s, a))
across, downward, upward = ramp(ACROSS), ramp(DOWNWARD), ramp(UPWARD); RZ = STRUTS['Arm'][0][1]
sm = lambda t: (lambda c: c*c*(3-2*c))(np.clip(t, 0, 1)); cs = math.cos(math.radians(WING_SWEEP))
LINES = {k: np.array([(x, z) for x, z in v]) for k, v in STRUTS.items()}
def strut_dist(p):
    best = np.full(len(p), 9.)
    for L in LINES.values():
        for a, b_ in zip(L, L[1:]):
            ab = b_-a; t = np.clip((p-a)@ab/(ab@ab), 0, 1); best = np.minimum(best, np.linalg.norm(p-(a+t[:, None]*ab), axis=1))
    return best
def refine(o, longest=.012):
    """Split the big triangles where the wing is flat, or the curve shows facets."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    for _ in range(8):
        es = [e for e in bm.edges if e.calc_length() > longest]
        if not es: break
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(o.data); bm.free()
refine(wing); W = co(wing)
def bow(p):
    p = p.copy(); c = LINES['Arm'][2]; near = (np.abs(p[:, 0]-c[0]) < .1); y0 = p[near & (np.abs(p[:, 2]-c[1]) < .02), 1].mean() if len(p) > 50 else 0
    if len(p) > 50:
        t = math.radians(CLAW_TURN)*sm((p[:, 2]-c[1]+np.maximum(p[:, 0]-c[0], 0)*1.09+.004)/.012)*near; dx, dy = p[:, 0]-c[0], p[:, 1]-y0
        p[:, 0], p[:, 1] = c[0]+dx*np.cos(t)-dy*np.sin(t), y0+dx*np.sin(t)+dy*np.cos(t)
    u, w, s = np.maximum(p[:, 0]-root[0], 0), p[:, 1]-root[1], RZ-p[:, 2]
    w = w+BILLOW*sm((strut_dist(p[:, [0, 2]])-.008)/.055)*sm(u/.06)*sm((STRUTS['Arm'][2][1]-.016-p[:, 2])/.04)
    X, N, a = across(u*(1+(WIDER-1)*sm(u/.10))); x = np.where(p[:, 0] < root[0], p[:, 0], root[0]+X-w*np.sin(a)); n = N+w*np.cos(a)
    dz, dn, _ = downward(np.maximum(s, 0)); uz, un, _ = upward(np.maximum(-s, 0)); k = sm(u/.12)
    z = np.where(s > 0, RZ-(s+(dz-s)*k), RZ+(-s+(uz+s)*k)); return np.stack([x, root[1]+n+k*(dn+un), z], 1)
def skin_y(q):
    d = np.linalg.norm(W[:, [0, 2]]-q, axis=1); return W[np.argsort(d)[:25], 1].mean()
JOINTS = {k: bow(np.array([(x, skin_y((x, z)), z) for x, z in L])) for k, L in LINES.items()}
# keep the flat drawing with the mesh: cape.ts needs it to lay the wing round him as a cloak. flat = (x, height), depth = (thickness, 0)
from mathutils.kdtree import KDTree
kd = KDTree(len(W)); [kd.insert((p[0], 0, p[2]), i) for i, p in enumerate(W)]; kd.balance()
thick = np.array([p[1]-W[[h[1] for h in kd.find_n((p[0], 0, p[2]), 40)], 1].mean() for p in W])
unsweep = W[:, 0]
at_ = wing.data.attributes.new('flat', 'FLOAT_VECTOR', 'POINT'); at_.data.foreach_set('vector', np.stack([unsweep, W[:, 2], thick], 1).ravel())
B = bow(W); wing.data.vertices.foreach_set('co', B.ravel()); wing.data.update()
bm = bmesh.new(); bm.from_mesh(wing.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)      # shade across the texture seams
for f in bm.faces: f.smooth = True
for ed in bm.edges: ed.smooth = True
bm.to_mesh(wing.data); bm.free(); bpy.ops.object.select_all(action='DESELECT'); wing.select_set(True); bpy.context.view_layer.objects.active = wing
if wing.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
fl = np.empty(len(wing.data.vertices)*3); wing.data.attributes['flat'].data.foreach_get('vector', fl); fl = fl.reshape(-1, 3); vi = np.empty(len(wing.data.loops), int); wing.data.loops.foreach_get('vertex_index', vi)
for name, uv in (('flat_xz', fl[vi][:, [0, 1]]), ('flat_depth', np.stack([fl[vi][:, 2], np.zeros(len(vi))], 1))):
    wing.data.uv_layers.new(name=name).data.foreach_set('uv', uv.ravel())
wing.data.attributes.remove(wing.data.attributes['flat']); wing.data.uv_layers.active_index = 0
# bent at full detail; now make it light and keep the detailed shading. A little plumper first, or the back pokes through the front
nn = np.empty(len(wing.data.vertices)*3); wing.data.vertices.foreach_get('normal', nn); wing.data.vertices.foreach_set('co', (co(wing)+nn.reshape(-1, 3)*.0016).ravel()); wing.data.update()
hi = wing.copy(); hi.data = wing.data.copy(); bpy.context.scene.collection.objects.link(hi)
md = wing.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, WING_TRIS/len(wing.data.polygons)); md.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
# shading: average the detailed normals around each corner, only from skin that faces the same way (front and back lie almost on top of each other)
hp, hn = co(hi), np.empty(len(hi.data.vertices)*3); hi.data.vertices.foreach_get('normal', hn); hn = hn.reshape(-1, 3)
kd = KDTree(len(hp)); [kd.insert(q, i) for i, q in enumerate(hp)]; kd.balance(); ln = [None]*len(wing.data.loops); lp = co(wing)
for pl in wing.data.polygons:
    fn = np.array(pl.normal)
    for li in pl.loop_indices:
        ids = [h[1] for h in kd.find_n(lp[wing.data.loops[li].vertex_index], 60)]; nn = hn[ids]; keep = nn[nn @ fn > .35]; q = keep.mean(0) if len(keep) else fn; ln[li] = q/np.linalg.norm(q)
wing.data.normals_split_custom_set(ln)
print('[tarn] wing triangles', len(hi.data.polygons), '->', len(wing.data.polygons)); bpy.data.objects.remove(hi)
PLACE = Matrix.Translation((0, y-0.012, 0)) @ Matrix.Translation((root[0], 0, 0)) @ Matrix.Rotation(math.radians(WING_SWEEP), 4, 'Z') @ Matrix.Translation((-root[0], -root[1], 0))
json.dump({k: [list(PLACE @ Vector(p)) for p in v] for k, v in JOINTS.items()}, open(os.path.join(os.path.dirname(OUT), 'wing_joints.json'), 'w'), indent=1)
move(wing, Matrix.Translation((0, y-0.012, 0)) @ Matrix.Translation((root[0], 0, 0)) @ Matrix.Rotation(math.radians(WING_SWEEP), 4, 'Z') @ Matrix.Translation((-root[0], -root[1], 0)))
wr = wing.copy(); wr.data = wing.data.copy(); wr.name = wr.data.name = 'Wing_R'; bpy.context.scene.collection.objects.link(wr)
side_n = {(pl.index, wing.data.loops[li].vertex_index): tuple(wing.data.corner_normals[li].vector) for pl in wing.data.polygons for li in pl.loop_indices}
wr.data.transform(Matrix.Diagonal((-1, 1, 1, 1))); wr.data.flip_normals(); ln = [None]*len(wr.data.loops)
for pl in wr.data.polygons:
    for li in pl.loop_indices: q = side_n[pl.index, wr.data.loops[li].vertex_index]; ln[li] = (-q[0], q[1], q[2])
wr.data.normals_split_custom_set(ln)

# The tail. Tripo's was a flat slab with a groove painted down each edge in dozens of patches, so this is a clean round one:
# (x, distance behind his seat, z, radius) from inside the body to the tip. It leaves the lower back, sweeps out behind him and lifts at the end.
TAIL = [(0, -.060, .560, .050), (0, -.010, .535, .049), (0, .045, .490, .045), (.002, .090, .420, .040), (.008, .130, .335, .035), (.018, .178, .250, .030),
        (.026, .240, .180, .0255), (.024, .315, .137, .021), (.010, .395, .122, .0165), (-.014, .470, .130, .012), (-.040, .535, .155, .0082), (-.058, .580, .184, .0036)]
SKIN_TOP, SKIN_SIDE, SKIN_UNDER = (76, 65, 100), (92, 80, 118), (112, 99, 136)               # the slate violet of grade_tarn.py

def make_tail(rings=72, sides=20):
    K = np.array(TAIL, float); K[:, 1] += back(.53, 0.0); n = len(K); E = np.vstack([2*K[0]-K[1], K, 2*K[-1]-K[-2]]); C = []
    for t in np.linspace(0, n-1, rings):                         # smooth curve through the points
        a = min(int(t), n-2); f = t-a; q = E[a:a+4]; C.append(.5*(2*q[1]+(q[2]-q[0])*f+(2*q[0]-5*q[1]+4*q[2]-q[3])*f*f+(3*q[1]-q[0]-3*q[2]+q[3])*f**3))
    C = np.array(C); P, R = C[:, :3], np.maximum(C[:, 3], .003); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.cross(d, (0, 0, 1.)); side[np.linalg.norm(side, axis=1) < .2] = (-1, 0, 0); side *= -np.sign(side[:, :1]+1e-9); side /= np.linalg.norm(side, axis=1, keepdims=True); up = np.cross(side, d)
    up *= np.sign((up*np.array([0, 1., .6])).sum(1))[:, None]    # the back of the tail faces up and away from him
    ang = np.arange(sides)/sides*2*math.pi; V = (P[:, None]+R[:, None, None]*(np.cos(ang)[None, :, None]*up[:, None]+np.sin(ang)[None, :, None]*side[:, None]*.94)).reshape(-1, 3)
    F = [(r*sides+i, r*sides+(i+1) % sides, (r+1)*sides+(i+1) % sides, (r+1)*sides+i) for r in range(rings-1) for i in range(sides)]
    me = bpy.data.meshes.new('Tail'); me.from_pydata([tuple(v) for v in V]+[tuple(P[0]), tuple(P[-1])], [], F+[((i+1) % sides, i, rings*sides) for i in range(sides)]+[((rings-1)*sides+i, (rings-1)*sides+(i+1) % sides, rings*sides+1) for i in range(sides)])
    uv = me.uv_layers.new(name='UVMap').data
    for pl in me.polygons:
        ids = [me.loops[li].vertex_index for li in pl.loop_indices]; cols = [i % sides if i < rings*sides else None for i in ids]; wrap = 0 in cols and sides-1 in cols
        for li, i, c in zip(pl.loop_indices, ids, cols):
            if c is None: uv[li].uv = (np.mean([(x+sides if wrap and x == 0 else x) for x in cols if x is not None])/sides, 0 if i == rings*sides else 1)
            else: uv[li].uv = ((c+(sides if wrap and c == 0 else 0))/sides, (i//sides)/(rings-1))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.shade_smooth()
    # skin: darker along the back, paler underneath, with faint creases across it
    H_, W_ = 1024, 256; x = np.cos(np.arange(W_)/W_*2*math.pi)[None, :]; y = np.linspace(0, 1, H_)[:, None]; rng = np.random.default_rng(7)
    a, b_, c = (np.array(k, float) for k in (SKIN_TOP, SKIN_SIDE, SKIN_UNDER)); hi_, lo_ = np.clip(x, 0, 1)[..., None]**1.3, np.clip(-x, 0, 1)[..., None]**1.3
    img = np.broadcast_to(b_*(1-hi_-lo_)+a*hi_+c*lo_, (H_, W_, 3)).copy(); crease = np.ones((H_, W_))
    for q in np.linspace(.12, .97, 46)+rng.normal(0, .004, 46): crease -= .10*rng.uniform(.4, 1)*np.exp(-((y-q-.004*np.cos(np.arange(W_)/W_*2*math.pi)[None, :])/.0016)**2)
    img = np.clip(img*crease[..., None], 0, 255)/255; im = bpy.data.images.new('tail_skin', W_, H_); im.pixels = np.concatenate([img, np.ones((H_, W_, 1))], -1).ravel().tolist(); im.pack()
    mt = bpy.data.materials.new('Tail'); mt.use_nodes = True; nt = mt.node_tree; bs = next(k for k in nt.nodes if k.type == 'BSDF_PRINCIPLED'); tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im
    nt.links.new(tx.outputs['Color'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = .65; me.materials.append(mt)
    o = bpy.data.objects.new('Tail', me); bpy.context.scene.collection.objects.link(o); return o
tail = make_tail()
for o in (wing, wr, tail): c = co(o); print('[tarn]', o.name, c.min(0).round(3), c.max(0).round(3), len(c))
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in (body, wing, wr, tail)]
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP'); print('[tarn] wrote', OUT, os.path.getsize(OUT))

if SHOTS:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'; sc.render.resolution_x = sc.render.resolution_y = 640
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.35, 0.36, 0.4); sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    for i, (az, z, sz) in enumerate(((0, .58, 1.3), (35, .58, 1.3), (90, .58, 1.3), (150, .58, 1.3), (180, .58, 1.3), (20, .95, .5))):
        r = math.radians(az); cam.location = (5*math.sin(r), -5*math.cos(r), z); cam.rotation_euler = (math.pi/2, 0, r); cam.data.ortho_scale = sz
        sc.render.filepath = f'{SHOTS}_{i}.png'; bpy.ops.render.render(write_still=True)
