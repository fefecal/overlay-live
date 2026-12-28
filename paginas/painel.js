import { h, num, curto, relogio, carregar, montar, opcoesDe, padroes, nomePresente } from './peca.js';
import { FAMILIAS, APARENCIA, vestirPaleta } from './familias.js';
import { criarTemas } from './temas.js';
import { calcular } from './metas.js';
import { AREAS, FUTURO } from './areas.js';
import { TIPOS, INICIAIS, Exemplo, Live, NoObs, ler, guardar, link, catalogo, tocar, pararSom, aoMudar, aoFalhar } from './fonte.js';
import { versao, testesNoObs } from './ligacao.js';
import { folga } from './folga.js';
import ICONES from './icones.js';
import { criarPaginas } from './paginas.js';
import { bytesDoSom, Acoes, Arquivos, Metas, Contadores, Dinamicas } from './fonte.js';
import { criarCenasTela } from './cenas-tela.js';
import { criarConexoesTela } from './integracoes.js';
import { criarResumo } from './resumo.js';
import { criarConexao } from './conexao.js';

const $ = (q, r = document) => r.querySelector(q), pagina = $('#pagina');
const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic'); s.innerHTML = ICONES[n] || ''; return s; }; // só os nossos desenhos
const botao = (texto, icone, onclick, cls = '') => h('button.bt' + cls, { type: 'button', onclick }, icone && ic(icone), texto && h('span', null, texto));
const soIcone = (nome, icone, onclick, cls = '') => h('button.so' + cls, { type: 'button', title: nome, 'aria-label': nome, onclick }, ic(icone));
const avisar = (t, desfazer) => { const a = h('div.aviso', null, t, desfazer && h('button', { type: 'button', onclick: () => { desfazer(); a.remove(); } }, 'Desfazer')); $('#avisos').replaceChildren(a); setTimeout(() => a.remove(), desfazer || t.length > 60 ? 7000 : 3200); };
async function copiar(t, [w, a] = [1080, 1920]) { const m = `No OBS: Fontes, Navegador, cole o link e ponha ${w} de largura e ${a} de altura.`; try { await navigator.clipboard.writeText(t); avisar('Link copiado. ' + m); } catch { avisar(`Copie o link: ${t}. ${m}`); } }
const CX = criarConexao({ ic, botao });
/* o link de um overlay só, com o tamanho para pôr no OBS */
const medida = o => tamanhoDe(o).map(x => Math.round(x + 2 * folga(o.tipo))), tamanhoTxt = o => medida(o).join(' × '), copiarDe = o => copiar(link(o.id), medida(o));
const linkDe = o => h('div.link-obs', null, h('div.linha', null, h('b', null, 'Link deste overlay'), h('small', { title: 'Largura e altura para pôr na fonte Navegador do OBS' }, tamanhoTxt(o))), h('code', null, link(o.id)), botao('Copiar link para o OBS', 'link', () => copiarDe(o), '.forte'));

/* ---------- Dados ---------- */
let meus = ler('meus', null) || structuredClone(INICIAIS); const MOD = {};
let refaz; aoMudar(v => { const antes = new Map(meus.map(o => [o.id, o])); meus = v.filter(o => MOD[o.tipo]).map(o => antes.has(o.id) ? Object.assign(antes.get(o.id), o) : o); contagem(); }); aoFalhar(t => avisar(t));
const salvar = () => { guardar('meus', meus); contagem(); clearTimeout(refaz); if (vivo) refaz = setTimeout(() => vivo?.refazer(), 400); };
const ajustes = ler('ajustes', { tema: 'claro', cor: 'azul', fundo: 'jogo', deitada: false, volume: 60, favoritos: [], volumes: {} }), guardarAjustes = () => guardar('ajustes', ajustes);
const encaixa = t => !['momento', 'alerta', 'moldura', 'efeito'].includes(t); // estes ficam no meio, no tamanho cheio
const novoId = tipo => { let i = 1; while (meus.some(o => o.id === `${tipo}-${i}`)) i++; return `${tipo}-${i}`; };
function adicionar(o, naTela = true) { // a galeria sempre cria um novo; nada do que já existe muda
  const id = novoId(o.tipo), n = +id.split('-').pop(), [w, a] = tamanhoDe(o), v = [Math.round((1080 - w) / 2), Math.round(Math.min(1500, 300 + 150 * (meus.length % 6)))];
  const novo = { id, tipo: o.tipo, nome: MOD[o.tipo].nome + (n > 1 ? ' ' + n : ''), estilo: o.estilo, na_tela: naTela, v, h: [Math.round((1920 - w) / 2), Math.round((1080 - a) / 2)], tam: Math.min(1, 1000 / w), opcoes: structuredClone(o.opcoes || {}) };
  if (novo.tam < 1) novo.v[0] = 40;
  /* procura lugar livre nas duas telas; se não couber sem tapar o palco de alertas ou cair onde o TikTok cobre, tenta menor */
  const cheio = novo.tam, palco = meus.find(x => x.na_tela && x.tipo === 'momento'); let melhor;
  for (const f of [1, .8, .62]) {
    const tam = Math.round(cheio * f * 100) / 100, lw = w * tam, la = a * tam, r = { tam, custo: 0 };
    for (const [e, W, A] of [['v', 1080, 1920], ['h', 1920, 1080]]) {
      const outros = meus.filter(x => x.na_tela && x.tipo !== 'momento').map(x => { const [ow, oa] = tamanhoDe(x); return [...x[e], ow * x.tam, oa * x.tam]; }), cruza = (x, y, [ox, oy, ow, oa], m = 16) => x < ox + ow + m && ox < x + lw + m && y < oy + oa + m && oy < y + la + m;
      const miolo = palco && [palco[e][0] + 50 * palco.tam, palco[e][1] + 100 * palco.tam, 980 * palco.tam, 780 * palco.tam], pega = (y, de, ate) => Math.max(0, Math.min(y + la, ate) - Math.max(y, de)); let menor = Infinity;
      for (let y = 60; menor && y + la < A - 40; y += 40) for (let x = 40; menor && x + lw <= W - 30; x += 40) { const c = (miolo && cruza(x, y, miolo, 0) ? pega(y, miolo[1], miolo[1] + miolo[3]) : 0) + (e === 'v' ? pega(y, 1400, A) / 2 : 0); if (c < menor && !outros.some(o => cruza(x, y, o))) { menor = c; r[e] = [x, y]; } }
      r.custo += r[e] ? menor : 1e4;
    }
    if (!melhor || r.custo < melhor.custo) melhor = r; if (!r.custo) break;
  }
  if (encaixa(o.tipo)) Object.assign(novo, { tam: melhor.tam, ...(melhor.v && { v: melhor.v }), ...(melhor.h && { h: melhor.h }) });
  meus.push(novo); salvar(); return novo;
}
const tamanhoDe = o => { const m = MOD[o.tipo], op = { ...padroes(m, o.estilo), ...o.opcoes }; return typeof m.tamanho === 'function' ? m.tamanho({ o: op, estado: Exemplo.estado, estilo: o.estilo }) : m.tamanho; };

