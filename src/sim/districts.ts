import { FLIGHT } from './flight';
import type { Mover } from './traffic';
import type { TargetKind, World } from './types';
import { RIVER } from './weather';
import { SIZES } from './world';

/** Un îlot tous les 40 m ; les rues passent entre eux. */
const PITCH = 40;

/** Places à monument, loin les unes des autres. */
const MONUMENTS = ['260,260', '-260,260', '260,-260', '-260,-260', '380,20', '-380,20', '20,380', '20,-380'];

/** Hasard reproductible : serveur et joueurs bâtissent la même ville. */
const chance = (x: number, z: number, salt: number) => {
  let h = Math.imul(x + 1013, 374761393) ^ Math.imul(z + 2027, 668265263) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
};

/** Remplit la ville autour du centre, jusqu'aux bords. */
export function addDistricts(w: World) {
  const movers = w.movers!;
  const target = (kind: TargetKind, x: number, z: number) =>
    w.targets.push({ id: w.targets.length, kind, pos: { x, y: 0, z }, ...SIZES[kind] });
  const mover = (kind: TargetKind, loop: Mover['loop'], speed: number, offset: number) =>
    movers.push({ id: 1000 + movers.length, kind, loop, speed, offset });
  const around = (x: number, z: number, r: number): Mover['loop'] =>
    [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];

  const last = Math.floor(FLIGHT.halfSize / PITCH) * PITCH - PITCH / 2;
  for (let x = -last; x <= last; x += PITCH) {
    for (let z = -last; z <= last; z += PITCH) {
      const out = Math.max(Math.abs(x), Math.abs(z));
      if (out <= 60) continue; // le centre est déjà bâti
      if (Math.abs(z - RIVER.z) <= RIVER.half + 12) continue;
      const roll = chance(x, z, 1), shift = Math.floor(chance(x, z, 2) * 100);

      if (MONUMENTS.includes(`${x},${z}`)) {
        w.lawns!.push({ x, y: 0, z });
        target('monument', x, z);
        for (let i = 0; i < 2; i++) mover('personne', around(x, z, 14), 1.6, shift + i * 56);
      } else if (roll < 0.17) {
        // Un parc : arbres, promeneurs, un chien, et de quoi boire ou picorer.
        w.lawns!.push({ x, y: 0, z });
        for (const sx of [-9, 9]) for (const sz of [-9, 9]) target('arbre', x + sx, z + sz);
        for (let i = 0; i < 2; i++) mover('personne', around(x, z, 14), 1.4, shift + i * 56);
        mover('chien', around(x, z, 5), 3, shift);
        (chance(x, z, 3) < 0.5 ? w.fountains : w.crumbs).push({ x, y: 0, z });
      } else {
        if (out > 220 && roll < 0.55) {
          // Faubourg : quatre petites maisons sur une pelouse.
          w.lawns!.push({ x, y: 0, z });
          for (const sx of [-6.5, 6.5]) {
            for (const sz of [-6.5, 6.5]) {
              w.buildings.push({ x: x + sx, z: z + sz, w: 9, d: 9, h: 8 + Math.floor(chance(x + sx, z + sz, 4) * 4) });
            }
          }
        } else {
          // Plus on est près du centre, plus les tours montent.
          const tallest = out < 200 ? 27 : 16;
          w.buildings.push({ x, z, w: 24, d: 24, h: 8 + Math.floor(chance(x, z, 4) * tallest) });
        }
        mover('personne', around(x, z, 14), 1.7, shift);
      }

      // Des voitures tournent autour d'un îlot sur trois, hors du centre et de la berge.
      // La voie intérieure de chaque îlot est à part : deux circuits ne se croisent jamais.
      if (out >= 140 && z !== -100 && chance(x, z, 5) < 0.34) {
        for (let i = 0; i < 2; i++) mover('voiture', around(x, z, 18), 8, shift + i * 72);
      }
    }
  }
}
