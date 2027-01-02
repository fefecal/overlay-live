import { encaixa, h, num, txt, foto, nomePresente } from '../peca.js';
import { estilos, FAMILIAS } from '../familias.js';
import { Tela, TEMPOS, R, lim, vai, sai3, ent3, mola, passa, nivel, paleta, buscar, caixaPresente, hexa, luz } from '../emocao.js';
import * as Som from '../som-cena.js';
import { GRANDES, durou, marcoGrande, alvoDo, marcosDe, comecar, desenhar, musicar } from '../marcos.js';
import { ensaiar } from '../ensaio.js';
import { marcoSocial, comecarSocial, carregarArte } from '../marcos-social.js';
import { bauAtras, bauFrente, cadeado } from '../bau.js';
import { grandes } from '../cenas-grandes.js';
import { novas } from '../cenas-novas.js';
import { reais } from '../cenas-reais.js';
import { tres } from '../cenas-tres.js';
import { noPrazo, preparo, ESPERA, PACIENCIA } from '../placa.js';
/* O palco dos alertas. Quem decide a cena, o texto, o som e a duração é o alerta que chega:
     { id, tipo, nome, foto, presente, imagem, imagem_propria, quantidade, moedas, nivel, fim, estilo (a cena), texto, som, volume, opcoes }
   som vazio = som feito em som-cena.js; 'nenhum' = mudo. c.toca (0 a 100) diz se esta página é a que toca.
   Mesmo id outra vez = combo: o presente cresce no lugar, o som sobe um tom e os marcos estouram.
   Cada cena desenha três tempos: tensão (0 a Ti), clímax (Ti) e saída (x de 0 a 1). */
