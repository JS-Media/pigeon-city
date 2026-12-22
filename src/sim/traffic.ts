import type { Target, TargetKind, Vec3, World } from './types';
import { SIZES } from './world';

export interface Mover {
  id: number;
  kind: TargetKind;
  loop: [number, number][]; // points (x, z), boucle fermée
  speed: number;
  offset: number; // distance de départ sur la boucle
}

/** Arrêt après un impact ; `delay` cumule les arrêts précédents. */
export interface Reaction { delay: number; since: number; until: number }

export interface Pose { pos: Vec3; yaw: number; stunned: boolean }

export function stun(r: Reaction | undefined, time: number, duration: number): Reaction {
  if (r && time < r.until) return r;
  const delay = r ? r.delay + (r.until - r.since) : 0;
  return { delay, since: time, until: time + duration };
}

const lengths = (loop: Mover['loop']) =>
  loop.map(([x, z], i) => {
    const [nx, nz] = loop[(i + 1) % loop.length];
    return Math.hypot(nx - x, nz - z);
  });

/** Position à l'heure `time` : la même pour tous ceux qui ont la même heure de partie. */
export function moverPose(m: Mover, r: Reaction | undefined, time: number): Pose {
  const stunned = !!r && time < r.until;
  const clock = !r ? time : stunned ? r.since - r.delay : time - r.delay - (r.until - r.since);
  const segments = lengths(m.loop);
  const total = segments.reduce((a, b) => a + b, 0);
  let d = (((m.offset + m.speed * clock) % total) + total) % total;
  let i = 0;
  while (d > segments[i] && i < segments.length - 1) d -= segments[i++];
  const [ax, az] = m.loop[i];
  const [bx, bz] = m.loop[(i + 1) % m.loop.length];
  const t = d / segments[i];
  return {
    pos: { x: ax + (bx - ax) * t, y: 0, z: az + (bz - az) * t },
    yaw: Math.atan2(ax - bx, az - bz),
    stunned,
  };
}

const rect = (x0: number, z0: number, x1: number, z1: number): Mover['loop'] =>
  [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

export function createMovers(): Mover[] {
  const movers: Mover[] = [];
  const add = (kind: TargetKind, loop: Mover['loop'], speed: number, count: number, shift = 0) => {
    const total = lengths(loop).reduce((a, b) => a + b, 0);
    for (let i = 0; i < count; i++) {
      movers.push({ id: 1000 + movers.length, kind, loop, speed, offset: shift + (i * total) / count });
    }
  };
  // Piétons : les quatre pelouses du parc, puis le trottoir qui entoure le centre.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const loop = rect(sx * 6, sz * 6, sx * 34, sz * 34);
      add('personne', loop, 1.4, 4, sx * 3 + sz * 7);
    }
  }
  add('personne', rect(-46, -46, 46, 46), 1.7, 10);
  add('chien', rect(-10, -10, 10, 10), 3.5, 2);
  add('chien', rect(7, 7, 33, 33), 3, 1, 20);
  // Voitures : deux voies sur l'anneau, et la croix centrale.
  add('voiture', rect(-42, -42, 42, 42), 9, 6);
  add('voiture', rect(38, -38, -38, 38), 8, 4, 30);
  add('voiture', rect(-2, -100, 2, 100), 10, 4, 12);
  add('voiture', rect(100, -2, -100, 2), 10, 4, 60);
  return movers;
}

/** Les acteurs vus comme des cibles, à l'heure donnée. */
export function moverTargets(w: World, reactions: Record<number, Reaction>, time: number): Target[] {
  return (w.movers ?? []).map((m) => ({
    id: m.id, kind: m.kind, pos: moverPose(m, reactions[m.id], time).pos, ...SIZES[m.kind],
  }));
}

/** Le monde avec les acteurs à leur place du moment, pour les tirs et la visée. */
export function liveWorld(w: World, reactions: Record<number, Reaction>, time: number): World {
  return { ...w, targets: [...w.targets, ...moverTargets(w, reactions, time)] };
}
