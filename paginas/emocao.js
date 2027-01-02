/* Motor das animações de presente. Um canvas por peça, que só desenha enquanto há algo acontecendo.
   Um presente tem três tempos: a tensão (entrada), o clímax e a saída. O nível, de 1 a 5, vem do valor em moedas. */
import { figuras } from './figura.js';
export const NIVEIS = [20, 100, 1000, 10000];
export const nivel = moedas => 1 + NIVEIS.filter(x => (moedas || 0) >= x).length;
export const TEMPOS = [[.3, 2.6], [.55, 3.4], [.9, 4.6], [1.5, 6.4], [2.3, 9]]; // [até o clímax, total] em segundos
export const R = (a = 1, b) => b == null ? Math.random() * a : a + Math.random() * (b - a);
export const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), vai = (t, a, b) => lim((t - a) / (b - a));
export const sai3 = x => 1 - (1 - x) ** 3, ent3 = x => x ** 3, mola = x => x >= 1 ? 1 : 1 + 2 ** (-9 * x) * Math.sin((x * 9 - .75) * 2.094), passa = (a, b, x) => a + (b - a) * x;

/* Brilhos e moedas prontos: desenhar uma imagem é muito mais leve que um degradê por quadro */
const prontos = new Map(), pronto = (k, w, a, f) => { if (!prontos.has(k)) { if (prontos.size > 90) prontos.clear(); const c = document.createElement('canvas'); c.width = w; c.height = a; f(c.getContext('2d'), w, a); prontos.set(k, c); } return prontos.get(k); };
export const hexa = (c, a) => c + Math.round(lim(a) * 255).toString(16).padStart(2, '0');
export const luz = cor => pronto('l' + cor, 128, 128, g => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, '#ffffff'); d.addColorStop(.18, hexa(cor, .95)); d.addColorStop(.5, hexa(cor, .32)); d.addColorStop(1, hexa(cor, 0)); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
const halo = cor => pronto('h' + cor, 256, 256, g => { const d = g.createRadialGradient(128, 128, 0, 128, 128, 128); d.addColorStop(0, hexa(cor, .75)); d.addColorStop(.45, hexa(cor, .28)); d.addColorStop(1, hexa(cor, 0)); g.fillStyle = d; g.fillRect(0, 0, 256, 256); });
const leque = (cor, n) => pronto('q' + cor + n, 512, 512, g => { g.translate(256, 256); for (let i = 0; i < n; i++) { const a = i / n * 6.283, w = (i % 3 ? .09 : .17) * 12 / n; const d = g.createRadialGradient(0, 0, 30, 0, 0, 256); d.addColorStop(0, hexa(cor, .75)); d.addColorStop(1, hexa(cor, 0)); g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, a - w, a + w); g.fill(); } });
export const moeda = pronto('moeda', 64, 64, g => { g.fillStyle = '#8f5a06'; g.beginPath(); g.arc(32, 33, 30, 0, 7); g.fill(); const d = g.createLinearGradient(0, 0, 64, 64); d.addColorStop(0, '#fff0a8'); d.addColorStop(.45, '#f7bd2c'); d.addColorStop(1, '#c27a08'); g.fillStyle = d; g.beginPath(); g.arc(32, 31, 29, 0, 7); g.fill(); g.strokeStyle = '#b06f08'; g.lineWidth = 3; g.beginPath(); g.arc(32, 31, 21, 0, 7); g.stroke(); g.fillStyle = '#fff3b8'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .6283 - 1.5708, q = i % 2 ? 6 : 14; g.lineTo(32 + Math.cos(a) * q, 31 + Math.sin(a) * q); } g.fill(); });

