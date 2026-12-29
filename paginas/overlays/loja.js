import { h, num, txt } from '../peca.js';
import { estilos } from '../familias.js';
/* Loja do chat: os comandos ligados e o preço de cada um, de poucos em poucos. */
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Comandos e loja', grupo: 'Comunidade', tamanho: ({ o }) => o.formato === 'faixa' ? [860, 104] : [580, 108 + o.quantos * 84], usa: ['comandos', 'pontos'], resumo: 'Mostra ao chat o que dá para digitar e quanto custa em pontos.',
  estilos: estilos(),
  opcoes: [{ id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Use no chat' }, { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['lista', 'Lista'], ['faixa', 'Um por vez']], padrao: 'lista', refaz: true }, { id: 'quais', nome: 'Mostrar', tipo: 'escolha', itens: [['todos', 'Todos'], ['preco', 'Com preço'], ['gratis', 'De graça']], padrao: 'todos' }, { id: 'quantos', nome: 'Lista: quantos por vez', tipo: 'faixa', min: 2, max: 8, padrao: 4, refaz: true }, { id: 'troca', nome: 'Trocar a cada', tipo: 'faixa', min: 3, max: 30, padrao: 7, unidade: ' s' }],
  criar({ o }) { const n = h('div.loja.caixa.f-' + o.formato, null, h('div.tit.corta'), h('ol'), h('div.pontinhos')); n._i = 0; n._s = 0; return n; },
  pintar(n, c) {
    const { o } = c, por = o.formato === 'faixa' ? 1 : o.quantos, l = (c.estado.comandos || []).filter(x => !['ajuda', 'pular'].includes(x.faz) && (o.quais === 'todos' || !!x.custo === (o.quais === 'preco'))), pg = Math.max(1, Math.ceil(l.length / por)); n._pg = pg; n._i %= pg; n.hidden = !l.length; txt(n, '.tit', o.titulo); const v = l.slice(n._i * por, n._i * por + por), k = JSON.stringify([v, n._i, pg]); if (n._k === k) return; const novo = n._k !== undefined; n._k = k;
    n.querySelector('ol').replaceChildren(...v.map((x, i) => { const li = h('li', null, h('b.pal', null, x.palavra), h('span.oq', null, x.nome), x.custo ? h('span.preco', null, h('i'), num(x.custo)) : ''); if (novo) li.animate([{ transform: 'rotateX(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: i * 70, fill: 'backwards', easing: 'cubic-bezier(.2,1.3,.4,1)' }); return li; })); n.querySelector('.pontinhos').replaceChildren(...(pg > 1 && pg < 9 ? Array.from({ length: pg }, (_, i) => h('i' + (i === n._i ? '.aqui' : ''))) : []));
  },
  segundo(n, c) { if (++n._s < c.o.troca || !(n._pg > 1)) return; n._s = 0; n._i++; this.pintar(n, c); },
};
