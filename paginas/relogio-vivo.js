/* O relógio que a live estica. Quando chega presente, as moedas caem nos números, os algarismos giram como rolos e param
   um a um, da esquerda para a direita, e o último dá o tranco. Com muitos presentes seguidos, pega fogo. Formato "Vivo" da maratona. */
import { h, imagem, relogio, trocarFoto, txt } from './peca.js';
import { R, lim, vai, sai3 } from './emocao.js';
import { brilhos, festejar, pulo, soar, M } from './jogada.js';
const CASAS = [[360000, 10], [36000, 10], [3600, 10], [600, 6], [60, 10], [10, 6], [1, 10]], X = 410, Y = 236, LARG = 700, ALTO = 204, FOGO = ['#ff4a1c', '#ff8a24', '#ffc23d', '#fff0a8'], FRIO = ['#2f6bff', '#3fc6ff', '#aef1ff', '#ffffff'];
const ESPERA = .3;
export const TAM = o => [820, (o.pavio === false ? 396 : 424) + (o.quem ? 150 : 0)];
const mais = s => (s < 0 ? '−' : '+') + relogio(Math.abs(s));
export function criarVivo({ o }) {
  const casa = i => h('span.casa', { 'data-i': i }, h('span.fita', null, Array.from({ length: CASAS[i][1] + 1 }, (_, d) => h('b', null, d % CASAS[i][1])))), dois = () => h('i.dois', null, ':');
  return h('div.maratona.f-vivo' + (o.pavio === false ? '.sem-pavio' : ''), null, h('div.halo'), h('canvas.chama', { width: GX, height: GY }), h('div.aviso.caixa', { hidden: true }, h('span.cara'), h('span.nome.corta'), h('span.mimo'), h('b.mais')),
    h('div.corpo', null, h('div.painel.caixa', null, h('span.tit.corta'), h('div.dig', null, casa(0), casa(1), casa(2), dois(), casa(3), casa(4), dois(), casa(5), casa(6)))), h('b.gigante', { hidden: true }), h('b.fim', { hidden: true }, 'Acabou!'),
    h('div.dobro', { hidden: true }, h('b')), o.pavio !== false && h('div.pavio', null, h('i', null, h('u'))), o.rodape !== false && h('span.rodape'), o.quem && h('ol.tres'));
}
const inicio = n => n._v ||= { s: 0, vs: 0, soco: 0, calor: 0, casas: [], falta: 0, final: -1, raio: 0 };
const poe = (e, x, b) => { e.firstChild.style.transform = `translateY(${-x * 100 / (b + 1)}%)`; }, mod = (x, b) => (x % b + b) % b;
function cemHoras(n, v, s) { const cem = s >= 360000; if (v.cem !== cem) { v.cem = cem; n.classList.toggle('cem-h', cem); } }
/* escreve o tempo nas fitas; cada troca desce uma casa */
function escrever(n, s) {
  const v = inicio(n); s = Math.max(0, Math.ceil(s - .02)); n._visto = s; cemHoras(n, v, s);
  n.querySelectorAll('.casa').forEach((e, i) => { const [p, b] = CASAS[i], x = Math.floor(s / p) % b, antes = v.casas[i]; if (antes === x) return; v.casas[i] = x; poe(e, x, b); if (antes === undefined) return; const de = antes < x && x === b - 1 ? b : antes; if (Math.abs(de - x) < 3) e.firstChild.animate([{ transform: `translateY(${-de * 100 / (b + 1)}%)` }, { transform: `translateY(${-x * 100 / (b + 1)}%)` }], { duration: 260, easing: 'cubic-bezier(.3,0,.1,1)' }); });
}
/* os rolos: do primeiro algarismo que muda para a direita, cada um gira e para na sua vez */
function girar(n, a, resta) {
  const v = inicio(n), s = Math.max(0, Math.ceil(resta - .02)), E = n.querySelectorAll('.casa'); cemHoras(n, v, s); if (!a.rolos) { let L = CASAS.findIndex(([p]) => Math.floor(s / p) !== Math.floor(a.de / p)); if (L < 0) L = 6; a.rolos = CASAS.map(([p, b], i) => i < L ? null : { de: mod(v.casas[i] ?? 0, b), voltas: 1 + Math.round(a.forca * 2) + (i - L > 1 ? 1 : 0), para: ESPERA + a.dura * (.42 + .58 * (L === 6 ? 1 : (i - L) / (6 - L))) }); }
  E.forEach((e, i) => { const [p, b] = CASAS[i], x = Math.floor(s / p) % b, o = a.rolos[i]; if (!o) { if (v.casas[i] !== x) { v.casas[i] = x; poe(e, x, b); } return; }
    const q = lim((a.t - ESPERA) / (o.para - ESPERA)), dir = a.tira ? -1 : 1, falta = dir > 0 ? mod(x - o.de, b) : -mod(o.de - x, b), anda = (1 - (1 - q) ** 2.6) * (o.voltas * b * dir + falta), depois = a.t - o.para, y = q < 1 ? o.de + anda : x + dir * .2 * Math.exp(-depois * 11) * Math.sin(depois * 26); v.casas[i] = mod(y, b); poe(e, y < 0 ? y + b : q < 1 ? mod(y, b) : y, b);
    if (q >= 1 && !o.parou) { o.parou = 1; a.parou(i, e); } });
  n._visto = s;
}
/* presentes em sequência: girar os rolos de novo a cada um deixava o tempo parado na tela, então eles só dão o tranco */
const SEGUIDOS = 2500;
export function chegou(n, c, u, resta) {
  const v = inicio(n), { o } = c, t = n._t, seg = u?.segundos ?? resta - (n._visto || 0), a = Math.abs(seg), agora = performance.now(), rajada = !!u && seg > 0 && agora - (v.quando ?? -1e9) < SEGUIDOS, junta = u && v.soma && (rajada || v.ad) && v.soma.nome === u.nome, total = junta ? v.soma.seg + seg : seg;
  if (u) { v.quando = agora; v.soma = { nome: u.nome, seg: total }; }
  const forca = lim((Math.log10(1 + a) - 1) / 3), C = [o.cor, o.cor2, '#ffffff'], av = n.querySelector('.aviso');
  if (o.quente !== false && seg > 0 && u) v.calor = Math.min(1, v.calor + .12 + forca * .34);
  v.ad = rajada ? null : { t: 0, de: n._visto ?? resta - seg, dura: u ? .95 + forca * 1.5 : .6, parou: (i, e) => parou(n, c, i, e), seg: total, nome: u?.nome, forca, tira: seg < 0, cai: 0, n: u && seg > 0 ? Math.round(5 + forca * 17) : 0, C };
  if (u && o.motivo !== false) { av.hidden = false; clearTimeout(n._av); trocarFoto(av, '.cara', u); txt(av, '.nome', u.nome); txt(av, '.mais', mais(total)); av.classList.toggle('tira', seg < 0); const im = av.querySelector('.mimo'); if (im._s !== u.imagem) { im._s = u.imagem; im.replaceChildren(...u.imagem ? [imagem(u.imagem)] : []); } if (junta) pulo(av.querySelector('.mais'), 1.3, 300); else av.animate([{ transform: 'translateY(34px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.16,1,.3,1)' }); n._av = setTimeout(() => { const f = av.animate([{ transform: 'none' }, { transform: 'translateY(-16px)', opacity: 0 }], { duration: 300, easing: 'ease-in' }); f.onfinish = () => { av.hidden = true; }; }, (v.ad?.dura ?? 1) * 1000 + 1500); }
  if (rajada) { v.tom = 0; escrever(n, resta); v.vs += .5 + forca; t.anel(M + X, M + Y, 300 + forca * 160, C[0], 6 + forca * 10, .5, 0, .5); t.estouro(M + X, M + Y, 6 + forca * 18 | 0, C, 420); soar(c, S => S.impacto(forca > .4 ? 3 : 2), 260); }
  else if (forca > .45) soar(c, S => S.subida(v.ad.dura + ESPERA, 3), 190); t.rodar();
}
/* cada rolo que para estala; o último é o tranco */
function parou(n, c, i, e) {
  const v = inicio(n), a = v.ad, t = n._t, { o } = c, ultimo = i === 6; e.animate([{ filter: 'brightness(1.9)' }, { filter: 'none' }], 260); v.vs += .22; soar(c, S => ultimo ? S.impacto(Math.abs(a.seg) >= 1800 ? 5 : a.forca > .4 ? 3 : 2) : S.passo(4 + i * 2), ultimo ? 150 : 170); if (!ultimo) return;
  v.vs += 1 + a.forca * 1.5; if (a.forca > .45) v.soco = 5 + a.forca * 9; if (!a.nome || a.tira) return; t.anel(M + X, M + Y, 330 + a.forca * 200, a.C[0], 8 + a.forca * 14, .7, 0, .5); t.estouro(M + X, M + Y, 10 + a.forca * 40 | 0, a.C, 480 + a.forca * 520);
  if (Math.abs(a.seg) >= 1800) { festejar(n, M + X, M + Y, a.C, .9); t.moedas(M + X, M + Y, 22, 1200); carimbo(n, mais(a.seg)); }
}
/* meio de um algarismo, na medida do relógio inteiro */
const meioDe = (n, e) => { let x = e.offsetWidth / 2, y = e.offsetHeight / 2; for (let p = e; p && p !== n; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return [x, y]; };
/* moedas que caem da placa até um algarismo */
function moeda(n, c, v) {
  const t = n._t, a = v.ad, onde = 1 + (R() * 6 | 0), e = n.querySelectorAll('.casa')[onde], [mx, my] = meioDe(n, e), x1 = M + mx, y1 = M + my - 8, x0 = x1 + R(-70, 70), y0 = M + 66, T = R(.34, .46), g = 2600, vx = (x1 - x0) / T, vy = (y1 - y0) / T - g * T / 2;
  t.moedas(-999, 0, 1, 0); const p = t.p.at(-1); if (p) Object.assign(p, { x: x0, y: y0, vx, vy, g, v: T, t: 0, r: R(19, 25), freio: 0, vira: R(8, 14), som: .15 });
  a.voando = [...(a.voando || []), { t: T, x: x1, y: y1, e }];
}
/* fogo de verdade: línguas de ruído que sobem, numa tela pequena esticada. Nasce atrás do painel ou, sem fundo, dos próprios números */
const GP = 4, GX = 820 / GP | 0, GY = 340 / GP | 0, cores = (() => { const f = l => { const s = new Uint8ClampedArray(256 * 4); for (let i = 0; i < 256; i++) { const q = i / 255 * (l.length - 1), j = Math.min(l.length - 2, q | 0), k = q - j; for (let z = 0; z < 4; z++) s[i * 4 + z] = l[j][z] + (l[j + 1][z] - l[j][z]) * k; } return s; }; return [f([[120, 10, 0, 0], [190, 24, 0, 70], [240, 74, 6, 190], [255, 138, 20, 235], [255, 206, 74, 250], [255, 246, 196, 255]]), f([[10, 30, 140, 0], [20, 60, 220, 70], [30, 120, 255, 190], [70, 186, 255, 235], [160, 232, 255, 250], [240, 252, 255, 255]])]; })();
function semear(n, v) {
  const s = new Float32Array(GX * GY), nu = n.classList.contains('e-limpo'); if (!nu) { const e = n.querySelector('.painel'), x0 = Math.round((60 + e.offsetLeft) / GP) + 2, x1 = x0 + Math.round(e.offsetWidth / GP) - 5, y = Math.round((134 + e.offsetTop) / GP) + 2; for (let x = x0; x <= x1; x++) s[y * GX + x] = s[(y + 1) * GX + x] = 1; for (let k = 0; k < 34; k++) s[(y + k) * GX + x0] = s[(y + k) * GX + x1] = .8; return s; }
  const c = document.createElement('canvas'); c.width = GX; c.height = GY; const g = c.getContext('2d', { willReadFrequently: true }), f = getComputedStyle(n.querySelector('.dig')), px = parseFloat(f.fontSize) / GP; g.font = `${f.fontWeight} ${px}px ${f.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; n.querySelectorAll('.casa').forEach((e, i) => { if (e.offsetWidth) { const [x, y] = meioDe(n, e); g.fillText(String(Math.floor(v.casas[i] || 0) % CASAS[i][1]), x / GP, y / GP + 2); }; });
  const d = g.getImageData(0, 0, GX, GY).data; for (let i = 0; i < s.length; i++) s[i] = d[i * 4 + 3] / 255 * .92; return s;
}
function fogo(n, v, dt, azul) {
  const e = n.querySelector('.chama'), k = v.calor = v.calor || 0; if (k <= .2) { if (v.quente) { v.quente = 0; e.getContext('2d').clearRect(0, 0, GX, GY); } return; } v.passo = (v.passo || 0) + dt; if (v.passo < .03) return; v.passo = 0; v.quente = 1; v.some = (v.some ?? 1) + ((n.classList.contains('e-limpo') && !(n.querySelector('.gigante').hidden && n.querySelector('.fim').hidden) ? 0 : 1) - (v.some ?? 1)) * .3;
  const g = v.gf ||= e.getContext('2d'), I = v.img ||= g.createImageData(GX, GY), nu = n.classList.contains('e-limpo'), marca = nu ? n._visto + (v.ad ? 'g' + (v.ad.t * 10 | 0) : '') : 'p'; if (v.marca !== marca) { v.marca = marca; v.longe = longe(semear(n, v)); }
  const L = v.longe, P = cores[azul ? 1 : 0], D = I.data, t = performance.now() / 1000, H = (nu ? 9 : 10) + (nu ? 19 : 24) * k, some = Math.min(1, (k - .2) * 4) * v.some, teto = nu ? 178 : 255, F = fumaca(), a1 = t * 74 | 0, a2 = t * 118 | 0;
  for (let y = 0; y < GY; y++) { const topo = y < 8 ? y / 8 : 1; for (let x = 0; x < GX; x++) { const j = (y * GX + x) * 4; let q = 0; const l0 = L[y * GX + x]; if (l0 < H * 1.5) { const w = (F[(y * 2 + a1 & 255) << 8 | x * 2 & 255] - .5) * (2 + l0 * .55), X = Math.max(0, Math.min(GX - 1, Math.round(x + w))), h = L[y * GX + X] / H; q = (1.06 - h - (1 - F[(y * 3 + a2 & 255) << 8 | x * 4 + 91 & 255]) * (.42 + h * .95)) * 1.5 * topo * some; } const c = (q <= 0 ? 0 : q >= 1 ? teto : Math.min(teto, q * 255) | 0) * 4; D[j] = P[c]; D[j + 1] = P[c + 1]; D[j + 2] = P[c + 2]; D[j + 3] = P[c + 3]; } }
  g.putImageData(I, 0, 0);
}
/* ruído macio que se repete, feito uma vez */
let nuvem; function fumaca() { if (nuvem) return nuvem; const N = 256, f = new Float32Array(N * N); for (const [c, w] of [[8, .5], [16, .3], [32, .2]]) { const r = Float32Array.from({ length: c * c }, Math.random), p = N / c; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x / p | 0, Y = y / p | 0, u = x / p - X, v = y / p - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), z = (i, j) => r[(j % c) * c + i % c]; f[y * N + x] += w * ((z(X, Y) * (1 - a) + z(X + 1, Y) * a) * (1 - b) + (z(X, Y + 1) * (1 - a) + z(X + 1, Y + 1) * a) * b); } } let m = 1, M = 0; for (const x of f) { m = Math.min(m, x); M = Math.max(M, x); } return nuvem = f.map(x => (x - m) / (M - m)); }
/* quantas linhas cada ponto está acima do que queima; para os lados custa mais */
function longe(s) { const L = new Float32Array(GX * GY).fill(999); for (let y = GY - 1; y >= 0; y--) for (let x = 0; x < GX; x++) { const i = y * GX + x; if (s[i] > .4) { L[i] = 0; continue; } if (y === GY - 1) continue; const b = i + GX; L[i] = Math.min(L[b] + 1, x ? L[b - 1] + 1.9 : 999, x < GX - 1 ? L[b + 1] + 1.9 : 999); } return L; }
export function quadroVivo(n, c, g, dt, resta, m) {
  const v = inicio(n), t = n._t, { o } = c, a = v.ad, C = [o.cor, o.cor2, '#ffffff'], corpo = n.querySelector('.corpo'), treme = (o.tremor ?? 70) / 70, dobro = (m.dobro_ate || 0) > Date.now(), urg = m.rodando && resta <= 60 && resta > 0 ? 1 - resta / 60 : 0; let tr = 0;
  if (a) {
    a.t += dt; girar(n, a, resta); const fim = ESPERA + a.dura, q = lim((a.t - .06) / (fim - .5)); if (a.tira && a.t < fim) tr += 2.5;
    while (a.n && a.cai < a.n * q) { a.cai++; moeda(n, c, v); } if (a.voando) a.voando = a.voando.filter(b => { if ((b.t -= dt) > 0) return true; t.anel(b.x, b.y, 58, '#ffe08a', 5, .32); t.estouro(b.x, b.y, 3, ['#ffd45e', '#ffffff'], 240); v.vs += .16; v.tom = (v.tom || 0) + 1; if (v.tom % 2) soar(c, S => S.passo(3 + v.tom / 2 % 12), 260); return false; });
    if (a.tira && R() < .5) t.brasas(M + X, M + Y, LARG / 2, 1, ['#ff3b4e', '#ff8a8a']); if (a.t >= fim + .32) { v.ad = null; v.tom = 0; escrever(n, resta); }
  }
  /* calor: as chamas crescem com a sequência de presentes e apagam sozinhas */
  v.calor = Math.max(0, v.calor - dt / 38); fogo(n, v, dt, dobro); if (v.calor > .4 && R() < dt * 14 * v.calor) t.por({ x: M + X + R(-LARG / 2, LARG / 2), y: M + Y - ALTO / 2 - R(20), vx: R(-20, 20), vy: -R(90, 210), cor: (dobro ? FRIO : FOGO)[1 + (R() * 3 | 0)], luz: 1, r: R(3, 7), v: R(.8, 1.7), som: .15, bal: 36 });
  const c1 = Math.round(v.calor * 25) / 25; if (v.c1 !== c1) { v.c1 = c1; n.style.setProperty('--calor', c1); }
  /* tempo em dobro: raios correndo pela borda */
  if (dobro) { v.raio -= dt; if (v.raio <= 0) { v.raio = R(.05, .16); v.zig = Array.from({ length: 3 }, () => { const cima = R() < .5 ? -1 : 1; let x = R(-LARG / 2, LARG / 2 - 150); return Array.from({ length: 8 }, () => [M + X + (x += R(12, 34)), M + Y + cima * ALTO / 2 + R(-22, 22)]); }); } g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; for (const z of v.zig || []) for (const [cor, w] of [['#3fc6ff', 11], ['#ffffff', 3.5]]) { g.strokeStyle = cor; g.globalAlpha = cor === '#ffffff' ? .95 : .5; g.lineWidth = w; g.beginPath(); z.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.restore(); }
  /* último minuto: o tremor cresce e, nos dez finais, o número toma a tela */
  if (urg) { tr += .4 + urg ** 3 * 5 + (resta <= 10 ? 3 : 0); const k = 1 - resta % 1; if (k < .1 && v.bateu !== Math.ceil(resta)) { v.bateu = Math.ceil(resta); v.vs += .3 + urg * .9; } }
  v.vs += (-v.s * 520 - v.vs * 19) * dt; v.s += v.vs * dt; v.soco *= Math.exp(-dt * 7); tr = (tr + v.soco) * treme;
  corpo.style.transform = `translate(${R(-tr, tr).toFixed(1)}px,${R(-tr, tr).toFixed(1)}px) scale(${(1 + v.s).toFixed(4)})`; const quieto = !v.ad && !urg && !dobro && Math.abs(v.s) + Math.abs(v.vs) < .004 && v.soco < .1; t.calmo = quieto ? .03 : 0; t.manso = true; if (quieto && v.calor <= .02 && !v.quente) { corpo.style.transform = ''; return false; } return true;
}
function carimbo(n, t) { const e = h('b.carimbo', null, t); n.append(e); e.animate([{ transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(.97)', opacity: 1, offset: .16 }, { transform: 'translate(-50%,-50%)', offset: .24 }, { transform: 'translate(-50%,-50%)', opacity: 1, offset: .84 }, { transform: 'translate(-50%,-70%)', opacity: 0 }], 1900).onfinish = () => e.remove(); }
/* uma vez por segundo */
export function segundoVivo(n, c, m, resta) {
  const v = inicio(n), { o } = c, t = n._t, urg = m.rodando && resta > 0 && resta <= 60, s = Math.ceil(resta), pulou = n._visto !== undefined && Math.abs(resta - n._visto) > 3;
  if (!v.ad) { if (pulou && !n._recomeca) chegou(n, c, null, resta); else escrever(n, resta); } n._recomeca = 0; const p = n.querySelector('.pavio'); if (p) { const q = resta <= 0 ? 0 : (resta % 60 || 60) / 60; p.style.setProperty('--q', q.toFixed(4)); p.classList.toggle('parado', !m.rodando); } const r = n.querySelector('.rodape'); if (r) { const k = m.por?.moeda || 0, tx = k ? `1 moeda = ${k >= 60 && k % 60 === 0 ? k / 60 + (k === 60 ? ' minuto' : ' minutos') : String(k).replace('.', ',') + (k === 1 ? ' segundo' : ' segundos')}` : ''; txt(n, '.rodape', tx); r.hidden = !tx; }
  n.classList.toggle('vermelho', urg); const G = n.querySelector('.gigante'), dez = urg && s <= 10 && o.final !== false; n.classList.toggle('dez', dez); G.hidden = !dez;
  if (urg) { if (v.final !== s) { v.final = s; if (dez) { G.textContent = s; G.animate([{ transform: 'scale(1.9)', opacity: 0 }, { transform: 'scale(.97)', opacity: 1, offset: .2 }, { transform: 'scale(1)', offset: .3 }, { transform: 'scale(1)', opacity: 1, offset: .78 }, { transform: 'scale(.8)', opacity: 0 }], 960); v.soco = 5 + (10 - s) * 1.1; t.anel(M + X, M + Y, 330 + (10 - s) * 22, '#ff3b4e', 16 + (10 - s) * 2, .7); t.brasas(M + X, M + Y + 60, 300, 6 + (10 - s) * 2, ['#ff3b4e', '#ffb13d']); soar(c, S => { S.tique(0); S.impacto(s <= 3 ? 3 : 2); }, 170); } else if (s <= 30 || s % 5 === 0) soar(c, S => S.tique(s), 90); } } else v.final = -1;
  if (urg || v.calor > .02 || (m.dobro_ate || 0) > Date.now()) t.rodar();
}
/* zerou: o corpo estoura em pedaços e volta com o aviso de fim */
export function estourou(n, c) {
  const { o } = c, t = n._t, C = ['#ff3b4e', '#ffb13d', '#ffffff', o.cor], corpo = n.querySelector('.corpo'); for (let i = 0; i < 46; i++) { const x = R(-LARG / 2, LARG / 2), y = R(-ALTO / 2, ALTO / 2); t.por({ x: M + X + x, y: M + Y + y, vx: x * R(1.6, 3.6), vy: y * 4 - R(200, 760), cor: i % 4 ? o.fundo : C[i % 3], r: R(14, 34), gira: R(-10, 10), vira: R(2, 8), g: 1700, v: R(1.1, 1.9) }); }
  festejar(n, M + X, M + Y, C, 1.4); t.estouro(M + X, M + Y, 90, C, 1300); t.anel(M + X, M + Y, 640, '#ffb13d', 46, 1.2, .08); t.treme = 26; t.clarao = 1.3; t.corClarao = '#ffb13d'; corpo.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 0, transform: 'scale(.4)', offset: .45 }, { opacity: 1, transform: 'scale(1.08)', offset: .8 }, { opacity: 1, transform: 'none' }], 1300); n.querySelector('.fim').animate([{ transform: 'scale(4) ', opacity: 0 }, { transform: 'scale(4) ', opacity: 0, offset: .5 }, { transform: 'scale(.96)', opacity: 1, offset: .8 }, { transform: 'none', opacity: 1 }], 1500); soar(c, S => S.impacto(5)); t.rodar();
}
export const telaViva = (n, o) => brilhos(n, ...TAM(o));
export const limpar = n => { const e = n.querySelector('.chama'); e?.getContext('2d').clearRect(0, 0, GX, GY); n._v = null; n._visto = undefined; n._recomeca = 1; };
