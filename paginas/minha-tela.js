/* Minha tela: a lista do que a pessoa tem, a Galeria para pegar mais e os Temas, que vestem tudo de uma vez. */
import { FAMILIAS, vestirPaleta } from './familias.js';
import { CENAS } from './overlays/momento.js';
import { ASSUNTO, ORDEM, GRUPOS } from './assuntos.js';
import { ler, guardar } from './fonte.js';
import { comMenu, maisDe } from './menu.js';
import { h, adicionar, apagar, aoMudar, assuntoDe, avisar, beirada, botao, chave, copia, copiarLink, enquanto, fichas, foto, fundos, ic, ir, linha, marca, menuDoOverlay, meus, mod, nasce, nomeVisual, novoDe, painel, palco, poe, salvar, semAcento, situacao, soIcone, tamanhoTxt, valores, vestir, visuais, visuaisDe, visualDe } from './kit.js';

/* a caixa atrás das letras: onde ela não existe, é a opacidade que some */
export const fundo = (o, s) => { o.opcoes ||= {}; if ('caixa_t' in valores(o)) return poe(o, 'caixa_t', s); if (!s) return void (o.opcoes.opacidade = 0); delete o.opcoes.opacidade; if (!(valores(o).opacidade > 0)) o.opcoes.opacidade = 90; };
const sobre = o => `${GRUPOS[assuntoDe(o.tipo)]?.[0] || 'Outros'}, ${nomeVisual(o)}`;
/* lista que acompanha os overlays da pessoa sem refazer o que já está na tela */
export function listaViva(g, quais, fazer, vazio) {
  const nos = new Map(), por = () => { const l = quais(), ids = new Set(l.map(o => o.id)); for (const [id, e] of nos) if (!ids.has(id)) { e.remove(); e._solta?.(); nos.delete(id); } l.forEach((o, i) => { let e = nos.get(o.id); if (!e) { nos.set(o.id, e = fazer(o)); g.isConnected && nasce(e); } else e._refaz?.(o); if (g.children[i] !== e) g.insertBefore(e, g.children[i] || null); }); if (vazio) vazio.hidden = l.length > 0; };
  por(); return enquanto(g, vivo => aoMudar(() => vivo() && por()));
}
/* tirar o fundo de todos de uma vez, no lugar de um por um */
function fundoDeTodos() {
  const com = o => { const v = valores(o); return 'caixa_t' in v ? v.caixa_t !== false : 'opacidade' in v ? v.opacidade > 0 : null; }, quais = () => meus().filter(o => com(o) !== null), c = chave(quais().some(com), s => { const antes = structuredClone(meus().map(o => [o.id, o.opcoes || {}])); for (const o of quais()) fundo(o, s); salvar(); avisar(s ? 'O fundo voltou em todos.' : 'Todos ficaram sem fundo. A live aparece por trás.', () => { for (const [id, op] of antes) { const o = meus().find(x => x.id === id); if (o) o.opcoes = op; } salvar(); }); }, 'Fundo de todos');
  return enquanto(linha('imagem', 'Fundo de todos', c, { valor: 'Desligue para ficar só com letras e figuras na live' }), vivo => aoMudar(() => { if (vivo()) c.querySelector('input').checked = quais().some(com); }));
}

