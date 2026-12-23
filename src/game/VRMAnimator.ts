import * as THREE from 'three';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AnimKey } from './EntityController';

export interface LoadedVRMAsset {
  vrm: VRM;
  root: THREE.Group;
  height: number;
}

/**
 * Loads CC0 VRoid VRM anime characters with real expressive eyes, 3D hair,
 * SpringBone cloth/hair physics, blinking, and articulated humanoid combat poses.
 */
export async function loadVRMCharacter(
  url: string,
  opts?: { targetHeight?: number; tintHex?: number; auraHex?: number; hasCatalyst?: boolean }
): Promise<LoadedVRMAsset> {
  const base = import.meta.env.BASE_URL || './';
  const resolved = url.startsWith('/') ? `${base.replace(/\/$/, '')}${url}` : url;

  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));

  const gltf = await loader.loadAsync(resolved);
  const vrm = gltf.userData.vrm as VRM;
  if (!vrm) throw new Error(`Invalid VRM file: ${resolved}`);

  // Orient VRM 0.x models cleanly facing +Z
  VRMUtils.rotateVRM0(vrm);

  const root = new THREE.Group();
  const scene = vrm.scene;

  scene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;

      if (opts?.tintHex && opts.tintHex !== 0xffffff) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const mm = mat as THREE.MeshStandardMaterial & { color?: THREE.Color };
          if (mm.color && !/skin|face|eye|iris|mouth|brow/i.test(mat.name || m.name)) {
            mm.color.lerp(new THREE.Color(opts.tintHex), 0.32);
          }
        });
      }
    }
  });

  // Normalize height to crisp ~1.88m realistic anime proportions
  const targetH = opts?.targetHeight ?? 1.88;
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const scale = targetH / Math.max(0.2, size.y);
  scene.scale.setScalar(scale);
  scene.updateMatrixWorld(true);
  const groundedBox = new THREE.Box3().setFromObject(scene);
  if (Number.isFinite(groundedBox.min.y)) {
    scene.position.y -= groundedBox.min.y;
  }

  root.add(scene);

  // Floating glowing elemental catalyst spirit orb (Barbara/Genshin style!)
  if (opts?.hasCatalyst) {
    const catGroup = new THREE.Group();
    catGroup.name = 'catalyst_orb';
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      new THREE.MeshBasicMaterial({ color: opts.auraHex ?? 0x7ad7f0 })
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.025, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    halo.rotation.x = Math.PI * 0.38;
    const halo2 = halo.clone();
    halo2.rotation.y = Math.PI * 0.45;
    catGroup.add(core, halo, halo2);
    catGroup.position.set(-0.62, 1.38, -0.18);
    root.add(catGroup);
  }

  return { vrm, root, height: targetH };
}

export class VRMController {
  public vrm: VRM;
  public root: THREE.Group;
  private anim: AnimKey = 'idle';
  private animTime = 0;
  private lockTimer = 0;
  private blinkTimer = 2.6;
  private blinkPhase = 0;
  private catalyst: THREE.Object3D | null;
  private hasWeapon = false;
  private weaponFingerCurl = 1.05;
  private baseHipY = 0.95;
  private tmpEuler = new THREE.Euler();
  private tmpQuat = new THREE.Quaternion();

  constructor(vrm: VRM, root: THREE.Group) {
    this.vrm = vrm;
    this.root = root;
    this.catalyst = root.getObjectByName('catalyst_orb') || null;
    const hips = vrm.humanoid?.getNormalizedBoneNode('hips');
    if (hips) this.baseHipY = hips.position.y;
  }

  public play(key: AnimKey, _fade = 0.12, forceLock = 0, _timeScale = 1.0): void {
    if (this.anim === 'death' && key !== 'death') return;
    if (forceLock <= 0 && this.lockTimer > 0 && key !== 'death') return;
    if (forceLock > 0) this.lockTimer = forceLock;
    if (this.anim !== key || forceLock > 0) {
      this.anim = key;
      this.animTime = 0;
    }
  }

