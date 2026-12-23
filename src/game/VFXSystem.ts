import * as THREE from 'three';
import type { FloatingTextItem } from '../types/game';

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

export class VFXSystem {
  private scene: THREE.Scene;
  private effects: ActiveVfx[] = [];
  private texts: WorldFloatingText[] = [];
  private nextTextId = 1;

  // Shared geometries for mobile performance
  private sphereGeo = new THREE.SphereGeometry(0.25, 8, 8);
  private ringGeo = new THREE.RingGeometry(0.6, 1.0, 28);
  private slashGeo = new THREE.TorusGeometry(1.6, 0.14, 6, 20, Math.PI * 0.9);
  private beamGeo = new THREE.CylinderGeometry(0.65, 1.2, 16, 12, 1, true);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.ringGeo.rotateX(-Math.PI / 2);
  }

  public addFloatingText(pos: THREE.Vector3, text: string, kind: FloatingTextItem['kind'] = 'normal'): void {
    this.texts.push({
      id: this.nextTextId++,
      worldPos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 2.2, (Math.random() - 0.5) * 0.7)),
      vy: kind === 'crit' ? 2.6 : 1.9,
      text,
      kind,
      life: 0.95,
      maxLife: 0.95,
    });
    if (this.texts.length > 26) this.texts.shift();
  }

  public spawnSlash(pos: THREE.Vector3, yaw: number, color = 0xffe296, scale = 1.0): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.set(pos.x, pos.y + 1.25, pos.z);
    mesh.rotation.set(Math.PI / 2, yaw + Math.PI * 0.25, (Math.random() - 0.5) * 0.5);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      life: 0.22,
      maxLife: 0.22,
      update: (t) => {
        mat.opacity = (1 - t) * 0.95;
        mesh.scale.setScalar(scale * (0.9 + t * 0.55));
        mesh.rotation.y = yaw + t * 1.4;
      },
    });
  }

  public spawnShockwave(pos: THREE.Vector3, radius: number, color = 0xffd45c, duration = 0.45): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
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
        const s = 0.4 + t * radius;
        mesh.scale.setScalar(s);
        mat.opacity = (1 - t) * 0.85;
      },
    });
  }

  public spawnBurst(pos: THREE.Vector3, color = 0xffd45c, count = 10, spread = 5): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const p = new THREE.Mesh(this.sphereGeo, mat);
      p.position.copy(pos).add(new THREE.Vector3(0, 1.0, 0));
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * spread;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 4.2, Math.sin(ang) * spd);
      this.scene.add(p);

      this.effects.push({
        mesh: p,
        life: 0.45,
        maxLife: 0.45,
        update: (t, dt) => {
          vel.y -= 9.8 * dt;
          p.position.addScaledVector(vel, dt);
          p.scale.setScalar(Math.max(0.05, 1 - t));
          mat.opacity = 1 - t;
        },
      });
    }
  }

  public spawnBeam(pos: THREE.Vector3, color = 0x7ad7f0, duration = 0.55): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.beamGeo, mat);
    mesh.position.set(pos.x, pos.y + 8, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      life: duration,
      maxLife: duration,
      update: (t) => {
        mesh.scale.set(1.2 - t * 0.8, 1, 1.2 - t * 0.8);
        mat.opacity = (1 - t) * 0.9;
      },
    });
    this.spawnShockwave(pos, 5.2, color, duration);
  }

  public spawnHealAura(pos: THREE.Vector3, color = 0x66f0a5): void {
    this.spawnShockwave(pos, 3.8, color, 0.7);
    this.spawnBurst(pos, color, 12, 3);
  }

  public update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        if ((fx.mesh as THREE.Mesh).material) {
          const mat = (fx.mesh as THREE.Mesh).material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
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
