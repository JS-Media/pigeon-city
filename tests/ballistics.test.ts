import { describe, expect, it } from 'vitest';
import { predictImpact, spawnDrop, stepDrop, type Dropping } from '../src/sim/ballistics';
import type { Pigeon, Vec3, World } from '../src/sim/types';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const calm: Vec3 = { x: 0, y: 0, z: 0 };
const still: Pigeon = { pos: { x: 3, y: 20, z: 4 }, yaw: 0, speed: 0 };

function fall(p: Pigeon, w: World, wind = calm) {
  let d: Dropping = spawnDrop(p);
  for (let i = 0; i < 2000; i++) {
    const r = stepDrop(d, wind, 1 / 60, w);
    if (r.hit) return r.hit;
    d = r.drop;
  }
  throw new Error('jamais tombée');
}

describe('chute', () => {
  it('tombe à la verticale à l’arrêt', () => {
    expect(fall(still, empty).point).toEqual({ x: 3, y: 0, z: 4 });
  });
  it('garde l’élan du pigeon', () => {
    expect(fall({ ...still, speed: 10 }, empty).point.z).toBeLessThan(4 - 15);
  });
  it('est déviée par le vent', () => {
    expect(fall(still, empty, { x: 3, y: 0, z: 0 }).point.x).toBeGreaterThan(3);
  });
  it('s’arrête sur le toit', () => {
    const w = { ...empty, buildings: [{ x: 3, z: 4, w: 10, d: 10, h: 15 }] };
    expect(fall(still, w).point.y).toBe(15);
  });
  it('s’arrête contre un mur', () => {
    const w = { ...empty, buildings: [{ x: 3, z: -16, w: 10, d: 10, h: 30 }] };
    const hit = fall({ ...still, speed: 10 }, w);
    expect(hit.point.y).toBeGreaterThan(0);
    expect(hit.point.z).toBeCloseTo(-11, 0);
  });
  it('touche une cible', () => {
    const w: World = { ...empty, targets: [{ id: 7, kind: 'voiture', pos: { x: 3, y: 0, z: 4 }, radius: 1.6, height: 1.5 }] };
    expect(fall(still, w).targetId).toBe(7);
  });
  it('ne traverse pas une petite cible rapide à atteindre', () => {
    const w: World = { ...empty, targets: [{ id: 1, kind: 'personne', pos: { x: 3, y: 0, z: 4 }, radius: 0.3, height: 1.7 }] };
    expect(fall({ ...still, pos: { x: 3, y: 80, z: 4 } }, w).targetId).toBe(1);
  });
  it('vise là où le tir arrive', () => {
    const p: Pigeon = { pos: { x: 0, y: 40, z: 0 }, yaw: 1, speed: 15 };
    const wind = { x: 1, y: 0, z: -2 };
    const real = fall(p, empty, wind).point;
    const seen = predictImpact(p, wind, empty);
    expect(Math.hypot(seen.x - real.x, seen.y - real.y, seen.z - real.z)).toBeLessThan(0.01);
  });
});
