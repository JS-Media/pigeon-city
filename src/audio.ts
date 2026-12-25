import type { Effect } from './effects';
import type { GameState } from './sim/game';
import type { Vec3 } from './sim/types';
import { amount, weatherAt } from './sim/weather';

const KEY = 'pigeon-city:muet';

const stored = (value?: boolean) => {
  try {
    if (value !== undefined) localStorage.setItem(KEY, value ? '1' : '');
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/** Bruitages fabriqués par le navigateur : aucun fichier à charger. */
export function createAudio() {
  let muted = stored();
  let ctx: AudioContext | null = null;
  let out: GainNode;
  let noise: AudioBuffer;
  let wind: GainNode, rain: GainNode;
  let nextFlap = 0;

  function loop(type: BiquadFilterType, frequency: number): GainNode {
    const source = ctx!.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = new BiquadFilterNode(ctx!, { type, frequency });
    const gain = new GainNode(ctx!, { gain: 0 });
    source.connect(filter).connect(gain).connect(out);
    source.start();
    return gain;
  }

  /** Un navigateur n'autorise le son qu'après un geste du joueur. */
  function unlock() {
    if (!ctx) {
      if (typeof AudioContext === 'undefined') return;
      ctx = new AudioContext();
      out = new GainNode(ctx, { gain: muted ? 0 : 0.6 });
      // Plusieurs bruits à la fois ne doivent pas saturer.
      out.connect(new DynamicsCompressorNode(ctx)).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      wind = loop('lowpass', 500);
      rain = loop('highpass', 2500);
    }
    // « suspended », ou « interrupted » sur iPhone après un verrouillage ou un appel.
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  }

  // Onglet ou application en arrière-plan : silence.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  });

  /** Une note qui glisse de `from` à `to` Hz. */
  function tone(type: OscillatorType, from: number, to: number, duration: number, volume: number, delay = 0) {
    const t = ctx!.currentTime + delay;
    const osc = new OscillatorNode(ctx!, { type });
    const gain = new GainNode(ctx!, { gain: 0 });
    osc.frequency.setValueAtTime(from, t);
    gain.gain.setValueAtTime(0, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  /** Un souffle filtré : ailes, splotch, coups de bec. */
  function burst(type: BiquadFilterType, from: number, to: number, duration: number, volume: number, delay = 0) {
    const t = ctx!.currentTime + delay;
    const source = new AudioBufferSourceNode(ctx!, { buffer: noise });
    const filter = new BiquadFilterNode(ctx!, { type, frequency: from });
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    const gain = new GainNode(ctx!, { gain: 0 });
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, Math.random() * 0.5, duration + 0.05);
  }

  function play(e: Effect, listener: Vec3) {
    if (!ctx || muted || ctx.state !== 'running') return;
    // Ce qui se passe loin s'entend moins, puis plus du tout.
    let volume = 1;
    if (e.t === 'splat') {
      const d = Math.hypot(e.pos.x - listener.x, e.pos.y - listener.y, e.pos.z - listener.z);
      if (d > 90) return;
      volume = 1 / (1 + d / 30);
    }
    switch (e.t) {
      case 'drop':
        tone('sine', 900, 260, 0.25, 0.25);
        break;
      case 'splat':
        burst('lowpass', 2500, 200, 0.22, 0.9 * volume);
        tone('sine', 180, 60, 0.15, 0.5 * volume);
        if (e.kind === 'voiture') {
          for (const f of [392, 494]) tone('square', f, f, 0.45, 0.16 * volume, 0.12);
        } else if (e.kind === 'chien') {
          for (const delay of [0.12, 0.34]) tone('sawtooth', 520, 240, 0.14, 0.35 * volume, delay);
        } else if (e.kind === 'personne') {
          tone('sawtooth', 300, 620, 0.18, 0.25 * volume, 0.12);
          tone('sawtooth', 620, 250, 0.3, 0.25 * volume, 0.3);
        }
        break;
      case 'score':
        [523, 659, 784, 1047].slice(0, e.points >= 50 ? 4 : 2)
          .forEach((f, i) => tone('triangle', f, f, 0.14, 0.3, 0.15 + i * 0.08));
        break;
      case 'crumbs':
        for (const delay of [0, 0.09, 0.18]) burst('bandpass', 1800, 900, 0.05, 0.5, delay);
        break;
    }
  }

  /** À chaque image : vent selon la vitesse, pluie, battements d'ailes. */
  function update(s: GameState) {
    if (!ctx || ctx.state !== 'running') return;
    const weather = weatherAt(s.time + s.skip);
    const force = Math.hypot(weather.wind.x, weather.wind.z);
    wind.gain.setTargetAtTime(0.02 + s.pigeon.speed * 0.006 + force * 0.04, ctx.currentTime, 0.3);
    rain.gain.setTargetAtTime(amount(weather, 'pluie') * 0.12, ctx.currentTime, 0.5);
    if (!muted && ctx.currentTime >= nextFlap) {
      burst('lowpass', 900, 250, 0.11, 0.1 + s.pigeon.speed * 0.006);
      nextFlap = ctx.currentTime + (2 * Math.PI) / (6 + s.pigeon.speed * 0.6);
    }
  }

  return {
    unlock,
    play,
    update,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      stored(muted);
      unlock();
      out?.gain.setValueAtTime(muted ? 0 : 0.6, ctx!.currentTime);
      return muted;
    },
  };
}
