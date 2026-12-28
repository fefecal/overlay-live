import { h, txt, num } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, buscar, caixaPresente, nivel, hexa, lim, vai, passa, sai3, R } from '../emocao.js';
import * as Som from '../som-cena.js';
/* Um pote de vidro de verdade: os presentes caem, batem, rolam e se acomodam. Quando enche, transborda e o monte cresce em volta;
   para sempre caber mais, tudo encolhe um pouquinho. Quem quiser, troca por uma festa que esvazia o pote.
   A física é de bolinhas dentro de um contorno; quando tudo para, o desenho para junto e não gasta nada. */
const W = 480, A = 640, X = 240, M = 110, LADO = 170, TETO = 220; // M: folga em volta, para a festa não ser cortada. LADO: chão para o que transborda. TETO: quantos desenhos cabem ao mesmo tempo
/* metade da largura por altura, do bocal ao fundo, por dentro do vidro */
const FORMAS = {
  pote: { nome: 'Pote', boca: 96, perfil: [[118, 104], [112, 128], [120, 150], [158, 178], [170, 214], [170, 470], [160, 500], [138, 516], [0, 520]], base: 520 },
  aquario: { nome: 'Aquário', boca: 92, perfil: [[116, 96], [110, 122], [128, 146], [164, 190], [186, 246], [194, 312], [184, 384], [156, 446], [112, 494], [70, 512], [0, 518]], base: 518 },
  taca: { nome: 'Taça', boca: 70, perfil: [[188, 74], [184, 130], [176, 200], [160, 280], [132, 350], [92, 402], [46, 428], [0, 436]], base: 436 },
};
const contorno = (f, k = 0) => { const p = f.perfil.map(([w, y], i) => [w + k, y + (i > f.perfil.length - 3 ? k : 0)]); return p; };
const traca = (g, f, k = 0) => { const p = contorno(f, k); g.beginPath(); g.moveTo(X - p[0][0], p[0][1]); const lado = s => { const l = s < 0 ? p : [...p].reverse(); for (let i = s < 0 ? 1 : 0; i < l.length; i++) { const [w, y] = l[i], n = l[i + 1]; n ? g.quadraticCurveTo(X + s * w, y, X + s * (w + n[0]) / 2, (y + n[1]) / 2) : g.lineTo(X + s * w, y); } }; lado(-1); lado(1); };
const grad = (g, x, y, X, Y, ...l) => { const d = g.createLinearGradient(x, y, X, Y); l.forEach((c, i) => Array.isArray(c) ? d.addColorStop(c[0], c[1]) : d.addColorStop(i / (l.length - 1), c)); return d; };
/* o acabamento de cada tema: que vidro é e de que é feito o aro */
const ACABA = { estadio: ['vidro', 'aco'], vidro: ['vidro', 'claro'], neon: ['tubo'], gala: ['cristal', 'ouro'], impacto: ['tinta'], pixel: ['pixel'], cordel: ['tinta', 'talha'], magma: ['vidro', 'ferro'], holo: ['vidro', 'arco'], tatico: ['linha'], limpo: ['vidro', 'claro'] };
const ARO = { aco: ['#39465c', '#e9eff8', '#7f8da6', '#fbfdff', '#465269'], claro: ['#ffffff55', '#ffffffee', '#ffffff66', '#ffffffee', '#ffffff55'], ouro: ['#6b4413', '#f6d98c', '#b9822c', '#fff0b8', '#7a4d15'], ferro: ['#1a1412', '#6d5a50', '#2b211d', '#85695a', '#140f0d'], arco: ['#7be8ff', '#e6b3ff', '#ffd1e8', '#c9ffe6', '#8fb4ff'] };
const folha = f => { const c = document.createElement('canvas'); c.width = W; c.height = A; f(c.getContext('2d')); return c; };
function aro(g, f, tons, cor) { // rosca e borda, ou o aro da taça
  const w = f.perfil[0][0], y = f.perfil[0][1], taca = f === FORMAS.taca, cores = grad(g, X - w, 0, X + w, 0, ...tons);
  g.fillStyle = cores; g.beginPath(); g.roundRect(X - w - 12, y - 18, w * 2 + 24, taca ? 16 : 24, 10); g.fill(); g.fillStyle = '#ffffff80'; g.beginPath(); g.roundRect(X - w - 4, y - 15, w * 2 + 8, 4, 2); g.fill();
  if (!taca) { g.fillStyle = cores; g.beginPath(); g.roundRect(X - w - 5, y + 9, w * 2 + 10, 11, 5); g.fill(); g.fillStyle = '#0003'; g.fillRect(X - w - 4, y + 6, w * 2 + 8, 3); }
}
function pe(g, f, tons) { // haste e pé da taça
  if (f !== FORMAS.taca) return; const c = grad(g, X - 100, 0, X + 100, 0, ...tons); g.fillStyle = c; g.beginPath(); g.moveTo(X - 40, 438); g.quadraticCurveTo(X - 16, 456, X - 15, 478); g.quadraticCurveTo(X - 14, 504, X - 104, 518); g.lineTo(X + 104, 518); g.quadraticCurveTo(X + 14, 504, X + 15, 478); g.quadraticCurveTo(X + 16, 456, X + 40, 438); g.closePath(); g.fill(); g.beginPath(); g.ellipse(X, 474, 26, 11, 0, 0, 7); g.fill(); g.fillStyle = '#ffffff90'; g.fillRect(X - 6, 452, 4, 44); g.fillStyle = c; g.beginPath(); g.ellipse(X, 519, 106, 13, 0, 0, 7); g.fill(); g.fillStyle = '#ffffff66'; g.beginPath(); g.ellipse(X, 516, 92, 6, 0, 0, 7); g.fill();
}
function vidros(estilo, forma, o) { // o que não muda é desenhado uma vez: o fundo e a frente do vidro
  const f = FORMAS[forma], [tipo, metal] = ACABA[estilo] || ACABA.limpo, tons = ARO[metal] || ARO.claro, { cor, cor2, fundo, texto } = o;
  const atras = folha(g => {
    traca(g, f, 6);
    if (tipo === 'tinta') { g.fillStyle = metal ? fundo : cor2; g.fill(); g.save(); g.clip(); g.fillStyle = metal ? hexa(cor2, .16) : hexa(cor, .55); if (metal) for (let i = -10; i < 40; i++) { g.save(); g.translate(i * 20, 0); g.rotate(.5); g.fillRect(0, -200, 4, 1200); g.restore(); } else for (let y = 80; y < 540; y += 14) for (let x = (y / 14 % 2) * 7; x < W; x += 14) { g.beginPath(); g.arc(x, y, Math.max(0, (y - 200) / 62), 0, 7); g.fill(); } g.restore(); return; }
    if (tipo === 'pixel') { g.fillStyle = hexa(fundo, .82); g.fill(); return; }
    if (tipo === 'linha') { g.fillStyle = hexa(fundo, .62); g.fill(); g.save(); g.clip(); g.strokeStyle = hexa(cor, .14); g.lineWidth = 1; for (let i = 0; i < 660; i += 24) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.moveTo(i, 0); g.lineTo(i, A); g.stroke(); } g.restore(); return; }
    if (tipo === 'tubo') { g.fillStyle = hexa(fundo, .72); g.fill(); g.save(); g.clip(); g.fillStyle = grad(g, 0, 250, 0, 530, hexa(cor2, 0), hexa(cor2, .42)); g.fillRect(0, 0, W, A); g.restore(); return; }
    g.fillStyle = grad(g, 40, 0, 440, 0, [0, hexa(cor, .42)], [.16, '#ffffff24'], [.3, hexa(fundo, .26)], [.72, hexa(fundo, .26)], [.86, '#ffffff1f'], [1, hexa(cor2, .42)]); g.fill(); g.save(); g.clip(); g.fillStyle = grad(g, 0, 380, 0, 530, '#0000', metal === 'ferro' ? hexa(cor, .75) : hexa(cor2, .34)); g.fillRect(0, 0, W, A);
    if (tipo === 'cristal') { g.strokeStyle = '#ffffff26'; g.lineWidth = 2; for (let i = -14; i < 16; i++) { g.beginPath(); g.moveTo(X + i * 34 - 130, 540); g.lineTo(X + i * 34 + 130, 270); g.moveTo(X + i * 34 + 130, 540); g.lineTo(X + i * 34 - 130, 270); g.stroke(); } } g.restore();
    g.strokeStyle = '#ffffff47'; g.lineWidth = 3; g.beginPath(); g.ellipse(X, f.perfil[0][1], f.perfil[0][0] - 2, 9, 0, 0, 7); g.stroke();
  });
  const frente = folha(g => {
    g.lineJoin = g.lineCap = 'round';
    if (tipo === 'tinta') { traca(g, f, 7); g.strokeStyle = metal ? texto : fundo; g.lineWidth = metal ? 11 : 13; g.stroke(); const w = f.perfil[0][0], y = f.perfil[0][1]; g.fillStyle = cor; g.beginPath(); g.roundRect(X - w - 20, y - 26, w * 2 + 40, 36, metal ? 2 : 13); g.fill(); g.lineWidth = metal ? 8 : 10; g.stroke(); if (f === FORMAS.taca) { g.fillStyle = cor; g.beginPath(); g.moveTo(X - 22, 446); g.lineTo(X - 14, 496); g.lineTo(X - 92, 520); g.lineTo(X + 92, 520); g.lineTo(X + 14, 496); g.lineTo(X + 22, 446); g.closePath(); g.fill(); g.stroke(); } g.strokeStyle = '#ffffffd0'; g.lineWidth = 12; g.save(); g.setLineDash(metal ? [26, 16] : [150, 26, 16, 900]); traca(g, f, -14); g.lineDashOffset = -70; g.globalAlpha = metal ? .5 : .9; g.beginPath(); const p = contorno(f, -18).slice(2, -4); p.forEach(([w, y], i) => i ? g.lineTo(X - w, y) : g.moveTo(X - w, y)); g.stroke(); g.restore(); return; }
    if (tipo === 'tubo') { for (const [k, c, ls] of [[7, cor, [[16, .25], [8, .8], [3, 1]]], [-6, cor2, [[8, .2], [2, .7]]]]) for (const [w, a] of ls) { traca(g, f, k); g.lineWidth = w; g.strokeStyle = w === 3 ? '#ffffff' : c; g.globalAlpha = a; g.shadowColor = c; g.shadowBlur = 22; g.stroke(); } g.globalAlpha = 1; const w = f.perfil[0][0], y = f.perfil[0][1]; for (const [l, a, c] of [[14, .4, cor2], [7, 1, cor2], [2.5, 1, '#fff']]) { g.globalAlpha = a; g.strokeStyle = c; g.shadowColor = cor2; g.lineWidth = l; g.beginPath(); g.roundRect(X - w - 12, y - 20, w * 2 + 24, 24, 11); g.stroke(); if (f === FORMAS.taca) { g.beginPath(); g.moveTo(X, 446); g.lineTo(X, 512); g.moveTo(X - 84, 516); g.lineTo(X + 84, 516); g.stroke(); } } g.globalAlpha = 1; return; }
    if (tipo === 'linha') { traca(g, f, 5); g.lineWidth = 2.5; g.strokeStyle = cor; g.stroke(); traca(g, f, 12); g.setLineDash([3, 9]); g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); const w = f.perfil[0][0], y = f.perfil[0][1]; g.strokeRect(X - w - 14, y - 18, w * 2 + 28, 16); if (f === FORMAS.taca) { g.strokeRect(X - 8, 446, 16, 62); g.strokeRect(X - 90, 508, 180, 10); } g.fillStyle = texto; g.font = '600 15px "JetBrains Mono",monospace'; for (let i = 1; i < 5; i++) { const yy = passa(f.base, f.perfil[0][1] + 30, i / 4.6), W2 = larguraEm(f, yy); g.fillStyle = i > 3 ? o.cor2 : cor; g.fillRect(X + W2 - 30, yy, 26, 2.5); g.fillText(i * 25, X + W2 - 62 - (i > 3 ? 8 : 0), yy + 6); } return; }
    if (tipo === 'pixel') { traca(g, f, 8); g.lineWidth = 16; g.strokeStyle = texto; g.stroke(); const w = f.perfil[0][0], y = f.perfil[0][1]; g.fillStyle = cor; g.fillRect(X - w - 22, y - 28, w * 2 + 44, 32); g.fillStyle = '#fff8'; g.fillRect(X - w - 22, y - 28, w * 2 + 44, 9); if (f === FORMAS.taca) { g.fillStyle = cor; g.fillRect(X - 15, 446, 30, 60); g.fillRect(X - 95, 498, 190, 24); } g.fillStyle = '#ffffffc0'; const q = larguraEm(f, 260); g.fillRect(X - q + 18, 226, 14, 90); g.fillRect(X - q + 18, 332, 14, 18); return; }
    traca(g, f, 6); g.save(); g.clip(); // reflexos: janela à esquerda, faixa fina à direita e a base grossa
    const faixa = (s, de, ate, w1, w2, al) => { g.beginPath(); const ys = []; for (let y = de; y <= ate; y += 10) ys.push(y); ys.forEach((y, i) => { const x = X + s * (larguraEm(f, y) - w1); i ? g.lineTo(x, y) : g.moveTo(x, y); }); ys.reverse().forEach(y => { const q = Math.sin(vai(y, de, ate) * 3.14); g.lineTo(X + s * (larguraEm(f, y) - w1 - w2 * Math.sqrt(q)), y); }); g.closePath(); g.fillStyle = grad(g, 0, de, 0, ate, `rgba(255,255,255,${al})`, `rgba(255,255,255,${al * .25})`); g.fill(); };
    const t0 = f.perfil[0][1], b = f.base; faixa(-1, t0 + 70, b - 90, 14, 30, .62); faixa(-1, t0 + 90, b - 170, 54, 10, .34); faixa(1, t0 + 60, b - 50, 10, 10, .5); if (f !== FORMAS.taca) { g.fillStyle = grad(g, 0, b - 30, 0, b + 6, '#ffffff00', '#ffffff59', '#ffffff14'); g.fillRect(0, b - 30, W, 40); } if (metal === 'arco') { g.fillStyle = grad(g, 60, 80, 420, 520, '#7be8ff4d', '#ff9de052', '#fff1a02e', '#9dffd04d', '#a58bff59'); g.fillRect(0, 0, W, A); } if (metal === 'ferro') { g.strokeStyle = cor; g.shadowColor = cor; g.shadowBlur = 12; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 500); g.lineTo(110, 470); g.lineTo(128, 482); g.lineTo(168, 452); g.moveTo(410, 480); g.lineTo(372, 458); g.lineTo(362, 430); g.stroke(); } g.restore();
    traca(g, f, 5); g.lineWidth = 7; g.strokeStyle = '#ffffff30'; g.stroke(); traca(g, f, 7); g.lineWidth = 2.5; g.strokeStyle = metal === 'arco' ? grad(g, 60, 80, 420, 520, ...ARO.arco) : metal === 'ouro' ? '#f6d98ccc' : metal === 'ferro' ? '#d8a58acc' : '#ffffffd0'; g.stroke(); aro(g, f, tons, cor); pe(g, f, tons);
  });
  return tipo === 'pixel' ? [quadradinhos(atras), quadradinhos(frente)] : [atras, frente];
}
const quadradinhos = c => folha(g => { const n = 8, m = document.createElement('canvas'); m.width = W / n; m.height = A / n; const q = m.getContext('2d'); q.drawImage(c, 0, 0, m.width, m.height); const d = q.getImageData(0, 0, m.width, m.height); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 90 ? (d.data[i] > 215 ? 255 : 200) : 0; q.putImageData(d, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(m, 0, 0, W, A); });
const larguraEm = (f, y) => { const p = f.perfil; for (let i = 1; i < p.length; i++) if (y <= p[i][1]) return passa(p[i - 1][0], p[i][0], lim((y - p[i - 1][1]) / (p[i][1] - p[i - 1][1] || 1))); return 0; };
/* área de dentro, para o tamanho dos presentes caber certinho na quantidade que a pessoa pediu */
const area = f => { let s = 0; for (let y = f.perfil[0][1] + 40; y < f.base; y += 4) s += larguraEm(f, y) * 8; return s; };
const paredes = f => { const p = f.perfil.map(([w, y]) => [w, y]), l = []; for (const s of [-1, 1]) for (let i = 1; i < p.length; i++) { const a = [X + s * p[i - 1][0], p[i - 1][1]], b = [X + s * p[i][0], p[i][1]], dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy); let nx = -dy / c, ny = dx / c; if (nx * (X - (a[0] + b[0]) / 2) + ny * (300 - (a[1] + b[1]) / 2) < 0) { nx = -nx; ny = -ny; } l.push([a[0], a[1], dx / c, dy / c, c, nx, ny]); } return l; };

