/* Som das cenas, feito na hora com Web Audio: nenhum arquivo e nenhum direito de terceiros.
   Quem chama confere antes se esta página é a que toca (c.toca). */
export const saida = { volume: .7, ctx: null };
const liga = () => { const c = saida.ctx ||= new AudioContext(); if (c.state === 'suspended') c.resume(); if (!saida.mestre) { const k = c.createDynamicsCompressor(); saida.mestre = c.createGain(); saida.mestre.connect(k).connect(c.destination); } saida.mestre.gain.value = saida.volume; return c; };
let ruido; const chiado = c => { if (!ruido) { ruido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = c.createBufferSource(); s.buffer = ruido; s.loop = true; return s; };
const envelope = (c, t, sobe, pico, cai) => { const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + sobe); g.gain.exponentialRampToValueAtTime(.0001, t + sobe + cai); g.connect(saida.mestre); return g; };
const nota = (c, f, t, pico, cai, onda = 'sine', sobe = .006) => { const o = c.createOscillator(); o.type = onda; o.frequency.value = f; o.connect(envelope(c, t, sobe, pico, cai)); o.start(t); o.stop(t + sobe + cai + .05); return o; };
const PENTA = [0, 2, 4, 7, 9], tom = (n, base = 523.25) => base * 2 ** ((Math.floor(n / 5) * 12 + PENTA[n % 5]) / 12);
/* a tensão sobe até o instante do clímax */
export function subida(dura, nivel) {
  const c = liga(); if (!c || nivel < 2) return; const t = c.currentTime, s = chiado(c), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(220, t); f.frequency.exponentialRampToValueAtTime(2600 + nivel * 700, t + dura);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05 * nivel, t + dura * .96); g.gain.linearRampToValueAtTime(0, t + dura); s.connect(f).connect(g).connect(saida.mestre); s.start(t); s.stop(t + dura);
  if (nivel > 2) { const o = c.createOscillator(), h = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(65, t); o.frequency.exponentialRampToValueAtTime(260, t + dura); h.gain.setValueAtTime(.0001, t); h.gain.exponentialRampToValueAtTime(.045, t + dura * .95); h.gain.linearRampToValueAtTime(0, t + dura); const lp = c.createBiquadFilter(); lp.frequency.value = 900; o.connect(lp).connect(h).connect(saida.mestre); o.start(t); o.stop(t + dura); }
}
export function impacto(nivel) {
  const c = liga(); if (!c) return; const t = c.currentTime;
  if (nivel > 1) { const o = nota(c, 150, t, .25 + nivel * .1, .25 + nivel * .16); o.frequency.exponentialRampToValueAtTime(38, t + .2 + nivel * .08); const s = chiado(c), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(180, t + .5); s.connect(f).connect(envelope(c, t, .004, .1 + nivel * .05, .2 + nivel * .14)); s.start(t); s.stop(t + 1.6); }
  const acorde = [[0, 2], [0, 2, 3], [0, 2, 3, 5], [0, 2, 3, 5, 7], [0, 2, 3, 5, 7, 8, 10]][nivel - 1]; acorde.forEach((n, i) => { nota(c, tom(n), t + .03 + i * .055, .1, .5 + nivel * .25, 'triangle'); nota(c, tom(n) * 2.01, t + .03 + i * .055, .03, .7 + nivel * .3); });
  if (nivel > 3) [0, 3, 5].forEach(n => nota(c, tom(n, 130.8), t + .02, .075, 1.8, 'sawtooth', .05));
}
/* cada passo do combo sobe um degrau da escala */
export function passo(n) { const c = liga(); if (!c) return; const t = c.currentTime, k = Math.max(0, Math.min(17, Math.round(n))); nota(c, tom(k, 440), t, .16, .22, 'triangle'); nota(c, tom(k, 880), t + .02, .05, .3); }
export function tique(i) { const c = liga(); if (c) nota(c, 1900 + (i % 4) * 160, c.currentTime, .025, .05, 'square'); }
export function saindo(nivel) { const c = liga(); if (!c || nivel < 3) return; const t = c.currentTime; [7, 5, 3, 0].forEach((n, i) => nota(c, tom(n), t + i * .07, .05, .4)); }
/* som escolhido pela pessoa, da biblioteca ou dela */
const arquivos = new Map();
export async function arquivo(id, buscar = i => fetch('/sons/' + encodeURIComponent(i)).then(r => r.arrayBuffer())) { if (String(id).startsWith('vm:')) return void buscar.vm?.(id); /* som do Voicemod: quem toca é o app, não a página do OBS */ const c = liga(); if (!c) return; try { if (!arquivos.has(id)) { if (arquivos.size > 20) arquivos.clear(); arquivos.set(id, await c.decodeAudioData(await buscar(id))); } const s = c.createBufferSource(); s.buffer = arquivos.get(id); s.connect(saida.mestre); s.start(); } catch {} }
const banda = (c, tipo, f0, f1, t, dura, pico, sobe = .01, onda) => { const s = onda ? c.createOscillator() : chiado(c), f = c.createBiquadFilter(), g = envelope(c, t, sobe, pico, dura - sobe); if (onda) { s.type = 'sawtooth'; s.frequency.value = onda; } f.type = tipo; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dura); s.connect(f).connect(g); s.start(t); s.stop(t + dura + .1); return s; };
/* combo de 100: carga elétrica que sobe, estalo e acorde de guitarra */
export function cem() {
  const c = liga(); if (!c) return; const t = c.currentTime + .01, b = t + .62, o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(1150, b); l.type = 'square'; l.frequency.setValueAtTime(18, t); l.frequency.linearRampToValueAtTime(52, b); lg.gain.value = .045; l.connect(lg).connect(g.gain); g.gain.setValueAtTime(.05, t); g.gain.linearRampToValueAtTime(.09, b); g.gain.setValueAtTime(0, b); lg.gain.setValueAtTime(0, b); const lp = c.createBiquadFilter(); lp.frequency.value = 2600; o.connect(lp).connect(g).connect(saida.mestre); for (const x of [o, l]) { x.start(t); x.stop(b + .02); }
  banda(c, 'highpass', 3000, 7000, b, .22, .4, .002); nota(c, 2600, b, .16, .3, 'square', .002).frequency.exponentialRampToValueAtTime(90, b + .25); nota(c, 170, b, .6, .6).frequency.exponentialRampToValueAtTime(40, b + .3);
  for (const f of [110, 110.7, 164.8, 220, 221, 329.6]) banda(c, 'lowpass', 3600, 420, b, 1.7, .085, .006, f); [0, 1, 2, 3, 4, 5, 6].forEach(i => { nota(c, tom(5 + i), b + .3 + i * .075, .07, .35, 'square'); banda(c, 'highpass', 5000, 9000, b + .5 + i * .27, .05, .09, .002); });
}
/* combo de 1.000: silêncio e coração, quatro quedas que sobem de tom e um final de orquestra */
export function mil() {
  const c = liga(); if (!c) return; const t = c.currentTime + .01; for (const [q, f] of [[.18, 62], [.36, 54], [.6, 66], [.78, 56]]) nota(c, f, t + q, .7, .2).frequency.exponentialRampToValueAtTime(30, t + q + .18);
  [.95, 1.27, 1.59, 1.91].forEach((q, i) => { const a = t + q; nota(c, 190, a, .65, .4).frequency.exponentialRampToValueAtTime(42, a + .22); banda(c, 'lowpass', 4200, 240, a, .4, .3, .003); [1, 1.5, 2].forEach(k => nota(c, [130.8, 164.8, 196, 246.9][i] * k, a, .11, .5, 'sawtooth')); nota(c, [523, 659, 784, 988][i], a, .1, .6, 'triangle'); });
  banda(c, 'bandpass', 300, 7000, t + 1.95, .5, .2, .45); const b = t + 2.45; nota(c, 130, b, .95, 1.8).frequency.exponentialRampToValueAtTime(26, b + 1.3); banda(c, 'lowpass', 9000, 300, b, 1, .5, .003); banda(c, 'highpass', 6000, 5000, b, 3, .16, .01);
  [[b, [65.4, 130.8, 196, 261.6, 329.6, 392]], [b + 1.25, [87.3, 174.6, 220, 261.6, 349.2, 440]], [b + 2.2, [65.4, 130.8, 196, 261.6, 392, 523.3, 659.3]]].forEach(([a, l], k) => l.forEach(f => { for (const d of [.996, 1.004]) banda(c, 'lowpass', 500, 2800, a, k === 2 ? 2 : 1.35, .036, .12, f * d); })); for (let i = 0; i < 16; i++) nota(c, tom(i % 13, 523.25), b + .15 + i * .11, .075, .7, 'triangle');
}

