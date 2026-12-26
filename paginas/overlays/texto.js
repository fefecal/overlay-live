import { h, txt } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  nome: 'Faixa de texto', grupo: 'Decoração', tamanho: [900, 120], usa: [], resumo: 'Um aviso parado ou passando, como regras da live ou "volto logo".',
  estilos: estilos(),
  opcoes: [{ id: 'conteudo', nome: 'Texto', tipo: 'texto', padrao: 'Presente de 100 moedas escolhe o próximo desafio' }, { id: 'jeito', nome: 'Movimento', tipo: 'escolha', itens: [['passa', 'Passando'], ['parado', 'Parado']], padrao: 'passa', refaz: true }, { id: 'corpo', nome: 'Tamanho', tipo: 'faixa', min: 20, max: 80, padrao: 46, css: '--corpo', unidade: 'px' }, { id: 'volta', nome: 'Segundos por volta', tipo: 'faixa', min: 4, max: 60, padrao: 16, css: '--volta', unidade: 's' }],
  criar: ({ o }) => h('div.texto.caixa.f-' + o.jeito, null, h('div.fita', null, Array.from({ length: o.jeito === 'passa' ? 4 : 1 }, () => h('span.conteudo')))),
  pintar(n, { o }) { n.querySelectorAll('.conteudo').forEach(e => { if (e.textContent !== o.conteudo) e.textContent = o.conteudo; }); },
};
