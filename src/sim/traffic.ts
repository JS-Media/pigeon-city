import type { Target, TargetKind, Vec3, World } from './types';
import { SIZES } from './world';

export interface Mover {
  id: number;
  kind: TargetKind;
  loop: [number, number][]; // points (x, z), boucle fermée
  speed: number;
  offset: number; // distance de départ sur la boucle
}

/** Arrêt après un impact ; `from` est l'horaire où l'acteur s'est figé. */
export interface Reaction { from: number; since: number; until: number }

export interface Pose { pos: Vec3; yaw: number; stunned: boolean }

/** Horaire suivi par l'acteur : figé à l'arrêt, puis à double allure jusqu'au rattrapage. */
const clockAt = (r: Reaction | undefined, time: number) =>
  !r ? time : time < r.until ? r.from : Math.min(time, r.from + 2 * (time - r.until));

export function stun(r: Reaction | undefined, time: number, duration: number): Reaction {
  if (r && time < r.until) return r;
  return { from: clockAt(r, time), since: time, until: time + duration };
}

const cache = new WeakMap<Mover['loop'], number[]>();
function lengths(loop: Mover['loop']): number[] {
  let result = cache.get(loop);
  if (!result) {
    result = loop.map(([x, z], i) => {
      const [nx, nz] = loop[(i + 1) % loop.length];
      return Math.hypot(nx - x, nz - z);
    });
    cache.set(loop, result);
  }
  return result;
}

/** Position à l'heure `time` : la même pour tous ceux qui ont la même heure de partie. */
export function moverPose(m: Mover, r: Reaction | undefined, time: number): Pose {
  const stunned = !!r && time < r.until;
  const clock = clockAt(r, time);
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
  // Personne ne traverse la chaussée et aucune boucle de voitures n'en croise une autre.
  // Piétons : les quatre pelouses du parc, puis le trottoir de chaque immeuble.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) add('personne', rect(sx * 6, sz * 6, sx * 34, sz * 34), 1.4, 4, sx * 3 + sz * 7);
  }
  const centers = [-60, -20, 20, 60];
  centers.forEach((x, i) => centers.forEach((z, j) => {
    if (Math.abs(x) === 20 && Math.abs(z) === 20) return;
    add('personne', rect(x - 14, z - 14, x + 14, z + 14), 1.7, 1, i * 23 + j * 11);
  }));
  for (const [sx, sz] of [[-1, 1], [1, -1], [-1, -1]]) add('chien', rect(sx * 16, sz * 16, sx * 20, sz * 20), 3, 1);
  // Voitures, à droite : les deux voies de l'anneau, les rues du centre en un seul circuit…
  add('voiture', [[-42, 42], [42, 42], [42, -42], [-42, -42]], 9, 6);
  add('voiture', [[-38, -38], [38, -38], [38, 38], [-38, 38]], 8, 4, 30);
  add('voiture', [
    [-2, 2], [-2, 35], [2, 35], [2, 2], [35, 2], [35, -2],
    [2, -2], [2, -35], [-2, -35], [-2, -2], [-35, -2], [-35, 2],
  ], 7, 5);
  // … et les quatre avenues qui partent vers l'extérieur.
  add('voiture', [[-2, 46], [-2, 110], [2, 110], [2, 46]], 10, 2);
  add('voiture', [[2, -46], [2, -110], [-2, -110], [-2, -46]], 10, 2);
  add('voiture', [[46, 2], [110, 2], [110, -2], [46, -2]], 10, 2);
  add('voiture', [[-46, -2], [-110, -2], [-110, 2], [-46, 2]], 10, 2);
  return movers;
}

const boundsCache = new WeakMap<Mover['loop'], [number, number, number, number]>();
/** Rectangle parcouru : [x min, z min, x max, z max]. */
export function loopBounds(loop: Mover['loop']): [number, number, number, number] {
  let b = boundsCache.get(loop);
  if (!b) {
    const xs = loop.map((p) => p[0]), zs = loop.map((p) => p[1]);
    b = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
    boundsCache.set(loop, b);
  }
  return b;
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
