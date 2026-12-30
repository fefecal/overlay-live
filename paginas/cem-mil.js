/* Combo de 100.000: o degrau acima do de 10.000. Revê a subida (100, 1.000, 10.000), junta tudo numa galáxia, explode e escreve 100.000 com estrelas. */
import { R, lim, vai, sai3, ent3, mola, passa, hexa, luz } from './emocao.js';
import * as Som from './som-cena.js';
import { letra, escrito, subidaAte } from './marcos.js';
import { OURO } from './marcos-mais.js';
import { tela, ceu } from './cenas-reais.js';
const TAU = Math.PI * 2, X = 540, Y = 430, BOOM = 7.5, APICE = BOOM + 6.6, DURA = 21;
/* o contador sai do último degrau e dispara até o número do combo */
export const conta = (G, u) => { const v = G.de + (G.alvo - G.de) * u ** 3, p = G.alvo >= 10000 ? 10 : 1; return u >= 1 ? G.alvo : Math.min(G.alvo, Math.round(v / p) * p); };
export const fr = x => x - Math.floor(x), acaso = i => fr(Math.sin(i * 127.1 + 3.7) * 43758.5453);
export const soma = (g, f) => { g.save(); g.globalCompositeOperation = 'lighter'; f(); g.restore(); };
export const ponto = (g, x, y, r, cor, al = 1) => { if (al < .01 || r < .5) return; g.globalAlpha = lim(al); g.drawImage(luz(cor), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
/* a galáxia é pintada uma vez; depois só gira e achata */
const galaxia = cores => tela(900, 900, g => {
  g.translate(450, 450); g.globalCompositeOperation = 'lighter';
  const m = g.createRadialGradient(0, 0, 0, 0, 0, 430); m.addColorStop(0, '#fff4d0cc'); m.addColorStop(.14, hexa(cores[0], .42)); m.addColorStop(.55, '#3a2a8a44'); m.addColorStop(1, '#00000000'); g.fillStyle = m; g.fillRect(-450, -450, 900, 900);
  for (let i = 0; i < 2600; i++) { const braco = i % 4, u = Math.pow(acaso(i), .7), a = braco * TAU / 4 + u * 4.6 + (acaso(i + 9) - .5) * (.9 - u * .5), r = 18 + u * 420 + (acaso(i + 5) - .5) * 44, t = 2 + acaso(i + 2) ** 6 * 17, cor = u < .25 ? '#fff0c0' : i % 7 ? (i % 2 ? cores[0] : '#9db8ff') : '#ffffff'; g.globalAlpha = .35 + acaso(i + 3) * .65; g.drawImage(luz(cor), Math.cos(a) * r - t, Math.sin(a) * r - t, t * 2, t * 2); }
});
/* os pontos onde as estrelas pousam: amostra das letras prontas */
export function alvos(ims, k, y) { const W = ims.reduce((q, c) => q + c._w, 0) * k, l = []; let x = X - W / 2; for (const c of ims) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, cx = x + c._w * k / 2; for (let j = 0; j < c.height; j += 11) for (let i = 0; i < c.width; i += 11) if (d[(j * c.width + i) * 4 + 3] > 200) l.push([cx + (i - c.width / 2 + (acaso(l.length) - .5) * 10) * k, y + (j - c.height / 2 + (acaso(l.length + 51) - .5) * 10) * k]); x += c._w * k; } return l; }
export const coroa = () => tela(460, 260, g => {
  const d = g.createLinearGradient(0, 20, 0, 240); d.addColorStop(0, '#fff8d0'); d.addColorStop(.45, '#f7c340'); d.addColorStop(.6, '#fff0a8'); d.addColorStop(1, '#a96e0c');
  g.shadowColor = '#000a'; g.shadowBlur = 16; g.shadowOffsetY = 8; g.fillStyle = d; g.strokeStyle = '#5a3604'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(52, 214); g.lineTo(22, 70); g.quadraticCurveTo(80, 138, 128, 132); g.quadraticCurveTo(150, 100, 140, 40); g.quadraticCurveTo(188, 112, 230, 24); g.quadraticCurveTo(272, 112, 320, 40); g.quadraticCurveTo(310, 100, 332, 132); g.quadraticCurveTo(380, 138, 438, 70); g.lineTo(408, 214); g.quadraticCurveTo(230, 248, 52, 214); g.fill(); g.shadowColor = 'transparent'; g.stroke();
  for (const [x, y] of [[22, 66], [140, 36], [230, 20], [320, 36], [438, 66]]) { g.beginPath(); g.arc(x, y, 15, 0, TAU); g.fill(); g.stroke(); }
  for (const [x, cor, r] of [[120, '#6cd0ff', 15], [230, '#ff3d6e', 24], [340, '#6cffb0', 15]]) { const j = g.createRadialGradient(x - 6, 178, 2, x, 184, r); j.addColorStop(0, '#fff'); j.addColorStop(.4, cor); j.addColorStop(1, '#30102a'); g.fillStyle = j; g.beginPath(); g.ellipse(x, 184, r, r * 1.15, 0, 0, TAU); g.fill(); g.stroke(); }
  g.strokeStyle = '#fff6c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(58, 204); g.quadraticCurveTo(230, 236, 402, 204); g.stroke();
});
/* cometa que dá voltas no número: cabeça de luz e cauda longa de poeira, metade do caminho por trás e metade pela frente */
function cometa(g, cores, u, fase, frente, al, entra, sai) {
  const N = 70, lugar = v => { const a = v + fase, z = Math.sin(a), R0 = (430 + 46 * Math.sin(v * 1.7 + fase)) * passa(2.6, 1, entra) + sai * 700; return [X + Math.cos(a) * R0, 600 + z * 190 + Math.sin(a * 2 + fase) * 36 - sai * 500, z]; };
  for (let i = N - 1; i >= 0; i--) { const [x, y, z] = lugar(u - i * .024); if ((z > 0) !== frente) continue; const q = 1 - i / N, k = (1 + z * .22) * (frente ? 1 : .8), op = al * (frente ? 1 : .6);
    ponto(g, x + (acaso(i) - .5) * 26 * (1 - q), y + (acaso(i + 31) - .5) * 26 * (1 - q), (5 + 26 * q * q) * k, i > 14 ? cores[1] : cores[0], op * q * .85);
    if (i % 4 === 1) ponto(g, x + (acaso(i + 7) - .5) * 80 * (1 - q), y + (acaso(i + 13) - .5) * 80 * (1 - q), 4 + 5 * acaso(i + 2), '#ffffff', op * q); }
  const [x, y, z] = lugar(u); if ((z > 0) !== frente) return; const k = (1 + z * .22) * (frente ? 1 : .8), op = al * (frente ? 1 : .6);
  ponto(g, x, y, 74 * k, cores[0], op * .9); ponto(g, x, y, 34 * k, '#ffffff', op);
  g.globalAlpha = op * .8; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5 * k; for (const [dx, dy] of [[58, 0], [0, 40]]) { g.beginPath(); g.moveTo(x - dx * k, y - dy * k); g.lineTo(x + dx * k, y + dy * k); g.stroke(); } g.globalAlpha = 1;
}
/* planeta com anel, pintado uma vez */
const planeta = (claro, meio, escuro, anel) => tela(220, 220, g => { g.translate(110, 110); g.rotate(-.35);
  const arco = (a0, a1) => { for (const [r, w, al] of [[100, 9, .9], [86, 5, .55], [76, 3, .4]]) { g.globalAlpha = al; g.strokeStyle = anel; g.lineWidth = w; g.beginPath(); g.ellipse(0, 0, r, r * .27, 0, a0, a1); g.stroke(); } g.globalAlpha = 1; };
  arco(Math.PI, TAU); const d = g.createRadialGradient(-22, -26, 4, 0, 0, 58); d.addColorStop(0, claro); d.addColorStop(.55, meio); d.addColorStop(1, escuro); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill(); g.save(); g.clip(); g.fillStyle = '#ffffff22'; for (const y of [-24, 2, 26]) { g.beginPath(); g.ellipse(0, y, 70, 6, .06, 0, TAU); g.fill(); } g.restore(); arco(0, Math.PI); });
/* o contorno do presente, para desenhar a constelação gigante */
export function contorno(im) { const N = 90, c = tela(N, N, g => g.drawImage(im, 0, 0, N, N)), d = c.getContext('2d').getImageData(0, 0, N, N).data, a = (i, j) => i >= 0 && j >= 0 && i < N && j < N ? d[(j * N + i) * 4 + 3] : 0, borda = []; for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) if (a(i, j) > 140 && (a(i - 1, j) <= 140 || a(i + 1, j) <= 140 || a(i, j - 1) <= 140 || a(i, j + 1) <= 140)) borda.push([i / N - .5, j / N - .5]);
  const l = []; for (const p of borda) if (l.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) > .048)) l.push(p); return l; }
