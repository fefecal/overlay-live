import { aVista, h, txt, trocarFoto, imagem, relogio, encher } from '../peca.js';
import { estilos } from '../familias.js';
import { buscar, paleta } from '../emocao.js';
/* Música que está tocando e a fila de pedidos. As cores saem da capa; sem capa, usa as do tema. */
const T = { cartao: () => [620, 220], disco: () => [440, 600], faixa: () => [900, 104], fila: ({ quantos }) => [560, 168 + quantos * 74] };
const barras = () => h('i.eq', null, ...[0, 1, 2, 3].map(i => h('i', { style: `--i:${i}` })));
/* sem música, ou pausada há uns segundos, a peça sai da tela; no Ao vivo dá para mandar nela */
const aparece = (n, c) => {
  const m = c.estado.musica || {}, a = n._teste || m.agora; if (n._teste || m.tela === 'mostrar') return true; if (m.tela === 'esconder') return false; if (!c.o.some) return true;
  if (a?.tocando) { n._parou = 0; return true; } if (a) { n._parou ??= 1; n._parou ||= Date.now(); } return !!a && Date.now() - n._parou < 8e3 || c.o.formato === 'fila' && m.fila?.length > 0;
};
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Música', grupo: 'Comunidade', tamanho: ({ o }) => T[o.formato](o), usa: ['musica', 'comandos'], resumo: 'O que está tocando, com a capa e quem pediu, ou a fila de pedidos do chat.',
  estilos: estilos(), testes: ['Trocar de música'],
  opcoes: [{ id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['cartao', 'Cartão com a capa'], ['disco', 'Disco girando'], ['faixa', 'Faixa fina'], ['fila', 'Tocando e fila']], padrao: 'cartao', refaz: true }, { id: 'quantos', nome: 'Fila: quantas mostrar', tipo: 'faixa', min: 1, max: 6, padrao: 4, refaz: true }, { id: 'cores', nome: 'Usar as cores da capa', tipo: 'liga', padrao: true }, { id: 'pediu', nome: 'Mostrar quem pediu', tipo: 'liga', padrao: true }, { id: 'some', nome: 'Sumir quando não tem música tocando', tipo: 'liga', padrao: true }],
  criar({ o }) {
    const capa = () => h('div.capa', null, h('i.nota', null, '♪')), textos = () => h('div.dados', null, h('b.tit', null, h('span')), h('span.art.corta'), h('div.anda', null, h('span.t1'), h('div.trilho', null, h('i.cheio')), h('span.t2'))), pediu = () => h('div.pediu', null, h('span.cara'), h('span.corta'));
    if (o.formato === 'disco') return h('div.musica.f-disco', null, h('div.prato', null, h('div.vinil', null, capa()), h('i.agulha')), h('div.caixa.legenda', null, textos(), pediu()));
    if (o.formato === 'fila') return h('div.musica.f-fila.caixa', null, h('div.topo', null, capa(), textos(), barras()), h('ol')); return h('div.musica.caixa.f-' + o.formato, null, capa(), textos(), pediu(), barras());
  },
  pintar(n, c) {
    const { o } = c, m = c.estado.musica || {}, a = n._teste || m.agora; if (!aVista(n, n._na = aparece(n, c))) return; const k = (a?.titulo || '') + (a?.artista || ''), novo = n._m !== undefined && n._m !== k, C = n.querySelector('.capa'); n.classList.toggle('para', !a?.tocando);
    if (n._m !== k) { n._m = k; const por = () => { C.replaceChildren(a?.capa ? imagem(a.capa, 'arte') : h('i.nota', null, '♪')); txt(n, '.tit span', a?.titulo || 'Nada tocando'); txt(n, '.art', a?.artista || ''); this.correr(n); }; if (novo) { C.animate([{ transform: 'none' }, { transform: 'rotateY(90deg) scale(.9)' }], { duration: 200, easing: 'ease-in' }).onfinish = () => { por(); C.animate([{ transform: 'rotateY(-90deg) scale(.9)' }, { transform: 'rotateY(12deg) scale(1.05)', offset: .6 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' }); n.querySelector('.dados').animate([{ transform: 'translateY(26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' }); }; } else por(); }
    const quer = o.cores && a?.capa; if (n._c !== quer) { n._c = quer; if (!quer) ['--c1', '--c2'].forEach(x => n.style.removeProperty(x)); else buscar(a.capa).then(im => { const p = im && paleta(im); if (p && n._c === quer) { n.style.setProperty('--c1', p[0]); n.style.setProperty('--c2', p[1]); } }); }
    const Q = n.querySelector('.pediu'); if (Q) { Q.hidden = !o.pediu || !a?.quem; if (!Q.hidden) { trocarFoto(Q, '.cara', { nome: a.quem, foto: a.foto }); txt(Q, '.corta', 'Pedido de ' + a.quem); } }
    const L = n.querySelector('ol'); if (L) { const f = (m.fila || []).filter(x => x.aprovado || c.estado.demo).slice(0, o.quantos), chave = f.map(x => x.id).join(), pal = (c.estado.comandos || []).find(x => x.faz === 'pedir')?.palavra; if (n._f !== chave + pal) { const tinha = n._f !== undefined, velhos = new Set((n._f || '').split(',')); n._f = chave + pal; L.replaceChildren(...(f.length ? f.map((x, i) => { const li = h('li', null, h('b', null, i + 1), h('span.cara'), h('span.mus.corta', null, x.texto), h('span.de.corta', null, x.nome)); trocarFoto(li, '.cara', x); if (tinha && !velhos.has(x.id)) li.animate([{ transform: 'translateX(120px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' }); return li; }) : [h('li.vazia', null, pal ? `Peça a sua com ${pal}` : 'Nenhum pedido')])); } } this.segundo(n, c);
  },
  /* título maior que o lugar corre de um lado ao outro */
  correr(n) { const t = n.querySelector('.tit'), s = t.firstChild; n._a?.cancel(); n._a = null; requestAnimationFrame(() => { const f = s.offsetWidth - t.clientWidth; if (f > 4) n._a = s.animate([{ transform: 'none' }, { transform: 'none', offset: .15 }, { transform: `translateX(${-f}px)`, offset: .5 }, { transform: `translateX(${-f}px)`, offset: .65 }, { transform: 'none' }], { duration: 5000 + f * 45, iterations: Infinity }); }); },
  /* o tocador usa este relógio, mas se pinta sozinho: nele não há `_na` */
  segundo(n, c) { if (n._na !== undefined && aparece(n, c) !== n._na) return this.pintar(n, c); const a = n._teste || c.estado.musica?.agora, A = n.querySelector('.anda'); if (n.hidden || !A) return; A.hidden = !(a?.duracao > 0); if (A.hidden) return; const s = Math.min(a.duracao, a.posicao + (a.tocando ? (Date.now() - a.lida) / 1e3 : 0)); txt(A, '.t1', relogio(s)); txt(A, '.t2', relogio(a.duracao)); encher(A.querySelector('.cheio'), s / a.duracao); },
  testar(n, c) { const a = c.estado.musica?.agora, p = c.estado.top?.moedas?.[Math.random() * 6 | 0]; if (!a) return; clearTimeout(n._tt); n._teste = { ...a, titulo: a.titulo === 'Noite de Verão no Litoral Norte' ? 'Próxima Fase' : 'Noite de Verão no Litoral Norte', artista: 'Música de teste', posicao: 0, lida: Date.now(), tocando: true, quem: p?.nome, foto: p?.foto }; this.pintar(n, c); n._tt = setTimeout(() => { n._teste = null; this.pintar(n, c); }, 7000); },
  largar(n) { clearTimeout(n._tt); n._a?.cancel(); },
};
