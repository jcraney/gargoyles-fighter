import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { addOutlines, keepPbr, toonMat } from './toon';

export const ARENA_RADIUS = 9.5;

/** The full moon: where it stands, and which way the night is lit from. */
export const MOON = new THREE.Vector3(-40, 39, -118);
const MOON_SIZE = 14;
const HAZE = 0x18224a;

/** Night sky as a dome, so the view can tilt up: deep blue, paler round the moon and along the horizon, with stars. */
function buildSky(): THREE.Group {
  const sky = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { moon: { value: MOON.clone().normalize() } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 moon; varying vec3 d;
      void main() {
        vec3 n = normalize(d); float h = clamp(n.y * 1.6 + 0.12, 0.0, 1.0), m = max(0.0, dot(n, moon));
        vec3 c = mix(vec3(0.016, 0.032, 0.105), vec3(0.002, 0.004, 0.018), sqrt(h));
        c += vec3(0.20, 0.27, 0.48) * (0.34 * pow(m, 60.0) + 0.16 * pow(m, 9.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10;
  const at: number[] = [], shade: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const a = Math.random() * Math.PI * 2, y = Math.random() ** 1.3 * 0.98 + 0.02, r = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (v.angleTo(MOON) < 0.2) continue;
    at.push(...v.multiplyScalar(300).toArray());
    const k = 0.25 + 0.75 * Math.random() ** 3;
    shade.push(k * 0.9, k * 0.95, k);
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  stars.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  sky.add(dome, new THREE.Points(stars, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })));
  return sky;
}

function moonTexture(): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const blot = (x: number, y: number, r: number, colour: string, alpha: number): void => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, `rgba(${colour},${alpha})`); f.addColorStop(0.6, `rgba(${colour},${alpha * 0.8})`); f.addColorStop(1, `rgba(${colour},0)`);
    g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  g.fillStyle = '#eef1f6'; g.fillRect(0, 0, S, S);
  for (const [x, y, r] of [[170, 150, 80], [235, 125, 60], [300, 170, 62], [345, 225, 50], [130, 245, 85], [185, 300, 55], [390, 175, 34], [240, 215, 50], [105, 175, 50], [330, 290, 42]]) blot(x, y, r, '128,140,168', 0.5);
  for (let i = 0; i < 130; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 2 + Math.random() ** 3 * 17;
    blot(x + r * 0.2, y + r * 0.2, r, '120,130,155', 0.35); blot(x - r * 0.25, y - r * 0.25, r * 0.75, '255,255,255', 0.5);
  }
  blot(290, 415, 60, '255,255,255', 0.7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function flagstoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6a6f8c'; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#23263a'; g.lineWidth = 5;
  const rows = 8;
  for (let y = 0; y < rows; y++) {
    const h = 512 / rows, off = y % 2 ? 32 : 0;
    for (let x = -1; x < 5; x++) {
      g.fillStyle = (x + y) % 3 === 0 ? '#747a99' : (x * 3 + y) % 4 === 0 ? '#5d6280' : '#6a6f8c';
      g.fillRect(x * 128 + off, y * h, 128, h);
      g.strokeRect(x * 128 + off, y * h, 128, h);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 5);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function windowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0d1024'; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) {
    const r = Math.random();
    if (r < 0.45) { g.fillStyle = r < 0.3 ? '#ffd98a' : '#9fd0ff'; g.fillRect(x, y, 5, 6); }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface Tower { apex: THREE.Vector3; /** Height and radius where it breaks. */ cut: number; radius: number; /** How far from the middle of the arena its near side is, every `step` up from the floor: something to climb. */ face: number[]; step: number }

export interface Stage {
  stage: THREE.Group;
  /** Procedural parapet pieces the camera may need to see through (emptied once the stage model loads). */
  occluders: THREE.Object3D[];
  /** Call every frame with the camera position: cuts away the stage model's wall on the camera side. */
  update(camPos: THREE.Vector3): void;
  /** Knocks a gap into the battlements near this point. */
  breakWall(at: THREE.Vector3): void;
  /** Towers that can be torn off at the foot. Filled once the stage model has loaded. */
  readonly towers: readonly Tower[];
  /** Tears off a tower and hands it over; it stays in place until it is moved. Its origin is the very tip. */
  breakTower(tower: Tower): THREE.Object3D;
  /** Resolves true once assets/stage/keep.glb has replaced the procedural arena. */
  ready: Promise<boolean>;
}

const STAGE_URL = 'assets/stage/keep.glb';
/** Gaps knocked into the stage model: centre and radius, up to 8. Everything of the wall inside them is not drawn. */
const GAPS = 8;
type Gaps = { value: THREE.Vector4[] };
/** The broken tower: x, z, radius, and the height it breaks at. */
type Cut = { value: THREE.Vector4 };
/** `home`: draw only the broken-off point, for a copy of the model that stood there. */
function gapped(m: THREE.Material, gaps: Gaps, cut: Cut, home?: THREE.Matrix4): void {
  m.customProgramCacheKey = () => `gapped${!!home}`;
  m.side = THREE.DoubleSide;                             // through a gap you see the inside of the wall
  m.onBeforeCompile = (sh) => {
    sh.uniforms['gaps'] = gaps;
    sh.uniforms['cut'] = cut;
    if (home) sh.uniforms['home'] = { value: home };
    sh.vertexShader = `varying vec3 vPlace;\n${home ? 'uniform mat4 home;' : ''}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vPlace = (${home ? 'home' : 'modelMatrix'} * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = `varying vec3 vPlace;\nuniform vec4 gaps[${GAPS}];\nuniform vec4 cut;\n` + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  {
    vec3 q = floor(vPlace * vec3(2.6, 3.4, 2.6));
    float rough = 0.45 * fract(sin(dot(q, vec3(12.99, 78.23, 37.72))) * 43758.5) + 0.12 * sin(vPlace.x * 9.0 + vPlace.y * 7.0) * sin(vPlace.z * 8.0);
    bool off = distance(vPlace.xz, cut.xy) < cut.z && vPlace.y > cut.w + rough;
    if (${home ? '!off' : 'off'}) discard;
    ${home ? '' : 'if (vPlace.y > 0.05)'} for (int i = 0; i < ${GAPS}; i++) if (gaps[i].w > 0.0 && distance(vPlace, gaps[i].xyz) + rough < gaps[i].w) discard;
  }`);
  };
}
/** Where a tower breaks: below the reach of someone standing on the roof. */
const TOWER_CUT = 1.25;
/** Wall height (above the floor) that survives the camera-side cut-away. */
const CUT_HEIGHT = 0.3;

/**
 * Loads the Tripo stage model and fits it to the arena: the open floor is found by ray-casting
 * (centre = floor height, first step up = inner wall), then scaled so the wall sits just outside
 * ARENA_RADIUS with the floor at y = 0.
 */
async function loadStageModel(planes: THREE.Plane[], gaps: Gaps, cut: Cut): Promise<THREE.Group | null> {
  try {
    const head = await fetch(STAGE_URL, { method: 'HEAD' });
    if (!head.ok || (head.headers.get('content-type') ?? '').includes('text/html')) return null;
    const gltf = await new GLTFLoader().loadAsync(STAGE_URL);
    const model = gltf.scene;
    model.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const topAt = (x: number, z: number): number | null => {
      ray.set(new THREE.Vector3(x, box.max.y + 1, z), down);
      const hit = ray.intersectObject(model, true)[0];
      return hit ? hit.point.y : null;
    };
    const floorY = topAt(c.x, c.z) ?? box.min.y;
    const half = Math.max(size.x, size.z) / 2;
    const radii: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      let r = half;
      for (let f = 0.1; f <= 1; f += 0.02) {
        const y = topAt(c.x + Math.cos(a) * half * f, c.z + Math.sin(a) * half * f);
        if (y === null || y > floorY + size.y * 0.04) { r = half * f; break; }
      }
      radii.push(r);
    }
    radii.sort((x, y) => x - y);
    const inner = radii[Math.floor(radii.length / 2)];
    const s = (ARENA_RADIUS + 0.9) / Math.max(1e-4, inner);

    for (const m of keepPbr(model)) { m.clippingPlanes = planes; m.clipIntersection = true; gapped(m, gaps, cut); }

    const wrap = new THREE.Group();
    wrap.name = 'STAGE_MODEL';
    wrap.scale.setScalar(s);
    model.position.set(-c.x, -floorY, -c.z);
    wrap.add(model);
    wrap.position.y = -0.03;
    wrap.userData['bottom'] = (box.min.y - floorY) * s;
    wrap.updateWorldMatrix(true, true);
    wrap.userData['towers'] = findTowers(model, size.x * s);
    return wrap;
  } catch {
    return null;
  }
}

/** The four corner towers, by their highest point. Proportions belong to assets/stage/keep.glb. */
function findTowers(model: THREE.Object3D, width: number): Tower[] {
  const best: (THREE.Vector3 | undefined)[] = [], v = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh, p = m.isMesh ? m.geometry.getAttribute('position') : null;
    for (let i = 0; p && i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (Math.hypot(v.x, v.z) < ARENA_RADIUS) continue;
      const q = (v.x > 0 ? 1 : 0) + (v.z > 0 ? 2 : 0);
      if (!best[q] || v.y > best[q].y) (best[q] ??= new THREE.Vector3()).copy(v);
    }
  });
  const step = 0.5;
  const towers = best.filter((b) => !!b).map((apex): Tower => ({ apex, cut: TOWER_CUT, radius: 0.0595 * width, step, face: Array.from({ length: Math.ceil(apex.y / step) + 1 }, () => 1e3) }));
  model.traverse((o) => {
    const m = o as THREE.Mesh, p = m.isMesh ? m.geometry.getAttribute('position') : null;
    for (let i = 0; p && i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (v.y < -0.1) continue;
      for (const t of towers) {
        const d = Math.hypot(t.apex.x, t.apex.z), along = (v.x * t.apex.x + v.z * t.apex.z) / d, aside = Math.abs(v.x * t.apex.z - v.z * t.apex.x) / d;
        const k = Math.round(v.y / step);
        if (aside < 0.45 && along > ARENA_RADIUS - 0.9 && k < t.face.length) t.face[k] = Math.min(t.face[k], along);
      }
    }
  });
  // no corner point at that height: as far out as the last one, narrowing to the tip
  for (const t of towers) t.face.forEach((r, i) => { if (r > 100) t.face[i] = i ? t.face[i - 1] : ARENA_RADIUS; });
  return towers;
}

