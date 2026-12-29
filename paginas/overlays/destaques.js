import { h, num, txt, trocarFoto, imagem, nomePresente } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, paleta, buscar } from '../emocao.js';
const LISTA = [['maior', 'Maior presente'], ['presente', 'Último presente'], ['sequencia', 'Maior sequência'], ['apoiador', 'Quem mais apoiou'], ['curtidor', 'Quem mais curtiu'], ['seguidor', 'Último seguidor']];
const GIRO = { virar: [{ transform: 'rotateX(-90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], deslizar: [{ transform: 'translateX(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], subir: [{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'none', opacity: 1 }], surgir: [{ transform: 'scale(1.25)', opacity: 0, filter: 'brightness(3)' }, { transform: 'none', opacity: 1, filter: 'none' }] };
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Destaques em rodízio', grupo: 'Presentes', tamanho: [720, 210], usa: ['ultimo', 'top', 'evento'], resumo: 'Maior presente, sequência, último e quem mais apoiou, um por vez no mesmo lugar.', estilos: estilos(),
  opcoes: [...LISTA.map(([id, nome], i) => ({ id, nome, tipo: 'liga', padrao: i < 4 })), { id: 'cada', nome: 'Trocar a cada', tipo: 'faixa', min: 3, max: 30, padrao: 6, unidade: ' s' }, { id: 'giro', nome: 'Passagem', tipo: 'escolha', itens: [['virar', 'Virar'], ['deslizar', 'Deslizar'], ['subir', 'Subir'], ['surgir', 'Surgir']], padrao: 'virar' }, { id: 'pula', nome: 'Mostrar na hora quando mudar', tipo: 'liga', padrao: true }],
  criar() { const t = new Tela(1000, 520), n = h('div.dest', null, t.el, h('div.quadro.caixa', null, h('div.dentro', null, h('span.cara'), h('div.dados', null, h('span.tit.corta'), h('b.nome.corta'), h('span.det.corta')), h('span.mimo')), h('div.pontos'))); n._t = t; n._i = 0; n._s = 0; return n; },
  itens({ o, estado }, n) { const u = estado.ultimo || {}, t = estado.top || {}, v = { maior: u.maior, presente: u.presente, sequencia: n._seq || estado.sequencia, apoiador: t.moedas?.[0], curtidor: t.curtidas?.[0], seguidor: u.seguidor }; return LISTA.filter(([k]) => o[k] && v[k]).map(([k, nome]) => ({ k, nome, p: v[k] })); },
  pintar(n, c) { const l = this.itens(c, n); n.hidden = !l.length; if (!l.length) return; if (c.o.pula && n._chave) { const m = l.findIndex(x => n._chave[x.k] && n._chave[x.k] !== this.ch(x)); if (m >= 0 && n._t.el.isConnected) { n._i = m; n._s = 0; n._festa = 1; } } n._chave = Object.fromEntries(l.map(x => [x.k, this.ch(x)])); this.mostrar(n, c, l, n._festa); n._festa = 0; },
  ch: x => x.p.nome + (['apoiador', 'curtidor'].includes(x.k) ? '' : (x.p.id || '') + x.p.quantidade + x.p.presente),
  mostrar(n, c, l, festa) {
    const x = l[n._i %= l.length], p = x.p, d = n.querySelector('.dentro'), k = x.k + this.ch(x); trocarFoto(n, '.cara', p); txt(n, '.tit', x.nome); txt(n, '.nome', p.nome); txt(n, '.det', p.presente ? `${p.quantidade > 1 ? num(p.quantidade) + '× ' : ''}${nomePresente(p.presente)}` : p.valor ? num(p.valor) + (x.k === 'curtidor' ? ' curtidas' : ' moedas') : 'chegou agora');
    if (n._k !== k) { n._k = k; const m = n.querySelector('.mimo'); m.replaceChildren(p.imagem ? imagem(p.imagem, 'img') : ''); d.animate(GIRO[c.o.giro] || GIRO.virar, { duration: 460, easing: 'cubic-bezier(.2,1.2,.35,1)' }); if (festa && p.imagem) buscar(p.imagem).then(i => { n._t.estouro(755, 260, 44, [...(i && paleta(i)) || [c.o.cor, c.o.cor2], '#ffffff'], 600); n._t.anel(755, 260, 220, c.o.cor, 10, .5); n._t.rodar(); }); }
    const po = n.querySelector('.pontos'); if (po.children.length !== l.length) po.replaceChildren(...l.map(() => h('i'))); [...po.children].forEach((e, i) => e.classList.toggle('on', i === n._i));
  },
  segundo(n, c) { if (++n._s < c.o.cada) return; n._s = 0; n._i++; const l = this.itens(c, n); l.length && this.mostrar(n, c, l); },
  evento(n, c, e) { if (e.tipo === 'presente' && e.quantidade > 2 && (e.teste || e.quantidade > ((n._seq || c.estado.sequencia)?.quantidade || 0))) { n._seq = e; if (e.teste) { clearTimeout(n._volta); n._volta = setTimeout(() => { n._seq = null; this.pintar(n, c); }, 12000); const i = this.itens(c, n).findIndex(x => x.k === 'sequencia'); if (i >= 0) { n._i = i; n._s = 0; } } this.pintar(n, c); } }, largar(n) { n._t.largar(); },
};