/* troca o tema de tudo o que a pessoa já tem, com volta */
function vestirTudo(k, paleta = 0, depois = () => {}) {
  const antes = structuredClone(meus); let n = 0; meus.forEach(x => { if (x.solto || !MOD[x.tipo].estilos[k]) return; n++; x.estilo = k; for (const c of APARENCIA) delete x.opcoes[c]; Object.assign(x.opcoes, vestirPaleta(k, paleta)); });
  salvar(); depois(); avisar(n === 1 ? `1 overlay em ${FAMILIAS[k].nome}.` : `${n} overlays em ${FAMILIAS[k].nome}.`, () => { meus = antes; salvar(); depois(); });
}
/* leva a meta de teste até perto do fim ou até bater */
const testarMeta = (o, quanto) => { const op = { ...padroes(MOD[o.tipo], o.estilo), ...o.opcoes }, g = op.meta && Metas.ler().find(x => x.id === op.meta); if (g) return Exemplo.provarMeta(g, quanto); const n = Exemplo.estado.numeros, m = calcular(n[op.conta], op.alvo, op.passo), ir = q => Exemplo.encher(op.conta, m.de + (m.alvo - m.de) * q); if (quanto >= 1 && !m.bateu) return Exemplo.encher(op.conta, m.alvo); if (!m.bateu && m.trecho < quanto) return ir(quanto); Exemplo.encher(op.conta, m.bateu ? m.alvo * .35 : m.de); setTimeout(() => m.bateu ? Exemplo.encher(op.conta, m.alvo * quanto) : ir(quanto), 700); };

