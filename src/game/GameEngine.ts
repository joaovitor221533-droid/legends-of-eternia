import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { HERO_MAP, HEROES } from '../data/heroes';
import { resolveWeaponSocket } from '../data/weaponSockets';
import { ITEM_MAP, SHOPS } from '../data/items';
import { INTRO_CUTSCENE, QUEST_MAP, QUESTS } from '../data/quests';
import { REGIONS } from '../data/regions';
import type {
  BaseStats,
  DialogueLine,
  EnemyArchetype,
  EquipmentState,
  GameMode,
  GameSettings,
  GameSnapshot,
  HeroDef,
  InteractPrompt,
  MinimapMarker,
  RegionDef,
  RegionId,
  SaveData,
  SkillDef,
} from '../types/game';
import { AssetManager } from './AssetManager';
import { AudioEngine } from './AudioEngine';
import { EntityController } from './EntityController';
import { createContactAOTexture } from './ProceduralTextures';
import { clearSave, hasSavedGame, loadSave, loadSettings, persistSave, persistSettings } from './SaveManager';
import { SkyAndWeather } from './SkyAndWeather';
import { getTerrainHeight } from './Terrain';
import { VFXSystem } from './VFXSystem';
import { loadVRMCharacter, VRMController } from './VRMAnimator';
import { type BuiltWorld, resolveObstacleColliders, WorldBuilder } from './WorldBuilder';

interface LiveEnemy {
  id: number;
  archetype: EnemyArchetype;
  root: THREE.Group;
  controller: EntityController;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  aggro: boolean;
  attackTimer: number;
  telegraphTimer: number;
  pendingHit: boolean;
  respawnTimer: number;
  phase: number;
  specialTimer: number;
}

