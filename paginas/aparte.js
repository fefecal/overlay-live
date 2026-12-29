/* Visuais à parte: alguns tipos têm um visual só deles, que não acompanha os temas (hoje, as letras de metal dos presentes e rankings).
   O módulo declara "aparte": { nome, frase, liga: opções que ligam, desliga: opções que voltam ao tema, itens: [[nome, opções]], usa: opções de aparência que valem nele }. */
import { padroes } from './peca.js';
import { APARENCIA } from './familias.js';
const valores = (m, o) => ({ ...padroes(m, o.estilo), ...o.opcoes }), bate = (v, op) => Object.entries(op).every(([k, x]) => v[k] === x);
export const estaAparte = (m, o) => !!m.aparte && bate(valores(m, o), m.aparte.liga);
export const qualAparte = (m, o) => estaAparte(m, o) ? m.aparte.itens.findIndex(([, op]) => bate(valores(m, o), op)) : -1;
export const nomeEstilo = (m, o) => estaAparte(m, o) ? m.aparte.nome : m.estilos[o.estilo]?.nome;
const limpar = (m, o) => { o.opcoes ||= {}; for (const k of APARENCIA) delete o.opcoes[k]; for (const k in m.aparte?.veste) delete o.opcoes[k]; for (const [, op] of m.aparte?.itens || []) for (const k in op) delete o.opcoes[k]; };
export const vestirAparte = (m, o, i = 0) => { limpar(m, o); o.estilo = m.estilos.limpo ? 'limpo' : o.estilo; Object.assign(o.opcoes, m.aparte.veste, m.aparte.liga, m.aparte.itens[i][1]); return o; };
/* "vestir" é o que o tema muda além das cores; pode depender do que a peça já mostra */
export const doTema = (m, o) => m.noTema ? m.noTema(valores(m, o)) : { ...(m.enxuto && { caixa_t: false }), ...(typeof m.vestir === 'object' && m.vestir) };
export const vestirTema = (m, o, k) => { const era = estaAparte(m, o), mais = doTema(m, o); limpar(m, o); o.estilo = k; Object.assign(o.opcoes ||= {}, mais); if (era) Object.assign(o.opcoes, m.aparte.desliga); return o; };
