/* Top de curtidas: o ranking já pronto para quem mais curtiu. */
import { ranking } from './ranking.js';
const troca = { titulo: 'Top curtidas', de: 'curtidas', formato: 'medalhas' };
export default { ...ranking, folha: 'ranking', nome: 'Top de curtidas', resumo: 'Quem mais curtiu a live, com coração no lugar da moeda.', opcoes: ranking.opcoes.map(o => o.id in troca ? { ...o, padrao: troca[o.id] } : o) };
