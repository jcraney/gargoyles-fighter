import * as THREE from 'three';
import { relaxSkin } from './skin-relax';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CharacterDef, REF_HEIGHT, atEase } from './roster';
import { Appendages, CLOAK_POSE_TIME } from './appendages';
import { BodyClips } from './body-clips';
import { EyeGlow } from './eye-glow';
import { findNozzles } from './jets';
import { addOutlines, keepPbr, toonMat } from './toon';

/**
 * Node layout of every fighter (same for placeholder capsules and Tripo .glb models):
 *
 *   root        world position + facing (rotation.y), owned by gameplay
 *   └ pose      procedural animation (lean, squash, lunge), feet stay at y = 0
 *     └ SCALE_REF   uniform scale = CharacterDef.scale (Goliath = 1.00)
 *       └ fit       normalises the source mesh: head top = REF_HEIGHT, feet y = 0, forward = +Z
 *         └ content   placeholder parts or the cloned glTF scene
 */
export interface FighterModel {
  root: THREE.Group;
  pose: THREE.Group;
  scaleRef: THREE.Group;
  fit: THREE.Group;
  materials: (THREE.MeshToonMaterial | THREE.MeshStandardMaterial)[];
  parts: { armL?: THREE.Object3D; armR?: THREE.Object3D; wingL?: THREE.Object3D; wingR?: THREE.Object3D };
  isPlaceholder: boolean;
  /** Wing, tail and membrane movers, one per loaded mesh that has those bones. */
  appendages: Appendages[];
  /** Glowing eyes for specials; gargoyles with a loaded model only. */
  eyes: EyeGlow | null;
  /** Markers in the jets on the back of a suit, two per loaded mesh. */
  nozzles: THREE.Object3D[];
  /** Body animation, for models that ship with fighting clips; null means the whole figure is posed procedurally. */
  clips: BodyClips | null;
  /** Swap to the alternate mesh (e.g. Coyote's helmet-off reveal) if one exists. */
  setVariant(alt: boolean): void;
  /** Resolves once the .glb swap has been attempted (true = a real model is showing). */
  ready: Promise<boolean>;
}

const glbCache = new Map<string, Promise<GLTF | null>>();

function loadGlb(file: string, rigid?: RegExp): Promise<GLTF | null> {
  let p = glbCache.get(file);
  if (!p) {
    p = (async () => {
      const url = `assets/models/${file}.glb`;
      try {
        const head = await fetch(url, { method: 'HEAD' });
        if (!head.ok || (head.headers.get('content-type') ?? '').includes('text/html')) return null;
        const gltf = await new GLTFLoader().loadAsync(url);
        gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) relaxSkin(o as THREE.SkinnedMesh, rigid); });
        return gltf;
      } catch {
        return null;
      }
    })();
    glbCache.set(file, p);
  }
  return p;
}

/** Wraps a glTF scene so its head top sits at REF_HEIGHT, feet at y = 0, centred, facing +Z. */
function fitGltf(gltf: GLTF, def: CharacterDef): THREE.Group {
  const scene = cloneSkinned(gltf.scene);
  // own materials per fighter, or a hit flash in a mirror match lights up both of them
  const own = new Map<THREE.Material, THREE.Material>();
  const copy = (m: THREE.Material): THREE.Material => own.get(m) ?? own.set(m, m.clone()).get(m)!;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
  });
  const yaw = new THREE.Group();
  yaw.rotation.y = THREE.MathUtils.degToRad(def.fit.yawDeg);
  yaw.add(scene);
  yaw.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(yaw);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const s = REF_HEIGHT / Math.max(1e-4, size.y * def.fit.headRatio);
  const wrap = new THREE.Group();
  wrap.scale.setScalar(s);
  // animated models are authored standing on their origin; centring their box would let wings and tail push the body off it
  const placed = gltf.animations.length > 0;
  yaw.position.set(placed ? 0 : -centre.x, -box.min.y, placed ? 0 : -centre.z);
  wrap.add(yaw);
  return wrap;
}

function capsule(r: number, len: number, mat: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
}

function wingShape(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.25, 0.75);
  s.lineTo(1.25, 0.95);
  s.lineTo(1.15, 0.2);
  s.lineTo(0.95, -0.55);
  s.lineTo(0.7, -0.15);
  s.lineTo(0.5, -0.75);
  s.lineTo(0.28, -0.25);
  s.lineTo(0.1, -0.7);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
}

