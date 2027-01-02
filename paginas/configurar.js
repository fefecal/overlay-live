/* Configurar um overlay, numa janela por cima da página. O que se escolhe olhando fica à vista: letra, paleta, formato, animação e cor.
   Parte com uma ou duas opções fica direto na linha, e só dobra a que tem três ou mais. */
import { h, num, opcoesDe, padroes } from './peca.js';
import { FAMILIAS, APARENCIA, vestirPaleta } from './familias.js';
import { estaAparte, copiarEstilo } from './aparte.js';
import { amostra as amostraEfeito } from './efeitos.js';
import { iconeContador } from './insignia.js';
import { CENAS } from './overlays/momento.js';
import { FALAS } from './overlays/fala.js';
import { ASSUNTO, GRUPOS } from './assuntos.js';
import { Arquivos, Contadores, Dinamicas, Exemplo, Metas, NoObs, Voz } from './fonte.js';
import { testesNoObs } from './ligacao.js';
import { fundo as fundoDe } from './minha-tela.js';
import { configReset, DO_RESET } from './dinamicas-nova.js';
import { abre, adicionar, avisar, beirada, botao, calmo, chave, colher, contaAlgo, copiarLink, escolhePresente, faixa, fecharSolta, fichas, flutua, formas, foto, fundos, ic, ir, linha, marca, meus, mod, nomeVisual, painel, palco, paginas, passo, poe, salvar, sel, soIcone, tamanhoTxt, tonsDe, valores, vestir, visualDe, visuaisDe, zerarDe } from './kit.js';

