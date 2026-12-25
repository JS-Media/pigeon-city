import type { PlayerInfo, Phase, ServerMessage } from '../src/net/protocol';
import { spawnDrop, stepDrop, type Dropping } from '../src/sim/ballistics';
import { FLIGHT } from '../src/sim/flight';
import { DROP_REACH, nearby } from '../src/sim/near';
import { newScorecard, resolveImpact, type Scorecard } from '../src/sim/impact';
import { liveWorld, type Reaction } from '../src/sim/traffic';
import type { Pigeon, World } from '../src/sim/types';
import { weatherAt } from '../src/sim/weather';
import { createTestWorld } from '../src/sim/world';

export const ROUND = 300;
export const MAX_PLAYERS = 8;
const COOLDOWN = 0.3; // un peu sous celui du client, pour absorber le réseau
const EARLY = 0.15; // avance tolérée quand le réseau regroupe deux tirs
const REACH = 12; // écart toléré entre le tir et la dernière position reçue

interface Player { id: number; name: string; pigeon: Pigeon | null; card: Scorecard; nextDrop: number }

/** Vérifie une position reçue du réseau. */
export function parsePigeon(v: unknown): Pigeon | null {
  const p = v as Pigeon | null;
  const numbers = [p?.pos?.x, p?.pos?.y, p?.pos?.z, p?.yaw, p?.speed];
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const { pos, yaw, speed } = p!;
  if (Math.abs(pos.x) > FLIGHT.halfSize || Math.abs(pos.z) > FLIGHT.halfSize) return null;
  if (pos.y < 0 || pos.y > FLIGHT.maxY || speed < 0 || speed > FLIGHT.maxSpeed) return null;
  if (Math.abs(yaw) > 1e6) return null;
  const turn = Math.abs(yaw) <= Math.PI ? yaw : Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return { pos: { x: pos.x, y: pos.y, z: pos.z }, yaw: turn, speed };
}

const cleanName = (name: unknown) =>
  (typeof name === 'string' ? name : '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 16).trim() || 'Pigeon';

export class Room {
  phase: Phase = 'lobby';
  time = 0;
  private players = new Map<number, Player>();
  private drops: { by: number; drop: Dropping }[] = [];
  private reactions: Record<number, Reaction> = {};
  private nextId = 1;

  constructor(private world: World = createTestWorld()) {}

  get size() { return this.players.size; }
  get left() { return this.phase === 'playing' ? Math.max(0, ROUND - this.time) : ROUND; }

  private get host() { return this.players.keys().next().value; }

  join(name: unknown): number | null {
    if (this.players.size >= MAX_PLAYERS) return null;
    const id = this.nextId++;
    this.players.set(id, { id, name: cleanName(name), pigeon: null, card: newScorecard(), nextDrop: 0 });
    return id;
  }

  leave(id: number) {
    this.players.delete(id);
  }

  roster(): PlayerInfo[] {
    return [...this.players.values()].map((p) => ({ id: p.id, name: p.name, score: p.card.score, host: p.id === this.host }));
  }

  start(id: number): boolean {
    if (id !== this.host || this.phase === 'playing') return false;
    this.phase = 'playing';
    this.time = 0;
    this.drops = [];
    this.reactions = {};
    for (const p of this.players.values()) Object.assign(p, { card: newScorecard(), nextDrop: 0 });
    return true;
  }

  move(id: number, pigeon: Pigeon) {
    const p = this.players.get(id);
    if (p) p.pigeon = pigeon;
  }

  drop(id: number, pigeon: Pigeon): boolean {
    const p = this.players.get(id);
    if (!p?.pigeon || this.phase === 'ended' || this.time < p.nextDrop - EARLY) return false;
    const d = Math.hypot(pigeon.pos.x - p.pigeon.pos.x, pigeon.pos.y - p.pigeon.pos.y, pigeon.pos.z - p.pigeon.pos.z);
    if (d > REACH) return false;
    p.nextDrop = Math.max(this.time, p.nextDrop) + COOLDOWN;
    this.drops.push({ by: id, drop: spawnDrop(pigeon) });
    return true;
  }

  /** Fait avancer la partie et rend les messages à diffuser. */
  tick(dt: number): ServerMessage[] {
    const out: ServerMessage[] = [];
    // Pas de 1/60 s comme chez les joueurs, pour que les chutes concordent.
    for (let remaining = dt; remaining > 1e-9; remaining -= 1 / 60) this.step(Math.min(1 / 60, remaining), out);
    return out;
  }

  private step(dt: number, out: ServerMessage[]) {
    this.time += dt;
    if (this.drops.length) {
      const { wind } = weatherAt(this.time);
      this.drops = this.drops.flatMap(({ by, drop }) => {
        const live = liveWorld(nearby(this.world, drop.pos.x, drop.pos.z, DROP_REACH), this.reactions, this.time);
        const r = stepDrop(drop, wind, dt, live);
        if (!r.hit) return [{ by, drop: r.drop }];
        const player = this.players.get(by);
        if (!player) return [];
        const { card, splat, event } = resolveImpact(this.world, live, r.hit, this.time, player.card, this.reactions);
        // En salle d'attente on s'entraîne : rien n'est compté.
        const counted = this.phase === 'playing';
        if (counted) player.card = card;
        const id = splat.targetId;
        out.push({
          t: 'splat', by, splat, event: counted ? event : null,
          ...(id !== null && this.reactions[id] ? { reaction: { id, value: this.reactions[id] } } : {}),
          total: player.card.score, combo: player.card.combo,
        });
        return [];
      });
    }
    if (this.phase === 'playing' && this.time >= ROUND) {
      this.phase = 'ended';
      this.drops = [];
      out.push({ t: 'end', ranking: this.roster().sort((a, b) => b.score - a.score) });
    }
  }

  /** Le dernier tir accepté, à montrer aux autres. */
  lastDrop() {
    return this.drops.at(-1);
  }

  positions() {
    return [...this.players.values()].flatMap((p) => (p.pigeon ? [{ id: p.id, pos: p.pigeon.pos, yaw: p.pigeon.yaw }] : []));
  }
}
