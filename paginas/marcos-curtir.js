/* Marcos de curtidas de 1.000 para cima, com o coração de rubi. A de 100 está em marcos-social.js.
   1.000: um redemoinho de corações entrega o rubi. 10.000: três batidas no escuro, os cacos se juntam e o coração ganha asas. 100.000: a live inteira vira um coração de luz, que explode num mar de corações. */
import { lim, vai, passa, sai3, ent3, mola, R, luz } from './emocao.js';
import { ceu } from './cenas-reais.js';
import * as Som from './som-cena.js';
import { X, TAU, meio, tela, coracao3d, asas, mini, deLado, estrelas, cair, contador, escrever, assinatura, fogos, fogoCor, caminhoCor, acaso, soma, ponto, coroa } from './marcos-partes.js';
const RUBI = ['#ff2d6f', '#ffb3cd', '#ffcf4a'], FESTA = ['#ff2d6f', '#ffcf4a', '#ff8cc6', '#c06cff'], toca = (s, n, d) => s.mudo || Som.efeito(n, d);
/* os sons da cena, cada um no instante do seu golpe */
const sons = (s, G, l) => l.forEach(([em, n, d], i) => G.uma('som' + i, em, () => toca(s, n, d)));
const pancada = (u, l, f = 8) => Math.max(0, ...l.map(([q, k]) => u >= q ? k * Math.exp(-(u - q) * f) : 0));
/* tum-tum a cada 1,5 s */
const batida = u => u < 0 ? 0 : pancada(u % 1.5, [[0, 1], [.38, .65]]);
/* contornos de coração que se abrem a partir do meio */
const ondas = (g, G, t, dt, x, y) => { G.ondas = (G.ondas || []).filter(o => (o.t += dt) < o.d); for (const o of G.ondas) { if (o.t < 0) continue; const q = o.t / o.d; soma(g, () => { g.globalAlpha = (1 - q) ** 1.6 * .9; g.lineWidth = o.w * (1 - q) + 2; g.strokeStyle = o.c; g.lineJoin = 'round'; caminhoCor(g, x, y, 120 + sai3(q) * o.r); g.stroke(); }); } };
const onda = (G, r, c, w = 20, d = 1, em = 0) => (G.ondas ||= []).push({ t: -em, r, c, w, d });
const chuvisco = (T, x, y, n, forca) => { for (let i = 0; i < n; i++) { const a = R(TAU), f = R(.3, 1) * forca; T.por({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - forca * .2, im: mini('cor', deLado(R(5) | 0), 90), r: R(14, 40), gira: R(-2, 2), ang: R(-.5, .5), v: R(1, 2), g: 620, freio: .8 }); } };

