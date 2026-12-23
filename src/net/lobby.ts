import type { connect } from './client';

const NAME_KEY = 'pigeon-city:pseudo';

const remember = (name?: string) => {
  try {
    if (name !== undefined) localStorage.setItem(NAME_KEY, name);
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
};

/** Écrans du salon : entrée, liste des joueurs, chrono, classement. */
export function createLobby(root: HTMLElement, session: ReturnType<typeof connect>) {
  root.innerHTML = `
    <form class="sheet" data-entry hidden>
      <b>Jouer à plusieurs</b>
      <input data-name maxlength="16" placeholder="Ton pseudo" autocomplete="off">
      <button type="button" data-create>Créer un salon</button>
      <div class="row">
        <input data-code maxlength="4" placeholder="Code" autocomplete="off" autocapitalize="characters">
        <button type="submit">Rejoindre</button>
      </div>
      <div class="error" data-error></div>
      <button type="button" class="quiet" data-close>Retour au jeu</button>
    </form>
    <div class="room" data-room hidden>
      <div>Salon <b data-salon></b> · <span data-clock></span></div>
      <ul data-players></ul>
      <div class="row">
        <button type="button" data-start>Commencer</button>
        <button type="button" class="quiet" data-leave>Quitter</button>
      </div>
    </div>
    <div class="sheet" data-end hidden>
      <b>Classement</b>
      <ol data-ranking></ol>
      <button type="button" data-again>Rejouer</button>
      <button type="button" class="quiet" data-dismiss>Fermer</button>
    </div>`;
  const $ = <T extends HTMLElement = HTMLElement>(key: string) => root.querySelector<T>(`[data-${key}]`)!;
  const name = $<HTMLInputElement>('name'), code = $<HTMLInputElement>('code');
  let wanted = false; // l'écran d'entrée est demandé
  let dismissed: unknown = null; // classement déjà fermé
  let drawn = '';
  let reopened: unknown = null; // perte de connexion déjà signalée
  name.value = remember();

  // Un appui sur ces écrans ne doit pas lâcher de fiente.
  root.addEventListener('pointerdown', (e) => e.stopPropagation());
  const enter = (create: boolean) => {
    remember(name.value);
    (document.activeElement as HTMLElement | null)?.blur();
    session.enter(create ? { t: 'create', name: name.value } : { t: 'join', code: code.value.trim(), name: name.value });
  };
  $('entry').addEventListener('submit', (e) => {
    e.preventDefault();
    enter(false);
  });
  $('create').addEventListener('click', () => enter(true));
  $('close').addEventListener('click', () => {
    wanted = false;
    if (session.view.status === 'connecting') session.leave();
  });
  $('start').addEventListener('click', () => session.start());
  $('again').addEventListener('click', () => session.start());
  $('dismiss').addEventListener('click', () => (dismissed = session.view.ranking));
  $('leave').addEventListener('click', () => session.leave());

  const list = (el: HTMLElement, rows: string[]) =>
    el.replaceChildren(...rows.map((text) => Object.assign(document.createElement('li'), { textContent: text })));

  return {
    open() {
      wanted = true;
    },
    update() {
      const v = session.view;
      if (v.status === 'in') wanted = false;
      if (v.lost && v !== reopened) {
        reopened = v;
        wanted = true;
        code.value = v.lost;
      }
      const host = v.players.find((p) => p.id === v.me)?.host ?? false;
      const clock = v.phase === 'lobby' ? (host ? 'à toi de lancer' : 'en attente')
        : v.phase === 'ended' ? 'terminé'
          : `${Math.floor(v.left / 60)}:${String(Math.floor(v.left % 60)).padStart(2, '0')}`;
      const key = JSON.stringify([wanted, v, clock, v.ranking === dismissed]);
      if (key === drawn) return;
      drawn = key;
      document.body.classList.toggle('online', v.status === 'in');
      $('entry').hidden = !wanted;
      $('error').textContent = v.status === 'connecting' ? 'Connexion…' : v.error;
      $('room').hidden = v.status !== 'in';
      $('salon').textContent = v.code;
      $('clock').textContent = clock;
      // En jeu, seulement les trois premiers et moi, pour dégager l'écran.
      const ranked = [...v.players].sort((a, b) => b.score - a.score)
        .map((p, i) => ({ p, text: `${i + 1}. ${p.name}${p.id === v.me ? ' (toi)' : ''} : ${p.score}` }))
        .filter(({ p }, i) => v.phase !== 'playing' || i < 3 || p.id === v.me);
      list($('players'), ranked.map((r) => r.text));
      $('start').hidden = !host || v.phase === 'playing';
      $('end').hidden = v.status !== 'in' || v.phase !== 'ended' || !v.ranking || v.ranking === dismissed;
      list($('ranking'), (v.ranking ?? []).map((p) => `${p.name} : ${p.score} points`));
      $('again').hidden = !host;
    },
  };
}
