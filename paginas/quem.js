/* Quem pode pedir música, usar um comando, disparar uma ação ou ser lido pela voz: primeiro a escolha entre todos e só alguns, e só então os grupos.
   modos: [[id, nome, dica]]. grupos: o objeto guardado. mudar(modo, grupos) grava. */
const GRUPOS = [['seguidores', 'Seguidores', 'Quem segue a sua conta'], ['apoiadores', 'Quem mandou presente', 'Nesta live'], ['clube', 'Membros do clube', 'Do seu clube de fãs'], ['assinantes', 'Super fãs e assinantes', 'Quem paga por mês'], ['moderadores', 'Moderadores', 'Quem ajuda a cuidar do chat']];
/* uma opção antiga valia por mais de um grupo: aqui ela aparece como o que de fato libera */
const ANTIGOS = { seguidores: ['seguidores', 'assinantes', 'moderadores'], apoiadores: ['apoiadores', 'moderadores'], assinantes: ['assinantes', 'moderadores'], moderadores: ['moderadores'] };
export const TODOS_OU_ALGUNS = [['todos', 'Todo mundo', 'Qualquer pessoa do chat'], ['escolhidos', 'Só alguns', 'Você marca quais']];
let vez = 0;
export function quemPode({ h }, { nome, modos, modo, grupos, mudar }) {
  const velho = ANTIGOS[modo], g = { pessoas: [], nivel: 1, moderadores: true, ...grupos }; g.pessoas = [...(g.pessoas || [])]; g.nivel ||= 1;
  if (velho) { for (const [id] of GRUPOS) g[id] = velho.includes(id); g.pessoas = []; modo = 'escolhidos'; } if (!modos.some(m => m[0] === modo)) modo = modos[0][0];
  const id = 'qp' + ++vez, salvar = () => { pinta(); mudar(modo, g); };
  const nivel = h('input', { type: 'number', min: 1, max: 50, value: g.nivel, 'aria-label': 'Nível mínimo de membro', onchange: () => { g.nivel = Math.max(1, Math.min(50, +nivel.value || 1)); nivel.value = g.nivel; salvar(); } }), doNivel = h('label.qp-nivel', null, 'a partir do nível', nivel);
  const linhas = GRUPOS.map(([k, n, d]) => { const c = h('input', { type: 'checkbox', checked: !!g[k], onchange: () => { g[k] = c.checked; salvar(); } }); return h('div.qp-g', null, h('label', null, c, h('span', null, h('b', null, n), h('small', null, d))), k === 'clube' && doNivel); });
  const campo = h('input', { type: 'text', maxLength: 40, placeholder: '@ da pessoa', 'aria-label': 'Pessoa que sempre pode', autocomplete: 'off', spellcheck: false }), fichas = h('div.qp-fichas');
  const gente = () => { fichas.hidden = !g.pessoas.length; fichas.replaceChildren(...g.pessoas.map((p, i) => h('button', { type: 'button', title: 'Tirar @' + p, 'aria-label': 'Tirar @' + p, onclick() { g.pessoas.splice(i, 1); gente(); salvar(); } }, '@' + p, h('i', { 'aria-hidden': 'true' }, '×')))); }; gente();
  const poe = h('form.qp-poe', { onsubmit: e => { e.preventDefault(); const x = campo.value.trim().replace(/^@+/, ''); campo.value = ''; if (x && !g.pessoas.some(p => p.toLowerCase() === x.toLowerCase())) { g.pessoas.push(x); gente(); salvar(); } campo.focus(); } }, campo, h('button.bt', { type: 'submit' }, 'Adicionar'));
  const vazio = h('p.falha', null, 'Ninguém marcado ainda. Marque um grupo ou adicione uma pessoa.');
  const alguns = h('div.qp-alguns', null, h('p.dica', null, 'Marque quantos quiser. Basta a pessoa ser de um deles.'), h('div.qp-gs', null, linhas), h('div.qp-gente', null, h('b', null, 'Pessoas que sempre podem'), fichas, poe), vazio);
  const pinta = () => { alguns.hidden = modo !== 'escolhidos'; doNivel.hidden = !g.clube; vazio.hidden = GRUPOS.some(([k]) => g[k]) || g.pessoas.length > 0; }; pinta();
  return h('div.qp', null, h('div.qp-modos', { role: 'radiogroup', 'aria-label': nome }, modos.map(([m, n, d]) => h('label', null, h('input', { type: 'radio', name: id, checked: m === modo, onchange: () => { modo = m; salvar(); } }), h('span', null, h('b', null, n), h('small', null, d))))), alguns);
}