/* ---------- 1.000 ---------- */
const mil = { B: 2.4, dura: 6.5, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, B = this.B, fim = G.dura, some = vai(t, fim - .7, fim), al = 1 - ent3(some), u = t - B, y = 350, bat = batida(u), abre = sai3(vai(u, 0, 1.1));
  ceu(g, .95 * vai(t, 0, .3) * al, '#5a1238', '#0d0410', 430, 620); T.brilho(X, y, 420 + bat * 120, '#ff2d6f', (.3 + .35 * vai(t, 0, B) + bat * .25) * al); if (u > 0) { T.raios(X, y, 640, '#ff5b90', t * .13, .45 * vai(u, 0, .5) * al, 16); T.raios(X, y, 480, '#ffcf4a', -t * .18, .3 * vai(u, .1, .6) * al, 11); }
  /* o redemoinho: metade dos corações passa por trás do rubi, metade pela frente */
  G.vento = (G.vento || 0) + dt * passa(3.2, 8.5, meio(vai(t, .3, B))) * (1 - .82 * abre); const N = 84, funil = frente => { for (let i = 0; i < N; i++) { const h = (acaso(i) + t * (.12 + acaso(i + 3) * .1)) % 1, a = G.vento * (1.25 - h * .45) + i * 2.4, z = Math.sin(a); if ((z > 0) !== frente) continue; const e = sai3(vai(t, acaso(i + 7) * .9, acaso(i + 7) * .9 + .6)), r = (46 + h ** 1.3 * 370) * (1 + abre * 1.5) * e, x = X + Math.cos(a) * r + Math.sin(t * 2 + h * 5) * 22, yy = 760 - h * 700 + z * r * .2, tam = (30 + acaso(i + 5) * 40) * (1 + z * .3); g.save(); g.globalAlpha = al * (frente ? 1 : .55) * e * (1 - abre) * lim(h * 8) * lim((1 - h) * 7); g.translate(x, yy); g.rotate(Math.sin(a) * .5); const im = mini('cor', ((Math.round(Math.sin(a) * 5)) + 30) % 30, 90); g.drawImage(im, -tam / 2, -tam / 2, tam, tam); g.restore(); } };
  if (abre < 1) { soma(g, () => { g.lineCap = 'round'; for (let j = 0; j < 9; j++) { const h = j / 9, r = 60 + h ** 1.3 * 380; g.globalAlpha = .16 * al * (1 - abre) * vai(t, .2, .9); g.strokeStyle = j % 2 ? '#ff8cc6' : '#ffd9a0'; g.lineWidth = 5; g.beginPath(); g.ellipse(X + Math.sin(t * 2 + h * 5) * 22, 760 - h * 700, r, r * .2, 0, G.vento * 1.3 + j, G.vento * 1.3 + j + 3.6); g.stroke(); } }); funil(false); }
  ondas(g, G, t, dt, X, y); const nasce = sai3(vai(t, .5, B)), k = passa(70, 400, u < 0 ? ent3(nasce) * .8 : passa(.8, 1, mola(vai(u, 0, .5)))) * (1 + bat * .12), volta = u < 0 ? G.vento * .22 : 0; if (u >= 0) G.para ||= G.vento * .22; const resta = u < 0 ? volta : Math.round(G.para * 2) / 2 + (G.para - Math.round(G.para * 2) / 2) * (1 - sai3(vai(u, 0, .6))) + Math.sin(u * 1.5) * .035 * vai(u, .6, 1.2);
  coracao3d(g, X, passa(720, y, sai3(vai(t, .5, B - .2))) - ent3(some) * 160, k, resta, { al: al * vai(t, .5, .8), luz: bat * .22 }); if (abre < 1) funil(true);
  contador(g, G, t, .6, B, 725); cair(T, s, G, t, B + .1, 725, { metal: 'curtidas', al, some, larg: 800 }); assinatura(g, s, G, t, B + .9, 850, al);
  G.uma('chega', B, () => { T.cx = X; T.cy = y; T.corClarao = '#ff9ec4'; T.clarao = .55 * s.clarao; T.treme = 26 * s.tremor; chuvisco(T, X, y, 46 * s.q, 1150); T.estouro(X, y, 60 * s.q, RUBI, 1100); toca(s, 'msgolpe', 2); });
  sons(s, G, [[.3, 'mssobe', B - .3], [.5, 'msenche', B - .5], [B + .1, 'msfundo', fim - B - .7]]);
  for (const [i, q] of [0, .38, 1.5, 1.88, 3, 3.38].entries()) G.uma('tum' + i, B + q, () => { onda(G, 420 + (i % 2) * 80, i % 2 ? '#ffcf4a' : '#ff5b90', 22, .95); T.treme = Math.max(T.treme, 9 * s.tremor); toca(s, 'mscoracao', i % 2 ? .65 : 1); });
  [[.8, 210, 190], [1.35, 880, 170], [2, 170, 420], [2.6, 920, 400], [3.1, 540, 110]].forEach(([d, x, yy], i) => G.uma('fogo' + i, B + d, () => { fogoCor(T, x, yy, 440, [FESTA[i % 4], '#ffffff'], s.q); toca(s, 'msfogo', i); }));
} };

