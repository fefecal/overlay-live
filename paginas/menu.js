/* O menu do botão direito e o botão "…": as ações do item ficam no próprio item.
   itens: [nome, ícone, o que faz, { perigo, sim, parado }]; null separa. sim: marca de ligado. Delete no teclado aciona o item de perigo. */
import { h } from './peca.js';
import I from './icones.js';
const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[n] || ''; return s; };
let aberto; export const fecharMenu = () => { if (!aberto) return; const { el, volta, solta } = aberto; aberto = null; solta(); el.remove(); if (volta?.isConnected && (document.activeElement === document.body || !document.activeElement)) volta.focus({ preventScroll: true }); };
const limpa = l => l.filter((x, i, t) => x !== false && x !== undefined && x !== '').filter((x, i, t) => x !== null || (i && i < t.length - 1 && t[i - 1] !== null));
export function abrirMenu(x, y, itens, titulo = '') {
  fecharMenu(); const l = limpa(itens); if (!l.length) return; const volta = document.activeElement, faz = f => { fecharMenu(); f(); };
  const el = h('div.menu-c', { role: 'menu', 'aria-label': titulo || 'Ações' }, titulo && h('small.corta', null, titulo), l.map(i => i === null ? h('hr') : h('button' + (i[3]?.perigo ? '.perigo' : ''), { type: 'button', role: i[3]?.sim === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': i[3]?.sim, tabIndex: -1, disabled: !!i[3]?.parado, onclick: () => faz(i[2]) }, ic(i[1]), h('span', null, i[0]), i[3]?.sim ? ic('certo') : i[3]?.perigo && !i[3].semtecla ? h('kbd', null, 'Del') : '')));
  el.querySelectorAll('[aria-checked=undefined]').forEach(b => b.removeAttribute('aria-checked')); (document.querySelector('dialog[open]:last-of-type') || document.body).append(el);
  const b = el.getBoundingClientRect(); el.style.left = Math.max(6, Math.min(x, innerWidth - b.width - 6)) + 'px'; el.style.top = Math.max(6, y + b.height > innerHeight - 6 ? Math.max(6, Math.min(y - b.height, innerHeight - b.height - 6)) : y) + 'px';
  const bts = [...el.querySelectorAll('button:not(:disabled)')], vai = n => bts[(n + bts.length) % bts.length]?.focus();
  const fora = e => { if (!el.contains(e.target)) fecharMenu(); }, tecla = e => { const i = bts.indexOf(document.activeElement); if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); fecharMenu(); volta?.focus?.({ preventScroll: true }); } else if (e.key === 'ArrowDown') { e.preventDefault(); vai(i + 1); } else if (e.key === 'ArrowUp') { e.preventDefault(); vai(i < 0 ? -1 : i - 1); } else if (e.key === 'Home') vai(0); else if (e.key === 'End') vai(-1); else if (e.key === 'Delete') { const p = l.find(z => z?.[3]?.perigo && !z[3].parado && !z[3].semtecla); if (p) { e.preventDefault(); e.stopPropagation(); faz(p[2]); } } };
  addEventListener('pointerdown', fora, true); addEventListener('keydown', tecla, true); addEventListener('blur', fecharMenu); addEventListener('resize', fecharMenu); addEventListener('wheel', fora, true); addEventListener('hashchange', fecharMenu);
  aberto = { el, volta, solta() { removeEventListener('pointerdown', fora, true); removeEventListener('keydown', tecla, true); removeEventListener('blur', fecharMenu); removeEventListener('resize', fecharMenu); removeEventListener('wheel', fora, true); removeEventListener('hashchange', fecharMenu); } }; bts[0]?.focus({ preventScroll: true });
}
const escreve = e => e.closest?.('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),textarea,[contenteditable=true]');
/* fora dos campos de texto, o menu do navegador (voltar, recarregar, imprimir…) não serve para nada aqui */
addEventListener('contextmenu', e => { if (!escreve(e.composedPath?.()[0] || e.target)) e.preventDefault(); });
/* itens: função que devolve a lista na hora, já com o estado de agora */
export function comMenu(el, itens, titulo) {
  const nome = () => typeof titulo === 'function' ? titulo() : titulo;
  el.addEventListener('contextmenu', e => { if (escreve(e.target)) return; e.preventDefault(); e.stopPropagation(); let { clientX: x, clientY: y } = e; if (!x && !y) { const b = e.target.getBoundingClientRect(); x = b.left + 12; y = b.bottom; } abrirMenu(x, y, itens(), nome()); });
  el.addEventListener('keydown', e => { if (e.key !== 'Delete' || escreve(e.target)) return; const p = limpa(itens()).find(z => z?.[3]?.perigo && !z[3].parado && !z[3].semtecla); if (p) { e.preventDefault(); e.stopPropagation(); p[2](); } }); return el;
}
export const maisDe = (itens, titulo = '') => { const b = h('button.so.tres', { type: 'button', title: 'Mais ações', 'aria-label': 'Mais ações' + (titulo ? ' de ' + titulo : ''), 'aria-haspopup': 'menu', onclick(e) { e.stopPropagation(); if (aberto?.dono === b) return fecharMenu(); const r = b.getBoundingClientRect(); abrirMenu(r.right - 210, r.bottom + 4, itens(), titulo); } }, ic('tres')); return b; };
/* as mesmas ações como botões, para o alto de quem está aberto */
export const botoesDe = itens => h('div.ac-bts', { role: 'group', 'aria-label': 'Ações' }, limpa(itens).filter(i => i && !i[3]?.sofora).map(i => h('button.so' + (i[3]?.perigo ? '.perigo' : ''), { type: 'button', title: i[0], 'aria-label': i[0], disabled: !!i[3]?.parado, onclick: () => i[2]() }, ic(i[1]))));
