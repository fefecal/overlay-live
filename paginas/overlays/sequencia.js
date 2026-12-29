import { h, num, txt, trocarFoto, imagem, nomePresente } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, paleta, buscar } from '../emocao.js';
import { degrau, festa } from '../degrau.js';
/* Combo do momento: cresce enquanto a pessoa manda e esfria quando para. Depois mostra o recorde da live. */
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Sequência de presentes', grupo: 'Presentes', tamanho: [700, 230], usa: ['evento', 'sequencia'], resumo: 'O combo esquenta enquanto a pessoa manda. Parou, aparece o recorde da live.', estilos: estilos(),
  opcoes: [{ id: 'titulo', nome: 'Texto do recorde', tipo: 'texto', padrao: 'Maior sequência' }, { id: 'agora', nome: 'Texto durante o combo', tipo: 'texto', padrao: 'Em sequência' }, { id: 'esfria', nome: 'Esfria em', tipo: 'faixa', min: 2, max: 15, padrao: 6, unidade: ' s' }, { id: 'minimo', nome: 'Aparece a partir de', tipo: 'numero', min: 2, padrao: 3 }, { id: 'recorde', nome: 'Mostrar o recorde', tipo: 'liga', padrao: true }],
  criar() { const t = new Tela(1000, 560), n = h('div.seq', null, t.el, h('div.quadro.caixa', null, h('span.mimo'), h('div.dados', null, h('span.tit.corta'), h('b.nome.corta'), h('div.trilho', null, h('i.calor'))), h('b.vezes'))); n._t = t; return n; },
  pintar(n, c) { const r = c.estado.sequencia; if (!n._r && r) n._r = r; this.mostrar(n, c); },
  mostrar(n, { o }) {
    const v = n._v, e = v || (o.recorde && n._r); n.hidden = !e; if (!e) return; n.classList.toggle('quente', !!v); txt(n, '.tit', v ? o.agora : o.titulo); txt(n, '.nome', e.nome); txt(n, '.vezes', '×' + num(e.quantidade)); n.classList.toggle('grandao', e.quantidade >= 1000); const m = n.querySelector('.mimo'); if (m._k !== e.imagem) { m._k = e.imagem; m.replaceChildren(e.imagem ? imagem(e.imagem, 'img') : ''); }
  },
  evento(n, c, e) {
    if (e.tipo !== 'presente' || e.quantidade < c.o.minimo) return; if (!e.teste && n._v && n._v.id !== e.id && n._v.quantidade > e.quantidade) return; if (e.teste) { n._antes ??= n._r || false; clearTimeout(n._volta); n._volta = setTimeout(() => { n._r = n._antes || null; n._antes = undefined; n._v = null; this.mostrar(n, c); }, 12000); } const cresceu = n._v?.id === e.id, d = degrau(cresceu ? n._v.quantidade : 0, e.quantidade); n._v = e; if (!n._r || e.quantidade > n._r.quantidade) n._r = e; this.mostrar(n, c);
    const x = n.querySelector('.calor'); x.getAnimations().forEach(a => a.cancel()); x.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: c.o.esfria * 1e3 }); clearTimeout(n._e); n._e = setTimeout(() => { n._v = null; this.mostrar(n, c); n.querySelector('.quadro').animate([{ transform: 'rotateX(90deg)' }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.3,.4,1)' }); }, c.o.esfria * 1e3);
    n.querySelector('.vezes').animate([{ transform: 'scale(1.7) rotate(-7deg)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,1.6,.4,1)' }); n.querySelector('.img')?.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,1.6,.4,1)' }); buscar(e.imagem).then(i => { const C = (i && paleta(i)) || [c.o.cor, c.o.cor2]; n._t.estouro(735, 280, cresceu ? 16 : 34, [...C, '#ffffff'], cresceu ? 420 : 620); n._t.anel(735, 280, 180, C[0], 9, .5); festa(n._t, d > 2 ? 500 : 640, 280, d); n._t.rodar(); });
  }, largar(n) { clearTimeout(n._e); n._t.largar(); },
};
