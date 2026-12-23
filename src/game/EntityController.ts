import * as THREE from 'three';

export type AnimKey = 'idle' | 'walk' | 'run' | 'jump' | 'dodge' | 'block' | 'attack1' | 'attack2' | 'heavy' | 'skill' | 'hit' | 'death' | 'swim';

const CANDIDATES: Record<AnimKey, string[]> = {
  idle: ['Idle', 'Idle_Weapon', 'Idle_Combat', 'AnimalArmature|Idle', 'SnakeArmature|Snake_Idle', 'SpiderArmature|Spider_Idle', 'Unarmed_Idle'],
  walk: ['Walking_A', 'Walk', 'AnimalArmature|Walk', 'SnakeArmature|Snake_Walk', 'SpiderArmature|Spider_Walk', 'Running_A'],
  run: ['Running_A', 'Run_Weapon', 'Run', 'AnimalArmature|Gallop', 'SnakeArmature|Snake_Walk', 'SpiderArmature|Spider_Walk', 'Walking_A'],
  jump: ['Jump_Full_Short', 'Jump_Start', 'Jump_Idle', 'AnimalArmature|Gallop_Jump', 'SnakeArmature|Snake_Jump', 'SpiderArmature|Spider_Jump'],
  dodge: ['Dodge_Forward', 'Roll', 'Running_A', 'AnimalArmature|Gallop'],
  block: ['Blocking', 'Block', 'Idle_Attacking', 'Idle'],
  attack1: ['1H_Melee_Attack_Slice_Horizontal', 'Sword_Attack', 'Dagger_Attack', 'Bow_Shoot', 'Staff_Attack', 'Attack', '2H_Melee_Attack_Chop', 'AnimalArmature|Attack', 'AnimalArmature|Attack_Headbutt', 'SnakeArmature|Snake_Attack', 'SpiderArmature|Spider_Attack'],
  attack2: ['1H_Melee_Attack_Slice_Diagonal', 'Sword_Attack2', 'Dagger_Attack2', 'Bow_Draw', 'Spell1', 'Attack2', 'DragonArmature|DragonArmature|Dragon_Attack2', 'BatArmature|BatArmature|Bat_Attack2', '2H_Melee_Attack_Slice'],
  heavy: ['2H_Melee_Attack_Spin', '2H_Melee_Attack_Chop', '1H_Melee_Attack_Stab', 'Sword_Attack2', 'Spell2', 'Attack2', 'AnimalArmature|Attack_Kick', '2H_Melee_Attack_Slice'],
  skill: ['Spellcast_Shoot', 'Spellcast_Raise', 'Spell1', 'Spell2', '2H_Melee_Attack_Spinning', 'DragonArmature|DragonArmature|Dragon_Attack2', 'Sword_Attack2', '1H_Melee_Attack_Chop'],
  hit: ['Hit_A', 'RecieveHit', 'RecieveHit_2', 'AnimalArmature|Idle_HitReact_Left', 'DragonArmature|DragonArmature|Dragon_Hit', 'BatArmature|BatArmature|Bat_Hit'],
  death: ['Death_A', 'Death', 'AnimalArmature|Death', 'SpiderArmature|Spider_Death'],
  swim: ['Walking_A', 'Walk', 'Running_A', 'Idle'],
};

export class EntityController {
  public root: THREE.Group;
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<AnimKey, THREE.AnimationAction>();
  private current: AnimKey | null = null;
  private lockTimer = 0;
  private hasAnims = false;
  private procTime = Math.random() * 10;
  private baseModelY: number;

  constructor(root: THREE.Group, model: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root = root;
    this.model = model;
    this.baseModelY = model.position.y;

    if (clips && clips.length > 0) {
      this.hasAnims = true;
      this.mixer = new THREE.AnimationMixer(model);
      const clipByName = new Map<string, THREE.AnimationClip>();
      for (const c of clips) clipByName.set(c.name, c);

      (Object.keys(CANDIDATES) as AnimKey[]).forEach((key) => {
        for (const name of CANDIDATES[key]) {
          const found = clipByName.get(name);
          if (found) {
            const act = this.mixer!.clipAction(found);
            if (key === 'death') {
              act.setLoop(THREE.LoopOnce, 1);
              act.clampWhenFinished = true;
            } else if (key === 'attack1' || key === 'attack2' || key === 'heavy' || key === 'skill' || key === 'hit' || key === 'dodge' || key === 'jump') {
              act.setLoop(THREE.LoopOnce, 1);
              act.clampWhenFinished = false;
            }
            this.actions.set(key, act);
            break;
          }
        }
      });

      // Fallback idle to first clip if none matched
      if (!this.actions.has('idle') && clips[0]) {
        this.actions.set('idle', this.mixer.clipAction(clips[0]));
      }
      this.play('idle', 0.05);
    }
  }

  public play(key: AnimKey, fade = 0.16, forceLock = 0, timeScale = 1.0): void {
    if (this.current === 'death' && key !== 'death') return;
    if (forceLock <= 0 && this.lockTimer > 0 && key !== 'death') return;
    if (forceLock > 0) this.lockTimer = forceLock;

    if (!this.hasAnims) {
      this.current = key;
      return;
    }

    const next = this.actions.get(key) || this.actions.get('idle');
    if (!next) return;
    if (this.current === key && forceLock <= 0) return;

    const prev = this.current ? this.actions.get(this.current) : null;
    next.reset();
    next.timeScale = timeScale;
    next.setEffectiveWeight(1);
    if (prev && prev !== next) {
      prev.fadeOut(fade);
    }
    next.fadeIn(fade).play();
    this.current = key;
  }

  public isLocked(): boolean {
    return this.lockTimer > 0;
  }

  public update(dt: number): void {
    if (this.lockTimer > 0) {
      this.lockTimer = Math.max(0, this.lockTimer - dt);
    }
    if (this.mixer) {
      this.mixer.update(dt);
    } else {
      // Gentle alive procedural breathing/bobbing for static NPC models
      this.procTime += dt;
      this.model.position.y = this.baseModelY + Math.sin(this.procTime * 2.1) * 0.035;
      this.model.scale.y = Math.abs(this.model.scale.x) * (1 + Math.sin(this.procTime * 2.1) * 0.015);
    }
    // Pitch GLB characters horizontal face-down (de bruços) when swimming, return upright on land
    const targetPitch = this.current === 'swim' ? Math.PI * 0.44 : 0;
    if (Math.abs(this.model.rotation.x - targetPitch) > 0.002) {
      this.model.rotation.x += (targetPitch - this.model.rotation.x) * Math.min(1, dt * 8.5);
    }
  }

  public dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
  }
}
