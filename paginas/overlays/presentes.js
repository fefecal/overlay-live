import { h, num, foto, imagem, nomePresente } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Lista de presentes', grupo: 'Destaques', tamanho: ({ o }) => [600, o.linhas * 94 + 10], usa: ['evento'], resumo: 'Cada presente que chega vira uma linha e o combo cresce nela.',
  estilos: estilos({ limpo: { cor: '#ffd166' } }), opcoes: [{ id: 'linhas', nome: 'Linhas na tela', tipo: 'faixa', min: 1, max: 10, padrao: 4 }, { id: 'minimo', nome: 'Só a partir de (moedas)', tipo: 'numero', min: 0, padrao: 0 }, { id: 'some', nome: 'Sumir depois de (segundos, 0 = nunca)', tipo: 'numero', min: 0, padrao: 0 }],
  criar: () => h('div.presentes'),
  evento(n, { o }, e) {
    if (e.tipo !== 'presente' || (e.moedas || 0) < o.minimo) return; let l = [...n.children].find(x => x.dataset.id === String(e.id)); const q = '×' + num(e.quantidade || 1);
    if (l) { const b = l.querySelector('.vezes'); b.textContent = q; b.animate([{ transform: 'scale(1.6)' }, { transform: 'none' }], 260); } else { l = h('div.linha.caixa', null, h('span.cara', null, foto(e.nome, e.foto)), h('div.dados', null, h('b.nome.corta', null, e.nome), h('span.que.corta', null, nomePresente(e.presente))), e.imagem && imagem(e.imagem, 'img'), h('b.vezes', null, q)); l.dataset.id = e.id; n.append(l); }
    l._h = Date.now(); if (e.teste) { const x = l; setTimeout(() => x.remove(), 12000); } while (n.children.length > o.linhas) n.firstChild.remove();
  },
  pintar(n, { o }) { while (n.children.length > o.linhas) n.firstChild.remove(); }, segundo(n, { o }) { if (o.some) [...n.children].forEach(l => Date.now() - l._h > o.some * 1000 && l.remove()); },
};
