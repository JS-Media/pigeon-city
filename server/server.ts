import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ServerMessage } from '../src/net/protocol';
import { parsePigeon, Room } from './room';

const MAX_ROOMS = 100;
const MAX_PER_SECOND = 60; // messages par connexion
const TICK = 50; // ms
const FLOOD = 300; // au-delà, par seconde, on coupe
const MAX_CONNECTIONS = 1000;
const MAX_PER_ADDRESS = 16; // une famille ou des amis sur le même réseau
const MAX_BUFFERED = 256 * 1024;
const PING = 30_000;
const IDLE_ROOM = 5 * 60_000;

interface Table { room: Room; sockets: Map<number, WebSocket>; rosterIn: number; activeAt: number }

export const send = (ws: WebSocket, m: ServerMessage) => {
  if (ws.readyState !== ws.OPEN) return;
  // Un client qui ne lit plus ferait grossir la mémoire sans limite.
  if (ws.bufferedAmount > MAX_BUFFERED) return ws.terminate();
  ws.send(JSON.stringify(m));
};

const text = (v: unknown) => (typeof v === 'string' ? v : '');

export function startServer(options: { port: number; host?: string; origins?: string[]; joinTimeout?: number }) {
  const perAddress = new Map<string, number>();
  const alive = new WeakSet<WebSocket>();
  const tables = new Map<string, Table>();
  const http = createServer((req, res) => {
    res.writeHead(req.url?.endsWith('/health') ? 200 : 404).end('pigeon-city');
  });
  const wss = new WebSocketServer({
    server: http,
    maxPayload: 2048,
    verifyClient: ({ origin }: { origin: string }) => !options.origins?.length || options.origins.includes(origin),
  });

  const newCode = () => {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    do code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
    while (tables.has(code));
    return code;
  };
  const broadcast = (t: Table, m: ServerMessage) => t.sockets.forEach((ws) => send(ws, m));
  const roster = (t: Table) =>
    broadcast(t, { t: 'roster', players: t.room.roster(), phase: t.room.phase, left: t.room.left });

  wss.on('connection', (ws, request) => {
    ws.on('error', () => ws.terminate());
    // Derrière le serveur web, toutes les connexions viennent de 127.0.0.1 : l'adresse réelle est dans l'en-tête.
    const address = String(request.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim();
    const open = (perAddress.get(address) ?? 0) + 1;
    if (wss.clients.size > MAX_CONNECTIONS || (address && open > MAX_PER_ADDRESS)) return ws.terminate();
    perAddress.set(address, open);
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    const unjoined = setTimeout(() => ws.terminate(), options.joinTimeout ?? 10_000);
    let table: Table | undefined;
    let code = '';
    let id = 0;
    let count = 0;
    const reset = setInterval(() => (count = 0), 1000);
    ws.on('close', () => {
      clearInterval(reset);
      clearTimeout(unjoined);
      perAddress.set(address, perAddress.get(address)! - 1);
      if (perAddress.get(address) === 0) perAddress.delete(address);
      if (!table) return;
      table.room.leave(id);
      table.sockets.delete(id);
      if (table.room.size === 0) tables.delete(code);
      else roster(table);
    });
    ws.on('message', (data) => {
      // Une erreur sur un message ne doit jamais arrêter le serveur.
      try {
        handle(data);
      } catch (error) {
        console.error(error);
        ws.terminate();
      }
    });

    function handle(data: unknown) {
      // Après une coupure, les messages arrivent en rafale : on ignore le surplus.
      if (++count > FLOOD) return ws.terminate();
      if (count > MAX_PER_SECOND) return;
      let m: any;
      try { m = JSON.parse(String(data)); } catch { return; }
      if (!m || typeof m !== 'object') return;

      if (!table) {
        if (m.t !== 'create' && m.t !== 'join') return;
        let wanted = text(m.code).toUpperCase();
        if (m.t === 'create') {
          if (tables.size >= MAX_ROOMS) return send(ws, { t: 'error', message: 'Trop de salons ouverts, réessaie plus tard.' });
          wanted = newCode();
        }
        const found = m.t === 'create' ? { room: new Room(), sockets: new Map(), rosterIn: 0, activeAt: Date.now() } : tables.get(wanted);
        if (!found) return send(ws, { t: 'error', message: 'Salon introuvable : vérifie le code.' });
        const joined = found.room.join(text(m.name));
        if (joined === null) return send(ws, { t: 'error', message: 'Ce salon est complet (8 joueurs).' });
        [table, code, id] = [found, wanted, joined];
        tables.set(code, table);
        table.sockets.set(id, ws);
        table.activeAt = Date.now();
        clearTimeout(unjoined);
        send(ws, { t: 'joined', code, id });
        return roster(table);
      }

      table.activeAt = Date.now();
      if (m.t === 'start') {
        if (table.room.start(id)) {
          broadcast(table, { t: 'start', time: 0 });
          roster(table);
        }
        return;
      }
      const pigeon = parsePigeon(m.p);
      if (!pigeon) return;
      if (m.t === 'pos') table.room.move(id, pigeon);
      else if (m.t === 'drop' && table.room.drop(id, pigeon)) {
        // Les autres voient la fiente tomber ; son auteur la voit déjà.
        const { drop } = table.room.lastDrop()!;
        broadcast(table, { t: 'drop', by: id, drop });
      }
    }
  });

  // Les connexions muettes et les salons à l'abandon libèrent leur place.
  const sweep = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) ws.terminate();
      else {
        alive.delete(ws);
        ws.ping();
      }
    }
    for (const t of tables.values()) {
      if (Date.now() - t.activeAt > IDLE_ROOM) t.sockets.forEach((ws) => ws.terminate());
    }
  }, PING);

  let last = Date.now();
  const loop = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    for (const [code, t] of tables) {
      try {
      const messages = t.room.tick(dt);
      messages.forEach((m) => {
        if (m.t !== 'splat') return broadcast(t, m);
        // Le total et l'enchaînement ne concernent que le tireur.
        const { total, combo, ...shared } = m;
        t.sockets.forEach((ws, id) => send(ws, id === m.by ? m : shared));
      });
      broadcast(t, { t: 'state', time: t.room.time, players: t.room.positions() });
      t.rosterIn -= dt;
      if (t.rosterIn <= 0 || messages.length) {
        t.rosterIn = 1;
        roster(t);
      }
      } catch (error) {
        // Un salon en panne est fermé sans emporter les autres.
        console.error(error);
        t.sockets.forEach((ws) => ws.terminate());
        tables.delete(code);
      }
    }
  }, TICK);

  return new Promise<{ port: number; close(): Promise<void> }>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, options.host ?? '127.0.0.1', () => {
      resolve({
        port: (http.address() as { port: number }).port,
        close: () => new Promise<void>((done) => {
          clearInterval(loop);
          clearInterval(sweep);
          wss.clients.forEach((ws) => ws.terminate());
          wss.close();
          http.close(() => done());
        }),
      });
    });
  });
}
