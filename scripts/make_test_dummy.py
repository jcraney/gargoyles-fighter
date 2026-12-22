"""Build a plain test mannequin (A-pose, separate fingers and thumb) for trying the rig script.

  blender -b --python scripts/make_test_dummy.py -- --out scripts/test/dummy.glb

Same conventions as the fighters: faces -Y in Blender (glTF +Z), left is +X, feet on Z = 0.
"""
import bpy, sys, os, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[argv.index('--out') + 1]
HEIGHT = 1.8
bpy.ops.wm.read_factory_settings(use_empty=True)

def ball(p, r):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=24, ring_count=12)

def limb(p0, p1, r0, r1):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bpy.ops.mesh.primitive_cone_add(radius1=r0, radius2=r1, depth=d.length, location=(p0 + p1) / 2, vertices=24,
                                    rotation=Vector((0, 0, 1)).rotation_difference(d).to_euler())
    ball(p0, r0); ball(p1, r1)

def box(c, half, along=None):
    rot = Vector((0, 0, 1)).rotation_difference(Vector(along)).to_euler() if along else (0, 0, 0)
    bpy.ops.mesh.primitive_cube_add(size=2, location=c, rotation=rot)
    bpy.context.object.scale = half

ball((0, 0, 0.93), 0.068)                                   # head
limb((0, 0, 0.84), (0, 0, 0.89), 0.03, 0.03)                # neck
box((0, 0, 0.69), (0.15, 0.07, 0.16))                       # chest
box((0, 0, 0.52), (0.13, 0.07, 0.05))                       # pelvis
for s in (1, -1):
    sh, el, wr = Vector((s * 0.17, 0, 0.81)), Vector((s * 0.265, 0, 0.655)), Vector((s * 0.36, 0, 0.50))
    a = (wr - el).normalized()
    limb(sh, el, 0.04, 0.034); limb(el, wr, 0.034, 0.026)
    box(wr + a * 0.03, (0.011, 0.036, 0.032), along=a)      # palm, facing the thigh
    for i, y in enumerate((-0.027, -0.009, 0.009, 0.027)):  # four fingers
        limb(wr + a * 0.058 + Vector((0, y, 0)), wr + a * (0.105 + 0.006 * (i in (1, 2))) + Vector((0, y, 0)), 0.0078, 0.0068)
    limb(wr + a * 0.018 + Vector((0, -0.034, 0)), wr + a * 0.055 + Vector((0, -0.078, 0)), 0.0095, 0.008)   # thumb, pointing forward
    limb((s * 0.08, 0, 0.52), (s * 0.085, 0, 0.29), 0.06, 0.045)
    limb((s * 0.085, 0, 0.29), (s * 0.09, 0, 0.07), 0.045, 0.032)
    box((s * 0.09, -0.04, 0.03), (0.04, 0.085, 0.03))       # foot

for o in bpy.context.scene.objects: o.select_set(True)
bpy.context.view_layer.objects.active = bpy.context.scene.objects[0]
bpy.ops.object.join()
o = bpy.context.object
o.name = 'test_dummy'
o.scale = (HEIGHT,) * 3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
m = o.modifiers.new('weld', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0034 * HEIGHT
bpy.ops.object.modifier_apply(modifier='weld')
bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new('dummy'); mat.diffuse_color = (0.62, 0.66, 0.72, 1)
o.data.materials.append(mat)
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT), export_format='GLB', export_yup=True)
print('[dummy] wrote', OUT, len(o.data.vertices), 'verts')
