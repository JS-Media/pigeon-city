import { spawnDrop, stepDrop, type Dropping } from './ballistics';
import { FLIGHT, stepFlight } from './flight';
import { resolveImpact, type Scorecard, type ScoreEvent, type Splat } from './impact';
import type { Combo } from './score';
import { liveWorld, type Reaction } from './traffic';
import type { Controls, Pigeon, Vec3, World } from './types';
import { PERIOD, RIVER, weatherAt } from './weather';
import { collide, createTestWorld } from './world';
import { DROP_REACH, nearby } from './near';

export const RULES = {
  maxAmmo: 10, cooldown: 0.35, crumbGain: 3, crumbRespawn: 20,
  drinkRate: 2, pickRadius: 2, fountainRadius: 4, fountainHeight: 4, maxDt: 0.1,
} as const;

export const MAX_SPLATS = 200;

export type { ScoreEvent, Splat } from './impact';

/** Un autre pigeon du salon. */
export interface Remote { id: number; pos: Vec3; yaw: number }

export interface GameState {
  pigeon: Pigeon;
  world: World;
  drops: Dropping[];
  splats: Splat[];
  time: number; // secondes de partie
  reactions: Record<number, Reaction>;
  dirty: Record<string, number>; // cible → heure à partir de laquelle elle rapporte à nouveau
  score: number;
  combo: Combo;
  events: ScoreEvent[];
  ammo: number;
  cooldown: number;
  crumbTimers: number[]; // secondes avant réapparition, 0 = disponible
  hits: number;
  wind: Vec3;
  skip: number; // avance donnée à la météo
  online?: boolean; // en salon : le serveur décide des impacts
  others?: Remote[];
}

export function createGame(world: World = createTestWorld()): GameState {
  return {
    pigeon: { pos: { x: 0, y: 15, z: 50 }, yaw: 0, speed: FLIGHT.cruise },
    world,
    drops: [],
    splats: [],
    time: 0,
    reactions: {},
    dirty: {},
    score: 0,
    combo: { count: 0, until: 0 },
    events: [],
    ammo: RULES.maxAmmo,
    cooldown: 0,
    crumbTimers: world.crumbs.map(() => 0),
    hits: 0,
    wind: { x: 0, y: 0, z: 0 },
    skip: 0,
  };
}

/** Passe au début de la météo suivante. */
export function skipWeather(s: GameState): GameState {
  if (s.online) return s;
  return { ...s, skip: s.skip + PERIOD - ((s.time + s.skip) % PERIOD) };
}

const near = (a: Vec3, b: Vec3) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= RULES.pickRadius;

export function stepGame(s: GameState, c: Controls, dt: number): GameState {
  const step = Math.min(dt, RULES.maxDt);
  const time = s.time + step;
  const { wind } = weatherAt(time + s.skip);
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
  const { hits: h, score: sc, combo: cb, events: ev, dirty: di } = s;
  let card: Scorecard = { hits: h, score: sc, combo: cb, events: ev, dirty: di };
  const reactions = { ...s.reactions };
  for (const d of flying) {
    // Seul ce qui entoure la goutte compte.
    const live = liveWorld(nearby(s.world, d.pos.x, d.pos.z, DROP_REACH), reactions, time);
    const r = stepDrop(d, wind, step, live);
    if (!r.hit) {
      drops.push(r.drop);
      continue;
    }
    // En salon, c'est le serveur qui juge l'impact.
    if (s.online) continue;
    const result = resolveImpact(s.world, live, r.hit, time, card, reactions);
    card = result.card;
    splats.push(result.splat);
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
  const river = Math.abs(pigeon.pos.z - RIVER.z) <= RIVER.half && pigeon.pos.y <= RULES.fountainHeight;
  const drinking = river || s.world.fountains.some((f) =>
    Math.hypot(pigeon.pos.x - f.x, pigeon.pos.z - f.z) <= RULES.fountainRadius &&
    pigeon.pos.y - f.y <= RULES.fountainHeight);
  if (drinking) {
    ammo = Math.min(RULES.maxAmmo, ammo + RULES.drinkRate * step);
  }

  return {
    ...s, pigeon, drops, splats: splats.slice(-MAX_SPLATS),
    ammo, cooldown, crumbTimers, time, reactions, wind, ...card,
  };
}
