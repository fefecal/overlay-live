import { h, txt } from '../peca.js';
import { estilos } from '../familias.js';
const DO_TEMA = { estadio: 'destaque', filete: 'onda', vidro: 'onda', neon: 'falha', gala: 'destaque', impacto: 'gelatina', pixel: 'pulo', cordel: 'pulo', magma: 'gelatina', holo: 'cores', tatico: 'falha', limpo: 'onda' };
const qual = c => c.o.anim === 'tema' ? DO_TEMA[c.estilo] || 'onda' : c.o.anim || 'nenhuma';
/* separa por letra de verdade, para não partir um emoji ao meio */
const letras = t => Intl.Segmenter ? [...new Intl.Segmenter('pt-BR').segment(t)].map(x => x.segment) : [...t];
export default {
  nome: 'Faixa de texto', grupo: 'Decoração', tamanho: [900, 120], usa: [], resumo: 'Um aviso parado ou passando, como regras da live ou "volto logo".',
  estilos: estilos(),
  /* quem escolhe um tema leva a animação dele; uma faixa que já estava na tela fica parada como era */
  novo: { anim: 'tema' }, vestir: { anim: 'tema' },
  opcoes: [{ id: 'anim', nome: 'Animação das letras', tipo: 'escolha', itens: [['nenhuma', 'Nenhuma'], ['tema', 'A do tema'], ['onda', 'Onda'], ['gelatina', 'Gelatina'], ['pulo', 'Pulinhos'], ['destaque', 'Uma letra de cada vez cresce'], ['falha', 'Falha de sinal'], ['cores', 'Duas cores em onda']], padrao: 'nenhuma', refaz: true }, { id: 'conteudo', nome: 'Texto', tipo: 'texto', padrao: 'Presente de 100 moedas escolhe o próximo desafio' }, { id: 'jeito', nome: 'Movimento', tipo: 'escolha', itens: [['passa', 'Passando'], ['parado', 'Parado']], padrao: 'passa', refaz: true }, { id: 'corpo', nome: 'Tamanho', tipo: 'faixa', min: 20, max: 80, padrao: 46, css: '--corpo', unidade: 'px' }, { id: 'volta', nome: 'Segundos por volta', tipo: 'faixa', min: 4, max: 60, padrao: 16, css: '--volta', unidade: 's' }],
  criar: c => h('div.texto.caixa.f-' + c.o.jeito + '.a-' + qual(c), null, h('div.fita', null, Array.from({ length: c.o.jeito === 'passa' ? 4 : 1 }, () => h('span.conteudo')))),
  pintar(n, c) {
    const { o } = c, anima = qual(c) !== 'nenhuma';
    n.querySelectorAll('.conteudo').forEach(e => { if (e._t === o.conteudo) return; e._t = o.conteudo; e.setAttribute('aria-label', o.conteudo); if (!anima) e.textContent = o.conteudo; else e.replaceChildren(...letras(o.conteudo).map((l, i) => h('b.l', { style: `--i:${i}`, 'aria-hidden': 'true' }, l === ' ' ? '\u00a0' : l))); });
  },
};
