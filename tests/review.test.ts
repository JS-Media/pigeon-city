import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cameraPitch, CAMERA } from '../src/render/camera';
import { GROUND_HALF } from '../src/render/ground';
import { interpolate } from '../src/render/interpolate';
import { predictImpact, spawnDrop, stepDrop } from '../src/sim/ballistics';
import { FLIGHT } from '../src/sim/flight';
import { createGame, stepGame } from '../src/sim/game';
import type { Controls, Pigeon, World } from '../src/sim/types';
import { createTestWorld } from '../src/sim/world';

const empty: World = { buildings: [], targets: [], fountains: [], crumbs: [] };
const calm = { x: 0, y: 0, z: 0 };
const idle: Controls = { turn: 0, throttle: 0, climb: 0, drop: false };

function fall(x: number, y: number, z: number, w: World) {
  let d = spawnDrop({ pos: { x, y, z }, yaw: 0, speed: 0 });
  for (;;) {
    const r = stepDrop(d, calm, 1 / 60, w);
    if (r.hit) return r.hit;
    d = r.drop;
  }
}

describe('viseur à l’écran', () => {
  it('reste visible, ainsi que le pigeon, à toute vitesse et altitude', () => {
    const lost: string[] = [];
    for (const speed of [4, 6, 10, 16, 22]) {
      for (const y of [0.5, 5, 15, 25, 40, 60, 80]) {
        const p: Pigeon = { pos: { x: 0, y, z: 0 }, yaw: 0, speed };
        const aim = predictImpact(p, calm, empty);
        const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, 0.1, 600);
        camera.position.set(0, y + CAMERA.up, CAMERA.back);
        camera.rotation.x = -cameraPitch(camera.position, p.pos, aim);
        camera.updateMatrixWorld();
        for (const point of [aim, p.pos]) {
          const v = new THREE.Vector3(point.x, point.y, point.z).project(camera);
          if (Math.abs(v.y) > 0.98) lost.push(`v=${speed} y=${y} ${v.y.toFixed(2)}`);
        }
      }
    }
    expect(lost).toEqual([]);
  });
});

describe('affichage fluide', () => {
  it('interpole le pigeon et les gouttes entre deux pas', () => {
    const a = createGame(empty);
    const b = stepGame(a, { ...idle, drop: true }, 1 / 60);
    const mid = interpolate(a, b, 0.5, 1 / 60);
    expect(mid.pigeon.pos.z).toBeCloseTo((a.pigeon.pos.z + b.pigeon.pos.z) / 2);
    const d = b.drops[0];
    expect(mid.drops[0].pos.z).toBeCloseTo(d.pos.z - d.vel.z / 120);
  });
});

describe('bord de carte', () => {
  it('le tir le plus long tombe encore sur le sol dessiné', () => {
    const p: Pigeon = { pos: { x: 0, y: FLIGHT.maxY, z: -FLIGHT.halfSize }, yaw: 0, speed: FLIGHT.maxSpeed };
    expect(Math.abs(predictImpact(p, calm, empty).z)).toBeLessThan(GROUND_HALF);
  });
});

describe('impacts sur la forme visible', () => {
  const w = createTestWorld();
  const monument = w.targets.find((t) => t.kind === 'monument')!;
  it('au-dessus du socle, à côté de la baguette, la goutte atteint le socle', () => {
    const hit = fall(monument.pos.x + 2, 30, monument.pos.z, w);
    expect(hit.targetId).toBe(monument.id);
    expect(hit.point.y).toBeCloseTo(3, 1);
  });
  it('sur la baguette, elle reste au sommet', () => {
    expect(fall(monument.pos.x, 30, monument.pos.z, w).point.y).toBeCloseTo(14, 1);
  });
  it('s’arrête sur la vasque d’une fontaine', () => {
    const f = w.fountains[0];
    const hit = fall(f.x + 1, 20, f.z, w);
    expect(hit.targetId).toBeNull();
    expect(hit.point.y).toBeCloseTo(0.57, 2);
  });
});

describe('fontaine', () => {
  it('un passage bas à vitesse de croisière rend au moins une fiente', () => {
    const fountains = [{ x: 0, y: 0, z: 0 }];
    let s = createGame({ ...empty, fountains });
    s = { ...s, ammo: 0, pigeon: { pos: { x: 1, y: 2.5, z: 8 }, yaw: 0, speed: 10 } };
    for (let i = 0; i < 96; i++) s = stepGame(s, idle, 1 / 60);
    expect(s.ammo).toBeGreaterThanOrEqual(1);
  });
});
