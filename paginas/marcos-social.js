/* Os marcos de seguidores e de curtidas. Não são combo: cada um tem a sua animação e o seu ícone, desenhados aqui.
   Aqui ficam a escolha da cena e a de 100 curtidas, o coração de vidro que enche. As outras estão em marcos-seguir.js e marcos-curtir.js.
   As de 1.000.000 estão em marcos-milhao.js.
   O marco (de 100 a 1.000.000) manda no tamanho da festa. Nada pisca mais de três vezes por segundo. */
import { hexa, lim, vai, passa, sai3, ent3, mola, R } from './emocao.js';
import { letra } from './marcos.js';
import * as Som from './som-cena.js';
import { SEGUIR, CORES_SEGUIR } from './marcos-seguir.js';
import { CURTIR, CORES_CURTIR } from './marcos-curtir.js';
import { SEGUIR_MILHAO, CURTIR_MILHAO, CORES_MILHAO } from './marcos-milhao.js';
export { carregarArte } from './marcos-partes.js';

export const MARCOS = [100, 1000, 10000, 100000, 1000000], DURA_SOCIAL = { 100: 5, 1000: 6.5, 10000: 9, 100000: 13 };
/* o alerta é um marco de seguidores ou de curtidas? devolve qual animação toca (100 a 1.000.000), ou 0. O número que aparece é a.quantidade, que a pessoa pode ter trocado */
export const marcoSocial = a => { const m = a?.opcoes?.degrau || a?.quantidade; return a?.escopo && (a.tipo === 'seguir' || a.tipo === 'curtidas') && MARCOS.includes(m) ? m : 0; };

const X = 540, Y = 350, TAU = 6.2832;
const tela = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
const degrade = (g, y0, y1, cores) => { const d = g.createLinearGradient(0, y0, 0, y1); cores.forEach((c, i) => d.addColorStop(i / (cores.length - 1), c)); return d; };
const coracao = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r * .86); g.bezierCurveTo(x - r * .42, y + r * .56, x - r * 1.08, y + r * .08, x - r * 1.04, y - r * .36); g.bezierCurveTo(x - r, y - r * .9, x - r * .28, y - r * 1.02, x, y - r * .48); g.bezierCurveTo(x + r * .28, y - r * 1.02, x + r, y - r * .9, x + r * 1.04, y - r * .36); g.bezierCurveTo(x + r * 1.08, y + r * .08, x + r * .42, y + r * .56, x, y + r * .86); g.closePath(); };
const brilhoVidro = (g, x, y, rx, ry, al) => { g.save(); g.translate(x, y); g.rotate(-.55); g.fillStyle = degrade(g, -ry, ry, [`rgba(255,255,255,${al})`, 'rgba(255,255,255,0)']); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill(); g.restore(); };

