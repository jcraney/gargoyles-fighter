import * as THREE from 'three';
import type { Fighter } from './fighter';

/** Flames are cones that hang from the nozzle along -Y, one unit long and bright at the root. */
const flameShader = {
  vertexShader: /* glsl */ `
    uniform float uTime, uPower; varying float vAlong; varying float vRim;
    void main() {
      vAlong = -position.y;
      vec3 p = position;
      p.xz *= 1. + .16 * uPower * sin(vAlong * 19. - uTime * 46.) * (1. - vAlong);
      p.xz += .12 * vAlong * vAlong * vec2(sin(uTime * 37.), cos(uTime * 31.)) * .3;
      vec4 v = modelViewMatrix * vec4(p, 1.);
      vRim = abs(dot(normalize(normalMatrix * vec3(normal.x, 0., normal.z)), normalize(-v.xyz)));
      gl_Position = projectionMatrix * v;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime, uPower; uniform vec3 uHot, uCool; varying float vAlong; varying float vRim;
    void main() {
      float rings = .72 + .28 * sin(vAlong * 34. - uTime * 9.);
      float a = pow(1. - vAlong, 1.5) * pow(vRim, 1.4) * rings * uPower;
      gl_FragColor = vec4(mix(uHot, uCool, smoothstep(.0, .65, vAlong)), a);
    }`,
};
interface Puff { sprite: THREE.Sprite; vel: THREE.Vector3; t: number; life: number; size: number }
const PUFFS = 36, DOWN = new THREE.Vector3(0, -1, 0);
const P = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion();

/**
 * Finds the two nozzles on the back of a suit and leaves a marker in each, on the chest bone if there is one. `at`: how far to the side and how high,
 * in the space of `fit` (head top = REF_HEIGHT); the depth is read off the surface there. Call while the model is still in its rest pose.
 */
export function findNozzles(fit: THREE.Object3D, content: THREE.Object3D, at: readonly [number, number]): THREE.Object3D[] {
  fit.updateWorldMatrix(true, true);
  const inv = fit.matrixWorld.clone().invert(), depth = [Infinity, Infinity];
  let chest: THREE.Object3D | null = null;
  content.traverse((o) => {
    if ((o as THREE.Bone).isBone && /Spine2$/.test(o.name)) chest = o;
    const m = o as THREE.Mesh, pos = m.isMesh && !m.userData['outline'] ? m.geometry.attributes['position'] : null;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      m.getVertexPosition(i, P).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
      const k = P.x > 0 ? 0 : 1;
      if (Math.hypot(Math.abs(P.x) - at[0], P.y - at[1]) < 0.06) depth[k] = Math.min(depth[k], P.z);
    }
  });
  return [1, -1].map((side, k) => {
    const mark = new THREE.Object3D();
    mark.position.set(side * at[0], at[1] - 0.02, Number.isFinite(depth[k]) ? depth[k] + 0.03 : -0.2);
    fit.add(mark);
    (chest ?? content).attach(mark);
    return mark;
  });
}

/** Two jets on a suit of armour: flames, light, and the dust they blow off the roof. How hard they burn is up to the fighter (`thrust`). */
export class JetPack {
  private readonly flames: { outer: THREE.Mesh; core: THREE.Mesh }[] = [];
  private readonly uniforms: { uTime: { value: number }; uPower: { value: number } }[] = [];
  private readonly light = new THREE.PointLight('#8fb8ff', 0, 7, 1.8);
  private readonly puffs: Puff[] = [];
  private readonly smoke: THREE.CanvasTexture;
  private t = 0;
  private next = 0;