/* As cores saem do próprio presente: rosa vermelha, galáxia roxa, leão dourado */
const paletas = new Map();
export function paleta(im, reserva) {
  if (!im?.width) return reserva; const k = im.src; if (paletas.has(k)) return paletas.get(k) || reserva; let r = null;
  try { const c = document.createElement('canvas'), n = 24; c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, cx = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 150) continue; const [a, b, e] = [d[i], d[i + 1], d[i + 2]], M = Math.max(a, b, e), m = Math.min(a, b, e), s = M - m; if (s < 38 || M < 60) continue; let q = M === a ? ((b - e) / s + 6) % 6 : M === b ? (e - a) / s + 2 : (a - b) / s + 4; const x = cx[Math.floor(q * 2) % 12]; x[0] += s; x[1] += a * s; x[2] += b * s; x[3] += e * s; }
    const l = cx.filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([p, a, b, e]) => { let v = [a / p, b / p, e / p]; const f = 235 / Math.max(...v); return '#' + v.map(y => Math.round(Math.min(255, y * f)).toString(16).padStart(2, '0')).join(''); }); if (l.length) r = [l[0], l[1] || '#ffd98a']; } catch {}
  if (paletas.size > 200) paletas.clear(); paletas.set(k, r); return r || reserva;
}
const imagens = new Map();
export const buscar = src => { if (!src) return Promise.resolve(null); if (!imagens.has(src)) { if (imagens.size > 60) imagens.clear(); imagens.set(src, new Promise(f => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; const nosso = () => { const r = figuras.reserva(src); if (!r) return f(null); figuras.usadas++; const n = new Image(); n.onload = () => f(n); n.onerror = () => f(null); n.src = r; }, t = setTimeout(nosso, 1200); i.onload = () => { clearTimeout(t); f(i); /* chegou atrasada: a próxima já sai com a original */ imagens.set(src, Promise.resolve(i)); }; i.onerror = () => { clearTimeout(t); nosso(); }; i.src = src; })); } return imagens.get(src); };
/* sem imagem (não veio ou falhou): uma caixa de presente nossa */
export const caixaPresente = pronto('caixa', 256, 256, g => { const r = (c, x, y, w, a, q) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, a, q); g.fill(); }; r('#d53a5b', 40, 108, 176, 124, 14); r('#b3264a', 128, 108, 88, 124, 14); r('#ef5a78', 26, 76, 204, 46, 12); r('#ffd36b', 112, 76, 32, 156, 0); g.strokeStyle = '#ffd36b'; g.lineWidth = 17; g.lineCap = 'round'; g.beginPath(); g.ellipse(94, 52, 32, 20, .5, 0, 7); g.ellipse(162, 52, 32, 20, -.5, 0, 7); g.stroke(); });

