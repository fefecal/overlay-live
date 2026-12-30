/* Marcos de seguidores. O boneco dorme cinza; a medalha "+" gira, vira "✓" e uma onda de cor acorda ele.
   100: o boneco e a medalha. 1.000: a turma acorda junto. 10.000: na lua, ele ganha asas e uma revoada passa. 100.000: a multidão inteira acende e o boneco de ouro desce.
   A medalha é sempre a última coisa desenhada: nada passa na frente do "+" nem do "✓". */
import { lim, vai, passa, sai3, ent3, mola, R } from './emocao.js';
import { ceu } from './cenas-reais.js';
import * as Som from './som-cena.js';
import { X, TAU, meio, tela, boneco, medalha, asas, mini, estrelas, cair, contador, escrever, algarismos, assinatura, fogos, acaso, soma, ponto, coroa } from './marcos-partes.js';
const ROXO = ['#7a5cff', '#8fe6ff', '#ff5aa8'], OURO = ['#ffcf4a', '#fff0b4', '#ff9d2e'], toca = (s, n, d) => s.mudo || Som.efeito(n, d);
/* pulos de alegria, com o corpo amassando ao tocar o chão */
const pulo = (u, alt = 60, n = 3, ritmo = .52) => { if (u < 0 || u > n * ritmo) return [0, 1, 1]; const f = u / ritmo % 1, h = Math.sin(f * Math.PI) * alt * (1 - Math.floor(u / ritmo) * .22), a = f < .14 ? 1 - f / .14 : f > .88 ? (f - .88) / .12 : 0; return [h, 1 + a * .07, 1 - a * .08]; };
/* giro da medalha até parar no "✓": meia volta mais n voltas */
const giro = (t, a, b, n) => (n + .5) * meio(vai(t, a, b));
/* a medalha entra depois das faíscas, por cima de tudo */
const porCima = (T, ...a) => { T.depois = g => medalha(g, ...a); };
/* os tiques do giro: os instantes em que a medalha passa de frente, medidos na mesma conta do desenho */
const tiques = (a, b, n) => { const l = []; let v = 0; for (let q = 0; q < b - a; q += .01) { const k = Math.floor(giro(a + q, a, b, n) * 2); if (k > v) { v = k; l.push(q); } } return l; };
/* os sons da cena, cada um no instante do seu golpe */
const sons = (s, G, l) => l.forEach(([em, n, d], i) => G.uma('som' + i, em, () => toca(s, n, d)));
const quica = (t, em) => t < em ? 1 : 1 + .3 * Math.exp(-(t - em) * 6) * Math.cos((t - em) * 17);
const certo = (T, s, G, em, x, y, forca) => G.uma('certo', em, () => { toca(s, 'mscerto'); toca(s, 'msgolpe', forca); T.cx = x; T.cy = y; T.corClarao = '#8affc4'; T.clarao = (.25 + forca * .12) * s.clarao; T.treme = (8 + forca * 8) * s.tremor; for (let i = 0; i < 1 + forca; i++) T.anel(x, y, 260 + i * 130, ['#6dffb4', '#ffffff', G.cores[0]][i % 3], 24, .8, i * .1); T.estouro(x, y, (24 + forca * 18) * s.q, ['#6dffb4', '#ffffff', G.cores[2]], 800); });