/* o mundo que sobe por baixo, com as luzes das cidades */
const mundo = () => tela(1500, 520, g => { const cx = 750, cy = 900, r = 860; const atm = g.createRadialGradient(cx, cy, r - 10, cx, cy, r + 70); atm.addColorStop(0, '#7fd4ffcc'); atm.addColorStop(.4, '#3a7aff55'); atm.addColorStop(1, '#00000000'); g.fillStyle = atm; g.beginPath(); g.arc(cx, cy, r + 70, 0, TAU); g.fill(); const d = g.createLinearGradient(0, 40, 0, 520); d.addColorStop(0, '#16325c'); d.addColorStop(.5, '#0a1530'); d.addColorStop(1, '#04060f'); g.fillStyle = d; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); g.save(); g.clip(); g.globalCompositeOperation = 'lighter';
  for (let n = 0; n < 34; n++) { const px = acaso(n + 300) * 1500, py = 70 + acaso(n + 350) ** 1.4 * 420; for (let i = 0; i < 46; i++) { const x = px + (acaso(n * 50 + i) - .5) * 120 * acaso(n), y = py + (acaso(n * 50 + i + 9) - .5) * 34, t = 1.5 + acaso(i + n) ** 4 * 8; g.globalAlpha = .4 + acaso(i) * .6; g.drawImage(luz(i % 9 ? '#ffc24a' : '#ffffff'), x - t, y - t, t * 2, t * 2); } } g.restore(); g.strokeStyle = '#bfe8ff'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); });

