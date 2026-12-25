import { describe, expect, it } from 'vitest';
import { FLIGHT, stepFlight } from '../src/sim/flight';
import type { Controls, Pigeon } from '../src/sim/types';

const p: Pigeon = { pos: { x: 0, y: 20, z: 0 }, yaw: 0, speed: 10 };
const idle: Controls = { turn: 0, throttle: 0, climb: 0, drop: false };

function run(c: Partial<Controls>, seconds: number): Pigeon {
  let s = p;
  for (let i = 0; i < seconds * 60; i++) s = stepFlight(s, { ...idle, ...c }, 1 / 60);
  return s;
}

describe('stepFlight', () => {
  it('avance vers -z sans modifier l’entrée', () => {
    const n = stepFlight(p, idle, 1);
    expect(n.pos.x).toBeCloseTo(0);
    expect(n.pos.y).toBeCloseTo(20);
    expect(n.pos.z).toBeCloseTo(-10);
    expect(p.pos.z).toBe(0);
  });
  it('tourne à gauche', () => {
    expect(stepFlight(p, { ...idle, turn: 1 }, 0.5).yaw).toBeCloseTo(1);
  });
  it('borne la vitesse', () => {
    expect(run({ throttle: 1 }, 10).speed).toBe(FLIGHT.maxSpeed);
    expect(run({ throttle: -1 }, 10).speed).toBe(FLIGHT.minSpeed);
  });
  it('borne l’altitude', () => {
    expect(run({ climb: -1 }, 10).pos.y).toBe(0.5);
    expect(run({ climb: 1 }, 20).pos.y).toBe(80);
  });
  it('reste dans le quartier', () => {
    const s = run({}, 60);
    expect(Math.abs(s.pos.z)).toBeLessThanOrEqual(500);
    expect(s.speed).toBeGreaterThan(0);
  });
});
