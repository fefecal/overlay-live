/* Ligação do painel com o motor: WebSocket para o que acontece, HTTP para os comandos.
   O painel lê e guarda por aqui; as prévias continuam usando a live de mentira de exemplo.js. */
import * as Demo from './exemplo.js';
import { preparo } from './placa.js';
import { criarDinamicas } from './dinamicas-exemplo.js';
import { criarComunidade } from './comunidade-exemplo.js';
import { completar } from './regras.js';
import { valorPix } from './peca.js';
import { som, voz, calar, calarFala, pararSons } from './audio.js';

export async function pedir(caminho, dados, metodo = 'POST') {
  let r; try { r = await fetch('/api/' + caminho, { method: metodo, ...(dados !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) }) }); } catch { throw Error('O app não respondeu. Ele ainda está aberto?'); }
  const v = await r.json().catch(() => null); if (!r.ok) throw Error(v?.erro || 'O app recusou o pedido.'); return v;
}
const falhas = new Set(); export const aoFalhar = f => falhas.add(f); const falhou = e => falhas.forEach(f => f(e.message));

/* ---------- A live de verdade ---------- */
const ouvintes = new Set(), emitir = m => ouvintes.forEach(f => f(m));
export const Live = { estado: { conexao: { estado: 'desligado' }, numeros: { assistindo: 0, moedas: 0, curtidas: 0, seguidores: 0 } }, historico: [], ligado: false, toca: false, // toca: nenhum link do OBS aberto, então o som é com o painel
  ouvir: f => { ouvintes.add(f); return () => ouvintes.delete(f); } };
let config, chegou, primeira = new Promise(f => { chegou = f; });

function receber(m) {
  if (m.t === 'config') { receberConfig(m.v); chegou(); }
  if (m.t === 'parte') Live.estado[m.n] = m.v;
  if (m.t === 'historico') Live.historico = m.v;
  if (m.t === 'evento' && m.v.tipo !== 'golpe') { const l = Live.historico, i = l.findIndex(x => x.id === m.v.id); i < 0 ? l.push(m.v) : l[i] = m.v; if (l.length > 60) l.shift(); }
  if (m.t === 'som') return String(m.v.alerta || '').startsWith('teste') ? 0 : som(m.v.som, m.v.volume, m.v); // só chega aqui quando nenhum link do OBS está aberto; o teste já toca no simulador
  if (m.t === 'voz') return voz(m.v);
  if (m.t === 'calar') return calar();
  if (m.t === 'aviso') return falhou(Error(m.v));
  if (m.t === 'calar_fala') return calarFala();
  if (m.t === 'parar_sons') return pararSons();
  if (m.t === 'toca') { Live.toca = m.v > 0; return; }
  emitir(m);
}
(function ligar() {
  const ws = new WebSocket(`ws://${location.host}/ws?papel=painel`);
  ws.onmessage = e => { if (!Live.ligado) { Live.ligado = true; emitir({ t: 'ligado', v: true }); } receber(JSON.parse(e.data)); };
  ws.onclose = () => { Live.ligado = false; emitir({ t: 'ligado', v: false }); setTimeout(ligar, 1500); };
})();

/* ---------- Guardar: uma seção por vez, e edições seguidas viram um pedido só ---------- */
const sujas = new Map(), mudancas = new Set();
export const aoMudar = f => mudancas.add(f); // o motor mudou os overlays: tecla do placar, outra janela
function receberConfig(v) {
  const antes = JSON.stringify(config?.overlays); config = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sujas.has(k) ? config[k] : x]));
  if (antes !== undefined && antes !== JSON.stringify(config.overlays)) mudancas.forEach(f => f(structuredClone(config.overlays)));
}
export const lerConfig = secao => config[secao];
export function gravar(secao, valor) {
  config[secao] = structuredClone(valor); const s = sujas.get(secao) || {}; sujas.set(secao, s); clearTimeout(s.espera); s.espera = setTimeout(() => mandar(secao), 200);
}
async function mandar(secao) {
  const s = sujas.get(secao); if (!s) return; clearTimeout(s.espera); s.espera = 0; if (s.indo) { await s.indo; if (sujas.get(secao) !== s || s.espera) return; }
  s.indo = pedir('config/' + secao, config[secao], 'PUT').catch(falhou); await s.indo; s.indo = null; if (!s.espera) sujas.delete(secao);
}
const tudoGuardado = () => Promise.all([...sujas.keys()].map(mandar));
addEventListener('pagehide', () => { for (const k of sujas.keys()) navigator.sendBeacon ? fetch('/api/config/' + k, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config[k]) }) : 0; });

