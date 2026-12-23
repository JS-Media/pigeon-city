import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { Room, parsePigeon } from '../server/room';
import { send, startServer } from '../server/server';
import { applyServer } from '../src/net/apply';
import { createGame } from '../src/sim/game';
import type { World } from '../src/sim/types';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let server: { port: number; close(): Promise<void> };
beforeAll(async () => { server = await startServer({ port: 0, joinTimeout: 300 }); });
afterAll(() => server.close());

async function open(headers: Record<string, string> = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { headers });
  const seen: any[] = [];
  let closed = false;
  ws.on('message', (d) => seen.push(JSON.parse(String(d))));
  ws.on('close', () => (closed = true));
  ws.on('error', () => {});
  await new Promise((r) => { ws.once('open', r); ws.once('close', r); });
  return { ws, seen, get closed() { return closed; }, send: (m: unknown) => ws.send(JSON.stringify(m)) };
}

describe('serveur face aux abus', () => {
  it('ne tombe pas sur un pseudo ou un code piégé', async () => {
    const a = await open();
    a.send({ t: 'join', code: { toString: 1 }, name: 'x' });
    a.send({ t: 'create', name: { toString: 1 } });
    await wait(150);
    expect(a.seen.find((m) => m.t === 'roster').players[0].name).toBe('Pigeon');
    a.ws.close();
  });
  it('ignore une rafale après une coupure réseau sans éjecter', async () => {
    const a = await open();
    a.send({ t: 'create', name: 'x' });
    for (let i = 0; i < 100; i++) a.send({ t: 'pos', p: { pos: { x: 0, y: 5, z: 0 }, yaw: 0, speed: 8 } });
    await wait(200);
    expect(a.closed).toBe(false);
    for (let i = 0; i < 400; i++) a.send({ t: 'pos' });
    await wait(200);
    expect(a.closed).toBe(true);
  });
  it('ferme une connexion qui ne rejoint aucun salon', async () => {
    const a = await open();
    await wait(600);
    expect(a.closed).toBe(true);
  });
  it('limite les connexions d’une même adresse', async () => {
    const many = [];
    for (let i = 0; i < 20; i++) many.push(await open({ 'x-forwarded-for': '203.0.113.9' }));
    await wait(100);
    expect(many.filter((c) => !c.closed).length).toBe(16);
    many.forEach((c) => c.ws.close());
  });
  it('coupe un client qui ne lit plus au lieu d’empiler', () => {
    let cut = false, sent = 0;
    const slow = { OPEN: 1, readyState: 1, bufferedAmount: 1e6, send: () => sent++, terminate: () => (cut = true) };
    send(slow as never, { t: 'error', message: 'x' });
    expect([cut, sent]).toEqual([true, 0]);
  });
});

describe('salon', () => {
  const p = { pos: { x: 0, y: 20, z: 0 }, yaw: 0, speed: 8 };
  it('ramène le cap dans un tour et refuse l’absurde', () => {
    expect(parsePigeon({ ...p, yaw: 7 })!.yaw).toBeCloseTo(7 - 2 * Math.PI);
    expect(parsePigeon({ ...p, yaw: 1e308 })).toBeNull();
  });
  it('tolère un tir arrivé un peu tôt, sans augmenter la cadence', () => {
    const r = new Room(empty);
    const id = r.join('a')!;
    r.move(id, p);
    expect(r.drop(id, p)).toBe(true);
    r.tick(0.25);
    expect(r.drop(id, p)).toBe(true);
    let accepted = 2;
    for (let i = 0; i < 200; i++) { r.tick(0.05); if (r.drop(id, p)) accepted++; }
    expect(accepted).toBeLessThanOrEqual(36); // environ 10 s à un tir pour 0,3 s
  });
  it('n’empile pas les fientes des autres quand l’onglet dort', () => {
    let s = { ...createGame(empty), online: true };
    const drop = { pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
    for (let i = 0; i < 100; i++) s = applyServer(s, { t: 'drop', by: 2, drop }, 1) as typeof s;
    expect(s.drops.length).toBeLessThanOrEqual(32);
  });
});
