import { h, num, txt, imagem, nomePresente } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, buscar, caixaPresente, lim, vai, passa, sai3, ent3, mola, R } from '../emocao.js';
import { bauAtras, bauFrente, cadeado } from '../bau.js';
import * as Som from '../som-cena.js';
/* Cada presente voa até o anel dele e bate. Anel cheio ganha o carimbo e acende um trecho do caminho; com todos cheios, o baú do prêmio abre. */
const lista = o => String(o.presentes).split(',').map(x => { const [n, a] = x.split('='); return { nome: n.trim(), alvo: Math.max(1, +a || 1) }; }).filter(x => x.nome).slice(0, 6);
const P = 168, BAU = 250, A = 330, M = 120, larg = o => Math.max(1, lista(o).length) * P + 40 + (o.completar === false ? 0 : BAU), FESTA = 7;
const quanto = (n, c, i) => (c.estado.por_presente?.[i._p.nome]?.quantidade || 0) + (n._extra?.[i._p.nome] || 0);
const itens = n => [...n.querySelectorAll('.item')], centro = i => [M + 20 + i._i * P + P / 2, M + 160];
const cores = c => [c.o.cor, c.o.cor2, '#ffffff'];
const toca = (c, f, ...a) => { if (!c.o.som || !c.toca) return; Som.saida.volume = c.toca / 150; Som[f](...a); };

