import { h, curto, num, txt, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela } from '../emocao.js';
import * as Som from '../som-cena.js';
/* Ranking: cada pessoa é uma linha que anda de verdade quando ultrapassa alguém. Quem toma o primeiro lugar ganha uma entrada. */
const quantas = o => Math.min(o.formato === 'podio' ? 3 : o.formato === 'trono' ? 6 : 10, o.quantos), M = 120;
const T = { podio: () => [760, 470], placa: () => [720, 170], trono: o => [600, 412 + (o.titulo ? 56 : 0) + Math.max(0, quantas(o) - 1) * 66], fila: o => [200 * quantas(o) + 40, 290], lista: o => [600, 50 + (o.titulo ? 64 : 0) + quantas(o) * 88] };
const CONTA = { pontos: 'pontos', moedas: 'moedas', curtidas: 'curtidas', comentarios: 'comentários' }, PERIODO = { live: 'nesta live', dia: 'hoje', semana: 'na semana', mes: 'no mês' };
const COROA = 'M4 38 0 8l16 12L30 0l14 20L60 8l-4 30Z', S = 'http://www.w3.org/2000/svg';
const coroa = () => { const s = document.createElementNS(S, 'svg'), p = document.createElementNS(S, 'path'), b = document.createElementNS(S, 'path'); s.setAttribute('viewBox', '0 -2 60 48'); s.setAttribute('class', 'coroa'); p.setAttribute('d', COROA); b.setAttribute('d', 'M4 40h52v6H4Z'); s.append(p, b); return s; };
export default {
  nome: 'Ranking', grupo: 'Rankings', tamanho: ({ o }) => (T[o.formato] || T.lista)(o), usa: ['top', 'tops', 'pontos', 'toca'], resumo: 'Quem mais apoiou na live, no dia, na semana ou no mês. Quem ultrapassa sobe na frente de todos.',
  estilos: estilos(), testes: ['Alguém sobe', 'Novo primeiro lugar'],
  opcoes: [
    { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Quem mais apoiou' }, { id: 'de', nome: 'Ordem por', tipo: 'escolha', itens: [['moedas', 'Moedas'], ['curtidas', 'Curtidas'], ['comentarios', 'Comentários'], ['pontos', 'Pontos da live']], padrao: 'moedas' },
    { id: 'periodo', nome: 'Período', tipo: 'escolha', itens: [['live', 'Esta live'], ['dia', 'Hoje'], ['semana', 'Esta semana'], ['mes', 'Este mês']], padrao: 'live' },
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['lista', 'Lista'], ['trono', 'Trono: o primeiro em destaque'], ['podio', 'Pódio'], ['fila', 'Lado a lado'], ['placa', 'Uma pessoa por vez']], padrao: 'lista', refaz: true },
    { id: 'quantos', nome: 'Quantas pessoas', tipo: 'faixa', min: 1, max: 10, padrao: 5, refaz: true }, { id: 'valores', nome: 'Mostrar valores', tipo: 'liga', padrao: true }, { id: 'barras', nome: 'Barra proporcional ao valor', tipo: 'liga', padrao: false },
    { id: 'coroa', nome: 'Coroa no primeiro lugar', tipo: 'liga', padrao: true }, { id: 'lider', nome: 'Festa quando o primeiro lugar muda', tipo: 'liga', padrao: true }, { id: 'som', nome: 'Som quando o primeiro lugar muda', tipo: 'liga', padrao: true }, { id: 'troca', nome: 'Uma por vez: trocar a cada', tipo: 'faixa', min: 3, max: 30, padrao: 6, unidade: ' s' },
  ],
  criar(c) {
    const { o } = c, [w, a] = (T[o.formato] || T.lista)(o), t = new Tela(w + 2 * M, a + 2 * M), n = h('div.ranking.f-' + o.formato + (['lista', 'trono', 'placa'].includes(o.formato) ? '.caixa' : ''), null, h('div.tit.corta'), h('ol'), h('div.tomou', null, h('i.raios'), h('span.rosto-c', null, coroa(), h('span.cara')), h('small', null, 'Novo primeiro lugar'), h('b.corta'))); t.borda = 70; t.el.className = 'fogo'; n.append(t.el); n._t = t; n._l = new Map(); n._i = 0; n._s = 0; return n;
  },
  dados: (n, { o, estado }) => n._teste || (o.de === 'pontos' ? [...estado.pontos?.top || []].map(x => ({ ...x, valor: x.pontos })).sort((a, b) => b.valor - a.valor) : o.periodo && o.periodo !== 'live' ? estado.tops?.[o.periodo]?.[o.de] : estado.top?.[o.de]) || [],
  pintar(n, c) {
    const { o } = c, todos = this.dados(n, c), placa = o.formato === 'placa', max = quantas(o); let l = todos.slice(0, max); const maior = l[0]?.valor || 1, ol = n.querySelector('ol'), chave = o.de + o.periodo, novo = n._ch !== chave; n._ch = chave;
    txt(n, '.tit', o.titulo); n.querySelector('.tit').hidden = !o.titulo; n.classList.toggle('com-barra', !!o.barras); n.classList.toggle('com-coroa', !!o.coroa); n.classList.toggle('sem-valor', !o.valores);
    const antes = new Map([...n._l].map(([k, e]) => [k, [e.offsetLeft, e.offsetTop, e._p]])), idDe = p => p.usuario || p.nome, lider = l[0] && idDe(l[0]); if (placa) l = l.length ? [l[n._i %= l.length]] : [];
    const vale = new Set(l.map(idDe)); for (const [k, e] of n._l) if (!vale.has(k)) { e.remove(); n._l.delete(k); }
    l.forEach((p, i) => {
      const k = idDe(p), pos = placa ? n._i : i; let li = n._l.get(k); if (!li) { li = h('li', null, h('i.barra'), h('b.pos'), h('span.rosto-c', null, coroa(), h('span.cara')), h('span.nome.corta'), h('span.sub'), h('b.val'), h('i.degrau')); n._l.set(k, li); }
      if (ol.children[i] !== li) ol.insertBefore(li, ol.children[i] || null); li.className = 'p' + (pos + 1); trocarFoto(li, '.cara', p); txt(li, '.nome', p.nome); txt(li, '.pos', pos + 1); txt(li, '.degrau', pos + 1); txt(li, '.sub', `${pos + 1}º ${o.de === 'pontos' ? 'em pontos' : PERIODO[o.periodo || 'live']}`); li.querySelector('.barra').style.width = 100 * p.valor / maior + '%';
      const v = o.valores ? curto(p.valor) + (placa ? ' ' + CONTA[o.de] : '') : ''; if (li._v !== undefined && li._v < p.valor && !novo) li.querySelector('.val').animate([{ transform: 'scale(1.28)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,1.6,.4,1)' }); li._v = p.valor; txt(li, '.val', v); li._p = pos;
    });
    if (placa) { if (l[0] && !antes.has(idDe(l[0]))) ol.firstChild?.animate([{ transform: 'translateX(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.16,1,.3,1)' }); }
    else if (n._pronto && !novo) for (const [k, e] of n._l) { const a = antes.get(k); if (!a) { e.animate([{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.16,1,.3,1)' }); continue; } const x = a[0] - e.offsetLeft, y = a[1] - e.offsetTop, sobe = e._p < a[2]; if (!x && !y) continue; e.style.zIndex = sobe ? 3 : 1; e.animate(sobe ? [{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x * .5}px,${y * .5}px) scale(1.07)`, filter: 'brightness(1.5)', offset: .45 }, { transform: 'none' }] : [{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: sobe ? 700 : 520, easing: 'cubic-bezier(.3,1.1,.4,1)' }).onfinish = () => { e.style.zIndex = ''; }; if (sobe) this.risco(n, c, e); }
    if (n._pronto && !novo && n._lider && lider && n._lider !== lider && o.lider) this.tomou(n, c, todos[0]); n._lider = lider; n._pronto = 1;
  },
  risco(n, { o }, e) { const t = n._t; for (let i = 0; i < 12; i++) t.por({ x: M + e.offsetLeft + Math.random() * e.offsetWidth, y: M + e.offsetTop + e.offsetHeight, vx: 0, vy: -200 - Math.random() * 260, cor: i % 2 ? o.cor : '#ffffff', luz: 1, r: 6 + Math.random() * 12, v: .5 + Math.random() * .4, encolhe: 1 }); t.rodar(); },
  tomou(n, c, p) {
    const { o } = c, t = n._t, [w, a] = this.tamanho(c), C = [o.cor, o.cor2, '#ffffff'], e = n.querySelector('.p1'), x = M + (e ? e.offsetLeft + e.offsetWidth / 2 : w / 2), y = M + (e ? e.offsetTop + 50 : a / 2); txt(n, '.tomou b', p.nome); trocarFoto(n.querySelector('.tomou'), '.cara', p); n.classList.remove('festa'); n.offsetWidth; n.classList.add('festa'); clearTimeout(n._f); n._f = setTimeout(() => n.classList.remove('festa'), 3200);
    setTimeout(() => { if (t.fim) return; t.anel(x, y, 330, o.cor, 20, .8); t.papeis(x, y, 60, C, 900); t.estouro(x, y, 26, C, 620); t.clarao = .5; t.cx = x; t.cy = y; t.corClarao = o.cor; t.rodar(); if (c.toca && o.som) { Som.saida.volume = c.toca / 150; Som.impacto(3); } }, 380);
  },
  segundo(n, c) { if (c.o.formato !== 'placa' || ++n._s < c.o.troca) return; n._s = 0; n._i++; this.pintar(n, c); },
  testar(n, c, i) { const l = structuredClone(this.dados(n, c)).slice(0, 10); if (l.length < 3) return; const q = i ? 1 + (Math.random() * Math.min(3, quantas(c.o) - 1) | 0) : Math.min(l.length - 1, 2 + (Math.random() * Math.max(1, quantas(c.o) - 2) | 0)), x = l[q] || l[1]; x.valor = Math.round((i ? l[0] : l[q - 1]).valor * 1.05) + 1; l.sort((a, b) => b.valor - a.valor); n._teste = l; this.pintar(n, c); clearTimeout(n._tt); n._tt = setTimeout(() => { n._teste = null; n._pronto = 0; this.pintar(n, c); }, 15000); },
  largar(n) { clearTimeout(n._f); clearTimeout(n._tt); n._t.largar(); },
};
