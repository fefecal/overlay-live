/* Os marcos que param a live: combo de 100, de 1.000 e de 10.000. Cada um tem três cenas para escolher, por cima do alerta, cada uma com o seu som.
   Aqui ficam as duas primeiras: em órbita (100) e coração (1.000). As outras estão em marcos-mais.js. */
import { cemmil } from './cem-mil.js';
import { drones } from './cem-drones.js';
import { vulcao } from './cem-vulcao.js';
import { hexa, lim, vai, passa, sai3, ent3, mola, R } from './emocao.js';
import * as Som from './som-cena.js';
import { ensaiar } from './ensaio.js';
import { mais } from './marcos-mais.js';
export const GRANDES = { 100000: { dura: 21 }, 10000: { dura: 10.6 }, 1000: { dura: 6.6 }, 100: { dura: 3.6 } }, MARCOS_GRANDES = [100, 1000, 10000, 100000];
/* o marco grande que esta subida atravessou, se a pessoa deixou esse marco ligado */
export const marcoGrande = (antes, agora, marcos = MARCOS_GRANDES, o) => [100000, 10000, 1000, 100].find(m => antes < alvoDo(m, o) && agora >= alvoDo(m, o) && marcos.includes(m)) || 0;
/* 100, 1.000, 10.000 e 100.000 são só o nome do lugar de cada cena. O número que dispara é o que a pessoa escolheu em combo.numeros, e viaja no alerta em opcoes.numeros */
export const alvoDo = (m, o) => +o?.numeros?.[m] || m;
/* todos os números que mexem na tela, os pequenos e os grandes */
export const marcosDe = o => (o?.marcos || [10, 25, 50, 100, 500, 1000, 10000, 100000]).map(m => GRANDES[m] ? alvoDo(m, o) : m);
export const escrito = (n, m) => n === 1000 && m === 1000 ? '1000' : n.toLocaleString('pt-BR');
/* os degraus antes do número final: 100, 1.000 e 10.000 no caminho de 100.000 */
export const subidaAte = n => (n >= 1000 ? [n / 1000, n / 100, n / 10] : [n * .1, n * .35, n * .7]).map(x => Math.max(1, Math.round(x)));
/* a hora em que cada algarismo cai, repartida entre a primeira e a última batida; o ponto cai com o algarismo de trás */
export const quedasDe = (txt, de, ate) => { const n = [...txt].filter(x => x !== '.').length, toques = Array.from({ length: n }, (_, i) => n > 1 ? de + (ate - de) * i / (n - 1) : ate); let j = -1; return { toques, quedas: [...txt].map(x => x === '.' ? toques[j] : toques[++j]) }; };
/* quantos segundos o alerta precisa ficar para o marco aparecer inteiro */
export const tempoDoMarco = m => m ? GRANDES[m].dura + .4 : 0;
const X = 540, Y = 400;
export function letra(t, tam, fonte, cores, borda) { // algarismo em metal: sombra funda, contorno, degradê e fio de luz
  const c = document.createElement('canvas'), g = c.getContext('2d'), f = `800 ${tam}px ${fonte}`; g.font = f; const w = g.measureText(t).width, p = tam * .16; c.width = Math.ceil(w + p * 2); c.height = Math.ceil(tam * 1.3); c._w = w; g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const x = c.width / 2, y = c.height / 2;
  for (let i = 9; i > 0; i--) { g.fillStyle = g.strokeStyle = borda; g.lineWidth = tam * .085; g.strokeText(t, x, y + i * tam * .007); } g.strokeStyle = '#08070b'; g.lineWidth = tam * .1; g.strokeText(t, x, y);
  const d = g.createLinearGradient(0, y - tam * .42, 0, y + tam * .42); cores.forEach(([k, q]) => d.addColorStop(k, q)); g.fillStyle = d; g.fillText(t, x, y); g.globalCompositeOperation = 'source-atop'; g.strokeStyle = '#ffffffb0'; g.lineWidth = tam * .012; g.strokeText(t, x, y + tam * .006); return c;
}
const raio = (T, x, y, X1, Y1, cor, w) => { const { g } = T, n = 9, p = []; for (let i = 0; i <= n; i++) { const k = i / n, a = Math.sin(k * 3.14) * 46; p.push([passa(x, X1, k) + R(-a, a), passa(y, Y1, k) + R(-a, a)]); } g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; for (const [l, al, c] of [[w * 5, .22, cor], [w * 2, .7, cor], [w * .7, 1, '#ffffff']]) { g.globalAlpha = al; g.lineWidth = l; g.strokeStyle = c; g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke(); } g.restore(); };
const orbita = { nome: 'Em órbita', frase: 'Os presentes giram em volta do número, carregado de raios', som: () => Som.cem(), quadro: (...a) => cem(...a), prepara(G, s, fonte) { G.im = letra(G.txt, 330, fonte, [[0, '#ffffff'], [.42, s.C[0]], [.5, '#ffffff'], [.56, s.C[0]], [1, s.C[1]]], '#1c1626'); } };
const coracao = { nome: 'Coração', frase: 'Tudo apaga, o coração bate e os algarismos caem um a um', som: G => Som.mil(G.toques), quadro: (...a) => mil(...a), prepara(G, s, fonte) { Object.assign(G, quedasDe(G.txt, .95, 1.91)); G.im = [...G.txt].map(x => letra(x, 330, fonte, [[0, '#fffdf0'], [.36, '#ffe07a'], [.49, '#fff8d6'], [.53, '#e39a16'], [.8, '#ffcf4a'], [1, '#8a4a06']], '#4a2604')); } };
const M = mais({ letra, raio, escurece: (...a) => escurece(...a), dura: m => GRANDES[m].dura, X, Y, quedasDe });
/* 100.000 usa o desenho de cem-mil.js, que tem o próprio relógio e a própria lista de momentos */
const grande = cena => ({ nome: cena.nome, frase: cena.frase, som() {}, prepara(G, s, fonte) { const S = G.s = { ...s, fonte, alvo: G.alvo, t: 0, x: 0, k: 0, mudo: G.mudo, cm: null, feito: new Set(), uma(id, em, f) { if (S.t >= em && !S.feito.has(id)) { S.feito.add(id); G.ouvidos?.has(id) ? Som.semSom(f) : f(); } } }; cena.prepara(S); }, quadro(T, s, G, dt) { const S = G.s; S.t = G.t; S.k++; S.pulso = s.pulso; cena.quadro(T, S, G.t, dt); } });
/* as animações de cada marco; a primeira é a que vale quando nada foi escolhido */
export const CENAS_COMBO = { 100: { orbita, ...M[100] }, 1000: { coracao, ...M[1000] }, 10000: M[10000], 100000: { galaxia: grande(cemmil), drones: grande(drones), vulcao: grande(vulcao) } };
/* 'variar' passa pelas três em ordem embaralhada, sem repetir a que acabou de sair */
const ultima = {}; export const escolhaDoMarco = (m, id) => { const l = Object.keys(CENAS_COMBO[m]); if (id !== 'variar') return CENAS_COMBO[m][id] ? id : l[0]; const outras = l.filter(x => x !== ultima[m]); return ultima[m] = outras[Math.random() * outras.length | 0]; };
/* marca os sons da cena na placa de som antes de ela começar; daí em diante a imagem anda pelo som */
export function musicar(T, s, G, sons = []) { if (G.mudo) return; G.ouvidos = new Set(); const la = { ...s, uma() {} }; sons.push(...ensaiar(T, G, durou(G), (V, E, dt) => G.cena.quadro(V, la, E, dt), G.ouvidos)); G.som = Som.partitura(sons); }
export function comecar(T, s, m, fonte, mudo, id, cenas, alvo = m) {
  const g = s.grande = { m, alvo, txt: escrito(alvo, m), t: 0, feito: new Set(), mudo, id: escolhaDoMarco(m, id) }, c = g.cena = CENAS_COMBO[m][g.id]; g.uma = (id, em, f) => { if (g.t >= em && !g.feito.has(id)) { g.feito.add(id); g.ouvidos?.has(id) ? Som.semSom(f) : f(); } }; c.prepara(g, s, fonte, cenas); musicar(T, s, g, [[0, () => c.som(g)]]);
}
const cem = (T, s, G, dt) => {
  const { g } = T, t = G.t, c = [s.C[0], s.C[1], '#ffffff'], fim = GRANDES[100].dura, sai = vai(t, fim - .6, fim), junta = sai3(vai(t, 0, .6)), forte = 1 - sai; escurece(g, .8 * vai(t, 0, .3) * forte); T.brilho(X, Y, 430, c[0], (.3 + .5 * vai(t, .4, .7)) * forte);
  G.ang = (G.ang || 0) + dt * passa(13, 2.6, sai3(vai(t, .3, 1.6))); const N = 14, orb = []; for (let i = 0; i < N; i++) { const a = G.ang + i / N * 6.283, r = passa(1050, 415, junta) * (1 + ent3(sai) * 2.4); orb.push([Math.cos(a) * r, Math.sin(a), a, i]); }
  const roda = frente => orb.forEach(([x, z, a, i]) => { if ((z > 0) !== frente) return; const k = 1 + z * .34; T.figura(s.im, X + x, Y + z * 118 * (junta + ent3(sai) * 3) - x * .16, 118 * k, { ang: Math.sin(a * 2 + i) * .3, al: (frente ? 1 : .72) * (1 - ent3(sai)), branco: (1 - junta) * .6 }); if (s.k % 4 === i % 4 && t < 2.6) T.por({ x: X + x, y: Y + z * 118 - x * .16, cor: c[i % 3], luz: 1, r: R(6, 15), v: R(.25, .55), encolhe: 1 }); });
  roda(false); if (t < .62 && s.k % 2) for (let i = 0; i < 3; i++) { const o = orb[Math.random() * N | 0]; raio(T, X, Y, X + o[0], Y + o[1] * 118, c[i % 2], 2 + t * 5); }
  G.uma('bate', .62, () => { T.cx = X; T.cy = Y; T.corClarao = c[0]; T.clarao = .85 * s.clarao; T.treme = 30 * s.tremor; T.estouro(X, Y, 90 * s.q, c, 1300); for (let i = 0; i < 4; i++) T.anel(X, Y, 480 + i * 80, i % 2 ? '#ffffff' : c[0], 34, .7, i * .07, .5); });
  if (t >= .62) { const e = mola(vai(t, .62, 1.05)), k = Math.min(1, 940 / G.im._w) * passa(3.2, 1, e) * (1 + ent3(sai) * .9) * (1 + s.pulso * .06), jx = R(-1, 1) * 7 * (1 - vai(t, .62, 1.5)); g.save(); g.globalAlpha = 1 - ent3(sai); g.translate(X + jx, Y); g.rotate(-.05); g.scale(k, k); g.drawImage(G.im, -G.im.width / 2, -G.im.height / 2); g.restore(); if (t < 2.7 && s.k % 5 < 2) { const a = R(6.283); raio(T, X + Math.cos(a) * 210, Y + Math.sin(a) * 90, X + Math.cos(a + .5) * 500, Y + Math.sin(a + .5) * 250, c[s.k % 2], 2.4); } }
  roda(true); G.uma('some', fim - .6, () => { T.estouro(X, Y, 60 * s.q, c, 1500); T.papeis(X, Y, 40 * s.q, c, 1200); });
};
const BOOM = 2.45;
const mil = (T, s, G) => {
  const { g } = T, t = G.t, fim = GRANDES[1000].dura, ouro = ['#ffcf4a', '#fff3c4', s.C[0], '#ffffff'], sai = vai(t, fim - .8, fim); escurece(g, passa(1.6, .95, vai(t, BOOM, BOOM + .3)) * vai(t, 0, .22) * (1 - sai)); const bate = Math.max(0, ...[.18, .36, .6, .78].map(q => t >= q ? Math.exp(-(t - q) * 11) : 0));
  if (t < BOOM) { T.brilho(X, Y - 40, 110 + bate * 210, s.C[0], .25 + bate * .75); T.figura(s.im, X, Y - 40, (150 + bate * 80) * (1 - vai(t, .85, 1)), { branco: bate * .6 }); G.uma('chupa', .1, () => T.suga(X, Y - 40, 46 * s.q, ouro, 620, 1)); }
  const col = vai(t, BOOM, BOOM + .25) * (1 - sai); if (col) { T.raios(X, Y, 640, '#ffcf4a', t * .3, .6 * col, 14); T.raios(X, Y, 700, s.C[0], -t * .2, .5 * col, 9); g.save(); g.globalCompositeOperation = 'lighter'; for (const [x, f] of [[90, 1], [330, -1], [750, 1], [990, -1]]) { const a = Math.sin(t * 1.5 + x) * .3 * f; g.save(); g.translate(x, 1080); g.rotate(a); const d = g.createLinearGradient(0, 0, 0, -1050); d.addColorStop(0, hexa(x % 60 ? '#ffcf4a' : s.C[0], .55 * col)); d.addColorStop(1, hexa('#ffcf4a', 0)); g.fillStyle = d; g.beginPath(); g.moveTo(-14, 0); g.lineTo(-110, -1050); g.lineTo(110, -1050); g.lineTo(14, 0); g.fill(); g.restore(); } g.restore(); }
  G.uma('boom', BOOM, () => { T.cx = X; T.cy = Y; T.corClarao = '#fff1b8'; T.clarao = 1.5 * s.clarao; T.treme = 46 * s.tremor; for (let i = 0; i < 6; i++) T.anel(X, Y, 420 + i * 110, ouro[i % 4], 44, 1, i * .09); T.estouro(X, Y, 150 * s.q, ouro, 1700); T.moedas(X, 700, 70 * s.q, 1500); T.chuva(70 * s.q); T.chuva(34 * s.q, s.im); });
  for (let i = 0; i < 5; i++) G.uma('fogo' + i, BOOM + .55 + i * .42, () => { const x = [180, 890, 330, 760, 540][i], y = [230, 190, 130, 260, 110][i]; T.estouro(x, y, 44 * s.q, [ouro[i % 4], '#ffffff', s.C[1]], 720); T.anel(x, y, 190, ouro[i % 4], 12, .5); });
  if (t > BOOM + 2 && !sai && s.k % 7 === 0) T.chuva(1, s.k % 2 ? s.im : undefined);
  if (t >= BOOM) { const e = mola(vai(t, BOOM, BOOM + .7)), k = e * (1 - ent3(sai)); T.brilho(X, 200, 260 * k, '#ffcf4a', .9); T.figura(s.im, X, passa(Y, 205, e) + Math.sin(t * 2.4) * 9, 270 * k, { ang: Math.sin(t * 1.9) * .09 }); }
  const W = G.im.reduce((q, c) => q + c._w, 0), k = Math.min(1.12, 960 / W); let x = X - W * k / 2; G.im.forEach((c, i) => { // cada algarismo cai com o próprio peso
    const cx = x + c._w * k / 2; x += c._w * k; const q = G.quedas[i], p = vai(t, q - .2, q); if (!p) return; const bx = t - q, am = bx > 0 ? Math.exp(-bx * 9) * Math.sin(bx * 26) * .16 : 0, onda = t > BOOM + .5 ? Math.max(0, Math.sin((t - BOOM - .5) * 5 - i * .7)) * 16 * (1 - sai) : 0, at = Math.min(.13, .4 / (G.im.length - 1 || 1)), vai0 = ent3(vai(sai, i * at, i * at + .6)), y = passa(-320, 0, p * p) - onda - vai0 * 900, yb = passa(Y + 5, Y + 70, sai3(vai(t, BOOM, BOOM + .5)));
    g.save(); g.globalAlpha = 1 - vai0; g.translate(cx, yb + y); g.scale(k * (1 + am + (t > BOOM ? .05 * Math.exp(-(t - BOOM) * 4) : 0)), k * (1 - am)); g.drawImage(c, -c.width / 2, -c.height / 2); const br = Math.exp(-Math.max(0, bx) * 8) + Math.exp(-Math.max(0, t - BOOM) * 5) * (t > BOOM); if (br > .03) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = lim(br); g.drawImage(c, -c.width / 2, -c.height / 2); } g.restore();
    G.txt[i] !== '.' && G.uma('cai' + i, q, () => { T.treme = (16 + i * 7) * s.tremor; T.cx = cx; T.cy = Y + 120; T.corClarao = '#ffcf4a'; T.clarao = (.25 + i * .12) * s.clarao; T.anel(cx, Y + 150, 300 + i * 60, ouro[i % 4], 24, .5, 0, .28); for (let j = 0; j < 22 * s.q; j++) T.por({ x: cx + R(-90, 90), y: Y + 140, vx: R(-720, 720), vy: -R(80, 620), cor: ouro[j % 4], risco: .05, r: R(3, 6), v: R(.35, .7), g: 1300 }); });
  });
};
let noite; const escurece = (g, al) => { if (al < .01) return; if (!noite) { noite = document.createElement('canvas'); noite.width = noite.height = 256; const q = noite.getContext('2d'), d = q.createRadialGradient(128, 128, 0, 128, 128, 128); d.addColorStop(0, '#07060d'); d.addColorStop(.62, '#07060dd9'); d.addColorStop(1, '#07060d00'); q.fillStyle = d; q.fillRect(0, 0, 256, 256); } for (; al > 0; al -= 1) { g.globalAlpha = Math.min(1, al); g.drawImage(noite, -60, -100, 1200, 1100); } g.globalAlpha = 1; };
/* desenha por cima da cena; devolve true enquanto dura */
export const durou = G => G.dura || GRANDES[G.m].dura;
export function desenhar(T, s, dt) { const G = s.grande, passou = T.passou || dt; G.r = G.som ? G.som.relogio(G.r || 0, passou) : (G.r || 0) + passou; G.t = Math.max(0, G.r); /* junto do som, mesmo se um quadro demorar */ G.cena.quadro(T, s, G, dt); if (G.t >= durou(G)) s.grande = null; return !!s.grande; }
