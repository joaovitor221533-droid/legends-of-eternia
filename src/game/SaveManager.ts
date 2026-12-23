import type { GameSettings, SaveData } from '../types/game';

const SAVE_KEY = 'legends_of_eternia_save_v1';
const SETTINGS_KEY = 'legends_of_eternia_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'medium',
  soundEnabled: true,
  musicEnabled: true,
  volume: 0.65,
  mobileControls: 'auto',
  cameraSensitivity: 1.0,
  dayNightSpeed: 1.0,
};

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (!data || data.version !== 1 || !data.heroId || !data.regionId) return null;
    return data;
  } catch {
    return null;
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...data, savedAt: new Date().toISOString() }));
  } catch {
    // Ignore storage quota errors gracefully (e.g. Safari private mode)
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function persistSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // Ignore
  }
}
