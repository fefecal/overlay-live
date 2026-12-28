import { h } from './peca.js';
/* Lista comprida dentro de uma caixa com rolagem própria: põe um punhado e o resto entra conforme a pessoa desce.
   por(itens, fazer, manter): fazer(item, anterior) devolve um elemento ou vários; manter guarda a rolagem; ate obriga a pôr pelo menos tantos. */
export function rolo(caixa, passo = 90) {
  let itens = [], n = 0, fazer;
  const mais = q => { const novos = itens.slice(n, n + q).flatMap((x, i) => fazer(x, itens[n + i - 1])); n = Math.min(itens.length, n + q); caixa.append(...novos); };
  const encher = () => { while (n < itens.length && caixa.clientHeight && caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 400) mais(passo); };
  caixa.addEventListener('scroll', encher, { passive: true }); new ResizeObserver(encher).observe(caixa);
  return { por(l, f, manter, ate = 0) { const y = caixa.scrollTop, q = Math.max(passo, manter ? n : 0, ate); itens = l; fazer = f; n = 0; caixa.replaceChildren(); mais(q); caixa.scrollTop = manter ? y : 0; encher(); } };
}
/* As mesas de som do Voicemod, na ordem de lá, com a conta de cada uma. Sem nome vira "Outros sons". */
export const nomeMesa = x => x.grupo || 'Outros sons';
export function contarMesas(sons) { const c = new Map(); for (const s of sons) { const g = nomeMesa(s); c.set(g, (c.get(g) || 0) + 1); } return [...c]; }
/* A coluna de mesas: itens [id, nome, conta] */
export function colunaMesas(caixa, itens, atual, escolher) {
  const y = caixa.scrollTop, x = caixa.scrollLeft, foco = caixa.contains(document.activeElement) && document.activeElement.dataset.m;
  caixa.replaceChildren(...itens.map(([id, nome, conta]) => h('button', { type: 'button', 'data-m': id, title: nome, 'aria-pressed': id === atual, onclick: () => escolher(id) }, h('span', null, nome), h('small', null, conta))));
  caixa.scrollTop = y; caixa.scrollLeft = x; if (foco !== false && foco !== undefined) caixa.querySelector(`[data-m="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
}
