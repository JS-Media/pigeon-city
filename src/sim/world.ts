import { addDistricts } from './districts';
import { createMovers } from './traffic';
import type { Box, Pigeon, Target, TargetKind, Vec3, World } from './types';

export const SIZES: Record<TargetKind, Pick<Target, 'radius' | 'height' | 'parts'>> = {
  personne: { radius: 0.5, height: 1.8 },
  chien: { radius: 0.45, height: 0.75 },
  voiture: {
    radius: 1.3, height: 1.5,
    parts: [{ radius: 1.3, from: 0, to: 0.95 }, { radius: 0.75, from: 0.95, to: 1.5 }],
  },
  arbre: {
    radius: 1.9, height: 6,
    parts: [
      { radius: 0.3, from: 0, to: 2 }, { radius: 1.2, from: 2, to: 2.8 },
      { radius: 1.9, from: 2.8, to: 5.2 }, { radius: 1.1, from: 5.2, to: 6 },
    ],
  },
  monument: {
    radius: 2.4, height: 14,
    parts: [{ radius: 2.4, from: 0, to: 3 }, { radius: 1.15, from: 3, to: 14 }],
  },
};

/** Rayon du corps du pigeon, pour qu'il ne s'enfonce pas dans les murs. */
const BODY = 1;

const ground = (x: number, z: number): Vec3 => ({ x, y: 0, z });

/** La ville, toujours la même : le centre ci-dessous, puis les quartiers autour (districts.ts). */
export function createTestWorld(): World {
  const buildings: Box[] = [];
  const centers = [-60, -20, 20, 60];
  centers.forEach((x, i) => {
    centers.forEach((z, j) => {
      // Les quatre îlots centraux forment le parc.
      if (Math.abs(x) === 20 && Math.abs(z) === 20) return;
      buildings.push({ x, z, w: 24, d: 24, h: 8 + ((i * 7 + j * 11) % 28) });
    });
  });

  const targets: Target[] = [];
  const add = (kind: TargetKind, x: number, z: number) =>
    targets.push({ id: targets.length, kind, pos: ground(x, z), ...SIZES[kind] });

  // Les flâneurs immobiles et les voitures garées ; le reste circule (traffic.ts).
  for (const [x, z] of [[-18, 8], [16, -10], [-9, -22], [20, 9]]) add('personne', x, z);
  for (const x of [-41.5, 41.5]) for (const z of [-55, 55]) add('voiture', x, z);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const [x, z] of [[12, 12], [28, 14], [14, 30]]) add('arbre', sx * x, sz * z);
    }
  }
  add('monument', 24, -24);

  const world: World = {
    buildings,
    targets,
    movers: createMovers(),
    lawns: [],
    fountains: [ground(-24, -24), ground(24, 24)],
    crumbs: [
      ground(-8, 8), ground(8, -8), ground(-20, 36), ground(36, -20),
      ground(0, -60), ground(0, 60), ground(-40, 0), ground(40, 0),
    ],
  };
  addDistricts(world);
  return world;
}

const covers = (b: Box, x: number, z: number, margin: number) =>
  Math.abs(x - b.x) <= b.w / 2 + margin && Math.abs(z - b.z) <= b.d / 2 + margin;

export function groundHeight(w: World, x: number, z: number): number {
  return w.buildings.find((b) => covers(b, x, z, 0))?.h ?? 0;
}

/**
 * Empêche le pigeon d'entrer dans un immeuble : il se pose sur le toit,
 * ou glisse le long du mur.
 */
export function collide(w: World, prev: Vec3, next: Pigeon): Pigeon {
  const { x, y, z } = next.pos;
  const at = (px: number, pz: number) =>
    w.buildings.find((b) => covers(b, px, pz, BODY) && y < b.h + 0.5);
  const b = at(x, z);
  if (!b) return next;
  if (prev.y >= b.h) return { ...next, pos: { x, y: b.h + 0.5, z } };
  // Glisser sur l'axe encore libre, sinon rester sur place.
  const [px, pz] = !at(x, prev.z) ? [x, prev.z] : !at(prev.x, z) ? [prev.x, z] : [prev.x, prev.z];
  return { ...next, pos: { x: px, y, z: pz } };
}
