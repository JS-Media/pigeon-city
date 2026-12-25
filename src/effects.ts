import type { GameState } from './sim/game';
import type { Scored } from './sim/score';
import type { Vec3 } from './sim/types';

/** Ce qui vient de se passer, pour le son et les effets à l'image. */
export type Effect =
  | { t: 'drop'; pos: Vec3 }
  | { t: 'splat'; pos: Vec3; kind: Scored | null } // null : par terre
  | { t: 'score'; points: number }
  | { t: 'crumbs' };

export function detectEffects(before: GameState, after: GameState): Effect[] {
  const out: Effect[] = [];
  if (after.cooldown > before.cooldown) out.push({ t: 'drop', pos: after.pigeon.pos });
  if (after.splats !== before.splats) {
    const old = new Set(before.splats);
    for (const { point, targetId } of after.splats.filter((s) => !old.has(s))) {
      const target = targetId === null ? undefined
        : after.world.targets.find((t) => t.id === targetId) ?? after.world.movers?.find((m) => m.id === targetId);
      out.push({ t: 'splat', pos: point, kind: target?.kind ?? (point.y > 0.6 ? 'immeuble' : null) });
    }
  }
  if (after.events !== before.events) {
    const old = new Set(before.events);
    for (const e of after.events) if (!old.has(e) && e.points > 0) out.push({ t: 'score', points: e.points });
  }
  if (after.crumbTimers.some((t, i) => t > 0 && before.crumbTimers[i] === 0)) out.push({ t: 'crumbs' });
  return out;
}

/** Les effets à jouer à cette image ; `gap` : secondes depuis la précédente. */
export function freshEffects(before: GameState, after: GameState, gap: number): Effect[] {
  // Au retour d'un onglet masqué, tout rejouer d'un coup ferait un vacarme.
  return gap > 0.5 ? [] : detectEffects(before, after).slice(-6);
}
