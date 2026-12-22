import type { TargetKind } from './types';

export type Scored = TargetKind | 'immeuble';

/** Plus la cible est petite ou rare, plus elle rapporte. */
export const POINTS: Record<Scored, number> = {
  immeuble: 5, arbre: 10, monument: 20, voiture: 25, personne: 50, chien: 80,
};

export const COMBO = { window: 6, bonus: 0.5, max: 3, repaint: 10 } as const;

export interface Combo { count: number; until: number }

export const multiplier = (count: number) =>
  Math.min(COMBO.max, 1 + COMBO.bonus * Math.max(0, count - 1));

export function scoreHit(kind: Scored, moving: boolean, combo: Combo, time: number) {
  const count = time <= combo.until ? combo.count + 1 : 1;
  const points = Math.round(POINTS[kind] * (moving ? 2 : 1) * multiplier(count));
  return { points, combo: { count, until: time + COMBO.window } };
}
