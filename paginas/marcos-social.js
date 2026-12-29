/* Os marcos de seguidores e de curtidas. Não são combo: cada um tem a sua animação e o seu ícone, desenhados aqui.
   Seguidores: a turma chega de todos os lados, o medalhão se forma e o "+" vira "✓". Curtidas: um coração de vidro enche até a boca, bate e solta corações.
   O marco (100, 1.000, 10.000, 100.000) manda no tamanho da festa. Nada pisca mais de três vezes por segundo. */
import { hexa, lim, vai, passa, sai3, ent3, mola, R } from './emocao.js';
import { letra } from './marcos.js';
import * as Som from './som-cena.js';

export const MARCOS = [100, 1000, 10000, 100000], DURA_SOCIAL = { 100: 5, 1000: 6.5, 10000: 9, 100000: 13 };
/* o alerta é um marco de seguidores ou de curtidas? devolve o número, ou 0 */
export const marcoSocial = a => a?.escopo && (a.tipo === 'seguir' || a.tipo === 'curtidas') && MARCOS.includes(a.quantidade) ? a.quantidade : 0;

const X = 540, Y = 350, TAU = 6.2832;
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
const degrade = (g, y0, y1, cores) => { const d = g.createLinearGradient(0, y0, 0, y1); cores.forEach((c, i) => d.addColorStop(i / (cores.length - 1), c)); return d; };
const coracao = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r * .86); g.bezierCurveTo(x - r * .42, y + r * .56, x - r * 1.08, y + r * .08, x - r * 1.04, y - r * .36); g.bezierCurveTo(x - r, y - r * .9, x - r * .28, y - r * 1.02, x, y - r * .48); g.bezierCurveTo(x + r * .28, y - r * 1.02, x + r, y - r * .9, x + r * 1.04, y - r * .36); g.bezierCurveTo(x + r * 1.08, y + r * .08, x + r * .42, y + r * .56, x, y + r * .86); g.closePath(); };
const busto = (g, x, y, r) => { g.beginPath(); g.arc(x, y - r * .3, r * .3, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x - r * .56, y + r * .54); g.bezierCurveTo(x - r * .56, y + r * .16, x - r * .3, y + r * .07, x, y + r * .07); g.bezierCurveTo(x + r * .3, y + r * .07, x + r * .56, y + r * .16, x + r * .56, y + r * .54); g.quadraticCurveTo(x, y + r * .66, x - r * .56, y + r * .54); g.fill(); };
const brilhoVidro = (g, x, y, rx, ry, al) => { g.save(); g.translate(x, y); g.rotate(-.55); g.fillStyle = degrade(g, -ry, ry, [`rgba(255,255,255,${al})`, 'rgba(255,255,255,0)']); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); g.restore(); };

