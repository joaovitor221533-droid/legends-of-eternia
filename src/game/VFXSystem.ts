import * as THREE from 'three';
import type { FloatingTextItem } from '../types/game';
import { createMagicCircleTexture, createRibbonTexture, createSoftSpriteTexture } from './ProceduralTextures';

interface ActiveVfx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  update: (t: number, dt: number) => void;
}

interface WorldFloatingText {
  id: number;
  worldPos: THREE.Vector3;
  vy: number;
  text: string;
  kind: FloatingTextItem['kind'];
  life: number;
  maxLife: number;
}

/**
 * Genshin-inspired additive anime combat VFX:
 * layered ribbon slash arcs, iridescent Hydro/elemental waves, sparkle sprites,
 * rising light beams, arcane magic circles, crystal shards, lightning bolts,
 * double shockwaves, and floating combat numbers.
 */
export class VFXSystem {
  private scene: THREE.Scene;
  private effects: ActiveVfx[] = [];
  private texts: WorldFloatingText[] = [];
  private nextTextId = 1;

  private ringGeo = new THREE.RingGeometry(0.65, 1.0, 36);
  private slashGeo = new THREE.TorusGeometry(1.75, 0.22, 8, 28, Math.PI * 1.15);
  private innerSlashGeo = new THREE.TorusGeometry(1.75, 0.08, 6, 28, Math.PI * 1.15);
  private ribbonGeo = new THREE.CylinderGeometry(2.6, 2.8, 0.55, 28, 1, true, 0, Math.PI * 1.7);
  private beamGeo = new THREE.CylinderGeometry(0.55, 1.35, 18, 16, 1, true);
  private coreGeo = new THREE.SphereGeometry(0.65, 14, 14);
  private circleGeo = new THREE.PlaneGeometry(2, 2);
  private shardGeo = new THREE.OctahedronGeometry(0.32, 0);

