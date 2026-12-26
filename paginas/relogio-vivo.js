/* O relógio que a live estica: o corpo é elástico, os algarismos rolam como hodômetro, o presente chega voando,
   o calor sobe com a chuva de presentes e o fim treme até estourar. Usado pelo formato "Vivo" da maratona. */
import { h, imagem, relogio, trocarFoto, txt } from './peca.js';
import { R, lim, vai, sai3 } from './emocao.js';
import { brilhos, festejar, pulo, soar, M } from './jogada.js';
const CASAS = [[360000, 10], [36000, 10], [3600, 10], [600, 6], [60, 10], [10, 6], [1, 10]], X = 410, Y = 236, LARG = 700, ALTO = 204, FOGO = ['#ff4a1c', '#ff8a24', '#ffc23d', '#fff0a8'], FRIO = ['#2f6bff', '#3fc6ff', '#aef1ff', '#ffffff'];
const RACHAS = ['M0 62 60 80 92 58 138 96 176 84', 'M700 128 640 112 604 140 560 118 528 132', 'M214 204 232 164 206 138 238 108', 'M470 0 456 38 486 60 468 92 500 110', 'M138 96 150 132 128 160', 'M560 118 548 78 574 50'];
const S = 'http://www.w3.org/2000/svg', svg = () => { const s = document.createElementNS(S, 'svg'); s.setAttribute('viewBox', `0 0 ${LARG} ${ALTO}`); s.setAttribute('class', 'rachas'); RACHAS.forEach((d, i) => { const p = document.createElementNS(S, 'path'); p.setAttribute('d', d); p.setAttribute('pathLength', 1); p.style.setProperty('--i', i); s.append(p); }); return s; };
export const TAM = o => [820, 424 + (o.quem ? 150 : 0)];
const mais = s => (s < 0 ? '−' : '+') + relogio(Math.abs(s));
export function criarVivo({ o }) {
  const casa = i => h('span.casa', { 'data-i': i }, h('span.fita', null, Array.from({ length: CASAS[i][1] + 1 }, (_, d) => h('b', null, d % CASAS[i][1])))), dois = () => h('i.dois', null, ':');
  return h('div.maratona.f-vivo', null, h('div.halo'), h('div.aviso.caixa', { hidden: true }, h('span.cara'), h('span.nome.corta'), h('span.mimo'), h('b.mais')),
    h('div.corpo', null, h('div.painel.caixa', null, h('i.brasa'), h('span.tit.corta'), h('div.dig', null, casa(0), casa(1), casa(2), dois(), casa(3), casa(4), dois(), casa(5), casa(6)), svg())), h('b.gigante', { hidden: true }), h('b.fim', { hidden: true }, 'Acabou!'),
    h('div.dobro', { hidden: true }, h('b')), h('div.pavio', null, h('i', null, h('u'))), o.rodape !== false && h('span.rodape'), o.quem && h('ol.tres'));
}
const inicio = n => n._v ||= { x: 0, vx: 0, bate: 0, soco: 0, calor: 0, casas: [], falta: 0, final: -1, raio: 0 };
/* escreve o tempo nas fitas. solto: rolando de verdade; senão, cada troca desce uma casa */
function escrever(n, s, solto) {
  const v = inicio(n); s = Math.max(0, solto ? s : Math.ceil(s - .02)); n._visto = s; const cem = s >= 360000; if (v.cem !== cem) { v.cem = cem; n.classList.toggle('cem-h', cem); }
  n.querySelectorAll('.casa').forEach((e, i) => { const [p, b] = CASAS[i], q = s / p, f = q % 1, x = Math.floor(q) % b + (solto ? (i === 6 ? f : Math.max(0, (f - .9) * 10)) : 0), fita = e.firstChild, antes = v.casas[i]; if (antes === x) return; v.casas[i] = x; fita.style.transform = `translateY(${-x * 100 / (b + 1)}%)`; if (solto) return; const de = antes === undefined ? x : antes < x && x === b - 1 ? b : antes; if (de !== x && Math.abs(de - x) < 3) fita.animate([{ transform: `translateY(${-de * 100 / (b + 1)}%)` }, { transform: `translateY(${-(x - .12) * 100 / (b + 1)}%)`, offset: .7 }, { transform: `translateY(${-x * 100 / (b + 1)}%)` }], { duration: 320, easing: 'cubic-bezier(.4,.1,.3,1)' }); });
}
export function chegou(n, c, u, resta) {
  const v = inicio(n), { o } = c, t = n._t, seg = u?.segundos ?? resta - (n._visto || 0), a = Math.abs(seg), junta = v.ad && u && v.ad.nome === u.nome, total = junta ? v.ad.seg + seg : seg, forca = lim((Math.log10(1 + a) - 1) / 3), C = [o.cor, o.cor2, '#ffffff'], av = n.querySelector('.aviso');
  if (o.quente !== false && seg > 0 && u) v.calor = Math.min(1, v.calor + .12 + forca * .34);
  v.ad = { t: 0, de: n._visto ?? resta - seg, dura: u ? 1.5 + forca * 2.4 : .7, seg: total, nome: u?.nome, forca, tira: seg < 0, cai: 0, n: u && seg > 0 ? Math.round(6 + forca * 22) : 0, C }; v.vx -= 1.1;
  if (u && o.motivo !== false) { av.hidden = false; clearTimeout(n._av); trocarFoto(av, '.cara', u); txt(av, '.nome', u.nome); txt(av, '.mais', mais(total)); av.classList.toggle('tira', seg < 0); const im = av.querySelector('.mimo'); if (im._s !== u.imagem) { im._s = u.imagem; im.replaceChildren(...u.imagem ? [imagem(u.imagem)] : []); } if (junta) pulo(av.querySelector('.mais'), 1.5, 360); else av.animate([{ transform: 'translateY(120px) scale(.3,.6)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.06,.95)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1)' }); n._av = setTimeout(() => { const f = av.animate([{ transform: 'none' }, { transform: 'translateY(90px) scale(.5)', opacity: 0 }], { duration: 340, easing: 'ease-in' }); f.onfinish = () => { av.hidden = true; }; }, v.ad.dura * 1000 + 1500); }
  if (forca > .45) soar(c, S => S.subida(v.ad.dura * .85, 3), 190); t.rodar();
}
/* moedas em arco, da placa até um algarismo */
function moeda(n, c, v) {
  const t = n._t, a = v.ad, l = v.casas.length, onde = 1 + (R() * (l - 1) | 0), e = n.querySelectorAll('.casa')[onde], x1 = M + X - LARG / 2 + e.offsetLeft + e.offsetWidth / 2, y1 = M + Y + 26, x0 = M + X + R(-190, 190), y0 = M + 58, T = R(.42, .62), g = 2300, vx = (x1 - x0) / T, vy = (y1 - y0) / T - g * T / 2;
  t.moedas(-999, 0, 1, 0); const p = t.p.at(-1); if (p) Object.assign(p, { x: x0, y: y0, vx, vy, g, v: T, t: 0, r: R(17, 27), freio: 0, vira: R(8, 14) });
  a.voando = [...(a.voando || []), { t: T, x: x1, y: y1, e }];
}
export function quadroVivo(n, c, g, dt, resta, m) {
  const v = inicio(n), t = n._t, { o } = c, a = v.ad, C = [o.cor, o.cor2, '#ffffff'], corpo = n.querySelector('.corpo'), treme = (o.tremor ?? 70) / 70, dobro = (m.dobro_ate || 0) > Date.now(), urg = m.rodando && resta <= 60 && resta > 0 ? 1 - resta / 60 : 0; let alvo = 0, tr = 0;
  if (a) {
    a.t += dt; const q = lim(a.t / a.dura), p = lim((q - .16) / .8), sobe = p * p * (3 - 2 * p); escrever(n, a.de + (resta - a.de) * sobe, true); alvo = a.tira ? -.14 * Math.sin(q * 3.14) : (q < .12 ? -.07 : (.05 + a.forca * .1) * Math.sin(lim((q - .12) / .8) * 2.6)); tr += a.forca * 5 * Math.sin(q * 3.14);
    while (a.n && a.cai < a.n * lim(q / .78)) { a.cai++; moeda(n, c, v); } if (a.voando) a.voando = a.voando.filter(b => { if ((b.t -= dt) > 0) return true; t.anel(b.x, b.y, 76, '#ffd45e', 9, .38); t.estouro(b.x, b.y, 5, ['#ffd45e', '#ffffff', C[0]], 300); v.soco += 5; v.vx += .22; pulo(b.e, 1.22, 260); if ((v.tom = (v.tom || 0) + 1) % 2) soar(c, S => S.passo(3 + v.tom / 2 % 12), 260); return false; });
    if (a.tira && R() < .5) t.brasas(M + X, M + Y, LARG / 2, 1, ['#ff3b4e', '#ff8a8a']);
    if (q >= 1) { v.ad = null; v.tom = 0; escrever(n, resta); v.vx += .8 + a.forca * 2.6; v.soco += 8 + a.forca * 14; n.querySelectorAll('.casa,.dois').forEach((e, i) => e.animate([{ transform: 'none' }, { transform: `translateY(-${14 + a.forca * 22}px) scale(1.1)`, offset: .35 }, { transform: 'none' }], { duration: 420, delay: i * 38, easing: 'ease-in-out' })); if (a.nome && !a.tira) { t.anel(M + X, M + Y, 300 + a.forca * 260, C[0], 14 + a.forca * 20, .8); t.estouro(M + X, M + Y, 18 + a.forca * 50 | 0, C, 520 + a.forca * 520); if (Math.abs(a.seg) >= 1800) { festejar(n, M + X, M + Y, C, 1); t.moedas(M + X, M + Y, 26, 1250); carimbo(n, mais(a.seg)); } soar(c, S => S.impacto(Math.abs(a.seg) >= 1800 ? 5 : a.forca > .4 ? 3 : 2)); } }
  }
  /* calor: brasas, chamas e, no alto, o corpo inteiro tremendo */
  v.calor = Math.max(0, v.calor - dt / 42); if (v.calor > .02) { const k = v.calor, F = dobro ? FRIO : FOGO, q = k * k * 190 * dt; for (let i = Math.floor(q + R()); i > 0; i--) { const lado = R() < .16, x = lado ? (R() < .5 ? -1 : 1) * LARG / 2 : R(-LARG / 2, LARG / 2), alto = .45 + .55 * Math.cos(x / LARG * 2.6); t.por({ x: M + X + x * (1 + v.x), y: M + Y + (lado ? R(-ALTO / 2, ALTO / 2) : -ALTO / 2 + 8), vx: R(-34, 34), vy: -R(90, 150 + 260 * k) * alto, cor: F[R() * 3 | 0], luz: 1, r: R(24, 42 + 42 * k), v: R(.35, .5 + .4 * k), som: .12, encolhe: 1, al: .85 }); } if (R() < dt * 16 * k) t.brasas(M + X, M + Y - ALTO / 2, LARG / 2, 1, F); if (k > .6) tr += (k - .6) * 7; }
  const c1 = Math.round(v.calor * 25) / 25; if (v.c1 !== c1) { v.c1 = c1; n.style.setProperty('--calor', c1); }
  /* tempo em dobro: raios correndo pela borda */
  if (dobro) { v.raio -= dt; if (v.raio <= 0) { v.raio = R(.05, .16); v.zig = Array.from({ length: 3 }, () => { const cima = R() < .5 ? -1 : 1; let x = R(-LARG / 2, LARG / 2 - 150); return Array.from({ length: 8 }, () => [M + X + (x += R(12, 34)), M + Y + cima * ALTO / 2 + R(-22, 22)]); }); } g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; for (const z of v.zig || []) for (const [cor, w] of [['#3fc6ff', 11], ['#ffffff', 3.5]]) { g.strokeStyle = cor; g.globalAlpha = cor === '#ffffff' ? .95 : .5; g.lineWidth = w; g.beginPath(); z.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); } g.restore(); }
  /* último minuto: o tremor cresce e, nos dez finais, o número toma a tela */
  if (urg) { tr += .4 + urg ** 3 * 5 + (resta <= 10 ? 3 : 0); const k = 1 - resta % 1; if (k < .3) v.bate = Math.max(v.bate, (1 - k / .3) * (.02 + urg * .05)); }
  v.vx += ((alvo - v.x) * 250 - v.vx * 8.5) * dt; v.x += v.vx * dt; v.x = Math.max(-.22, Math.min(.16, v.x)); v.bate *= Math.exp(-dt * 9); v.soco *= Math.exp(-dt * 7); tr = (tr + v.soco) * treme;
  corpo.style.transform = `translate(${R(-tr, tr).toFixed(1)}px,${(R(-tr, tr) + v.soco * .5).toFixed(1)}px) rotate(${(R(-tr, tr) * .09).toFixed(2)}deg) scale(${(1 + v.x + v.bate).toFixed(3)},${(1 - v.x * .75 + v.bate).toFixed(3)})`;
  const quieto = !v.ad && !urg && !dobro && Math.abs(v.x) + Math.abs(v.vx) < .004 && v.soco < .1; t.calmo = quieto && v.calor < .25 ? .06 : 0; t.manso = true; if (quieto && v.calor <= .02) { corpo.style.transform = ''; return false; } return true;
}
function carimbo(n, t) { const e = h('b.carimbo', null, t); n.append(e); e.animate([{ transform: 'translate(-50%,-50%) rotate(-24deg) scale(4)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(-6deg) scale(.9)', opacity: 1, offset: .16 }, { transform: 'translate(-50%,-50%) rotate(-6deg)', offset: .24 }, { transform: 'translate(-50%,-50%) rotate(-6deg)', opacity: 1, offset: .84 }, { transform: 'translate(-50%,-70%) rotate(-6deg) scale(1.2)', opacity: 0 }], 1900).onfinish = () => e.remove(); }
/* uma vez por segundo */
export function segundoVivo(n, c, m, resta) {
  const v = inicio(n), { o } = c, t = n._t, urg = m.rodando && resta > 0 && resta <= 60, s = Math.ceil(resta), pulou = n._visto !== undefined && Math.abs(resta - n._visto) > 3;
  if (!v.ad) { if (pulou && !n._recomeca) chegou(n, c, null, resta); else escrever(n, resta); } n._recomeca = 0; const p = n.querySelector('.pavio'), q = resta <= 0 ? 0 : (resta % 60 || 60) / 60; p.style.setProperty('--q', q.toFixed(4)); p.classList.toggle('parado', !m.rodando); const r = n.querySelector('.rodape'); if (r) { const k = m.por?.moeda || 0, tx = k ? `1 moeda = ${k >= 60 && k % 60 === 0 ? k / 60 + (k === 60 ? ' minuto' : ' minutos') : String(k).replace('.', ',') + (k === 1 ? ' segundo' : ' segundos')}` : ''; txt(n, '.rodape', tx); r.hidden = !tx; }
  n.classList.toggle('vermelho', urg); n.style.setProperty('--racha', urg ? Math.min(1, (60 - resta) / 45).toFixed(2) : 0); const G = n.querySelector('.gigante'), dez = urg && s <= 10 && o.final !== false; n.classList.toggle('dez', dez); G.hidden = !dez;
  if (urg) { if (v.final !== s) { v.final = s; if (dez) { G.textContent = s; G.animate([{ transform: 'scale(3.4)', opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: .24 }, { transform: 'scale(1.03)', offset: .36 }, { transform: 'scale(1)', opacity: 1, offset: .8 }, { transform: 'scale(.86)', opacity: .75 }], 960); v.soco += 9 + (10 - s) * 1.6; t.anel(M + X, M + Y, 330 + (10 - s) * 22, '#ff3b4e', 16 + (10 - s) * 2, .7); t.brasas(M + X, M + Y + 60, 300, 6 + (10 - s) * 2, ['#ff3b4e', '#ffb13d']); soar(c, S => { S.tique(0); S.impacto(s <= 3 ? 3 : 2); }, 170); } else if (s <= 30 || s % 5 === 0) soar(c, S => S.tique(s), 90); } } else v.final = -1;
  if (urg || v.calor > .02 || (m.dobro_ate || 0) > Date.now()) t.rodar();
}
/* zerou: o corpo estoura em pedaços e volta com o aviso de fim */
export function estourou(n, c) {
  const { o } = c, t = n._t, C = ['#ff3b4e', '#ffb13d', '#ffffff', o.cor], corpo = n.querySelector('.corpo'); for (let i = 0; i < 46; i++) { const x = R(-LARG / 2, LARG / 2), y = R(-ALTO / 2, ALTO / 2); t.por({ x: M + X + x, y: M + Y + y, vx: x * R(1.6, 3.6), vy: y * 4 - R(200, 760), cor: i % 4 ? o.fundo : C[i % 3], r: R(14, 34), gira: R(-10, 10), vira: R(2, 8), g: 1700, v: R(1.1, 1.9) }); }
  festejar(n, M + X, M + Y, C, 1.4); t.estouro(M + X, M + Y, 90, C, 1300); t.anel(M + X, M + Y, 640, '#ffb13d', 46, 1.2, .08); t.treme = 26; t.clarao = 1.3; t.corClarao = '#ffb13d'; corpo.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 0, transform: 'scale(.4)', offset: .45 }, { opacity: 1, transform: 'scale(1.08)', offset: .8 }, { opacity: 1, transform: 'none' }], 1300); n.querySelector('.fim').animate([{ transform: 'scale(4) rotate(14deg)', opacity: 0 }, { transform: 'scale(4) rotate(14deg)', opacity: 0, offset: .5 }, { transform: 'scale(.9) rotate(-5deg)', opacity: 1, offset: .8 }, { transform: 'rotate(-5deg)', opacity: 1 }], 1500); soar(c, S => S.impacto(5)); t.rodar();
}
export const telaViva = (n, o) => brilhos(n, ...TAM(o));
export const limpar = n => { n._v = null; n._visto = undefined; n._recomeca = 1; };
