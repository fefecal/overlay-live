/* As peças das páginas do painel: linhas, chaves, faixas, janelinhas, prévias e o cartão do overlay de cada assunto.
   Uma página nova só monta com isto; quem guarda e quem fala com o motor continua sendo fonte.js. */
import { h, num, nomePresente, opcoesDe, padroes, valoresDe } from './peca.js';
import ICONES from './icones.js';
import { maisDe, comMenu } from './menu.js';
import { estaAparte, qualAparte, nomeEstilo, vestirAparte, vestirTema } from './aparte.js';
import { ASSUNTO, GRUPOS } from './assuntos.js';
import { acao, gravar as gravarConfig, lerConfig, Voz } from './fonte.js';
import { teclaDe as lerTecla, teclaTxt, donoDaTecla } from './mesa.js';
import { selosDe, selo } from './selo.js';
import { comReserva, reserva } from './reserva.js';
export { h, num, nomePresente, teclaTxt };
/* k traz o que é do painel.js (os overlays da pessoa, as prévias e os avisos) e pg o que é das páginas (presentes e sons) */
let K, PG; export const ligarKit = (k, pg) => { K = k; PG = pg; }; export const painel = () => K, paginas = () => PG;
export const raiz = document.documentElement, calmo = () => CALMO.matches || !!raiz.dataset.leve;
export const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic i-' + n); s.innerHTML = ICONES[n] || ''; return s; };
export const botao = (texto, icone, onclick, cls = '') => h('button.bt' + cls, { type: 'button', onclick }, icone && ic(icone), h('span', null, texto));
export const soIcone = (nome, icone, onclick, cls = '') => h('button.so' + cls, { type: 'button', 'data-dica': nome, 'aria-label': nome, onclick }, ic(icone));
export const avisar = (...x) => K.avisar(...x), semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const ir = u => { location.hash = '#/' + u; };

/* ---------- presentes e pessoas ---------- */
/* a figura original; sem ela, o desenho do app */
export const figuraDoPresente = (p, cls = '') => comReserva(h('img' + cls, { src: p.imagem || reserva(p.nome, p.moedas), alt: '', loading: 'lazy' }), () => reserva(p.nome, p.moedas));
export const mimo = (n, cls = '') => { const e = h('span.x-g' + cls, { title: nomePresente(n) }); PG.pronto.then(() => { const p = PG.achar(n); e.replaceChildren(figuraDoPresente(p)); }); return e; };
/* escolher um presente: abre a lista inteira do app, com busca, preço e favoritos */
export function escolhePresente(nome, ao, { vazio = 'Escolher', curto = false } = {}) {
  let v = nome; const b = h('button.x-pres' + (curto ? '.curto' : ''), { type: 'button', 'aria-haspopup': 'dialog', onclick: () => PG.escolherPresente(p => { v = p.nome; por(); ao?.(v, p); }, v) });
  const por = () => { b.replaceChildren(...[v ? mimo(v) : ic('presentes'), !curto && h('span', null, v ? nomePresente(v) : vazio)].filter(Boolean)); b.setAttribute('aria-label', v ? `Presente: ${nomePresente(v)}. Trocar` : vazio); }; por(); b.por = n => { v = n; por(); }; return b;
}
/* escolher um som: o seletor do app, com os sons dele, os da pessoa e os do Voicemod */
export function escolheSom(som, volume, ao, { soSons = false, vazio = 'Escolher som' } = {}) {
  let v = som; const n = h('span'), b = h('button.x-pres.x-som', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => PG.escolherSom(v || '', typeof volume === 'function' ? volume() : volume, id => { v = id; por(); ao?.(id); }, soSons) }, ic('sons'), n), por = () => { n.textContent = v ? PG.nomeSom(v) : vazio; }; por(); PG.pronto.then(por); b.por = id => { v = id; por(); }; return b;
}
/* a foto de quem aparece; sem foto, a letra do nome */
export const rosto = (p, cls = '') => { const e = h('span.x-r' + cls, { ariaHidden: 'true' }), letra = () => e.replaceChildren([...p?.nome || '?'][0].toUpperCase()); if (p?.foto) { const i = h('img', { src: p.foto, alt: '', loading: 'lazy' }); i.onerror = letra; e.append(i); } else letra(); return e; };
/* o nome com os selos do TikTok na frente: nível de quem manda presente e clube de fãs */
export const comSelos = p => h('b', null, ...selosDe(p).map(s => selo(s)).filter(Boolean), p.nome || '');