/* ícones: o mesmo desenho serve à cena, à chuva e à tela de configuração */
const icones = new Map(), guardado = (k, f) => { if (!icones.has(k)) icones.set(k, f()); return icones.get(k); };
export const iconeCurtir = (ouro = false) => guardado('c' + ouro, () => tela(256, 256, g => {
  g.shadowColor = ouro ? '#ffb52ecc' : '#ff2d6fcc'; g.shadowBlur = 22; coracao(g, 128, 128, 100); g.fillStyle = degrade(g, 34, 214, ouro ? ['#fff0b0', '#ffc23d', '#d97a0a'] : ['#ff8fb4', '#ff2d6f', '#b80c52']); g.fill(); g.shadowBlur = 0;
  g.save(); g.clip(); g.fillStyle = degrade(g, 120, 214, ['rgba(70,0,40,0)', 'rgba(70,0,40,.42)']); g.fillRect(0, 0, 256, 256); g.restore(); brilhoVidro(g, 82, 84, 30, 18, .92); g.fillStyle = '#ffffffd0'; g.beginPath(); g.arc(186, 88, 7, 0, TAU); g.fill();
}));
export const iconeSeguir = (ouro = false, feito = false) => guardado('s' + ouro + feito, () => tela(256, 256, g => {
  g.shadowColor = ouro ? '#ffb52ecc' : '#7c5cffcc'; g.shadowBlur = 22; g.fillStyle = degrade(g, 24, 232, ouro ? ['#fff0b0', '#ffc23d', '#c96f06'] : ['#4fe3ff', '#6d6bff', '#8a2be2']); g.beginPath(); g.arc(124, 126, 102, 0, TAU); g.fill(); g.shadowBlur = 0;
  brilhoVidro(g, 86, 70, 56, 30, .55); g.strokeStyle = '#ffffff70'; g.lineWidth = 3; g.beginPath(); g.arc(124, 126, 92, 0, TAU); g.stroke(); g.fillStyle = degrade(g, 60, 190, ['#ffffff', '#e8e9ff']); busto(g, 114, 122, 104);
  g.fillStyle = '#12101f'; g.beginPath(); g.arc(196, 190, 48, 0, TAU); g.fill(); g.fillStyle = degrade(g, 150, 230, feito ? ['#6dffb4', '#0fbf6c'] : ['#ff6b95', '#ee1d5c']); g.beginPath(); g.arc(196, 190, 39, 0, TAU); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (feito) { g.moveTo(178, 191); g.lineTo(191, 204); g.lineTo(215, 178); } else { g.moveTo(196, 171); g.lineTo(196, 209); g.moveTo(177, 190); g.lineTo(215, 190); } g.stroke();
}));
const pessoinha = (i, ouro) => guardado('p' + i + ouro, () => tela(96, 96, g => { const c = ouro ? [['#ffe28a', '#e38f0c'], ['#fff3c4', '#d9a21c']][i % 2] : [['#4fe3ff', '#2f6bff'], ['#a98bff', '#6a25d9'], ['#ff86c8', '#d61f7e']][i % 3]; g.fillStyle = degrade(g, 8, 88, c); g.beginPath(); g.arc(48, 48, 40, 0, TAU); g.fill(); g.fillStyle = '#fff'; busto(g, 48, 48, 44); }));
export const icone = (tipo, ouro) => tipo === 'curtidas' ? iconeCurtir(ouro) : iconeSeguir(ouro, true);

let sombra; const escurece = (g, al) => { if (al < .01) return; sombra ||= tela(256, 256, q => { const d = q.createRadialGradient(128, 128, 0, 128, 128, 128); d.addColorStop(0, '#0a0714f0'); d.addColorStop(.5, '#0a0714d8'); d.addColorStop(.78, '#0a071470'); d.addColorStop(1, '#0a071400'); q.fillStyle = d; q.fillRect(0, 0, 256, 256); }); g.globalAlpha = lim(al); g.drawImage(sombra, 0, -20, 1080, 1100); g.globalAlpha = 1; };
const num = n => n.toLocaleString('pt-BR');
/* o número subindo e os dizeres de baixo, iguais nas duas cenas */
const rodape = (T, G, t, em, al) => {
  const { g } = T, p = vai(t, .5, em), v = Math.round(G.m * sai3(p)), chega = t > em ? 1 + .16 * Math.exp(-(t - em) * 6) * Math.cos((t - em) * 16) : 1; if (t < .5) return; g.save(); g.globalAlpha = al * vai(t, .5, .9); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.save(); g.translate(X, 690); g.scale(chega, chega); if (p < 1) { g.font = `800 150px ${G.fonte}`; g.lineWidth = 18; g.strokeStyle = '#0b0814'; g.strokeText(num(v), 0, 0); g.fillStyle = '#fff'; g.fillText(num(v), 0, 0); } else { G.numero ||= letra(num(G.m), 190, G.fonte, G.ouro || G.tipo === 'seguir' ? [[0, '#ffffff'], [.45, G.cores[1]], [.5, '#ffffff'], [.56, G.cores[1]], [1, G.cores[0]]] : [[0, '#ffffff'], [.45, '#ffc2d8'], [.5, '#ffffff'], [.56, '#ff6b9d'], [1, '#e0115f']], '#1a1028'); /* só aqui, com a letra escolhida já carregada */ const k = Math.min(1, 940 / G.numero.width); g.drawImage(G.numero, -G.numero.width * k / 2, -G.numero.height * k / 2, G.numero.width * k, G.numero.height * k); } g.restore();
  const linha = (txt, y, tam, cor, quando) => { const q = sai3(vai(t, quando, quando + .4)); if (!q) return; g.globalAlpha = al * q; g.font = `800 ${tam}px ${G.fonte}`; const l = g.measureText(txt).width, k = Math.min(1, 940 / l); g.save(); g.translate(X, y + (1 - q) * 30); g.scale(k, k); g.lineWidth = tam * .2; g.strokeStyle = '#0b0814'; g.strokeText(txt, 0, 0); g.fillStyle = cor; g.fillText(txt, 0, 0); g.restore(); };
  linha(`${G.tipo === 'seguir' ? 'SEGUIDORES' : 'CURTIDAS'} ${G.escopo === 'conta' ? 'NA CONTA' : 'NESTA LIVE'}`, 800, 56, G.cores[1], em);
  if (G.nome) linha(G.tipo === 'seguir' ? `com ${G.nome}` : `obrigado, ${G.nome}`, 872, 42, '#ffffff', em + .35); g.restore();
};