  constructor(private readonly scene: THREE.Scene, private readonly f: Fighter) {
    const flame = (r: number, hot: string, cool: string): THREE.Mesh => {
      const u = { uTime: { value: 0 }, uPower: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uCool: { value: new THREE.Color(cool) } };
      this.uniforms.push(u);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.12, 1, 14, 10, true).translate(0, -0.5, 0),
        new THREE.ShaderMaterial({ ...flameShader, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.userData['noOutline'] = true; m.frustumCulled = false; m.visible = false;
      scene.add(m);
      return m;
    };
    for (let i = 0; i < 2; i++) this.flames.push({ outer: flame(0.15, '#7fb4ff', '#ff6a1a'), core: flame(0.075, '#ffffff', '#6aa8ff') });
    scene.add(this.light);
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.8)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.3)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    this.smoke = new THREE.CanvasTexture(c);
  }

  /** Call after the fighter has been posed for this frame. */
  update(dt: number): void {
    this.t += dt;
    const f = this.f, k = f.thrust, marks = f.model.nozzles.filter((m) => shown(m)).slice(0, 2), on = k > 0.03 && marks.length === 2 && f.model.root.visible;
    // the nozzles swivel: straight down to lift, back along the body to fly
    f.model.pose.getWorldQuaternion(Q);
    D.set(0, -1, f.gliding ? -0.12 : -0.34).normalize().applyQuaternion(Q);
    R.setFromUnitVectors(DOWN, D);
    this.uniforms.forEach((u) => { u.uTime.value = this.t; u.uPower.value = Math.min(1, 0.25 + k); });
    this.light.intensity = 0;
    this.flames.forEach((w, i) => {
      w.outer.visible = w.core.visible = on;
      if (!on) return;
      marks[i].updateWorldMatrix(true, false);
      marks[i].getWorldPosition(P);
      const s = f.def.scale, flick = 0.9 + 0.1 * Math.sin(this.t * 71 + i * 2) + 0.06 * Math.sin(this.t * 43 + i);
      for (const [m, len] of [[w.outer, 0.4 + 1.7 * k], [w.core, 0.25 + 0.85 * k]] as const) { m.position.copy(P); m.quaternion.copy(R); m.scale.set(s, len * flick * s, s); }
      this.light.position.copy(P).addScaledVector(D, 0.5);
      this.light.intensity = 9 * k * flick;
    });
    if (on && (this.next -= dt) <= 0) { this.next = 0.035; this.blow(k); }
    for (const p of this.puffs) {
      p.t += dt;
      const u = p.t / p.life;
      p.sprite.visible = u < 1;
      if (u >= 1) continue;
      p.vel.multiplyScalar(Math.exp(-dt * 2.6)); p.vel.y += 0.7 * dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      if (p.sprite.position.y < 0.12) p.sprite.position.y = 0.12;
      p.sprite.scale.setScalar(p.size * (0.4 + 1.5 * u));
      p.sprite.material.opacity = 0.55 * (1 - u) * Math.min(1, u * 8);
    }
  }

  /** Close to the roof the exhaust fans out over the stones and takes the dust with it. */
  private blow(k: number): void {
    const f = this.f, low = 1 - f.pos.y / 2.6;
    if (low <= 0) return;
    let p = this.puffs.find((o) => o.t >= o.life);
    if (!p) {
      if (this.puffs.length >= PUFFS) return;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smoke, color: '#b9b4ac', transparent: true, depthWrite: false }));
      this.scene.add(sprite);
      this.puffs.push((p = { sprite, vel: new THREE.Vector3(), t: 0, life: 1, size: 1 }));
    }
    const a = Math.random() * Math.PI * 2, v = (3 + 3.5 * Math.random()) * k * (0.4 + 0.6 * low);
    p.t = 0; p.life = 0.55 + 0.5 * Math.random(); p.size = 1 + 0.6 * Math.random();
    p.vel.set(Math.cos(a) * v, 0.25, Math.sin(a) * v);
    p.sprite.position.set(f.pos.x - 0.35 * f.face.x + Math.cos(a) * 0.3, 0.15, f.pos.z - 0.35 * f.face.y + Math.sin(a) * 0.3);
  }
}
/** An object only shows if nothing above it is switched off (a suit can have a second model for the lost helmet). */
function shown(o: THREE.Object3D | null): boolean { for (; o; o = o.parent) if (!o.visible) return false; return true; }
