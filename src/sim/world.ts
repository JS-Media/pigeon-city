import type { Box, Pigeon, Target, TargetKind, Vec3, World } from './types';

const SIZES: Record<TargetKind, { radius: number; height: number }> = {
  personne: { radius: 0.5, height: 1.8 },
  voiture: { radius: 1.6, height: 1.5 },
  arbre: { radius: 2, height: 6 },
  monument: { radius: 3, height: 14 },
};

const ground = (x: number, z: number): Vec3 => ({ x, y: 0, z });

/** Quartier d'essai fixe. Les rues sont les axes x = 0, ±40 et z = 0, ±40. */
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

  for (let i = 0; i < 12; i++) add('personne', -33 + i * 6, i % 2 ? 5 : -5);
  [-30, -12, 14, 32].forEach((z) => add('voiture', 2.5, z));
  [-26, 24].forEach((x) => add('voiture', x, -42.5));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (const [x, z] of [[12, 12], [28, 14], [14, 30]]) add('arbre', sx * x, sz * z);
    }
  }
  add('monument', 24, -24);

  return {
    buildings,
    targets,
    fountains: [ground(-24, -24), ground(24, 24)],
    crumbs: [
      ground(-8, 8), ground(8, -8), ground(-20, 36), ground(36, -20),
      ground(0, -60), ground(0, 60), ground(-40, 0), ground(40, 0),
    ],
  };
}

function buildingAt(w: World, x: number, z: number): Box | undefined {
  return w.buildings.find((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);
}

export function groundHeight(w: World, x: number, z: number): number {
  return buildingAt(w, x, z)?.h ?? 0;
}

/** Empêche le pigeon d'entrer dans un immeuble : il se pose sur le toit ou reste devant le mur. */
export function collide(w: World, prev: Vec3, next: Pigeon): Pigeon {
  const b = buildingAt(w, next.pos.x, next.pos.z);
  if (!b || next.pos.y >= b.h + 0.5) return next;
  const pos = prev.y >= b.h
    ? { ...next.pos, y: b.h + 0.5 }
    : { x: prev.x, y: next.pos.y, z: prev.z };
  return { ...next, pos };
}
