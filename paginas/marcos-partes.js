/* Peças dos marcos de seguidores e de curtidas: o boneco, a medalha "+" que vira "✓", o coração de rubi, as asas, o número e a assinatura.
   A arte 3D é nossa (ferramentas/marcos3d.py) e só é carregada quando um marco vai tocar. */
import * as Som from './som-cena.js';
import { lim, vai, passa, sai3, ent3, mola, R, luz, caixaPresente } from './emocao.js';
import { letra } from './marcos.js';
import { acaso, soma, ponto, alvos, coroa } from './cem-mil.js';
export const X = 540, TAU = Math.PI * 2, meio = x => x * x * (3 - 2 * x);
export const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };

let arte = null, vem = null, solta; const minis = new Map();
export function carregarArte() {
  clearTimeout(solta); solta = setTimeout(() => { arte = vem = null; minis.clear(); }, 90e3); /* um minuto e meio sem marco: devolve a memória */
  return vem ||= import('./marcos3d.js').then(async m => { const l = {}; await Promise.all(Object.entries(m.default).map(async ([k, [src, n, col]]) => { const i = new Image(); i.src = src; await i.decode(); l[k] = { i, n, col, l: i.width / col }; })); return arte = l; }).catch(() => { vem = null; return null; });
}
/* desenha um quadro da folha; o quadro quebrado mistura com o vizinho, para o giro ficar liso */
export function peca3d(g, k, f, x, y, tam, { al = 1, ang = 0, sx = 1, sy = 1, luz: br = 0 } = {}) {
  const a = arte?.[k]; if (!a || al < .01 || tam < 1) return; const um = (q, op) => { q = ((q % a.n) + a.n) % a.n; g.globalAlpha = lim(op); g.drawImage(a.i, q % a.col * a.l, (q / a.col | 0) * a.l, a.l, a.l, -tam / 2, -tam / 2, tam, tam); }, i = Math.floor(f), r = f - i;
  g.save(); g.translate(x, y); g.rotate(ang); g.scale(sx, sy); um(i, al); if (r > .08 && a.n > 1) um(i + 1, al * r); if (br > .02) { g.globalCompositeOperation = 'lighter'; um(i, al * br); } g.restore();
}
/* cópia pequena de um quadro, para multidão e revoada */
export const mini = (k, f = 0, L = 130) => { const id = k + f + '/' + L; if (!minis.has(id)) { if (!arte) return caixaPresente; minis.set(id, tela(L, L, g => { g.imageSmoothingQuality = 'high'; peca3d(g, k, f, L / 2, L / 2, L); if (k[0] === 'b') { g.translate(L / 2, L / 2); olhos(g, L, k === 'bonC' ? 0 : f > 8 ? 2 : 1, 1); } })); } return minis.get(id); };

/* corações pequenos quase de frente: de lado viram um caroço */
export const deLado = i => [0, 2, 4, 26, 28][((Math.round(i) % 5) + 5) % 5];