/* ---------- Lista ---------- */
export function lista() {
  const l = h('div.cartao.meus'), vazio = h('div.cartao.vazio', { hidden: true }, h('p', null, 'Você ainda não tem overlays.'), botao('Escolher na Galeria', 'mais', () => ir('tela/galeria'))); let q = '';
  const linhaDe = o => {
    const v = foto(o, { semBotao: true }), nome = h('b', null, o.nome), sub = h('small', null, sobre(o)), liga = chave(o.na_tela, s => { o.na_tela = s; salvar(); }, 'Mostrar ' + o.nome + ' na tela'), acts = () => menuDoOverlay(o); let visto = JSON.stringify([o.estilo, o.opcoes]);
    const el = h('div.meu', { 'data-id': o.id, 'data-n': semAcento(o.nome + ' ' + sobre(o)) }, h('button.meu-b', { type: 'button', onclick: () => ir('editar/' + o.id) }, v.el, h('span', null, nome, sub)), soIcone('Configurar ' + o.nome, 'config', () => ir('editar/' + o.id)), copia('Copiar o link de ' + o.nome, () => copiarLink(o)), maisDe(acts, o.nome), liga);
    el._solta = () => v.largar(); el._refaz = () => { nome.textContent = o.nome; sub.textContent = sobre(o); liga.querySelector('input').checked = !!o.na_tela; el.dataset.n = semAcento(o.nome + ' ' + sobre(o)); el.hidden = !el.dataset.n.includes(q); const k = JSON.stringify([o.estilo, o.opcoes]); if (k !== visto) { visto = k; v.mudar({ ...o, opcoes: { ...o.opcoes } }); } }; return comMenu(el, acts, o.nome);
  };
  const ordem = () => [...meus()].sort((a, b) => ORDEM.indexOf(ASSUNTO[a.tipo]) - ORDEM.indexOf(ASSUNTO[b.tipo])); listaViva(l, ordem, linhaDe, vazio);
  const busca = h('input', { type: 'search', placeholder: 'Buscar nos seus', 'aria-label': 'Buscar nos seus overlays', oninput: e => { q = semAcento(e.target.value.trim()); l.querySelectorAll('.meu').forEach(x => { x.hidden = !x.dataset.n.includes(q); }); } });
  const s = situacao(() => { const t = meus(), k = t.filter(o => o.na_tela).length; return [k, t.length ? `${k} de ${t.length} na tela.` : 'Nada na tela ainda.', t.length ? 'O interruptor tira e põe, sem apagar. Cada um tem o seu link, e o Link do OBS, no alto, leva todos os ligados juntos.' : 'Pegue o primeiro na Galeria.']; }); enquanto(s, vivo => aoMudar(() => vivo() && s.por()));
  return { acoes: [h('label.busca', null, ic('busca'), busca), botao('Adicionar', 'mais', () => ir('tela/galeria'), '.forte')], corpo: [s, h('div.cartao.x-lista.meus-f', null, fundoDeTodos()), l, vazio] };
}

