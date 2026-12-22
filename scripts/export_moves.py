"""Save the fighting moves without the body, as a move set the rig studio can put on any skeleton.

  blender -b --python scripts/export_moves.py -- --rig assets/models-src/rigs/tarn.blend --out assets/moves/muay-thai.blend

Another style is drawn on the same body first (scripts/styles/<name>.py), then saved the same way; --ground leaves out climbing and gliding:
  blender -b --python scripts/rig_tarn.py -- --parts assets/models-src/tarn/parts.glb --style mma --out <somewhere>.blend

Tarn's own idles, rage and finale stay his: the others get the plain stance and the style's own victory.
"""
import bpy, sys, os
argv = sys.argv[sys.argv.index('--')+1:]
arg = lambda n: os.path.abspath(argv[argv.index(n)+1])
KEEP = ['walk_fwd', 'walk_back', 'air', 'dash', 'step_l', 'step_r', 'l1', 'l2', 'l3', 'l4', 'l5', 'k1', 'k2', 'juggle', 'spike', 'chase', 'hit_l', 'hit_r', 'hit_body', 'heavy', 'air_attack', 'rush', 'block', 'hit', 'launched', 'down', 'getup', 'run', 'flurry', 'shoot', 'signal', 'fire_rifle', 'fire_pistol', 'fire_arm', 'cast', 'palm', 'toss']
if '--ground' not in argv: KEEP += ['run4', 'crawl', 'climb', 'perch', 'glide', 'g_rake', 'g_talon', 'g_roll', 'g_flip', 'g_bomb', 'slam']
bpy.ops.wm.open_mainfile(filepath=arg('--rig'))
RENAME = {'stance': 'idle', 'emote': 'victory', **({'taunt': 'emote'} if 'taunt' in bpy.data.actions else {})}
if 'relax' in bpy.data.actions:                                                        # the upright styles stand at ease between exchanges and keep the guard apart
    RENAME = {'relax': 'idle', 'emote': 'victory', **({'watch': 'emote'} if 'watch' in bpy.data.actions else {})}
    for n in ('idle', 'victory'): bpy.data.actions.remove(bpy.data.actions[n])
    KEEP.append('stance')
rig = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE'); ad = rig.animation_data
for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
ad.action = None
for a in list(bpy.data.actions):
    if a.name not in KEEP and a.name not in RENAME: bpy.data.actions.remove(a)
for old, new in RENAME.items():                                                         # in this order: a taunt takes the name the victory has just given up
    bpy.data.actions[old].name = new
for a in bpy.data.actions: a.use_fake_user = True
rig.name = 'Moves'
os.makedirs(os.path.dirname(arg('--out')), exist_ok=True)
bpy.data.libraries.write(arg('--out'), {rig, *bpy.data.actions}, fake_user=True, compress=True)
print('[moves]', ', '.join(sorted(a.name for a in bpy.data.actions)), round(os.path.getsize(arg('--out'))/1e6, 2), 'MB')
