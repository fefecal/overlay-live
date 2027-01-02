/* Só do painel: o retrato de um overlay. Início e Minha tela servem para ver e arrumar o lugar, então ali cada overlay é uma imagem parada.
   Nas listas (Galeria, Temas, Meus overlays) é igual, e ali o overlay vem com "lista": os milissegundos até o quadro que melhor o mostra.
   O overlay é montado uma vez, fora da vista, fotografado e desmontado; depois só a imagem fica. Enquanto ela não chega, um cartão diz o que é.
   A imagem vale até mudar o visual ou alguma opção, e fica guardada para a próxima vez que o app abrir. */
import { h, montar, medidaDe, CORTES, padroes, temaPronto, valoresDe } from './peca.js';
import { figuras } from './figura.js';
import { adiantar } from './tempo.js';
import { desenharMetal } from './joias.js';
const BORDA = 140 /* brilho e fogo passam da caixa */, MAX = 200, prontos = new Map(), vindo = new Map(), fila = [];
const espera = ms => new Promise(f => setTimeout(f, ms)), folga = () => new Promise(f => globalThis.requestIdleCallback ? requestIdleCallback(f, { timeout: 250 }) : setTimeout(f, 30));
const paraDados = b => new Promise((ok, nao) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = nao; l.readAsDataURL(b); });
const arquivos = new Map(), buscar = async u => { if (u.startsWith('data:')) return u; if (!arquivos.has(u)) arquivos.set(u, fetch(u).then(r => r.ok ? r.blob() : Promise.reject()).then(paraDados).catch(() => { arquivos.delete(u); return ''; })); return arquivos.get(u); };
/* figura de fora (presente do TikTok) não abre por fetch no painel, só como imagem */
const figura = u => { if (u.startsWith('data:') || new URL(u, location.href).origin === location.origin) return buscar(u); if (!arquivos.has(u)) arquivos.set(u, new Promise(f => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = () => { arquivos.delete(u); const r = figuras.reserva(u); if (r) figuras.usadas++; f(r); }; i.onload = () => { const t = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(i.naturalWidth, i.naturalHeight)); t.width = Math.max(1, i.naturalWidth * k); t.height = Math.max(1, i.naturalHeight * k); t.getContext('2d').drawImage(i, 0, 0, t.width, t.height); f(t.toDataURL('image/webp', .9)); }; i.src = u; })); return arquivos.get(u); };