const X = 540, Y = 410, SAI = .75;
const cores = s => [s.C[0], s.C[1], '#ffffff'];
const raioSol = (T, s, t, y = Y, al = 1) => { const v = sai3(vai(t, s.Ti, s.Ti + .5)) * (1 - s.x) * al; T.brilho(X, y, s.tam * 1.15, s.C[0], .55 * v); if (s.n > 1) { T.raios(X, y, s.tam * (1 + s.n * .14), s.C[0], t * .35, .34 * v * Math.min(1, s.n / 3), 14); s.n > 2 && T.raios(X, y, s.tam * (1.2 + s.n * .1), s.C[1], -t * .22, .22 * v, 9); } };
const solto = (s, t) => Math.sin((t - s.Ti) * 2.1) * 11 * vai(t, s.Ti + .5, s.Ti + 1.2);
function estoura(T, s, x = X, y = Y) { // o clímax, igual em força para todas as cenas
  const { n, q } = s, c = cores(s); T.cx = x; T.cy = y; T.corClarao = s.C[0]; T.clarao = Math.max(T.clarao, [.12, .3, .55, .85, 1][n - 1] * s.clarao); T.treme = [0, 5, 13, 24, 38][n - 1] * s.tremor;
  for (let i = 0; i < [1, 1, 2, 3, 4][n - 1]; i++) T.anel(x, y, 240 + n * 75 + i * 70, i % 2 ? s.C[1] : s.C[0], 6 + n * 4, .55 + n * .07, i * .11); T.estouro(x, y, [12, 28, 60, 110, 160][n - 1] * q, c, 380 + n * 170); if (n > 2) T.moedas(x, y, [0, 0, 14, 34, 60][n - 1] * q, 800 + n * 90); if (n > 3) T.papeis(x, y, 60 * q, [...c, s.cor], 1250);
}
const inteiro = (T, s, t, o = {}) => T.figura(s.im, o.x ?? X, (o.y ?? Y) + solto(s, t), s.tam * (o.k ?? 1) * (T.objeto ? .8 : 1) * (1 + s.pulso * .22), { ...o, ang: (o.ang || 0) + s.pulso * .1 * (s.bate % 2 ? 1 : -1), branco: Math.max(o.branco || 0, s.pulso * .7) });
/* as cenas em 3D quando não há placa de vídeo */
const antigas = {
  estilhaco: { nome: 'Estilhaço', frase: 'Os pedaços voltam, montam e explodem', quadro(T, s, t) {
    const N = 8, w = s.tam / N, { g } = T, im = s.im, iw = im.width / N, ia = im.height / N, k = s.tam / Math.max(im.width, im.height), lw = iw * k, la = ia * k; s.peca ||= Array.from({ length: N * N }, (_, i) => { const a = R(6.28); return { a, d: R(420, 780), g: R(-7, 7), at: R(.45), vx: Math.cos(a) * R(300, 900), vy: Math.sin(a) * R(300, 900) - 300, i: i % N, j: i / N | 0 }; }); const p = vai(t, 0, s.Ti);
    if (t < s.Ti || s.x) { if (t < s.Ti) T.brilho(X, Y, s.tam * p, s.C[0], p * .8); for (const o of s.peca) { const q = t < s.Ti ? ent3(vai(p, o.at, .55 + o.at)) : 1, z = s.x * SAI, x = X + (o.i - N / 2 + .5) * lw, y = Y + (o.j - N / 2 + .5) * la; g.save(); g.globalAlpha = t < s.Ti ? .25 + .75 * q : 1 - s.x; if (t < s.Ti) { g.translate(passa(X + Math.cos(o.a + (1 - q) * 1.6) * o.d, x, q), passa(Y + Math.sin(o.a + (1 - q) * 1.6) * o.d, y, q)); g.rotate((1 - q) * o.g); } else { g.translate(x + o.vx * z, y + o.vy * z + 900 * z * z); g.rotate(o.g * z * 1.6); } g.drawImage(im, o.i * iw, o.j * ia, iw, ia, -lw / 2, -la / 2, lw + .6, la + .6); g.restore(); } if (s.x) s.uma('quebra', 0, () => { T.estouro(X, Y, 20 * s.n * s.q, cores(s), 800); T.anel(X, Y, 420, s.C[0], 20, .5); T.treme = 6 * s.tremor; }); return; }
    raioSol(T, s, t); inteiro(T, s, t, { k: 1 + .3 * Math.exp(-(t - s.Ti) * 7), branco: 1 - vai(t, s.Ti, s.Ti + .5) });
  } },
};
const asNovas = novas({ cores, raioSol, inteiro, X, Y }), asReais = reais({ inteiro });
const asGrandes = grandes({ cores, raioSol, inteiro, X, Y }); antigas.fenix = asGrandes.fenix; /* sem placa de vídeo, a fênix usa o desenho antigo */
export const CENAS = {
  toque: { nome: 'Toque', frase: 'Rápida, para presente pequeno', quadro(T, s, t) {
    const e = mola(vai(t, s.Ti * .3, s.Ti * .3 + .55)), p = vai(t, 0, s.Ti); s.uma('sobe', 0, () => T.brasas(X, Y + 170, 60, 8 * s.q, cores(s)));
    raioSol(T, s, t, Y, .8); inteiro(T, s, t, { y: Y + 260 * (1 - sai3(p)) - s.x * 60, k: Math.max(0, e) * (1 - ent3(s.x)), ang: (1 - p) * -.7 });
  } },
  cometa: { nome: 'Cometa', frase: 'Cai do céu, bate e a tela treme', quadro(T, s, t, dt) {
    const p = vai(t, 0, s.Ti) ** 2, c = cores(s);
    if (t < s.Ti) { const m = vai(t, 0, .3); T.g.save(); T.g.globalAlpha = .7 * m; T.g.strokeStyle = s.C[0]; T.g.lineWidth = 5; T.g.setLineDash([34, 22]); T.g.lineDashOffset = -t * 160; T.g.beginPath(); T.g.ellipse(X, Y, passa(430, 90, p), passa(430, 90, p), 0, 0, 7); T.g.stroke(); T.g.restore(); const x = passa(1110, X, p), y = passa(-120, Y, p ** 1.15); T.treme = p * s.n * 2.2 * s.tremor; T.brilho(X, Y, 330 * p, s.C[0], p * .7); for (let i = 0; i < 1 + s.n; i++) T.por({ x: x + R(-26, 26), y: y + R(-26, 26), vx: R(80, 340), vy: -R(80, 340), cor: c[i % 3], ...(i % 2 ? { risco: .06, r: R(3, 8) } : { luz: 1, r: R(18, 48), encolhe: 1 }), v: R(.3, .8) }); T.brilho(x, y, 190, s.C[0], 1); T.brilho(x, y, 90, '#ffffff', 1); return T.figura(s.im, x, y, s.tam * .42, { ang: t * 9, branco: .8 }); }
    s.uma('chao', s.Ti, () => { T.brasas(X, Y + 120, 330, 24 * s.n * s.q, c); T.anel(X, Y + s.tam * .5, 620, s.C[0], 30, .9, 0, .22); });
    raioSol(T, s, t); if (s.x) { const f = s.x < .3 ? -40 * (s.x / .3) : 1100 * ent3((s.x - .3) / .7); s.x > .3 && T.por({ x: X + R(-40, 40), y: Y - f + 60, vy: R(200, 500), cor: c[s.k % 3], luz: 1, r: R(20, 50), encolhe: 1, v: .6 }); return inteiro(T, s, t, { y: Y - f, sx: s.x < .3 ? 1 + s.x * .5 : .86, sy: s.x < .3 ? 1 - s.x * .5 : 1.2 }); }
    const m = mola(vai(t, s.Ti, s.Ti + .75)), a = Math.exp(-(t - s.Ti) * 7) * Math.sin((t - s.Ti) * 22) * .35; inteiro(T, s, t, { k: passa(.55, 1, m), sx: 1 + a, sy: 1 - a, branco: 1 - vai(t, s.Ti, s.Ti + .3) });
  } },
  bau: { nome: 'Baú', frase: 'Bate por dentro, a tranca estoura e o presente sobe na luz', quadro(T, s, t, dt) {
    /* cai pesado; três batidas de dentro, cada uma mais forte; a tranca racha e voa; a tampa vira e o presente sobe girando */
    const { g } = T, yB = 596, p = vai(t, 0, s.Ti), c = cores(s), cor = s.C[0], K = (1.04 + s.n * .05) * (1 - ent3(vai(s.x, .72, 1))), pousa = .2, cai = ent3(vai(p, 0, pousa)), bat = [.34, .56, .76], larg = .16;
    const golpe = bat.reduce((m, q, i) => { const d = (p - q) / larg; return d >= 0 && d < 1 ? (1 - d) ** 2 * (.45 + i * .3) : m; }, 0), lado = p < bat[1] ? -1 : p < bat[2] ? 1 : -1, fim = ent3(vai(p, .86, 1)), solta = t >= s.Ti, u = t - s.Ti, abre = solta ? sai3(vai(u, 0, .34)) * (1 - ent3(vai(s.x, .42, .66))) : 0;
    s.uma('chao', s.Ti * pousa, () => { T.treme = (8 + s.n * 2) * s.tremor; T.anel(X, yB + 170, 430, cor, 16, .5, 0, .2); for (let i = 0; i < 14 * s.q; i++) T.por({ x: X + R(-190, 190), y: yB + 165, vx: R(-260, 260), vy: -R(20, 130), cor: '#b9a48c', luz: 1, r: R(16, 40), al: .35, v: R(.4, .9), freio: 3 }); s.mudo || Som.impacto(1); });
    bat.forEach((q, i) => s.uma('bate' + i, s.Ti * q, () => { T.treme = (5 + i * 5 + s.n) * s.tremor; T.estouro(X, yB + 20, 6 + i * 6 * s.q, c, 300 + i * 160); for (let k = 0; k < 5 + i * 4; k++) T.por({ x: X + R(-165, 165), y: yB - 8, vx: R(-90, 90), vy: -R(160, 420), cor: c[k % 3], risco: .06, r: R(3, 6), v: R(.25, .5) }); s.mudo || Som.passo(2 + i * 3); }));
    const vaza = Math.max(golpe, fim * 1.1, vai(p, bat[2], 1) * .35), brilha = solta ? 1 - s.x : vaza;
    if (brilha > .02) { g.save(); g.globalCompositeOperation = 'lighter'; const al = solta ? .8 * brilha * (1 + .08 * Math.sin(t * 9)) : .5 * vaza, topo = solta ? 20 : 300, l = solta ? passa(20, 210, sai3(vai(u, 0, .5))) : 10; for (const [w, a, k] of [[160, al * .32, cor], [138, al * .32, cor], [114, al * .34, cor], [88, al * .34, s.C[1]], [62, al * .34, s.C[1]], [38, al * .34, '#ffffff'], [18, al * .3, '#ffffff']]) { const d = g.createLinearGradient(0, yB, 0, topo); d.addColorStop(0, hexa(k, a)); d.addColorStop(.6, hexa(k, a * .35)); d.addColorStop(1, hexa(k, 0)); g.fillStyle = d; g.beginPath(); g.moveTo(X - w * K, yB - 10); g.lineTo(X - w - l, topo); g.lineTo(X + w + l, topo); g.lineTo(X + w * K, yB - 10); g.fill(); } g.restore(); }
    if (solta) { raioSol(T, s, t, Y - 40, .9); if (!s.x && s.k % 3 === 0) T.por({ x: X + R(-130, 130), y: yB - 20, vx: R(-50, 50), vy: -R(180, 520), cor: c[s.k % 3], luz: 1, r: R(5, 14), v: R(.7, 1.4), som: .1, bal: 50 }); }
    const y0 = yB - (1 - cai) * 860, ama = p < pousa ? 1 : 1 - .16 * Math.exp(-(t - s.Ti * pousa) * 9) * Math.cos((t - s.Ti * pousa) * 26), pula = golpe * 16 + (solta ? Math.max(0, Math.sin(vai(u, 0, .3) * 3.14)) * 20 : 0), op = { abre, fresta: solta ? 0 : Math.min(1, golpe + fim * .5), luz: brilha, trinca: vai(p, bat[0], .98), tranca: solta ? 0 : 1, golpe: golpe * lado };
    const bau = f => { g.save(); g.translate(X + (fim && !solta ? R(-1, 1) * 9 * fim : 0), y0 + 168 * K - pula); g.rotate(golpe * lado * .03); g.scale(K / Math.sqrt(ama), K * ama); g.translate(0, -168); f(g, cor, op); g.restore(); };
    s.uma('tranca', s.Ti, () => { const cd = cadeado(); s.voa = { x: X, y: yB + 30, vx: R(260, 420) * (Math.random() < .5 ? -1 : 1), vy: -980, a: 0, im: cd }; for (let i = 0; i < 16 * s.q; i++) T.por({ x: X, y: yB + 40, vx: R(-700, 700), vy: -R(200, 1000), cor: i % 2 ? '#f3cf7a' : '#8a5a1b', r: R(5, 11), gira: R(-14, 14), g: 1800, v: R(.7, 1.3) }); });
    bau(bauAtras); if (solta) { const q = vai(u, .06, .95), e = mola(q), sai = ent3(vai(s.x, 0, .45)), gira = (1 - sai3(q)) * 6.283; if (sai < 1) inteiro(T, s, t, { y: passa(yB - 30, Y - 80, e) + sai * 260, k: passa(.18, .94, Math.min(1.08, e)) * (1 - sai * .85), sx: Math.abs(Math.cos(gira)) < .12 ? .12 : Math.cos(gira), branco: (1 - vai(u, .1, .6)) }); } bau(bauFrente);
    if (s.voa) { const v = s.voa; v.vy += 2400 * dt; v.x += v.vx * dt; v.y += v.vy * dt; v.a += dt * 13; if (v.y < 1200) { g.save(); g.translate(v.x, v.y); g.rotate(v.a); g.drawImage(v.im, -48, -56, 96, 115); g.restore(); } else s.voa = null; }
    s.x > .64 && s.uma('fecha', 0, () => { T.treme = 11 * s.tremor; T.anel(X, yB + 165, 330, cor, 12, .4, 0, .2); T.brasas(X, yB, 160, 8, c); s.mudo || Som.impacto(1); });
  }, centro: 560 },
  portal: { nome: 'Portal', frase: 'Um anel de energia abre e puxa tudo', quadro(T, s, t) {
    const { g } = T, p = vai(t, 0, s.Ti), c = cores(s), fx = ent3(s.x), r = (sai3(p) * (170 + s.tam * .28) + Math.max(0, mola(vai(t, s.Ti, s.Ti + .7))) * 40) * (1 - fx) + s.pulso * 26, giro = t * 2 + ent3(p) * 9 + s.x * 9; s.uma('suga', 0, () => T.suga(X, Y, 34 * s.n * s.q, c, 600, s.Ti)); if (s.x) s.uma('volta', 0, () => T.suga(X, Y, 14 * s.n * s.q, c, 460, SAI));
    if (r > 2 && !T.objeto) { T.brilho(X, Y, r * 1.5, s.C[0], .6 * (p + .2)); g.save(); g.globalAlpha = .62 * p; g.fillStyle = '#05060d'; g.beginPath(); g.arc(X, Y, r * .97, 0, 7); T.limpo || g.fill(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { g.globalAlpha = .4 + .6 * p; g.strokeStyle = c[i % 3]; g.lineWidth = (3 + (i % 3) * 5) * (1 + s.pulso); const a = giro * (i % 2 ? 1 : -.7) + i * 1.9; g.beginPath(); g.ellipse(X, Y, Math.max(0, r + Math.sin(t * 5 + i) * 11), Math.max(0, r + Math.cos(t * 4 + i * 2) * 11), 0, a, a + 1 + (i % 4) * .5); g.stroke(); } g.restore(); if (t > s.Ti && R() < .3) { const a = R(6.28); T.por({ x: X + Math.cos(a) * r, y: Y + Math.sin(a) * r, vx: -Math.sin(a) * 220, vy: Math.cos(a) * 220, cor: c[s.k % 3], luz: 1, r: R(8, 20), v: .9 }); } }
    const k = t < s.Ti ? ent3(p) * .5 : passa(.5, 1, mola(vai(t, s.Ti, s.Ti + .7))); inteiro(T, s, t, { k: k * (1 - fx), ang: (1 - p) * 5 + fx * 7, branco: t < s.Ti ? 1 : 1 - vai(t, s.Ti, s.Ti + .4) }); if (s.x > .93) s.uma('fim', 0, () => { T.anel(X, Y, 300, s.C[0], 20, .4); T.estouro(X, Y, 16, c, 380); });
  } },
  palco: { nome: 'Palco', frase: 'Holofotes procuram e param no presente', quadro(T, s, t) {
    const { g } = T, p = vai(t, 0, s.Ti), chao = 640, n = s.n > 3 ? 4 : s.n > 1 ? 3 : 2, trava = ent3(vai(p, .45, 1)); g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { const some = 1 - vai(s.x, i / n * .7, i / n * .7 + .18), li = vai(t, i * s.Ti * .1, i * s.Ti * .1 + .1) * some; if (li < .02) continue; const x0 = passa(110, 970, n > 1 ? i / (n - 1) : .5), alvo = passa(X + Math.sin(t * 3.4 + i * 2.2) * 430, X, trava), cor = i % 2 ? s.C[1] : s.C[0], d = g.createLinearGradient(0, -40, 0, chao); d.addColorStop(0, hexa(cor, .62 * li)); d.addColorStop(1, hexa(cor, .1 * li)); g.fillStyle = d; g.beginPath(); g.moveTo(x0 - 16, -40); g.lineTo(x0 + 16, -40); g.lineTo(alvo + 170, chao); g.lineTo(alvo - 170, chao); g.fill(); g.globalAlpha = .4 * li; g.fillStyle = cor; g.beginPath(); g.ellipse(alvo, chao, 172, 34, 0, 0, 7); g.fill(); g.globalAlpha = 1; } g.restore();
    for (let i = 0; i < 26; i++) { const li = Math.max(0, Math.sin(t * (3 + i % 5) + i * 1.7)) ** 6 * vai(t, .1, .5) * (1 - s.x); T.brilho((i * 197) % 1080, chao + 36 + (i * 53) % 70, 26, '#ffffff', li); }
    const q = vai(p, .72, 1), y = t < s.Ti ? passa(-300, Y + 40, ent3(q)) : Y + 40, a = t >= s.Ti ? Math.exp(-(t - s.Ti) * 6) * Math.cos((t - s.Ti) * 17) * .24 : -.1 * q; s.uma('lados', s.Ti, () => { T.papeis(60, chao, 16 * s.n * s.q, [...cores(s), s.cor], 1300, .5); T.papeis(1020, chao, 16 * s.n * s.q, [...cores(s), s.cor], 1300, .5); T.anel(X, chao, 460, '#ffffff', 16, .6, 0, .2); });
    if (t >= s.Ti) raioSol(T, s, t, Y + 40, .7); q > 0 && inteiro(T, s, t, { y, sx: 1 + a, sy: 1 - a, al: 1 - vai(s.x, .7, 1), k: 1 - .15 * ent3(s.x) });
  } },
  coroa: { nome: 'Coroação', frase: 'A pessoa vira a estrela da live', quadro(T, s, t) {
    const { g } = T, p = vai(t, 0, s.Ti), c = cores(s), rF = .1 + (118 + s.n * 9) * sai3(vai(t, 0, .5)) * (1 + s.x * .5) * (1 + s.pulso * .06), al = 1 - ent3(s.x), y = Y + 50 + (1 - sai3(vai(t, 0, .5))) * 260; T.brilho(X, y, rF * 2.4, s.C[0], .5 * al * p); raioSol(T, s, t, y);
    const L = 13, f = sai3(vai(t, s.Ti, s.Ti + 1)); for (let l = -1; l < 2; l += 2) for (let i = 0; i < L; i++) { const q = vai(f, i / L, (i + 1) / L); if (!q) continue; const a = 1.5708 + l * (.22 + i * .165), rr = rF + 44; g.save(); g.globalAlpha = al * q; g.translate(X + Math.cos(a) * rr, y + Math.sin(a) * rr); g.rotate(a + l * 1.05 + (l < 0 ? 3.14 : 0)); g.scale(q, q); g.fillStyle = i % 2 ? '#f4c95a' : '#d99a24'; g.beginPath(); g.ellipse(0, -13, 11, 27, 0, 0, 7); g.fill(); g.restore(); }
    g.save(); g.globalAlpha = al; g.beginPath(); g.arc(X, y, rF, 0, 7); g.fillStyle = s.C[0]; g.fill(); g.clip(); if (s.foto) { const m = Math.min(s.foto.width, s.foto.height); g.drawImage(s.foto, (s.foto.width - m) / 2, (s.foto.height - m) / 2, m, m, X - rF, y - rF, rF * 2, rF * 2); } else { g.fillStyle = '#fff'; g.font = `800 ${rF}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((s.a.nome || '?')[0].toUpperCase(), X, y); } g.restore(); g.save(); g.globalAlpha = al; g.lineWidth = 10; g.strokeStyle = '#f4c95a'; g.beginPath(); g.arc(X, y, rF + 5, 0, 7); g.stroke(); g.restore();
    const topo = y - rF - s.tam * .17; if (t < s.Ti) { const a = -1.57 + ent3(p) * 18.85 + t, r = passa(480, rF + s.tam * .17, p), x = X + Math.cos(a) * r, yy = y + Math.sin(a) * r * passa(.55, 1, p); for (let i = 0; i < 2 + s.n / 2; i++) T.por({ x: x + R(-14, 14), y: yy + R(-14, 14), cor: c[i % 3], luz: 1, r: R(12, 34), encolhe: 1, v: R(.3, .8) }); T.figura(s.im, x, yy, s.tam * .42, { ang: t * 5 }); } else inteiro(T, s, t, { y: topo - s.x * 160, k: passa(.9, .52, mola(vai(t, s.Ti, s.Ti + .6))), al });
  }, centro: 300 },
  ...asNovas, ...asGrandes,
  ...asReais, ...tres({ cores, raioSol, inteiro, X, Y }, () => CENAS, antigas, { ...asNovas, ...asGrandes, ...asReais }),
};
const caraRedonda = im => { const c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d'); g.beginPath(); g.arc(120, 120, 118, 0, 7); g.clip(); const m = Math.min(im.width, im.height); g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 240, 240); g.beginPath(); g.arc(120, 120, 114, 0, 7); g.lineWidth = 12; g.strokeStyle = '#fff'; g.stroke(); return c; };
export const frase = (t, a) => String(t || '').replace(/\{(\w+)\}/g, (_, k) => ({ presente: nomePresente(a.presente), nome: a.nome, quantidade: num(a.quantidade), moedas: num(a.moedas), valor: a.valor || '', curtidas: num(a.curtidas) })[k] ?? '');
/* Pix em faixa clara: um bloco de cor com o desenho, a frase numa linha e o que a pessoa escreveu embaixo. Serve aos dois overlays de alerta */
const SELO_PIX = '<svg viewBox="0 0 64 64" fill="none" stroke="#fff" stroke-width="6.5" stroke-linejoin="round"><path d="M32 7 57 32 32 57 7 32Z"/><path d="M32 24 40 32 32 40 24 32Z" fill="#fff" stroke-width="3"/></svg>';
export const cartaDe = a => {
  const frasear = frase(a.texto, a), im = a.imagem_propria, bloco = h('span.fx-bloco', null, im && h('img', { src: im, alt: '' })); if (!im) bloco.innerHTML = SELO_PIX;
  const letras = [...`${a.nome} ${frasear} ${a.valor || ''}`].length, f = h('div.fx', { style: `--fx:${/^#[0-9a-f]{6}$/i.test(a.opcoes?.cor) ? a.opcoes.cor : '#1b2c56'};--tl:${Math.min(1, Math.max(.52, 21 / letras))}` }, bloco,
    h('div.fx-dizer', null, h('p.fx-frase', null, h('b', null, a.nome), ' ', h('span', null, frasear), a.valor && [' ', h('em', null, a.valor)]), a.mensagem && h('p.fx-msg' + (a.mensagem.length > 110 ? '.longa' : ''), null, a.mensagem)));
  return [f];
};
export default {
  semCaixa: true, semTarja: true, forma: { porte: 'medio', caixa_t: true, fotos: false, escurece: 0 },
  nome: 'Palco de alertas', grupo: 'Alertas', tamanho: [1080, 1080], usa: ['alerta', 'toca'], somProprio: true, resumo: 'A animação de cada presente, do toque rápido à coroação, conforme os seus alertas.',
  estilos: estilos(),
  opcoes: [
    { id: 'cena', nome: 'Animação', tipo: 'escolha', itens: [['auto', 'Conforme a página Alertas'], ...Object.entries(CENAS).map(([k, c]) => [k, 'Sempre: ' + c.nome])], padrao: 'auto' }, { id: 'quais', nome: 'Mostrar', tipo: 'escolha', itens: [['tudo', 'Todos os alertas'], ['presente', 'Só presentes'], ['outros', 'Tudo menos presentes']], padrao: 'tudo' },
    { id: 'cartao', nome: 'Cartão com o nome de quem mandou', tipo: 'liga', padrao: true }, { id: 'cartao_100k', nome: 'Cartão também no maior combo', tipo: 'liga', padrao: false, se: o => o.cartao !== false },
    { id: 'moedas', nome: 'Contar as moedas', tipo: 'liga', padrao: true }, { id: 'fotos', nome: 'Mostrar foto da pessoa', tipo: 'liga', padrao: true }, { id: 'coresdele', nome: 'Usar as cores do próprio presente', tipo: 'liga', padrao: true }, { id: 'escurece', nome: 'Escurecer o fundo nos grandes', tipo: 'faixa', min: 0, max: 100, padrao: 55, unidade: '%' },
    { id: 'peso', nome: 'Cenas em 3D', tipo: 'escolha', itens: [['normal', 'Qualidade normal'], ['baixo', 'Baixo desempenho']], padrao: 'normal' }, { id: 'quanto', nome: 'Partículas', tipo: 'faixa', min: 20, max: 150, padrao: 100, unidade: '%' }, { id: 'tremor', nome: 'Tremor da tela', tipo: 'faixa', min: 0, max: 150, padrao: 100, unidade: '%' }, { id: 'clarao', nome: 'Clarão', tipo: 'faixa', min: 0, max: 100, padrao: 60, unidade: '%' },
  ],
  criar(c) {
    const n = h('div.momento', null, h('div.dizer.caixa', { hidden: true }, h('span.cara'), h('div.dados', null, h('b.nome'), h('span.acao.corta')), h('b.moedas')), h('div.recado', { hidden: true }), h('div.carta', { hidden: true }), h('div.combo', { hidden: true }, h('b'), h('small', null, 'combo')));
    /* nos temas desenhados as moedas ficam na linha do presente, embaixo do nome */ if (FAMILIAS[c.estilo]?.tinta && c.estilo !== 'metalico') n.querySelector('.dados').append(n.querySelector('.moedas'));
    n._t = new Tela(1080, 1080, (g, dt) => n._s ? quadro(n, c, dt) : false); n._t.borda = 130; n.prepend(n._t.el); return n;
  },
  pintar(n, c) { n._c = c; if (n._s) n._s.cor = c.o.cor; },
  /* Presente nunca é cortado: sai quando a animação dele termina, mesmo que a página tenha demorado a montar a cena. O que chega depois
     espera esse resto. Só sai antes se a pessoa apertar para pular (pulado) */
  alerta(n, c, a) {
    const s = n._s, fila = n._fila ||= [], resta = s?.grande ? durou(s.grande) - s.grande.t : 0; /* o marco grande sempre termina */ if (!a) { if (s && !s.x && !termina(s)) s.fim = s.t + resta; return; }
    const k = fila.findIndex(p => p.a.id === a.id);
    if (a.saindo) { if (k >= 0 && a.pulado) fila.splice(k, 1); if (s?.a.id === a.id) s.saiu = true; if (s?.a.id === a.id && !s.x && (a.pulado || !termina(s))) { s.fim = Math.min(s.fim, s.t) + (a.pulado ? 0 : resta); s.pulou = a.pulado; } return; }
    if (s && s.a.id === a.id) { if (!!a.so_som !== !!s.a.so_som) soSom(n, s, a); if (a.som === 'nenhum' && !s.mudo) { s.mudo = true; s.som = null; s.a.som = a.som; Som.calar(.1, a.id); } const subiu = a.quantidade > (s.a.quantidade || 1); if (subiu) bate(n, c, s, a); if (a.fim && (subiu || !termina(s))) s.fim = Math.max(termina(s) ? s.fim : 0, s.t + (a.fim + s.atraso - Date.now()) / 1000 - SAI, s.t + (s.grande ? durou(s.grande) - s.grande.t : 0)); return; }
    if ((c.o.quais === 'presente' && a.tipo !== 'presente') || (c.o.quais === 'outros' && a.tipo === 'presente')) return;
    if (k >= 0) { const era = fila[k].a, igual = (a.quantidade || 1) <= (era.quantidade || 1); /* o fim só muda com o combo: a espera da cena já é contada aqui */ fila[k].a = { ...era, ...a, ...(igual && era.fim && { fim: era.fim }) }; return; }
    if (s && !(s.x >= 1) && (!firme(s) || mesmo(s.a, a))) Som.calar(.05, a.id); /* um alerta que toma o lugar de outro leva o som dele embora */
    for (let i = fila.length; i--;) if (!fica(fila[i].a) || fila[i].a.teste || preparo.painel || mesmo(fila[i].a, a)) fila.splice(i, 1);
    fila.push({ a, chegou: Date.now() }); n._andando ||= andar(n, c).catch(console.error).finally(() => { n._andando = null; });
  },
  ocupada: n => !!(n._fila?.length || n._s && termina(n._s)),
  largar(n) { n._t.largar(); },
};
/* no painel tudo é prévia: a nova toma o lugar da anterior na hora, junto com o OBS */
/* presente e Pix da live ficam até o fim: o próximo espera */
const fica = a => a.tipo === 'presente' || a.tipo === 'pix';
/* vai até o fim da cena, também nos testes e na prévia: a cena que demorou a montar começou depois, e acaba depois */
const termina = s => fica(s.a) && !s.pulou && !(s.x >= 1);
/* segura quem chega depois. Um teste novo troca o anterior na hora, mas o próximo da fila espera quem já estava de saída */
const firme = s => termina(s) && (s.saiu || !s.a.teste && !preparo.painel);
/* o combo que subiu para uma animação maior troca a cena na hora: é o mesmo presente */
const mesmo = (a, b) => !!a.combo && a.combo === b.combo;
async function andar(n, c) {
  for (let p; (p = n._fila[0]);) {
    const a = p.a, demora = preparo.painel && setTimeout(() => n.classList.add('preparando'), 350), [im, rosto] = await Promise.all([buscar(a.imagem_propria || a.imagem), buscar(a.foto), marcoSocial(a) && carregarArte(), prepararCena(c, a), c.toca && a.som !== 'nenhum' && Som.pronta()]); clearTimeout(demora); n.classList.remove('preparando'); if (n._t.fim) return;
    if (n._fila[0] !== p) continue; let esperou = false;
    for (let s; (s = n._s) && firme(s) && !mesmo(s.a, a) && n._fila[0] === p;) { esperou = true; const fim = s.fim, em = s.t; await Promise.race([new Promise(f => { s.acabou = f; }), new Promise(f => setTimeout(f, Math.max(0, fim - s.t + SAI) * 1000 + 400))]); if (n._s === s && s.fim === fim && s.t - em < .05) break; /* o relógio da cena atrasa quando a página engasga, e ela ainda termina. Página escondida: ninguém desenha, e a fila não pode parar */ }
    if (n._t.fim) return; if (n._fila[0] !== p) continue; n._fila.shift(); if (n._s && firme(n._s) && !mesmo(n._s.a, p.a)) Som.calar(.05, p.a.id); comecarAlerta(n, c, p.a, im, rosto, fica(p.a) || preparo.painel || esperou ? p.chegou : Date.now());
  }
}
function comecarAlerta(n, c, a, im, rosto, chegou) {
    let s = n._s;
    /* sem caixa, a cena não pinta fundo atrás do presente */ n._t.limpo = c.o.caixa_t === false || n.classList.contains('tx'); /* o tema desenhado já põe o objeto dele atrás do presente */ n._t.objeto = n.classList.contains('tx') && c.o.caixa_t !== false && c.estilo !== 'metalico';
    const nv = a.nivel || a.tipo === 'presente' ? a.nivel || nivel(a.moedas) : a.tipo === 'assinar' ? 3 : 2, k = c.o.cena !== 'auto' ? c.o.cena : a.estilo, cena = CENAS[k] || CENAS.toque, dura = a.fim ? (a.fim - chegou) / 1000 /* na prévia e nos presentes, o tempo de montar a cena não encurta a animação */ : TEMPOS[nv - 1][1], Ti = Math.min(cena === CENAS.toque ? .32 : cena.tensao || Math.max(.9, TEMPOS[nv - 1][0]), dura * .4), figura = im || (fica(a) || !rosto ? caixaPresente : caraRedonda(rosto));
    if (s) { const T = n._t; T.p.length = T.aneis.length = 0; T.treme = T.clarao = 0; } s = n._s = { a: { ...a }, atraso: Date.now() - chegou, n: nv, cena, Ti, t: 0, x: 0, k: 0, fim: Math.max(Ti + .8, dura - SAI), im: figura, foto: rosto, C: (c.o.coresdele && im && paleta(im)) || [c.o.cor, c.o.cor2], cor: c.o.cor, letra: c.o.letra, tam: (cena === CENAS.toque ? 250 : 300) + nv * 42, q: c.o.quanto / 100, tremor: c.o.tremor / 100, clarao: c.o.clarao / 60, pulso: 0, bate: 0, feito: new Set(), uma(id, em, f) { if (s.t >= em && !s.feito.has(id)) { s.feito.add(id); s.ouvidos?.has(id) ? Som.semSom(f) : f(); } } };
    const d = n.querySelector('.dizer'), nome = d.querySelector('.nome'); n.classList.remove('marcando', 'desce'); d.hidden = true; d.classList.remove('sai'); n.querySelector('.combo').hidden = true; n.dataset.n = nv; n.style.setProperty('--c1', s.C[0]); d.querySelector('.cara').hidden = !c.o.fotos || cena === CENAS.coroa || !im; d.querySelector('.cara').replaceChildren(foto(a.nome, a.foto)); encaixa(nome); nome.replaceChildren(...[...(a.nome || '')].slice(0, 26).map((l, i) => h('i', { style: `--i:${i}` }, l === ' ' ? '\u00a0' : l))); nome.style.fontSize = (a.nome || '').length > 13 ? '.8em' : ''; txt(d, '.acao', frase(a.texto, a)); txt(d, '.moedas', a.valor || ''); d.querySelector('.moedas').classList.toggle('pix', !!a.valor); d.querySelector('.moedas').hidden = !a.valor && (!c.o.moedas || !a.moedas); encaixa(nome); cartao(n, c, a); const deMensagem = a.opcoes?.visual === 'mensagem', rec = n.querySelector('.recado'); rec.hidden = true; rec.classList.remove('sai'); rec.textContent = deMensagem ? '' : a.mensagem || ''; n.querySelector('.carta').hidden = true; if (deMensagem) { s.cena = VAZIA; s.carta = true; n.querySelector('.carta').replaceChildren(...cartaDe(a, c.o.fotos)); }
    s.mudo = !c.toca || a.som === 'nenhum'; Som.saida.volume = (c.toca || 0) * (a.volume ?? 70) / 7000; s.baixo = c.o.peso === 'baixo' && !!(cena.prepara || comDragao(a) > 1); s.vista = c.o.cheia ? 9 : vista(n._t.el); n._t.teto = s.baixo ? 1 / 31 : 0; soSom(n, s, a); n._t.escala(resolucao(s)); if (marcoSocial(a)) { /* marco de seguidores ou curtidas: a cena é outra, com ícone, número e nome próprios */ s.cena = VAZIA; s.n = 2; s.marcou = 1; s.feito.add('climax'); s.fim = durou(comecarSocial(s, a, `"${c.o.letra}",sans-serif`, s.mudo)); musicar(n._t, s, s.grande); n._t.escala(s.grande.m > 1000 ? .72 : .8); n.classList.add('marcando'); } else if (a.escopo === 'meta') { /* a Meta da live entra direto na cena grande, com quem mandou o presente que completou */ s.cena = VAZIA; s.n = 2; s.marcou = 1; s.feito.add('climax'); const m = marcoGrande(1, a.quantidade, a.opcoes?.marcos, a.opcoes) || 10000; s.fim = 0; grande(n, c, s, m); d.hidden = false; n.classList.toggle('desce', m > 10000); } else if (!s.mudo) musicarAlerta(n._t, s, c.fonteDoSom); n._t.rodar();
}
/* o mesmo para o alerta comum: a subida, o clímax e os sons da cena saem marcados, e a imagem segue o som */
/* o dragão guarda o número de 10.000, no combo e na Meta da live: 2 quando a cena é agora, 1 quando está perto */
const comDragao = a => { if (a.opcoes?.cenas?.[10000] !== 'guardiao' || a.tipo !== 'presente') return a.opcoes?.aquece ? 1 : 0; const q = a.quantidade || 1, n = alvoDo(10000, a.opcoes); return (a.escopo === 'meta' || q >= n) && marcoGrande(1, q, a.opcoes.marcos, a.opcoes) === 10000 ? 2 : q >= n / 10 || a.opcoes.aquece ? 1 : 0; };
/* cena com arte 3D: carrega antes de começar, e a que vai tocar já espera a placa ficar pronta */
const prepararCena = (c, a) => { const k = c.o.cena !== 'auto' ? c.o.cena : a.estilo, d = comDragao(a), dragao = d && CENAS.dragao.prepara?.(); return noPrazo(d > 1 ? Promise.all([dragao, CENAS[k]?.prepara?.()]) : CENAS[k]?.prepara?.(), preparo.painel || a.teste ? PACIENCIA : a.fim ? Math.max(ESPERA, Math.min(3000, (a.fim - Date.now()) * .3)) : ESPERA); };
preparo.cena = k => CENAS[k]?.prepara?.();
function musicarAlerta(T, s, fonte) {
  const vm = String(s.a.som || '').startsWith('vm:'), sons = [], C = s.cena; s.ouvidos = new Set(); if (!C.trilha) sons.push([0, () => Som.subida(s.Ti, s.n)]);
  if (!vm) { const n = s.n, som = s.a.som; s.ouvidos.add('climax'); if (som) sons.push([s.Ti, () => Som.arquivo(som, fonte)]); else if (!C.trilha) sons.push([s.Ti, () => Som.impacto(n)]); if (n > 4 && !C.suave && !C.umGolpe) { s.ouvidos.add('segundo'); sons.push([s.Ti + 1.5, () => Som.impacto(4)]); } }
  sons.push(...ensaiar(T, s, s.fim, (V, E, dt) => { E.k++; C.quadro(V, E, E.t, dt); }, s.ouvidos)); s.som = Som.partitura(sons);
}
const VAZIA = { suave: true, quadro() {} };
/* cena cheia desenha em menos pontos: o OBS amplia, e o peso fica perto do das outras */
/* sem os alertas de presente na tela, a cena corre escondida e pequenininha, só para o som sair na hora certa */
const soSom = (n, s, a) => { s.a.so_som = n._t.fraco = !!a.so_som; n.classList.toggle('so-som', !!a.so_som); n._t.escala(resolucao(s)); };
const resolucao = s => { const k = s.cena.forte ? .62 : s.n > 4 ? .7 : 1; return !s.cena.prepara ? k : Math.min(k, s.baixo ? .5 : s.vista); };
/* quantos pontos a peça ocupa de verdade: a cena 3D não desenha mais do que isso, porque ninguém veria */
const vista = el => { const w = el.getBoundingClientRect().width * (globalThis.devicePixelRatio || 1); return w ? Math.max(.25, Math.ceil(w / 10.8) / 100) : 9; };
/* o cartão do nome tapa o pé da animação: dá para tirar, e no de 100.000 ele já vem fora */
const cartao = (n, c, a) => n.classList.toggle('sem-cartao', c.o.cartao === false || (!c.o.cartao_100k && a.tipo === 'presente' && a.escopo !== 'meta' && (a.quantidade || 1) >= alvoDo(100000, a.opcoes) && (a.opcoes?.marcos || [100000]).includes(100000)));
function grande(n, c, s, m) { if (!s.mudo && !s.a.cima) Som.calar(.2); s.som = null; s.x = 0; s.fim = Math.max(s.fim, s.t + GRANDES[m].dura); n.classList.add('marcando'); comecar(n._t, s, m, `"${c.o.letra}",sans-serif`, s.mudo, s.a.opcoes?.cenas?.[m], CENAS, alvoDo(m, s.a.opcoes)); n._t.escala(Math.min(m > 10000 ? .62 : m > 100 ? .75 : .8, s.baixo ? .5 : 9)); }
function bate(n, c, s, a) {
  cartao(n, c, a); const antes = s.a.quantidade || 1; s.a = { ...s.a, ...a }; if (comDragao(s.a)) CENAS.dragao.prepara?.(); /* o combo chega aqui de um em um: o dragão carrega no caminho, e não sai da memória */ s.pulso = 1; s.bate++; const T = n._t, q = a.quantidade, nv = a.nivel || nivel(a.moedas), gr = s.t > s.Ti ? marcoGrande(antes, q, a.opcoes?.marcos, a.opcoes) : 0, marco = !gr && !s.grande && marcosDe(a.opcoes).findLast(m => antes < m && q >= m); if (gr && !(s.grande?.m > gr)) grande(n, c, s, gr); if (nv > s.n) { s.n = nv; n.dataset.n = nv; s.tam += 30; }
  const y = s.cena.centro || Y; T.estouro(X, y, 10 * s.q + s.n * 3, cores(s), 520); for (let i = 0; i < 2; i++) T.por({ x: X, y, vx: R(-420, 420), vy: -R(500, 900), im: s.im, r: R(26, 44), g: 1500, v: 1.3 }); if (marco) { T.clarao = Math.max(T.clarao, .5 * s.clarao); T.cx = X; T.cy = y; T.treme = Math.min(26, 8 + s.bate) * s.tremor; for (let i = 0; i < 3; i++) T.anel(X, y, 420 + i * 90, i % 2 ? '#ffffff' : s.C[0], 30, .6, i * .09); T.papeis(X, y, 40 * s.q, cores(s), 1200); }
  const b = n.querySelector('.combo'); b.hidden = s.a.tipo !== 'presente'; /* só presente faz combo: nos marcos de curtidas e seguidores o número é da live, não de quem mandou */ b.classList.toggle('marco', !!marco); txt(b, 'b', '×' + num(q)); b.style.setProperty('--quente', Math.min(100, Math.log10(q) * 40) + '%'); b.querySelector('b').getAnimations().forEach(x => x.cancel()); const cabe = 990 / (b.querySelector('b').offsetWidth || 1); /* o pulo cresce para dentro da tela: preso pela direita, e nunca maior que ela */ b.querySelector('b').animate([{ transform: `scale(${Math.min(cabe, marco ? 2.2 : 1.5)}) rotate(${s.bate % 2 ? 9 : -9}deg)` }, { transform: 'none' }], { duration: marco ? 520 : 240, easing: 'cubic-bezier(.2,1.5,.4,1)' }); if (!s.mudo && !s.grande) { a.opcoes?.sobe !== false && Som.passo(s.bate); marco && Som.impacto(Math.min(5, s.n + 1)); } n._t.rodar();
}
function quadro(n, c, dt) { preparo.baixo = !!n._s.baixo; try { return umQuadro(n, c, dt); } finally { preparo.baixo = false; } }
function umQuadro(n, c, dt) {
  const s = n._s, T = n._t, { g } = T; const passou = T.passou || dt; s.r = s.som ? s.som.relogio(s.r || 0, passou) : (s.r ?? s.t) + passou; s.t = Math.max(0, s.r); s.k++; s.pulso *= Math.exp(-dt * 7); if (s.t >= s.fim) { if (!s.x) { s.feito.delete('suga'); n.querySelector('.dizer').classList.add('sai'); n.querySelector('.recado').classList.add('sai'); n.querySelector('.carta').classList.add('sai'); n.querySelector('.combo').hidden = true; s.mudo || Som.saindo(s.n); } s.x = lim((s.t - s.fim) / SAI, .0001); }
  if (s.n > 2 && c.o.escurece && !s.carta) { const v = c.o.escurece / 100 * vai(s.t, 0, s.Ti) * (1 - s.x) * (s.n > 3 ? 1 : .7); g.globalAlpha = v; const L = luzEscura(); g.drawImage(L, 0, 0, 1080, 1080); g.globalAlpha = 1; }
  s.uma('climax', s.Ti, () => { s.cena.suave || estoura(T, s, X, s.cena.centro || Y); const d = n.querySelector('.dizer'); d.hidden = !!s.carta; n.querySelector('.carta').hidden = !s.carta; const rec = n.querySelector('.recado'); if (rec.textContent) { rec.hidden = false; rec.style.top = d.offsetTop + d.offsetHeight * 1.08 + 18 + 'px'; } if (!s.mudo) s.a.som ? Som.arquivo(s.a.som, c.fonteDoSom) : s.cena.trilha || Som.impacto(s.n); if (s.a.tipo === 'presente' && (s.a.quantidade || 1) > 1) { const b = n.querySelector('.combo'); b.hidden = false; txt(b, 'b', '×' + num(s.a.quantidade)); } });
  if (s.n > 4 && !s.x && !s.cena.suave && !s.cena.umGolpe) s.uma('segundo', s.Ti + 1.5, () => { T.clarao = .7 * s.clarao; T.treme = 22 * s.tremor; for (let i = 0; i < 4; i++) T.anel(X, Y, 480 + i * 90, i % 2 ? '#fff' : s.C[1], 34, .8, i * .12); T.chuva(60 * s.q); T.chuva(16 * s.q, s.im); s.mudo || Som.impacto(4); });
  if (s.n > 2 && s.t > s.Ti && !s.x && s.k % (9 - s.n) === 0) T.brasas(X, Y + s.tam * .5, 380, 1, cores(s));
  if (s.t > s.Ti + .15 && s.a.moedas) { const q = sai3(vai(s.t, s.Ti + .15, s.Ti + .5 + s.n * .25)), v = Math.round(s.a.moedas * q); if (v !== s.v) { s.v = v; txt(n, '.moedas', num(v)); if (!s.mudo && q < 1 && s.k % 4 === 0 && s.n > 1) Som.tique(q); } }
  const g0 = s.a.tipo === 'presente' && s.a.escopo !== 'meta' && marcoGrande(1, s.a.quantidade || 1, s.a.opcoes?.marcos, s.a.opcoes); /* combo é só de presente */ if (g0) s.uma('chegou' + g0, s.Ti + .7, () => { if (!s.grande && !s.marcou) grande(n, c, s, g0); }); if (s.grande) s.marcou = 1;
  if (!(s.grande?.m > 100 && s.grande.t > .3 && s.grande.t < durou(s.grande) - .7)) s.cena.quadro(T, s, s.t, dt); if (s.grande && !desenhar(T, s, dt)) { n.classList.remove('marcando'); T.escala(resolucao(s)); } if (s.x >= 1) { n._s = null; s.acabou?.(); n.classList.remove('marcando'); n.querySelector('.dizer').hidden = n.querySelector('.recado').hidden = n.querySelector('.carta').hidden = true; n.querySelector('.carta').classList.remove('sai'); } return true;
}
let esc; const luzEscura = () => { if (!esc) { esc = document.createElement('canvas'); esc.width = esc.height = 256; const g = esc.getContext('2d'), d = g.createRadialGradient(128, 128, 20, 128, 128, 128); d.addColorStop(0, '#05060ce6'); d.addColorStop(.55, '#05060c99'); d.addColorStop(1, '#05060c00'); g.fillStyle = d; g.fillRect(0, 0, 256, 256); } return esc; };
