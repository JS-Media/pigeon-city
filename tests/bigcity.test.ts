import { describe, expect, it } from 'vitest';
import { FLIGHT } from '../src/sim/flight';
import { nearby } from '../src/sim/near';
import { liveWorld, moverPose } from '../src/sim/traffic';
import { RIVER } from '../src/sim/weather';
import { createTestWorld } from '../src/sim/world';

const w = createTestWorld();

describe('grande ville', () => {
  it('fait un kilomètre et est bâtie jusqu’aux bords', () => {
    expect(FLIGHT.halfSize).toBe(500);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const corner = nearby(w, sx * 440, sz * 440, 50);
      expect(corner.buildings.length + corner.targets.length).toBeGreaterThan(0);
      expect(corner.movers!.length).toBeGreaterThan(0);
    }
    expect(w.buildings.length).toBeGreaterThan(400);
    expect(w.fountains.length).toBeGreaterThan(15);
    expect(w.targets.filter((t) => t.kind === 'monument').length).toBeGreaterThan(4);
    expect(w.targets.length).toBeLessThan(1000); // les identifiants des mobiles commencent à 1000
  });
  it('est la même à chaque fois (serveur et joueurs)', () => {
    expect(createTestWorld()).toEqual(w);
  });
  it('laisse la rivière libre', () => {
    for (const b of w.buildings) expect(Math.abs(b.z - RIVER.z) - b.d / 2).toBeGreaterThan(RIVER.half);
  });
  it('ne garde près d’un point que ce qui peut y être touché, sans rien oublier', () => {
    const [x, z] = [220, -300];
    const local = nearby(w, x, z, 30);
    expect(local.targets.length + local.movers!.length).toBeLessThan(60);
    const close = (list: ReturnType<typeof liveWorld>['targets']) =>
      list.filter((t) => Math.hypot(t.pos.x - x, t.pos.z - z) < 30).map((t) => t.id).sort();
    for (const time of [0, 33, 210]) {
      expect(close(liveWorld(local, {}, time).targets)).toEqual(close(liveWorld(w, {}, time).targets));
    }
    expect(w.movers!.every((m) => moverPose(m, undefined, 5).pos.y === 0)).toBe(true);
  });
});