function mexer(s, dt) { // posição primeiro, velocidade depois: a pilha assenta sem tremer. Devolve se ainda há movimento
  const n = 3, d = dt / n; let vivo = false; if (!s.b.length || !d) return false;
  const quica = (b, nx, ny, v) => { if (v < -260) { b.qx -= nx * v * .3; b.qy -= ny * v * .3; } };
  /* em ordem da esquerda para a direita, só os vizinhos se conferem: com 200 presentes continua leve */
  const ord = s.ord = s.b.slice(); let maior = 0; for (const b of ord) maior = Math.max(maior, b.r);
  for (let k = 0; k < n; k++) {
    for (const b of s.b) { b.ax = b.x; b.ay = b.y; b.qx = b.qy = b.toca = 0; if (b.dorme) continue; b.vy += 2300 * d; b.x += b.vx * d; b.y += b.vy * d; }
    for (let i = 1; i < ord.length; i++) { const b = ord[i]; let j = i - 1; while (j >= 0 && ord[j].x > b.x) { ord[j + 1] = ord[j]; j--; } ord[j + 1] = b; }
    for (let vez = 0; vez < 3; vez++) {
      for (let i = 0; i < ord.length; i++) { const a = ord[i]; for (let j = i + 1; j < ord.length; j++) { const b = ord[j]; if (b.x - a.x > a.r + maior) break; if (a.dorme && b.dorme) continue; const dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r, q = dx * dx + dy * dy; if (q >= r * r || !q) continue; const c = Math.sqrt(q), nx = dx / c, ny = dy / c, e = r - c, v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny, pa = a.dorme ? 0 : b.dorme ? 1 : .5; if (vez === 0) { quica(a, -nx, -ny, v / 2); quica(b, nx, ny, v / 2); if (v < -200 || e > 3) a.dorme = b.dorme = a.calma = b.calma = 0; } a.x -= nx * e * pa; a.y -= ny * e * pa; b.x += nx * e * (1 - pa); b.y += ny * e * (1 - pa); a.toca = b.toca = 1; } }
      for (const b of s.b) { if (b.dorme) continue; if (s.junta && b.y < s.topo) b.fora = Math.abs(b.x - X) > s.f.perfil[0][0]; if (b.y < s.topo - 10 && !(s.junta && b.tocou)) { const m = s.f.boca - b.r * .7; b.x = lim(b.x, X - m, X + m); if (b.toca) b.tocou = 1; continue; } b.tocou = 1; const sg = b.fora ? -1 : 1; if (b.fora) { if (b.y + b.r > s.f.base + 8) { if (vez === 0) quica(b, 0, -1, -b.vy); b.y = s.f.base + 8 - b.r; b.toca = 1; } const l = b.x < X ? -1 : 1, d = (s.rampa.x - Math.abs(b.x - X)) * s.rampa.c - (s.f.base - b.y) * s.rampa.s; if (d < b.r) { b.x -= l * (b.r - d) * s.rampa.c; b.y += (b.r - d) * s.rampa.s; b.toca = 1; } } for (const [x, y, dx, dy, c, nx, ny] of s.paredes) { const t = lim((b.x - x) * dx + (b.y - y) * dy, 0, c), qx = b.x - x - dx * t, qy = b.y - y - dy * t, lado = (qx * nx + qy * ny) * sg, dist = Math.hypot(qx, qy); if (dist >= b.r && lado >= 0 || lado < -b.r * 2 || (lado < 0 && (t <= 0 || t >= c))) continue; const e = b.r - (lado < 0 ? -dist : dist), ponta = dist > .01 && lado >= 0 && (t <= 0 || t >= c), ux = ponta ? qx / dist : nx * sg, uy = ponta ? qy / dist : ny * sg; if (vez === 0) quica(b, ux, uy, b.vx * ux + b.vy * uy); b.x += ux * e; b.y += uy * e; b.toca = 1; } }
    }
    for (const b of s.b) { if (b.dorme) continue; const f = b.toca ? .985 : 1; b.vx = lim((b.x - b.ax) / d, -1500, 1500) * f + b.qx; b.vy = lim((b.y - b.ay) / d, -900, 1800) * f + b.qy; b.va = b.toca ? passa(b.va, b.vx / b.r * .8, .25) : b.va; b.a += b.va * d; }
  }
  for (const b of s.b) { b.idade = (b.idade || 0) + dt; const m = Math.hypot(b.x - b.px, b.y - b.py) / dt; b.px = b.x; b.py = b.y; b.calma = m < 30 ? (b.calma || 0) + dt : 0; if (b.calma > .3 && !s.agita) { b.dorme = 1; b.vx = b.vy = b.va = 0; } else if (!b.dorme) vivo = true; }
  return vivo;
}
const usado = s => s.b.reduce((t, b) => t + b.r * b.r * 3.1416, 0) / s.area;
/* o chão de cada lado do pote: uma rampa invisível dá ao monte a forma de monte */
function chao(s, l) { const f = s.f, x0 = X + l - 8, x1 = f.perfil[0][0] + 72, q = Math.hypot(x0 - x1, f.base - s.topo); s.rampa = { x: x0, c: (f.base - s.topo) / q, s: (x0 - x1) / q }; let a = 0; for (let y = s.topo + 30; y < f.base; y += 4) a += Math.max(0, x0 - (x0 - x1) * (f.base - y) / (f.base - s.topo) - larguraEm(f, y)) * 8; s.cabeTudo = s.area * .78 + a * .84; }
const encolhe = (s, k) => { s.esc *= k; for (const b of s.b) { b.r *= k; b.dorme = b.calma = 0; } };
const raio = (s, o, moedas) => Math.min(Math.sqrt(s.area * .8 / (o.cabe * 3.1416)) * (1 + (nivel(moedas) - 1) * .07), s.f.boca * .8) * s.esc;
function solta(n, c, s, { im, moedas, vale = 1, teste }) {
  const r = raio(s, c.o, moedas); s.b.push({ im, r, teste, vale, x: X + R(-1, 1) * Math.max(0, s.f.boca - r) * .7, y: -r - R(0, 40), px: 0, py: 0, vx: R(-60, 60), vy: 260, a: R(-.5, .5), va: R(-4, 4) }); s.total += vale; txt(n, '.quantos', num(s.total));
}
/* ao abrir, o pote já vem com o que a live ganhou até ali, assentado. Se o OBS recarregar a página, nada se perde */
async function lembrar(n, c) {
  const s = n._s, l = Object.values(c.estado.por_presente || {}).filter(x => x.quantidade > 0), tudo = l.reduce((t, x) => t + x.quantidade, 0); if (!tudo) return; const cabem = Math.min(tudo, 130), fila = []; for (const x of l) { const im = await buscar(x.imagem) || caixaPresente, q = Math.max(1, Math.round(x.quantidade / tudo * cabem)); for (let i = 0; i < q; i++) fila.push({ im, moedas: x.moedas || 0, o: Math.random() }); }
  if (n._t.fim) return; fila.sort((a, b) => a.o - b.o); const calmo = n.querySelector('.quantos'), ja = s.total; for (let k = 0; fila.length || k > 0; ) { if (fila.length) { solta(n, c, s, fila.pop()); k = 110; } mexer(s, .02); if (!fila.length) k--; if (s.quando !== 'festa' && peso(s) > s.cabeTudo) encolhe(s, .99); } for (const b of s.b) b.caiu = 1; s.total = ja + tudo; txt(calmo.parentNode, '.quantos', num(s.total)); n._t.rodar();
}
const deTeste = e => !!e.teste || String(e.id).startsWith('teste');
const peso = s => s.b.reduce((t, b) => t + b.r * b.r * 3.1416, 0);
/* a festa: tudo flutua, sai em espiral, roda em volta do pote, e volta como uma luz que mostra a conta */
const SOBE = 1, RODA = 3.6, LUZ = 4.5, FIM = 8.2;
function festa(n, c, s) {
  s.festa = .0001; s.cheios++; const T = n._t; n.classList.add('encheu'); txt(n, '.tit', c.o.cheio); if (c.o.som && c.toca) { Som.saida.volume = c.toca / 140; Som.subida(LUZ, 5); } T.rodar();
}
function volta(n, c, s, f, dt, MX, k) {
  const T = n._t;
  if (f >= SOBE && !s.anel) { s.agita = 0; s.anel = s.b.sort((a, b) => a.y - b.y).map((b, i, l) => ({ im: b.im, r: Math.max(17, b.r), x: b.x, y: b.y, a: b.a, t0: SOBE + i / l.length * 1.1, fase: i / l.length * 6.2832 * Math.ceil(l.length / 26), R: 206 + (i % 3) * 17 })); s.b = []; }
  if (f >= LUZ && !s.foi) { s.foi = 1; s.anel = []; const y = M + 330; T.anel(MX + X, y, 330, k[0], 14, 1.1); T.anel(MX + X, y, 250, '#ffffff', 5, .9, .1); T.papeis(MX + X, M + s.topo, 46, k, 760, .5); const e = n.querySelector('.conta-f'); e.hidden = false; const v = s.total, b = e.firstChild, t0 = performance.now(); clearInterval(s.iv); s.iv = setInterval(() => { const q = Math.min(1, (performance.now() - t0) / 900); b.textContent = num(Math.round(v * (1 - (1 - q) ** 3))); if (q === 1) clearInterval(s.iv); }, 40); if (c.o.som && c.toca) Som.impacto(4); }
  if (s.foi && f < FIM - 2 && Math.random() < dt * 9) T.por({ x: MX + X + R(-150, 150), y: M + R(250, 470), vy: -R(40, 110), cor: k[Math.random() * 2 | 0], luz: 1, r: R(6, 15), v: R(.7, 1.3), encolhe: 1 });
  if (f > FIM - .6) n.querySelector('.conta-f').classList.add('sai');
  if (f > FIM) { Object.assign(s, { festa: 0, foi: 0, anel: null, total: 0, esc: 1 }); n.classList.remove('encheu'); const e = n.querySelector('.conta-f'); e.hidden = true; e.classList.remove('sai'); txt(n, '.tit', c.o.titulo); txt(n, '.quantos', '0'); }
}
/* onde cada presente está na volta; z diz se passa na frente do pote ou atrás */
function orbita(v, f) {
  const p = vai(f, v.t0, v.t0 + 1.15), e = p * p * (3 - 2 * p), giro = v.fase + Math.max(0, f - SOBE) * 2.1 + Math.max(0, f - RODA) ** 2 * 7, fecha = 1 - vai(f, RODA, LUZ) ** 2, Q = v.R * fecha, ox = X + Math.cos(giro) * Q, z = Math.sin(giro), oy = passa(330, 300, fecha) + z * Q * .3;
  const mx = X + (v.x - X) * .3, my = -30, u = 1 - e, x = u * u * v.x + 2 * u * e * mx + e * e * ox, y = u * u * v.y + 2 * u * e * my + e * e * oy; return [x, y, e < .55 ? -.01 : z, (1 + z * .24 * e) * passa(.35, 1, fecha), p <= 0];
}
const pinta = (g, im, x, y, r, a) => { const q = r * 2.36 / Math.max(im.width, im.height); g.save(); g.translate(x, y); g.rotate(a); g.drawImage(im, -im.width * q / 2, -im.height * q / 2, im.width * q, im.height * q); g.restore(); };
/* quem parou é girado e reduzido uma vez só: refazer isso com cem presentes a cada quadro é o que travava */
function deitado(g, b) {
  if (!b.dorme) return pinta(g, b.im, b.x, b.y, b.r, b.a);
  const k = b.r + '|' + b.a; if (b.sk !== k) { const l = Math.ceil(b.r * 2.36 * 1.42) + 2; b.sk = k; b.sc ||= document.createElement('canvas'); b.sc.width = b.sc.height = l; pinta(b.sc.getContext('2d'), b.im, l / 2, l / 2, b.r, b.a); }
  g.drawImage(b.sc, Math.round(b.x - b.sc.width / 2), Math.round(b.y - b.sc.height / 2));
}
const sombra = (g, s) => { if (!s.junta || !s.b.some(b => b.fora)) return; g.save(); g.globalAlpha = .3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(X, s.f.base + 9, X + LADO - 20, 9, 0, 0, 7); g.fill(); g.restore(); };
/* atrás, dentro e, por cima do vidro, o que transbordou */
function cena(g, s, f) {
  sombra(g, s); const l = (s.anel || []).map((v, i) => [v, ...orbita(v, f), i]); for (const [v, x, y, z, k, dentro] of l) if (z < 0 && !dentro) pinta(g, v.im, x, y, v.r * k, v.a);
  g.drawImage(s.v[0], 0, 0); for (const b of s.b) if (!b.fora) deitado(g, b); for (const [v, x, y, z, k, dentro] of l) if (dentro) pinta(g, v.im, x, y, v.r, v.a);
  if (f > RODA) { const q = vai(f, RODA, LUZ) * (1 - vai(f, FIM - 1, FIM)); g.save(); traca(g, s.f, 2); g.clip(); g.globalCompositeOperation = 'lighter'; const d = g.createRadialGradient(X, 330, 0, X, 330, 270); d.addColorStop(0, hexa(s.luz, .95 * q)); d.addColorStop(.45, hexa(s.luz, .5 * q)); d.addColorStop(1, hexa(s.luz, 0)); g.fillStyle = d; g.fillRect(0, 0, W, A); g.restore(); }
  g.drawImage(s.v[1], 0, 0); for (const b of s.b) if (b.fora) deitado(g, b); for (const [v, x, y, z, k] of l) if (z >= 0) pinta(g, v.im, x, y, v.r * k, v.a);
}
function quadro(n, c, g, dt) {
  const s = n._s, T = n._t, k = [c.o.cor, c.o.cor2, '#ffffff'], MX = M + n._l; s.t += dt; s.atraso -= dt; s.luz = k[0];
  if (!s.festa && s.espera.length && s.atraso <= 0) { solta(n, c, s, s.espera.shift()); s.atraso = s.espera.length > 12 ? .06 : .13; }
  if (!s.festa && s.quando !== 'festa') {
    if (peso(s) > s.cabeTudo || s.quando === 'dentro' && s.b.some(b => b.idade > 1.4 && b.y < s.topo + 26)) encolhe(s, 1 - dt * .16);
    if (s.b.length > TETO) { const b = s.b.find(b => !b.some); if (b) b.some = 1; } for (const b of s.b) if (b.some) b.r *= Math.exp(-dt * 9); if (s.b.some(b => b.some && b.r < 3)) { s.b = s.b.filter(b => !b.some || b.r >= 3); for (const b of s.b) b.dorme = b.calma = 0; }
  }
  let vivo = mexer(s, dt) || s.espera.length > 0; if (s.pulso > .01) { s.pulso *= Math.exp(-dt * 6); vivo = true; }
  for (const b of s.b) if (!b.caiu && b.y > s.topo - 60 && b.tocou && Math.abs(b.vy) < 140) { b.caiu = 1; s.pulso = Math.min(1, s.pulso + .4); T.estouro(MX + b.x, M + b.y + b.r * .6, 5, k, 220); }
  if (s.quando === 'festa' && !s.festa && (usado(s) >= .74 && !s.b.some(b => b.idade < .7) || s.b.some(b => b.idade > 1.6 && b.y < s.topo + 34))) festa(n, c, s);
  let tr = 0; if (s.festa) { s.festa += dt; const f = s.festa; vivo = true; tr = f < SOBE ? ent(f / SOBE) * 7 : 0; s.agita = f < SOBE; if (f < SOBE) for (const b of s.b) { b.dorme = 0; b.vy -= dt * 2300 * lim(f * 1.35) * (1 + R(-.2, .25)); b.vx += R(-60, 60) * f; } volta(n, c, s, f, dt, MX, k); }
  g.save(); g.translate(MX, M); g.save(); if (tr) { g.translate(X + R(-1, 1) * tr, 520); g.rotate(R(-1, 1) * tr * .0016); g.translate(-X, -520); } else g.translate(Math.round(Math.sin(s.t * 40) * s.pulso * 1.5), 0); if (s.brilha) T.brilho(X, 330, 300, k[0], s.brilha);
  cena(g, s, s.festa || 0); g.restore(); if (s.festa) T.brilho(X, 330, 330, k[0], lim(s.festa / LUZ) * (1 - vai(s.festa, FIM - 1.4, FIM)) * .5); g.restore();
  if (!vivo && !T.p.length && !T.aneis.length && T.clarao < .01) { s.parado = 1; return false; } s.parado = 0; return true;
}
const ent = x => x * x;
/* quando para, o último quadro fica na tela: o motor de partículas apagaria */
function parar(n) { const T = n._t, s = n._s; if (!s.parado) return; const g = T.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, T.w, T.a); g.setTransform(1, 0, 0, 1, M + n._l, M); cena(g, s, 0); }