interface LiveProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  dmg: number;
  radius: number;
  life: number;
  fromPlayer: boolean;
  color: number;
  isCrit: boolean;
  isFire?: boolean;
  emberTimer?: number;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private baseBloomStrength = 0.24;
  private fireBloomBoost = 0;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: AssetManager;
  private audio: AudioEngine;
  private sky: SkyAndWeather;
  private vfx: VFXSystem;
  private worldBuilder: WorldBuilder;
  private contactAOTex: THREE.CanvasTexture;
  private contactAOGeo: THREE.PlaneGeometry;

  private rafId: number | null = null;
  private lastTime = 0;
  private snapshotTimer = 0;
  private saveTimer = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakePower = 0;

  private mode: GameMode = 'loading';
  private loadingPct = 0;
  private loadingLabel = 'Inicializando Eternia...';
  private settings: GameSettings = loadSettings();

  // Current world & region
  private region: RegionDef = REGIONS.aethelgard;
  private world: BuiltWorld | null = null;
  private enemies: LiveEnemy[] = [];
  private nextEnemyId = 1;
  private projectiles: LiveProjectile[] = [];
  private timeOfDay = 0.35;
  private openShopId: string | null = null;
  private toast: string | null = null;
  private toastTimer = 0;
  private victory = false;

  // Player state
  private heroDef: HeroDef = HEROES[0];
  private playerRoot: THREE.Group | null = null;
  private playerCtrl: EntityController | VRMController | null = null;
  private playerAura: THREE.Mesh | null = null;
  private playerAO: THREE.Mesh | null = null;
  private playerPos = new THREE.Vector3(0, 0, 10);
  private playerVelY = 0;
  private playerGrounded = true;
  private inWater = false;
  private isSwimming = false;
  private rippleTimer = 0;
  private playerYaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.34;
  private camDist = 9.5;
  private titleAngle = 0;
  private selectGroup: THREE.Group | null = null;

  // RPG Progression
  private level = 1;
  private xp = 0;
  private xpToNext = 100;
  private gold = 80;
  private hp = 185;
  private mp = 95;
  private skillPoints = 1;
  private statPoints = 0;
  private extraStats: BaseStats = { forca: 0, agilidade: 0, inteligencia: 0, vitalidade: 0, sorte: 0 };
  private unlockedTalents = new Set<string>();
  private inventory = new Map<string, number>();
  private equipped: EquipmentState = { weapon: 'wpn_iron', armor: 'arm_cloth', accessory: null };
  private openedChests = new Set<string>();
  private defeatedBosses = new Set<string>();
  private visitedRegions = new Set<RegionId>(['aethelgard']);
  private quests: Record<string, { status: 'active' | 'completed'; progress: number }> = {};
  private activeQuestId: string | null = null;
  private storyStage = 0;
  private playTimeSec = 0;
  private defeatedEnemies = 0;

  // Combat state
  private combo = 0;
  private comboTimer = 0;
  private attackCooldown = 0;
  private skillCooldowns: [number, number, number, number] = [0, 0, 0, 0];
  private dodgeTimer = 0;
  private dodgeDir = new THREE.Vector3();
  private buffTimer = 0;
  private isBlocking = false;
  private interactPrompt: InteractPrompt | null = null;

  // Dialogue
  private dialogue: { lines: DialogueLine[]; index: number; shopId?: string; onEnd?: () => void } | null = null;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private mouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchCamId: number | null = null;

  private isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  constructor(canvas: HTMLCanvasElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.canvas = canvas;
    this.onSnapshot = onSnapshot;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = this.settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.3, 650);

    // Shared soft radial contact AO decal texture/geometry
    this.contactAOTex = createContactAOTexture();
    this.contactAOGeo = new THREE.PlaneGeometry(2, 2);
    this.contactAOGeo.rotateX(-Math.PI / 2);

    // Selective HDR Bloom pipeline: threshold=1.05 so ONLY fire skills/flames (>1.0) bloom cleanly!
    const initW = Math.max(1, window.innerWidth);
    const initH = Math.max(1, window.innerHeight);
    try {
      const bloomScale = this.isMobile ? 0.5 : 0.65;
      const hdrTarget = new THREE.WebGLRenderTarget(initW, initH, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      this.composer = new EffectComposer(this.renderer, hdrTarget);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.round(initW * bloomScale)), Math.max(1, Math.round(initH * bloomScale))),
        this.baseBloomStrength,
        0.42,
        1.05
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }

    this.applyQuality();

    this.assets = new AssetManager();
    this.audio = new AudioEngine();
    this.audio.setConfig(this.settings.soundEnabled, this.settings.musicEnabled, this.settings.volume);
    this.sky = new SkyAndWeather(this.scene, this.settings.quality === 'high' ? 2048 : 1024);
    this.vfx = new VFXSystem(this.scene);
    this.worldBuilder = new WorldBuilder(this.assets);

    this.bindEvents();
    this.handleResize();
    void this.bootstrap();
  }

  private applyQuality(): void {
    const maxDpr = this.settings.quality === 'high' ? 2.0 : this.settings.quality === 'medium' ? 1.5 : 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, this.isMobile ? Math.min(maxDpr, 1.6) : maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = this.settings.quality !== 'low';
    if (this.sky) this.sky.setShadowQuality(this.settings.quality === 'high' ? 2048 : 1024);
    this.baseBloomStrength = this.settings.quality === 'high' ? 0.26 : this.settings.quality === 'medium' ? 0.18 : 0.0;
    if (this.bloomPass) {
      this.bloomPass.enabled = this.settings.quality !== 'low';
      this.bloomPass.strength = this.baseBloomStrength + this.fireBloomBoost;
    }
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
    }
  }

  private async bootstrap(): Promise<void> {
    this.setLoading(8, 'Despertando o mundo de Eternia...');
    this.inventory.set('pot_hp', 5);
    this.inventory.set('pot_mp', 4);
    this.inventory.set('wpn_iron', 1);
    this.inventory.set('arm_cloth', 1);

    await this.loadRegion('aethelgard', false);
    await this.spawnPlayer(this.heroDef);
    this.setLoading(100, 'Pronto!');
    this.mode = 'title';
    this.emitSnapshot();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private setLoading(pct: number, label: string): void {
    this.loadingPct = pct;
    this.loadingLabel = label;
    this.emitSnapshot();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('contextmenu', this.preventContext);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private preventContext = (e: Event) => e.preventDefault();

  private handleResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      const scale = this.isMobile ? 0.5 : 0.65;
      this.bloomPass.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)));
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.add(code);
    this.audio.unlock();

    if (this.mode === 'dialogue' && (code === 'Space' || code === 'Enter' || code === 'KeyG')) {
      e.preventDefault();
      this.advanceDialogue();
      return;
    }

    if (code === 'Escape' && (this.mode === 'playing' || this.mode === 'paused')) {
      this.togglePause();
      return;
    }

    if (this.mode !== 'playing') return;

    if (code === 'Space') {
      e.preventDefault();
      this.jump();
    } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
      this.dodge();
    } else if (code === 'KeyJ') {
      this.attackLight();
    } else if (code === 'KeyK') {
      this.attackHeavy();
    } else if (code === 'KeyQ') {
      this.castSkill(0);
    } else if (code === 'KeyE') {
      this.castSkill(1);
    } else if (code === 'KeyR') {
      this.castSkill(2);
    } else if (code === 'KeyF') {
      this.castSkill(3);
    } else if (code === 'KeyB' || code === 'KeyC') {
      this.setBlocking(true);
    } else if (code === 'KeyG' || code === 'Enter') {
      this.triggerInteract();
    } else if (code === 'Digit1') {
      this.useItem('pot_hp');
    } else if (code === 'Digit2') {
      this.useItem('pot_mp');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyB' || e.code === 'KeyC') this.setBlocking(false);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.mode === 'select' || this.mode === 'playing') {
      if (e.pointerType === 'mouse' && this.mode === 'playing') {
        if (e.button === 0) {
          // Click to attack; drag to orbit camera
          this.mouseDragging = true;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        } else if (e.button === 2) {
          this.attackHeavy();
        }
      } else {
        this.mouseDragging = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.mouseDragging) return;
    if (this.mode !== 'playing' && this.mode !== 'select') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0055 * this.settings.cameraSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = Math.max(0.14, Math.min(1.05, this.camPitch + dy * sens * 0.7));
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.mouseDragging && this.mode === 'playing' && e.pointerType === 'mouse' && e.button === 0) {
      // Quick click triggers light attack if minimal drag
      this.attackLight();
    }
    this.mouseDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.mode !== 'playing') return;
    this.camDist = Math.max(5.5, Math.min(16, this.camDist + e.deltaY * 0.006));
  };

  // ==================== PUBLIC CONTROLS FOR MOBILE/UI ====================
  public setJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public cameraTouchStart(id: number, x: number, y: number): void {
    this.audio.unlock();
    this.touchCamId = id;
    this.lastPointerX = x;
    this.lastPointerY = y;
  }

  public cameraTouchMove(id: number, x: number, y: number): void {
    if (this.touchCamId !== id) return;
    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    this.lastPointerX = x;
    this.lastPointerY = y;
    const sens = 0.0075 * this.settings.cameraSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = Math.max(0.14, Math.min(1.05, this.camPitch + dy * sens * 0.7));
  }

  public cameraTouchEnd(id: number): void {
    if (this.touchCamId === id) this.touchCamId = null;
  }

  public setBlocking(active: boolean): void {
    this.isBlocking = active;
  }

  // ==================== SCREEN TRANSITIONS ====================
  public openCharacterSelect(): void {
    this.audio.unlock();
    this.audio.sfxClick();
    this.mode = 'select';
    this.camYaw = 0;
    this.setupSelectStage();
    void this.previewHero(this.heroDef.id);
    this.emitSnapshot();
  }

  public backToTitle(): void {
    this.audio.sfxClick();
    this.cleanupSelectStage();
    this.openShopId = null;
    this.dialogue = null;
    this.mode = 'title';
    this.emitSnapshot();
  }

  private setupSelectStage(): void {
    if (this.selectGroup) return;
    const g = new THREE.Group();
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.8, 0.35, 32),
      new THREE.MeshStandardMaterial({ color: 0x263547, roughness: 0.5, metalness: 0.3 })
    );
    ped.position.set(0, 0.17, 0);
    ped.receiveShadow = true;
    g.add(ped);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.35, 36),
      new THREE.MeshBasicMaterial({ color: this.heroDef.auraHex, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.36;
    ring.name = 'select_ring';
    g.add(ring);

    const spot = new THREE.PointLight(0xffe9b5, 3.2, 16);
    spot.position.set(2.5, 4.5, 3.5);
    g.add(spot);

    g.position.set(0, 62, 0); // high above terrain so world remains untouched
    this.scene.add(g);
    this.selectGroup = g;
  }

  private cleanupSelectStage(): void {
    if (this.selectGroup) {
      this.scene.remove(this.selectGroup);
      this.selectGroup = null;
    }
  }

  public async previewHero(heroId: string): Promise<void> {
    const def = HERO_MAP[heroId];
    if (!def) return;
    this.audio.sfxClick();
    this.heroDef = def;
    this.emitSnapshot();
    if (this.selectGroup) {
      const r = this.selectGroup.getObjectByName('select_ring') as THREE.Mesh | undefined;
      if (r && r.material instanceof THREE.MeshBasicMaterial) r.material.color.setHex(def.auraHex);
    }
    await this.spawnPlayer(def, this.mode === 'select');
    if (this.heroDef.id !== heroId) return; // Ignore stale switch if user tapped another hero
    if (this.selectGroup) {
      if (this.playerRoot) {
        this.playerRoot.position.set(0, 62.35, 0);
        this.playerRoot.rotation.y = 0;
      }
      this.playerCtrl?.play('idle', 0.05);
    }
    this.emitSnapshot();
  }

  public async startNewGame(heroId?: string): Promise<void> {
    this.audio.unlock();
    this.audio.sfxQuest();
    if (heroId && HERO_MAP[heroId]) this.heroDef = HERO_MAP[heroId];
    this.cleanupSelectStage();

    // Reset RPG progression
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 100;
    this.gold = 90;
    this.skillPoints = 1;
    this.statPoints = 0;
    this.extraStats = { forca: 0, agilidade: 0, inteligencia: 0, vitalidade: 0, sorte: 0 };
    this.unlockedTalents.clear();
    this.inventory = new Map([['pot_hp', 5], ['pot_mp', 4], ['wpn_iron', 1], ['arm_cloth', 1]]);
    this.equipped = { weapon: 'wpn_iron', armor: 'arm_cloth', accessory: null };
    this.openedChests.clear();
    this.defeatedBosses.clear();
    this.visitedRegions = new Set(['aethelgard']);
    this.quests = {};
    this.activeQuestId = null;
    this.storyStage = 0;
    this.playTimeSec = 0;
    this.defeatedEnemies = 0;
    this.victory = false;
    this.skillCooldowns = [0, 0, 0, 0];

    await this.loadRegion('aethelgard', true);
    await this.spawnPlayer(this.heroDef, false);
    this.placePlayerAt(this.region.spawn[0], this.region.spawn[1]);
    this.hp = this.getMaxHp();
    this.mp = this.getMaxMp();
    this.saveGame();

    this.mode = 'dialogue';
    this.dialogue = {
      lines: INTRO_CUTSCENE,
      index: 0,
      onEnd: () => {
        this.showToast('Explore a Vila Aurora e fale com o Rei Aldric!');
      },
    };
    this.emitSnapshot();
  }

  public async continueGame(): Promise<void> {
    const data = loadSave();
    if (!data) return;
    this.audio.unlock();
    this.audio.sfxClick();
    this.cleanupSelectStage();

    this.heroDef = HERO_MAP[data.heroId] || HEROES[0];
    this.level = data.level || 1;
    this.xp = data.xp || 0;
    this.xpToNext = data.xpToNext || 100;
    this.gold = data.gold ?? 80;
    this.skillPoints = data.skillPoints ?? 0;
    this.statPoints = data.statPoints ?? 0;
    this.extraStats = data.extraStats || { forca: 0, agilidade: 0, inteligencia: 0, vitalidade: 0, sorte: 0 };
    this.unlockedTalents = new Set(data.unlockedTalents || []);
    this.inventory = new Map((data.inventory || []).map((x) => [x.itemId, x.qty]));
    this.equipped = data.equipped || { weapon: null, armor: null, accessory: null };
    this.openedChests = new Set(data.openedChests || []);
    this.defeatedBosses = new Set(data.defeatedBosses || []);
    this.visitedRegions = new Set(data.visitedRegions || ['aethelgard']);
    this.quests = data.quests || {};
    this.activeQuestId = data.activeQuestId || null;
    this.storyStage = data.storyStage || 0;
    this.playTimeSec = data.playTimeSec || 0;
    this.defeatedEnemies = data.defeatedEnemies || 0;

    await this.loadRegion(data.regionId, true);
    await this.spawnPlayer(this.heroDef, false);
    this.placePlayerAt(data.playerPos[0], data.playerPos[2]);
    this.hp = Math.max(1, Math.min(this.getMaxHp(), data.hp || this.getMaxHp()));
    this.mp = Math.max(0, Math.min(this.getMaxMp(), data.mp || this.getMaxMp()));
    this.mode = 'playing';
    this.showToast(`Bem-vindo de volta a ${this.region.name}!`);
    this.emitSnapshot();
  }

  public togglePause(): void {
    this.audio.sfxClick();
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
    }
    this.emitSnapshot();
  }

  public respawnAtVillage(): void {
    this.audio.sfxHeal();
    this.placePlayerAt(this.region.spawn[0], this.region.spawn[1]);
    this.hp = this.getMaxHp();
    this.mp = this.getMaxMp();
    this.playerCtrl?.play('idle', 0.1, 0.2);
    this.mode = 'playing';
    this.showToast(`Renascido em ${this.region.name}`);
    this.emitSnapshot();
  }

  // ==================== REGION & WORLD LOADING ====================
  private async loadRegion(regionId: RegionId, showLoading: boolean): Promise<void> {
    if (showLoading) {
      this.mode = 'loading';
      this.setLoading(10, `Viajando para ${REGIONS[regionId].name}...`);
    }
    this.region = REGIONS[regionId];
    this.visitedRegions.add(regionId);
    this.timeOfDay = this.region.timeOfDayStart;
    this.audio.setRegion(regionId);
    this.vfx.clear();

    // Clear previous world & enemies
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.npcs.forEach((n) => n.controller.dispose());
      this.world.wildlife.forEach((w) => w.controller.dispose());
      this.world = null;
    }
    for (const e of this.enemies) {
      this.scene.remove(e.root);
      e.controller.dispose();
    }
    this.enemies = [];
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];

    this.sky.setRegion(this.region);
    this.world = await this.worldBuilder.buildRegion(this.region, this.openedChests, (pct, lbl) => {
      if (showLoading) this.setLoading(pct, lbl);
    });
    this.scene.add(this.world.group);

    if (showLoading) this.setLoading(86, 'Convocando criaturas e guardiões...');
    await this.spawnRegionEnemies();

    if (showLoading) {
      this.setLoading(100, 'Pronto!');
      this.mode = 'playing';
      this.showToast(`${this.region.name} — ${this.region.subtitle}`);
    }
  }

  public async travelToRegion(regionId: RegionId): Promise<void> {
    if (regionId === this.region.id) return;
    this.audio.sfxSkill(false);
    this.openShopId = null;
    await this.loadRegion(regionId, true);
    if (this.playerRoot) this.scene.add(this.playerRoot);
    this.placePlayerAt(this.region.spawn[0], this.region.spawn[1]);
    this.saveGame();
    this.emitSnapshot();
  }

  private async spawnPlayer(def: HeroDef, forSelect = false): Promise<void> {
    if (this.playerRoot) {
      this.scene.remove(this.playerRoot);
      this.playerCtrl?.dispose();
      this.playerRoot = null;
      this.playerCtrl = null;
    }

    let root: THREE.Group;
    let ctrl: EntityController | VRMController;

    if (def.vrmUrl) {
      try {
        const loaded = await loadVRMCharacter(def.vrmUrl, {
          targetHeight: 1.92,
          tintHex: def.tintHex,
          auraHex: def.auraHex,
          hasCatalyst: def.hasCatalyst,
        });
        if (this.heroDef.id !== def.id) {
          return;
        }
        root = loaded.root;
        const vrmCtrl = new VRMController(loaded.vrm, root);
        if (def.vrmWeapon) {
          try {
            const wpn = await this.assets.instantiate(def.vrmWeapon.url, {
              scale: 1,
              autoGround: false,
              useToon: true,
              emissive: def.auraHex,
              emissiveIntensity: 0.2,
            });
            const sock = resolveWeaponSocket(def.id, def.vrmUrl);
            vrmCtrl.attachWeaponToHand(wpn.root, sock);
          } catch {
            // Optional weapon failed; character still renders cleanly
          }
        }
        ctrl = vrmCtrl;
      } catch {
        // Fallback cleanly to GLB if VRM fails to load
        const inst = await this.assets.instantiate(def.modelUrl, {
          targetHeight: 2.05,
          tint: def.tintHex,
          useToon: true,
        });
        if (this.heroDef.id !== def.id) return;
        root = inst.root;
        ctrl = new EntityController(inst.root, inst.model, inst.animations);
      }
    } else {
      const inst = await this.assets.instantiate(def.modelUrl, {
        targetHeight: 2.05,
        tint: def.tintHex,
        useToon: true,
      });
      if (this.heroDef.id !== def.id) return;
      root = inst.root;
      ctrl = new EntityController(inst.root, inst.model, inst.animations);
    }

    if (this.playerRoot) {
      this.scene.remove(this.playerRoot);
      this.playerCtrl?.dispose();
      this.playerRoot = null;
      this.playerCtrl = null;
    }

    // Subtle elemental ground aura ring
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.86, 28),
      new THREE.MeshBasicMaterial({
        color: def.auraHex,
        transparent: true,
        opacity: forSelect ? 0.55 : 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.08;
    root.add(aura);
    this.playerAura = aura;

    // Grounded soft contact AO shadow disc beneath player feet
    const pAO = new THREE.Mesh(
      this.contactAOGeo,
      new THREE.MeshBasicMaterial({
        map: this.contactAOTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    pAO.scale.set(0.68, 1, 0.68);
    pAO.position.y = 0.03;
    root.add(pAO);
    this.playerAO = pAO;

    this.playerRoot = root;
    this.playerCtrl = ctrl;
    this.scene.add(this.playerRoot);
    if (!forSelect) this.placePlayerAt(this.playerPos.x, this.playerPos.z);
  }

  private placePlayerAt(x: number, z: number): void {
    const y = getTerrainHeight(this.region, x, z);
    this.playerPos.set(x, y, z);
    this.playerVelY = 0;
    this.playerGrounded = true;
    this.inWater = false;
    this.isSwimming = false;
    this.rippleTimer = 0;
    if (this.playerRoot) this.playerRoot.position.copy(this.playerPos);
  }

  private async spawnRegionEnemies(): Promise<void> {
    const createEnemy = async (archetypeId: string, x: number, z: number) => {
      const arch = ENEMY_ARCHETYPES[archetypeId];
      if (!arch) return;
      if (arch.isBoss && this.defeatedBosses.has(arch.id) && arch.id !== 'boss_malakor') return;
      try {
        const targetH = arch.isBoss
          ? arch.id === 'boss_slime'
            ? 3.4
            : arch.id === 'boss_sylvara'
              ? 3.0
              : arch.id === 'boss_malakor'
                ? 6.4
                : 5.2
          : arch.modelUrl.includes('slime')
            ? 1.05
            : arch.modelUrl.includes('snake')
              ? 0.85
              : arch.modelUrl.includes('bat')
                ? 1.05
                : arch.modelUrl.includes('spider')
                  ? 1.25
                  : arch.modelUrl.includes('wolf')
                    ? 1.25
                    : arch.modelUrl.includes('bull')
                      ? 1.95
                      : 2.05;
        const inst = await this.assets.instantiate(arch.modelUrl, {
          targetHeight: targetH,
          tint: arch.tint ?? 0xffffff,
          emissive: arch.emissive,
          emissiveIntensity: arch.isBoss ? 0.45 : 0.15,
          useToon: true,
        });
        const y = getTerrainHeight(this.region, x, z) + (arch.yOffset ?? 0);
        inst.root.position.set(x, y, z);

        // Grounded soft contact AO shadow disc under enemy
        const eAO = new THREE.Mesh(
          this.contactAOGeo,
          new THREE.MeshBasicMaterial({
            map: this.contactAOTex,
            transparent: true,
            opacity: arch.isBoss ? 0.72 : 0.58,
            depthWrite: false,
          })
        );
        const aoR = Math.max(0.65, arch.radius * 0.92);
        eAO.scale.set(aoR, 1, aoR);
        eAO.position.y = -(arch.yOffset ?? 0) + 0.04;
        inst.root.add(eAO);

        // World-space floating HP bar
        const bw = arch.isBoss ? 3.8 : 1.5;
        const hpBg = new THREE.Mesh(
          new THREE.PlaneGeometry(bw, 0.2),
          new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
        );
        hpBg.position.y = inst.height + 0.5;
        inst.root.add(hpBg);

        const hpFill = new THREE.Mesh(
          new THREE.PlaneGeometry(bw - 0.08, 0.12),
          new THREE.MeshBasicMaterial({ color: arch.isBoss ? 0xffa63d : 0xef4444, side: THREE.DoubleSide })
        );
        hpFill.position.set(0, inst.height + 0.5, 0.01);
        inst.root.add(hpFill);

        // Attack telegraph ring
        const tele = new THREE.Mesh(
          new THREE.RingGeometry(arch.attackRange * 0.78, arch.attackRange, 28),
          new THREE.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0, side: THREE.DoubleSide })
        );
        tele.rotation.x = -Math.PI / 2;
        tele.position.y = 0.15;
        inst.root.add(tele);

        this.scene.add(inst.root);
        this.enemies.push({
          id: this.nextEnemyId++,
          archetype: arch,
          root: inst.root,
          controller: new EntityController(inst.root, inst.model, inst.animations),
          hpBarBg: hpBg,
          hpBarFill: hpFill,
          telegraphRing: tele,
          homeX: x,
          homeZ: z,
          x,
          z,
          y,
          yaw: Math.random() * Math.PI * 2,
          hp: arch.maxHp,
          maxHp: arch.maxHp,
          alive: true,
          aggro: false,
          attackTimer: 1 + Math.random(),
          telegraphTimer: 0,
          pendingHit: false,
          respawnTimer: 0,
          phase: 1,
          specialTimer: 6,
        });
      } catch {
        // Skip failed enemy
      }
    };

    const jobs: Promise<void>[] = [];
    for (const c of this.region.camps) {
      for (let i = 0; i < c.count; i++) {
        const ang = (i / c.count) * Math.PI * 2;
        const rx = c.x + Math.cos(ang) * (c.spread * 0.55);
        const rz = c.z + Math.sin(ang) * (c.spread * 0.55);
        jobs.push(createEnemy(c.archetypeId, rx, rz));
      }
    }
    jobs.push(createEnemy(this.region.bossId, this.region.bossArena[0], this.region.bossArena[1]));
    await Promise.all(jobs);
  }

  // ==================== STATS & PROGRESSION ====================
  private getTotalStats(): { stats: BaseStats; atk: number; def: number; crit: number; hpPct: number; mpPct: number; dmgPct: number; cdPct: number } {
    const s: BaseStats = {
      forca: this.heroDef.stats.forca + this.extraStats.forca + (this.level - 1) * 1,
      agilidade: this.heroDef.stats.agilidade + this.extraStats.agilidade + Math.floor((this.level - 1) * 0.8),
      inteligencia: this.heroDef.stats.inteligencia + this.extraStats.inteligencia + Math.floor((this.level - 1) * 0.8),
      vitalidade: this.heroDef.stats.vitalidade + this.extraStats.vitalidade + (this.level - 1) * 1,
      sorte: this.heroDef.stats.sorte + this.extraStats.sorte + Math.floor((this.level - 1) * 0.5),
    };
    let atk = 0, def = 0, critPct = 0, hpPct = 0, mpPct = 0, dmgPct = 0, cdPct = 0;

    for (const slot of ['weapon', 'armor', 'accessory'] as const) {
      const id = this.equipped[slot];
      const item = id ? ITEM_MAP[id] : null;
      if (!item?.stats) continue;
      if (item.stats.forca) s.forca += item.stats.forca;
      if (item.stats.agilidade) s.agilidade += item.stats.agilidade;
      if (item.stats.inteligencia) s.inteligencia += item.stats.inteligencia;
      if (item.stats.vitalidade) s.vitalidade += item.stats.vitalidade;
      if (item.stats.sorte) s.sorte += item.stats.sorte;
      if (item.stats.atk) atk += item.stats.atk;
      if (item.stats.def) def += item.stats.def;
    }

    for (const tid of this.unlockedTalents) {
      const node = this.heroDef.talents.find((t) => t.id === tid);
      if (!node) continue;
      if (node.bonus.forca) s.forca += node.bonus.forca;
      if (node.bonus.agilidade) s.agilidade += node.bonus.agilidade;
      if (node.bonus.inteligencia) s.inteligencia += node.bonus.inteligencia;
      if (node.bonus.vitalidade) s.vitalidade += node.bonus.vitalidade;
      if (node.bonus.sorte) s.sorte += node.bonus.sorte;
      if (node.bonus.hpPct) hpPct += node.bonus.hpPct;
      if (node.bonus.mpPct) mpPct += node.bonus.mpPct;
      if (node.bonus.dmgPct) dmgPct += node.bonus.dmgPct;
      if (node.bonus.critPct) critPct += node.bonus.critPct;
      if (node.bonus.cdPct) cdPct += node.bonus.cdPct;
    }

    const evoTier = this.level >= 15 ? 3 : this.level >= 10 ? 2 : this.level >= 5 ? 1 : 0;
    dmgPct += evoTier * 8;
    hpPct += evoTier * 6;

    const baseAtk = this.heroDef.isRanged ? s.inteligencia * 1.45 + s.agilidade * 1.1 : s.forca * 1.85 + s.agilidade * 0.45;
    const totalAtk = Math.round((baseAtk + atk + 12) * (1 + dmgPct / 100) * (this.buffTimer > 0 ? 1.25 : 1));
    const totalDef = Math.round(s.vitalidade * 0.8 + def + this.level * 1.5);
    const totalCrit = Math.min(65, Math.round(8 + s.sorte * 0.8 + s.agilidade * 0.35 + critPct + (this.buffTimer > 0 ? 15 : 0)));
    return { stats: s, atk: totalAtk, def: totalDef, crit: totalCrit, hpPct, mpPct, dmgPct, cdPct };
  }

  private getMaxHp(): number {
    const t = this.getTotalStats();
    let eqHp = 0;
    for (const slot of ['weapon', 'armor', 'accessory'] as const) {
      const item = this.equipped[slot] ? ITEM_MAP[this.equipped[slot]!] : null;
      if (item?.stats?.hp) eqHp += item.stats.hp;
    }
    return Math.round((this.heroDef.baseHp + t.stats.vitalidade * 11 + (this.level - 1) * 20 + eqHp) * (1 + t.hpPct / 100));
  }

  private getMaxMp(): number {
    const t = this.getTotalStats();
    let eqMp = 0;
    for (const slot of ['weapon', 'armor', 'accessory'] as const) {
      const item = this.equipped[slot] ? ITEM_MAP[this.equipped[slot]!] : null;
      if (item?.stats?.mp) eqMp += item.stats.mp;
    }
    return Math.round((this.heroDef.baseMp + t.stats.inteligencia * 5 + (this.level - 1) * 8 + eqMp) * (1 + t.mpPct / 100));
  }

  private getEvolutionTitle(): string {
    let title = this.heroDef.title;
    for (const evo of this.heroDef.evolutions) {
      if (this.level >= evo.level) title = evo.title;
    }
    return title;
  }

  private grantXp(amount: number): void {
    this.xp += amount;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(100 * Math.pow(1.28, this.level - 1));
      this.skillPoints += 1;
      this.statPoints += 3;
      this.hp = this.getMaxHp();
      this.mp = this.getMaxMp();
      this.audio.sfxLevelUp();
      this.vfx.spawnBeam(this.playerPos, 0xffd45c, 1.1);
      this.vfx.spawnBurst(this.playerPos, 0xffe999, 18, 6);
      this.showToast(`Nível ${this.level}! +3 Atributos • +1 Talento`);
      const evo = this.heroDef.evolutions.find((e) => e.level === this.level);
      if (evo) {
        this.showToast(`EVOLUÇÃO: ${evo.title}! (${evo.bonusDesc})`);
      }
    }
  }

  // ==================== COMBAT ACTIONS ====================
  public jump(): void {
    if (this.mode !== 'playing') return;
    if (this.isSwimming) {
      this.playerVelY = 4.6;
      this.vfx.spawnWaterRipple(this.playerPos.x, this.region.waterLevel, this.playerPos.z, 2.0, true);
      this.audio.sfxDodge();
      return;
    }
    if (!this.playerGrounded) return;
    this.playerVelY = this.inWater ? 7.6 : 9.2;
    this.playerGrounded = false;
    this.playerCtrl?.play('jump', 0.08, 0.45);
    this.audio.sfxDodge();
  }

  public dodge(): void {
    if (this.mode !== 'playing' || this.dodgeTimer > 0 || this.isSwimming) return;
    this.dodgeTimer = 0.34;
    const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    this.dodgeDir.copy(forward);
    this.playerCtrl?.play('dodge', 0.05, 0.34, 1.3);
    this.vfx.spawnBurst(this.playerPos, this.heroDef.auraHex, 6, 3);
    this.audio.sfxDodge();
  }

  private getForwardTargetDir(): number {
    // Soft lock-on toward nearest enemy within 14m in front
    let bestYaw = this.playerYaw;
    let bestDist = 14;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        bestYaw = Math.atan2(e.x - this.playerPos.x, e.z - this.playerPos.z);
      }
    }
    return bestYaw;
  }

  public attackLight(): void {
    if (this.mode !== 'playing' || this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    this.playerYaw = this.getForwardTargetDir();
    this.combo = (this.combo % 3) + 1;
    this.comboTimer = 2.6;
    this.attackCooldown = this.combo === 3 ? 0.42 : 0.3;

    const animKey = this.combo === 1 ? 'attack1' : this.combo === 2 ? 'attack2' : 'heavy';
    this.playerCtrl?.play(animKey, 0.06, this.attackCooldown * 0.9, this.combo === 3 ? 1.15 : 1.3);
    this.audio.sfxSlash(this.combo === 3);

    const t = this.getTotalStats();
    const mult = this.combo === 3 ? 1.45 : this.combo === 2 ? 1.15 : 1.0;

    if (this.heroDef.isRanged) {
      this.spawnProjectile(this.heroDef.auraHex, t.atk * mult, 22, 1.1, this.heroDef.attackRange);
      this.vfx.spawnSlash(this.playerPos, this.playerYaw, this.heroDef.auraHex, 0.65);
    } else {
      // Forward lunge
      this.playerPos.x += Math.sin(this.playerYaw) * 0.65;
      this.playerPos.z += Math.cos(this.playerYaw) * 0.65;
      this.vfx.spawnSlash(this.playerPos, this.playerYaw, this.heroDef.auraHex, this.combo === 3 ? 1.35 : 0.95);
      this.dealMeleeDamage(this.heroDef.attackRange + (this.combo === 3 ? 0.8 : 0), t.atk * mult, this.combo === 3);
    }
  }

  public attackHeavy(): void {
    if (this.mode !== 'playing' || this.attackCooldown > 0 || this.dodgeTimer > 0) return;
    this.playerYaw = this.getForwardTargetDir();
    this.attackCooldown = 0.62;
    this.playerCtrl?.play('heavy', 0.07, 0.55, 1.0);
    this.audio.sfxSlash(true);
    const t = this.getTotalStats();
    this.vfx.spawnShockwave(this.playerPos, 4.6, this.heroDef.auraHex, 0.35);
    this.vfx.spawnSlash(this.playerPos, this.playerYaw, this.heroDef.auraHex, 1.55);
    this.dealAreaDamage(this.playerPos.x, this.playerPos.z, 4.6, t.atk * 1.85, true);
  }

  public castSkill(index: 0 | 1 | 2 | 3): void {
    if (this.mode !== 'playing') return;
    const skill: SkillDef = this.heroDef.skills[index];
    if (!skill) return;
    if (this.skillCooldowns[index] > 0) {
      this.vfx.addFloatingText(this.playerPos, 'Em recarga', 'info');
      return;
    }
    if (this.mp < skill.manaCost) {
      this.vfx.addFloatingText(this.playerPos, 'Energia baixa!', 'info');
      return;
    }

    const t = this.getTotalStats();
    const cdMult = Math.max(0.55, 1 - t.cdPct / 100);
    this.mp -= skill.manaCost;
    this.skillCooldowns[index] = +(skill.cooldown * cdMult).toFixed(1);
    this.playerYaw = this.getForwardTargetDir();
    this.playerCtrl?.play(skill.isUltimate ? 'skill' : 'attack2', 0.06, 0.52, skill.isUltimate ? 0.95 : 1.2);
    this.audio.sfxSkill(Boolean(skill.isUltimate));
    this.vfx.spawnElementalRibbon(this.playerPos, skill.color, skill.isUltimate ? 0xe879f9 : 0xffffff, skill.isUltimate ? 1.15 : 0.72);
    const dmg = t.atk * skill.damageMult;
    const isFire =
      this.heroDef.element === 'Fogo' ||
      skill.kind === 'meteor' ||
      skill.color === 0xff5a26 ||
      skill.color === 0xff7b29 ||
      skill.color === 0xff451f ||
      skill.color === 0xff3b1a ||
      skill.color === 0xff7338 ||
      skill.color === 0xff6229;

    if (isFire && this.settings.quality !== 'low') {
      this.fireBloomBoost = Math.max(this.fireBloomBoost, skill.isUltimate ? 0.85 : 0.56);
    }

    if (skill.kind === 'heal') {
      const amt = Math.round(this.getMaxHp() * skill.damageMult);
      this.hp = Math.min(this.getMaxHp(), this.hp + amt);
      this.vfx.spawnHealAura(this.playerPos, skill.color);
      this.vfx.addFloatingText(this.playerPos, `+${amt}`, 'heal');
      this.audio.sfxHeal();
    } else if (skill.kind === 'buff') {
      this.buffTimer = 8;
      this.vfx.spawnBeam(this.playerPos, skill.color, 0.6);
      this.vfx.addFloatingText(this.playerPos, '+PODER!', 'info');
      this.audio.sfxHeal();
    } else if (skill.kind === 'projectile') {
      this.spawnProjectile(skill.color, dmg, 24, skill.radius * 0.5, skill.range, isFire);
    } else if (skill.kind === 'slash_wave') {
      if (isFire) {
        this.vfx.spawnFireSlash(this.playerPos, this.playerYaw, skill.color, 1.85);
      } else {
        this.vfx.spawnSlash(this.playerPos, this.playerYaw, skill.color, 1.8);
      }
      this.spawnProjectile(skill.color, dmg, 18, skill.radius * 0.85, skill.range, isFire);
    } else if (skill.kind === 'dash_strike') {
      const steps = Math.min(skill.range, 7);
      this.playerPos.x += Math.sin(this.playerYaw) * steps;
      this.playerPos.z += Math.cos(this.playerYaw) * steps;
      if (this.world) {
        const res = resolveObstacleColliders(this.playerPos.x, this.playerPos.z, 0.65, this.world.colliders);
        this.playerPos.x = res.x;
        this.playerPos.z = res.z;
      }
      this.clampToWorld(this.playerPos);
      if (isFire) {
        this.vfx.spawnFireNova(this.playerPos, skill.radius, skill.color, false);
      } else {
        this.vfx.spawnBurst(this.playerPos, skill.color, 14, 5);
        this.vfx.spawnShockwave(this.playerPos, skill.radius, skill.color, 0.4);
        this.vfx.spawnMagicCircle(this.playerPos, skill.radius * 0.55, skill.color, 0.7, false);
      }
      this.dealAreaDamage(this.playerPos.x, this.playerPos.z, skill.radius, dmg, true);
    } else if (skill.kind === 'lightning') {
      const tx = this.playerPos.x + Math.sin(this.playerYaw) * Math.min(skill.range * 0.55, 7);
      const tz = this.playerPos.z + Math.cos(this.playerYaw) * Math.min(skill.range * 0.55, 7);
      const pos = new THREE.Vector3(tx, getTerrainHeight(this.region, tx, tz), tz);
      this.vfx.spawnLightningBolt(pos, skill.color);
      this.vfx.spawnBurst(pos, skill.color, 18, 6.2);
      this.triggerShake(0.18, 0.25);
      this.dealAreaDamage(tx, tz, skill.radius, dmg, true);
    } else if (skill.kind === 'meteor') {
      const tx = this.playerPos.x + Math.sin(this.playerYaw) * 5;
      const tz = this.playerPos.z + Math.cos(this.playerYaw) * 5;
      for (let i = 0; i < 4; i++) {
        const ox = tx + (Math.random() - 0.5) * 6;
        const oz = tz + (Math.random() - 0.5) * 6;
        const impact = new THREE.Vector3(ox, getTerrainHeight(this.region, ox, oz), oz);
        if (isFire) {
          this.vfx.spawnFireMeteor(impact, skill.color, 3.6);
        } else {
          this.vfx.spawnBeam(impact, skill.color, 0.7);
        }
      }
      const centerImpact = new THREE.Vector3(tx, getTerrainHeight(this.region, tx, tz), tz);
      if (isFire) {
        this.vfx.spawnFireNova(centerImpact, skill.radius, skill.color, true);
      } else {
        this.vfx.spawnShockwave(centerImpact, skill.radius, skill.color, 0.75);
        this.vfx.spawnMagicCircle(centerImpact, skill.radius * 0.65, skill.color, 1.0, false);
      }
      this.dealAreaDamage(tx, tz, skill.radius, dmg, true);
      this.triggerShake(0.35, 0.55);
    } else {
      // aoe_burst, frost_nova, shadow_storm
      if (isFire) {
        this.vfx.spawnFireNova(this.playerPos, skill.radius, skill.color, Boolean(skill.isUltimate));
        if (skill.isUltimate) this.triggerShake(0.4, 0.6);
      } else {
        this.vfx.spawnShockwave(this.playerPos, skill.radius, skill.color, skill.isUltimate ? 0.8 : 0.5);
        this.vfx.spawnBurst(this.playerPos, skill.color, skill.isUltimate ? 24 : 14, skill.isUltimate ? 8 : 5);
        if (!skill.isUltimate) {
          this.vfx.spawnMagicCircle(this.playerPos, skill.radius * 0.58, skill.color, 0.85, false);
        }
        if (skill.kind === 'frost_nova' || skill.isUltimate) {
          this.vfx.spawnCrystalShards(
            this.playerPos,
            skill.color,
            skill.isUltimate ? 14 : 9,
            skill.radius * 0.65
          );
        }
        if (skill.isUltimate) {
          this.vfx.spawnBeam(this.playerPos, skill.color, 0.9);
          this.triggerShake(0.4, 0.6);
        }
      }
      this.dealAreaDamage(this.playerPos.x, this.playerPos.z, skill.radius, dmg, Boolean(skill.isUltimate));
    }
    this.emitSnapshot();
  }

  private spawnProjectile(color: number, dmg: number, speed: number, radius: number, range: number, isFire = false): void {
    const dir = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    const mat = isFire
      ? new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(2.9),
          toneMapped: false,
        })
      : new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.32, radius * 0.45), 12, 12),
      mat
    );
    if (isFire) {
      const fireLight = new THREE.PointLight(color, 4.2, 10, 1.8);
      mesh.add(fireLight);
    }
    const start = this.playerPos.clone().add(new THREE.Vector3(0, 1.25, 0)).addScaledVector(dir, 1.0);
    mesh.position.copy(start);
    this.scene.add(mesh);

    const t = this.getTotalStats();
    const isCrit = Math.random() * 100 < t.crit;
    this.projectiles.push({
      mesh,
      pos: start,
      dir,
      speed,
      dmg: isCrit ? dmg * 1.65 : dmg,
      radius: Math.max(1.2, radius),
      life: range / speed,
      fromPlayer: true,
      color,
      isCrit,
      isFire,
      emberTimer: 0,
    });
  }

  private dealMeleeDamage(range: number, rawDmg: number, heavy = false): void {
    const t = this.getTotalStats();
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    let hitAny = false;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dx = e.x - this.playerPos.x;
      const dz = e.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.archetype.radius) continue;
      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.01, dist);
      if (dot < -0.15 && dist > 2.2) continue;
      const isCrit = Math.random() * 100 < t.crit;
      this.damageEnemy(e, rawDmg * (isCrit ? 1.65 : 1), isCrit, heavy);
      hitAny = true;
    }
    if (hitAny && heavy) {
      this.hitstopTimer = 0.045;
      this.triggerShake(0.18, 0.25);
    }
  }

  private dealAreaDamage(cx: number, cz: number, radius: number, rawDmg: number, heavy = false): void {
    const t = this.getTotalStats();
    let hitAny = false;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - cx, e.z - cz);
      if (d <= radius + e.archetype.radius) {
        const isCrit = Math.random() * 100 < t.crit;
        this.damageEnemy(e, rawDmg * (isCrit ? 1.65 : 1), isCrit, heavy);
        hitAny = true;
      }
    }
    if (hitAny && heavy) {
      this.hitstopTimer = 0.04;
      this.triggerShake(0.22, 0.3);
    }
  }

  private damageEnemy(e: LiveEnemy, amount: number, isCrit: boolean, knockback = false): void {
    const dmg = Math.max(1, Math.round(amount * (0.9 + Math.random() * 0.2)));
    e.hp -= dmg;
    e.aggro = true;
    this.combo++;
    this.comboTimer = 3.0;
    this.audio.sfxHit(isCrit);
    this.vfx.addFloatingText(e.root.position, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? 'crit' : 'normal');
    this.vfx.spawnBurst(e.root.position, isCrit ? 0xffd45c : 0xffffff, isCrit ? 10 : 5, 4);

    if (knockback && !e.archetype.isBoss) {
      const ang = Math.atan2(e.x - this.playerPos.x, e.z - this.playerPos.z);
      e.x += Math.sin(ang) * 1.1;
      e.z += Math.cos(ang) * 1.1;
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.alive = false;
      e.controller.play('death', 0.1, 2.0);
      e.hpBarBg.visible = false;
      e.hpBarFill.visible = false;
      e.telegraphRing.visible = false;
      e.respawnTimer = e.archetype.isBoss ? 99999 : 24;
      this.defeatedEnemies++;

      const xpGain = e.archetype.xp;
      const goldGain = Math.round(e.archetype.gold * (1 + this.getTotalStats().stats.sorte * 0.02));
      this.gold += goldGain;
      this.grantXp(xpGain);
      this.vfx.addFloatingText(e.root.position, `+${xpGain} XP  +${goldGain}o`, 'info');
      this.vfx.spawnBurst(e.root.position, 0xffd45c, e.archetype.isBoss ? 30 : 12, 6);

      // Update quest progress
      this.advanceQuestProgress('kill', e.archetype.id, 1);

      if (e.archetype.isBoss) {
        this.defeatedBosses.add(e.archetype.id);
        this.advanceQuestProgress('boss', e.archetype.id, 1);
        this.audio.sfxLevelUp();
        this.showToast(`CHEFE DERROTADO: ${e.archetype.name}!`);
        this.addItem('pot_hp_big', 2);
        this.addItem('pot_mp', 2);
        if (e.archetype.id === 'boss_malakor') {
          this.victory = true;
          this.showToast('VITÓRIA! Você libertou Eternia do Eclipse!');
        }
        this.saveGame();
      } else if (Math.random() < 0.25) {
        this.addItem('pot_hp', 1);
      }
    } else {
      e.controller.play('hit', 0.08, 0.25);
      // Boss phase transition
      if (e.archetype.isBoss) {
        const ratio = e.hp / e.maxHp;
        const targetPhase = ratio < 0.35 && (e.archetype.phases ?? 2) >= 3 ? 3 : ratio < 0.65 ? 2 : 1;
        if (targetPhase > e.phase) {
          e.phase = targetPhase;
          this.audio.sfxBossRoar();
          this.vfx.spawnShockwave(e.root.position, 11, 0xff453a, 0.85);
          this.triggerShake(0.4, 0.6);
          this.showToast(`${e.archetype.name} entrou na FASE ${e.phase}!`);
        }
      }
    }
  }

  private damagePlayer(raw: number): void {
    if (this.dodgeTimer > 0 || this.mode !== 'playing') {
      this.vfx.addFloatingText(this.playerPos, 'ESQUIVA!', 'info');
      return;
    }
    const def = this.getTotalStats().def;
    let dmg = Math.max(2, Math.round(raw * (100 / (100 + def * 2.2))));
    if (this.isBlocking) {
      dmg = Math.max(1, Math.round(dmg * 0.32));
      this.vfx.addFloatingText(this.playerPos, `BLOQUEADO (${dmg})`, 'info');
      this.vfx.spawnBurst(this.playerPos, 0x7ad7f0, 6, 3);
    } else {
      this.vfx.addFloatingText(this.playerPos, `-${dmg}`, 'player-hit');
      this.playerCtrl?.play('hit', 0.06, 0.2);
      this.triggerShake(0.14, 0.22);
    }
    this.audio.sfxPlayerHurt();
    this.hp = Math.max(0, this.hp - dmg);
    if (this.hp <= 0) {
      this.playerCtrl?.play('death', 0.1, 2.0);
      this.mode = 'gameover';
      this.saveGame();
      this.emitSnapshot();
    }
  }

  private triggerShake(duration: number, power: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakePower = Math.max(this.shakePower, power);
  }

  // ==================== INTERACTION, QUESTS, SHOP, INVENTORY ====================
  public triggerInteract(): void {
    if (this.mode !== 'playing' || !this.interactPrompt) return;
    const p = this.interactPrompt;
    this.audio.sfxClick();

    if (p.kind === 'chest' && this.world) {
      const ch = this.world.chests.find((c) => c.def.id === p.id);
      if (ch && !ch.opened) {
        ch.opened = true;
        ch.glow.visible = false;
        this.openedChests.add(ch.def.id);
        this.gold += ch.def.gold;
        let msg = `Baú aberto! +${ch.def.gold} ouro`;
        if (ch.def.itemId && ITEM_MAP[ch.def.itemId]) {
          this.addItem(ch.def.itemId, 1);
          msg += ` • ${ITEM_MAP[ch.def.itemId].name}`;
        }
        this.audio.sfxChest();
        this.vfx.spawnBurst(ch.root.position, 0xffd45c, 16, 5);
        this.advanceQuestProgress('chest', ch.def.id, 1);
        this.showToast(msg);
        this.saveGame();
        this.emitSnapshot();
      }
    } else if (p.kind === 'portal') {
      const target = p.id as RegionId;
      void this.travelToRegion(target);
    } else if (p.kind === 'npc' && this.world) {
      const npc = this.world.npcs.find((n) => n.def.id === p.id);
      if (!npc) return;

      // Check quest completion or new quest offer
      let startedLines: DialogueLine[] | null = null;
      let onEnd: (() => void) | undefined;

      for (const qid of npc.def.questIds || []) {
        const q = QUEST_MAP[qid];
        if (!q) continue;
        const st = this.quests[qid];
        if (st && st.status === 'active' && st.progress >= q.required) {
          this.completeQuest(qid);
          startedLines = q.completeDialogue;
          break;
        }
        if (!st) {
          this.quests[qid] = { status: 'active', progress: 0 };
          this.activeQuestId = qid;
          // Auto-count already defeated boss!
          if (q.targetType === 'boss' && q.targetId && this.defeatedBosses.has(q.targetId)) {
            this.quests[qid].progress = q.required;
          }
          startedLines = q.startDialogue;
          onEnd = () => {
            this.audio.sfxQuest();
            this.showToast(`Nova Missão: ${q.title}`);
            this.saveGame();
          };
          break;
        }
      }

      // Face NPC and player toward each other for natural conversations
      const dxNpc = this.playerPos.x - npc.def.x;
      const dzNpc = this.playerPos.z - npc.def.z;
      if (Math.hypot(dxNpc, dzNpc) > 0.1) {
        npc.root.rotation.y = Math.atan2(dxNpc, dzNpc);
        this.playerYaw = Math.atan2(-dxNpc, -dzNpc);
      }

      this.mode = 'dialogue';
      this.dialogue = {
        lines: startedLines || npc.def.dialogue,
        index: 0,
        shopId: npc.def.shopId,
        onEnd,
      };
      this.emitSnapshot();
    }
  }

  public advanceDialogue(): void {
    if (!this.dialogue) return;
    this.audio.sfxClick();
    if (this.dialogue.index + 1 < this.dialogue.lines.length) {
      this.dialogue.index++;
      this.emitSnapshot();
      return;
    }
    const { shopId, onEnd } = this.dialogue;
    this.dialogue = null;
    this.mode = 'playing';
    onEnd?.();
    if (shopId && SHOPS[shopId]) {
      this.openShopId = shopId;
    }
    this.emitSnapshot();
  }

  public closeShop(): void {
    this.openShopId = null;
    this.emitSnapshot();
  }

  private advanceQuestProgress(type: 'kill' | 'boss' | 'chest', targetId: string, amount: number): void {
    for (const q of QUESTS) {
      const st = this.quests[q.id];
      if (!st || st.status !== 'active') continue;
      if (q.targetType !== type) continue;
      if (q.targetId && q.targetId !== targetId) continue;
      st.progress = Math.min(q.required, st.progress + amount);
      if (st.progress >= q.required && (type === 'boss' || type === 'kill' || type === 'chest')) {
        this.completeQuest(q.id);
      }
    }
  }

  private completeQuest(qid: string): void {
    const q = QUEST_MAP[qid];
    const st = this.quests[qid];
    if (!q || !st || st.status === 'completed') return;
    st.status = 'completed';
    this.gold += q.rewardGold;
    this.grantXp(q.rewardXp);
    if (q.rewardItemId) this.addItem(q.rewardItemId, 1);
    this.audio.sfxQuest();
    this.showToast(`Missão Concluída: ${q.title}! (+${q.rewardGold}o)`);
    if (q.nextQuestId && !this.quests[q.nextQuestId]) {
      this.quests[q.nextQuestId] = { status: 'active', progress: 0 };
      this.activeQuestId = q.nextQuestId;
    }
    this.saveGame();
  }

  public addItem(itemId: string, qty = 1): void {
    this.inventory.set(itemId, (this.inventory.get(itemId) || 0) + qty);
  }

  public useItem(itemId: string): void {
    const qty = this.inventory.get(itemId) || 0;
    const item = ITEM_MAP[itemId];
    if (qty <= 0 || !item) return;

    if (item.slot === 'consumable') {
      this.inventory.set(itemId, qty - 1);
      if ((this.inventory.get(itemId) || 0) <= 0) this.inventory.delete(itemId);
      if (item.healHp) {
        this.hp = Math.min(this.getMaxHp(), this.hp + item.healHp);
        this.vfx.addFloatingText(this.playerPos, `+${item.healHp}`, 'heal');
      }
      if (item.healMp) {
        this.mp = Math.min(this.getMaxMp(), this.mp + item.healMp);
        this.vfx.addFloatingText(this.playerPos, `+${item.healMp} MP`, 'info');
      }
      this.vfx.spawnHealAura(this.playerPos, item.healHp ? 0x5ee6a0 : 0x54cbf2);
      this.audio.sfxHeal();
      this.emitSnapshot();
    } else if (item.slot === 'weapon' || item.slot === 'armor' || item.slot === 'accessory') {
      this.equipped[item.slot] = itemId;
      this.audio.sfxClick();
      this.showToast(`Equipado: ${item.name}`);
      this.hp = Math.min(this.getMaxHp(), this.hp);
      this.mp = Math.min(this.getMaxMp(), this.mp);
      this.saveGame();
      this.emitSnapshot();
    }
  }

  public buyItem(itemId: string): void {
    const item = ITEM_MAP[itemId];
    if (!item || this.gold < item.price) {
      this.showToast('Ouro insuficiente!');
      return;
    }
    this.gold -= item.price;
    this.addItem(itemId, 1);
    this.audio.sfxChest();
    this.showToast(`Comprado: ${item.name}`);
    this.saveGame();
    this.emitSnapshot();
  }

  public unlockTalent(talentId: string): void {
    const node = this.heroDef.talents.find((t) => t.id === talentId);
    if (!node || this.unlockedTalents.has(talentId)) return;
    if (this.skillPoints < node.cost) {
      this.showToast('Pontos de talento insuficientes!');
      return;
    }
    this.skillPoints -= node.cost;
    this.unlockedTalents.add(talentId);
    this.audio.sfxLevelUp();
    this.showToast(`Talento desbloqueado: ${node.name}!`);
    this.saveGame();
    this.emitSnapshot();
  }

  public allocateStat(key: keyof BaseStats): void {
    if (this.statPoints <= 0) return;
    this.statPoints--;
    this.extraStats[key]++;
    this.audio.sfxClick();
    this.saveGame();
    this.emitSnapshot();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    persistSettings(this.settings);
    this.audio.setConfig(this.settings.soundEnabled, this.settings.musicEnabled, this.settings.volume);
    this.applyQuality();
    this.emitSnapshot();
  }

  public resetSaveAndRestart(): void {
    clearSave();
    this.openCharacterSelect();
  }

  public saveGame(): void {
    const data: SaveData = {
      version: 1,
      heroId: this.heroDef.id,
      regionId: this.region.id,
      playerPos: [this.playerPos.x, this.playerPos.y, this.playerPos.z],
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      gold: this.gold,
      hp: Math.round(this.hp),
      mp: Math.round(this.mp),
      skillPoints: this.skillPoints,
      statPoints: this.statPoints,
      extraStats: { ...this.extraStats },
      unlockedTalents: Array.from(this.unlockedTalents),
      inventory: Array.from(this.inventory.entries()).map(([itemId, qty]) => ({ itemId, qty })),
      equipped: { ...this.equipped },
      openedChests: Array.from(this.openedChests),
      defeatedBosses: Array.from(this.defeatedBosses),
      visitedRegions: Array.from(this.visitedRegions),
      quests: { ...this.quests },
      activeQuestId: this.activeQuestId,
      storyStage: this.storyStage,
      playTimeSec: Math.round(this.playTimeSec),
      defeatedEnemies: this.defeatedEnemies,
      savedAt: new Date().toISOString(),
    };
    persistSave(data);
  }

  private showToast(msg: string): void {
    this.toast = msg;
    this.toastTimer = 3.2;
    this.emitSnapshot();
  }

  private clampToWorld(v: THREE.Vector3): void {
    const lim = this.region.size * 0.5 - 6;
    v.x = Math.max(-lim, Math.min(lim, v.x));
    v.z = Math.max(-lim, Math.min(lim, v.z));
  }

  // ==================== MAIN GAME LOOP ====================
  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = rawDt;
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    if (this.mode === 'title') {
      this.titleAngle += dt * 0.14;
      this.timeOfDay = (this.timeOfDay + dt * 0.003) % 1;
      this.camera.position.set(Math.sin(this.titleAngle) * 28, 13.5, Math.cos(this.titleAngle) * 28 - 4);
      this.camera.lookAt(0, 2.5, -4);
      this.sky.update(dt, this.timeOfDay, new THREE.Vector3(0, 0, 0));
      this.playerCtrl?.update(dt);
      this.animateWorldProps(dt, now);
    } else if (this.mode === 'select') {
      if (this.playerRoot) {
        this.playerRoot.rotation.y += dt * 0.45;
      }
      this.playerCtrl?.update(dt);
      const isPortrait = this.camera.aspect < 0.85;
      if (isPortrait) {
        this.camera.position.set(0, 63.85, 7.6);
        this.camera.lookAt(0, 61.85, 0);
      } else {
        this.camera.position.set(0, 64.0, 5.4);
        this.camera.lookAt(0, 63.2, 0);
      }
      this.sky.update(dt, 0.38, new THREE.Vector3(0, 62, 0));
    } else if (this.mode === 'playing') {
      this.playTimeSec += dt;
      this.timeOfDay = (this.timeOfDay + dt * 0.004 * this.settings.dayNightSpeed) % 1;
      this.updatePlayer(dt);
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updateInteractPrompt();
      this.vfx.update(dt);
      this.sky.update(dt, this.timeOfDay, this.playerPos);
      this.animateWorldProps(dt, now);
      this.updateCamera(dt);

      // Gentle auto-regen
      this.mp = Math.min(this.getMaxMp(), this.mp + dt * (2.6 + this.getTotalStats().stats.inteligencia * 0.12));
      if (this.saveTimer > 20) {
        this.saveTimer = 0;
        this.saveGame();
      }
      this.saveTimer += dt;
    } else {
      // paused / dialogue / gameover / loading: keep sky & idles gently alive
      this.playerCtrl?.update(dt);
      this.sky.update(dt, this.timeOfDay, this.playerPos);
      this.vfx.update(dt);
      this.animateWorldProps(dt, now);
      if (this.mode === 'dialogue') {
        this.updateCamera(dt);
      }
    }

    if (this.fireBloomBoost > 0.001) {
      this.fireBloomBoost = Math.max(0, this.fireBloomBoost - dt * 1.15);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = this.baseBloomStrength + this.fireBloomBoost;
    }
    if (this.composer && this.settings.quality !== 'low') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.snapshotTimer += dt;
    if (this.snapshotTimer >= 0.07) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }
  };

  private updatePlayer(dt: number): void {
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.buffTimer > 0) this.buffTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) this.skillCooldowns[i] = Math.max(0, +(this.skillCooldowns[i] - dt).toFixed(1));
    }

    // Movement vector from keyboard or mobile virtual joystick
    let moveX = this.joyX;
    let moveZ = this.joyY;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    // Water / lake entry detection & resistance
    const rawGroundY = getTerrainHeight(this.region, this.playerPos.x, this.playerPos.z);
    const isLavaBiome = this.region.biome === 'desert';
    const waterDepth = this.region.waterLevel - rawGroundY;
    const wasInWater = this.inWater;
    const wasSwimming = this.isSwimming;
    this.inWater = waterDepth > 0.08 && this.playerPos.y <= this.region.waterLevel + 0.35;
    this.isSwimming = !isLavaBiome && waterDepth >= 0.72 && this.playerPos.y <= this.region.waterLevel + 0.18;

    if (this.inWater && !wasInWater) {
      this.vfx.spawnWaterRipple(this.playerPos.x, this.region.waterLevel, this.playerPos.z, 2.5, !isLavaBiome);
      if (isLavaBiome) {
        this.showToast('Cuidado! A lava reduz sua velocidade!');
      }
    } else if (this.isSwimming && !wasSwimming) {
      this.vfx.spawnWaterRipple(this.playerPos.x, this.region.waterLevel, this.playerPos.z, 2.9, true);
      this.dodgeTimer = 0;
    }

    const waterSpeedMult = this.isSwimming ? 0.56 : this.inWater ? (isLavaBiome ? 0.65 : 0.7) : 1.0;
    const mag = Math.hypot(moveX, moveZ);
    const agiSpeed = (8.4 + this.getTotalStats().stats.agilidade * 0.14 + (this.buffTimer > 0 ? 1.8 : 0)) * waterSpeedMult;
    const isMoving = mag > 0.08 && !this.isBlocking;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.playerPos.addScaledVector(this.dodgeDir, agiSpeed * 1.95 * dt);
    } else if (isMoving) {
      moveX /= Math.max(1, mag);
      moveZ /= Math.max(1, mag);
      const camFwdX = -Math.sin(this.camYaw);
      const camFwdZ = -Math.cos(this.camYaw);
      const camRightX = Math.cos(this.camYaw);
      const camRightZ = -Math.sin(this.camYaw);
      const wx = camRightX * moveX - camFwdX * moveZ;
      const wz = camRightZ * moveX - camFwdZ * moveZ;
      this.playerPos.x += wx * agiSpeed * dt;
      this.playerPos.z += wz * agiSpeed * dt;
      const targetYaw = Math.atan2(wx, wz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * (this.isSwimming ? 6.5 : 12));
      if (this.isSwimming) {
        this.playerCtrl?.play('swim', 0.18);
      } else if (this.playerGrounded) {
        this.playerCtrl?.play(this.inWater ? 'walk' : 'run', 0.12);
      }
    } else if (this.isSwimming) {
      this.playerCtrl?.play('swim', 0.25);
    } else if (this.isBlocking) {
      this.playerCtrl?.play('block', 0.1);
    } else if (this.playerGrounded) {
      this.playerCtrl?.play('idle', 0.15);
    }

    // Periodic concentric ripples while moving through water/lake
    if (this.inWater && !isLavaBiome) {
      this.rippleTimer -= dt;
      if (this.rippleTimer <= 0 && (isMoving || this.isSwimming)) {
        this.rippleTimer = isMoving ? 0.36 : 0.95;
        this.vfx.spawnWaterRipple(this.playerPos.x, this.region.waterLevel, this.playerPos.z, this.isSwimming ? 2.1 : 1.5, false);
      }
    }

    // Obstacle circle + oriented-box collisions (blocks walking & dodging through buildings, walls, towers, stalls)
    if (this.world) {
      const res = resolveObstacleColliders(this.playerPos.x, this.playerPos.z, 0.65, this.world.colliders);
      this.playerPos.x = res.x;
      this.playerPos.z = res.z;
      // Active wildlife colliders so player cannot walk straight through deer/foxes
      for (const w of this.world.wildlife) {
        const dx = this.playerPos.x - w.x;
        const dz = this.playerPos.z - w.z;
        const d = Math.hypot(dx, dz);
        const minR = w.radius + 0.65;
        if (d < minR && d > 0.001) {
          this.playerPos.x = w.x + (dx / d) * minR;
          this.playerPos.z = w.z + (dz / d) * minR;
        }
      }
    }

    this.clampToWorld(this.playerPos);

    // Gravity, Grounding & Water Buoyancy
    const groundY = getTerrainHeight(this.region, this.playerPos.x, this.playerPos.z);
    const swimSurfaceY = this.region.waterLevel - 0.94 + Math.sin(performance.now() * 0.004) * 0.04;
    if (this.isSwimming) {
      const targetY = Math.max(groundY, swimSurfaceY);
      const dy = targetY - this.playerPos.y;
      if (this.playerVelY > 0.2) {
        this.playerVelY -= 14 * dt;
        this.playerPos.y += this.playerVelY * dt;
      } else {
        this.playerVelY = 0;
        this.playerPos.y += dy * Math.min(1, dt * 6.5);
      }
      this.playerGrounded = false;
    } else {
      if (!this.playerGrounded || this.playerPos.y > groundY + 0.08) {
        this.playerVelY -= (this.inWater ? 16 : 24) * dt;
        this.playerPos.y += this.playerVelY * dt;
      }
      if (this.playerPos.y <= groundY) {
        this.playerPos.y = groundY;
        this.playerVelY = 0;
        this.playerGrounded = true;
      }
    }

    if (this.playerRoot) {
      this.playerRoot.position.copy(this.playerPos);
      this.playerRoot.rotation.y = this.playerYaw;
    }
    if (this.playerAO) {
      const airH = Math.max(0, this.playerPos.y - groundY);
      this.playerAO.position.y = -airH + 0.03;
      const aoScale = Math.max(0.32, 0.68 - airH * 0.08);
      this.playerAO.scale.set(aoScale, 1, aoScale);
      (this.playerAO.material as THREE.MeshBasicMaterial).opacity = this.isSwimming
        ? 0.08
        : Math.max(0.18, 0.62 - airH * 0.14);
    }
    if (this.playerAura) {
      this.playerAura.rotation.z += dt * (this.buffTimer > 0 ? 4.0 : 1.1);
      (this.playerAura.material as THREE.MeshBasicMaterial).opacity = this.buffTimer > 0 ? 0.7 : 0.25;
    }
    this.playerCtrl?.update(dt);
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) {
        e.respawnTimer -= dt;
        e.controller.update(dt);
        if (e.respawnTimer <= 0 && !e.archetype.isBoss) {
          e.alive = true;
          e.hp = e.maxHp;
          e.x = e.homeX;
          e.z = e.homeZ;
          e.aggro = false;
          e.hpBarBg.visible = true;
          e.hpBarFill.visible = true;
          e.telegraphRing.visible = true;
          e.controller.play('idle', 0.1);
        }
        continue;
      }

      const dx = this.playerPos.x - e.x;
      const dz = this.playerPos.z - e.z;
      const dist = Math.hypot(dx, dz);

      if (dist < e.archetype.aggroRange) e.aggro = true;
      if (dist > e.archetype.aggroRange * 1.9 && !e.archetype.isBoss) e.aggro = false;

      if (e.aggro) {
        e.yaw = Math.atan2(dx, dz);

        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(performance.now() * 0.025) * 0.25;
          if (e.telegraphTimer <= 0 && e.pendingHit) {
            e.pendingHit = false;
            (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
            if (dist <= e.archetype.attackRange + 1.0) {
              this.damagePlayer(e.archetype.atk * (1 + (e.phase - 1) * 0.2));
            }
          }
        } else if (dist > e.archetype.attackRange * 0.88) {
          const spd = e.archetype.speed * (1 + (e.phase - 1) * 0.14);
          e.x += (dx / Math.max(0.01, dist)) * spd * dt;
          e.z += (dz / Math.max(0.01, dist)) * spd * dt;
          e.controller.play('run', 0.15);
        } else {
          e.controller.play('idle', 0.12);
          e.attackTimer -= dt;
          if (e.attackTimer <= 0) {
            e.attackTimer = e.archetype.attackCooldown / (1 + (e.phase - 1) * 0.15);
            e.telegraphTimer = e.archetype.isBoss ? 0.58 : 0.42;
            e.pendingHit = true;
            e.controller.play('attack1', 0.08, 0.55);
          }
        }

        // Boss special meteor/aoe attack
        if (e.archetype.isBoss && dist < 24) {
          e.specialTimer -= dt;
          if (e.specialTimer <= 0) {
            e.specialTimer = e.phase >= 3 ? 4.5 : 6.5;
            const color = e.archetype.id === 'boss_glacius' ? 0x7ad7f0 : e.archetype.id === 'boss_malakor' ? 0xc084fc : 0xff5a26;
            this.vfx.spawnShockwave(e.root.position, e.archetype.attackRange * 1.4, color, 0.7);
            this.vfx.spawnBeam(this.playerPos.clone(), color, 0.65);
            if (dist < e.archetype.attackRange * 1.4) {
              this.damagePlayer(e.archetype.atk * 1.25);
            }
          }
        }
      } else {
        e.controller.play('idle', 0.2);
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      if (this.world) {
        const enemyR = Math.max(0.6, e.archetype.radius * 0.72);
        const res = resolveObstacleColliders(e.x, e.z, enemyR, this.world.colliders);
        e.x = res.x;
        e.z = res.z;
        for (const w of this.world.wildlife) {
          const wdx = e.x - w.x;
          const wdz = e.z - w.z;
          const wd = Math.hypot(wdx, wdz);
          const minR = w.radius + enemyR;
          if (wd < minR && wd > 0.001) {
            e.x = w.x + (wdx / wd) * minR;
            e.z = w.z + (wdz / wd) * minR;
          }
        }
      }

      e.y = getTerrainHeight(this.region, e.x, e.z) + (e.archetype.yOffset ?? 0);
      e.root.position.set(e.x, e.y, e.z);
      e.root.rotation.y = e.yaw;
      e.controller.update(dt);

      // Billboard HP bars toward camera
      const ratio = Math.max(0.001, e.hp / e.maxHp);
      e.hpBarFill.scale.x = ratio;
      e.hpBarBg.quaternion.copy(this.camera.quaternion);
      e.hpBarFill.quaternion.copy(this.camera.quaternion);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.dir, p.speed * dt);
      p.mesh.position.copy(p.pos);
      if (p.isFire) {
        p.emberTimer = (p.emberTimer ?? 0) - dt;
        if (p.emberTimer <= 0) {
          p.emberTimer = 0.045;
          this.vfx.spawnFireEmbers(p.pos, p.color, 2, 1.4);
        }
      }
      let remove = p.life <= 0;

      if (!remove && p.fromPlayer) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - p.pos.x, e.z - p.pos.z);
          if (d <= p.radius + e.archetype.radius) {
            this.damageEnemy(e, p.dmg, p.isCrit, true);
            if (p.isFire) {
              this.vfx.spawnFireNova(p.pos, Math.max(2.2, p.radius * 1.4), p.color, false);
              if (this.settings.quality !== 'low') {
                this.fireBloomBoost = Math.max(this.fireBloomBoost, 0.5);
              }
            } else {
              this.vfx.spawnBurst(p.pos, p.color, 8, 4);
            }
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateInteractPrompt(): void {
    if (!this.world) {
      this.interactPrompt = null;
      return;
    }
    let best: InteractPrompt | null = null;
    let bestD = 4.5;

    for (const n of this.world.npcs) {
      const d = Math.hypot(n.def.x - this.playerPos.x, n.def.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = { label: `Falar com ${n.def.name}`, kind: 'npc', id: n.def.id };
      }
    }
    for (const c of this.world.chests) {
      if (c.opened) continue;
      const d = Math.hypot(c.def.x - this.playerPos.x, c.def.z - this.playerPos.z);
      if (d < 4.0 && d < bestD) {
        bestD = d;
        best = { label: c.def.isSecret ? 'Abrir Baú Secreto' : 'Abrir Baú', kind: 'chest', id: c.def.id };
      }
    }
    for (const p of this.world.portals) {
      const d = Math.hypot(p.x - this.playerPos.x, p.z - this.playerPos.z);
      if (d < 4.5 && d < bestD) {
        bestD = d;
        best = { label: `Viajar para ${p.label}`, kind: 'portal', id: p.target };
      }
    }
    this.interactPrompt = best;
  }

  private animateWorldProps(dt: number, now: number): void {
    if (!this.world) return;
    const sec = now * 0.001;
    for (const wm of this.world.animatedWaterMats) {
      if (wm.uniforms?.uTime) wm.uniforms.uTime.value = sec;
    }
    for (const so of this.world.spinObjects) {
      so.rotation.y += dt * 0.8;
    }
    for (const n of this.world.npcs) {
      n.controller.update(dt);
      n.marker.rotation.y += dt * 2.0;
      n.marker.position.y = 2.55 + Math.sin(now * 0.004) * 0.14;
    }
    for (const p of this.world.portals) {
      p.ring.rotation.z += dt * 1.4;
    }
    for (const l of this.world.bonfireLights) {
      l.intensity = 1.95 + Math.sin(now * 0.012) * 0.35;
    }

    const wildlife = this.world.wildlife;
    const minVillageD = this.region.biome === 'forest' ? 43 : 24;
    const worldLim = this.region.size * 0.5 - 8;
    const lerpAngle = (cur: number, target: number, alpha: number) => {
      let diff = target - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * Math.min(1, alpha);
    };

    for (let i = 0; i < wildlife.length; i++) {
      const w = wildlife[i];
      w.waitTimer -= dt;
      if (w.fleeTimer > 0) w.fleeTimer -= dt;

      const pdx = w.x - this.playerPos.x;
      const pdz = w.z - this.playerPos.z;
      const distPlayer = Math.hypot(pdx, pdz);

      // Flee gracefully if player approaches closely during gameplay
      if (this.mode === 'playing' && distPlayer < 6.4) {
        w.state = 'flee';
        w.fleeTimer = 2.2;
      }

      let moveSpeed = 0;
      let moveX = 0;
      let moveZ = 0;
      let targetYaw = w.yaw;
      let anim: 'idle' | 'walk' = 'idle';

      if (w.state === 'flee') {
        if (distPlayer > 11.2 && w.fleeTimer <= 0) {
          w.state = 'idle';
          w.waitTimer = 2.0 + Math.random() * 2.5;
        } else {
          const inv = 1 / Math.max(0.01, distPlayer);
          moveX = pdx * inv;
          moveZ = pdz * inv;
          moveSpeed = w.speed * 2.05;
          targetYaw = Math.atan2(moveX, moveZ);
          anim = 'walk';
        }
      } else if (w.state === 'walk') {
        const dx = w.targetX - w.x;
        const dz = w.targetZ - w.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.55) {
          moveX = dx / d;
          moveZ = dz / d;
          moveSpeed = w.speed;
          targetYaw = Math.atan2(moveX, moveZ);
          anim = 'walk';
        } else {
          const nearHomeShore = w.habitat === 'shore' && Math.hypot(w.x - w.homeX, w.z - w.homeZ) < 1.8;
          w.state = nearHomeShore ? 'drink' : 'idle';
          w.waitTimer = 2.5 + Math.random() * 4.5;
        }
      } else {
        // idle or drinking at the lake/river shoreline
        anim = 'idle';
        if (w.state === 'drink') {
          targetYaw = w.drinkYaw;
        }
        if (w.waitTimer <= 0) {
          if (w.habitat === 'shore' && Math.random() < 0.48) {
            w.targetX = w.homeX;
            w.targetZ = w.homeZ;
            w.state = 'walk';
          } else {
            const wanderR = w.habitat === 'shore' ? 9 : 16;
            const nx = w.homeX + (Math.random() - 0.5) * wanderR;
            const nz = w.homeZ + (Math.random() - 0.5) * wanderR;
            const dV = Math.hypot(nx - this.region.villageCenter[0], nz - this.region.villageCenter[1]);
            const nh = getTerrainHeight(this.region, nx, nz);
            const minH = w.habitat === 'shore' ? this.region.waterLevel + 0.14 : this.region.waterLevel + 0.5;
            if (dV >= minVillageD && Math.abs(nx) < worldLim && Math.abs(nz) < worldLim && nh > minH) {
              w.targetX = nx;
              w.targetZ = nz;
              w.state = 'walk';
            } else {
              w.waitTimer = 1.2 + Math.random() * 2.0;
            }
          }
        }
      }

      if (moveSpeed > 0) {
        const nextX = Math.max(-worldLim, Math.min(worldLim, w.x + moveX * moveSpeed * dt));
        const nextZ = Math.max(-worldLim, Math.min(worldLim, w.z + moveZ * moveSpeed * dt));
        const nextH = getTerrainHeight(this.region, nextX, nextZ);
        if (nextH >= this.region.waterLevel + 0.1) {
          w.x = nextX;
          w.z = nextZ;
        } else if (w.state === 'flee') {
          // Slide tangentially along the shoreline instead of walking into deep water
          const altX = Math.max(-worldLim, Math.min(worldLim, w.x - moveZ * moveSpeed * dt));
          const altZ = Math.max(-worldLim, Math.min(worldLim, w.z + moveX * moveSpeed * dt));
          if (getTerrainHeight(this.region, altX, altZ) >= this.region.waterLevel + 0.1) {
            w.x = altX;
            w.z = altZ;
          }
        } else {
          w.state = w.habitat === 'shore' ? 'drink' : 'idle';
          w.waitTimer = 1.5 + Math.random() * 2.5;
        }
      }

      // Resolve wildlife against buildings, trees, rocks, walls, and stalls
      const res = resolveObstacleColliders(w.x, w.z, w.radius, this.world.colliders);
      w.x = res.x;
      w.z = res.z;

      // Prevent wildlife from stacking/clipping through each other
      for (let j = i + 1; j < wildlife.length; j++) {
        const o = wildlife[j];
        const sdx = o.x - w.x;
        const sdz = o.z - w.z;
        const sd = Math.hypot(sdx, sdz);
        const minR = w.radius + o.radius + 0.1;
        if (sd < minR && sd > 0.001) {
          const push = (minR - sd) * 0.5;
          const nx = sdx / sd;
          const nz = sdz / sd;
          w.x -= nx * push;
          w.z -= nz * push;
          o.x += nx * push;
          o.z += nz * push;
        }
      }

      w.yaw = lerpAngle(w.yaw, targetYaw, dt * (w.state === 'flee' ? 9.0 : 4.2));
      const wy = getTerrainHeight(this.region, w.x, w.z);
      w.root.position.set(w.x, wy, w.z);
      w.root.rotation.y = w.yaw;
      w.controller.play(anim, 0.2);
      w.controller.update(dt * (w.state === 'flee' ? 1.55 : 1.0));
    }
  }

  private updateCamera(dt: number): void {
    const cx = this.playerPos.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const cz = this.playerPos.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    let cy = this.playerPos.y + 1.8 + Math.sin(this.camPitch) * this.camDist;
    const groundAtCam = getTerrainHeight(this.region, cx, cz) + 1.2;
    cy = Math.max(cy, groundAtCam);

    const desired = new THREE.Vector3(cx, cy, cz);
    this.camera.position.lerp(desired, Math.min(1, dt * 8.5));

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      this.camera.position.x += (Math.random() - 0.5) * this.shakePower;
      this.camera.position.y += (Math.random() - 0.5) * this.shakePower * 0.6;
    }

    this.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.65, this.playerPos.z);
  }

  private getTimeLabel(): string {
    const totalH = Math.floor(this.timeOfDay * 24) % 24;
    const totalM = Math.floor((this.timeOfDay * 24 - Math.floor(this.timeOfDay * 24)) * 60);
    return `${String(totalH).padStart(2, '0')}:${String(totalM).padStart(2, '0')}`;
  }

  private emitSnapshot(): void {
    const total = this.getTotalStats();
    let bossInfo: GameSnapshot['bossInfo'] = null;
    for (const e of this.enemies) {
      if (e.archetype.isBoss && e.alive) {
        const d = Math.hypot(e.x - this.playerPos.x, e.z - this.playerPos.z);
        if (d < 42 || e.aggro) {
          bossInfo = {
            name: e.archetype.name,
            title: e.archetype.bossTitle || '',
            hp: Math.round(e.hp),
            maxHp: e.maxHp,
            phase: e.phase,
          };
        }
      }
    }

    const half = this.region.size * 0.5;
    const markers: MinimapMarker[] = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      markers.push({ x: e.x / half, z: e.z / half, kind: e.archetype.isBoss ? 'boss' : 'enemy' });
    }
    if (this.world) {
      for (const n of this.world.npcs) markers.push({ x: n.def.x / half, z: n.def.z / half, kind: 'npc' });
      for (const c of this.world.chests) {
        if (!c.opened) markers.push({ x: c.def.x / half, z: c.def.z / half, kind: 'chest' });
      }
      for (const p of this.world.portals) markers.push({ x: p.x / half, z: p.z / half, kind: 'portal' });
    }

    this.onSnapshot({
      mode: this.mode,
      loadingPct: this.loadingPct,
      loadingLabel: this.loadingLabel,
      heroId: this.heroDef.id,
      regionId: this.region.id,
      regionName: this.region.name,
      level: this.level,
      evolutionTitle: this.getEvolutionTitle(),
      hp: Math.round(this.hp),
      maxHp: this.getMaxHp(),
      mp: Math.round(this.mp),
      maxMp: this.getMaxMp(),
      xp: Math.round(this.xp),
      xpToNext: this.xpToNext,
      gold: this.gold,
      combo: this.combo,
      timeOfDay: this.timeOfDay,
      timeLabel: this.getTimeLabel(),
      skillPoints: this.skillPoints,
      statPoints: this.statPoints,
      totalStats: total.stats,
      derivedAtk: total.atk,
      derivedDef: total.def,
      derivedCrit: total.crit,
      skillCooldowns: [...this.skillCooldowns] as [number, number, number, number],
      potionQty: this.inventory.get('pot_hp') || 0,
      manaPotionQty: this.inventory.get('pot_mp') || 0,
      inventory: Array.from(this.inventory.entries()).map(([itemId, qty]) => ({ itemId, qty })),
      equipped: { ...this.equipped },
      unlockedTalents: Array.from(this.unlockedTalents),
      extraStats: { ...this.extraStats },
      quests: { ...this.quests },
      activeQuestId: this.activeQuestId,
      defeatedBosses: Array.from(this.defeatedBosses),
      visitedRegions: Array.from(this.visitedRegions),
      openedChests: Array.from(this.openedChests),
      bossInfo,
      interactPrompt: this.interactPrompt,
      dialogue: this.dialogue ? { lines: this.dialogue.lines, index: this.dialogue.index, shopId: this.dialogue.shopId } : null,
      openShopId: this.openShopId,
      minimap: {
        playerYaw: this.playerYaw,
        playerX: this.playerPos.x / half,
        playerZ: this.playerPos.z / half,
        worldSize: this.region.size,
        markers,
      },
      floatingTexts: this.vfx.projectTexts(this.camera, window.innerWidth, window.innerHeight),
      toast: this.toast,
      hasSave: hasSavedGame(),
      settings: this.settings,
      defeatedEnemies: this.defeatedEnemies,
      playTimeSec: Math.round(this.playTimeSec),
      victory: this.victory,
      isBlocking: this.isBlocking,
      isDodging: this.dodgeTimer > 0,
      inWater: this.inWater,
      isSwimming: this.isSwimming,
    });
  }

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('contextmenu', this.preventContext);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.audio.dispose();
    this.renderer.dispose();
  }
}
