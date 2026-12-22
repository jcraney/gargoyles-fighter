# Rooftop Clash

A free 3D fighting game for fans of *Gargoyles*, in the browser. Angular, Three.js and a castle rooftop.

**Play:** https://jcraney.github.io/gargoyles-fighter/ · **About:** https://jcraney.github.io/gargoyles-fighter/about.html

![Goliath leaps at Xanatos under a full moon](public/cover.jpg)

This is a passion project. The show deserved a great fighting game and never got one. It is free: nothing to buy, no ads, no accounts.

## Want to help?

Message me first, on X [@thedopedev](https://x.com/thedopedev) or Instagram [@jeremy.craney](https://www.instagram.com/jeremy.craney), and say what you want to work on. Then open a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Run it

```bash
npm install
npm start -- --port 4317
```

Open http://localhost:4317. Checks: `npx tsc --noEmit -p tsconfig.app.json` and `npm run build`.

Not in this repository: source models (5 GB), reference art, and Mixamo's own animation files, which may not be passed on by themselves. The game runs without them; the rig studio needs your own.

## Controllers

`src/app/game/gamepad.ts`. Laid out like the Budokai games: □ punch, △ kick, → △ launcher, ✕ guard (just in time: parry), ○ energy or weapon, R2 special, L1 jump, R1 dash, L2 climb/jets/falcon, L3 all fours, touchpad taunt. ✕ held plus □ △ ○ uses gadgets. The first controller to press a button is player 1, the second player 2; each keeps its seat if it drops out. The fight screen shows the buttons for the chosen fighter.

## Online fights

`src/app/game/net.ts` and `server/` (Cloudflare Workers + Durable Objects). Both computers run the same match in steps of 1/60 s and only button presses travel, a few steps ahead of time. So **nothing in a fight may depend on chance, on the clock or on the size of the window**: `Math.random` is for sparks and the CPU only. Raise `VERSION` in `net.ts` when a change makes matches play out differently.

```bash
cd server && npm install && npm run dev     # then open http://localhost:4317/?server=local twice
npm run deploy                              # needs your own Cloudflare account
```

## Smoothness loop

`npm run moves` rebuilds every move set in Blender and measures each clip at 60 frames a second for jumps, flips, shudders, seams and feet through the floor. `npm run moves -- warlord --check` only measures one. Fix the worst line, run it again. `src/app/game/skin-relax.ts` evens out skin that would tear between bones, for every model that loads.

## Tarn (original fighter) and body animation

Art: `assets/turnarounds/tarn/` (`full_v2_tiles/` is what went into Tripo, cut by `scripts/cut_tarn_full.py`). He was generated in one piece, wings and tail attached: `assets/models-src/tarn/full-v2.glb`, light copy `full2/light.glb` (`npx @gltf-transform/cli optimize … --compress false --texture-compress webp --texture-size 4096 --simplify-ratio .022 --simplify-error .002 --flatten true --join true`).
Earlier Tarns: `v1/` (painted look, amber eyes; `detail_tarn.py`, `paint_tarn.py`) and `v2/` (separate body, wing and tail; `assemble_tarn.py`).

`scripts/grade_tarn.py` sets the skin colour and shine and lifts ink lines painted onto bare skin.
`scripts/cut_tarn.py` cuts off the wings and tail along their seams (`SEAM`, `TAIL_ROOT`), closes the holes, writes `wing_joints.json` from `scripts/tarn_struts.json` (finger bones) and stores the wing seen flat in uv1/uv2 for the cloak (`src/app/game/cape.ts`, whose `STRUTS` must match).
For a new one-piece model: re-measure `SEAM`/`TAIL_ROOT` in `cut_tarn.py`, `tarn_struts.json`, `REST`/`LIMB`/`TIPS` in `rig_tarn.py`, `STRUTS` in `cape.ts`, and `eyes`/`headRatio` in `roster.ts`.

Wing skin (`src/app/game/wing-skin.ts`): sagging, folds and ripples between the wing bones, for any rigged model whose wing bones are named `Wing_L_…`/`Wing_R_…`.
Victory: he wrecks the arena (`wrecksStage` in `roster.ts`, `src/app/game/wreckage.ts`; its `RAGE_HITS` must match the beats of `RAGE` in `rig_tarn.py`).
After one pass of the rage `src/app/game/finale.ts` takes over fighter and camera: he bounds to the tower nearest the moon, tears it off at the foot with his own feet on the roof (`Stage.breakTower`), walks it round, hurls it into the lens, springs off the roof and glides across the full moon. The lens stays broken until the next match (`glass.ts`; `IMPACT` is where it is hit). Its clips are `leap`, `rip`, `turn`, `hurl`, `spring` and `soar`; `BREAK`, `RELEASE` and `OFF` in `finale.ts` are moments inside them. The scream starts at `ROAR_AT` in `engine.ts`.

Gargoyles glide, they never flap to fly: in the air their wings are locked open (moods `glide` and `soar` in `appendages.ts`). Wings with three bones open from the shape they were drawn in (`PLAIN`, `STRETCHED`) and are never allowed to cross behind the back (`clear`). Clips whose keys all use the easing `c` in `scripts/rig_tarn.py` flow through their poses without stopping, with hips leading and arms and head trailing (`LAG`).

To rebuild him after changing a pose in `scripts/rig_tarn.py`:

```bash
python scripts/grade_tarn.py assets/models-src/tarn/full2 assets/models-src/tarn/full2/graded light
blender -b --python scripts/cut_tarn.py -- --src assets/models-src/tarn/full2/graded/light.glb --struts scripts/tarn_struts.json --out assets/models-src/tarn/parts.glb
blender -b --python scripts/rig_tarn.py -- --parts assets/models-src/tarn/parts.glb --out assets/models-src/tarn/rigged.blend
blender -b --python scripts/add_extra_bones.py -- --rigged assets/models-src/tarn/rigged.blend --parts assets/models-src/tarn/parts.glb --out assets/models/tarn.glb --blend assets/models-src/rigs/tarn.blend --fps 60
```

Any `assets/models/<id>.glb` that contains a clip named `idle` is animated in matches by `src/app/game/body-clips.ts`. Clip names used:
`idle walk_fwd walk_back air dash step_l step_r l1 l2 l3 heavy air_attack rush block hit launched down getup victory emote`.
Models without clips keep the whole-figure motion. Wings and tails are moved by `appendages.ts`, not by the clips.

`emote` is optional: a standing fighter who has it plays it every 11 seconds, turned to the camera, with the wings out (`src/app/game/idle-show.ts`).

## Sound

All sounds are synthesised in `src/app/game/sound.ts` (no audio files). `fight-sounds.ts` listens to the fighters; hits, stone and the finale call `sound` themselves. A `Voice` with `tuned: true` jumps from note to note (Tarn's autotuned roar, D minor); untuned ones slide (`growl`, the other gargoyles' specials). The Sound button is remembered in the browser.

## Rig studio (place points, get a skeleton, add Mixamo moves)

1. `npm start -- --port 4317` and, in a second terminal, `npm run studio` (runs Blender locally; it only answers the game's own page).
2. Open http://localhost:4317/?studio and pick a model. Click the points it asks for; tick wings and tail if it has them. Check the side view.
3. Build skeleton, then watch the `check` clip, which bends every joint.
4. Press "Use the built-in fighting moves" (19 moves from `assets/moves/muay-thai.blend`), and/or swap single moves: save Mixamo FBX files in `assets/mixamo/clips` (one "With Skin", all from the same stock character), choose a move for each, and fit them.
5. "Put in the game" replaces `assets/models/<id>.glb`; the plain model and the replaced version stay in `assets/models-src`.

Tarn is the example in the studio: `?studio=tarn` shows his points (`assets/rig-points/tarn.json`, read off his game skeleton) and cannot be changed there. "Copy points" fills the points that are still missing from another character's saved ones, fitted to the new body, and finds where the arms hang (`src/app/screens/copy-points.ts`). Unfinished points are kept per browser tab until the skeleton is built. The build report should say that smooth weights reached close to 100% of the body; if not, joints bend badly whatever the points.

Scripts: `scripts/rig_from_points.py`, `scripts/fit_mixamo.py`, `scripts/rig_server.mjs`. Points are saved in `assets/rig-points/<id>.json`, the choice of moves in `<id>.moves.json`, results in `assets/models-src/results/`.
After changing Tarn's moves, refresh the built-in set: `blender -b --python scripts/export_moves.py -- --rig assets/models-src/rigs/tarn.blend --out assets/moves/muay-thai.blend`.

### Editing points, versions and the stock pose

- Tarn's points can be edited like anyone else's. His skeleton still comes from `scripts/rig_tarn.py`; the studio passes `--points`, and every joint moves by the difference from `scripts/tarn_points.json`, the original points. Never overwrite that file.
- "Save version" keeps the points under `assets/rig-points/versions/<id>/`. Every build adds one named "Built". "Original Tarn" is always in the list.
- Every fitted model gets two extra clips: `check` (bends every joint) and `stock` (standing with the arms down).
- Skin weights are tested from the inside of the body and hands and feet are aimed at the same spot as on Tarn, so a skeleton built before 2026-12-20 needs "Build skeleton" again to lose its warping.

### Move sets

`assets/moves/<style>.blend` holds a full set of moves drawn on Tarn's body: gargoyle, warlord (Goliath, Hudson, Thailog), bruiser (Broadway), serpent (Lexington), valkyrie (Demona, Angela), vixen (Fox), police (Elisa), mma, animal, brawler, tactical, sorcerer, muay-thai, operative (upright close-quarters fighting, checks his watch: Coyote) and commander (upright boxer: Xanatos). The studio offers them under "Give them moves". The poses are in `scripts/styles/`; rebuild a set with `rig_tarn.py --style <name>` and `export_moves.py`. A Mixamo clip in a slot (special move, taunt, victory and so on) replaces that one move.

## Fight systems

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Shoot or cast (Thailog, Demona, Xanatos, Elisa, Fox, Oberon, Puck) | R | Y or numpad 8 |
| Taunt | V | M or numpad 9 |
| Jets: take off or land (Xanatos) | E | P or numpad 6 |

The remaining keys are listed on the fight screen.

- `aloft.ts`: climbing towers, perching, gliding and the glide attacks. A glide attack steers down until hands or feet reach the opponent.
- `ranged.ts` and `ranged` in `roster.ts`: weapons and magic. Damage, speed, homing and number of shots are set per character.
- `barrage.ts`: Hunter's special: 50 hits, 9 arrows, air strike. `companion.ts`: the falcon, which soars, folds its wings to drop and strikes feet first; `bird.ts` bends its wings, tail, legs and head in the vertex shader.
- `hardWings` in `roster.ts` (Xanatos): metal wings are one stiff panel each. They keep the shape they were made in and only turn at the back (`HARD` in `appendages.ts`: how far they open), as on the Steel Clan.
- `atEase` in `roster.ts` (Coyote, Xanatos): idle, walk, run, dash and side step are built from the studio's `stock` clip when the model loads (`stock-moves.ts`; numbers per gait in `WALK`, `BACK`, `RUN`) and replace the ones of the move set. `arm-aim.ts` raises only the right arm to fire a wrist weapon from that pose. The body without the helmet gets the same (`BodyClips.twin`). A model with a skeleton but no moves yet stands in `stock` too.
- `tower-toss.ts`: Coyote's special: a burst from the wrist laser, a dash, and the opponent is thrown into a tower, which cracks (`Wreckage.crackTower`).
- `jets.ts` and `jets` in `roster.ts`: Xanatos' suit. E runs the engines up while the wings lock out (state `spool`), then he hovers (`jet`); holding dash is powered flight. The tank lasts 11 seconds and fills up again on the ground. The nozzles are found on the back of the model, so a new model needs `jets` checked. Sound: `Sound.jets`.
- `prop.ts`: loads `assets/props/falcon.glb` and `airship.glb`, or shows a stand-in. Prompts: `docs/hunter-falcon-and-airship.md`. `rifle.glb`, `pistol.glb`, `arrow.glb` and `launcher.glb` work the same way and point along +X or +Z (`back` in `HELD` turns one around). Prompts: `docs/weapons.md`. The art the models were made from is in `assets/prop-art`.
- `window.rooftopClash` (`snapshot`, `key`, `pause`, `advance`) lets an agent or a test play without a keyboard.

## Put it live

`bash scripts/publish.sh` builds the game and pushes it to GitHub Pages. The match server is deployed separately, see above.
