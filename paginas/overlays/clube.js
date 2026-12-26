import { h, txt, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela } from '../emocao.js';
import { insignia, degrau } from '../insignia.js';
import * as Som from '../som-cena.js';
/* Clube de fãs: a festa de quem sobe de nível e a parede de quem faz parte. */
const M = 150, T = { subiu: [760, 300], membros: [780, 210] }, DURA = 5600;
export default {
  nome: 'Clube de fãs', grupo: 'Rankings', tamanho: ({ o }) => T[o.formato] || T.subiu, usa: ['clube', 'toca'], resumo: 'Festa quando um fã sobe de nível, ou os membros do clube passando na tela.',
  estilos: estilos(), testes: ['Subiu de nível', 'Entrou no clube'],
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['subiu', 'Subiu de nível'], ['membros', 'Membros']], padrao: 'subiu', refaz: true }, { id: 'frase', nome: 'Subiu: o que dizer', tipo: 'texto', padrao: 'subiu no clube' }, { id: 'entrou', nome: 'Entrou: o que dizer', tipo: 'texto', padrao: 'entrou para o clube' },
    { id: 'nivel', nome: 'Só a partir do nível (0 = todos)', tipo: 'numero', min: 0, padrao: 0 }, { id: 'titulo', nome: 'Membros: título', tipo: 'texto', padrao: 'Clube de fãs' }, { id: 'troca', nome: 'Membros: trocar a cada', tipo: 'faixa', min: 4, max: 30, padrao: 8, unidade: ' s' }, { id: 'som', nome: 'Som', tipo: 'liga', padrao: true },
  ],
  criar({ o }) {
    const [w, a] = T[o.formato] || T.subiu, n = o.formato === 'membros' ? h('div.clube.membros.caixa', null, h('div.cab', null, h('b.tit.corta')), h('ol')) : h('div.clube.subiu', { hidden: true }, h('div.placa-c.caixa', null, h('span.cara'), h('div.quem', null, h('b.nome.corta'), h('span.dito.corta')), h('div.selo')));
    n._t = new Tela(w + 2 * M, a + 2 * M); n._t.borda = 90; n._t.el.className = 'fogo'; n.append(n._t.el); n._fila = []; n._i = 0; n._s = 0; return n;
  },
  pintar(n, c) {
    const { o, estado } = c, cl = estado.clube || { membros: [] }; if (o.formato !== 'membros') return;
    const l = cl.membros || [], por = 4, pg = Math.max(1, Math.ceil(l.length / por)); n._i %= pg; txt(n, '.tit', o.titulo); const v = l.slice(n._i * por, n._i * por + por), k = v.map(x => x.nome + x.nivel).join() + n._i; if (n._k === k) return; const novo = n._k !== undefined; n._k = k;
    const ol = n.querySelector('ol'); ol.replaceChildren(...v.map((x, i) => { const li = h('li', null, h('span.rosto-c', null, h('span.cara'), insignia(x.nivel)), h('span.nome.corta', null, x.nome)); trocarFoto(li, '.cara', x); if (novo) li.animate([{ transform: 'rotateY(90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: i * 90, fill: 'backwards', easing: 'cubic-bezier(.2,1.4,.4,1)' }); return li; }));
  },
  vestir(n, { o }, e) { trocarFoto(n, '.cara', e); txt(n, '.nome', e.nome); txt(n, '.dito', e.entrou ? o.entrou : o.frase); },
  evento(n, c, e) { if (e.tipo !== 'clube') return; if (c.o.formato === 'membros') { n._k = n._k && n._k + ' '; return this.pintar(n, c); } e = { ...e, nivel: e.clube }; if (c.o.nivel && e.nivel < c.o.nivel) return; n._fila.push(e); if (n._fila.length > 12) n._fila.shift(); if (!n._ex) this.proximo(n, c); },
  proximo(n, c) {
    const e = n._fila.shift(); clearTimeout(n._x); if (!e) { n._ex = 0; return; } const { o } = c, t = n._t, d = degrau(e.nivel), grande = d > degrau(e.nivel - 1) && !e.entrou, C = [o.cor, o.cor2, '#ffffff'], selo = n.querySelector('.selo'); n._ex = 1; this.vestir(n, c, e); n.hidden = false; n.classList.remove('sai', 'entra'); n.offsetWidth; n.classList.add('entra'); const velha = e.nivel > 1 && insignia(e.nivel - 1), nova = insignia(e.nivel); selo.replaceChildren(...[velha].filter(Boolean));
    if (velha) velha.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1, offset: .35 }, { transform: 'rotate(-5deg) scale(1.05)', offset: .6 }, { transform: 'rotate(6deg) scale(1.12)', offset: .75 }, { transform: 'rotate(-9deg) scale(1.25)', filter: 'brightness(3)' }], { duration: 1250, fill: 'both' }); if (c.toca && o.som) { Som.saida.volume = c.toca / 150; Som.subida(1.15, grande ? 4 : 2); }
    n._p = setTimeout(() => { if (t.fim) return; selo.replaceChildren(nova); nova.animate([{ transform: 'scale(2.6)', opacity: 0, filter: 'brightness(4)' }, { transform: 'scale(.88)', opacity: 1, offset: .5 }, { transform: 'none', filter: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.4,1)' }); const x = M + 640, y = M + 150; t.estouro(x, y, grande ? 60 : 32, C, grande ? 900 : 620); t.anel(x, y, grande ? 420 : 260, o.cor, grande ? 24 : 14, .8); if (grande) { t.anel(x, y, 300, o.cor2, 12, .8, .14); t.papeis(x, y, 80, C, 1100); t.clarao = .8; } else { t.papeis(x, y, 26, C, 700); t.clarao = .4; } t.cx = x; t.cy = y; t.corClarao = o.cor; t.rodar(); n.querySelector('.placa-c').animate([0, -8, 6, -3, 0].map(z => ({ transform: `translateY(${z}px)` })), 260); if (c.toca && o.som) Som.impacto(grande ? 5 : 3); }, velha ? 1200 : 420);
    n._x = setTimeout(() => { n.classList.add('sai'); n._x = setTimeout(() => { n.hidden = true; this.proximo(n, c); }, 420); }, DURA);
  },
  segundo(n, c) { if (c.o.formato !== 'membros' || ++n._s < c.o.troca) return; n._s = 0; n._i++; this.pintar(n, c); },
  testar(n, c, i) { const l = c.estado.clube?.membros || [], m = l[Math.random() * l.length | 0] || { nome: 'Luma' }; n._fila.length = 0; clearTimeout(n._p); this.evento(n, c, { tipo: 'clube', ...m, clube: i ? 1 : (m.nivel || 9) + 1, entrou: !!i }); if (n._fila.length) this.proximo(n, c); },
  largar(n) { clearTimeout(n._x); clearTimeout(n._p); n._t.largar(); },
};
