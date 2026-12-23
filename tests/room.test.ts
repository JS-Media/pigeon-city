import { describe, expect, it } from 'vitest';
import { Room, ROUND, parsePigeon } from '../server/room';
import { predictImpact } from '../src/sim/ballistics';
import { createGame, skipWeather, stepGame } from '../src/sim/game';
import { applyServer } from '../src/net/apply';
import type { Pigeon, World } from '../src/sim/types';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const above = (y = 20): Pigeon => ({ pos: { x: 0, y, z: 0 }, yaw: 0, speed: 4 });
const run = (r: Room, seconds: number) => {
  const out = [];
  for (let i = 0; i < seconds * 20; i++) out.push(...r.tick(0.05));
  return out;
};
/** Une partie lancée avec un arbre sous le tir. */
function playing() {
  const spot = predictImpact(above(), { x: 0, y: 0, z: 0 }, empty);
  const r = new Room({ ...empty, targets: [{ id: 3, kind: 'arbre', pos: spot, radius: 2, height: 1 }] });
  const a = r.join('Ana')!, b = r.join('Bob')!;
  r.start(a);
  r.move(a, above()); r.move(b, above());
  return { r, a, b };
}

describe('Room', () => {
  it('accepte 8 joueurs, pas un de plus', () => {
    const r = new Room(empty);
    for (let i = 0; i < 8; i++) expect(r.join(`p${i}`)).not.toBeNull();
    expect(r.join('neuvième')).toBeNull();
  });
  it('nettoie le pseudo', () => {
    const r = new Room(empty);
    const id = r.join('  <b>Un pseudo beaucoup trop long</b> \u0007 ')!;
    const name = r.roster().find((p) => p.id === id)!.name;
    expect(name.length).toBeLessThanOrEqual(16);
    expect(name).not.toMatch(/[<>\u0007]/);
    const blank = r.join('   ')!;
    expect(r.roster().find((p) => p.id === blank)!.name).toBe('Pigeon');
  });
  it('seul l’hôte lance ; l’hôte suivant reprend s’il part', () => {
    const r = new Room(empty);
    const a = r.join('a')!, b = r.join('b')!;
    expect(r.start(b)).toBe(false);
    r.leave(a);
    expect(r.start(b)).toBe(true);
    expect(r.phase).toBe('playing');
    expect(r.time).toBe(0);
  });
  it('donne les points au tireur et le dit à tous', () => {
    const { r, a, b } = playing();
    expect(r.drop(a, above())).toBe(true);
    const splat = run(r, 3).find((m) => m.t === 'splat')!;
    expect(splat).toMatchObject({ t: 'splat', by: a, event: { kind: 'arbre', points: 10 } });
    expect(r.roster().map((p) => [p.id, p.score])).toEqual([[a, 10], [b, 0]]);
  });
  it('limite la cadence et refuse un tir loin du pigeon', () => {
    const { r, a } = playing();
    expect(r.drop(a, above())).toBe(true);
    expect(r.drop(a, above())).toBe(false);
    run(r, 1);
    expect(r.drop(a, { ...above(), pos: { x: 100, y: 20, z: 100 } })).toBe(false);
  });
  it('termine après 5 minutes avec le classement', () => {
    const { r, a } = playing();
    r.drop(a, above());
    const end = run(r, ROUND + 1).filter((m) => m.t === 'end');
    expect(end).toHaveLength(1);
    expect(end[0]).toMatchObject({ ranking: [{ name: 'Ana', score: 10 }, { name: 'Bob', score: 0 }] });
    expect(r.phase).toBe('ended');
    expect(r.drop(a, above())).toBe(false);
    r.start(a);
    expect(r.roster().every((p) => p.score === 0)).toBe(true);
  });
  it('refuse des positions invalides', () => {
    expect(parsePigeon(above())).toEqual(above());
    for (const bad of [null, {}, { pos: { x: NaN, y: 1, z: 1 }, yaw: 0, speed: 5 }, { pos: { x: 1e9, y: 1, z: 1 }, yaw: 0, speed: 5 }, { ...above(), yaw: '1' }]) {
      expect(parsePigeon(bad)).toBeNull();
    }
  });
});

describe('côté joueur en salon', () => {
  const idle = { turn: 0, throttle: 0, climb: 0, drop: false };
  const online = () => ({ ...createGame(empty), online: true });
  it('ne compte rien tout seul : le serveur décide', () => {
    let s = stepGame(online(), { ...idle, drop: true }, 1 / 60);
    expect(s.drops).toHaveLength(1);
    for (let i = 0; i < 300; i++) s = stepGame(s, idle, 1 / 60);
    expect(s.drops).toHaveLength(0);
    expect(s.splats).toHaveLength(0);
    expect(skipWeather(s)).toBe(s);
  });
  it('applique ses points, les taches de tous et l’heure du serveur', () => {
    const splat = { point: { x: 0, y: 0, z: 0 }, targetId: 3 };
    const event = { kind: 'arbre' as const, points: 10, combo: 1, at: 2 };
    let s = applyServer(online(), { t: 'state', time: 12, players: [
      { id: 1, pos: { x: 1, y: 2, z: 3 }, yaw: 0 }, { id: 2, pos: { x: 4, y: 5, z: 6 }, yaw: 0 },
    ] }, 1);
    expect(s.time).toBe(12);
    expect(s.others!.map((o) => o.id)).toEqual([2]);
    s = applyServer(s, { t: 'splat', by: 2, splat, event }, 1);
    expect([s.splats.length, s.score]).toEqual([1, 0]);
    s = applyServer(s, { t: 'splat', by: 1, splat, event, total: 10, combo: { count: 1, until: 8 } }, 1);
    expect([s.splats.length, s.score, s.hits, s.events.length]).toEqual([2, 10, 1, 1]);
  });
});
