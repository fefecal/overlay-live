import FOLHA from './coracao3d.js';
/* Desenhos nossos: o coração do clube, em 3D de metal ou vidro, com anéis em volta nos níveis altos, e os ícones dos contadores. */
const S = 'http://www.w3.org/2000/svg', no = (t, p, ...f) => { const n = document.createElementNS(S, t); for (const k in p) n.setAttribute(k, p[k]); n.append(...f); return n; };
/* [nome, cor, sombra, luz, quanto é metal, anéis, contas em cada anel] */
export const DEGRAUS = [['Bronze', '#ff9a52', '#481304', '#ffe0c0', 1, 0, 0], ['Prata', '#b9cae0', '#1f2b42', '#ffffff', 1, 1, 0], ['Ouro', '#ffc02e', '#6b2600', '#fff3b8', 1, 1, 3], ['Esmeralda', '#12cf86', '#002e2b', '#c9ffe6', 0, 2, 3], ['Rubi', '#ff1f4b', '#3d0014', '#ffc4cf', 0, 2, 5]], VAZIO = ['Vazio', '#59637a', '#0b0e16', '#e6edff', 0, 0, 0];
export const degrau = n => Math.min(4, Math.max(0, Math.floor((n - 1) / 10)));
const T = 288, Q = 24, LADO = 2.407, folha = new Image(), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), prontas = new Map(); let ok = false; const espera = [];
folha.src = FOLHA; export const carregou = folha.decode().then(() => { ok = true; espera.splice(0).forEach(f => f()); }).catch(() => {});
export const quandoPronto = f => ok ? f() : espera.push(f);
/* pinta um quadro na cor do degrau. Só os quadros usados são pintados, e uma vez cada. d = 5 é o vidro vazio */
function quadro(d, i) {
  const k = d * Q + i; if (prontas.has(k)) return prontas.get(k); const le = document.createElement('canvas'); le.width = T; le.height = T * 4; const g = le.getContext('2d', { willReadFrequently: true }); for (let c = 0; c < 4; c++) g.drawImage(folha, i % 6 * T, (c * 4 + (i / 6 | 0)) * T, T, T, 0, c * T, T, T);
  const v = g.getImageData(0, 0, T, T * 4).data, c = document.createElement('canvas'); c.width = c.height = T; const o = c.getContext('2d'), s = o.createImageData(T, T), p = s.data, [, cor, som, luz, metal] = DEGRAUS[d] || VAZIO, A = rgb(som), B = rgb(cor), C = rgb(luz), n = T * T * 4;
  for (let j = 0; j < n; j += 4) { const a = v[3 * n + j]; if (!a) continue; let q = v[j] / 255; if (metal) q = Math.min(1, Math.max(0, q * .42 + v[2 * n + j] / 255 * .62 - .06)); const e = v[n + j] / 255 * .92, m = q / .62, w = Math.max(0, (q - .62) / .38) * .7; for (let z = 0; z < 3; z++) { const x = m < 1 ? A[z] + (B[z] - A[z]) * m : B[z] + (C[z] - B[z]) * w; p[j + z] = x + (255 - x) * e; } p[j + 3] = a < 12 ? 0 : a; }
  o.putImageData(s, 0, 0); prontas.set(k, c); return c;
}
/* só o corpo. r é meia largura; giro em radianos */
export function corpo(g, x, y, r, d, giro = 0) { if (!ok || r <= 0) return; const L = LADO * r; g.drawImage(quadro(d, ((Math.round(giro / Math.PI * Q) % Q) + Q) % Q), x - L / 2, y - L / 2, L, L); }
/* meio anel de metal: atras é a metade de trás. ate: quanto da volta já foi escrita, de 0 a 1 */
function anel(g, r, lado, atras, ate, t, d) {
  if (ate <= 0) return; const [, cor, , luz, , , contas] = DEGRAUS[d], R = r * 1.52, q = .27; g.save(); g.rotate(lado * -.3); g.scale(1, q); const m = g.createLinearGradient(-R, 0, R, 0), M = d === 1 ? ['#5f6f88', '#ffffff', '#93a5bf', '#ffffff', '#5f6f88'] : ['#8a4b05', '#fff3b8', '#e39a16', '#fff6c8', '#8a4b05']; M.forEach((c, i) => m.addColorStop(i / 4, c)); const de = atras ? Math.PI : 0, fim = de + Math.PI * Math.min(1, ate);
  g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R, de, fim); g.save(); g.scale(1, 1 / q); g.restore(); g.globalAlpha *= atras ? .8 : 1; g.strokeStyle = '#0006'; g.lineWidth = r * .15; g.stroke(); g.strokeStyle = m; g.lineWidth = r * .1; g.stroke(); g.restore();
  for (let i = 0; i < contas; i++) { const a = ((t * .55 * lado + i / contas) % 1 + 1) % 1 * 6.2832, tras = a > Math.PI; if (tras !== atras || ate < 1) continue; const x = Math.cos(a) * R, y = Math.sin(a) * R * q, z = r * (tras ? .075 : .1), c = Math.cos(lado * -.3), s = Math.sin(lado * -.3), X = x * c - y * s, Y = x * s + y * c, b = g.createRadialGradient(X - z * .3, Y - z * .4, 0, X, Y, z); b.addColorStop(0, '#ffffff'); b.addColorStop(.35, luz); b.addColorStop(1, cor); g.beginPath(); g.arc(X, Y, z, 0, 7); g.fillStyle = b; g.fill(); }
}
/* o número, no meio exato do coração, medido pelo desenho das letras e não pela linha de texto */
export function algarismos(g, x, y, r, texto, som, giro = 0, al = 1) {
  const t = String(texto), k = Math.abs(Math.cos(giro)); if (!t || k < .12) return; g.save(); g.translate(x, y - r * .1); g.scale(k, 1); g.globalAlpha *= al; const px = r * (t.length > 3 ? .5 : t.length > 2 ? .64 : .86); g.font = `800 ${px}px Onest,system-ui,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.letterSpacing = `${-px * .05}px`; const m = g.measureText(t), X = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, Y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.lineJoin = 'round'; g.strokeStyle = som; g.lineWidth = r * .15; g.globalAlpha *= .85; g.strokeText(t, X, Y + r * .035); g.globalAlpha = g.globalAlpha / .85; g.fillStyle = '#ffffff'; g.fillText(t, X, Y); g.restore();
}
/* tudo junto em (x, y), que é o centro do coração. aneis: 0 a 1 escreve os anéis; t: tempo, para as contas andarem */
export function desenharCoracao(g, x, y, r, nivel, { giro = 0, aneis = 1, sx = 1, sy = 1, ang = 0, al = 1, numero = nivel, t = 0, d = degrau(nivel) } = {}) {
  if (al <= 0 || r <= 0) return; const D = DEGRAUS[d] || VAZIO, q = D[5]; g.save(); g.globalAlpha *= al; g.translate(x, y); g.rotate(ang); g.scale(sx, sy); for (let i = 0; i < q; i++) anel(g, r, i ? -1 : 1, true, aneis * 2 - 1, t, d); corpo(g, 0, 0, r, d, giro); algarismos(g, 0, 0, r, numero, D[2], giro); for (let i = 0; i < q; i++) anel(g, r, i ? -1 : 1, false, aneis * 2, t, d); g.restore();
}
/* a versão pequena, para o chat, a lista de fãs e a página: só o coração e o número. O tamanho na tela é do CSS */
export function insignia(nivel) {
  const d = degrau(nivel), c = document.createElement('canvas'); c.width = c.height = 144; c.className = 'insignia d' + d; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Nível ${nivel}, ${DEGRAUS[d][0]}`); quandoPronto(() => { const g = c.getContext('2d'); corpo(g, 72, 72, 66, d, .13); algarismos(g, 72, 72, 74, nivel, DEGRAUS[d][2]); }); return c;
}
export const ICONES_CONTADOR = { // [nome, desenho em 24x24]
  caveira: ['Caveira', 'M12 2C6.500 2 3 5.700 3 10.400c0 3 1.400 5.200 3.500 6.500V20a1.500 1.500 0 0 0 1.500 1.500h1.300V19h1.700v2.500h2V19h1.700v2.500H16a1.500 1.500 0 0 0 1.500-1.500v-3.100C19.600 15.600 21 13.400 21 10.400 21 5.700 17.500 2 12 2ZM8.300 13.500a2.300 2.300 0 1 1 0-4.600 2.300 2.300 0 0 1 0 4.600Zm7.400 0a2.300 2.300 0 1 1 0-4.600 2.300 2.300 0 0 1 0 4.600ZM12 13l1.300 2.800h-2.600Z'],
  trofeu: ['Troféu', 'M7 2h10v2h4v4c0 3-2 5-4.700 5.200A5.500 5.500 0 0 1 13.200 15.700V18H17v4H7v-4h3.800v-2.300a5.500 5.500 0 0 1-3.100-2.500C5 13 3 11 3 8V4h4Zm0 4H5v2c0 1.500.800 2.600 2 3Zm10 0v5c1.200-.4 2-1.500 2-3V6Z'],
  raio: ['Raio', 'M14 1 4 14h6l-1.500 9L20 9.500h-7Z'], alvo: ['Alvo', 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22Zm0 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'],
  estrela: ['Estrela', 'm12 1.500 3.200 6.700 7.300 1-5.300 5.100 1.300 7.300L12 18l-6.500 3.600 1.300-7.300L1.500 9.200l7.300-1Z'], coracao: ['Coração', 'M12 21.500C5 16 2 12.700 2 8.600A5.400 5.400 0 0 1 12 6a5.400 5.400 0 0 1 10 2.600c0 4.100-3 7.400-10 12.900Z'],
  bandeira: ['Bandeira', 'M4 1h3v1.500h14L17.500 8 21 13.500H7V23H4Z'], fogo: ['Fogo', 'M13 1c1 4 6 6.500 6 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500 0 2 .7 3 1.800 3.500C9.500 7 11 4 13 1Zm-.500 12c-1.800 1.500-2.800 2.700-2.800 4.300a2.500 2.500 0 0 0 5 0c0-1.600-1.200-2.600-2.200-4.300Z'],
  susto: ['Susto', 'M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22ZM8 11.500a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm8 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM12 20a3.200 3.700 0 1 1 0-7.400A3.200 3.700 0 0 1 12 20Z'], copo: ['Água', 'M4 2h16l-2 20H6Zm2.700 5 .4 4c2 1.500 3.300-1 5.100 0s2.700 1 4.700 0l.4-4Z'],
};
export const iconeContador = n => no('svg', { viewBox: '0 0 24 24', class: 'ico-c', 'aria-hidden': 'true' }, no('path', { d: (ICONES_CONTADOR[n] || ICONES_CONTADOR.estrela)[1], fill: 'currentColor', 'fill-rule': 'evenodd' }));