export default {
  nome: 'Pote de presentes', grupo: 'Presentes', tamanho: ({ o }) => [W + (o.quando === 'junta' ? 2 * LADO : 0), A], usa: ['evento', 'por_presente', 'toca'], resumo: 'Os presentes da live caem, rolam e vão se acumulando. Quando enche, transborda e o monte cresce em volta.',
  estilos: estilos(), opcoes: [
    { id: 'forma', nome: 'Recipiente', tipo: 'escolha', itens: Object.entries(FORMAS).map(([k, f]) => [k, f.nome]), padrao: 'pote' }, { id: 'titulo', nome: 'Texto da etiqueta', tipo: 'texto', padrao: 'Pote da live' }, { id: 'quando', nome: 'Quando encher', tipo: 'escolha', itens: [['junta', 'Transbordar e continuar juntando em volta'], ['dentro', 'Continuar juntando só dentro do pote'], ['festa', 'Festejar e começar de novo']], padrao: 'junta', refaz: true }, { id: 'lembra', nome: 'Ao abrir, já mostrar os presentes desta live', tipo: 'liga', padrao: true }, { id: 'cheio', nome: 'Texto da festa', tipo: 'texto', padrao: 'Pote cheio!' },
    { id: 'cabe', nome: 'Presentes para encher, mais ou menos', tipo: 'faixa', min: 15, max: 120, padrao: 40 }, { id: 'conta', nome: 'Mostrar quantos já caíram', tipo: 'liga', padrao: true }, { id: 'som', nome: 'Som da festa', tipo: 'liga', padrao: true },
  ],
  testes: ['Soltar um presente', 'Soltar 10', 'Encher o pote'],
  testar(n, c, i, sorteia) { const m = i === 2 ? n._s.quando === 'festa' ? Math.ceil(c.o.cabe * 1.25) - n._s.b.length : 50 : i ? 10 : 1; for (let k = 0; k < Math.max(1, m); k++) this.evento(n, c, { ...sorteia(), id: 'teste' + Math.random(), quantidade: 1 }); },
  criar(c) {
    const n = h('div.pote', null, h('div.rotulo.caixa', null, h('span.tit.corta'), h('b.quantos', null, '0')), h('div.conta-f', { hidden: true }, h('b', null, '0'), h('span', null, 'presentes'))), l = n._l = c.o.quando === 'junta' ? LADO : 0, t = n._t = new Tela(W + 2 * l + 2 * M, A + 2 * M, (g, dt) => quadro(n, c, g, dt)); n._s = { b: [], espera: [], atraso: 0, pulso: 0, t: 0, total: 0, cheios: 0, festa: 0, esc: 1, quando: c.o.quando, junta: c.o.quando === 'junta' }; n.style.width = W + 2 * l + 'px'; t.el.style.width = t.w + 'px'; n._vistos = new Map(); n.prepend(t.el); t.borda = 70; t.calmo = 0;
    const passo = t.passo.bind(t); t.passo = dt => { const segue = passo(dt); if (!segue) parar(n); return segue; }; return n;
  },
  pintar(n, c) {
    const { o } = c, s = n._s, f = FORMAS[o.forma] || FORMAS.pote, k = [c.estilo, o.forma, o.cor, o.cor2, o.fundo, o.texto].join(); if (!s.festa) txt(n, '.tit', o.titulo); n.querySelector('.quantos').hidden = !o.conta;
    if (s.k !== k) { if (s.forma !== o.forma) { for (const b of s.b) { b.y = Math.min(b.y, 300) - 260; b.x = X + (b.x - X) * .3; b.dorme = 0; } } Object.assign(s, { k, forma: o.forma, f, v: vidros(c.estilo, FORMAS[o.forma] ? o.forma : 'pote', o), paredes: paredes(f), topo: f.perfil[0][1], area: area(f), brilha: { neon: .4, magma: .42, vidro: .2, holo: .22 }[c.estilo] || 0 }); }
    if (s.cabe && s.cabe !== o.cabe) { const q = Math.sqrt(s.cabe / o.cabe); for (const b of s.b) { b.r *= q; b.dorme = b.calma = 0; } } s.cabe = o.cabe; chao(s, n._l); if (s.quando === 'dentro') s.cabeTudo = s.area * .74; const pp = Object.keys(c.estado.por_presente || {}).length; if (!s.leu && c.estado.por_presente) { s.leu = 1; if (o.lembra && s.quando !== 'festa' && pp) lembrar(n, c); } /* só a primeira lista: depois, o mesmo presente chega também em evento() */ if (s.tinha && !pp && Date.now() - (s.prova || 0) > 20000) { /* live nova; o fim de um teste não esvazia */ s.b = []; s.total = 0; s.esc = 1; txt(n, '.quantos', '0'); } s.tinha = pp; n._t.rodar();
  },
  async evento(n, c, e) {
    if (e.tipo !== 'presente') return; const ja = n._vistos.get(e.id) || 0, q = Math.max(0, (e.quantidade || 1) - ja); if (!q) return; if (e.teste || String(e.id).startsWith('teste')) n._s.prova = Date.now(); if (n._vistos.size > 60) n._vistos.clear(); n._vistos.set(e.id, e.quantidade || 1);
    const im = await buscar(e.imagem) || caixaPresente, s = n._s; if (n._t.fim) return; const cada = (e.moedas || 0) / Math.max(1, e.quantidade); const cai = Math.max(1, Math.min(q, 60 - s.espera.length)); for (let i = 0; i < cai; i++) s.espera.push({ im, moedas: cada, vale: i < cai - 1 ? 1 : q - cai + 1, teste: deTeste(e) }); if (deTeste(e)) { clearTimeout(n._volta); n._volta = setTimeout(() => this.limpaTeste(n), 12000); } n._t.rodar();
  },
  limpaTeste(n) {
    const s = n._s, fora = [...s.b, ...s.espera].filter(x => x.teste); if (!fora.length || n._t.fim) return; if (s.festa) { n._volta = setTimeout(() => this.limpaTeste(n), 3000); return; }
    s.total = Math.max(0, s.total - s.b.reduce((t, b) => t + (b.teste ? b.vale : 0), 0)); s.b = s.b.filter(b => !b.teste); s.espera = s.espera.filter(x => !x.teste); for (const b of s.b) b.dorme = b.calma = 0; if (!s.b.length) s.esc = 1; txt(n, '.quantos', num(s.total)); s.parado = 0; n._t.rodar();
  },
  largar(n) { clearTimeout(n._volta); clearInterval(n._s.iv); n._t.largar(); },
};
