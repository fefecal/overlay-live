import { h } from './peca.js';
/* Os selos do TikTok ao lado do nome: o nível de quem manda presente (a joia e o número) e o clube de fãs (o coração e o nome do time).
   O desenho, o texto e a cor são os que o TikTok mandou para aquela pessoa. Quando o desenho não vem, entra um nosso, que se lê igual. */
const SVG = s => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 96 96">${s}</svg>`);
/* [cor, sombra, luz, fundo do selo]: a joia muda de corte e de cor a cada dez níveis, e o coração muda de cor */
const JOIAS = [['#5aa9ff', '#1f5fd0', '#d9ecff', '#3566c9'], ['#5b83ff', '#2b3fd0', '#dbe3ff', '#3a4fd0'], ['#8f74ff', '#4a2bd6', '#ece6ff', '#4b35c4'], ['#c56bff', '#7a1fd6', '#f7e3ff', '#6a2bb8'], ['#ff6fd0', '#b3168f', '#ffe3f6', '#94218f']];
const CORACOES = [['#ff8a5c', '#e5432f', '#ffe1d3', '#8f3a2c'], ['#ffa23d', '#e8641a', '#fff0d0', '#98481c'], ['#ff6f91', '#d9245a', '#ffe0e8', '#96294a'], ['#f562c4', '#b01c93', '#ffe2f6', '#862470'], ['#a877ff', '#5f2bd1', '#efe5ff', '#55309c']], VAZIO = ['#9aa3b5', '#5c6579', '#f1f4fa', '#4a5162'];
export const faixa = n => Math.min(4, Math.max(0, Math.floor((n || 0) / 10)));
export const coresDoSelo = (tipo, n) => !n ? VAZIO : (tipo === 'nivel' ? JOIAS : CORACOES)[faixa(n)];
/* cada corte: o contorno e as facetas, de clara (0) a escura (3) */
const CORTES = [
  ['48 8 86 48 48 88 10 48', [['48 8 86 48 48 48', 1], ['48 8 10 48 48 48', 0], ['10 48 48 88 48 48', 2], ['86 48 48 88 48 48', 3]]],
  ['28 12 68 12 88 48 68 84 28 84 8 48', [['28 12 68 12 60 30 36 30', 0], ['68 12 88 48 72 48 60 30', 1], ['88 48 68 84 60 66 72 48', 3], ['68 84 28 84 36 66 60 66', 3], ['28 84 8 48 24 48 36 66', 2], ['8 48 28 12 36 30 24 48', 1], ['36 30 60 30 72 48 60 66 36 66 24 48', 1]]],
  ['26 14 70 14 90 38 48 88 6 38', [['26 14 48 14 34 38 6 38', 0], ['48 14 70 14 90 38 62 38', 1], ['48 14 62 38 34 38', 0], ['6 38 34 38 48 88', 2], ['34 38 62 38 48 88', 1], ['62 38 90 38 48 88', 3]]],
  ['30 10 66 10 84 24 90 42 48 90 6 42 12 24', [['30 10 66 10 58 24 38 24', 0], ['66 10 84 24 70 42 58 24', 1], ['84 24 90 42 70 42', 2], ['30 10 12 24 26 42 38 24', 0], ['12 24 6 42 26 42', 1], ['38 24 58 24 70 42 26 42', 1], ['6 42 26 42 48 90', 2], ['26 42 48 42 48 90', 1], ['48 42 70 42 48 90', 2], ['70 42 90 42 48 90', 3]]],
  ['48 6 62 24 84 18 78 40 92 54 72 62 66 86 48 72 30 86 24 62 4 54 18 40 12 18 34 24', [['48 6 62 24 48 46 34 24', 0], ['84 18 78 40 48 46 62 24', 1], ['92 54 72 62 48 46 78 40', 2], ['66 86 48 72 48 46 72 62', 3], ['30 86 24 62 48 46 48 72', 2], ['4 54 18 40 48 46 24 62', 1], ['12 18 34 24 48 46 18 40', 0]]],
];
const CORACAO = 'M48 87C21 65 8 49 8 31 8 18 18 9 29 9c8 0 15 4 19 11 4-7 11-11 19-11 11 0 21 9 21 22 0 18-13 34-40 56Z', prontos = new Map();
/* borda: o contorno branco, para o desenho grande da festa */
export function desenhoNosso(tipo, n, borda) {
  const k = tipo + (n ? faixa(n) : 'x') + !!borda; if (prontos.has(k)) return prontos.get(k); const [cor, som, luz] = coresDoSelo(tipo, n), fora = (q, d) => borda ? `<${q} ${d} fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>` : ''; let s;
  if (tipo === 'nivel') { const [fio, facetas] = CORTES[faixa(n)], tons = [luz, cor, som, som]; s = fora('polygon', `points="${fio}"`) + `<polygon points="${fio}" fill="${cor}"/>` + facetas.map(([p, t]) => `<polygon points="${p}" fill="${tons[t]}" fill-opacity="${[.9, .55, .6, 1][t]}" stroke="${luz}" stroke-opacity=".8" stroke-width="1.6" stroke-linejoin="round"/>`).join(''); }
  else s = `<defs><linearGradient id="g" x1=".2" y1="0" x2=".7" y2="1"><stop stop-color="${cor}"/><stop offset="1" stop-color="${som}"/></linearGradient></defs>${fora('path', `d="${CORACAO}"`)}<path d="${CORACAO}" fill="url(#g)"/><path d="M17 33c0-9 5-15 13-16" fill="none" stroke="${luz}" stroke-width="5.5" stroke-linecap="round" opacity=".85"/>`;
  s = SVG(borda ? `<g transform="translate(48 48) scale(.9) translate(-48 -48)">${s}</g>` : s); prontos.set(k, s); return s;
}
/* o que a pessoa tem para mostrar. Um teste ou um app de antes manda só o nível do clube */
export const selosDe = m => m.selos?.length ? m.selos : m.clube > 0 ? [{ tipo: 'clube', nivel: m.clube }] : [];
const nome = s => s.tipo === 'nivel' ? `Nível ${s.nivel} de doador` : `Clube de fãs${s.texto ? ' ' + s.texto : ''}, nível ${s.nivel}`;
export function selo(s) {
  const nosso = () => desenhoNosso(s.tipo, s.nivel || 1), i = h('img', { alt: '', decoding: 'async', draggable: false }); i.onerror = () => { i.onerror = null; i.src = nosso(); }; i.src = s.imagem || nosso();
  const texto = s.texto || (s.imagem && s.tipo === 'clube' ? '' : s.nivel || ''), n = h('span.tt.' + s.tipo, { role: 'img', title: nome(s), ariaLabel: nome(s) }, i, texto !== '' && h('span', null, texto)); n.style.setProperty('--tt', s.cor || coresDoSelo(s.tipo, s.nivel || 1)[3]); if (s.fundo) n.style.setProperty('--tt-f', `url(${JSON.stringify(s.fundo)})`); return n;
}
export const selos = m => { const l = selosDe(m); return l.length ? h('span.tts', null, l.map(selo)) : null; };
