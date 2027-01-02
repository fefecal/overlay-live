import { figuras } from './figura.js';
import { opcoesBrilho, brilhar } from './brilho.js';
import { vigiar } from './mimo-anim.js';
import { FAMILIAS, ANTES } from './familias.js';
import { opcoesEfeito, chaveDe, temEfeito } from './efeitos.js';
/* Um overlay da galeria, igual no OBS e nas prévias do painel. O módulo (overlays/{tipo}.js) só diz:
     nome, grupo, tamanho: [largura, altura], usa: [assuntos do motor]
     estilos: { id: { nome, opcoes: { padrões deste estilo } } }
     opcoes: [{ id, nome, tipo, padrao, css, unidade, itens, min, max, refaz }]
     criar(c) -> nó     pintar(no, c)     alerta(no, c, a)     evento(no, c, e)     segundo(no, c)
   Cada peça vive em um shadow root: o CSS de um overlay não encosta no de outro. */
export const h = (tag, props, ...filhos) => {
  const [t, ...cls] = tag.split('.'), n = document.createElement(t || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const k in props) k.startsWith('on') ? n.addEventListener(k.slice(2), props[k]) : k in n ? n[k] = props[k] : n.setAttribute(k, props[k]);
  n.append(...filhos.flat().filter(f => f != null && f !== false)); return n;
};
/* Barra que se completa: o desenho fica inteiro, do tamanho do trilho, e só aparece até o valor. Nada estica, nem na subida nem na descida.
   No Fliperama e no Tático ela acende e apaga um bloco inteiro por vez; no Estádio a ponta é cortada na diagonal.
   op.pe: de pé, enche de baixo para cima. op.liso: sem blocos nem corte. op.bloco: [menor, maior, vão] em px, para quem não é tema. */
