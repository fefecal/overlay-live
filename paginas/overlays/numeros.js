import { h, curto, num, txt } from '../peca.js';
import { estilos } from '../familias.js';
const D = { olho: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10 3.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z', curtidas: 'M12 21C5 15.5 2 12.2 2 8.4A5.3 5.3 0 0 1 12 6a5.3 5.3 0 0 1 10 2.4c0 3.8-3 7.1-10 12.6Z', moedas: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 4 4.5 6L12 18l-4.5-6Z', seguidores: 'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm-10 10c0-4.6 4-8 10-8s10 3.4 10 8Z', compartilhamentos: 'M13 3l9 8-9 8v-5C7 14 4 16 2 20c0-6 4-11 11-12Z', presentes: 'M3 8h18v5H3Zm1 7h7v7H4Zm9 0h7v7h-7ZM12 8C9 1 4 3 7 8Zm0 0c3-7 8-5 5 0Z' }; D.assistindo = D.pico = D.olho;
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Contador', grupo: 'Contadores', tamanho: ({ o }) => o.formato === 'pilula' ? [380, 100] : [340, 190], usa: ['numeros'], resumo: 'Um número da live: quem assiste, curtidas, moedas, seguidores.',
  estilos: estilos(),
  opcoes: [
    { id: 'conta', nome: 'Contar', tipo: 'escolha', itens: [['assistindo', 'Assistindo agora'], ['pico', 'Pico da live'], ['curtidas', 'Curtidas'], ['moedas', 'Moedas'], ['seguidores', 'Novos seguidores'], ['seguidores_total', 'Seguidores da conta'], ['compartilhamentos', 'Compartilhamentos'], ['presentes', 'Presentes']], padrao: 'assistindo', refaz: true }, { id: 'titulo', nome: 'Texto', tipo: 'texto', padrao: 'assistindo' },
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['pilula', 'Linha com ícone'], ['bloco', 'Número grande']], padrao: 'pilula', refaz: true }, { id: 'inteiro', nome: 'Número completo', tipo: 'liga', padrao: false },
  ],
  criar({ o }) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', D[o.conta] || D.seguidores); p.setAttribute('fill-rule', 'evenodd'); s.append(p); return h('div.numeros.caixa.f-' + o.formato, null, s, h('b.val'), h('span.tit.corta')); },
  pintar(n, { o, estado }) { const v = estado.numeros?.[o.conta] || 0, b = n.querySelector('.val'), t = o.inteiro ? num(v) : curto(v); if (b.textContent && b.textContent !== t) b.animate([{ transform: 'translateY(-16%)' }, { transform: 'none' }], 220); txt(n, '.val', t); txt(n, '.tit', o.titulo); },
};
