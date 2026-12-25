import { describe, expect, it } from 'vitest';
import { collide, createTestWorld, groundHeight } from '../src/sim/world';
import type { Pigeon, World } from '../src/sim/types';

const one: World = {
  buildings: [{ x: 0, z: -20, w: 10, d: 10, h: 15 }],
  targets: [], fountains: [], crumbs: [],
};
const at = (x: number, y: number, z: number): Pigeon => ({ pos: { x, y, z }, yaw: 0, speed: 10 });
const inside = (b: World['buildings'][number], x: number, z: number) =>
  Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2;

describe('groundHeight', () => {
  it('donne le toit ou le sol', () => {
    expect(groundHeight(one, 0, -20)).toBe(15);
    expect(groundHeight(one, 50, 0)).toBe(0);
  });
});

describe('collide', () => {
  it('le mur bloque', () => {
    const r = collide(one, { x: 0, y: 5, z: -13 }, at(0, 5, -16));
    expect(inside(one.buildings[0], r.pos.x, r.pos.z)).toBe(false);
  });
  it('le piqué se pose sur le toit', () => {
    expect(collide(one, { x: 0, y: 17, z: -20 }, at(0, 14, -20)).pos.y).toBe(15.5);
  });
  it('le survol reste libre', () => {
    const next = at(0, 30, -20);
    expect(collide(one, { x: 0, y: 30, z: -14 }, next)).toEqual(next);
  });
});

describe('collide contre un mur', () => {
  // Mur sud de l'immeuble en z = -15.
  it('glisse le long du mur au lieu de se figer', () => {
    const r = collide(one, { x: 0, y: 5, z: -13.9 }, at(0.5, 5, -14.05));
    expect(r.pos.x).toBe(0.5);
    expect(r.pos.z).toBe(-13.9);
  });
  it('garde le corps hors du mur', () => {
    const r = collide(one, { x: 0, y: 5, z: -13.9 }, at(0, 5, -14.2));
    expect(r.pos.z).toBeGreaterThanOrEqual(-14);
  });
  it('s’arrête dans un coin', () => {
    const r = collide(one, { x: 6.1, y: 5, z: -13.9 }, at(5.9, 5, -14.1));
    expect(Math.abs(r.pos.x) > 6 || r.pos.z > -14).toBe(true);
  });
});

describe('createTestWorld', () => {
  const w = createTestWorld();
  const count = (k: string) => [...w.targets, ...w.movers!].filter((t) => t.kind === k).length;
  it('respecte les quantités', () => {
    expect(w.buildings.length).toBeGreaterThanOrEqual(12);
    for (const b of w.buildings) {
      expect(b.h).toBeGreaterThanOrEqual(8);
      expect(b.h).toBeLessThanOrEqual(35);
    }
    expect(count('personne')).toBeGreaterThanOrEqual(10);
    expect(count('voiture')).toBeGreaterThanOrEqual(6);
    expect(count('arbre')).toBeGreaterThanOrEqual(12);
    expect(count('monument')).toBeGreaterThanOrEqual(1);
    expect(w.fountains.length).toBeGreaterThanOrEqual(2);
    expect(w.crumbs.length).toBeGreaterThanOrEqual(8);
  });
  it('a des ids uniques et rien dans un immeuble', () => {
    expect(new Set(w.targets.map((t) => t.id)).size).toBe(w.targets.length);
    const points = [...w.targets.map((t) => t.pos), ...w.fountains, ...w.crumbs, { x: 0, z: 0 }];
    for (const p of points) {
      expect(w.buildings.some((b) => inside(b, p.x, p.z))).toBe(false);
    }
  });
});
