import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let ramp: THREE.DataTexture | null = null;

/** Hard-stepped light ramp shared by every toon material (the "cel" look). */
export function toonRamp(): THREE.DataTexture {
  if (!ramp) {
    const steps = [70, 150, 215, 255];
    const data = new Uint8Array(steps.length * 4);
    steps.forEach((v, i) => data.set([v, v, v, 255], i * 4));
    ramp = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.generateMipmaps = false;
    ramp.needsUpdate = true;
  }
  return ramp;
}

export function toonMat(color: THREE.ColorRepresentation, extra: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...extra });
}

const outlineCache = new Map<string, THREE.MeshBasicMaterial>();

/** Black back-face material whose vertices are pushed out along their normals (inverted hull). */
function outlineMat(thickness: number): THREE.MeshBasicMaterial {
  const key = thickness.toFixed(4);
  let m = outlineCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: 0x07070c, side: THREE.BackSide });
    m.onBeforeCompile = (shader) => {
      shader.uniforms['uThickness'] = { value: thickness };
      shader.vertexShader = 'uniform float uThickness;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  transformed += normalize(normal) * uThickness;',
      );
    };
    outlineCache.set(key, m);
  }
  return m;
}

/**
 * Adds an inverted-hull ink outline to every mesh under `root`.
 * `worldThickness` is in world units; it is converted per mesh so scaled models keep an even line.
 */
export function addOutlines(root: THREE.Object3D, worldThickness = 0.028): void {
  root.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData['outline'] && !mesh.userData['noOutline'] && mesh.geometry.getAttribute('normal')) meshes.push(mesh);
  });
  const s = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.getWorldScale(s);
    const mat = outlineMat(worldThickness / Math.max(1e-4, (Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.z)) / 3));
    let hull: THREE.Mesh;
    const skinned = mesh as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      const sk = new THREE.SkinnedMesh(mesh.geometry, mat);
      sk.bind(skinned.skeleton, skinned.bindMatrix);
      hull = sk;
    } else {
      hull = new THREE.Mesh(mesh.geometry, mat);
    }
    hull.userData['outline'] = true;
    hull.frustumCulled = mesh.frustumCulled;
    mesh.add(hull);
  }
}

/**
 * Converts whatever materials a .glb shipped with (Tripo exports PBR) into stepped toon materials,
 * keeping the base-colour texture so the sheet's painted detail survives.
 */
export function celShade(root: THREE.Object3D): THREE.MeshToonMaterial[] {
  const out: THREE.MeshToonMaterial[] = [];
  const converted = new Map<THREE.Material, THREE.MeshToonMaterial>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const conv = (src: THREE.Material): THREE.MeshToonMaterial => {
      let t = converted.get(src);
      if (!t) {
        const std = src as THREE.MeshStandardMaterial;
        t = toonMat(std.color ?? 0xffffff, {
          map: std.map ?? null,
          transparent: src.transparent,
          alphaTest: src.alphaTest,
          side: src.side,
        });
        converted.set(src, t);
        out.push(t);
      }
      return t;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(conv) : conv(mesh.material);
  });
  return out;
}

/**
 * Keeps a .glb's own PBR materials (no cel ramp, no ink outline) and returns them so gameplay can
 * drive hit flashes. Glass-style transmission is switched off: these are solid characters and props.
 */
export function keepPbr(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const out = new Set<THREE.MeshStandardMaterial>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // The simplified exports carry unusable tangents (they shade the model black); three derives them instead.
    if (mesh.geometry.getAttribute('tangent')) mesh.geometry.deleteAttribute('tangent');
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = m as THREE.MeshPhysicalMaterial;
      if ('transmission' in std) std.transmission = 0;
      // Tripo exports carry an all-black COLOR_0 attribute; multiplying by it turns the model into a silhouette.
      if (std.vertexColors) { std.vertexColors = false; std.needsUpdate = true; }
      if (std.isMeshStandardMaterial) out.add(std);
    }
  });
  return [...out];
}

/** Soft image-based fill light so PBR (especially metallic) surfaces are not black. */
export function addEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, intensity = 0.55): void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = intensity;
  pmrem.dispose();
}