/** Castle-rooftop arena above a night skyline. Uses the Tripo stage model when present, else a procedural keep. */
export function buildStage(scene: THREE.Scene): Stage {
  const occluders: THREE.Object3D[] = [];
  const stage = new THREE.Group();
  scene.background = new THREE.Color(0x03050f);
  scene.fog = new THREE.Fog(HAZE, 34, 150);
  scene.environmentIntensity = 0.3;
  stage.add(buildSky());
  const towers: Tower[] = [];

  const stone = toonMat(0xffffff, { map: flagstoneTexture() });
  const wall = toonMat(0x565b78);
  const dark = toonMat(0x3a3e58);

  const inked = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_RADIUS + 1.6, ARENA_RADIUS + 2.2, 1.4, 56), [wall, stone, dark]);
  floor.position.y = -0.7;
  inked.add(floor);
  const keep = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_RADIUS + 2.2, ARENA_RADIUS + 3.4, 40, 40), dark);
  keep.position.y = -21.4;
  inked.add(keep);

  const merlons = 30;
  for (let i = 0; i < merlons; i++) {
    const a = (i / merlons) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.25, i % 2 ? 0.55 : 1.25, 0.8), wall);
    m.position.set(Math.cos(a) * (ARENA_RADIUS + 1.25), (i % 2 ? 0.55 : 1.25) / 2, Math.sin(a) * (ARENA_RADIUS + 1.25));
    m.rotation.y = -a + Math.PI / 2;
    inked.add(m);
    occluders.push(m);
  }
  for (const a of [0.9, 2.3, 4.0, 5.4]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 9, 18), wall);
    tower.position.set(Math.cos(a) * (ARENA_RADIUS + 4.2), 2, Math.sin(a) * (ARENA_RADIUS + 4.2));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.6, 18), toonMat(0x5a2e52));
    roof.position.copy(tower.position).setY(8.3);
    inked.add(tower, roof);
    occluders.push(tower, roof);
  }
  stage.add(inked);
  addOutlines(inked, 0.06);

  // skyline far below and around the keep
  const win = windowTexture();
  const bMat = new THREE.MeshBasicMaterial({ map: win, fog: true });
  const cap = new THREE.MeshBasicMaterial({ color: 0x0b0d1c });
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = 34 + Math.random() * 70;
    const w = 5 + Math.random() * 8, underMoon = Math.cos(a - Math.atan2(MOON.z, MOON.x)) > 0.86, h = 18 + Math.random() * (underMoon ? 27 : 46);      // nothing stands in front of the moon
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), [bMat, bMat, cap, cap, bMat, bMat]);
    b.position.set(Math.cos(a) * r, -42 + h / 2, Math.sin(a) * r);
    b.rotation.y = Math.random() * Math.PI;
    stage.add(b);
  }
  const moon = new THREE.Mesh(new THREE.CircleGeometry(MOON_SIZE, 72), new THREE.MeshBasicMaterial({ map: moonTexture(), fog: false }));
  moon.position.copy(MOON);
  moon.lookAt(0, 6, 0);
  stage.add(moon);

  // Night: the moon is the key light and rims everyone in silver; the sky only lifts the shadows, and the torches add the warmth.
  stage.add(new THREE.HemisphereLight(0x7f95dd, 0x171c36, 0.85));
  const moonLight = new THREE.DirectionalLight(0xcfdeff, 3);
  moonLight.position.set(-7, 13, -11);
  stage.add(moonLight);
  const bounce = new THREE.DirectionalLight(0x8ea6ec, 0.95);
  bounce.position.set(6, 7, 11);
  stage.add(bounce);

  scene.add(stage);

  // Cut-away for the stage model: fragments above CUT_HEIGHT *and* on the camera side are clipped.
  const topPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT_HEIGHT);
  const sidePlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6);
  const gaps: Gaps = { value: Array.from({ length: GAPS }, () => new THREE.Vector4()) };
  const cut: Cut = { value: new THREE.Vector4(0, 0, 0, 1e6) };
  let broken = 0, standing: THREE.Object3D | null = null;
  const breakWall = (at: THREE.Vector3): void => {
    // never into a tower: the winner may want to tear that off whole
    const room = Math.min(1.95, ...towers.map((t) => Math.hypot(t.apex.x - at.x, t.apex.z - at.z) - t.radius - 0.1));
    if (room > 0.6) gaps.value[broken++ % GAPS].set(at.x, 1.15, at.z, room);
    for (const o of occluders) if (o.position.y < 1 && Math.hypot(o.position.x - at.x, o.position.z - at.z) < 1.7) o.scale.setScalar(0.001);
  };
  const ready = loadStageModel([topPlane, sidePlane], gaps, cut).then((model) => {
    if (!model) return false;
    for (const o of [...inked.children]) if (o !== keep) inked.remove(o);
    occluders.length = 0;
    keep.position.y = (model.userData['bottom'] as number) - 20 + 0.5;
    stage.add(model);
    standing = model;
    towers.splice(0, towers.length, ...(model.userData['towers'] as Tower[]));
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const fire = new THREE.PointLight(0xff9a4a, 14, 14, 1.6);
      fire.position.set(x * ARENA_RADIUS * 0.7, 1.6, z * ARENA_RADIUS * 0.7);
      stage.add(fire);
    }
    return true;
  });
  const update = (camPos: THREE.Vector3): void => {
    const cr = Math.hypot(camPos.x, camPos.z);
    if (cr < ARENA_RADIUS - 2.5) { sidePlane.constant = 1e6; return; }
    sidePlane.normal.set(-camPos.x / cr, 0, -camPos.z / cr);
    sidePlane.constant = ARENA_RADIUS * 0.45;
  };
  const breakTower = (tw: Tower): THREE.Object3D => {
    const piece = new THREE.Group();
    piece.position.copy(tw.apex);
    scene.add(piece);
    if (!standing) return piece;
    const lid = (y: number, color = 0x3b4056): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(tw.radius * 0.94, 24), new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      return m;
    };
    cut.value.set(tw.apex.x, tw.apex.z, tw.radius * 1.38, tw.cut);
    const copy = standing.clone(true), home: THREE.Matrix4[] = [];
    standing.updateWorldMatrix(true, true);
    standing.traverse((o) => { if ((o as THREE.Mesh).isMesh) home.push(o.matrixWorld.clone()); });
    copy.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = (m.material as THREE.Material).clone();
      mat.clippingPlanes = null;
      gapped(mat, gaps, cut, home.shift()!);
      m.material = mat;
      m.frustumCulled = false;
    });
    copy.position.sub(tw.apex);
    const stump = lid(tw.cut + 0.05);
    stump.position.x = tw.apex.x; stump.position.z = tw.apex.z;
    stage.add(stump);
    piece.add(copy, lid(tw.cut - tw.apex.y + 0.6, 0x0b0c14));
    return piece;
  };
  return { stage, occluders, update, breakWall, towers, breakTower, ready };
}
