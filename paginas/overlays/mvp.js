import { h, curto, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { metal, porMetal, porLiso, metalDe, ajeitar, moedinha } from '../joias.js';
import { chama, CORES_CHAMA } from '../chama.js';
/* Destaque do primeiro lugar: foto grande com coroa e fogo, nome e quanto mandou. Ocupa pouco da live. */
const COROA = 'M3 40 1 9l17 13L32 1l14 21L63 9l-2 31Z', PEDRAS = [[14, 34, '#3fd0c0'], [32, 33, '#ff4d6d'], [50, 34, '#3fd0c0']];
const svg = (t, a, ...f) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
const coroa = () => svg('svg', { viewBox: '-3 -5 70 58', class: 'coroa-m' }, svg('defs', {}, svg('linearGradient', { id: 'ouro-c', x1: 0, y1: 0, x2: 0, y2: 1 }, svg('stop', { offset: 0, 'stop-color': '#fff0a8' }), svg('stop', { offset: 1, 'stop-color': '#f2a51a' }))), svg('path', { d: COROA, fill: 'url(#ouro-c)', stroke: '#8a4b06', 'stroke-width': 2, 'stroke-linejoin': 'round' }), svg('rect', { x: 3, y: 40, width: 58, height: 9, rx: 3, fill: '#ffd04a', stroke: '#8a4b06', 'stroke-width': 2 }), ...[[1, 8], [32, 0], [63, 8]].map(([x, y]) => svg('circle', { cx: x, cy: y, r: 4, fill: '#ffe58a' })), ...PEDRAS.map(([x, y, c]) => svg('circle', { cx: x, cy: y + 10, r: 3.4, fill: c })));
const PERIODOS = [['live', 'Esta live'], ['dia', 'Hoje'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['sempre', 'De sempre']];
const o400 = n => n.classList.contains('com-chapa') ? 340 : 400;
export default {
  nome: 'Destaque do primeiro lugar', grupo: 'Rankings', tamanho: [420, 500], usa: ['top', 'tops', 'toca'], resumo: 'Só quem está em primeiro, com coroa e fogo. Por moedas ou por curtidas.', estilos: estilos(),
  testes: ['Trocar o primeiro'],
  opcoes: [
    { id: 'de', nome: 'Primeiro lugar em', tipo: 'escolha', itens: [['moedas', 'Moedas'], ['curtidas', 'Curtidas']], padrao: 'moedas' }, { id: 'periodo', nome: 'Período', tipo: 'escolha', itens: PERIODOS, padrao: 'live' },
    { id: 'titulo', nome: 'Título (vazio esconde)', tipo: 'texto', padrao: '' }, { id: 'ver_nome', nome: 'Nome', tipo: 'liga', padrao: true }, { id: 'valores', nome: 'Valor', tipo: 'liga', padrao: true },
    { id: 'coroa', nome: 'Coroa', tipo: 'liga', padrao: true }, { id: 'placa', nome: 'Nome na chapa do tema', tipo: 'liga', padrao: false }, { id: 'brasa', nome: 'Fogo', tipo: 'liga', padrao: true }, { id: 'fogo', nome: 'Cor do fogo', tipo: 'escolha', itens: [['ouro', 'Laranja'], ['azul', 'Azul'], ['rosa', 'Rosa']], padrao: 'ouro' },
  ],
  /* quem escolhe um tema leva o nome para a chapa dele; quem já estava na tela fica como está */
  vestir: { placa: true },
  acertar(o, guardado) { if (!('letra' in guardado)) o.letra = 'Lilita One'; },
  criar() { const fogo = chama(400); return h('div.mvp', null, h('div.tit'), h('div.alto', null, fogo, h('span.cara'), coroa()), h('div.chapa', null, h('div.nome'), h('div.val', null, h('span.txt'), h('span.un')))); },
  dados: (n, { o, estado }) => (n._teste || (o.periodo === 'live' ? estado.top?.[o.de] : estado.tops?.[o.periodo]?.[o.de]) || [])[0],
  pintar(n, c) {
    const { o } = c, p = this.dados(n, c); n.hidden = !p; if (!p) return; const chave = p.usuario || p.nome, trocou = n._quem && n._quem !== chave; n._quem = chave;
    const fogo = n.querySelector('.chama-1'); fogo.hidden = !o.brasa; fogo.cores(CORES_CHAMA[o.fogo]); n.querySelector('.coroa-m').style.display = o.coroa ? '' : 'none'; trocarFoto(n, '.cara', p);
    n.querySelector('.chapa').classList.toggle('caixa', o.placa); n.classList.toggle('com-chapa', o.placa);
    const escrever = (q, texto, cor) => { const l = n.querySelector(q); l.hidden = !texto; if (texto) o.placa && q !== '.tit' ? porLiso(l, texto) : porMetal(l, texto, metalDe(l, cor)); };
    escrever('.tit', o.titulo, '#ffd64f'); escrever('.nome', o.ver_nome ? p.nome : '', '#ffffff'); n.querySelector('.val').hidden = !o.valores; escrever('.val .txt', o.valores ? curto(p.valor) : '', '#ffd64f');
    const u = n.querySelector('.un'); if (u._d !== o.de) { u._d = o.de; u.replaceChildren(o.de === 'moedas' ? moedinha() : '♥'); }
    const cabe = () => { ajeitar(n.querySelector('.tit'), 390); ajeitar(n.querySelector('.nome'), o400(n)); }; cabe(); requestAnimationFrame(cabe);
    if (trocou) n.querySelector('.alto').animate([{ transform: 'scale(.3) rotate(-14deg)', opacity: 0 }, { transform: 'scale(1.14) rotate(4deg)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1)' });
  },
  segundo(n) { if (!n.hidden) { ajeitar(n.querySelector('.tit'), 390); ajeitar(n.querySelector('.nome'), o400(n)); } },
  testar(n, c) { const atual = this.dados(n, c), l = (c.estado.top?.moedas || []).filter(x => x.nome !== atual?.nome); if (!l.length) return; const p = l[Math.random() * l.length | 0]; n._teste = [{ ...p, valor: (atual?.valor || p.valor || 0) + 25 }]; this.pintar(n, c); clearTimeout(n._tt); n._tt = setTimeout(() => { n._teste = null; this.pintar(n, c); }, 9000); },
  largar(n) { clearTimeout(n._tt); },
};
