"""Build two original test creatures and fake "Mixamo downloads" of them, to try add_extra_bones.py on.

  blender -b --python scripts/make_test_creatures.py -- --kind winged --out scripts/test/winged
  blender -b --python scripts/make_test_creatures.py -- --kind glider --out scripts/test/glider

  winged  Pondwing: round teal pond creature, leaf-shaped wings, paddle tail
  glider  Sailkit: orange squirrel-like creature, skin sails from arm to leg, long tail

Writes  parts.glb (objects Body, Wing_L/R or Membrane_L/R, Tail), rigged.fbx (Body on a mixamorig: skeleton),
        clips/*.fbx (skeleton and motion only). Faces -Y in Blender, left is +X, feet on Z = 0.
"""
import bpy, sys, os, math
import numpy as np
from mathutils import Vector, Quaternion, Euler

argv = sys.argv[sys.argv.index('--') + 1:]
KIND, OUT = argv[argv.index('--kind') + 1], os.path.abspath(argv[argv.index('--out') + 1])
HT = 1.7
os.makedirs(os.path.join(OUT, 'clips'), exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.render.fps = 30
WINGED = KIND == 'winged'

def material(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = (*rgb, 1); n.inputs['Roughness'].default_value = 0.6
    m.use_backface_culling = False
    return m
SKIN = material('skin', (0.05, 0.42, 0.40) if WINGED else (0.80, 0.32, 0.07))
SAIL = material('sail', (0.55, 0.72, 0.20) if WINGED else (0.95, 0.74, 0.42))

def new_mesh(name, verts, faces, mat, thick=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); me.materials.append(mat)
    bpy.context.view_layer.objects.active = o
    if thick:
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; s.offset = 0; bpy.ops.object.modifier_apply(modifier='s')
    for p in me.polygons: p.use_smooth = True
    return o

def loft(rows):
    n, m = len(rows), len(rows[0])
    return [v for r in rows for v in r], [(i*m+j, i*m+j+1, (i+1)*m+j+1, (i+1)*m+j) for i in range(n-1) for j in range(m-1)]

def curve(pts, n):
    """Smooth curve through the points (Catmull-Rom)."""
    p = [np.array(q, float) for q in pts]; p = [2*p[0]-p[1]] + p + [2*p[-1]-p[-2]]; out = []
    for k in range(n):
        u = k / (n-1) * (len(p)-3); i = min(int(u), len(p)-4); t = u - i; a, b, c, d = p[i:i+4]
        out.append(0.5*((2*b) + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t**3))
    return out

# joints, in fractions of height
ARM = [(0.13, 0, 0.72), (0.24, 0.005, 0.60), (0.34, -0.01, 0.48), (0.39, -0.015, 0.42)] if WINGED else \
      [(0.12, 0, 0.74), (0.27, 0.005, 0.72), (0.41, -0.005, 0.70), (0.48, -0.005, 0.69)]
LEG = [(0.09, 0, 0.42), (0.10, -0.015, 0.23), (0.10, 0.01, 0.06), (0.10, -0.09, 0.025), (0.10, -0.13, 0.02)]
SPINE = [(0, 0, 0.45), (0, 0, 0.53), (0, 0, 0.60), (0, 0, 0.67), (0, 0, 0.77), (0, 0, 0.82), (0, 0, 1.0)]

def ball(p, r, sc=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=p, segments=24, ring_count=14); bpy.context.object.scale = [r*s for s in sc]
def limb(p0, p1, r0, r1):
    for k in range(9):
        t = k / 8; ball(Vector(p0).lerp(Vector(p1), t), r0 + (r1-r0)*t)
mir = lambda p, s: (p[0]*s, p[1], p[2])
ball((0, 0, 0.60), 0.15, (1.0, 0.72, 1.25) if WINGED else (0.8, 0.62, 1.25))
ball((0, -0.01, 0.47), 0.125, (1.1, 0.85, 0.9)); limb(SPINE[4], SPINE[5], 0.05, 0.05)
ball((0, -0.015, 0.90), 0.10, (1.15, 1.0, 0.95)); ball((0, -0.10, 0.875), 0.05, (1.3, 1, 0.7))
for s in (1, -1):
    limb(mir(ARM[0], s), mir(ARM[1], s), 0.046, 0.036); limb(mir(ARM[1], s), mir(ARM[2], s), 0.036, 0.028); ball(mir(ARM[3], s), 0.042, (0.9, 0.7, 1) if WINGED else (1, 0.8, 0.6))
    limb(mir(LEG[0], s), mir(LEG[1], s), 0.07, 0.05); limb(mir(LEG[1], s), mir(LEG[2], s), 0.05, 0.036); ball((0.10*s, -0.05, 0.03), 0.05, (0.9, 1.7, 0.6))
    ball((0.075*s, -0.01, 0.985), 0.03, (0.7, 0.7, 1.3))
for o in scene.objects: o.select_set(True)
bpy.context.view_layer.objects.active = scene.objects[0]; bpy.ops.object.join()
body = bpy.context.object; body.name = 'Body'; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
r = body.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = 0.009; bpy.ops.object.modifier_apply(modifier='r')
bpy.ops.object.shade_smooth(); body.data.materials.clear(); body.data.materials.append(SKIN)

parts = [body]
for s, side in ((1, 'L'), (-1, 'R')):
    if WINGED:
        lead = curve([(0.045, 0.085, 0.70), (0.20, 0.17, 0.92), (0.40, 0.22, 0.90), (0.62, 0.22, 0.55)], 29)
        trail = curve([(0.045, 0.085, 0.58), (0.20, 0.15, 0.48), (0.42, 0.19, 0.40), (0.62, 0.22, 0.54)], 29)
        rows = [[mir(a + (b-a)*(j/10), s) for j in range(11)] for a, b in zip(lead, trail)]
        parts.append(new_mesh(f'Wing_{side}', *loft(rows), SAIL, 0.008))
    else:
        top = curve([(0.10, 0.015, 0.71), (0.27, 0.015, 0.70), (0.40, 0.005, 0.685)], 25)
        low = curve([(0.10, 0.015, 0.56), (0.12, 0.015, 0.40), (0.11, 0.015, 0.20)], 25)
        rows = []
        for i, (a, b) in enumerate(zip(top, low)):
            mid = (a+b)/2 + np.array([-0.05*i/24, 0.012, 0.02*i/24])
            rows.append([mir((1-t)**2*a + 2*t*(1-t)*mid + t*t*b, s) for t in np.linspace(0, 1, 17)])
        parts.append(new_mesh(f'Membrane_{side}', *loft(rows), SAIL, 0.007))
path = curve([(0, 0.075, 0.44), (0, 0.24, 0.30), (0, 0.46, 0.20), (0, 0.70, 0.26)], 33)
rows = []
for i, c in enumerate(path):
    t = i/32; d = path[min(i+1, 32)] - path[max(i-1, 0)]; d /= np.linalg.norm(d); up = np.cross(d, [1, 0, 0])
    rad = 0.045*(1-t) + 0.012; wide = rad * (1 + 3.2*math.exp(-((t-0.9)/0.09)**2)) if WINGED else rad*1.0
    if i == 32: rad = wide = 0.002
    rows.append([c + np.array([1, 0, 0])*wide*math.cos(a) + up*rad*math.sin(a) for a in np.linspace(0, 2*math.pi, 17)])
parts.append(new_mesh('Tail', *loft(rows), SKIN))
for o in parts:
    o.select_set(True)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.data.transform(__import__('mathutils').Matrix.Scale(HT, 4)); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'parts.glb'), export_format='GLB', use_selection=True)
