import { h, num, txt, trocarFoto, encherAos } from '../peca.js';
import { estilos } from '../familias.js';
import { soar } from '../jogada.js';
/* Resposta do comando: o app não escreve no chat do TikTok, então a resposta aparece aqui, uma por vez. */
const T = { balao: [760, 210], faixa: [900, 96] };
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Resposta do comando', grupo: 'Comunidade', tamanho: ({ o }) => T[o.formato], usa: ['toca'], laco: 5600, resumo: 'Responde na tela quem usou um comando no chat: pontos, nível, música e o que você criar.',
  estilos: estilos(), testes: ['Pontos', 'Texto', 'Texto longo'],
  opcoes: [{ id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['balao', 'Balão'], ['faixa', 'Faixa']], padrao: 'balao', refaz: true }, { id: 'dura', nome: 'Fica na tela', tipo: 'faixa', min: 2, max: 12, padrao: 5, unidade: ' s' }, { id: 'barra', nome: 'Mostrar a barra do nível', tipo: 'liga', padrao: true }, { id: 'som', nome: 'Som', tipo: 'liga', padrao: false }],
  criar: ({ o }) => { const n = h('div.resposta.f-' + o.formato, { hidden: true }, h('span.cara'), h('div.caixa.fala', null, h('div.cab', null, h('b.nome.corta'), h('span.nv')), h('p'), h('div.trilho', null, h('i.cheio')))); n._fila = []; return n; },
  evento(n, c, e) { if (e.tipo !== 'resposta' || !e.texto) return; n._fila.push(e); if (n._fila.length > 8) n._fila.shift(); if (!n._ex) this.proximo(n, c); },
  /* amostra: a página Comandos mostra a resposta parada enquanto a pessoa escreve */
  pintar(n, c) { const e = c.o.amostra; if (!e) return; this.vestir(n, c, e); n.hidden = !e.texto; },
  vestir(n, { o }, e) {
    const conta = ['pontos', 'nivel'].includes(e.faz), b = n.querySelector('.trilho'), nv = n.querySelector('.nv'), P = n.querySelector('p'); trocarFoto(n, '.cara', e); txt(n, '.nome', e.nome); nv.textContent = e.titulo ? `${e.titulo}, nível ${e.nivel}` : e.nivel ? `Nível ${e.nivel}` : ''; nv.classList.toggle('ficha', !!e.cor_titulo); nv.style.background = e.cor_titulo || '';
    P.textContent = e.texto.startsWith(e.nome) ? e.texto.slice(e.nome.length).replace(/^[,:]?\s*/, '').replace(/^./, x => x.toUpperCase()) : e.texto; P.className = e.texto.length > 74 ? 'longo' : ''; b.hidden = !conta || !o.barra || e.trecho == null; if (!b.hidden) { n.hidden = false; /* precisa estar na tela para medir os blocos */ encherAos(b.firstChild, 0, e.trecho, { duration: 900, delay: 300, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }); }
  },
  proximo(n, c) {
    const e = n._fila.shift(), { o } = c; clearTimeout(n._x); if (!e) { n._ex = 0; return; } n._ex = 1; this.vestir(n, c, e);
    n.hidden = false; n.classList.remove('sai', 'entra'); n.offsetWidth; n.classList.add('entra'); soar(c, S => S.passo(7), 260); n._x = setTimeout(() => { n.classList.add('sai'); n._x = setTimeout(() => { n.hidden = true; this.proximo(n, c); }, 300); }, n._fila.length > 2 ? 2200 : o.dura * 1e3);
  },
  testar(n, c, i) { const l = c.estado.pontos?.top || [], x = l[Math.random() * l.length | 0] || { nome: 'Luma', nivel: 4, pontos: 480 }; clearTimeout(n._x); n._fila = [{ tipo: 'resposta', ...x, trecho: .64, ...[{ faz: 'pontos', texto: `${x.nome} tem ${num(x.pontos)} pontos` }, { faz: 'pedir', texto: `${x.nome} pediu Maré de Neon` }, { faz: 'resposta', texto: 'Respeito com todo mundo e sem spoiler. O resto a gente conversa.' }][i || 0] }]; this.proximo(n, c); },
  largar(n) { clearTimeout(n._x); },
};
