import * as THREE from 'three';

export interface Aim { /** Where the arm points, in the world. */ dir: THREE.Vector3; /** Recoil, 1 just after a shot. */ kick: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), DIR = new THREE.Vector3(), SIDE = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** `along` as Z with the back of the hand as Y. */
const frame = (along: THREE.Vector3, up: THREE.Vector3): THREE.Quaternion => {
  const right = up.clone().cross(along).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(right, along.clone().cross(right), along));
};

/**
 * For fighters who stand at ease in their stock pose: brings the right arm up, over the clips, to point a wrist weapon while the rest of
 * the body stays as it is. Call `undo` before the clips are updated and `apply` after.
 */
export class ArmAim {
  private weight = 0;
  private kick = 0;
  private readonly dir = new THREE.Vector3(0, 0, 1);
  private readonly saved = new Map<THREE.Object3D, THREE.Quaternion>();

  private constructor(
    private readonly model: THREE.Object3D,
    /** Upper arm, forearm, hand: each with the turn from its frame along the arm to the bone. */
    private readonly arm: { bone: THREE.Object3D; from: THREE.Quaternion }[],
    private readonly side: number,
  ) {}

  static find(model: THREE.Object3D): ArmAim | null {
    let sk: THREE.Skeleton | null = null;
    model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!sk && m.isSkinnedMesh && m.skeleton.bones.some((b) => b.name.endsWith('RightForeArm'))) sk = m.skeleton; });
    if (!sk) return null;
    const { bones, boneInverses } = sk as THREE.Skeleton;
    const at = (name: string): number => bones.findIndex((b) => b.name.endsWith(name));
    const ids = ['RightArm', 'RightForeArm', 'RightHand'].map(at);
    if (ids.some((i) => i < 0)) return null;
    // the pose the skin was made in, as in Forearm.strap: held out sideways the back of the hand is up, hanging down it is outside
    const rest = ids.map((i) => boneInverses[i].clone().invert()), joints = rest.map((m) => new THREE.Vector3().setFromMatrixPosition(m));
    const side = Math.sign(joints[0].x) || -1;
    // the hand is lined up by its knuckles, or it would hang from the wrist the way it was made
    const first = bones.flatMap((b, i) => (/RightHand(Index|Middle|Ring|Pinky)1$/.test(b.name) ? new THREE.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert()) : []));
    const knuckles = first.length ? first.reduce((sum, v) => sum.add(v), new THREE.Vector3()).divideScalar(first.length) : null;
    const arm = ids.map((id, i) => {
      const along = (i < 2 ? joints[i + 1].clone().sub(joints[i]) : knuckles ? knuckles.clone().sub(joints[2]) : joints[2].clone().sub(joints[1])).normalize();
      const up = UP.clone().applyQuaternion(Q.setFromUnitVectors(V.set(side, 0, 0), along));
      const turn = new THREE.Quaternion();
      rest[i].decompose(V, turn, S);
      return { bone: bones[id], from: frame(along, up).invert().multiply(turn) };
    });
    return new ArmAim(model, arm, side);
  }

  undo(): void { for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear(); }

  apply(dt: number, aim: Aim | undefined): void {
    this.weight += ((aim ? 1 : 0) - this.weight) * (1 - Math.exp(-dt * (aim ? 24 : 9)));
    if (aim) { this.dir.copy(aim.dir).normalize(); this.kick = aim.kick; } else this.kick = 0;
    if (this.weight < 0.01) return;
    this.model.updateWorldMatrix(true, true);
    SIDE.crossVectors(UP, this.dir).normalize();          // his left
    this.arm.forEach(({ bone, from }, i) => {
      // the elbow stays low and a little out; forearm and hand lie on the line of fire, thrown up by the shot
      DIR.copy(this.dir);
      if (i === 0) DIR.addScaledVector(SIDE, 0.2 * this.side).addScaledVector(UP, -0.42);
      else DIR.addScaledVector(SIDE, -0.06 * this.side).addScaledVector(UP, 0.16 * this.kick);
      DIR.normalize();
      const goal = frame(DIR, V.copy(UP).addScaledVector(DIR, -DIR.y).normalize()).multiply(from);
      this.keep(bone);
      bone.parent!.getWorldQuaternion(Q).invert();
      bone.quaternion.slerp(goal.premultiply(Q), this.weight);
      bone.updateMatrixWorld(true);
    });
  }

  private keep(b: THREE.Object3D): void { if (!this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
}
