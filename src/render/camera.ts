import type { Vec3 } from '../sim/types';

export const CAMERA = { fov: 65, back: 7, up: 3 } as const;

/** Champ vertical : élargi en portrait pour garder de la vue sur les côtés. */
export function fovFor(aspect: number): number {
  const needed = (2 * Math.atan(Math.tan((25 * Math.PI) / 180) / aspect) * 180) / Math.PI;
  return Math.min(90, Math.max(CAMERA.fov, needed));
}

const REST = Math.atan2(4.5, 13);
const MARGIN = (22 * Math.PI) / 180;

const below = (from: Vec3, to: Vec3) =>
  Math.atan2(from.y - to.y, Math.hypot(to.x - from.x, to.z - from.z));

/** Inclinaison vers le bas qui garde le pigeon et le point visé à l'écran. */
export function cameraPitch(camera: Vec3, pigeon: Vec3, aim: Vec3): number {
  const low = below(camera, aim);
  const high = below(camera, pigeon);
  return Math.max(REST, Math.min(low - MARGIN, (low + high) / 2));
}
