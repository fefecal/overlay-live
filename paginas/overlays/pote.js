import { h, txt, num, acharPresente } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, buscar, caixaPresente, nivel, hexa, lim, vai, passa, sai3, R } from '../emocao.js';
import { degrau, festa as reagir } from '../degrau.js';
import * as Som from '../som-cena.js';
import { World, Vec2, PolygonShape, ChainShape } from '../fisica.js';
/* Um pote de vidro de verdade: os presentes caem, batem, rolam e se encaixam pelo formato de cada um. Quando enche, transborda e o
   monte cresce em volta; para sempre caber mais, tudo se afasta um pouquinho. Quem quiser, troca por uma festa que esvazia o pote.
   Quando tudo para, a conta e o desenho param juntos e não gastam nada. O número vem do motor, que é quem sabe o total da live. */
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

/* ---------- os objetos ---------- */
const PM = 50, PASSO = 1 / 60, v2 = (x, y) => new Vec2(x / PM, y / PM); // PM: quantos pontos da tela valem um metro na conta
/* o contorno do presente, tirado do próprio desenho: até 8 pontas, com área 1 e em volta do centro de massa */
const moldes = new WeakMap(), BOLA = Array.from({ length: 8 }, (_, i) => [Math.cos(i * .7854) * .595, Math.sin(i * .7854) * .595]);
const cruza = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function molde(im) {
  if (moldes.has(im)) return moldes.get(im); const Q = 48, k = Q / Math.max(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = Q; let m = { pontas: BOLA, dx: 0, dy: 0, k: 1.19 / Math.max(im.width, im.height) };
  try {
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, im.width * k, im.height * k); const d = g.getImageData(0, 0, Q, Q).data, p = [];
    for (let y = 0; y < Q; y++) { let a = -1, b = -1; for (let x = 0; x < Q; x++) if (d[(y * Q + x) * 4 + 3] > 110) { if (a < 0) a = x; b = x; } if (a >= 0) p.push([a, y], [a, y + 1], [b + 1, y], [b + 1, y + 1]); }
    p.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const meia = l => { const r = []; for (const q of l) { while (r.length > 1 && cruza(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q); } r.pop(); return r; }, casco = [...meia(p), ...meia([...p].reverse())];
    while (casco.length > 8) { let qual = 0, menor = 1e9; casco.forEach((q, i) => { const t = cruza(casco.at(i - 1), q, casco[(i + 1) % casco.length]); if (t < menor) { menor = t; qual = i; } }); casco.splice(qual, 1); }
    let S = 0, x = 0, y = 0; casco.forEach((a, i) => { const b = casco[(i + 1) % casco.length], t = a[0] * b[1] - b[0] * a[1]; S += t; x += (a[0] + b[0]) * t; y += (a[1] + b[1]) * t; }); S /= 2; x /= 6 * S; y /= 6 * S;
    if (S > 60) { const e = 1 / Math.sqrt(S); m = { pontas: casco.map(([a, b]) => [(a - x) * e, (b - y) * e]), dx: (im.width * k / 2 - x) * e, dy: (im.height * k / 2 - y) * e, k: k * e }; }
  } catch { /* desenho de fora sem permissão de leitura: vira uma bola */ }
  moldes.set(im, m); return m;
}
/* o desenho já no tamanho de uso e com uma sombra fina, que separa um presente do outro na pilha */
const fichas = new Map(), FOLGA = 5;
function ficha(im, m, lado) {
  const t = Math.max(8, Math.ceil(lado * m.k * Math.max(im.width, im.height) / 6) * 6), k = im.src + '|' + t; let f = fichas.get(im === caixaPresente ? 'caixa|' + t : k); if (f) return f; if (fichas.size > 160) fichas.clear();
  const q = t / Math.max(im.width, im.height), w = im.width * q, a = im.height * q; f = document.createElement('canvas'); f.width = w + FOLGA * 2; f.height = a + FOLGA * 2; const g = f.getContext('2d'); g.imageSmoothingQuality = 'high'; g.shadowColor = '#000000a0'; g.shadowBlur = 4; g.shadowOffsetY = 1.5; g.drawImage(im, FOLGA, FOLGA, w, a); f.t = t; fichas.set(im === caixaPresente ? 'caixa|' + t : k, f); return f;
}
/* o contorno curvo do vidro, em pedaços curtos: é nele que os presentes escorregam */
const curva = (f, k) => { const l = []; for (let y = f.perfil[0][1]; y < f.base; y += 12) l.push([larguraEm(f, y) + k, y]); const fundo = f.perfil.at(-2); l.push([fundo[0] + k, fundo[1] + (k ? k * .7 : 0)], [0, f.base + k]); return l; };
/* o que transborda faz um morro: de fora, mais baixo na ponta e mais alto junto do vidro */
const MORRO = .72, morro = (f, y) => X + LADO - 6 - (chaoDe(f) - y) * MORRO;
const chaoDe = f => f === FORMAS.taca ? 528 : f.base + 9;
function mundo(s) {
  const f = s.f, w = s.mundo = new World({ gravity: new Vec2(0, 46), allowSleep: true }), fixo = w.createBody(), liga = (l, atrito) => fixo.createFixture({ shape: new ChainShape(l.map(([x, y]) => v2(x, y))), friction: atrito, restitution: .15 });
  const volta = k => { const d = curva(f, k); return [...d.map(([w, y]) => [X - w, y]), ...d.slice(0, -1).reverse().map(([w, y]) => [X + w, y])]; }; liga(volta(0), .25);
  if (s.junta) { liga(volta(12), .25); const y = chaoDe(f), l = X + LADO - 6; liga([[X - l, -900], [X - l, y], [X + l, y], [X + l, -900]], .7); if (f === FORMAS.taca) { liga([[X - 104, 522], [X - 15, 492], [X - 15, 450]], .3); liga([[X + 15, 450], [X + 15, 492], [X + 104, 522]], .3); } }
  /* a encosta segura só quem já está embaixo dela: o que cai de cima atravessa e entra no morro */
  if (s.junta) for (const q of [-1, 1]) { const alto = chaoDe(f) - (X + LADO - 6 - 150) / MORRO; liga([[X + q * (X + LADO - 6), chaoDe(f)], [X + q * 150, alto]], .5).setUserData('encosta'); }
  else { const b = f.perfil[0][0]; liga([[X - b, -900], [X - b, f.perfil[0][1]]], .05); liga([[X + b, -900], [X + b, f.perfil[0][1]]], .05); }
  w.on('pre-solve', c => { const a = c.getFixtureA(), b = c.getFixtureB(), o = a.getUserData() === 'encosta' ? b : b.getUserData() === 'encosta' ? a : 0; if (o) { const p = o.getBody().getPosition(); if (Math.abs(p.x * PM - X) > morro(f, p.y * PM)) c.setEnabled(false); } });
  w.on('begin-contact', c => { for (const x of [c.getFixtureA(), c.getFixtureB()]) { const b = x.getBody().getUserData(); if (b && !b.caiu) { b.caiu = 1; s.bateu.push(b); } } });
}
/* lado: a raiz da área. O corpo é refeito quando o tamanho muda */
const forma = (b, lado) => { const c = b.corpo; for (let x = c.getFixtureList(); x; ) { const p = x.getNext(); c.destroyFixture(x); x = p; } b.lado = lado; c.createFixture({ shape: new PolygonShape(b.m.pontas.map(([x, y]) => v2(x * lado, y * lado))), density: 1, friction: .42, restitution: .22 }); };
const nasce = (s, im, lado, x, y, a) => { const b = { im, moedas: 0, m: molde(im), x, y, a, vis: lado, idade: 0 }; b.corpo = s.mundo.createBody({ type: 'dynamic', position: v2(x, y), angle: a, linearDamping: .05, angularDamping: .9 }); b.corpo.setUserData(b); forma(b, lado); s.b.push(b); return b; };
const morre = (s, b) => { if (b.corpo) s.mundo.destroyBody(b.corpo); b.corpo = null; };
const ladoDe = (s, o, moedas) => Math.min(Math.sqrt(s.area * .82 / o.cabe) * (1 + (nivel(moedas) - 1) * .07), s.f.boca * 1.35) * s.esc;
const peso = s => s.b.reduce((t, b) => t + b.lado * b.lado, 0);
/* anda a conta em passos iguais, a 30 ou a 60 quadros por segundo; o desenho fica entre um passo e outro. Devolve se algo se mexe */
function mexer(s, dt) {
  s.resto = Math.min(s.resto + dt, PASSO * 4); while (s.resto >= PASSO) { s.resto -= PASSO; for (const b of s.b) { const p = b.corpo.getPosition(); b.ax = p.x; b.ay = p.y; b.aa = b.corpo.getAngle(); } s.mundo.step(PASSO, 6, 3); }
  /* a pilha encostada treme um tiquinho para sempre: quando ninguém mais anda de verdade, todos descansam de uma vez */
  let quieto = true, algum = false; for (const b of s.b) if (b.corpo.isAwake()) { algum = true; const v = b.corpo.getLinearVelocity(); if (v.x * v.x + v.y * v.y > .04 || Math.abs(b.corpo.getAngularVelocity()) > .3) { quieto = false; break; } }
  s.sossego = algum && quieto ? s.sossego + dt : 0; if (s.sossego > .35) { for (const b of s.b) b.corpo.setAwake(false); s.sossego = 0; }
  const q = s.resto / PASSO; let vivo = false;
  for (const b of s.b) {
    const c = b.corpo, p = c.getPosition(), dorme = !c.isAwake(); b.idade += dt; if (!dorme) vivo = true; const k = dorme || b.ax == null ? 1 : q; b.x = passa(b.ax ?? p.x, p.x, k) * PM; b.y = passa(b.ay ?? p.y, p.y, k) * PM; b.a = passa(b.aa ?? c.getAngle(), c.getAngle(), k);
    if (s.junta) b.fora = b.y > s.topo ? Math.abs(b.x - X) > larguraEm(s.f, Math.min(b.y, s.f.base - 1)) : b.y > s.topo - 40 && Math.abs(b.x - X) > s.f.perfil[0][0];
    if (Math.abs(b.vis - b.lado) > .05 || Math.abs(b.dx || 0) + Math.abs(b.dy || 0) > .1) { const e = Math.exp(-dt * 6); b.vis = b.lado + (b.vis - b.lado) * e; b.dx = (b.dx || 0) * e; b.dy = (b.dy || 0) * e; vivo = true; }
  }
  return vivo;
}
const usado = s => peso(s) / s.area;
/* tudo se afasta: cada um diminui um pouco e chega mais perto do fundo do próprio lado, sem atravessar o vidro.
   A conta dá o passo de uma vez; o desenho desliza até lá (dx, dy e vis), para não dar soquinho */
function encolhe(s, k) {
  s.esc *= k; const y0 = s.f.base, y1 = chaoDe(s.f); for (const b of s.b) { const c = b.corpo, p = c.getPosition(), x = p.x * PM, y = p.y * PM, cx = b.fora ? X + Math.sign(x - X) * (X + LADO - 6) : X, cy = b.fora ? y1 : y0; c.setTransform(v2(cx + (x - cx) * k, cy + (y - cy) * k), c.getAngle()); b.ax = b.ay = b.aa = null; b.dx = (b.dx || 0) + (x - cx) * (1 - k); b.dy = (b.dy || 0) + (y - cy) * (1 - k); forma(b, b.lado * k); c.setAwake(true); }
}
function chao(s, l) { const f = s.f; let a = 0; if (l) for (let y = s.topo; y < f.base; y += 4) a += Math.max(0, morro(f, y) - larguraEm(f, y)) * 8; s.cabeTudo = s.area * .84 + a * .66; }
function solta(n, c, s, { im, moedas, teste }) { const lado = ladoDe(s, c.o, moedas), meia = Math.max(0, s.f.boca - lado * .75), b = nasce(s, im, lado, X + R(-1, 1) * meia, -lado - R(0, 30), R(6.28)); b.teste = teste; b.moedas = moedas; b.corpo.setLinearVelocity(new Vec2(R(-1.2, 1.2), R(6, 9))); b.corpo.setAngularVelocity(R(-5, 5)); return b; }
/* a animação do combo e o som dela saem juntos. O alerta do mesmo combo já tem o som dele: aí o pote fica quieto, e com outro alerta tocando ele toca baixo */
const combo = (n, c, e, d, ja) => {
  if (!d) return; const T = n._t, vai = () => {
    if (T.fim) return; reagir(T, T.w / 2, T.a * .46, d, .95); if (!c.o.som_combo || !c.toca) return; const a = c.estado.alertaSoa && n._alerta, soa = a && !a.saindo && a.som !== 'nenhum';
    if (soa && a.combo === e.id && (a.opcoes?.marcos || [10 ** (d + 1)]).includes(10 ** (d + 1))) return; const v = c.toca / 140; if (!soa) Som.saida.volume = v; Som.combo(d, soa ? Math.min(1, .4 * v / (Som.saida.volume || v)) : 1);
  };
  ja || !c.estado.alertaSoa ? vai() : setTimeout(vai, 70); /* combo que chega de uma vez: o aviso do alerta vem logo atrás */
};
const placar = (n, s) => txt(n, '.quantos', num(Math.max(0, s.soma - s.base + s.provas)));
/* o que é teste (o motor marca em 'prova') não entra na conta da live */
const daLive = m => Object.entries(m || {}).map(([nome, x]) => [nome, (x.quantidade || 0) - (m.prova?.q[nome] || 0), x.imagem]);
/* o total e o que cai saem da conta do motor: combo que chega aos pedaços, repetido ou com a página recarregada no meio não conta errado */
async function contar(n, c) {
  const s = n._s, m = c.estado.por_presente; if (!m) return; const l = daLive(m), soma = l.reduce((t, x) => t + x[1], 0), novos = [], primeira = !s.vi, outra = !primeira && soma < s.soma;
  if (outra) { esvazia(n, s); s.base = 0; s.vi = new Map(); } s.vi ||= new Map();
  for (const [nome, q, imagem] of l) { const d = q - (s.vi.get(nome) || 0); if (d > 0) novos.push([nome, d, imagem]); s.vi.set(nome, q); } s.soma = soma;
  if (primeira) { const lembra = c.o.lembra && s.quando !== 'festa'; if (!lembra) s.base = soma; placar(n, s); if (lembra && soma) lembrar(n, c, novos, soma); return; }
  placar(n, s); for (const [nome, q, imagem] of novos) await cai(n, c, { nome, imagem, q });
}
async function cai(n, c, { nome, imagem, q, moedas, teste }) {
  const s = n._s, cat = acharPresente(c.estado.catalogo, nome), im = await buscar(imagem || cat?.imagem) || caixaPresente; if (n._t.fim) return;
  /* combo gigante: cai um punhado que enche os olhos; o número já mostra todos */
  const cabem = Math.max(1, Math.min(q, 60 - s.espera.length)); for (let i = 0; i < cabem; i++) s.espera.push({ im, moedas: moedas ?? s.precos.get(nome) ?? cat?.moedas ?? 0, teste }); n._t.rodar();
}
const esvazia = (n, s) => { for (const b of s.b) morre(s, b); s.b = []; s.espera = []; s.esc = 1; s.bateu = []; };
/* ao abrir, o pote já vem com o que a live ganhou até ali, assentado. Se o OBS recarregar a página, nada se perde */
async function lembrar(n, c, l, tudo) {
  const s = n._s, cabem = Math.min(tudo, s.teto, c.estado.demo ? 60 : 130), fila = []; s.lendo = 1;
  for (const [nome, qt, imagem] of l) { const cat = acharPresente(c.estado.catalogo, nome), im = await buscar(imagem || cat?.imagem) || caixaPresente, q = Math.max(1, Math.round(qt / tudo * cabem)); for (let i = 0; i < q; i++) fila.push({ im, moedas: cat?.moedas || 0, o: Math.random() }); }
  if (n._t.fim) return; fila.sort((a, b) => a.o - b.o); const antes = s.b.length;
  const anda = () => { if (n._t.fim) return; const t0 = performance.now(); let k = 0; while (performance.now() - t0 < 9) { if (fila.length) { for (let i = 0; i < 2 && fila.length; i++) { const b = solta(n, c, s, fila.pop()); b.caiu = 1; } s.calmo = 0; } for (let i = 0; i < 4; i++) s.mundo.step(PASSO, 6, 3); for (const b of s.b) { const p = b.corpo.getPosition(); b.x = p.x * PM; b.y = p.y * PM; b.ax = b.ay = b.aa = null; b.fora = s.junta && b.y > s.topo && Math.abs(b.x - X) > larguraEm(s.f, Math.min(b.y, s.f.base - 1)); } if (peso(s) > s.cabeTudo) { encolhe(s, .97); for (const b of s.b) { b.vis = b.lado; b.dx = b.dy = 0; } } if (!fila.length && (++s.calmo > 45 || s.b.every(b => !b.corpo.isAwake()))) { s.lendo = 0; for (const b of s.b) { b.vis = b.lado; b.dx = b.dy = 0; } s.bateu = []; n._t.rodar(); return; } }
    s.volta = setTimeout(anda, 0); }; anda();
}
const deTeste = e => !!e.teste || String(e.id).startsWith('teste');
/* a festa: tudo flutua, sai em espiral, roda em volta do pote, e volta como uma luz que mostra a conta */
const SOBE = 1, RODA = 3.6, LUZ = 4.5, FIM = 8.2;
function festa(n, c, s) {
  s.festa = .0001; s.cheios++; const T = n._t; n.classList.add('encheu'); txt(n, '.tit', c.o.cheio); if (c.o.som && c.toca) { Som.saida.volume = c.toca / 140; Som.subida(LUZ, 5); } T.rodar();
}
function volta(n, c, s, f, dt, MX, k) {
  const T = n._t;
  if (f >= SOBE && !s.anel) { s.agita = 0; s.anel = s.b.sort((a, b) => a.y - b.y).map((b, i, l) => ({ im: b.im, r: Math.max(17, b.lado * .56), x: b.x, y: b.y, a: b.a, t0: SOBE + i / l.length * 1.1, fase: i / l.length * 6.2832 * Math.ceil(l.length / 26), R: 206 + (i % 3) * 17 })); for (const b of s.b) morre(s, b); s.b = []; }
  if (f >= LUZ && !s.foi) { s.foi = 1; s.anel = []; const y = M + 330; T.anel(MX + X, y, 330, k[0], 14, 1.1); T.anel(MX + X, y, 250, '#ffffff', 5, .9, .1); T.papeis(MX + X, M + s.topo, 46, k, 760, .5); const e = n.querySelector('.conta-f'); e.hidden = false; const v = s.soma - s.base + s.provas, b = e.firstChild, t0 = performance.now(); clearInterval(s.iv); s.iv = setInterval(() => { const q = Math.min(1, (performance.now() - t0) / 900); b.textContent = num(Math.round(v * (1 - (1 - q) ** 3))); if (q === 1) clearInterval(s.iv); }, 40); if (c.o.som && c.toca) Som.impacto(4); }
  if (s.foi && f < FIM - 2 && Math.random() < dt * 9) T.por({ x: MX + X + R(-150, 150), y: M + R(250, 470), vy: -R(40, 110), cor: k[Math.random() * 2 | 0], luz: 1, r: R(6, 15), v: R(.7, 1.3), encolhe: 1 });
  if (f > FIM - .6) n.querySelector('.conta-f').classList.add('sai');
  if (f > FIM) { Object.assign(s, { festa: 0, foi: 0, anel: null, base: s.soma - s.espera.filter(x => !x.teste).length, provas: s.espera.filter(x => x.teste).length, esc: 1 }); n.classList.remove('encheu'); const e = n.querySelector('.conta-f'); e.hidden = true; e.classList.remove('sai'); txt(n, '.tit', c.o.titulo); placar(n, s); }
}
/* onde cada presente está na volta; z diz se passa na frente do pote ou atrás */
function orbita(v, f) {
  const p = vai(f, v.t0, v.t0 + 1.15), e = p * p * (3 - 2 * p), giro = v.fase + Math.max(0, f - SOBE) * 2.1 + Math.max(0, f - RODA) ** 2 * 7, fecha = 1 - vai(f, RODA, LUZ) ** 2, Q = v.R * fecha, ox = X + Math.cos(giro) * Q, z = Math.sin(giro), oy = passa(330, 300, fecha) + z * Q * .3;
  const mx = X + (v.x - X) * .3, my = -30, u = 1 - e, x = u * u * v.x + 2 * u * e * mx + e * e * ox, y = u * u * v.y + 2 * u * e * my + e * e * oy; return [x, y, e < .55 ? -.01 : z, (1 + z * .24 * e) * passa(.35, 1, fecha), p <= 0];
}
const poe = (g, b) => { const v = b.vis * 1.05, f = ficha(b.im, b.m, v), k = v * b.m.k * Math.max(b.im.width, b.im.height) / f.t, c = Math.cos(b.a) * k, q = Math.sin(b.a) * k; g.save(); g.transform(c, q, -q, c, b.x + (b.dx || 0), b.y + (b.dy || 0)); g.drawImage(f, b.m.dx * v / k - f.width / 2, b.m.dy * v / k - f.height / 2); g.restore(); };
const pinta = (g, im, x, y, r, a) => { const q = r * 2.36 / Math.max(im.width, im.height); g.save(); g.translate(x, y); g.rotate(a); g.drawImage(im, -im.width * q / 2, -im.height * q / 2, im.width * q, im.height * q); g.restore(); };
const sombra = (g, s) => { if (!s.junta || !s.b.some(b => b.fora)) return; g.save(); g.globalAlpha = .3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(X, chaoDe(s.f), X + LADO - 20, 9, 0, 0, 7); g.fill(); g.restore(); };
/* atrás, dentro e, por cima do vidro, o que transbordou */
function cena(g, s, f) {
  sombra(g, s); const l = (s.anel || []).map((v, i) => [v, ...orbita(v, f), i]); for (const [v, x, y, z, k, dentro] of l) if (z < 0 && !dentro) pinta(g, v.im, x, y, v.r * k, v.a);
  g.drawImage(s.v[0], 0, 0); for (const b of s.b) if (!b.fora) poe(g, b); for (const [v, x, y, z, k, dentro] of l) if (dentro) pinta(g, v.im, x, y, v.r, v.a);
  if (f > RODA) { const q = vai(f, RODA, LUZ) * (1 - vai(f, FIM - 1, FIM)); g.save(); traca(g, s.f, 2); g.clip(); g.globalCompositeOperation = 'lighter'; const d = g.createRadialGradient(X, 330, 0, X, 330, 270); d.addColorStop(0, hexa(s.luz, .95 * q)); d.addColorStop(.45, hexa(s.luz, .5 * q)); d.addColorStop(1, hexa(s.luz, 0)); g.fillStyle = d; g.fillRect(0, 0, W, A); g.restore(); }
  g.drawImage(s.v[1], 0, 0); for (const b of s.b) if (b.fora) poe(g, b); for (const [v, x, y, z, k] of l) if (z >= 0) pinta(g, v.im, x, y, v.r * k, v.a);
}
function quadro(n, c, g, dt) {
  const s = n._s, T = n._t, k = [c.o.cor, c.o.cor2, '#ffffff'], MX = M + n._l; s.t += dt; s.atraso -= dt; s.luz = k[0];
  if (s.lendo) { g.save(); g.translate(MX, M); g.drawImage(s.v[0], 0, 0); g.drawImage(s.v[1], 0, 0); g.restore(); return T.p.length > 0; }
  /* quanto maior a fila, mais depressa caem: um combo grande vira uma enxurrada e termina logo */
  while (!s.festa && s.espera.length && s.atraso <= 0) { solta(n, c, s, s.espera.shift()); s.atraso += Math.max(.028, Math.min(.11, 2 / (s.espera.length + 1))); } if (s.atraso < 0 && !s.espera.length) s.atraso = 0;
  if (!s.festa && s.quando !== 'festa') {
    s.aperto -= dt; if (s.aperto <= 0 && (peso(s) > s.cabeTudo || s.b.some(b => b.idade > 1.6 && b.y < s.topo - (s.junta ? 90 : -18) && !b.some))) { encolhe(s, .965); s.aperto = .22; }
    let sobra = s.b.filter(b => !b.some).length - s.teto; for (const b of s.b) { if (sobra <= 0) break; if (!b.some) { b.some = 1; sobra--; } }
  }
  for (const b of s.b) if (b.some) b.lado > 7 ? forma(b, b.lado * Math.exp(-dt * 8)) : b.foi = 1; if (s.b.some(b => b.foi)) s.b = s.b.filter(b => !b.foi || morre(s, b));
  let vivo = mexer(s, dt) || s.espera.length > 0; if (s.pulso > .01) { s.pulso *= Math.exp(-dt * 6); vivo = true; }
  for (const b of s.bateu) if (b.corpo && b.y > s.topo - 80) { s.pulso = Math.min(1, s.pulso + .3); if (T.p.length < 40) T.estouro(MX + b.x, M + b.y + b.lado * .4, 4, k, 200); } s.bateu.length = 0;
  if (s.quando === 'festa' && !s.festa && (usado(s) >= .8 && !s.b.some(b => b.idade < .7) || s.b.some(b => b.idade > 1.6 && b.y < s.topo + 34))) festa(n, c, s);
  let tr = 0; if (s.festa) { s.festa += dt; const f = s.festa; vivo = true; tr = f < SOBE ? ent(f / SOBE) * 7 : 0; s.agita = f < SOBE; if (f < SOBE) for (const b of s.b) { const v = b.corpo.getLinearVelocity(); b.corpo.setLinearVelocity(new Vec2(v.x + R(-1.2, 1.2) * f, v.y - dt * 46 * lim(f * 1.35) * (1 + R(-.2, .25)))); } volta(n, c, s, f, dt, MX, k); }
  g.save(); g.translate(MX, M); g.save(); if (tr || s.pulso > .01) { g.translate(X + R(-1, 1) * tr, 520); g.rotate(R(-1, 1) * tr * .0016 + Math.sin(s.t * 40) * s.pulso * .003); g.translate(-X, -520); } if (s.brilha) T.brilho(X, 330, 300, k[0], s.brilha);
  cena(g, s, s.festa || 0); g.restore(); if (s.festa) T.brilho(X, 330, 330, k[0], lim(s.festa / LUZ) * (1 - vai(s.festa, FIM - 1.4, FIM)) * .5); g.restore();
  if (!vivo && !T.p.length && !T.aneis.length && T.clarao < .01) { s.parado = 1; return false; } s.parado = 0; return true;
}
const ent = x => x * x;
/* quando para, o último quadro fica na tela: o motor de partículas apagaria */
function parar(n) { const T = n._t, s = n._s; if (!s.parado) return; const g = T.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, T.w, T.a); g.setTransform(1, 0, 0, 1, M + n._l, M); cena(g, s, 0); }