/* ---------- Galeria: as fotos à esquerda, a prévia fixa à direita ---------- */
const escolhas = {}, filtro = { grupo: '', colecao: '', busca: '' }; let escolhido = 'momento', abertaFicha = false;
/* o que a pessoa já tinha escolhido na Galeria vai junto para Configurar antes */
export const rascunhoDe = t => structuredClone(escolhas[t] || novoDe(t));
export const filtrar = (g, colecao = '') => { Object.assign(filtro, { grupo: g, colecao, busca: '' }); };
/* o Metálico dos presentes e rankings é o mesmo tema, desenhado peça a peça */
const temaEm = (t, k) => { const l = visuaisDe(t); return l.some(x => x[0] === k) ? k : k === 'metalico' && l.some(x => x[0] === 'metal') ? 'metal' : ''; };
export function galeria() {
  const tipos = painel().TIPOS.filter(t => mod(t) && !/^Conjuntos/.test(mod(t).grupo)), padraoDe = t => { const l = visuaisDe(t); return l[0][0] === 'metal' ? 'metal' : l[tipos.indexOf(t) % l.length][0]; }, de = t => escolhas[t] ||= novoDe(t, padraoDe(t)); if (!mod(escolhido)) escolhido = tipos[0]; if (filtro.colecao) for (const t of tipos) { const k = temaEm(t, filtro.colecao); k && visualDe(de(t)) !== k && vestir(de(t), k); }
  const cartoes = {}, secoes = {}, frase = h('p.dica', { 'aria-live': 'polite' }), vazio = h('p.nada', { hidden: true }, 'Nenhum overlay com esse nome.'), nome = h('h2'), estilo = h('small'), texto = h('p'), amostras = h('div'), tam = h('small', { title: 'Largura e altura da fonte Navegador no OBS' }), ficha = h('div.ficha' + (abertaFicha ? '.aberta' : ''));
  let grande = palco(de(escolhido), { som: false }); const vaga = h('div', null, grande.palco), trocaPalco = () => { grande.largar(); grande = palco(de(escolhido), { som: false }); vaga.replaceChildren(grande.palco); };
  const mais = soIcone('Visuais e mais ações', 'seta', () => { abertaFicha = ficha.classList.toggle('aberta'); mais.setAttribute('aria-expanded', abertaFicha); }, '.so-cel'); mais.setAttribute('aria-expanded', abertaFicha);
  const pega = () => { const o = de(escolhido), x = adicionar({ tipo: o.tipo, estilo: o.estilo, opcoes: { ...o.opcoes } }); avisar(`${x.nome} está na sua tela.`, () => ir('editar/' + x.id), 'Configurar'); };
  /* quem já tem um igual copia o link dele; quem não tem ganha um, fora da tela, só para o link */
  const copiar = t => { const o = de(t), x = meus().find(y => y.tipo === t && y.estilo === o.estilo && JSON.stringify(y.opcoes) === JSON.stringify(o.opcoes)) || adicionar({ tipo: t, estilo: o.estilo, opcoes: { ...o.opcoes } }, false); copiarLink(x); };
  ficha.append(h('div.nome', null, nome, estilo), texto, amostras, h('div.ficha-a', null, botao('Configurar antes', 'config', () => ir('criar/' + escolhido), '.abrir'), botao('Adicionar', 'mais', pega, '.forte.pegar'), mais), h('div.ficha-l', null, tam, copia('Copiar o link para o OBS', () => copiar(escolhido))));
  const pintarFicha = () => { const o = de(escolhido), m = mod(escolhido); nome.textContent = m.nome; estilo.textContent = nomeVisual(o); texto.textContent = m.resumo; tam.textContent = tamanhoTxt(o); amostras.replaceChildren(visuais(o, k => { vestir(o, k); cartoes[escolhido].vestir(); estilo.textContent = nomeVisual(o); tam.textContent = tamanhoTxt(o); grande.muda(o); })); };
  const escolher = t => { const antes = cartoes[escolhido], igual = t === escolhido; escolhido = t; antes?.marcar(); cartoes[t].marcar(); if (igual) return grande.solta(); pintarFicha(); trocaPalco(); };
  const cartao = t => {
    const o = de(t), v = foto(o, { semBotao: true }), sub = h('small', null, nomeVisual(o)), b = h('button.fo-b', { type: 'button', 'data-t': t, 'aria-pressed': t === escolhido, onclick: () => escolher(t) }, v.el, h('span.fo-t', null, h('b', null, mod(t).nome), sub)), el = h('article.fo', null, b, soIcone('Adicionar ' + mod(t).nome, 'mais', () => { escolhido !== t && escolher(t); pega(); }, '.fo-mais'));
    comMenu(el, () => { const tem = meus().filter(x => x.tipo === t); return [['Configurar antes', 'config', () => ir('criar/' + t)], ['Copiar link', 'link', () => copiar(t)], ...(tem.length ? [null, ...tem.slice(0, 4).map(x => ['Apagar ' + x.nome, 'lixo', () => apagar(x), { perigo: true, semtecla: true }])] : [])]; }, mod(t).nome);
    return cartoes[t] = { el, marcar: () => b.setAttribute('aria-pressed', t === escolhido), vestir() { sub.textContent = nomeVisual(o); v.mudar({ id: 'm', ...o, opcoes: { ...o.opcoes } }); } };
  };
  const fos = h('div.fos', null, ORDEM.map(g => { const l = tipos.filter(t => ASSUNTO[t] === g).map(cartao), conta = h('small'); return secoes[g] = Object.assign(h('section', { 'aria-label': GRUPOS[g][0] }, h('h2', null, GRUPOS[g][0], conta), h('div.fos-g', null, l.map(c => c.el))), { conta }); }));
  /* setas: escolhe sem tirar a mão do teclado */
  fos.addEventListener('keydown', e => { const b = e.target.closest('.fo-b'), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key]; if (!b || !d) return; e.preventDefault(); const l = [...fos.querySelectorAll('.fo:not([hidden]) .fo-b')], i = l.indexOf(b); let alvo; if (Math.abs(d) === 1) alvo = l[i + d]; else { const r = b.getBoundingClientRect(), s = Math.sign(d); alvo = l.map(x => [x, x.getBoundingClientRect()]).filter(x => (x[1].top - r.top) * s > 8).sort((a, c) => (a[1].top - c[1].top) * s || Math.abs(a[1].left - r.left) - Math.abs(c[1].left - r.left))[0]?.[0]; } if (alvo) { alvo.focus({ preventScroll: true }); alvo.scrollIntoView({ block: 'nearest' }); escolher(alvo.dataset.t); } });
  const pintar = () => {
    marca(abas, b => b.dataset.g === filtro.grupo); marca(col, b => b.dataset.c === filtro.colecao); let n = 0; const q = semAcento(filtro.busca.trim());
    for (const g of ORDEM) { let k = 0; for (const t of tipos) if (ASSUNTO[t] === g) { const m = mod(t), sim = (!filtro.grupo || g === filtro.grupo) && (!q || semAcento(`${m.nome} ${m.grupo} ${GRUPOS[g][0]} ${m.resumo}`).includes(q)); cartoes[t].el.hidden = !sim; k += sim; } secoes[g].hidden = !k; secoes[g].conta.textContent = k; n += k; } vazio.hidden = n > 0; const f = FAMILIAS[filtro.colecao]; frase.hidden = !f; frase.textContent = f ? `${f.nome}: ${f.frase[0].toLowerCase() + f.frase.slice(1)}.` : '';
  };
  const todas = k => { for (const t of tipos) { const x = k ? temaEm(t, k) : visuaisDe(t)[0][0]; if (x && visualDe(de(t)) !== x) { vestir(de(t), x); cartoes[t].vestir(); } } pintarFicha(); grande.muda(de(escolhido)); }, colecao = k => { filtro.colecao = filtro.colecao === k ? '' : k; if (filtro.colecao) todas(k); pintar(); };
  const col = beirada(h('div.co', { role: 'group', 'aria-label': 'Visual das fotos' }, h('button.todas', { type: 'button', 'data-c': '', onclick: () => { filtro.colecao = ''; for (const t of tipos) { vestir(de(t), padraoDe(t)); cartoes[t].vestir(); } pintarFicha(); grande.muda(de(escolhido)); pintar(); } }, 'Variados'), Object.entries(FAMILIAS).map(([k, f]) => h('button', { type: 'button', 'data-c': k, title: f.frase, onclick: () => colecao(k) }, h('i', { style: `--a:${f.opcoes.fundo};--b:${f.opcoes.cor}` }), f.nome))));
  const abas = beirada(h('div.abas', { role: 'group', 'aria-label': 'Assuntos' }, ['', ...ORDEM].map(g => h('button', { type: 'button', 'data-g': g, onclick() { filtro.grupo = g; pintar(); const pg = abas.closest('.pg'), y = barra.offsetTop - 4; if (pg && pg.scrollTop > y) pg.scrollTop = y; } }, g ? GRUPOS[g][0] : 'Todos'))));
  const barra = h('div.barra', null, abas, h('label.busca', null, ic('busca'), h('input', { type: 'search', placeholder: 'Buscar overlay', 'aria-label': 'Buscar overlay', value: filtro.busca, oninput: e => { filtro.busca = e.target.value; pintar(); } }))); pintarFicha(); pintar();
  return { acoes: [fundos()], corpo: [situacao(() => [1, `${tipos.length} tipos para escolher.`, 'Toque na foto para ver, e no + para pôr na tela.']), h('div.ga', null, h('div.ga-lista', null, barra, col, frase, fos, vazio), h('aside.ga-lado', { 'aria-label': 'Prévia do overlay escolhido' }, vaga, ficha))] };
}

