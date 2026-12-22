import type { Vec3 } from './types';

export const WEATHERS = ['soleil', 'vent', 'pluie', 'feuilles', 'neige'] as const;
export type WeatherKind = (typeof WEATHERS)[number];

export const PERIOD = 40;
const FADE = 4;

/** Accélération appliquée aux tirs, en m/s². */
const STRENGTH: Record<WeatherKind, number> = { soleil: 0, vent: 3.5, pluie: 1.2, feuilles: 2, neige: 0.8 };

/** Rivière au nord du quartier : centre en z et demi-largeur. */
export const RIVER = { z: -130, half: 9 } as const;

export interface Weather { kind: WeatherKind; previous: WeatherKind; blend: number; wind: Vec3 }

const kindOf = (n: number): WeatherKind => WEATHERS[n % WEATHERS.length];

const windOf = (n: number) => {
  const angle = n * 2.4; // direction différente à chaque période
  const force = STRENGTH[kindOf(n)];
  return { x: Math.cos(angle) * force, z: Math.sin(angle) * force };
};

export function weatherAt(at: number): Weather {
  // L'affichage interpolé peut demander un instant juste avant le départ.
  const time = Math.max(0, at);
  const n = Math.floor(time / PERIOD);
  const last = Math.max(0, n - 1);
  const blend = n === 0 ? 1 : Math.min(1, (time - n * PERIOD) / FADE);
  const a = windOf(last), b = windOf(n);
  return {
    kind: kindOf(n),
    previous: kindOf(last),
    blend,
    wind: { x: a.x + (b.x - a.x) * blend, y: 0, z: a.z + (b.z - a.z) * blend },
  };
}

/** Présence d'un type de temps, de 0 à 1, fondu compris. */
export function amount(w: Weather, kind: WeatherKind): number {
  if (w.kind === w.previous) return w.kind === kind ? 1 : 0;
  return (w.kind === kind ? w.blend : 0) + (w.previous === kind ? 1 - w.blend : 0);
}
