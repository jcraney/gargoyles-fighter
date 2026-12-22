"""Give Tarn's light parts the detail of the heavy Tripo originals: bakes normal and occlusion maps from the 1M-triangle meshes.

  blender -b --python scripts/detail_tarn.py -- --high assets/models-src/tarn --low assets/models-src/tarn/parts --out <folder for the maps>

For each of body, wing and tail it writes <part>_normal.png and <part>_ao.png in the light mesh's own UVs. scripts/paint_tarn.py uses them next.
"""
import bpy, sys, os, numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
def arg(n): return os.path.abspath(argv[argv.index(n) + 1])
HIGH, LOW, OUT = arg('--high'), arg('--low'), arg('--out'); os.makedirs(OUT, exist_ok=True)
SIZE = {'body': 4096, 'wing': 2048, 'tail': 1024}

def load(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    ms = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']; bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    return bpy.context.view_layer.objects.active

for part, size in SIZE.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    hi, lo = load(f'{HIGH}/{part}.glb'), load(f'{LOW}/{part}.glb')
    box = lambda o: np.array([o.matrix_world @ v.co for v in o.data.vertices])
    a, b = box(hi), box(lo); print('[detail]', part, 'high', len(a), 'light', len(b), 'sizes', np.ptp(a, axis=0).round(3), np.ptp(b, axis=0).round(3), 'offset', (a.min(0)-b.min(0)).round(4), flush=True)
    H = np.ptp(b, axis=0).max()
    bpy.context.view_layer.objects.active = hi; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); bpy.ops.object.shade_smooth()
    mat = lo.data.materials[0]; mat.use_nodes = True; nt = mat.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node; node.select = True
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = .006*H; bk.max_ray_distance = .015*H; bk.margin = 12
    for kind, samples in (('NORMAL', 4), ('AO', 24)):
        img = bpy.data.images.new(f'{part}_{kind}', size, size, alpha=False, float_buffer=False); img.colorspace_settings.name = 'Non-Color'; node.image = img
        sc.cycles.samples = samples; bpy.ops.object.bake(type=kind); img.filepath_raw = f'{OUT}/{part}_{"normal" if kind == "NORMAL" else "ao"}.png'; img.file_format = 'PNG'; img.save(); print('[detail] baked', part, kind, flush=True)
