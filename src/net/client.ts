import { createGame, type GameState } from '../sim/game';
import type { Pigeon } from '../sim/types';
import { applyServer } from './apply';
import type { ClientMessage, Phase, PlayerInfo, ServerMessage } from './protocol';

export interface RoomView {
  status: 'solo' | 'connecting' | 'in';
  code: string;
  me: number;
  players: PlayerInfo[];
  phase: Phase;
  left: number;
  ranking: PlayerInfo[] | null;
  error: string;
  lost: string; // code du salon perdu sans l'avoir voulu
}

const solo = (error = '', lost = ''): RoomView =>
  ({ status: 'solo', code: '', me: 0, players: [], phase: 'lobby', left: 300, ranking: null, error, lost });

/** Connexion au serveur de salons ; met à jour la partie locale. */
export function connect(game: { get(): GameState; set(s: GameState): void }) {
  let socket: WebSocket | null = null;
  let sentAt = 0;
  const names = new Map<number, string>();
  const session = {
    view: solo(),
    names,
    enter(hello: Extract<ClientMessage, { t: 'create' | 'join' }>) {
      session.leave();
      const url = new URL('ws', document.baseURI);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        session.view = solo('Multijoueur indisponible sur cette page.');
        return;
      }
      socket = ws;
      session.view = { ...solo(), status: 'connecting' };
      ws.onopen = () => send(hello);
      ws.onmessage = (e) => ws === socket && receive(JSON.parse(e.data));
      ws.onclose = () => {
        if (ws !== socket) return;
        const was = session.view;
        session.leave();
        session.view = solo(was.error || (was.status === 'in' ? 'Connexion perdue. Rejoins le salon avec son code.' : 'Multijoueur indisponible sur cette page.'), was.code);
      };
    },
    start: () => send({ t: 'start' }),
    leave() {
      const ws = socket;
      socket = null;
      ws?.close();
      if (session.view.status === 'in') game.set({ ...game.get(), online: false, others: [], skip: 0 });
      names.clear();
      session.view = solo();
    },
    dropped(p: Pigeon) {
      if (session.view.status !== 'in') return;
      send({ t: 'pos', p });
      send({ t: 'drop', p });
    },
    /** À chaque image : envoie ma position 20 fois par seconde au plus. */
    update(now: number) {
      // Réseau bloqué : inutile d'empiler des positions périmées.
      if (session.view.status !== 'in' || now - sentAt < 50 || socket?.bufferedAmount) return;
      sentAt = now;
      send({ t: 'pos', p: game.get().pigeon });
    },
  };

  function send(m: ClientMessage) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m));
  }

  function receive(m: ServerMessage) {
    const view = session.view;
    if (m.t === 'joined') {
      session.view = { ...view, status: 'in', code: m.code, me: m.id };
      game.set({ ...createGame(game.get().world), online: true });
      send({ t: 'pos', p: game.get().pigeon });
      return;
    }
    if (m.t === 'error') {
      session.leave();
      session.view = solo(m.message);
      return;
    }
    if (m.t === 'roster') {
      m.players.forEach((p) => names.set(p.id, p.name));
      session.view = { ...view, players: m.players, phase: m.phase, left: m.left };
      return;
    }
    if (m.t === 'end') session.view = { ...view, phase: 'ended', ranking: m.ranking };
    if (m.t === 'start') session.view = { ...view, phase: 'playing', ranking: null };
    game.set(applyServer(game.get(), m, view.me));
  }

  return session;
}