/* ---------- Prévia: o mesmo código que roda no OBS ---------- */
let vivas = new Set(); const vigia = new IntersectionObserver(l => l.forEach(e => { const v = e.target._previa; if (v) { v.visivel = e.isIntersecting; e.isIntersecting ? v.acordar() : v.dormir(); } }), { rootMargin: '80px' });
const comSom = Object.create(Exemplo.estado, { toca: { get: () => ajustes.volume }, fonteDoSom: { value: bytesDoSom } }); // só o palco de prova e o simulador tocam
const comSomDoSimulador = Object.create(comSom, { toca: { get: () => Live.toca ? ajustes.volume : 0 } });
const comSomNoPalco = o => Object.create(comSom, { toca: { get: () => (NoObs.ligado || o.id === 'jg') && !Live.toca && (o.id === 'prova' ? meus.some(x => ['momento', 'alerta'].includes(x.tipo) && NoObs.noAr(x.id)) : o.id === 'jg' ? meus.some(x => x.tipo === o.tipo && NoObs.noAr(x.id)) : NoObs.noAr(o.id)) ? 0 : ajustes.volume } }); // o mesmo teste não toca aqui e no OBS
const semJogo = Object.create(Exemplo.estado, { jogo: { value: null } }); // os cartões da página Jogos ficam sempre na amostra
const amostra = (tipo, x = {}) => { const p = Exemplo.PESSOAS[Math.random() * 10 | 0], g = Exemplo.PRESENTES[[0, 2, 3, 4, 5][Math.random() * 5 | 0]], q = 1 + (Math.random() * 5 | 0); return { id: 'a' + Math.random(), tipo, ...p, ...(tipo === 'presente' && { presente: g.nome, imagem: g.imagem, quantidade: q, moedas: q * g.moedas }), ...x, get estilo() { return ORDEM[vez % ORDEM.length]; }, texto: '' }; };
let vez = 0; const ORDEM = ['cometa', 'bau', 'portal', 'palco', 'estilhaco', 'coroa'];
function previa(o, { folga = .9, max = 1.2, semLaco = false, live = true, som = false } = {}) {
  const caixa = h('div.previa'), suporte = h('div.suporte'), m = MOD[o.tipo]; caixa.append(suporte); let peca, tempo, sono, cairam = 0;
  const encaixar = () => { if (!peca) return; const [w, a] = peca.tamanho(), W = caixa.clientWidth, A = caixa.clientHeight; if (!W) return; suporte.style.transform = `translate(-50%,-50%) scale(${Math.min(max, W * folga / w, A * folga / a)})`; suporte.style.width = w + 'px'; suporte.style.height = a + 'px'; };
  const laco = () => { clearTimeout(tempo); if (!v.visivel || document.hidden || !caixa.isConnected) return; if (o.tipo === 'fala') { peca.testar(vez++ % 3); if (!semLaco) tempo = setTimeout(laco, 12500); return; } if (o.tipo === 'clube') { peca.testar(vez++ % 4 === 3 ? 1 : 0); if (!semLaco) tempo = setTimeout(laco, 7600); return; } if (m.laco) { peca.testar(vez++ % 3 === 2 && o.tipo !== 'chuva' ? 1 : 0); if (!semLaco) tempo = setTimeout(laco, m.laco); return; } const manda = x => peca.receber(x); const a = amostra('presente'); vez++; manda({ t: 'alerta', v: { ...a, estilo: a.estilo, texto: `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 } }); if (!semLaco) tempo = setTimeout(laco, 5800); };
  const v = {
    el: caixa, visivel: false, get peca() { return peca; }, laco,
    dormir() { clearTimeout(sono); if (!som) sono = setTimeout(() => { if (v.visivel && !document.hidden) return; clearTimeout(tempo); peca?.tirar(); peca = undefined; cairam = 0; }, 1500); },
    acordar() { clearTimeout(sono); if (document.hidden) return; if (peca) { if (lacam(o)) laco(); return; } peca = montar(o, m, som ? comSomNoPalco(o) : o.id.startsWith('j-') ? semJogo : Exemplo.estado, Exemplo.conversa); suporte.append(peca.el); encaixar(); if (lacam(o)) laco(); if (som && (m.laco || o.tipo === 'fala' || (o.tipo === 'clube' && o.opcoes?.formato !== 'membros'))) setTimeout(() => peca?.testar(0), 500); if (o.tipo === 'sequencia') { const a = amostra('presente'); for (let i = 3; i < 9; i++) peca.receber({ t: 'evento', v: { ...a, quantidade: i } }); } if (['presentes', 'pote'].includes(o.tipo)) for (let i = 0; i < 6; i++) peca.receber({ t: 'evento', v: amostra('presente') }); if (o.tipo === 'efeito') peca.receber({ t: 'evento', v: amostra({ coracoes: 'curtidas', confete: 'seguir' }[o.estilo] || 'presente') }); },
    mudar(novo) { o = novo; if (peca) { peca.atualizar(novo); encaixar(); } }, receber(x) { if (!peca || !v.visivel || !live || (x.t === 'alerta') || (m.laco && !som && x.t === 'evento')) return; if (o.tipo === 'pote' && x.t === 'evento' && x.v.tipo === 'presente' && (cairam += x.v.quantidade || 1) > 60) { peca.tirar(); peca = undefined; cairam = 0; return v.acordar(); } peca.receber(x); if (x.t === 'parte') encaixar(); }, largar() { clearTimeout(tempo); clearTimeout(sono); vigia.unobserve(caixa); tam.disconnect(); peca?.tirar(); vivas.delete(v); },
  };
  const lacam = o => !som && (['alerta', 'momento', 'fala'].includes(o.tipo) || (o.tipo === 'clube' && o.opcoes?.formato !== 'membros') || (!!m.laco && !o.opcoes?.amostra));
  const tam = new ResizeObserver(encaixar); tam.observe(caixa); caixa._previa = v; vigia.observe(caixa); vivas.add(v); return v;
}
let vivo, simulador; // o palco do simulador continua entre as páginas
function abrirSimulador(v = !document.body.classList.contains('com-sim')) {
  document.body.classList.toggle('com-sim', v); $('#topo .simula')?.setAttribute('aria-expanded', v); if (!v) { vivo?.largar(); vivo = null; $('#sim').replaceChildren(); Exemplo.limpar(true); return; } if (vivo) return;
  const p = palco({ mini: true, som: true }); vivo = p.vivo; vivo.refazer = p.refazer; $('#sim').replaceChildren(h('div.linha', null, h('h2', null, 'Simulador'), soIcone('Fechar', 'fechar', () => abrirSimulador(false))), PG.simulador(p));
}
/* janela minimizada ou coberta: nada anima */
document.addEventListener('visibilitychange', () => vivas.forEach(v => { if (document.hidden) v.dormir?.(); else if (v.visivel) v.acordar?.(); }));
let batendo = 0; Exemplo.ouvir(m => { vivas.forEach(v => v.receber(m)); });
Live.ouvir(m => { if (m.t === 'evento') atividade(m.v); if (m.t === 'historico') refazerAtividade(); if (m.t === 'parte' && m.n === 'numeros' && !batendo) batendo = setTimeout(() => { batendo = 0; numerosVivos(); }, 300); });
const faixaDe = (o, cls, op) => { const v = previa(o, op); v.el.className += ' cena c-' + ajustes.fundo + ' ' + cls; return v; };

/* ---------- Moldura do app ---------- */
function lado() {
  $('#lado').replaceChildren(h('a.marca', { href: '#/inicio' }, h('i.sinal', null), h('b', null, 'Overlay Live'), versao()), CX.cartao(), h('nav', { 'aria-label': 'Áreas' }, AREAS.map(([g, l]) => h('div.grupo', null, g && h('h2', null, g), l.map(([id, nome, i, etapa]) => h('a' + (etapa > 1 ? '.depois' : ''), { href: '#/' + id, 'data-area': id }, ic(i), h('span', null, nome), etapa > 1 ? h('small', { title: 'Chega na etapa ' + etapa }, 'etapa ' + etapa) : id === 'meus' ? h('small.conta') : ''))))),
    h('div.pe', null, h('div.cores', { role: 'group', 'aria-label': 'Cor do painel' }, [['azul', 'Azul'], ['verde', 'Verde'], ['ambar', 'Âmbar'], ['rubi', 'Rubi'], ['grafite', 'Grafite']].map(([k, n]) => h('button.k-' + k, { type: 'button', title: n, 'aria-label': 'Cor ' + n, onclick() { ajustes.cor = k; vestir(); } }))), soIcone('Claro ou escuro', 'lua', () => { ajustes.tema = ajustes.tema === 'claro' ? 'escuro' : 'claro'; vestir(); })));
  contagem();
}
const contagem = () => { const c = $('.conta'); if (c) c.textContent = meus.filter(o => !o.solto).length; };
function vestir() { document.documentElement.dataset.tema = ajustes.tema; document.documentElement.dataset.cor = ajustes.cor; document.querySelectorAll('.cores button').forEach(b => b.setAttribute('aria-pressed', b.className === 'k-' + ajustes.cor)); guardarAjustes(); }
function topo() {
  const abre = botao('Simular', 'simular', () => abrirSimulador(), '.simula'); addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('lado-aberto'); });
  $('#topo').replaceChildren(soIcone('Abrir o menu', 'menu', () => document.body.classList.toggle('lado-aberto'), '.sanduiche'), CX.etiqueta(), h('div.vao'), abre, botao('Link de tudo junto', 'link', () => copiar(link(), ajustes.deitada ? [1920, 1080] : [1080, 1920])));
}
const cabeca = (t, s, ...lado) => h('div.cabeca', null, h('div', null, h('h1', null, t), s && h('p', null, s)), lado.length ? h('div.acoes', null, lado.flat()) : '');

/* ---------- Início ---------- */
const FEZ = { presente: e => `mandou ${e.quantidade > 1 ? num(e.quantidade) + '× ' : ''}${nomePresente(e.presente)}`, seguir: () => 'seguiu você', compartilhar: () => 'compartilhou', curtidas: e => `curtiu ${num(e.quantidade)} vezes`, meta: e => e.meta.quando === 'premio' ? `liberou: ${e.texto}` : `completou ${e.meta.nome}`, clube: e => e.entrou ? 'entrou para o clube' : `subiu para o nível ${e.clube} do clube`, roleta: e => `tirou ${e.texto}`, batalha: () => 'venceu a batalha', enquete: e => `Enquete: venceu ${e.texto}`, leilao: e => `levou: ${e.texto}`, maratona: () => 'A maratona chegou a zero', nivel: e => `subiu para o nível ${e.nivel}`, comentario: e => e.texto, assinar: () => 'assinou o canal', aviso: e => e.texto, jogo: e => e.resultado?.indice < 0 ? 'O chefe venceu' : 'venceu ' + ({ chefe: 'o chefão', corrida: 'a corrida', arena: 'a arena', palavra: 'a palavra secreta', quiz: 'o quiz' }[e.resultado?.id] || 'o jogo') };
const linhaDe = e => h('li.a-' + e.tipo, { 'data-id': e.id }, e.foto ? h('img', { src: e.foto, alt: '' }) : h('i.semfoto', null, [...e.nome || '?'][0].toUpperCase()), h('b', null, e.nome), h('span', null, FEZ[e.tipo]?.(e) || ''), e.moedas ? h('em', null, num(e.moedas)) : '');
const refazerAtividade = () => { const l = $('#atividade'); if (!l) return; l.replaceChildren(); Live.historico.forEach(atividade); if (!l.children.length) l.append(h('li.vazia', null, 'Quando a live começar, os presentes, seguidores e comentários aparecem aqui.')); };
function atividade(e) { const l = $('#atividade'); if (!l) return; l.querySelector('.vazia')?.remove(); if (!FEZ[e.tipo]) return; const antes = l.querySelector(`[data-id="${e.id}"]`), n = linhaDe(e); antes ? antes.replaceWith(n) : l.prepend(n); while (l.children.length > 14) l.lastChild.remove(); }
function numerosVivos() { document.querySelectorAll('[data-num]').forEach(e => { e.textContent = num(Live.estado.numeros[e.dataset.num]); }); }
function inicio() {
  const mini = palco({ mini: true }), sem = h('p.nada', null, 'Nada ligado ainda. Escolha algo na galeria.');
  const passos = [['1', 'Escolha na galeria', 'Pegue os overlays e deixe do seu jeito.', '#/galeria'], ['2', 'Arrume a sua tela', 'Arraste cada um para o lugar certo.', '#/tela'], ['3', 'Cole o link no OBS', 'Um link para cada overlay, ou um só com todos juntos.', '#/meus']];
  return [cabeca('Início', 'O que está na sua live agora.', CX.estados()), CX.bloco(),
    h('section.numeros', null, [['assistindo', 'Assistindo'], ['moedas', 'Moedas'], ['curtidas', 'Curtidas'], ['seguidores', 'Novos seguidores']].map(([k, n]) => h('div', null, h('span', null, n), h('b', { 'data-num': k }, num(Live.estado.numeros[k]))))),
    h('div.inicio', null, h('section.cartao.ativ', null, h('h2', null, 'Atividade'), h('ul', { id: 'atividade' })), h('section.cartao.na-tela', null, h('div.linha', null, h('h2', null, 'Na tela'), h('a', { href: '#/tela' }, 'Arrumar')), meus.some(o => o.na_tela) ? mini.el : sem),
      h('section.passos', null, passos.map(([n, t, s, u]) => h('a', { href: u }, h('b', null, t), h('span', null, s)))))];
}

/* ---------- Galeria ---------- */
let filtro = { grupo: 'Todos', colecao: '', busca: '' };
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function galeria() {
  const grade = h('div.grade'), grupos = ['Todos', ...new Set(TIPOS.map(t => MOD[t].grupo))], abas = h('div.abas', { role: 'group', 'aria-label': 'Categorias' }), col = h('div.colecoes'), vazio = h('p.nada', { hidden: true }, 'Nenhum overlay com esse nome.'), cards = {};
  const pintar = () => {
    abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === filtro.grupo)); col.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === filtro.colecao)); let n = 0;
    for (const t of TIPOS) { const m = MOD[t], sim = (filtro.grupo === 'Todos' || m.grupo === filtro.grupo) && (!filtro.busca || semAcento(m.nome + ' ' + m.grupo + ' ' + m.resumo).includes(semAcento(filtro.busca))); cards[t].hidden = !sim; n += sim; if (filtro.colecao && m.estilos[filtro.colecao] && cards[t]._o.estilo !== filtro.colecao) cards[t]._estilo(filtro.colecao); } vazio.hidden = n > 0;
  };
  col.append(...Object.entries(FAMILIAS).map(([k, f]) => { const v = previa({ id: 'x', tipo: 'numeros', estilo: k, opcoes: { titulo: 'na live' } }, { folga: .84 }); v.el.classList.add('cena', 'c-' + ajustes.fundo); return h('button', { type: 'button', 'data-c': k, onclick() { filtro.colecao = filtro.colecao === k ? '' : k; pintar(); } }, v.el, h('b', null, f.nome), h('small', null, f.frase)); }));
  abas.append(...grupos.map(g => h('button', { type: 'button', 'data-g': g, onclick() { filtro.grupo = g; pintar(); } }, g)));
  TIPOS.forEach((t, i) => {
    const m = MOD[t], ks = Object.keys(m.estilos), o = { id: 'g-' + t, tipo: t, estilo: filtro.colecao && m.estilos[filtro.colecao] ? filtro.colecao : ks[i % ks.length], opcoes: {} }, v = faixaDe(o, 'capa'), nome = h('small'), trilha = h('div.trilha', { role: 'group', 'aria-label': 'Estilos de ' + m.nome });
    const est = k => { o.estilo = k; v.mudar({ ...o }); if (['alerta', 'momento', 'fala'].includes(t)) v.laco(); nome.textContent = m.estilos[k].nome; trilha.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); };
    trilha.append(...ks.map(k => { const op = padroes(m, k); return h('button', { type: 'button', title: m.estilos[k].nome, 'aria-label': m.estilos[k].nome, 'data-k': k, style: `--a:${op.fundo || '#20242c'};--b:${op.cor}`, onclick: () => est(k) }); }));
    const abrir = () => { rascunho = { tipo: t, estilo: o.estilo, opcoes: {} }; location.hash = '#/criar/' + t; };
    v.el.addEventListener('click', abrir); const c = cards[t] = h('article.card', null, v.el, h('div.txt', null, h('div.linha', null, h('h3', null, m.nome), nome), h('p', null, m.resumo), trilha, h('div.linha.fim', null, botao('Personalizar', 'editar', abrir), botao('Adicionar', 'mais', () => { const n = adicionar(o); avisar(`${n.nome} está na sua tela.`, () => { meus = meus.filter(x => x !== n); salvar(); }); }, '.forte')), h('button.bt.copia-link', { type: 'button', title: 'Copia o link só deste overlay, neste estilo', onclick() { const n = meus.find(x => x.tipo === t && x.estilo === o.estilo && !Object.keys(x.opcoes).length) || adicionar(o, false); copiarDe(n); } }, ic('link'), h('span', null, 'Copiar link'), h('small', null, tamanhoTxt(o))))); c._o = o; c._estilo = est; est(o.estilo); grade.append(c);
  });
  const busca = h('input', { type: 'search', placeholder: 'Buscar overlay', 'aria-label': 'Buscar overlay', value: filtro.busca, oninput: e => { filtro.busca = e.target.value; pintar(); } });
  pintar(); return [cabeca('Galeria de overlays', `${TIPOS.length} tipos. Escolha uma coleção para ver todos no mesmo estilo.`, fundos()), col, h('div.barra', null, abas, h('label.busca', null, ic('busca'), busca)), grade, vazio];
}
function fundos(ao) { const g = h('div.troca', { role: 'group', 'aria-label': 'Fundo das prévias' }, [['jogo', 'Jogo'], ['camera', 'Câmera'], ['vazio', 'Vazio']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': ajustes.fundo === k, onclick() { ajustes.fundo = k; guardarAjustes(); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); document.querySelectorAll('.cena').forEach(c => { c.classList.remove('c-jogo', 'c-camera', 'c-vazio'); c.classList.add('c-' + k); }); } }, n))); return g; }

/* ---------- Personalizar ---------- */
let rascunho;
function campo(op, valor, mudar) {
  const id = 'c-' + op.id; let e, extra = '';
  if (op.tipo === 'liga') { e = h('input', { type: 'checkbox', id, checked: !!valor, onchange: () => mudar(e.checked) }); return h('label.campo.liga', null, h('span', null, op.nome), e, h('i.chave')); }
  if (op.tipo === 'roleta') { e = h('select', { id, onchange: () => mudar(e.value) }, h('option', { value: '', selected: !valor }, 'A primeira'), Dinamicas.ler('roletas').map(x => h('option', { value: x.id, selected: x.id === valor }, x.nome || 'Sem nome'))); return h('div.campo', null, h('label', { htmlFor: id }, op.nome), h('span', null, e, h('a.so', { href: '#/roleta', title: 'Abrir a página Roleta', 'aria-label': 'Abrir a página Roleta' }, ic('editar')))); }
  if (op.tipo === 'meta' || op.tipo === 'contador') { const l = op.tipo === 'meta' ? Metas.ler() : Contadores.ler(); e = h('select', { id, onchange: () => mudar(e.value) }, h('option', { value: '', selected: !valor }, op.tipo === 'meta' ? op.com ? 'Nenhuma' : 'Só deste overlay' : 'O primeiro'), l.map(x => h('option', { value: x.id, selected: x.id === valor }, x.nome || 'Sem nome'))); return h('div.campo', null, h('label', { htmlFor: id }, op.nome), h('span', null, e, h('a.so', { href: '#/metas', title: 'Abrir a página Metas', 'aria-label': 'Abrir a página Metas' }, ic('editar')))); }
  if (op.tipo === 'imagem' || op.tipo === 'video') return campoArquivo(op, valor, mudar);
  if (op.tipo === 'presente') return PG.campoPresente(op, valor, mudar); if (op.tipo === 'presentes') return PG.campoPresentes(op, valor, mudar);
  if (op.tipo === 'escolha') { if (op.itens.length <= 3 && op.itens.every(x => x[1].length < 15)) { const g = h('div.troca', { role: 'group', 'aria-label': op.nome }, op.itens.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': k === valor, onclick() { g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); mudar(k); } }, n))); return h('div.campo', null, h('span', null, op.nome), g); } e = h('select', { id, onchange: () => mudar(e.value) }, op.itens.map(([k, n]) => h('option', { value: k, selected: k === valor }, n))); }
  else if (op.tipo === 'faixa') { extra = h('output', null, valor + (op.unidade || '')); e = h('input', { type: 'range', id, min: op.min, max: op.max, value: valor, oninput: () => { extra.textContent = e.value + (op.unidade || ''); mudar(+e.value); } }); return h('div.campo.larga', null, h('label', { htmlFor: id }, op.nome), extra, e); }
  else if (op.tipo === 'cor') { const t = h('code', null, valor); e = h('input', { type: 'color', id, value: valor, oninput: () => { t.textContent = e.value; mudar(e.value); } }); return h('label.campo.cor', null, h('span', null, op.nome), t, e); }
  else if (op.tipo === 'numero') { e = h('input', { type: 'number', id, value: valor, oninput: () => e.value !== '' && mudar(Math.max(op.min ?? -1e9, +e.value)) }); if (op.min != null) e.min = op.min; }
  else { e = h('input', { type: 'text', id, value: valor, maxLength: 160, oninput: () => mudar(e.value) }); return h('div.campo.larga', null, h('label', { htmlFor: id }, op.nome), e); }
  return h('div.campo', null, h('label', { htmlFor: id }, op.nome), e);
}
function editor(o, novo) {
  const m = MOD[o.tipo], v = faixaDe(o, 'palcao', { folga: .84, max: 1.6, som: !!m.testes, live: true }), form = h('div.form'), tiras = h('div.tiras', { role: 'group', 'aria-label': 'Estilos' }), minis = {}; const volta = novo ? '#/galeria' : o.solto ? '#/cenas' : '#/meus';
  const elo = h('div'), pintarElo = () => { novo || o.solto || elo.replaceChildren(linkDe(o)); }; pintarElo(); const mudou = () => { v.mudar({ ...o, opcoes: { ...o.opcoes } }); if (!novo) salvar(); pintarElo(); };
  const montarForm = () => {
    const val = { ...padroes(m, o.estilo), ...o.opcoes }, todas = opcoesDe(m), pr = todas.filter(x => m.opcoes?.includes(x) && x.tipo !== 'cor'), ap = todas.filter(x => !pr.includes(x)), faz = x => campo(x, val[x.id], y => { const pd = padroes(m, o.estilo)[x.id]; y === pd ? delete o.opcoes[x.id] : o.opcoes[x.id] = y; mudou(); volta1.disabled = !Object.keys(o.opcoes).length; if (x.tipo === 'meta') montarForm(); });
    const volta1 = botao('Voltar ao original', 'desfazer', () => { o.opcoes = {}; mudou(); montarForm(); }); volta1.disabled = !Object.keys(o.opcoes).length;
    form.replaceChildren(novo ? '' : h('div.campo.larga', null, h('label', { htmlFor: 'c-nome' }, 'Nome no seu app'), h('input', { id: 'c-nome', type: 'text', maxLength: 60, value: o.nome, oninput: e => { o.nome = e.target.value; salvar(); } })), h('h3', null, 'Conteúdo'), ...pr.filter(x => !(x.sem && val[x.sem]) && !(x.com && !val[x.com])).map(faz), h('h3', null, 'Aparência'), PT.paletas(o.estilo, i => { for (const c of APARENCIA) delete o.opcoes[c]; Object.assign(o.opcoes, vestirPaleta(o.estilo, i)); mudou(); montarForm(); }, o.opcoes), ...ap.map(faz), volta1);
  };
  for (const k in m.estilos) { const p = previa({ id: 'm', tipo: o.tipo, estilo: k, opcoes: ['momento', 'alerta', 'efeito', 'pote', 'presentes'].includes(o.tipo) ? {} : { formato: o.opcoes.formato ?? padroes(m, k).formato, cena: o.opcoes.cena ?? padroes(m, k).cena, parado: true } }, { folga: .86, live: false }); p.el.classList.add('cena', 'c-' + ajustes.fundo); tiras.append(minis[k] = h('button', { type: 'button', 'aria-pressed': k === o.estilo, onclick() { o.estilo = k; for (const x of APARENCIA) delete o.opcoes[x]; for (const j in minis) minis[j].setAttribute('aria-pressed', j === k); mudou(); if (['alerta', 'momento'].includes(o.tipo)) v.laco(); montarForm(); } }, p.el, h('span', null, m.estilos[k].nome))); }
  montarForm();
  const testes = { alerta: 1, momento: 1 }[o.tipo] && ({ alerta: [['Rosa', () => amostra('presente', { presente: 'Rose', imagem: Exemplo.PRESENTES[0].imagem, quantidade: 1, moedas: 1 })], ['Leão', () => amostra('presente', { presente: 'Lion', imagem: Exemplo.PRESENTES[5].imagem, quantidade: 1, moedas: 29999 })], ['Combo', 'combo'], ['Seguidor', () => amostra('seguir')]] }).alerta;
  const noObs = x => { novo || NoObs.mandar({ ids: [o.id], ...x }); }, noFim = a => ({ t: 'alerta', v: { ...a, fim: Date.now() + 5200 } });
  const testar = i => { v.peca?.testar(i, () => amostra('presente')); noObs({ i, amostras: Array.from({ length: 12 }, () => amostra('presente')), partes: NoObs.partes(m.usa) }); }, dispara = (...x) => { const e = Exemplo.disparar(...x); noObs({ m: { t: 'evento', v: { soma: e.quantidade || 1, ...e, teste: true } } }); };
  const testaMeta = q => { testarMeta(o, q); const op = { ...padroes(m, o.estilo), ...o.opcoes }; if (!op.meta || !Metas.ler().some(x => x.id === op.meta)) noObs({ quase: { conta: op.conta, alvo: op.alvo, passo: op.passo, q }, m: { t: 'evento', v: { ...amostra('presente'), teste: true } } }); };
  let tc; const prova = f => { clearInterval(tc); const manda = a => { v.peca?.receber({ t: 'alerta', v: a }); noObs({ m: noFim(a) }); }; if (f !== 'combo') { v.laco(); clearInterval(tc); return manda(f()); } const a = amostra('presente', { presente: 'Rose', imagem: Exemplo.PRESENTES[0].imagem, quantidade: 1 }); v.laco(); let n = 0; tc = setInterval(() => { n += 3; manda({ ...a, quantidade: n, moedas: n }); if (n > 27) clearInterval(tc); }, 240); };
  const acoes = novo ? [botao('Copiar link para o OBS', 'link', () => { const n = adicionar(o, false); location.hash = '#/editar/' + n.id; copiarDe(n); }), botao('Adicionar à minha tela', 'mais', () => { const n = adicionar(o); location.hash = '#/editar/' + n.id; avisar(`${n.nome} está na sua tela.`); }, '.forte')] : [h('a.bt', { href: '#/tela' }, ic('tela'), h('span', null, 'Ver na minha tela'))];
  return [h('a.voltar', { href: volta }, ic('voltar'), novo ? 'Galeria' : o.solto ? 'Cenas' : 'Meus overlays'), cabeca(novo ? m.nome : o.nome || m.nome, m.resumo, o.solto ? '' : acoes),
    h('div.editor', null, h('div.esq', null, v.el, h('div.linha.sob', null, fundos(), h('div.testes', null, m.testes ? m.testes.map((n, i) => botao(n, 'tocar', () => testar(i), i ? '' : '.forte')) : testes ? testes.map(([n, f]) => botao(n, 'tocar', () => prova(f))) : o.tipo === 'roleta' ? botao('Girar', 'tocar', Exemplo.girar) : ['meta', 'metaviva'].includes(o.tipo) ? [botao('Mandar presente', 'tocar', () => dispara('presente', { presente: Exemplo.PRESENTES[2 + (Math.random() * 2 | 0)].nome, quantidade: 2, quieto: true })), botao('Quase lá', 'tocar', () => testaMeta(.92)), botao('Bater a meta', 'tocar', () => testaMeta(1))] : ['presentes', 'efeito', 'destaques', 'sequencia', 'duelo', 'maratona', 'batalha', 'ranking', 'ultimo'].includes(o.tipo) ? botao('Testar com um presente', 'tocar', () => { if (o.tipo === 'efeito') { const t = { coracoes: 'curtidas', confete: 'seguir' }[o.estilo] || 'presente'; for (let i = 0; i < 3; i++) setTimeout(() => { const e = { ...amostra(t), soma: 1, teste: true }; v.peca.receber({ t: 'evento', v: e }); noObs({ m: { t: 'evento', v: e } }); }, i * 200); } else if (o.tipo === 'duelo') { const op = { ...padroes(m, o.estilo), ...o.opcoes }; dispara('presente', { presente: Math.random() < .5 ? op.a : op.b, quieto: true }); } else if (o.tipo === 'sequencia') { const id = 'q' + Date.now(), pessoa = Exemplo.PESSOAS[Math.random() * 10 | 0]; for (let i = 3; i < 14; i++) setTimeout(() => dispara('presente', { id, pessoa, presente: 'Doughnut', quantidade: i, quieto: true }), (i - 3) * 260); } else if (o.tipo === 'ultimo' && { seguidor: 'seguir', compartilhou: 'compartilhar' }[o.opcoes.que ?? 'seguidor']) dispara({ seguidor: 'seguir', compartilhou: 'compartilhar' }[o.opcoes.que ?? 'seguidor'], { quieto: true }); else dispara('presente', { presente: Exemplo.PRESENTES[2 + (Math.random() * 2 | 0)].nome, quantidade: 2, quieto: true }); }) : o.tipo === 'chat' ? botao('Mandar comentário', 'tocar', () => dispara('comentario')) : '')), m.testes || testes || ['meta', 'metaviva', 'presentes', 'efeito', 'destaques', 'sequencia', 'duelo', 'ultimo', 'chat'].includes(o.tipo) ? testesNoObs(() => [o.id], novo) : '', h('h3', null, 'Estilo'), tiras), h('section.cartao.lateral', { 'aria-label': 'Opções' }, elo, form))];
}

/* ---------- Meus overlays ---------- */
function meusOverlays() {
  const lista = h('div.lista'); const pintar = () => { lista.replaceChildren(...meus.filter(o => !o.solto).map(o => {
    const v = faixaDe(o, 'mini'), liga = h('input', { type: 'checkbox', checked: o.na_tela, onchange: () => { o.na_tela = liga.checked; salvar(); } });
    return h('div.item', null, h('a.vai', { href: '#/editar/' + o.id, 'aria-label': 'Personalizar ' + o.nome }, v.el), h('div.quem', null, h('a', { href: '#/editar/' + o.id }, o.nome), h('small', null, `${MOD[o.tipo].nome} · ${MOD[o.tipo].estilos[o.estilo]?.nome}`), h('code', null, link(o.id))), h('label.liga', null, liga, h('i.chave'), h('span', null, 'Na tela')), h('div.acoes', null, h('button.bt.copia-link', { type: 'button', 'aria-label': 'Copiar o link de ' + o.nome, onclick: () => copiarDe(o) }, ic('link'), h('span', null, 'Copiar link'), h('small', null, tamanhoTxt(o))), soIcone('Personalizar', 'editar', () => { location.hash = '#/editar/' + o.id; }), soIcone('Duplicar', 'duplicar', () => { adicionar(o, o.na_tela); pintar(); }), soIcone('Apagar', 'lixo', () => { const i = meus.indexOf(o); meus.splice(i, 1); salvar(); pintar(); avisar(`${o.nome} foi apagado.`, () => { meus.splice(i, 0, o); salvar(); if (location.hash === '#/meus') pintar(); }); })));
  })); if (!meus.some(o => !o.solto)) lista.append(h('p.nada', null, 'Você ainda não tem overlays. ', h('a', { href: '#/galeria' }, 'Abrir a galeria'))); };
  pintar(); return [cabeca('Meus overlays', 'Cada um tem o seu link para o OBS. O interruptor diz o que entra também no link de tudo junto.', h('a.bt', { href: '#/galeria' }, ic('mais'), h('span', null, 'Pegar mais'))), h('section.cartao.unico', null, h('div', null, h('b', null, 'Link de tudo junto'), h('span', null, `Uma fonte só leva todos os que estão ligados. É o jeito mais leve. Tamanho no OBS: ${ajustes.deitada ? '1920 × 1080' : '1080 × 1920'}.`)), h('code', null, link()), botao('Copiar', 'copiar', () => copiar(link(), ajustes.deitada ? [1920, 1080] : [1080, 1920]))), lista];
}

/* ---------- Minha tela ---------- */
function palco({ mini, escolher, mexeu, som } = {}) { // o que o link único mostra, em 1080x1920 ou 1920x1080
  const tela = h('div.tela' + (mini ? '.pequena' : '')), dentro = h('div.dentro'), pecas = new Map(), box = h('div.moldura-tela.cena.c-' + ajustes.fundo, null, tela); tela.append(dentro); let k = 1, sel;
  const eixo = () => ajustes.deitada ? 'h' : 'v', W = () => ajustes.deitada ? 1920 : 1080, A = () => ajustes.deitada ? 1080 : 1920;
  const pos = o => { const p = pecas.get(o.id); if (!p) return; const [x, y] = o[eixo()], [w, a] = p.peca.tamanho(); Object.assign(p.el.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: a + 'px', transform: `scale(${o.tam})` }); p.el.style.setProperty('--k', 1 / (k * o.tam)); };
  const medir = () => { k = tela.clientWidth / W(); dentro.style.transform = `scale(${k})`; dentro.style.width = W() + 'px'; dentro.style.height = A() + 'px'; meus.forEach(pos); };
  const refazer = () => { box.style.aspectRatio = `${W()}/${A()}`; box.classList.toggle('deitada', ajustes.deitada); pecas.forEach(p => p.peca.tirar()); pecas.clear(); dentro.replaceChildren(); for (const o of meus) if (o.na_tela) { const peca = montar(o, MOD[o.tipo], som ? comSomDoSimulador : Exemplo.estado, Exemplo.conversa), el = h('div.posta', { 'data-id': o.id }, peca.el); if (!mini) { el.append(h('i.alca')); el.tabIndex = 0; el.setAttribute('role', 'button'); el.setAttribute('aria-label', o.nome); } pecas.set(o.id, { peca, el }); dentro.append(el); } medir(); alertas(); };
  let ta; const alertas = () => { clearTimeout(ta); if (som) return; if (!box.isConnected && ta) return; ta = setTimeout(alertas, 5600); for (const o of meus) if (o.na_tela && ['alerta', 'momento'].includes(o.tipo)) { const a = amostra('presente'); pecas.get(o.id)?.peca.receber({ t: 'alerta', v: { ...a, estilo: a.estilo, texto: `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 } }); } meus.forEach(o => o.na_tela && o.tipo === 'fala' && !(vez % 2) && pecas.get(o.id)?.peca.testar(0)); vez++; };
  const obs = new ResizeObserver(medir); obs.observe(box); const v = { receber(m) { if (m.t === 'alerta' && !som) return; pecas.forEach(p => p.peca.receber(m)); if (m.t === 'parte' && m.n === 'enquete') meus.forEach(pos); }, largar() { clearTimeout(ta); obs.disconnect(); pecas.forEach(p => p.peca.tirar()); vivas.delete(v); } }; vivas.add(v);
  const marcar = id => { sel = id; pecas.forEach((p, i) => p.el.classList.toggle('sel', i === id)); };
  if (!mini) {
    const guia = [h('i.guia.x', { hidden: true }), h('i.guia.y', { hidden: true })]; tela.append(...guia);
    dentro.addEventListener('pointerdown', e => {
      const naAlca = e.target.classList.contains('alca'), el = naAlca ? e.target.closest('.posta') : document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('.posta')).filter(x => x && dentro.contains(x)).sort((x, y) => { const a = x.getBoundingClientRect(), b = y.getBoundingClientRect(); return a.width * a.height - b.width * b.height; })[0]; if (!el) return escolher?.(null); /* o menor debaixo do dedo: um palco grande não tapa os outros */ const o = meus.find(x => x.id === el.dataset.id), alca = e.target.classList.contains('alca'), [x0, y0] = o[eixo()], t0 = o.tam, [w, a] = pecas.get(o.id).peca.tamanho(), X = e.clientX, Y = e.clientY; e.preventDefault(); el.focus({ preventScroll: true }); escolher?.(o.id); el.setPointerCapture(e.pointerId);
      const anda = ev => {
        const dx = (ev.clientX - X) / k, dy = (ev.clientY - Y) / k; if (alca) o.tam = Math.round(Math.min(3, Math.max(.2, t0 + Math.max(dx / w, dy / a))) * 100) / 100;
        else { let x = x0 + dx, y = y0 + dy; const cx = Math.abs(x + w * o.tam / 2 - W() / 2) < 14, cy = Math.abs(y + a * o.tam / 2 - A() / 2) < 14; if (cx) x = (W() - w * o.tam) / 2; if (cy) y = (A() - a * o.tam) / 2; guia[0].hidden = !cx; guia[1].hidden = !cy; o[eixo()] = [Math.round(Math.min(W() - 40, Math.max(40 - w * o.tam, x))), Math.round(Math.min(A() - 40, Math.max(40 - a * o.tam, y)))]; }
        pos(o); mexeu?.(o);
      }, solta = () => { el.removeEventListener('pointermove', anda); guia[0].hidden = guia[1].hidden = true; salvar(); }; el.addEventListener('pointermove', anda); el.addEventListener('pointerup', solta, { once: true }); el.addEventListener('pointercancel', solta, { once: true });
    });
    dentro.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], o = meus.find(x => x.id === e.target.dataset?.id); if (!o) return; if (e.key === 'Enter' || e.key === ' ') return escolher?.(o.id); if (!d) return; e.preventDefault(); const q = e.shiftKey ? 10 : 2; o[eixo()] = [o[eixo()][0] + d[0] * q, o[eixo()][1] + d[1] * q]; pos(o); mexeu?.(o); salvar(); });
  }
  refazer(); return { el: box, vivo: v, refazer, pos, marcar, eixo, atualizar(o) { pecas.get(o.id)?.peca.atualizar(o); pos(o); }, trazer: tela };
}
function minhaTela() {
  let sel; const camadas = h('div.camadas'), props = h('div.props'), area = h('div.tiktok', { hidden: true }, h('i.t1'), h('i.t2'), h('i.t3'));
  const p = palco({ escolher: id => { sel = id; p.marcar(id); pintar(); }, mexeu: () => numeros() }); p.trazer.append(area);
  const numeros = () => { const o = meus.find(x => x.id === sel); if (!o) return; for (const [q, y] of [['#px', o[p.eixo()][0]], ['#py', o[p.eixo()][1]], ['#pt', Math.round(o.tam * 100)]]) { const e = props.querySelector(q); if (e && e !== document.activeElement) e.value = y; } const s = props.querySelector('#ps'); if (s) s.textContent = Math.round(o.tam * 100) + '%'; };
  const pintar = () => {
    camadas.replaceChildren(...[...meus].reverse().filter(o => !o.solto).map(o => h('div.camada' + (o.id === sel ? '.sel' : ''), null, h('button', { type: 'button', onclick: () => { sel = o.id; p.marcar(sel); pintar(); } }, o.nome, h('small', null, MOD[o.tipo].estilos[o.estilo]?.nome)), soIcone(o.na_tela ? 'Tirar da tela' : 'Pôr na tela', o.na_tela ? 'olho' : 'semolho', () => { o.na_tela = !o.na_tela; salvar(); p.refazer(); p.marcar(sel); pintar(); }))));
    const o = meus.find(x => x.id === sel); if (!o) return props.replaceChildren(h('h2', null, 'Vestir tudo'), h('p', null, 'Troca o estilo de todos os overlays da tela de uma vez.'), h('div.vestir', null, Object.entries(FAMILIAS).map(([k, f]) => h('button', { type: 'button', style: `--a:${f.opcoes.fundo};--b:${f.opcoes.cor}`, onclick: () => vestirTudo(k, 0, () => { p.refazer(); pintar(); }) }, h('i'), f.nome))));
    const nm = (id, t, val, f) => h('div.campo', null, h('label', { htmlFor: id }, t), h('input', { id, type: 'number', value: val, oninput: e => { if (e.target.value !== '') { f(+e.target.value); p.pos(o); salvar(); } } }));
    const tam = h('input', { type: 'range', id: 'pt', min: 20, max: 300, value: Math.round(o.tam * 100), oninput: () => { o.tam = tam.value / 100; p.pos(o); numeros(); salvar(); } }), e = p.eixo(), [w, a] = tamanhoDe(o), W = ajustes.deitada ? 1920 : 1080, A = ajustes.deitada ? 1080 : 1920;
    props.replaceChildren(h('h2', null, o.nome), linkDe(o), h('div.campo.larga', null, h('label', { htmlFor: 'pt' }, 'Tamanho'), h('output', { id: 'ps' }, Math.round(o.tam * 100) + '%'), tam), nm('px', 'Da esquerda', o[e][0], n => o[e][0] = n), nm('py', 'De cima', o[e][1], n => o[e][1] = n),
      botao('Centralizar', 'guia', () => { o[e][0] = Math.round((W - w * o.tam) / 2); p.pos(o); numeros(); salvar(); }), h('div.ordem', null, botao('Para frente', null, () => { const i = meus.indexOf(o); if (i < meus.length - 1) { meus.splice(i, 1); meus.splice(i + 1, 0, o); salvar(); p.refazer(); p.marcar(sel); pintar(); } }), botao('Para trás', null, () => { const i = meus.indexOf(o); if (i > 0) { meus.splice(i, 1); meus.splice(i - 1, 0, o); salvar(); p.refazer(); p.marcar(sel); pintar(); } })), h('a.bt', { href: '#/editar/' + o.id }, ic('editar'), h('span', null, 'Personalizar')), botao('Concluir', null, () => { sel = null; p.marcar(null); pintar(); }));
  };
  const lados = h('div.troca', { role: 'group', 'aria-label': 'Formato da tela' }, [[false, 'Em pé'], [true, 'Deitada']].map(([x, n]) => h('button', { type: 'button', 'aria-pressed': ajustes.deitada === x, onclick() { ajustes.deitada = x; guardarAjustes(); lados.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); p.refazer(); p.marcar(sel); pintar(); area.classList.toggle('some', x); zona.disabled = x; } }, n)));
  const zona = botao('O que o TikTok cobre (aprox.)', 'aovivo', () => { area.hidden = !area.hidden; zona.setAttribute('aria-pressed', !area.hidden); }); zona.setAttribute('aria-pressed', 'false'); area.classList.toggle('some', ajustes.deitada); zona.disabled = ajustes.deitada; pintar();
  return [cabeca('Minha tela', 'Arraste para mudar de lugar e puxe o canto para mudar o tamanho.', lados, zona, fundos()), h('div.estudio', null, h('section.cartao', null, h('div.linha', null, h('h2', null, 'Camadas'), h('a', { href: '#/galeria' }, 'Pegar mais')), camadas), h('div.meio', null, p.el), h('section.cartao', null, props))];
}

