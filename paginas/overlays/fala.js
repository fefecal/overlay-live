import { h, foto, imagem } from '../peca.js';
import { estilos } from '../familias.js';
import { selos } from '../selo.js';
/* o que cada teste diz; o painel usa para falar de verdade */
/* Quem a voz do app está lendo agora. As palavras acendem no ritmo da fala.
   estado.fala = { id, tipo, usuario, nome, foto, texto, imagem, inicio (ms), dura (s) } ou null */
export const FALAS = [['comentario', 'Marina Lopes', 'essa foi no limite, vai de novo que agora passa', 4.2], ['comentario', 'dudz.games', 'cheguei agora do trabalho e já peguei a melhor parte, alguém me conta o que aconteceu com o chefe da fase cinco? manda salve pra Recife e pra minha irmã que está assistindo comigo', 11], ['presente', 'Téo Braga', 'Téo Braga mandou 5 rosquinhas, muito obrigado', 3.6]];
const SELOS = [[['nivel', 50], ['clube', 23, 'LUNÁTICOS']], [['nivel', 34], ['clube', 9]], [['nivel', 22]]].map(l => l.map(([tipo, nivel, texto]) => ({ tipo, nivel, texto })));
// o nome já aparece no alto: tira o "Fulano disse:" do começo
const semNome = f => { const t = String(f.texto || ''), n = f.nome || ''; if (f.tipo !== 'comentario' || !n || !t.toLowerCase().startsWith(n.toLowerCase())) return t; return t.slice(n.length).replace(/^\s*(disse|falou|diz)?\s*[:,]\s*/i, '').trim() || t; };
const BARRAS = 28, serve = (o, f) => f && (o.quais === 'tudo' || (o.quais === 'comentarios') === (f.tipo === 'comentario'));
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Quem está falando', grupo: 'Chat', tamanho: ({ o }) => ({ balao: [780, 270], legenda: [980, 230], onda: [440, 520] })[o.formato] || [780, 270], usa: ['fala'], resumo: 'Mostra quem a voz do app está lendo, com as palavras acendendo no ritmo.',
  estilos: estilos({ vidro: { cantos: 28 } }), testes: ['Um comentário', 'Uma fala comprida', 'Um agradecimento'],
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['balao', 'Balão'], ['legenda', 'Legenda'], ['onda', 'Onda']], padrao: 'balao', refaz: true },
    { id: 'quais', nome: 'O que mostrar', tipo: 'escolha', itens: [['tudo', 'Tudo o que é falado'], ['comentarios', 'Só comentários'], ['obrigado', 'Só agradecimentos']], padrao: 'tudo' },
    { id: 'lado', nome: 'Foto', tipo: 'escolha', itens: [['row', 'À esquerda'], ['row-reverse', 'À direita']], padrao: 'row', css: '--lado', refaz: true },
    { id: 'corpo', nome: 'Tamanho do texto', tipo: 'faixa', min: 22, max: 56, padrao: 36, css: '--corpo', unidade: 'px' },
    { id: 'selo', nome: 'Selos do TikTok ao lado do nome', tipo: 'liga', padrao: true, refaz: true },
    { id: 'acende', nome: 'Acender as palavras', tipo: 'liga', padrao: true, refaz: true },
  ],
  criar({ o }) {
    const barras = h('span.onda', { ariaHidden: 'true' }, Array.from({ length: BARRAS }, (_, i) => h('i', { style: `--i:${i};--r:${(Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1}` })));
    return h('div.fala.f-' + o.formato + (o.lado === 'row-reverse' ? '.vira' : ''), { hidden: true, style: o.lado === 'row-reverse' ? '--ponta:flex-end' : '' }, h('div.quem', null, barras, h('span.cara')), h('div.dizer.caixa', null, h('b.nome.corta'), h('p.dito')));
  },
  pintar(n, c) {
    const f = n._teste || (serve(c.o, c.estado.fala) ? c.estado.fala : null), chave = f && f.id + f.texto; if (chave === n._k) return; const tinha = n._k; n._k = chave; clearTimeout(n._sai);
    if (!f) { if (!tinha) return void (n.hidden = true); n.classList.add('saindo'); n._sai = setTimeout(() => { n.hidden = true; n.classList.remove('saindo'); }, 260); return; }
    n.hidden = false; n.classList.remove('saindo'); n.style.animation = 'none'; n.offsetWidth; n.style.animation = '';
    n.querySelector('.cara').replaceChildren(foto(f.nome, f.foto), f.imagem ? imagem(f.imagem, 'img.brinde') : ''); n.querySelector('.nome').replaceChildren(...[c.o.selo && selos(f), f.nome].filter(Boolean));
    const limpo = semNome(f), ps = limpo.split(/\s+/).filter(Boolean), antes = String(f.texto || '').replace(/\s+/g, '').length - ps.join('').length, /* o "Fulano disse" não aparece, mas a voz gasta tempo nele */ letras = ps.join('').length + Math.max(0, antes) || 1, passou = Math.max(0, (Date.now() - f.inicio) / 1e3); let ja = Math.max(0, antes); // cada palavra acende na sua vez; uma longa segura mais a voz
    const d = n.querySelector('.dito'); d.style.setProperty('--n', Math.min(1, Math.max(.52, Math.sqrt(78 / Math.max(78, ps.join(' ').length))))); d.replaceChildren(...ps.flatMap(p => { const w = h('span' + (c.o.acende ? '.w' : ''), { style: `animation-delay:${(ja / letras * f.dura * .94 - passou).toFixed(2)}s` }, p); ja += p.length; return [w, ' ']; }));
    /* frase comprida com letra grande: diminui até caber inteira */ const D = d.parentElement, S = getComputedStyle(D), borda = parseFloat(S.paddingTop) + parseFloat(S.paddingBottom) + 3; for (let k = parseFloat(d.style.getPropertyValue('--n')) || 1; k > .36 && D.firstChild.offsetHeight + d.offsetHeight + borda > D.clientHeight;) d.style.setProperty('--n', k -= .05);
  },
  /* com a voz: q = { i, dura (s), texto (como a voz leu) } */
  testar(n, c, q) {
    const x = typeof q === 'object' ? q : { i: q }; clearTimeout(n._t); const [tipo, nome, curto, tempo] = FALAS[x.i % 3], texto = x.texto || curto, dura = x.dura || tempo, p = c.estado.top?.moedas?.find(x => x.nome === nome); n._teste = { id: 't' + Math.random(), tipo, nome, foto: p?.foto, selos: SELOS[x.i % 3], texto, dura, inicio: Date.now(), imagem: tipo === 'presente' ? c.estado.catalogo?.find(x => x.nome === 'Doughnut')?.imagem : '' }; this.pintar(n, c);
    n._t = setTimeout(() => { n._teste = null; this.pintar(n, c); }, dura * 1e3 + 500);
  },
  largar(n) { clearTimeout(n._t); clearTimeout(n._sai); },
};
