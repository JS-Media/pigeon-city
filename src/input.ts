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
    if (!USED.has(code)) return;
    e.preventDefault();
    held.add(code);
    if (code === 'KeyE' && !repeat) tapped = true;
  });
  target.addEventListener('keyup', (e) => held.delete((e as KeyboardEvent).code));
  target.addEventListener('mousedown', (e) => {
    if ((e as MouseEvent).button !== 0) return;
    held.add('Mouse0');
    tapped = true;
  });
  target.addEventListener('mouseup', (e) => {
    if ((e as MouseEvent).button === 0) held.delete('Mouse0');
  });
  target.addEventListener('blur', () => {
    held.clear();
    tapped = false;
  });

  const axis = (plus: string[], minus: string[]) =>
    (Number(plus.some((k) => held.has(k))) - Number(minus.some((k) => held.has(k)))) as -1 | 0 | 1;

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