  private glowTex: THREE.CanvasTexture;
  private sparkleTex: THREE.CanvasTexture;
  private ribbonTex: THREE.CanvasTexture;
  private magicCircleTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.ringGeo.rotateX(-Math.PI / 2);
    this.circleGeo.rotateX(-Math.PI / 2);
    this.shardGeo.scale(0.55, 2.35, 0.55);
    this.glowTex = createSoftSpriteTexture('glow');
    this.sparkleTex = createSoftSpriteTexture('sparkle');
    this.ribbonTex = createRibbonTexture();
    this.magicCircleTex = createMagicCircleTexture();
  }

  public addFloatingText(pos: THREE.Vector3, text: string, kind: FloatingTextItem['kind'] = 'normal'): void {
    this.texts.push({
      id: this.nextTextId++,
      worldPos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 2.25, (Math.random() - 0.5) * 0.7)),
      vy: kind === 'crit' ? 2.8 : 2.0,
      text,
      kind,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.texts.length > 26) this.texts.shift();
  }

  /** Multi-layered anime glowing slash arc with white-hot core + colored aura */
  public spawnSlash(pos: THREE.Vector3, yaw: number, color = 0x7ad7f0, scale = 1.0): void {
    const group = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    group.add(new THREE.Mesh(this.slashGeo, outerMat));
    group.add(new THREE.Mesh(this.innerSlashGeo, innerMat));
    group.position.set(pos.x, pos.y + 1.15, pos.z);
    group.rotation.set(Math.PI / 2, yaw + Math.PI * 0.2, (Math.random() - 0.5) * 0.55);
    group.scale.setScalar(scale);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: 0.28,
      maxLife: 0.28,
      update: (t) => {
        outerMat.opacity = (1 - t) * 0.95;
        innerMat.opacity = Math.max(0, (1 - t * 1.25));
        group.scale.setScalar(scale * (0.9 + t * 0.6));
        group.rotation.y = yaw + t * 1.8;
      },
    });
    this.spawnBurst(pos, color, 6, 4.5);
  }

  /** Barbara-style flowing luminous elemental ribbon ring (photo-1.jpg vibe!) */
  public spawnElementalRibbon(pos: THREE.Vector3, color = 0x54cbf2, accent = 0xe879f9, duration = 0.85): void {
    const group = new THREE.Group();
    const mat1 = new THREE.MeshBasicMaterial({
      map: this.ribbonTex,
      color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mat2 = new THREE.MeshBasicMaterial({
      map: this.ribbonTex,
      color: accent,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m1 = new THREE.Mesh(this.ribbonGeo, mat1);
    const m2 = new THREE.Mesh(this.ribbonGeo, mat2);
    m2.rotation.y = Math.PI;
    m2.scale.set(0.88, 0.72, 0.88);
    m2.position.y = 0.35;
    group.add(m1, m2);
    group.position.set(pos.x, pos.y + 1.0, pos.z);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: duration,
      maxLife: duration,
      update: (t) => {
        group.rotation.y += 0.14;
        const s = 0.8 + t * 1.1;
        group.scale.set(s, 1 + Math.sin(t * Math.PI) * 0.5, s);
        mat1.opacity = (1 - t) * 0.92;
        mat2.opacity = (1 - t) * 0.82;
      },
    });
  }

  public spawnShockwave(pos: THREE.Vector3, radius: number, color = 0xffd45c, duration = 0.5): void {
    const makeRing = (delayScale: number, col: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.18, pos.z);
      this.scene.add(mesh);

      this.effects.push({
        mesh,
        life: duration,
        maxLife: duration,
        update: (t) => {
          mesh.scale.setScalar(0.35 + t * radius * delayScale);
          mat.opacity = (1 - t) * 0.88;
        },
      });
    };
    makeRing(1.0, color);
    makeRing(0.72, 0xffffff);
  }

  public spawnBurst(pos: THREE.Vector3, color = 0xffd45c, count = 12, spread = 5.5): void {
    for (let i = 0; i < count; i++) {
      const useSparkle = i % 2 === 0;
      const mat = new THREE.SpriteMaterial({
        map: useSparkle ? this.sparkleTex : this.glowTex,
        color: i % 4 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos).add(new THREE.Vector3(0, 1.15, 0));
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * spread;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 4.5, Math.sin(ang) * spd);
      const baseSz = useSparkle ? 0.65 + Math.random() * 0.45 : 0.45 + Math.random() * 0.35;
      sp.scale.setScalar(baseSz);
      this.scene.add(sp);

      this.effects.push({
        mesh: sp,
        life: 0.5 + Math.random() * 0.18,
        maxLife: 0.68,
        update: (t, dt) => {
          vel.y -= 7.2 * dt;
          sp.position.addScaledVector(vel, dt);
          sp.scale.setScalar(Math.max(0.05, baseSz * (1 - t * 0.75)));
          mat.opacity = 1 - t;
        },
      });
    }
  }

  public spawnBeam(pos: THREE.Vector3, color = 0x7ad7f0, duration = 0.65): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.position.set(pos.x, pos.y + 9, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      life: duration,
      maxLife: duration,
      update: (t) => {
        mesh.scale.set(1.25 - t * 0.85, 1, 1.25 - t * 0.85);
        mat.opacity = (1 - t) * 0.92;
      },
    });
    this.spawnShockwave(pos, 5.5, color, duration);
    this.spawnMagicCircle(pos, 3.6, color, duration + 0.25, false);
    this.spawnElementalRibbon(pos, color, 0xffffff, duration);
  }

  public spawnHealAura(pos: THREE.Vector3, color = 0x66f0a5): void {
    this.spawnShockwave(pos, 4.2, color, 0.78);
    this.spawnMagicCircle(pos, 3.2, color, 1.05, false);
    this.spawnElementalRibbon(pos, color, 0x7ad7f0, 0.95);
    this.spawnBurst(pos, color, 16, 3.6);
  }

  /** Intricate rotating arcane rune circle projected onto the ground beneath spells & ultimates */
  public spawnMagicCircle(pos: THREE.Vector3, radius = 3.2, color = 0xffd45c, duration = 1.0, isHdr = false): void {
    const mat = new THREE.MeshBasicMaterial({
      map: this.magicCircleTex,
      color: isHdr ? this.hdrColor(color, 2.2) : color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: !isHdr,
    });
    const mesh = new THREE.Mesh(this.circleGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.2, pos.z);
    mesh.scale.setScalar(0.35);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      life: duration,
      maxLife: duration,
      update: (t, dt) => {
        const ease = 1 - Math.pow(1 - Math.min(1, t * 3.0), 3);
        const s = radius * (0.45 + ease * 0.55);
        mesh.scale.setScalar(s);
        mesh.rotation.y += dt * (isHdr ? 2.1 : 1.35);
        mat.opacity = t < 0.15 ? (t / 0.15) * 0.92 : Math.max(0, (1 - (t - 0.15) / 0.85) * 0.92);
      },
    });
  }

  /** Radial burst of faceted ice/crystal shards shooting upward on nova/frost/arcane spells */
  public spawnCrystalShards(pos: THREE.Vector3, color = 0x7ad7f0, count = 10, radius = 3.2): void {
    const group = new THREE.Group();
    const shards: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; targetH: number; ang: number }[] = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = radius * (0.42 + Math.random() * 0.42);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.shardGeo, mat);
      const h = 0.75 + Math.random() * 0.85;
      m.position.set(Math.cos(ang) * dist, 0.2, Math.sin(ang) * dist);
      m.rotation.set(Math.sin(ang) * 0.42, -ang, -Math.cos(ang) * 0.42);
      m.scale.set(0.65, 0.1, 0.65);
      group.add(m);
      shards.push({ mesh: m, mat, targetH: h, ang });
    }
    group.position.copy(pos);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: 0.82,
      maxLife: 0.82,
      update: (t) => {
        const pop = Math.min(1, t * 4.5);
        const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
        for (const s of shards) {
          s.mesh.scale.y = s.targetH * pop * (0.7 + fade * 0.3);
          s.mesh.position.y = 0.25 + s.targetH * 0.38 * pop;
          s.mat.opacity = fade * 0.88;
        }
      },
    });
  }

  /** Jagged vertical thunderbolt strike with glowing outer halo */
  public spawnLightningBolt(pos: THREE.Vector3, color = 0x99ebff): void {
    const group = new THREE.Group();
    const pts: THREE.Vector3[] = [];
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const jitter = i === 0 || i === segs ? 0 : (1 - f * 0.4) * 1.15;
      pts.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * jitter * 2,
          (1 - f) * 18,
          (Math.random() - 0.5) * jitter * 2
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
    const bolt = new THREE.Line(geo, mat);
    group.add(bolt);
    const light = new THREE.PointLight(color, 7.0, 16, 1.8);
    light.position.set(0, 1.5, 0);
    group.add(light);
    group.position.copy(pos);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: 0.36,
      maxLife: 0.36,
      update: (t) => {
        mat.opacity = (1 - t) * (t < 0.15 || (t > 0.3 && t < 0.45) ? 1.0 : 0.72);
        light.intensity = (1 - t) * 7.5;
      },
    });
    this.spawnMagicCircle(pos, 3.8, color, 0.75, false);
    this.spawnShockwave(pos, 4.8, color, 0.48);
  }

  /** Crisp expanding concentric water ripples + optional droplet splash on entry */
  public spawnWaterRipple(x: number, waterY: number, z: number, radius = 1.65, splash = false): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd9f8ff,
      transparent: true,
      opacity: splash ? 0.85 : 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, waterY + 0.09, z);
    this.scene.add(mesh);

    const dur = splash ? 0.68 : 0.75;
    this.effects.push({
      mesh,
      life: dur,
      maxLife: dur,
      update: (t) => {
        mesh.scale.setScalar(0.35 + t * radius);
        mat.opacity = (1 - t) * (splash ? 0.82 : 0.5);
      },
    });

    if (splash) {
      for (let i = 0; i < 8; i++) {
        const smat = new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xcff7ff,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(smat);
        sp.position.set(x + (Math.random() - 0.5) * 0.6, waterY + 0.25, z + (Math.random() - 0.5) * 0.6);
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.0 + Math.random() * 2.2;
        const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 2.4, Math.sin(ang) * spd);
        const sz = 0.24 + Math.random() * 0.22;
        sp.scale.setScalar(sz);
        this.scene.add(sp);
        this.effects.push({
          mesh: sp,
          life: 0.48,
          maxLife: 0.48,
          update: (t, dt) => {
            vel.y -= 8.2 * dt;
            sp.position.addScaledVector(vel, dt);
            smat.opacity = (1 - t) * 0.9;
          },
        });
      }
    }
  }

  private hdrColor(hex: number, mult = 2.6): THREE.Color {
    return new THREE.Color(hex).multiplyScalar(mult);
  }

  /** Rising HDR fiery embers tuned above bloom threshold (1.05) for selective fire glow */
  public spawnFireEmbers(pos: THREE.Vector3, color = 0xff5a26, count = 16, spread = 4.5): void {
    for (let i = 0; i < count; i++) {
      const hot = i % 3 === 0 ? 0xffd26b : color;
      const mat = new THREE.SpriteMaterial({
        map: i % 2 === 0 ? this.sparkleTex : this.glowTex,
        color: this.hdrColor(hot, i % 3 === 0 ? 3.2 : 2.3),
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4));
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * spread;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 3.2 + Math.random() * 5.2, Math.sin(ang) * spd);
      const sz = 0.55 + Math.random() * 0.55;
      sp.scale.setScalar(sz);
      this.scene.add(sp);

      this.effects.push({
        mesh: sp,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        update: (t, dt) => {
          vel.x *= 0.96;
          vel.z *= 0.96;
          vel.y -= 2.8 * dt;
          sp.position.addScaledVector(vel, dt);
          sp.scale.setScalar(Math.max(0.06, sz * (1 - t * 0.72)));
          mat.opacity = 1 - t * t;
        },
      });
    }
  }

  /** Transient HDR fiery core flash + dynamic orange point light */
  private spawnFireFlash(pos: THREE.Vector3, color = 0xff4d1f, radius = 2.6, duration = 0.55): void {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: this.hdrColor(0xffc966, 3.0),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const shellMat = new THREE.MeshBasicMaterial({
      color: this.hdrColor(color, 2.4),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const core = new THREE.Mesh(this.coreGeo, coreMat);
    const shell = new THREE.Mesh(this.coreGeo, shellMat);
    shell.scale.setScalar(1.55);
    group.add(core, shell);
    group.position.set(pos.x, pos.y + 1.15, pos.z);

    const flashLight = new THREE.PointLight(color, 6.5, radius * 4.2, 1.8);
    flashLight.position.set(0, 0.4, 0);
    group.add(flashLight);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: duration,
      maxLife: duration,
      update: (t) => {
        const s = 0.55 + Math.sin(t * Math.PI * 0.7) * (radius * 0.75);
        group.scale.setScalar(s);
        coreMat.opacity = Math.max(0, (1 - t * 1.15) * 0.95);
        shellMat.opacity = Math.max(0, (1 - t) * 0.78);
        flashLight.intensity = Math.max(0, (1 - t) * 7.2);
      },
    });
  }

  /** Blazing HDR flame slash wave that triggers selective UnrealBloomPass glow */
  public spawnFireSlash(pos: THREE.Vector3, yaw: number, color = 0xff5a26, scale = 1.65): void {
    const group = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      color: this.hdrColor(color, 2.6),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: this.hdrColor(0xffe08a, 3.1),
      transparent: true,
      opacity: 0.98,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    group.add(new THREE.Mesh(this.slashGeo, outerMat));
    group.add(new THREE.Mesh(this.innerSlashGeo, innerMat));
    const light = new THREE.PointLight(color, 5.0, 14, 1.8);
    group.add(light);
    group.position.set(pos.x, pos.y + 1.2, pos.z);
    group.rotation.set(Math.PI / 2, yaw + Math.PI * 0.2, (Math.random() - 0.5) * 0.45);
    group.scale.setScalar(scale);
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      life: 0.36,
      maxLife: 0.36,
      update: (t) => {
        outerMat.opacity = (1 - t) * 0.95;
        innerMat.opacity = Math.max(0, 1 - t * 1.2);
        light.intensity = (1 - t) * 5.2;
        group.scale.setScalar(scale * (0.9 + t * 0.72));
        group.rotation.y = yaw + t * 2.1;
      },
    });
    this.spawnFireEmbers(pos, color, 14, 5.2);
  }

  /** Explosive HDR fire nova for Pyromancer/Kael AoE, dash impact, and fire ultimates */
  public spawnFireNova(pos: THREE.Vector3, radius: number, color = 0xff451f, isUltimate = false): void {
    const dur = isUltimate ? 0.92 : 0.62;
    const makeRing = (mul: number, col: number, hdr: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color: this.hdrColor(col, hdr),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.set(pos.x, pos.y + 0.22, pos.z);
      this.scene.add(mesh);
      this.effects.push({
        mesh,
        life: dur,
        maxLife: dur,
        update: (t) => {
          mesh.scale.setScalar(0.45 + t * radius * mul);
          mat.opacity = (1 - t) * 0.92;
        },
      });
    };
    makeRing(1.05, color, 2.5);
    makeRing(0.76, 0xffd26b, 3.1);
    this.spawnMagicCircle(pos, isUltimate ? radius * 0.72 : radius * 0.56, color, dur + 0.2, true);
    this.spawnFireFlash(pos, color, isUltimate ? 4.4 : 2.8, dur * 0.85);
    this.spawnFireEmbers(pos, color, isUltimate ? 28 : 16, isUltimate ? 8.0 : 5.2);
    if (isUltimate) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.hdrColor(color, 2.6),
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const beam = new THREE.Mesh(this.beamGeo, mat);
      beam.position.set(pos.x, pos.y + 9, pos.z);
      this.scene.add(beam);
      this.effects.push({
        mesh: beam,
        life: dur,
        maxLife: dur,
        update: (t) => {
          beam.scale.set(1.5 - t * 0.95, 1, 1.5 - t * 0.95);
          mat.opacity = (1 - t) * 0.9;
        },
      });
    }
  }

  /** Falling blazing meteor sphere with HDR bloom impact burst */
  public spawnFireMeteor(pos: THREE.Vector3, color = 0xff3b1a, radius = 3.2): void {
    const start = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, 18, (Math.random() - 0.5) * 4));
    const mat = new THREE.MeshBasicMaterial({
      color: this.hdrColor(color, 3.0),
      transparent: true,
      opacity: 0.98,
      toneMapped: false,
    });
    const core = new THREE.Mesh(this.coreGeo, mat);
    core.scale.setScalar(1.35);
    const light = new THREE.PointLight(color, 6.0, 18, 1.8);
    core.add(light);
    core.position.copy(start);
    this.scene.add(core);

    let detonated = false;
    this.effects.push({
      mesh: core,
      life: 0.42,
      maxLife: 0.42,
      update: (t) => {
        core.position.lerpVectors(start, pos, t * t);
        if (t > 0.9 && !detonated) {
          detonated = true;
          this.spawnFireNova(pos, radius, color, false);
        }
      },
    });
  }

  public update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.mesh.traverse((child) => {
          const mat = (child as THREE.Mesh).material;
          if (mat) {
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.effects.splice(i, 1);
      } else {
        fx.update(1 - fx.life / fx.maxLife, dt);
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const ft = this.texts[i];
      ft.life -= dt;
      ft.worldPos.y += ft.vy * dt;
      ft.vy *= 0.95;
      if (ft.life <= 0) this.texts.splice(i, 1);
    }
  }

  public projectTexts(camera: THREE.Camera, width: number, height: number): FloatingTextItem[] {
    const out: FloatingTextItem[] = [];
    const tmp = new THREE.Vector3();
    for (const ft of this.texts) {
      tmp.copy(ft.worldPos).project(camera);
      if (tmp.z < 1) {
        out.push({
          id: ft.id,
          x: (tmp.x * 0.5 + 0.5) * width,
          y: (-tmp.y * 0.5 + 0.5) * height,
          text: ft.text,
          kind: ft.kind,
          opacity: Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.5))),
        });
      }
    }
    return out;
  }

  public clear(): void {
    for (const fx of this.effects) this.scene.remove(fx.mesh);
    this.effects = [];
    this.texts = [];
  }
}
