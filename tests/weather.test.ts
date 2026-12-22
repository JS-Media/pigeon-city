import { describe, expect, it } from 'vitest';
import { predictImpact } from '../src/sim/ballistics';
import { createGame, skipWeather, stepGame, type GameState } from '../src/sim/game';
import type { Controls, World } from '../src/sim/types';
import { PERIOD, RIVER, WEATHERS, amount, weatherAt } from '../src/sim/weather';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const idle: Controls = { turn: 0, throttle: 0, climb: 0, drop: false };
const force = (t: number) => Math.hypot(weatherAt(t).wind.x, weatherAt(t).wind.z);

describe('weatherAt', () => {
  it('enchaîne les cinq météos puis recommence', () => {
    const kinds = [0, 1, 2, 3, 4, 5].map((i) => weatherAt(i * PERIOD + 10).kind);
    expect(kinds).toEqual([...WEATHERS, WEATHERS[0]]);
  });
  it('commence par un soleil sans vent', () => {
    expect(weatherAt(0).kind).toBe('soleil');
    expect(force(10)).toBe(0);
    expect(force(PERIOD + 10)).toBeCloseTo(3.5);
  });
  it('change le vent en douceur', () => {
    for (let t = 1; t < 6 * PERIOD; t += 0.1) {
      const a = weatherAt(t).wind, b = weatherAt(t + 0.1).wind;
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.3);
    }
  });
  it('fait monter puis redescendre la neige', () => {
    const snow = WEATHERS.indexOf('neige') * PERIOD;
    expect(amount(weatherAt(snow), 'neige')).toBe(0);
    expect(amount(weatherAt(snow + 10), 'neige')).toBe(1);
    expect(amount(weatherAt(snow + PERIOD + 2), 'neige')).toBeCloseTo(0.5);
  });
});

describe('météo en jeu', () => {
  it('le vent de la partie dévie le tir', () => {
    let s = createGame(empty);
    s = stepGame(skipWeather(s), idle, 1 / 60);
    for (let i = 0; i < 300; i++) s = stepGame(s, idle, 1 / 60);
    expect(Math.hypot(s.wind.x, s.wind.z)).toBeCloseTo(3.5);
    const calm = predictImpact(s.pigeon, { x: 0, y: 0, z: 0 }, empty);
    const windy = predictImpact(s.pigeon, s.wind, empty);
    expect(Math.hypot(windy.x - calm.x, windy.z - calm.z)).toBeGreaterThan(3);
  });
  it('passe à la météo suivante sur demande', () => {
    let s: GameState = createGame(empty);
    for (const kind of ['vent', 'pluie', 'feuilles']) {
      s = stepGame(skipWeather(s), idle, 1 / 60);
      expect(weatherAt(s.time + s.skip).kind).toBe(kind);
    }
  });
  it('on boit à la rivière en volant bas', () => {
    const at = (y: number) => {
      let s: GameState = { ...createGame(empty), ammo: 0 };
      s = { ...s, pigeon: { ...s.pigeon, pos: { x: 20, y, z: RIVER.z } } };
      return stepGame(s, idle, 0.1).ammo;
    };
    expect(at(2)).toBeGreaterThan(0);
    expect(at(20)).toBe(0);
  });
});

describe('corrections après relecture', () => {
  it('le viseur suit le vent pendant qu’il change', () => {
    let s: GameState = { ...createGame(empty), skip: PERIOD - 1 / 60 };
    s = { ...s, pigeon: { ...s.pigeon, pos: { x: 0, y: 60, z: 0 } } };
    const after = stepGame(s, idle, 1 / 60);
    const aim = predictImpact(after.pigeon, (t) => weatherAt(after.time + after.skip + t).wind, empty);
    let out = stepGame(s, { ...idle, drop: true }, 1 / 60);
    for (let i = 0; i < 300; i++) out = stepGame(out, idle, 1 / 60);
    expect(Math.hypot(aim.x - out.splats[0].point.x, aim.z - out.splats[0].point.z)).toBeLessThan(0.3);
  });
  it('reste valide juste avant le début de la partie', () => {
    expect(weatherAt(-1 / 60).kind).toBe('soleil');
    expect(Number.isFinite(weatherAt(-1 / 60).wind.x)).toBe(true);
  });
});
