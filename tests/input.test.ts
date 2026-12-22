import { describe, expect, it } from 'vitest';
import { createInput } from '../src/input';

function setup() {
  const t = new EventTarget();
  const input = createInput(t);
  const send = (type: string, props: object = {}) =>
    t.dispatchEvent(Object.assign(new Event(type), props));
  return { input, send };
}

describe('createInput', () => {
  it('tourne à gauche tant que KeyA est enfoncée', () => {
    const { input, send } = setup();
    send('keydown', { code: 'KeyA' });
    expect(input.read().turn).toBe(1);
    send('keyup', { code: 'KeyA' });
    expect(input.read().turn).toBe(0);
  });
  it('tourne à droite avec KeyD', () => {
    const { input, send } = setup();
    send('keydown', { code: 'KeyD' });
    expect(input.read().turn).toBe(-1);
  });
  it('relâche tout quand la fenêtre perd le focus', () => {
    const { input, send } = setup();
    for (const code of ['KeyW', 'KeyA', 'Space', 'KeyE']) send('keydown', { code });
    send('blur');
    expect(input.read()).toEqual({ turn: 0, throttle: 0, climb: 0, drop: false });
  });
  it('ne perd pas un clic bref', () => {
    const { input, send } = setup();
    send('pointerdown', { button: 0, pointerType: 'mouse' });
    send('pointerup', { button: 0, pointerType: 'mouse' });
    expect(input.read().drop).toBe(true);
    expect(input.read().drop).toBe(false);
  });
});
