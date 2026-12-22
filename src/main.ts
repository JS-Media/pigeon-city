import { createInput, mergeControls } from './input';
import { createHud } from './render/hud';
import { interpolate } from './render/interpolate';
import { createScene } from './render/scene';
import { createGame, skipWeather, stepGame } from './sim/game';
import { createTouchControls } from './touch';

const STEP = 1 / 60;

let state = createGame();
let previous = state;
const input = createInput(window);
const element = (id: string) => document.getElementById(id)!;
const knob = element('knob');
const touch = createTouchControls(
  { stick: element('stick'), up: element('up'), down: element('down'), drop: element('drop') },
  window,
  (x, y) => (knob.style.transform = `translate(${x}px, ${y}px)`),
);

// Les commandes tactiles apparaissent sur téléphone, ou au premier contact du doigt.
const useTouch = () => document.body.classList.add('touch');
if (window.matchMedia('(pointer: coarse)').matches) useTouch();
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') useTouch();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
const scene = createScene(document.querySelector<HTMLCanvasElement>('#game')!, state);
const hud = createHud(document.querySelector<HTMLElement>('#hud')!);
window.addEventListener('resize', scene.resize);

// Pour les essais : passer à la météo suivante.
const nextWeather = () => (state = skipWeather(state));
const chip = document.querySelector<HTMLElement>('[data-weather]')!;
chip.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); // ne pas lâcher une fiente en même temps
  nextWeather();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Semicolon' && !e.repeat) nextWeather(); // touche M sur AZERTY
});

let last = performance.now();
let pending = 0;
function frame(now: number) {
  // Après un onglet masqué, on ne rattrape pas le temps perdu.
  const dt = Math.min(Math.max(0, (now - last) / 1000), 0.1);
  last = now;
  pending += dt;
  while (pending >= STEP) {
    previous = state;
    state = stepGame(state, mergeControls(input.read(), touch.read()), STEP);
    pending -= STEP;
  }
  scene.render(interpolate(previous, state, pending / STEP, STEP), dt);
  hud.update(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