/* ---------- seguidores: a turma chega ---------- */
const seguidores = { chega: 2, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, n = G.n, B = this.chega, fim = G.dura, sai = vai(t, fim - .7, fim), al = 1 - ent3(sai), ouro = G.ouro, c = G.cores;
  escurece(g, .9 * vai(t, 0, .35) * al); T.brilho(X, Y, 330 + n * 60, c[0], (.25 + .45 * vai(t, B - .3, B)) * al);
  if (n > 1 && t > B) T.raios(X, Y, 520 + n * 50, c[0], t * .16, .5 * vai(t, B, B + .6) * al, 16); if (n > 2 && t > B) T.raios(X, Y, 620, c[1], -t * .11, .4 * vai(t, B + .2, B + .9) * al, 10);
  const aneis = n > 2 ? 3 : n > 1 ? 2 : 1, roda = frente => G.turma.forEach(p => { const q = sai3(vai(t, p.em, p.em + .9)); if (!q) return; const a = p.a + t * p.v, r = passa(900, p.r, q) + ent3(sai) * 500, z = Math.sin(a); if ((z > 0) !== frente) return; const k = 1 + z * .28; T.figura(p.im, X + Math.cos(a) * r, Y + 78 + z * r * .27 + p.y, p.tam * k * (1 + .2 * Math.exp(-Math.max(0, t - B) * 5) * (t > B)), { al: al * (frente ? 1 : .6) * vai(t, p.em, p.em + .2) }); });
  roda(false);
  const nasce = mola(vai(t, .15, .85)), pulo = t > B ? 1 + .22 * Math.exp(-(t - B) * 5) * Math.cos((t - B) * 15) : 1, resp = 1 + .02 * Math.sin(t * 3), tam = (300 + n * 18) * nasce * pulo * resp * (1 + ent3(sai) * .35);
  T.figura(iconeSeguir(ouro, t >= B), X, Y, tam, { al, ang: Math.sin(t * 1.7) * .04 });
  if (t < B) { const p = sai3(vai(t, .6, B)); g.save(); g.globalAlpha = al; g.lineCap = 'round'; g.lineWidth = 14; g.strokeStyle = '#ffffff26'; g.beginPath(); g.arc(X - tam * .015, Y - tam * .008, tam * .47, 0, TAU); g.stroke(); g.strokeStyle = c[1]; g.beginPath(); g.arc(X - tam * .015, Y - tam * .008, tam * .47, -1.5708, -1.5708 + TAU * p); g.stroke(); g.restore(); }
  roda(true);
  G.uma('clique', B, () => { T.cx = X; T.cy = Y; T.corClarao = c[1]; T.clarao = (.3 + n * .1) * s.clarao; T.treme = (10 + n * 6) * s.tremor; for (let i = 0; i < 1 + n; i++) T.anel(X, Y, 360 + i * 90, i % 2 ? '#ffffff' : c[i % 3], 28, .8, i * .1); T.estouro(X + tam * .28, Y + tam * .25, (30 + n * 20) * s.q, c, 900); T.papeis(X, Y, (20 + n * 20) * s.q, c, 1200); });
  for (let i = 0; i < n * 2 - 2; i++) G.uma('fogo' + i, B + .7 + i * .55, () => { const x = [190, 890, 300, 790, 130, 950][i % 6], y = [190, 160, 90, 250, 420, 380][i % 6]; T.estouro(x, y, 34 * s.q, [c[i % 3], '#ffffff'], 650); T.anel(x, y, 170, c[i % 3], 10, .55); });
  /* a torcida embaixo, fazendo ola */
  if (n > 2) for (let f = n - 3; f >= 0; f--) for (let i = 0; i < 13; i++) { const q = mola(vai(t, B + .15 + i * .05 + f * .2, B + .8 + i * .05 + f * .2)); if (!q) continue; const pula = Math.max(0, Math.sin((t - B) * 4.2 - i * .5 - f)) ** 2 * 34; T.figura(pessoinha(i + f * 2, ouro), 30 + i * 85 + (f % 2) * 42, passa(1140, 1032 - f * 62, q) - pula + ent3(sai) * 160, 92 - f * 10, { al: al * (f ? .75 : 1) }); }
  if (n > 2 && t > B && !sai && s.k % (10 - n) === 0) T.por({ x: s.k % 2 ? R(20, 110) : R(970, 1060), y: 1000, vx: R(-30, 30), vy: -R(260, 480), im: pessoinha(s.k % 6, ouro), r: R(14, 26), vira: 0, gira: 0, ang: 0, v: R(1.4, 2.2), g: -10 });
  if (n > 3) [4.2, 7.2].forEach((d, i) => G.uma('onda' + i, B + d, () => { for (let k = 0; k < 4; k++) T.anel(X, Y, 380 + k * 120, c[k % 3], 26, .9, k * .12); T.papeis(X, Y, 90 * s.q, c, 1300); T.estouro(X, Y, 60 * s.q, c, 1100); }));
  rodape(T, G, t, B, al);
} };

