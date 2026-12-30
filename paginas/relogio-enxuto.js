/* Relógio enxuto: só o placar de quem somou, o tempo, a barra e a regra. A contagem nunca para de ser escrita,
   nem numa rajada de presentes: os algarismos rolam por cima do valor novo. */
import { h, txt, num, trocarFoto, imagem, encher } from './peca.js';
import { moedinha } from './joias.js';
export const MODELOS = [['tema', 'Do tema', null], ['filete', 'Filete', 'Onest'], ['branco', 'Branco', 'Russo One'], ['vidro', 'Placa', 'Fredoka'], ['led', 'Letreiro vermelho', 'Chakra Petch'], ['neon', 'Néon', 'Russo One'], ['ouro', 'Ouro', 'Bowlby One'], ['fogo', 'Brasa', 'Bebas Neue'], ['doce', 'Doce', 'Lilita One'], ['pixel', 'Fliperama', 'Press Start 2P']];
export const TAM = () => [640, 300];
const p2 = n => String(n).padStart(2, '0'), digitos = s => { s = Math.max(0, Math.ceil(s - .02)); return (s >= 360000 ? String(Math.floor(s / 3600)) : p2(Math.floor(s / 3600))) + p2(Math.floor(s / 60) % 60) + p2(s % 60); };
export const criar = o => h('div.maratona.f-enxuto.m-' + o.modelo, null, h('div.luz'), h('div.aviso', { hidden: true }, h('span.cara'), h('span.nome.corta'), h('span.mimo'), h('b.mais')), h('span.tit.corta'), h('div.placa' + (o.modelo === 'tema' ? '.caixa' : ''), null, h('div.dig')), h('div.barra', null, h('i')), h('div.regra', null, moedinha(), h('span')), h('div.dobro', { hidden: true }, h('b')), h('b.fim', { hidden: true }, 'Acabou!'), h('div.moedas'));
/* cada algarismo é uma janela; ao trocar, o velho sai por cima e o novo entra por baixo (ao contrário quando o tempo diminui) */
function escrever(n, s) {
  const t = digitos(s), d = n.querySelector('.dig'); n._visto = Math.max(0, Math.ceil(s - .02));
  if (d._t?.length !== t.length) { const casas = [...t].map(x => h('span.casa', null, h('b', null, x))); d.replaceChildren(); casas.forEach((e, i) => { if (i === t.length - 4 || i === t.length - 2) d.append(h('i', null, ':')); d.append(e); }); d._casas = casas; d._t = t; return; }
  const sobe = s >= (d._s ?? s); d._s = s;
  [...t].forEach((x, i) => { if (d._t[i] === x) return; const e = d._casas[i], velho = e.lastChild, novo = h('b', null, x), para = sobe ? -100 : 100; while (e.children.length > 1) e.firstChild.remove(); e.append(novo); const op = { duration: 190, easing: 'cubic-bezier(.3,.7,.3,1)' }; novo.animate([{ transform: `translateY(${-para}%)` }, { transform: 'none' }], op); velho.animate([{ transform: 'none' }, { transform: `translateY(${para}%)` }], { ...op, fill: 'forwards' }).onfinish = () => velho.remove(); });
  d._t = t;
}
function chuva(n, quantas) {
  const caixa = n.querySelector('.moedas');
  for (let i = 0; i < quantas && caixa.childElementCount < 14; i++) { const m = moedinha(), x = (Math.random() - .5) * 420; caixa.append(m); m.animate([{ transform: `translate(${x}px,150px) scale(.5)`, opacity: 0 }, { transform: `translate(${x * .7}px,${-70 - Math.random() * 50}px) scale(1)`, opacity: 1, offset: .55 }, { transform: `translate(${x * .15}px,0) scale(.45)`, opacity: 0 }], { duration: 650, delay: i * 45, easing: 'ease-in-out', fill: 'backwards' }).onfinish = () => m.remove(); }
}
export function chegou(n, c, u, resta, dizer) {
  const seg = u.segundos, av = n.querySelector('.aviso'), junta = !av.hidden && n._quem === u.nome; n._soma = junta ? n._soma + seg : seg; n._quem = u.nome;
  /* o que já está na tela corre até o tempo novo; outro presente no meio só muda o destino */
  n._corre = { de: n._visto ?? resta - seg, t: performance.now() }; clearInterval(n._tc);
  const passo = () => { const q = Math.min(1, (performance.now() - n._corre.t) / 700), alvo = c.resta(); escrever(n, n._corre.de + (alvo - n._corre.de) * (1 - (1 - q) ** 3)); if (q === 1) { clearInterval(n._tc); n._corre = null; } }; n._tc = setInterval(passo, 70);
  if (c.o.motivo !== false) { av.hidden = false; trocarFoto(av, '.cara', u); txt(av, '.nome', u.nome); txt(av, '.mais', (n._soma < 0 ? '−' : '+') + dizer(Math.abs(n._soma))); av.classList.toggle('tira', n._soma < 0); const im = av.querySelector('.mimo'); if (im._s !== u.imagem) { im._s = u.imagem; im.replaceChildren(...u.imagem ? [imagem(u.imagem)] : []); } if (!junta) av.animate([{ transform: 'translateY(20px) scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.16,1,.3,1)' }); clearTimeout(n._av); n._av = setTimeout(() => { av.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-10px)' }], 280).onfinish = () => { av.hidden = true; }; }, 2800); }
  if (seg > 0) { n.querySelector('.placa').animate([{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,1.5,.4,1)' }); chuva(n, Math.min(8, 2 + (Math.log10(1 + seg) * 2 | 0))); n.querySelector('.luz').animate([{ opacity: .9, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(1.25)' }], 550); }
}
export function segundo(n, c, m, s) {
  if (!n._corre) escrever(n, s);
  /* a barra esvazia a cada minuto */
  encher(n.querySelector('.barra i'), s > 0 ? ((Math.ceil(s) - 1) % 60 + 1) / 60 : 0, n.classList.contains('m-pixel') ? { bloco: [10, 16, 3] } : {});
  const r = n.querySelector('.regra'), v = m.por?.moeda; r.hidden = c.o.rodape === false || !v; if (v) txt(r, 'span', `1 moeda = ${num(v)} ${v === 1 ? 'segundo' : 'segundos'}`);
}
export function largar(n) { clearInterval(n._tc); clearTimeout(n._av); }