/* ---------- Partículas ---------- */
export class Tela {
  constructor(w, a, quadro) { /* calmo: intervalo entre quadros quando nada está acontecendo */ this.k = 1; this.w = w; this.a = a; this.el = document.createElement('canvas'); this.el.width = w; this.el.height = a; this.g = this.el.getContext('2d'); this.p = []; this.aneis = []; this.quadro = quadro; this.treme = 0; this.clarao = 0; this.el._tela = this; }
  /* cenas muito cheias desenham com menos pontos; o CSS mantém o tamanho na tela */
  escala(k) { if (this.fraco) k = .05; if (k !== this.k) { this.k = k; this.el.width = this.w * k; this.el.height = this.a * k; this.el.style.width = this.w + 'px'; this.el.style.height = this.a + 'px'; } }
  /* prévia parada no painel: o último desenho fica na tela e nada mais roda */
  parar(v) { if (v === !!this.parada) return; this.parada = v; if (v) { this.quer = !!this.r; cancelAnimationFrame(this.r); this.r = 0; } else if (this.quer) this.rodar(); }
  rodar() { if (this.parada) { this.quer = true; return; } if (this.r || this.fim) return; let antes = performance.now(); const f = agora => { if (this.fim) return; const passou = (agora - antes) / 1000, dt = Math.min(this.manso ? .12 : .05, passou); if (passou < (this.calmo && (this.manso || !this.p.length && !this.aneis.length) ? this.calmo : this.teto || .0155)) return void (this.r = requestAnimationFrame(f)); antes = agora; this.passou = Math.min(3, passou); /* o tempo de verdade: quem tem som anda por ele, senão um engasgo deixa a imagem para trás */ let segue = false; try { segue = this.passo(dt); } finally { this.passou = 0; this.r = segue ? requestAnimationFrame(f) : 0; } }; this.r = requestAnimationFrame(f); }
  passo(dt) {
    const { g, w, a } = this; g.setTransform(this.k, 0, 0, this.k, 0, 0); g.clearRect(0, 0, w, a); if (this.treme > .3) { g.translate(R(-1, 1) * this.treme, R(-1, 1) * this.treme); this.treme *= Math.exp(-dt * 6.5); } else this.treme = 0;
    const vivo = this.quadro?.(g, dt); this.desenhar(dt); if (this.depois) { this.depois(g); this.depois = null; } /* o que não pode ficar atrás das faíscas */
    if (this.clarao > .01) { g.setTransform(this.k, 0, 0, this.k, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, this.clarao); const x = this.cx ?? w / 2, y = this.cy ?? a / 2, s = this.borda ? 2.1 * Math.max(Math.min(x, w - x, y, a - y), Math.min(w, a) * .4) : Math.max(w, a) * 1.7; /* na peça a luz é redonda e cabe na tela: maior que isso, vira um quadrado no estilo sem fundo */ g.drawImage(luz(this.corClarao || '#ffffff'), (this.cx ?? w / 2) - s / 2, (this.cy ?? a / 2) - s / 2, s, s); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.clarao *= Math.exp(-dt * 7); }
    if (this.borda && (!this.calmo || this.p.length || this.aneis.length || this.clarao > .01)) this.apagarBorda(); const segue = vivo || this.p.length || this.aneis.length || this.clarao > .01; if (!segue && !this.guarda) { g.setTransform(this.k, 0, 0, this.k, 0, 0); g.clearRect(0, 0, w, a); } /* guarda: o último quadro é o desenho parado da peça */ return segue;
  }
  /* a luz some antes da borda, para o canvas não aparecer como um quadrado por cima do jogo */
  apagarBorda() { const { g, w, a, borda: b } = this; g.setTransform(this.k, 0, 0, this.k, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (const [x0, y0, x1, y1, x, y, l, h] of [[0, 0, 0, b, 0, 0, w, b], [0, a, 0, a - b, 0, a - b, w, b], [0, 0, b, 0, 0, 0, b, a], [w, 0, w - b, 0, w - b, 0, b, a]]) { const d = g.createLinearGradient(x0, y0, x1, y1); d.addColorStop(0, '#000'); d.addColorStop(1, '#0000'); g.fillStyle = d; g.fillRect(x, y, l, h); } g.globalCompositeOperation = 'source-over'; }
  desenhar(dt) {
    const { g } = this;
    this.aneis = this.aneis.filter(o => { o.t += dt; if (o.t < 0) return true; const q = o.t / o.dura; if (q >= 1) return false; const r = sai3(q) * o.r; g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - q) ** 1.5 * .9; g.strokeStyle = o.cor; g.lineWidth = o.w * (1 - q) + 1; g.beginPath(); g.ellipse(o.x, o.y, r, r * (o.achata || 1), 0, 0, 7); g.stroke(); return true; });
    const pinta = (p, q) => {
      const al = p.som != null ? (q < p.som ? q / p.som : 1) * (q > .65 ? (1 - q) / .35 : 1) : q > .6 ? (1 - q) / .4 : 1; g.globalAlpha = lim(al * (p.al || 1));
      if (p.risco) { const L = p.risco; g.strokeStyle = p.cor; g.lineWidth = p.r * (1 - q * .6); g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * L, p.y - p.vy * L); return g.stroke(); }
      if (p.luz) { const s = p.r * 2 * (p.encolhe ? 1 - q : 1); return g.drawImage(luz(p.cor), p.x - s / 2, p.y - s / 2, s, s); }
      g.save(); g.translate(p.x, p.y); g.rotate(p.ang); const vira = p.vira ? Math.cos(p.t * p.vira + p.fase) : 1; g.scale(vira || .02, 1);
      if (p.im) g.drawImage(p.im, -p.r, -p.r, p.r * 2, p.r * 2); else { g.fillStyle = p.cor; g.fillRect(-p.r * .5, -p.r, p.r, p.r * 2); } g.restore();
    };
    for (const claro of [false, true]) { g.globalCompositeOperation = claro ? 'lighter' : 'source-over'; for (const p of this.p) if (!!(p.luz || p.risco) === claro && p.t >= 0 && p.t < p.v) pinta(p, p.t / p.v); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    this.p = this.p.filter(p => { p.t += dt; if (p.t < 0) return true; if (p.puxa) { const d = p.puxa, k = dt * d.f; p.vx += (d.x - p.x) * k; p.vy += (d.y - p.y) * k; p.vx *= .94; p.vy *= .94; } const f = p.freio ? Math.exp(-dt * p.freio) : 1; p.vx *= f; p.vy = p.vy * f + (p.g || 0) * dt; p.x += (p.vx + (p.bal ? Math.sin(p.t * 3 + p.fase) * p.bal : 0)) * dt; p.y += p.vy * dt; p.ang += p.gira * dt; return p.t < p.v; });
  }
  por(x) { if (this.p.length < 520) this.p.push({ t: 0, vx: 0, vy: 0, ang: R(6), gira: R(-4, 4), fase: R(6), ...x }); }
  /* faíscas para todo lado */
  estouro(x, y, n, cores, forca = 700) { for (let i = 0; i < n; i++) { const a = R(6.283), f = forca * R(.25, 1); this.por({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, cor: cores[i % cores.length], ...(i % 3 ? { luz: 1, r: R(8, 24), encolhe: 1 } : { risco: .05, r: R(3, 6) }), v: R(.5, 1.3), freio: 2.4, g: 260 }); } }
  papeis(x, y, n, cores, forca = 1000, abre = 1.1) { for (let i = 0; i < n; i++) { const a = -1.5708 + R(-abre, abre), f = forca * R(.35, 1); this.por({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, cor: cores[i % cores.length], r: R(7, 14), vira: R(4, 11), v: R(1.8, 3.4), freio: 1.5, g: 620, bal: 60 }); } }
  moedas(x, y, n, forca = 900) { for (let i = 0; i < n; i++) { const a = -1.5708 + R(-.75, .75), f = forca * R(.5, 1); this.por({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, im: moeda, r: R(13, 25), vira: R(6, 13), gira: R(-2, 2), v: R(1.2, 2.2), g: 1700, t: -R(.35) }); } }
  chuva(n, im) { for (let i = 0; i < n; i++) this.por({ x: R(this.w), y: -60, vx: R(-40, 40), vy: R(300, 700), im: im || moeda, r: im ? R(26, 52) : R(14, 26), vira: im ? 0 : R(5, 12), gira: R(-2, 2), v: 3, g: 500, t: -R(1.6) }); }
  brasas(x, y, larg, n, cores) { for (let i = 0; i < n; i++) this.por({ x: x + R(-larg, larg), y: y + R(-30, 60), vx: R(-20, 20), vy: -R(60, 220), cor: cores[i % cores.length], luz: 1, r: R(4, 13), v: R(1.2, 2.6), som: .15, bal: 40, t: -R(.5) }); }
  suga(x, y, n, cores, raio, dura) { for (let i = 0; i < n; i++) { const a = R(6.283), d = raio * R(.6, 1), v = dura * R(.5, .9); this.por({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.cos(a) * d / v, vy: -Math.sin(a) * d / v, cor: cores[i % cores.length], risco: .07, r: R(2, 5), v, som: .4, t: -R(dura * .5) }); } }
  anel(x, y, r, cor, w = 26, dura = .7, atraso = 0, achata = 1) { this.aneis.push({ x, y, r, cor, w, dura, t: -atraso, achata }); }
  raios(x, y, r, cor, ang, al, n = 14) { const { g } = this; if (al < .01) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(al); g.translate(x, y); g.rotate(ang); g.drawImage(leque(cor, n), -r, -r, r * 2, r * 2); g.restore(); }
  brilho(x, y, r, cor, al) { const { g } = this; if (al < .01 || this._o?.halos === false) return; g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(al); g.drawImage(halo(cor), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  figura(im, x, y, tam, { ang = 0, al = 1, sx = 1, sy = 1, branco = 0 } = {}) {
    if (!im || al < .01 || tam < 1) return; const { g } = this, k = tam / Math.max(im.width, im.height), w = im.width * k, a = im.height * k; g.save(); g.globalAlpha = lim(al); g.translate(x, y); g.rotate(ang); g.scale(sx, sy); g.drawImage(im, -w / 2, -a / 2, w, a);
    if (branco > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(al * branco); g.drawImage(im, -w / 2, -a / 2, w, a); g.drawImage(im, -w / 2, -a / 2, w, a); } g.restore();
  }
  largar() { this.fim = 1; cancelAnimationFrame(this.r); this.p = []; this.el.width = this.el.height = 0; /* a memória do desenho volta na hora, sem esperar o navegador */ }
}
