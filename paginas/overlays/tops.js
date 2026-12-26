/* Rankings combinados: o mesmo ranking, passando sozinho pelos que a pessoa ligar. */
import { ranking } from './ranking.js';
const fora = ['titulo', 'de', 'periodo'], liga = (id, nome, padrao = true) => ({ id, nome, tipo: 'liga', padrao });
export default {
  ...ranking, folha: 'ranking', nome: 'Rankings combinados', resumo: 'Top presentes, curtidas, semana, mês e os outros se revezando em uma fonte só.',
  opcoes: [liga('c_moedas', 'Top presentes'), liga('c_curtidas', 'Top curtidas'), liga('c_comentarios', 'Top comentários', false), liga('c_dia', 'Top de hoje', false), liga('c_semana', 'Top da semana'), liga('c_mes', 'Top do mês'), liga('c_sempre', 'Top de sempre'), ...ranking.opcoes.filter(o => !fora.includes(o.id)).map(o => o.id === 'giro' ? { ...o, nome: 'Trocar a cada', padrao: 10 } : o.id === 'formato' ? { ...o, padrao: 'medalhas' } : o)],
};