const BLOCOS = { 'e-pixel': [16, 28, 4], 'e-tatico': [8, 13, 3] };
function moldeDaBarra(e, { pe, bloco } = {}) {
  const R = e.getRootNode(), tema = (R.querySelector?.('.peca') || R.firstElementChild)?.classList, r = bloco || (tema && Object.entries(BLOCOS).find(([k]) => tema.contains(k))?.[1]), torta = !pe && tema?.contains('e-estadio');
  if (!r && !torta) return {}; const pai = e.parentElement, l = pe ? pai.clientHeight : pai.clientWidth, lado = pe ? 'height' : 'width';
  if (l && e._l !== l) { e._l = l; e.style[lado] = ''; const L = pe ? e.offsetHeight : e.offsetWidth; e._n = 0; e._c = torta ? Math.min(40, e.offsetHeight * .46) / L * 100 : 0;
    if (r) { let melhor = 1e9; for (let b = r[1]; b >= r[0]; b--) { const n = Math.floor((L + r[2]) / b), sobra = L + r[2] - n * b; if (n > 1 && sobra < melhor) { melhor = sobra; e._n = n; e._b = b; } } if (e._n) { e._t = e._n * e._b - r[2]; e.style[lado] = e._t + 'px'; e.style.setProperty('--bl', e._b + 'px'); e.style.setProperty('--vao', r[2] + 'px'); } } }
  return { espera: !l, n: l && e._n, b: e._b, t: e._t, c: e._c };
}
const emBlocos = (q, n) => q <= 0 ? 0 : q >= 1 ? n : Math.min(n - 1, Math.max(1, Math.round(q * n)));
function recorte(m, q, pe) {
  q = Math.max(0, Math.min(1, q || 0)); if (m.c) { const x = q * 100; return `polygon(0% 0%, ${x}% 0%, ${q >= 1 ? 100 : Math.max(0, x - m.c)}% 100%, 0% 100%)`; }
  const resto = m.n ? (q >= 1 ? 0 : m.t - emBlocos(q, m.n) * m.b + (q > 0 ? 1.5 : 0)) + 'px' : (1 - q) * 100 + '%'; return pe ? `inset(${resto} 0px 0px 0px round var(--re,0px))` : `inset(0px ${resto} 0px 0px round var(--re,0px))`;
}
export function encher(e, q, op = {}) {
  if (!e) return; const m = op.liso ? {} : moldeDaBarra(e, op), c = recorte(m, q, op.pe); if (e._r === c) return; /* os temas desenhados põem um enfeite na ponta */ if (e.closest('.tx')) e.parentElement?.style.setProperty('--qb', Math.max(0, Math.min(1, q || 0)).toFixed(4));
  /* ainda fora da página: não dá para medir os blocos; acerta sozinha quando aparecer */
  if (m.espera) { e._q = [q, op]; if (!e._ro) { e._ro = new ResizeObserver(() => { if (e.parentElement?.clientWidth) { e._ro.disconnect(); e._ro = null; e._seco = 1; encher(e, ...e._q); } }); e._ro.observe(e.parentElement); } }
  /* já deu para medir: a espera antiga acabou, senão ela voltaria a barra para o valor velho */
  else if (e._ro) { e._ro.disconnect(); e._ro = null; e._seco = 1; }
  if (e._seco && !m.espera) { e._seco = 0; e.style.transitionDuration = '0s'; e.style.transitionDelay = '0s'; e._r = c; e.style.clipPath = c; e.offsetWidth; requestAnimationFrame(() => { e.style.transitionDuration = e.style.transitionDelay = ''; }); return; }
  if (m.n && e._r) { const ja = (m.t - parseFloat(getComputedStyle(e).clipPath.replace(/^inset\(/, '').split(' ')[op.pe ? 0 : 1])) / m.b, k = Math.max(1, Math.round(Math.abs(emBlocos(Math.min(1, q || 0), m.n) - ja))); e.style.transitionTimingFunction = `steps(${k},start)`; e.style.transitionDuration = Math.max(160, Math.min(1000, k * 70)) + 'ms'; }
  e._r = c; e.style.clipPath = c;
}
/* a mesma barra andando sozinha, de um valor a outro (tempo que acaba, nível que sobe) */
export function encherAos(e, de, ate, tempo, op = {}) {
  const m = moldeDaBarra(e, op); e.style.transition = 'none'; return e.animate([{ clipPath: recorte(m, de, op.pe) }, { clipPath: recorte(m, ate, op.pe) }], { ...tempo, ...m.n && { easing: `steps(${Math.max(1, Math.abs(emBlocos(ate, m.n) - emBlocos(de, m.n)))},end)` } });
}
export const num = n => Math.round(n || 0).toLocaleString('pt-BR');
export const curto = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : n >= 1e4 ? (n / 1e3).toFixed(1).replace('.0', '').replace('.', ',') + ' mil' : num(n);
export const relogio = s => { s = Math.max(0, Math.ceil(s)); const p = n => String(n).padStart(2, '0'), H = s / 3600 | 0; return (H ? H + ':' + p((s / 60 | 0) % 60) : (s / 60 | 0)) + ':' + p(s % 60); };
/* aparece e some com calma, sem sair do OBS. Devolve se a peça está à vista */
export const aVista = (n, sim) => {
  if (sim) { if (n._indo) { n._indo.cancel(); n._indo = null; n.hidden = true; } if (n.hidden && n._pronta) n.animate([{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' }); n.hidden = false; }
  else if (!n._pronta) n.hidden = true;
  else if (!n.hidden && !n._indo) { const a = n._indo = n.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 24px' }], { duration: 420, easing: 'ease-in', fill: 'forwards' }); a.onfinish = () => { if (n._indo !== a) return; n._indo = null; n.hidden = true; a.cancel(); }; }
  n._pronta = true; return !!sim;
};
export const txt = (raiz, q, s) => { const e = raiz.querySelector(q); s = String(s ?? ''); if (e && e.textContent !== s) e.textContent = s; };
export const imagem = (src, cls) => { const i = h('img.' + cls, { alt: '', decoding: 'async', draggable: false }); i.onerror = () => { const r = figuras.reserva(src); if (!r || i._foi) return i.remove(); figuras.usadas++; i._foi = true; i.src = r; }; i.src = src; return i; };
export function foto(nome, url) { return h('span.foto', null, h('span.inicial', null, [...(nome || '?').replace(/^[@_.\s]+/, '')][0]?.toUpperCase() || '?'), url && imagem(url, 'rosto')); }
export const trocarFoto = (raiz, q, p) => { const e = raiz.querySelector(q), k = (p?.nome || '') + (p?.foto || ''); if (e._k !== k) { e._k = k; e.replaceChildren(foto(p?.nome, p?.foto)); } };
const NOMES = {"Rose": "Rosa", "Ice Cream Cone": "Sorvete", "Heart Me": "Coração pra mim", "Finger Heart": "Coração com os dedos", "Rosa": "Rosa cor-de-rosa", "Friendship Necklace": "Colar da amizade", "Doughnut": "Rosquinha", "Cap": "Boné", "Hat and Mustache": "Chapéu e bigode", "Little Crown": "Coroinha", "Paper Crane": "Tsuru", "Confetti": "Confete", "Hand Heart": "Mãos de coração", "Mishka Bear": "Urso Mishka", "Sunglasses": "Óculos de sol", "Boxing Gloves": "Luvas de boxe", "Money Gun": "Pistola de dinheiro", "Gem Gun": "Pistola de joias", "Swan": "Cisne", "Train": "Trem", "Galaxy": "Galáxia", "Fireworks": "Fogos", "Pumpkin Carriage": "Carruagem", "Star of Red Carpet": "Estrela do tapete", "Cooper Flies Home": "Cooper volta para casa", "Whale Diving": "Mergulho da baleia", "Motorcycle": "Moto", "Meteor Shower": "Chuva de meteoros", "Private Jet": "Jato", "Sports Car": "Carro esportivo", "Unicorn Fantasy": "Unicórnio", "Wolf": "Lobo", "Star Throne": "Trono de estrelas", "Interstellar": "Interestelar", "Fly Love": "Voo do amor", "TikTok Shuttle": "Ônibus espacial", "Castle Fantasy": "Castelo", "Phoenix": "Fênix", "Dragon Flame": "Dragão", "Lion": "Leão", "Leon and Lion": "Leon e o leão", "Thunder Falcon": "Falcão do trovão", "Pegasus": "Pégaso", "TikTok Universe": "Universo TikTok"};
/* o valor de um Pix como a pessoa escolheu ver; o motor escreve igual */
export const valorPix = (c, reais) => !c.mostra_valor || !(reais > 0) ? '' : (c.mostra_simbolo ? 'R$ ' : '') + Number(reais).toLocaleString('pt-BR', { minimumFractionDigits: reais % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const nomePresente = p => NOMES[p] || p || '';
/* o catálogo pode trazer o nome em inglês ou já traduzido (Lion ou Leão): vale qualquer um dos dois */
export const acharPresente = (catalogo, nome) => catalogo?.find(x => x.nome === nome) || catalogo?.find(x => nomePresente(x.nome) === nomePresente(nome));

const folhas = new Map(), modulos = new Map();
/* os tipos já lidos, para quem monta outros overlays por dentro não precisar esperar */
export const pronto = new Map();
const folha = nome => { if (!folhas.has(nome)) folhas.set(nome, fetch(`/overlays/${nome}.css`).then(r => r.ok ? r.text() : '').then(css => { const s = new CSSStyleSheet(); s.replaceSync(css); s.texto = css; return s; })); return folhas.get(nome); };
/* para a foto: traz o tema antes de montar. Se ele chega depois do relógio adiantado, a entrada que o tema anima recomeça, e a foto sai com o overlay ainda entrando */
export const temaPronto = (estilo, o) => { const t = FAMILIAS[estilo], ef = temEfeito(o); return Promise.all([t?.tinta && folha('tema-tinta'), t?.folha && folha(t.folha), ef && folha('efeitos'), (t?.tinta || ef) && import(t?.refeito ? '/tinta-refeitos.js' : '/tinta.js')]).catch(() => {}); };
/* folha própria de um tema (FAMILIAS[x].folha): só é lida quando alguém usa o tema */
export const registrarFolha = (nome, css) => { const s = new CSSStyleSheet(); s.replaceSync(css); s.texto = css; folhas.set(nome, Promise.resolve(s)); };
export const registrar = (tipo, mod, css) => pronto.set(tipo, mod) && modulos.set(tipo, Promise.resolve(Object.assign(mod, { folhas: css.map(t => { const s = new CSSStyleSheet(); s.replaceSync(t); s.texto = t; return s; }) }))); // para o pacote de um arquivo só
export function carregar(tipo) { // uma vez por tipo, mesmo com dez peças iguais
  if (!modulos.has(tipo)) modulos.set(tipo, Promise.all([import(`/overlays/${tipo}.js`), folha('comum')]).then(async ([m, comum]) => { m.default.folhas = [comum, await folha(m.default.folha || tipo)]; pronto.set(tipo, m.default); return m.default; }));
  return modulos.get(tipo);
}

/* o tipo de um overlay e os de quem ele leva dentro */
export const carregarComDentro = async o => (await Promise.all([carregar(o.tipo), ...(o.dentro || []).map(x => carregar(x.tipo).catch(() => null))]))[0];

const COMUNS = [
  { id: 'cor', nome: 'Cor de destaque', tipo: 'cor', padrao: '#ffb224', css: '--cor' }, { id: 'cor2', nome: 'Segunda cor', tipo: 'cor', padrao: '#ffffff', css: '--cor2' }, { id: 'texto', nome: 'Cor do texto', tipo: 'cor', padrao: '#ffffff', css: '--texto' }, { id: 'fundo', nome: 'Cor do fundo', tipo: 'cor', padrao: '#101216', css: '--fundo' },
  { id: 'opacidade', nome: 'Opacidade do fundo', tipo: 'faixa', min: 0, max: 100, padrao: 82, css: '--opacidade', unidade: '%' }, { id: 'cantos', nome: 'Cantos', tipo: 'faixa', min: 0, max: 40, padrao: 12, css: '--cantos', unidade: 'px' },
  { id: 'letra', nome: 'Letra', tipo: 'escolha', itens: [['Figtree', 'Figtree'], ['Onest', 'Onest'], ['Bowlby One', 'Bowlby One'], ['Lilita One', 'Lilita One'], ['Fredoka', 'Fredoka'], ['Bungee', 'Bungee'], ['Russo One', 'Russo One'], ['Bebas Neue', 'Bebas Neue'], ['Barlow Condensed', 'Barlow Condensed'], ['Unbounded', 'Unbounded'], ['Chakra Petch', 'Chakra Petch'], ['Bodoni Moda', 'Bodoni Moda'], ['Grenze', 'Grenze'], ['Jersey 15', 'Fliperama'], ['Pixelify Sans', 'Pixel redondo'], ['Press Start 2P', '8 bits']], padrao: 'Figtree', css: '--letra' },
];
/* os de informação podem ficar sem a caixa do tema: só letras e figuras, ocupando menos da live */
const TARJA = { id: 'tarja', nome: 'Tarja do tema atrás das letras', tipo: 'liga', padrao: true };
/* compacto: a mesma peça, menor. Os temas desenhados já nascem assim, para a live cheia caber na tela; nos outros o padrão continua cheio */
const PORTE = { id: 'porte', nome: 'Tamanho', tipo: 'escolha', itens: [['compacto', 'Compacto'], ['medio', 'Médio'], ['cheio', 'Cheio']], padrao: 'cheio' };
/* quanto cada tipo encolhe: quem já é pequeno ou é para ler de perto encolhe menos */
/* palco dos alertas: encolhe para o meio e a área dele no OBS continua a mesma */
const NO_MEIO = new Set(['momento', 'alerta']);
const MENOR = { chat: .9, numeros: .86, cronometro: .86, placar: .86, ultimo: .84, meta: .84, redes: .86, texto: .84, fala: .84, alerta: .8, momento: .62 };
const inteira = (tipo, o, t) => { const k = menor(tipo, o); return k === 1 || NO_MEIO.has(tipo) ? t : t.map(v => Math.round(v * k)); };
/* recorte: quanto sai de cada beirada, em % da peça. Sobra sempre um pedaço, e sem recorte nada muda */
export const CORTES = ['corta_c', 'corta_d', 'corta_b', 'corta_e'];
const RECORTE = [['corta_c', 'Cortar em cima'], ['corta_b', 'Cortar embaixo'], ['corta_e', 'Cortar à esquerda'], ['corta_d', 'Cortar à direita']].map(([id, nome]) => ({ id, nome, g: 'Recorte', tipo: 'faixa', min: 0, max: 80, padrao: 0, unidade: '%' }));
const cortesDe = o => { const v = CORTES.map(k => Math.min(80, Math.max(0, +o?.[k] || 0)) / 100); if (!v.some(Boolean)) return null; for (const i of [0, 1]) { const s = v[i] + v[i + 2]; if (s > .9) { v[i] *= .9 / s; v[i + 2] *= .9 / s; } } return v; };
export const recortada = (o, [w, a]) => { const c = cortesDe(o); return c ? [Math.round(w * (1 - c[1] - c[3])), Math.round(a * (1 - c[0] - c[2]))] : [w, a]; };
export const medidaDe = (tipo, o, t) => cortesDe(o) ? recortada(o, inteira(tipo, o, t)) : inteira(tipo, o, t); /* a caixa que a peça montada ocupa */
export const menor = (tipo, o) => tipo === 'meta' && o?.formato === 'faixa' ? 1 : o?.porte === 'compacto' ? MENOR[tipo] || .8 : o?.porte === 'medio' ? (1 + (MENOR[tipo] || .8)) / 2 : 1;
const SEM_CAIXA = { id: 'caixa_t', nome: 'Caixa atrás', tipo: 'liga', padrao: true };
/* o visual à parte está ligado? O tema Metálico, nos tipos que têm um Metálico só deles, é sempre esse */
export const aParte = (mod, estilo, v) => !!mod.aparte && (estilo === 'metalico' || Object.entries(mod.aparte.liga).every(([k, x]) => v?.[k] === x));
const vesteParte = (mod, op) => ({ ...mod.aparte.veste, ...(mod.aparte.itens.find(([n]) => n === FAMILIAS.metalico.paletas.find(p => p[1] === op?.cor)?.[0]) || mod.aparte.itens[0])[1] });
/* o que a faixa padrão do LivePix não usa some do painel enquanto ela está escolhida */
const foraDaNeutra = (mod, l) => mod.neutro ? l.map(x => ({ ...x, se: v => !mod.neutro(v) && (!x.se || x.se(v)) })) : l;
export const opcoesDe = mod => [...mod.enxuto || mod.semCaixa ? [mod.aparte ? { ...SEM_CAIXA, se: v => !aParte(mod, '', v) } : mod.seCaixa ? { ...SEM_CAIXA, se: mod.seCaixa } : SEM_CAIXA, ...mod.semTarja ? [] : [mod.seCaixa ? { ...TARJA, se: mod.seCaixa } : TARJA]] : [], ...mod.opcoes || [], ...mod.semComuns ? [] : foraDaNeutra(mod, [PORTE]), ...COMUNS.filter(c => !mod.opcoes?.some(o => o.id === c.id) && !mod.semComuns), ...mod.semComuns || mod.semLetra ? [] : foraDaNeutra(mod, opcoesEfeito().filter(x => !mod.opcoes?.some(y => y.id === x.id || (x.id === 'letra_mai' && ['tit_mai', 'maius'].includes(y.id))))), ...opcoesBrilho(mod), ...RECORTE];
export const padroes = (mod, estilo) => ({ ...Object.fromEntries(opcoesDe(mod).map(o => [o.id, o.padrao])), ...mod.estilos[estilo]?.opcoes, ...(mod.aparte && estilo === 'metalico' && { ...ANTES.limpo, porte: 'cheio', ...vesteParte(mod), ...mod.aparte.liga }) });
/* o que a peça mostra de verdade. No visual à parte os padrões são os de sempre, não os do tema guardado embaixo: nem tamanho, nem placa, nem letra entram sozinhos */
export const valoresDe = (mod, estilo, op) => { const v = { ...padroes(mod, estilo), ...op }; if (!aParte(mod, estilo, v)) return v; return { ...v, porte: 'cheio', ...ANTES[estilo], ...(estilo === 'metalico' && { ...ANTES.limpo, ...vesteParte(mod, op) }), ...op, caixa_t: true, ...mod.aparte.liga }; };

// Um só relógio para todas as peças, e só enquanto alguma conta tempo
const contando = new Set(); let batida;
const bater = () => { batida = contando.size && setTimeout(() => { contando.forEach(f => f()); bater(); }, 1000 - Date.now() % 1000); };

/* grossura e maiúsculas escolhidas pela pessoa passam por cima das do tema */
const textos = new Map(), doTexto = o => { const mai = ['sim', 'nao'].includes(o.letra_mai) && o.letra_mai, peso = +o.letra_peso || 0, k = (peso || '') + (mai || ''); if (!k) return null; let f = textos.get(k); if (!f) { f = new CSSStyleSheet(); f.replaceSync(`.peca,.peca *{${peso ? `font-weight:${peso}!important;` : ''}${mai ? `text-transform:${mai === 'sim' ? 'uppercase' : 'none'}!important` : ''}}`); textos.set(k, f); } return f; };
const PARADA = new CSSStyleSheet(); PARADA.replaceSync(':host([data-parada]) *,:host([data-parada]) *::before,:host([data-parada]) *::after{animation-play-state:paused!important}:host([data-foto]) *,:host([data-foto]) *::before,:host([data-foto]) *::after{will-change:auto!important;transition:none!important}:host([data-foto]) *{animation:none!important}');
/* título comprido encolhe até caber na caixa e na peça; só depois disso corta com reticências */
/* a folga do desenho das letras, com um efeito escolhido, não conta na medida */
const larguraDe = e => { const L = e.closest('.ef,.ef-t') && e.querySelectorAll('.lt'); if (!L?.length) return e.scrollWidth; const r = [...L].map(x => x.getBoundingClientRect()), z = e.getBoundingClientRect().width / (e.offsetWidth || 1) || 1, C = getComputedStyle(e); return (Math.max(...r.map(x => x.right)) - Math.min(...r.map(x => x.left))) / z + (parseFloat(C.paddingLeft) || 0) + (parseFloat(C.paddingRight) || 0); };
function cabeTitulos(no) {
  for (const e of no.querySelectorAll('.tit')) {
    const letras = e.querySelector('.liso,.metal'); e.style.fontSize = ''; if (letras) letras.style.zoom = ''; if (!e.clientWidth) continue;
    /* tamanho escolhido para o título (ajustes.js) */ const tt = e.querySelector('.metal') ? 1 : +no.style.getPropertyValue('--a-tt') || 1; if (tt !== 1) e.style.setProperty('font-size', parseFloat(getComputedStyle(e).fontSize) * tt + 'px', 'important');
    const r = e.getBoundingClientRect(), p = no.getBoundingClientRect(), cheio = larguraDe(e), dentro = cheio > e.clientWidth + 1 ? e.clientWidth / cheio : 1, fora = r.width && p.width ? (r.width - Math.max(0, r.right - p.right - 1) - Math.max(0, p.left - r.left - 1)) / r.width : 1, k = Math.min(dentro, fora);
    if (k < .995) { const q = Math.max(.45, k * .96); if (letras) letras.style.zoom = q; else e.style.setProperty('font-size', parseFloat(getComputedStyle(e).fontSize) * q + 'px', tt !== 1 ? 'important' : ''); }
  }
}
export function montar(overlay, mod, estado, conversa = []) {
  const el = document.createElement('div'), raiz = el.attachShadow({ mode: 'open' }); const base = estado.painel ? [...mod.folhas, PARADA] : mod.folhas; let deTema = ''; raiz.adoptedStyleSheets = base;
  /* o visual à parte (o Metálico dos presentes e rankings) não acompanha o desenho do tema que ficou guardado embaixo dele */ const tema = () => aParte(mod, c.estilo, o) || mod.neutro?.(o) ? null : FAMILIAS[c.estilo];
  let no, o, chave; const c = { get o() { return o; }, get dentro() { return overlay.dentro; }, estado, conversa, el, estilo: '', get toca() { return estado.toca || 0; }, fonteDoSom: estado.fonteDoSom }, segundo = () => mod.segundo(no, c);
  const cheio = () => typeof mod.tamanho === 'function' ? mod.tamanho(c) : mod.tamanho, tamanho = () => medidaDe(overlay.tipo, o, cheio());
  /* o compacto mora numa caixa do tamanho de sempre, encolhida; a peça dentro dela não percebe. Sem compacto não existe caixa nenhuma */
  let porte; const casa = () => { const k = menor(overlay.tipo, o), q = cortesDe(o); if (k === 1 && !q) { if (porte) { raiz.replaceChildren(...porte.childNodes); porte = null; } return raiz; } if (!porte) { porte = h('div.porte'); porte.append(...[...raiz.childNodes]); raiz.append(porte); } const [w, a] = cheio(); const [W, A] = q ? inteira(overlay.tipo, o, [w, a]) : [0, 0], css = `position:relative;width:${w}px;height:${a}px;transform:${q ? `translate(${-Math.round(q[3] * W)}px,${-Math.round(q[0] * A)}px) ` : ''}scale(${k});transform-origin:${NO_MEIO.has(overlay.tipo) ? '50% 50%' : '0 0'}`; if (porte._css !== css) porte.style.cssText = porte._css = css; return porte; };
  /* letras e materiais desenhados, só nos temas que pedem */
  let tinta, tintaDe = '', vindo = []; /* o que o tema ainda está carregando */ const vestida = () => { const q = tema()?.tinta || (temEfeito(o) && !aParte(mod, c.estilo, o) ? 'efeito' : ''); if (!q) { tinta?.largar(); tinta = null; tintaDe = ''; return; } vindo.push(import(tema()?.refeito ? '/tinta-refeitos.js' : '/tinta.js').then(T => { if (!no || (tema()?.tinta || (temEfeito(o) && !aParte(mod, c.estilo, o) ? 'efeito' : '')) !== q) return; if (!tinta || tintaDe !== q || tinta.no !== no) { tinta?.largar(); tinta = T.vestir(raiz, no, q, o); tintaDe = q; if (tinta) tinta.no = no; } if (tinta && raiz.adoptedStyleSheets.length > base.length) tinta.passar(o); }).catch(() => { /* sem o desenho, a letra comum do tema continua legível */ })); if (vindo.length > 8) vindo = vindo.slice(-4); };
  const pintar = () => { no._o = o; brilhar(no, o); mod.pintar?.(no, c); brilhar(no, o); /* nos temas desenhados o fundo é sempre pequeno: placas do tamanho do texto (pl), nunca a caixa inteira. Os tipos com "forma" arrumam as próprias placas */ const leve = !!tema()?.tinta && c.estilo !== 'metalico' && !mod.forma && !!(mod.enxuto || mod.semCaixa); no.classList.toggle('ef', !!o.ef); no.classList.toggle('ef-t', !o.ef && !!o.ef_tit); no.classList.toggle('ef-tudo', !!o.ef && o.ef_onde === 'tudo'); no.classList.toggle('pl', leve && o.caixa_t !== false); /* quem põe fundo em cada pessoa do ranking troca as placas do tema pelas suas */ no.classList.toggle('semcx', o.caixa_t === false || leve || !!tema()?.tinta && no.matches('.a-fdo.f-medalhas')); no.classList.toggle('tarja', o.tarja !== false); const [w, a] = tamanho(); casa(); Object.assign(el.style, { display: 'block', width: w + 'px', height: a + 'px' }); /* só os lados cortados param na beirada; nos outros, a festa continua podendo passar da borda */ const q = cortesDe(o); if (q || el._q) { el._q = q; el.style.clipPath = q ? `inset(${q.map(x => x ? '0px' : '-600px').join(' ')})` : ''; } cabeTitulos(no); const n = no; requestAnimationFrame(() => cabeTitulos(n)); document.fonts?.ready.then(() => cabeTitulos(n)); clearTimeout(n._cabeTit); n._cabeTit = setTimeout(() => cabeTitulos(n), 600); };
  function atualizar(novo) {
    overlay = novo; c.estilo = mod.estilos[novo.estilo] ? novo.estilo : Object.keys(mod.estilos)[0]; o = valoresDe(mod, c.estilo, novo.opcoes); if (mod.neutro?.(o)) o = { ...o, porte: 'cheio', ef: '', ef_tit: '', letra_peso: '', letra_mai: '' }; mod.acertar?.(o, novo.opcoes || {});
    const lista = opcoesDe(mod); for (const x of lista) if (x.css) el.style.setProperty(x.css, x.id === 'letra' ? `"${o[x.id]}",system-ui,sans-serif` : o[x.id] + (x.unidade || ''));
    const ft = (tema()?.folha || '') + (temEfeito(o) ? '+ef' : '') + (o.letra_peso || '') + (o.letra_mai || ''); if (ft !== deTema) { deTema = ft; raiz.adoptedStyleSheets = [...base, ...raiz.adoptedStyleSheets.filter(x => x.mimos)]; if (ft) vindo.push(Promise.all([tema()?.tinta && folha('tema-tinta'), tema()?.folha && folha(tema().folha), temEfeito(o) && folha('efeitos'), doTexto(o)]).then(l => { if (deTema === ft) { raiz.adoptedStyleSheets = [...base, ...l.filter(Boolean), ...raiz.adoptedStyleSheets.filter(x => x.mimos)]; vestida(); } }).catch(() => {})); }
    /* trocar a letra também refaz: as de metal são desenhadas e não se redesenham sozinhas */
    const agora = JSON.stringify([c.estilo, o.letra, temEfeito(o) && aParte(mod, c.estilo, o) && chaveDe(o), ...lista.filter(x => x.refaz).map(x => o[x.id])]);
    if (agora !== chave) { if (chave) semExtra(); chave = agora; no = mod.criar(c); no.classList.add('peca', 'e-' + (tema()?.tinta || (c.estilo === 'metalico' && mod.aparte ? 'limpo' : c.estilo))); no.classList.toggle('tx', !!tema()?.tinta); casa().replaceChildren(no); }
    pintar(); vestida();
  }
  /* um alerta que entra por cima do presente que está na tela: outra camada da mesma peça, que some quando termina. Os dois tocam inteiros */
  let extra, tiraExtra; const semExtra = () => { clearTimeout(tiraExtra); if (extra) { no.classList.remove('por-baixo'); mod.largar?.(extra, c); extra.remove(); extra = null; } };
  function porCima(a) {
    if (!mod.alerta) return; if (!a || (a.overlay && a.overlay !== overlay.id)) { extra && mod.alerta(extra, c, null); return; } if (a.saindo && !extra) return;
    if (!extra) { extra = mod.criar(c); extra._o = o; extra.classList.add('peca', 'e-' + (tema()?.tinta || (c.estilo === 'metalico' && mod.aparte ? 'limpo' : c.estilo)), 'por-cima'); casa().append(extra); if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; brilhar(extra, o); mod.pintar?.(extra, c); extra.classList.toggle('semcx', o.caixa_t === false); extra.classList.toggle('tarja', o.tarja !== false); extra.classList.toggle('tx', !!tema()?.tinta); }
    const tudo = a.escopo === 'meta' || !!a.teste; /* a cena da Meta da live ocupa a tela; o que a pessoa solta por tecla aparece menor, no canto, e o presente continua à vista */ extra.classList.toggle('no-canto', !tudo); no.classList.toggle('por-baixo', tudo && !a.saindo); mod.alerta(extra, c, { ...a, cima: true, ...a.imagem_propria && { imagem: a.imagem_propria } }); clearTimeout(tiraExtra); tiraExtra = setTimeout(semExtra, Math.max(1500, (a.fim || 0) - Date.now() + (a.saindo ? 900 : 4000)));
  }
  const mimos = vigiar(raiz, () => estado.mimos); c.repintar = pintar; atualizar(overlay); mimos.passar(); if (mod.segundo) { contando.add(segundo); batida || bater(); }
  const pronta = el._esperaTema = async () => { while (vindo.length) await vindo.pop(); for (const e of raiz.querySelectorAll('*')) await e._esperaTema?.(); /* quem guarda outros overlays por dentro espera por eles */ };
  return {
    el, atualizar, /* começa de novo, como se tivesse acabado de entrar na tela */ zerar() { mod.largar?.(no, c); chave = ''; atualizar(overlay); }, tamanho, /* para a foto: espera o tema chegar e se pintar */ pronta, /* o de sempre, sem o compacto: a fonte do OBS de um overlay só é criada nele */ quadro: () => recortada(o, cheio()), mod, ocupada: () => !!mod.ocupada?.(no),
    dentro: () => mod.dentro?.(no) || [],
    receber(m) {
      mod.receber?.(no, c, m);
      if (m.t === 'parte' && m.n === 'mimos') mimos.passar(); if (m.t === 'parte' ? mod.usa.includes(m.n) : m.t === 'historico' || m.t === 'resposta' ? mod.usa.includes('chat') : false) pintar();
      if (m.t === 'alerta') { const a = m.v, meu = a && (!a.overlay || a.overlay === overlay.id); mod.alerta?.(no, c, !meu ? null : a.imagem_propria ? { ...a, imagem: a.imagem_propria } : a); }
      if (m.t === 'por_cima') porCima(m.v);
      if (m.t === 'alerta') mod.sabe?.(no, c, m.v); /* quem só precisa saber que há um alerta na tela */
      if (m.t === 'evento') { if (m.v.tipo === 'comentario' && mod.usa.includes('chat')) pintar(); mod.evento?.(no, c, m.v); }
    },
    /* teste local: a peça mostra na hora o que faz, sem passar pela live. sorteia() devolve um presente de exemplo */
    testar(i, sorteia) { mod.testar?.(no, c, i, sorteia); },
    /* só nas prévias do painel: congela o desenho, as animações e a contagem */
    parar(v) { el.toggleAttribute('data-parada', v); raiz.querySelectorAll('canvas').forEach(t => t._tela?.parar(v)); mod.parar?.(no, c, v); raiz.getAnimations().forEach(a => { if (window.CSSAnimation && a instanceof CSSAnimation) return; try { v ? a.playState === 'running' && (a._dorme = 1, a.pause()) : a._dorme && (a._dorme = 0, a.play()); } catch { /* acabou no caminho */ } }); if (mod.segundo) { v ? contando.delete(segundo) : contando.add(segundo); if (!v && !batida) bater(); } },
    /* só nas prévias do painel, depois de parar: vira foto. O que as animações desenharam fica escrito em cada parte, e cada canvas encolhe
       para o tamanho em que aparece. Sem isso, uma dúzia de overlays parados segura centenas de MB, e qualquer mudança na página repassa por todos.
       Daqui não anda mais: para animar de novo, monta outra */
    foto(tam) {
      if (!el.isConnected) return; const k = tam || Math.min(1, el.getBoundingClientRect().width / (el.offsetWidth || 1) * devicePixelRatio * 1.3 || 1), anda = raiz.getAnimations({ subtree: true }).filter(a => a.effect?.target && !a.effect.pseudoElement);
      for (const a of anda) if (!(window.CSSTransition && a instanceof CSSTransition)) try { a.commitStyles(); } catch { /* parte escondida */ }
      el.toggleAttribute('data-foto', true); for (const a of anda) try { a.cancel(); } catch { /* acabou no caminho */ }
      for (const t of raiz.querySelectorAll('canvas')) { const w = t.offsetWidth, h = t.offsetHeight, q = Math.min(1, k * w / t.width); if (!w || !h || !t.width || !t.getContext('2d')) continue; const m = t.cloneNode(false); m.width = Math.max(1, t.width * q); m.height = Math.max(1, t.height * q); m.style.width = w + 'px'; m.style.height = h + 'px'; const g = m.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, m.width, m.height); t.replaceWith(m); t.width = t.height = 0; }
    },
    tirar() { tinta?.largar(); semExtra(); mimos.largar(); contando.delete(segundo); mod.largar?.(no, c); el.remove(); },
  };
}

/* Nome que não cabe (letra larga, apelido comprido) encolhe até caber, em vez de passar por cima do vizinho ou sumir na borda. */
export function encaixa(el) {
  if (!el?.parentElement) return;
  const f = () => { const sobra = el.parentElement.clientWidth; if (!sobra) return; el.style.fontSize = ''; el.style.width = 'max-content'; const w = el.offsetWidth; el.style.width = ''; if (w > sobra) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * sobra / w) + 'px'; };
  if (!el._ro) { el._ro = new ResizeObserver(() => requestAnimationFrame(el._f)); el._ro.observe(el.parentElement); }
  el._f = f; requestAnimationFrame(f); document.fonts?.ready.then(f);
}
/* o texto do Pix como o motor monta: {pix} é o nome que a pessoa escolheu, e o valor e a mensagem somem quando desligados */
const semPix = t => t.replace(/[:.] \{comentario\}/g, '').replaceAll('{comentario}', '').trim(), nomePix = c => (c.nome || '').trim() || 'Pix';
export const textoDoPix = (t, c, { reais = 10, mensagem = '', meses = 3 } = {}) => { t = String(t || '').replaceAll('{meses}', meses); const v = valorPix(c, reais); if (!v) t = t.replaceAll(' de {valor}', ''); if (!c.mostra_mensagem || !mensagem) t = semPix(t); return t.replaceAll('{valor}', v).replaceAll('{pix}', nomePix(c)).replaceAll('{comentario}', mensagem); };
/* antes do ponto e da mensagem da pessoa */
const encaixar = (t, p) => { const i = t.indexOf('. {comentario}'), ate = i < 0 ? t.length : i, onde = t.slice(0, ate).replace(/[ .!]+$/, '').length; return t.slice(0, onde) + p + t.slice(onde); };
export const falaDoPix = (t, c, { nome = 'Marina', reais = 10, mensagem = '', taxa = false } = {}) => { const v = !c.fala_valor || !(reais > 0) ? '' : String(reais).replace('.', ' e ') + (c.mostra_simbolo ? reais === 1 ? ' real' : ' reais' : ''); t = String(t || '').trim(); if (c.fala_nome === false) t = t.replace(/^\{nome\}(?= )/, 'Alguém').replace(/(, | )?\{nome\}/g, '').replace(/^[, !.]+/, ''); if (!v) t = t.replaceAll(' de {valor}', ''); else if (!t.includes('{valor}')) t = encaixar(t, ' de {valor}'); if (taxa && c.fala_taxa && c.taxa?.trim()) t = encaixar(t, ', ' + c.taxa.trim()); if (!c.fala_mensagem || !mensagem) t = semPix(t); else if (!t.includes('{comentario}')) t += '. {comentario}'; return t.replaceAll('{nome}', nome).replaceAll('{valor}', v).replaceAll('{pix}', nomePix(c)).replaceAll('{comentario}', mensagem); };