/* Sons próprios das animações grandes. d é a duração da tensão, ou a força (trovao, grau) */
const EFEITOS = {
  voo: (c, t, d) => { for (let i = 0; i < 4; i++) banda(c, 'bandpass', 260, 1100 + i * 260, t + i * d / 4, d / 3.4, .16 + i * .05, d / 9); },
  rugido: (c, t) => { const l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); l.frequency.setValueAtTime(34, t); l.frequency.linearRampToValueAtTime(19, t + 1.3); lg.gain.value = .5; l.connect(lg).connect(g.gain); g.gain.value = .6; g.connect(envelope(c, t, .07, .42, 1.35)); for (const [f, x] of [[96, 'sawtooth'], [143, 'sawtooth'], [61, 'square']]) { const o = c.createOscillator(), lp = c.createBiquadFilter(); o.type = x; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.5, t + .22); o.frequency.exponentialRampToValueAtTime(f * .55, t + 1.4); lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(1500, t + .25); lp.frequency.linearRampToValueAtTime(260, t + 1.4); o.connect(lp).connect(g); o.start(t); o.stop(t + 1.5); } l.start(t); l.stop(t + 1.5); banda(c, 'bandpass', 700, 300, t, 1.3, .3, .08); },
  rosnado: (c, t, d) => { const l = c.createOscillator(), lg = c.createGain(), g = c.createGain(); l.frequency.value = 24; lg.gain.value = .5; l.connect(lg).connect(g.gain); g.gain.value = .5; g.connect(envelope(c, t, d * .4, .26, d * .55)); for (const f of [52, 78.5]) { const o = c.createOscillator(), lp = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; lp.frequency.value = 340; o.connect(lp).connect(g); o.start(t); o.stop(t + d); } l.start(t); l.stop(t + d); },
  garra: (c, t) => { banda(c, 'bandpass', 5200, 900, t, .2, .5, .004); banda(c, 'highpass', 2600, 6000, t + .02, .16, .3, .004); nota(c, 130, t, .35, .2).frequency.exponentialRampToValueAtTime(48, t + .16); },
  brasa: (c, t, d) => { banda(c, 'lowpass', 180, 1500, t, d, .2, d * .85); for (let i = 0; i < 12; i++) banda(c, 'highpass', 4200, 6000, t + Math.random() * d, .03, .08, .002); },
  grito: (c, t) => { for (const [f, k] of [[880, .1], [1320, .07], [1762, .04]]) { const o = nota(c, f * .7, t, k, 1.1, 'triangle', .05); o.frequency.linearRampToValueAtTime(f * 1.25, t + .22); o.frequency.exponentialRampToValueAtTime(f * .8, t + 1.1); } banda(c, 'bandpass', 500, 1600, t, .5, .35, .08); banda(c, 'bandpass', 400, 1200, t + .5, .5, .22, .1); },
  baleia: (c, t, d) => { for (const [q, a, b, x] of [[.05, 170, 330, .5], [.45, 300, 140, .55]]) { const o = nota(c, a, t + d * q, .16, d * x, 'sine', d * .16); o.frequency.exponentialRampToValueAtTime(b, t + d * (q + x)); const h = nota(c, a * 2.01, t + d * q, .05, d * x, 'triangle', d * .2); h.frequency.exponentialRampToValueAtTime(b * 2.01, t + d * (q + x)); } },
  agua: (c, t) => { banda(c, 'bandpass', 900, 3200, t, 1.3, .3, .06); [0, 2, 4, 7, 9, 12].forEach((n, i) => nota(c, tom(n), t + .1 + i * .08, .07, 1.2)); },
  dobra: (c, t, d) => { const o = c.createOscillator(), g = envelope(c, t, d * .92, .15, d * .08); o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(620, t + d); const lp = c.createBiquadFilter(); lp.frequency.setValueAtTime(200, t); lp.frequency.exponentialRampToValueAtTime(3600, t + d); o.connect(lp).connect(g); o.start(t); o.stop(t + d + .05); banda(c, 'bandpass', 300, 6000, t, d, .22, d * .9); },
  batida: (c, t) => { nota(c, 120, t, .8, .9).frequency.exponentialRampToValueAtTime(28, t + .5); banda(c, 'lowpass', 6000, 200, t, .9, .3, .004); },
  vento: (c, t, d) => banda(c, 'bandpass', 300, 700, t, d + 1.4, .16, d * .5),
  trovao: (c, t, f) => { banda(c, 'highpass', 2400, 5200, t, .12, .5 * f, .002); banda(c, 'lowpass', 2600, 90, t + .02, 1.1 + f, .55 * f, .01); nota(c, 90, t, .5 * f, .9).frequency.exponentialRampToValueAtTime(32, t + .6); },
  drones: (c, t, d) => [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => nota(c, tom(n, 261.6), t + i * d / 9, .06, 1.3, 'triangle', .08)),
  acende: (c, t) => { [0, 2, 4, 7].forEach(n => { nota(c, tom(n), t, .08, 2, 'triangle', .02); nota(c, tom(n, 261.6), t, .06, 2.2, 'sine', .05); }); banda(c, 'highpass', 5000, 9000, t, .7, .06, .02); },
  carta: (c, t, d) => { for (let i = 0; i < 13; i++) { const q = 1 - (1 - i / 13) ** .62; banda(c, 'bandpass', 2600, 1200, t + q * d * .95, .06, .22, .004); } },
  grau: (c, t, n) => [0, 2, 4].forEach((x, i) => nota(c, tom(x + n * 3), t + i * .05, .12, .5, 'triangle')),
};
export function efeito(nome, d = 1) { const c = liga(); if (c) EFEITOS[nome](c, c.currentTime + .01, d); }
