import { describe, expect, it } from 'vitest';
import { createInput, mergeControls } from '../src/input';
import { fovFor } from '../src/render/camera';
import { createTouchControls, joystickAxes } from '../src/touch';

const event = (type: string, props: object = {}) =>
  Object.assign(new Event(type), { pointerType: 'touch', ...props });
const none = { turn: 0, throttle: 0, climb: 0, drop: false };

function setup() {
  const stick = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 120, height: 120 }),
  });
  const up = new EventTarget(), down = new EventTarget(), drop = new EventTarget();
  const page = new EventTarget();
  const touch = createTouchControls({ stick, up, down, drop }, page);
  return { stick, up, down, drop, page, touch };
}

describe('joystickAxes', () => {
  it('a une zone morte au centre', () => {
    expect(joystickAxes(5, -5, 60)).toEqual({ turn: 0, throttle: 0 });
  });
  it('gauche tourne à gauche, haut accélère', () => {
    expect(joystickAxes(-60, 0, 60)).toEqual({ turn: 1, throttle: 0 });
    expect(joystickAxes(0, -60, 60)).toEqual({ turn: 0, throttle: 1 });
  });
  it('dose le virage et reste borné', () => {
    const half = joystickAxes(30, 0, 60).turn;
    expect(half).toBeLessThan(0);
    expect(half).toBeGreaterThan(-1);
    expect(joystickAxes(500, 500, 60)).toEqual({ turn: -1, throttle: -1 });
  });
});

describe('createTouchControls', () => {
  it('suit le doigt sur le joystick puis revient au centre', () => {
    const { stick, touch } = setup();
    stick.dispatchEvent(event('pointerdown', { pointerId: 1, clientX: 0, clientY: 60 }));
    expect(touch.read().turn).toBe(1);
    stick.dispatchEvent(event('pointermove', { pointerId: 1, clientX: 120, clientY: 60 }));
    expect(touch.read().turn).toBe(-1);
    stick.dispatchEvent(event('pointerup', { pointerId: 1 }));
    expect(touch.read()).toEqual(none);
  });
  it('ignore un second doigt sur le joystick', () => {
    const { stick, touch } = setup();
    stick.dispatchEvent(event('pointerdown', { pointerId: 1, clientX: 0, clientY: 60 }));
    stick.dispatchEvent(event('pointermove', { pointerId: 2, clientX: 120, clientY: 60 }));
    expect(touch.read().turn).toBe(1);
  });
  it('monte, descend et tire avec plusieurs doigts', () => {
    const { up, down, drop, touch } = setup();
    up.dispatchEvent(event('pointerdown', { pointerId: 2 }));
    drop.dispatchEvent(event('pointerdown', { pointerId: 3 }));
    expect(touch.read()).toMatchObject({ climb: 1, drop: true });
    up.dispatchEvent(event('pointercancel', { pointerId: 2 }));
    drop.dispatchEvent(event('pointerup', { pointerId: 3 }));
    down.dispatchEvent(event('pointerdown', { pointerId: 4 }));
    expect(touch.read()).toMatchObject({ climb: -1, drop: false });
  });
  it('ne perd pas un appui bref et relâche tout hors focus', () => {
    const { up, drop, page, touch } = setup();
    drop.dispatchEvent(event('pointerdown', { pointerId: 1 }));
    drop.dispatchEvent(event('pointerup', { pointerId: 1 }));
    expect(touch.read().drop).toBe(true);
    up.dispatchEvent(event('pointerdown', { pointerId: 2 }));
    page.dispatchEvent(new Event('blur'));
    expect(touch.read()).toEqual(none);
  });
});

describe('clavier et tactile ensemble', () => {
  it('toucher l’écran hors des boutons ne tire pas', () => {
    const page = new EventTarget();
    const input = createInput(page);
    page.dispatchEvent(event('pointerdown', { button: 0 }));
    page.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0 }));
    expect(input.read().drop).toBe(false);
  });
  it('additionne sans dépasser les bornes', () => {
    expect(mergeControls(
      { turn: 1, throttle: 0, climb: -1, drop: false },
      { turn: 0.5, throttle: -0.4, climb: 0, drop: true },
    )).toEqual({ turn: 1, throttle: -0.4, climb: -1, drop: true });
  });
});

describe('fovFor', () => {
  it('garde 65° en paysage', () => {
    expect(fovFor(16 / 9)).toBe(65);
  });
  it('élargit en portrait pour voir sur les côtés', () => {
    const fov = fovFor(390 / 844);
    const horizontal = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (390 / 844)) * (180 / Math.PI);
    expect(fov).toBeLessThanOrEqual(90);
    expect(horizontal).toBeGreaterThan(45);
  });
});