export const marca = (g, sim) => { g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!sim(b))); g._bola?.(); };
/* a escolha desliza de um botão para o outro */
export const comBola = g => { const i = h('i.x-bola', { ariaHidden: 'true' }); g.prepend(i); g._bola = () => { const b = g.querySelector('[aria-pressed=true]'); if (!b || !b.offsetWidth) return; i.style.cssText = `width:${b.offsetWidth}px;height:${b.offsetHeight}px;transform:translate(${b.offsetLeft}px,${b.offsetTop}px);opacity:1`; g.classList.add('com-bola'); requestAnimationFrame(() => i.classList.add('corre')); }; new ResizeObserver(g._bola).observe(g); return g; };
export const troca = (nome, itens, valor, ao) => { const g = h('div.troca', { role: 'group', 'aria-label': nome }, itens.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': v === valor, onclick() { marca(g, b => b === this); ao(v); } }, n))); return comBola(g); };
/* ligar e desligar muitas vezes refaz o pedaço da página onde a chave está. Ela lembra quem acabou de virar, e a nova começa do lado de antes para o movimento aparecer */
let virou = { nome: '', t: 0 }; export const vira = (nome, v) => { virou = { nome, v, t: performance.now() }; }, acabou = (nome, v) => { const sim = virou.nome === nome && virou.v === v && performance.now() - virou.t < 250; if (sim) virou.nome = ''; return sim; };
export const chave = (valor, ao, nome) => { valor = !!valor; const i = h('input', { type: 'checkbox', checked: valor, 'aria-label': nome, onchange: e => { vira(nome, e.target.checked); ao(e.target.checked); } }), el = h('label.liga', { title: nome }, i, h('i.chave')); if (acabou(nome, valor)) el.classList.add(valor ? 'veio' : 'foi'); return el; };
/* numa faixa que rola de lado: no computador há uma seta em cada ponta e dá para arrastar; no celular, a beirada apagada avisa que tem mais.
   A rodinha também anda nela, e no fim da faixa volta a rolar a página */
const MOUSE = matchMedia('(hover:hover) and (pointer:fine)'), CALMO = matchMedia('(prefers-reduced-motion:reduce)');
export const beirada = e => {
  const seta = s => h('div.rl-s' + (s < 0 ? '.esq' : '.dir'), { ariaHidden: 'true', onclick: () => e.scrollBy({ left: s * Math.max(140, e.clientWidth * .75), behavior: CALMO.matches || raiz.dataset.leve ? 'auto' : 'smooth' }) }, ic('seta')), pontas = MOUSE.matches ? [seta(-1), seta(1)] : null;
  const ve = () => {
    const resta = e.scrollWidth - e.clientWidth - e.scrollLeft; e.classList.toggle('fim', resta <= 4); if (!pontas) return; const [l, r] = pontas;
    if (e.firstChild !== l && e.childElementCount) { const g = parseFloat(getComputedStyle(e).columnGap) || 0; l.style.marginRight = r.style.marginLeft = -28 - g + 'px'; e.prepend(l); e.append(r); } e.classList.add('com-setas'); l.classList.toggle('on', e.scrollLeft > 4); r.classList.toggle('on', resta > 4);
  };
  e.addEventListener('scroll', ve, { passive: true }); new ResizeObserver(ve).observe(e); if (pontas) new MutationObserver(() => e.firstChild !== pontas[0] && ve()).observe(e, { childList: true });
  e.addEventListener('wheel', x => { const antes = e.scrollLeft; if (x.deltaX || x.shiftKey) return; e.scrollLeft += x.deltaY; if (e.scrollLeft !== antes) x.preventDefault(); }, { passive: false });
  /* arrastar: só conta depois de andar um pouco, para o clique num item continuar sendo clique */
  let de = null, andou = false; e.addEventListener('dragstart', x => x.preventDefault());
  e.addEventListener('pointerdown', x => { if (x.pointerType !== 'mouse' || x.button || x.target.closest('.rl-s')) return; de = [x.clientX, e.scrollLeft]; andou = false; });
  e.addEventListener('pointermove', x => { if (!de) return; if (!(x.buttons & 1)) return void (de = null); const d = x.clientX - de[0]; if (!andou && Math.abs(d) < 6) return; if (!andou) { andou = true; e.setPointerCapture?.(x.pointerId); e.classList.add('arrasta'); } e.scrollLeft = de[1] - d; });
  const solta = () => { de = null; e.classList.remove('arrasta'); }; e.addEventListener('pointerup', solta); e.addEventListener('pointercancel', solta);
  e.addEventListener('click', x => { if (andou) { andou = false; x.stopPropagation(); x.preventDefault(); } }, true); return e;
};
export const nasce = e => { e.classList.add('novo'); setTimeout(() => e.classList.remove('novo'), 320); };
let solta; export const fecharSolta = volta => solta?.(volta);
export function flutua(ancora, dentro, { larg = 260, lado = 'baixo', titulo = '' } = {}) {
  larg = Math.min(larg, innerWidth - 16);
  const igual = solta?.de === ancora; fecharSolta(); if (igual) return; const el = h('div.x-solta', { role: 'dialog', 'aria-label': titulo, style: `width:${larg}px` }, titulo && h('small.x-solta-t', null, titulo), dentro);
  (ancora.closest('dialog') || document.body).append(el); ancora.setAttribute('aria-expanded', 'true');
  const poe = () => { const r = ancora.getBoundingClientRect(), b = { width: el.offsetWidth, height: el.offsetHeight }, cabe = lado === 'baixo' && r.bottom + b.height + 10 > innerHeight && r.top > b.height; let x = lado === 'dir' ? r.right + 10 : r.left + r.width / 2 - larg / 2, y = lado === 'dir' ? r.top - 6 : cabe ? r.top - b.height - 6 : r.bottom + 6;
  x = Math.max(8, Math.min(x, innerWidth - larg - 8)); y = Math.max(8, Math.min(y, innerHeight - b.height - 8)); el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.transformOrigin = `${Math.max(0, r.left + r.width / 2 - x)}px ${y < r.top ? '100%' : '0'}`; }; poe();
  const fora = e => { const d = e.target.closest?.('dialog'); if (d && !d.contains(el)) return; /* uma janela aberta daqui por cima não fecha esta */ if (!el.contains(e.target) && !ancora.contains(e.target)) fecharSolta(); }, tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharSolta(true); } }, some = () => fecharSolta();
  addEventListener('pointerdown', fora, true); addEventListener('keydown', tecla, true); addEventListener('hashchange', some); addEventListener('resize', poe);
  /* cresceu por dentro (trocou o tipo, abriu uma lista): sobe o que faltar para não sair por baixo da janela */
  const cresceu = globalThis.ResizeObserver && new ResizeObserver(() => { const teto = Math.max(8, innerHeight - el.offsetHeight - 8); if (parseFloat(el.style.top) > teto) el.style.top = teto + 'px'; }); cresceu?.observe(el);
  solta = volta => { solta = null; cresceu?.disconnect(); removeEventListener('pointerdown', fora, true); removeEventListener('keydown', tecla, true); removeEventListener('hashchange', some); removeEventListener('resize', poe); ancora.removeAttribute('aria-expanded'); el.classList.add('sai'); setTimeout(() => el.remove(), 130); volta && ancora.focus({ preventScroll: true }); }; solta.de = ancora;
  el.querySelector('button,input,a')?.focus({ preventScroll: true }); return el;
}
export function duplo(on, nomes, icones, ao, cls = '') {
  on = !!on;
  const b = h('button.so.x-duplo' + cls + (icones[0] === icones[1] && !cls ? '.est' : ''), { type: 'button', onclick() { on = !on; por(); vira(nomes.join(), on); ao?.(on, b); } }, ic(icones[0]), ic(icones[1])), por = () => { b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', nomes[+on]); b.dataset.dica = nomes[+on]; }; por(); if (acabou(nomes.join(), !!on)) b.classList.add('virou'); b.por = x => { on = x; por(); }; return b;
}
export const info = t => h('button.x-info', { type: 'button', 'aria-label': t, 'data-dica': t, 'data-larga': 1 }, 'i');
const figura = i => typeof i === 'string' ? h('span.x-i', null, ic(i)) : i || null;
export const linha = (icone, nome, controle, { valor, dica } = {}) => h('div.x-l', null, figura(icone), h('span.x-t', null, h('b', null, nome, dica && info(dica)), valor && (typeof valor === 'string' ? h('small', null, valor) : valor)), h('span.x-c', null, ...[controle].flat().filter(Boolean)));
/* a mesma linha, que abre no lugar. valor: o resumo de como está */
/* com uma ou duas linhas dentro, não há o que dobrar: elas ficam à vista, no mesmo lugar */
const curta = l => l.length > 0 && l.length < 3 && l.every(e => e.matches?.('div.x-l'));
export function abre(icone, nome, valor, dentro, { aberta = false, dica, ao } = {}) {
  const tudo = [dentro].flat().filter(Boolean);
  if (curta(tudo)) { const [a] = tudo, n = a.querySelector('.x-t>b')?.textContent; const varias = tudo.length > 1; if (!varias && !a.querySelector('.x-i') && icone) a.prepend(figura(icone)); if (tudo.length === 1 && n !== nome && !a.querySelector('.x-t>small')) a.querySelector('.x-t')?.append(h('small', null, nome)); const el = h('div.x-junto' + (varias && icone ? '.com-i' : ''), null, varias && h('small.x-jt', null, icone && figura(icone), nome, dica && info(dica)), ...tudo); el.diz = () => {}; return el; }
  const v = h('small.x-v', null, valor), b = h('button.x-l', { type: 'button', 'aria-expanded': aberta, onclick() { const on = el.classList.toggle('aberta'); b.setAttribute('aria-expanded', on); miolo.toggleAttribute('inert', !on); ao?.(on); } }, figura(icone), h('span.x-t', null, h('b', null, nome), dica && h('small', null, dica)), v, ic('seta')), miolo = h('div.x-m', null, h('div', null, ...tudo));
  miolo.toggleAttribute('inert', !aberta); const el = h('div.x-a' + (aberta ? '.aberta' : ''), null, b, miolo); el.diz = t => { v.textContent = t; }; return el;
}
export const lista = (titulo, ...l) => h('section.x-z', null, titulo && h('h2', null, titulo), h('div.cartao.x-lista', null, ...l.flat().filter(Boolean)));
export const parte = (titulo, ...l) => h('section.x-z', null, titulo && (typeof titulo === 'string' ? h('h2', null, titulo) : titulo), ...l);
export const titulo = (nome, ...acoes) => h('div.x-tit', null, h('h2', null, nome), h('span', null, ...acoes));
/* lista que abre só para muita opção de texto: até quatro curtas ficam à vista, num toque */
const comValor = g => { Object.defineProperty(g, 'value', { get: () => g._v, set: v => { g._v = v; g._por?.(v); } }); return g; };
const poucas = l => l.length < 5 && l.every(x => !Array.isArray(x) || !x[2]) && l.reduce((s, x) => s + String(Array.isArray(x) ? x[1] : x).length, 0) < 38;
export const txt = (nome, valor, ao, dica = '') => h('input.x-txt', { type: 'text', value: valor, maxLength: 120, placeholder: dica, 'aria-label': nome, onchange: e => ao?.(e.target.value.trim()) });
/* o que entra no lugar de cada {campo} quando a frase aparece pronta */
export const EXEMPLO = { nome: 'Nina Prado', usuario: 'sualive', valor: 'R$ 25,00', pix: 'Pix', presente: 'Rosa', meses: '3', texto: 'essa foi no limite, vai de novo', curtidas: '5.000', link: 'tiktok.com/@sualive/live', jogador: 'sualive', quantidade: '3', moedas: '100' };
export const completa = (f, mais) => String(f).replace(/\{(\w+)\}/g, (m, k) => ({ ...EXEMPLO, ...mais })[k] ?? m);
export const inserir = (campo, l) => h('div.in-f', { role: 'group', 'aria-label': 'Pôr no texto' }, l.map(t => h('button', { type: 'button', onclick() { const c = campo.matches('input,textarea') ? campo : campo.querySelector('input,textarea'), p = c.selectionStart ?? c.value.length; c.value = c.value.slice(0, p) + t + c.value.slice(p); c.dispatchEvent(new Event('change')); c.focus(); } }, t)));
export const faixa = (nome, min, max, valor, un = '', ao, passo = 1) => { const o = h('output', null, String(valor).replace('.', ',') + un), i = h('input', { type: 'range', min, max, step: passo, value: valor, 'aria-label': nome, oninput: () => { o.textContent = i.value.replace('.', ',') + un; enche(); ao?.(+i.value); } }), enche = () => i.style.setProperty('--q', (i.value - min) / (max - min)); enche(); return h('span.x-fx', null, i, o); };
export const passo = (nome, valor, { min = 0, max = 1e6, de = 1, un = '', ao } = {}) => { const v = h('b', { 'aria-live': 'polite' }), por = n => { const sobe = n > valor; valor = Math.min(max, Math.max(min, n)); v.textContent = num(valor) + un; v.classList.remove('sobe', 'desce'); void v.offsetWidth; v.classList.add(sobe ? 'sobe' : 'desce'); ao?.(valor); }; v.textContent = num(valor) + un; return h('span.x-ps', { role: 'group', 'aria-label': nome }, soIcone('Tirar de ' + nome, 'menos', () => por(valor - de)), v, soIcone('Somar em ' + nome, 'mais', () => por(valor + de))); };
export const fichas = (nome, itens, valor, ao) => { const g = h('div.x-fi', { role: 'group', 'aria-label': nome }, itens.map(([v, n, i]) => h('button', { type: 'button', 'aria-pressed': v === valor, onclick() { g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); g._v = v; ao(v); } }, i && (typeof i === 'string' ? ic(i) : i), n))); g._v = valor; g._por = v => g.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', itens[i][0] === v)); return g; };
/* número que rola de um valor para o outro, dígito por dígito */
export function roda(valor = 0) {
  const e = h('b.x-roda'), por = n => { const t = num(n); e.setAttribute('aria-label', t); if (e.children.length !== t.length) { e.replaceChildren(...[...t].map(c => /\d/.test(c) ? h('i.x-d', { ariaHidden: 'true' }, h('i', null, ...'0123456789'.split('').map(d => h('i', null, d)))) : h('i.x-p', { ariaHidden: 'true' }, c))); void e.offsetWidth; } [...t].forEach((c, i) => e.children[i].style.setProperty('--n', c)); e.v = n; }; por(valor); e.por = por; return e;
}
/* gravar uma tecla: aperta e pronto, Esc desiste */
export const gravar = b => { const antes = b.textContent; b.textContent = 'Aperte…'; b.classList.add('ouve'); const sai = t => { b.textContent = t; b.classList.remove('ouve'); removeEventListener('keydown', f, true); }, f = e => { e.preventDefault(); e.stopPropagation(); if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return; e.key === 'Escape' ? sai(antes) : sai([e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.key.length === 1 ? e.key.toUpperCase() : e.key].filter(Boolean).join(' + ')); }; addEventListener('keydown', f, true); b.addEventListener('blur', () => b.classList.contains('ouve') && sai(antes), { once: true }); };
/* o que quase ninguém mexe fica guardado, sempre no fim da página, com o que tem dentro escrito */
export function maisAjustes(frase, ...secoes) {
  const quantas = secoes.reduce((s, e) => s + (e?.querySelectorAll?.('.x-l').length || 0), 0); if (quantas < 3) return h('div', null, ...secoes);
  const b = h('button.x-mais-b', { type: 'button', 'aria-expanded': 'false', onclick() { const on = el.classList.toggle('aberta'); b.setAttribute('aria-expanded', on); miolo.toggleAttribute('inert', !on); } }, h('span', null, h('b', null, 'Mais ajustes'), h('small', null, frase)), ic('seta')), miolo = h('div.x-m', { inert: true }, h('div', null, ...secoes)), el = h('section.x-mais', null, b, miolo); return el;
}
/* copiar: o elo vira um certo por um instante */
export const copia = (nome, ao, cls = '') => { const b = h('button.so.x-duplo.x-copia' + cls, { type: 'button', 'aria-label': nome, 'data-dica': nome, onclick() { ao(); b.classList.add('foi'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('foi'), 1500); } }, ic('link'), ic('certo')); return b; };
/* a lista à esquerda e o que foi escolhido à direita */
export function mestre({ itens, linhaDe, ficha, nova, vazio = 'Nada aqui ainda.', inicio, aoEscolher, criar = 'Criar' }) {
  let atual = inicio || itens[0]; const l = h('div.cartao.x-ml', { role: 'list' }), f = h('div.x-mf');
  const lista = () => l.replaceChildren(...itens.map(x => { const e = linhaDe(x, () => escolhe(x)); e.classList.add('x-it'); x === atual && e.setAttribute('aria-current', 'true'); return e; }), ...[nova && h('button.x-novo', { type: 'button', onclick() { atual = nova(); itens.includes(atual) || itens.unshift(atual); por(true); nasce(l.children[itens.indexOf(atual)] || l.firstChild); f.querySelector('.nome-g')?.select(); } }, ic('mais'), h('span', null, criar))].filter(Boolean));
  const por = anda => { if (!itens.includes(atual)) atual = itens[0]; aoEscolher?.(atual); lista(); const rola = l.closest('.pg')?.scrollTop, d = atual ? ficha(atual, por) : h('p.nada', null, vazio); f.replaceChildren(d); if (!anda && rola != null) l.closest('.pg').scrollTop = rola; anda && d.classList.add('x-entra'); };
  const escolhe = x => { atual = x; por(true); if (f.getBoundingClientRect().top > innerHeight - 120) f.scrollIntoView({ block: 'start', behavior: calmo() ? 'auto' : 'smooth' }); };
  por(); return { el: h('div.x-mestre', null, l, f), por, lista, escolhe, get atual() { return atual; }, tirar(x, { nome, mudou } = {}) { const i = itens.indexOf(x); itens.splice(i, 1); mudou?.(); if (atual === x) atual = itens[Math.min(i, itens.length - 1)]; por(true); avisar(`${nome || x.nome || x.palavra} foi apagado.`, () => { itens.splice(i, 0, x); mudou?.(); atual = x; por(true); }); } };
}
/* o que não dá para desfazer pede um segundo toque, com a consequência escrita */
export const confirma = (ancora, titulo, texto, rotulo, f) => flutua(ancora, h('div.x-sol', null, h('p', null, texto), botao(rotulo, null, () => { fecharSolta(true); f(); }, '.peq.peri')), { larg: 270, titulo });
/* o menu do botão direito: o mesmo do botão "…", curto, sempre nesta ordem e com estes nomes.
   Primeiro o que é só daquele item, depois Duplicar e Copiar link, e Apagar no fim. O que já é um botão à vista não se repete aqui. */
export const opcoes = ({ so = [], duplicar, link, apagar }) => [...so, duplicar && ['Duplicar', 'duplicar', duplicar], link && ['Copiar link', 'link', link], null, apagar && ['Apagar', 'lixo', apagar, { perigo: true }]];
export const comMais = (el, itens, nome, onde) => { const b = maisDe(itens, nome); b.removeAttribute('title'); b.dataset.dica = 'Mais ações'; (onde || el.querySelector('.x-c') || el).append(b); return comMenu(el, itens, nome); };
/* ---------- listas ---------- */
/* as listas que abrem: cada opção com o seu desenho, e a escolhida mostra o dela também fechada. Terceiro item: { foto, fotos, cor: [fundo, letra], icone, frase }.
   Sem suporte no navegador, fica só o nome */
const BASE = globalThis.CSS?.supports?.('appearance', 'base-select');
const figuraDe = d => !d ? null : d.fotos ? h('span.op-v', null, d.fotos.map(f => h('img', { src: f, alt: '' }))) : d.foto ? h('img.op-f', { src: d.foto, alt: '' }) : d.cor ? h('i.op-c', { style: `--a:${d.cor[0]};--b:${d.cor[1]}` }) : d.letra ? h('i.op-l', { style: '--c:' + d.letra[1] }, d.letra[0]) : d.icone ? ic(d.icone) : null;
function comFigura(s, l) { if (!BASE || !l.some(x => x[2])) return s; [...s.options].forEach((o, i) => { const [, n, d] = l[i]; o.replaceChildren(figuraDe(d) || h('i.op-n'), d?.frase ? h('span.op-t', null, h('b', null, n), h('small', null, d.frase)) : h('span', null, n)); if (d?.frase) o.setAttribute('aria-label', n); }); s.classList.add('rica'); s.prepend(h('button', { type: 'button' }, document.createElement('selectedcontent'))); return s; }
export const sel = (nome, itens, valor, ao) => { const l = itens.map(x => Array.isArray(x) ? x : [x, x]); return poucas(l) ? comValor(fichas(nome, l, valor, v => ao?.(v))) : comFigura(h('select.sel', { 'aria-label': nome, onchange: e => ao?.(e.target.value) }, l.map(([v, n]) => h('option', { value: v, selected: v === valor }, n))), l); };
/* escolher mais de um: cada toque liga ou desliga */
export const varios = (nome, itens, ligados, ao) => { const v = new Set(ligados), g = h('div.x-fi.varios', { role: 'group', 'aria-label': nome }, itens.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': v.has(k), onclick() { v.has(k) ? v.delete(k) : v.add(k); this.setAttribute('aria-pressed', v.has(k)); ao(itens.map(x => x[0]).filter(x => v.has(x))); } }, n))); return g; };
/* uma frase que a pessoa escreve: o campo cresce com o texto, e logo abaixo ela aparece pronta e inteira.
   antes: o que o app põe na frente, como o nome. campos: o que dá para pôr no texto. ouvir: a voz fala. */
export function frase(rotulo, valor, ao, { antes = '', dados, campos, ouvir, dica = '', lado, icone, max = 200, fica = ouvir ? 'Ela vai dizer' : 'Fica assim' } = {}) {
  const c = h('textarea.x-txt', { rows: 1, maxLength: max, placeholder: dica, 'aria-label': rotulo }), sai = h('span'), cresce = () => { if (globalThis.CSS?.supports?.('field-sizing', 'content')) return; c.style.height = 'auto'; c.style.height = c.scrollHeight + 'px'; };
  const por = () => { const q = completa(c.value.trim() || dica, typeof dados === 'function' ? dados() : dados); sai.replaceChildren(...[antes && h('b', null, antes + ' '), q].filter(Boolean)); cresce(); }; c.value = valor || ''; c.addEventListener('input', () => { por(); ao?.(c.value.trim()); }); c.addEventListener('change', () => { por(); ao?.(c.value.trim()); }); c.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  const achados = campos || [...new Set([...String(valor).matchAll(/\{\w+\}/g)].map(m => m[0]))], el = h('div.fr', null, h('div.fr-t', null, icone ? h('span.x-i', null, ic(icone)) : '', h('b', null, rotulo), lado || '', ouvir ? soIcone('Ouvir a frase', 'tocar', () => ouvir(sai.textContent)) : ''), c, h('div.fr-e', { 'aria-live': 'polite' }, h('small', null, fica), sai), achados.length ? inserir(c, achados) : ''); requestAnimationFrame(por); por(); el.campo = c; el.por = v => { c.value = v; por(); }; return el;
}
/* quanto tempo falta ou passou, a partir de uma hora do relógio. de(): os segundos de agora, ou null para parado */
export const relogioDe = (segundos, cls = '') => { const e = h('span.x-tempo' + cls), p = n => String(n).padStart(2, '0'), por = () => { const s = Math.max(0, Math.round(segundos() ?? 0)); e.textContent = s >= 3600 ? `${s / 3600 | 0}:${p((s / 60 | 0) % 60)}:${p(s % 60)}` : `${s / 60 | 0}:${p(s % 60)}`; }; por(); const t = setInterval(() => { if (!e.isConnected) { if (e._foi) clearInterval(t); return; } e._foi = 1; por(); }, 500); e.por = por; return e; };
/* uma tecla que vale com o jogo aberto: toca, aperta a combinação e pronto. Esc desiste, e o menu do botão tira.
   usada(t): de quem já é aquela tecla */
export function teclaDe(nome, valor, ao, { menos = '', usada = t => donoDaTecla(t, menos), livre = false } = {}) {
  let v = valor || '', ouve = false; const b = h('button.x-k', { type: 'button', onclick() { ouve = !ouve; por(); }, onblur() { if (ouve) { ouve = false; por(); } }, onkeydown(e) {
    if (e.key === 'Delete' && !ouve && v) { e.preventDefault(); return muda(''); } if (!ouve || e.key === 'Tab') return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { ouve = false; return por(); } const t = lerTecla(e); if (!t) return; const so = t.split('+');
    if (!livre && !/^(f\d+|num\d)$/.test(so.at(-1)) && !so.includes('ctrl') && !so.includes('alt')) return avisar('Junte Ctrl ou Alt. Sozinha, essa tecla pararia de funcionar no jogo e no chat.'); const q = t !== v && usada(t); if (q) return avisar(`${teclaTxt(t)} já é de ${q}.`); ouve = false; muda(t); } }), tira = soIcone('Tirar a tecla', 'fechar', () => muda(''), '.x-kt'), el = h('span.x-kk', null, b, tira);
  const muda = t => { v = t; por(); ao(t); }, por = () => { b.classList.toggle('ouve', ouve); b.classList.toggle('sem', !v && !ouve); b.textContent = ouve ? 'Aperte…' : v ? teclaTxt(v) : 'Tecla'; b.setAttribute('aria-label', `Tecla de ${nome}: ${v ? teclaTxt(v) : 'nenhuma'}. Trocar`); tira.hidden = !v || ouve; }; por(); el.por = t => { v = t; por(); }; return el;
}

/* um número que se troca no lugar: aceita só algarismos e volta ao de fábrica num toque */
export function numero(nome, valor, padrao, ao, min = 2, max = 1e8, un = '') {
  const i = h('input.mc-i', { type: 'text', inputMode: 'numeric', value: num(valor), 'aria-label': nome, onfocus() { this.select(); }, onkeydown(e) { if (e.key === 'Enter') this.blur(); }, onchange() { const v = +this.value.replace(/\D/g, ''); if (!(v >= min && v <= max)) { this.value = num(valor); return avisar(`Escolha um número de ${num(min)} a ${num(max)}.`); } ao(v); } });
  return h('span.mc-in', null, i, un && h('small', null, un), padrao != null && valor !== padrao && soIcone('Voltar a ' + num(padrao), 'desfazer', () => ao(padrao)));
}
/* o que recomeça a cada live e o que continua da anterior. É um ajuste só, à vista em Metas e em Configurações */
const SEGUEM = [['presentes', 'Presentes'], ['curtidas', 'Curtidas'], ['comentarios', 'Comentários'], ['seguidores', 'Seguidores'], ['compartilhamentos', 'Compartilhamentos'], ['metas', 'Metas']];
export const zerarLive = dica => { const A = K.ajustes, l = linha('desfazer', 'O que continua da anterior', varios('O que continua da live anterior', SEGUEM, lerConfig('local').seguem || [], v => gravarConfig('local', { ...lerConfig('local'), seguem: v })), { dica: 'Sem nada marcado, tudo começa do zero.' }); l.hidden = A.zerarLive === false; return [linha('aovivo', 'Zerar a cada live nova', chave(A.zerarLive !== false, v => { A.zerarLive = v; K.guardarAjustes(); l.hidden = !v; }, 'Zerar a cada live nova'), { dica }), l]; };
/* escolher uma pessoa: quem apareceu há pouco na live, ou qualquer @ */
export function escolhePessoa(ancora, ja, ao, nome = 'Escolher pessoa') {
  const limpa = v => v.trim().replace(/^@+/, '').slice(0, 40), igual = (a, b) => a.toLowerCase() === b.toLowerCase(), G = Voz.gente(), l = h('div.x-op'), campo = h('input.x-txt', { type: 'text', maxLength: 41, placeholder: '@ da pessoa', 'aria-label': nome, autocomplete: 'off', spellcheck: false, oninput: () => por() });
  const poe = (u, p) => { if (!u) return campo.focus(); if (ja().some(x => igual(x, u))) return avisar(`@${u} já está na lista.`); fecharSolta(true); ao(u, p); };
  const por = () => { const q = limpa(campo.value), b = semAcento(q), livres = G.filter(p => !ja().some(x => igual(x, p.usuario)) && semAcento(p.nome + ' ' + p.usuario).includes(b)).slice(0, 5); l.replaceChildren(...[q && !G.some(p => igual(p.usuario, q)) && h('button', { type: 'button', onclick: () => poe(q) }, ic('mais'), `Pôr @${q}`), livres.length && h('small.x-solta-t', null, 'Quem apareceu há pouco'), ...livres.map(p => h('button', { type: 'button', onclick: () => poe(p.usuario, p) }, rosto(p), h('span', null, p.nome, h('small', null, '@' + p.usuario))))].filter(Boolean)); }; por();
  flutua(ancora, h('form.x-sol', { onsubmit: e => { e.preventDefault(); poe(limpa(campo.value)); } }, campo, l), { larg: 250, titulo: nome }); campo.focus({ preventScroll: true });
}
/* quem pode: todo mundo ou só alguns. Em "só alguns", os grupos, o nível do clube e quem sempre pode. modos: [[id, nome]], com 'escolhidos' para só alguns */
const GRUPOS_Q = [['seguidores', 'Seguidores'], ['apoiadores', 'Quem mandou presente'], ['clube', 'Membros do clube'], ['assinantes', 'Super fãs e assinantes'], ['moderadores', 'Moderadores']], ANTIGOS_Q = { seguidores: ['seguidores', 'assinantes', 'moderadores'], apoiadores: ['apoiadores', 'moderadores'], assinantes: ['assinantes', 'moderadores'], moderadores: ['moderadores'] };
export function quemPode(nome, { modos = [['todos', 'Todo mundo'], ['escolhidos', 'Só alguns']], modo = 'todos', grupos, mudar, dica, aviso } = {}) {
  const velho = ANTIGOS_Q[modo], g = { pessoas: [], nivel: 1, moderadores: true, ...grupos }; g.pessoas = [...g.pessoas || []]; g.nivel ||= 1; if (velho) { for (const [id] of GRUPOS_Q) g[id] = velho.includes(id); g.pessoas = []; modo = 'escolhidos'; } if (!modos.some(m => m[0] === modo)) modo = modos[0][0];
  const resto = h('div.x-quem'), ps = h('span.tambem'), falta = h('p.dica.falta', null, 'Assim ninguém pode. Escolha pelo menos um grupo ou uma pessoa.'), nivel = linha(null, 'Nível mínimo do clube', passo('Nível mínimo do clube', g.nivel, { min: 1, max: 60, ao: v => { g.nivel = v; grava(); } })), ver = () => { resto.hidden = modo !== 'escolhidos'; nivel.hidden = !g.clube; falta.hidden = GRUPOS_Q.some(([k]) => g[k]) || g.pessoas.length > 0; }, grava = () => { ver(); mudar?.(modo, structuredClone(g)); };
  const porP = () => ps.replaceChildren(...g.pessoas.map(n => h('span.faz', null, '@' + n, soIcone('Tirar @' + n, 'fechar', () => { g.pessoas.splice(g.pessoas.indexOf(n), 1); porP(); grava(); }))), soIcone('Pôr uma pessoa que sempre pode', 'mais', e => escolhePessoa(e.currentTarget, () => g.pessoas, n => { g.pessoas.push(n); porP(); grava(); }, 'Quem sempre pode'))); porP();
  resto.append(...[varios('Quais grupos', GRUPOS_Q, GRUPOS_Q.map(x => x[0]).filter(k => g[k]), l => { for (const [k] of GRUPOS_Q) g[k] = l.includes(k); grava(); }), falta, nivel, linha(null, 'Sempre pode', ps), aviso && h('p.dica', null, aviso)].filter(Boolean)); ver();
  return h('div.x-qm', null, linha('usuarios', nome, fichas(nome, modos.map(m => m.slice(0, 2)), modo, v => { modo = v; grava(); }), { dica }), resto);
}

/* ---------- os overlays da pessoa ---------- */
export const mod = t => K.MOD[t], meus = () => K.meus().filter(o => !o.solto), salvar = () => { K.salvarMeus(); mudou(); };
const quemOuve = new Set(); let avisa = 0; export const aoMudar = f => { quemOuve.add(f); return () => quemOuve.delete(f); }, mudou = () => { clearTimeout(avisa); avisa = setTimeout(() => quemOuve.forEach(f => f()), 0); };
/* quem ouve e saiu da página se despede sozinho */
export const enquanto = (el, liga) => { let foi = false; const larga = liga(() => { if (el.isConnected) foi = true; else if (foi) { larga(); return false; } return true; }); requestAnimationFrame(() => { foi ||= el.isConnected; }); return el; };
/* o Metálico dos presentes e rankings já existia desenhado peça a peça: aqui ele é só mais um visual, chamado 'metal' */
export const visualDe = o => estaAparte(mod(o.tipo), o) ? 'metal' : o.estilo, nomeVisual = o => nomeEstilo(mod(o.tipo), o) || '';
export const visuaisDe = t => { const m = mod(t), l = Object.entries(m.estilos).filter(([k]) => !(k === 'metalico' && m.aparte)).map(([k, e]) => { const p = padroes(m, k); return [k, e.nome, p.fundo || '#20242c', p.cor || '#888']; }); return m.aparte ? [['metal', m.aparte.nome, '#3a2c12', '#ffd64f'], ...l] : l; };
export const vestir = (o, k) => { const m = mod(o.tipo); return k === 'metal' ? vestirAparte(m, o, Math.max(0, qualAparte(m, o))) : vestirTema(m, o, k); };
/* um overlay que ainda não está na tela, no visual com que nasce */
export const novoDe = (tipo, visual, opcoes) => { const m = mod(tipo), o = { tipo, estilo: Object.keys(m.estilos)[0], opcoes: { ...m.novo } }; vestir(o, visual || visuaisDe(tipo)[0][0]); Object.assign(o.opcoes, opcoes); return o; };
/* guardar uma opção só quando ela é diferente do que o visual já traz */
export const poe = (o, id, v) => { o.opcoes ||= {}; const d = padroes(mod(o.tipo), o.estilo)[id]; v === d && id !== 'letra' ? delete o.opcoes[id] : o.opcoes[id] = v; };
export const valores = o => valoresDe(mod(o.tipo), o.estilo, o.opcoes || {});
export const adicionar = (o, naTela = true) => { const n = K.adicionar(o, naTela); mudou(); return n; };
export const apagar = (o, depois) => K.apagarOverlay(o, () => { mudou(); depois?.(); });
export const duplicar = o => { const n = K.adicionar(o, o.na_tela); n.nome = K.nomeLivre(o.nome); salvar(); avisar(`${n.nome} foi criado.`, () => { K.trocarMeus(K.meus().filter(x => x !== n)); mudou(); }); return n; };
export const copiarLink = o => K.copiarDe(o), copiar = (url, t) => K.copiar(url, t), medida = o => K.medida(o), deitada = () => !!K.ajustes.deitada, tamanhoTxt = o => K.medida(o).join(' × '), assuntoDe = t => ASSUNTO[t];
/* o que todo overlay tem no botão direito */
export const menuDoOverlay = (o, so = [], depois) => opcoes({ so: [...so, [o.na_tela ? 'Esconder da tela' : 'Mostrar na tela', o.na_tela ? 'semolho' : 'olho', () => { o.na_tela = !o.na_tela; salvar(); depois?.(); }]], duplicar: () => { duplicar(o); depois?.(); }, link: () => copiarLink(o), apagar: () => apagar(o, depois) });

/* ---------- prévias ---------- */
/* a janela de configurar junta as que nasceram nela, para soltar todas ao fechar */
let colhe = null; export const colher = s => { const antes = colhe; colhe = s; return antes; };
/* uma foto do overlay; muda(o) troca o que ela mostra */
export const foto = (o, op) => { const v = K.faixaDe({ id: 'm', ...o }, '', { lista: true, live: false, folga: .9, max: 1, ...op }); colhe?.add(v); return v; };
/* a prévia grande: o overlay de verdade, andando, e com som nos testes. Com o ultra leve ela é uma foto com o botão de ver animado */
export function palco(o, op = {}) {
  const v = K.faixaDe({ id: 'pg', ...o }, '', { folga: .86, max: 1.6, som: true, live: true, palco: true, viva: true, ...op }); colhe?.add(v); const el = h('div.palco-g', null, v.el, K.ajustes.ultra && h('button.ver-an', { type: 'button', onclick: () => v.solta() }, h('span', null, ic('tocar'), 'Ver animado'))); return Object.assign(Object.create(v, { palco: { value: el } }), { v, muda: x => v.mudar({ id: 'pg', ...x, opcoes: { ...x.opcoes } }) });
}
export const fundos = () => troca('Fundo das prévias', [['jogo', 'Jogo'], ['camera', 'Câmera'], ['vazio', 'Vazio']], K.ajustes.fundo, v => { document.querySelectorAll('.cena').forEach(c => { c.classList.remove('c-jogo', 'c-camera', 'c-vazio'); c.classList.add('c-' + v); }); K.ajustes.fundo = v; K.guardarAjustes(); });
/* o formato se escolhe olhando: cada foto é o próprio overlay naquele formato, lado a lado */
export function formas(o, x, atual, ao) {
  /* dois formatos com o mesmo começo de nome ficam com o que muda entre eles: "No palco" e "Em faixa" */
  const corta = n => n.split(/[:,(]/)[0].trim(), nomes = x.itens.map(y => corta(y[1])), curtoDe = n => { const c = corta(n), r = n.slice(c.length).replace(/^[:,(\s]+|\)$/g, ''); return r && nomes.filter(y => y === c).length > 1 ? r[0].toUpperCase() + r.slice(1) : c; };
  const dele = k => ({ tipo: o.tipo, estilo: o.estilo, opcoes: { ...o.opcoes, [x.id]: k, parado: true } }), fs = [], g = h('div.tiras-j.fm-g', { role: 'group', 'aria-label': x.nome }, x.itens.filter(y => !x.foraDaLista?.includes(y[0]) || y[0] === atual).map(([k, n]) => { const v = foto(dele(k), { semBotao: true }), curto = curtoDe(n); fs.push([k, v]); return h('button', { type: 'button', 'data-k': k, 'aria-pressed': k === atual, 'aria-label': n, 'data-dica': curto === n ? '' : n, onclick() { marca(g, b => b === this); ao(k); } }, v.el, h('span', null, curto)); })); beirada(g); g.refaz = () => fs.forEach(([k, v]) => v.mudar({ id: 'm', ...dele(k) })); return g;
}
/* os tons do Metálico: mudam só a cor do metal, e o resto fica como está */
const TONS = { Ouro: '#ffd64f', Fogo: '#ff7a1f', Gelo: '#8fdcff', Rosa: '#ff8fc4', Prata: '#cfd9e9', 'Cores suas': 'conic-gradient(#ff5d6c,#ffd64f,#62e3a0,#6cc4f5,#b48cff,#ff5d6c)', 'Ouro, prata e bronze': 'linear-gradient(135deg,#ffd64f 0 40%,#cfd9e9 40% 70%,#f0a066 70%)' };
export const tonsDe = (o, ao) => { const m = mod(o.tipo), tom = qualAparte(m, o); return h('div.ed-pa', { role: 'group', 'aria-label': 'Cor do ' + m.aparte.nome }, m.aparte.itens.map(([n, op], i) => h('button', { type: 'button', 'aria-pressed': i === tom, onclick() { const g = { ...o.opcoes }; vestirAparte(m, o, i); for (const k in g) if (!(k in op) && !(k in m.aparte.liga)) o.opcoes[k] = g[k]; ao(); } }, h('i', null, h('b', { style: 'background:' + TONS[n] })), h('span', null, n)))); };
/* os visuais na lateral: a cor de cada um com o nome, e o que está em uso sempre à vista */
const ROLOU = {};
export function visuais(o, ao) {
  const t = o.tipo, atual = visualDe(o), g = h('div.vs-g', { role: 'group', 'aria-label': 'Visual' }, visuaisDe(t).map(([k, n, a, b]) => h('button', { type: 'button', 'aria-pressed': k === atual, onclick() { marca(g, y => y === this); ao(k); } }, h('i' + (k === 'metal' ? '.mt' : ''), { style: `--a:${a};--b:${b}` }), n))); beirada(g);
  g.addEventListener('scroll', () => { ROLOU[t] = g.scrollLeft; }, { passive: true }); requestAnimationFrame(() => { if (ROLOU[t]) g.scrollLeft = ROLOU[t]; const e = g.querySelector('[aria-pressed=true]'); if (e && (e.offsetLeft < g.scrollLeft + 8 || e.offsetLeft + e.offsetWidth > g.scrollLeft + g.clientWidth - 8)) g.scrollLeft = e.offsetLeft - 40; }); return h('div.x-fo', null, h('small', null, 'Visual'), g);
}
/* o formato do overlay à vista, sem abrir Configurar. O Metálico é um desenho só, sem outros formatos: no lugar ficam os tons dele */
export function formatos(o, ao) {
  const m = mod(o.tipo); if (estaAparte(m, o)) return h('div.x-fo', null, h('small', null, 'Cor do ' + m.aparte.nome), tonsDe(o, ao));
  const val = valores(o), x = opcoesDe(m).find(y => y.id === 'formato' && y.tipo === 'escolha' && !y.oculta && (!y.se || y.se(val))); return !x || x.itens.length > 12 ? '' : h('div.x-fo', null, h('small', null, 'Formato'), formas(o, x, val.formato, k => { poe(o, 'formato', k); ao(); }));
}
/* começar a contagem do zero só neste overlay, pelo botão ou no meio do jogo por uma tecla */
const CONTA = 'ranking tops curtidores mvp destaques melhorpresente melhorsequencia mural presentescombinados metapresente ultimo sequencia duelo meta metaviva contagem placar numeros pote'.split(' ');
export const contaAlgo = t => CONTA.includes(t);
export const zerarDe = o => [h('p.dica', null, 'Este overlay volta a contar do zero. Os outros continuam como estão.'), botao('Reiniciar agora', 'refazer', () => { fecharSolta(); acao('overlay_zerar', { id: o.id }).then(() => avisar(`${o.nome} recomeçou do zero.`), e => avisar(e.message)); }, '.peq.forte'), linha(null, 'Tecla', teclaDe('reiniciar ' + o.nome, o.teclas?.zerar, t => { (o.teclas ||= {}).zerar = t; salvar(); }, { menos: 'o:' + o.id + ':zerar' }))];
export const reiniciar = o => soIcone('Reiniciar ' + o.nome, 'refazer', e => flutua(e.currentTarget, h('div.x-sol', null, ...zerarDe(o)), { larg: 250, titulo: 'Reiniciar' }));

/* ---------- o overlay do assunto, sempre à direita: prévia, visual e ações em ícones ---------- */
export function aoLado(tipos, { opcoes: op, testes } = {}) {
  tipos = tipos.filter(mod); const dele = () => meus().filter(o => tipos.includes(o.tipo)); let o = dele().find(x => x.na_tela) || dele()[0], t = o?.tipo || tipos[0]; const el = h('aside.cfg-d.x-lado', { 'aria-label': 'Como a live vê' }), miolo = h('div.x-lado-m'), abas = h('div.x-abas.x-lado-a', { role: 'group', 'aria-label': 'Overlays deste assunto' }), soltos = {}, atual = () => o || (soltos[t] ||= novoDe(t)), visto = () => { const a = atual(); return { tipo: a.tipo, estilo: a.estilo, opcoes: { ...a.opcoes, ...op?.(t) } }; };
  let v = palco(visto()); const vaga = h('div', null, v.palco), refaz = troca => { if (troca) { v.largar(); v = palco(visto()); vaga.replaceChildren(v.palco); } else v.muda(visto()); }, guarda = () => { if (o) salvar(); refaz(); };
  const por = k => { const n = adicionar(soltos[k] || novoDe(k)); delete soltos[k]; const troca = n.tipo !== t; o = n; t = k; pinta(); refaz(troca); avisar(`${n.nome} está na sua tela.`, () => apagar(n)); }, mais = botao('Pôr outro na tela', 'mais', () => tipos.length < 2 ? por(tipos[0]) : flutua(mais, h('div.x-op', null, tipos.map(k => h('button', { type: 'button', onclick() { fecharSolta(); por(k); } }, h('span', null, mod(k).nome)))), { larg: 220, titulo: 'Pôr na tela' }), '.peq.fraco.x-outro'); if (tipos.length > 1) mais.setAttribute('aria-haspopup', 'dialog');
  const pinta = () => { const l = dele(); if (o && !l.includes(o)) { const era = t; o = l.find(x => x.tipo === t) || l[0]; if (o) t = o.tipo; refaz(era !== t); } abas.replaceChildren(...l.map(x => h('button', { type: 'button', 'aria-pressed': x === o, onclick() { const era = t; o = x; t = x.tipo; pinta(); refaz(era !== t); } }, x.nome))); abas.hidden = l.length < 2; const a = atual(), nome = o?.nome || mod(t).nome, tam = h('small', { title: 'Largura e altura da fonte Navegador no OBS' }, tamanhoTxt(a));
    miolo.replaceChildren(...[h('div.x-dono', null, h('b', null, nome, tam), o ? h('label.x-nt', null, 'Na tela', chave(o.na_tela, s => { o.na_tela = s; salvar(); }, 'Mostrar ' + nome + ' na tela')) : botao('Pôr na tela', 'mais', () => por(t), '.peq')), o && h('div.x-dono-a', null, botao('Configurar', 'config', () => ir('editar/' + o.id), '.peq'), botao('Copiar link', 'link', () => copiarLink(o), '.peq'), h('b.vao'), contaAlgo(o.tipo) && reiniciar(o), maisDe(() => menuDoOverlay(o), o.nome)), o?.tipo === 'revezar' ? '' : visuais(a, k => { vestir(a, k); guarda(); pinta(); }), formatos(a, () => { guarda(); pinta(); }), testes?.(v, t, o), tipos.length > 1 || o ? mais : ''].filter(Boolean)); };
  beirada(abas); pinta(); enquanto(el, vivo => { const larga = aoMudar(() => vivo() && pinta()); return larga; }); el.append(vaga, abas, miolo); Object.defineProperties(el, { previa: { get: () => v }, overlay: { get: () => o } }); return Object.assign(el, { refaz: pinta, pinta: () => refaz(), escolhe(x) { const era = t; o = dele().find(k => k.tipo === x); t = x; pinta(); refaz(era !== t); } });
}
/* lista que acompanha os overlays da pessoa sem refazer o que já está na tela */
export function listaViva(g, quais, fazer, vazio) {
  const nos = new Map(), por = () => { const l = quais(), ids = new Set(l.map(o => o.id)); for (const [id, e] of nos) if (!ids.has(id)) { e.remove(); e._solta?.(); nos.delete(id); } l.forEach((o, i) => { let e = nos.get(o.id); if (e && e._tipo !== o.tipo) { e.remove(); e._solta?.(); nos.delete(o.id); e = null; } if (!e) { nos.set(o.id, e = fazer(o)); e._tipo = o.tipo; g.isConnected && nasce(e); } else e._refaz?.(o); if (g.children[i] !== e) g.insertBefore(e, g.children[i] || null); }); if (vazio) vazio.hidden = l.length > 0; };
  por(); return enquanto(g, vivo => aoMudar(() => vivo() && por()));
}
/* o cartão de um overlay: nome, prévia, visuais e botões, sempre no mesmo lugar */
export function cartaoOverlay(o) {
  const nome = h('h3', null, o.nome), frase = h('p', null, mod(o.tipo).resumo || mod(o.tipo).nome), v = foto(o, { folga: .88, max: 1 }), cores = h('div'), tam = h('small'), acoes = h('div.pe-a'), acts = () => menuDoOverlay(o), liga = chave(o.na_tela, s => { o.na_tela = s; salvar(); }, 'Mostrar ' + o.nome + ' na tela'); let visto = '';
  const el = h('article.cartao.ov', { 'data-id': o.id }, h('div.mo', null, h('span.mo-i', null, ic(GRUPOS[ASSUNTO[o.tipo]]?.[1] || 'tela')), h('div.mo-t', null, nome, frase), h('div.mo-a', null, liga, soIcone('Configurar ' + o.nome, 'config', () => ir('editar/' + o.id)))), h('div.palco-m', null, v.el), h('div.pe', null, cores, acoes));
  acoes.append(tam, ...[contaAlgo(o.tipo) && reiniciar(o), copia('Copiar o link para o OBS', () => copiarLink(o))].filter(Boolean)); comMais(el, acts, o.nome, acoes);
  el._refaz = () => { nome.textContent = o.nome; el.classList.toggle('desligada', !o.na_tela); liga.querySelector('input').checked = !!o.na_tela; tam.textContent = tamanhoTxt(o); const k = JSON.stringify([o.estilo, o.opcoes]); if (k === visto) return; if (visto) v.mudar({ id: 'm', ...o, opcoes: { ...o.opcoes } }); visto = k; cores.replaceChildren(o.tipo === 'revezar' ? '' : visuais(o, x => { vestir(o, x); salvar(); })); }; el._refaz(); el._solta = () => v.largar(); return el;
}
/* em que overlays isto aparece: nome, ligar e configurar, e o botão de pôr em outro lugar */
export function ondeAparece(tipos, { titulo: t = 'Aparece em' } = {}) {
  tipos = tipos.filter(mod); const l = h('div.cartao.x-lista.onde'), por = () => { const q = meus().filter(o => tipos.includes(o.tipo)), b = h('button.x-novo', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => flutua(b, h('div.x-op', null, tipos.map(k => h('button', { type: 'button', onclick() { fecharSolta(); const x = adicionar(novoDe(k)); avisar(`${x.nome} está na sua tela.`, () => apagar(x)); } }, h('span', null, mod(k).nome)))), { larg: 240, titulo: 'Pôr na tela' }) }, ic('mais'), h('span', null, q.length ? 'Mostrar em outro lugar' : 'Mostrar na tela'));
    l.replaceChildren(...q.map(o => h('div.x-l', null, h('span.x-t', null, h('b', null, o.nome)), h('span.x-c', null, soIcone('Configurar ' + o.nome, 'config', () => ir('editar/' + o.id)), copia('Copiar o link de ' + o.nome, () => copiarLink(o)), chave(o.na_tela, s => { o.na_tela = s; salvar(); }, 'Mostrar ' + o.nome + ' na tela')))), b); }; por(); return enquanto(parte(t, l), vivo => aoMudar(() => vivo() && por()));
}
/* a linha de cima de cada página: o que está ligado agora e o próximo passo. f devolve [ligado, frase, próximo passo] */
export function situacao(f) { const el = h('p.situ', { role: 'status' }); el.por = () => { const [on, t, passo] = f(), k = !!on + t + (passo || ''); if (el._k === k) return; el._k = k; el.replaceChildren(h('i' + (on ? '.on' : '')), h('b', null, t), passo ? h('span', null, passo) : ''); }; el.por(); return el; }
/* refaz só quando o que aparece mudou */
export const seMudou = (e, k, f) => { k = JSON.stringify(k); if (e._k === k) return false; e._k = k; e.replaceChildren(...[f()].flat().filter(Boolean)); return true; };
/* um pedido ao motor: se ele recusar, o motivo aparece */
export const tenta = (f, bom) => async () => { try { await f(); if (bom) avisar(bom); return true; } catch (e) { avisar(e?.message || 'Não deu certo. Tente de novo.'); return false; } };
/* ouvir o motor enquanto a página existe */
export const escutando = (el, escutar, f) => enquanto(el, vivo => escutar(() => vivo() && f()));
/* o volume geral, igual em todo lugar */
export const volumeGeral = () => linha('volume', 'Volume geral', faixa('Volume geral', 0, 100, K.ajustes.volume, '%', v => { K.ajustes.volume = v; K.guardarAjustes(); }));
/* vários pontos de ajuda: some com o valor e some com a linha */
export const some = (el, v) => { el.hidden = !v; return el; };
