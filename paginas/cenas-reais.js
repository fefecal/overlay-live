/* Três cenas de presente para aprovar: árvore de luz, astrolábio e lago das carpas. Mesma forma das outras cenas do palco
   (tensão de 0 a Ti, clímax, saída em s.x de 0 a 1). O que é pesado é desenhado uma vez só, numa camada guardada. Arte própria. */
import { R, lim, vai, sai3, ent3, mola, passa, hexa, luz } from './emocao.js';
import * as Som from './som-cena.js';
const TAU = Math.PI * 2, X = 540, Y = 410;
export const tela = (w, a, f) => { const c = document.createElement('canvas'); c.width = w; c.height = a; f?.(c.getContext('2d'), w, a); return c; };
const guarda = (s, k, f) => (s.pecas ||= {})[k] ||= f();
const meio = x => x * x * (3 - 2 * x), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, k) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
let semente = 7; const az = (a = 1, b) => { semente = semente * 16807 % 2147483647; const k = semente / 2147483647; return b == null ? k * a : a + k * (b - a); };
/* fundo de noite redondo, para a cena não virar um quadrado por cima do jogo */
const noites = {}; export function ceu(g, al, dentro, fora, y = Y, r = 640) { if (al < .01) return; const c = noites[dentro + fora] ||= tela(512, 512, q => { const d = q.createRadialGradient(256, 256, 0, 256, 256, 256); d.addColorStop(0, hexa(dentro, .97)); d.addColorStop(.6, hexa(fora, .9)); d.addColorStop(1, hexa(fora, 0)); q.fillStyle = d; q.fillRect(0, 0, 512, 512); }); g.globalAlpha = lim(al); g.drawImage(c, X - r, y - r, r * 2, r * 2); g.globalAlpha = 1; }
const soma = (g, f) => { g.save(); g.globalCompositeOperation = 'lighter'; f(); g.restore(); };
const ponto = (g, x, y, r, cor, al = 1) => { if (al < .01 || r < .5) return; g.globalAlpha = lim(al); g.drawImage(luz(cor), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };

/* ====================== Árvore de luz ====================== */
const AGUA = 800;
function galhos(cores) {
  semente = 41; const seg = [], pontas = [];
  const cresce = (x, y, ang, comp, gros, nivel, ini) => {
    const curva = az(-.35, .35), mx = x + Math.cos(ang + curva) * comp * .55, my = y + Math.sin(ang + curva) * comp * .55, x1 = x + Math.cos(ang) * comp, y1 = y + Math.sin(ang) * comp, dura = comp / 270;
    seg.push({ x, y, mx, my, x1, y1, gros, fim: gros * .68, ini, dura, nivel, feito: 0 });
    if (nivel >= 6) return void pontas.push({ x: x1, y: y1, t: ini + dura, r: az(.7, 1.25), a: az(TAU), c: (az(3) | 0) });
    const n = nivel < 2 ? 3 : 2; for (let i = 0; i < n; i++) { let a = ang + (i - (n - 1) / 2) * az(.5, .78) + az(-.16, .16); a = a * .9 + (-Math.PI / 2) * .1; cresce(x1, y1, a, comp * az(.68, .82), gros * .68, nivel + 1, ini + dura * .86); }
    if (nivel > 3 && az() < .55) pontas.push({ x: x1, y: y1, t: ini + dura, r: az(.5, .9), a: az(TAU), c: (az(3) | 0) });
  };
  cresce(X, AGUA, -Math.PI / 2, 168, 50, 0, 0);
  for (const l of [-1, 1]) for (let i = 0; i < 3; i++) seg.push({ x: X + l * 8, y: AGUA - 16, mx: X + l * (50 + i * 34), my: AGUA - 6 + i * 5, x1: X + l * (100 + i * 70), y1: AGUA + 12 + i * 9, gros: 16 - i * 3, fim: 2, ini: i * .08, dura: .6, nivel: 1, feito: 0 });
  return { seg, pontas, fim: Math.max(...seg.map(q => q.ini + q.dura)) };
}
/* só o pedaço novo de cada galho é pintado na camada */
function pinta(g, q, k, cor) {
  const P = u => [(1 - u) ** 2 * q.x + 2 * (1 - u) * u * q.mx + u * u * q.x1, (1 - u) ** 2 * q.y + 2 * (1 - u) * u * q.my + u * u * q.y1], passos = Math.max(1, Math.ceil((k - q.feito) * 14));
  g.lineCap = 'round';
  for (let i = 1; i <= passos; i++) {
    const a = q.feito + (k - q.feito) * (i - 1) / passos, b = q.feito + (k - q.feito) * i / passos, [x0, y0] = P(a), [x1, y1] = P(b), w = passa(q.gros, q.fim, b);
    g.strokeStyle = mix('#241208', '#6d4526', q.nivel / 7); g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = hexa(cor, .8); g.lineWidth = Math.max(1, w * .2); g.beginPath(); g.moveTo(x0 - w * .28, y0); g.lineTo(x1 - w * .28, y1); g.stroke();
    g.strokeStyle = '#fff6d8a0'; g.lineWidth = Math.max(.7, w * .07); g.beginPath(); g.moveTo(x0 - w * .36, y0); g.lineTo(x1 - w * .36, y1); g.stroke();
  }
  q.feito = k;
}
const flor = (cor, claro) => tela(96, 96, g => {
  g.translate(48, 48);
  for (let c = 0; c < 2; c++) for (let i = 0; i < 5; i++) { g.save(); g.rotate(i * TAU / 5 + c * .62); const r = c ? 27 : 43, d = g.createLinearGradient(0, 0, 0, -r); d.addColorStop(0, mix(cor, '#3a0a24', .25)); d.addColorStop(.55, c ? claro : cor); d.addColorStop(1, '#ffffff'); g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * .6, -r * .35, -r * .45, -r * 1.05, -r * .08, -r * .92); g.lineTo(0, -r * .82); g.lineTo(r * .08, -r * .92); g.bezierCurveTo(r * .45, -r * 1.05, r * .6, -r * .35, 0, 0); g.fill(); g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.stroke(); g.restore(); }
  g.strokeStyle = '#ffd86a'; g.lineWidth = 1.6; for (let i = 0; i < 9; i++) { const a = i * TAU / 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); g.stroke(); g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(Math.cos(a) * 15, Math.sin(a) * 15, 2.4, 0, TAU); g.fill(); }
});
const petala = cor => tela(40, 40, g => { g.translate(20, 20); const d = g.createLinearGradient(0, -16, 0, 16); d.addColorStop(0, '#fff'); d.addColorStop(1, cor); g.fillStyle = d; g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-18, 4, -10, -18, -2, -13); g.lineTo(0, -10); g.lineTo(2, -13); g.bezierCurveTo(10, -18, 18, 4, 0, 16); g.fill(); });

