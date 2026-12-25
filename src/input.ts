import type { Controls } from './sim/types';

const USED = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'KeyE',
]);

export function createInput(target: EventTarget): { read(): Controls } {
  const held = new Set<string>();
  let tapped = false; // tir demandé depuis la dernière lecture

  target.addEventListener('keydown', (e) => {
    const { code, repeat } = e as KeyboardEvent;
    // Dans un champ (pseudo, code du salon), le clavier sert à écrire.
    if (!USED.has(code) || (e.target as { tagName?: string } | null)?.tagName === 'INPUT') return;
    e.preventDefault();
    held.add(code);
    if (code === 'KeyE' && !repeat) tapped = true;
  });
  target.addEventListener('keyup', (e) => held.delete((e as KeyboardEvent).code));
  // Événements de pointeur : un doigt sur l'écran n'est pas un clic de souris.
  const isClick = (e: Event) => {
    const p = e as PointerEvent;
    return p.pointerType === 'mouse' && p.button === 0;
  };
  target.addEventListener('pointerdown', (e) => {
    if (!isClick(e)) return;
    held.add('Mouse0');
    tapped = true;
  });
  target.addEventListener('pointerup', (e) => {
    if (isClick(e)) held.delete('Mouse0');
  });
  target.addEventListener('blur', () => {
    held.clear();
    tapped = false;
  });

  const axis = (plus: string[], minus: string[]) =>
    Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)));

  return {
    read() {
      const drop = tapped || held.has('KeyE') || held.has('Mouse0');
      tapped = false;
      return {
        turn: axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']),
        throttle: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
        climb: axis(['Space'], ['ShiftLeft']),
        drop,
      };
    },
  };
}

/** Réunit clavier et tactile sans dépasser les bornes. */
export function mergeControls(a: Controls, b: Controls): Controls {
  const sum = (x: number, y: number) => Math.max(-1, Math.min(1, x + y));
  return {
    turn: sum(a.turn, b.turn),
    throttle: sum(a.throttle, b.throttle),
    climb: sum(a.climb, b.climb),
    drop: a.drop || b.drop,
  };
}
