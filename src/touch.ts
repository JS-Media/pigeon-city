import type { Controls } from './sim/types';

const DEAD = 0.2;

/** Décalage du doigt par rapport au centre du joystick → virage et vitesse. */
export function joystickAxes(dx: number, dy: number, radius: number): { turn: number; throttle: number } {
  const axis = (v: number) => {
    const n = Math.min(1, Math.abs(v) / radius);
    return n <= DEAD ? 0 : Math.sign(v) * ((n - DEAD) / (1 - DEAD));
  };
  // Écran : x vers la droite, y vers le bas. « 0 - » évite le -0.
  return { turn: 0 - axis(dx), throttle: 0 - axis(dy) };
}

export interface TouchElements {
  stick: EventTarget & { getBoundingClientRect(): { left: number; top: number; width: number; height: number } };
  up: EventTarget;
  down: EventTarget;
  drop: EventTarget;
}

export function createTouchControls(
  els: TouchElements, page: EventTarget, onStick?: (x: number, y: number) => void,
): { read(): Controls } {
  let finger: number | null = null;
  let axes = { turn: 0, throttle: 0 };
  let tapped = false;
  const held = { up: new Set<number>(), down: new Set<number>(), drop: new Set<number>() };

  const capture = (e: Event) => {
    e.preventDefault();
    const target = e.target as Element | null;
    target?.setPointerCapture?.((e as PointerEvent).pointerId);
  };
  const center = () => {
    finger = null;
    axes = { turn: 0, throttle: 0 };
    onStick?.(0, 0);
  };
  const move = (e: Event) => {
    const { pointerId, clientX, clientY } = e as PointerEvent;
    if (pointerId !== finger) return;
    const r = els.stick.getBoundingClientRect();
    const radius = r.width / 2;
    const dx = clientX - r.left - radius, dy = clientY - r.top - r.height / 2;
    axes = joystickAxes(dx, dy, radius);
    const shrink = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
    onStick?.(dx * shrink, dy * shrink);
  };

  els.stick.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    capture(e);
    finger = (e as PointerEvent).pointerId;
    move(e);
  });
  els.stick.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    els.stick.addEventListener(type, (e) => {
      if ((e as PointerEvent).pointerId === finger) center();
    });
  }

  for (const name of ['up', 'down', 'drop'] as const) {
    els[name].addEventListener('pointerdown', (e) => {
      capture(e);
      held[name].add((e as PointerEvent).pointerId);
      if (name === 'drop') tapped = true;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      els[name].addEventListener(type, (e) => held[name].delete((e as PointerEvent).pointerId));
    }
  }

  page.addEventListener('blur', () => {
    center();
    for (const set of Object.values(held)) set.clear();
    tapped = false;
  });

  return {
    read() {
      const drop = tapped || held.drop.size > 0;
      tapped = false;
      return {
        ...axes,
        climb: Number(held.up.size > 0) - Number(held.down.size > 0),
        drop,
      };
    },
  };
}
