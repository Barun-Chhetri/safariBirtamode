import type { SaveData } from '../types';

const SAVE_KEY = 'safariBirtamode_save_v1';

const DEFAULT_SAVE: SaveData = {
  driverName: 'Sagar',
  totalEarnings: 0,
  tripsCompleted: 0,
  ratingSum: 4.8 * 2,
  ratingCount: 2,
  discoveredLandmarks: [],
  timeOfDay: 'golden',
  muted: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, discoveredLandmarks: [] };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      driverName:
        typeof parsed.driverName === 'string' && parsed.driverName.trim()
          ? parsed.driverName.trim().slice(0, 24)
          : DEFAULT_SAVE.driverName,
      totalEarnings: Number.isFinite(parsed.totalEarnings) ? Number(parsed.totalEarnings) : 0,
      tripsCompleted: Number.isFinite(parsed.tripsCompleted) ? Number(parsed.tripsCompleted) : 0,
      ratingSum: Number.isFinite(parsed.ratingSum) ? Number(parsed.ratingSum) : DEFAULT_SAVE.ratingSum,
      ratingCount: Number.isFinite(parsed.ratingCount) ? Math.max(1, Number(parsed.ratingCount)) : DEFAULT_SAVE.ratingCount,
      discoveredLandmarks: Array.isArray(parsed.discoveredLandmarks)
        ? parsed.discoveredLandmarks.filter((x): x is string => typeof x === 'string')
        : [],
      timeOfDay:
        parsed.timeOfDay === 'morning' || parsed.timeOfDay === 'golden' || parsed.timeOfDay === 'dusk'
          ? parsed.timeOfDay
          : 'golden',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE, discoveredLandmarks: [] };
  }
}

export function saveGameData(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getAverageRating(data: SaveData): number {
  if (data.ratingCount <= 0) return 4.8;
  return Math.min(5, Math.max(1, data.ratingSum / data.ratingCount));
}