/* ---------- 10.000 ---------- */
/* o traço do batimento: dado x de 0 a 1 dentro de um pulso, a altura da linha */
const traco = v => v < .36 ? Math.sin(vai(v, .1, .3) * Math.PI) * -.12 : v < .42 ? passa(0, .22, (v - .36) / .06) : v < .49 ? passa(.22, -1, (v - .42) / .07) : v < .57 ? passa(-1, .5, (v - .49) / .08) : v < .63 ? passa(.5, 0, (v - .57) / .06) : Math.sin(vai(v, .7, .92) * Math.PI) * -.2;
const PULSOS = [.55, 1.35, 2.1];
const cacos = () => { const l = [], n = 13, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r]; for (let i = 0; i < n; i++) { const a = i / n * TAU + acaso(i) * .2, b = (i + 1) / n * TAU + acaso((i + 1) % n) * .2, m = (a + b) / 2, r = .20 + acaso(i + 4) * .07, r2 = .20 + acaso((i + 1) % n + 4) * .07; l.push([[0, 0], P(a, r), P(b, r2)], [P(a, r), P(a, .62), P(m, .72)], [P(a, r), P(m, .72), P(b, r2)], [P(b, r2), P(m, .72), P(b, .62)]); } return l.map((p, i) => ({ p, c: [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3], a: acaso(i + 30) * TAU, r: 420 + acaso(i + 50) * 420, g: (acaso(i + 70) - .5) * 9, d: acaso(i + 90) * .35 })); };
const dezmil = { B: 3.4, dura: 9, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, B = this.B, fim = G.dura, some = vai(t, fim - .8, fim), al = 1 - ent3(some), u = t - B, y = passa(360, 340, vai(u, .6, 1.4)), bat = u > 0 ? batida(u) : 0, pulso = pancada(t, PULSOS.map((q, i) => [q, .6 + i * .2]), 5), entra = vai(t, 0, .4);
  ceu(g, .97 * entra * al, u > 0 ? '#6a1040' : '#2a0618', '#060108', 430, 660); if (u > 0) estrelas(g, t, al * vai(u, 0, .8), 120, 40);
  if (u > 0) { T.raios(X, y, 740, '#ffcf4a', t * .12, .45 * vai(u, .1, .8) * al, 22); T.raios(X, y, 580, '#ff2d6f', -t * .16, .45 * vai(u, .1, .8) * al, 13); } T.brilho(X, y, 400 + (bat + pulso) * 160, '#ff2d6f', (u > 0 ? .55 + bat * .25 : pulso * .7) * al);
  if (t < B) { /* o traço corre pela tela e acende a cada batida */
    const some1 = 1 - vai(t, 2.35, 2.8), ate = vai(t, .1, 2.3) * 1080, N = 180; soma(g, () => { g.lineJoin = g.lineCap = 'round'; const linha = (w, cor, op) => { g.globalAlpha = op * some1 * entra; g.strokeStyle = cor; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= N; i++) { const x = i / N * 1080; if (x > ate) break; let h = 0; PULSOS.forEach((q, j) => { const cx = (q - .1) / 2.2 * 1080, v = (x - cx) / 300 + .47; if (v > 0 && v < 1) h += traco(v) * (150 + j * 60); }); g[i ? 'lineTo' : 'moveTo'](x, 560 + h); } g.stroke(); }; linha(22, '#ff2d6f', .28); linha(9, '#ff6d9d', .7); linha(3.5, '#ffffff', 1); ponto(g, ate, 560, 46, '#ff8cc6', some1); ponto(g, ate, 560, 18, '#ffffff', some1); });
    PULSOS.forEach((q, i) => { const v = t - q; if (v > 0 && v < .75) soma(g, () => { g.globalAlpha = (1 - v / .75) ** 1.4; g.strokeStyle = i > 1 ? '#ffcf4a' : '#ff5b90'; g.lineWidth = 8 + i * 3; caminhoCor(g, X, 350, 110 + i * 50 + sai3(v / .75) * 60); g.stroke(); }); G.uma('p' + i, q, () => { T.treme = (8 + i * 6) * s.tremor; toca(s, 'mscoracao', .7 + i * .2); }); });
  }
  ondas(g, G, t, dt, X, y); const TAM = 450;
  if (t > 1.9 && u < 0) { const J = G.cacos ||= cacos(), im = mini('cor', 0, 420); for (const c of J) { const q = vai(t, 1.9 + c.d, B - .06), p = ent3(q), r = (1 - p) * c.r, x = X + c.c[0] * TAM + Math.cos(c.a + (1 - p) * 2) * r, yy = 360 + c.c[1] * TAM + Math.sin(c.a + (1 - p) * 2) * r * .8; g.save(); g.globalAlpha = lim(q * 5); g.translate(x, yy); g.rotate((1 - p) * c.g); g.scale(passa(Math.cos((1 - p) * c.g * 1.7), 1, p) || .02, 1); g.beginPath(); c.p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo']((a - c.c[0]) * TAM, (b - c.c[1]) * TAM)); g.closePath(); g.save(); g.clip(); g.drawImage(im, (-.5 - c.c[0]) * TAM, (-.5 - c.c[1]) * TAM, TAM, TAM); g.restore(); if (p < .98) { g.globalAlpha *= .22 * (1 - p); g.strokeStyle = '#ffd9e6'; g.lineWidth = 3; g.stroke(); } g.restore(); } }
  if (u > 0) { const sobe = -ent3(some) * 420, volta = sai3(vai(u, 1.1, 2.4)) + Math.sin(Math.max(0, u - 2.4) * 1.3) * .04; asas(g, X, y + 40 + sobe, 720, mola(vai(u, .5, 1.5)), t, { al });
    /* dois cordões de corações dão a volta por trás */
    for (let i = 0; i < 26; i++) { const q = mola(vai(u, .7 + i * .025, 1.4 + i * .025)), a = i / 26 * TAU + t * .4, r = (330 + 16 * Math.sin(t * 3 + i)) * q * (1 + bat * .06), tam = 58 * q; g.save(); g.globalAlpha = al * .95; g.translate(X + 16 * Math.sin(a) ** 3 / 17 * r * 1.2, y + sobe - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * r * .92); if (tam > 1) g.drawImage(mini('cor', 0, 90), -tam / 2, -tam / 2, tam, tam); g.restore(); }
    coracao3d(g, X, y + sobe, TAM * (1 + bat * .11 + .2 * Math.exp(-u * 5)), volta, { al, luz: .8 * Math.exp(-u * 3.5) + bat * .2 }); }
  contador(g, G, t, .5, B, 745, 140); cair(T, s, G, t, B + .6, 745, { metal: 'ouro', al, some, larg: 900 }); assinatura(g, s, G, t, B + 1.7, 878, al);
  G.uma('junta', B, () => { T.cx = X; T.cy = 360; T.corClarao = '#ffc4d8'; T.clarao = .95 * s.clarao; T.treme = 44 * s.tremor; onda(G, 640, '#ffffff', 34, 1.1); onda(G, 520, '#ff5b90', 28, 1.2, .12); onda(G, 420, '#ffcf4a', 22, 1.2, .24); chuvisco(T, X, 360, 60 * s.q, 1350); T.estouro(X, 360, 110 * s.q, RUBI, 1500); toca(s, 'msgolpe', 3); });
  G.uma('asas', B + .6, () => { T.anel(X, y, 640, '#ffffff', 26, 1); toca(s, 'msasas'); }); for (const [i, q] of [1.5, 1.88, 3, 3.38, 4.5].entries()) G.uma('tum' + i, B + q, () => { onda(G, 460, i % 2 ? '#ffcf4a' : '#ff5b90', 20, 1); toca(s, 'mscoracao', i % 2 ? .65 : 1); });
  sons(s, G, [[.02, 'gxceu', 2], [1.9, 'mssobe', B - 1.9], [B + .1, 'msfundo', fim - B - .9], [fim - .8, 'gxfim']]); fogos(T, s, G, B + 1.3, .55, 7, FESTA, i => toca(s, 'msfogo', i), true); if (u > .8 && !some && s.k % 7 === 0) T.chuva(1, mini('cor', deLado(s.k), 90));
} };

