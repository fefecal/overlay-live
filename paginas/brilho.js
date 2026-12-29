/* Brilho, separado das animações: a luz que passa pelas letras e fotos, e a luz em volta (halo, reflexos do tema e faíscas).
   Funciona com o overlay parado. O CSS está em overlays/comum.css. */
const g = 'Brilho';
export const opcoesBrilho = mod => {
  const topo = mod.grupo === 'Rankings';
  return [
    { id: 'passa', nome: 'Luz que passa nas letras', tipo: 'escolha', itens: topo ? [['', 'Desligada'], ['top3', 'Só no top 3'], ['tudo', 'Em tudo']] : [['', 'Desligada'], ['tudo', 'Ligada']], padrao: '', refaz: true, g },
    { id: 'passa_t', nome: 'A luz passa a cada', tipo: 'faixa', min: 2, max: 12, padrao: 4, unidade: ' s', g, se: o => !!o.passa },
    { id: 'halos', nome: 'Luz em volta, reflexos e faíscas', tipo: 'liga', padrao: true, refaz: true, g },
  ];
};
/* cada letra ganha uma cópia branca (data-t), que a máscara revela quando a luz passa */
const LETRAS = '.tit,.nome,.nome-m,.val,.val-m,.liso,.grande';
const marcar = no => {
  const onde = no.classList.contains('luz-top3') ? [...no.querySelectorAll('li.p1,li.p2,li.p3')] : [no];
  for (const raiz of onde) for (const casa of [...raiz.matches(LETRAS) ? [raiz] : [], ...raiz.querySelectorAll(LETRAS)]) for (const e of casa.children.length ? casa.querySelectorAll('*') : [casa]) {
    if (e.children.length || e.tagName === 'CANVAS' || e.closest('svg')) continue; const t = e.textContent; if (!t.trim()) { delete e.dataset.t; continue; }
    if (e.dataset.t !== t) e.dataset.t = t; if (!e._pos && e.isConnected) { e._pos = 1; if (getComputedStyle(e).position === 'static') e.style.position = 'relative'; }
  }
  /* quem saiu do top 3 perde a cópia */
  if (no.classList.contains('luz-top3')) no.querySelectorAll('li:not(.p1,.p2,.p3) [data-t]').forEach(e => delete e.dataset.t);
};
export function brilhar(no, o) {
  no.classList.toggle('luzp', !!o.passa); no.classList.toggle('luz-top3', o.passa === 'top3'); no.classList.toggle('sem-halo', o.halos === false);
  no.querySelectorAll('canvas.chama-1').forEach(c => c.halo?.(o.halos !== false));
  if (!o.passa) return; no.style.setProperty('--passa', (o.passa_t || 4) + 's');
  if (!no._luz) { no._luz = new MutationObserver(() => marcar(no)); no._luz.observe(no, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] }); }
  marcar(no); requestAnimationFrame(() => marcar(no));
}
