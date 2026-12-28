/* A página Temas: a curadoria. Cada tema aparece vestindo uma live inteira, com quando usar, quando não usar e as paletas. */
import { h } from './peca.js';
import { FAMILIAS, vestirPaleta } from './familias.js';
import { vestirAparte } from './aparte.js';
import { ler, guardar } from './fonte.js';
import { CENAS } from './overlays/momento.js';
/* a live de mostra: [tipo, x, y, largura, altura, tamanho, opções] em 1080x1920 */
const LIVE = [['meta', 160, 96, 760, 150, 1, {}], ['ultimo', 160, 276, 680, 130, .82, {}], ['chat', 50, 1396, 700, 520, .88, {}], ['momento', 0, 380, 1080, 1080, 1, {}]];
export function criarTemas(k) {
  let atual = ler('tema', 'estadio'), pal = {};
  const amostras = tema => [FAMILIAS[tema].paletas, FAMILIAS[tema].opcoes];
  /* botões das quatro paletas; serve também ao Personalizar */
  const paletas = (tema, ao, op) => {
    if (!FAMILIAS[tema]) return ''; // imagem e vídeo não têm tema
    const [l, base] = amostras(tema), igual = i => { const v = vestirPaleta(tema, i); return typeof op === 'number' ? op === i : ['cor', 'cor2', 'fundo', 'texto'].every(c => (op?.[c] ?? base[c]) === (v[c] ?? base[c])); };
    return h('div.paletas', { role: 'group', 'aria-label': 'Paletas' }, l.map(([nome, cor, cor2, fundo, texto], i) => h('button', { type: 'button', 'aria-pressed': igual(i), title: nome, onclick: () => ao(i) }, h('i', null, [fundo, cor, cor2, texto || base.texto].map(c => h('b', { style: 'background:' + c }))), nome)));
  };
  function pagina() {
    const lista = h('div.colecoes.temas-lista', { role: 'group', 'aria-label': 'Temas' }), ficha = h('div'); let abertas = [];
    const peca = (tipo, opcoes, op) => { const v = k.previa({ id: 't-' + tipo, tipo, estilo: atual, opcoes: { ...vestirPaleta(atual, pal[atual] || 0), ...opcoes } }, op); abertas.push(v); return v; };
    /* o visual à parte: só alguns tipos têm, então mostra um de cada em vez da live inteira */
    const METAIS = ['presentescombinados', 'tops', 'melhorsequencia', 'metapresente'], metal = () => {
      guardar('tema', atual); lista.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === atual)); const A = k.MOD.melhorpresente.aparte;
      const um = (t, i) => { const v = k.previa(vestirAparte(k.MOD[t], { id: 'mt-' + t, tipo: t, opcoes: {} }, i), { folga: .92, max: 1 }); abertas.push(v); v.el.classList.add('cena', 'c-' + k.ajustes.fundo); return h('a', { href: '#/criar/' + t, onclick: () => k.rascunhar(vestirAparte(k.MOD[t], { tipo: t, opcoes: {} }, i)) }, v.el, h('b', null, k.MOD[t].nome)); };
      ficha.replaceChildren(h('div.metais', null, h('div.linha', null, h('div', null, h('h2', null, A.nome), h('p', null, 'Um visual só dos presentes em destaque e dos rankings: sem caixa, com letras em relevo. Fica à parte de propósito. Vestir a live com um tema não muda quem usa este.')), k.botao('Ver na galeria', 'galeria', () => k.verNaGaleria('metal'), '.forte')), h('div.metais-g', null, METAIS.map(t => um(t, 0))), h('h3', null, 'Nas outras cores'), h('div.metais-g.menor', null, A.itens.slice(1, 5).map(([n], i) => { const e = um('melhorpresente', i + 1); e.lastChild.textContent = n; return e; }))));
    };
    const pintar = () => {
      abertas.forEach(v => v.largar()); abertas = []; if (atual === 'metal') return metal(); const f = FAMILIAS[atual], i = pal[atual] || 0; guardar('tema', atual); lista.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === atual));
      const vitrine = h('div.vitrine.cena.c-' + k.ajustes.fundo, { role: 'img', 'aria-label': `Uma live inteira no tema ${f.nome}` }, LIVE.map(([t, x, y, w, a, q, op]) => { const v = peca(t, { ...op, ...(t === 'momento' && { cena: f.cena }) }, { folga: 1, max: 3 }); v.el.style.cssText = `left:${x / 10.8}%;top:${y / 19.2}%;width:${w * q / 10.8}%;height:${a * q / 19.2}%`; return v.el; }));
      const par = h('div.cena-par', null, h('img', { src: window.CENAS_FOTOS?.[f.cena] || `cenas/${f.cena}.webp`, alt: '' }), h('p', null, `${CENAS[f.cena].nome} é a animação de presente que combina. `, h('a', { href: '#/alertas' }, 'Escolher nos alertas')));
      const caixa = (t, op) => { const v = peca(t, op, { folga: .86, max: 1 }); v.el.classList.add('cena', 'c-' + k.ajustes.fundo); return v.el; };
      ficha.replaceChildren(h('div.tema-ficha', null, vitrine, h('div.tema-txt', null, h('div', null, h('h2', { style: `font-family:"${f.opcoes.letra}",system-ui` }, f.nome), h('p', null, f.frase + '.')),
        h('div.acoes', null, k.botao('Vestir a live toda', 'certo', () => k.vestirTudo(atual, i), '.forte'), k.botao('Ver na galeria', 'galeria', () => k.verNaGaleria(atual))),
        h('div', null, h('h3', null, 'Paletas'), paletas(atual, n => { pal[atual] = n; pintar(); }, i)),
        h('div.tema-notas', null, h('div', null, h('h3', null, 'Quando usar'), h('p', null, f.quando)), h('div', null, h('h3', null, 'Quando evitar'), h('p', null, f.evite)), h('div', null, h('h3', null, 'Combina com'), h('div.fichas', null, f.live.map(x => h('span', null, x))))), par,
        h('div.pecas', null, caixa('ranking', {}), caixa('metaviva', { cena: { magma: 'vulcao', cordel: 'chefe', holo: 'frasco', gala: 'cofre', pixel: 'chefe', neon: 'frasco', impacto: 'vulcao', vidro: 'frasco', limpo: 'cofre' }[atual] || 'foguete' })))));
    };
    lista.append(...Object.entries(FAMILIAS).map(([c, f]) => { const v = k.previa({ id: 'x', tipo: 'numeros', estilo: c, opcoes: { titulo: 'na live' } }, { folga: .84 }); v.el.classList.add('cena', 'c-' + k.ajustes.fundo); return h('button', { type: 'button', 'data-c': c, onclick() { atual = c; pintar(); } }, v.el, h('b', null, f.nome)); }), (() => { const v = k.previa(vestirAparte(k.MOD.melhorpresente, { id: 'x', tipo: 'melhorpresente', opcoes: {} }), { folga: .98 }); v.el.classList.add('cena', 'c-' + k.ajustes.fundo); return h('button.a-parte', { type: 'button', 'data-c': 'metal', onclick() { atual = 'metal'; pintar(); } }, v.el, h('b', null, 'Letras de metal'), h('small', null, 'À parte')); })());
    if (atual !== 'metal' && !FAMILIAS[atual]) atual = 'estadio'; pintar(); const conj = Object.entries(k.MOD).filter(([, m]) => /^Conjuntos/.test(m.grupo)), seus = conj.length ? h('section.conjuntos', null, h('h2', null, conj[0][1].grupo), h('p', null, 'Uma live inteira deitada, com arte própria. Um link só, e cada peça também funciona sozinha.'), h('div', null, conj.map(([t, m]) => { const v = k.previa({ id: 'cj-' + t, tipo: t, estilo: Object.keys(m.estilos)[0], opcoes: {} }, { folga: 1, max: 1 }); v.el.classList.add('cena', 'c-' + k.ajustes.fundo); return h('a', { href: '#/criar/' + t }, v.el, h('span', null, h('b', null, m.nome), h('small', null, m.resumo))); }))) : ''; return [k.cabeca('Temas', 'Cada tema veste todos os overlays de uma vez. Escolha pelo tipo de live, não só pela cor.', k.fundos()), lista, ficha, seus];
  }
  return { pagina, paletas };
}
