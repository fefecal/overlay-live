/* Combo de 100.000, "Erupção": o chão racha, a montanha sobe cheia de lava, explode e forja o 100.000 em metal incandescente que esfria em ouro. */
import { R, lim, vai, sai3, ent3, mola, passa, hexa } from './emocao.js';
import * as Som from './som-cena.js';
import { letra, escrito, subidaAte } from './marcos.js';
import { OURO } from './marcos-mais.js';
import { tela, ceu } from './cenas-reais.js';
import { acaso, fr, soma, ponto, coroa, conta } from './cem-mil.js';
const TAU = Math.PI * 2, X = 540, BOOM = 7.5, APICE = 13.6, DURA = 21, BOCA = 660, PADRAO = '"Barlow Condensed",sans-serif';
let F = PADRAO; // a letra escolhida no alerta
/* os veios de lava saem da cratera e descem a encosta; são os mesmos na rocha e no brilho */
const VEIOS = Array.from({ length: 9 }, (_, v) => { let x = 540 + (v - 4) * 17, y = 40; const l = [[x, y]]; for (let i = 0; i < 9; i++) { x += (v - 4) * 12 + (acaso(v * 20 + i) - .5) * 40; y += 40 + acaso(v * 30 + i) * 14; l.push([x, y]); } return l; });
const montanha = () => tela(1080, 480, g => {
  const perfil = () => { g.beginPath(); g.moveTo(40, 480); [[180, 360], [300, 260], [390, 120], [455, 36], [500, 56], [545, 40], [590, 58], [630, 34], [700, 130], [800, 275], [915, 372], [1040, 480]].forEach(p => g.lineTo(...p)); g.closePath(); };
  const d = g.createLinearGradient(0, 30, 0, 480); d.addColorStop(0, '#4a241c'); d.addColorStop(.35, '#2a1512'); d.addColorStop(1, '#0d0808'); g.fillStyle = d; perfil(); g.fill(); g.save(); perfil(); g.clip();
  for (let i = 0; i < 300; i++) { const x = acaso(i) * 1080, y = 30 + acaso(i + 1) * 450, r = 6 + acaso(i + 2) * 28; g.fillStyle = acaso(i + 3) > .5 ? '#ffffff0a' : '#0000004a'; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y + r * .5); g.lineTo(x - r * .8, y + r * .7); g.fill(); }
  g.restore();
  /* um fio de luz quente no contorno separa a pedra do céu */
  g.lineJoin = 'round'; for (const [w, c] of [[14, '#ff5a1a33'], [4, '#ff9a4acc']]) { g.lineWidth = w; g.strokeStyle = c; perfil(); g.stroke(); }
});
/* uma palavra em três temperaturas: branca de quente, laranja e ouro frio */
const metal = txt => [[[0, '#ffffff'], [.5, '#fffbe0'], [1, '#ffe27a']], [[0, '#ffe9a0'], [.45, '#ff9a1f'], [.7, '#ff5a0a'], [1, '#8a1600']], OURO].map((c, i) => [...txt].map(x => letra(x, 330, F, c, i < 2 ? '#5a1400' : '#4a2604')));
const pedra = txt => [...txt].map(x => letra(x, 330, F, [[0, '#d8cfc4'], [.45, '#8d837a'], [.5, '#b7ada2'], [1, '#4a423c']], '#1c1614'));
export const vulcao = {
  nome: 'Erupção', frase: 'O vulcão explode e forja o número em ouro', dura: DURA, tensao: BOOM, semCartao: true, trilha: true,
  prepara(s) { F = s.fonte || PADRAO; const alvo = s.alvo || 100000, d = subidaAte(alvo); s.cm = { alvo, de: d[2], monte: montanha(), coroa: coroa(), passos: d.map(x => pedra(escrito(x))), fim: metal(escrito(alvo)) }; },
  quadro(T, s, t, dt) {
    F = s.fonte || PADRAO;
    const { g } = T, G = s.cm, C = s.C, sai = vai(t, DURA - 1.3, DURA), al = 1 - ent3(vai(sai, .55, 1)), some = ent3(vai(sai, 0, .8)), f = t - BOOM;
    const calor = f < 0 ? vai(t, 0, BOOM) : .75;
    ceu(g, vai(t, 0, .5) * al, f > 0 ? '#5a1206' : '#2c0c0a', '#0a0304', 520, 690);
    soma(g, () => { ponto(g, X, 620, 620, '#ff4a12', (.18 + calor * .34 + Math.sin(t * 3) * .03) * al); ponto(g, X, 1000, 520, '#ff7a1a', calor * .4 * al); });
    /* nuvens de cinza, que depois da explosão viram o cogumelo */
    for (let i = 0; i < 26; i++) { const sobe = f > 0 ? sai3(vai(f, i * .03, 2.2 + i * .05)) : 0, a = i * 2.4, x = f > 0 ? X + Math.cos(a) * (60 + (i % 9) * 46) * sobe + Math.sin(t * .4 + i) * 16 : 90 + acaso(i + 500) * 900 + Math.sin(t * .3 + i) * 40, y = f > 0 ? passa(BOCA, 110 + Math.sin(a) * 90, sobe) : 40 + acaso(i + 510) * 260, r = f > 0 ? 50 + (i % 6) * 22 * sobe : 90 + acaso(i + 520) * 90;
      g.globalAlpha = (f > 0 ? .5 * (1 - vai(f, 3.5, 8) * .65) : .4) * al * vai(t, .2, 1.5); g.drawImage(fumaca(), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; if (f > 0) soma(g, () => ponto(g, x, y + r * .4, r * .9, '#ff5a1a', .16 * al * (1 - vai(f, 1, 6)))); }
    /* o chão racha em volta do presente */
    const racha = sai3(vai(t, .3, 4)) * al; if (racha > 0) soma(g, () => { g.lineCap = 'round'; for (let i = 0; i < 11; i++) { let x = X, y = 990; const lado = i % 2 ? 1 : -1; for (let k = 0; k < 8 * racha; k++) { const nx = x + lado * (22 + acaso(i * 9 + k) * 46), ny = y + (acaso(i * 7 + k) - .5) * 40 - (i % 5 - 2) * 7; g.strokeStyle = hexa('#ff5a12', .55 * racha); g.lineWidth = 16 - k * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); g.strokeStyle = hexa('#ffe08a', .9 * racha); g.lineWidth = 5 - k * .5; g.stroke(); x = nx; y = ny; } } });
    /* a montanha sobe, tremendo; a lava enche os veios */
    const sobe = sai3(vai(t, 3.6, 6.8)), my = passa(1140, 620, sobe) + some * 360 + (t > 4 && f < .4 ? Math.sin(t * 57) * 5 * vai(t, 4, BOOM) : 0);
    if (sobe > 0) { g.globalAlpha = al; g.drawImage(G.monte, 0, my); g.globalAlpha = 1;
      const enche = sai3(vai(t, 5, BOOM)); soma(g, () => { g.lineCap = 'round'; g.lineJoin = 'round'; VEIOS.forEach((l, v) => { const ate = enche * (l.length - 1) * (.5 + acaso(v + 40) * .5) * (f > 0 ? passa(1, 1.8, vai(f, 0, 3)) : 1); if (ate <= 0) return; const caminho = () => { g.beginPath(); g.moveTo(l[0][0], l[0][1] + my); for (let i = 1; i < l.length && i <= Math.ceil(ate); i++) { const k = Math.min(1, ate - i + 1); g.lineTo(passa(l[i - 1][0], l[i][0], k), passa(l[i - 1][1], l[i][1], k) + my); } };
          g.globalAlpha = al; caminho(); g.strokeStyle = '#ff4a0a66'; g.lineWidth = 22; g.stroke(); g.strokeStyle = '#ff8a1a'; g.lineWidth = 8; g.stroke(); g.setLineDash([30, 46]); g.lineDashOffset = -t * 130 - v * 30; g.strokeStyle = '#ffe9a0'; g.lineWidth = 4; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }); ponto(g, X, my + 46, 120 + Math.sin(t * 9) * 14 + (f > 0 ? 60 : 0), '#ffd25a', enche * al); }); }
    /* brasas subindo o tempo todo */
    soma(g, () => { for (let i = 0; i < 90; i++) { const u = fr(t * (.09 + acaso(i + 600) * .2) + acaso(i + 610)), x = 60 + acaso(i + 620) * 960 + Math.sin(u * 9 + i) * 24, y = 1040 - u * 940; ponto(g, x, y, 3 + acaso(i + 630) * 7, i % 3 ? '#ff7a1a' : '#ffd25a', Math.sin(u * Math.PI) * al * vai(t, .2, 2)); } });
    /* 1. o presente bate como um coração em brasa */
    if (t < 1.9) { const bate = Math.max(0, ...[.3, .52, 1, 1.22, 1.6].map(q => t >= q ? Math.exp(-(t - q) * 10) : 0)); soma(g, () => { ponto(g, X, 430, 140 + bate * 260, '#ff5a12', .5 + bate * .5); ponto(g, X, 430, 60 + bate * 90, '#ffe9a0', .6 * bate); }); T.figura(s.im, X, 430, (250 + bate * 90) * mola(vai(t, 0, .5)) * (1 - vai(t, 1.65, 1.9)), { al: 1 }); }
    [.3, 1, 1.6].forEach((q, i) => s.uma('pulso' + i, q, () => { T.anel(X, 430, 300 + i * 130, '#ff7a1a', 10, 1, 0); T.treme = (8 + i * 6) * s.tremor; s.mudo || Som.efeito('gxpulso', i); }));
    /* 2. 100, 1.000 e 10.000 caem em pedra e se quebram */
    G.passos.forEach((ims, i) => { const a = 1.8 + i * .95, u = vai(t, a, a + .32), v = vai(t, a + .78, a + 1.02); if (!u || v >= 1) return; const W = ims.reduce((q, c) => q + c._w, 0), k = Math.min(1, 760 / W) * (1 + v * .3); let x = X - W * k / 2; g.save(); g.globalAlpha = (1 - v) * al; for (const c of ims) { g.drawImage(c, x + c._w * k / 2 - c.width * k / 2, passa(-260, 470, u * u) - c.height * k / 2, c.width * k, c.height * k); x += c._w * k; } g.restore();
      s.uma('bate' + i, a + .32, () => { T.treme = (22 + i * 9) * s.tremor; T.anel(X, 600, 460 + i * 60, '#ffb52e', 18, .8, 0, .34); T.estouro(X, 600, 40 * s.q, ['#ffb52e', '#ff6a12', '#fff2c0'], 900); s.mudo || Som.efeito('gxpasso', i); });
      s.uma('quebra' + i, a + .8, () => { for (let k = 0; k < 46 * s.q; k++) T.por({ x: X + R(-W * .45, W * .45), y: 470 + R(-110, 110), vx: R(-520, 520), vy: R(-620, 90), g: 1900, cor: ['#8d837a', '#5a5048', '#b7ada2'][k % 3], r: R(7, 19), v: R(.6, 1.2), vira: R(4, 10) }); s.mudo || Som.efeito('gxmartelo', i); }); });
    if (t > 4.7 && f < 0) { const u = vai(t, 4.7, BOOM - .25), v = conta(G, u), tm = 110 + 80 * u * u; g.save(); g.globalAlpha = vai(t, 4.67, 4.78); g.textAlign = 'center'; g.font = `800 ${tm}px ${F}`; const x = X + Math.sin(t * 60) * 8 * u * u, y = 300; g.lineWidth = 14; g.strokeStyle = '#3a0c00'; g.strokeText(v.toLocaleString('pt-BR'), x, y, 960); const d = g.createLinearGradient(0, y - tm, 0, y); d.addColorStop(0, '#fff2c0'); d.addColorStop(.6, '#ff9a1f'); d.addColorStop(1, '#d93a05'); g.fillStyle = d; g.fillText(v.toLocaleString('pt-BR'), x, y, 960); g.restore(); }
    /* 3. a erupção: coluna de lava e bombas que voam e caem */
    if (f > 0) { const forca = passa(1, .25, vai(f, .6, 3.5)) * (1 - some);
      soma(g, () => { for (let i = 0; i < 130; i++) { const u = fr(t * (.55 + acaso(i + 700) * .5) + acaso(i + 710)), lado = (acaso(i + 720) - .5) * 2, x = X + lado * (30 + u * 300 * forca), y = my + 40 - (u * 1.9 - u * u * 1.35) * 700 * forca * (.6 + acaso(i + 730) * .5); ponto(g, x, y, (26 - u * 16) * forca + 3, u < .25 ? '#ffe08a' : u < .6 ? '#ff8a1a' : '#d8300a', (1 - u * u) * al * vai(f, 0, .15)); }
          const d = g.createLinearGradient(0, my + 40, 0, my - 480); d.addColorStop(0, '#fff0b0cc'); d.addColorStop(.3, '#ff8a1a88'); d.addColorStop(1, '#ff3a0000'); g.globalAlpha = (1 - vai(f, .8, 2.6)) * al; g.fillStyle = d; g.beginPath(); g.moveTo(X - 46, my + 46); g.quadraticCurveTo(X - 120, my - 220, X - 180, my - 480); g.lineTo(X + 180, my - 480); g.quadraticCurveTo(X + 120, my - 220, X + 46, my + 46); g.fill(); g.globalAlpha = 1; });
      /* bombas de lava: no máximo duas por segundo */
      for (let i = 0; i < 17; i++) { const em = BOOM + .4 + i * .55, v = t - em; if (v <= 0 || v > 1.5) continue; const lado = i % 2 ? 1 : -1, vx = lado * (150 + acaso(i + 800) * 240), vy = -(520 + acaso(i + 810) * 420), pos = q => [X + vx * q, my + 30 + vy * q + 620 * q * q];
        soma(g, () => { for (let k = 0; k < 14; k++) { const [x, y] = pos(Math.max(0, v - k * .028)); ponto(g, x, y, 26 - k * 1.6, k < 3 ? '#ffe9a0' : '#ff6a12', (1 - k / 14) * al * (1 - vai(v, 1.1, 1.5))); } });
        s.uma('bomba' + i, em, () => s.mudo || Som.efeito('gxfogo', i)); } }
    /* 4. o número é forjado: branco, laranja, ouro, com três marteladas */
    if (f > .9) { const [branco, laranja, ouro] = G.fim, W = ouro.reduce((q, c) => q + c._w, 0), k = Math.min(1.25, 940 / W), vem = mola(vai(f, .9, 1.9)), esfria = vai(f, 1.9, 3.1), frio = vai(f, 3.2, 4.3), golpe = Math.max(0, ...[1.9, 3.2, 4.3].map(q => f >= q ? Math.exp(-(f - q) * 7) : 0));
      let x = X - W * k / 2; soma(g, () => ponto(g, X, 540, 560, frio > .5 ? '#ffb52e' : '#ff6a12', .42 * al * lim(vem)));
      ouro.forEach((c, i) => { const cx = x + c._w * k / 2, onda = Math.max(0, Math.sin((f - 5) * 4 - i * .6)) * (f > 5); x += c._w * k; const kk = k * passa(.3, 1, vem) * (1 + golpe * .09 + onda * .035), y = passa(my + 40, 540, lim(vem)) - onda * 14 - some * 900 * ent3(vai(sai, i * .04, 1));
        const desenha = (im, a) => { if (a <= 0) return; g.globalAlpha = lim(a) * al; g.drawImage(im, cx - im.width * kk / 2, y - im.height * kk / 2, im.width * kk, im.height * kk); };
        desenha(ouro[i], frio); desenha(laranja[i], esfria * (1 - frio)); desenha(branco[i], 1 - esfria); g.globalAlpha = 1;
        const br = Math.max(0, 1 - Math.abs(((f - 4.6) % 2.3) * 6 - i - 1)) * (f > 4.6); if (br > .02) { g.globalCompositeOperation = 'lighter'; desenha(ouro[i], br * .55); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } }); }
    s.uma('surge', BOOM + .98, () => s.mudo || Som.efeito('msgolpe', 2));
    [1.9, 3.2, 4.3].forEach((q, i) => s.uma('forja' + i, BOOM + q, () => { T.treme = (34 - i * 5) * s.tremor; T.anel(X, 540, 560 + i * 70, i === 2 ? '#ffcf4a' : '#ff8a1a', 26, 1, 0, .36); for (const x of [140, 540, 940]) T.estouro(x, 560, 26 * s.q, ['#fff2c0', '#ffb52e', '#ff6a12'], 1100); s.mudo || Som.efeito('gxmartelo', 3 + i); }));
    /* 5. quem mandou, num anel de fogo, com a coroa forjada */
    const vem = t > APICE ? mola(vai(t, APICE, APICE + .9)) : 0, y = 250 - some * 900;
    if (vem > 0) { const r = 140 * vem; T.raios(X, y, 450, '#ff8a1a', t * .16, .32 * lim(vem) * al, 18);
      soma(g, () => { ponto(g, X, y, 300 * vem, '#ff7a1a', .6 * al); for (let i = 0; i < 74; i++) { const a = i / 74 * TAU + t * .7, u = fr(t * 1.5 + acaso(i + 900)), rr = r + 20 + u * 62; ponto(g, X + Math.cos(a) * rr, y + Math.sin(a) * rr - u * u * 46, (25 - u * 18) * vem, u < .3 ? '#ffe9a0' : u < .65 ? '#ff8a1a' : '#e0300a', (1 - u) * al); } });
      g.save(); g.globalAlpha = al; g.translate(X, y); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = C[0]; g.fill(); g.save(); g.clip(); if (s.foto) { const m = Math.min(s.foto.width, s.foto.height); g.drawImage(s.foto, (s.foto.width - m) / 2, (s.foto.height - m) / 2, m, m, -r, -r, r * 2, r * 2); } else { g.fillStyle = '#fff'; g.font = `800 ${r * 1.25}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((s.a.nome || '?')[0].toUpperCase(), 0, 6); } g.restore(); g.lineWidth = 12; g.strokeStyle = '#ffcf4a'; g.beginPath(); g.arc(0, 0, r + 6, 0, TAU); g.stroke(); g.restore();
      T.figura(s.im, X + r * .9, y + r * .74, 122 * vem, { al, ang: -.18 + Math.sin(t * 2) * .08 });
      const desce = t > APICE + .4 ? mola(vai(t, APICE + .4, APICE + 1.3)) : 0; if (desce > 0) { g.globalAlpha = al; g.drawImage(G.coroa, X - 108, passa(my, y - r - 112, desce), 216, 122); g.globalAlpha = 1; } }
    else if (f > 2) T.figura(s.im, X, 250 + Math.sin(t * 1.8) * 10, 260 * mola(vai(f, 2, 3)) * (1 - vai(t, APICE - .4, APICE)), { al, ang: Math.sin(t * 1.4) * .07 });
    /* sons e batidas */
    s.uma('ceu', .02, () => s.mudo || Som.efeito('gxruge', BOOM));
    s.uma('conta', 4.7, () => s.mudo || Som.efeito('msconta', [BOOM - .25 - 4.7, 15, 2]));
    s.uma('sobe', 4.3, () => s.mudo || Som.efeito('gxsobe', BOOM - 4.3));
    s.uma('boom', BOOM, () => { T.cx = X; T.cy = BOCA; T.corClarao = '#ffd9a0'; T.clarao = 1.4 * s.clarao; T.treme = 70 * s.tremor; for (let i = 0; i < 7; i++) T.anel(X, BOCA, 380 + i * 120, ['#fff3c4', '#ff9a1f', '#ff5a12', '#ffcf4a'][i % 4], 46 - i * 3, 1.5, i * .11); T.estouro(X, BOCA, 210 * s.q, ['#fff2c0', '#ffb52e', '#ff5a12'], 1900); s.mudo || Som.efeito('gxboom'); });
    s.uma('apice', APICE, () => { T.cx = X; T.cy = 250; T.corClarao = '#ffe2a0'; T.clarao = 1 * s.clarao; T.treme = 42 * s.tremor; for (let i = 0; i < 5; i++) T.anel(X, 250, 420 + i * 105, ['#fff3c4', '#ffcf4a', '#ff7a1a', '#ff5a12'][i % 4], 34 - i * 3, 1.4, i * .12); T.estouro(X, 250, 130 * s.q, ['#fff2c0', '#ffcf4a', '#ff7a1a'], 1500); T.moedas(X, 700, 70 * s.q, 1800); s.mudo || Som.efeito('gxapice'); });
    if (!sai && f > 2 && s.k % 6 === 0) T.chuva(1, s.k % 2 ? s.im : undefined);
    s.uma('fica', DURA - 1.5, () => s.mudo || Som.efeito('gxfim'));
  },
};
let nuvem; const fumaca = () => nuvem ||= tela(128, 128, g => { const d = g.createRadialGradient(64, 64, 4, 64, 64, 64); d.addColorStop(0, '#2a1a18ee'); d.addColorStop(.6, '#1a0f10aa'); d.addColorStop(1, '#10080a00'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); });