/* ícones: o mesmo desenho serve à cena, à chuva e à tela de configuração */
const icones = new Map(), guardado = (k, f) => { if (!icones.has(k)) icones.set(k, f()); return icones.get(k); };
export const iconeCurtir = (ouro = false) => guardado('c' + ouro, () => tela(256, 256, g => {
  g.shadowColor = ouro ? '#ffb52ecc' : '#ff2d6fcc'; g.shadowBlur = 22; coracao(g, 128, 128, 100); g.fillStyle = degrade(g, 34, 214, ouro ? ['#fff0b0', '#ffc23d', '#d97a0a'] : ['#ff8fb4', '#ff2d6f', '#b80c52']); g.fill(); g.shadowBlur = 0;
  g.save(); g.clip(); g.fillStyle = degrade(g, 120, 214, ['rgba(70,0,40,0)', 'rgba(70,0,40,.42)']); g.fillRect(0, 0, 256, 256); g.restore(); brilhoVidro(g, 82, 84, 30, 18, .92); g.fillStyle = '#ffffffd0'; g.beginPath(); g.arc(186, 88, 7, 0, TAU); g.fill();
}));
let sombra; const escurece = (g, al) => { if (al < .01) return; sombra ||= tela(256, 256, q => { const d = q.createRadialGradient(128, 128, 0, 128, 128, 128); d.addColorStop(0, '#0a0714f0'); d.addColorStop(.5, '#0a0714d8'); d.addColorStop(.78, '#0a071470'); d.addColorStop(1, '#0a071400'); q.fillStyle = d; q.fillRect(0, 0, 256, 256); }); g.globalAlpha = lim(al); g.drawImage(sombra, 0, -20, 1080, 1100); g.globalAlpha = 1; };
const num = n => n.toLocaleString('pt-BR');
/* o número subindo e os dizeres de baixo, iguais nas duas cenas */
const rodape = (T, G, t, em, al) => {
  const { g } = T, p = vai(t, .5, em), v = Math.round(G.alvo * sai3(p)), chega = t > em ? 1 + .16 * Math.exp(-(t - em) * 6) * Math.cos((t - em) * 16) : 1; if (t < .5) return; g.save(); g.globalAlpha = al * vai(t, .47, .58); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.save(); g.translate(X, 690); g.scale(chega, chega); if (p < 1) { g.font = `800 150px ${G.fonte}`; g.lineWidth = 18; g.strokeStyle = '#0b0814'; g.strokeText(num(v), 0, 0); g.fillStyle = '#fff'; g.fillText(num(v), 0, 0); } else { G.numero ||= letra(num(G.alvo), 190, G.fonte, G.ouro || G.tipo === 'seguir' ? [[0, '#ffffff'], [.45, G.cores[1]], [.5, '#ffffff'], [.56, G.cores[1]], [1, G.cores[0]]] : [[0, '#ffffff'], [.45, '#ffc2d8'], [.5, '#ffffff'], [.56, '#ff6b9d'], [1, '#e0115f']], '#1a1028'); /* só aqui, com a letra escolhida já carregada */ const k = Math.min(1, 940 / G.numero.width); g.drawImage(G.numero, -G.numero.width * k / 2, -G.numero.height * k / 2, G.numero.width * k, G.numero.height * k); } g.restore();
  const linha = (txt, y, tam, cor, quando) => { const q = sai3(vai(t, quando, quando + .4)); if (!q) return; g.globalAlpha = al * q; g.font = `800 ${tam}px ${G.fonte}`; const l = g.measureText(txt).width, k = Math.min(1, 940 / l); g.save(); g.translate(X, y + (1 - q) * 30); g.scale(k, k); g.lineWidth = tam * .2; g.strokeStyle = '#0b0814'; g.strokeText(txt, 0, 0); g.fillStyle = cor; g.fillText(txt, 0, 0); g.restore(); };
  linha(`${G.tipo === 'seguir' ? 'SEGUIDORES' : 'CURTIDAS'} ${G.escopo === 'conta' ? 'NA CONTA' : 'NESTA LIVE'}`, 800, 56, G.cores[1], em);
  if (G.nome) linha(G.tipo === 'seguir' ? `com ${G.nome}` : `obrigado, ${G.nome}`, 872, 42, '#ffffff', em + .35); g.restore();
};

