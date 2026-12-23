export type GameMode = 'loading' | 'title' | 'select' | 'playing' | 'dialogue' | 'paused' | 'gameover';

export type ElementType = 'Luz' | 'Fogo' | 'Gelo' | 'Vento' | 'Raio' | 'Trevas' | 'Arcano';

export type Rarity = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';

export type ItemSlot = 'weapon' | 'armor' | 'accessory' | 'consumable';

export type RegionId = 'aethelgard' | 'solaria' | 'borealis' | 'ignis' | 'eternia';

export interface BaseStats {
  forca: number;      // Physical damage
  agilidade: number;  // Speed, crit, dodge
  inteligencia: number; // Magic damage & max MP
  vitalidade: number; // Max HP & defense
  sorte: number;      // Crit chance & loot gold
}

export interface SkillDef {
  id: string;
  key: 'Q' | 'E' | 'R' | 'F';
  name: string;
  desc: string;
  manaCost: number;
  cooldown: number;
  damageMult: number;
  kind: 'slash_wave' | 'aoe_burst' | 'projectile' | 'heal' | 'dash_strike' | 'meteor' | 'lightning' | 'buff' | 'frost_nova' | 'shadow_storm';
  color: number;
  radius: number;
  range: number;
  isUltimate?: boolean;
}

export interface TalentNode {
  id: string;
  tier: 1 | 2 | 3;
  name: string;
  desc: string;
  cost: number;
  bonus: Partial<BaseStats> & {
    hpPct?: number;
    mpPct?: number;
    dmgPct?: number;
    critPct?: number;
    cdPct?: number;
  };
}

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  role: string;
  element: ElementType;
  weaponType: string;
  modelUrl: string;
  vrmUrl?: string;
  hasCatalyst?: boolean;
  vrmWeapon?: {
    url: string;
    scale: number;
    rot: [number, number, number];
  };
  rigType: 'kaykit' | 'quaternius';
  attachWeapon?: {
    url: string;
    bone: string;
    scale: number;
    pos: [number, number, number];
    rot: [number, number, number];
  };
  accentColor: string;
  tintHex: number;
  auraHex: number;
  lore: string;
  personality: string;
  stats: BaseStats;
  baseHp: number;
  baseMp: number;
  attackRange: number;
  isRanged?: boolean;
  skills: [SkillDef, SkillDef, SkillDef, SkillDef];
  talents: TalentNode[];
  evolutions: { level: number; title: string; bonusDesc: string }[];
}

export interface ItemDef {
  id: string;
  name: string;
  slot: ItemSlot;
  rarity: Rarity;
  price: number;
  desc: string;
  stats?: Partial<BaseStats> & { atk?: number; def?: number; hp?: number; mp?: number };
  healHp?: number;
  healMp?: number;
  color: string;
}

export interface EnemyArchetype {
  id: string;
  name: string;
  modelUrl: string;
  scale: number;
  tint?: number;
  emissive?: number;
  maxHp: number;
  atk: number;
  speed: number;
  xp: number;
  gold: number;
  aggroRange: number;
  attackRange: number;
  attackCooldown: number;
  isBoss?: boolean;
  bossTitle?: string;
  yOffset?: number;
  radius: number;
  phases?: number;
}

export interface NPCDef {
  id: string;
  name: string;
  role: string;
  modelUrl: string;
  x: number;
  z: number;
  rotY: number;
  tint?: number;
  shopId?: string;
  questIds?: string[];
  dialogue: DialogueLine[];
}

export interface DialogueLine {
  speaker: string;
  role?: string;
  text: string;
}

export interface ChestSpawn {
  id: string;
  x: number;
  z: number;
  gold: number;
  itemId?: string;
  isSecret?: boolean;
  isGold?: boolean;
}

export interface CampSpawn {
  archetypeId: string;
  x: number;
  z: number;
  count: number;
  spread: number;
}