/* ---------- 100.000 ---------- */
/* pontos na superfície de um coração em 3D */
const nuvem = () => Array.from({ length: 1500 }, (_, i) => { const v = acaso(i) * TAU, c = 1 - 2 * acaso(i + 2000), w = Math.sqrt(1 - c * c), k = .86 + .14 * acaso(i + 4000); return [w * (15 * Math.sin(v) - 4 * Math.sin(3 * v)) / 17 * k, -w * (15 * Math.cos(v) - 5 * Math.cos(2 * v) - 2 * Math.cos(3 * v) - Math.cos(4 * v)) / 17 * k, 8 * c / 17 * k]; });
/* o mar: três fileiras de corações subindo e descendo, a da frente por último */
const mar = (g, t, sobe, al, bat) => { [[985, 13, 112, .55, .7], [1030, 11, 142, .8, -1], [1085, 9, 184, 1, 1.25]].forEach(([y, n, tam, op, v], j) => { for (let i = -1; i <= n; i++) { const x = ((i * 1200 / n + t * 26 * v) % 1320 + 1320) % 1320 - 120, yy = y + (1 - sobe) * (260 + j * 60) + Math.sin(x * .011 + t * 1.8 + j * 1.7) * 26 - bat * 14, im = mini('cor', ((Math.round(Math.sin(t * .9 + i * 1.3 + j) * 4) % 30) + 30) % 30, 200); g.save(); g.globalAlpha = al * op; g.translate(x, yy); g.rotate(Math.sin(t * 1.4 + i * 2 + j) * .22); g.drawImage(im, -tam / 2, -tam / 2, tam, tam); g.restore(); } }); };
const cemmil = { BOOM: 6.4, dura: 13, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, Z = this.BOOM, fim = G.dura, some = vai(t, fim - 1, fim), al = 1 - ent3(some), f = t - Z, y0 = 380, entra = vai(t, 0, .6);
  /* o coração bate cada vez mais depressa, no máximo três vezes por segundo */
  const TEMPOS = [.6, 1.5, 2.3, 3, 3.6, 4.15, 4.65, 5.1, 5.5], pre = pancada(t, TEMPOS.map((q, i) => [q, .5 + i * .06]), 7), bat = f > .8 ? batida(f - .8) : 0;
  ceu(g, entra * al, f > 0 ? '#6e1238' : '#33082a', '#050108', 420, 680); estrelas(g, t, al * entra, 140, f > 0 ? 50 : 12);
  if (f > 0) { const q = mola(vai(f, .1, 1.3)); T.raios(X, 340, 780 * q, '#ffcf4a', t * .11, .52 * al, 24); T.raios(X, 340, 620 * q, '#ff2d6f', -t * .15, .5 * al, 14); } T.brilho(X, f > 0 ? 340 : y0, 380 + (pre + bat) * 170 + (f > 0 ? 120 : 0), '#ff2d6f', (f > 0 ? .7 : .15 + .35 * vai(t, .5, 4) + pre * .3) * al);
  if (f < .2) { /* cada curtida é uma luz: elas sobem e formam o coração, que gira de verdade */
    G.gira = (G.gira || 0) + dt * passa(.7, 3.6, ent3(vai(t, 1, Z))); const P = G.nuvem ||= nuvem(), ca = Math.cos(G.gira), sa = Math.sin(G.gira), fecha = ent3(vai(t, 5.6, Z)), Rr = 330 * (1 + pre * .09) * (1 - fecha * .94);
    soma(g, () => { for (let i = 0; i < P.length; i++) { const de = .3 + (i / P.length) ** .7 * 3.6, q = vai(t, de, de + 1.1); if (!q) continue; const p = sai3(q), [a, b, c] = P[i], x3 = a * ca + c * sa, z3 = c * ca - a * sa, k = 1 + z3 * .35, x1 = X + x3 * Rr * k, y1 = y0 + b * Rr * k * .95, x0 = acaso(i + 50) * 1080, yb = 1090, sw = Math.sin(q * 5 + i) * 60 * (1 - p); ponto(g, passa(x0, x1, p) + sw, passa(yb, y1, p), (5 + acaso(i + 60) * 7) * (.75 + (z3 + .5) * .6) * (1 + fecha), ['#ff2d6f', '#ff6d9d', '#ffb3cd', '#ffcf4a', '#ff2d6f'][i % 5], lim(q * 5) * (.45 + (z3 + .5) * .55)); } if (t > 5.4) ponto(g, X, y0, 90 + fecha * 320, '#fff0f5', vai(t, 5.4, Z) * .9); });
    if (t > .4 && t < 4.6 && s.k % 3 === 0) T.por({ x: R(60, 1020), y: 1060, vx: R(-40, 40), vy: -R(420, 760), im: mini('cor', deLado(s.k), 90), r: R(14, 30), ang: R(-.4, .4), gira: R(-1, 1), v: R(.9, 1.3), g: 60 });
    if (t > 5.2) T.treme = Math.max(T.treme, vai(t, 5.2, Z) ** 2 * 13 * s.tremor);
  }
  TEMPOS.forEach((q, i) => G.uma('bate' + i, q, () => { onda(G, 260 + i * 34, i % 3 ? '#ff5b90' : '#ffcf4a', 12 + i, .9); toca(s, 'mscoracao', .5 + i * .06); })); ondas(g, G, t, dt, X, f > 0 ? 340 : y0);
  G.uma('boom', Z, () => { T.cx = X; T.cy = y0; T.corClarao = '#ffd9e6'; T.clarao = 1.3 * s.clarao; T.treme = 60 * s.tremor; G.ondas = []; for (let i = 0; i < 6; i++) onda(G, 460 + i * 130, ['#ffffff', '#ff5b90', '#ffcf4a'][i % 3], 42 - i * 4, 1.5, i * .13); chuvisco(T, X, y0, 110 * s.q, 1700); T.estouro(X, y0, 150 * s.q, RUBI, 1900); toca(s, 'msgolpe', 4); });
  if (f > 0) { const vem = mola(vai(f, .05, .95)), y = 335 + Math.sin(t * 1.6) * 11 - ent3(some) * 700, volta = 2 * (1 - sai3(vai(f, .05, 1.8))) + Math.sin(t * 1.2) * .035;
    asas(g, X, y + 50, 900, mola(vai(f, .3, 1.5)), t, { ouro: true, al, ritmo: 2 }); coracao3d(g, X, y, 430 * vem * (1 + bat * .1), volta, { al, luz: .8 * Math.exp(-f * 2) + bat * .2 });
    const c = mola(vai(f, 1.2, 2.1)); if (c > 0) { g.save(); g.globalAlpha = al; g.translate(X, passa(-160, y - 212 - bat * 14, c)); g.rotate(Math.sin(t * 1.5) * .04); g.drawImage(G.coroa ||= coroa(), -108, -61, 216, 122); g.restore(); }
    const S = vai(f, 1.7, 2.2); if (S < 1) escrever(g, G, 'ouro', 700, vai(f, .15, 1.8), { al: al * (1 - S), cores: ['#ffcf4a', '#ffd9e6'], de: i => { const a = acaso(i + 7) * TAU, r = 60 + acaso(i + 11) * 620 * sai3(vai(f, 0, .7)); return [X + Math.cos(a) * r, y0 + Math.sin(a) * r * .8]; } });
    if (S) { T.brilho(X, 700, 480, '#ffb52e', .35 * al * S); cair(T, s, G, t, Z + 1.7, 700, { metal: 'ouro', larg: 960, al: al * S, some, pronto: true }); }
    G.uma('ouro', Z + 2, () => { T.cx = X; T.cy = 700; T.treme = 28 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, 700, 480 + i * 90, i % 2 ? '#ffffff' : '#ffcf4a', 24, 1, i * .1, .35); toca(s, 'msgolpe', 2); }); mar(g, t, mola(vai(f, .5, 1.9)) * (1 - ent3(some)), al, bat); assinatura(g, s, G, t, Z + 2.2, 815, al);
    for (const [i, q] of [.8, 1.18, 2.3, 2.68, 3.8, 4.18, 5.3].entries()) G.uma('tum' + i, Z + q, () => { onda(G, 520, i % 2 ? '#ffcf4a' : '#ff5b90', 20, 1.1); toca(s, 'mscoracao', i % 2 ? .65 : 1); }); }
  contador(g, G, t, .7, Z - .5, 790, 130);
  sons(s, G, [[.02, 'gxceu', Z], [2.4, 'mssobe', Z - 2.4], [Z + .1, 'msfundo', fim - Z - 1.1], [Z + .3, 'msasas'], [Z + 1.28, 'mscoroa'], [fim - 1, 'gxfim']]); fogos(T, s, G, Z + 2.4, .5, 8, FESTA, i => toca(s, 'msfogo', i), true); if (f > 2 && !some && s.k % 5 === 0) T.chuva(1, s.k % 2 ? mini('cor', deLado(s.k), 90) : undefined);
} };
export const CURTIR = { 1000: mil, 10000: dezmil, 100000: cemmil }, CORES_CURTIR = m => m === 1000 ? ['#ff2d6f', '#ffb3cd', '#ffcf4a'] : ['#ff5b90', '#ffe2ec', '#ffcf4a'];
