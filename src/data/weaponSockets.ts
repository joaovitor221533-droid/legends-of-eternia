export interface WeaponSocketConfig {
  /** Target real-world weapon length in meters */
  targetLength: number;
  /** Normalized grip position along the weapon's vertical Y axis (0 = pommel, 1 = tip) */
  gripRatio: number;
  /** Fraction along the wrist -> rightMiddleProximal vector (0.5..0.9) where the palm grips */
  palmFactor: number;
  /** Fine-tune local offset [x, y, z] inside raw rightHand bone space (in unscaled bone meters) */
  offset: [number, number, number];
  /** Fine-tune Euler rotation [rx, ry, rz] (radians) inside raw rightHand bone space */
  rot: [number, number, number];
  /** Finger curl strength tailored to each rig (Mixamo vs VRoid Studio) */
  fingerCurl: number;
  /** Whether to mirror/attach to leftHand instead of rightHand (e.g. bows) */
  hand?: 'right' | 'left';
  /** Notes for maintainability */
  rigNote: string;
}

/**
 * Per-model baseline socket profiles derived from inspecting each CC0 VRM file's
 * actual wrist->knuckle bone vectors (hips.y, rHand, rMiddleProx, rIndexProx, rLittleProx).
 *
 * All 8 VRM models are VRM 0.x (raw rightHand extends along local +X toward fingertips,
 * and VRMUtils.rotateVRM0 rotates vrm.scene 180° around Y so world forward is +Z).
 */
export const VRM_MODEL_SOCKETS: Record<string, Partial<WeaponSocketConfig>> = {
  // UniVRM-0.58.0 Mixamo rig — long palm (13.2 cm), straight X axis
  vrm_orion: {
    palmFactor: 0.78,
    offset: [0.0, -0.014, 0.008],
    rot: [-Math.PI * 0.42, 0.08, 0.06],
    fingerCurl: 1.15,
    rigNote: 'Mixamo Orion (hips 0.99m, palm 13.2cm)',
  },
  // VRoidStudio-0.8.1 tall male rig — palm 7.3 cm, tilted +0.0092 Y / -0.0057 Z
  vrm_sakurada: {
    palmFactor: 0.85,
    offset: [0.008, -0.006, -0.004],
    rot: [-Math.PI * 0.44, 0.06, 0.04],
    fingerCurl: 1.05,
    rigNote: 'VRoid Sakurada tall (hips 1.15m, palm 7.3cm)',
  },
  // VRoidStudio-0.8.1 petite female rig — short palm (5.4 cm), shorter height (hips 0.78m)
  vrm_vivi: {
    palmFactor: 0.82,
    offset: [0.004, -0.005, -0.002],
    rot: [0.08, -Math.PI * 0.5, 0.0],
    fingerCurl: 1.0,
    rigNote: 'VRoid Vivi petite (hips 0.78m, palm 5.4cm)',
  },
  // VRoidStudio-0.8.1 standard female rig (palm 6.6 cm)
  vrm_darkness: {
    palmFactor: 0.84,
    offset: [0.006, -0.006, -0.003],
    rot: [-Math.PI * 0.42, 0.1, 0.05],
    fingerCurl: 1.05,
    rigNote: 'VRoid Darkness (hips 0.94m, palm 6.6cm)',
  },
  vrm_victoria: {
    palmFactor: 0.84,
    offset: [0.006, -0.006, -0.003],
    rot: [-Math.PI * 0.42, 0.08, 0.04],
    fingerCurl: 1.02,
    rigNote: 'VRoid Victoria (hips 1.01m, palm 6.6cm)',
  },
  vrm_shino: {
    palmFactor: 0.84,
    offset: [0.006, -0.006, -0.003],
    rot: [-Math.PI * 0.42, 0.08, 0.04],
    fingerCurl: 1.02,
    rigNote: 'VRoid Shino (hips 0.94m, palm 6.6cm)',
  },
  vrm_shibu: {
    palmFactor: 0.84,
    offset: [0.006, -0.006, -0.003],
    rot: [-Math.PI * 0.42, 0.08, 0.04],
    fingerCurl: 1.05,
    rigNote: 'VRoid Shibu (hips 0.91m, palm 6.6cm)',
  },
  vrm_vita: {
    palmFactor: 0.84,
    offset: [0.006, -0.006, -0.003],
    rot: [-Math.PI * 0.42, 0.08, 0.04],
    fingerCurl: 1.02,
    rigNote: 'VRoid Vita (hips 0.98m, palm 6.6cm)',
  },
};

