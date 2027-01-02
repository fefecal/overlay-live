import { h, txt, trocarFoto, imagem, relogio } from '../peca.js';
import { estilos } from '../familias.js';
import musica from './musica.js';
/* Tocador do YouTube. O vídeo é a página /youtube.html, do motor. Regra do YouTube: quadro visível, 200x200 no mínimo, e nada por cima,
   nem canto arredondado. Por isso o quadro fica fora da caixa do tema e nunca é animado, coberto ou tirado da página. */
const V = { p: [480, 270], m: [640, 360], g: [854, 480] };
export default {
  semCaixa: true, semTarja: true,
  nome: 'Tocador do YouTube', grupo: 'Comunidade', usa: ['musica', 'comandos'], resumo: 'Toca os pedidos do YouTube, com o vídeo à mostra e quem pediu do lado.',
  tamanho: ({ o }) => { const [w, a] = V[o.video]; return o.formato === 'lado' ? [w + 440, a + 12] : [w + 12, a + 212]; },
  estilos: estilos(), testes: ['Trocar de vídeo'],
  opcoes: [{ id: 'formato', nome: 'Nome da música', tipo: 'escolha', itens: [['baixo', 'Embaixo do vídeo'], ['lado', 'Ao lado do vídeo']], padrao: 'baixo', refaz: true }, { id: 'video', nome: 'Tamanho do vídeo', tipo: 'escolha', itens: [['p', 'Pequeno'], ['m', 'Médio'], ['g', 'Grande']], padrao: 'p', refaz: true }, { id: 'pediu', nome: 'Mostrar quem pediu', tipo: 'liga', padrao: true }, { id: 'segue', nome: 'Mostrar o próximo pedido', tipo: 'liga', padrao: true }],
  criar({ o, estado }) {
    const [w, a] = V[o.video], quadro = h('div.quadro', { style: `width:${w + 12}px;height:${a + 12}px` }, estado.painel ? h('div.vazio') : h('iframe', { src: '/youtube.html', allow: 'autoplay', title: 'YouTube' }));
    return h('div.tocador.f-' + o.formato, null, quadro, h('div.caixa.info', null, h('div.dados', null, h('b.tit', null, h('span')), h('span.art.corta'), h('div.anda', null, h('span.t1'), h('div.trilho', null, h('i.cheio')), h('span.t2'))), h('div.pe', null, h('div.pediu', null, h('span.cara'), h('span.corta')), h('div.segue.corta'))));
  },
  pintar(n, c) {
    const { o, estado: e } = c, m = e.musica || {}, y = m.youtube || {}, a = n._teste || (e.painel || y.video ? m.agora : null), vazio = n.querySelector('.vazio'); n.style.visibility = a || e.painel ? '' : 'hidden'; if (!a && !e.painel) { n._m = undefined; return; }
    const k = (a?.titulo || '') + (a?.artista || ''); if (n._m !== k) { const novo = n._m !== undefined; n._m = k; txt(n, '.tit span', a?.titulo || 'Esperando um pedido'); txt(n, '.art', a?.artista || ''); if (vazio) vazio.replaceChildren(a?.capa ? imagem(a.capa, 'arte') : '', h('i')); musica.correr(n); if (novo) n.querySelector('.dados').animate([{ transform: 'translateX(46px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
    const Q = n.querySelector('.pediu'); Q.hidden = !o.pediu || !a?.quem; if (!Q.hidden) { trocarFoto(Q, '.cara', { nome: a.quem, foto: a.foto }); txt(Q, '.corta', 'Pedido de ' + a.quem); }
    const f = (m.fila || []).find(x => x.aprovado && !['nao_achei', 'erro'].includes(x.estado)), S = n.querySelector('.segue'); S.hidden = !o.segue || !f; if (!S.hidden) txt(n, '.segue', 'A seguir: ' + (f.achada?.titulo || f.texto)); this.segundo(n, c);
  },
  segundo(n, c) { musica.segundo(n, c); },
  testar(n, c) { musica.testar.call(this, n, c); },
  largar(n) { musica.largar(n); },
};
