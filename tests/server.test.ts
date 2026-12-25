import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startServer } from '../server/server';
import type { ServerMessage } from '../src/net/protocol';

let server: { port: number; close(): Promise<void> };
beforeAll(async () => { server = await startServer({ port: 0 }); });
afterAll(() => server.close());

async function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/pigeon-city/ws`);
  const seen: ServerMessage[] = [];
  ws.on('message', (d) => seen.push(JSON.parse(String(d))));
  await new Promise((r) => ws.once('open', r));
  const send = (m: unknown) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  const next = async <T extends ServerMessage['t']>(t: T) => {
    for (let i = 0; i < 100; i++) {
      const found = seen.find((m) => m.t === t);
      if (found) return found as Extract<ServerMessage, { t: T }>;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(`pas de message ${t}`);
  };
  return { ws, send, next, seen };
}

describe('serveur', () => {
  it('réunit deux joueurs par le code, lance et diffuse les positions', async () => {
    const a = await client(), b = await client();
    a.send({ t: 'create', name: 'Ana' });
    const { code } = await a.next('joined');
    expect(code).toMatch(/^[A-Z]{4}$/);
    b.send({ t: 'join', code: code.toLowerCase(), name: 'Bob' });
    const bob = await b.next('joined');
    a.send({ t: 'start' });
    await b.next('start');
    b.send({ t: 'pos', p: { pos: { x: 1, y: 9, z: 2 }, yaw: 0, speed: 8 } });
    await new Promise((r) => setTimeout(r, 200));
    const last = a.seen.filter((m) => m.t === 'state').at(-1)!;
    expect(last).toMatchObject({ players: [{ id: bob.id, pos: { x: 1, y: 9, z: 2 } }] });
    a.ws.close(); b.ws.close();
  });
  it('explique un code inconnu', async () => {
    const a = await client();
    a.send({ t: 'join', code: 'ZZZZ', name: 'x' });
    expect((await a.next('error')).message).toContain('introuvable');
    a.ws.close();
  });
  it('survit aux messages mal formés ou trop gros', async () => {
    const a = await client();
    a.send('pas du json'); a.send('null'); a.send({ t: 'pos', p: 'x' }); a.send({ t: 'drop' });
    a.send({ t: 'create', name: 'ok' });
    await a.next('joined');
    const closed = new Promise((r) => a.ws.once('close', r));
    a.send('x'.repeat(10_000));
    await closed;
    const b = await client();
    b.send({ t: 'create', name: 'encore' });
    await b.next('joined');
    b.ws.close();
  });
});