/* ---------- curtidas: o coração enche ---------- */
const curtidas = { chega: 2.4, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, n = G.n, B = this.chega, fim = G.dura, sai = vai(t, fim - .7, fim), al = 1 - ent3(sai), ouro = G.ouro, c = G.cores, nivel = sai3(vai(t, .5, B)), R0 = 170 + n * 10;
  escurece(g, .9 * vai(t, 0, .35) * al); T.brilho(X, Y, 300 + n * 70, c[0], (.2 + .55 * nivel) * al);
  if (n > 1 && t > B) T.raios(X, Y, 500 + n * 55, c[0], t * .12, .45 * vai(t, B, B + .6) * al, 12);
  /* a fila de corações que sobe dos lados, como curtida chegando */
  if (!sai && s.k % (6 - n) === 0) for (const l of [-1, 1]) T.por({ x: X + l * R(445, 530), y: 1040, vx: R(-22, 22), vy: -R(330, 620), im: iconeCurtir(ouro), r: R(16, 30 + n * 4), vira: 0, gira: R(-.6, .6), ang: R(-.3, .3), v: R(1.3, 2.1), g: -20 });
  if (t > .4 && t < B && s.k % 3 === 0) { const a = R(6.283); T.por({ x: X + Math.cos(a) * 520, y: Y + Math.sin(a) * 520, vx: -Math.cos(a) * 760, vy: -Math.sin(a) * 760, im: iconeCurtir(ouro), r: R(12, 24), vira: 0, gira: 0, ang: a - 1.57, v: .55, g: 0 }); }
  const bate = t > B ? Math.max(0, ...[0, .38].map((q, i) => { const u = (t - B) % 1.5 - q; return u >= 0 ? Math.exp(-u * 9) * (i ? .65 : 1) : 0; })) : 0, nasce = mola(vai(t, 0, .7)), k = nasce * (1 + bate * .17) * (1 + ent3(sai) * .5);
  /* corações pequenos desenham um coração maior em volta, no compasso da batida */
  if (t > B && n > 1) { const N = [0, 0, 18, 26, 34][n]; for (let i = 0; i < N; i++) { const a = (i / N) * TAU + t * .25, q = mola(vai(t, B + .1 + i * .02, B + .75 + i * .02)), k = (15.5 + n * 1.1 + bate * 1.6) * q; T.figura(iconeCurtir(ouro), X + 16 * Math.sin(a) ** 3 * k, Y - 14 - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k * .7, (n > 3 ? 58 : 50) * (1 + bate * .3), { al: al * lim(q) }); } }
  if (k > .01) { g.save(); g.globalAlpha = al; g.translate(X, Y); g.scale(k, k);
    g.shadowColor = c[0]; g.shadowBlur = 40 + nivel * 30; coracao(g, 0, 0, R0); g.fillStyle = '#2a0f22d0'; g.fill(); g.shadowBlur = 0;
    g.save(); coracao(g, 0, 0, R0); g.clip(); const alto = passa(R0 * .95, -R0 * 1.05, nivel), amp = 16 * (1 - vai(t, B - .3, B));
    for (const [fase, op, cor] of [[2, .55, c[2]], [0, 1, null]]) { g.globalAlpha = al * op; g.fillStyle = cor || degrade(g, -R0, R0 * .86, ouro ? ['#fff0b0', '#ffc23d', '#d97a0a'] : ['#ff8fb4', '#ff2d6f', '#b80c52']); g.beginPath(); g.moveTo(-R0 * 1.2, R0); for (let x = -R0 * 1.2; x <= R0 * 1.2; x += 12) g.lineTo(x, alto + Math.sin(x * .022 + t * 5 + fase) * amp - fase * 5); g.lineTo(R0 * 1.2, R0); g.fill(); }
    g.globalAlpha = al * .75; g.fillStyle = '#ffffff'; if (t < B) for (let i = 0; i < 7; i++) { const y = R0 * .8 - ((t * (60 + i * 17) + i * 53) % (R0 * 1.6)); if (y > alto + 20) { g.beginPath(); g.arc(Math.sin(i * 7 + t) * R0 * .6, y, 4 + i % 3 * 2, 0, TAU); g.fill(); } }
    g.restore(); g.globalAlpha = al; brilhoVidro(g, -R0 * .52, -R0 * .46, R0 * .3, R0 * .17, .85); g.lineWidth = 6; g.strokeStyle = '#ffffffb0'; coracao(g, 0, 0, R0); g.stroke(); g.restore(); }
  G.uma('cheio', B, () => { T.cx = X; T.cy = Y; T.corClarao = c[1]; T.clarao = (.3 + n * .1) * s.clarao; T.treme = (12 + n * 7) * s.tremor; for (let i = 0; i < 1 + n; i++) T.anel(X, Y, 340 + i * 100, i % 2 ? '#ffffff' : c[0], 30, .85, i * .1); T.estouro(X, Y, (40 + n * 25) * s.q, c, 1100); for (let i = 0; i < (18 + n * 14) * s.q; i++) { const a = R(6.283), f = R(280, 1150); T.por({ x: X, y: Y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - 200, im: iconeCurtir(ouro), r: R(14, 40), vira: 0, gira: R(-2, 2), v: R(1, 1.9), g: 600 }); } });
  G.uma('segunda', B + 1.5, () => { for (let i = 0; i < n; i++) T.anel(X, Y, 420 + i * 110, c[i % 3], 18, .7, i * .12); });
  if (n > 3) [4.5, 7.5].forEach((d, i) => G.uma('onda' + i, B + d, () => { for (let k = 0; k < 4; k++) T.anel(X, Y, 380 + k * 120, c[k % 3], 26, .9, k * .12); for (let k = 0; k < 60 * s.q; k++) { const a = R(6.283), f = R(400, 1200); T.por({ x: X, y: Y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - 200, im: iconeCurtir(ouro), r: R(14, 40), vira: 0, gira: R(-1, 1), ang: R(-.4, .4), v: R(1, 1.9), g: 600 }); } }));
  rodape(T, G, t, B, al);
} };