function arvore({ inteiro }) {
  const CAI = .9;
  return { nome: 'Árvore de luz', frase: 'Uma semente cai na água e vira uma árvore em flor', tensao: 4.4, trilha: true, suave: true, forte: true, centro: 330, quadro(T, s, t) {
    const { g } = T, C = s.C, a = guarda(s, 'arv', () => galhos()), folhas = guarda(s, 'flores', () => [flor(C[0], mix(C[0], '#ffffff', .5)), flor(mix(C[0], '#ff7ad0', .45), mix(C[0], '#ffffff', .65)), flor(mix(C[0], '#ffffff', .65), '#ffffff')]);
    const camada = guarda(s, 'camada', () => tela(1080, 1080)), some = ent3(vai(s.x, 0, .8)), al = 1 - some, k = vai(t, 0, .5);
    ceu(g, k * al, '#10263f', '#050a18', 470, 660);
    /* lua e estrelas */
    soma(g, () => { ponto(g, 850, 170, 190, '#bcd4ff', .5 * k * al); for (let i = 0; i < 46; i++) { const x = 120 + (Math.sin(i * 91.7) * 437.5 % 1 + 1) % 1 * 840, y = 60 + (Math.sin(i * 47.3) * 291.3 % 1 + 1) % 1 * 500; ponto(g, x, y, 3 + i % 4, '#ffffff', (.35 + .5 * Math.sin(t * 2 + i) ** 2) * k * al); } });
    g.save(); g.globalAlpha = .9 * k * al; g.fillStyle = '#eef4ff'; g.beginPath(); g.arc(850, 170, 34, 0, TAU); g.fill(); g.restore();
    /* a água: disco escuro com o reflexo da lua em riscos */
    g.save(); g.globalAlpha = k * al; const ag = g.createRadialGradient(X, AGUA + 40, 20, X, AGUA + 40, 520); ag.addColorStop(0, '#1d4a66e6'); ag.addColorStop(.6, '#0b1c33c0'); ag.addColorStop(1, '#0b1c3300'); g.fillStyle = ag; g.beginPath(); g.ellipse(X, AGUA + 55, 520, 120, 0, 0, TAU); g.fill(); g.restore();
    soma(g, () => { for (let i = 0; i < 16; i++) { g.globalAlpha = (.18 + .2 * Math.sin(t * 3 + i * 2)) * k * al; g.fillStyle = i % 2 ? '#bcd4ff' : C[0]; const w = 30 + (i * 29) % 90; g.fillRect(X + ((i * 173) % 700) - 350 + Math.sin(t * 1.4 + i) * 12, AGUA + 14 + (i * 37) % 96, w, 2); } });
    /* a semente cai */
    if (t < CAI + .05) { const q = vai(t, .1, CAI) ** 2, y = passa(-60, AGUA, q); soma(g, () => { for (let i = 0; i < 16; i++) ponto(g, X + Math.sin(t * 9 + i) * i * .7, y - i * 16 * q, 26 - i * 1.4, C[0], .6 - i * .035); ponto(g, X, y, 90, '#fff2c0', 1); }); T.figura(s.im, X, y, 90, { ang: t * 4 }); }
    s.uma('agua', CAI, () => { for (let i = 0; i < 4; i++) T.anel(X, AGUA + 20, 420 - i * 50, i % 2 ? '#ffffff' : C[0], 10, 1.4, i * .22, .24); for (let i = 0; i < 46 * s.q; i++) T.por({ x: X + R(-20, 20), y: AGUA, vx: R(-300, 300), vy: -R(120, 620), cor: i % 2 ? '#dff0ff' : C[0], risco: .03, r: R(2, 5), g: 1500, v: R(.5, .9) }); s.mudo || Som.efeito('gota'); });
    s.uma('cai', .02, () => s.mudo || Som.efeito('semente', CAI));
    s.uma('subindo', CAI + .1, () => s.mudo || Som.efeito('cresce', Math.max(.6, s.Ti - CAI - .1)));
    /* a árvore cresce */
    const tc = (t - CAI) * Math.max(1, 3.5 / Math.max(.3, s.Ti - CAI)), cg = camada.getContext('2d'); if (tc > 0) for (const q of a.seg) { const p = sai3(vai(tc, q.ini, q.ini + q.dura)); if (p > q.feito + .004 || (p === 1 && q.feito < 1)) pinta(cg, q, p, C[0]); }
    const balanco = Math.sin(t * .9) * .008 * vai(t, 3, 4);
    g.save(); g.globalAlpha = al; g.translate(X, AGUA); g.rotate(balanco); g.translate(-X, -AGUA); g.drawImage(camada, 0, 0);
    /* a seiva de luz sobe pelos galhos */
    if (tc > .3) soma(g, () => { a.seg.forEach((q, i) => { if (i % 3 || q.feito < 1) return; const u = (t * .7 + i * .137) % 1; ponto(g, passa(passa(q.x, q.mx, u), passa(q.mx, q.x1, u), u), passa(passa(q.y, q.my, u), passa(q.my, q.y1, u), u), 9 + q.gros * .35, '#ffe9a8', .85 * al); }); });
    /* flores abrem uma a uma nas pontas */
    soma(g, () => { a.pontas.forEach((p, i) => { if (i % 3 === 0) ponto(g, p.x, p.y, 46 * p.r * vai(tc, p.t, p.t + .6), C[0], .34 * al); }); });
    for (const p of a.pontas) { const q = vai(tc, p.t - .1, p.t + .55); if (!q) continue; const tam = 46 * p.r * mola(q) * (1 + .05 * Math.sin(t * 2.2 + p.a) + (t > s.Ti ? .18 * Math.exp(-(t - s.Ti) * 3) : 0)); g.save(); g.translate(p.x, p.y); g.rotate(p.a + Math.sin(t * 1.3 + p.a) * .14); g.drawImage(folhas[p.c], -tam / 2, -tam / 2, tam, tam); g.restore(); }
    g.restore();
    /* reflexo em fatias, balançando com a água */
    g.save(); g.globalAlpha = .26 * al; for (let i = 0; i < 22; i++) { const h = 8, y = AGUA - (i + 1) * h * 2.6, dy = AGUA + 6 + i * h; g.setTransform(T.k, 0, 0, -T.k * .385, Math.sin(t * 2.6 + i * .7) * (2 + i * .5) * T.k, (dy + (y + h * 2.6) * .385) * T.k); g.drawImage(camada, 0, y, 1080, h * 2.6, 0, y, 1080, h * 2.6); } g.restore();
    /* vaga-lumes */
    soma(g, () => { for (let i = 0; i < 34 * s.q; i++) { const v = vai(t, 1.6 + i * .06, 2.4 + i * .06); if (!v) continue; const x = X + Math.sin(t * (.3 + (i % 5) * .08) + i * 2.4) * (150 + (i * 47) % 320), y = 470 + Math.cos(t * (.4 + (i % 3) * .1) + i) * (120 + (i * 31) % 190) - some * 500 * (.4 + (i % 4) * .25); ponto(g, x, y, 7 + 5 * Math.sin(t * 3 + i) ** 2, i % 3 ? '#ffe680' : C[1], v * (s.x ? 1 - ent3(vai(s.x, .5, 1)) : 1)); } });
    s.x && s.uma('vira', 0, () => { for (const p of a.pontas) if (R() < .5) T.por({ x: p.x, y: p.y, vx: R(-120, 120), vy: -R(60, 320), cor: R() < .5 ? '#ffe680' : C[0], luz: 1, r: R(8, 20), encolhe: 1, v: R(.6, 1.1) }); });
    /* o fruto: o presente nasce no coração da copa */
    s.uma('fruto', s.Ti, () => { T.cx = X; T.cy = 360; T.corClarao = '#fff1c4'; T.clarao = .6 * s.clarao; T.treme = 10 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, 360, 420 + i * 90, i % 2 ? '#ffffff' : C[0], 14, 1.3, i * .16); T.estouro(X, 360, 90 * s.q, ['#fff3b0', C[0], C[1]], 760); s.mudo || Som.efeito('florada'); });
    const sopro = guarda(s, 'petalas', () => ({ im: [petala(C[0]), petala(mix(C[0], '#ffffff', .4)), petala('#ffd0e4')], l: Array.from({ length: 90 }, () => ({ x: R(150, 930), y: R(90, 520), v: R(55, 130), f: R(TAU), r: R(16, 34), at: R(1.6) })) }));
    if (t > s.Ti) for (let i = 0; i < sopro.l.length * s.q; i++) { const p = sopro.l[i % 90], u = t - s.Ti - p.at * (i < 30 ? 0 : 1); if (u < 0) continue; const y = p.y + p.v * u + 14 * Math.sin(u * 2 + p.f); if (y > AGUA + 70) continue; g.save(); g.globalAlpha = al * vai(u, 0, .3) * (1 - vai(y, AGUA + 20, AGUA + 70)); g.translate(p.x + Math.sin(u * 1.5 + p.f) * 46 + u * 14, y); g.rotate(u * 1.6 + p.f); g.scale(Math.cos(u * 3 + p.f) || .1, 1); g.drawImage(sopro.im[i % 3], -p.r / 2, -p.r / 2, p.r, p.r); g.restore(); }
    const f = t - s.Ti; if (f > 0) { const m = mola(vai(f, 0, .9)); T.raios(X, 360, 470, '#ffe9b0', t * .16, .3 * m * al, 16); T.raios(X, 360, 380, C[0], -t * .23, .26 * m * al, 11); soma(g, () => ponto(g, X, 360, 250 * m, '#fff0c0', .72 * al)); inteiro(T, s, t, { y: 360 - some * 240 + Math.sin(f * 1.7) * 9, k: passa(.2, .98, m) * (1 - ent3(vai(s.x, .5, 1))), branco: 1 - vai(f, 0, .6) }); }
  } };
}

