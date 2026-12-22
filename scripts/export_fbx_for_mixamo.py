"""Convert game-sized .glb models to .fbx with embedded PNG textures, ready to upload to Mixamo.

Also takes .blend files. If a file has an object named Body (a cut-up parts file), only Body is exported.

  blender -b --python scripts/export_fbx_for_mixamo.py -- --out assets/mixamo/upload assets/models/goliath.glb ...
"""
import bpy, sys, os
argv = sys.argv[sys.argv.index('--') + 1:]
out = os.path.abspath(argv[argv.index('--out') + 1]); files = [a for a in argv if a.lower().endswith(('.glb', '.blend'))]
os.makedirs(out, exist_ok=True)
for f in files:
    cid = os.path.splitext(os.path.basename(f))[0]
    if f.lower().endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
    if any(o.type == 'MESH' and o.name.split('.')[0].lower() == 'body' for o in bpy.data.objects):
        for o in list(bpy.data.objects):
            if o.type == 'MESH' and o.name.split('.')[0].lower() != 'body': bpy.data.objects.remove(o)
    tex = os.path.join(out, 'textures'); os.makedirs(tex, exist_ok=True)
    for i, img in enumerate(bpy.data.images):
        if not img.has_data and img.packed_file is None: continue
        path = os.path.join(tex, f'{cid}_{i}.png')
        img.file_format = 'PNG'; img.filepath_raw = path; img.save()
        if img.packed_file: img.unpack(method='REMOVE')
        img.filepath = path; img.reload()
    bpy.ops.export_scene.fbx(filepath=os.path.join(out, cid + '.fbx'), path_mode='COPY', embed_textures=True,
                             object_types={'MESH'}, add_leaf_bones=False, bake_anim=False)
    print('[fbx]', cid, round(os.path.getsize(os.path.join(out, cid + '.fbx')) / 1e6, 1), 'MB', flush=True)