/* os olhos acendem no visor. humor: 0 dormindo, 1 acordado, 2 feliz */
function olhos(g, tam, humor, t, cor = '#7df3ff') {
  const y = -.117 * tam, d = .072 * tam, pisca = humor === 1 && (t % 2.4) > 2.28 ? .15 : 1; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const l of [-1, 1]) { if (humor) soma(g, () => ponto(g, l * d, y, .075 * tam, cor, .5)); g.globalAlpha = 1; g.strokeStyle = g.fillStyle = humor ? cor : '#8b8b9a'; g.lineWidth = tam * .017;
    if (!humor) { g.globalAlpha = .8; g.beginPath(); g.moveTo(l * d - .026 * tam, y + .012 * tam); g.quadraticCurveTo(l * d, y + .026 * tam, l * d + .026 * tam, y + .012 * tam); g.stroke(); }
    else if (humor === 1) { g.beginPath(); g.ellipse(l * d, y, .019 * tam, .033 * tam * pisca, 0, 0, TAU); g.fill(); }
    else { g.beginPath(); g.moveTo(l * d - .030 * tam, y + .016 * tam); g.quadraticCurveTo(l * d, y - .042 * tam, l * d + .030 * tam, y + .016 * tam); g.stroke(); } }
}
/* o boneco: cinza e dormindo até a onda de cor (0 a 1) sair da medalha e passar por ele; depois levanta os braços (pose 0 a 1) */
export function boneco(g, x, y, tam, { cor = 1, pose = 0, humor, t = 0, al = 1, ang = 0, sx = 1, sy = 1, de = [.45, .15], ouro = false, br = 0 } = {}) {
  if (al < .01 || tam < 2) return; g.save(); g.translate(x, y); g.rotate(ang); g.scale(sx, sy);
  if (ouro) peca3d(g, 'bonO', 0, 0, 0, tam, { al, luz: br });
  else { if (cor < 1) peca3d(g, 'bonC', 0, 0, 0, tam, { al }); if (cor > 0) { g.save(); if (cor < 1) { g.beginPath(); g.arc(de[0] * tam, de[1] * tam, cor * tam * 1.25, 0, TAU); g.clip(); } peca3d(g, 'bon', pose * 19, 0, 0, tam, { al, luz: br }); g.restore();
    if (cor < 1) { g.save(); g.beginPath(); g.rect(-tam * .42, -tam * .5, tam * .84, tam); g.clip(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * .5; g.strokeStyle = '#ffe9a8'; g.lineWidth = tam * .035; g.beginPath(); g.arc(de[0] * tam, de[1] * tam, cor * tam * 1.25, 0, TAU); g.stroke(); g.restore(); } } }
  if (al > .5) olhos(g, tam, humor ?? (cor < .6 ? 0 : pose > .4 ? 2 : 1), t, ouro ? '#ffe08a' : undefined); g.restore(); g.globalAlpha = 1;
}
/* duas asas abertas a partir de um ponto; abre de 0 a 1, e batem devagar */
export function asas(g, x, y, tam, abre, t, { ouro = false, al = 1, ritmo = 2.6, afasta = .06 } = {}) {
  if (abre < .02) return; const k = ouro ? 'asaO' : 'asa', b = Math.sin(t * ritmo); for (const l of [-1, 1]) { g.save(); g.translate(x + l * tam * afasta, y); g.scale(l * passa(.12, 1, abre) * (.94 + .06 * b), passa(.5, 1, abre)); g.rotate(passa(.9, 0, abre) + b * .075); peca3d(g, k, 0, tam * .33, -tam * .2, tam, { al }); g.restore(); }
}
/* a medalha: volta 0 é o "+", meia volta é o "✓" */
export const medalha = (g, x, y, tam, voltas, op = {}) => { soma(g, () => ponto(g, x, y, tam * .85, op.certo ? '#3dff9e' : '#ff4f8f', .32 * (op.al ?? 1))); peca3d(g, 'med', voltas * 48, x, y, tam, op); };
export const coracao3d = (g, x, y, tam, voltas, op) => peca3d(g, "cor", voltas * 60, x, y, tam, op);

/* estrelas de fundo, com um pouco de profundidade */
export const estrelas = (g, t, al, n = 110, sobe = 14) => soma(g, () => { for (let i = 0; i < n; i++) { const z = .3 + acaso(i + 5) * .7, y = ((acaso(i + 1) * 1080 + t * sobe * z) % 1080 + 1080) % 1080, x = acaso(i) * 1080, borda = lim(Math.min(x, 1080 - x, y, 1080 - y) / 130); ponto(g, x, y, 2 + z * 5, i % 5 ? '#dfe8ff' : '#ffe2a8', al * borda * (.35 + .5 * Math.sin(t * 1.6 + i * 2.1) ** 2)); } });

/* ---------- número e assinatura ---------- */
const METAL = { ouro: [[[0, '#fffdf0'], [.36, '#ffe07a'], [.49, '#fff8d6'], [.53, '#e39a16'], [.8, '#ffcf4a'], [1, '#8a4a06']], '#4a2604'], seguir: [[[0, '#ffffff'], [.4, '#b9e4ff'], [.5, '#ffffff'], [.55, '#8f7bff'], [1, '#4a1fd0']], '#170b3a'], curtidas: [[[0, '#ffffff'], [.4, '#ffc4d8'], [.5, '#ffffff'], [.55, '#ff5b90'], [1, '#c00f4c']], '#3a0519'] };
const num = n => n.toLocaleString('pt-BR');
/* as letras nascem no primeiro uso: aí a fonte escolhida já está pronta */
export const algarismos = (G, metal, larg) => G.alg ||= (() => { const [c, b] = METAL[metal], l = [...num(G.alvo)].map(x => letra(x, 330, G.fonte, c, b)), W = l.reduce((q, i) => q + i._w, 0); return { l, W, k: Math.min(.82, larg / W) }; })();
/* quando os algarismos começam a cair para o último bater em "bate"; é também onde o contador para */
const PASSO = .13; export const queda = (G, bate) => bate - .26 - (num(G.alvo).length - 1) * PASSO;
/* o número inteiro crava de uma vez em "bate", descendo de onde o contador estava */
export function cravar(T, G, t, bate, y, { metal, larg = 960, al = 1, some = 0, de = y }) {
  const q = vai(t, bate - .2, bate); if (!q) return; const { g } = T, A = algarismos(G, metal, larg), u = t - bate, am = u < 0 ? 0 : Math.exp(-u * 7) * Math.sin(u * 22) * .16, K = passa(1.9, 1, q * q); if (u > 0) T.brilho(X, y, 480, '#ffb52e', .35 * al * vai(u, 0, .4));
  let x = -A.W * A.k / 2; A.l.forEach((c, i) => { const cx = x + c._w * A.k / 2, onda = u > 1.2 ? Math.max(0, Math.sin((u - 1.2) * 3.4 - i * .6)) : 0; x += c._w * A.k; g.save(); g.globalAlpha = al * lim(q * 1.8); g.translate(X, passa(de, y, q * q) - onda * 12 - ent3(some) * 260); g.scale(K * (1 + am), K * (1 - am)); g.translate(cx, 0); g.scale(A.k, A.k); g.drawImage(c, -c.width / 2, -c.height / 2); const br = (u > 0 ? Math.exp(-u * 4) * .8 : 0) + onda ** 6 * .28; if (br > .03) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * lim(br); g.drawImage(c, -c.width / 2, -c.height / 2); } g.restore(); });
}
/* cada algarismo cai com peso, e o último bate no instante "bate"; depois passa uma onda leve por eles */
export function cair(T, s, G, t, bate, y, { metal, larg = 900, al = 1, passo = PASSO, some = 0, pronto = false }) {
  const em = queda(G, bate); if (t < em) return; const { g } = T, A = algarismos(G, metal, larg); let x = X - A.W * A.k / 2;
  A.l.forEach((c, i) => { const w = c._w * A.k, cx = x + w / 2, q = pronto ? 1 : vai(t, em + i * passo, em + i * passo + .26); x += w; if (!q) return; const u = t - em - i * passo - .26, am = pronto || u < 0 ? 0 : Math.exp(-u * 8) * Math.sin(u * 24) * .2, onda = t - em > 1.6 ? Math.max(0, Math.sin((t - em - 1.6) * 3.4 - i * .6)) : 0, k = A.k * passa(2.8, 1, q * q);
    g.save(); g.globalAlpha = al * lim(q * 1.6); g.translate(cx, y - onda * 12 - ent3(some) * 260); g.scale(k * (1 + am + onda * .03), k * (1 - am + onda * .03)); g.drawImage(c, -c.width / 2, -c.height / 2); const br = (u > 0 ? Math.exp(-u * 6) * .8 : 0) * (pronto ? 0 : 1) + onda ** 6 * .28; if (br > .03) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * lim(br); g.drawImage(c, -c.width / 2, -c.height / 2); } g.restore();
    if (!pronto) G.uma('cai' + i, em + i * passo + .26, () => { if (c._w < 90) return; s.mudo || Som.efeito('msnumero', 10 - A.l.slice(i + 1).filter(q => q._w >= 90).length); T.treme = Math.max(T.treme, (6 + G.n * 4) * s.tremor); T.anel(cx, y + 60, 190 + G.n * 30, G.cores[i % 3], 14, .5, 0, .3); for (let j = 0; j < 9 * s.q; j++) T.por({ x: cx + R(-50, 50), y: y + 70, vx: R(-420, 420), vy: -R(60, 380), cor: G.cores[j % 3], risco: .05, r: R(2, 5), v: R(.3, .6), g: 1100 }); }); });
}
/* o contador que sobe até o número; o som dele começa e acaba junto */
export function contador(g, G, t, de, ate, y, tam = 130) {
  G.uma('conta', de, () => { G.mudo || Som.efeito('msconta', [ate - de, G.m < 1e5 ? 10 : 15]); }); if (t < de || t >= ate) return; const p = vai(t, de, ate), v = Math.max(1, Math.round(G.alvo * (p * p * (3 - 2 * p)))), tx = num(v); g.save(); g.globalAlpha = vai(t, de - .03, de + .06); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = `800 ${tam * (1 + p * .12)}px ${G.fonte}`; const W = g.measureText(tx).width, k = Math.min(1, 900 / W); g.translate(X, y); g.scale(k, k); g.lineWidth = tam * .13; g.strokeStyle = '#0b0716'; g.strokeText(tx, 0, 0); g.fillStyle = '#ffffff'; g.fillText(tx, 0, 0); g.restore();
}
/* pontos de luz que pousam e escrevem o número; p de 0 a 1 */
export function escrever(g, G, metal, y, p, { larg = 940, de, al = 1, cores = ['#ffd25a', '#ffffff'] }) { const A = algarismos(G, metal, larg); G.pts ||= alvos(A.l, A.k, 0); soma(g, () => G.pts.forEach(([px, py], i) => { const q = sai3(vai(p, acaso(i) * .45, .5 + acaso(i + 9) * .5)); if (!q) return; const [ox, oy] = de(i, q); ponto(g, passa(ox, px, q), passa(oy, py + y, q), 5 + acaso(i + 3) * 6 + (1 - q) * 6, cores[i % 5 ? 0 : 1], al * lim(q * 2)); })); }
export function assinatura(g, s, G, t, em, y, al) {
  const linha = (tx, yy, tam, cor, q, foto) => { if (!q) return; g.save(); g.globalAlpha = al * q; g.font = `800 ${tam}px ${G.fonte}`; g.textBaseline = 'middle'; g.lineJoin = 'round'; const f = foto ? tam * 1.7 : 0, w = g.measureText(tx).width + (f ? f + 16 : 0), k = Math.min(1, 940 / w); g.translate(X, yy + (1 - q) * 26); g.scale(k, k); let x = -w / 2;
    if (f) { g.save(); g.beginPath(); g.arc(x + f / 2, 0, f / 2, 0, TAU); g.fillStyle = '#ffcf4a'; g.fill(); g.beginPath(); g.arc(x + f / 2, 0, f / 2 - 5, 0, TAU); g.clip(); const m = Math.min(foto.width, foto.height); g.drawImage(foto, (foto.width - m) / 2, (foto.height - m) / 2, m, m, x, -f / 2, f, f); g.restore(); x += f + 16; }
    g.textAlign = 'left'; g.lineWidth = tam * .2; g.strokeStyle = '#0b0716'; g.strokeText(tx, x, 2); g.fillStyle = cor; g.fillText(tx, x, 2); g.restore(); };
  linha(`${G.tipo === 'seguir' ? 'SEGUIDORES' : 'CURTIDAS'} ${G.escopo === 'conta' ? 'NA CONTA' : 'NESTA LIVE'}`, y, 54, G.cores[1], sai3(vai(t, em, em + .4))); if (G.nome) linha(G.nome, y + 82, 44, '#ffffff', sai3(vai(t, em + .25, em + .7)), s.foto);
}

