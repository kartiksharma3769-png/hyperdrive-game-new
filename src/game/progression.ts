import type { GameMode, PlayerProfile } from '../types/game';

export function dailyRecord(
  p: PlayerProfile,
  mode: GameMode,
  seed: string,
  today: string,
  score: number,
) {
  const best = p.dailyBestDate === today ? p.dailyBestScore : 0;
  return {
    dailyBestDate: today,
    dailyBestScore: mode === 'DAILY' && seed === today ? Math.max(best, score) : best,
  };
}

export function intersectsTunnel(previous: number, current: number, depth: number) {
  const extent = depth / 2 + 1.85;
  return Math.min(previous, current) <= extent && Math.max(previous, current) >= -extent;
}

export function passBonus(chain: number, lastDistance: number, distance: number) {
  const next = distance - lastDistance <= 320 ? Math.min(chain + 1, 5) : 1;
  return { chain: next, points: next * 250 };
}
