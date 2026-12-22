import * as THREE from 'three';

/** Rings of the break, as distances from the point of impact (1 = half the picture's height). */
const RINGS = [0, 0.09, 0.21, 0.4, 0.7, 1.15, 1.8, 2.9, 4.2], RAYS = 19;
/** Where it is hit, in half picture heights from the middle: low and to the side, so the moon and whoever crosses it stay readable. */
export const IMPACT = new THREE.Vector2(-0.62, -0.42);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** The camera's own glass, broken: the picture is drawn once to a texture and again through loose shards that each show it a little shifted. */
export class Glass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: { picture: { value: this.target.texture }, aspect: { value: 1 }, reach: { value: 0 }, line: { value: 1 } },
      vertexShader: `
        attribute vec3 corner; attribute vec3 cracked; attribute vec4 shard;
        uniform float aspect;
        varying vec3 vCorner; varying vec3 vCracked; varying vec4 vShard; varying vec2 vAt; varying float vFar;
        void main() {
          vCorner = corner; vCracked = cracked; vShard = shard; vFar = position.z;
          vec2 p = vec2(position.x / aspect, position.y);
          vAt = p * 0.5 + 0.5;
          gl_Position = vec4(p, 0.0, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D picture; uniform float reach; uniform float line;
        varying vec3 vCorner; varying vec3 vCracked; varying vec4 vShard; varying vec2 vAt; varying float vFar;
        void main() {
          float open = step(vFar, reach);                                   // cracks race outward from the hit
          vec3 c = texture2D(picture, clamp(vAt + vShard.xy * open, 0.001, 0.999)).rgb;
          c = c * (1.0 + vShard.z * open) + vec3(0.55, 0.7, 1.0) * vShard.w * open;
          vec3 px = vCorner / max(fwidth(vCorner), vec3(1e-6)) + step(vCracked, vec3(0.01)) * 1e3;
          float d = min(px.x, min(px.y, px.z)), deep = d == px.x ? vCracked.x : d == px.y ? vCracked.y : vCracked.z;
          d /= line * (0.5 + 0.7 * deep);
          c = mix(c, c * 0.25, open * 0.75 * deep * (1.0 - smoothstep(1.6, 4.2, d)));      // the thickness of the glass
          c = mix(c, vec3(0.8, 0.9, 1.0), open * 0.9 * deep * (1.0 - smoothstep(0.5, 1.5, d)));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(shards(IMPACT), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  update(dt: number): void { this.material.uniforms['reach'].value += dt * 30; }

  /** Draws the scene as seen through the glass. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.target.width !== size.x || this.target.height !== size.y) this.target.setSize(size.x, size.y);
    this.material.uniforms['aspect'].value = size.x / size.y;
    this.material.uniforms['line'].value = Math.max(0.6, size.y / 900);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void { this.target.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); }
}

/** A star of long cracks crossed by rings, every piece knocked loose by its own small amount. */
function shards(hit: THREE.Vector2): THREE.BufferGeometry {
  const rays = Array.from({ length: RAYS }, (_, i) => ((i + rnd(-0.33, 0.33)) / RAYS) * Math.PI * 2);
  const grid = RINGS.map((r) => rays.map((a) => {
    const turn = a + (r > 0.3 ? rnd(-0.05, 0.05) : 0), far = r * rnd(0.8, 1.2);
    return new THREE.Vector2(hit.x + Math.cos(turn) * far, hit.y + Math.sin(turn) * far);
  }));
  const position: number[] = [], corner: number[] = [], cracked: number[] = [], shard: number[] = [];
  /** `edges`: whether the side across from each corner is a visible crack. */
  const add = (points: THREE.Vector2[], edges: number[], loose: number[], ring: number): void => {
    const strength = edges.map((e) => e * rnd(0.15, 1) / (1 + ring * 0.08));
    points.forEach((p, i) => {
    position.push(p.x, p.y, RINGS[ring]);
    corner.push(+(i === 0), +(i === 1), +(i === 2));
    cracked.push(...strength);
    shard.push(...loose);
    });
  };
  const piece = (ring: number): number[] => {
    const k = 0.034 / (1 + ring * 0.45);
    return [rnd(-k, k), rnd(-k, k), rnd(-0.16, 0.1), Math.random() < 0.16 ? rnd(0.015, 0.06) : 0];
  };
  for (let r = 0; r + 1 < RINGS.length; r++) for (let i = 0; i < RAYS; i++) {
    const j = (i + 1) % RAYS, a = grid[r][i], b = grid[r][j], c = grid[r + 1][j], d = grid[r + 1][i];
    const ringCrack = +(Math.random() < 0.7), one = piece(r);
    if (r === 0) { add([a, c, d], [1, 1, 1], one, r); continue; }
    const split = Math.random() < 0.4, other = split ? piece(r) : one;
    add([a, b, c], [1, +split, ringCrack], one, r);
    add([a, c, d], [ringCrack, 1, +split], other, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 3));
  g.setAttribute('cracked', new THREE.Float32BufferAttribute(cracked, 3));
  g.setAttribute('shard', new THREE.Float32BufferAttribute(shard, 4));
  return g;
}
