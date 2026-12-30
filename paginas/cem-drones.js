/* Combo de 100.000, "Show de drones": a cidade acende à beira d'água, um enxame de luzes desenha o presente, os degraus da subida, estoura em fogos e escreve o número no céu. */
import { R, lim, vai, sai3, ent3, mola, passa, hexa, luz } from './emocao.js';
import * as Som from './som-cena.js';
import { letra, escrito, subidaAte } from './marcos.js';
import { OURO } from './marcos-mais.js';
import { tela, ceu } from './cenas-reais.js';
import { acaso, fr, soma, ponto, alvos, contorno, coroa } from './cem-mil.js';
const TAU = Math.PI * 2, X = 540, BOOM = 7.5, APICE = 13.6, DURA = 21, N = 620, PADRAO = '"Barlow Condensed",sans-serif';
let F = PADRAO; // a letra escolhida no alerta
/* a cidade é pintada uma vez: prédios, janelas e o reflexo na água; a outra camada é a mesma cidade acesa */
const cidade = acesa => tela(1080, 380, g => {
  for (let camada = 0; camada < 2; camada++) for (let i = 0, x = 90 - camada * 30; x < 990; i++) {
    const n = i + camada * 40, w = 44 + acaso(n) * 62, borda = 1 - Math.abs(x + w / 2 - X) / 470, h = (50 + acaso(n + 9) * (camada ? 110 : 190)) * lim(borda * 1.7, .25, 1), y = 270 - h;
    g.fillStyle = camada ? '#0a0d1f' : '#161b38'; g.fillRect(x, y, w, h); if (acaso(n + 3) > .6) g.fillRect(x + w / 2 - 2, y - 26, 4, 26);
    if (acesa) for (let j = y + 10; j < 262; j += 15) for (let k = x + 7; k < x + w - 9; k += 13) if (acaso(j * 7 + k) > .5) { g.fillStyle = ['#ffd978', '#ffb45a', '#9fdcff', '#ff8ac4'][(acaso(k + j) * 4) | 0]; g.globalAlpha = camada ? .95 : .55; g.fillRect(k, j, 6, 7); g.globalAlpha = 1; }
    x += w + 4; }
  const c = g.canvas; g.save(); g.globalAlpha = .34; g.translate(0, 540); g.scale(1, -1); g.drawImage(c, 0, 0, 1080, 270, 0, 0, 1080, 270); g.restore();
  g.globalCompositeOperation = 'destination-out'; const d = g.createLinearGradient(0, 270, 0, 380); d.addColorStop(0, '#0000'); d.addColorStop(1, '#000f'); g.fillStyle = d; g.fillRect(0, 270, 1080, 110);
  for (const [a, b] of [[60, 190], [1020, 890]]) { const f = g.createLinearGradient(a, 0, b, 0); f.addColorStop(0, '#000f'); f.addColorStop(1, '#0000'); g.fillStyle = f; g.fillRect(Math.min(a, b) - 100, 0, 330 - 100, 380); }
});
/* uma formação: N pontos, repetindo os da forma até completar o enxame */
const enxame = l => { const o = []; for (let i = 0; i < N; i++) { const p = l[Math.floor(i * l.length / N) % l.length]; o.push([p[0] + (l.length < N ? (acaso(i + 3) - .5) * 9 : 0), p[1] + (l.length < N ? (acaso(i + 5) - .5) * 9 : 0)]); } return o; };
const forjado = (txt, larg, y) => { const ims = [...txt].map(x => letra(x, 330, F, OURO, '#4a2604')), k = Math.min(1.2, larg / ims.reduce((q, c) => q + c._w, 0)); return { ims, k, pts: alvos(ims, k, y) }; };
/* os degraus são pontos em grade dentro de um número de traço limpo: a grade abre até caber no enxame, e o número se lê */
const pontilhado = (txt, larg, y) => { const c = tela(1080, 440, g => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `700 400px ${F}`; const tm = Math.min(400, 400 * larg / g.measureText(txt).width); g.font = `700 ${tm}px ${F}`; g.fillText(txt, X, 220); }), d = c.getContext('2d').getImageData(0, 0, 1080, 440).data; let l = [];
  for (let p = 15; p < 40; p++) { l = []; for (let j = p / 2 | 0; j < 440; j += p) for (let i = p / 2 | 0; i < 1080; i += p) if (d[(j * 1080 + i) * 4 + 3] > 128) l.push([i, y - 220 + j]); if (l.length <= N) break; }
  return Array.from({ length: N }, (_, i) => l[Math.floor(i * l.length / N)]); };
