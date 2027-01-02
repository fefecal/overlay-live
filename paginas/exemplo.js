/* Uma live de mentira, com o mesmo formato de mensagens do motor (CONTRATO.md). Serve às prévias e ao botão Simular.
   No app, as prévias continuam usando isto; só "Na live" e os overlays do OBS recebem o motor de verdade. */
import { preparo } from './placa.js';
import MIMOS from './mimos.js';
import { conhecer, reservaDe } from './reserva.js';
import { figuras } from './figura.js';
import { completar, regra, marcoAtravessado } from './regras.js';
import { nivel } from './emocao.js';
import { calcular, feita } from './metas.js';
import { marcoGrande, tempoDoMarco, escolhaDoMarco, alvoDo, CENAS_COMBO } from './marcos.js';
const svg = s => 'data:image/svg+xml,' + encodeURIComponent(s);
const TONS = [['#2b5876', '#a8d5e2', '#17324a'], ['#8a4b38', '#f0bf98', '#4a2318'], ['#3d5a45', '#c9dda6', '#1d3324'], ['#6b4a86', '#e2bfe8', '#34204a'], ['#9b7a2c', '#f6dfa0', '#4d3a0d'], ['#a13e52', '#f7b9bd', '#521625'], ['#356a72', '#b4e6de', '#143a40'], ['#50586b', '#d5dbe8', '#232936']];
const retrato = ([a, b, c], i) => svg(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><path fill="url(#g)" d="M0 0h96v96H0z"/><g fill="${c}"><path d="M10 100c0-22 16-33 38-33s38 11 38 33z"/><ellipse cx="48" cy="43" rx="18" ry="21"/>${['<path d="M27 45c-3-22 9-32 22-32 15 0 23 11 20 33-3-9-6-14-10-17-9 5-22 4-26 3-3 4-4 8-6 13Z"/>', '<path d="M28 40c0-18 8-26 20-26s20 8 20 26z"/>', '<path d="M26 72c-6-30-2-58 22-58s28 28 22 58z"/>', ''][i % 4]}</g></svg>`);
const NOMES = ['Marina Lopes', 'dudz.games', 'Téo Braga', 'kelly_ws', 'Otávio R.', 'Luma', 'rafa.nunes', 'Bea Prado', 'jp.oliveira', 'Nanda'];
export const PESSOAS = NOMES.map((nome, i) => ({ nome, usuario: nome.toLowerCase().replace(/\W/g, ''), foto: retrato(TONS[i % 8], i) }));
const MAIS = { // próprios, só para o exemplo
  rosquinha: '<svg viewBox="0 0 64 64"><circle cx="32" cy="34" r="27" fill="#b9743a"/><path d="M32 5c17 0 28 11 28 25 0 8-5 7-7 13s-7 3-11 8-9-1-14 1-7-5-12-7-5-7-9-10C2 14 15 5 32 5Z" fill="#f2789f"/><circle cx="32" cy="30" r="9" fill="#8f5524"/><circle cx="32" cy="32" r="7.5" fill="#2a1a10"/><g stroke-width="3" stroke-linecap="round"><path d="m16 20 4-3M44 14l4 3M50 32l1 5" stroke="#fff"/><path d="m30 12 5 1M14 34l2 4M42 44l5-2" stroke="#ffd84d"/><path d="m26 45 5 1M49 24l3-2M20 27l-3 1" stroke="#6fd6ff"/></g></svg>',
  confete: '<svg viewBox="0 0 64 64"><path d="M6 58 22 20l22 22Z" fill="#f5b63d"/><path d="m13 41 10 10M18 30l16 16" stroke="#e0532f" stroke-width="4"/><ellipse cx="33" cy="31" rx="15" ry="6" transform="rotate(45 33 31)" fill="#a35f12"/><g fill="none" stroke-width="4" stroke-linecap="round"><path d="M36 26c2-8-3-10 1-19" stroke="#3aa0ff"/><path d="M41 31c8 0 8-8 17-7" stroke="#e94b6a"/></g><circle cx="49" cy="12" r="4" fill="#5fd08a"/><circle cx="26" cy="10" r="3" fill="#e94b6a"/><circle cx="56" cy="38" r="3.5" fill="#f5d14a"/><path d="m44 44 6 5-7 2Z" fill="#3aa0ff"/></svg>',
};
const desenho = id => MAIS[id] ? svg(MAIS[id].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')) : window.Arte ? svg(window.Arte.presente(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('<svg ', '<svg width="240" height="240" ').replace(/>/, '>' + (window.Arte.DEFS.match(/<defs>[\s\S]*<\/defs>/)?.[0] || ''))) : '';
export { desenho }; // nossos desenhos, para quem preferir ou quando a imagem não vem
export const CATALOGO = MIMOS.map(({ nome, moedas, img }) => ({ id: nome, nome, moedas, imagem: img })); // no app: GET /api/presentes
conhecer(CATALOGO); figuras.reserva = reservaDe;
export const PRESENTES = ['Rose', 'Finger Heart', 'Doughnut', 'Confetti', 'Galaxy', 'Lion'].map(n => CATALOGO.find(x => x.nome === n));
const FALAS = ['boa, essa foi no limite', 'primeira vez aqui, já segui', 'qual o nome da música?', 'manda salve pra Recife', 'essa skin é nova?', 'vai de novo, agora passa', 'GG demais', 'o som tá ótimo hoje', 'roda a roleta aí', 'cheguei atrasada, perdi o quê?', 'joga com inscrito?', 'essa fase é difícil mesmo'];
const R = Math.random, um = l => l[R() * l.length | 0], agora = Date.now(); let id = 1;

export const estado = {
  conexao: { estado: 'ao_vivo', inicio: agora - 4351e3 }, numeros: { assistindo: 318, pico: 402, moedas: 3480, curtidas: 18420, seguidores: 64, seguidores_total: 8420, compartilhamentos: 23, presentes: 187, assinantes: 3, comentarios: 336 },
  top: { moedas: [1240, 860, 610, 342, 199, 120, 88, 54, 31, 12].map((valor, i) => ({ ...PESSOAS[i], valor })), comentarios: [84, 71, 52, 40, 33, 21, 18, 9, 6, 2].map((valor, i) => ({ ...PESSOAS[(i + 2) % 10], valor })), curtidas: [4210, 3180, 2204, 1890, 990, 640, 410, 200, 120, 60].map((valor, i) => ({ ...PESSOAS[(i + 4) % 10], valor })) },
  ultimo: { seguidor: PESSOAS[5], compartilhou: PESSOAS[3] }, maratona: { ligada: true, rodando: true, fim: agora + 8074e3, ultimo: { id: 1, ...PESSOAS[1], segundos: 120 }, somado: 5340, dobro_ate: 0, por: { moeda: 1, seguir: 30, compartilhar: 10 }, quem: [[1, 1240], [0, 860], [2, 610], [6, 342]].map(([i, segundos]) => ({ ...PESSOAS[i], segundos })) },
  roletas: { w1: { nome: 'Roleta de desafios', giro: 0, espera: 0, fora: [], saiu: [], fatias: [['Cantar', 3], ['10 flexões', 2], ['Trocar skin', 3], ['Girar de novo', 1], ['Jogar sem som', 2], ['Escolha do chat', 2], ['Salve especial', 3], ['Prêmio raro', 1, '#ffd23f']].map(([texto, peso, cor = '']) => ({ texto, peso, cor })) } },
  batalha: { modo: 'apoiadores', ativa: true, inicio: agora, fim: agora + 180e3, rodada: 2, rodadas: 3, vencedor: null, campeao: null, times: [{ ...PESSOAS[0], pontos: 1240, vitorias_agora: 1 }, { ...PESSOAS[1], pontos: 980, vitorias_agora: 0 }], destaque: { ...PESSOAS[4], pontos: 610 } },
  enquete: { id: 'q1', ativa: true, total: 86, vencedora: null, voto: 'chat', pergunta: 'Qual fase agora?', fim: agora + 90e3, opcoes: [{ texto: 'Castelo', votos: 41 }, { texto: 'Floresta', votos: 28 }, { texto: 'Chefe final', votos: 17 }] },
  leilao: { ativo: true, item: 'Jogar uma partida comigo', inicio: agora, fim: agora + 95e3, minimo: 50, esticou: 0, vencedor: null, lances: [[4, 520], [7, 480], [1, 310], [5, 120]].map(([i, valor]) => ({ ...PESSOAS[i], valor })) },
  salvar: { fase: 'contando', faltam: 1, pedidos: 1, salvos: 0, guardados: 2, inicio: agora - 18e3, fim: agora + 42e3, pausada: null, pediu: PESSOAS[3], salvou: null, segundos: 60, reset: 'Rose', salva: 'Finger Heart', guarda: true, ligado: true },
  por_presente: {}, fila: {}, demo: true, conta: { seguidores: 8420, tocados: {} }, /* totais da conta, de mentira */ catalogo: CATALOGO, sequencia: { ...PESSOAS[7], id: 0, presente: 'Rose', imagem: CATALOGO[0].imagem, quantidade: 48, moedas: 48 }, toca: 0,
};
/* Etapa 4: metas da página Metas, contadores da pessoa, rankings por período e clube de fãs */
const somar = (l, f, desloca) => l.map((x, i) => ({ ...l[(i + desloca) % l.length], valor: Math.round(x.valor * f * (1 + ((i * 7) % 5) / 40)) })).sort((a, b) => b.valor - a.valor);
/* cada período contém o anterior: quem deu hoje também conta na semana, no mês e no de sempre */
{ let antes = estado.top; estado.tops = Object.fromEntries([['dia', .6, 1], ['semana', 3.2, 2], ['mes', 9, 4], ['sempre', 40, 6]].map(([k, f, d]) => [k, antes = Object.fromEntries(Object.entries(antes).map(([c, l]) => { const mais = somar(estado.top[c], f, d); return [c, l.map(x => ({ ...x, valor: x.valor + (mais.find(y => y.nome === x.nome)?.valor || 0) })).sort((p, q) => q.valor - p.valor)]; }))])); }
estado.tops.desde = { sempre: agora - 96 * 864e5 };
/* os selos do TikTok: aqui sem imagem, então aparece o desenho nosso. Cada pessoa tem um nível de presentes, e quem é do clube também leva o nome do time */
const DOADOR = [50, 34, 22, 8, 3, 27, 17, 42, 12, 0], TIME = 'LUNÁTICOS';
export const selosDoExemplo = p => { const nivel = DOADOR[PESSOAS.findIndex(x => x.nome === p.nome)], clube = estado.clube.membros.find(x => x.nome === p.nome)?.nivel; return [nivel && { tipo: 'nivel', nivel, texto: String(nivel) }, clube && { tipo: 'clube', nivel: clube, ...(clube > 5 && { texto: TIME }) }].filter(Boolean); };
estado.metas = []; estado.contadores = []; estado.clube = { total: 6, membros: [[7, 31], [0, 23], [3, 14], [1, 9], [5, 6], [2, 3]].map(([i, nivel]) => ({ ...PESSOAS[i], nivel, hoje: i % 3 > 0 })), subiu: null };
const VEZES = { live: 1, dia: 1.7, semana: 6.4, mes: 21 }, comeco = { ...estado.numeros }, empurrao = new Map(); let cfgMetas = [];
const contaDe = m => { if (m.conta === 'seguidores_total') return Math.max(0, estado.conta.seguidores + (empurrao.get(m.id) || 0)); const n = m.conta === 'presente' ? estado.por_presente[m.presente]?.quantidade || 0 : estado.numeros[m.conta] || 0; return Math.max(0, Math.round(n + (m.conta === 'presente' ? 0 : (comeco[m.conta] || 0) * ((VEZES[m.periodo] || 1) - 1)) + (empurrao.get(m.id) || 0))); };
export function contarMetas(quem) { // soma, e avisa quando bate ou passa de um prêmio
  const antes = new Map(estado.metas.map(m => [m.id, m])); estado.metas = cfgMetas.map(m => { const c = calcular(contaDe(m), m.alvo, m.passo, m.modo); return { ...m, valor: c.v, alvo_agora: c.alvo, de: c.de, vezes: c.vezes, batida: c.bateu }; }); parte('metas');
  for (const m of estado.metas) { const a = antes.get(m.id); if (!a || !m.ligada || a.alvo !== m.alvo || a.modo !== m.modo || a.passo !== m.passo) continue; const x = feita(a), y = feita(m), p = quem || um(PESSOAS), base = { tipo: 'meta', ...p, hora: Date.now() }, dela = { id: m.id, nome: m.nome, vezes: y.vezes, alvo: x.alvo }; if (y.vezes > x.vezes) emitir({ t: 'evento', v: { id: id++, ...base, texto: m.festa, meta: { ...dela, quando: 'bater' } } }); else for (const r of m.premios || []) if (x.trecho * 100 < r.em && y.trecho * 100 >= r.em) emitir({ t: 'evento', v: { id: id++, ...base, texto: r.texto, meta: { ...dela, quando: 'premio' } } }); }
}
export const porMetas = l => { cfgMetas = l; contarMetas(); };
export function provarMeta(m, q) { const v = contaDe(m), x = calcular(v, m.alvo, m.passo, m.modo), ate = q >= 1 ? x.bateu ? 0 : x.alvo : x.bateu ? m.alvo * q : x.de + (x.alvo - x.de) * q; empurrao.set(m.id, (empurrao.get(m.id) || 0) + Math.round(ate - (m.modo === 'recomecar' ? x.v : v))); const g = CATALOGO.find(y => y.nome === 'Galaxy'), p = um(PESSOAS); emitir({ t: 'evento', v: { id: id++, tipo: 'presente', quieto: true, ...p, hora: Date.now(), presente: g.nome, imagem: g.imagem, quantidade: 1, moedas: g.moedas } }); contarMetas(p); }
export const porContadores = l => { estado.contadores = l; parte('contadores'); };
export function subirClube(nome) { const l = estado.clube.membros; let m = nome && l.find(x => x.nome === nome); const novo = !m && (nome || Math.random() < .3) && PESSOAS.find(p => !l.some(x => x.nome === p.nome)); if (novo) { m = { ...novo, nivel: 0 }; l.push(m); estado.clube.total++; } m ||= um(l); m.nivel++; m.hoje = true; l.sort((a, b) => b.nivel - a.nivel); const v = { id: id++, tipo: 'clube', nome: m.nome, usuario: m.usuario, foto: m.foto, hora: Date.now(), clube: m.nivel, antes: m.nivel - 1, selos: selosDoExemplo(m), entrou: !!novo }; estado.clube.subiu = { nome: v.nome, foto: v.foto, nivel: m.nivel, entrou: v.entrou, hora: v.hora }; parte('clube'); noMural('clube', v); emitir({ t: 'evento', v }); return v; }
/* quem subiu hoje, para os murais, e os presentes grandes */
const noMural = (t, v) => { estado.mural[t] = [{ nome: v.nome, foto: v.foto, nivel: v[t], antes: estado.mural[t].find(p => p.nome === v.nome)?.antes ?? v.antes, entrou: v.entrou, hora: v.hora }, ...estado.mural[t].filter(p => p.nome !== v.nome)].sort((a, b) => b.nivel - a.nivel); parte('mural'); };
estado.mural = { clube: [[7, 31, 30], [0, 23, 21], [3, 14, 13], [5, 6, 5], [2, 1, 0]].map(([i, nivel, antes], k) => ({ nome: PESSOAS[i].nome, foto: PESSOAS[i].foto, nivel, antes, entrou: !antes, hora: agora - k * 6e5 })), doador: [[0, 50, 48], [1, 34, 33], [5, 27, 26], [2, 22, 21]].map(([i, nivel, antes], k) => ({ nome: PESSOAS[i].nome, foto: PESSOAS[i].foto, nivel, antes, hora: agora - k * 7e5 })), grandes: [] };
{ const g = (i, nome, q) => { const p = CATALOGO.find(x => x.nome === nome); return p && { ...PESSOAS[i], id: 'g' + i, hora: agora - i * 1e5, presente: p.nome, imagem: p.imagem, quantidade: q, moedas: p.moedas * q }; }; estado.mural.grandes = [g(4, 'Galaxy', 1), g(1, 'Corgi', 2)].filter(Boolean); }
/* alguém sobe no nível de doador do TikTok */
export function subirDoador(nome) { const i = nome ? PESSOAS.findIndex(x => x.nome === nome) : R() * 10 | 0, p = PESSOAS[i] || PESSOAS[0], k = PESSOAS.indexOf(p), antes = Math.min(49, DOADOR[k] || 1); DOADOR[k] = antes + 1; const v = { id: id++, tipo: 'doador', ...p, hora: Date.now(), antes, doador: antes + 1, selos: selosDoExemplo(p) }; noMural('doador', v); emitir({ t: 'evento', v }); return v; }
export const conversa = [];
export const porMimos = v => { estado.mimos = v; parte('mimos'); }; // animação guardada em cada presente
export const porFala = v => { estado.fala = v; parte('fala'); }; // quem a voz está lendo, para o overlay fala
let cfg = completar(); export const configurar = c => { cfg = completar(c); }; const vistos = new Map();
let calado = 0; // o que a live de exemplo provoca sozinha (resposta, meta, nível) sai quieto como ela e não acorda o Simulador
const ouvintes = new Set(), emitir = m => { if (calado && m.t === 'evento') m.v.quieto = true; ouvintes.forEach(f => f(m)); }, parte = n => emitir({ t: 'parte', n, v: estado[n] });
export const ouvir = f => { ouvintes.add(f); return () => ouvintes.delete(f); };
const subir = (l, p, v) => { const x = l.find(y => y.nome === p.nome); x ? x.valor += v : l.push({ ...p, valor: v }); l.sort((a, b) => b.valor - a.valor); };

export function disparar(tipo, dados = {}) {
  if (!dados.quieto || calado) return soltar(tipo, dados); calado++; try { return soltar(tipo, dados); } finally { calado--; }
}
function soltar(tipo, dados) {
  const p = dados.pessoa || um(PESSOAS), e = { id: id++, tipo, ...p, hora: Date.now(), ...dados }, n = estado.numeros; let social;
  if (tipo === 'comentario') { e.texto ||= um(FALAS); const c = estado.clube.membros.find(x => x.nome === p.nome); if (c) e.clube = c.nivel; e.selos = selosDoExemplo(p); conversa.push(e); if (conversa.length > 30) conversa.shift(); n.comentarios++; subir(estado.top.comentarios, p, 1); parte('top'); }
  if (tipo === 'curtidas') { e.quantidade ||= 8 + (R() * 30 | 0); const de = dados.quieto ? n.curtidas : 0, ate = de + e.quantidade; /* no teste, a quantidade escolhida vale como o total da live, igual ao motor */ n.curtidas += e.quantidade; const cada = cfg.eventos.curtidas.cada; if (cada > 0 && Math.floor(de / cada) < Math.floor(ate / cada)) e.marcoC = Math.floor(ate / cada) * cada; social = marcoAtravessado(cfg, 'curtidas', [de, ate]); subir(estado.top.curtidas, p, e.quantidade); parte('top'); }
  if (tipo === 'seguir') { n.seguidores++; social = marcoAtravessado(cfg, 'seguidores', [n.seguidores - 1, n.seguidores], [estado.conta.seguidores, ++estado.conta.seguidores]); n.seguidores_total = estado.conta.seguidores; estado.ultimo.seguidor = p; parte('ultimo'); } if (tipo === 'compartilhar') { n.compartilhamentos++; estado.ultimo.compartilhou = p; parte('ultimo'); }
  if (tipo === 'assinar') n.assinantes++;
  if (tipo === 'presente') {
    const g = CATALOGO.find(x => x.nome === dados.presente) || PRESENTES[0]; Object.assign(e, { presente: g.nome, imagem: g.imagem, quantidade: dados.quantidade || 1 }); e.moedas = g.moedas * e.quantidade; const ja = vistos.get(e.id) || 0, q = e.quantidade - ja, mo = g.moedas * q; if (vistos.size > 40) vistos.clear(); vistos.set(e.id, e.quantidade); if (e.quantidade > estado.sequencia.quantidade) estado.sequencia = e; e.somou = mo;
    n.moedas += mo; n.presentes += q; subir(estado.top.moedas, p, mo); estado.ultimo.presente = e; if (!estado.ultimo.maior || e.moedas >= estado.ultimo.maior.moedas) estado.ultimo.maior = e;
    const c = estado.por_presente[g.nome] ||= { quantidade: 0, imagem: g.imagem }; c.quantidade += q; ['top', 'ultimo', 'por_presente'].forEach(parte);
    if (e.moedas >= 99) { estado.mural.grandes = [...estado.mural.grandes.filter(x => x.id !== e.id), e].slice(-30); parte('mural'); }
  }
  contarMetas(p); parte('numeros'); emitir({ t: 'evento', v: e }); if (['presente', 'seguir', 'compartilhar', 'assinar', 'pix'].includes(tipo) && !dados.quieto && !social) alertar(e); if (social && !dados.quieto) alertar({ ...e, ...social }); /* o marco de seguidores ou curtidas entra no lugar do aviso comum */ else if (e.marcoC && !dados.quieto) alertar({ ...e, curtidas: e.marcoC, quantidade: e.marcoC }); /* como no motor, o alerta do marco leva o número da live */ return e;
}
/* leva uma conta até um valor, para testar metas */
export function encher(conta, valor) { const g = CATALOGO.find(x => x.nome === 'Galaxy'), antes = estado.numeros[conta] || 0; estado.numeros[conta] = Math.round(valor); contarMetas(); parte('numeros'); if (valor > antes) emitir({ t: 'evento', v: { id: id++, tipo: 'presente', ...um(PESSOAS), hora: Date.now(), presente: g.nome, imagem: g.imagem, quantidade: 1, moedas: g.moedas } }); }
/* Fila de alertas como a do motor: escolhe a regra, junta combos, deixa os grandes passarem na frente */
let alerta, some; const espera = [];
/* "variar" é sorteado uma vez só, por quem cria o alerta: a prévia e o OBS tocam a mesma cena. A escolha também fica no evento, para o motor */
const sorteadas = new Map();
function cenasDe(e) {
  const c = { ...cfg.combo.cenas }; let ja = sorteadas.get(e.id); if (!ja) { if (sorteadas.size > 40) sorteadas.clear(); sorteadas.set(e.id, ja = {}); }
  for (const m in CENAS_COMBO) if ((e.quantidade || 1) >= alvoDo(+m, cfg.combo) && c[m] === 'variar') c[m] = ja[m] ||= escolhaDoMarco(+m, 'variar');
  return c;
}
const vestirAlerta = (e, r) => ({ ...e, ...(e.monta && /\{valor\}/.test(r.texto) && { valor: '' }), estilo: r.cena, texto: e.monta ? e.monta(r.texto) : r.texto, ...(e.monta && { mensagem: e.recado, texto_dela: undefined }), som: r.som === 'cena' ? '' : r.som, volume: r.volume, imagem_propria: r.imagem, dura: r.dura, nivel: e.tipo === 'presente' ? nivel(e.moedas) : e.tipo === 'pix' ? Math.max(3, nivel(10 * parseFloat(e.bruto) || 0)) : e.tipo === 'assinar' ? 3 : 2, opcoes: { degrau: e.degrau, marcos: e.tipo === 'presente' ? cfg.combo.ligado && cfg.combo.presentes !== false ? cfg.combo.marcos : [] : [], sobe: cfg.combo.sobe, numeros: cfg.combo.numeros, cenas: (e.cenas = cenasDe(e)), ...(e.visual === 'mensagem' && { visual: 'mensagem', cor: e.cor_faixa }) } });
const marcarFim = () => { clearTimeout(some); some = setTimeout(() => { emitir({ t: 'alerta', v: { ...alerta, saindo: true } }); some = setTimeout(proximo, 300 + cfg.fila.pausa * 1e3); }, Math.max(0, alerta.fim - Date.now())); };
/* a cena 3D da primeira vez leva um tempo para montar: o alerta da prévia só começa a contar depois */
const esperarCena = a => { const de = Date.now(); preparo.cena(a.estilo)?.then(() => { const q = Date.now() - de; if (q < 60 || alerta?.id !== a.id) return; alerta = { ...alerta, fim: alerta.fim + q }; emitir({ t: 'alerta', v: alerta }); marcarFim(); }); };
export const cenaDe = e => { const s = e.tipo === 'curtidas' || e.tipo === 'seguir' ? null : regra(cfg, e); return s?.cena; };
const mostrar = a => { alerta = { ...a, fim: Date.now() + (a.dura + tempoDoMarco(marcoGrande(1, a.quantidade || 1, a.opcoes.marcos, a.opcoes))) * 1e3 }; emitir({ t: 'alerta', v: alerta }); emitir({ t: 'fila', v: espera.length }); marcarFim(); esperarCena(a); };
function proximo() { alerta = null; const x = parado ? null : espera.shift(); x ? mostrar(x) : emitir({ t: 'alerta', v: null }); }
let parado = false; export const pausar = v => { parado = v; if (!v && !alerta) proximo(); return v; };
export const alertar = e => { const r = regra(cfg, e); if (r) alertarCom(e, r); };
export function alertarCom(e, r) { // a ação "alerta" escolhe a própria animação
  const a = vestirAlerta(e, r), f = cfg.fila;
  if (alerta?.id === e.id && f.junta) { alerta = { ...alerta, quantidade: e.quantidade, moedas: e.moedas, nivel: a.nivel, opcoes: a.opcoes, fim: Math.max(alerta.fim, Date.now() + 2600, Date.now() + 1e3 * tempoDoMarco(marcoGrande(alerta.quantidade, e.quantidade, a.opcoes.marcos, a.opcoes))) }; emitir({ t: 'alerta', v: alerta }); return marcarFim(); }
  if (e.tipo === 'curtidas' && e.escopo) { /* o marco fala pelas mesmas curtidas: o aviso comum sai de cena */ for (let k = espera.length; k--;) if (espera[k].tipo === 'curtidas' && !espera[k].escopo) espera.splice(k, 1); if (alerta?.tipo === 'curtidas' && !alerta.escopo && !parado) { clearTimeout(some); return mostrar(a); } }
  const i = espera.findIndex(x => x.id === e.id); if (i >= 0 && f.junta) return void (espera[i] = a); if (!alerta && !parado) return mostrar(a);
  if (alerta && f.fura && (e.moedas || 0) >= f.fura && (alerta.moedas || 0) < f.fura) { clearTimeout(some); return mostrar(a); }
  espera.push(a); if (f.ordem === 'maior') espera.sort((x, y) => (y.moedas || 0) - (x.moedas || 0)); if (espera.length > f.max) espera.splice(espera.reduce((m, x, k) => (x.moedas || 0) < (espera[m].moedas || 0) ? k : m, 0), 1); emitir({ t: 'fila', v: espera.length });
}
export const pular = () => { if (alerta) { clearTimeout(some); emitir({ t: 'alerta', v: { ...alerta, saindo: true, pulado: true } }); some = setTimeout(proximo, 500); } }, limpar = () => { espera.length = 0; pular(); emitir({ t: 'fila', v: 0 }); };
export function porRoletas(l) { for (const r of l) { const a = estado.roletas[r.id] ||= { giro: 0, indice: 0, fim: 0, espera: 0, fora: [], saiu: [] }; a.nome = r.nome; a.segundos = r.segundos; if (JSON.stringify(a.fatias) !== JSON.stringify(r.fatias)) { a.fatias = structuredClone(r.fatias); a.fora = []; } if (!r.tira) a.fora = []; } for (const k in estado.roletas) if (!l.some(r => r.id === k)) delete estado.roletas[k]; } // as prévias mostram as roletas da pessoa
/* roleta, batalha, maratona, enquete e leilão: quem cuida é dinamicas-exemplo.js */
let aoGirar; export const quandoGirar = f => { aoGirar = f; }, girar = id => aoGirar?.(id), avisarParte = parte, avisarEvento = v => { const e = { id: id++, hora: Date.now(), ...v }; emitir({ t: 'evento', v: e }); return e; };
PRESENTES.forEach((g, i) => { estado.por_presente[g.nome] = { quantidade: [37, 20, 4, 6, 1, 0][i], get imagem() { return g.imagem; } }; });
for (let i = 0; i < 7; i++) { conversa.push({ id: id++, tipo: 'comentario', ...PESSOAS[(i * 3) % 10], selos: selosDoExemplo(PESSOAS[(i * 3) % 10]), clube: estado.clube.membros.find(x => x.nome === PESSOAS[(i * 3) % 10].nome)?.nivel, texto: FALAS[i], hora: Date.now() }); }
export function preparar() { const g = PRESENTES[4]; estado.ultimo.presente = { ...PESSOAS[2], presente: 'Doughnut', imagem: PRESENTES[2].imagem, quantidade: 3, moedas: 90 }; estado.ultimo.maior = { ...PESSOAS[0], presente: g.nome, imagem: g.imagem, quantidade: 1, moedas: 1000 }; }
/* enquanto a pessoa testa, a live de exemplo espera: um presente dela não atropela o número do teste */
let calma = 0; export const segurar = ms => { calma = Math.max(calma, Date.now() + ms); };
let relogio; export function ligar(v = true) { clearInterval(relogio); if (v) relogio = setInterval(() => { if (document.hidden || Date.now() < calma) return; const x = R(); x < .42 ? disparar('comentario', { quieto: true }) : x < .72 ? disparar('curtidas', { quieto: true }) : x < .94 ? disparar('presente', { presente: um(PRESENTES.slice(0, 4)).nome, quantidade: 1 + (R() * 8 | 0), quieto: true }) : disparar('seguir', { quieto: true }); const n = estado.numeros; n.assistindo = Math.max(40, n.assistindo + (R() * 9 | 0) - 4); }, 1700); }
