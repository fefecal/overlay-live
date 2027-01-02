/* Testar: um cartão que fica por cima da página, com o que o link único mostra e os botões de mandar. Ninguém aqui é de verdade e nada conta na live. */
import { Exemplo } from './fonte.js';
import { pixDeTeste } from './livepix.js';
import { h, num, botao, escolhePresente, ic, linha, numero, paginas, soIcone, txt, volumeGeral } from './kit.js';

const TIPOS = [['presente', 'Presente', 'presentes'], ['seguir', 'Seguidor', 'seguir'], ['compartilhar', 'Compartilhou', 'compartilhar'], ['assinar', 'Assinou', 'estrela'], ['curtidas', 'Curtidas', 'coracao'], ['pix', 'Pix', 'pix'], ['comentario', 'Comentário', 'comentario'], ['roleta', 'Roleta', 'roleta']];
const lembra = { tipo: 'presente', presente: 'Lion', quem: '-1', quantos: 1, texto: '' };
export function simulador(palcoVivo) {
  const campos = h('div.x-lista.sm-c'), fila = h('small.sm-f', { role: 'status' }), pessoa = () => Exemplo.PESSOAS[lembra.quem < 0 ? Math.random() * 10 | 0 : lembra.quem];
  const tipos = h('div.sm-t', { role: 'group', 'aria-label': 'O que acontece' }, TIPOS.map(([t, n, i]) => h('button', { type: 'button', 'data-t': t, onclick() { lembra.tipo = t; por(); } }, ic(i), h('span', null, n))));
  const quem = h('select.sel', { 'aria-label': 'Quem manda', onchange: () => { lembra.quem = quem.value; } }, [['-1', 'Alguém ao acaso'], ...Exemplo.PESSOAS.map((p, i) => [String(i), p.nome])].map(([v, n]) => h('option', { value: v, selected: v === lembra.quem }, n)));
  const por = () => {
    const t = lembra.tipo, PG = paginas(); tipos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
    campos.replaceChildren(...[t === 'presente' && linha(null, 'Presente', escolhePresente(lembra.presente, n => { lembra.presente = n; })), t !== 'roleta' && linha(null, 'Quem', quem),
      ['presente', 'curtidas', 'pix'].includes(t) && linha(null, t === 'pix' ? 'Reais' : 'Quantos', numero(t === 'pix' ? 'Valor do Pix' : 'Quantidade', lembra.quantos, 1, v => { lembra.quantos = v; }, 1, 100000)),
      t === 'presente' && linha(null, 'Combo', h('span.in-f', null, [100, 1000, 10000, 100000].map(PG.numeroDe).map(n => h('button', { type: 'button', 'data-dica': `Mandar um combo de ${num(n)} rosas`, onclick() { Exemplo.disparar('presente', { pessoa: pessoa(), presente: 'Rose', quantidade: n }); } }, '×' + num(n))))),
      t === 'comentario' && h('div.x-l.cheia', null, txt('Comentário', lembra.texto, v => { lembra.texto = v; }, 'O que a pessoa escreve'))].filter(Boolean));
    campos.hidden = !campos.childElementCount;
  };
  const mandar = () => {
    const p = pessoa(), n = Math.max(1, +lembra.quantos || 1), t = lembra.tipo; if (t === 'roleta') return Exemplo.girar(); if (t === 'pix') return pixDeTeste(n, { pessoa: { nome: p.nome, usuario: p.usuario } });
    if (t !== 'presente') return Exemplo.disparar(t, { pessoa: p, ...(t === 'curtidas' && { quantidade: n }), ...(t === 'comentario' && lembra.texto && { texto: lembra.texto }) }); if (n < 2) return Exemplo.disparar('presente', { pessoa: p, presente: lembra.presente });
    let q = 0; const id = 's' + Date.now(), anda = Math.max(1, Math.round(n / 26)), r = setInterval(() => { q = Math.min(n, q + anda); Exemplo.disparar('presente', { id, pessoa: p, presente: lembra.presente, quantidade: q }); if (q >= n) clearInterval(r); }, 190);
  };
  Exemplo.ouvir(m => { if (m.t === 'fila') fila.textContent = m.v ? `${m.v} na fila` : ''; }); paginas().pronto.then(por);
  return h('div.sim', null, palcoVivo.el, tipos, campos, h('div.sm-m', null, botao('Mandar', 'tocar', mandar, '.forte'), soIcone('Pular o da vez', 'pular', Exemplo.pular), fila), h('div.x-lista', null, volumeGeral()));
}