  /**
   * Dynamically anchors a 3D weapon into the character's raw hand bone socket
   * by measuring the skeleton's own wrist->knuckle palm center and applying the
   * per-character/per-VRM offset, rotation, length, and grip ratio.
   */
  public attachWeaponToHand(
    weaponRoot: THREE.Group,
    opts?: {
      targetLength?: number;
      gripRatio?: number;
      palmFactor?: number;
      rot?: [number, number, number];
      offset?: [number, number, number];
      fingerCurl?: number;
      hand?: 'right' | 'left';
    }
  ): void {
    const isLeft = opts?.hand === 'left';
    const boneName = isLeft ? 'leftHand' : 'rightHand';
    const hand =
      this.vrm.humanoid?.getRawBoneNode(boneName) ||
      this.vrm.humanoid?.getNormalizedBoneNode(boneName);
    if (!hand) return;

    // Dynamically measure the skeleton's real palm center from its own finger bones!
    const midBone = this.vrm.humanoid?.getRawBoneNode(isLeft ? 'leftMiddleProximal' : 'rightMiddleProximal');
    const idxBone = this.vrm.humanoid?.getRawBoneNode(isLeft ? 'leftIndexProximal' : 'rightIndexProximal');
    const litBone = this.vrm.humanoid?.getRawBoneNode(isLeft ? 'leftLittleProximal' : 'rightLittleProximal');

    const palmFactor = opts?.palmFactor ?? 0.82;
    const palmAnchor = new THREE.Vector3(isLeft ? -0.06 : 0.06, 0, 0);
    if (midBone) {
      palmAnchor.copy(midBone.position).multiplyScalar(palmFactor);
      if (idxBone && litBone) {
        // Center Z precisely between index and pinky knuckles
        palmAnchor.z = (idxBone.position.z + litBone.position.z) * 0.5 * palmFactor;
      }
    }

    // Reset transforms before measuring real weapon dimensions
    weaponRoot.position.set(0, 0, 0);
    weaponRoot.rotation.set(0, 0, 0);
    weaponRoot.scale.setScalar(1);
    weaponRoot.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(weaponRoot);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const longest = Math.max(0.01, size.x, size.y, size.z);
    const targetLen = opts?.targetLength ?? 1.22;
    const s = targetLen / longest;

    // Compensate parent vrm.scene uniform scale so weapon stays real-world sized
    const sceneScale = Math.max(0.01, this.vrm.scene.scale.y);
    const finalScale = s / sceneScale;

    // Shift grip/hilt (along vertical Y axis) directly to pivot origin (0,0,0)
    const gripRatio = opts?.gripRatio ?? 0.18;
    const gripY = box.min.y + size.y * gripRatio;
    weaponRoot.position.set(-center.x, -gripY, -center.z);

    const pivot = new THREE.Group();
    pivot.name = 'weapon_socket';
    pivot.add(weaponRoot);
    pivot.scale.setScalar(finalScale);

    const off = opts?.offset ?? [0, 0, 0];
    pivot.position.set(
      palmAnchor.x + off[0],
      palmAnchor.y + off[1],
      palmAnchor.z + off[2]
    );

    const rot = opts?.rot ?? [-Math.PI * 0.42, 0.08, 0.04];
    pivot.rotation.set(rot[0], rot[1], rot[2]);

    hand.add(pivot);
    this.hasWeapon = true;
    this.weaponFingerCurl = opts?.fingerCurl ?? 1.05;
  }

  private setBone(name: Parameters<NonNullable<VRM['humanoid']>['getNormalizedBoneNode']>[0], rx: number, ry: number, rz: number, lerp = 0.24): void {
    const b = this.vrm.humanoid?.getNormalizedBoneNode(name);
    if (!b) return;
    this.tmpEuler.set(rx, ry, rz, 'XYZ');
    this.tmpQuat.setFromEuler(this.tmpEuler);
    b.quaternion.slerp(this.tmpQuat, lerp);
  }