export default {
  semCaixa: true, semTarja: true,
  nome: 'Pote de presentes', grupo: 'Presentes', tamanho: ({ o }) => [W + (o.quando === 'junta' ? 2 * LADO : 0), A], usa: ['evento', 'por_presente', 'toca', 'alerta'], resumo: 'Os presentes da live caem, rolam e vão se acumulando. Quando enche, transborda e o monte cresce em volta.',
  estilos: estilos(), opcoes: [
    { id: 'forma', nome: 'Recipiente', tipo: 'escolha', itens: Object.entries(FORMAS).map(([k, f]) => [k, f.nome]), padrao: 'pote' }, { id: 'titulo', nome: 'Texto da etiqueta', tipo: 'texto', padrao: 'Pote da live' }, { id: 'quando', nome: 'Quando encher', tipo: 'escolha', itens: [['junta', 'Transbordar e continuar juntando em volta'], ['dentro', 'Continuar juntando só dentro do pote'], ['festa', 'Festejar e começar de novo']], padrao: 'junta', refaz: true }, { id: 'lembra', nome: 'Ao abrir, já mostrar os presentes desta live', tipo: 'liga', padrao: true }, { id: 'cheio', nome: 'Texto da festa', tipo: 'texto', padrao: 'Pote cheio!', se: o => o.quando === 'festa' },
    { id: 'cabe', nome: 'Presentes para encher, mais ou menos', tipo: 'faixa', min: 15, max: 120, padrao: 40 }, { id: 'teto', nome: 'Máximo de presentes na tela (menos fica mais leve)', tipo: 'faixa', min: 60, max: TETO, padrao: 150 }, { id: 'conta', nome: 'Mostrar quantos já caíram', tipo: 'liga', padrao: true }, { id: 'som_combo', nome: 'Som do combo (100, 1.000, 10.000 e 100.000)', tipo: 'liga', padrao: true }, { id: 'som', nome: 'Som da festa (quando o pote enche)', tipo: 'liga', padrao: true, se: o => o.quando === 'festa' },
  ],
  sabe(n, c, a) { n._alerta = a; },
  testes: ['Soltar um presente', 'Soltar 10', 'Encher o pote'],
  testar(n, c, i, sorteia) { const m = i === 2 ? n._s.quando === 'festa' ? Math.ceil(c.o.cabe * 1.25) - n._s.b.length : 50 : i ? 10 : 1; for (let k = 0; k < Math.max(1, m); k++) this.evento(n, c, { ...sorteia(), id: 'teste' + Math.random(), quantidade: 1 }); },
  criar(c) {
    const n = h('div.pote', null, h('div.rotulo.caixa', null, h('span.tit.corta'), h('b.quantos', null, '0')), h('div.conta-f', { hidden: true }, h('b', null, '0'), h('span', null, 'presentes'))), l = n._l = c.o.quando === 'junta' ? LADO : 0, t = n._t = new Tela(W + 2 * l + 2 * M, A + 2 * M, (g, dt) => quadro(n, c, g, dt)); n._s = { b: [], espera: [], atraso: 0, pulso: 0, t: 0, soma: 0, base: 0, provas: 0, precos: new Map(), bateu: [], resto: 0, aperto: 0, sossego: 0, teto: 150, cheios: 0, festa: 0, esc: 1, quando: c.o.quando, junta: c.o.quando === 'junta' }; n.style.width = W + 2 * l + 'px'; t.el.style.width = t.w + 'px'; n._vistos = new Map(); n.prepend(t.el); t.borda = 70; t.calmo = 0;
    const passo = t.passo.bind(t); t.passo = dt => { const segue = passo(dt); if (!segue) parar(n); return segue; }; return n;
  },
  pintar(n, c) {
    const { o } = c, s = n._s, f = FORMAS[o.forma] || FORMAS.pote, k = [c.estilo, o.forma, o.cor, o.cor2, o.fundo, o.texto].join(); if (!s.festa) txt(n, '.tit', o.titulo); n.querySelector('.quantos').hidden = !o.conta;
    if (s.k !== k) {
      const mudou = s.forma !== o.forma || !s.mundo; Object.assign(s, { k, forma: o.forma, f, v: vidros(c.estilo, FORMAS[o.forma] ? o.forma : 'pote', o), topo: f.perfil[0][1], area: area(f), brilha: { neon: .4, magma: .42, vidro: .2, holo: .22 }[c.estilo] || 0 });
      /* outro recipiente: o que já estava dentro cai de novo no novo */
      if (mudou) { const eram = s.b; s.b = []; mundo(s); for (const b of eram) s.espera.push({ im: b.im, moedas: b.moedas || 0, teste: b.teste }); }
    }
    s.teto = o.teto; chao(s, n._l); if (s.quando === 'dentro') s.cabeTudo = s.area * .84; if (s.cabe && s.cabe !== o.cabe) { const q = Math.sqrt(s.cabe / o.cabe), e = s.esc; encolhe(s, q); s.esc = e; } s.cabe = o.cabe;
    contar(n, c); n._t.rodar();
  },
  evento(n, c, e) {
    if (e.tipo !== 'presente') return; const s = n._s, q = e.quantidade || 1, ja = n._vistos.get(e.id) || 0; if (q <= ja) return; n._vistos.delete(e.id); if (n._vistos.size > 400) n._vistos.delete(n._vistos.keys().next().value); n._vistos.set(e.id, q);
    const cada = (e.moedas || 0) / q; s.precos.set(e.presente, cada); combo(n, c, e, degrau(ja, q), ja); n._t.rodar(); if (!deTeste(e) && !c.estado.por_presente?.prova?.ids.has(e.id)) return; /* o de verdade cai pela conta do motor */
    s.provas += q - ja; placar(n, s); cai(n, c, { nome: e.presente, imagem: e.imagem, q: q - ja, moedas: cada, teste: true }); clearTimeout(n._volta); n._volta = setTimeout(() => this.limpaTeste(n), 12000);
  },
  limpaTeste(n) {
    const s = n._s; if (n._t.fim) return; if (s.festa) { n._volta = setTimeout(() => this.limpaTeste(n), 3000); return; }
    s.provas = 0; placar(n, s); for (const b of s.b) if (b.teste) { b.some = 1; b.teste = false; } s.espera = s.espera.filter(x => !x.teste); n._t.rodar();
  },
  largar(n) { clearTimeout(n._volta); clearTimeout(n._s.volta); clearInterval(n._s.iv); n._t.largar(); },
};
