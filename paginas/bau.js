/* O baú, usado no alerta e na missão. Laca escura, latão e uma luz na cor do presente. Origem no meio da borda da frente.
   abre: 0 fechado a 1 aberto. fresta: 0 a 1, quanto a tampa levanta forçada por dentro. trinca: 0 a 1, a tranca rachando. */
import { hexa, lim, passa, vai } from './emocao.js';
const prontos = new Map(), peca = (k, w, a, f) => { if (!prontos.has(k)) { if (prontos.size > 40) prontos.clear(); const c = document.createElement('canvas'); c.width = w * 1.5; c.height = a * 1.5; const g = c.getContext('2d'); g.scale(1.5, 1.5); f(g); prontos.set(k, c); } return prontos.get(k); };
const grad = (g, x, y, X, Y, ...l) => { const d = g.createLinearGradient(x, y, X, Y); l.forEach((c, i) => d.addColorStop(i / (l.length - 1), c)); return d; };
const forma = (g, cor, ...p) => { g.fillStyle = cor; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
const LATAO = ['#6b4413', '#f3cf7a', '#b9822c', '#fbe7a8', '#8a5a1b'];
const cravo = (g, x, y, r = 5) => { g.fillStyle = '#4a2d0a'; g.beginPath(); g.arc(x, y + 1.5, r, 0, 7); g.fill(); g.fillStyle = '#f5d88c'; g.beginPath(); g.arc(x, y, r * .82, 0, 7); g.fill(); g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(x - r * .25, y - r * .3, r * .3, 0, 7); g.fill(); };
const corpo = () => peca('corpo', 400, 190, g => {
  g.translate(200, 8); const lados = y => 172 - y * .1; g.beginPath(); g.moveTo(-172, 0); g.lineTo(172, 0); g.lineTo(156, 160); g.quadraticCurveTo(155, 168, 146, 168); g.lineTo(-146, 168); g.quadraticCurveTo(-155, 168, -156, 160); g.closePath(); g.save(); g.clip();
  g.fillStyle = grad(g, 0, 0, 0, 168, '#5a2a22', '#3a1714', '#1b0a0a'); g.fillRect(-180, 0, 360, 170); for (const y of [44, 86, 128]) { g.fillStyle = '#0009'; g.fillRect(-180, y, 360, 3); g.fillStyle = '#ffffff17'; g.fillRect(-180, y + 3, 360, 2); }
  g.strokeStyle = '#ffffff0d'; g.lineWidth = 1.5; for (let i = 0; i < 26; i++) { const y = 8 + i * 6.3, x = (i * 97) % 300 - 170; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 30, y - 3, x + 60, y + 4, x + 90, y); g.stroke(); }
  g.fillStyle = grad(g, -172, 0, 172, 0, '#0008', '#0000', '#ffffff14', '#0000', '#0009'); g.fillRect(-180, 0, 360, 170); g.restore();
  for (const s of [-1, 1]) { g.save(); g.scale(s, 1); forma(g, grad(g, 90, 0, 130, 0, ...LATAO), [92, 0], [126, 0], [118, 168], [86, 168]); forma(g, grad(g, 0, 118, 0, 168, ...LATAO), [118, 168], [146, 168], [156, 160], [160, 118], [140, 132]); g.restore(); for (const y of [34, 82, 146]) cravo(g, s * (108 - y * .04), y); cravo(g, s * 146, 152, 4); }
  forma(g, grad(g, -178, 0, 178, 0, ...LATAO, ...LATAO), [-178, -3], [178, -3], [175, 20], [-175, 20]); g.fillStyle = '#0006'; g.fillRect(-174, 20, 348, 5); g.fillStyle = '#ffffff70'; g.fillRect(-177, -3, 354, 2.5); for (const x of [-150, -64, 64, 150]) cravo(g, x, 9, 4);
});
const tampa = () => peca('tampa', 400, 150, g => { // vista de frente, com a base em y = 0
  g.translate(200, 140); g.beginPath(); g.moveTo(-174, 0); g.lineTo(-172, -52); g.bezierCurveTo(-166, -112, -110, -128, 0, -128); g.bezierCurveTo(110, -128, 166, -112, 172, -52); g.lineTo(174, 0); g.closePath(); g.save(); g.clip();
  g.fillStyle = grad(g, 0, -128, 0, 0, '#7d3d2f', '#64301f', '#3a1714', '#260f0d'); g.fillRect(-180, -130, 360, 132); for (const y of [-94, -58, -28]) { g.strokeStyle = '#0008'; g.lineWidth = 3; g.beginPath(); g.moveTo(-180, y + 14); g.quadraticCurveTo(0, y - 12, 180, y + 14); g.stroke(); g.strokeStyle = '#ffffff1f'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-180, y + 17); g.quadraticCurveTo(0, y - 9, 180, y + 17); g.stroke(); }
  g.fillStyle = grad(g, 0, -128, 0, -80, '#ffffff42', '#ffffff00'); g.fillRect(-180, -130, 360, 60); g.fillStyle = grad(g, -172, 0, 172, 0, '#0009', '#0000', '#ffffff14', '#0000', '#000a'); g.fillRect(-180, -130, 360, 132);
  for (const s of [-1, 1]) forma(g, grad(g, s * 88, 0, s * 128, 0, ...LATAO), [s * 92, 0], [s * 126, 0], [s * 112, -130], [s * 82, -130]); g.strokeStyle = grad(g, -174, 0, 174, 0, ...LATAO, ...LATAO); g.lineWidth = 13; g.beginPath(); g.moveTo(-174, 0); g.lineTo(-172, -52); g.bezierCurveTo(-166, -112, -110, -128, 0, -128); g.bezierCurveTo(110, -128, 166, -112, 172, -52); g.lineTo(174, 0); g.stroke(); g.restore();
  forma(g, grad(g, -178, 0, 178, 0, ...LATAO, ...LATAO), [-178, -18], [178, -18], [178, 0], [-178, 0]); g.fillStyle = '#ffffff70'; g.fillRect(-178, -18, 356, 2.5); for (const s of [-1, 1]) for (const [x, y] of [[106, -38], [100, -92], [150, -9], [64, -9]]) cravo(g, s * x, y, y === -9 ? 4 : 5);
});
const avesso = cor => peca('avesso' + cor, 360, 150, g => { // o lado de dentro da tampa, com veludo na cor do presente
  g.translate(180, 142); const v = (k) => { g.beginPath(); g.moveTo(-150 * k, 0); g.lineTo(-149 * k, -58 * k); g.bezierCurveTo(-142 * k, -116 * k, -96 * k, -130 * k, 0, -130 * k); g.bezierCurveTo(96 * k, -130 * k, 142 * k, -116 * k, 149 * k, -58 * k); g.lineTo(150 * k, 0); g.closePath(); };
  v(1); g.fillStyle = grad(g, -150, 0, 150, 0, ...LATAO, ...LATAO); g.fill(); v(.92); g.fillStyle = '#1a0a0a'; g.fill(); g.save(); v(.87); g.clip(); g.fillStyle = grad(g, 0, -120, 0, 0, '#16090c', cor); g.fillRect(-160, -140, 320, 142); g.fillStyle = '#0a0507'; g.globalAlpha = .42; g.fillRect(-160, -140, 320, 142); g.globalAlpha = 1; g.strokeStyle = '#0007'; g.lineWidth = 3; for (let i = -5; i < 6; i++) { g.beginPath(); g.moveTo(i * 44 - 90, 0); g.lineTo(i * 44 + 90, -130); g.moveTo(i * 44 + 90, 0); g.lineTo(i * 44 - 90, -130); g.stroke(); } g.restore();
});
export const cadeado = () => peca('cadeado', 80, 96, g => { g.translate(40, 34); g.strokeStyle = grad(g, -20, 0, 20, 0, '#6d7382', '#f2f5fb', '#7d8494'); g.lineWidth = 9; g.beginPath(); g.moveTo(-17, 6); g.lineTo(-17, -8); g.arc(0, -8, 17, Math.PI, 0); g.lineTo(17, 6); g.stroke(); g.fillStyle = grad(g, -30, 0, 30, 50, '#fbe7a8', '#c08a30', '#6b4413'); g.beginPath(); g.roundRect(-30, 2, 60, 52, 9); g.fill(); g.strokeStyle = '#4a2d0a'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffffff59'; g.fillRect(-25, 6, 50, 3); g.fillStyle = '#1d1005'; g.beginPath(); g.arc(0, 23, 7, 0, 7); g.fill(); g.fillRect(-3, 24, 6, 17); });
/* atrás do que sai: a tampa aberta e o vão aceso */
export function bauAtras(g, cor, { abre = 0, luz = 0 }) {
  if (abre <= .02) return; const sobe = lim((abre - .4) / .6), im = avesso(cor); if (sobe > 0) g.drawImage(im, -180, -44 - 142 * sobe, 360, 150 * sobe);
  forma(g, '#0b0506', [-172, 0], [172, 0], [150, -46], [-150, -46]); const d = grad(g, 0, -46, 0, 4, cor, '#ffffff'); g.globalAlpha = lim(.35 + luz); forma(g, d, [-164, 0], [164, 0], [144, -42], [-144, -42]); g.globalAlpha = 1;
}
/* na frente do que sai */
export function bauFrente(g, cor, { abre = 0, fresta = 0, luz = 0, trinca = 0, tranca = 1, golpe = 0 }) {
  g.drawImage(corpo(), -200, -8, 400, 190); const f = fresta * 26;
  if (f > .5 && abre < .3) { g.fillStyle = grad(g, 0, -f - 4, 0, 6, cor, '#ffffff', cor); g.fillRect(-168, -f - 2, 336, f + 6); }
  if (abre < .42) { const k = 1 - abre / .42; g.save(); g.translate(0, -f - (1 - k) * 46); g.rotate(golpe * .035); g.scale(1, Math.max(.06, k)); g.drawImage(tampa(), -200, -140, 400, 150); g.restore(); }
  if (tranca) { g.save(); g.translate(0, 26 - f * .5); g.rotate(golpe * .22); g.drawImage(cadeado(), -40, -34, 80, 96); if (trinca > 0) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = hexa(cor, 1); g.lineCap = 'round'; for (const [w, a] of [[9, .35], [4, .9], [1.8, 1]]) { g.globalAlpha = a * lim(trinca * 1.5); g.strokeStyle = w < 2 ? '#fff' : cor; g.lineWidth = w; for (const r of [[-4, 4, -10, 16, -2, 26, -12, 44], [2, 24, 14, 32, 22, 30, 28, 40], [-9, 16, -20, 20, -28, 14]]) { const n = Math.max(2, Math.ceil(r.length / 2 * trinca)); g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(r[i * 2], r[i * 2 + 1]) : g.moveTo(r[0], r[1]); g.stroke(); } } g.globalAlpha = 1; } g.restore(); }
  if (luz > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(luz * .5); g.fillStyle = grad(g, 0, -4, 0, 70, cor, '#0000'); g.fillRect(-172, -2, 344, 60); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
}