/* ---------- 100 ---------- */
const cem = { B: 2, dura: 5, quadro(T, s, G) {
  const { g } = T, t = G.t, B = this.B, fim = G.dura, some = vai(t, fim - .6, fim), al = 1 - ent3(some), u = t - B, chega = mola(vai(t, 0, .6)), [h, ax, ay] = pulo(u - .45, 54, 3);
  ceu(g, .92 * vai(t, 0, .3) * al, '#2a1a5c', '#0a0716', 430, 600); T.brilho(490, 400, 380, G.cores[0], (.25 + .4 * vai(u, 0, .4)) * al); if (u > 0) T.raios(490, 380, 500, G.cores[0], t * .15, .4 * vai(u, 0, .5) * al, 14);
  soma(g, () => { g.globalAlpha = .5 * al * chega; g.fillStyle = G.cores[0]; g.beginPath(); g.ellipse(480, 582, 190 - h, 24 - h * .12, 0, 0, TAU); g.fill(); });
  const resp = 1 + .012 * Math.sin(t * 2.6); boneco(g, 480, 390 - h + (1 - chega) * 90, 440 * passa(.6, 1, chega), { cor: sai3(vai(u, 0, .5)), pose: meio(vai(u, .3, .75)), t, al, sx: ax, sy: ay * resp, ang: u < 0 ? .03 * Math.sin(t * 1.4) : Math.sin(u * 5.6) * .035 * Math.exp(-u * .4), de: [.52, .12] });
  if (t < B - .3 && t > .7) { const z = (t * .7) % 1; g.save(); g.globalAlpha = al * Math.sin(z * Math.PI) * .8; g.fillStyle = '#cfcfe6'; g.font = `800 ${34 + z * 22}px ${G.fonte}`; g.fillText('z', 600 + z * 34, 230 - z * 70); g.restore(); }
  contador(g, G, t, .5, B, 690); cair(T, s, G, t, B, 690, { metal: 'seguir', al, some, larg: 500 }); assinatura(g, s, G, t, B + .6, 815, al);
  const cai = mola(vai(t, .35, 1)), f = giro(t, 1.05, B, 1); porCima(T, 735, passa(-160, 440, cai) + Math.sin(t * 2) * 6, 215 * quica(t, B) * (1 - ent3(some) * .3), f, { al, certo: u > 0, ang: t < 1.05 ? Math.sin(t * 9) * .08 : 0 });
  certo(T, s, G, B, 735, 440, 1); G.uma('papel', B + .5, () => { toca(s, 'mspapel'); T.papeis(X, 560, 40 * s.q, G.cores, 1100); });
  sons(s, G, [[.1, 'mscai', .3], [1.05, 'msgira', G.tq ||= tiques(1.05, B, 1)], [1.05, 'mssobe', B - 1.05], [B + .1, 'msfundo', fim - B - .6], ...[0, 1, 2].map(i => [B + .45 + i * .52, 'mspulo', i])]);
} };

