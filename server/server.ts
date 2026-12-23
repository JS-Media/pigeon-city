import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ServerMessage } from '../src/net/protocol';
import { parsePigeon, Room } from './room';

const MAX_ROOMS = 100;
const MAX_PER_SECOND = 60; // messages par connexion
const TICK = 50; // ms

interface Table { room: Room; sockets: Map<number, WebSocket>; rosterIn: number }

const send = (ws: WebSocket, m: ServerMessage) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
};

export function startServer(options: { port: number; host?: string; origins?: string[] }) {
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

  wss.on('connection', (ws) => {
    let table: Table | undefined;
    let code = '';
    let id = 0;
    let count = 0;
    const reset = setInterval(() => (count = 0), 1000);
    ws.on('error', () => ws.terminate());
    ws.on('close', () => {
      clearInterval(reset);
      if (!table) return;
      table.room.leave(id);
      table.sockets.delete(id);
      if (table.room.size === 0) tables.delete(code);
      else roster(table);
    });
    ws.on('message', (data) => {
      if (++count > MAX_PER_SECOND) return ws.close(1008, 'trop de messages');
      let m: any;
      try { m = JSON.parse(String(data)); } catch { return; }
      if (!m || typeof m !== 'object') return;

      if (!table) {
        if (m.t !== 'create' && m.t !== 'join') return;
        let wanted = String(m.code ?? '').toUpperCase();
        if (m.t === 'create') {
          if (tables.size >= MAX_ROOMS) return send(ws, { t: 'error', message: 'Trop de salons ouverts, réessaie plus tard.' });
          wanted = newCode();
        }
        const found = m.t === 'create' ? { room: new Room(), sockets: new Map(), rosterIn: 0 } : tables.get(wanted);
        if (!found) return send(ws, { t: 'error', message: 'Salon introuvable : vérifie le code.' });
        const joined = found.room.join(m.name);
        if (joined === null) return send(ws, { t: 'error', message: 'Ce salon est complet (8 joueurs).' });
        [table, code, id] = [found, wanted, joined];
        tables.set(code, table);
        table.sockets.set(id, ws);
        send(ws, { t: 'joined', code, id });
        return roster(table);
      }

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
    });
  });

  let last = Date.now();
  const loop = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    for (const t of tables.values()) {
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
    }
  }, TICK);

  return new Promise<{ port: number; close(): Promise<void> }>((resolve, reject) => {
    http.once('error', reject);
    http.listen(options.port, options.host ?? '127.0.0.1', () => {
      resolve({
        port: (http.address() as { port: number }).port,
        close: () => new Promise<void>((done) => {
          clearInterval(loop);
          wss.clients.forEach((ws) => ws.terminate());
          wss.close();
          http.close(() => done());
        }),
      });
    });
  });
}