/* ---------- Sons ---------- */
let filtroSom = { grupo: 'Todos', busca: '' };
function sons() {
  const lista = h('div.sons'), abas = h('div.abas', { role: 'group', 'aria-label': 'Categorias de som' }); let todos = [], tocando;
  const parar = () => { tocando?.classList.remove('toca'); tocando = null; };
  const pintar = () => {
    abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === filtroSom.grupo)); const l = todos.filter(s => (filtroSom.grupo === 'Todos' || (filtroSom.grupo === 'Favoritos' ? ajustes.favoritos.includes(s.id) : s.grupo === filtroSom.grupo)) && semAcento(s.nome + ' ' + s.grupo).includes(semAcento(filtroSom.busca)));
    lista.replaceChildren(...l.map(s => { const fav = soIcone('Favorito', 'estrela', () => { const i = ajustes.favoritos.indexOf(s.id); i < 0 ? ajustes.favoritos.push(s.id) : ajustes.favoritos.splice(i, 1); guardarAjustes(); fav.setAttribute('aria-pressed', i < 0); if (filtroSom.grupo === 'Favoritos') pintar(); }, '.fav'); fav.setAttribute('aria-pressed', ajustes.favoritos.includes(s.id));
      const d = h('div.som', { style: `--d:${s.segundos}s` }, h('button.toque', { type: 'button', 'aria-label': 'Ouvir ' + s.nome, async onclick() { if (tocando === d) { pararSom(); return parar(); } parar(); tocando = d; try { await tocar(s.id, ajustes.volume, () => tocando === d && parar()); if (tocando === d) d.classList.add('toca'); } catch { parar(); avisar('Não deu para tocar esse som aqui.'); } } }, ic('tocar'), ic('parar')), h('div', null, h('b', null, s.nome), h('small', null, `${s.grupo} · ${String(s.segundos).replace('.', ',')} s`)), soIcone('Pôr na mesa de som', 'mais', () => PG.porNaMesa(s.id, s.nome)), fav, h('i.anda')); return d; })); if (!l.length) lista.append(h('p.nada', null, filtroSom.grupo === 'Favoritos' ? 'Toque na estrela de um som para guardar aqui.' : 'Nenhum som com esse nome.'));
  };
  catalogo().then(l => { todos = l; abas.append(...['Todos', 'Favoritos', ...new Set(l.map(s => s.grupo))].map(g => h('button', { type: 'button', 'data-g': g, onclick() { filtroSom.grupo = g; pintar(); } }, g))); pintar(); });
  const busca = h('input', { type: 'search', placeholder: 'Buscar som', 'aria-label': 'Buscar som', value: filtroSom.busca, oninput: e => { filtroSom.busca = e.target.value; pintar(); } });
  return [h('div.barra', null, abas, h('label.busca', null, ic('busca'), busca)), lista];
}