/** Stand-in figure, authored at scale 1.00 (head top at REF_HEIGHT, facing +Z). */
function buildPlaceholder(def: CharacterDef): { group: THREE.Group; materials: THREE.MeshToonMaterial[]; parts: FighterModel['parts']; head: THREE.MeshToonMaterial } {
  const w = def.build.width;
  const skin = toonMat(def.colors.skin);
  const accent = toonMat(def.colors.accent);
  const headMat = toonMat(def.colors.skin);
  const hair = toonMat(def.colors.hair ?? def.colors.accent);
  const wing = toonMat(def.colors.wing ?? def.colors.skin, { side: THREE.DoubleSide });
  const g = new THREE.Group();
  const parts: FighterModel['parts'] = {};

  for (const sx of [-1, 1]) {
    const leg = capsule(0.17 * w, 0.72, def.wings === 'none' ? accent : skin);
    leg.position.set(sx * 0.2 * w, 0.53, 0);
    g.add(leg);
  }
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * w, 0.36 * w, 0.42, 16), accent);
  hips.position.y = 1.08;
  g.add(hips);
  const torso = capsule(0.33 * w, 0.42, skin);
  torso.position.y = 1.56;
  torso.scale.z = 0.8;
  g.add(torso);
  if (def.build.belly) {
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36 * w, 18, 14), skin);
    belly.position.set(0, 1.3, 0.12 * def.build.belly);
    belly.scale.set(1, 0.9, 0.75 + 0.35 * def.build.belly);
    g.add(belly);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 18, 14), headMat);
  head.position.y = REF_HEIGHT - 0.25;
  g.add(head);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.12), hair);
  brow.position.set(0, REF_HEIGHT - 0.2, 0.2);
  g.add(brow);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 10), headMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, REF_HEIGHT - 0.3, 0.27);
  g.add(snout);

  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.44 * w, 1.86, 0);
    const arm = capsule(0.115 * (0.6 + 0.4 * w), 0.6, skin);
    arm.position.y = -0.36;
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.15 * (0.6 + 0.4 * w), 12, 10), def.wings === 'none' ? accent : skin);
    fist.position.y = -0.76;
    pivot.add(arm, fist);
    pivot.rotation.z = sx * 0.12;
    g.add(pivot);
    if (sx < 0) parts.armL = pivot; else parts.armR = pivot;

    if (def.wings === 'bat') {
      const wp = new THREE.Group();
      wp.position.set(sx * 0.14, 1.75, -0.24);
      const wm = new THREE.Mesh(wingShape(), wing);
      wm.scale.set(sx * 1.15, 1.15, 1);
      wp.add(wm);
      g.add(wp);
      if (sx < 0) parts.wingL = wp; else parts.wingR = wp;
    } else if (def.wings === 'glide') {
      // Lexington: under-arm gliding membrane, not a bat wing.
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.8, 0, sx * 0.55, -0.75, 0], 3));
      geo.computeVertexNormals();
      const mem = new THREE.Mesh(geo, wing);
      mem.userData['noOutline'] = true;
      mem.position.set(-sx * 0.08, 0, -0.03);
      pivot.add(mem);
    }
  }
  return { group: g, materials: [skin, accent, headMat, hair, wing], parts, head: headMat };
}

export function createFighterModel(def: CharacterDef, opts: { loadGlb?: boolean } = {}): FighterModel {
  const root = new THREE.Group();
  const pose = new THREE.Group();
  const scaleRef = new THREE.Group();
  scaleRef.name = 'SCALE_REF';
  scaleRef.scale.setScalar(def.scale);
  const fit = new THREE.Group();
  fit.name = 'fit';
  root.add(pose);
  pose.add(scaleRef);
  scaleRef.add(fit);

  const ph = buildPlaceholder(def);
  fit.add(ph.group);
  addOutlines(root);

  let alt: THREE.Object3D | null = null;
  let main: THREE.Object3D = ph.group;
  const model: FighterModel = {
    root, pose, scaleRef, fit,
    materials: ph.materials,
    parts: ph.parts,
    isPlaceholder: true,
    appendages: [],
    clips: null,
    nozzles: [],
    eyes: null,
    setVariant(showAlt: boolean) {
      if (model.isPlaceholder) {
        // Placeholder version of the reveal: the head swaps to a human skin tone.
        if (def.altModel) ph.head.color.set(showAlt ? '#dca37c' : def.colors.skin);
        return;
      }
      if (!alt) return;
      alt.visible = showAlt;
      main.visible = !showAlt;
    },
    ready: Promise.resolve(false),
  };

  if (opts.loadGlb !== false) {
    model.ready = (async () => {
      const gltf = await loadGlb(def.id, def.hardWings ? /^Wing_/ : undefined);
      if (!gltf) return false;
      const fitted = fitGltf(gltf, def);
      const mats = keepPbr(fitted);
      fit.remove(ph.group);
      fit.add(fitted);
      main = fitted;
      let altClips: THREE.AnimationClip[] = [];
      if (def.altModel) {
        const altGltf = await loadGlb(def.altModel, def.hardWings ? /^Wing_/ : undefined);
        if (altGltf) {
          alt = fitGltf(altGltf, def);
          mats.push(...keepPbr(alt));
          alt.visible = false;
          fit.add(alt);
          altClips = altGltf.animations;
        }
      }
      model.materials = mats;
      model.appendages = [fitted, alt].flatMap((o) => (o ? Appendages.find(o, def.hardWings) ?? [] : []));
      mats.push(...model.appendages.flatMap((a) => a.materials));
      model.eyes = EyeGlow.find(fitted.children[0].children[0], def);
      if (def.jets) model.nozzles = [fitted, alt].flatMap((o) => (o ? findNozzles(fit, o, def.jets!) : []));
      model.clips = BodyClips.find(fitted, gltf.animations, atEase(def)); // after Appendages, which reads the rest pose
      if (model.clips && alt) model.clips.twin = BodyClips.find(alt, altClips, atEase(def));
      if (model.clips?.has('bored')) model.clips.during('bored', CLOAK_POSE_TIME, () => model.appendages.forEach((a) => a.tailor()));
      model.parts = {};
      model.isPlaceholder = false;
      return true;
    })();
  }
  return model;
}
