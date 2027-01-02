/* Moldura em volta da barra da meta: uma imagem da pessoa ou um dos enfeites prontos, desenhados aqui com as cores do tema.
   Cada enfeite é um desenho para a ponta esquerda (o da direita é o espelho) e um aro em volta da barra. Não entra no anel, no termômetro nem nos só números. */
import { h } from './peca.js';
import { endereco } from './arquivo.js';
const g = 'Moldura da barra', CABE = ['barra', 'marcos', 'etapas', 'faixa'], K = '#1a1420';
/* as cores entram já misturadas no desenho: um atributo de SVG não lê as variáveis da página */
const canais = c => { const x = /^#([0-9a-f]{6})/i.exec(c || ''); return x ? [0, 2, 4].map(i => parseInt(x[1].slice(i, i + 2), 16)) : [255, 196, 60]; }, mistura = (c, q, d) => { const a = canais(c), b = canais(d); return `rgb(${a.map((v, i) => Math.round(v * q + b[i] * (1 - q))).join()})`; }, escura = c => mistura(c, .62, '#140a1c'), clara = c => mistura(c, .55, '#ffffff');
const p = (d, f, mais = '') => `<path d="${d}" fill="${f}" stroke="${K}" stroke-width="3" stroke-linejoin="round" ${mais}/>`;
/* caixa de 120 por 120; a barra começa em x = 104 e passa pelo meio, em y = 60 */
const DESENHOS = {
  asas: ['Asas', (c1, c2) => [[104, 84, 40, 96, 20], [104, 72, 22, 78, 20], [104, 60, 8, 56, 20], [104, 48, 4, 30, 22], [104, 38, 12, 6, 24]].map(([x, y, px, py, e], i) => p(`M${x} ${y - 9}Q${(x + px) / 2 + 6} ${y - e} ${px} ${py}Q${(x + px) / 2 + 2} ${y + 10} ${x} ${y + 9}Z`, i % 2 ? clara(c1) : c1)).join('') + `<circle cx="102" cy="60" r="13" fill="${c2}" stroke="${K}" stroke-width="3"/><circle cx="98" cy="56" r="4" fill="#fff" opacity=".8"/>`],
  louros: ['Louros', (c1, c2) => { let s = `<path d="M100 104Q34 96 40 14" fill="none" stroke="${K}" stroke-width="9" stroke-linecap="round"/><path d="M100 104Q34 96 40 14" fill="none" stroke="${escura(c1)}" stroke-width="4" stroke-linecap="round"/>`; for (const [x, y, a] of [[84, 100, 8], [66, 92, 24], [52, 78, 46], [43, 60, 64], [39, 41, 80], [40, 22, 96]]) s += `<g transform="translate(${x} ${y}) rotate(${a})">${p('M0 0Q-14 -20 -34 -14Q-24 2 0 0Z', c1)}${p('M0 0Q-8 20 -28 24Q-30 6 0 0Z', clara(c1))}</g>`; return s + p('M90 92L112 100L104 112L84 108Z', c2); }],
  fita: ['Fita', (c1, c2) => p('M8 34L62 34L62 88L8 88L24 61Z', escura(c1)) + p('M44 88L62 88L62 102Z', '#1a1420') + p('M44 24L112 24L112 88L44 88Z', c1) + `<path d="M44 33H112M44 79H112" stroke="${c2}" stroke-width="4"/>` + p('M78 38L84 51L98 52L87 61L91 75L78 67L65 75L69 61L58 52L72 51Z', c2)],
  joias: ['Joias', (c1, c2) => p('M112 22H70Q34 22 34 60Q34 98 70 98H112V86H74Q50 86 50 60Q50 34 74 34H112Z', c1) + p('M6 60L30 32L54 60L30 88Z', c2) + `<path d="M6 60H54M30 32L20 60L30 88L40 60Z" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/>` + [[80, 28], [80, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${clara(c2)}" stroke="${K}" stroke-width="3"/><circle cx="${x - 3}" cy="${y - 3}" r="2.6" fill="#fff"/>`).join('')],
  raios: ['Raios', (c1, c2) => p('M104 8L40 20L62 42L4 52L54 64L30 92L76 82L70 114L112 84V20Z', c1) + p('M106 32L66 38L80 50L40 56L78 66L66 82L106 76Z', c2)],
  flores: ['Flores', (c1, c2) => { const flor = (x, y, r, a, b) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(t => `<ellipse cx="0" cy="${-r * .72}" rx="${r * .5}" ry="${r * .62}" transform="rotate(${t})" fill="${a}" stroke="${K}" stroke-width="2.6"/>`).join('')}<circle r="${r * .38}" fill="${b}" stroke="${K}" stroke-width="2.6"/></g>`; return p('M104 60Q70 20 30 26Q44 56 104 60Z', escura(c2)) + p('M104 62Q66 100 26 96Q40 64 104 62Z', escura(c2)) + flor(34, 60, 30, c1, '#fff') + flor(74, 30, 20, clara(c1), c2) + flor(74, 92, 20, clara(c1), c2); }],
};
/* quanto cada enfeite passa para cima do meio da barra, perto dela, em parte do tamanho dele */
const TOPO = { asas: .1, fita: .3, joias: .34, raios: .26, flores: .34 };
export const temMoldura = o => !!o.mold && CABE.includes(o.formato) && (o.mold !== 'minha' || !!o.mold_img);
const se = o => CABE.includes(o.formato), minha = o => se(o) && o.mold === 'minha';
export const OPCOES_MOLDURA = [
  { id: 'mold', nome: 'Moldura em volta da barra', tipo: 'escolha', itens: [['', 'Nenhuma'], ...Object.entries(DESENHOS).map(([k, [n]]) => [k, n]), ['minha', 'Uma imagem minha']], padrao: '', refaz: true, g, se },
  { id: 'mold_img', nome: 'A imagem, de preferência com o meio transparente', tipo: 'imagem', padrao: '', refaz: true, g, se: minha },
  { id: 'mold_tam', nome: 'Tamanho da moldura', tipo: 'faixa', min: 60, max: 180, padrao: 100, unidade: '%', g, se: o => se(o) && !!o.mold },
  { id: 'mold_est', nome: 'Altura da imagem', tipo: 'faixa', min: 40, max: 250, padrao: 100, unidade: '%', g, se: minha },
  { id: 'mold_y', nome: 'Subir ou descer a moldura', tipo: 'faixa', min: -60, max: 60, padrao: 0, unidade: ' px', g, se: o => se(o) && !!o.mold },
  { id: 'mold_tras', nome: 'Moldura atrás da barra', tipo: 'liga', padrao: false, refaz: true, g, se: minha },
  { id: 'mold_aro', nome: 'Aro em volta da barra', tipo: 'liga', padrao: true, refaz: true, g, se: o => se(o) && !!o.mold && o.mold !== 'minha' },
];
/* quanto a peça cresce para a moldura caber: [de cada lado, em cima e embaixo] */
export const sobraDaMoldura = o => { if (!temMoldura(o)) return [0, 0]; const t = (o.mold_tam || 100) / 100, y = Math.abs(+o.mold_y || 0); return o.mold === 'minha' ? [Math.max(0, Math.round(380 * 1.12 * t - 350)), 60 + y] : [Math.round(112 * t), Math.round(24 * t) + y]; };
export function criarMoldura(c) {
  const { o } = c; if (!temMoldura(o)) return [];
  if (o.mold === 'minha') { const im = h('img', { alt: '', draggable: false, src: endereco(c, 'imagens', o.mold_img) }), e = h('div.mold.minha' + (o.mold_tras ? '.tras' : ''), null, im); im.onload = () => e._por?.(); im.onerror = () => e.remove(); return [e]; }
  return [h('div.mold.de-' + o.mold, null, o.mold_aro !== false && h('i.aro'), h('i.ponta.esq'), h('i.ponta.dir'))];
}
/* a barra muda de altura e de lugar com o tema e com os textos: a moldura vai atrás dela */
export function arrumarMoldura(n, o) {
  const e = n.querySelector('.mold'), t = n.querySelector('.trilho,.etapas'); if (!e || !t?.offsetWidth) return; let x = 0, y = 0; for (let q = t; q && q !== n; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; }
  const L = t.offsetWidth, A = t.offsetHeight, k = (o.mold_tam || 100) / 100, s = e.style, px = (a, v) => s.setProperty(a, Math.round(v) + 'px'); px('--mx', x); px('--my', y + A / 2 + (+o.mold_y || 0)); px('--ml', L); px('--ma', A);
  let alto = o.mold_aro === false ? 0 : 7; if (o.mold === 'minha') { const im = e.firstChild, w = L * 1.12 * k, a = w * ((im.naturalHeight || 200) / (im.naturalWidth || 800)) * (o.mold_est || 100) / 100; px('--iw', w); px('--ih', a); alto = (a - A) / 2; } else { const pt = Math.max(92, Math.min(128, A * 2.6)) * k; px('--pt', pt); alto = Math.max(alto, pt * (TOPO[o.mold] || 0) - A / 2); }
  /* o título e o valor moram em cima da barra em quase todo tema: sobem só o que falta para a moldura não encostar neles */
  const cab = n.querySelector('.cab'); if (!cab || o.mold_tras) return; let cy = 0; for (let q = cab; q && q !== n; q = q.offsetParent) cy += q.offsetTop; const fim = cy + cab.offsetHeight; n.style.setProperty('--sobe', cy + cab.offsetHeight / 2 < y ? Math.round(Math.max(0, Math.min(90, alto - (+o.mold_y || 0) + 3 - (y - fim)))) + 'px' : '0px');
}
export function pintarMoldura(n, o) {
  const e = n.querySelector('.mold'); n.classList.toggle('com-mold', !!e); if (!e) return; const cor = o.cor + o.cor2; if (DESENHOS[o.mold] && e._cor !== cor) { e._cor = cor; const s = `<svg viewBox="0 0 120 120"><g transform="translate(10.4 6) scale(.9)">${DESENHOS[o.mold][1](/^#[0-9a-f]{6}/i.test(o.cor) ? o.cor : '#ffc43c', /^#[0-9a-f]{6}/i.test(o.cor2) ? o.cor2 : '#ffffff')}</g></svg>`; e.querySelectorAll('.ponta').forEach(x => { x.innerHTML = s; }); }
  const por = () => arrumarMoldura(n, n._o || o); e._por = por; por();
  if (!n._olhaMold) { n._olhaMold = new ResizeObserver(por); for (const q of ['.trilho', '.etapas', '.cab']) { const x = n.querySelector(q); if (x) n._olhaMold.observe(x); } document.fonts?.ready.then(() => n.isConnected && por()); setTimeout(() => n.isConnected && por(), 500); }
}