/* ---------- Imagens e vídeos da pessoa ---------- */
function campoArquivo(op, valor, mudar) {
  const tipo = op.tipo === 'video' ? 'videos' : 'imagens', grade = h('div.meus-arquivos'), i = h('input', { type: 'file', hidden: true, accept: tipo === 'videos' ? 'video/mp4,video/webm' : 'image/*', onchange: () => { enviar(i.files[0]); i.value = ''; } });
  const enviar = async a => { if (!a) return; try { usar(await Arquivos.enviar(tipo, a)); } catch (e) { avisar(e.message); } }, usar = n => { valor = n; mudar(n); pintar(); };
  const pintar = async () => { const l = await Arquivos.listar(tipo).catch(() => []); grade.replaceChildren(...l.map(n => h('button', { type: 'button', title: n, 'aria-label': n, 'aria-pressed': n === valor, onclick: () => usar(n === valor ? '' : n) }, tipo === 'videos' ? h('video', { src: Arquivos.url(tipo, n), muted: true, preload: 'metadata' }) : h('img', { src: Arquivos.url(tipo, n), alt: '', loading: 'lazy' })))); }; pintar();
  return h('div.campo.larga', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); enviar(e.dataTransfer.files[0]); } }, h('span', null, op.nome), grade, botao(tipo === 'videos' ? 'Enviar vídeo' : 'Enviar imagem', 'enviar', () => i.click()), i);
}

