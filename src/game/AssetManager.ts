import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedGLTF {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<LoadedGLTF>>();
  private toonGradient: THREE.DataTexture;

  constructor() {
    // 4-band anime cel-shading gradient map
    const colors = new Uint8Array([
      90, 90, 102, 255,
      152, 152, 165, 255,
      215, 215, 222, 255,
      255, 255, 255, 255,
    ]);
    this.toonGradient = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
    this.toonGradient.minFilter = THREE.NearestFilter;
    this.toonGradient.magFilter = THREE.NearestFilter;
    this.toonGradient.needsUpdate = true;
  }

  public load(url: string): Promise<LoadedGLTF> {
    const base = import.meta.env.BASE_URL || './';
    const resolved = url.startsWith('/') ? `${base.replace(/\/$/, '')}${url}` : url;
    if (!this.cache.has(resolved)) {
      const p = new Promise<LoadedGLTF>((resolve, reject) => {
        this.loader.load(
          resolved,
          (gltf) => {
            resolve({ scene: gltf.scene, animations: gltf.animations || [] });
          },
          undefined,
          (err) => {
            this.cache.delete(resolved);
            reject(err);
          }
        );
      });
      this.cache.set(resolved, p);
    }
    return this.cache.get(resolved)!;
  }

  /**
   * Instantiates a fresh clone (supporting rigged SkinnedMesh via SkeletonUtils)
   * with anime cel-shaded styling and optional tint/emissive customization.
   */
  public async instantiate(
    url: string,
    opts?: {
      scale?: number;
      targetHeight?: number;
      tint?: number;
      emissive?: number;
      emissiveIntensity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      useToon?: boolean;
      autoGround?: boolean;
    }
  ): Promise<{ root: THREE.Group; model: THREE.Object3D; animations: THREE.AnimationClip[]; height: number }> {
    const asset = await this.load(url);
    const cloned = cloneSkeleton(asset.scene) as THREE.Group;

    const cast = opts?.castShadow ?? true;
    const receive = opts?.receiveShadow ?? true;
    const useToon = opts?.useToon ?? false;

    const HIDE_KAYKIT_PROPS = new Set([
      // Knight: keep 1H_Sword + Badge_Shield only
      '1H_Sword_Offhand', '2H_Sword', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield',
      // Barbarian: keep 2H_Axe only
      '1H_Axe_Offhand', '1H_Axe', 'Barbarian_Round_Shield', 'Mug',
      // Rogue Hooded: keep 1H_Crossbow + Knife_Offhand only
      '2H_Crossbow', 'Knife', 'Throwable',
      // Mage: keep 2H_Staff + Spellbook only
      'Spellbook_open', '1H_Wand',
    ]);

    cloned.traverse((child) => {
      if (HIDE_KAYKIT_PROPS.has(child.name)) {
        child.visible = false;
        return;
      }
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const newMats = mats.map((m) => {
          if (!m) return m;
          const std = m as THREE.MeshStandardMaterial;
          if (useToon) {
            const toon = new THREE.MeshToonMaterial({
              color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
              map: std.map || null,
              gradientMap: this.toonGradient,
              side: THREE.FrontSide,
              emissive: opts?.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
              emissiveIntensity: opts?.emissiveIntensity ?? 0.25,
            });
            if (opts?.tint !== undefined && opts.tint !== 0xffffff) {
              toon.color.multiply(new THREE.Color(opts.tint));
            }
            return toon;
          } else {
            const c = std.clone();
            if (opts?.tint !== undefined && opts.tint !== 0xffffff && c.color) {
              c.color.multiply(new THREE.Color(opts.tint));
            }
            if (opts?.emissive !== undefined && c.emissive) {
              c.emissive.setHex(opts.emissive);
              c.emissiveIntensity = opts?.emissiveIntensity ?? 0.3;
            }
            if (c.roughness !== undefined) c.roughness = Math.max(0.62, c.roughness);
            return c;
          }
        });
        mesh.material = Array.isArray(mesh.material) ? newMats : newMats[0];
      }
    });

    const root = new THREE.Group();
    root.add(cloned);

    // Compute bounds to normalize height/scale and ground feet at y = 0
    if (opts?.targetHeight !== undefined) {
      const box = new THREE.Box3().setFromObject(cloned);
      const sz = box.getSize(new THREE.Vector3());
      const curH = Math.max(0.01, sz.y);
      const s = opts.targetHeight / curH;
      cloned.scale.setScalar(s);
    } else if (opts?.scale !== undefined) {
      cloned.scale.setScalar(opts.scale);
    }

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    if (opts?.autoGround !== false && Number.isFinite(box.min.y)) {
      cloned.position.y -= box.min.y;
    }

    return { root, model: cloned, animations: asset.animations, height: Math.max(0.2, size.y) };
  }

  public async attachToBone(
    model: THREE.Object3D,
    boneName: string,
    url: string,
    scale: number,
    pos: [number, number, number],
    rot: [number, number, number],
    glowColor?: number
  ): Promise<void> {
    let target: THREE.Object3D | null = null;
    model.traverse((obj) => {
      if (!target && obj.name.toLowerCase() === boneName.toLowerCase()) {
        target = obj;
      }
    });
    if (!target) return;
    const item = await this.instantiate(url, { scale, autoGround: false, useToon: true, emissive: glowColor ?? 0x332200, emissiveIntensity: 0.15 });
    item.root.position.set(pos[0], pos[1], pos[2]);
    item.root.rotation.set(rot[0], rot[1], rot[2]);
    (target as THREE.Object3D).add(item.root);
  }
}
