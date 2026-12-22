import type { GameState } from '../sim/game';

/** État à afficher entre deux pas de simulation (alpha de 0 à 1). */
export function interpolate(prev: GameState, next: GameState, alpha: number, step: number): GameState {
  const mix = (a: number, b: number) => a + (b - a) * alpha;
  const a = prev.pigeon, b = next.pigeon;
  const back = (1 - alpha) * step;
  return {
    ...next,
    time: next.time - back,
    pigeon: {
      ...b,
      pos: { x: mix(a.pos.x, b.pos.x), y: mix(a.pos.y, b.pos.y), z: mix(a.pos.z, b.pos.z) },
      yaw: mix(a.yaw, b.yaw),
    },
    drops: next.drops.map(({ pos, vel }) => ({
      vel,
      pos: { x: pos.x - vel.x * back, y: pos.y - vel.y * back, z: pos.z - vel.z * back },
    })),
  };
}
