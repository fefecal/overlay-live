/* Grupos que podem usar a voz do chat ou pedir música. Basta a pessoa ser de um deles. */
export function escolhaDeGrupos({ h, chave }, g, salvar) {
  g.pessoas ||= []; g.nivel ||= 1; g.moderadores ??= true;
  const liga = (id, nome, dica, extra) => h('div.campo', null, h('span', null, nome, dica && h('small', null, dica)), extra, chave(!!g[id], x => { g[id] = x; salvar(); }, nome));
  const nivel = h('input.gr-nivel', { type: 'number', min: 1, max: 50, value: g.nivel, 'aria-label': 'Nível mínimo de membro', onchange: () => { g.nivel = Math.max(1, Math.min(50, +nivel.value || 1)); nivel.value = g.nivel; salvar(); } });
  const fichas = h('div.fichas'), pintar = () => { const campo = h('input.de.largo', { type: 'text', maxLength: 40, placeholder: '@ de quem sempre pode', 'aria-label': 'Pessoa que sempre pode' });
    fichas.replaceChildren(...g.pessoas.map((p, i) => h('button', { type: 'button', title: 'Tirar', onclick() { g.pessoas.splice(i, 1); salvar(); pintar(); } }, '@' + p, ' ×')), h('form', { onsubmit: e => { e.preventDefault(); const x = campo.value.trim().replace(/^@+/, ''); if (x && !g.pessoas.includes(x)) { g.pessoas.push(x); salvar(); pintar(); fichas.querySelector('input').focus(); } } }, campo, h('button.bt', { type: 'submit' }, 'Pôr'))); }; pintar();
  return h('div.gr', null, liga('clube', 'Membros do clube', 'Do nível escolhido para cima.', h('label.gr-de', null, 'nível ', nivel)), liga('assinantes', 'Super fãs e assinantes'), liga('moderadores', 'Moderadores'), liga('seguidores', 'Seguidores'), liga('apoiadores', 'Quem mandou presente', 'Nesta live.'), h('div.campo.larga', null, h('span', null, 'Pessoas especiais'), fichas));
}
