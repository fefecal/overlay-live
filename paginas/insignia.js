/* Desenhos nossos: o coração do clube, uma joia que ganha metal, asas e coroa a cada dez níveis, e os ícones dos contadores. */
const S = 'http://www.w3.org/2000/svg', no = (t, p, ...f) => { const n = document.createElementNS(S, t); for (const k in p) n.setAttribute(k, p[k]); n.append(...f); return n; };
/* [nome, joia clara, joia escura, metal claro, metal escuro, penas de cada lado] */
export const DEGRAUS = [['Bronze', '#ff9a52', '#7d2f0c', '#e2a06d', '#5f3216', 0], ['Prata', '#a9dcff', '#2d5688', '#f4f8ff', '#66738a', 4], ['Ouro', '#ffd84a', '#a84c05', '#fff0a6', '#a86b08', 5], ['Esmeralda', '#4dffb0', '#045a45', '#fff0a6', '#a0690a', 6], ['Rubi', '#ff5277', '#74002d', '#ffeab0', '#a8650c', 7]];
export const degrau = n => Math.min(4, Math.max(0, Math.floor((n - 1) / 10)));
const mistura = (a, b, q) => { const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * Math.min(1, Math.max(0, q)))).join()})`; };
/* o coração, de -1 a 1: contorno, miolo e as faces da lapidação */
const curva = t => [Math.sin(t) ** 3 * .98, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16.5], N = 18, FORA = Array.from({ length: N }, (_, i) => curva((i + .5) / N * 6.2832)), DENTRO = Array.from({ length: N / 2 }, (_, i) => { const [x, y] = curva((i + .5) / N * 12.5664); return [x * .56, (y + .05) * .54 - .06]; });
export const FACES = (() => {
  const l = [], luz = (p, k) => { const x = p.reduce((s, v) => s + v[0], 0) / p.length, y = p.reduce((s, v) => s + v[1], 0) / p.length, m = Math.hypot(x, y) || 1; return { p, x, y, luz: .5 - (x / m * .5 + y / m * .82) * .42 + ((k * 7) % 5 - 2) * .045 }; };
  for (let i = 0; i < N / 2; i++) { const a = FORA[2 * i], b = FORA[2 * i + 1], c = FORA[(2 * i + 2) % N], d = DENTRO[i], e = DENTRO[(i + 1) % (N / 2)]; l.push(luz([a, b, d], 3 * i), luz([b, e, d], 3 * i + 1), luz([b, c, e], 3 * i + 2)); }
  return l;
})();
const traca = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }, CHEIO = Array.from({ length: 72 }, (_, i) => curva(i / 72 * 6.2832));
export const corDaFace = (d, q) => q > .62 ? mistura(DEGRAUS[d][1], '#ffffff', (q - .62) * 1.7) : mistura(DEGRAUS[d][2], DEGRAUS[d][1], q / .62);
const feitas = new Map(), folha = (k, w, a, escala, f) => { if (!feitas.has(k)) { const c = document.createElement('canvas'); c.width = w * escala; c.height = a * escala; const g = c.getContext('2d'); g.scale(escala, escala); g.lineJoin = 'round'; f(g); feitas.set(k, c); } return feitas.get(k); };
/* três camadas prontas por degrau: a joia, uma asa e a coroa. Quem anima só junta as três */
export const joia = (d, tam) => folha(`j${d}/${tam}`, 2.6, 2.6, tam, g => {
  const [, claro, escuro, m1, m2] = DEGRAUS[d]; g.translate(1.3, 1.28); const metal = g.createLinearGradient(-1, -1, 1, 1.1); [m1, m2, m1, m2, m1].forEach((c, i) => metal.addColorStop(i / 4, c));
  g.save(); g.scale(1.2, 1.18); traca(g, CHEIO); g.fillStyle = '#0b0a10'; g.shadowColor = '#000a'; g.shadowBlur = tam * .07; g.shadowOffsetY = tam * .05; g.fill(); g.restore(); g.save(); g.scale(1.155, 1.135); traca(g, CHEIO); g.fillStyle = metal; g.fill(); g.restore(); g.save(); g.scale(1.03, 1.03); traca(g, CHEIO); g.fillStyle = m2; g.fill(); g.restore();
  if (d > 1) for (let i = 1; i < 18; i++) { const [x, y] = curva(i / 18 * 6.2832); g.beginPath(); g.arc(x * 1.092, y * 1.085, .034, 0, 7); g.fillStyle = '#fff8dc'; g.fill(); }
  g.save(); traca(g, CHEIO); g.clip(); g.fillStyle = escuro; g.fill(); for (const f of FACES) { traca(g, f.p); g.fillStyle = corDaFace(d, f.luz); g.fill(); g.strokeStyle = '#ffffff30'; g.lineWidth = .012; g.stroke(); }
  traca(g, DENTRO); const mesa = g.createLinearGradient(-.4, -.6, .3, .6); mesa.addColorStop(0, mistura(claro, '#ffffff', .4)); mesa.addColorStop(.5, claro); mesa.addColorStop(1, mistura(claro, escuro, .75)); g.fillStyle = mesa; g.fill(); g.strokeStyle = '#ffffff9c'; g.lineWidth = .018; g.stroke();
  const br = g.createRadialGradient(-.45, -.62, 0, -.45, -.62, .5); br.addColorStop(0, '#fffffff0'); br.addColorStop(.35, '#ffffff66'); br.addColorStop(1, '#fff0'); g.fillStyle = br; g.beginPath(); g.ellipse(-.46, -.6, .36, .17, -.55, 0, 7); g.fill(); const fundo = g.createRadialGradient(.1, .75, 0, .1, .75, .8); fundo.addColorStop(0, mistura(claro, '#ffffff', .3).replace(')', ',.55)').replace('rgb', 'rgba')); fundo.addColorStop(1, '#fff0'); g.fillStyle = fundo; g.fillRect(-1, -.2, 2, 1.4); g.restore();
});
export const asa = (d, tam) => DEGRAUS[d][5] ? folha(`a${d}/${tam}`, 2.2, 2.6, tam, g => { /* o ombro fica em (.3, 1.5) */
  const [, claro, , m1, m2, q] = DEGRAUS[d]; g.translate(.3, 1.5); const pena = (ang, c, larg, tinta) => { g.save(); g.rotate(ang); g.beginPath(); g.moveTo(0, -larg * .45); g.bezierCurveTo(c * .35, -larg * 1.15, c * .8, -larg * .9, c, larg * .1); g.bezierCurveTo(c * .8, larg * .75, c * .35, larg * .85, 0, larg * .5); g.closePath(); g.fillStyle = tinta(c); g.fill(); g.strokeStyle = '#0b0a10'; g.lineWidth = .035; g.stroke(); g.beginPath(); g.moveTo(.1, 0); g.quadraticCurveTo(c * .5, -larg * .28, c * .9, larg * .06); g.strokeStyle = '#ffffff70'; g.lineWidth = .016; g.stroke(); g.restore(); };
  const metal = c => { const x = g.createLinearGradient(0, 0, c, 0); x.addColorStop(0, m2); x.addColorStop(.45, m1); x.addColorStop(1, d > 2 ? claro : m1); return x; }, curto = c => { const x = g.createLinearGradient(0, 0, c, 0); x.addColorStop(0, m2); x.addColorStop(1, '#ffffff'); return x; }, alcance = [0, .95, 1.15, 1.36, 1.6][d];
  for (let i = 0; i < q; i++) { const f = i / (q - 1); pena(.42 - f * 1.42, alcance * (.62 + .38 * Math.sin(.5 + f * 1.9)), .2 + .03 * d, metal); } for (let i = 0; i < q - 1; i++) { const f = i / (q - 2); pena(.3 - f * 1.2, alcance * .5 * (.75 + .25 * f), .17, curto); }
}) : null;
export const coroa = tam => folha('c' + tam, 1.6, 1.1, tam, g => {
  g.translate(.8, 1); const o = g.createLinearGradient(-.6, 0, .6, 0); ['#a8650c', '#fff0a6', '#d9930f', '#fff6c8', '#a8650c'].forEach((c, i) => o.addColorStop(i / 4, c)); g.beginPath(); g.moveTo(-.56, 0); g.lineTo(-.68, -.55); g.lineTo(-.34, -.3); g.lineTo(0, -.78); g.lineTo(.34, -.3); g.lineTo(.68, -.55); g.lineTo(.56, 0); g.quadraticCurveTo(0, .12, -.56, 0); g.closePath(); g.fillStyle = o; g.fill(); g.strokeStyle = '#3b2204'; g.lineWidth = .05; g.stroke();
  for (const [x, y, c, r] of [[-.68, -.57, '#fff', .07], [0, -.8, '#fff', .085], [.68, -.57, '#fff', .07], [0, -.17, '#ff3b62', .1], [-.32, -.13, '#38d6ff', .06], [.32, -.13, '#38d6ff', .06]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = .03; g.stroke(); g.beginPath(); g.arc(x - r * .3, y - r * .35, r * .3, 0, 7); g.fillStyle = '#fffc'; g.fill(); }
});
/* junta tudo em (x, y). r: meia largura do coração. abre: asas de 0 a 1; bate: -1 a 1 mexe as asas; topo: 0 a 1 desce a coroa */
export function desenharCoracao(g, x, y, r, nivel, { tam = 200, abre = 1, bate = 0, topo = 1, sx = 1, sy = 1, ang = 0, al = 1, numero = nivel, joiaSo = false } = {}) {
  if (al <= 0 || r <= 0) return; const d = degrau(nivel), A = asa(d, tam); g.save(); g.globalAlpha *= al; g.translate(x, y); g.rotate(ang); g.scale(r * sx, r * sy);
  if (A && abre > .02 && !joiaSo) for (const l of [-1, 1]) { g.save(); g.scale(l, 1); g.translate(.62, -.12); g.rotate((1 - abre) * 1.25 + bate * .11); g.scale(.35 + .65 * abre, .25 + .75 * abre); g.drawImage(A, -.3, -1.5, 2.2, 2.6); g.restore(); }
  g.drawImage(joia(d, tam), -1.3, -1.28, 2.6, 2.6); if (d > 2 && topo > 0 && !joiaSo) { g.save(); g.globalAlpha *= Math.min(1, topo * 2); g.translate(0, -.72 - (1 - topo) * 1.6); g.rotate((1 - topo) * .5); g.drawImage(coroa(tam), -.8, -1, 1.6, 1.1); g.restore(); }
  if (numero !== '') { const t = String(numero); g.font = `900 ${t.length > 2 ? .62 : .84}px Onest,system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = .2; g.strokeStyle = '#12080c'; g.strokeText(t, 0, -.02); g.fillStyle = '#ffffff'; g.fillText(t, 0, -.02); } g.restore();
}
/* a versão pequena, para o chat, a lista de fãs e a página. O tamanho na tela é do CSS */
export function insignia(nivel) {
  const d = degrau(nivel), c = document.createElement('canvas'), w = [2.5, 4, 4.3, 4.6, 5][d], a = d > 2 ? 3 : 2.55; c.width = 192; c.height = Math.round(192 * a / w); c.className = 'insignia d' + d; c.style.setProperty('--asa', w / 2.5); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Nível ${nivel}, ${DEGRAUS[d][0]}`);
  desenharCoracao(c.getContext('2d'), 96, c.height - 1.24 * 192 / w, 192 / w, nivel, { tam: 96 }); return c;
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
