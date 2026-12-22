import { createInput } from './input';
import { createHud } from './render/hud';
import { interpolate } from './render/interpolate';
import { createScene } from './render/scene';
import { createGame, stepGame } from './sim/game';

const STEP = 1 / 60;

let state = createGame();
let previous = state;
const input = createInput(window);
const scene = createScene(document.querySelector<HTMLCanvasElement>('#game')!, state);
const hud = createHud(document.querySelector<HTMLElement>('#hud')!);
window.addEventListener('resize', scene.resize);

let last = performance.now();
let pending = 0;
function frame(now: number) {
  // Après un onglet masqué, on ne rattrape pas le temps perdu.
  const dt = Math.min(Math.max(0, (now - last) / 1000), 0.1);
  last = now;
  pending += dt;
  while (pending >= STEP) {
    previous = state;
    state = stepGame(state, input.read(), STEP);
    pending -= STEP;
  }
  scene.render(interpolate(previous, state, pending / STEP, STEP), dt);
  hud.update(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
