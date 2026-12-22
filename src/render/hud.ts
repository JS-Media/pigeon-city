import { RULES, type GameState } from '../sim/game';

export function createHud(root: HTMLElement): { update(state: GameState): void } {
  root.innerHTML = `
    <div class="panel score">
      <div>Fientes : <b data-ammo></b></div>
      <div class="bar"><i data-bar></i></div>
      <div>Cibles touchées : <b data-hits></b></div>
    </div>
    <div class="panel help touch-help">
      Joystick : tourner et vitesse · ▲ ▼ : altitude<br>
      Vole bas sur les miettes et les fontaines pour recharger
    </div>
    <div class="panel help keys-help">
      Z / S : accélérer, freiner · Q / D : tourner · Espace / Maj : monter, descendre<br>
      Clic ou E : lâcher · Vole bas sur les miettes et les fontaines pour recharger
    </div>`;
  const ammo = root.querySelector<HTMLElement>('[data-ammo]')!;
  const bar = root.querySelector<HTMLElement>('[data-bar]')!;
  const hits = root.querySelector<HTMLElement>('[data-hits]')!;
  return {
    update(s) {
      ammo.textContent = `${Math.floor(s.ammo)} / ${RULES.maxAmmo}`;
      bar.style.width = `${(s.ammo / RULES.maxAmmo) * 100}%`;
      hits.textContent = String(s.hits);
    },
  };
}
