/* Som e voz das páginas da galeria. Sons curtos do app são gerados na hora; os outros vêm de /sons/{nome}. */
const GERADOS = { // [frequência, início, duração, onda, volume]
  sino: [[880, 0, 1.3, 'sine', .5], [1318, .01, 1, 'sine', .3], [1760, .16, 1.2, 'sine', .3], [2637, .17, .6, 'sine', .1]],
  moeda: [[988, 0, .09, 'square', .16], [1319, .09, .38, 'square', .16]], papel: [[210, 0, .07, 'triangle', .7], [320, .1, .06, 'triangle', .6], [480, .19, .16, 'triangle', .5]],
  gota: [[520, 0, .18, 'sine', .5], [780, .12, .3, 'sine', .4]], premio: [[523, 0, .16, 'triangle', .5], [659, .12, .16, 'triangle', .5], [784, .24, .16, 'triangle', .5], [1047, .36, .8, 'triangle', .5], [1568, .38, .7, 'sine', .2]],
};
const tocando = new Set(), falas = [], espera = []; let audio, fala, deFila, dormir;
const contexto = () => { clearTimeout(dormir); audio ||= new AudioContext(); audio.resume(); return audio; };
const descansar = () => { clearTimeout(dormir); dormir = setTimeout(() => { if (!fala && !tocando.size) audio?.suspend(); }, 4000); }; // parado não gasta processador
/* modo: junto (um por cima do outro), fila (um de cada vez) ou troca (o novo corta o anterior). corta: segundos até parar um som longo. */
export function som(nome, volume = 60, { modo = 'junto', corta = 0, max = 20 } = {}) {
  if (!nome || nome === 'nenhum') return;
  if (modo === 'troca') pararSons();
  if (modo === 'fila' && deFila) { espera.push([nome, volume, corta]); while (espera.length > max) espera.shift(); return; }
  const x = GERADOS[nome] ? gerado(nome, volume) : arquivo(nome, volume); if (!x) return;
  x.vez = modo === 'fila'; if (x.vez) deFila = x; if (corta > 0) x.fim = setTimeout(() => acabou(x), corta * 1000);
}
function acabou(x) {
  if (!tocando.delete(x)) return; clearTimeout(x.fim); x.parar(); descansar();
  if (deFila === x) { deFila = null; const p = espera.shift(); if (p) som(p[0], p[1], { modo: 'fila', corta: p[2] }); }
}
function arquivo(nome, volume) {
  const a = new Audio('/sons/' + encodeURIComponent(nome)), x = { parar: () => a.pause() }, fim = () => acabou(x); a.volume = Math.min(1, volume / 100); a.onended = a.onerror = fim; tocando.add(x); a.play().catch(fim); return x;
}
function gerado(nome, volume) {
  try {
    const audio = contexto(), saida = audio.createGain(), x = { parar: () => saida.disconnect() }; let ate = 0; saida.connect(audio.destination);
    for (const [f, ini, dur, onda, v] of GERADOS[nome]) {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + ini; o.type = onda; o.frequency.value = f; ate = Math.max(ate, ini + dur);
      g.gain.setValueAtTime(Math.max(.0009, v * volume / 100), t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(saida); o.start(t); o.stop(t + dur);
    }
    tocando.add(x); setTimeout(() => acabou(x), ate * 1000 + 60); return x;
  } catch {}
}
export function pararSons() { espera.length = 0; deFila = null; for (const x of [...tocando]) acabou(x); }

/* ---------- Voz: uma fala por vez, com ou sem efeito ---------- */
const RITMO = { esquilo: 1.35, monstro: .78 };
const curva = k => Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * k));
/* liga a entrada na saída passando pelo efeito e devolve o que precisa parar junto */
const EFEITOS = {
  robo(c, de, para) { const o = c.createOscillator(), m = c.createGain(), seco = c.createGain(), f = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = 58; m.gain.value = 0; o.connect(m.gain); seco.gain.value = .25; f.type = 'lowpass'; f.frequency.value = 3400; de.connect(m).connect(f); de.connect(seco).connect(f); f.connect(para); o.start(); return o; },
  radio(c, de, para) { const a = c.createBiquadFilter(), b = c.createBiquadFilter(), w = c.createWaveShaper(), g = c.createGain(); a.type = 'highpass'; a.frequency.value = 480; b.type = 'lowpass'; b.frequency.value = 2700; w.curve = curva(5); g.gain.value = .75; de.connect(a).connect(b).connect(w).connect(g).connect(para); },
  eco(c, de, para) { const d = c.createDelay(1), v = c.createGain(); d.delayTime.value = .2; v.gain.value = .38; de.connect(para); de.connect(d).connect(v).connect(d); v.connect(para); },
  caverna(c, de, para) { const n = c.sampleRate * 1.6 | 0, b = c.createBuffer(2, n, c.sampleRate), r = c.createConvolver(), g = c.createGain(), seco = c.createGain(); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; } r.buffer = b; g.gain.value = .7; seco.gain.value = .7; de.connect(seco).connect(para); de.connect(r).connect(g).connect(para); },
};
async function comEfeito(v, acaba) {
  const c = contexto(), som = await c.decodeAudioData(await (v.dados || (await fetch(v.url)).arrayBuffer())); if (v.parou) return;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = som; s.playbackRate.value = RITMO[v.efeito] || 1; g.gain.value = v.volume / 100; g.connect(c.destination);
  const extra = EFEITOS[v.efeito] ? EFEITOS[v.efeito](c, s, g) : void s.connect(g), resto = { eco: 700, caverna: 1200 }[v.efeito] || 0;
  v.parar = () => { g.disconnect(); extra?.stop(); try { s.stop(); } catch {} }; s.onended = () => setTimeout(acaba, resto); s.start(); v.aoComecar?.(som.duration / s.playbackRate.value);
  /* o som pode parar de andar (saída de áudio trocada, página dormindo): sem este prazo a fala nunca acabaria e as outras ficariam presas atrás dela */
  prazo(v, som.duration / s.playbackRate.value * 1000 + resto + 2500, () => { if (c.state !== 'running' || c.currentTime - de < som.duration / 2) { c.close().catch(() => {}); if (audio === c) audio = null; } acaba(); }); const de = c.currentTime;
}
const prazo = (v, ms, f) => { clearTimeout(v.prazo); v.prazo = setTimeout(f, ms); };
/* v: { url ou dados (ArrayBuffer), volume, efeito } */
export function voz(v) { falas.push(v); if (falas.length > 8) falas.shift(); if (!fala) proxima(); }
function proxima() {
  const v = falas.shift(); fala = null; if (!v) return descansar(); fala = v; const acaba = () => { if (fala !== v) return; clearTimeout(v.prazo); v.parou = true; v.parar?.(); v.aoFim?.(); proxima(); };
  prazo(v, 12000, acaba); comEfeito(v, acaba).catch(acaba);
}
export function calarFala() { falas.length = 0; const v = fala; fala = null; if (v) { clearTimeout(v.prazo); v.parou = true; v.parar?.(); v.aoFim?.(); } descansar(); }
export function calar() { calarFala(); pararSons(); }