/* ---------- festa ---------- */
const formaCor = a => [16 * Math.sin(a) ** 3 / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17];
export const caminhoCor = (g, x, y, r) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const [a, b] = formaCor(i / 60 * TAU); g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r); } g.closePath(); };
/* fogo de artifício que abre em forma de coração */
export function fogoCor(T, x, y, forca, cores, q = 1) { const N = Math.round(44 * q); for (let i = 0; i < N; i++) { const [a, b] = formaCor(i / N * TAU); for (const k of [1, .62]) T.por({ x, y, vx: a * forca * k, vy: b * forca * k, cor: cores[k < 1 ? 1 : 0], luz: 1, r: k < 1 ? 9 : 14, encolhe: 1, v: R(1, 1.3), freio: 2.6, g: 90 }); } }
export function fogos(T, s, G, de, cada, n, cores, som, cor) { for (let i = 0; i < n; i++) G.uma('fogo' + i, de + i * cada, () => { const l = i % 2, x = l ? 800 + acaso(i + 20) * 160 : 120 + acaso(i + 20) * 160, y = 110 + acaso(i + 40) * 260, c = cores[i % cores.length]; if (cor) fogoCor(T, x, y, 420, [c, '#ffffff'], s.q); else { T.estouro(x, y, 40 * s.q, [c, '#ffffff'], 620); T.anel(x, y, 150, c, 8, .7); } som(i); }); }
export { acaso, soma, ponto, coroa, luz };
