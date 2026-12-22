import * as THREE from 'three';

/**
 * How a bird of prey holds itself, in radians unless noted. The model is one piece without a skeleton, so the vertex shader bends it:
 * each wing has a shoulder and a wrist, the tail fans and tips, the legs swing out, and the head can be held level.
 */
export interface BirdPose {
  /** Wing raised at the shoulder, and the hand (everything past the wrist) raised beyond that. */
  shoulder: number; wrist: number;
  /** Wing arm and hand drawn back toward the tail; negative reaches forward. */
  arm: number; hand: number;
  /** Leading edge down. */
  twist: number;
  /** 0 closed, 1 spread wide. */
  fan: number;
  /** Tail tipped down (a brake), and rolled to steer. */
  tail: number; rudder: number;
  /** 0 tucked up under the tail, 1 thrown forward with the talons first. */
  legs: number;
  headPitch: number; headRoll: number;
}
export const glidePose = (): BirdPose => ({ shoulder: 0.06, wrist: 0, arm: -0.05, hand: 0.05, twist: 0, fan: 0.35, tail: 0, rudder: 0, legs: 0, headPitch: 0, headRoll: 0 });

/** Joints in wing spans, measured on assets/props/falcon.glb: x to the side, y up, z toward the beak, from the middle of its box. */
const GLSL = /* glsl */ `
uniform vec4 uWing; uniform vec4 uTail; uniform vec3 uHead; uniform float uSpan; uniform mat4 uIn, uOut;
vec3 birdP, birdN;
mat3 aboutX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 aboutY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 aboutZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
void hinge(vec3 at, mat3 m) { birdP = at + m * (birdP - at); birdN = m * birdN; }
void bird(vec3 p, vec3 n) {
  float side = p.x < 0. ? -1. : 1., x = abs(p.x) / uSpan;
  birdP = p / uSpan; birdP.x = x; birdN = vec3(n.x * side, n.yz);
  float arm = smoothstep(.055, .12, x) * max(step(-.22, birdP.z), step(.16, x)), palm = smoothstep(.25, .36, x);
  if (arm > 0.) {
    hinge(vec3(.30, .08, .07), aboutZ(uWing.y * palm) * aboutY(uWing.w * palm));
    hinge(vec3(.075, .02, .08), aboutZ(uWing.x * arm) * aboutY(uWing.z * arm) * aboutX(uTail.w * (.35 + .65 * palm) * arm));
  }
  birdP.x *= side; birdN.x *= side;
  float back = 1. - arm, z = birdP.z;
  float tail = back * smoothstep(-.17, -.24, z);
  if (tail > 0.) {
    birdP.x *= 1. + uTail.x * tail * min(1., (-.17 - z) * 6.);
    hinge(vec3(0., .0, -.18), aboutX(uTail.y * tail) * aboutZ(uTail.z * tail));
  }
  float leg = back * smoothstep(-.075, -.105, birdP.y) * smoothstep(-.02, -.06, z) * step(-.21, z);
  if (leg > 0.) { birdP.yz = mix(birdP.yz, vec2(-.07, -.03) + (birdP.yz - vec2(-.07, -.03)) * 1.7, leg * uHead.z); hinge(vec3(0., -.075, -.03), aboutX(-1.75 * uHead.z * leg)); }
  float head = back * smoothstep(.17, .25, z);
  if (head > 0.) hinge(vec3(0., .05, .19), aboutZ(uHead.y * head) * aboutX(uHead.x * head));
  birdP *= uSpan;
}
`;

/** Lets `pose` bend a model that faces +Z and stands inside `wrap`. `span`: its width from wing tip to wing tip, before `wrap` scales it. */
export function bendBird(wrap: THREE.Object3D, model: THREE.Object3D, span: number): (pose: BirdPose) => void {
  wrap.updateWorldMatrix(true, true);
  const inv = wrap.matrixWorld.clone().invert();
  const shared = { uWing: { value: new THREE.Vector4() }, uTail: { value: new THREE.Vector4() }, uHead: { value: new THREE.Vector3() }, uSpan: { value: span } };
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const into = inv.clone().multiply(m.matrixWorld), local = { uIn: { value: into }, uOut: { value: into.clone().invert() } };
    m.frustumCulled = false;
    const bend = (src: THREE.Material): THREE.Material => {
      const mat = src.clone(), inner = src.onBeforeCompile;
      mat.onBeforeCompile = (sh, r) => {
        inner.call(src, sh, r);
        Object.assign(sh.uniforms, shared, local);
        const lit = sh.vertexShader.includes('#include <beginnormal_vertex>'), work = (n: string): string => `bird((uIn * vec4(position, 1.0)).xyz, normalize(mat3(uIn) * ${n}));`;
        sh.vertexShader = GLSL + sh.vertexShader
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${work('objectNormal')}\nobjectNormal = normalize(mat3(uOut) * birdN);`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n${lit ? '' : work('vec3(0., 1., 0.)')}\ntransformed = (uOut * vec4(birdP, 1.0)).xyz;`);
      };
      mat.customProgramCacheKey = () => 'bird';
      return mat;
    };
    m.material = Array.isArray(m.material) ? m.material.map(bend) : bend(m.material);
  });
  return (p) => {
    shared.uWing.value.set(p.shoulder, p.wrist, p.arm, p.hand);
    shared.uTail.value.set(p.fan, -p.tail, p.rudder, p.twist);
    shared.uHead.value.set(p.headPitch, p.headRoll, p.legs);
  };
}