export interface RegionDef {
  id: RegionId;
  name: string;
  subtitle: string;
  recommendedLevel: number;
  description: string;
  weather: 'petals' | 'autumn' | 'snow' | 'sand' | 'storm';
  groundColor: number;
  groundSecondary: number;
  waterColor: number;
  waterLevel: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  skyTopDay: number;
  skyHorizonDay: number;
  timeOfDayStart: number; // 0..1
  size: number;
  spawn: [number, number];
  villageCenter: [number, number];
  bossArena: [number, number];
  bossId: string;
  biome: 'forest' | 'autumn' | 'snow' | 'desert' | 'citadel';
  npcs: NPCDef[];
  camps: CampSpawn[];
  chests: ChestSpawn[];
  portals: { x: number; z: number; target: RegionId; label: string }[];
  ambientWildlife?: { modelUrl: string; count: number; scale: number }[];
}

export interface QuestDef {
  id: string;
  title: string;
  kind: 'main' | 'side';
  region: RegionId;
  giverNpcId: string;
  desc: string;
  targetType: 'kill' | 'boss' | 'chest' | 'talk' | 'visit';
  targetId?: string;
  required: number;
  rewardXp: number;
  rewardGold: number;
  rewardItemId?: string;
  nextQuestId?: string;
  startDialogue: DialogueLine[];
  completeDialogue: DialogueLine[];
}

export interface EquipmentState {
  weapon: string | null;
  armor: string | null;
  accessory: string | null;
}

export interface SaveData {
  version: number;
  heroId: string;
  regionId: RegionId;
  playerPos: [number, number, number];
  level: number;
  xp: number;
  xpToNext: number;
  gold: number;
  hp: number;
  mp: number;
  skillPoints: number;
  statPoints: number;
  extraStats: BaseStats;
  unlockedTalents: string[];
  inventory: { itemId: string; qty: number }[];
  equipped: EquipmentState;
  openedChests: string[];
  defeatedBosses: string[];
  visitedRegions: RegionId[];
  quests: Record<string, { status: 'active' | 'completed'; progress: number }>;
  activeQuestId: string | null;
  storyStage: number;
  playTimeSec: number;
  defeatedEnemies: number;
  savedAt: string;
}

export interface GameSettings {
  quality: 'low' | 'medium' | 'high';
  soundEnabled: boolean;
  musicEnabled: boolean;
  volume: number;
  mobileControls: 'auto' | 'always' | 'off';
  cameraSensitivity: number;
  dayNightSpeed: number;
}

export interface FloatingTextItem {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: 'normal' | 'crit' | 'heal' | 'player-hit' | 'info';
  opacity: number;
}

export interface InteractPrompt {
  label: string;
  kind: 'npc' | 'chest' | 'portal' | 'shrine';
  id: string;
}

export interface MinimapMarker {
  x: number; // -1..1
  z: number; // -1..1
  kind: 'enemy' | 'boss' | 'npc' | 'chest' | 'portal';
}

export interface GameSnapshot {
  mode: GameMode;
  loadingPct: number;
  loadingLabel: string;
  heroId: string;
  regionId: RegionId;
  regionName: string;
  level: number;
  evolutionTitle: string;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  xp: number;
  xpToNext: number;
  gold: number;
  combo: number;
  timeOfDay: number;
  timeLabel: string;
  skillPoints: number;
  statPoints: number;
  totalStats: BaseStats;
  derivedAtk: number;
  derivedDef: number;
  derivedCrit: number;
  skillCooldowns: [number, number, number, number];
  potionQty: number;
  manaPotionQty: number;
  inventory: { itemId: string; qty: number }[];
  equipped: EquipmentState;
  unlockedTalents: string[];
  extraStats: BaseStats;
  quests: Record<string, { status: 'active' | 'completed'; progress: number }>;
  activeQuestId: string | null;
  defeatedBosses: string[];
  visitedRegions: RegionId[];
  openedChests: string[];
  bossInfo: { name: string; title: string; hp: number; maxHp: number; phase: number } | null;
  interactPrompt: InteractPrompt | null;
  dialogue: { lines: DialogueLine[]; index: number; shopId?: string } | null;
  openShopId: string | null;
  minimap: {
    playerYaw: number;
    playerX: number;
    playerZ: number;
    worldSize: number;
    markers: MinimapMarker[];
  };
  floatingTexts: FloatingTextItem[];
  toast: string | null;
  hasSave: boolean;
  settings: GameSettings;
  defeatedEnemies: number;
  playTimeSec: number;
  victory: boolean;
  isBlocking: boolean;
  isDodging: boolean;
  inWater: boolean;
  isSwimming: boolean;
}
