import type { Pigeon, Target, Vec3, World } from './types';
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

/** Premier instant t de [0, 1] où le segment a→b entre dans le cylindre de la cible, sinon null. */
function enterTarget(a: Vec3, b: Vec3, c: Target): number | null {
  // Intervalle de t à l'intérieur du disque.
  const dx = b.x - a.x, dz = b.z - a.z;
  const ox = a.x - c.pos.x, oz = a.z - c.pos.z;
  const A = dx * dx + dz * dz;
  const C = ox * ox + oz * oz - c.radius * c.radius;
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
  // Intervalle de t entre le pied et le sommet.
  const dy = b.y - a.y;
  const bottom = c.pos.y, top = c.pos.y + c.height;
  if (dy === 0) {
    if (a.y < bottom || a.y > top) return null;
  } else {
    const u = (top - a.y) / dy, v = (bottom - a.y) / dy;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1 ? t0 : null;
}

export function stepDrop(
  d: Dropping, wind: Vec3, dt: number, w: World,
): { drop: Dropping; hit: Hit | null } {
  const vel = { x: d.vel.x + wind.x * dt, y: d.vel.y - GRAVITY * dt, z: d.vel.z + wind.z * dt };
  const pos = { x: d.pos.x + vel.x * dt, y: d.pos.y + vel.y * dt, z: d.pos.z + vel.z * dt };
  const drop = { pos, vel };

  let first: { t: number; id: number } | null = null;
  for (const target of w.targets) {
    const t = enterTarget(d.pos, pos, target);
    if (t !== null && (!first || t < first.t)) first = { t, id: target.id };
  }
  if (first) return { drop, hit: { point: lerp(d.pos, pos, first.t), targetId: first.id } };

  const h = groundHeight(w, pos.x, pos.z);
  if (pos.y > h) return { drop, hit: null };
  // Venue d'en haut : toit ou sol. Venue de côté sous le toit : mur.
  const point = d.pos.y >= h
    ? { ...lerp(d.pos, pos, (d.pos.y - h) / (d.pos.y - pos.y)), y: h }
    : { ...d.pos };
  return { drop, hit: { point, targetId: null } };
}

export function predictImpact(p: Pigeon, wind: Vec3, w: World): Vec3 {
  let d = spawnDrop(p);
  for (;;) {
    const r = stepDrop(d, wind, 1 / 60, w);
    if (r.hit) return r.hit.point;
    d = r.drop;
  }
}