const CENAS_SOCIAL = { seguir: seguidores, curtidas };
/* monta o marco por cima de um alerta; o resto do motor trata como um marco grande */
export function comecarSocial(s, a, fonte, mudo) {
  const m = a.quantidade, n = MARCOS.indexOf(m) + 1, ouro = n === 4, cores = ouro ? ['#ffb52e', '#ffe28a', '#ffffff'] : a.tipo === 'seguir' ? ['#6d6bff', '#4fe3ff', '#ff6bd0'] : ['#ff2d6f', '#ff9ec4', '#ffd1e0'];
  const G = s.grande = { m, t: 0, feito: new Set(), mudo, dura: DURA_SOCIAL[m], cena: CENAS_SOCIAL[a.tipo], tipo: a.tipo, escopo: a.escopo, nome: (a.nome || '').slice(0, 22), n, ouro, cores, fonte }; G.uma = (id, em, f) => { if (G.t >= em && !G.feito.has(id)) { G.feito.add(id); f(); } };
  if (a.tipo === 'seguir') { const aneis = Math.min(3, n), total = 10 + n * 8; G.turma = Array.from({ length: total }, (_, i) => { const k = i % aneis; return { im: pessoinha(i % 6, ouro), a: i / total * TAU * aneis + k, v: (k % 2 ? -.45 : .6) / (1 + k * .25), r: 330 + k * 72, y: k * 10, tam: 76 - k * 10 + (i % 3) * 6, em: .25 + i / total * 1.1 }; }); }
  if (!mudo) Som[a.tipo === 'seguir' ? 'turma' : 'batidas'](n);
  return G;
}
