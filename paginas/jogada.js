/* O que as dinâmicas têm em comum: a tela de brilhos em volta da peça, o presente que voa até o lugar e a hora de cada coisa. */
import { h, imagem, num } from './peca.js';
import { Tela } from './emocao.js';
import * as Som from './som-cena.js';
export const M = 130; // folga em volta, para a festa não ser cortada
export function brilhos(n, w, a) { if (n._t?.w === w + 2 * M && n._t.a === a + 2 * M) return n._t; n._t?.largar(); n._t?.el.remove(); const t = n._t = new Tela(w + 2 * M, a + 2 * M); t.borda = 90; t.el.className = 'fogo'; t.el.style.cssText = `position:absolute;left:${-M}px;top:${-M}px;pointer-events:none;z-index:6`; n.append(t.el); return t; }
/* o meio de um elemento, na régua da peça (sem a escala da prévia) */
export const meio = (n, e) => { let x = e.offsetWidth / 2, y = e.offsetHeight / 2; for (let q = e; q && q !== n; q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; } return [x, y]; };
export function voar(n, src, de, para, chegou, { tam = 96, dura = 620, alto = 120 } = {}) {
  if (!src) return setTimeout(chegou, dura * .8); const i = imagem(src, 'voa'); i.style.cssText = `position:absolute;left:${-tam / 2}px;top:${-tam / 2}px;width:${tam}px;height:${tam}px;object-fit:contain;z-index:7;pointer-events:none`; n.append(i); const mx = (de[0] + para[0]) / 2, my = Math.min(de[1], para[1]) - alto;
  i.animate([[...de, .3, -40, 0], [(de[0] + mx) / 2, (de[1] + my) / 2 - alto * .3, 1.15, -12, .3], [mx, my, 1.2, 8, .55], [...para, .55, 30, 1]].map(([x, y, s, g, offset]) => ({ transform: `translate(${x}px,${y}px) scale(${s}) rotate(${g}deg)`, offset, opacity: offset ? 1 : 0 })), { duration: dura, easing: 'cubic-bezier(.45,.1,.75,.7)', fill: 'both' }); return setTimeout(() => { i.remove(); if (!n._t?.fim) chegou?.(); }, dura);
}
export const pulo = (e, f = 1.25, d = 300) => e?.animate([{ transform: `scale(${f})` }, { transform: 'none' }], { duration: d, easing: 'cubic-bezier(.2,1.6,.4,1)' });
/* uma escrita que sobe e some: +120, x2 */
export const subir = (n, texto, [x, y], cls = '') => { const e = h('b.sobe' + cls, null, texto); e.style.cssText = `position:absolute;left:${x}px;top:${y}px;z-index:8;pointer-events:none;white-space:nowrap;translate:-50% -50%`; n.append(e); e.animate([{ transform: 'translateY(20px) scale(.4)', opacity: 0 }, { transform: 'translateY(-14px) scale(1.2)', opacity: 1, offset: .22 }, { transform: 'translateY(-24px)', opacity: 1, offset: .7 }, { transform: 'translateY(-70px)', opacity: 0 }], 1300).onfinish = () => e.remove(); };
export const soar = (c, f, k = 150) => { if (!c.toca || c.o.som === false) return; Som.saida.volume = c.toca / k; f(Som); };
/* festa de quem venceu: raios girando atrás, papéis e luz */
export function festejar(n, x, y, cores, forca = 1) { const t = n._t; if (!t || t.fim) return; t.papeis(x, y, 60 + 70 * forca, cores, 900 + 350 * forca, 1.5); t.anel(x, y, 260 + 190 * forca, cores[0], 24, .9); t.anel(x, y, 200 + 120 * forca, '#ffffff', 9, .7, .1); t.clarao = .5 + .3 * forca; t.cx = x; t.cy = y; t.corClarao = cores[0]; t.treme = 6 + 8 * forca; t.rodar(); }
/* relógios que correm no último trecho: devolve true quando mudou o segundo */
export const novoSegundo = (n, s) => { const k = Math.ceil(s); if (n._s === k) return false; n._s = k; return true; };
/* quanto falta na batalha, em segundos. Pausada, o tempo fica parado; na rodada sem tempo não acaba nunca; fora dela é null */
export const restaBatalha = b => { const t = b.pausada || Date.now(); return b.ativa ? b.sem_tempo ? Infinity : Math.max(0, (b.fim - t) / 1000) : b.proxima ? Math.max(0, (b.proxima - t) / 1000) : null; };
/* o que vai embaixo do relógio. Na batalha sem parar a rodada sempre tem número */
export const rodadaBatalha = b => b.pausada ? 'Pausada' : b.desempatando ? 'Desempate' : b.rodadas > 1 || b.sem_parar ? 'Rodada ' + b.rodada : '';
const TACA = '<svg viewBox="0 0 24 24"><path d="M7 3h10v2h4v3a5 5 0 0 1-4.6 5A6 6 0 0 1 13 16v2h3.5v3h-9v-3H11v-2a6 6 0 0 1-3.4-3A5 5 0 0 1 3 8V5h4Zm0 4H5v1a3 3 0 0 0 2 2.8Zm10 0v3.8A3 3 0 0 0 19 8V7Z" fill="currentColor"/></svg>';
/* quantas vitórias a pessoa já tem na batalha sem parar */
export const vitorias = q => { const e = h('span.vit'); e.innerHTML = TACA; e.append(num(q)); return e; };
