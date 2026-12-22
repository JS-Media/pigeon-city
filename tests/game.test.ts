import { describe, expect, it } from 'vitest';
import { predictImpact } from '../src/sim/ballistics';
import { createGame, RULES, stepGame, type GameState } from '../src/sim/game';
import type { Controls, World } from '../src/sim/types';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const idle: Controls = { turn: 0, throttle: 0, climb: 0, drop: false };
const fire: Controls = { ...idle, drop: true };

/** Remet le pigeon à un endroit donné avant chaque pas. */
const hold = (s: GameState, y: number): GameState =>
  ({ ...s, pigeon: { ...s.pigeon, pos: { x: 0, y, z: 0 } } });

describe('stepGame', () => {
  it('tirer consomme 1', () => {
    const s = stepGame(createGame(empty), fire, 0.01);
    expect(s.ammo).toBe(9);
    expect(s.drops.length).toBe(1);
  });
  it('impose un délai entre deux tirs', () => {
    const s = stepGame(stepGame(createGame(empty), fire, 0.1), fire, 0.1);
    expect(s.drops.length).toBe(1);
    expect(s.ammo).toBe(9);
  });
  it('ne tire pas à vide', () => {
    expect(stepGame({ ...createGame(empty), ammo: 0 }, fire, 0.01).drops.length).toBe(0);
  });
  it('recharge aux miettes, plafonne, puis attend 20 s', () => {
    const w: World = { ...empty, crumbs: [{ x: 0, y: 0, z: 0 }] };
    let s = stepGame(hold({ ...createGame(w), ammo: 5 }, 0.5), idle, 0.01);
    expect(s.ammo).toBe(8);
    s = stepGame(hold(s, 0.5), idle, 0.01);
    expect(s.ammo).toBe(8);
    for (let i = 0; i < 201; i++) s = stepGame(hold(s, 30), idle, 0.1);
    s = stepGame(hold(s, 0.5), idle, 0.01);
    expect(s.ammo).toBe(RULES.maxAmmo);
  });
  it('recharge à la fontaine', () => {
    const w: World = { ...empty, fountains: [{ x: 0, y: 0, z: 0 }] };
    let s: GameState = { ...createGame(w), ammo: 0 };
    for (let i = 0; i < 120; i++) s = stepGame(hold(s, 0.5), idle, 1 / 60);
    expect(s.ammo).toBeCloseTo(4);
  });
  it('compte un impact sur une cible', () => {
    let s = createGame(empty);
    s = hold(s, 20);
    const after = stepGame(s, idle, 1 / 60).pigeon;
    const spot = predictImpact(after, s.wind, empty);
    s = { ...s, world: { ...empty, targets: [{ id: 3, kind: 'voiture', pos: spot, radius: 1.6, height: 1.5 }] } };
    s = stepGame(s, fire, 1 / 60);
    for (let i = 0; i < 300; i++) s = stepGame(s, idle, 1 / 60);
    expect(s.hits).toBe(1);
    expect(s.splats.map((x) => x.targetId)).toEqual([3]);
    expect(s.drops.length).toBe(0);
  });
  it('borne un grand dt', () => {
    const s0 = createGame(empty);
    const s1 = stepGame(s0, idle, 60);
    const d = Math.hypot(s1.pigeon.pos.x - s0.pigeon.pos.x, s1.pigeon.pos.z - s0.pigeon.pos.z);
    expect(d).toBeLessThanOrEqual(s0.pigeon.speed * RULES.maxDt + 1e-9);
  });
});
