import { MAX_SPLATS, type GameState } from '../sim/game';
import type { ServerMessage } from './protocol';

/** Reporte dans la partie locale ce que le serveur annonce. `me` : mon numéro. */
export function applyServer(s: GameState, m: ServerMessage, me: number): GameState {
  switch (m.t) {
    case 'start':
      return {
        ...s, time: m.time, skip: 0, splats: [], reactions: {}, drops: [], events: [],
        score: 0, hits: 0, combo: { count: 0, until: 0 }, ammo: 10, cooldown: 0,
      };
    case 'state': {
      // On ne recale l'horloge que si l'écart se voit.
      const time = Math.abs(s.time - m.time) > 0.25 ? m.time : s.time;
      return { ...s, time, skip: 0, others: m.players.filter((p) => p.id !== me) };
    }
    case 'drop':
      // Borné : un onglet endormi ne fait pas tomber les tirs.
      return m.by === me ? s : { ...s, drops: [...s.drops, m.drop].slice(-32) };
    case 'splat': {
      const next = {
        ...s,
        splats: [...s.splats, m.splat].slice(-MAX_SPLATS),
        reactions: m.reaction ? { ...s.reactions, [m.reaction.id]: m.reaction.value } : s.reactions,
      };
      if (m.by !== me) return next;
      return {
        ...next,
        score: m.total ?? s.score,
        combo: m.combo ?? s.combo,
        hits: s.hits + (m.event && m.event.points > 0 ? 1 : 0),
        // Daté à l'heure locale pour que l'annonce s'affiche bien.
        events: m.event ? [...s.events, { ...m.event, at: s.time }].slice(-4) : s.events,
      };
    }
    default:
      return s;
  }
}