/* ---------- 1.000 ---------- */
const TURMA = [[195, 560, 215, .55], [865, 590, 205, .62], [80, 480, 165, .8], [330, 455, 150, .72], [690, 440, 140, .85], [985, 480, 165, .95]];
const palco = () => tela(1080, 260, g => { const d = g.createRadialGradient(540, 60, 20, 540, 80, 520); d.addColorStop(0, '#8d6bff'); d.addColorStop(.5, '#3b2394'); d.addColorStop(1, '#3b239400'); g.fillStyle = d; g.beginPath(); g.ellipse(540, 96, 520, 90, 0, 0, TAU); g.fill(); g.strokeStyle = '#ffdf8a'; g.lineWidth = 5; g.globalAlpha = .8; g.beginPath(); g.ellipse(540, 96, 400, 62, 0, 0, TAU); g.stroke(); });
const mil = { B: 2, dura: 6.5, quadro(T, s, G) {
  const { g } = T, t = G.t, B = this.B, fim = G.dura, some = vai(t, fim - .7, fim), al = 1 - ent3(some), u = t - B, desce = vai(t, 0, .9), pousa = mola(vai(t, .55, 1.2)), [h, ax, ay] = pulo(u - .4, 74, 5);
  ceu(g, .95 * vai(t, 0, .3) * al, '#33206e', '#090614', 430, 620); estrelas(g, t, .7 * al * vai(t, 0, .8), 60);
  soma(g, () => { for (let i = 0; i < 6; i++) { const lado = i % 2 ? 1 : -1, x = 540 + lado * (120 + i * 78), a = lado * (.16 + .13 * Math.sin(t * 1.3 + i * 1.7)), forte = passa(.14, .5, vai(u, i * .06, .4 + i * .06)); g.save(); g.translate(x, -60); g.rotate(a); const d = g.createLinearGradient(0, 0, 0, 760); d.addColorStop(0, ['#a58bff', '#ff8cc6', '#8fe6ff'][i % 3]); d.addColorStop(1, '#00000000'); g.globalAlpha = forte * al * vai(t, .2, .7); g.fillStyle = d; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(110, 760); g.lineTo(-110, 760); g.fill(); g.restore(); } });
  g.globalAlpha = al * vai(t, .1, .5); g.drawImage(G.chao ||= palco(), 0, 520); g.globalAlpha = 1; if (u > 0) T.raios(520, 340, 620, G.cores[0], t * .14, .45 * vai(u, 0, .5) * al, 18);
  /* a turma de trás: dorme, e acorda um depois do outro */
  [...TURMA].sort((a, b) => a[1] - b[1]).forEach(([x, y, tam, d], i) => { const e = mola(vai(t, .5 + d * .5, 1.1 + d * .5)), v = u - d, [ph, px, py] = pulo((v - .35) % 1.9, 46, 3); boneco(g, x, y - (v > .35 ? ph : 0) + (1 - e) * 130, tam, { cor: sai3(vai(v, 0, .4)), pose: meio(vai(v, .2, .6)), t: t + i, al: al * lim(e), sx: v > .35 ? px : 1, sy: v > .35 ? py : 1, de: [x < 700 ? .5 : -.5, -.1] }); });
  boneco(g, 500, passa(-260, 395, sai3(desce)) - h - (1 - pousa) * 14, 455, { cor: sai3(vai(u, 0, .45)), pose: meio(vai(u, .25, .7)), t, al, ang: (1 - sai3(desce)) * -5 + Math.sin(t * 3.4) * .02, sx: ax * (1 + (1 - pousa) * .06), sy: ay, de: [.52, .1] });
  G.uma('pousou', .85, () => { toca(s, 'mspouso'); T.treme = 14 * s.tremor; T.anel(500, 600, 340, G.cores[1], 18, .6, 0, .25); });
  contador(g, G, t, .9, B, 710); cair(T, s, G, t, B, 710, { metal: 'seguir', al, some, larg: 800 }); assinatura(g, s, G, t, B + .8, 838, al);
  const f = giro(t, .9, B, 2), voa = sai3(vai(t, .25, 1.1)); porCima(T, passa(1250, 765, voa), passa(-100, 420, voa) + Math.sin(t * 2.2) * 7, 235 * quica(t, B) * (1 - ent3(some) * .3), f, { al, certo: u > 0 });
  certo(T, s, G, B, 765, 420, 2); [.5, 2, 3.4].forEach((d, i) => G.uma('papel' + i, B + d, () => { toca(s, 'mspapel'); T.papeis(90, 760, 34 * s.q, G.cores, 1400, .5); T.papeis(990, 760, 34 * s.q, G.cores, 1400, .5); })); fogos(T, s, G, B + 1, .6, 5, ROXO, i => toca(s, 'msfogo', i));
  sons(s, G, [[.02, 'mscai', .83], [.9, 'msgira', G.tq ||= tiques(.9, B, 2)], [.9, 'mssobe', B - .9], [B + .1, 'msfundo', fim - B - .7], ...[0, 1, 2, 3, 4].map(i => [B + .4 + i * .52, 'mspulo', i])]);
} };

