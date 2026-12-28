/* Só do painel: monta uma peça já no meio da animação, sem ninguém ver o caminho até lá.
   adiantar(raizes, ms, fazer): roda fazer() e os próximos ms num relógio de mentira, de uma vez. Os temporizadores e quadros pedidos nesse tempo
   são atendidos na hora; os que passariam do fim são esquecidos, então a peça fica parada e quem quiser que ela ande monta outra.
   Tudo acontece sem devolver a vez ao navegador, e por isso o resto da página não percebe a troca. */
const W = window, limpaT = W.clearTimeout.bind(W), limpaI = W.clearInterval.bind(W), semQuadro = W.cancelAnimationFrame.bind(W);
let mundo, prox = -1; const PASSO = 50;
/* ids negativos são daqui e nunca chegam ao navegador */
const solta = (id, nativo) => { if (!(id < 0)) return nativo(id); if (mundo) mundo.agenda = mundo.agenda.filter(x => x.id !== id); };
W.clearTimeout = id => solta(id, limpaT); W.clearInterval = id => solta(id, limpaI); W.cancelAnimationFrame = id => solta(id, semQuadro);
/* até perto do fim o canvas faz as contas sem desenhar */
const MUDO = (() => { const g = {}, nada = () => {}, rampa = { addColorStop: nada }; for (const k of Object.getOwnPropertyNames(CanvasRenderingContext2D.prototype)) { const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, k); if (typeof d.value === 'function') g[k] = nada; } const medidor = document.createElement('canvas').getContext('2d'); g.measureText = t => { medidor.font = g.font || '16px sans-serif'; return medidor.measureText(t); }; g.createLinearGradient = g.createRadialGradient = g.createConicGradient = () => rampa; g.createPattern = () => null; return g; })();
const calar = (m, v) => { for (const r of m.raizes()) r.querySelectorAll('canvas').forEach(e => { const t = e._tela; if (t) t.g = v ? MUDO : e.getContext('2d'); }); };
const deJs = a => !(W.CSSAnimation && a instanceof CSSAnimation) && !(W.CSSTransition && a instanceof CSSTransition), animadas = m => m.raizes().flatMap(r => r.getAnimations?.() || []);
/* anota quando cada animação nasceu e encerra as que já acabaram, chamando quem esperava */
function anotar(m) {
  for (const a of animadas(m)) if (!m.nasceu.has(a)) m.nasceu.set(a, m.agora);
  for (const [a, t] of m.nasceu) if (deJs(a) && !m.fechou.has(a) && a.playState !== 'idle') { const fim = a.effect?.getComputedTiming().endTime; if (Number.isFinite(fim) && t + fim <= m.agora) { m.fechou.add(a); const f = a.onfinish; a.onfinish = null; try { a.finish(); f?.call(a, {}); } catch { /* cancelada no caminho */ } } }
}
const REAIS = () => ({ setTimeout: W.setTimeout, setInterval: W.setInterval, requestAnimationFrame: W.requestAnimationFrame, agora: Date.now });
export async function adiantar(raizes, ms, fazer) {
  if (mundo) { const m = mundo, antes = m.raizes; m.raizes = () => [...antes(), ...raizes()]; m.fim = Math.max(m.fim, m.agora + ms); fazer(); return m.pronto; }
  const real = REAIS(), P = performance.now(), D = Date.now(); let feito; const m = mundo = { agora: 0, fim: ms, agenda: [], raizes, nasceu: new Map(), fechou: new Set(), pronto: new Promise(f => { feito = f; }) };
  const por = (em, f, cada) => { const id = prox--; m.agenda.push({ id, em, f, cada }); return id; };
  W.setTimeout = (f, t = 0, ...a) => typeof f === 'function' ? por(m.agora + Math.max(0, +t || 0), () => f(...a)) : 0; W.setInterval = (f, t = 0, ...a) => por(m.agora + Math.max(20, +t || 0), () => f(...a), Math.max(20, +t || 0)); W.requestAnimationFrame = f => por(Math.min(m.agora + PASSO, Math.max(m.agora + 1, m.fim)), () => f(P + m.agora));
  Object.defineProperty(performance, 'now', { configurable: true, value: () => P + m.agora }); Date.now = () => D + m.agora;
  const assentar = async () => { for (let i = 0; i < 6; i++) await null; };
  try {
    fazer(); for (let i = 0; i < 8; i++) await assentar(); anotar(m); let voltas = 0;
    while (voltas++ < 4000) {
      let q = null; for (const x of m.agenda) if (x.em <= m.fim && (!q || x.em < q.em)) q = x; if (!q) break;
      m.agora = Math.max(m.agora, q.em); calar(m, m.fim - m.agora > PASSO); const agora = m.agenda.filter(x => x.em <= m.agora).sort((a, b) => a.em - b.em || b.id - a.id); m.agenda = m.agenda.filter(x => x.em > m.agora);
      for (const x of agora) { if (x.cada) m.agenda.push({ ...x, em: m.agora + x.cada }); try { x.f(); } catch (e) { console.error(e); } } await null; anotar(m);
    }
    m.agora = m.fim; await assentar(); calar(m, false); anotar(m); for (const r of m.raizes()) r.querySelectorAll('canvas').forEach(e => { const t = e._tela; if (t?.passo && !t.fim) try { t.passo(0); } catch (x) { console.error(x); } }); // a última pintura: quem parou antes do fim só tinha feito as contas
    for (const [a, t] of m.nasceu) if (!m.fechou.has(a) && a.playState !== 'idle') try { if (deJs(a) || a instanceof CSSAnimation) { a.currentTime = m.agora - t; if (deJs(a)) a.pause(); } else a.finish(); } catch { /* sumiu */ }
  } finally { W.setTimeout = real.setTimeout; W.setInterval = real.setInterval; W.requestAnimationFrame = real.requestAnimationFrame; delete performance.now; Date.now = real.agora; mundo = null; feito(); }
}