/**
 * Dynamic per-hero weapon socket table combining each character's VRM skeleton
 * proportions with their specific weapon model (length, grip point, angle).
 */
export const HERO_WEAPON_SOCKETS: Record<string, WeaponSocketConfig> = {
  // Aether — Orion (Mixamo) + Golden 1H Sword
  aether: {
    targetLength: 1.12,
    gripRatio: 0.18,
    palmFactor: 0.78,
    offset: [0.0, -0.016, 0.008],
    rot: [-Math.PI * 0.44, 0.08, 0.05],
    fingerCurl: 1.15,
    hand: 'right',
    rigNote: 'Aether (vrm_orion + sword_gold)',
  },
  // Kael — Sakurada (tall VRoid) + Claymore Greatsword
  kael: {
    targetLength: 1.42,
    gripRatio: 0.15,
    palmFactor: 0.85,
    offset: [0.01, -0.006, -0.004],
    rot: [-Math.PI * 0.46, 0.06, 0.04],
    fingerCurl: 1.08,
    hand: 'right',
    rigNote: 'Kael (vrm_sakurada + claymore)',
  },
  // Lyra — Vivi (petite VRoid) + Golden Bow
  lyra: {
    targetLength: 1.16,
    gripRatio: 0.5,
    palmFactor: 0.82,
    offset: [0.004, -0.004, -0.004],
    rot: [0.0, Math.PI * 0.5, -Math.PI * 0.06],
    fingerCurl: 0.98,
    hand: 'right',
    rigNote: 'Lyra (vrm_vivi + bow_gold)',
  },
  // Nyx — Darkness (VRoid) + Lunar Blade (slightly shorter, forward-angled assassin grip)
  nyx: {
    targetLength: 1.06,
    gripRatio: 0.18,
    palmFactor: 0.84,
    offset: [0.008, -0.006, -0.002],
    rot: [-Math.PI * 0.4, 0.14, 0.06],
    fingerCurl: 1.08,
    hand: 'right',
    rigNote: 'Nyx (vrm_darkness + sword_gold)',
  },
  // Ignis — Sakurada (tall VRoid) + Double Battle Axe
  ignis: {
    targetLength: 1.24,
    gripRatio: 0.3,
    palmFactor: 0.86,
    offset: [0.012, -0.008, -0.004],
    rot: [-Math.PI * 0.44, 0.04, 0.04],
    fingerCurl: 1.12,
    hand: 'right',
    rigNote: 'Ignis (vrm_sakurada + axe_double)',
  },
  // Valkyr — Darkness (VRoid) + Spectral Claymore
  valkyr: {
    targetLength: 1.36,
    gripRatio: 0.16,
    palmFactor: 0.84,
    offset: [0.008, -0.006, -0.003],
    rot: [-Math.PI * 0.46, 0.08, 0.05],
    fingerCurl: 1.08,
    hand: 'right',
    rigNote: 'Valkyr (vrm_darkness + claymore)',
  },
};

export function resolveWeaponSocket(heroId: string, vrmUrl?: string): WeaponSocketConfig {
  const heroCfg = HERO_WEAPON_SOCKETS[heroId];
  if (heroCfg) return heroCfg;

  const modelKey = vrmUrl?.match(/vrm_[a-z]+/i)?.[0]?.toLowerCase() ?? '';
  const base = VRM_MODEL_SOCKETS[modelKey] ?? {};
  return {
    targetLength: 1.15,
    gripRatio: 0.18,
    palmFactor: base.palmFactor ?? 0.82,
    offset: base.offset ?? [0.006, -0.006, -0.003],
    rot: base.rot ?? [-Math.PI * 0.44, 0.08, 0.04],
    fingerCurl: base.fingerCurl ?? 1.05,
    hand: 'right',
    rigNote: base.rigNote ?? 'Dynamic fallback',
  };
}