/* ---------- 10.000 ---------- */
const lua = () => tela(1500, 460, g => { const d = g.createRadialGradient(640, 420, 60, 750, 760, 800); d.addColorStop(0, '#efeaff'); d.addColorStop(.5, '#a99fd8'); d.addColorStop(1, '#41366f'); g.fillStyle = d; g.beginPath(); g.arc(750, 860, 820, 0, TAU); g.fill(); g.save(); g.clip(); for (let i = 0; i < 26; i++) { const x = 120 + acaso(i + 3) * 1260, y = 80 + acaso(i + 8) * 360, r = 14 + acaso(i + 12) ** 2 * 70, k = .36; if (Math.hypot(x - 750, y - 860) > 800 - r) continue; g.fillStyle = '#6d619f70'; g.beginPath(); g.ellipse(x, y, r, r * k, 0, 0, TAU); g.fill(); g.fillStyle = '#f6f2ff66'; g.beginPath(); g.ellipse(x, y + r * .13, r, r * k, 0, .15, Math.PI - .15); g.ellipse(x, y + r * .03, r * .94, r * k * .9, 0, Math.PI - .2, .2, true); g.fill(); } g.restore(); g.strokeStyle = '#ffffffa0'; g.lineWidth = 4; g.beginPath(); g.arc(750, 860, 820, Math.PI * 1.2, Math.PI * 1.8); g.stroke();  /* some em degradê para baixo e para os lados, sem linha reta no fim */ g.globalCompositeOperation = 'destination-in'; g.setTransform(1, 0, 0, .36, 0, 0); const m = g.createRadialGradient(750, 110, 300, 750, 110, 610); m.addColorStop(0, '#000'); m.addColorStop(.55, '#000000b0'); m.addColorStop(1, '#0000'); g.fillStyle = m; g.fillRect(0, 0, 1500, 1300); });
const planeta = () => tela(360, 260, g => { g.translate(180, 130); g.rotate(-.3); const anel = (a, b) => { for (const [r, w, o] of [[165, 12, .8], [144, 7, .5], [128, 4, .35]]) { g.globalAlpha = o; g.strokeStyle = '#ffd9a0'; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, r, r * .24, 0, a, b); g.stroke(); } g.globalAlpha = 1; }; anel(Math.PI, TAU); const d = g.createRadialGradient(-34, -38, 6, 0, 0, 92); d.addColorStop(0, '#ffe3c8'); d.addColorStop(.5, '#ff7f9d'); d.addColorStop(1, '#4a1a5e'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 86, 0, TAU); g.fill(); g.save(); g.clip(); g.fillStyle = '#ffffff26'; for (const y of [-46, -8, 34]) { g.beginPath(); g.ellipse(0, y, 100, 9, .05, 0, TAU); g.fill(); } g.restore(); anel(0, Math.PI); });
/* um boneco com asas voando ao longe */
const voador = (g, x, y, tam, t, al) => { asas(g, x, y - tam * .02, tam * .62, 1, t * 3.2 + x * .01, { al, ritmo: 3 }); g.globalAlpha = al; const im = mini('bon', 19, 150); g.drawImage(im, x - tam / 2, y - tam / 2, tam, tam); g.globalAlpha = 1; };
const dezmil = { B: 3, dura: 9, quadro(T, s, G) {
  const { g } = T, t = G.t, B = this.B, fim = G.dura, some = vai(t, fim - .8, fim), al = 1 - ent3(some), u = t - B, entra = vai(t, 0, .5), sobe = meio(vai(u, .8, 2)), asa = mola(vai(u, .55, 1.5));
  ceu(g, entra * al, '#2b1c6b', '#050310', 430, 660); estrelas(g, t, al * entra, 130, passa(10, 90, sobe));
  soma(g, () => { for (let i = 0; i < 18; i++) { const x = 60 + i * 56 + Math.sin(t * .7 + i * .5) * 30; g.globalAlpha = .10 * al * entra; g.drawImage(G.au ||= tela(64, 256, q => { const d = q.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, '#00000000'); d.addColorStop(.5, '#6affd8'); d.addColorStop(1, '#00000000'); q.filter = 'blur(6px)'; q.fillStyle = d; q.fillRect(14, 0, 36, 256); }), x - 60, 60 + Math.sin(i * .5 + t) * 34, 120, 300); } });
  g.globalAlpha = al * entra * .95; g.drawImage(G.pl ||= planeta(), 60 + t * 5, 70 + sobe * 40, 250, 180); g.globalAlpha = al; const desceu = sobe * 90; g.drawImage(G.lua ||= lua(), -210, passa(760, 560, sai3(vai(t, 0, .9))) + desceu, 1500, 460); g.globalAlpha = 1;
  if (u > .5) { T.raios(X, 330, 680, '#ffd98a', t * .13, .42 * vai(u, .5, 1.3) * al, 20); T.raios(X, 330, 520, G.cores[0], -t * .17, .35 * vai(u, .6, 1.4) * al, 12); T.brilho(X, 330, 420, G.cores[0], .6 * vai(u, .4, 1) * al); }
  /* a revoada: passa em dois bandos, sempre por trás */
  if (u > .9) for (let i = 0; i < 14; i++) { const lado = i % 2 ? 1 : -1, q = (u - .9 - (i >> 1) * .16) / 3.6; if (q <= 0) continue; const v = q % 1.35; if (v > 1) continue; const a = v * 2.7, x = X + lado * (120 + Math.sin(a) * 400 + (i >> 1) * 6), y = 960 - v * 1010 + (i >> 1) * 16, tam = (118 - (i >> 1) * 5); voador(g, x, y, tam, t, al * Math.min(1, v * 6, (1 - v) * 5)); }
  const by = passa(455, 335, sobe) + (u > 2 ? Math.sin(t * 1.9) * 12 : 0) - ent3(some) * 500, tam = 470; asas(g, X, by + 30, 640, asa, t, { al });
  boneco(g, X, by, tam, { cor: sai3(vai(u, 0, .55)), pose: meio(vai(u, .35, .9)), t, al, ang: u < 0 ? -.05 + .02 * Math.sin(t * 1.3) : Math.sin(t * 1.7) * .03, de: [.52, .1], br: .35 * Math.exp(-Math.max(0, u - .6) * 3) * (u > .6) });
  if (u > 1.2 && s.k % 4 === 0) T.por({ x: X + R(-330, 330), y: by + 40, vx: R(-30, 30), vy: R(60, 160), cor: ['#ffffff', '#ffd98a'][s.k % 2], luz: 1, r: R(5, 13), v: R(.8, 1.6), som: .2, bal: 40 });
  contador(g, G, t, .8, B, 735, 140); cair(T, s, G, t, B + .7, 735, { metal: 'ouro', al, some, larg: 900 }); assinatura(g, s, G, t, B + 1.8, 868, al);
  /* a medalha chega como cometa, dá a volta e para ao lado dele */
  const v = sai3(vai(t, .5, 2)), a = (1 - v) * 5.2, r = (1 - v) * 760, mx = passa(X + 250, 800, sobe) + Math.cos(a) * r, my = passa(480, 420, sobe) - Math.sin(a) * r * .7 + Math.sin(t * 2) * 7; if (t > .5) { if (v < .97) for (let i = 0; i < 3; i++) T.por({ x: mx + R(-20, 20), y: my + R(-20, 20), vx: R(-40, 40), vy: R(-40, 40), cor: ['#ffcf4a', '#ff7ab8', '#ffffff'][i], luz: 1, r: R(14, 34), encolhe: 1, v: R(.4, .9) }); porCima(T, mx, my, 245 * quica(t, B) * (1 - ent3(some) * .3), giro(t, 1, B, 3), { al, certo: u > 0 }); }
  certo(T, s, G, B, 790, 480, 3); G.uma('asas', B + .6, () => { T.anel(X, 380, 620, '#ffffff', 30, 1); T.anel(X, 380, 480, '#ffd98a', 22, 1, .12); T.estouro(X, 380, 80 * s.q, ['#ffffff', '#ffd98a', G.cores[1]], 1200); toca(s, 'msasas'); });
  sons(s, G, [[.02, 'gxceu', B], [.5, 'mscai', 1.4], [1, 'msgira', G.tq ||= tiques(1, B, 3)], [1.2, 'mssobe', B - 1.2], [B + .1, 'msfundo', fim - B - .9], [fim - .8, 'gxfim']]); fogos(T, s, G, B + 1.6, .55, 7, ['#ffcf4a', '#ff5aa8', '#8fe6ff', '#7a5cff'], i => toca(s, 'msfogo', i));
  [1.9, 3.4].forEach((d, i) => G.uma('papel' + i, B + d, () => { toca(s, 'mspapel'); T.papeis(80, 900, 50 * s.q, ['#ffcf4a', ...G.cores], 1650, .45); T.papeis(1000, 900, 50 * s.q, ['#ffcf4a', ...G.cores], 1650, .45); }));
} };