/* ---------- Temas: escolher pelo tipo de live, ver vestido e aplicar em tudo ---------- */
/* a live de mostra: [tipo, x, y, largura, altura, tamanho] em 1080x1920 */
const LIVE = [['meta', 160, 96, 760, 150, 1], ['ultimo', 160, 276, 680, 130, .82], ['chat', 50, 1396, 700, 520, .88], ['momento', 0, 380, 1080, 1080, 1]], PALS = {};
export function temas() {
  const conta = () => { const c = {}; for (const o of meus()) { const v = visualDe(o), k = v === 'metal' ? 'metalico' : v; if (FAMILIAS[k]) c[k] = (c[k] || 0) + 1; } return c; }; let t = ler('tema', ''); t = t === 'metal' ? 'metalico' : t; if (!FAMILIAS[t]) t = Object.entries(conta()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'filete'; let tipo = 'live', pal = PALS[t] || 0, abertas = [];
  const vaga = h('div'), ficha = h('div.te-f'), g = h('div.te-g', { role: 'group', 'aria-label': 'Temas' }), vestido = (x, op) => { const o = novoDe(x, temaEm(x, t)); if (visualDe(o) !== 'metal') Object.assign(o.opcoes, vestirPaleta(t, pal)); return Object.assign(o, { id: 't-' + x, opcoes: { ...o.opcoes, ...op } }); };
  const mostra = () => {
    abertas.forEach(v => v.largar()); abertas = []; if (tipo !== 'live') { const v = palco(vestido(tipo, tipo === 'momento' ? { cena: FAMILIAS[t].cena } : {}), { som: false }); abertas.push(v); return vaga.replaceChildren(v.palco); }
    const anda = h('button.ver-an', { type: 'button', onclick: () => abertas.forEach((v, i) => v.animar(i)) }, h('span', null, ic('tocar'), 'Ver animado'));
    vaga.replaceChildren(h('div.palco-g.te-live', { role: 'img', 'aria-label': `Uma live inteira no tema ${FAMILIAS[t].nome}` }, h('div.te-tela.cena.c-' + painel().ajustes.fundo, null, ...LIVE.map(([x, l, a, w, al, q]) => { const v = foto(vestido(x, x === 'momento' ? { cena: FAMILIAS[t].cena } : {}), { folga: 1, max: 3, semBotao: true }); abertas.push(v); v.el.classList.remove('cena', 'c-' + painel().ajustes.fundo); v.el.style.cssText = `left:${l / 10.8}%;top:${a / 19.2}%;width:${w * q / 10.8}%;height:${al * q / 19.2}%`; return v.el; })), anda));
  };
  const vestirLive = () => { const antes = structuredClone(meus().map(o => [o.id, o.estilo, o.opcoes])); let n = 0; for (const o of meus()) { const k = temaEm(o.tipo, t); if (!k) continue; n++; vestir(o, k); if (k !== 'metal') Object.assign(o.opcoes, vestirPaleta(t, pal)); } salvar(); pintar(); avisar(n === 1 ? `1 overlay no tema ${FAMILIAS[t].nome}.` : `${n} overlays no tema ${FAMILIAS[t].nome}.`, () => { for (const [id, e, op] of antes) { const o = meus().find(x => x.id === id); if (o) Object.assign(o, { estilo: e, opcoes: op }); } salvar(); pintar(); }); };
  const pintar = anda => {
    const c = conta(), f = FAMILIAS[t]; g.replaceChildren(...Object.entries(FAMILIAS).map(([k, x]) => h('button', { type: 'button', 'aria-pressed': k === t, 'data-k': k, style: `--a:${x.opcoes.fundo};--b:${x.opcoes.cor};--d:${x.opcoes.cor2};--t:${x.opcoes.texto}`, onclick() { t = k; pal = PALS[t] || 0; guardar('tema', t); pintar(true); mostra(); } }, h('span.te-a', { style: `font-family:"${x.opcoes.letra}",system-ui` }, 'Aa', h('i'), h('i')), h('b', null, x.nome), h('small', null, x.live.slice(0, 2).join(', ')), c[k] ? h('em', { 'data-dica': `${c[k]} dos seus overlays usam` }, c[k]) : '')));
    ficha.replaceChildren(h('div.x-dono', null, h('b', null, f.nome, h('small', null, f.frase))), h('div.te-p', { role: 'group', 'aria-label': 'Cores' }, f.paletas.map(([n, a, b, c2], i) => h('button', { type: 'button', 'aria-pressed': i === pal, 'aria-label': n, 'data-dica': n, style: `--a:${c2};--b:${a};--d:${b}`, onclick() { pal = PALS[t] = i; marca(this.parentNode, x => x === this); mostra(); } }, h('i')))), h('p.te-q', null, ic('certo'), f.quando), h('p.te-q.nao', null, ic('fechar'), f.evite), h('p.te-q', null, ic('aovivo'), 'Combina com ' + f.live.join(', ').toLowerCase()), h('p.te-q', null, ic('presentes'), h('span', null, `Combina com a animação ${CENAS[f.cena]?.nome || 'Toque'}. `, h('a', { href: '#/alertas/valor' }, 'Escolher nos alertas'))), h('div.pt-a', null, botao('Vestir a live toda', 'cor', vestirLive, '.forte'), soIcone('Ver tudo neste tema na Galeria', 'galeria', () => { filtrar('', t); ir('tela/galeria'); }))); if (anda) { ficha.classList.remove('x-entra'); void ficha.offsetWidth; ficha.classList.add('x-entra'); }
  };
  const s = situacao(() => { const n = Object.keys(conta()).length; return [n, n ? `Seus overlays usam ${n === 1 ? 'um tema' : n + ' temas'} agora.` : 'Nenhum overlay na tela ainda.', 'Escolha um e toque em Vestir a live toda.']; }); enquanto(s, vivo => aoMudar(() => vivo() && s.por()));
  pintar(); mostra(); return { acoes: [fundos()], corpo: [s, h('div.cfg', null, h('div.cfg-e', null, g), h('aside.cfg-d', { 'aria-label': 'O tema escolhido' }, vaga, fichas('Ver em', [['live', 'A live toda'], ...['momento', 'ranking', 'chat', 'meta'].filter(mod).map(x => [x, mod(x).nome.split(' ')[0]])], tipo, x => { tipo = x; mostra(); }), ficha))] };
}