/* ---------- a foto ---------- */
/* dentro de uma imagem SVG nada de fora carrega: as letras vão junto */
async function letras(familias) {
  const l = []; for (const f of document.styleSheets) { let regras; try { regras = f.cssRules; } catch { continue; } for (const r of regras) if (r instanceof CSSFontFaceRule && familias.has(r.style.getPropertyValue('font-family').replace(/["']/g, '').toLowerCase())) { const u = r.style.getPropertyValue('src').match(/url\(["']?([^"')]+)/)?.[1]; if (u) l.push(buscar(new URL(u, f.href || location.href).href).then(d => d && r.cssText.replace(/url\([^)]*\)/, `url(${d})`))); } }
  return (await Promise.all(l)).filter(Boolean).join('\n');
}
/* tirar foto ocupa a página: enquanto a pessoa rola, clica ou digita, a próxima espera (até 6 s, para não faltar nunca) */
let mexeu = 0; for (const q of ['wheel', 'scroll', 'pointerdown', 'keydown']) addEventListener(q, () => { mexeu = performance.now(); }, { capture: true, passive: true });
const maoParada = async () => { const ate = performance.now() + 6000; while (performance.now() < ate && performance.now() - mexeu < 220) await espera(60); };
/* na foto o navegador esquece de esconder o verso do que gira em 3D, e a moeda sairia espelhada */
const matriz = n => { const t = getComputedStyle(n).transform; return new DOMMatrix(t === 'none' ? '' : t); }, deCostas = n => { let m = matriz(n); for (let p = n.parentElement; p && getComputedStyle(p).transformStyle === 'preserve-3d'; p = p.parentElement) m = matriz(p).multiply(m); return m.m33 < 0; };
/* alguns overlays guardam outros por dentro, cada um na sua raiz */
const dentro = r => [...r.querySelectorAll('*')].filter(e => e._esperaTema && e.shadowRoot), raizes = r => [r, ...dentro(r).flatMap(e => raizes(e.shadowRoot))];
async function fotografar(peca, w, a, k) {
  const el = peca.el, raiz = el.shadowRoot, W = w + BORDA * 2, A = a + BORDA * 2, cs = getComputedStyle(el), familias = new Set(), extra = [];
  const caixa = h('div.retratada', { style: `${el.style.cssText};position:absolute;left:${BORDA}px;top:${BORDA}px;font:${cs.font};color:${cs.color};line-height:${cs.lineHeight};letter-spacing:${cs.letterSpacing};text-align:${cs.textAlign}` }), nos = [...raiz.children]; caixa.append(...nos.map(n => n.cloneNode(true)));
  const de = nos.flatMap(n => [n, ...n.querySelectorAll('*')]), para = [...caixa.children].flatMap(n => [n, ...n.querySelectorAll('*')]), fazendo = [];
  de.forEach((n, i) => {
    const c = para[i], e = getComputedStyle(n); if (e.backfaceVisibility === 'hidden' && deCostas(n)) c.style.visibility = 'hidden'; for (const f of e.fontFamily.split(',')) familias.add(f.trim().replace(/["']/g, '').toLowerCase());
    if (n._esperaTema && n.shadowRoot) { if (e.visibility !== 'hidden' && n.offsetWidth) fazendo.push(fotografar({ el: n }, n.offsetWidth, n.offsetHeight, k).then(async b => { if (!b) return; if (!c.style.position) c.style.position = 'relative'; c.append(h('img', { src: await paraDados(b), style: `position:absolute;left:${-BORDA}px;top:${-BORDA}px;width:${n.offsetWidth + BORDA * 2}px;height:${n.offsetHeight + BORDA * 2}px;max-width:none` })); })); }
    else if (n.tagName === 'CANVAS') { if (n.width && n.height && n.offsetWidth) { c.style.background = `url(${n.toDataURL()}) 0 0/100% 100% no-repeat`; c.width = c.height = 1; c.style.width = n.offsetWidth + 'px'; c.style.height = n.offsetHeight + 'px'; } }
    else if (n.tagName === 'IMG') { const u = n.currentSrc || n.src; c.removeAttribute('src'); c.removeAttribute('srcset'); if (u && n.offsetWidth) { c.style.width = n.offsetWidth + 'px'; c.style.height = n.offsetHeight + 'px'; fazendo.push(figura(u).then(d => { d ? c.src = d : c.remove(); })); } }
    else if (n.tagName === 'image') { const u = n.href?.baseVal; if (u && !u.startsWith('data:')) fazendo.push(figura(new URL(u, location.href).href).then(d => { c.removeAttribute('xlink:href'); c.setAttribute('href', d); })); }
    if (n.scrollTop || n.scrollLeft) for (const f of c.children) f.style.translate = `${-n.scrollLeft}px ${-n.scrollTop}px`;
  });
  /* a animação de um ::before não dá para escrever na parte: recomeça já no instante em que parou */
  raiz.getAnimations().forEach((x, i) => { const e = x.effect, p = e?.pseudoElement, c = p && para[de.indexOf(e.target)]; if (!c || !x.animationName) return; c.dataset.pseudo = i; extra.push(`[data-pseudo="${i}"]${p}{animation-delay:${e.getTiming().delay - (x.currentTime || 0)}ms!important}`); });
  await Promise.all(fazendo);
  const css = [await letras(familias), /* o texto como foi escrito: o navegador, ao devolver as regras, perde fundos que usam var() */ ...raiz.adoptedStyleSheets.map(s => s.texto || [...s.cssRules].map(r => r.cssText).join('\n')), '.retratada *{animation:none!important;transition:none!important;will-change:auto!important}.retratada *::before,.retratada *::after{animation-play-state:paused!important;transition:none!important}', ...extra].join('\n');
  const fora = h('div', { style: `position:relative;width:${W}px;height:${A}px` }, h('style', null, css), caixa), lw = Math.max(1, Math.round(W * k)), la = Math.max(1, Math.round(A * k));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lw}" height="${la}" viewBox="0 0 ${W} ${A}"><foreignObject width="${W}" height="${A}">${new XMLSerializer().serializeToString(fora)}</foreignObject></svg>`;
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode();
  const t = document.createElement('canvas'); t.width = lw; t.height = la; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); /* a primeira vez pode sair antes da letra */ await espera(30); g.clearRect(0, 0, lw, la); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, lw, la).data; let cheio = 0; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 24) cheio++; if (cheio < 12) return null; /* nada à vista: quem diz o que é fica sendo o cartão */
  const b = await new Promise(f => t.toBlob(f, 'image/webp', .92)); t.width = t.height = 0; return b;
}

