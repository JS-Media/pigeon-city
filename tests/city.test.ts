import { describe, expect, it } from 'vitest';
import { predictImpact } from '../src/sim/ballistics';
import { createGame, stepGame, type GameState } from '../src/sim/game';
import { COMBO, POINTS, scoreHit } from '../src/sim/score';
import { createMovers, liveWorld, moverPose, moverTargets, stun, type Mover } from '../src/sim/traffic';
import type { Controls, World } from '../src/sim/types';
import { nearby } from '../src/sim/near';
import { createTestWorld } from '../src/sim/world';

const idle: Controls = { turn: 0, throttle: 0, climb: 0, drop: false };
const fire: Controls = { ...idle, drop: true };
const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const line: Mover = { id: 1000, kind: 'personne', loop: [[0, 0], [10, 0], [10, 10], [0, 10]], speed: 2, offset: 0 };

describe('circulation', () => {
  it('suit sa boucle et ne dépend que de l’heure', () => {
    expect(moverPose(line, undefined, 1).pos).toEqual({ x: 2, y: 0, z: 0 });
    expect(moverPose(line, undefined, 7).pos).toEqual({ x: 10, y: 0, z: 4 });
    expect(moverPose(line, undefined, 21).pos).toEqual(moverPose(line, undefined, 1).pos);
  });
  it('s’oriente dans le sens de la marche (avant = -sin, -cos)', () => {
    const { yaw } = moverPose(line, undefined, 1);
    expect(-Math.sin(yaw)).toBeCloseTo(1);
    expect(-Math.cos(yaw)).toBeCloseTo(0);
  });
  it('s’arrête quand on le touche puis repart du même endroit', () => {
    const r = stun(undefined, 1, 3);
    expect(moverPose(line, r, 2).pos.x).toBe(2);
    expect(moverPose(line, r, 2).stunned).toBe(true);
    // Puis il presse le pas jusqu'à rattraper son horaire.
    expect(moverPose(line, r, 5).pos.x).toBeCloseTo(6);
    expect(moverPose(line, r, 8).pos).toEqual(moverPose(line, undefined, 8).pos);
    expect(moverPose(line, r, 5).stunned).toBe(false);
    expect(stun(r, 2, 3)).toBe(r);
    expect(moverPose(line, stun(r, 5, 3), 7).pos.x).toBeCloseTo(6);
  });
  it('peuple la ville sans traverser les obstacles', () => {
    const movers = createMovers();
    const count = (k: string) => movers.filter((m) => m.kind === k).length;
    expect(count('personne')).toBeGreaterThanOrEqual(20);
    expect(count('voiture')).toBeGreaterThanOrEqual(12);
    expect(count('chien')).toBeGreaterThanOrEqual(3);
    const w = createTestWorld();
    const solid = new Set(w.targets.filter((t) => t.kind === 'arbre' || t.kind === 'monument'));
    const bad = new Set<number>();
    for (let t = 0; t < 400; t += 0.25) {
      for (const m of movers) {
        const { pos } = moverPose(m, undefined, t);
        const local = nearby(w, pos.x, pos.z, 3);
        const inBuilding = local.buildings.some((b) => Math.abs(pos.x - b.x) < b.w / 2 && Math.abs(pos.z - b.z) < b.d / 2);
        const inSolid = local.targets.filter((t) => solid.has(t)).some((s) => Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z) < 1.5);
        const inBasin = local.fountains.some((f) => Math.hypot(pos.x - f.x, pos.z - f.z) < 2);
        if (inBuilding || inSolid || inBasin) bad.add(m.id);
      }
    }
    expect([...bad]).toEqual([]);
  }, 60_000);
  it('les acteurs ne se traversent pas', () => {
    const w = createTestWorld();
    const wide = (k: string) => (k === 'voiture' ? 0.8 : 0.3);
    const fixed = w.targets.filter((t) => t.kind === 'personne' || t.kind === 'voiture');
    const bad = new Set<string>();
    for (let time = 0; time < 600; time += 0.2) {
      const all = [...moverTargets(w, {}, time), ...fixed];
      const cells = new Map<string, typeof all>();
      for (const a of all) {
        const cx = Math.floor(a.pos.x / 4), cz = Math.floor(a.pos.z / 4);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
          for (const b of cells.get(`${cx + dx},${cz + dz}`) ?? []) {
            if (Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < wide(a.kind) + wide(b.kind)) {
              bad.add(`${a.kind}${a.id}/${b.kind}${b.id}`);
            }
          }
        }
        const key = `${cx},${cz}`;
        cells.set(key, [...(cells.get(key) ?? []), a]);
      }
    }
    expect([...bad]).toEqual([]);
  }, 60_000);
  it('a des ids distincts des cibles fixes', () => {
    const w = createTestWorld();
    const ids = [...w.targets, ...moverTargets(w, {}, 0)].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('points', () => {
  const none = { count: 0, until: 0 };
  it('donne plus aux petits et aux mobiles', () => {
    expect(POINTS.chien).toBeGreaterThan(POINTS.personne);
    expect(POINTS.personne).toBeGreaterThan(POINTS.voiture);
    expect(scoreHit('personne', false, none, 0).points).toBe(50);
    expect(scoreHit('personne', true, none, 0).points).toBe(100);
  });
  it('enchaîne, plafonne et retombe après le délai', () => {
    let c = none as { count: number; until: number };
    const got: number[] = [];
    for (let i = 0; i < 7; i++) {
      const r = scoreHit('arbre', false, c, i);
      got.push(r.points);
      c = r.combo;
    }
    expect(got).toEqual([10, 15, 20, 25, 30, 30, 30]);
    expect(scoreHit('arbre', false, c, 6 + COMBO.window + 1).points).toBe(10);
  });
});

/** Tire sur le point visé et laisse tomber. */
function shootAt(world: (spot: { x: number; y: number; z: number }) => World, s: GameState = createGame(empty)) {
  const start = { ...s, pigeon: { ...s.pigeon, pos: { x: 0, y: 20, z: 0 }, yaw: 0 }, cooldown: 0 };
  const after = stepGame(start, idle, 1 / 60).pigeon;
  const spot = predictImpact(after, start.wind, empty);
  let out = stepGame({ ...start, world: world(spot) }, fire, 1 / 60);
  for (let i = 0; i < 180; i++) out = stepGame(out, idle, 1 / 60);
  return out;
}

describe('visée sur cible mobile', () => {
  it('annonce la cible qui sera là à l’arrivée', () => {
    let s = createGame(empty);
    s = { ...s, pigeon: { ...s.pigeon, pos: { x: 0, y: 15, z: 0 } } };
    const after = stepGame(s, idle, 1 / 60).pigeon;
    const spot = predictImpact(after, s.wind, empty);
    const fall = Math.sqrt((2 * 15) / 9.8);
    // Passe à l'endroit visé au moment où la goutte arrive, loin de là au moment du tir.
    const walker: Mover = { id: 1000, kind: 'personne', loop: [[spot.x - 20, spot.z], [spot.x + 20, spot.z]], speed: 5, offset: 20 - 5 * fall };
    const world = { ...empty, movers: [walker] };
    const aim = predictImpact(after, s.wind, world, (t) => liveWorld(world, {}, 1 / 60 + t));
    let out = stepGame({ ...s, world }, fire, 1 / 60);
    for (let i = 0; i < 180; i++) out = stepGame(out, idle, 1 / 60);
    expect(out.splats[0].targetId).toBe(1000);
    expect(aim).toEqual(out.splats[0].point);
  });
});

describe('partie', () => {
  const tree = (spot: { x: number; z: number }): World => ({
    ...empty, targets: [{ id: 3, kind: 'arbre', pos: { x: spot.x, y: 0, z: spot.z }, radius: 2, height: 1 }],
  });
  it('marque des points une fois, pas deux fois de suite sur la même cible', () => {
    const first = shootAt(tree);
    expect(first.score).toBe(POINTS.arbre);
    expect(first.events.at(-1)!.points).toBe(POINTS.arbre);
    expect(shootAt(tree, first).score).toBe(POINTS.arbre);
    expect(shootAt(tree, first).hits).toBe(1);
  });
  it('un tir dans le vide casse l’enchaînement', () => {
    const first = shootAt(tree);
    expect(shootAt(() => empty, first).combo.count).toBe(0);
  });
  it('compte un immeuble', () => {
    const s = shootAt((p) => ({ ...empty, buildings: [{ x: p.x, z: p.z, w: 12, d: 12, h: 2 }] }));
    expect(s.score).toBe(POINTS.immeuble);
    expect(s.hits).toBe(1);
  });
  it('arrête un passant touché et le compte comme mobile', () => {
    // Un passant presque immobile à l'endroit visé.
    const s = shootAt((p) => ({
      ...empty,
      movers: [{ id: 1000, kind: 'personne', loop: [[p.x, p.z], [p.x + 0.001, p.z]], speed: 0.0001, offset: 0 }],
    }));
    expect(s.score).toBe(POINTS.personne * 2);
    expect(s.reactions[1000]).toBeDefined();
    expect(s.splats[0].targetId).toBe(1000);
    expect(Math.hypot(s.splats[0].local!.x, s.splats[0].local!.z)).toBeLessThanOrEqual(0.51);
  });
});
