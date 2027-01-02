import { h, txt } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  semLetra: true, nome: 'Moldura da câmera', grupo: 'Decoração', tamanho: ({ o }) => [o.largura, o.altura], usa: [], resumo: 'Contorno para a sua webcam. O meio é transparente.',
  estilos: estilos({ limpo: { opacidade: 0 } }), opcoes: [{ id: 'nome', nome: 'Nome na moldura (vazio esconde)', tipo: 'texto', padrao: 'Seu nome' }, { id: 'largura', nome: 'Largura', tipo: 'numero', min: 100, padrao: 720, css: '--larg', unidade: 'px' }, { id: 'altura', nome: 'Altura', tipo: 'numero', min: 100, padrao: 540, css: '--alt', unidade: 'px' }, { id: 'grossura', nome: 'Espessura', tipo: 'faixa', min: 2, max: 40, padrao: 10, css: '--gr', unidade: 'px' }],
  criar: () => h('div.moldura', null, h('i.linha'), h('i.canto'), h('b.nome.corta')), pintar(n, { o }) { txt(n, '.nome', o.nome); n.querySelector('.nome').hidden = !o.nome; },
};
