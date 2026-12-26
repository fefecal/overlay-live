import { h, txt } from '../peca.js';
import { estilos } from '../familias.js';
/* Um título grande, que encolhe até caber na caixa. Cada tema trata a letra de um jeito. */
export default {
  nome: 'Título', grupo: 'Decoração', tamanho: ({ o }) => [o.largura, o.altura], usa: [], resumo: 'Letra grande para telas como "Já volto" e "Começando".',
  estilos: estilos(),
  opcoes: [{ id: 'conteudo', nome: 'Texto', tipo: 'texto', padrao: 'Já volto', refaz: true }, { id: 'linha', nome: 'Linha de baixo (vazio esconde)', tipo: 'texto', padrao: '' }, { id: 'efeito', nome: 'Movimento', tipo: 'escolha', itens: [['onda', 'Onda'], ['bate', 'Batida'], ['parado', 'Parado']], padrao: 'onda', refaz: true }, { id: 'lado', nome: 'Alinhar', tipo: 'escolha', itens: [['start', 'Esquerda'], ['center', 'Centro'], ['end', 'Direita']], padrao: 'center', css: '--lado' }, { id: 'corpo', nome: 'Letra até', tipo: 'faixa', min: 30, max: 320, padrao: 190, unidade: 'px' }, { id: 'largura', nome: 'Largura', tipo: 'numero', min: 100, padrao: 900, css: '--larg', unidade: 'px' }, { id: 'altura', nome: 'Altura', tipo: 'numero', min: 40, padrao: 320, css: '--alt', unidade: 'px' }],
  criar({ o }) { let i = 0; return h('div.titulo.m-' + o.efeito, null, h('p.grande', { 'aria-label': o.conteudo }, String(o.conteudo).split(/\s+/).flatMap((p, k) => [k ? ' ' : '', h('span.pal', { 'aria-hidden': 'true' }, [...p].map(l => h('b', { style: `--i:${i++}`, 'data-l': l }, l)))])), h('p.linha')); },
  pintar(n, c) { const { o } = c; txt(n, '.linha', o.linha); n.querySelector('.linha').hidden = !o.linha; this.caber(n, o); if (n._letra !== o.letra) { n._letra = o.letra; document.fonts.load(`40px "${o.letra}"`).then(() => this.caber(n, c.o), () => {}); } if (!n.isConnected) requestAnimationFrame(() => this.caber(n, c.o)); },
  caber(n, o) { if (!n.isConnected) return; const g = n.querySelector('.grande'); let t = o.corpo; for (let i = 0; i < 24; i++) { n.style.setProperty('--t', t + 'px'); if (n.scrollHeight <= o.altura + 1 && g.scrollWidth <= o.largura + 1) break; t *= .92; } },
};
