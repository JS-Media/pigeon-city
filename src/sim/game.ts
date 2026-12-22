import { spawnDrop, stepDrop, type Dropping, type Hit } from './ballistics';
import { FLIGHT, stepFlight } from './flight';
import type { Controls, Pigeon, Vec3, World } from './types';
import { collide, createTestWorld } from './world';

export const RULES = {
  maxAmmo: 10, cooldown: 0.35, crumbGain: 3, crumbRespawn: 20,
  drinkRate: 2, pickRadius: 2, fountainRadius: 4, fountainHeight: 4, maxDt: 0.1,
} as const;

const MAX_SPLATS = 200;

export interface GameState {
  pigeon: Pigeon;
  world: World;
  drops: Dropping[];
  splats: Hit[];
  ammo: number;
  cooldown: number;
  crumbTimers: number[]; // secondes avant réapparition, 0 = disponible
  hits: number;
  wind: Vec3;
}

export function createGame(world: World = createTestWorld()): GameState {
  return {
    pigeon: { pos: { x: 0, y: 15, z: 50 }, yaw: 0, speed: FLIGHT.cruise },
    world,
    drops: [],
    splats: [],
    ammo: RULES.maxAmmo,
    cooldown: 0,
    crumbTimers: world.crumbs.map(() => 0),
    hits: 0,
    wind: { x: 0, y: 0, z: 0 },
  };
}

const near = (a: Vec3, b: Vec3) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= RULES.pickRadius;

export function stepGame(s: GameState, c: Controls, dt: number): GameState {
  const step = Math.min(dt, RULES.maxDt);
  const pigeon = collide(s.world, s.pigeon.pos, stepFlight(s.pigeon, c, step));

  let ammo = s.ammo;
  let cooldown = Math.max(0, s.cooldown - step);
  const flying = [...s.drops];
  if (c.drop && cooldown === 0 && ammo >= 1) {
    flying.push(spawnDrop(pigeon));
    ammo -= 1;
    cooldown = RULES.cooldown;
  }

  const drops: Dropping[] = [];
  const splats = [...s.splats];
  let hits = s.hits;
  for (const d of flying) {
    const r = stepDrop(d, s.wind, step, s.world);
    if (!r.hit) {
      drops.push(r.drop);
      continue;
    }
    splats.push(r.hit);
    if (r.hit.targetId !== null) hits += 1;
  }

  const crumbTimers = s.crumbTimers.map((t, i) => {
    if (t > 0) return Math.max(0, t - step);
    if (ammo < RULES.maxAmmo && near(pigeon.pos, s.world.crumbs[i])) {
      ammo = Math.min(RULES.maxAmmo, ammo + RULES.crumbGain);
      return RULES.crumbRespawn;
    }
    return 0;
  });
  // On ne peut pas faire du surplace : la zone de boisson est large.
  const drinking = s.world.fountains.some((f) =>
    Math.hypot(pigeon.pos.x - f.x, pigeon.pos.z - f.z) <= RULES.fountainRadius &&
    pigeon.pos.y - f.y <= RULES.fountainHeight);
  if (drinking) {
    ammo = Math.min(RULES.maxAmmo, ammo + RULES.drinkRate * step);
  }

  return {
    ...s, pigeon, drops, splats: splats.slice(-MAX_SPLATS),
    ammo, cooldown, crumbTimers, hits,
  };
}
