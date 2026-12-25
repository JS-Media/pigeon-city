import { RULES, type GameState } from '../sim/game';
import { multiplier, type Scored } from '../sim/score';
import { weatherAt, type WeatherKind } from '../sim/weather';

const WEATHER: Record<WeatherKind, string> = {
  soleil: '☀️ Soleil', vent: '💨 Vent', pluie: '🌧️ Pluie', feuilles: '🍂 Automne', neige: '❄️ Neige',
};

const NAMES: Record<Scored, string> = {
  immeuble: 'Immeuble', arbre: 'Arbre', monument: 'Monument',
  voiture: 'Voiture', personne: 'Passant', chien: 'Chien',
};

export function createHud(root: HTMLElement): { update(state: GameState): void } {
  root.innerHTML = `
    <div class="popups" data-popups></div>
    <div class="panel score">
      <div class="total"><b data-score></b> points <span data-combo></span></div>
      <div>Fientes : <b data-ammo></b></div>
      <div class="bar"><i data-bar></i></div>
      <div>Cibles touchées : <b data-hits></b></div>
      <button type="button" class="weather" data-weather><span data-kind></span> <i data-arrow>↑</i></button>
      <button type="button" class="weather" data-multi>👥 Jouer à plusieurs</button>
      <button type="button" class="weather" data-sound aria-label="Son">🔊 Son</button>
    </div>
    <div class="panel help touch-help">
      Joystick : tourner et vitesse · ▲ ▼ : altitude<br>
      Les cibles qui bougent valent double<br>
      Vole bas sur les miettes, les fontaines ou la rivière pour recharger
    </div>
    <div class="panel help keys-help">
      Z / S : accélérer, freiner · Q / D : tourner · Espace / Maj : monter, descendre<br>
      Clic ou E : lâcher · Les cibles qui bougent valent double<br> Vole bas sur les miettes, les fontaines ou la rivière pour recharger
    </div>`;
  const ammo = root.querySelector<HTMLElement>('[data-ammo]')!;
  const bar = root.querySelector<HTMLElement>('[data-bar]')!;
  const hits = root.querySelector<HTMLElement>('[data-hits]')!;
  const score = root.querySelector<HTMLElement>('[data-score]')!;
  const combo = root.querySelector<HTMLElement>('[data-combo]')!;
  const popups = root.querySelector<HTMLElement>('[data-popups]')!;
  let shown = '';
  const kind = root.querySelector<HTMLElement>('[data-kind]')!;
  const arrow = root.querySelector<HTMLElement>('[data-arrow]')!;
  return {
    update(s) {
      const name = WEATHER[weatherAt(s.time + s.skip).kind];
      if (kind.textContent !== name) kind.textContent = name;
      // La flèche montre où le vent pousse, vu depuis le pigeon (haut = devant).
      const { x, z } = s.wind;
      const force = Math.hypot(x, z);
      arrow.style.visibility = force > 0.1 ? 'visible' : 'hidden';
      const sin = Math.sin(s.pigeon.yaw), cos = Math.cos(s.pigeon.yaw);
      const angle = Math.atan2(x * cos - z * sin, -x * sin - z * cos);
      arrow.style.transform = `rotate(${angle}rad) scale(${0.8 + force / 5})`;
      score.textContent = String(s.score);
      const mult = s.time <= s.combo.until ? multiplier(s.combo.count) : 1;
      combo.textContent = mult > 1 ? `×${String(mult).replace('.', ',')}` : '';
      const text = s.events.filter((e) => s.time - e.at < 2)
        .map((e) => (e.points ? `+${e.points} ${NAMES[e.kind]} !` : `${NAMES[e.kind]} déjà repeint`))
        .join('\n');
      if (text !== shown) popups.textContent = shown = text;
      ammo.textContent = `${Math.floor(s.ammo)} / ${RULES.maxAmmo}`;
      bar.style.width = `${(s.ammo / RULES.maxAmmo) * 100}%`;
      hits.textContent = String(s.hits);
    },
  };
}