/* ====================== Astrolábio ====================== */
const metal = (g, r, a = '#fff0bd', b = '#d9a441', c = '#6b4410') => { const d = g.createLinearGradient(-r, -r, r, r); d.addColorStop(0, a); d.addColorStop(.3, b); d.addColorStop(.52, c); d.addColorStop(.7, b); d.addColorStop(1, a); return d; };
const engrenagem = (r, dentes, raios) => tela(r * 2 + 30, r * 2 + 30, g => {
  g.translate(r + 15, r + 15); g.beginPath(); for (let i = 0; i < dentes; i++) { const a = i * TAU / dentes, p = TAU / dentes; for (const [u, q] of [[0, r - 13], [.18, r + 3], [.5, r + 3], [.68, r - 13]]) g.lineTo(Math.cos(a + p * u) * q, Math.sin(a + p * u) * q); } g.closePath(); g.arc(0, 0, r * .72, 0, TAU, true); g.shadowColor = '#000c'; g.shadowBlur = 12; g.shadowOffsetY = 6; g.fillStyle = metal(g, r); g.fill('evenodd'); g.shadowColor = 'transparent'; g.strokeStyle = '#3a2408'; g.lineWidth = 2.5; g.stroke();
  for (let i = 0; i < raios; i++) { g.save(); g.rotate(i * TAU / raios); g.fillStyle = metal(g, r); g.beginPath(); g.moveTo(r * .2, -7); g.quadraticCurveTo(r * .46, -2, r * .73, -10); g.lineTo(r * .73, 10); g.quadraticCurveTo(r * .46, 2, r * .2, 7); g.fill(); g.stroke(); g.restore(); }
  for (const [q, cor] of [[r * .26, metal(g, r * .26)], [r * .13, '#1b1430'], [r * .07, metal(g, r * .07, '#fff', '#ffd97a', '#a46a14')]]) { g.fillStyle = cor; g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill(); g.stroke(); }
  g.fillStyle = '#4a2e0a'; for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.beginPath(); g.arc(Math.cos(a) * r * .8, Math.sin(a) * r * .8, 2.6, 0, TAU); g.fill(); }
});
const mostrador = () => tela(820, 820, g => {
  g.translate(410, 410); const aro = (r, w, cor) => { g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  aro(392, 3, '#e9c476'); aro(372, 18, metal(g, 372)); aro(356, 2, '#fff0bd'); aro(300, 2, '#e9c47699'); aro(246, 8, metal(g, 246));
  for (let i = 0; i < 180; i++) { g.save(); g.rotate(i * TAU / 180); g.fillStyle = i % 15 ? '#e9c47688' : '#fff3c8'; g.fillRect(-1, -354, i % 15 ? 1.6 : 4, i % 15 ? (i % 5 ? 9 : 16) : 30); g.restore(); }
  semente = 99; for (let s = 0; s < 12; s++) { g.save(); g.rotate(s * TAU / 12 + TAU / 24); const p = Array.from({ length: 4 + (az(3) | 0) }, () => [az(-52, 52), -az(262, 292)]).sort((a, b) => a[0] - b[0]); g.strokeStyle = '#bcd4ff88'; g.lineWidth = 1.4; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); for (const [x, y] of p) { g.drawImage(luz('#cfe0ff'), x - 9, y - 9, 18, 18); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); } g.restore(); g.save(); g.rotate(s * TAU / 12); g.fillStyle = '#e9c47677'; g.fillRect(-1, -300, 2, 54); g.restore(); }
});
function astrolabio({ inteiro }) {
  const ENG = [[150, 120, 24, 6, -1, .5], [930, 190, 92, 6, 1, .72], [200, 660, 104, 5, 1, .94], [890, 650, 130, 6, -1, 1.16], [110, 390, 66, 4, -1, 1.38], [975, 420, 58, 4, 1, 1.56], [540, 835, 84, 5, -1, 1.74]];
  return { nome: 'Astrolábio', frase: 'As engrenagens se encaixam, os anéis giram e o céu abre', tensao: 4.3, trilha: true, suave: true, forte: true, centro: 410, quadro(T, s, t) {
    const { g } = T, C = s.C, al = 1 - ent3(vai(s.x, .45, 1)), fecha = ent3(vai(s.x, 0, .7)), k = vai(t, 0, .5), f = t - s.Ti;
    ceu(g, k * al, '#231a4a', '#070613', Y, 660);
    soma(g, () => { for (let i = 0; i < 70; i++) { const a = i * 2.399 + t * .02 * (1 + i % 3), r = 60 + (i * 53) % 470; ponto(g, X + Math.cos(a) * r, Y + Math.sin(a) * r, 2.5 + i % 5, i % 7 ? '#ffffff' : C[1], (.3 + .5 * Math.sin(t * 2.3 + i) ** 2) * k * al); } });
    /* o mostrador se desenha por dentro de um arco */
    const md = guarda(s, 'md', mostrador), ab = meio(vai(t, .3, 2)); if (ab > 0) { g.save(); g.globalAlpha = al; g.translate(X, Y); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 420, -Math.PI / 2, -Math.PI / 2 + TAU * ab + .001); g.clip(); g.rotate(t * .07 + (f > 0 ? sai3(vai(f, 0, 1.4)) * .9 : 0)); const q = 1 - fecha * .5; g.scale(q, q); g.drawImage(md, -410, -410); g.restore(); }
    /* engrenagens chegam uma a uma e travam */
    const rodas = guarda(s, 'eng', () => ENG.map(([, , r, n]) => engrenagem(r > 100 ? r : Math.max(r, 46), Math.round(Math.max(r, 46) / 5.2), n))); const vel = .5 + 2.6 * ent3(vai(t, 2.6, s.Ti)) * (1 - vai(f, 0, 1.2)) + (s.bate ? s.pulso * 2 : 0); s.giro = (s.giro || 0) + .033 * vel;
    ENG.forEach(([x, y, r0, , sent, em], i) => { const r = i ? r0 : 74, p = vai(t, em - .45, em); if (!p) return; const e = sai3(p), dx = x - X, dy = y - Y, x1 = x + dx * (1 - e) * 1.4 + dx * fecha, y1 = y + dy * (1 - e) * 1.4 + dy * fecha, im = rodas[i], q = im.width; g.save(); g.globalAlpha = al * vai(p, 0, .3); g.translate(x1, y1); g.rotate(s.giro * sent * (90 / r) + (1 - e) * 5 * sent); g.drawImage(im, -q / 2, -q / 2); g.restore(); s.uma('trava' + i, em, () => { for (let j = 0; j < 16 * s.q; j++) T.por({ x: x + R(-12, 12), y: y + R(-12, 12), vx: R(-380, 380), vy: R(-380, 260), cor: j % 2 ? '#ffe9a8' : '#ffffff', risco: .035, r: R(2, 4), g: 700, v: R(.25, .55) }); T.treme = 4 * s.tremor; s.mudo || Som.efeito('trava', i); }); });
    s.uma('relogio', .2, () => s.mudo || Som.efeito('relogio', Math.max(.8, s.Ti - .2)));
    /* esfera armilar: três anéis em 3D, com a metade de trás atrás do presente */
    const aneis = [[268, 1.0, 0, C[0]], [224, -1.35, 1.05, '#ffd97a'], [182, 1.8, -1.05, C[1]]], alinha = meio(vai(t, s.Ti - .9, s.Ti - .1)), chega = sai3(vai(t, 1.5, 2.6));
    const anel = frente => aneis.forEach(([R0, v, inc, cor], i) => { const r = R0 * (passa(2.4, 1, chega)) * (1 - fecha) + (f > 0 ? [66, 40, 14][i] * mola(vai(f, 0, .9)) : 0); if (r < 4 || !chega) return; const tom = passa(Math.cos(t * v * 1.7 + i * 2), .34, f > 0 ? meio(vai(f, 0, 1)) : 0), achata = passa(tom, 1, alinha * (1 - vai(f, 0, 1))), rot = passa(inc + Math.sin(t * v * .7) * .5, inc * .6, alinha) + (f > 0 ? f * v * .35 : 0), sinal = achata < 0 ? -1 : 1;
      g.save(); g.translate(X, Y); g.rotate(rot); g.globalAlpha = al * chega; const a0 = (sinal > 0) === frente ? 0 : Math.PI, a1 = a0 + Math.PI; for (const [w, c] of [[17, '#3a2408'], [12, '#c8922f'], [4, '#fff0bd']]) { g.strokeStyle = c; g.lineWidth = w * (frente ? 1.1 : .8); g.beginPath(); g.ellipse(0, 0, r, Math.max(.5, Math.abs(achata) * r), 0, a0, a1); g.stroke(); }
      for (let j = 0; j < 24; j++) { const a = j * TAU / 24 + t * v * .5; if ((Math.sin(a) * sinal >= 0) !== frente) continue; g.fillStyle = '#4a2e0a'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r * Math.abs(achata) * sinal, 2.6, 0, TAU); g.fill(); }
      const a = t * v * 1.9 + i * 2.1; if ((Math.sin(a) * sinal >= 0) === frente) { const px = Math.cos(a) * r, py = Math.sin(a) * r * Math.abs(achata) * sinal; soma(g, () => ponto(g, px, py, 40, cor, .9 * al)); g.fillStyle = mix(cor, '#ffffff', .4); g.beginPath(); g.arc(px, py, 11 - i * 1.5, 0, TAU); g.fill(); }
      g.restore(); });
    anel(false);
    /* o centro: lâminas de um diafragma que abrem */
    const abre = meio(vai(f, 0, .55)) * (1 - fecha), raio = 108 * sai3(vai(t, 1.9, 2.5)); if (raio > 2 && abre < .98) { g.save(); g.globalAlpha = al; g.translate(X, Y); g.beginPath(); g.arc(0, 0, raio, 0, TAU); g.clip(); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * TAU / 8 + t * .3 + abre * 1.1); g.translate(abre * 130, 0); g.fillStyle = metal(g, 120, '#e8d9a8', '#8b6a2c', '#2c1c06'); g.beginPath(); g.moveTo(0, 0); g.lineTo(150, -20); g.lineTo(120, 110); g.closePath(); g.fill(); g.strokeStyle = '#fff0bd99'; g.lineWidth = 2; g.stroke(); g.restore(); } g.restore(); }
    if (f > 0) { const m = mola(vai(f, .1, 1)); soma(g, () => { ponto(g, X, Y, 300 * m, '#ffe9b0', .6 * al); ponto(g, X, Y, 190 * m, C[0], .6 * al); const fx = g.createLinearGradient(X, -40, X, Y); fx.addColorStop(0, '#ffe9b000'); fx.addColorStop(1, hexa('#ffe9b0', .5 * al * vai(f, 0, .3) * (1 - vai(f, 1.4, 3)))); g.fillStyle = fx; g.beginPath(); g.moveTo(X - 30, -20); g.lineTo(X + 30, -20); g.lineTo(X + 120, Y); g.lineTo(X - 120, Y); g.fill(); }); T.raios(X, Y, 500, '#ffd97a', t * .2, .28 * m * al, 24); T.raios(X, Y, 360, C[0], -t * .3, .26 * m * al, 12); inteiro(T, s, t, { k: passa(.15, 1, m) * (1 - ent3(vai(s.x, .2, .8))), branco: 1 - vai(f, 0, .7) }); }
    anel(true);
    s.uma('abre', s.Ti, () => { T.cx = X; T.cy = Y; T.corClarao = '#ffe9b0'; T.clarao = .7 * s.clarao; T.treme = 18 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, Y, 440 + i * 80, i % 2 ? '#ffffff' : '#ffd97a', 16, 1.2, i * .14); T.estouro(X, Y, 110 * s.q, ['#ffe9a8', '#ffffff', C[0]], 980); T.moedas(X, Y, 12 * s.q, 800); s.mudo || Som.efeito('abreceu'); });
    if (f > 0 && !s.x && s.k % 4 === 0) { const a = R(TAU); T.por({ x: X + Math.cos(a) * 340, y: Y + Math.sin(a) * 340, vx: -Math.sin(a) * 90, vy: Math.cos(a) * 90, cor: s.k % 8 ? '#ffe9a8' : C[1], luz: 1, r: R(6, 15), v: R(.8, 1.5), som: .2 }); }
    if (s.x > .75) s.uma('fim', 0, () => T.estouro(X, Y, 40 * s.q, ['#ffe9a8', '#ffffff'], 600));
  } };
}