/* ---------- Áreas das próximas etapas ---------- */
function futuro(id) {
  const [frase, l, ligados] = FUTURO[id], a = AREAS.flatMap(x => x[1]).find(x => x[0] === id);
  return [cabeca(a[1], frase), h('div.futuro', null, h('section.cartao', null, h('h2', null, `Chega na etapa ${a[3]}`), h('ul', null, l.map(x => h('li', null, x)))), ligados.length ? h('section', null, h('h2', null, 'O overlay já existe'), h('div.ligados', null, ligados.map(([t, n]) => { const v = faixaDe({ id: 'f', tipo: t, estilo: Object.keys(MOD[t].estilos)[1], opcoes: {} }, 'capa'); return h('a', { href: '#/criar/' + t }, v.el, h('b', null, n)); }))) : '')];
}

/* ---------- Rotas ---------- */
const PG = criarPaginas({ ic, botao, soIcone, avisar, cabeca, faixaDe, ajustes, guardarAjustes, semAcento, cenas: () => CN.faixa(), meus: () => meus, adicionar, copiarDe, trocarMeus: l => { meus = l; salvar(); }, abrirSimulador: () => abrirSimulador(true), numerosAoVivo: () => { const n = h('div.av-nums', null, [['assistindo', 'assistindo'], ['moedas', 'moedas'], ['curtidas', 'curtidas'], ['seguidores', 'seguidores']].map(([k, t]) => h('span', null, h('b', { 'data-num': k }), ' ' + t))); setTimeout(numerosVivos, 0); return n; } });
Acoes.aoMexer?.(({ overlay, fazer, volta }) => { const o = meus.find(x => x.id === overlay); if (!o) return; const antes = o.na_tela; o.na_tela = fazer === 'alterna' ? !antes : fazer === 'mostra'; vivo?.refazer(); if (volta) setTimeout(() => { o.na_tela = antes; vivo?.refazer(); }, volta * 1e3); });
const alertaDeMentira = () => { const a = amostra('presente'); vez++; return { ...a, estilo: a.estilo, texto: `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 }; };
const K7 = { ic, botao, soIcone, avisar, cabeca, faixaDe, ajustes, guardarAjustes, fundos, previa, MOD, tamanhoDe, campo, padroes, opcoesDe, copiar, copiarDe, medida, adicionar, alertaDeMentira, meus: () => meus, trocarMeus: l => { meus = l; salvar(); }, salvarMeus: salvar, viva: v => vivas.add(v), idNovo: (tipo, novos) => { let i = 1; while ([...meus, ...novos].some(o => o.id === `${tipo}-${i}`)) i++; return `${tipo}-${i}`; } };
const CN = criarCenasTela(K7, PG), INT = criarConexoesTela(K7, PG), RES = criarResumo(K7, PG), JG = PG.jogos;
const PT = criarTemas({ ic, botao, cabeca, faixaDe, fundos, previa, ajustes, meus: () => meus, vestirTudo, verNaGaleria: k => { filtro.colecao = k; location.hash = '#/galeria'; }, temTipo: t => MOD[t] });
const PAGINAS = { inicio, alertas: PG.alertas, presentes: PG.presentes, galeria, temas: PT.pagina, meus: meusOverlays, tela: minhaTela, sons: () => PG.sons(sons()), voz: PG.voz, metas: PG.metas, rankings: PG.rankings, clube: PG.clube, maratona: PG.maratona, roleta: PG.roleta, batalha: PG.batalha, enquete: PG.enquete, especiais: PG.especiais, pontos: PG.pontos, comandos: PG.comandos, musica: PG.musica, acoes: PG.acoes, teclas: PG.atalhos, aovivo: PG.aovivo, cenas: CN.pagina, obs: INT.pagina, historico: RES.pagina, jogos: JG.pagina, minecraft: JG.minecraft };
let rolagem = {}, atual = '';
function ir() {
  const [, area = 'inicio', x] = location.hash.split('/'); pararSom(); document.querySelectorAll('dialog.janela[open]').forEach(d => d.close()); rolagem[atual] = pagina.scrollTop; atual = location.hash; [...vivas].forEach(v => v !== vivo && v.largar()); vivas = new Set(vivo ? [vivo] : []); document.body.classList.remove('lado-aberto'); let itens;
  if (area === 'criar' && MOD[x]) { if (rascunho?.tipo !== x) rascunho = { tipo: x, estilo: Object.keys(MOD[x].estilos)[0], opcoes: {} }; itens = editor({ id: 'novo', ...rascunho }, true); rascunho = null; } else if (area === 'editar') { const o = meus.find(y => y.id === x); if (!o) return void (location.hash = '#/meus'); itens = editor(o); } else itens = (PAGINAS[area] || (FUTURO[area] ? () => futuro(area) : inicio))();
  pagina.className = 'p-' + area; pagina.replaceChildren(...itens); pagina.scrollTop = rolagem[atual] || 0; const on = { criar: 'galeria', editar: 'meus' }[area] || area; document.querySelectorAll('#lado a[data-area]').forEach(a => a.dataset.area === on ? (a.setAttribute('aria-current', 'page'), a.scrollIntoView({ block: 'nearest' })) : a.removeAttribute('aria-current')); refazerAtividade();
}
(async () => {
  Exemplo.estado.painel = true; if (!ler('meus', null)) salvar(); Exemplo.preparar(); await Promise.all(TIPOS.map(async t => { MOD[t] = await carregar(t); })); meus = meus.filter(o => MOD[o.tipo]); CN.semear(); lado(); topo(); vestir(); addEventListener('hashchange', ir); ir(); Exemplo.ligar();
})();