function mandar(n, c, i, mais, antes) { // até 5 imagens por vez; a última leva o resto da conta
  const s = n._s, [x, y] = centro(i), k = Math.min(5, mais), src = c.estado.por_presente?.[i._p.nome]?.imagem || i._img;
  buscar(src).then(im => { if (n._t.fim) return; for (let j = 0; j < k; j++) s.voos.push({ i, im: im || caixaPresente, x, y, x0: x + R(-260, 260), y0: M + A + 60, alto: R(40, 130), t: -j * .13, vale: antes + Math.round(mais * (j + 1) / k), gira: R(-5, 5) }); n._t.rodar(); });
}
function chegou(n, c, v) {
  const s = n._s, T = n._t, i = v.i, q = Math.max(i._ve || 0, v.vale), alvo = i._p.alvo, antes = i._ve || 0; i._ve = q; mostrar(i); T.estouro(v.x, v.y, 14, cores(c), 420); T.anel(v.x, v.y, 105, c.o.cor, 12, .4);
  const an = i.querySelector('.anel'); an.getAnimations().filter(a => a.id === 'bate').forEach(a => a.cancel()); an.animate([{ transform: 'scale(1.22) rotate(5deg)' }, { transform: 'scale(.95) rotate(-3deg)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)', id: 'bate' }); toca(c, 'passo', Math.round(lim(q / alvo) * 12));
  if (antes < alvo && q >= alvo) { i.classList.add('carimba'); T.estouro(v.x, v.y, 46, cores(c), 900); T.papeis(v.x, v.y, 26, cores(c), 760); for (let k = 0; k < 2; k++) T.anel(v.x, v.y, 190 + k * 70, k ? '#ffffff' : c.o.cor, 22, .7, k * .1); T.treme = 9; caminho(n); toca(c, 'impacto', 2); }
  s.sacode = Math.min(1, (s.sacode || 0) + .5); if (itens(n).every(x => (x._ve || 0) >= x._p.alvo) && !s.aberto && n._bau) { s.aberto = 1; s.f = 0; toca(c, 'subida', 1, 4); }
}
const mostrar = i => { const v = i._ve || 0, q = lim(v / i._p.alvo); i.style.setProperty('--q', q); i.classList.toggle('feito', q >= 1); i.classList.toggle('quase', q >= .8 && q < 1); txt(i, '.q', q >= 1 ? num(v) : `${num(v)}/${num(i._p.alvo)}`); };
const caminho = n => { const l = itens(n), k = l.filter(i => (i._ve || 0) >= i._p.alvo).length; n.style.setProperty('--feitos', k / l.length); txt(n, '.falta', k === l.length ? 'Completa!' : `${k} de ${l.length}`); };
function desenharBau(n, c, op = {}) { if (!n._bau) return; const g = n._bau.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 440, 400); g.translate(220 + (op.dx || 0), 215); g.scale(.98, .98); bauAtras(g, c.o.cor, op); bauFrente(g, c.o.cor, op); }
function quadro(n, c, g, dt) {
  const s = n._s, T = n._t; s.t += dt; let vivo = s.voos.length > 0;
  s.voos = s.voos.filter(v => { v.t += dt; if (v.t < 0) return true; const p = vai(v.t, 0, .62), e = p * p * (3 - 2 * p), x = passa(v.x0, v.x, e), y = passa(v.y0, v.y, e) - Math.sin(p * 3.14) * v.alto * 1.6; if (p >= 1) { chegou(n, c, v); return false; } T.brilho(x, y, 90, c.o.cor, .7); T.figura(v.im, x, y, passa(120, 84, p), { ang: (1 - e) * v.gira }); if (Math.random() < .7) T.por({ x, y, cor: cores(c)[s.voos.length % 3], luz: 1, r: R(8, 18), v: R(.25, .5), encolhe: 1 }); return true; });
  const bx = M + larg(c.o) - BAU / 2 - 14, by = M + 168;
  if (!n._bau) return vivo;
  if (s.sacode > .02 && !s.aberto) { s.sacode *= Math.exp(-dt * 4); desenharBau(n, c, { golpe: s.sacode * Math.sin(s.t * 40), fresta: s.sacode * .5 * Math.abs(Math.sin(s.t * 20)), luz: s.sacode, dx: Math.sin(s.t * 50) * 6 * s.sacode }); vivo = true; }
  if (s.aberto === 1) {
    s.f += dt; const f = s.f, ab = sai3(vai(f, 1, 1.35)), forca = ent3(vai(f, 0, 1)); vivo = true;
    if (f < 1.5) desenharBau(n, c, { abre: ab, fresta: f < 1 ? forca * .8 : 0, golpe: f < 1 ? Math.sin(f * 44) * forca : 0, trinca: forca, tranca: f < 1 ? 1 : 0, luz: f < 1 ? forca : 1, dx: f < 1 ? R(-1, 1) * 9 * forca : 0 }); if (f < 1) T.treme = forca * 7;
    if (f >= 1 && !s.estouro) { s.estouro = 1; n.classList.add('completa'); txt(n, '.nome-premio span', c.o.premio); const k = cores(c); T.cx = bx; T.cy = by; T.corClarao = c.o.cor; T.clarao = .9; T.treme = 18; T.moedas(bx, by, 40, 1050); T.papeis(bx, by, 70, k, 1200, 1.4); T.estouro(bx, by, 70, k, 1100); for (let j = 0; j < 3; j++) T.anel(bx, by, 260 + j * 110, k[j], 26, .9, j * .12); T.por({ x: bx, y: by, vx: R(-300, -160), vy: -900, im: cadeado(), r: 34, gira: 12, g: 2000, v: 1.6 }); toca(c, 'impacto', 4); itens(n).forEach((i, j) => i.querySelector('.anel').animate([{ transform: 'none' }, { transform: 'translateY(-26px) scale(1.12)' }, { transform: 'none' }], { duration: 460, delay: 120 * j, iterations: 4, easing: 'ease-in-out' })); }
    if (s.estouro) { const v = 1 - vai(f, FESTA - 1.2, FESTA); T.raios(bx, by - 40, 250, c.o.cor, f * .5, .34 * v); T.brilho(bx, by - 20, 200, c.o.cor, .7 * v); if (f < FESTA - 2 && Math.random() < .12) { const i = itens(n)[Math.random() * itens(n).length | 0], [x, y] = centro(i); T.estouro(x, y - 20, 16, cores(c), 460); } }
    if (f > FESTA) { s.aberto = 2; vivo = false; }
  }
  return vivo;
}
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Missão de presentes', grupo: 'Presentes', tamanho: ({ o }) => [larg(o), A], usa: ['por_presente', 'toca'], resumo: 'Cada presente voa até o anel dele. Com todos os anéis cheios, o baú do seu prêmio abre.',
  estilos: estilos(), opcoes: [
    { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Missão de hoje' }, { id: 'premio', nome: 'Prêmio, quando completar', tipo: 'texto', padrao: 'Dança surpresa' }, { id: 'presentes', nome: 'Presentes e quantidades', tipo: 'presentes', padrao: 'Rose=50, Finger Heart=20, Doughnut=10, Lion=1', refaz: true },
    { id: 'completar', nome: 'Objetivo de completar tudo, com o baú do prêmio', tipo: 'liga', padrao: true, refaz: true }, { id: 'segredo', nome: 'Esconder o prêmio até abrir', tipo: 'liga', padrao: false }, { id: 'som', nome: 'Sons da missão', tipo: 'liga', padrao: true },
  ],
  testes: ['Mandar um presente', 'Completar um anel', 'Completar a missão'],
  /* o teste usa os presentes desta missão e não mexe na contagem da live: 12 segundos depois volta ao número de verdade */
  testar(n, c, i) {
    const s = n._s, l = itens(n), falta = x => x._p.alvo - quanto(n, c, x), abertos = l.filter(x => falta(x) > 0); clearTimeout(s.volta); s.volta = setTimeout(() => { if (n._t.fim) return; n._extra = null; zerar(n, c); }, 12000);
    if (!abertos.length || s.aberto === 2) { n._extra = {}; for (const x of l) n._extra[x._p.nome] = -(c.estado.por_presente?.[x._p.nome]?.quantidade || 0); zerar(n, c); return setTimeout(() => n._t.fim || this.testar(n, c, i), 250); }
    n._extra ||= {}; const quais = i === 2 ? abertos : [i === 1 ? abertos[0] : abertos[Math.random() * abertos.length | 0]]; for (const x of quais) n._extra[x._p.nome] = (n._extra[x._p.nome] || 0) + (i ? falta(x) : Math.min(falta(x), Math.max(1, Math.round(x._p.alvo / 5)))); this.pintar(n, c);
  },
  criar(c) {
    const l = lista(c.o), n = h('div.missao', null, h('div.cab', null, h('div.tit.corta'), h('span.falta')), h('div.itens', null, h('i.via', null, h('i')), l.map((p, k) => { const i = h('div.item', null, h('div.anel', null, h('span.lugar')), h('b.q'), h('i.selo')); i._p = p; i._i = k; return i; })), c.o.completar && h('div.premio', null, h('canvas', { width: 440, height: 400 }), h('b.nome-premio.caixa', null, h('span.corta')))), T = n._t = new Tela(larg(c.o) + 2 * M, A + 2 * M, (g, dt) => quadro(n, c, g, dt));
    n.style.setProperty('--n', l.length); n._bau = c.o.completar ? n.querySelector('canvas') : null; n.classList.toggle('livre', !n._bau); T.el.className = 'efeitos'; T.borda = 80; n.append(T.el); n._s = { voos: [], t: 0 }; return n;
  },
  pintar(n, c) {
    const { o, estado } = c, s = n._s; txt(n, '.tit', o.titulo); if (n._bau) txt(n, '.nome-premio span', o.segredo && s.aberto !== 2 && !s.estouro ? '???' : o.premio); let mudou = n._cor !== o.cor; n._cor = o.cor;
    for (const i of itens(n)) {
      const img = estado.por_presente?.[i._p.nome]?.imagem || estado.catalogo?.find(x => x.nome === i._p.nome)?.imagem, l = i.querySelector('.lugar'), k = img || nomePresente(i._p.nome); i._img = img; if (l._k !== k) { l._k = k; l.replaceChildren(img ? imagem(img, 'img') : k); }
      const q = quanto(n, c, i); if (i._alvo == null || q < i._alvo) { i._ve = q; mostrar(i); } else if (q > i._alvo) mandar(n, c, i, q - i._alvo, i._alvo); i._alvo = q;
    }
    caminho(n); if (s.ja == null) { s.ja = 1; if (n._bau && itens(n).every(i => i._ve >= i._p.alvo)) { s.aberto = 2; n.classList.add('completa'); } mudou = true; }
    if (mudou && s.aberto !== 1) desenharBau(n, c, s.aberto === 2 ? { abre: 1, luz: .7, tranca: 0 } : {});
  },
  largar(n) { n._t.largar(); clearTimeout(n._s.volta); },
};
function zerar(n, c) { const s = n._s; s.voos = []; s.aberto = s.estouro = 0; s.ja = null; n.classList.remove('completa'); for (const i of itens(n)) { i._alvo = null; i.classList.remove('carimba'); } n._cor = ''; c.repintar(); }