/* ====================== Lago das carpas ====================== */
const LY = 560, FX = .5; // o lago é visto de lado e de cima: o eixo vertical é achatado
function carpa(g, pos, dir, cores, t, fase, tam, al) { // o corpo é uma fila de fatias que seguem o caminho
  const N = 22, p = Array.from({ length: N }, (_, i) => { const u = i / (N - 1), [x, y] = pos(u * .62), [x2, y2] = pos(u * .62 + .02), a = Math.atan2(y - y2, x - x2), onda = Math.sin(t * 9 + fase - u * 5) * u * u * 26 * tam; return [x - Math.sin(a) * onda, y + Math.cos(a) * onda, a]; });
  const larg = u => (u < .22 ? Math.sin(.5 + u / .22 * 1.07) * 36 : passa(36, 6, meio((u - .22) / .78))) * tam;
  const asa = (i, lado, c, l, ab) => { const [x, y, a] = p[i]; g.save(); g.translate(x, y); g.rotate(a); const bate = Math.sin(t * 6 + fase + i) * .22; g.rotate(lado * (ab + bate)); const d = g.createLinearGradient(0, 0, -l, 0); d.addColorStop(0, c); d.addColorStop(1, '#ffffff30'); g.fillStyle = d; g.beginPath(); g.moveTo(0, lado * larg(i / (N - 1)) * .55); g.quadraticCurveTo(-l * .2, lado * l * .72, -l, lado * l * .66); g.quadraticCurveTo(-l * .55, lado * l * .22, -l * .32, lado * 4); g.fill(); g.strokeStyle = '#ffffff44'; g.lineWidth = 1; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(-4, lado * 9); g.lineTo(-l * (.95 - k * .1), lado * l * (.66 - k * .11)); g.stroke(); } g.restore(); };
  g.save(); g.globalAlpha = al;
  asa(5, 1, cores[1], 80 * tam, .1); asa(5, -1, cores[1], 80 * tam, .1); asa(13, 1, cores[1], 46 * tam, .1); asa(13, -1, cores[1], 46 * tam, .1);
  const [xf, yf, af] = p[N - 1]; g.save(); g.translate(xf, yf); g.rotate(af + Math.sin(t * 9 + fase - 6) * .5); for (const l of [-1, 1]) { const d = g.createLinearGradient(0, 0, -110 * tam, 0); d.addColorStop(0, cores[0]); d.addColorStop(.5, cores[1]); d.addColorStop(1, '#ffffff10'); g.fillStyle = d; g.beginPath(); g.moveTo(8, 0); g.bezierCurveTo(-30 * tam, l * 8, -60 * tam, l * 62 * tam, -118 * tam, l * 54 * tam); g.bezierCurveTo(-84 * tam, l * 30 * tam, -76 * tam, l * 8, -52 * tam, 0); g.fill(); } g.restore();
  g.beginPath(); p.forEach(([x, y, a], i) => { const w = larg(i / (N - 1)); g.lineTo(x - Math.sin(a) * w, y + Math.cos(a) * w); }); for (let i = N - 1; i >= 0; i--) { const [x, y, a] = p[i], w = larg(i / (N - 1)); g.lineTo(x + Math.sin(a) * w, y - Math.cos(a) * w); } const [x0, y0, a0] = p[0]; g.quadraticCurveTo(x0 + Math.cos(a0) * 40 * tam, y0 + Math.sin(a0) * 40 * tam, x0 - Math.sin(a0) * larg(0), y0 + Math.cos(a0) * larg(0)); g.closePath(); g.fillStyle = cores[0]; g.fill(); g.strokeStyle = '#2a0d0d66'; g.lineWidth = 1.5; g.stroke();
  g.save(); g.clip(); for (const [i, w, h, lado] of [[2, 34, 26, -6], [7, 46, 30, 10], [13, 30, 22, -8], [17, 20, 16, 4]]) { const [x, y, a] = p[i]; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = cores[2]; g.beginPath(); g.ellipse(0, lado * tam, w * tam, h * tam, .4, 0, TAU); g.fill(); g.restore(); }
  g.strokeStyle = '#ffffff55'; g.lineWidth = 1.3; for (let i = 4; i < 17; i++) { const [x, y, a] = p[i], w = larg(i / (N - 1)); for (let j = -2; j <= 2; j++) { g.beginPath(); g.arc(x - Math.sin(a) * j * w * .36, y + Math.cos(a) * j * w * .36, w * .24, a + Math.PI - 1.2, a + Math.PI + 1.2); g.stroke(); } }
  g.strokeStyle = '#ffffffb0'; g.lineWidth = 7 * tam; g.beginPath(); p.forEach(([x, y, a], i) => { if (i < 17) g.lineTo(x - Math.sin(a) * 6 * tam, y + Math.cos(a) * 6 * tam); }); g.globalAlpha = al * .45; g.stroke(); g.restore(); g.globalAlpha = al;
  for (const l of [-1, 1]) { const x = x0 + Math.cos(a0) * 4 - Math.sin(a0) * l * 19 * tam, y = y0 + Math.sin(a0) * 4 + Math.cos(a0) * l * 19 * tam; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 7 * tam, 0, TAU); g.fill(); g.fillStyle = '#140a0a'; g.beginPath(); g.arc(x + Math.cos(a0) * 2, y + Math.sin(a0) * 2, 4.6 * tam, 0, TAU); g.fill(); g.strokeStyle = cores[0]; g.lineWidth = 3 * tam; const bx = x0 + Math.cos(a0) * 26 * tam - Math.sin(a0) * l * 10, by = y0 + Math.sin(a0) * 26 * tam + Math.cos(a0) * l * 10; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + Math.cos(a0 + l) * 26, by + Math.sin(a0 + l) * 26, bx + Math.cos(a0 + l * 1.9 + Math.sin(t * 4) * .2) * 36, by + Math.sin(a0 + l * 1.9) * 36); g.stroke(); }
  g.restore();
}
const folha = r => tela(r * 2 + 8, r * 2 + 8, g => { g.translate(r + 4, r + 4); const d = g.createRadialGradient(-r * .2, -r * .2, 4, 0, 0, r); d.addColorStop(0, '#7fd08a'); d.addColorStop(1, '#1c6a48'); g.fillStyle = d; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, .32, TAU - .08); g.closePath(); g.fill(); g.strokeStyle = '#c4f2c066'; g.lineWidth = 1.5; for (let i = 0; i < 11; i++) { const a = .6 + i * .5; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(Math.cos(a + .2) * r * .5, Math.sin(a + .2) * r * .5, Math.cos(a) * r * .92, Math.sin(a) * r * .92); g.stroke(); } });
const lotoP = (cor, ponta) => tela(130, 220, g => { const d = g.createLinearGradient(0, 215, 0, 0); d.addColorStop(0, '#fff6e8'); d.addColorStop(.55, cor); d.addColorStop(1, ponta); g.fillStyle = d; g.beginPath(); g.moveTo(65, 214); g.bezierCurveTo(-6, 170, 4, 70, 65, 4); g.bezierCurveTo(126, 70, 136, 170, 65, 214); g.fill(); g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#ffffff55'; g.lineWidth = 1.2; for (const q of [-32, -14, 14, 32]) { g.beginPath(); g.moveTo(65, 206); g.quadraticCurveTo(65 + q * 1.5, 110, 65 + q * .2, 24); g.stroke(); } });
function carpas({ inteiro }) {
  return { nome: 'Lago das carpas', frase: 'Duas carpas dançam, saltam e a flor de lótus abre', tensao: 4.2, trilha: true, suave: true, forte: true, centro: 390, quadro(T, s, t) {
    const { g } = T, C = s.C, al = 1 - ent3(vai(s.x, .55, 1)), k = sai3(vai(t, 0, .9)), f = t - s.Ti;
    ceu(g, .75 * k * al, '#0d2b3c', '#040b16', 470, 640);
    /* o lago */
    g.save(); g.globalAlpha = k * al; g.translate(X, LY); g.scale(k, k * FX); const d = g.createRadialGradient(0, 0, 30, 0, 0, 500); d.addColorStop(0, '#1f8b93f0'); d.addColorStop(.45, '#0e5a75ee'); d.addColorStop(.85, '#082c4cd0'); d.addColorStop(1, '#082c4c00'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 500, 0, TAU); g.fill();
    g.globalCompositeOperation = 'lighter'; g.lineWidth = 2.5; for (let i = 0; i < 22; i++) { const u = (t * .16 + i / 22) % 1; g.strokeStyle = hexa('#8ff0e8', .16 * (1 - u)); g.beginPath(); g.ellipse(Math.sin(i * 7) * 180, Math.cos(i * 5) * 180, 20 + u * 150, 20 + u * 150, 0, 0, TAU); g.stroke(); }
    g.restore();
    const fl = guarda(s, 'folhas', () => [folha(74), folha(52)]), FOLHAS = [[150, 560, 0, 1], [235, 690, 1, -1], [925, 540, 1, 1], [850, 700, 0, -1], [330, 760, 1, 1], [760, 410, 1, -1], [300, 430, 1, 1]];
    FOLHAS.forEach(([x, y, n, v], i) => { const e = mola(vai(t, .2 + i * .09, 1 + i * .09)); if (!e) return; const im = fl[n]; g.save(); g.globalAlpha = al; g.translate(x + Math.sin(t * .7 + i) * 7, y + Math.cos(t * .9 + i) * 4); g.scale(e, e * FX); g.fillStyle = '#00101c66'; g.beginPath(); g.arc(8, 20, im.width / 2 - 6, 0, TAU); g.fill(); g.rotate(i * 1.3 + Math.sin(t * .5 + i) * .15 * v); g.drawImage(im, -im.width / 2, -im.height / 2); g.restore(); });
    /* as carpas: giram uma atrás da outra, aceleram, saltam e voltam */
    const ang = u => { const q = Math.min(u, s.Ti - .9); return q * 1.5 + Math.max(0, q - 1.6) ** 2 * .75 + Math.max(0, u - q) * 3.4 * (u > s.Ti ? 0 : 1) + Math.max(0, u - s.Ti) * 1.35 + (u > s.Ti ? 3.06 : 0); };
    const salto = vai(t, s.Ti - .55, s.Ti + .75), alto = Math.sin(salto * Math.PI) * 330, raio = passa(430, 265, sai3(vai(t, .4, 2.2))) * (1 - .25 * ent3(vai(t, 2.4, s.Ti - .5))) + (f > 0 ? 130 * sai3(vai(f, 0, 1)) : 0);
    const CARPAS = [[0, ['#fff4ea', '#ffb59a', '#f0462a']], [Math.PI, ['#ffc02e', '#ffdf85', '#fff6df']]];
    const desenha = frente => CARPAS.forEach(([f0, cor], i) => {
      const posy = u => { const a = ang(t) - u * 1.75 + f0, up = Math.sin(vai(salto - u * .26, 0, 1) * Math.PI) * 330; return [X + Math.cos(a) * raio, LY + Math.sin(a) * raio * FX - up]; };
      const a = ang(t) + f0; if ((Math.sin(a) > -.05) !== frente) return; const mergulha = ent3(vai(s.x, .1, .7));
      g.save(); g.globalAlpha = .34 * al * (1 - mergulha) * k; g.fillStyle = '#00101c'; g.beginPath(); g.ellipse(X + Math.cos(a - .5) * raio, LY + Math.sin(a - .5) * raio * FX + 26, 90 - alto * .1, 26, a + Math.PI / 2, 0, TAU); g.fill(); g.restore();
      carpa(g, u => { const [x, y] = posy(u); return [x, y + mergulha * 60]; }, 1, cor, t, i * 2.6, .98 + .12 * Math.sin(a), al * (1 - mergulha) * vai(t, .5 + i * .2, 1.2 + i * .2));
    });
    desenha(false);
    /* o lótus: botão que sobe e abre em três voltas de pétalas */
    const P = guarda(s, 'loto', () => [lotoP(mix(C[0], '#ffffff', .25), C[0]), lotoP(mix(C[0], '#ffffff', .5), mix(C[0], '#ff7ab0', .5)), lotoP('#fff0c8', '#ffcf5a')]), sobe = sai3(vai(t, 1.4, 3)), botao = .1 + .9 * meio(vai(f, -.15, .9)) - ent3(vai(s.x, .1, .65)) * .9;
    const volta = (camada, n, comp, abre, desl, frente) => { for (let i = 0; i < n; i++) { const a = i * TAU / n + desl + t * .06, dx = Math.cos(a), dz = Math.sin(a); if ((dz > 0) !== frente) continue; const inc = passa(.1, abre, lim(botao)), bx = dx * inc * comp, by = -comp * (1 - inc * inc * .72) + dz * inc * comp * .42; g.save(); g.translate(X + dx * 26, LY + 8 + dz * 12); g.rotate(Math.atan2(bx, -by)); const L = Math.hypot(bx, by) * sobe, W = comp * .5 * sobe * (.55 + .45 * Math.abs(dz) + .1); g.drawImage(P[camada], -W / 2, -L, W, L * 1.03); g.restore(); } };
    if (sobe > 0) { g.save(); g.globalAlpha = al; volta(0, 12, 250, .96, 0, false); volta(1, 10, 205, .8, .3, false); volta(2, 8, 150, .6, .1, false); g.restore(); }
    if (t > 2 && f < 0) soma(g, () => ponto(g, X, LY - 90 * sobe, 130 + 30 * Math.sin(t * 8) * vai(t, 3, s.Ti), '#ffe6a8', .8 * vai(t, 2, s.Ti)));
    if (f > 0) { const m = mola(vai(f, 0, 1.1)); T.raios(X, 370, 480, '#ffe9b0', t * .15, .3 * m * al, 18); soma(g, () => { ponto(g, X, 370, 270 * m, '#ffe6b0', .6 * al); ponto(g, X, LY - 40, 200 * m, C[0], .55 * al); }); inteiro(T, s, t, { y: passa(LY - 80, 340, m) + Math.sin(f * 1.8) * 9, k: passa(.2, .96, m) * (1 - ent3(vai(s.x, .25, .85))), branco: 1 - vai(f, 0, .6) }); }
    if (sobe > 0) { g.save(); g.globalAlpha = al; volta(2, 8, 150, .6, .1, true); volta(1, 10, 205, .8, .3, true); volta(0, 12, 250, .96, 0, true); g.restore(); }
    desenha(true);
    /* água que sobe */
    const espirra = (x, y, n, forca) => { for (let i = 0; i < n * s.q; i++) T.por({ x: x + R(-30, 30), y, vx: R(-260, 260), vy: -R(forca * .4, forca), cor: i % 3 ? '#cdf6ff' : '#ffffff', risco: .025, r: R(2, 6), g: 1500, v: R(.5, 1) }); T.anel(x, y, 190, '#bff4ff', 8, .9, 0, FX); };
    const onde = f0 => { const a = ang(t) + f0; return [X + Math.cos(a) * raio, LY + Math.sin(a) * raio * FX]; };
    s.uma('sai', s.Ti - .5, () => { CARPAS.forEach(([f0]) => espirra(...onde(f0), 34, 700)); s.mudo || Som.efeito('salto'); });
    s.uma('abre', s.Ti, () => { T.cx = X; T.cy = 380; T.corClarao = '#fff1c4'; T.clarao = .55 * s.clarao; T.treme = 9 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, LY, 520 - i * 40, i % 2 ? '#ffffff' : C[0], 14, 1.5, i * .2, FX); T.estouro(X, 370, 80 * s.q, ['#fff3b0', '#ffffff', C[0]], 780); s.mudo || Som.efeito('lotus'); });
    s.uma('lago', .05, () => s.mudo || Som.efeito('lago', Math.max(1.4, s.Ti - .1)));
    s.uma('cai', s.Ti + .75, () => CARPAS.forEach(([f0]) => espirra(...onde(f0), 46, 820)) || s.mudo || Som.efeito('mergulho'));
    if (f > 0 && !s.x && s.k % 3 === 0) T.por({ x: X + R(-300, 300), y: LY + R(-90, 60), vx: R(-15, 15), vy: -R(50, 150), cor: s.k % 2 ? '#ffe6a8' : mix(C[0], '#ffffff', .4), luz: 1, r: R(5, 13), v: R(1.2, 2.4), som: .2, bal: 30 });
  } };
}
export const reais = k => ({ arvore: arvore(k), astrolabio: astrolabio(k), carpas: carpas(k) });
