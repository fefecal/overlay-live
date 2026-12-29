import { h, num, txt } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela } from '../emocao.js';
import { iconeContador } from '../insignia.js';
import * as Som from '../som-cena.js';
/* Os contadores da pessoa (página Metas, aba Contadores): mortes, vitórias, sustos. Cada mudança é um baque. */
const M = 130, T = { grande: () => [420, 300], linha: () => [440, 130], lista: (o, n) => [460, 36 + n * 84], fita: (o, n) => [32 + n * 208, 150] };
const quais = (o, e) => { const l = (e.contadores || []).filter(c => !c.oculto); return ['lista', 'fita'].includes(o.formato) ? l.slice(0, 8) : [(e.contadores || []).find(x => x.id === o.contador) || l[0]].filter(c => c && !c.oculto); };
const VAZIO = [{ id: 'vazio', nome: 'Crie um contador', valor: 0, icone: 'estrela' }];
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Contador seu', grupo: 'Contadores', tamanho: ({ o, estado }) => T[o.formato](o, Math.max(1, quais(o, estado).length)), usa: ['contadores', 'toca'], resumo: 'Mortes, vitórias, sustos: o que você quiser contar, com tecla para somar no meio do jogo.',
  estilos: estilos(), testes: ['Somar 1', 'Tirar 1'],
  opcoes: [
    { id: 'contador', nome: 'Qual contador', tipo: 'contador', padrao: '' }, { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['grande', 'Número grande'], ['linha', 'Uma linha'], ['lista', 'Todos em lista'], ['fita', 'Todos lado a lado']], padrao: 'grande', refaz: true },
    { id: 'icone', nome: 'Mostrar o desenho', tipo: 'liga', padrao: true, refaz: true }, { id: 'treme', nome: 'Força do baque', tipo: 'faixa', min: 0, max: 100, padrao: 70, unidade: '%' }, { id: 'som', nome: 'Som ao mudar', tipo: 'liga', padrao: true },
  ],
  criar(c) { const n = h('div.contagem.caixa.f-' + c.o.formato, null, h('div.itens')); n._v = new Map(); return n; },
  tela(n, c) { const [w, a] = this.tamanho(c); if (n._t?.w === w + 2 * M && n._t.a === a + 2 * M) return n._t; n._t?.largar(); n._t?.el.remove(); const t = n._t = new Tela(w + 2 * M, a + 2 * M); t.borda = 80; t.el.className = 'fogo'; n.append(t.el); return t; },
  pintar(n, c) {
    const { o, estado } = c, l = quais(o, estado); n.hidden = !l.length && !!estado.contadores?.length; const v = l.length ? l : VAZIO, k = v.map(x => x.id + x.icone).join() + o.icone, cx = n.querySelector('.itens'); this.tela(n, c);
    if (n._k !== k) { n._k = k; n._v.clear(); cx.replaceChildren(...v.map(x => h('div.item', { 'data-id': x.id }, o.icone && h('span.ico', null, iconeContador(x.icone)), h('b.val', null, h('span')), h('i.alvo'), h('span.tit.corta')))); }
    v.forEach((x, i) => { const e = cx.children[i], valor = x.valor + (n._soma?.[x.id] || 0), era = n._v.get(x.id); n._v.set(x.id, valor); txt(e, '.tit', x.nome); txt(e, '.alvo', x.alvo ? '/' + num(x.alvo) : ''); e.classList.toggle('bateu', !!x.alvo && valor >= x.alvo); if (era === undefined || era === valor) return txt(e, '.val span:last-child', num(valor)); this.bate(n, c, e, era, valor, x); });
  },
  bate(n, c, e, era, valor, x) {
    const { o } = c, f = o.treme / 100, sobe = valor > era, cx = e.querySelector('.val'), velho = cx.lastChild, novo = h('span', null, num(valor)), t = n._t; cx.querySelectorAll('.sai').forEach(s => s.remove()); velho.className = 'sai'; cx.append(novo);
    velho.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${sobe ? 70 : -70}%) rotate(${sobe ? 8 : -8}deg)`, opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'both' }).onfinish = () => velho.remove();
    novo.animate(sobe ? [{ transform: `translateY(-40%) scale(${1.6 + f})`, opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: .55 }, { transform: 'none' }] : [{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: sobe ? 420 : 300, easing: 'cubic-bezier(.3,.9,.4,1)' }); if (!sobe) return;
    e.querySelector('.ico')?.animate([{ transform: 'none' }, { transform: `scale(${1.2 + f * .4}) rotate(-14deg)`, offset: .3 }, { transform: 'scale(.95) rotate(6deg)', offset: .6 }, { transform: 'none' }], { duration: 620, delay: 180 }); const meta = x.alvo && era < x.alvo && valor >= x.alvo, C = [o.cor, o.cor2, '#ffffff'], q = cx.offsetLeft + e.offsetLeft + n.querySelector('.itens').offsetLeft + cx.offsetWidth / 2 + M, y = cx.offsetTop + e.offsetTop + n.querySelector('.itens').offsetTop + cx.offsetHeight / 2 + M;
    setTimeout(() => { if (t.fim) return; if (f) n.animate([0, -9, 7, -5, 3, 0].map((d, i) => ({ transform: `translate(${d * f}px,${(i % 2 ? 6 : -4) * f}px)` })), 300); t.estouro(q, y, 8 + f * 18, C, 260 + f * 380); t.anel(q, y, 90 + f * 130, o.cor, 5 + f * 11, .5); if (meta) { t.papeis(q, y, 70, C, 1000); t.anel(q, y, 330, o.cor2, 18, .9, .1); t.clarao = .7; t.cx = q; t.cy = y; t.corClarao = o.cor; } t.rodar(); if (c.toca && o.som) { Som.saida.volume = c.toca / (meta ? 130 : 190); Som.impacto(meta ? 4 : 1); } }, 210);
  },
  testar(n, c, i) { const x = quais(c.o, c.estado)[0] || VAZIO[0], s = n._soma ||= {}; s[x.id] = (s[x.id] || 0) + (i ? -1 : 1); this.pintar(n, c); clearTimeout(n._tt); n._tt = setTimeout(() => { n._soma = null; n._v.clear(); this.pintar(n, c); }, 12000); },
  largar(n) { clearTimeout(n._tt); n._t?.largar(); },
};