const daqui = (nome, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('overlay-live-2' + nome)); localStorage.setItem('overlay-live-2' + nome, JSON.stringify(v)); } catch { return null; } };
/* ---------- Backup: um arquivo só. Os ajustes que moram no painel vão junto, e voltam antes de ele desenhar. ---------- */
const PREFIXO = 'overlay-live-2', doPainel = () => Object.fromEntries(Object.keys(localStorage).filter(c => c.startsWith(PREFIXO)).map(c => c.slice(PREFIXO.length)).map(n => [n, daqui(n)])), hoje = () => { const d = new Date(), n = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}h${n(d.getMinutes())}`; };
const frente = () => window.ipc?.postMessage('frente');
export const Backup = { copia: '',
  async exportar() { await tudoGuardado(); frente(); return (await pedir('backup/exportar', { dia: hoje(), painel: doPainel() }))?.caminho || ''; },
  escolher() { frente(); return pedir('backup/escolher'); }, async importar() { await tudoGuardado(); return pedir('backup/importar', { dia: hoje(), painel: doPainel() }); } };
{ const veio = await pedir('backup/novidade', undefined, 'GET').catch(() => null); if (veio) { for (const [n, v] of Object.entries(veio.painel || {})) daqui(n, v); Backup.copia = veio.copia || ''; } }
export function ler(nome, padrao) {
  if (nome === 'meus') return config.overlays.length || daqui('comecou') ? structuredClone(config.overlays) : padrao; // quem apagou tudo não recebe os iniciais de novo
  if (nome === 'mimos') return structuredClone(config.mimos || {});
  if (nome === 'presentes_favoritos') return [...(config.presentes_favoritos || [])];
  if (nome === 'alertas') { const { ativo, ...resto } = config.alertas; return ativo ? structuredClone(resto) : padrao; }
  if (nome === 'ajustes') return { ...padrao, ...daqui('ajustes'), zerarLive: config.local.zerar_a_cada_live !== false, volume: config.local.volume, favoritos: [...config.biblioteca.favoritos], volumes: { ...config.biblioteca.volumes } };
  return daqui(nome) ?? padrao;
}
export function guardar(nome, v) {
  if (nome === 'meus') { daqui('comecou', true); return gravar('overlays', v); }
  if (nome === 'mimos') return gravar('mimos', v);
  if (nome === 'presentes_favoritos') return gravar('presentes_favoritos', v);
  if (nome === 'alertas') return gravar('alertas', { ...v, ativo: true });
  if (nome === 'ajustes') {
    const { volume, favoritos, volumes, zerarLive = true, ...resto } = v; daqui('ajustes', resto);
    const escuro = resto.tema === 'escuro', cor = resto.cor || 'azul'; if (volume !== config.local.volume || zerarLive !== (config.local.zerar_a_cada_live !== false) || escuro !== !!config.local.escuro || cor !== config.local.cor) gravar('local', { ...config.local, volume, zerar_a_cada_live: zerarLive, escuro, cor }); if (JSON.stringify([favoritos, volumes]) !== JSON.stringify([config.biblioteca.favoritos, config.biblioteca.volumes])) gravar('biblioteca', { ...config.biblioteca, favoritos, volumes }); return;
  }
  daqui(nome, v);
}

/* ---------- Conta e testes ---------- */
export const conectar = usuario => pedir('conectar', { usuario }), desconectar = () => pedir('desconectar');
export const Conexao = {
  get agora() { return { ...Live.estado.conexao, ligado: Live.ligado, usuario: lerConfig('usuario') || '', assistindo: Live.estado.numeros.assistindo || 0 }; },
  ouvir: f => Live.ouvir(m => { if (m.t === 'ligado' || m.t === 'config' || (m.t === 'parte' && ['conexao', 'numeros'].includes(m.n))) f(); }), conectar, desconectar,
};
export const acao = async (nome, dados) => { await tudoGuardado(); return pedir('acao', { ...dados, acao: nome }); };
let teste = 0; export async function testar(e) { await tudoGuardado(); return pedir('teste', { id: `teste-${Date.now()}-${teste++}`, final: true, ...e }).catch(falhou); }

/* Testes com cena 3D: o OBS prepara a dele na mesma hora, e o teste só vai para lá quando a prévia também está pronta. Assim os dois começam juntos.
   É só nos testes: o alerta da live vai do motor para o OBS sem passar por aqui. */
preparo.painel = true; const noAr = () => Live.estado.fontes?.no_ar?.length;
const pronta = async cena => { const p = cena && noAr() && preparo.cena(cena); if (!p) return 0; const de = Date.now(), t = setTimeout(() => acao('prova', { prova: { prepara: cena } }).catch(() => {}), 25); await Promise.race([p, new Promise(f => setTimeout(f, 12000))]); clearTimeout(t); return Date.now() - de; };
let testes = Promise.resolve();
/* O simulador e os botões da fila: a prévia responde aqui, e o motor manda o mesmo teste para o OBS. Não conta na live. */
/* com o simulador aberto fora da live, o som do teste é o dele; a fonte do OBS mostra muda, para não sair em dobro */
const aquiComSom = () => document.body.classList.contains('com-sim') && Live.toca && Live.estado.conexao?.estado !== 'ao_vivo';
const noMotor = (nome, dados) => { acao(nome, dados).catch(falhou); };
export const Exemplo = {
  ...Demo,
  disparar(tipo, dados = {}) {
    const e = Demo.disparar(tipo, dados); if (dados.quieto) return e; const { nome, usuario, foto, texto, presente, quantidade = 1, cenas, bruto, clube, selos } = e;
    testes = testes.then(() => pronta(Demo.cenaDe(e))).then(() => { testar({ tipo, nome, usuario, foto, texto, presente, quantidade, cenas, ...(selos && { selos, clube }), ...(aquiComSom() && { mudo: true }), ...(bruto && { valor: bruto }), ...(dados.id && { id: 'teste-' + dados.id, final: false }) }); }); return e; // com id é um combo: o motor encerra quando ele para
  },
  girar: id => noMotor('roleta', { roleta: id }), // a prévia gira junto com a de verdade
  pular() { Demo.pular(); noMotor('pular'); },
  limpar(soAqui) { Demo.limpar(); if (soAqui !== true) noMotor('limpar_fila'); },
  provarMeta(m, q) { Demo.provarMeta(m, q); if (q >= 1 && NoObs.ligado) noMotor('testar_meta', { id: m.id, quando: 'bater' }); else NoObs.mandar({ quase: { id: m.id, q } }); },
  subirClube(nome) { const { tipo, nome: quem, usuario, foto, clube, antes, selos, entrou } = Demo.subirClube(nome); testar({ tipo, nome: quem, usuario, foto, clube, antes, selos, entrou }); },
  subirDoador(nome) { const { tipo, nome: quem, usuario, foto, doador, antes, selos } = Demo.subirDoador(nome); testar({ tipo, nome: quem, usuario, foto, doador, antes, selos }); },
};

/* O que um botão de teste mostra no painel aparece igual nas fontes abertas no OBS. As páginas só desenham: nada entra nos números da live. */
let provas = Promise.resolve();
export const NoObs = {
  get ligado() { return daqui('testes_no_obs') ?? true; }, set ligado(v) { daqui('testes_no_obs', v); },
  mandar(prova) { if (NoObs.ligado && Live.estado.fontes?.no_ar?.length) provas = provas.then(async () => {
    const a = prova.m?.t === 'alerta' ? prova.m.v : null, q = a ? await pronta(a.estilo) : 0;
    return acao('prova', { prova: q > 60 && a.fim ? { ...prova, m: { t: 'alerta', v: { ...a, fim: a.fim + q } } } : prova });
  }).catch(falhou); }, // em ordem, para o combo não voltar atrás
  noAr: id => !!Live.estado.fontes?.no_ar?.includes(id), escutar: f => partes(['fontes', 'conexao'], f),
  /* com a live no ar, o som do teste sai da página do OBS, na hora em que a imagem aparece lá; sair do painel deixava os dois fora de hora para quem assiste */
  soAqui: false, somLa: (ids, prova) => NoObs.ligado && !(prova && NoObs.soAqui) && Live.estado.conexao?.estado === 'ao_vivo' && ids.some(NoObs.noAr),
  /* exemplos para o overlay que ainda não tem dados da live, como ranking vazio ou nenhuma enquete */
  partes: usa => Object.fromEntries(['top', 'pontos', ...usa].filter(n => !['toca', 'evento', 'catalogo', 'numeros', 'metas', 'contadores', 'roletas', 'maratona', 'fila', 'jogo'].includes(n) && Demo.estado[n] && typeof Demo.estado[n] === 'object').map(n => [n, Demo.estado[n]])),
};

/* ---------- Voz do chat ---------- */
let ouvindo, vezDeOuvir = 0;
export const Voz = {
  ler: () => structuredClone(config.voz),
  gravar: v => gravar('voz', { ...v, ativo: true }), // a partir daqui os agradecimentos são os desta página
  vozes: () => pedir('vozes/detalhes', undefined, 'GET'),
  /* toca no painel, sem passar pela fila da live; resolve quando termina */
  async ouvir({ texto, voz: nome, velocidade, tom, efeito, volume = config.voz.volume, aoComecar }) {
    ouvindo?.(); const esta = ++vezDeOuvir, dados = await this.audio({ texto, voz: nome, velocidade, tom });
    if (esta !== vezDeOuvir) return; calarFala(); return new Promise(f => { ouvindo = () => { ouvindo = null; f(); }; voz({ dados, volume, efeito, aoComecar, aoFim: () => ouvindo?.() }); });
  },
  /* o WAV da fala, para guardar em Meus sons */
  async audio({ texto, voz: nome, velocidade, tom }) {
    const r = await fetch('/api/ouvir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, voz: nome, velocidade, tom }) });
    if (!r.ok) throw Error((await r.json().catch(() => null))?.erro || 'Não consegui ouvir essa voz.');
    return r.arrayBuffer();
  },
  parar() { vezDeOuvir++; const fim = ouvindo; calarFala(); fim?.(); },
  get falas() { return Live.estado.falas || { falando: null, espera: [], recusadas: [], erro: '', muda: false }; },
  get ia() { return Live.estado.voz_ia; }, acaoIa: oque => acao('voz_ia_' + oque),
  /* a conta da Amazon: as chaves só vão */
  amazon: { get agora() { return Live.estado.amazon || { estado: 'desligado', mensagem: '', tem_conta: false, vozes: 0 }; }, conectar: d => acao('amazon_conectar', d), atualizar: () => acao('amazon_atualizar'), sair: () => acao('amazon_sair') },
  /* a conta da ElevenLabs: a chave nunca volta */
  eleven: {
    ler: () => ({ ...config.elevenlabs }), get agora() { return Live.estado.elevenlabs || { estado: 'desligado', mensagem: '', vozes: 0, usadas: 0, limite: 0 }; }, atualizar: () => acao('eleven_atualizar'),
    async clonar(form) { let r; try { r = await fetch('/api/eleven/clonar', { method: 'POST', body: form }); } catch { throw Error('O app não respondeu. Ele ainda está aberto?'); } const x = await r.json().catch(() => null); if (!r.ok) throw Error(x?.erro || 'O app recusou o pedido.'); return x; },
    minhas: q => pedir('eleven/minhas?' + new URLSearchParams(q || {}), undefined, 'GET'), async som(d) { const { arquivo } = await pedir('eleven/som', d), x = await meuSom(arquivo), i = meusSons.findIndex(s => s.id === x.id); if (i >= 0) meusSons.splice(i, 1); prontos.delete(x.id); meusSons.unshift(x); return x; }, catalogo: q => pedir('eleven/catalogo?' + new URLSearchParams(q), undefined, 'GET'), usar: ({ dono, id, nome }) => pedir('eleven/usar', { dono, id, nome }), abrirSite: site => pedir('abrir', { site }),
    gravar({ chave, ...v }) { const { tem_chave, ...c } = { ...config.elevenlabs, ...v }; config.elevenlabs = { ...c, tem_chave: chave === undefined ? tem_chave : !!chave }; return pedir('config/elevenlabs', { ...c, ...(chave !== undefined && { chave }) }, 'PUT').catch(falhou); },
  },
  abrirSite: site => pedir('abrir', { site }),
  escutar: f => comBaixa(f, () => Voz.falas, Live.ouvir(m => { if (m.t === 'config' || (m.t === 'parte' && ['falas', 'falas_lidas', 'voz_ia', 'elevenlabs', 'amazon'].includes(m.n))) f(Voz.falas); })),
  acao: (nome, dados) => acao(nome, dados),
  /* quem apareceu há pouco, do mais recente para o mais antigo */
  gente() { const m = new Map(); for (const e of [...Live.historico].reverse()) if (e.usuario && !m.has(e.usuario)) m.set(e.usuario, { usuario: e.usuario, nome: e.nome, foto: e.foto }); return [...m.values()]; },
};

/* ---------- Mesa de sons ---------- */
export const Mesa = {
  ler: () => structuredClone(config.biblioteca.mesa),
  gravar: mesa => gravar('biblioteca', { ...config.biblioteca, mesa }),
  tocar: id => acao('mesa', { id }), parar: () => acao('parar_sons'),
  get modo() { return config.local.modo_sons; }, get onde() { return config.local.som_onde || 'auto'; }, get corta() { return config.local.corta; }, get max() { return config.local.max_sons || 20; },
  mudarModo: v => gravar('local', { ...config.local, ...v }),
  get falharam() { return Live.estado.atalhos?.falharam || []; },
  escutar: f => comBaixa(f, () => ({}), Live.ouvir(m => { if (m.t === 'mesa') f({ tocou: m.v }); else if (m.t === 'config' || (m.t === 'parte' && m.n === 'atalhos')) f({}); })),
};

/* ---------- Ações, perfis, OBS e atalhos ---------- */
/* quem escuta por uma tela só se despede quando é chamado; assunto que quase não muda seguraria a tela antiga pela live inteira.
   Ao trocar de tela, todos são chamados uma vez e os que ficaram sem página saem */
const deTela = new Set(), comBaixa = (f, dados, larga) => { const x = () => f(dados()); deTela.add(x); return () => { deTela.delete(x); larga(); }; };
addEventListener('hashchange', () => setTimeout(() => { for (const x of [...deTela]) try { x(); } catch (e) { console.error(e); } }, 600));
const partes = (nomes, f) => comBaixa(f, () => ({}), Live.ouvir(m => { if (m.t === 'config' || (m.t === 'parte' && nomes.includes(m.n))) f({}); }));
/* As regras da versão 1.0 que só mostram alerta, tocam e falam já são das páginas Alertas e Voz, e ficam guardadas como estavam.
   O resto delas (comentário, relógio, tecla, tempo) aparece em Ações como regra nova. */
const DAS_PAGINAS = ['presente', 'seguir', 'compartilhar', 'assinar', 'curtidas', 'pix'], daPagina = a => ['alerta', 'som', 'voz'].includes(a.tipo);
const antigas = () => config.regras.filter(r => !r.nova && DAS_PAGINAS.includes(r.gatilho.tipo)).map(r => ({ ...r, acoes: r.acoes.filter(daPagina) }));
const convertidas = () => config.regras.filter(r => !r.nova).map(r => ({ ...r, id: 'v1-' + r.id, nova: true, reserva: false, nome: r.nome || 'Da versão 1.0', acoes: DAS_PAGINAS.includes(r.gatilho.tipo) ? r.acoes.filter(a => !daPagina(a)) : r.acoes })).filter(r => r.acoes.length);
export const Acoes = {
  ler: () => structuredClone([...config.regras.filter(r => r.nova), ...convertidas()]),
  gravar: regras => gravar('regras', [...antigas(), ...regras]),
  testar: regra => acao('testar_regra', { regra }).catch(falhou),
  escutar: f => comBaixa(f, () => null, Live.ouvir(m => { if (m.t === 'disparou') f({ disparou: m.v.id, nome: m.v.nome, quem: m.v.quem, teste: m.v.teste }); if (m.t === 'fez') f({ disparou: m.v.id, passo: m.v.passo, fez: m.v.fez }); })),
};
const doPerfil = () => JSON.stringify([config.perfis, config.perfil]);
export const Perfis = {
  get lista() { return config.perfis; }, get atual() { return config.perfil; },
  escutar(f) { let antes = doPerfil(); return Live.ouvir(m => { if (m.t !== 'config' || antes === doPerfil()) return; antes = doPerfil(); f(); }); },
  /* outro perfil troca alertas, voz, ações e metas de uma vez: a página abre de novo com tudo dele */
  async fazer(acao, { indice, nome = '' } = {}) { try { await tudoGuardado(); await pedir('perfil', { acao, indice, nome }); if (acao !== 'renomear' && !(acao === 'apagar' && indice !== undefined && indice !== config.perfil)) location.reload(); } catch (e) { falhou(e); } },
};
export const Obs = {
  ler: () => ({ ...config.obs }),
  gravar({ tem_senha, ...v }) { config.obs = { ligado: v.ligado, endereco: v.endereco, tem_senha: v.senha === undefined ? config.obs.tem_senha : !!v.senha }; return pedir('config/obs', v, 'PUT').catch(falhou); },
  get agora() { return Live.estado.obs || { estado: 'desligado', mensagem: '', cena: '', cenas: [], sons: [] }; }, escutar: f => partes(['obs'], f),
  async criar(d) { const o = Live.estado.obs, nova = !o?.cenas.some(c => c.fontes.includes(d.nome)); await acao('obs_criar', d); return { nova, cena: o?.cena }; },
  recarregar: () => acao('obs_recarregar').then(() => {}), fazer: a => acao('obs_fazer', a),
};
/* As imagens do Voicemod vêm uma por vez, e cada uma fica guardada. Se ele parar de responder, a página desiste até a pessoa atualizar a lista. */
const icones = new Map(), filaIc = []; let buscandoIc = false, semIc = 0; /* o último pedido vem antes: é o que está na tela agora */
const andarIc = async () => { if (buscandoIc) return; buscandoIc = true; for (let x; (x = filaIc.pop());) x[1](await buscarIcone(x[0])); buscandoIc = false; };
const buscarIcone = async url => { if (semIc > 2) return ''; try { const r = await fetch(url); if (r.ok) { semIc = 0; return url; } if (r.status === 504) semIc++; } catch {} return ''; };
let vmSom = ''; Live.ouvir(m => { if (m.t === 'vm_som') vmSom = m.v; });
export const Voicemod = {
  /* o som que está tocando agora; o motor ouve a saída do Voicemod para saber o fim */
  get tocando() { return vmSom; }, aoTocar: f => Live.ouvir(m => { if (m.t === 'vm_som') f(m.v); }),
  icone(tipo, id) { const url = `/api/voicemod/icone/${tipo}?id=${encodeURIComponent(id)}`, liga = this.agora.estado, tem = icones.get(url); if (tem && (tem.liga === liga || tem.ok)) return tem.p; const x = { liga, ok: false, p: new Promise(f => filaIc.push([url, f])) }; andarIc(); x.p.then(u => { x.ok = !!u; }); icones.set(url, x); return x.p; },
  /* a chave nunca volta: só se sabe que há uma */
  ler: () => ({ ...config.voicemod }),
  gravar({ ligado, chave }) { config.voicemod = { ligado, tem_chave: chave === undefined ? config.voicemod.tem_chave : !!chave }; return pedir('config/voicemod', { ligado, ...(chave !== undefined && { chave }) }, 'PUT').catch(falhou); },
  get agora() { return Live.estado.voicemod || { estado: 'desligado', mensagem: '', sons: [], vozes: [], voz: '', voz_ligada: false }; }, escutar: f => partes(['voicemod'], f),
  fazer: d => acao('voicemod_fazer', d), atualizar: () => { icones.clear(); semIc = 0; return acao('voicemod_atualizar'); },
};
/* ---------- Cenas, outros programas e resumo da live ---------- */
export const Cenas = {
  ler: () => structuredClone(config.cenas), gravar: l => gravar('cenas', l), trocar: id => tudoGuardado().then(() => acao('cena', { cena: id })).catch(falhou),
  get ativa() { return Live.estado.cena?.ativa || null; }, escutar: f => partes(['cena'], f),
};
export const Integra = {
  /* o endereço do Discord nunca volta: só se sabe que há um */
  ler: () => ({ discord: { ...config.discord }, chave: config.integra.chave }), disparar: id => `${location.origin}/api/disparar/${encodeURIComponent(id)}?chave=${config.integra.chave}`, gravar: ({ discord: { tem_endereco, ...d } }) => gravar('discord', d),
  acao: (nome, dados) => tudoGuardado().then(() => acao(nome, dados)), get abertos() { return Live.estado.fontes?.abertos || []; }, escutar: f => partes(['fontes', 'obs'], f),
};
/* Jogos, mods e botões que ouvem a live. */
export const Programas = {
  ler: () => ({ ...config.tikfinity }), gravar: v => { config.tikfinity = { ...config.tikfinity, ...v }; const { ligado, automatico } = config.tikfinity; return gravar('tikfinity', { ligado, automatico }); },
  get agora() { return Live.estado.tikfinity || { estado: 'desligado', ocupa: '', programas: [] }; }, escutar: f => partes(['tikfinity'], f),
  /* true aprova, false bloqueia, null esquece */
  decidir: (chave, aprova) => acao('tikfinity_decidir', { chave, aprova }), apelidar: (chave, apelido) => acao('tikfinity_apelidar', { chave, apelido }), testar: () => acao('tikfinity_testar'), mods: porta => pedir('mods/' + porta, undefined, 'GET'),
};
/* LivePix: os códigos só vão. De volta vem se há conta e como está a conexão. */
export const LivePix = {
  ler: () => ({ ...config.livepix }), gravar: v => { config.livepix = { ...config.livepix, ...v }; return gravar('livepix', config.livepix); },
  get agora() { return Live.estado.livepix || { estado: 'desligado', mensagem: '', tem_conta: false, completo: false, automatico: null }; }, escutar: f => partes(['livepix'], f),
  conectar: d => acao('livepix_conectar', d), sair: () => acao('livepix_sair'), atualizar: () => acao('livepix_atualizar'), fazer: fazer => acao('livepix_fazer', { fazer }), valor: r => valorPix(config.livepix, r),
};
export const Lives = {
  listar: async () => (await pedir('lives', undefined, 'GET')).map(l => ({ ...l, momentos: l.momentos.map(m => ({ tipo: 'presente', ...m })) })), apagar: sala => acao('live_apagar', { sala }), planilha: async () => (await pedir('lives/planilha')).caminho, abrirBaixados: () => abrirSite('baixados'),
  async cartao(blob) { const r = await fetch('/api/cartao', { method: 'POST', body: blob }); if (!r.ok) throw Error('Não consegui salvar a imagem.'); },
};
export const Arquivos = {
  listar: tipo => pedir(tipo, undefined, 'GET'), enviar: (tipo, arquivo) => enviar(tipo, arquivo), apagar: (tipo, nome) => apagar(tipo, nome), url: (tipo, nome) => `/${tipo}/${encodeURIComponent(nome)}`,
};
export const Teclas = {
  ler: () => ({ ...config.teclas.mapa }), gravar: mapa => gravar('teclas', { ...config.teclas, mapa: { ...mapa } }),
  get ligadas() { return config.teclas.ligadas; }, ligar: ligadas => gravar('teclas', { ...config.teclas, ligadas }),
  get falharam() { return Live.estado.atalhos?.falharam || []; }, escutar: f => partes(['atalhos'], f),
};

/* ---------- Metas, contadores e clube de fãs ---------- */
export const Metas = {
  ler: () => structuredClone(config.metas), gravar(l) { gravar('metas', l); Demo.porMetas(structuredClone(l)); },
  get agora() { return Live.estado.metas || []; }, zerar: id => acao('zerar_meta', { id }).catch(falhou),
  escutar: f => partes(['metas', 'top', 'tops'], f),
};
export const Contadores = {
  /* o valor muda por tecla e por ação, então o que vale é o da live */
  ler: () => structuredClone(config.contadores).map(c => ({ ...c, valor: Live.estado.contadores?.find(x => x.id === c.id)?.valor ?? c.valor })),
  gravar: l => gravar('contadores', l),
  mudar: (id, quanto) => acao('contador', { id, quanto }).catch(falhou), por: (id, valor) => acao('contador', { id, valor }).catch(falhou),
  get falharam() { return Live.estado.atalhos?.falharam || []; }, escutar: f => partes(['contadores', 'atalhos'], f),
};
export const Clube = {
  get agora() { return Live.estado.clube || { total: 0, membros: [] }; }, get tops() { return { live: Live.estado.top, ...Live.estado.tops }; },
  demo: true, escutar: f => partes(['clube'], f),
  zerar: periodo => acao('zerar_periodo', { periodo }),
};
/* ---------- Roletas, batalha, maratona, enquetes e leilão ---------- */
export const Dinamicas = {
  ler: secao => structuredClone(config[secao]), gravar(secao, v) { gravar(secao, v); dinamicasNasPrevias(); },
  agora: parte => Live.estado[parte], escutar: (nomes, f) => partes([nomes].flat(), f),
  /* nestas a própria página mostra o erro, ao lado do campo */
  acao: (nome, dados) => ['spotify_conectar', 'spotify_sair', 'youtube_chave', 'musica_link', 'minecraft_testar', 'voicemod_fazer', 'voz_ia_apagar', 'eleven_atualizar'].includes(nome) ? acao(nome, dados) : acao(nome, dados).catch(falhou), abrirSite: site => abrirSite(site),
  pessoas: ({ busca = '', ordem = 'pontos', pagina = 0 } = {}) => pedir('pessoas?' + new URLSearchParams({ busca, ordem, pagina }), undefined, 'GET'),
  extrato: usuario => pedir('pessoas/extrato?' + new URLSearchParams({ usuario }), undefined, 'GET'),
  provar: (oque, como, quantos) => oque === 'jogo' && provarJogo(como, quantos),
};
/* Gente de mentira no jogo de verdade: vai como evento de teste, então não conta na live nem ganha pontos. */
function provarJogo(como, quantos = 1) {
  const j = Live.estado.jogo || {}, um = l => l[Math.random() * l.length | 0], dentro = j.corredores || j.lutadores || [], fala = (p, texto) => testar({ tipo: 'comentario', nome: p.nome, usuario: 'teste-' + p.usuario, foto: p.foto, texto }), P = Demo.PESSOAS;
  if (como === 'entrar') return P.filter(p => !dentro.some(x => x.usuario === 'teste-' + p.usuario)).slice(0, quantos).forEach((p, i) => setTimeout(() => fala(p, j.entra), i * 90));
  if (como === 'chat') {
    if (j.qual === 'quiz') return [...P].sort(() => Math.random() - .5).slice(0, 5).forEach((p, i) => setTimeout(() => fala(p, 'ABCD'[Math.random() * j.opcoes.length | 0]), i * 120));
    const l = config.jogos.palavra.lista, certa = l.find(x => x.dica === j.dica && [...x.palavra].length === j.letras?.length); return fala(um(P), certa && Math.random() < .25 ? certa.palavra : um(l).palavra);
  }
  const pe = dentro.filter(x => x.vivo !== false && !x.lugar && x.usuario.startsWith('teste-')), p = pe.length ? um(pe) : um(P), m = um(Demo.CATALOGO.filter(x => x.moedas <= 100));
  testar({ tipo: 'presente', nome: p.nome, usuario: pe.length ? p.usuario : 'teste-' + p.usuario, foto: p.foto, presente: m.nome, quantidade: 1 + (Math.random() * 8 | 0) });
}
/* As prévias seguem a live de mentira com os ajustes da pessoa. Só a roleta gira igual à de verdade, com o mesmo resultado. */
const deMentira = criarDinamicas({ ler: (_, padrao) => padrao, guardar() {}, Exemplo: Demo }).Dinamicas, ajustadas = {};
criarComunidade({ ler: (_, padrao) => padrao, guardar() {}, Exemplo: Demo, Dinamicas: deMentira, fazerAcao() {} });
function dinamicasNasPrevias() {
  for (const s of ['roletas', 'batalha', 'maratona', 'enquetes', 'leilao', 'salvar', 'pontos', 'comandos', 'musica']) { const v = JSON.stringify(config[s]); if (ajustadas[s] !== v && v !== '[]') deMentira.gravar(s, JSON.parse(v)); ajustadas[s] = v; }
}
function roletasNasPrevias() { const l = Demo.estado.roletas; for (const [id, r] of Object.entries(Live.estado.roletas || {})) l[id] = structuredClone(r); Demo.avisarParte('roletas'); }
Live.ouvir(m => { if (m.t === 'config') dinamicasNasPrevias(); if (m.t === 'parte' && m.n === 'roletas') roletasNasPrevias(); });
/* o jogo é um só: as prévias mostram o que está no ar, golpe por golpe */
const jogoNasPrevias = () => { Demo.estado.jogo = structuredClone(Live.estado.jogo); Demo.avisarParte('jogo'); };
Live.ouvir(m => { if (m.t === 'parte' && m.n === 'jogo') jogoNasPrevias(); if (m.t === 'evento' && m.v.tipo === 'golpe') Demo.avisarEvento(m.v); });
/* as prévias mostram as metas e os contadores da pessoa na live de mentira */
const nasPrevias = () => { const v = JSON.stringify(config.metas); if (nasPrevias.antes !== v) { nasPrevias.antes = v; Demo.porMetas(structuredClone(config.metas)); } Demo.porContadores(Contadores.ler()); };
Live.ouvir(m => { if (m.t === 'config' || (m.t === 'parte' && m.n === 'contadores')) nasPrevias(); });

/* ---------- Ao vivo ---------- */
export const Vivo = {
  get historico() { return Live.historico; }, get agradecer() { return [...Live.estado.agradecer || []].reverse(); }, get fila() { return Live.estado.fila || { pausada: false }; },
  escutar: f => Live.ouvir(m => { if (['evento', 'historico'].includes(m.t) || (m.t === 'parte' && ['agradecer', 'fila', 'falas'].includes(m.n))) f(); }),
  acao: (nome, dados) => acao(nome, dados).catch(falhou),
  compacto: window.ipc ? sim => window.ipc.postMessage(sim ? 'compacto' : 'completo') : null,
  /* troca o painel por uma janela sem navegador: '' é o Modo leve, 'economico' é a mais enxuta */
  leve: window.ipc ? modo => pedir('leve' + (modo ? '/' + modo : '')).catch(falhou) : null,
};

/* ---------- Galeria ---------- */
export const link = id => `${location.origin}/${id ? 'o/' + id : 'tela'}`;
export const TIPOS = ((l, ordem) => { const p = t => (ordem.indexOf(t) + 99) % 99; return l.filter(t => t !== 'comum').sort((a, b) => p(a) - p(b)); })(await pedir('modulos', undefined, 'GET'), ['momento', 'alerta', 'destaques', 'melhorpresente', 'melhorsequencia', 'presentescombinados', 'metapresente', 'sequencia', 'duelo', 'presentes', 'missao', 'meta', 'metaviva', 'ranking', 'tops', 'curtidores', 'ultimo', 'chat', 'fala', 'contagem', 'clube', 'mural', 'maratona', 'roleta', 'batalha', 'confronto', 'enquete', 'leilao', 'salvar', 'chefe', 'corrida', 'arena', 'palavra', 'quiz', 'nivel', 'resposta', 'chuva', 'musica', 'tocador', 'loja', 'canhao', 'buraco', 'numeros', 'placar', 'pote', 'efeito', 'texto', 'redes', 'titulo', 'imagem', 'video', 'forma', 'moldura', 'revezar', 'cronometro']);
export const INICIAIS = [
  { id: 'meta-1', tipo: 'meta', nome: 'Meta de moedas', estilo: 'estadio', na_tela: true, v: [160, 250], h: [60, 50], tam: 1, opcoes: {} },
  { id: 'momento-1', tipo: 'momento', nome: 'Palco de alertas', estilo: 'estadio', na_tela: true, v: [0, 330], h: [420, 0], tam: 1, opcoes: {} },
  { id: 'ultimo-1', tipo: 'ultimo', nome: 'Último seguidor', estilo: 'estadio', na_tela: true, v: [60, 1420], h: [60, 890], tam: .8, opcoes: {} },
  { id: 'chat-1', tipo: 'chat', nome: 'Chat', estilo: 'estadio', na_tela: false, v: [60, 1260], h: [1220, 560], tam: .9, opcoes: {} },
];

/* Presentes: mimos.js traz o catálogo do motor, com preço e imagem original do endereço do TikTok. */
export const presentes = async () => Demo.CATALOGO;
/* os que a lista do TikTok ainda não tem: a pessoa põe na mão, e eles entram em todo lugar que escolhe presente */
export const PresentesMeus = {
  ler: () => structuredClone(config.presentes_meus || []),
  gravar(l) { const antes = new Set((config.presentes_meus || []).map(p => p.nome)), C = Demo.CATALOGO; gravar('presentes_meus', l); for (let i = C.length; i--;) if (antes.has(C[i].nome) && !l.some(p => p.nome === C[i].nome)) C.splice(i, 1); for (const p of l) { const j = C.find(x => x.nome === p.nome); j ? Object.assign(j, p) : C.push({ id: p.nome, ...p }); } },
};

/* ---------- Sons e imagens da pessoa ---------- */
export const arquivos = pasta => pedir(pasta, undefined, 'GET');
export async function enviar(pasta, arquivo) {
  const cabe = pasta === 'videos' ? 100 : 25; if (arquivo.size > cabe * 1024 * 1024) throw Error(`${arquivo.name} passa de ${cabe} MB.`);
  const r = await fetch(`/api/arquivos/${pasta}/${encodeURIComponent(arquivo.name)}`, { method: 'PUT', body: arquivo }), v = await r.json().catch(() => null); if (!r.ok) throw Error(`${arquivo.name}: ${v?.erro || 'não consegui guardar.'}`); return v;
}
export const apagar = (pasta, nome) => pedir(`arquivos/${pasta}/${encodeURIComponent(nome)}`, undefined, 'DELETE');
export const abrirSite = site => pedir('abrir', { site }).catch(falhou);
export const catalogo = async () => (await fetch('/sons.json').then(r => r.json())).sons;
export const bytesDoSom = async id => { const r = await fetch('/sons/' + encodeURIComponent(id)); if (!r.ok) throw Error('som'); return r.arrayBuffer(); };
/* Os sons da pessoa: o arquivo é o id, e o nome que ela dá fica na biblioteca. */
export const meusSons = [];
/* a saída de áudio trocada (fone, Voicemod) pode deixar o contexto parado para sempre: se o relógio dele não anda, nasce outro */
const acordado = async () => { for (let i = 0; i < 2; i++) { const c = ctx ||= new AudioContext(); await Promise.race([c.resume().catch(() => {}), new Promise(f => setTimeout(f, 500))]); const t = c.currentTime; await new Promise(f => setTimeout(f, 60)); if (c.state === 'running' && c.currentTime > t) break; await new Promise(f => setTimeout(f, 250)); if (c.state === 'running' && c.currentTime > t) break; c.close().catch(() => {}); if (ctx === c) ctx = null; } return ctx ||= new AudioContext(); };
const metadados = id => new Promise(f => { const a = new Audio(), fim = () => { clearTimeout(t); f(a.duration); }, t = setTimeout(fim, 2500); a.preload = 'metadata'; a.onloadedmetadata = a.onerror = fim; a.src = '/sons/' + encodeURIComponent(id); });
const duracao = async id => { let d = await metadados(id); if (!Number.isFinite(d)) try { ctx ||= new AudioContext(); d = (await ctx.decodeAudioData(await bytesDoSom(id))).duration; } catch { d = 0; } return Math.round(d * 10) / 10; }; // há arquivos que não dizem a duração no começo
const meuSom = async id => ({ id, nome: config.biblioteca.nomes[id] || id.replace(/\.[^.]+$/, ''), grupo: 'Meus sons', segundos: await duracao(id) });
export async function carregarMeusSons() { const l = await Promise.all((await arquivos('sons')).map(meuSom)); meusSons.splice(0, meusSons.length, ...l); }
export async function enviarSom(arquivo) {
  ctx ||= new AudioContext(); try { await ctx.decodeAudioData(await arquivo.arrayBuffer()); } catch { throw Error(`${arquivo.name} não é um áudio que dê para tocar.`); }
  const x = await meuSom(await enviar('sons', arquivo)), i = meusSons.findIndex(s => s.id === x.id); if (i >= 0) meusSons.splice(i, 1); prontos.delete(x.id); meusSons.unshift(x); return x;
}
const apagados = new Map(); // guarda o arquivo enquanto a página está aberta, para o Desfazer
export async function mudarSom(s) {
  const nomes = { ...config.biblioteca.nomes, [s.id]: s.nome }; gravar('biblioteca', { ...config.biblioteca, nomes }); const volta = apagados.get(s.id); if (!volta) return;
  apagados.delete(s.id); try { await enviar('sons', new File([await volta], s.id)); } catch (e) { falhou(e); }
}
export function apagarSom(s) { const i = meusSons.indexOf(s); if (i >= 0) meusSons.splice(i, 1); prontos.delete(s.id); const b = bytesDoSom(s.id).then(async b => { await apagar('sons', s.id); return b; }); b.catch(falhou); apagados.set(s.id, b); }
let ctx, atual, vez = 0; const prontos = new Map();
/* sons do Voicemod usam o id "vm:" + o id de lá. O nome fica guardado, para a tela saber qual é com o Voicemod fechado. */
export const nomeVm = id => { const s = Voicemod.agora.sons?.find(x => 'vm:' + x.id === id), g = ler('vm-nomes', {}); if (s && g[id] !== s.nome) guardar('vm-nomes', { ...g, [id]: s.nome }); return s?.nome || g[id] || ''; };
export async function tocar(id, volume = 70, aoFim) {
  pararSom();
  if (String(id).startsWith('vm:')) { await Voicemod.fazer({ fazer: 'som', qual: id.slice(3) }); aoFim?.(); return 0; } const esta = ++vez; await acordado(); if (esta !== vez) return;
  if (!prontos.has(id)) { if (prontos.size > 12) prontos.delete(prontos.keys().next().value); prontos.set(id, await ctx.decodeAudioData(await bytesDoSom(id))); }
  if (esta !== vez) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = prontos.get(id); g.gain.value = volume / 100; s.connect(g).connect(ctx.destination); s.onended = () => { if (atual?.s === s) atual = null; aoFim?.(); }; s.start(); atual = { s }; return s.buffer.duration;
}
export function pararSom() { vez++; try { atual?.s.stop(); } catch {} atual = null; }

await primeira; if (Live.estado.jogo) jogoNasPrevias(); nasPrevias(); dinamicasNasPrevias(); roletasNasPrevias();
Demo.porMimos(structuredClone(config.mimos || {}));
if (!config.alertas.ativo) guardar('alertas', completar()); // a partir daqui o motor segue a página Alertas
/* os totais da conta e os marcos dela que já apareceram */
export const Marcos = { get live() { return Live.estado.numeros; }, get conta() { return Live.estado.conta || {}; }, repetir: () => acao('marcos_repetir', {}), testar: d => acao('marcos_testar', d), escutar: f => partes(['conta'], f) };
