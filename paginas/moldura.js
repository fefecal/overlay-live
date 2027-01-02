/* A moldura do app: o menu à esquerda, a faixa do alto, as abas de cada página e a busca. Não sabe o que cada página faz: só abre. */
import { h } from './peca.js';
import { MENU, PAGINAS, lerEndereco, enderecoDe } from './assuntos.js';
import { comMenu } from './menu.js';
import { campoDeBusca, apontar } from './busca.js';
import './dicas.js';
const $ = (q, r = document) => r.querySelector(q), raiz = document.documentElement, CALMO = matchMedia('(prefers-reduced-motion:reduce)');
const calmo = () => CALMO.matches || !!raiz.dataset.leve;
export function criarMoldura({ ic, botao, avisar, ajustes, guardarAjustes, versao, conexao, testar, copiarTudo, tipos }) {
  const palco = $('#pagina'), ultima = {}; let agora = null;
  const daPagina = id => enderecoDe(id, PAGINAS[id][2].length > 1 ? ultima[id] ?? PAGINAS[id][2][0][0] : '');

  /* ---------- menu: uma lista só, com o nome de tudo à vista ---------- */
  let marca, seguindo = 0, mede, mexeu = 0; // mede: o menu mudou de tamanho, a marca vai junto
  /* a marca do item escolhido desliza até o novo */
  function deslizar(ja) {
    const nav = $('#lado nav'), a = nav?.querySelector('a[aria-current]'); if (!nav) return; if (!marca?.isConnected) { marca = h('i.marcador', { ariaHidden: 'true' }); nav.prepend(marca); mede?.disconnect(); mede = new ResizeObserver(() => marca._p && performance.now() - mexeu > 340 && deslizar(true)); mede.observe(nav); }
    const alvo = () => { const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect(), z = nav.offsetWidth / n.width || 1; return [(r.top - n.top) * z + nav.scrollTop, (r.left - n.left) * z, r.width * z, r.height * z]; }, por = ([t, l, w, al]) => { marca._p = [t, l, w, al]; marca.style.cssText = `opacity:1;width:${w}px;height:${al}px;transform:translate(${l}px,${t}px)`; };
    const vez = ++seguindo; if (!a) { marca.style.opacity = 0; marca._p = null; return; } const de = marca._p, t0 = performance.now(); if (!ja) mexeu = t0; if (ja || !de || calmo()) return por(alvo());
    const anda = () => { if (vez !== seguindo || !a.isConnected) return; const q = Math.min(1, (performance.now() - t0) / 300), frente = 1 - (1 - Math.min(1, q * 1.5)) ** 3, tras = q < .18 ? 0 : 1 - (1 - (q - .18) / .82) ** 3, p = alvo(), sobe = p[0] < de[0], topo = de[0] + (p[0] - de[0]) * (sobe ? frente : tras), pe = de[0] + de[3] + (p[0] + p[3] - de[0] - de[3]) * (sobe ? tras : frente); por([topo, de[1] + (p[1] - de[1]) * frente, de[2] + (p[2] - de[2]) * frente, pe - topo]); if (q < 1) requestAnimationFrame(anda); }; anda();
  }
  const item = ([id, nome, i, curto]) => h('a', { href: daPagina(id), 'data-p': id, 'aria-label': nome }, ic(i), h('span', null, h('b', null, nome), h('small', null, curto || nome)));
  const fechaLado = () => document.body.classList.remove('lado-aberto');
  function esconder(id, nome) { ajustes.escondidos = [...ajustes.escondidos, id]; guardarAjustes(); pintarMenu(); avisar(`${nome} saiu do menu. Continua na busca e em Configurações.`, () => { ajustes.escondidos = ajustes.escondidos.filter(x => x !== id); guardarAjustes(); pintarMenu(); }); }
  const itens = ([id, nome]) => [id !== 'aovivo' && ['Esconder do menu', 'semolho', () => esconder(id, nome)], ajustes.escondidos.length > 0 && ['Mostrar todas de novo', 'olho', () => { ajustes.escondidos = []; guardarAjustes(); pintarMenu(); }], null, ['Arrumar o menu', 'config', () => { location.hash = '#/config'; }]];
  function pintarMenu() {
    const nav = $('#lado nav'); if (!nav) return;
    nav.replaceChildren(...MENU.map(([g, l]) => { const v = l.filter(x => !ajustes.escondidos.includes(x[0])); return v.length ? h('div.grupo', null, g && h('h2', null, g), v.map(x => comMenu(item(x), () => itens(x), x[1]))) : ''; })); marcar(true);
  }
  function lado() {
    document.body.classList.toggle('curto', !!ajustes.menuCurto); const nav = h('nav', { 'aria-label': 'Páginas' });
    const dobrar = h('button.dobrar', { type: 'button', onclick: () => { ajustes.menuCurto = document.body.classList.toggle('curto'); guardarAjustes(); rotular(); const t0 = performance.now(), segue = () => { deslizar(true); if (performance.now() - t0 < 320) requestAnimationFrame(segue); }; segue(); } }, ic('painel'), h('span', null, h('b', null, 'Estreitar o menu'), h('small', null, 'Alargar')));
    const rotular = () => { const c = document.body.classList.contains('curto'); dobrar.setAttribute('aria-expanded', !c); dobrar.setAttribute('aria-label', c ? 'Alargar o menu' : 'Estreitar o menu'); }; rotular();
    $('#lado').replaceChildren(h('a.marca', { href: daPagina('aovivo') }, h('i.sinal'), h('b', null, 'Overlay Live'), versao()), nav, h('div.pe-lado', null, h('button.so-fone', { type: 'button', onclick: () => { fechaLado(); testar(); } }, ic('simular'), h('span', null, h('b', null, 'Testar'))), item(['config', 'Configurações', 'config', 'Ajustes']), dobrar)); pintarMenu();
  }

  /* ---------- a faixa do alto ---------- */
  function topo() {
    const leva = x => { if (!x.u) return testar(); location.hash = '#/' + x.u; setTimeout(() => x.rotulo && apontar(palco, x.rotulo), 120); };
    const link = h('button.bt.tudo', { type: 'button', 'aria-label': 'Link do OBS', 'data-dica': 'Copia o link com todos os overlays juntos', async onclick() { await copiarTudo(); link.classList.add('foi'); clearTimeout(link._t); link._t = setTimeout(() => link.classList.remove('foi'), 1500); } }, ic('link'), h('span', null, 'Link do OBS'));
    $('#topo').replaceChildren(h('button.bt.sanduiche', { type: 'button', 'aria-label': 'Abrir o menu', onclick: () => document.body.classList.toggle('lado-aberto') }, ic('menu'), h('span', null, 'Menu')), campoDeBusca(leva, ic, tipos), h('div.vao'), conexao.etiqueta(), h('button.bt.simula', { type: 'button', 'aria-expanded': 'false', 'data-dica': 'Mande um presente ou um seguidor de mentira', onclick: testar }, ic('simular'), h('span', null, 'Testar')), link);
    addEventListener('pointerdown', e => { if (!e.target.closest?.('#lado,.sanduiche,.menu-c')) fechaLado(); }); addEventListener('keydown', e => { if (e.key === 'Escape') fechaLado(); });
  }

  /* ---------- as abas: uma barra só, que vai junto de página em página, e a marca desliza ---------- */
  const abas = h('nav.abas-p', { 'aria-label': 'Partes desta página' }), risco = h('i.abas-m', { ariaHidden: 'true' }); let abasDe = '';
  const porRisco = () => { const a = abas.querySelector('[aria-current]'); if (a) risco.style.cssText = `width:${a.offsetWidth}px;height:${a.offsetHeight}px;transform:translate(${a.offsetLeft}px,${a.offsetTop}px)`; };
  new ResizeObserver(() => { risco.classList.add('ja'); porRisco(); }).observe(abas);
  function porAbas(vaga, r) {
    const P = PAGINAS[r.p]; if (P[2].length < 2) { abasDe = ''; return abas.remove(); } const veio = abasDe === r.p, rola = abas.scrollLeft; vaga.append(abas); abas.scrollLeft = rola;
    if (!veio) abas.replaceChildren(risco, ...P[2].map(([a, n]) => h('a', { href: enderecoDe(r.p, a), 'data-a': a }, n))); abasDe = r.p; abas.querySelectorAll('a').forEach(a => a.dataset.a === r.aba ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    risco.classList.toggle('ja', !veio); if (veio) void risco.offsetWidth; porRisco(); const a = abas.querySelector('[aria-current]'); if (a && (a.offsetLeft < abas.scrollLeft + 8 || a.offsetLeft + a.offsetWidth > abas.scrollLeft + abas.clientWidth)) abas.scrollLeft = a.offsetLeft - 40;
  }

  /* ---------- onde você está ---------- */
  function marcar(ja) {
    const p = agora?.p; $('#topo').dataset.onde = p || ''; document.querySelectorAll('#lado [data-p]').forEach(a => { a.href = daPagina(a.dataset.p); a.dataset.p === p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }); const a = $('#lado nav a[aria-current]'); a?.scrollIntoView({ block: 'nearest' }); deslizar(ja);
    const P = PAGINAS[p], aba = P?.[2].length > 1 && P[2].find(x => x[0] === agora.aba)?.[1]; document.title = [aba || P?.[0], 'Overlay Live'].filter(Boolean).join(' · ');
  }
  const PESO = [['busca', 0], ['troca', 1], ['forte', 6], ['bt', 4], ['liga', 5], ['so', 3]], peso = e => PESO.find(([c]) => e.classList?.contains(c))?.[1] ?? 3;
  /* toda página tem a mesma ordem: título, frase, botões à direita, abas e o conteúdo.
     itens: o que a página antiga devolve, com a cabeça dela na frente; os botões passam para a cabeça nova */
  function montar(r, pag) {
    agora = { p: r.p, aba: r.aba }; ultima[r.p] = r.aba; const P = PAGINAS[r.p], velha = Array.isArray(pag), l = (velha ? pag : pag.corpo).flat().filter(Boolean), cab = velha && l[0]?.matches?.('.cabeca') ? l.shift() : null, acoes = velha ? [...cab?.querySelector('.acoes')?.childNodes || []] : (pag.acoes || []).flat().filter(Boolean);
    /* o que se liga no alto da página diz o nome do lado */
    for (const e of acoes) if (!velha && e.matches?.('.liga') && e.title) e.prepend(h('span', null, e.title));
    const nova = h('header.cab', null, h('div', null, h('h1', null, P[0]), h('p', null, pag.frase || P[1])), h('div.cab-a', null, ...acoes.map((e, i) => [peso(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2])));
    const vaga = h('div.abas-v'), situ = !velha && l[0]?.matches?.('.situ') ? l.shift() : '', pg = h('section.pg' + (pag.cheia ? '.pg-cheia' : ''), { tabIndex: -1 }, h('div', null, nova, P[2].length > 1 ? vaga : '', situ, ...(velha ? [h('div.velha.p-' + r.abre, null, ...l)] : l))); palco.replaceChildren(pg); if (P[2].length > 1) porAbas(vaga, r); else abasDe = ''; marcar(); return pg;
  }
  return { lado, topo, montar, marcar, pintarMenu, rola: () => palco.firstElementChild };
}
