import { h, num, txt, foto, trocarFoto, imagem, nomePresente } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false }, forma: { porte: 'medio', caixa_t: true },
  nome: 'Último acontecimento', grupo: 'Destaques', tamanho: ({ o }) => o.formato === 'cartaz' ? [420, 480] : [680, 130], usa: ['ultimo'], resumo: 'Último seguidor, último presente ou o maior presente da live.',
  estilos: estilos(),
  opcoes: [
    { id: 'que', nome: 'Mostrar', tipo: 'escolha', itens: [['seguidor', 'Último seguidor'], ['presente', 'Último presente'], ['maior', 'Maior presente da live'], ['compartilhou', 'Último compartilhamento']], padrao: 'seguidor' }, { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Último seguidor' },
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['faixa', 'Faixa'], ['cartaz', 'Cartaz com o presente grande']], padrao: 'faixa', refaz: true }, { id: 'fotos', nome: 'Mostrar foto', tipo: 'liga', padrao: true },
  ],
  criar: ({ o }) => h('div.ultimo.f-' + o.formato + (o.formato === 'faixa' ? '.caixa' : ''), null, h('span.cara'), h('div.dados', null, h('span.tit.corta'), h('b.nome.corta')), h('span.mimo')),
  pintar(n, { o, estado }) {
    const p = estado.ultimo?.[o.que]; n.hidden = !p; if (!p) return; n.querySelector('.cara').hidden = !o.fotos || (o.formato === 'cartaz' && !p.imagem); trocarFoto(n, '.cara', p);
    if (n._n && n._n !== p.nome) n.querySelector('.dados').animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }); n._n = p.nome;
    txt(n, '.nome', p.nome); txt(n, '.tit', p.presente && o.formato === 'faixa' ? `${o.titulo}: ${p.quantidade > 1 ? num(p.quantidade) + '× ' : ''}${nomePresente(p.presente)}` : o.titulo);
    const m = n.querySelector('.mimo'), k = (p.imagem || p.nome) + p.quantidade; if (m._k !== k) { m._k = k; m.replaceChildren(...p.imagem ? [imagem(p.imagem, 'img')] : o.formato === 'cartaz' ? [h('span.cara.grande', null, foto(p.nome, p.foto))] : [], ...o.formato === 'cartaz' && p.moedas ? [h('b.moedas', null, num(p.moedas))] : []); }
  },
};
