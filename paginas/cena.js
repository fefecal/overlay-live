/* Uma cena: overlays que já existem, cada um no lugar que tem nesta cena. Usado no editor e na página do OBS (/cena/{id} e /cena/agora).
     const c = criarCena({ estado, conversa, deitada }); lugar.append(c.el);
     await c.mostrar(cena, overlays)            a primeira vez entra direto; depois passa de uma para a outra pelo jeito de cena.entra
     c.receber(m)   c.atualizar(overlay)   c.arrumar(cena)   c.virar(deitada)   c.largar()
   O el tem 1080x1920 (ou 1920x1080); quem usa põe a escala. Um overlay que está nas duas cenas não recomeça: ele anda até o lugar novo. */
import { h, carregar, montar } from './peca.js';
export const PASSAGENS = { esmaece: 'Esmaecer', sobe: 'Subir em sequência', cortina: 'Cortina', persiana: 'Faixas', corte: 'Corte seco' };
export const medidas = deitada => deitada ? [1920, 1080] : [1080, 1920];
/* onde a camada fica: gira em volta do próprio meio */
export const lugarDe = (c, [w, a], eixo) => { const [x, y] = c[eixo] || c.v; return `translate(${x + w * c.tam / 2}px,${y + a * c.tam / 2}px) rotate(${c.giro || 0}deg) scale(${c.tam}) translate(-50%,-50%)`; };
const espera = ms => new Promise(f => setTimeout(f, ms)), SAI = 'cubic-bezier(.16,1,.3,1)', quieto = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export function criarCena({ estado, conversa = [], deitada = false, traz = carregar, monta = montar } = {}) {
  const palco = h('div'), el = h('div', { style: 'position:absolute;left:0;top:0;overflow:hidden' }, palco), pecas = new Map(); let atual = null, vez = 0, eixo = deitada ? 'h' : 'v';
  const medir = () => { const [w, a] = medidas(eixo === 'h'); el.style.width = w + 'px'; el.style.height = a + 'px'; };
  const por = (p, c) => { p.camada = c; p.el.style.transform = lugarDe(c, p.peca.tamanho(), eixo); p.el.style.opacity = (c.opaco ?? 100) / 100; };
  const arrumar = cena => { atual = cena; cena.camadas.forEach((c, i) => { const p = pecas.get(c.overlay); if (!p) return; p.el.style.zIndex = i + 1; p.el.hidden = c.mostra === false; por(p, c); }); };
  async function nova(o, c) { const mod = await traz(o.tipo), peca = monta(o, mod, typeof estado === 'function' ? estado(o.id) : estado, conversa), n = h('div', { style: 'position:absolute;left:0;top:0;transform-origin:0 0', 'data-id': o.id }, peca.el); n.hidden = c.mostra === false; return { peca, el: n, overlay: o }; }
  const tapar = async (jeito, cor, troca) => { // cobre a tela, troca por trás e descobre
    const [w, a] = medidas(eixo === 'h'), n = jeito === 'cortina' ? 2 : 6, tiras = Array.from({ length: n }, (_, i) => { const t = h('i'); t.style.cssText = `position:absolute;z-index:999;background:${cor};` + (jeito === 'cortina' ? `top:0;bottom:0;width:${w / 2 + 2}px;${i ? 'right' : 'left'}:0;transform:translateX(${i ? 101 : -101}%);box-shadow:0 0 0 10px #fff3` : `left:-20%;width:140%;height:${a / n + 2}px;top:${i * a / n}px;transform:translateX(${i % 2 ? 101 : -101}%);filter:brightness(${1 - i % 2 * .12})`); el.append(t); return t; });
    const fora = i => `translateX(${(jeito === 'cortina' ? i : i % 2) ? 101 : -101}%)`, atraso = i => jeito === 'cortina' ? 0 : i * 45, anda = (i, k, f) => tiras[i].animate(k, { duration: 430, delay: atraso(i), easing: f, fill: 'both' }).finished;
    await Promise.all(tiras.map((_, i) => anda(i, [{ transform: fora(i) }, { transform: 'none' }], 'cubic-bezier(.7,0,.2,1)'))); troca(); await espera(90); const volta = i => jeito === 'cortina' ? fora(i) : fora(i + 1);
    await Promise.all(tiras.map((_, i) => anda(i, [{ transform: 'none' }, { transform: volta(i) }], 'cubic-bezier(.7,0,.2,1)'))); tiras.forEach(t => t.remove());
  };
  /* uma passagem por vez; se chegarem várias no meio, vale a última */
  let fila = Promise.resolve(), pedido = 0; const mostrar = (...a) => { const p = ++pedido, r = fila.then(() => p === pedido ? passar(...a) : undefined); fila = r.catch(() => {}); return r; };
  async function passar(cena, overlays, direto) {
    const minha = ++vez, antes = atual, jeito = direto || !antes || antes.id === cena.id || quieto() ? 'corte' : cena.entra || 'esmaece', novas = [], ids = new Set(cena.camadas.map(c => c.overlay));
    for (const o of overlays) { const p = pecas.get(o.id); if (p && p.overlay.tipo !== o.tipo) { p.peca.tirar(); p.el.remove(); pecas.delete(o.id); } } // a meta que virou outro desenho: o mesmo link, outra peça
    for (const c of cena.camadas) if (!pecas.has(c.overlay)) { const o = overlays.find(x => x.id === c.overlay); if (o) novas.push([o, c]); }
    const feitas = await Promise.all(novas.map(([o, c]) => nova(o, c))); if (minha !== vez) return feitas.forEach(p => p.peca.tirar());
    const saem = [...pecas].filter(([id]) => !ids.has(id)).map(([id, p]) => { pecas.delete(id); return p; }), ficam = [...pecas.values()], larga = p => { p.peca.tirar(); p.el.remove(); };
    const entra = () => { feitas.forEach(p => { pecas.set(p.overlay.id, p); palco.append(p.el); }); arrumar(cena); };
    if (jeito === 'corte') { saem.forEach(larga); return entra(); }
    if (jeito === 'cortina' || jeito === 'persiana') { const o = overlays.find(x => x.id === cena.camadas.at(-1)?.overlay), cor = o && (await traz(o.tipo)).estilos[o.estilo]?.opcoes?.cor; return tapar(jeito, o?.opcoes?.cor || cor || '#2f6bff', () => { saem.forEach(larga); entra(); }); }
    const de = ficam.map(p => [p, p.el.style.transform, p.el.style.opacity]); entra(); const some = p => p.el.animate([{ opacity: p.el.style.opacity || 1 }, jeito === 'sobe' ? { opacity: 0, translate: '0 -90px' } : { opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished.then(() => larga(p));
    de.forEach(([p, t]) => p.el.animate([{ transform: t }, { transform: p.el.style.transform }], { duration: 760, easing: SAI })); feitas.sort((a, b) => a.el.style.zIndex - b.el.style.zIndex).forEach((p, i) => p.el.animate(jeito === 'sobe' ? [{ opacity: 0, translate: '0 260px' }, { opacity: p.el.style.opacity, translate: '0 0' }] : [{ opacity: 0 }, { opacity: p.el.style.opacity }], { duration: jeito === 'sobe' ? 720 : 520, delay: jeito === 'sobe' ? 90 + i * 85 : 60, easing: jeito === 'sobe' ? SAI : 'ease-out', fill: 'backwards' }));
    await Promise.all(saem.map(some));
  }
  medir();
  return {
    el, pecas, mostrar, arrumar,
    /* na página do OBS: recebe {t:"overlays", v, cena:{id,entra}} e faz tudo, da primeira vez à troca de cena */
    async mensagem({ v, cena }) { await mostrar({ ...cena, camadas: v.map(o => ({ overlay: o.id, mostra: o.na_tela, v: o.v, h: o.h, tam: o.tam, giro: o.giro, opaco: o.opaco })) }, v); for (const o of v) this.atualizar(o); }, get cena() { return atual; }, get eixo() { return eixo; },
    tamanho: id => pecas.get(id)?.peca.tamanho(), virar(d) { eixo = d ? 'h' : 'v'; medir(); if (atual) arrumar(atual); },
    atualizar(o) { const p = pecas.get(o.id); if (!p) return; p.overlay = o; p.peca.atualizar(o); if (p.camada) por(p, p.camada); },
    receber(m) { pecas.forEach(p => { p.peca.receber(m); if (m.t === 'parte' && p.camada && p.peca) por(p, p.camada); }); },
    largar() { vez++; pedido++; pecas.forEach(p => p.peca.tirar()); pecas.clear(); el.remove(); },
  };
}
