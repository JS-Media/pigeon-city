import type { Controls, Pigeon } from './types';

export const FLIGHT = {
  minSpeed: 4, cruise: 10, maxSpeed: 22, accel: 8, turnRate: 2,
  climbRate: 7, minY: 0.5, maxY: 80, halfSize: 500,
} as const;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function stepFlight(p: Pigeon, c: Controls, dt: number): Pigeon {
  const yaw = p.yaw + c.turn * FLIGHT.turnRate * dt;
  const speed = clamp(p.speed + c.throttle * FLIGHT.accel * dt, FLIGHT.minSpeed, FLIGHT.maxSpeed);
  const edge = FLIGHT.halfSize;
  return {
    pos: {
      x: clamp(p.pos.x - Math.sin(yaw) * speed * dt, -edge, edge),
      y: clamp(p.pos.y + c.climb * FLIGHT.climbRate * dt, FLIGHT.minY, FLIGHT.maxY),
      z: clamp(p.pos.z - Math.cos(yaw) * speed * dt, -edge, edge),
    },
    yaw,
    speed,
  };
}
