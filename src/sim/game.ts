import { spawnDrop, stepDrop, type Dropping, type Hit } from './ballistics';
import { FLIGHT, stepFlight } from './flight';
import { COMBO, scoreHit, type Combo, type Scored } from './score';
import { liveWorld, moverPose, stun, type Reaction } from './traffic';
import type { Controls, Pigeon, Vec3, World } from './types';
import { PERIOD, RIVER, weatherAt } from './weather';
import { collide, createTestWorld } from './world';

export const RULES = {
  maxAmmo: 10, cooldown: 0.35, crumbGain: 3, crumbRespawn: 20,
  drinkRate: 2, pickRadius: 2, fountainRadius: 4, fountainHeight: 4, maxDt: 0.1,
} as const;

const MAX_SPLATS = 200;
const STUN = { personne: 3, voiture: 2, chien: 1.5 } as const;

/** `local` : position dans le repère de l'acteur touché, pour que la tache le suive. */
export type Splat = Hit & { local?: Vec3 };

export interface ScoreEvent { kind: Scored; points: number; combo: number; at: number }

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
  let { hits, score, combo, events } = s;
  const reactions = { ...s.reactions };
  const dirty = { ...s.dirty };
  const live = liveWorld(s.world, reactions, time);
  for (const d of flying) {
    const r = stepDrop(d, wind, step, live);
    if (!r.hit) {
      drops.push(r.drop);
      continue;
    }
    const { point, targetId } = r.hit;
    const target = live.targets.find((t) => t.id === targetId);
    const building = target ? -1 : s.world.buildings.findIndex((b) =>
      Math.abs(point.x - b.x) <= b.w / 2 + 1 && Math.abs(point.z - b.z) <= b.d / 2 + 1 && point.y > 0.6);
    const mover = s.world.movers?.find((m) => m.id === targetId);
    const splat: Splat = { ...r.hit };
    let moving = false;
    if (mover) {
      const pose = moverPose(mover, reactions[mover.id], time);
      moving = !pose.stunned;
      const dx = point.x - pose.pos.x, dz = point.z - pose.pos.z;
      const cos = Math.cos(pose.yaw), sin = Math.sin(pose.yaw);
      splat.local = { x: dx * cos - dz * sin, y: point.y, z: dx * sin + dz * cos };
      reactions[mover.id] = stun(reactions[mover.id], time, STUN[mover.kind as keyof typeof STUN]);
    }
    splats.push(splat);

    const kind: Scored | null = target ? target.kind : building >= 0 ? 'immeuble' : null;
    if (!kind) {
      combo = { count: 0, until: 0 };
      continue;
    }
    const key = target ? `t${target.id}` : `b${building}`;
    let points = 0;
    if (time >= (dirty[key] ?? 0)) {
      ({ points, combo } = scoreHit(kind, moving, combo, time));
      score += points;
      hits += 1;
      dirty[key] = time + COMBO.repaint;
    }
    events = [...events, { kind, points, combo: combo.count, at: time }].slice(-4);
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
    ammo, cooldown, crumbTimers, hits, time, reactions, dirty, score, combo, events, wind,
  };
}