/* ---------- guardadas de uma vez para a outra ---------- */
let armario; const abrirArmario = () => armario ||= (async () => {
  const v = await fetch('/api/versao').then(r => r.ok ? r.text() : ''); if (!v || v.length > 40 || !globalThis.caches || !crypto.subtle) return null; const nome = 'retratos-' + v;
  for (const n of await caches.keys()) if (n.startsWith('retratos-') && n !== nome) await caches.delete(n);
  const c = await caches.open(nome), l = await c.keys(); for (const x of l.slice(0, Math.max(0, l.length - 400))) await c.delete(x); return c;
})().catch(() => null);
const endereco = async chave => '/retrato/' + [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(chave)))].map(x => x.toString(16).padStart(2, '0')).join('');

/* ---------- a fila: um por vez, com respiro ---------- */
export function criarRetratos({ MOD, tamanhoDe, desenho, estado, conversa, imagens, amostra }) {
  const escala = o => Math.min(1, Math.max(.2, Math.ceil((o.tam || 1) * .5 * (globalThis.devicePixelRatio || 1) * 10) / 10)), chaveDe = o => JSON.stringify([o.tipo, o.estilo, o.opcoes, escala(o), ...o.lista ? ['lista'] : [], ...Array.isArray(o.opcoes?.quais) ? estado.meus?.().filter(x => o.opcoes.quais.includes(x.id)).map(x => [x.estilo, x.opcoes]) || [] : []]);
  const oficina = h('div', { 'aria-hidden': 'true', inert: true, style: 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;contain:strict;pointer-events:none' });
  async function fazer(o, chave) {
    const c = await abrirArmario(), onde = c && await endereco(chave), velha = onde && await c.match(onde).catch(() => null); if (velha) return velha.headers.get('x-vazio') ? null : velha.blob();
    await imagens(); const mod = MOD[o.tipo], letra = { ...padroes(mod, o.estilo), ...o.opcoes }.letra; await document.fonts.load(`40px "${letra}"`).catch(() => {}); await mod.aquecer?.({ o: { ...padroes(mod, o.estilo), ...o.opcoes }, estado }); const de = Array.isArray(o.opcoes?.quais) ? estado.meus?.().filter(x => o.opcoes.quais.includes(x.id)) || [] : []; await Promise.all([o, ...de].map(x => MOD[x.tipo] && temaPronto(x.estilo, valoresDe(MOD[x.tipo], x.estilo, x.opcoes)))); await maoParada(); await folga();
    oficina.isConnected || document.body.append(oficina); let peca, b; const antes = figuras.usadas;
    try {
      await adiantar(() => peca ? raizes(peca.el.shadowRoot) : [], o.lista || 2700, () => { peca = montar({ ...o, opcoes: { ...o.opcoes } }, mod, estado, conversa); oficina.append(peca.el); amostra(peca, o); });
      await peca.pronta(); await document.fonts.ready; await new Promise(f => requestAnimationFrame(f)); peca.parar(true); /* a letra de metal espera estar à vista para se desenhar, e aqui nada aparece */ for (const r of raizes(peca.el.shadowRoot)) for (const e of r.querySelectorAll('.metal')) desenharMetal(e); const k = escala(o); peca.foto(k); const [w, a] = peca.tamanho(); b = await fotografar(peca, w, a, k);
    } finally { peca?.tirar(); }
    /* com o desenho de reserva a foto não fica guardada: na próxima vez tenta a original */
    if (onde && antes === figuras.usadas) await c.put(onde, new Response(b || '', { headers: b ? { 'content-type': 'image/webp' } : { 'x-vazio': '1' } })).catch(() => {}); return b;
  }
  let andando = false; async function andar() { if (andando) return; andando = true; while (fila.length) { const p = fila.splice(Math.max(0, fila.findIndex(x => x.aVista())), 1)[0]; /* primeiro o que a pessoa está vendo */ if (!p.quer()) { vindo.delete(p.chave); p.f(undefined); continue; } let r = null; try { const b = await fazer(p.o, p.chave); r = b ? URL.createObjectURL(b) : null; } catch (e) { console.warn('Retrato de ' + p.o.tipo + ':', e?.message || e); } prontos.set(p.chave, r); if (prontos.size > MAX) { const [q, u] = prontos.entries().next().value; prontos.delete(q); u && URL.revokeObjectURL(u); } vindo.delete(p.chave); p.f(r); await espera(0); } andando = false; arquivos.clear(); oficina.remove(); }
  const aVista = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; }, pedir = (o, chave, quer, el) => { let v = vindo.get(chave); if (v) { v.querem.push(quer); v.els.push(el); return v.p; } const querem = [quer], els = [el]; let f; v = { querem, els, p: new Promise(x => { f = x; }) }; vindo.set(chave, v); fila.push({ o: structuredClone(o), chave, f, quer: () => querem.some(q => q()), aVista: () => els.some(aVista) }); andar(); return v.p; };
  /* no lugar de montar(): a mesma peça para quem arruma a tela, só que é uma imagem */
  return function retratar(overlay) {
    const el = h('div.retrato'), im = h('img', { alt: '', draggable: false, decoding: 'sync', hidden: true }), cartao = h('div.retrato-cx'); el.append(cartao, im); let o, chave, morto = false, t, medida;
    const por = u => { im.hidden = !u; cartao.hidden = !!u; if (u) im.src = u; };
    const eu = { el, retrato: true, tamanho: () => medida, receber() {}, testar() {}, parar() {}, foto() {}, tirar() { morto = true; clearTimeout(t); el.remove(); },
      atualizar(novo) {
        const antes = chave; o = novo; medida = medidaDe(o.tipo, { ...valoresDe(MOD[o.tipo], o.estilo, o.opcoes), ...Object.fromEntries(CORTES.map(k => [k, 0])) /* tamanhoDe já vem recortado */ }, tamanhoDe(o)); const [w, a] = medida, m = Math.min(w, a * 2.4); Object.assign(el.style, { width: w + 'px', height: a + 'px' }); el.style.setProperty('--m', m + 'px'); Object.assign(im.style, { left: -BORDA + 'px', top: -BORDA + 'px', width: w + BORDA * 2 + 'px', height: a + BORDA * 2 + 'px' });
        const cor = { ...padroes(MOD[o.tipo], o.estilo), ...o.opcoes }; el.style.setProperty('--cor', cor.cor || '#8a93a5'); cartao.replaceChildren(desenho(o), h('b', null, o.nome || MOD[o.tipo].nome));
        chave = chaveDe(o); if (chave === antes) return; clearTimeout(t); if (prontos.has(chave)) return por(prontos.get(chave)); const minha = chave;
        t = setTimeout(() => pedir(o, minha, () => !morto && chave === minha, el).then(u => { if (!morto && chave === minha && u !== undefined) por(u); }), antes ? 260 : 0); /* mexendo numa opção: espera a mão parar */
      } };
    eu.atualizar(overlay); return eu;
  };
}