const forma = (f, n, rx) => Array.from({ length: n }, (_, i) => f(i / n * TAU, i)).map(([x, y]) => [x * rx, y * rx]);
export const drones = {
  nome: 'Show de drones', frase: 'Luzes sobre a cidade desenham o número entre fogos', dura: DURA, tensao: BOOM, semCartao: true, trilha: true,
  prepara(s) { F = s.fonte || PADRAO;
    const cont = contorno(s.im), alvo = s.alvo || 100000, d = subidaAte(alvo).map(x => escrito(x)), fim = forjado(escrito(alvo), 900, 610), nPontos = pontilhado(escrito(alvo), 920, 610);
    const chao = Array.from({ length: N }, (_, i) => [140 + acaso(i) * 800, 860 + acaso(i + 1) * 60]);
    const bola = Array.from({ length: N }, (_, i) => { const a = i * 2.39996, r = 40 * Math.sqrt(i / N); return [X + Math.cos(a) * r, 430 + Math.sin(a) * r]; });
    /* o ápice: o número embaixo e, em cima, dois anéis em volta da foto */
    const alto = nPontos.map((p, i) => i % 3 ? p : (i % 6 ? [X + Math.cos(i * .2618) * 190, 300 + Math.sin(i * .2618) * 190] : [X + Math.cos(i * .0873) * 250, 300 + Math.sin(i * .0873) * 250]));
    s.cm = { fim, coroa: coroa(), escura: cidade(false), acesa: cidade(true),
      /* [quando começa a voar, forma, cor, cor do miolo] */
      formas: [[0, chao, '#4fd8ff'], [.7, enxame(cont.map(([x, y]) => [X + x * 640, 420 + y * 640])), s.C[0]], [2.45, pontilhado(d[0], 640, 420), '#ff6aa8'], [3.55, pontilhado(d[1], 820, 420), '#6ab8ff'], [4.65, pontilhado(d[2], 900, 420), '#b88cff'], [6.65, bola, '#fff0c0'], [BOOM + .15, nPontos, '#ffc93c'], [APICE - .5, alto, '#ffc93c']],
      coracao: forma(a => [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))], 36, 1 / 16), presente: cont.filter((_, i) => i % Math.ceil(cont.length / 40) === 0) };
  },
  quadro(T, s, t) {
    F = s.fonte || PADRAO;
    const { g } = T, G = s.cm, C = s.C, sai = vai(t, DURA - 1.3, DURA), al = 1 - ent3(vai(sai, .55, 1)), some = ent3(vai(sai, 0, .8)), f = t - BOOM;
    ceu(g, vai(t, 0, .5) * al, '#0e1c4a', '#03040e', 480, 690);
    soma(g, () => { for (let i = 0; i < 90; i++) ponto(g, 90 + acaso(i + 200) * 900, 40 + acaso(i + 300) * 620, 2 + acaso(i) * 4, '#cfe4ff', (.25 + .35 * Math.sin(t * 2 + i)) * al * vai(t, 0, 1)); });
    const sobe = sai3(vai(t, 0, 1.1)), yc = 790 + (1 - sobe) * 300 + some * 260;
    g.save(); g.globalAlpha = al; g.drawImage(G.escura, 0, yc); const onda = sai3(vai(t, .5, 2.6)); if (onda > 0) { g.beginPath(); g.rect(X - 560 * onda, yc - 40, 1120 * onda, 460); g.clip(); g.drawImage(G.acesa, 0, yc); } g.restore();
    /* holofotes da cidade */
    soma(g, () => { for (let i = 0; i < 4; i++) { const x = 260 + i * 187, a = Math.sin(t * .9 + i * 1.7) * .42, op = vai(t, 1 + i * .2, 2) * al * (f > 0 ? .34 : .2); if (op <= 0) continue; g.save(); g.translate(x, yc + 210); g.rotate(a); const d = g.createLinearGradient(0, 0, 0, -700); d.addColorStop(0, hexa(i % 2 ? '#8ac8ff' : C[0], op)); d.addColorStop(1, '#00000000'); g.fillStyle = d; g.beginPath(); g.moveTo(-5, 0); g.lineTo(-52, -700); g.lineTo(52, -700); g.lineTo(5, 0); g.fill(); g.restore(); } });
    /* foguetes sobem da água e viram corações e presentes de luz: no máximo dois por segundo */
    for (let i = 0; i < 18; i++) { const em = BOOM + 1 + i * .55, x = 140 + acaso(i + 60) * 800, y = 110 + acaso(i + 70) * 260, cor = ['#ffcf4a', C[0], '#6ad0ff', '#7affb0', '#c88cff'][i % 5];
      const u = vai(t, em - .6, em); if (u > 0 && u < 1) soma(g, () => { for (let k = 0; k < 12; k++) { const v = sai3(lim(u - k * .03)); ponto(g, passa(x + 40 * (acaso(i) - .5), x, v), passa(yc + 160, y, v), 9 - k * .6, '#ffe9b0', (1 - k / 12) * al); } });
      const v = t - em; if (v > 0 && v < 1.6) { const abre = 1 - Math.exp(-v * 4.5), op = (1 - vai(v, .6, 1.6)) * al, l = i % 3 === 0 ? G.coracao : i % 3 === 1 ? G.presente.map(([a, b]) => [a * 2.3, b * 2.3]) : null;
        soma(g, () => { for (let k = 0; k < (l ? l.length : 44); k++) { let dx, dy; if (l) { [dx, dy] = l[k]; dx *= 112; dy *= 112; } else { const a = k / 44 * TAU, r = 100 + acaso(k + i) * 60; dx = Math.cos(a) * r; dy = Math.sin(a) * r; } const px = x + dx * abre, py = y + dy * abre + v * v * 34; ponto(g, px, py, 13 * (1 - v * .3), cor, op); ponto(g, px, py, 4, '#ffffff', op); } }); }
      s.uma('fogo' + i, em, () => s.mudo || Som.efeito('gxfogo', i)); }
    /* o enxame */
    const solido = vai(f, 1.95, 2.4) * (1 - vai(t, APICE - .5, APICE - .1)) + vai(t, APICE + .7, APICE + 1.5), H = G.formas;
    let n = 0; while (n + 1 < H.length && t >= H[n + 1][0]) n++;
    const [t0, para, cor] = H[n], de = n ? H[n - 1][1] : para, cde = n ? H[n - 1][2] : cor, dur = n === 6 ? 1.15 : .7;
    soma(g, () => { for (let i = 0; i < N; i++) {
      const q = vai(t - t0 - acaso(i + 8) * .32, 0, dur), e = q < .5 ? 4 * q * q * q : 1 - (2 - 2 * q) ** 3 / 2, curva = Math.sin(e * Math.PI) * (acaso(i + 9) - .5) * (n === 6 ? 520 : 150);
      let x = passa(de[i][0], para[i][0], e) + curva + Math.sin(t * 2.2 + i) * 2.2, y = passa(de[i][1], para[i][1], e) - curva * .4 + Math.cos(t * 1.8 + i * 1.3) * 2.2;
      if (some) { x += (x - X) * some * .8; y -= some * (500 + acaso(i) * 700); }
      const noNumero = n >= 6 && !(n === 7 && i % 3 === 0), apaga = noNumero ? 1 - lim(solido) * (i % 4 ? .92 : .5) : 1, pisca = .82 + .18 * Math.sin(t * 7 + i * 2.7), op = vai(t, .05, .5) * al * apaga * pisca;
      ponto(g, x, y, n === 6 || n === 7 ? 11 : 10, e > .5 ? cor : cde, op); ponto(g, x, y, 3.4, '#ffffff', op * .9); } });
    /* o número vira ouro maciço sobre os drones */
    if (solido > 0 && f > 2) { const { ims, k } = G.fim, W = ims.reduce((q, c) => q + c._w, 0) * k; let x = X - W / 2; soma(g, () => ponto(g, X, 610, 500, '#ffb52e', .32 * lim(solido) * al));
      ims.forEach((c, i) => { const cx = x + c._w * k / 2, pulo = Math.max(0, Math.sin((f - 3) * 4 - i * .6)) * (f > 3); x += c._w * k; const kk = k * (1 + pulo * .04), y = 610 - pulo * 14 - some * 900; g.globalAlpha = lim(solido) * al; g.drawImage(c, cx - c.width * kk / 2, y - c.height * kk / 2, c.width * kk, c.height * kk); g.globalAlpha = 1; }); }
    /* quem mandou, no meio dos anéis, com a coroa e o presente */
    const vem = t > APICE ? mola(vai(t, APICE, APICE + .9)) : 0; if (vem > 0) { const r = 150 * vem, y = 300 - some * 900; soma(g, () => ponto(g, X, y, 330 * vem, '#ffe9a8', .55 * al)); T.raios(X, y, 470, '#ffd25a', t * .15, .3 * lim(vem) * al, 18);
      g.save(); g.globalAlpha = al; g.translate(X, y); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = C[0]; g.fill(); g.save(); g.clip(); if (s.foto) { const m = Math.min(s.foto.width, s.foto.height); g.drawImage(s.foto, (s.foto.width - m) / 2, (s.foto.height - m) / 2, m, m, -r, -r, r * 2, r * 2); } else { g.fillStyle = '#fff'; g.font = `800 ${r * 1.25}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((s.a.nome || '?')[0].toUpperCase(), 0, 6); } g.restore(); g.lineWidth = 12; g.strokeStyle = '#f7c340'; g.beginPath(); g.arc(0, 0, r + 6, 0, TAU); g.stroke(); g.restore();
      T.figura(s.im, X + r * .86, y + r * .72, 124 * vem, { al, ang: -.18 + Math.sin(t * 2) * .08 });
      const desce = t > APICE + .5 ? mola(vai(t, APICE + .5, APICE + 1.4)) : 0; if (desce > 0) { g.globalAlpha = al; g.drawImage(G.coroa, X - 110, passa(-200, y - r - 108, desce), 220, 124); g.globalAlpha = 1; } }
    else if (f > 1.6) T.figura(s.im, X, 270 + Math.sin(t * 1.8) * 10 - some * 700, 270 * mola(vai(f, 1.6, 2.6)) * (1 - vai(t, APICE - .5, APICE)), { al, ang: Math.sin(t * 1.4) * .07 });
    /* sons e batidas */
    s.uma('ceu', .02, () => s.mudo || Som.efeito('gxceu', BOOM));
    s.uma('voa', .7, () => s.mudo || Som.efeito('gxenxame'));
    [2.45, 3.55, 4.65].forEach((q, i) => { s.uma('voo' + i, q, () => s.mudo || Som.efeito('gxenxame')); /* o golpe espera os drones terminarem de escrever */ s.uma('passo' + i, q + .8, () => { T.treme = (8 + i * 6) * s.tremor; s.mudo || Som.efeito('gxpasso', i); }); });
    s.uma('sobe', 5.4, () => s.mudo || Som.efeito('gxsobe', BOOM - 5.4));
    s.uma('boom', BOOM, () => { T.cx = X; T.cy = 430; T.corClarao = '#fff4cc'; T.clarao = 1.3 * s.clarao; T.treme = 52 * s.tremor; for (let i = 0; i < 6; i++) T.anel(X, 430, 380 + i * 120, ['#fff3c4', '#ffcf4a', C[0], '#9db8ff'][i % 4], 40 - i * 3, 1.5, i * .11); T.estouro(X, 430, 190 * s.q, ['#ffffff', '#ffcf4a', C[0], '#6ad0ff'], 1800); s.mudo || Som.efeito('gxboom'); });
    s.uma('ouro', BOOM + 2.4, () => { T.treme = 24 * s.tremor; for (let i = 0; i < 3; i++) T.anel(X, 610, 520 + i * 90, i % 2 ? '#ffffff' : '#ffcf4a', 22, 1.1, i * .1, .35); T.papeis(120, 930, 60 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1500, .5); T.papeis(960, 930, 60 * s.q, ['#ffcf4a', C[0], '#ffffff'], 1500, .5); s.mudo || Som.efeito('gxouro'); });
    s.uma('apice', APICE, () => { T.cx = X; T.cy = 300; T.corClarao = '#fff1c4'; T.clarao = 1 * s.clarao; T.treme = 40 * s.tremor; for (let i = 0; i < 5; i++) T.anel(X, 300, 420 + i * 105, ['#fff3c4', '#ffcf4a', C[0], '#8af0ff'][i % 4], 34 - i * 3, 1.4, i * .12); T.estouro(X, 300, 130 * s.q, ['#ffffff', '#ffcf4a', C[0]], 1500); T.moedas(X, 760, 60 * s.q, 1700); s.mudo || Som.efeito('gxapice'); });
    if (!sai && f > 3 && s.k % 7 === 0) T.chuva(1, s.k % 2 ? s.im : undefined);
    s.uma('fica', DURA - 1.5, () => s.mudo || Som.efeito('gxfim'));
  },
};
