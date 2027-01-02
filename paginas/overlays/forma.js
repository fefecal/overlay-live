import { h } from '../peca.js';
import { estilos } from '../familias.js';
/* Fundos e formas para montar uma cena. Tudo o que se mexe anda por transform, para o OBS não redesenhar a tela. */
export default {
  semLetra: true, nome: 'Forma ou fundo', grupo: 'Decoração', tamanho: ({ o }) => [o.largura, o.altura], usa: [], resumo: 'Placa, círculo, linha ou um fundo animado para a cena toda.',
  estilos: estilos({ limpo: { opacidade: 90 } }),
  opcoes: [{ id: 'forma', nome: 'Forma', tipo: 'escolha', itens: [['placa', 'Placa do tema'], ['lisa', 'Cor lisa'], ['degrade', 'Degradê'], ['circulo', 'Círculo'], ['linha', 'Linha'], ['listras', 'Fundo de listras'], ['raios', 'Fundo de raios'], ['luzes', 'Fundo de luzes'], ['grade', 'Fundo de grade']], padrao: 'listras', refaz: true }, { id: 'anda', nome: 'Em movimento', tipo: 'liga', padrao: true, refaz: true }, { id: 'largura', nome: 'Largura', tipo: 'numero', min: 4, padrao: 800, css: '--larg', unidade: 'px' }, { id: 'altura', nome: 'Altura', tipo: 'numero', min: 4, padrao: 500, css: '--alt', unidade: 'px' }],
  criar: ({ o }) => h(`div.forma.t-${o.forma}${o.forma === 'placa' ? '.caixa' : ''}${o.anda ? '' : '.quieta'}`, null, h('i.a'), h('i.b')),
};