/* a letra é a escolhida no alerta; cada quadro a põe de volta, porque as prévias de temas diferentes dividem este módulo */
const PADRAO = '"Barlow Condensed",sans-serif'; let F = PADRAO;
export const cemmil = {
  nome: 'Nascimento de uma galáxia', frase: 'A subida inteira passa, vira galáxia e escreve o número com estrelas', dura: DURA, tensao: BOOM, semCartao: true, trilha: true,
  prepara(s) {
    F = s.fonte || PADRAO; const faz = (t, cores, borda) => [...t].map(x => letra(x, 330, F, cores, borda));
    const alvo = s.alvo || 100000, d = subidaAte(alvo), n = i => escrito(d[i]); const passos = [faz(n(0), [[0, '#fff'], [.45, '#ffd0dc'], [.5, '#fff'], [.56, s.C[0]], [1, '#6a0a24']], '#2a0812'), faz(n(1), [[0, '#fff'], [.45, '#cfe2ff'], [.5, '#fff'], [.56, '#6aa0ff'], [1, '#152a6a']], '#0a1230'), faz(n(2), [[0, '#fff'], [.45, '#e6d0ff'], [.5, '#fff'], [.56, '#a96cff'], [1, '#2e0a5a']], '#14062a')];
    const fim = faz(escrito(alvo), OURO, '#4a2604'), k = Math.min(1.25, 930 / fim.reduce((q, c) => q + c._w, 0));
    s.cm = { alvo, de: d[2], passos, fim, k, gal: galaxia(s.C), pts: alvos(fim, k, 590), coroa: coroa(), mundo: mundo(), cons: contorno(s.im),
      luas: [planeta('#ffe9c0', '#d98a3a', '#4a1e06', '#ffd98a'), planeta('#d8f0ff', '#3a7ad0', '#08184a', '#bfe0ff')] };
  },
  quadro(T, s, t, dt) {
    F = s.fonte || PADRAO;
    const { g } = T, G = s.cm, C = s.C, sai = vai(t, DURA - 1.3, DURA), al = 1 - ent3(vai(sai, .55, 1)), some = ent3(vai(sai, 0, .7)), f = t - BOOM;
    ceu(g, vai(t, 0, .5) * al, '#140c30', '#04030a', 470, 680);
    soma(g, () => { /* estrelas que viram riscos na viagem */
      const corre = ent3(vai(t, 1.5, 2.4)) * (1 - sai3(vai(t, 4.4, 5.4))); s.viagem = (s.viagem || 0) + dt * (.04 + corre * .9);
      g.lineCap = 'round'; for (let i = 0; i < 150; i++) { const a = acaso(i) * TAU, u = fr(acaso(i + 1) + s.viagem * (.5 + acaso(i + 2))), r = 20 + u * u * 520, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r; if (corre > .05) { g.globalAlpha = u * al; g.strokeStyle = i % 5 ? '#cfe0ff' : '#ffe9b0'; g.lineWidth = 1 + u * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a) * r * .3 * corre, y - Math.sin(a) * r * .3 * corre); g.stroke(); } else ponto(g, x, y, 2 + u * 5, '#ffffff', (.3 + u * .6) * al * vai(t, 0, .6)); }
    });
    /* a constelação do presente, do tamanho da tela */
    const cons = sai3(vai(t, APICE - .6, APICE + 1.2)) * al * (1 - some); if (cons > 0) soma(g, () => { const P = G.cons, n = P.length, esc = 940 * (1 + .04 * Math.sin(t * 1.2)), pos = i => [X + P[i][0] * esc, 470 + P[i][1] * esc]; g.strokeStyle = '#bcd4ff'; g.lineWidth = 2; g.globalAlpha = .38 * cons; g.beginPath(); for (let i = 0; i < n * sai3(vai(t, APICE - .4, APICE + 1.4)); i++) { const [x, y] = pos(i); let m = -1, md = 1e9; for (let j = 0; j < i; j++) { const q = (P[i][0] - P[j][0]) ** 2 + (P[i][1] - P[j][1]) ** 2; if (q < md) { md = q; m = j; } } if (m >= 0 && md < .02) { const [x2, y2] = pos(m); g.moveTo(x2, y2); g.lineTo(x, y); } } g.stroke(); for (let i = 0; i < n; i++) { const [x, y] = pos(i); ponto(g, x, y, 9 + 9 * Math.max(0, Math.sin(t * 2.4 + i * 1.7)) ** 4, i % 6 ? '#cfe0ff' : '#ffe9a8', cons * .95); } });
    /* o mundo sobe por baixo e solta colunas de luz */
    const terra = sai3(vai(f, .4, 2.4)); if (terra > 0) { g.save(); g.globalAlpha = terra * al; g.drawImage(G.mundo, -210, passa(1200, 800, terra) + some * 300); g.restore(); soma(g, () => { for (let i = 0; i < 9; i++) { const q = vai(f, 1.6 + i * .28, 2.3 + i * .28) * al * (1 - some); if (!q) continue; const x = 70 + i * 117 + acaso(i + 60) * 30, base = 850 + Math.abs(i - 4) ** 2 * 6, h = (420 + acaso(i + 70) * 300) * sai3(q), larg = 34 + 12 * Math.sin(t * 3 + i); g.globalAlpha = .5 * q * (.75 + .25 * Math.sin(t * 2 + i * 2)); g.drawImage(luz(['#ffcf4a', '#9db8ff', C[0]][i % 3]), x - larg, base - h, larg * 2, h * 1.5); ponto(g, x, base, 46, '#ffffff', q); } }); }
    /* meteoros cruzando o céu */
    if (t > 4.6 && !sai) soma(g, () => { g.lineCap = 'round'; for (let i = 0; i < 14; i++) { const u = fr(t * (.34 + acaso(i + 80) * .3) + acaso(i + 90)), x = acaso(i + 100) * 1300 - 100 + u * 460, y = -120 + u * 760 * (.6 + acaso(i + 110) * .5), op = Math.sin(u * Math.PI) * al * (f > 0 ? 1 : .6); g.globalAlpha = op * .8; g.strokeStyle = i % 3 ? '#cfe4ff' : '#ffd98a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 90, y - 130); g.stroke(); ponto(g, x, y, 16, '#ffffff', op); } });
    /* 1. o presente bate como um coração */
    if (t < 1.9) { const bate = Math.max(0, ...[.3, .52, 1, 1.22, 1.6].map(q => t >= q ? Math.exp(-(t - q) * 10) : 0)); soma(g, () => { ponto(g, X, Y, 130 + bate * 260, C[0], .4 + bate * .5); ponto(g, X, Y, 60 + bate * 90, '#ffffff', .5 * bate); }); T.figura(s.im, X, Y, (130 + bate * 90) * (1 - ent3(vai(t, 1.65, 1.9))), { branco: bate * .5 }); }
    [.3, 1, 1.6].forEach((q, i) => s.uma('pulso' + i, q, () => { T.anel(X, Y, 300 + i * 130, C[0], 8, 1, 0); T.treme = (6 + i * 5) * s.tremor; s.mudo || Som.efeito('gxpulso', i); }));
    s.uma('ceu', .02, () => s.mudo || Som.efeito('gxceu', BOOM));
    s.uma('conta', 4.7, () => s.mudo || Som.efeito('msconta', [BOOM - .25 - 4.7, 15, 2]));
    s.uma('sobe', 4.3, () => s.mudo || Som.efeito('gxsobe', BOOM - 4.3));
    s.uma('cometas', BOOM + 1.7, () => s.mudo || Som.efeito('gxcometa'));
    s.uma('cometas2', APICE + 1.6, () => s.mudo || Som.efeito('gxcometa'));
    s.uma('fica', DURA - 1.5, () => s.mudo || Som.efeito('gxfim'));
    /* 2. a subida: cada marco vem do fundo, passa por você e some */
    G.passos.forEach((ims, i) => { const a = 1.75 + i * .95, u = vai(t, a, a + 1.25); if (!u || u >= 1) return; const W = ims.reduce((q, c) => q + c._w, 0), k = Math.min(1, 700 / W) * (u < .55 ? passa(.08, 1, sai3(u / .55)) : passa(1, 3.4, ent3((u - .55) / .45))), op = vai(u, 0, .12) * (1 - vai(u, .72, 1)), cor = ['#ff6d92', '#7aa8ff', '#b47aff'][i];
      soma(g, () => ponto(g, X, Y, 380 * k, cor, .5 * op)); let x = X - W * k / 2; g.save(); g.globalAlpha = op; for (const c of ims) { g.drawImage(c, x + c._w * k / 2 - c.width * k / 2, Y - c.height * k / 2, c.width * k, c.height * k); x += c._w * k; } g.restore();
      s.uma('passo' + i, a + .6, () => { T.anel(X, Y, 560, cor, 16, .9); T.estouro(X, Y, 46 * s.q, [cor, '#ffffff'], 900); s.mudo || Som.efeito('gxpasso', i); }); });
    /* 3. a galáxia nasce, gira cada vez mais rápido e se fecha num ponto */
    const nasce = sai3(vai(t, 4.3, 5.6)), fecha = ent3(vai(t, 6.4, BOOM - .15)), abre = sai3(vai(f, 0, 1.2));
    s.gira = (s.gira || 0) + dt * (.35 + fecha * 7 + (f > 0 ? Math.exp(-f * 1.5) * 3 : 0));
    const escala = f < 0 ? nasce * (1 - fecha * .97) : abre * 1.25 * (1 - some), opg = f < 0 ? nasce : .8 * al;
    if (escala > .01) soma(g, () => { g.translate(X, f < 0 ? Y : 500); g.rotate(-.22); g.scale(escala, escala * passa(.46, .85, fecha * (f < 0 ? 1 : 0))); g.rotate(s.gira); g.globalAlpha = opg; g.drawImage(G.gal, -450, -450); });
    if (t > 4.4 && f < 0 && s.k % 2 === 0) { const a = R(TAU), r = R(330, 520); T.por({ x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r * .55, vx: -Math.cos(a) * r / .8 - Math.sin(a) * 260, vy: -Math.sin(a) * r * .55 / .8 + Math.cos(a) * 140, cor: s.k % 4 ? '#ffe9b0' : C[0], risco: .05, r: R(2, 5), v: .75 }); }
    if (t > 5.8 && f < 0) { const q = vai(t, 5.8, BOOM); soma(g, () => { ponto(g, X, Y, 60 + q * 150 + Math.sin(t * 40) * 8 * q, '#fff6d8', q); ponto(g, X, Y, 260 * q, C[0], .6 * q); }); T.treme = Math.max(T.treme, q * q * 10 * s.tremor); }
    /* planetas entram em órbita e são engolidos; o contador dispara até 100.000 */
    if (t > 4.6 && f < 0) { for (let i = 0; i < 6; i++) { const u = vai(t, 4.6 + i * .22, BOOM - .1); if (!u || u >= 1) continue; const a = i * TAU / 6 + u * u * 11, r = 500 * (1 - u * u) + 20, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r * .5, tm = (26 + acaso(i + 130) * 26) * (1 - u * .7) * (1 + Math.sin(a) * .3), cor = ['#ff8a5a', '#7ad0ff', '#c88cff', '#8affb0', '#ffd25a', '#ff6a9a'][i]; soma(g, () => ponto(g, x, y, tm * 2.4, cor, .6)); g.fillStyle = cor; g.beginPath(); g.arc(x, y, tm, 0, TAU); g.fill(); g.fillStyle = '#00000066'; g.beginPath(); g.arc(x + tm * .22, y + tm * .18, tm * .82, 0, TAU); g.fill(); g.strokeStyle = '#ffffffaa'; g.lineWidth = 3; if (i % 2) { g.beginPath(); g.ellipse(x, y, tm * 1.8, tm * .45, -.4, 0, TAU); g.stroke(); } } }
    if (t > 4.7 && f < 0) { const u = vai(t, 4.7, BOOM - .25), v = conta(G, u), op = vai(t, 4.67, 4.78), tm = 96 + 74 * u * u; g.save(); g.globalAlpha = op; g.textAlign = 'center'; g.font = `800 ${tm}px ${F}`; const x = X + Math.sin(t * 60) * 7 * u * u, y = 790; g.lineWidth = 12; g.strokeStyle = '#2a1600'; g.strokeText(v.toLocaleString('pt-BR'), x, y, 960); const d = g.createLinearGradient(0, y - tm, 0, y); d.addColorStop(0, '#fff8d0'); d.addColorStop(.55, '#f7c340'); d.addColorStop(1, '#c2801a'); g.fillStyle = d; g.fillText(v.toLocaleString('pt-BR'), x, y, 960); g.restore(); }
    s.uma('boom', BOOM, () => { T.cx = X; T.cy = Y; T.corClarao = '#fff4cc'; T.clarao = 1.5 * s.clarao; T.treme = 60 * s.tremor; for (let i = 0; i < 8; i++) T.anel(X, Y, 380 + i * 110, ['#fff3c4', '#ffcf4a', C[0], '#9db8ff'][i % 4], 46 - i * 3, 1.5, i * .11); T.estouro(X, Y, 200 * s.q, ['#ffffff', '#ffcf4a', C[0]], 1900); T.moedas(X, 760, 70 * s.q, 1600); s.mudo || Som.efeito('gxboom'); });
    if (f <= 0) return;
    /* 4. aurora no alto */
    soma(g, () => { for (let j = 0; j < 3; j++) for (let i = 0; i < 24; i++) { const x = 90 + i * 39 + Math.sin(t * .8 + i * .5 + j * 2) * 34, h = 150 + 90 * Math.sin(t * 1.3 + i * .7 + j), y = 70 + j * 34 + Math.sin(i * .45 + t + j) * 26; g.globalAlpha = .085 * vai(f, .6, 2) * al; g.drawImage(luz(['#3affc0', '#6aa0ff', '#c06cff'][j]), x - 34, y - h / 2, 68, h); } });
    const vem = mola(vai(f, .7, 1.8));
    T.raios(X, 300, 560, '#ffd25a', t * .14, .34 * vem * al, 22); T.raios(X, 300, 430, C[0], -t * .2, .28 * vem * al, 13);
    /* 5. anéis de presentes em volta do número, por trás e pela frente */
    const orbita = frente => { for (let i = 0; i < 18; i++) { const anel = i % 2, a = i / 18 * TAU * 2 + t * (anel ? -.75 : .9), z = Math.sin(a); if ((z > 0) !== frente) continue; const e = sai3(vai(f, 1.4 + i * .05, 2.4 + i * .05)); if (!e) continue; const rx = (anel ? 440 : 500) * passa(2.2, 1, e) * (1 - some), x = X + Math.cos(a) * rx, y = 600 + z * (anel ? 130 : 96) + Math.cos(a) * (anel ? 52 : -52); T.figura(s.im, x, y, 62 * (1 + z * .34), { al: (frente ? 1 : .6) * al * e * (1 - vai(some, 0, .6)), ang: Math.sin(a * 2 + i) * .3 }); } };
    orbita(false);
    const astros = frente => { if (f < 1.7) return; const e = sai3(vai(f, 1.7, 3.4)), u = (t - BOOM) * 1.5, fora = ent3(vai(t, DURA - 1.6, DURA - .4));
      soma(g, () => { cometa(g, ['#ffd25a', '#ff7a2a'], u, 0, frente, al * vai(f, 1.7, 2.2), e, fora); cometa(g, ['#8ad8ff', '#6a6aff'], u, Math.PI, frente, al * vai(f, 2, 2.5), sai3(vai(f, 2, 3.7)), fora); });
      for (let i = 0; i < 2; i++) { const a = (t - BOOM) * .55 + Math.PI * (i + .5), z = Math.sin(a); if ((z > 0) !== frente) continue; const d = 190 * (1 + z * .25) * passa(.2, 1, e), R0 = 450 * passa(2.4, 1, e) + fora * 700; g.globalAlpha = al * vai(f, 2.2, 2.8) * (frente ? 1 : .75); g.drawImage(G.luas[i], X + Math.cos(a) * R0 - d / 2, 520 + z * 270 - fora * 500 - d / 2, d, d); g.globalAlpha = 1; } };
    astros(false);
    /* 6. as estrelas voam e desenham o número; depois ele vira ouro maciço */
    const solido = vai(f, 1, 1.3);
    if (solido < 1) soma(g, () => { for (let i = 0; i < G.pts.length; i++) { const [px, py] = G.pts[i], q = sai3(vai(f, .05 + acaso(i) * .3, .6 + acaso(i) * .4)), a = acaso(i + 7) * TAU + (1 - q) * 3, r = 160 + acaso(i + 11) * 480; if (!q) continue; ponto(g, passa(X + Math.cos(a) * r, px, q), passa(Y + Math.sin(a) * r * .6, py, q), 6 + acaso(i + 3) * 7 + (1 - q) * 6, i % 5 ? '#ffd25a' : '#ffffff', (1 - solido) * q); } });
    if (solido > 0) { const bat = Math.exp(-(f - 1.3) * 5) * (f > 1.3), W = G.fim.reduce((q, c) => q + c._w, 0) * G.k; let x = X - W / 2; soma(g, () => ponto(g, X, 590, 520 * solido, '#ffb52e', .38 * al));
      G.fim.forEach((c, i) => { const k = G.k * (1 + bat * .12 + Math.max(0, Math.sin((f - 3.4) * 4 - i * .6)) * .035 * (f > 3.4)), cx = x + c._w * G.k / 2, y = 590 - (f > 3.4 ? Math.max(0, Math.sin((f - 3.4) * 4 - i * .6)) * 14 : 0) - some * 900 * ent3(vai(sai, i * .04, 1)); x += c._w * G.k; g.save(); g.globalAlpha = solido * al; g.translate(cx, y); g.scale(k, k); g.drawImage(c, -c.width / 2, -c.height / 2); const br = bat + Math.max(0, 1 - Math.abs(((f - 1.3) % 2.2) * 6 - i - 1) ) * .55 * (f > 3.6); if (br > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(br) * al; g.drawImage(c, -c.width / 2, -c.height / 2); } g.restore(); }); }
    s.uma('coroa', BOOM + 2.08, () => s.mudo || Som.efeito('mscoroa'));
    s.uma('ouro', BOOM + 1.3, () => { T.cx = X; T.cy = 590; T.corClarao = '#ffe28a'; T.clarao = .8 * s.clarao; T.treme = 30 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, 590, 500 + i * 90, i % 2 ? '#ffffff' : '#ffcf4a', 26, 1.1, i * .1, .4); T.papeis(120, 900, 60 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1500, .5); T.papeis(960, 900, 60 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1500, .5); s.mudo || Som.efeito('gxouro'); });
    orbita(true);
    astros(true);
    /* 7. o presente gigante com a coroa */
    soma(g, () => ponto(g, X, 290, 300 * vem, '#fff0c0', .7 * al));
    const gy = 310 + Math.sin(t * 1.8) * 10 - some * 700, vira = vai(t, APICE - .25, APICE + .25), larg = Math.abs(Math.cos(vira * Math.PI));
    if (vira < .5) T.figura(s.im, X, gy, 300 * vem * (1 + s.pulso * .1), { ang: Math.sin(t * 1.4) * .07, al, sx: larg });
    else { const r = 152 * passa(.9, 1, mola(vai(t, APICE, APICE + .8))); g.save(); g.globalAlpha = al; g.translate(X, gy); g.scale(Math.max(.02, larg), 1); /* asas de luz */
      soma(g, () => { for (const l of [-1, 1]) for (let i = 0; i < 9; i++) { const q = sai3(vai(t, APICE + .1 + i * .06, APICE + .7 + i * .06)); if (!q) continue; g.save(); g.scale(l, 1); g.rotate(-.75 + i * .17 + Math.sin(t * 2.2) * .07); const L = (330 - i * 17) * q, d = g.createLinearGradient(r * .7, 0, r + L, 0); d.addColorStop(0, '#fff6c8'); d.addColorStop(.5, '#ffc23a'); d.addColorStop(1, '#ff7a1a00'); g.globalAlpha = .72 * al; g.fillStyle = d; g.beginPath(); g.moveTo(r * .7, -16); g.quadraticCurveTo(r + L * .6, -34, r + L, -6); g.quadraticCurveTo(r + L * .5, 22, r * .7, 14); g.fill(); g.restore(); } });
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = C[0]; g.fill(); g.save(); g.clip(); if (s.foto) { const m = Math.min(s.foto.width, s.foto.height); g.drawImage(s.foto, (s.foto.width - m) / 2, (s.foto.height - m) / 2, m, m, -r, -r, r * 2, r * 2); } else { g.fillStyle = '#fff'; g.font = `800 ${r * 1.25}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((s.a.nome || '?')[0].toUpperCase(), 0, 6); } g.restore();
      g.lineWidth = 16; g.strokeStyle = '#f7c340'; g.beginPath(); g.arc(0, 0, r + 7, 0, TAU); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#fff6c8'; g.beginPath(); g.arc(0, 0, r + 17, 0, TAU); g.stroke(); g.restore();
      T.figura(s.im, X + r * .82, gy + r * .7, 128 * mola(vai(t, APICE + .2, APICE + 1)), { ang: -.18 + Math.sin(t * 2) * .08, al }); }
    s.uma('apice', APICE, () => { T.cx = X; T.cy = 310; T.corClarao = '#fff1c4'; T.clarao = 1.1 * s.clarao; T.treme = 44 * s.tremor; for (let i = 0; i < 6; i++) T.anel(X, 310, 420 + i * 100, ['#fff3c4', '#ffcf4a', C[0], '#8af0ff'][i % 4], 36 - i * 3, 1.4, i * .12); T.estouro(X, 310, 150 * s.q, ['#ffffff', '#ffcf4a', C[0]], 1500); T.moedas(X, 700, 60 * s.q, 1700); T.papeis(120, 940, 70 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1700, .5); T.papeis(960, 940, 70 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1700, .5); s.mudo || Som.efeito('gxapice'); });
    const desce = mola(vai(f, 2.0, 2.9)) * (1 - .0); if (desce > 0) { const w = 250, h = w * 260 / 460; g.save(); g.globalAlpha = al; g.translate(X, passa(-200, gy - 172, desce)); g.rotate(Math.sin(t * 1.4) * .05); g.drawImage(G.coroa, -w / 2, -h / 2, w, h); g.restore(); soma(g, () => { for (let i = 0; i < 7; i++) { const b = Math.max(0, Math.sin(t * 2.3 + i * 1.9)) ** 8; ponto(g, X - 120 + i * 40, gy - 190 + acaso(i) * 50, 30 * b, '#ffffff', b * al * desce); } }); }
    /* 8. fogos: no máximo dois por segundo, sem piscar a tela */
    for (let i = 0; i < 19; i++) s.uma('fogo' + i, BOOM + 3.3 + i * .48, () => { const x = 150 + acaso(i + 20) * 780, y = 90 + acaso(i + 40) * 300, c = ['#ffcf4a', C[0], '#7aa8ff', '#6cffb0', '#c06cff'][i % 5]; T.estouro(x, y, 54 * s.q, [c, '#ffffff'], 640); T.anel(x, y, 170, c, 8, .8); s.mudo || Som.efeito('gxfogo', i); });
    if (!sai && f > 1 && s.k % 5 === 0) T.chuva(1, s.k % 2 ? s.im : undefined);
    if (sai > 0) s.uma('volta', 0, () => T.suga(X, Y, 90 * s.q, ['#ffcf4a', '#ffffff', C[0]], 620, 1));
    if (sai > .8) s.uma('adeus', 0, () => { T.estouro(X, Y, 50 * s.q, ['#ffffff', '#ffcf4a'], 520); T.anel(X, Y, 320, '#fff3c4', 14, .5); });
  },
};
