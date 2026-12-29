/* Animação e efeitos guardados em cada presente. Valem onde o presente aparece como figura nos overlays.
   Mexe só em translate, rotate, scale e filter, que não brigam com os movimentos de cada overlay. */
/* '' deixa o balanço que o overlay já tem; 'parado' para a figura de vez */
export const ANIMACOES = [['', 'Padrão'], ['parado', 'Parado'], ['pulso', 'Pulso'], ['flutua', 'Flutuar'], ['balanca', 'Balanço'], ['batida', 'Batida'], ['levita', 'Levitar'], ['pulo', 'Pulo'], ['giro', 'Giro'], ['festa', 'Festa']];
export const EFEITOS = [['brilho', 'Brilho'], ['aura', 'Aura'], ['contorno', 'Contorno'], ['sombra', 'Sombra'], ['raios', 'Raios'], ['faiscas', 'Faíscas'], ['onda', 'Onda']];
export const tem = x => !!(x && (x.a || x.fx?.length));
const CSS = `
@keyframes ma-pulso{50%{scale:1.14}}@keyframes ma-flutua{50%{translate:0 -9%}}@keyframes ma-balanca{25%{rotate:-11deg}75%{rotate:11deg}}@keyframes ma-batida{0%,40%,100%{scale:1}10%{scale:1.2}20%{scale:1.02}30%{scale:1.14}}
@keyframes ma-levita{50%{translate:0 -13%;scale:1.05;rotate:3deg}}@keyframes ma-pulo{0%,100%{translate:0 0;scale:1.08 .92}35%{translate:0 -20%;scale:.95 1.06}65%{translate:0 0;scale:1.1 .9}80%{translate:0 -5%;scale:1}}@keyframes ma-giro{to{rotate:y 360deg}}@keyframes ma-festa{15%{scale:1.2;rotate:-9deg}30%{rotate:9deg}45%{scale:1;rotate:0deg}70%{translate:0 -12%}}
.mimo-quieto{animation:none!important}
.mimo-fx{position:absolute;pointer-events:none;border-radius:50%;--c:#ffb23e}
.mimo-fx i{position:absolute;inset:0;border-radius:50%}
.mimo-fx .raios{inset:-32%;background:repeating-conic-gradient(var(--c) 0 6deg,#0000 6deg 24deg);-webkit-mask:radial-gradient(closest-side,#000 30%,#0000);mask:radial-gradient(closest-side,#000 30%,#0000);opacity:.75;animation:ma-roda 14s linear infinite}
.mimo-fx .onda{border:3px solid var(--c);animation:ma-onda 1.8s ease-out infinite}
.mimo-fx .faiscas{inset:-12%}.mimo-fx .faiscas b{position:absolute;width:14%;aspect-ratio:1;background:var(--c);clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);opacity:0;animation:ma-pisca 1.9s ease-in-out infinite}
@keyframes ma-roda{to{rotate:360deg}}@keyframes ma-onda{from{scale:.55;opacity:.95}to{scale:1.35;opacity:0}}@keyframes ma-pisca{0%,100%{opacity:0;scale:.3}45%{opacity:1;scale:1.1;rotate:45deg}}`;
let folha;
const filtro = x => { const c = x.c || '#ffb23e', f = []; if (x.fx.includes('contorno')) f.push(...['2px 0', '-2px 0', '0 2px', '0 -2px'].map(d => `drop-shadow(${d} 0 ${c})`)); if (x.fx.includes('brilho')) f.push(`drop-shadow(0 0 4px ${c})`, 'brightness(1.12)'); if (x.fx.includes('aura')) f.push(`drop-shadow(0 0 16px ${c})`); if (x.fx.includes('sombra')) f.push('drop-shadow(0 12px 9px #000b)'); return f.join(' '); };
/* veste (ou despe) uma imagem */
export function vestirMimo(img, x) {
  const k = tem(x) ? JSON.stringify(x) : ''; if ((img._mimo || '') === k) { aquietar(img, x); posicionar(img); return; } img._mimo = k; img._fx?.remove(); img._fx = null; aquietar(img, x);
  if (!k) { img.style.animation = ''; img.style.removeProperty('filter'); return; }
  const v = x.v || 1, dura = { pulso: 1.3, flutua: 2.6, balanca: 1.6, batida: 1.4, levita: 3.2, pulo: 1.3, giro: 2.4, festa: 1.8 }[x.a] / v;
  img.style.animation = x.a === 'parado' ? 'none' : x.a ? `ma-${x.a} ${dura.toFixed(2)}s ease-in-out infinite` : ''; const f = filtro(x); f ? img.style.setProperty('filter', f, 'important') : img.style.removeProperty('filter');
  const extras = x.fx.filter(e => ['raios', 'faiscas', 'onda'].includes(e)); if (!extras.length) return;
  const caixa = document.createElement('span'); caixa.className = 'mimo-fx'; if (x.c) caixa.style.setProperty('--c', x.c);
  for (const e of extras) { const i = document.createElement('i'); i.className = e; if (e === 'faiscas') [[8, 12], [78, 6], [88, 64], [4, 70], [44, -4], [52, 92]].forEach(([l, t], n) => { const b = document.createElement('b'); b.style.cssText = `left:${l}%;top:${t}%;animation-delay:${-n * .33}s`; i.append(b); }); caixa.append(i); }
  img._fx = caixa; if (getComputedStyle(img).position === 'static') img.style.position = 'relative'; img.before(caixa); posicionar(img);
}
/* quem escolhe um movimento (ou nenhum) troca o balanço da caixa em volta da figura, em vez de somar com ele */
function aquietar(img, x) { img._quer = !!x?.a; const c = img.closest('.boia'); c?.classList.toggle('mimo-quieto', [...c.querySelectorAll('img')].some(i => i._quer)); }
function posicionar(img) { const c = img._fx; if (!c) return; if (!img.offsetWidth) return void requestAnimationFrame(() => img.isConnected && img.offsetWidth && posicionar(img)); Object.assign(c.style, { left: img.offsetLeft + 'px', top: img.offsetTop + 'px', width: img.offsetWidth + 'px', height: img.offsetHeight + 'px' }); if (img.nextSibling !== c && c.nextSibling !== img) img.before(c); }
/* acompanha um overlay: toda imagem de presente que entrar nele é vestida. mapa() devolve { endereço da imagem: ajuste } */
export function vigiar(raiz, mapa) {
  let ligado = false, espera = 0;
  const passar = () => { espera = 0; const m = mapa() || {}; if (!ligado && !Object.values(m).some(tem)) return; if (!ligado) { ligado = true; if (!folha) { folha = new CSSStyleSheet(); folha.replaceSync(CSS); folha.mimos = true; } raiz.adoptedStyleSheets = [...raiz.adoptedStyleSheets, folha]; } for (const img of raiz.querySelectorAll('img')) vestirMimo(img, m[img.getAttribute('src')]); for (const c of raiz.querySelectorAll('.mimo-fx')) if (![...c.parentNode.children].some(e => e._fx === c)) c.remove(); };
  const obs = new MutationObserver(() => { espera ||= requestAnimationFrame(passar); }); obs.observe(raiz, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  return { passar, folha: () => ligado && folha, largar() { obs.disconnect(); cancelAnimationFrame(espera); } };
}