/* ---------- 100.000 ---------- */
const COROA = 1.28; /* quando a coroa encosta na cabeça */
const FILAS = [[640, 13, 92], [705, 11, 112], [785, 10, 138], [880, 8, 172], [985, 7, 214]];
const cemmil = { B: 4.2, BOOM: 6.6, dura: 13, quadro(T, s, G) {
  const { g } = T, t = G.t, B = this.B, Z = this.BOOM, fim = G.dura, some = vai(t, fim - 1, fim), al = 1 - ent3(some), u = t - B, f = t - Z, my0 = 330;
  ceu(g, vai(t, 0, .6) * al, f > 0 ? '#4a2c10' : '#1c1450', '#040209', 420, 680); estrelas(g, t, al * vai(t, .2, 1), 130, f > 0 ? 40 : 10);
  if (f > 0) { const q = mola(vai(f, .1, 1.3)); T.raios(X, 330, 760 * q, '#ffd25a', t * .12, .5 * al, 24); T.raios(X, 330, 600 * q, '#ff8a3a', -t * .16, .34 * al, 14); T.brilho(X, 330, 520, '#ffb52e', .7 * al * q); }
  else T.brilho(X, my0, 330 + 60 * Math.sin(t * 2), u > 0 ? '#3dff9e' : '#7a5cff', .45 * vai(t, .6, 1.4));
  /* a multidão: cinza até o "✓", depois a cor corre do meio para as pontas e todos pulam */
  const recua = sai3(vai(f, 0, 1.2)); FILAS.forEach(([y0, n, tam], j) => { const y = y0 + recua * (j < 3 ? 420 : j < 4 ? 135 : 85), op = al * passa(.45, 1, j / 4) * (j < 3 ? 1 - recua : 1); if (op < .02) return; for (let i = 0; i < n; i++) { const x = X + (i - (n - 1) / 2) * (1130 / n) + (j % 2 ? 20 : -14), dist = Math.hypot(x - X, (y0 - my0) * .8) / 900, e = sai3(vai(t, .1 + j * .12 + acaso(i + j * 9) * .5, .8 + j * .12 + acaso(i + j * 9) * .5)), v = u - dist * 1.3, ola = v > .3 ? Math.max(0, Math.sin((v - .3) * 6.2 + (f > 0 ? i * -.7 : 0))) * tam * .2 : 0, cor = vai(v, 0, .35), im = cor < .5 ? mini('bonC', 0, 160) : mini('bon', v < .4 ? 9 : 19, 160); g.globalAlpha = op * lim(e * 1.4); const k = tam * (1 + .16 * Math.sin(cor * Math.PI)); g.drawImage(im, x - k / 2, y - k / 2 - ola + (1 - e) * 120, k, k); } }); g.globalAlpha = 1;
  /* cada pessoa solta uma luz; as luzes giram em volta da medalha e entram nela */
  if (u > .7 && f < .1) soma(g, () => { for (let i = 0; i < 520; i++) { const de = .7 + acaso(i) * .8, q = vai(u, de, 2.4); if (!q) continue; const p = meio(q), a = acaso(i + 4) * TAU + p * (7 + acaso(i + 6) * 3), r = passa(360 + acaso(i + 8) * 260, 6, ent3(p)), x0 = acaso(i + 2) * 1080, y0 = 650 + acaso(i + 3) * 360, w = sai3(lim(p * 2.2)); ponto(g, passa(x0, X + Math.cos(a) * r, w), passa(y0, my0 + Math.sin(a) * r * .62, w), 5 + acaso(i + 5) * 9, ['#8fe6ff', '#ffd25a', '#ff8cc6', '#ffffff'][i % 4], lim(q * 6) * .85); } });
  if (u > 1.2 && f < 0) { const q = vai(u, 1.2, 2.4); soma(g, () => ponto(g, X, my0, 120 + q * 280, '#fff3cf', q * .8)); T.treme = Math.max(T.treme, q * q * 12 * s.tremor); }
  G.uma('boom', Z, () => { T.cx = X; T.cy = my0; T.corClarao = '#fff1c4'; T.clarao = 1.3 * s.clarao; T.treme = 58 * s.tremor; for (let i = 0; i < 8; i++) T.anel(X, my0, 380 + i * 110, ['#fff3c4', '#ffcf4a', '#ff5aa8', '#8fe6ff'][i % 4], 44 - i * 3, 1.4, i * .1); T.estouro(X, my0, 180 * s.q, ['#ffffff', '#ffcf4a', '#ff8a3a'], 1800); T.moedas(X, 700, 50 * s.q, 1700); toca(s, 'msgolpe', 4); });
  if (f > 0) { /* o boneco de ouro, com asas do tamanho da tela e coroa */
    const vem = mola(vai(f, .05, 1)), by = 330 + Math.sin(t * 1.6) * 12 - ent3(some) * 700; asas(g, X, by + 60, 900, mola(vai(f, .25, 1.5)), t, { ouro: true, al, ritmo: 2 });
    boneco(g, X, by, 470 * vem, { ouro: true, humor: 2, t, al, ang: Math.sin(t * 1.5) * .03, br: .7 * Math.exp(-f * 2) }); const c = mola(vai(f, 1.2, 2.1)); if (c > 0) { g.save(); g.globalAlpha = al; g.translate(X, passa(-160, by - 238, c)); g.rotate(Math.sin(t * 1.5) * .03); g.drawImage(G.coroa ||= coroa(), -92, -52, 184, 104); g.restore(); }
    const S = vai(f, 1.7, 2.2); if (S < 1) escrever(g, G, 'ouro', 705, vai(f, .2, 1.8), { al: al * (1 - S), de: (i, q) => { const a = acaso(i + 7) * TAU + (1 - q) * 3, r = 200 + acaso(i + 11) * 500; return [X + Math.cos(a) * r, 420 + Math.sin(a) * r * .7]; } });
    if (S) { T.brilho(X, 705, 480, '#ffb52e', .35 * al * S); cair(T, s, G, t, Z + 1.7, 705, { metal: 'ouro', larg: 960, al: al * S, some, pronto: true }); }
    G.uma('ouro', Z + 2, () => { T.cx = X; T.cy = 705; T.treme = 28 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, 705, 480 + i * 90, i % 2 ? '#ffffff' : '#ffcf4a', 24, 1, i * .1, .35); toca(s, 'msgolpe', 2); }); assinatura(g, s, G, t, Z + 2.2, 838, al);
  }
  contador(g, G, t, 1, B + .9, 640, 150);
  /* a medalha: enorme no centro, vira "✓", suga as luzes; na festa fica ao lado dele */
  const nasce = mola(vai(t, .5, 1.3)), some1 = ent3(vai(t, Z - .35, Z)); if (f < 0) porCima(T, X, my0 + Math.sin(t * 1.8) * 8, 400 * nasce * quica(t, B) * (1 - some1 * .9), giro(t, 1.4, B, 3) + (u > 0 ? Math.sin(u * (5 + u * 3)) * .035 * vai(u, .5, 2) : 0), { al, certo: u > 0, luz: ent3(vai(u, 1.4, 2.4)) * .7 }); else porCima(T, 800, 470 + Math.sin(t * 2) * 7 - ent3(some) * 700, 210 * mola(vai(f, 1, 1.8)), .5 + (1 - sai3(vai(f, 1, 2))), { al, certo: true });
  certo(T, s, G, B, X, my0, 4); sons(s, G, [[.02, 'gxceu', B], [.57, 'mspouso'], [1.4, 'msgira', G.tq ||= tiques(1.4, B, 3)], [1.4, 'mssobe', B - 1.4], [B + .7, 'mssobe', Z - B - .7], [Z + .1, 'msfundo', fim - Z - 1.1], [Z + .3, 'msasas'], [Z + COROA, 'mscoroa'], [fim - 1, 'gxfim']]);
  fogos(T, s, G, Z + 2.4, .5, 8, ['#ffcf4a', '#ff5aa8', '#8fe6ff', '#6dffb4', '#a98bff'], i => toca(s, 'msfogo', i)); [2.1, 4].forEach((d, i) => G.uma('papel' + i, Z + d, () => { toca(s, 'mspapel'); T.papeis(80, 940, 60 * s.q, ['#ffcf4a', '#ff5aa8', '#ffffff'], 1700, .45); T.papeis(1000, 940, 60 * s.q, ['#ffcf4a', '#8fe6ff', '#ffffff'], 1700, .45); }));
  if (f > 2 && !some && s.k % 6 === 0) T.chuva(1);
} };
export const SEGUIR = { 100: cem, 1000: mil, 10000: dezmil, 100000: cemmil }, CORES_SEGUIR = m => m === 100000 ? OURO : ROXO;
