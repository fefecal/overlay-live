/* Desenhos nossos: a insígnia do clube, com cor e forma que mudam a cada dez níveis, e os ícones dos contadores. */
const S = 'http://www.w3.org/2000/svg', no = (t, p, ...f) => { const n = document.createElementNS(S, t); for (const k in p) n.setAttribute(k, p[k]); n.append(...f); return n; };
export const DEGRAUS = [['Bronze', '#c98352', '#7a4422'], ['Prata', '#c9d3e2', '#6f7d95'], ['Ouro', '#ffcf4d', '#b47708'], ['Esmeralda', '#4fe0a0', '#0c7a55'], ['Rubi', '#ff6f8b', '#a3123c']];
export const degrau = n => Math.min(4, Math.max(0, Math.floor((n - 1) / 10)));
const ASAS = ['', 'M8 34 0 26l3 14 9 6Zm48 0 8-8-3 14-9 6Z', 'M9 30-3 17l3 16 5 12 9 5Zm46 0L67 17l-3 16-5 12-9 5Z', 'M9 30-5 13l2 15 3 11 4 9 10 4Zm46 0L69 13l-2 15-3 11-4 9-10 4Z', 'M9 28-7 7l1 17 3 13 4 10 5 7 9 1Zm46 0L71 7l-1 17-3 13-4 10-5 7-9 1Z'];
export function insignia(nivel) {
  const d = degrau(nivel), [nome, claro, escuro] = DEGRAUS[d], c = 'M32 60C16 48 7 38 7 24A14 14 0 0 1 32 15 14 14 0 0 1 57 24C57 38 48 48 32 60Z';
  const s = no('svg', { viewBox: '-8 0 80 66', class: 'insignia d' + d, role: 'img', 'aria-label': `Nível ${nivel}, ${nome}` });
  if (ASAS[d]) s.append(no('path', { d: ASAS[d], fill: escuro })); if (d > 2) s.append(no('path', { d: 'M20 11 17-1l8 6 7-8 7 8 8-6-3 12Z', transform: 'translate(0 3)', fill: '#ffcf4d', stroke: '#8a5a08', 'stroke-width': 1.5 }));
  s.append(no('path', { d: c, fill: escuro, stroke: '#0b0d12', 'stroke-width': 3, 'stroke-linejoin': 'round' }), no('path', { d: c, fill: claro, transform: 'translate(4.2 3.2) scale(.87)' }), no('path', { d: 'M13 22c1-6 7-9 12-6-5 1-8 4-9 9-1 3-4 1-3-3Z', fill: '#ffffffc0' }));
  const t = no('text', { x: 32, y: 43, 'text-anchor': 'middle', 'font-size': nivel > 99 ? 19 : 25, 'font-weight': 800, 'font-family': 'Onest,system-ui,sans-serif', fill: '#14100c' }); t.textContent = nivel; s.append(t); return s;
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