/* ---------- curtidas: o coração enche ---------- */
const curtidas = { chega: 2.4, quadro(T, s, G, dt) {
  const { g } = T, t = G.t, n = G.n, B = this.chega, fim = G.dura, sai = vai(t, fim - .7, fim), al = 1 - ent3(sai), ouro = G.ouro, c = G.cores, nivel = sai3(vai(t, .5, B)), R0 = 170 + n * 10;
  escurece(g, .9 * vai(t, 0, .35) * al); T.brilho(X, Y, 300 + n * 70, c[0], (.2 + .55 * nivel) * al);
  /* a fila de corações que sobe dos lados, como curtida chegando */
  if (!sai && s.k % (6 - n) === 0) for (const l of [-1, 1]) T.por({ x: X + l * R(445, 530), y: 1040, vx: R(-22, 22), vy: -R(330, 620), im: iconeCurtir(ouro), r: R(16, 30 + n * 4), vira: 0, gira: R(-.6, .6), ang: R(-.3, .3), v: R(1.3, 2.1), g: -20 });
  if (t > .4 && t < B && s.k % 3 === 0) { const a = R(6.283); T.por({ x: X + Math.cos(a) * 520, y: Y + Math.sin(a) * 520, vx: -Math.cos(a) * 760, vy: -Math.sin(a) * 760, im: iconeCurtir(ouro), r: R(12, 24), vira: 0, gira: 0, ang: a - 1.57, v: .55, g: 0 }); }
  const bate = t > B ? Math.max(0, ...[0, .38].map((q, i) => { const u = (t - B) % 1.5 - q; return u >= 0 ? Math.exp(-u * 9) * (i ? .65 : 1) : 0; })) : 0, nasce = mola(vai(t, 0, .7)), k = nasce * (1 + bate * .17) * (1 + ent3(sai) * .5);
  if (k > .01) { g.save(); g.globalAlpha = al; g.translate(X, Y); g.scale(k, k);
    g.shadowColor = c[0]; g.shadowBlur = 40 + nivel * 30; coracao(g, 0, 0, R0); g.fillStyle = '#2a0f22d0'; g.fill(); g.shadowBlur = 0;
    g.save(); coracao(g, 0, 0, R0); g.clip(); const alto = passa(R0 * .95, -R0 * 1.05, nivel), amp = 16 * (1 - vai(t, B - .3, B));
    for (const [fase, op, cor] of [[2, .55, c[2]], [0, 1, null]]) { g.globalAlpha = al * op; g.fillStyle = cor || degrade(g, -R0, R0 * .86, ouro ? ['#fff0b0', '#ffc23d', '#d97a0a'] : ['#ff8fb4', '#ff2d6f', '#b80c52']); g.beginPath(); g.moveTo(-R0 * 1.2, R0); for (let x = -R0 * 1.2; x <= R0 * 1.2; x += 12) g.lineTo(x, alto + Math.sin(x * .022 + t * 5 + fase) * amp - fase * 5); g.lineTo(R0 * 1.2, R0); g.fill(); }
    g.globalAlpha = al * .75; g.fillStyle = '#ffffff'; if (t < B) for (let i = 0; i < 7; i++) { const y = R0 * .8 - ((t * (60 + i * 17) + i * 53) % (R0 * 1.6)); if (y > alto + 20) { g.beginPath(); g.arc(Math.sin(i * 7 + t) * R0 * .6, y, 4 + i % 3 * 2, 0, TAU); g.fill(); } }
    g.restore(); g.globalAlpha = al; brilhoVidro(g, -R0 * .52, -R0 * .46, R0 * .3, R0 * .17, .85); g.lineWidth = 6; g.strokeStyle = '#ffffffb0'; coracao(g, 0, 0, R0); g.stroke(); g.restore(); }
  G.uma('cheio', B, () => { G.mudo || Som.efeito('msgolpe', 1); T.cx = X; T.cy = Y; T.corClarao = c[1]; T.clarao = (.3 + n * .1) * s.clarao; T.treme = (12 + n * 7) * s.tremor; for (let i = 0; i < 1 + n; i++) T.anel(X, Y, 340 + i * 100, i % 2 ? '#ffffff' : c[0], 30, .85, i * .1); T.estouro(X, Y, (40 + n * 25) * s.q, c, 1100); for (let i = 0; i < (18 + n * 14) * s.q; i++) { const a = R(6.283), f = R(280, 1150); T.por({ x: X, y: Y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - 200, im: iconeCurtir(ouro), r: R(14, 40), vira: 0, gira: R(-2, 2), v: R(1, 1.9), g: 600 }); } });
  G.uma('segunda', B + 1.5, () => { for (let i = 0; i < n; i++) T.anel(X, Y, 420 + i * 110, c[i % 3], 18, .7, i * .12); });
  G.uma('conta', .5, () => G.mudo || Som.efeito('msconta', [B - .5, 9, .6])); G.uma('fundo', B + .1, () => G.mudo || Som.efeito('msfundo', fim - B - .8)); [0, .38, 1.5, 1.88].forEach((q, i) => G.uma('tum' + i, B + q, () => G.mudo || Som.efeito('mscoracao', i % 2 ? .65 : 1)));
  rodape(T, G, t, B, al);
} };

/* monta o marco por cima de um alerta; o resto do motor trata como um marco grande */
export function comecarSocial(s, a, fonte, mudo) {
  const m = marcoSocial(a), n = MARCOS.indexOf(m) + 1, seguir = a.tipo === 'seguir', milhao = m === 1000000, cena = milhao ? (seguir ? SEGUIR_MILHAO : CURTIR_MILHAO) : seguir ? SEGUIR[m] : m > 100 ? CURTIR[m] : curtidas, cores = milhao ? CORES_MILHAO[a.tipo] : seguir ? CORES_SEGUIR(m) : m > 100 ? CORES_CURTIR(m) : ['#ff2d6f', '#ff9ec4', '#ffd1e0'];
  const G = s.grande = { m, alvo: a.quantidade, t: 0, feito: new Set(), mudo, dura: cena.dura || DURA_SOCIAL[m], cena, tipo: a.tipo, escopo: a.escopo, nome: (a.nome || '').slice(0, 22), n, ouro: false, cores, fonte }; G.uma = (id, em, f) => { if (G.t >= em && !G.feito.has(id)) { G.feito.add(id); G.ouvidos?.has(id) ? Som.semSom(f) : f(); } };
  return G;
}
