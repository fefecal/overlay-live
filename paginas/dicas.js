/* O nome de cada ícone: aparece ao passar o mouse ou chegar pelo teclado, e desliza de um botão para o vizinho. */
import { h } from './peca.js';
const el = h('div.x-dica', { role: 'tooltip' }); let dono, espera, sumiu = 0; if (el.showPopover) el.popover = 'manual';
const esconde = () => { clearTimeout(espera); if (!dono) return; dono = null; sumiu = performance.now(); el.classList.remove('ve'); };
function mostra(b, ja) {
  const t = b.dataset.dica; if (!t || t === 'null') return esconde(); clearTimeout(espera);
  const f = () => {
    if (!b.isConnected) return; const seguida = dono || performance.now() - sumiu < 260; dono = b; el.textContent = b.dataset.dica; el.classList.toggle('larga', !!b.dataset.larga); el.isConnected || document.body.append(el); try { el.matches(':popover-open') || el.showPopover?.(); } catch { /* sem camada de cima, fica no corpo */ }
    const r = b.getBoundingClientRect(), w = el.offsetWidth, a = el.offsetHeight, dir = b.dataset.lado === 'dir'; let x = dir ? r.right + 10 : r.left + r.width / 2 - w / 2, y = dir ? r.top + r.height / 2 - a / 2 : r.top - a - 7; if (!dir && y < 6) y = r.bottom + 7; x = Math.max(6, Math.min(x, innerWidth - w - 6));
    el.classList.toggle('segue', !!seguida && el.classList.contains('ve')); el.style.translate = `${Math.round(x)}px ${Math.round(y)}px`; requestAnimationFrame(() => { if (dono === b) el.classList.add('ve'); });
  }; ja || dono || performance.now() - sumiu < 260 ? f() : espera = setTimeout(f, 280);
}
const de = e => e.target.closest?.('[data-dica]');
addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const b = de(e); b ? b !== dono && mostra(b) : dono ? esconde() : clearTimeout(espera); });
addEventListener('pointerdown', e => { const b = de(e); if (b?.classList.contains('x-info')) return; esconde(); });
/* no toque, segurar o dedo mostra o nome sem apertar o botão */
let seguro, mostrou = 0; addEventListener('pointerdown', e => { clearTimeout(seguro); mostrou = 0; const b = e.pointerType === 'touch' && de(e); if (b) seguro = setTimeout(() => { mostrou = 1; mostra(b, true); }, 420); }); for (const t of ['pointerup', 'pointercancel', 'scroll']) addEventListener(t, () => { clearTimeout(seguro); if (mostrou) setTimeout(esconde, 1400); }, true); addEventListener('contextmenu', e => { if (mostrou) e.preventDefault(); }, true); addEventListener('click', e => { if (mostrou) { mostrou = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
/* o botão que some no próprio clique leva a dica junto */
addEventListener('click', () => setTimeout(() => dono && !dono.isConnected && esconde(), 60));
addEventListener('click', e => { const b = de(e); if (b?.classList.contains('x-info')) return mostra(b, true); if (b && dono === b) mostra(b, true); });
addEventListener('focusin', e => { const b = de(e); if (b?.matches(':focus-visible')) mostra(b, true); else if (dono && !dono.matches?.(':hover')) esconde(); }); addEventListener('focusout', esconde); addEventListener('scroll', esconde, true); addEventListener('hashchange', esconde); addEventListener('keydown', e => e.key === 'Escape' && esconde());
