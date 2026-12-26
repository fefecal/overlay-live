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
export async function arquivo(id, buscar = i => fetch('/sons/' + encodeURIComponent(i)).then(r => r.arrayBuffer())) { const c = liga(); if (!c) return; try { if (!arquivos.has(id)) { if (arquivos.size > 20) arquivos.clear(); arquivos.set(id, await c.decodeAudioData(await buscar(id))); } const s = c.createBufferSource(); s.buffer = arquivos.get(id); s.connect(saida.mestre); s.start(); } catch {} }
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
