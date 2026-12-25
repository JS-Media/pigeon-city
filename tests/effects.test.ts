import { describe, expect, it } from 'vitest';
import { detectEffects, freshEffects } from '../src/effects';
import { createGame } from '../src/sim/game';
import type { World } from '../src/sim/types';

const world: World = {
  buildings: [], fountains: [], crumbs: [{ x: 0, y: 0, z: 0 }],
  targets: [{ id: 3, kind: 'arbre', pos: { x: 0, y: 0, z: 0 }, radius: 1, height: 6 }],
  movers: [{ id: 1000, kind: 'chien', loop: [[0, 0], [1, 0]], speed: 1, offset: 0 }],
};
const base = createGame(world);
const at = (y: number) => ({ x: 1, y, z: 2 });

describe('effets', () => {
  it('rien de neuf, aucun effet', () => expect(detectEffects(base, { ...base })).toEqual([]));
  it('annonce le lâcher', () => {
    expect(detectEffects(base, { ...base, cooldown: 0.35 })).toEqual([{ t: 'drop', pos: base.pigeon.pos }]);
  });
  it('dit ce qui a été touché, une seule fois', () => {
    const splats = [
      { point: at(5), targetId: 3 }, { point: at(0.5), targetId: 1000 },
      { point: at(9), targetId: null }, { point: at(0), targetId: null },
    ];
    const next = { ...base, splats };
    expect(detectEffects(base, next).map((e) => e.t === 'splat' && e.kind)).toEqual(['arbre', 'chien', 'immeuble', null]);
    expect(detectEffects(next, { ...next })).toEqual([]);
  });
  it('signale les points gagnés, pas une cible déjà repeinte', () => {
    const events = [{ kind: 'chien' as const, points: 80, combo: 1, at: 1 }, { kind: 'arbre' as const, points: 0, combo: 1, at: 1 }];
    expect(detectEffects(base, { ...base, events })).toEqual([{ t: 'score', points: 80 }]);
  });
  it('signale les miettes picorées', () => {
    expect(detectEffects(base, { ...base, crumbTimers: [20] })).toEqual([{ t: 'crumbs' }]);
  });
});

describe('retour sur le jeu', () => {
  const splats = Array.from({ length: 40 }, () => ({ point: at(0), targetId: null }));
  const events = [{ kind: 'chien' as const, points: 80, combo: 1, at: 1 }];
  const later = { ...base, splats, events };
  it('ne rejoue pas ce qui s’est passé pendant une absence', () => {
    expect(freshEffects(base, later, 12)).toEqual([]);
  });
  it('n’en joue jamais plus de six à la fois, en gardant les points', () => {
    const list = freshEffects(base, later, 1 / 60);
    expect(list).toHaveLength(6);
    expect(list.at(-1)).toEqual({ t: 'score', points: 80 });
  });
});
