import type { Part, Pigeon, Vec3, World } from './types';
import { groundHeight } from './world';

export const GRAVITY = 9.8;

export interface Dropping { pos: Vec3; vel: Vec3 }

export type Hit = { point: Vec3; targetId: number | null };

export function spawnDrop(p: Pigeon): Dropping {
  return {
    pos: { ...p.pos },
    vel: { x: -Math.sin(p.yaw) * p.speed, y: 0, z: -Math.cos(p.yaw) * p.speed },
  };
}

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/** Premier instant t de [0, 1] où le segment a→b entre dans un cylindre vertical, sinon null. */
function enterCylinder(
  a: Vec3, b: Vec3, center: Vec3, { radius, from, to }: Part,
): number | null {
  // Intervalle de t à l'intérieur du disque.
  const dx = b.x - a.x, dz = b.z - a.z;
  const ox = a.x - center.x, oz = a.z - center.z;
  const A = dx * dx + dz * dz;
  const C = ox * ox + oz * oz - radius * radius;
  let t0 = 0, t1 = 1;
  if (A === 0) {
    if (C > 0) return null;
  } else {
    const B = 2 * (ox * dx + oz * dz);
    const disc = B * B - 4 * A * C;
    if (disc < 0) return null;
    t0 = Math.max(t0, (-B - Math.sqrt(disc)) / (2 * A));
    t1 = Math.min(t1, (-B + Math.sqrt(disc)) / (2 * A));
  }
  // Intervalle de t entre le bas et le haut.
  const dy = b.y - a.y;
  const bottom = center.y + from, top = center.y + to;
  if (dy === 0) {
    if (a.y < bottom || a.y > top) return null;
  } else {
    const u = (top - a.y) / dy, v = (bottom - a.y) / dy;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : null;
}

const BASIN: Part = { radius: 1.6, from: 0, to: 0.57 };

export function stepDrop(
  d: Dropping, wind: Vec3, dt: number, w: World,
): { drop: Dropping; hit: Hit | null } {
  const vel = { x: d.vel.x + wind.x * dt, y: d.vel.y - GRAVITY * dt, z: d.vel.z + wind.z * dt };
  const pos = { x: d.pos.x + vel.x * dt, y: d.pos.y + vel.y * dt, z: d.pos.z + vel.z * dt };
  const drop = { pos, vel };

  let first: { t: number; id: number | null } | null = null;
  const test = (center: Vec3, part: Part, id: number | null) => {
    const t = enterCylinder(d.pos, pos, center, part);
    if (t !== null && (!first || t < first.t)) first = { t, id };
  };
  const low = Math.min(d.pos.y, pos.y);
  for (const c of w.targets) {
    if (low > c.pos.y + c.height) continue;
    for (const part of c.parts ?? [{ radius: c.radius, from: 0, to: c.height }]) test(c.pos, part, c.id);
  }
  for (const f of w.fountains) test(f, BASIN, null);
  // TypeScript ne suit pas les affectations faites dans `test`.
  const found = first as { t: number; id: number | null } | null;
  if (found) return { drop, hit: { point: lerp(d.pos, pos, found.t), targetId: found.id } };

  const h = groundHeight(w, pos.x, pos.z);
  if (pos.y > h) return { drop, hit: null };
  // Venue d'en haut : toit ou sol. Venue de côté sous le toit : mur.
  const point = d.pos.y >= h
    ? { ...lerp(d.pos, pos, (d.pos.y - h) / (d.pos.y - pos.y)), y: h }
    : { ...d.pos };
  return { drop, hit: { point, targetId: null } };
}

/** Les acteurs mobiles sont tous plus bas que cela. */
const ACTOR_CEILING = 3;

/**
 * Point de chute d'un tir lâché maintenant. `wind` peut varier avec le temps ; `later(t)` donne le monde t secondes
 * plus tard, pour viser les cibles là où elles seront.
 */
export function predictImpact(
  p: Pigeon, wind: Vec3 | ((t: number) => Vec3), w: World, later?: (t: number) => World,
): Vec3 {
  let d = spawnDrop(p);
  for (let k = 0; ; k++) {
    const now = later && d.pos.y < ACTOR_CEILING ? later(k / 60) : w;
    const r = stepDrop(d, typeof wind === 'function' ? wind(k / 60) : wind, 1 / 60, now);
    if (r.hit) return r.hit.point;
    d = r.drop;
  }
}
