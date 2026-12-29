import { h, num, txt } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Placar de vitórias', grupo: 'Contadores', tamanho: ({ o }) => o.formato === 'duelo' ? [640, 140] : [420, 140], usa: [], resumo: 'Conte vitórias da partida, contra uma meta ou contra um rival.',
  estilos: estilos(),
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['meta', 'Contra uma meta'], ['duelo', 'Você contra rival'], ['so', 'Só a contagem']], padrao: 'meta', refaz: true }, { id: 'titulo', nome: 'Seu lado', tipo: 'texto', padrao: 'Vitórias' }, { id: 'valor', nome: 'Seus pontos', tipo: 'numero', padrao: 7 },
    { id: 'alvo', nome: 'Meta', tipo: 'numero', min: 1, padrao: 10 }, { id: 'rival', nome: 'Nome do rival', tipo: 'texto', padrao: 'Rival' }, { id: 'pontosRival', nome: 'Pontos do rival', tipo: 'numero', padrao: 4 },
  ],
  criar: ({ o }) => h('div.placar.caixa.f-' + o.formato, null, h('span.tit.corta'), h('b.val'), o.formato === 'duelo' && h('i.x', null, '×'), o.formato !== 'so' && h('b.alvo'), o.formato === 'duelo' && h('span.rival.corta')),
  pintar(n, { o }) { const v = n.querySelector('.val'), t = num(o.valor); if (v.textContent && v.textContent !== t) v.animate([{ transform: 'translateY(-50%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.16,1,.3,1)' }); txt(n, '.tit', o.titulo); txt(n, '.val', t); txt(n, '.alvo', o.formato === 'duelo' ? num(o.pontosRival) : '/' + num(o.alvo)); txt(n, '.rival', o.rival); n.classList.toggle('bateu', o.formato === 'meta' && o.valor >= o.alvo); },
};