  public update(dt: number): void {
    this.animTime += dt;
    if (this.lockTimer > 0) this.lockTimer = Math.max(0, this.lockTimer - dt);

    const t = this.animTime;
    const hips = this.vrm.humanoid?.getNormalizedBoneNode('hips');

    // Hip bob relative to each model's own resting height
    if (hips) {
      let targetHipY = this.baseHipY;
      if (this.anim === 'run') targetHipY = this.baseHipY - 0.04 + Math.abs(Math.sin(t * 11.2)) * 0.06;
      else if (this.anim === 'walk') targetHipY = this.baseHipY - 0.02 + Math.abs(Math.sin(t * 6.5)) * 0.03;
      else if (this.anim === 'dodge') targetHipY = this.baseHipY - 0.24;
      else if (this.anim === 'death') targetHipY = this.baseHipY - 0.65;
      hips.position.y += (targetHipY - hips.position.y) * Math.min(1, dt * 10);
    }

    // Verified VRM 0.x bone space (all 8 project VRM files have rightArm=+X, leftArm=-X, nose=-Z, identity rest rotations):
    //   * rightUpperArm: rz < 0 lowers arm to torso; leftUpperArm: rz > 0 lowers arm to torso.
    //   * rightLowerArm: ry > 0 bends elbow forward (+Z world); leftLowerArm: ry < 0 bends elbow forward.
    //   * Legs (-Y): rx > 0 swings leg forward (+Z world); knee rx < 0 bends backward.
    //   * Spine (+Y): rx < 0 leans torso forward; Right fingers (+X): rz < 0 curls downward into palm.
    if (this.anim === 'idle') {
      const b = Math.sin(t * 2.1);
      this.setBone('hips', 0, b * 0.025, 0, 0.18);
      this.setBone('spine', -0.04 + b * 0.015, 0, 0, 0.18);
      this.setBone('chest', b * 0.015, 0, 0, 0.18);
      this.setBone('neck', 0, Math.sin(t * 0.8) * 0.05, 0, 0.12);
      this.setBone('head', 0.02 + b * 0.012, Math.sin(t * 0.7) * 0.07, 0, 0.12);

      if (this.hasWeapon) {
        // Heroic torso-level guard stance (hands at y ≈ 1.07–1.11m, blade diagonal forward)
        this.setBone('rightUpperArm', 0.06, 0.22, -1.16 - b * 0.02, 0.22);
        this.setBone('rightLowerArm', 0, 0.72, -0.08, 0.22);
        this.setBone('leftUpperArm', 0.05, -0.15, 1.18 + b * 0.02, 0.22);
        this.setBone('leftLowerArm', 0, -0.42, 0.06, 0.22);
      } else {
        // Relaxed anime idle stance (hands at hip/waist height)
        this.setBone('rightUpperArm', 0.04, 0.08, -1.24 - b * 0.025, 0.2);
        this.setBone('rightLowerArm', 0, 0.22, 0, 0.2);
        this.setBone('leftUpperArm', 0.04, -0.08, 1.24 + b * 0.025, 0.2);
        this.setBone('leftLowerArm', 0, -0.22, 0, 0.2);
      }
      this.setBone('leftUpperLeg', 0, 0, -0.02, 0.18);
      this.setBone('rightUpperLeg', 0, 0, 0.02, 0.18);
      this.setBone('leftLowerLeg', -0.04, 0, 0, 0.18);
      this.setBone('rightLowerLeg', -0.04, 0, 0, 0.18);
    } else if (this.anim === 'walk' || this.anim === 'run') {
      const isRun = this.anim === 'run';
      const f = isRun ? 11.2 : 6.5;
      const amp = isRun ? 0.62 : 0.36;
      const s = Math.sin(t * f);
      this.setBone('hips', isRun ? -0.1 : -0.03, s * 0.08, s * 0.03, 0.28);
      this.setBone('spine', isRun ? -0.14 : -0.05, -s * 0.06, 0, 0.25);
      this.setBone('chest', -0.05, -s * 0.04, 0, 0.25);
      this.setBone('neck', 0, 0, 0, 0.25);
      this.setBone('head', isRun ? 0.12 : 0.04, 0, 0, 0.22);

      // Legs swing forward (+X) and knees bend back (-X)
      this.setBone('leftUpperLeg', s * amp, 0, 0, 0.35);
      this.setBone('rightUpperLeg', -s * amp, 0, 0, 0.35);
      this.setBone('leftLowerLeg', Math.min(-0.04, -Math.max(0, -s) * 0.72 - 0.06), 0, 0, 0.32);
      this.setBone('rightLowerLeg', Math.min(-0.04, -Math.max(0, s) * 0.72 - 0.06), 0, 0, 0.32);

      // Arms held comfortably at torso height while running
      if (this.hasWeapon) {
        this.setBone('rightUpperArm', 0.08 - s * 0.16, 0.28, -1.16, 0.3);
        this.setBone('rightLowerArm', 0, 0.76, 0, 0.3);
      } else {
        this.setBone('rightUpperArm', 0.06 - s * (amp * 0.65), 0.1, -1.2, 0.3);
        this.setBone('rightLowerArm', 0, isRun ? 0.62 : 0.32, 0, 0.28);
      }
      this.setBone('leftUpperArm', 0.06 + s * (amp * 0.72), -0.14, 1.18, 0.32);
      this.setBone('leftLowerArm', 0, isRun ? -0.68 : -0.35, 0, 0.28);
    } else if (this.anim === 'jump') {
      this.setBone('spine', -0.08, 0, 0, 0.24);
      this.setBone('rightUpperArm', 0.15, 0.2, -0.92, 0.24);
      this.setBone('rightLowerArm', 0, 0.6, 0, 0.24);
      this.setBone('leftUpperArm', 0.12, -0.18, 0.92, 0.24);
      this.setBone('leftLowerArm', 0, -0.5, 0, 0.24);
      this.setBone('leftUpperLeg', 0.55, 0, 0, 0.24);
      this.setBone('rightUpperLeg', 0.25, 0, 0, 0.24);
      this.setBone('leftLowerLeg', -0.82, 0, 0, 0.24);
      this.setBone('rightLowerLeg', -0.42, 0, 0, 0.24);
    } else if (this.anim === 'dodge') {
      this.setBone('spine', -0.45, 0, 0, 0.35);
      this.setBone('rightUpperArm', -0.25, -0.15, -1.05, 0.35);
      this.setBone('rightLowerArm', 0, 0.5, 0, 0.35);
      this.setBone('leftUpperArm', -0.25, 0.15, 1.05, 0.35);
      this.setBone('leftLowerArm', 0, -0.4, 0, 0.35);
      this.setBone('leftUpperLeg', 0.55, 0, 0, 0.35);
      this.setBone('rightUpperLeg', -0.35, 0, 0, 0.35);
    } else if (this.anim === 'block') {
      // Defensive parry guard across the chest (hands at y ≈ 1.18–1.22m)
      this.setBone('spine', -0.06, 0.18, 0, 0.28);
      this.setBone('rightUpperArm', 0, 0.75, -0.92, 0.32);
      this.setBone('rightLowerArm', 0, 1.25, 0, 0.32);
      this.setBone('leftUpperArm', 0, -0.62, 1.0, 0.32);
      this.setBone('leftLowerArm', 0, -1.05, 0, 0.32);
      this.setBone('leftUpperLeg', 0.22, 0, -0.08, 0.25);
      this.setBone('rightUpperLeg', -0.22, 0, 0.08, 0.25);
    } else if (this.anim === 'attack1' || this.anim === 'attack2' || this.anim === 'heavy') {
      // Horizontal/diagonal torso-level anime sword slashes (never raised above head!)
      const p = Math.min(1, t / (this.anim === 'heavy' ? 0.5 : 0.3));
      const swing = Math.sin(p * Math.PI);
      const dir = this.anim === 'attack2' ? -1 : 1;
      this.setBone('spine', -0.14 * swing, dir * (0.48 - p * 1.15), 0, 0.42);
      this.setBone('chest', -0.1 * swing, dir * (0.32 - p * 0.85), 0, 0.42);
      this.setBone('rightUpperArm', 0.15 * swing, dir * (-0.35 + p * 1.45), -0.92 - 0.18 * (1 - swing), 0.45);
      this.setBone('rightLowerArm', 0, 0.65 + 0.35 * swing, 0, 0.42);
      this.setBone('leftUpperArm', 0.1, -0.25, 1.12, 0.35);
      this.setBone('leftLowerArm', 0, -0.55, 0, 0.35);
      this.setBone('leftUpperLeg', 0.3 * swing, 0, 0, 0.35);
      this.setBone('rightUpperLeg', -0.3 * swing, 0, 0, 0.35);
    } else if (this.anim === 'skill') {
      // Heroic forward chest-level casting pose
      const p = Math.min(1, t / 0.5);
      const s = Math.sin(p * Math.PI);
      this.setBone('spine', -0.12 * s, 0, 0, 0.3);
      this.setBone('head', 0.06 * s, 0, 0, 0.3);
      this.setBone('rightUpperArm', 0.1, 0.62 * s, -0.96, 0.32);
      this.setBone('rightLowerArm', 0, 0.85 * s + 0.25, 0, 0.32);
      this.setBone('leftUpperArm', 0.1, -0.62 * s, 0.96, 0.32);
      this.setBone('leftLowerArm', 0, -0.85 * s - 0.25, 0, 0.32);
    } else if (this.anim === 'hit') {
      this.setBone('spine', 0.24, 0.12, 0, 0.4);
      this.setBone('head', 0.16, -0.12, 0, 0.4);
    } else if (this.anim === 'swim') {
      // Verified horizontal face-down (de bruços) freestyle stroke in VRM 0.x bone space:
      // hips.rx = -1.38 (-79°) + spine.rx = -0.10 + chest.rx = -0.04 pitches body flat face-down;
      // neck/head lift positively so eyes stay above the waterline looking straight ahead;
      // arms alternate reaching +0.96m forward (+Z world) and pulling down/back through water.
      const stroke = Math.sin(t * 4.2);
      const kick = Math.sin(t * 8.4);
      this.setBone('hips', -1.38, 0, stroke * 0.14, 0.22);
      this.setBone('spine', -0.1, stroke * 0.08, 0, 0.22);
      this.setBone('chest', -0.04, stroke * 0.06, 0, 0.22);
      this.setBone('neck', 0.55, 0, 0, 0.22);
      this.setBone('head', 0.75, 0, 0, 0.22);
      this.setBone('rightUpperArm', 0, -stroke * 0.55, 0.25 + stroke * 0.72, 0.24);
      this.setBone('rightLowerArm', 0, 0.25 + Math.max(0, -stroke) * 0.45, 0.15, 0.24);
      this.setBone('leftUpperArm', 0, -stroke * 0.55, -0.25 + stroke * 0.72, 0.24);
      this.setBone('leftLowerArm', 0, -0.25 - Math.max(0, stroke) * 0.45, -0.15, 0.24);
      this.setBone('leftUpperLeg', 0.18 * kick, 0, -0.04, 0.28);
      this.setBone('rightUpperLeg', -0.18 * kick, 0, 0.04, 0.28);
      this.setBone('leftLowerLeg', -0.12 - Math.max(0, -kick) * 0.22, 0, 0, 0.26);
      this.setBone('rightLowerLeg', -0.12 - Math.max(0, kick) * 0.22, 0, 0, 0.26);
    } else if (this.anim === 'death') {
      this.setBone('spine', 0.95, 0, 0, 0.14);
      this.setBone('rightUpperArm', 0.1, 0, -1.1, 0.14);
      this.setBone('leftUpperArm', 0.1, 0, 1.1, 0.14);
    }

    // Subtle expressive anime blinking
    if (this.vrm.expressionManager) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkPhase += dt * 9.5;
        const val = Math.sin(this.blinkPhase);
        this.vrm.expressionManager.setValue('blink', Math.max(0, val));
        if (this.blinkPhase >= Math.PI) {
          this.blinkPhase = 0;
          this.blinkTimer = 2.5 + Math.random() * 3.5;
          this.vrm.expressionManager.setValue('blink', 0);
        }
      }
      this.vrm.expressionManager.setValue('happy', this.anim === 'idle' ? 0.18 : 0);
      this.vrm.expressionManager.setValue('angry', this.anim === 'attack1' || this.anim === 'heavy' || this.anim === 'skill' ? 0.55 : 0);
    }

    // Orbit floating elemental catalyst orb smoothly
    if (this.catalyst) {
      this.catalyst.position.y = 1.38 + Math.sin(performance.now() * 0.0032) * 0.1;
      this.catalyst.rotation.y += dt * 1.9;
    }

    // Curl right-hand fingers downward (-Z in VRM 0.x +X finger space) firmly around the grip
    if (this.hasWeapon) {
      const curl = -this.weaponFingerCurl;
      this.setBone('rightIndexProximal', 0, 0, curl, 0.5);
      this.setBone('rightIndexIntermediate', 0, 0, curl * 0.85, 0.5);
      this.setBone('rightMiddleProximal', 0, 0, curl, 0.5);
      this.setBone('rightMiddleIntermediate', 0, 0, curl * 0.85, 0.5);
      this.setBone('rightRingProximal', 0, 0, curl, 0.5);
      this.setBone('rightRingIntermediate', 0, 0, curl * 0.85, 0.5);
      this.setBone('rightLittleProximal', 0, 0, curl, 0.5);
      this.setBone('rightThumbProximal', -0.25, 0.45, -0.35, 0.5);
    }

    // Physics update (swaying 3D hair, sleeves, ribbons, skirts!)
    this.vrm.update(dt);
  }

  public dispose(): void {
    VRMUtils.deepDispose(this.vrm.scene);
  }
}
