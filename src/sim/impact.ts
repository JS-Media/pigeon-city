import type { Hit } from './ballistics';
import { COMBO, scoreHit, type Combo, type Scored } from './score';
import { moverPose, stun, type Reaction } from './traffic';
import type { Vec3, World } from './types';

const STUN = { personne: 3, voiture: 2, chien: 1.5 } as const;

/** `local` : position dans le repère de l'acteur touché, pour que la tache le suive. */
export type Splat = Hit & { local?: Vec3 };

export interface ScoreEvent { kind: Scored; points: number; combo: number; at: number }

/** Ce qu'un joueur a marqué. */
export interface Scorecard {
  score: number;
  hits: number;
  combo: Combo;
  dirty: Record<string, number>; // cible → heure à partir de laquelle elle rapporte à nouveau
  events: ScoreEvent[];
}

export const newScorecard = (): Scorecard =>
  ({ score: 0, hits: 0, combo: { count: 0, until: 0 }, dirty: {}, events: [] });

/**
 * Juge un impact : tache, points, et arrêt de l'acteur touché.
 * Modifie `reactions` ; rend une nouvelle fiche de score.
 */
export function resolveImpact(
  world: World, live: World, hit: Hit, time: number,
  card: Scorecard, reactions: Record<number, Reaction>,
): { card: Scorecard; splat: Splat; event: ScoreEvent | null } {
  const { point, targetId } = hit;
  const target = live.targets.find((t) => t.id === targetId);
  const building = target ? -1 : world.buildings.findIndex((b) =>
    Math.abs(point.x - b.x) <= b.w / 2 + 1 && Math.abs(point.z - b.z) <= b.d / 2 + 1 && point.y > 0.6);
  const mover = world.movers?.find((m) => m.id === targetId);
  const splat: Splat = { ...hit };
  let moving = false;
  if (mover) {
    const pose = moverPose(mover, reactions[mover.id], time);
    moving = !pose.stunned;
    const dx = point.x - pose.pos.x, dz = point.z - pose.pos.z;
    const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
    splat.local = { x: dx * cos - dz * sin, y: point.y, z: dx * sin + dz * cos };
    reactions[mover.id] = stun(reactions[mover.id], time, STUN[mover.kind as keyof typeof STUN]);
  }

  const kind: Scored | null = target ? target.kind : building >= 0 ? 'immeuble' : null;
  if (!kind) return { card: { ...card, combo: { count: 0, until: 0 } }, splat, event: null };

  const key = target ? `t${target.id}` : `b${building}`;
  let { score, hits, combo } = card;
  let dirty = card.dirty;
  let points = 0;
  if (time >= (dirty[key] ?? 0)) {
    ({ points, combo } = scoreHit(kind, moving, combo, time));
    score += points;
    hits += 1;
    dirty = { ...dirty, [key]: time + COMBO.repaint };
  }
  const event = { kind, points, combo: combo.count, at: time };
  return { card: { score, hits, combo, dirty, events: [...card.events, event].slice(-4) }, splat, event };
}