/* os assuntos da janela, sempre nesta ordem e com estes nomes, em qualquer overlay. A frase diz o que tem dentro */
const SECOES = { 'Conteúdo': ['editar', 'O que ele mostra e de onde vem'], 'Formato': ['tela', ''], 'Cores': ['cor', ''], 'Título': ['meus', 'O texto de cima, o tamanho e a cor'], 'Lista': ['menu', 'Quantas pessoas e o que se vê'], 'Entre as mensagens': ['menu', 'O desenho que separa uma da outra'], 'Pontos do caminho': ['estrela', 'Os prêmios marcados na barra da meta'], 'Presente': ['presentes', 'O tamanho, a luz e a animação dele'], 'Nome': ['usuarios', 'Quem mandou'], 'Número': ['pontos', 'Quanto vale'], 'Letra e efeito': ['texto', 'A letra, o contorno, a sombra e o brilho'], 'Medalhas e selos': ['trofeu', 'A cor de cada lugar, os nomes e os selos do TikTok'], 'Foto': ['imagem', 'A foto, o anel e a animação atrás dela'], 'Fundo e borda': ['cor', 'A caixa atrás e os cantos'], 'Tamanho': ['tela', 'Quanto ocupa, os espaços e de que lado fica'], 'Moldura da barra': ['imagem', 'Um enfeite em volta da barra da meta'], 'Recorte': ['cortar', 'Esconde um pedaço de qualquer lado'], 'Aviso de novo top': ['alerta', 'O que aparece quando alguém sobe'], 'Movimento da lista': ['refazer', 'Quem fica parado, quem passa e como trocam de lugar'], 'Movimento e som': ['sons', 'Como entra, se mexe e o que toca'] };
const ORDEM = Object.keys(SECOES), ANTIGO = { Brilho: 'Letra e efeito', 'Contorno e brilho': 'Letra e efeito', 'Efeito e cor': 'Letra e efeito', Letra: 'Letra e efeito', Efeitos: 'Movimento e som', Movimento: 'Movimento e som', Fundo: 'Fundo e borda', 'Cores por lugar': 'Medalhas e selos', Medalhas: 'Medalhas e selos', Selos: 'Medalhas e selos', 'Cor dos nomes': 'Medalhas e selos', 'Tamanho e espaço': 'Tamanho', 'Espaço e largura': 'Tamanho', Tema: 'Cores' };
const MOVE = /^(Som|Sons|Festa|Troca|Virar|Passagem|Pular|Ordem$|Girar|Sumir|Esfria|Um período|Uma por vez|Mostrar na hora|Desfile|Top 3 parado)|a cada/;
const SEU = { letra: 'Letra e efeito', efeito_letra: 'Letra e efeito', titulo: 'Título', ver_titulo: 'Título', titulo_dele: 'Título', t_meta: 'Título', quantos: 'Lista', valores: 'Lista', numero: 'Lista', barras: 'Lista', coroa: 'Foto', fotos: 'Foto', brasa: 'Foto', atras: 'Foto', atras_f: 'Foto', fogo: 'Foto', fundo: 'Fundo e borda', opacidade: 'Fundo e borda', cantos: 'Fundo e borda', caixa_t: 'Fundo e borda', tarja: 'Fundo e borda', porte: 'Tamanho', lado: 'Tamanho', largura: 'Tamanho', altura: 'Tamanho', formato: 'Formato', voa: 'Movimento e som', corre: 'Movimento e som' };
/* no de revezar, a lista e o ritmo são o assunto principal */
const RODIZIO = m => m.opcoes?.[0]?.tipo === 'overlays', DELE = { encaixe: 'Tamanho', lado: 'Tamanho', alto: 'Tamanho' };
const grupoDe = (m, x) => { if (RODIZIO(m) && x.g !== 'Recorte') return DELE[x.id] || 'Conteúdo'; const g = x.g && (ANTIGO[x.g] || x.g); return SECOES[g] ? g : SEU[x.id] || (x.tipo === 'cor' || !m.opcoes?.includes(x) ? 'Cores' : MOVE.test(x.nome) ? 'Movimento e som' : 'Conteúdo'); };
/* assunto com uma ou duas opções não vira pasta: estes voltam para Conteúdo, e os outros ficam soltos, porque o nome já diz tudo */
const VOLTA = ['Título', 'Lista', 'Foto', 'Medalhas e selos'];
/* o efeito da letra se escolhe olhando: cada amostra é uma palavra já com o efeito */
/* desenhada pelo mesmo código do overlay, com a letra, a cor, a força e o lado que estão valendo. Metade no escuro e metade no claro, como no meio de um jogo */
const provaEfeito = (val, mais, texto = 'Live') => { const c = h('canvas.ef-c', { ariaHidden: 'true' }); c._pinta = () => { if (!c.clientWidth) return; const letra = val.letra || 'Bowlby One', faz = () => c.isConnected && amostraEfeito(c, { ef: val.ef, ef_forca: val.ef_forca, ef_dir: val.ef_dir, ef_cor: val.ef_cor, ef_metal: val.ef_metal, ...mais }, { texto, letra, cor: HEX.test(val.cor || '') ? val.cor : '#ffd64f' }); faz(); document.fonts?.load?.(`700 24px "${letra}"`).then(faz).catch(() => {}); }; return c; };
const EFEITO = /(^|_)ef(eito(_letra)?)?$/;
const PRONTAS = ['#ffd64f', '#ffffff', '#ff8a3d', '#ff5d6c', '#ff7ab8', '#b48cff', '#6cc4f5', '#62e3a0'], HEX = /^#[0-9a-f]{6}$/i;
/* até oito overlays seus, na ordem em que aparecem. Quem entra sai do lugar que tinha na tela, para não aparecer duas vezes, e volta quando é tirado */
const aba = (rotulo, cls, l) => h('div.' + cls, { role: 'group', 'aria-label': rotulo }, l);
/* ---------- cada tipo de opção, com a peça dele ---------- */
/* as letras, cada nome escrito na própria letra */
export const letras = (itens, atual, ao) => { const g = aba('Letra', 'lt-g', itens.map(([k, n]) => h('button', { type: 'button', 'data-l': k, 'aria-pressed': k === atual, style: `font-family:"${k}",system-ui`, onclick() { marca(g, b => b === this); ao(k); } }, n))); return g; };
/* uma cor: as prontas, a automática e o código */
export function cor(nome, valor, auto, ao) {
  const v0 = HEX.test(valor || '') ? valor : '', roda = h('input', { type: 'color', value: v0 || '#ffffff', 'aria-label': nome, oninput: e => por(e.target.value) }), cod = h('input.x-txt.cor-h', { type: 'text', value: v0, maxLength: 7, placeholder: 'Automática', 'aria-label': 'Código da cor: ' + nome, onchange: e => { const q = '#' + e.target.value.replace('#', ''); HEX.test(q) ? por(q.toLowerCase()) : cod.value = roda.value; } });
  const g = aba(nome, 'cor-s', [auto && h('button.cor-at', { type: 'button', 'data-c': '', 'aria-label': 'Automática', 'data-dica': 'Automática: segue o visual', onclick: () => por('') }, 'A'), ...PRONTAS.map(c => h('button', { type: 'button', 'data-c': c, 'aria-label': c, style: '--c:' + c, onclick: () => por(c) }))].filter(Boolean));
  const ver = v => marca(g, b => b.dataset.c === v), por = v => { if (v) roda.value = v; cod.value = v; ver(v); ao(v); }; ver(v0); return h('span.cor-l', null, g, roda, cod);
}
/* até oito overlays seus, na ordem em que aparecem. Quem entra sai do lugar que tinha na tela, para não aparecer duas vezes, e volta quando é tirado */
const ESTAVA = new Set();
function rodizio(y, valor, ao, dono) {
  valor = [...Array.isArray(valor) ? valor : []]; const ids = () => valor.filter(i => meus().some(m => m.id === i)), l = h('div.ed-ps.rv'), grava = () => { ao([...valor]); por(); }, cor = m => visuaisDe(m.tipo).find(x => x[0] === visualDe(m))?.[3] || '#888';
  const poeUm = m => { const na = m.na_tela; valor.push(m.id); if (na) { ESTAVA.add(m.id); m.na_tela = false; } salvar(); grava(); na && avisar(`${m.nome} agora aparece só no rodízio.`, () => { m.na_tela = true; ESTAVA.delete(m.id); salvar(); }, 'Deixar também na tela'); };
  const tira = m => { const i = valor.indexOf(m.id); valor.splice(i, 1); const volta = ESTAVA.has(m.id); if (volta) { m.na_tela = true; ESTAVA.delete(m.id); salvar(); } grava(); avisar(volta ? `${m.nome} voltou para o lugar na tela.` : `${m.nome} saiu do rodízio.`, () => { valor.splice(i, 0, m.id); if (volta) { ESTAVA.add(m.id); m.na_tela = false; salvar(); } grava(); }); };
  const pega = b => { const livres = meus().filter(m => m !== dono && !y.fora.includes(m.tipo) && !valor.includes(m.id)); flutua(b, h('div.ac-pega.uma', null, livres.length ? livres.map(m => h('button', { type: 'button', onclick() { fecharSolta(); poeUm(m); } }, h('i.rv-c', { style: `--a:${cor(m)}`, ariaHidden: 'true' }), h('span', null, m.nome, h('small', null, nomeVisual(m))))) : h('p.dica', null, 'Todos os seus overlays já estão aqui.')), { larg: 270, titulo: 'Qual overlay entra' }); };
  const por = () => { const v = ids(); l.replaceChildren(...[...v.map((id, i) => { const m = meus().find(x => x.id === id), anda = d => { const a = valor.indexOf(id); valor.splice(a, 1); valor.splice(a + d, 0, id); grava(); }; return h('div.x-l', null, h('b.ac-n', null, i + 1), h('span.x-t', null, h('b', null, m.nome), h('small', null, nomeVisual(m))), h('span.x-c', null, i > 0 && soIcone('Mostrar antes', 'cima', () => anda(-1)), i < v.length - 1 && soIcone('Mostrar depois', 'baixo', () => anda(1)), soIcone('Configurar ' + m.nome, 'ajustes', () => ir('editar/' + m.id)), soIcone('Tirar do rodízio', 'fechar', () => tira(m)))); }), v.length < (y.max || 8) && h('button.x-novo', { type: 'button', onclick() { pega(this); } }, ic('mais'), h('span', null, v.length ? 'Pôr mais um' : 'Escolher o primeiro')), v.length === 1 && h('p.dica', null, 'Ponha mais um para eles se revezarem.')].filter(Boolean)); }; por(); return l;
}
/* uma lista de presentes com a quantidade de cada um, guardada como "Rose=10, Lion=1" */
function presentes(valor, ao) {
  const l = h('div.ed-ps'), v = String(valor || '').split(',').map(x => x.split('=').map(y => y.trim())).filter(x => x[0]).map(([n, q]) => [n, +q || 1]), grava = () => ao(v.map(x => x.join('=')).join(', '));
  const por = () => l.replaceChildren(...v.map((x, i) => h('div.x-l', null, escolhePresente(x[0], n => { x[0] = n; grava(); }), h('span.x-t'), h('span.x-c', null, passo('Quantos', x[1], { min: 1, ao: q => { x[1] = q; grava(); } }), soIcone('Tirar', 'fechar', () => { v.splice(i, 1); grava(); por(); })))), v.length < 6 ? h('button.x-novo', { type: 'button', onclick: () => paginas().escolherPresente(p => { v.push([p.nome, 10]); grava(); por(); }) }, ic('mais'), h('span', null, 'Outro presente')) : ''); por(); return l;
}
/* as imagens e os vídeos da pessoa: toca para usar, toca de novo para tirar, e dá para arrastar um arquivo para cá */
function arquivo(y, valor, ao) {
  const tipo = y.tipo === 'video' ? 'videos' : 'imagens', g = h('div.ed-ag'), i = h('input', { type: 'file', hidden: true, accept: tipo === 'videos' ? 'video/mp4,video/webm' : 'image/*', onchange: () => { manda(i.files[0]); i.value = ''; } });
  const manda = async a => { if (!a) return; try { usa(await Arquivos.enviar(tipo, a)); } catch (e) { avisar(e.message); } }, usa = n => { valor = n; ao(n); por(); };
  const por = async () => { const l = await Arquivos.listar(tipo).catch(() => []); g.replaceChildren(...l.map(n => h('button', { type: 'button', 'data-dica': n, 'aria-label': n, 'aria-pressed': n === valor, onclick: () => usa(n === valor ? '' : n) }, tipo === 'videos' ? h('video', { src: Arquivos.url(tipo, n), muted: true, preload: 'metadata' }) : h('img', { src: Arquivos.url(tipo, n), alt: '', loading: 'lazy' })))); }; por();
  return h('div.ed-ar', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); manda(e.dataTransfer.files[0]); } }, g, botao(tipo === 'videos' ? 'Enviar vídeo' : 'Enviar imagem', 'enviar', () => i.click(), '.peq'), i);
}
/* fora da seção de origem, estes nomes sozinhos não diziam do que se trata */
const NOME_NO_PAINEL = { pt_mais: 'Mostrar os prêmios neste formato', pt_lado: 'Nomes dos prêmios ficam', s_doador: 'Selo do nível de presentes', s_clube: 'Selo do clube de fãs', ln_cor: 'Cor do fundo de cada pessoa', ln_med: 'Fundo com a cor da medalha', ln_luz: 'Brilho em volta de cada pessoa', pn_cor: 'Cor do fundo de trás' };
const DE_ONDE = { meta: ['Metas', 'metas', () => Metas.ler()], contador: ['Metas', 'metas/contadores', () => Contadores.ler()], roleta: ['Roleta', 'dinamicas/roleta', () => Dinamicas.ler('roletas')] };
/* a opção vira uma linha: nome de um lado e a peça do outro; a que é larga desce para baixo do nome */
export function campo(y, z, por, dono, val = {}) {
  const n = NOME_NO_PAINEL[y.id] || y.nome, larga = (...c) => h('div.ed-b', null, h('b', null, n), ...c), uma = (cls, itens, peca, dica) => { const g = aba(n, cls, itens.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': k === z, 'data-k': k || 'tema', ...(dica && { 'aria-label': t, 'data-dica': t }), onclick() { marca(g, b => b === this); por(k); } }, ...[peca(k, t)].flat()))); return g; };
  if (y.tipo === 'liga') return linha(null, n, chave(!!z, s => por(s), n));
  if (y.tipo === 'faixa') return linha(null, n, faixa(n, y.min, y.max, z, y.unidade || '', por, y.passo || 1));
  if (y.tipo === 'numero') return linha(null, n, passo(n, +z || 0, { min: y.min ?? -1e9, max: y.max ?? 1e9, ao: por }));
  if (y.tipo === 'cor') return linha(null, n, cor(n, z, y.auto !== false, por));
  if (y.tipo === 'presente') return linha(null, n, escolhePresente(z, por)); if (y.tipo === 'presentes') return larga(presentes(z, por));
  if (DE_ONDE[y.tipo]) { const [pag, u, l] = DE_ONDE[y.tipo], vazio = { meta: y.com ? 'Nenhuma' : 'Só deste overlay', contador: 'O primeiro', roleta: 'A primeira' }[y.tipo]; return linha(null, n, [sel(n, [['', vazio], ...l().map(x => [x.id, x.nome || 'Sem nome'])], z || '', por), soIcone('Abrir a página ' + pag, 'editar', () => ir(u))]); }
  if (['imagem', 'video'].includes(y.tipo)) return larga(arquivo(y, z, por));
  if (y.tipo === 'overlays') return larga(rodizio(y, z, por, dono));
  if (y.tipo !== 'escolha') { const c = h('textarea.x-txt', { rows: 1, maxLength: 160, 'aria-label': n, oninput: e => { cresce(); por(e.target.value); }, onkeydown: e => { if (e.key === 'Enter') e.preventDefault(); } }), cresce = () => { if (globalThis.CSS?.supports?.('field-sizing', 'content')) return; c.style.height = 'auto'; c.style.height = c.scrollHeight + 'px'; }; c.value = z ?? ''; requestAnimationFrame(cresce); return larga(c); }
  const itens = y.itens.filter(x => !y.foraDaLista?.includes(x[0]) || x[0] === z);
  if (y.id === 'letra') return h('div.ed-b', null, h('b', null, 'Letra'), letras(itens, z, por));
  if (['ef', 'ef_metal', 'ef_tit'].includes(y.id)) return larga(uma('ef-g', itens, (k, t) => [provaEfeito(val, y.id === 'ef_metal' ? { ef: 'metal', ef_metal: k } : { ef: k || (y.id === 'ef_tit' ? val.ef : '') }, y.id === 'ef_tit' ? 'Título' : 'Live'), h('span', null, t)]));
  if (EFEITO.test(y.id) && itens.some(([k]) => ['metal', 'sombra', 'relevo'].includes(k))) return larga(uma('ef-g', itens, (k, t) => [h('b', { 'data-e': k, ariaHidden: 'true' }, 'Live'), h('span', null, t)]));
  if (y.id === 'icone' && itens.length > 6) return larga(uma('ed-ic', itens, k => iconeContador(k), true));
  /* o formato da foto se escolhe vendo o recorte */
  if (/^p?f_forma$/.test(y.id)) return larga(uma('ed-fo', itens, (k, t) => [h('i', { ariaHidden: 'true' }), h('span', null, t)]));
  /* para que lado vai a sombra: oito setas em volta do meio */
  if (y.id === 'ef_dir') { const g = aba(n, 'ed-di', 'ce c cd e . d be b bd'.split(' ').map(k => { const t = itens.find(i => i[0] === k)?.[1]; return t ? h('button', { type: 'button', 'aria-pressed': k === z, 'aria-label': t, 'data-dica': t, 'data-v': k, onclick() { marca(g, b => b === this); por(k); } }, ic('cima')) : h('i'); })); return linha(null, n, g); }
  if (['formato', 'visual', 'mold'].includes(y.id) && itens.length < 13 && dono) { const f = formas(dono, y, z, por), e = y.nome === 'Formato' ? h('div.ed-b', null, f) : larga(f); e.refaz = f.refaz; return e; }
  if (y.grade) return larga(uma('ed-v', itens, (k, t) => [h('b', null, y.grade), h('span', null, t)]));
  if (itens.length > 8 && itens.filter(([k]) => CENAS[k]).length > itens.length / 2) return larga(uma('cenas-l', itens, (k, t) => [CENAS[k] ? h('img', { src: window.CENAS_FOTOS?.[k] || `cenas/${k}.webp`, alt: '', loading: 'lazy' }) : h('span.al-f', null, ic('simular')), h('span', null, t)]));
  const cabe = itens.reduce((s, x) => s + String(x[1]).length + 4, 0) + n.length < 46, g = itens.length > 12 ? sel(n, itens, z, por) : fichas(n, itens, z, por); return cabe || itens.length > 12 ? linha(null, n, g) : larga(g);
}

/* ---------- os testes de cada tipo: a prévia toca aqui, e a fonte aberta no OBS mostra a mesma coisa ---------- */
const COMBO = ['alerta', 'momento', 'melhorsequencia', 'presentescombinados', 'sequencia', 'destaques', 'presentes', 'pote', 'canhao'];
export function testesDe(o, v, novo) {
  const K = painel(), PG = paginas(), { amostra, ajustes, testarMeta, contaPix } = K, m = mod(o.tipo), op = () => ({ ...padroes(m, o.estilo), ...o.opcoes }), rosa = Exemplo.PRESENTES[0], peq = (n, f, cls = '') => botao(n, 'tocar', f, '.peq' + cls);
  const noObs = x => { novo || NoObs.mandar({ ids: [o.id], mudo: ajustes.volume > 0 && !NoObs.somLa([o.id]), ...x }); };
  const testar = i => { v.peca?.testar(i, () => amostra('presente')); noObs({ i, amostras: Array.from({ length: 12 }, () => amostra('presente')), partes: NoObs.partes(m.usa) }); }, dispara = (...x) => { const e = Exemplo.disparar(...x); noObs({ m: { t: 'evento', v: { soma: e.quantidade || 1, ...e, teste: true } } }); };
  const testaMeta = q => { noObs({}); setTimeout(() => testarMeta(o, q), 60); /* o OBS fica mudo antes, porque o som sai daqui */ if (q === 'mais') return; const a = op(); if (!a.meta || !Metas.ler().some(x => x.id === a.meta)) noObs({ quase: { conta: a.conta, alvo: a.alvo, passo: a.passo, modo: a.modo, q }, m: { t: 'evento', v: { ...amostra('presente'), teste: true } } }); };
  let tc, vezFala = 0; const manda = a => { v.peca?.receber({ t: 'alerta', v: a }); noObs({ m: { t: 'alerta', v: { ...a, fim: Date.now() + 5200 } } }); }, prova = f => { clearInterval(tc); v.laco(); setTimeout(() => manda(f()), 30); }, emCombo = () => { clearInterval(tc); const a = amostra('presente', { presente: 'Rose', imagem: rosa.imagem, quantidade: 1 }); v.laco(); let n = 0; tc = setInterval(() => { n += 3; manda({ ...a, quantidade: n, moedas: n }); if (n > 27) clearInterval(tc); }, 240); };
  /* Quem está falando: o teste fala de verdade, e o texto espera a voz começar */
  const diz = h('small.fala-diz', { role: 'status' }), cala = () => { vezFala++; Voz.parar?.(); diz.textContent = ''; }, testarFala = async i => {
    const eu = ++vezFala, [tipo, nome, frase] = FALAS[i]; if (ajustes.voz_teste === false) { Voz.parar?.(); return testar({ i }); } const c = Voz.ler(), texto = tipo === 'comentario' ? (c.modelo || '{texto}').replaceAll('{nome}', nome).replaceAll('{texto}', frase) : frase; let falou = false; v.solta(30000); diz.textContent = 'Preparando a voz';
    try { await Voz.ouvir({ texto, voz: c.voz, velocidade: c.velocidade, tom: c.tom, efeito: c.efeito, aoComecar: dura => { if (eu !== vezFala) return; falou = true; diz.textContent = 'Falando com a voz do chat'; testar({ i, texto, ...(dura && { dura }) }); } }); } catch (e) { if (eu === vezFala) avisar(e?.message || 'Não deu para ouvir a voz.'); } if (eu !== vezFala) return; diz.textContent = ''; if (!falou) testar({ i });
  };
  const umPresente = () => {
    if (o.tipo === 'efeito') { const t = { coracoes: 'curtidas', confete: 'seguir' }[o.estilo] || 'presente'; for (let i = 0; i < 3; i++) setTimeout(() => { const e = { ...amostra(t), soma: 1, teste: true }; v.peca?.receber({ t: 'evento', v: e }); noObs({ m: { t: 'evento', v: e } }); }, i * 200); return; }
    if (o.tipo === 'duelo') return dispara('presente', { presente: Math.random() < .5 ? op().a : op().b, quieto: true });
    if (o.tipo === 'sequencia') { const id = 'q' + Date.now(), pessoa = Exemplo.PESSOAS[Math.random() * 10 | 0]; for (let i = 3; i < 14; i++) setTimeout(() => dispara('presente', { id, pessoa, presente: 'Doughnut', quantidade: i, quieto: true }), (i - 3) * 260); return; }
    const so = o.tipo === 'ultimo' && { seguidor: 'seguir', compartilhou: 'compartilhar' }[o.opcoes.que ?? 'seguidor']; so ? dispara(so, { quieto: true }) : dispara('presente', { presente: Exemplo.PRESENTES[2 + (Math.random() * 2 | 0)].nome, quantidade: 2, quieto: true });
  };
  const combo = q => { v.solta(q > 10000 ? 40000 : 25000); if (!v.peca) return; clearInterval(tc); v.segura(q > 10000 ? 24000 : 14000); const p = { receber(x) { v.peca?.receber(x); noObs({ m: x.t === 'evento' ? { t: 'evento', v: { soma: x.v.quantidade || 1, ...x.v, teste: true } } : x }); }, testar }; if (['alerta', 'momento'].includes(o.tipo)) return PG.comboEm(p, q); const n = PG.numeroDe(q); if (['melhorsequencia', 'presentescombinados'].includes(o.tipo)) return p.testar({ combo: n }); p.receber({ t: 'evento', v: { ...amostra('presente', { presente: 'Rose', imagem: rosa.imagem, quantidade: n, moedas: n }), id: 'combo' + Date.now(), teste: true } }); };
  const l = o.tipo === 'fala' ? [...m.testes.map((n, i) => peq(n, () => testarFala(i))), h('label.ed-vz', null, chave(ajustes.voz_teste !== false, s => { ajustes.voz_teste = s; K.guardarAjustes(); s || cala(); }, 'Testar com a voz'), 'Com a voz'), botao('Trocar a voz', 'voz', () => ir('voz'), '.peq'), diz]
    : m.testes ? m.testes.map((n, i) => peq(n, () => testar(i)))
    : ['alerta', 'momento'].includes(o.tipo) ? [peq('Rosa', () => prova(() => amostra('presente', { presente: 'Rose', imagem: rosa.imagem, quantidade: 1, moedas: 1 }))), peq('Leão', () => prova(() => amostra('presente', { presente: 'Lion', imagem: Exemplo.PRESENTES[5].imagem, quantidade: 1, moedas: 29999 }))), peq('Combo', emCombo), peq('Seguidor', () => prova(() => amostra('seguir')))]
    : o.tipo === 'roleta' ? [peq('Girar', () => Exemplo.girar())] : ['meta', 'metaviva'].includes(o.tipo) ? [peq(contaPix(o) ? 'Mandar Pix' : 'Mandar presente', () => contaPix(o) ? testaMeta('mais') : dispara('presente', { presente: Exemplo.PRESENTES[2 + (Math.random() * 2 | 0)].nome, quantidade: 2, quieto: true })), peq('Quase lá', () => testaMeta(.92)), peq('Bater a meta', () => testaMeta(1))]
    : ['presentes', 'efeito', 'destaques', 'sequencia', 'duelo', 'maratona', 'batalha', 'ranking', 'ultimo'].includes(o.tipo) ? [peq('Testar com um presente', umPresente)] : o.tipo === 'chat' ? [peq('Mandar comentário', () => dispara('comentario'))] : [];
  return { para() { clearInterval(tc); cala(); }, testes: l.length ? h('div.ed-t', { onclick: e => { if (o.opcoes.ver_aviso === false && !o.opcoes.peca && /Presente|seguidor/.test(e.target.closest('button')?.textContent || '')) avisar('O aviso está desligado neste overlay. Ligue em Conteúdo para testar.'); } }, ...l) : '',
    combos: COMBO.includes(o.tipo) ? h('div.ed-t', { role: 'group', 'aria-label': 'Testar combo' }, h('small', null, 'Combo'), ...[100, 1000, 10000, 100000].map(q => botao('×' + num(PG.numeroDe(q)), null, () => combo(q), '.peq'))) : '', noObs: l.length ? testesNoObs(() => [o.id], novo) : '' };
}

/* ---------- a janela ---------- */
const ABERTAS = {};
function miolo(o, novo, fecha) {
  const m = mod(o.tipo), antes = structuredClone(o), antes0 = antes.opcoes || {}, guarda = () => { if (!novo) salvar(); }, v = palco({ ...o, id: o.id || 'novo' }, { folga: .84 }), secoes = h('div.secoes'), abertas = ABERTAS[o.tipo] ||= { [o.tipo === 'revezar' ? 'Conteúdo' : 'Letra e efeito']: true }; let fotos = {}, espera, depois;
  const T = testesDe(o, v, novo), tam = h('small', { title: 'Largura e altura para pôr na fonte Navegador do OBS' }), nome = h('input.nome-g', { type: 'text', value: o.nome || m.nome, maxLength: 60, 'aria-label': 'Nome do overlay', oninput: () => { o.nome = nome.value.trim() || m.nome; guarda(); }, onblur: () => { nome.value = o.nome || m.nome; } });
  /* cada cartão mostra o que um toque nele entrega; o do visual em uso acompanha o que é mexido */
  const minis = {}, daMini = k => { const x = { tipo: o.tipo, estilo: o.estilo, opcoes: { ...o.opcoes } }; if (k !== visualDe(o)) vestir(x, k); x.opcoes.parado = true; return x; };
  const mexeu = () => { guarda(); v.muda({ ...o, id: o.id || 'novo' }); tam.textContent = tamanhoTxt(o); clearTimeout(espera); espera = setTimeout(() => { for (const k in minis) minis[k].mudar({ id: 'm', ...daMini(k) }); Object.values(fotos).forEach(f => f.el.refaz?.()); }, 500); };
  const trocou = () => { marca(tiras, b => b.dataset.k === visualDe(o)); mexeu(); if (['alerta', 'momento'].includes(o.tipo)) v.laco(); fotos = {}; montar(); };
  const tiras = h('div.tiras-j', { role: 'group', 'aria-label': 'Visual' }, visuaisDe(o.tipo).map(([k, n]) => { const p = minis[k] = foto(daMini(k), { semBotao: true }); return h('button', { type: 'button', 'aria-pressed': k === visualDe(o), 'data-k': k, onclick() { vestir(o, k); trocou(); } }, p.el, h('span', null, n)); })); beirada(tiras); requestAnimationFrame(() => { const e = tiras.querySelector('[aria-pressed=true]'); if (e && e.offsetLeft + e.offsetWidth > tiras.clientWidth) tiras.scrollLeft = e.offsetLeft - 40; });
  const cartao = (...l) => h('div.cartao.x-lista', null, ...l.flat().filter(Boolean)), sec = (t, ...l) => h('section.ed-s', null, h('h3', null, t), ...l.flat().filter(Boolean));
  const paletas = () => { const f = FAMILIAS[o.estilo]; if (!f?.paletas || estaAparte(m, o)) return null; return aba('Paletas', 'ed-pa', f.paletas.map(([n, a, b, c, t], i) => { const p = vestirPaleta(o.estilo, i); return h('button', { type: 'button', 'aria-pressed': ['cor', 'cor2', 'fundo', 'texto'].every(k => (o.opcoes[k] ?? f.opcoes[k]) === (p[k] ?? f.opcoes[k])), onclick() { for (const k of APARENCIA) if (k !== 'letra') delete o.opcoes[k]; Object.assign(o.opcoes, p); mexeu(); montar(); } }, h('i', null, [c, a, b, t || f.opcoes.texto].map(q => h('b', { style: 'background:' + q }))), h('span', null, n)); })); };
  const provas = () => secoes.querySelectorAll('.ef-c').forEach(c => c._pinta()), ABC = contaAlgo(o.tipo) && !novo;
  function montar() {
    const val = valores(o); m.acertar?.(val, o.opcoes); const metal = estaAparte(m, o), todasDele = opcoesDe(m), fixo = !!m.neutro?.(val), rv = RODIZIO(m), pd = padroes(m, o.estilo); if (tiras.parentNode) tiras.parentNode.hidden = fixo || rv && !val.igual;
    const vale = y => !(y.sem && val[y.sem]) && !(y.com && !val[y.com]) && (!y.se || y.se(val)), quais = () => todasDele.filter(vale).map(y => y.id).join(), eram = quais();
    const todas = todasDele.filter(y => !y.oculta && vale(y) && !(o.tipo === 'salvar' && DO_RESET.includes(y.id)) && !(rv && y.g === 'Brilho') && !(fixo && !m.opcoes.includes(y) && y.id !== 'porte' && y.g !== 'Recorte') && !(metal && !m.opcoes.includes(y) && y.g !== 'Brilho' && y.g !== 'Recorte' && y.id !== 'porte' && !m.aparte.usa?.(val, y.id))), dep = m.opcoes?.some(y => y.se || y.com || y.sem);
    const por = (y, z) => { poe(o, y.id, z); val[y.id] = z; mexeu(); provas(); clearTimeout(depois); if (y.tipo === 'faixa' || y.tipo === 'cor') { const solto = () => { if (secoes.querySelector('input:active')) { depois = setTimeout(solto, 300); return; } if (quais() !== eram) montar(); }; depois = setTimeout(solto, 350); } else if (y.id === 'ef' || y.tipo === 'meta' || quais() !== eram || (dep && y.id !== 'letra' && !y.id.startsWith('ef_') && ['escolha', 'liga'].includes(y.tipo))) montar(); };
    const faz = y => { const f = fotos[y.id]; if (f) { marca(f.el.querySelector('.fm-g'), b => b.dataset.k === val[y.id]); return f.el; } const el = campo(y, val[y.id], z => por(y, z), o, val); if (el.querySelector('.fm-g')) fotos[y.id] = { el }; return el; }, sai = [], solta = e => sai.push(e);
    if (metal) solta(sec('Cor do ' + m.aparte.nome, cartao(h('div.ed-b', null, tonsDe(o, () => { mexeu(); montar(); })))));
    /* tirar o fundo é uma chave só, logo depois do visual. É a mesma opção que o app já guarda: a caixa atrás ou, onde ela não existe, a opacidade */
    const cx = todas.find(y => y.id === 'caixa_t'), opa = todas.find(y => y.id === 'opacidade'), temF = cx ? val.caixa_t !== false : val.opacidade > 0, chF = (cx || opa) && linha('imagem', 'Fundo', chave(temF, s => { fundoDe(o, s); mexeu(); montar(); }, 'Fundo'), { valor: temF ? 'A caixa atrás das letras' : 'Sem caixa: a live aparece por trás' });
    const por_g = Object.fromEntries(ORDEM.map(g => [g, []])); for (const y of todas) if (y.id !== 'caixa_t' && (temF || /^(ln|pn)_/.test(y.id) || grupoDe(m, y) !== 'Fundo e borda')) por_g[grupoDe(m, y)].push(y);
    if (por_g['Movimento da lista'].length < 3) por_g['Movimento e som'].unshift(...por_g['Movimento da lista'].splice(0));
    /* conta também as que se escondem agora: desligar uma opção não pode levar as vizinhas para outro assunto */
    const aoTodo = g => todasDele.filter(y => grupoDe(m, y) === g).length;
    for (const g of VOLTA) if (por_g[g].length < 2 || aoTodo(g) < 3) por_g['Conteúdo'].push(...por_g[g].splice(0));
    /* o formato e o tamanho são as duas coisas mais mexidas: ficam à vista logo depois do visual, junto da chave do fundo */
    const forma = por_g['Formato'].splice(0); if (forma.length) solta(sec('Formato', cartao(forma.map(faz))));
    const pal = !fixo && !rv && paletas(), co = por_g['Cores'].splice(0); if (pal || co.length) solta(sec('Cores', cartao(pal && h('div.ed-b', null, pal), co.length > 2 ? abre('cor', 'Mudar uma cor só', `${co.length} cores`, co.map(faz), { aberta: !!abertas.Cores, ao: s => { abertas.Cores = s; } }) : co.map(faz))));
    const tam1 = por_g['Tamanho'].length < 3 ? por_g['Tamanho'].splice(0) : por_g['Tamanho'].splice(0, +(por_g['Tamanho'][0]?.id === 'porte')); if (!fixo && chF || tam1.length) solta(cartao(!fixo && chF, tam1.map(faz)));
    /* os outros assuntos abrem um de cada vez: a lista inteira cabe na janela, com a prévia ao lado */
    const pastas = cartao(), soltas = [], caras = {};
    for (const g of ORDEM) {
      const ys = por_g[g]; if (!ys.length) continue; const l = ys.map(faz);
      /* apaga, só neste overlay, a luz que passa e a luz em volta; o que estava ligado fica guardado para voltar */
      if (g === 'Letra e efeito' && ys.some(y => ['halos', 'passa'].includes(y.id))) { const sem = val.halos === false && !val.passa; l.push(linha(null, sem ? 'O brilho está apagado' : 'Apagar todo o brilho', botao(sem ? 'Voltar o brilho' : 'Tirar', 'estrela', () => { if (sem) { const a = o.opcoes.antes_brilho; delete o.opcoes.halos; delete o.opcoes.passa; if (a?.passa) o.opcoes.passa = a.passa; delete o.opcoes.antes_brilho; } else Object.assign(o.opcoes, { antes_brilho: { passa: val.passa || '' }, halos: false, passa: '' }); mexeu(); montar(); }, '.peq'))); }
      if (l.length < 3 && g !== 'Letra e efeito' && !(abertas[g] && aoTodo(g) > 2)) { soltas.push(...l); continue; }
      const mudados = ys.filter(y => o.opcoes[y.id] !== undefined && y.id in antes0 === false).length, [icone, diz] = SECOES[g];
      pastas.append(caras[g] = abre(icone, g, mudados ? `${mudados} ${mudados > 1 ? 'mudados' : 'mudado'}` : '', l, { dica: diz, aberta: !!abertas[g], ao: s => { abertas[g] = s; if (s) for (const k in caras) if (k !== g && abertas[k]) caras[k].querySelector(':scope>button').click(); requestAnimationFrame(provas); } }));
    }
    if (ABC) pastas.append(abre('refazer', 'Recomeçar do zero', o.teclas?.zerar ? 'com tecla' : '', zerarDe(o), { aberta: !!abertas.Zerar, ao: s => { abertas.Zerar = s; } }));
    if (soltas.length) solta(cartao(soltas)); if (pastas.childElementCount) solta(pastas);
    if (o.tipo === 'salvar') sai.unshift(h('section.ed-s', null, configReset({ valor: k => k in valores(o) ? valores(o)[k] : undefined, troca: (k, v) => { poe(o, k, v); mexeu(); } }), h('p.dica', null, 'Os presentes e a contagem valem para todos os overlays de Reset ou Salvar.')));
    solta(h('div.pt-a', null, botao('Voltar ao original', 'desfazer', () => { const era = structuredClone([o.estilo, o.opcoes]); o.opcoes = {}; if (metal) { o.estilo = era[0]; vestir(o, 'metal'); } trocou(); avisar('Voltou ao original do visual.', () => { [o.estilo, o.opcoes] = era; trocou(); }); }, '.peq.fraco')));
    const em = secoes.contains(document.activeElement) && document.activeElement, chama = e => e.getAttribute('aria-label') || e.textContent, era = em && chama(em); secoes.replaceChildren(...sai); if (era) [...secoes.querySelectorAll(em.tagName)].find(e => chama(e) === era)?.focus({ preventScroll: true }); requestAnimationFrame(provas);
  }
  const igual = meus().some(y => y !== o) ? soIcone('Copiar o visual de outro overlay', 'duplicar', () => flutua(igual, h('div.x-op', null, meus().filter(y => y !== o).map(y => h('button', { type: 'button', onclick() { fecharSolta(true); if (!visuaisDe(o.tipo).some(x => x[0] === visualDe(y) || x[0] === 'metal' && visualDe(y) === 'metalico' || x[0] === 'metalico' && visualDe(y) === 'metal')) return avisar('Este overlay não tem esse visual.'); const era = structuredClone([o.estilo, o.opcoes]); copiarEstilo(mod(y.tipo), y, m, o); if (visualDe(y) === 'metalico' && m.aparte) vestir(o, 'metal'); else if (visualDe(y) === 'metal' && !m.aparte) vestir(o, 'metalico'); trocou(); avisar(`Ficou com o visual de ${y.nome}.`, () => { [o.estilo, o.opcoes] = era; trocou(); }); } }, h('span', null, y.nome)))), { larg: 240, titulo: 'Copiar o visual de' })) : ''; if (igual) igual.setAttribute('aria-haspopup', 'dialog');
  montar(); tam.textContent = tamanhoTxt(o);
  return { o, v, nome, frase: m.resumo, para: T.para, esq: h('div.jan-e', null, h('section.ed-s', null, h('div.ed-c', null, h('h3', null, 'Visual'), igual), tiras), secoes), dir: [v.palco, h('div.ed-t', null, fundos()), T.testes, T.combos, T.noObs, o.solto ? '' : h('div.elo', null, ic('link'), h('span', null, 'Link para o OBS', tam), botao('Copiar link', 'copiar', () => { if (!novo) return copiarLink(o); const n = adicionar(o, false); n.nome = o.nome; salvar(); fecha('editar/' + n.id); copiarLink(n); }, '.peq'))],
    restaurar() { o.estilo = antes.estilo; o.opcoes = structuredClone(antes0); o.nome = antes.nome; nome.value = o.nome || m.nome; guarda(); trocou(); avisar('Voltou para como estava quando você abriu.'); } };
}
/* de onde você tocou: a janela nasce dali */
let dedo = [innerWidth / 2, innerHeight / 2]; addEventListener('pointerdown', e => { dedo = [e.clientX, e.clientY]; }, true);
let aberta = null; export const janelaAberta = () => aberta;
/* fundo: o endereço da página que está por baixo. Fechar é voltar para ela */
export function abrirConfigurar(o, novo, fundo) {
  const volta = u => { location.hash = '#/' + (typeof u === 'string' ? u : fundo); };
  const pronto = novo && botao('Adicionar', 'mais', () => { const n = adicionar(o); if (o.nome) { n.nome = o.nome; salvar(); } volta('tela/arrumar'); avisar(`${n.nome} está na sua tela.`, () => ir('editar/' + n.id), 'Configurar'); }, '.forte');
  poeJanela(() => miolo(o, novo, volta), { rotulo: (novo ? 'Adicionar ' : 'Configurar ') + (o.nome || mod(o.tipo).nome), volta, pronto, extra: { o, novo } });
}
/* a mesma janela para o que não é um overlay, como uma meta. monta(fecha) devolve { nome, frase, esq, dir, para, restaurar } */
export const abrirJanela = (monta, rotulo) => poeJanela(() => monta(() => fecharConfigurar()), { rotulo, volta: () => fecharConfigurar() });
function poeJanela(monta, { rotulo, volta, pronto, extra }) {
  fecharConfigurar(true); const nascidas = new Set(), antes = colher(nascidas), x = monta(), d = h('dialog.jan', { 'aria-label': rotulo, oncancel: e => { e.preventDefault(); volta(); }, onclick: e => { if (e.target === d) volta(); } });
  d.append(h('div.jan-c', null, h('header.jan-t', null, h('div', null, x.nome, h('p', null, x.frase || 'Toque no nome para mudar.')), soIcone('Fechar', 'fechar', volta)), h('div.jan-m', null, x.esq, h('aside.jan-d', { 'aria-label': 'Prévia' }, ...x.dir.filter(Boolean))), h('footer.jan-p', null, x.restaurar ? botao('Restaurar', 'desfazer', () => x.restaurar(), '.fraco') : h('span'), h('div.jan-avisos', { role: 'status' }), pronto || botao('Pronto', 'certo', volta, '.forte'))));
  document.body.append(d); d.showModal(); const b = d.getBoundingClientRect(); d.style.transformOrigin = `${dedo[0] - b.left}px ${dedo[1] - b.top}px`; aberta = { d, ...extra, fim() { colher(antes); x.para?.(); nascidas.forEach(v => v.largar()); } }; d.querySelector('.jan-t .so').focus({ preventScroll: true });
}
export function fecharConfigurar(ja) { if (!aberta) return false; const { d, fim } = aberta; aberta = null; fecharSolta(); fim(); if (ja || calmo()) { d.close(); d.remove(); return true; } d.classList.add('sai'); setTimeout(() => { d.close(); d.remove(); }, 150); return true; }
/* para a etiqueta do alto e para quem quiser saber a que assunto a janela pertence */
export const donoDe = o => o.solto ? 'tela/cenas' : GRUPOS[ASSUNTO[o.tipo]]?.[2] || 'tela/lista';