for o in parts[1:]: bpy.data.objects.remove(o)

# --- pretend to be Mixamo: Body only, mixamorig: names
M = 'mixamorig:'
bones = [('Hips', None, SPINE[0], SPINE[1]), ('Spine', 'Hips', SPINE[1], SPINE[2]), ('Spine1', 'Spine', SPINE[2], SPINE[3]), ('Spine2', 'Spine1', SPINE[3], SPINE[4]),
         ('Neck', 'Spine2', SPINE[4], SPINE[5]), ('Head', 'Neck', SPINE[5], SPINE[6])]
for s, side in ((1, 'Left'), (-1, 'Right')):
    a, l = [mir(p, s) for p in ARM], [mir(p, s) for p in LEG]
    bones += [(side+'Shoulder', 'Spine2', (0.03*s, 0, 0.74), a[0]), (side+'Arm', side+'Shoulder', a[0], a[1]), (side+'ForeArm', side+'Arm', a[1], a[2]), (side+'Hand', side+'ForeArm', a[2], a[3]),
              (side+'UpLeg', 'Hips', l[0], l[1]), (side+'Leg', side+'UpLeg', l[1], l[2]), (side+'Foot', side+'Leg', l[2], l[3]), (side+'ToeBase', side+'Foot', l[3], l[4])]
