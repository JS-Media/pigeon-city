import type { Dropping } from '../sim/ballistics';
import type { ScoreEvent, Splat } from '../sim/impact';
import type { Combo } from '../sim/score';
import type { Reaction } from '../sim/traffic';
import type { Pigeon, Vec3 } from '../sim/types';

export type Phase = 'lobby' | 'playing' | 'ended';
export interface PlayerInfo { id: number; name: string; score: number; host: boolean }

export type ClientMessage =
  | { t: 'create'; name: string }
  | { t: 'join'; code: string; name: string }
  | { t: 'start' }
  | { t: 'pos'; p: Pigeon }
  | { t: 'drop'; p: Pigeon };

export type ServerMessage =
  | { t: 'joined'; code: string; id: number }
  | { t: 'roster'; players: PlayerInfo[]; phase: Phase; left: number }
  | { t: 'state'; time: number; players: { id: number; pos: Vec3; yaw: number }[] }
  | { t: 'start'; time: number }
  | { t: 'drop'; by: number; drop: Dropping }
  // `total` et `combo` ne sont renseignés que pour le tireur.
  | { t: 'splat'; by: number; splat: Splat; event: ScoreEvent | null; reaction?: { id: number; value: Reaction }; total?: number; combo?: Combo }
  | { t: 'end'; ranking: PlayerInfo[] }
  | { t: 'error'; message: string };
