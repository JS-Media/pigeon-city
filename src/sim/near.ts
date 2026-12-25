import { loopBounds } from './traffic';
import type { World } from './types';

/** Marge autour d'une goutte : la taille de la plus grosse cible, et le pas suivant. */
export const DROP_REACH = 8;

/** La partie de la ville à moins de `r` de (x, z) : inutile de tester le reste. */
export function nearby(w: World, x: number, z: number, r: number): World {
  return {
    buildings: w.buildings.filter((b) => Math.abs(x - b.x) <= b.w / 2 + r && Math.abs(z - b.z) <= b.d / 2 + r),
    targets: w.targets.filter((t) => Math.abs(x - t.pos.x) <= t.radius + r && Math.abs(z - t.pos.z) <= t.radius + r),
    fountains: w.fountains.filter((f) => Math.abs(x - f.x) <= r + 2 && Math.abs(z - f.z) <= r + 2),
    crumbs: [],
    movers: w.movers?.filter((m) => {
      const [x0, z0, x1, z1] = loopBounds(m.loop);
      return x >= x0 - r - 2 && x <= x1 + r + 2 && z >= z0 - r - 2 && z <= z1 + r + 2;
    }),
  };
}