ad = bpy.data.armatures.new('Armature'); rig = bpy.data.objects.new('Armature', ad); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, p, h, t in bones:
    b = ad.edit_bones.new(M+n); b.head = Vector(h)*HT; b.tail = Vector(t)*HT
    if p: b.parent = ad.edit_bones[M+p]
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
def fbx(name, types):
    bpy.ops.export_scene.fbx(filepath=os.path.join(OUT, name), object_types=types, add_leaf_bones=False, bake_anim='MESH' not in types, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_simplify_factor=0)
fbx('rigged.fbx', {'ARMATURE', 'MESH'})
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
REST = {b.name: b.matrix_local.to_quaternion() for b in ad.bones}
drop = 0 if WINGED else 55            # the glider is modelled with arms out: bring them down for the stance
STANCE = {'LeftArm': (-35, drop, 0), 'RightArm': (-30, -drop, 0), 'LeftForeArm': (-80, 0, 0), 'RightForeArm': (-90, 0, 0), 'LeftUpLeg': (-22, 0, 0), 'LeftLeg': (30, 0, 0), 'RightUpLeg': (8, 0, 0), 'RightLeg': (18, 0, 0)}
def clip(name, frames, fn):
    act = bpy.data.actions.new(name); rig.animation_data_create(); rig.animation_data.action = act
    scene.frame_start, scene.frame_end = 1, frames
    for f in range(1, frames+1):
        p = fn((f-1)/(frames-1))
        for pb in rig.pose.bones:
            e = p.get(pb.name[len(M):], (0, 0, 0)); q = Euler([math.radians(x) for x in e]).to_quaternion(); rr = REST[pb.name]
            pb.rotation_quaternion = rr.inverted() @ q @ rr; pb.keyframe_insert('rotation_quaternion', frame=f)
    fbx(f'clips/{name}.fbx', {'ARMATURE'})
add = lambda a, b: {k: tuple(x+y for x, y in zip(a.get(k, (0,)*3), b.get(k, (0,)*3))) for k in set(a) | set(b)}
clip('Test Idle', 61, lambda u: add(STANCE, {'Spine1': (3*math.sin(2*math.pi*u), 0, 0)}))
clip('Test Punch', 25, lambda u: add(STANCE, {k: tuple(x*math.sin(math.pi*u)**2 for x in v) for k, v in {'RightArm': (-45, 0, 0), 'RightForeArm': (85, 0, 0), 'Spine1': (6, 0, 25), 'Hips': (0, 0, 15)}.items()}))
clip('Test Arms Out', 41, lambda u: {'LeftArm': (0, (-50 if WINGED else 0)-6*math.sin(2*math.pi*u), 0), 'RightArm': (0, (50 if WINGED else 0)+6*math.sin(2*math.pi*u), 0)})
print('[creature]', KIND, 'done', os.listdir(OUT), os.listdir(os.path.join(OUT, 'clips')))
