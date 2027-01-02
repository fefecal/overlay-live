import * as Som from './som-cena.js';
import { h, num, curto, relogio, carregar, montar, opcoesDe, padroes, recortada, nomePresente } from './peca.js';
import { FAMILIAS, APARENCIA, vestirPaleta } from './familias.js';
import { estaAparte, qualAparte, nomeEstilo, vestirAparte, vestirTema, doTema } from './aparte.js';
import { calcular } from './metas.js';
import { MENU, enderecoDe, lerEndereco, esconderDeAntes } from './assuntos.js';
import { criarMoldura } from './moldura.js';
import { ligarKit, mudou } from './kit.js';
import { abrirConfigurar, campo, donoDe, fecharConfigurar } from './configurar.js';
import * as MT from './minha-tela.js';
import * as AL from './alertas-nova.js';
import * as MTS from './metas-nova.js';
import { comMenu, maisDe, botoesDe } from './menu.js';
import { adiantar } from './tempo.js';
import { criarRetratos } from './retrato.js';
import { lugarDe } from './cena.js';
import { buscar } from './emocao.js';
import { criarConfiguracoes } from './configuracoes.js';
import { CENAS } from './overlays/momento.js';
import { TIPOS, INICIAIS, Exemplo, Live, NoObs, ler, guardar, link, catalogo, tocar, pararSom, aoMudar, aoFalhar } from './fonte.js';
import { versao, testesNoObs } from './ligacao.js';
import { folga } from './folga.js';
import ICONES from './icones.js';
import { criarPaginas } from './paginas.js';
import { FALAS } from './overlays/fala.js';
import { Voz, bytesDoSom, Acoes, Arquivos, Metas, Contadores, Dinamicas } from './fonte.js';
import { criarCenasTela } from './cenas-tela.js';
import { criarConexoesTela, pedidosDeConexao } from './integracoes.js';
import { criarVoicemodTela } from './voicemod.js';
import { criarResumo } from './resumo.js';
import { criarConexao } from './conexao.js';

const $ = (q, r = document) => r.querySelector(q);
const ic = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic i-' + n); s.innerHTML = ICONES[n] || ''; return s; }; // só os nossos desenhos
const botao = (texto, icone, onclick, cls = '') => h('button.bt' + cls, { type: 'button', onclick }, icone && ic(icone), texto && h('span', null, texto));
const soIcone = (nome, icone, onclick, cls = '') => h('button.so' + cls, { type: 'button', title: nome, 'aria-label': nome, onclick }, ic(icone));
const avisar = (t, desfazer, rotulo = 'Desfazer') => { const a = h('div.aviso', null, t, desfazer && h('button', { type: 'button', onclick: () => { desfazer(); a.remove(); } }, rotulo)); (document.querySelector('dialog[open]:last-of-type .jan-avisos') || $('#avisos')).replaceChildren(a); setTimeout(() => a.remove(), desfazer || t.length > 60 ? 7000 : 3200); };
async function copiar(t, [w, a] = [1080, 1920]) { const m = `No OBS: Fontes, Navegador, cole o link e ponha ${w} de largura e ${a} de altura.`; try { await navigator.clipboard.writeText(t); avisar('Link copiado. ' + m); } catch { avisar(`Copie o link: ${t}. ${m}`); } }
const CX = criarConexao({ ic, botao });
/* o link de um overlay só, com o tamanho para pôr no OBS */
const medida = o => tamanhoDe(o).map(x => Math.round(x + 2 * folga(o.tipo))), tamanhoTxt = o => medida(o).join(' × '), copiarDe = o => copiar(link(o.id), medida(o));
const linkDe = o => h('div.link-obs', null, h('div.linha', null, h('b', null, 'Link deste overlay'), h('small', { title: 'Largura e altura para pôr na fonte Navegador do OBS' }, tamanhoTxt(o))), h('code', null, link(o.id)), botao('Copiar link para o OBS', 'link', () => copiarDe(o), '.forte'));

/* ---------- Dados ---------- */
let meus = ler('meus', null) || structuredClone(INICIAIS); const MOD = {};
let refaz; aoMudar(v => { const antes = new Map(meus.map(o => [o.id, o])); meus = v.filter(o => MOD[o.tipo]).map(o => antes.has(o.id) ? Object.assign(antes.get(o.id), o) : o); contagem(); mudou(); }); aoFalhar(t => avisar(t));
const salvar = () => { guardar('meus', meus); contagem(); clearTimeout(refaz); if (vivo) refaz = setTimeout(() => vivo?.refazer(), 400); };
const ajustes = ler('ajustes', { tema: 'claro', cor: 'azul', fundo: 'jogo', deitada: false, volume: 60, voz_teste: true, favoritos: [], volumes: {}, previas: 'fotos', ultra: false, abre: 'inicio', grupos: {}, escondidos: [] }), guardarAjustes = () => guardar('ajustes', ajustes); for (const [c, v] of [['previas', 'fotos'], ['abre', 'inicio'], ['grupos', {}], ['escondidos', []], ['clima', 'nevoa']]) ajustes[c] ??= v; if (!ajustes.menu5) { ajustes.menu5 = 1; ajustes.escondidos = esconderDeAntes(ajustes.escondidos); guardar('ajustes', ajustes); } /* o menu novo junta páginas: some só o que já estava todo escondido */ if (!ajustes.leve53) { ajustes.leve53 = 1; if (ajustes.previas === 'sempre') ajustes.previas = 'mouse'; guardar('ajustes', ajustes); } /* na 4.53 o app ficou mais leve: quem tinha tudo animando volta para o mouse, uma vez */ if (!ajustes.fotos) { ajustes.fotos = 1; if (ajustes.previas === 'mouse') ajustes.previas = 'fotos'; guardar('ajustes', ajustes); } /* e as listas passam a ser fotos, também uma vez */ // quem já usava o app não tem as chaves novas
const encaixa = t => !['momento', 'alerta', 'moldura', 'efeito'].includes(t); // estes ficam no meio, no tamanho cheio
const novoId = tipo => { let i = 1; while (meus.some(o => o.id === `${tipo}-${i}`)) i++; return `${tipo}-${i}`; };
function adicionar(o, naTela = true) { // a galeria sempre cria um novo; nada do que já existe muda
  const id = novoId(o.tipo), n = +id.split('-').pop(), [w, a] = tamanhoDe(o), v = [Math.round((1080 - w) / 2), Math.round(Math.min(1500, 300 + 150 * (meus.length % 6)))];
  const novo = { id, tipo: o.tipo, nome: MOD[o.tipo].nome + (n > 1 ? ' ' + n : ''), estilo: o.estilo, na_tela: naTela, v, h: [Math.round((1920 - w) / 2), Math.round((1080 - a) / 2)], tam: Math.min(1, 1000 / w), opcoes: structuredClone(o.opcoes || {}) };
  /* conjunto: uma tela inteira em 1920x1080. O aviso dele fica desligado quando já existe um palco de alertas */
  if (w === 1920 && a === 1080) { const dois = meus.some(x => x.na_tela && x.tipo === 'momento'); Object.assign(novo, { h: [0, 0], v: [0, 656], tam: 1 }); novo.v = [-420, 420]; if (dois && MOD[o.tipo].opcoes.some(x => x.id === 'ver_aviso') && !('ver_aviso' in novo.opcoes)) { novo.opcoes.ver_aviso = false; setTimeout(() => avisar(`${novo.nome} entrou sem o aviso dele, porque o Palco de alertas já está na tela. Dá para ligar em Personalizar.`), 60); } if (naTela) { ajustes.deitada = true; guardarAjustes(); } meus.push(novo); salvar(); return novo; }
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
const tamanhoDe = o => { const m = MOD[o.tipo], op = { ...padroes(m, o.estilo), ...o.opcoes }; return recortada(op, typeof m.tamanho === 'function' ? m.tamanho({ o: op, estado: Exemplo.estado, estilo: o.estilo }) : m.tamanho); };

/* troca o tema de tudo o que a pessoa já tem, com volta */
function vestirTudo(k, paleta = 0, depois = () => {}) {
  const antes = structuredClone(meus); let n = 0, fora = 0; meus.forEach(x => { if (x.solto || !MOD[x.tipo].estilos[k]) return; if (estaAparte(MOD[x.tipo], x)) return void fora++; n++; const mais = doTema(MOD[x.tipo], x); x.estilo = k; for (const c of APARENCIA) delete x.opcoes[c]; Object.assign(x.opcoes, mais, vestirPaleta(k, paleta)); });
  salvar(); depois(); avisar((n === 1 ? `1 overlay em ${FAMILIAS[k].nome}.` : `${n} overlays em ${FAMILIAS[k].nome}.`) + (fora ? ` ${fora === 1 ? 'O de letras de metal ficou como estava.' : 'Os de letras de metal ficaram como estavam.'}` : ''), () => { meus = antes; salvar(); depois(); });
}
/* leva a meta de teste até perto do fim ou até bater */
const contaPix = o => { const g = Metas.ler().find(x => x.id === o.opcoes.meta); return (g ? g.conta : o.opcoes.conta) === 'pix'; };
const testarMeta = (o, quanto) => { const op = { ...padroes(MOD[o.tipo], o.estilo), ...o.opcoes }, g = op.meta && Metas.ler().find(x => x.id === op.meta); if (g) return Exemplo.provarMeta(g, quanto === 'mais' ? Math.min(1, (Exemplo.estado.metas.find(x => x.id === g.id)?.valor || 0) / (Exemplo.estado.metas.find(x => x.id === g.id)?.alvo_agora || g.alvo) + .1) : quanto); if (quanto === 'mais') return Exemplo.encher(op.conta, (Exemplo.estado.numeros[op.conta] || 0) + Math.max(1, Math.round(op.alvo * .1))); const n = Exemplo.estado.numeros, m = calcular(n[op.conta], op.alvo, op.passo, op.modo || undefined), ir = q => Exemplo.encher(op.conta, m.de + (m.alvo - m.de) * q); if (quanto >= 1 && !m.bateu) return Exemplo.encher(op.conta, m.alvo); if (!m.bateu && m.trecho < quanto) return ir(quanto); Exemplo.encher(op.conta, m.bateu ? m.alvo * .35 : m.de); setTimeout(() => m.bateu ? Exemplo.encher(op.conta, m.alvo * quanto) : ir(quanto), 700); };

/* todo botão de teste para o som do teste anterior antes de recomeçar */
document.addEventListener('click', e => { if (e.target.closest?.('.testes button, .combos button')) Som.calar(); }, true);
/* ---------- Prévia: o mesmo código que roda no OBS ---------- */
let vivas = new Set(); const viu = l => l.forEach(e => { const v = e.target._previa; if (v) { v.visivel = e.isIntersecting; e.isIntersecting ? v.acordar() : v.dormir(); } }), vigia = new IntersectionObserver(viu, { rootMargin: '80px' }), vigiaLonge = new IntersectionObserver(viu, { rootMargin: '900px 0px', scrollMargin: '900px 0px' }); /* o de longe deixa pronto o que ainda vai aparecer ao rolar */
const comSom = Object.create(Exemplo.estado, { toca: { get: () => ajustes.volume }, fonteDoSom: { value: Object.assign(id => bytesDoSom(id), { vm: id => tocar(id).catch(e => avisar(e?.message || 'O Voicemod não tocou esse som.')) }) } }); // só o palco de prova e o simulador tocam
/* com n, a mesma amostra sai igual em toda prévia: o cartão de tema e a prévia grande mostram a mesma pessoa, presente e animação */
const comSomDoSimulador = Object.create(comSom, { toca: { get: () => Live.toca ? ajustes.volume : 0 } });
const comSomNoPalco = o => Object.create(comSom, { toca: { get: () => o.id === 'jg' && meus.some(x => x.tipo === o.tipo && NoObs.noAr(x.id)) || NoObs.somLa(o.id === 'prova' ? meus.filter(x => ['alerta', 'momento'].includes(x.tipo)).map(x => x.id) : [o.id], o.id === 'prova') ? 0 : ajustes.volume } }); // o teste toca aqui, junto da prévia, e a cópia no OBS vai muda; com a live no ar é o contrário, porque quem assiste vê o OBS
const semJogo = Object.create(Exemplo.estado, { jogo: { value: null } }); // os cartões da página Jogos ficam sempre na amostra
const amostra = (tipo, x = {}) => amostraDe(null, tipo, x), amostraDe = (n, tipo, x = {}) => { const r = k => n == null ? Math.random() * k | 0 : n % k, p = Exemplo.PESSOAS[r(10)], g = Exemplo.PRESENTES[[0, 2, 3, 4, 5][r(5)]], q = 1 + r(5); return { id: 'a' + Math.random(), tipo, ...p, ...(tipo === 'presente' && { presente: g.nome, imagem: g.imagem, quantidade: q, moedas: q * g.moedas }), ...x, get estilo() { return ORDEM[(n ?? vez) % ORDEM.length]; }, texto: '' }; };
let vez = 0; /* só as leves: as cenas 3D e as cheias tocam no painel quando a pessoa pede um teste delas */ const ORDEM = ['cometa', 'bau', 'portal', 'palco', 'tempestade', 'coroa', 'carta', 'dobra'];
/* Fora do "sempre", a prévia nasce parada no meio da animação (tempo.js) e só anda com o mouse em cima, ou por alguns segundos depois de um teste. */
const quieto = () => ajustes.ultra || ajustes.previas !== 'sempre', comFotos = () => ajustes.ultra || ['fotos', 'paradas'].includes(ajustes.previas), anda = () => ajustes.ultra || ajustes.previas === 'fotos' /* a foto tem o botão de ver animado */, marcarAnda = () => document.documentElement.toggleAttribute('data-anda', anda()), FOTO = { alerta: 2700, momento: 2700, pote: 3000, presentes: 2600, fala: 2200, canhao: 950, clube: 4200 }, raizDe = p => p?.el.shadowRoot ? [p.el.shadowRoot] : [];
/* uma de cada vez, com folga entre elas, para a galeria não engasgar quando várias aparecem juntas */
const comImagens = () => Promise.all([new URL('pix.svg', location.href).pathname, ...Exemplo.PRESENTES.map(p => p.imagem), ...(Exemplo.PESSOAS || []).map(p => p.foto)].map(buscar)); // sem elas a cena só começaria depois da foto
/* rolando a página, montar prévia trava a rolagem: espera ela parar, até um limite */
let rolou = -1e4; addEventListener('scroll', () => { rolou = performance.now(); }, { capture: true, passive: true }); const rolando = () => performance.now() - rolou < 170, assentar = async () => { for (let i = 0; i < 14 && rolando(); i++) await new Promise(f => setTimeout(f, 90)); };
const espera = []; let posando = false; async function posarFila() { if (posando) return; posando = true; await comImagens(); while (espera.length) { await assentar(); const v = espera.splice(Math.max(0, espera.findIndex(x => x.visivel)), 1)[0]; if (!v) break; try { await v.posar(); } catch (e) { console.error(e); } await new Promise(f => setTimeout(f, 12)); } posando = false; }
/* os presentes que já passaram, para a prévia não aparecer vazia */
const encher = (peca, o) => { if (o.tipo === 'sequencia') { const a = amostraDe(1, 'presente'); for (let i = 3; i < 9; i++) peca.receber({ t: 'evento', v: { ...a, quantidade: i } }); } if (['presentes', 'pote'].includes(o.tipo)) for (let i = 0; i < 6; i++) { const a = amostraDe(i, 'presente'); if (o.tipo === 'pote') a.quantidade = 1; peca.receber({ t: 'evento', v: a }); } if (o.tipo === 'efeito') peca.receber({ t: 'evento', v: amostraDe(3, { coracoes: 'curtidas', confete: 'seguir' }[o.estilo] || 'presente') }); };
const alertaDe = (o, n) => { const a = o.amostra?.() || amostraDe(n, 'presente'); return { ...a, estilo: a.estilo, texto: o.amostra ? a.texto : `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 }; };
let andando; /* nas listas de fotos, só uma prévia anda por vez */
function previa(o, { folga = .9, max = 1.2, semLaco = false, live = true, som = false, palco: grande = som, foto = false, viva = false, lista = false, semBotao = false } = {}) { /* lista: uma entre muitas; é uma foto, e o overlay de verdade só é montado quando a pessoa pede para ver animado. semBotao: quem chama tem o botão */ /* viva: a prévia grande do overlay aberto, que anda sempre, sem mouse */ /* foto: miniatura que nunca anima, nem com o mouse */
  const caixa = h('div.previa'), suporte = h('div.suporte'), m = MOD[o.tipo]; caixa.append(suporte); let peca, tempo, sono, cairam = 0, rodada = 0, firme = 0, dentro = false, ate = 0, tFim, tMuda; const calmo = () => quieto() && (!viva || ajustes.ultra), soNoTeste = b => viva ? Object.create(b, { toca: { get: () => Date.now() < ate ? b.toca : 0 } }) : b; let dormindo = false; /* andando sozinha ela fica muda; o som é do teste */ // dentro: o mouse está em cima; ate: anda até esta hora por causa de um teste
  const emFoto = () => lista && comFotos() && o.tipo !== 'video' /* vídeo não sai em foto */, escala = ([w, a]) => { const f = w === 1920 && a === 1080 ? 1 : folga; return Math.min(max, caixa.clientWidth * f / w, caixa.clientHeight * f / a); };
  const encaixar = () => { if (!peca) return; const [w, a] = peca.tamanho(); if (!caixa.clientWidth) return; suporte.style.transform = `translate(-50%,-50%) scale(${escala([w, a])})`; suporte.style.width = w + 'px'; suporte.style.height = a + 'px'; };
  const jogando = () => o.id === 'jg' && ['entrada', 'vale'].includes(Exemplo.estado.jogo?.fase), parada = () => (foto || calmo()) && !dentro && Date.now() >= ate && !jogando(), desmontar = () => { clearTimeout(tempo); peca?.tirar(); peca = undefined; cairam = 0; rodada = 0; caixa.classList.remove('andando'); };
  const deCara = () => o.tipo === 'pote' ? { ...o, opcoes: { ...o.opcoes, lembra: false } } : o, montarPeca = mudo => { desmontar(); erguer(som && !mudo); }, erguer = som => { peca = montar(deCara(), m, som ? soNoTeste(comSomNoPalco(o)) : o.id.startsWith('j-') ? semJogo : Exemplo.estado, Exemplo.conversa); suporte.append(peca.el); encaixar(); };
  const laco = () => { clearTimeout(tempo); if (!v.visivel || document.hidden || !caixa.isConnected || !peca) return; if (peca.ocupada()) return void (tempo = setTimeout(laco, 300)); /* a cena que está tocando vai até o fim */ if (viva && !ajustes.ultra && Date.now() < ate) return void (tempo = setTimeout(laco, ate - Date.now() + 60)); /* o teste termina primeiro */ if (o.tipo === 'fala') { peca.testar(rodada++ % 3); if (!semLaco) tempo = setTimeout(laco, 12500); return; } if (o.tipo === 'clube') { { const k = rodada++; peca.testar(k % 4 === 3 ? 1 : 0, { vez: k }); } if (!semLaco) tempo = setTimeout(laco, 7600); return; } if (m.laco) { peca.testar(rodada++ % 3 === 2 && o.tipo !== 'chuva' ? 1 : 0); if (!semLaco) tempo = setTimeout(laco, m.laco); return; } peca.receber({ t: 'alerta', v: alertaDe(o, rodada++) }); if (!semLaco) tempo = setTimeout(laco, 5800); };
  /* o que a peça mostra ao aparecer; o pote leva só alguns presentes, e enche quando eles chegam de verdade ou num teste */
  const estreia = foto => { if (foto ? lacaria(o) : lacam(o)) laco(); encher(peca, o); };
  const provaSozinha = () => m.laco || o.tipo === 'fala' || (o.tipo === 'clube' && o.opcoes?.formato !== 'membros'), aoVivo = () => { montarPeca(); estreia(); v.posada = false; }, pedir = () => { if (!espera.includes(v)) espera.push(v); posarFila(); };
  const acabou = () => { clearTimeout(tFim); tFim = setTimeout(() => { if (parada() && peca?.ocupada()) { ate = Date.now() + 400; return acabou(); } if (parada() && peca) { clearTimeout(tempo); peca.parar(true); pedir(); /* depois do teste, volta ao quadro que mostra o overlay */ } }, Math.max(0, ate - Date.now()) + 30); };
  const v = {
    el: caixa, visivel: false, posada: false, get peca() { if (!v.muda && calmo() && caixa.isConnected && (grande || v.posada)) { if (!peca) { ate = Date.now() + 12000; montarPeca(); } v.solta(); } return peca; }, laco() { if (parada()) return pedir(); laco(); },
    /* um teste: a peça anda por um tempo, mesmo com as prévias paradas */
    /* num teste de combo, nem a rodada de exemplo nem a live de exemplo passam por cima */
    segura(ms) { firme = Date.now() + ms; clearTimeout(tempo); if (lacam(o) || m.laco) tempo = setTimeout(laco, ms); },
    solta(ms = 12000) { if (viva) Exemplo.segurar?.(ms); if (viva && !ajustes.ultra) { ate = Math.max(ate, Date.now() + ms); clearTimeout(tempo); if (lacam(o)) tempo = setTimeout(laco, ate - Date.now() + 60); return; } if (!quieto()) return; ate = Math.max(ate, Date.now() + ms); /* um toque na peça no meio de um teste longo não encurta o teste */ if (peca && (v.posada || peca.el.hasAttribute('data-parada'))) { if (v.posada) { montarPeca(); v.posada = false; } else peca.parar(false); } acabou(); },
    /* a foto é tirada um pouco maior do que aparece, para não borrar; enquanto ela não chega, um cartão diz o que é */
    fotografar() { const d = deCara(), x = { ...d, lista: FOTO[d.tipo] || 1700, tam: 2.6 * escala(tamanhoDe(d)) }; if (peca?.retrato) peca.atualizar(x); else { desmontar(); peca = retratar(x); suporte.append(peca.el); } encaixar(); v.posada = true; },
    /* um toque: a foto dá lugar ao overlay de verdade por alguns segundos, e a que estava andando volta a ser foto */
    animar(junto) { if (!junto && andando !== v) andando?.sossegar?.(); andando = v; if (!emFoto()) return v.solta(); ate = Date.now() + 12000; clearTimeout(tempo); aoVivo(); caixa.classList.add('andando'); acabou(); },
    sossegar() { ate = 0; clearTimeout(tempo); clearTimeout(tFim); if (peca && !peca.retrato) { peca.parar(true); pedir(); } },
    async posar() { if (!v.visivel && ajustes.ultra || !caixa.isConnected || !parada()) return; if (emFoto()) return v.fotografar(); if (m.aquecer) { await m.aquecer({ o: { ...padroes(m, o.estilo), ...o.opcoes }, estado: Exemplo.estado }); if (!caixa.isConnected || !parada() || emFoto()) return; } v.muda = true; try { await adiantar(() => raizDe(peca), FOTO[o.tipo] || 1700, () => { montarPeca(true); estreia(true); }); } finally { v.muda = false; } clearTimeout(tempo); if (peca && parada()) { peca.parar(true); encaixar(); if (!grande) peca.foto(); v.posada = true; } else if (peca) aoVivo(); },
    dormir() { clearTimeout(sono); if (som && (!viva || ajustes.ultra)) return; sono = setTimeout(() => { if (v.visivel && !document.hidden) return; /* fora da vista só para; fica pronta até trocar de página, ou até a janela passar um bom tempo minimizada */ if (!ajustes.ultra) { if (peca && !v.posada && !dormindo) { clearTimeout(tempo); peca.parar(true); dormindo = true; } if (!document.hidden) return; sono = setTimeout(() => { if (!document.hidden) return; desmontar(); v.posada = dormindo = false; }, 60000); return; } desmontar(); v.posada = false; }, 1500); },
    vestirModo() { ate = 0; if (!peca) return; if (parada()) pedir(); else aoVivo(); },
    acordar() { clearTimeout(sono); if (document.hidden) return; if (dormindo) { dormindo = false; if (!parada()) peca?.parar(false); } alvo ||= ouvirMouse(); if (peca) { if (!parada() && lacam(o)) laco(); return; } if (parada()) return pedir(); aoVivo(); if (som && !(viva && !ajustes.ultra) && provaSozinha()) setTimeout(() => peca?.testar(0), 500); },
    mudar(novo) { o = novo; if (!peca) return; if (peca.retrato) return v.fotografar(); peca.atualizar(deCara()); encaixar(); clearTimeout(tMuda); if (parada()) tMuda = setTimeout(pedir, 220); },
    receber(x) { if (!peca || !v.visivel || !live || parada() || Date.now() < firme || (x.t === 'alerta') || (m.laco && !som && x.t === 'evento')) return; if (o.tipo === 'pote' && !grande && x.t === 'evento' && x.v.tipo === 'presente' && (cairam += x.v.quantidade || 1) > 24) return void aoVivo(); if (v.posada && !parada()) return void aoVivo(); peca.receber(x); if (x.t === 'parte') encaixar(); },
    largar() { if (andando === v) andando = null; clearTimeout(tFim); clearTimeout(tMuda); clearTimeout(sono); vigia.unobserve(caixa); vigiaLonge.unobserve(caixa); tam.disconnect(); desmontar(); vivas.delete(v); },
  };
  let alvo; const ouvirMouse = () => { const e = grande ? caixa : caixa.closest('.card,.item,button,a,.ad-p') || caixa; let tEntra; const entra = () => { if (!e.matches(':hover')) return; if (rolando()) return void (tEntra = setTimeout(entra, 170)); if (foto || emFoto() || !ajustes.ultra && ajustes.previas !== 'mouse' || dentro) return; const andando = peca && !parada(); dentro = true; if (!andando) aoVivo(); /* também quando o mouse chega antes de a prévia ser montada, senão ela ficava vazia */ }; e.addEventListener('pointerenter', () => { clearTimeout(tEntra); tEntra = setTimeout(entra, 140); /* só passar por cima não liga a animação */ }); e.addEventListener('pointerleave', () => { clearTimeout(tEntra); if (!dentro) return; dentro = false; if (parada() && peca) grande ? peca.parar(true) : pedir(); }); if (grande) (caixa.closest('.editor,.al-lado,.cartao') || caixa.parentElement)?.addEventListener('click', x => { const b = x.target.closest?.('button'); if (b && !b.closest('.tiras,.fundos,.troca') && (!b.closest('.editor') || b.closest('.testes'))) v.solta(); }, true); return e; };
  const lacam = o => (!som || viva && !ajustes.ultra) && lacaria(o), lacaria = o => (['alerta', 'momento', 'fala'].includes(o.tipo) || (o.tipo === 'clube' && o.opcoes?.formato !== 'membros') || (!!m.laco && !o.opcoes?.amostra));
  /* dentro de um cartão que já é botão não cabe outro botão: ali é só uma área de toque, e quem usa o teclado vê a prévia andar ao escolher o cartão */
  const botaoAnda = () => { const dentro = caixa.parentElement?.closest('button,a'), b = h((dentro ? 'span' : 'button') + '.ver-anda', { title: 'Ver animado', onclick(e) { e.preventDefault(); e.stopPropagation(); v.animar(); } }, ic('tocar')); if (dentro) { b.setAttribute('aria-hidden', 'true'); dentro.addEventListener('click', e => { if (!e.detail && anda() && dentro.isConnected) v.animar(); }); } else { b.type = 'button'; b.setAttribute('aria-label', 'Ver animado'); } caixa.append(b); };
  if (lista && !semBotao) { const acordar = v.acordar; v.acordar = () => { caixa.querySelector(':scope>.ver-anda') || botaoAnda(); acordar(); }; }
  const tam = new ResizeObserver(encaixar); tam.observe(caixa); caixa._previa = v; (quieto() && !ajustes.ultra && !grande ? vigiaLonge : vigia).observe(caixa); vivas.add(v); return v;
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

/* ---------- Moldura do app: o menu, o alto e as abas ficam em moldura.js ---------- */
const contagem = () => {};
/* a live começou: mostra o Ao vivo, uma vez por live */
let noAr = false; Live.ouvir(() => { const e = Live.estado.conexao?.estado; if (e === 'ao_vivo') { if (!noAr && ajustes.irAoVivo !== false && !/^#\/aovivo(\/durante)?$/.test(location.hash) && !document.querySelector('dialog[open]')) location.hash = '#/aovivo/durante'; noAr = true; } else if (e === 'desligado' || e === 'fora_do_ar') noAr = false; });
function vestir() { const d = document.documentElement.dataset; d.tema = ajustes.tema; d.cor = ajustes.cor; d.clima = ajustes.clima; guardarAjustes(); }
const ML = criarMoldura({ ic, botao, avisar, ajustes, guardarAjustes, versao, conexao: CX, testar: () => abrirSimulador(), copiarTudo: () => copiar(link(), ajustes.deitada ? [1920, 1080] : [1080, 1920]), tipos: () => TIPOS.filter(t => MOD[t]).map(t => [t, MOD[t].nome]) });
const cabeca = (t, s, ...lado) => h('div.cabeca', null, h('div', null, h('h1', null, t), s && h('p', null, s)), lado.length ? h('div.acoes', null, lado.flat()) : '');

/* ---------- Início ---------- */
const FEZ = { pix: e => (e.presente === 'Assinatura' ? 'virou assinante' : 'mandou ' + (e.presente || 'Pix')) + (e.valor ? ` de ${e.valor}` : ''), presente: e => `mandou ${e.quantidade > 1 ? num(e.quantidade) + '× ' : ''}${nomePresente(e.presente)}`, seguir: () => 'seguiu você', compartilhar: () => 'compartilhou', curtidas: e => `curtiu ${num(e.quantidade)} vezes`, meta: e => e.meta.quando === 'premio' ? `liberou: ${e.texto}` : `completou ${e.meta.nome}`, clube: e => e.entrou ? 'entrou para o clube' : `subiu para o nível ${e.clube} do clube`, doador: e => `subiu para o nível ${e.doador} de doador`, roleta: e => `tirou ${e.texto}`, batalha: () => 'venceu a batalha', enquete: e => `Enquete: venceu ${e.texto}`, leilao: e => `levou: ${e.texto}`, maratona: () => 'A maratona chegou a zero', salvar: e => ['Reset: o tempo acabou', 'salvou do reset', 'mandou o reset', 'ajudou a salvar'][e.resultado?.indice] || 'Reset ou Salvar', nivel: e => `subiu para o nível ${e.nivel}`, comentario: e => e.texto, assinar: () => 'assinou o canal', aviso: e => e.texto, jogo: e => e.resultado?.indice < 0 ? 'O chefe venceu' : 'venceu ' + ({ chefe: 'o chefão', corrida: 'a corrida', arena: 'a arena', palavra: 'a palavra secreta', quiz: 'o quiz' }[e.resultado?.id] || 'o jogo') };
const linhaDe = e => h('li.a-' + e.tipo, { 'data-id': e.id }, e.foto ? h('img', { src: e.foto, alt: '' }) : h('i.semfoto', null, [...e.nome || '?'][0].toUpperCase()), h('b', null, e.nome), h('span', null, FEZ[e.tipo]?.(e) || ''), e.moedas ? h('em', null, num(e.moedas)) : '');
const refazerAtividade = () => { const l = $('#atividade'); if (!l) return; l.replaceChildren(); Live.historico.forEach(atividade); if (!l.children.length) l.append(h('li.vazia', null, 'Quando a live começar, os presentes, seguidores e comentários aparecem aqui.')); };
function atividade(e) { const l = $('#atividade'); if (!l) return; l.querySelector('.vazia')?.remove(); if (!FEZ[e.tipo]) return; const antes = l.querySelector(`[data-id="${e.id}"]`), n = linhaDe(e); antes ? antes.replaceWith(n) : l.prepend(n); while (l.children.length > 14) l.lastChild.remove(); }
function numerosVivos() { document.querySelectorAll('[data-num]').forEach(e => { e.textContent = num(Live.estado.numeros[e.dataset.num]); }); }
function inicio() {
  const mini = palco({ mini: true }), sem = h('p.nada', null, 'Nada ligado ainda. Escolha algo na galeria.');
  const passos = [['1', 'Escolha na galeria', 'Pegue os overlays e deixe do seu jeito.', '#/galeria'], ['2', 'Arrume a sua tela', 'Arraste cada um para o lugar certo.', '#/tela'], ['3', 'Cole o link no OBS', 'Um link para cada overlay, ou um só com todos juntos.', '#/meus']];
  return [cabeca('Início', 'O que está na sua live agora.', CX.estados()), CX.bloco(),
    h('section.numeros', null, [['assistindo', 'Assistindo'], ['moedas', 'Moedas'], ['curtidas', 'Curtidas'], ['seguidores', 'Novos seguidores']].map(([k, n]) => h('div', null, h('span', null, n), h('b', { 'data-num': k }, num(Live.estado.numeros[k]))))),
    h('div.inicio', null, h('section.cartao.ativ', null, h('h2', null, 'Atividade'), h('ul', { id: 'atividade' })), h('section.cartao.na-tela', null, h('div.linha', null, h('h2', { style: 'white-space:nowrap' }, 'Na tela'), meus.some(o => o.na_tela) ? botao('Ver animado', 'tocar', () => mini.tocar(), '.pequeno') : '', h('a', { href: '#/tela' }, 'Arrumar')), meus.some(o => o.na_tela) ? mini.el : sem),
      h('section.passos', null, passos.map(([n, t, s, u]) => h('a', { href: u }, h('b', null, t), h('span', null, s)))))];
}

const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function fundos(ao) { const g = h('div.troca', { role: 'group', 'aria-label': 'Fundo das prévias' }, [['jogo', 'Jogo'], ['camera', 'Câmera'], ['vazio', 'Vazio']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': ajustes.fundo === k, onclick() { ajustes.fundo = k; guardarAjustes(); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); document.querySelectorAll('.cena').forEach(c => { c.classList.remove('c-jogo', 'c-camera', 'c-vazio'); c.classList.add('c-' + k); }); } }, n))); return g; }

/* o que dá para fazer com um overlay, igual em Meus overlays, Minha tela e no editor. onde: funções da tela que chama */
function apagarOverlay(o, depois) { const i = meus.indexOf(o); if (i < 0) return; meus.splice(i, 1); salvar(); depois?.(); avisar(`${o.nome} foi apagado.`, () => { meus.splice(i, 0, o); salvar(); if (depois) depois(true); }); }
const acoesDe = (o, depois, extra = [], sem = '') => [sem !== 'editar' && ['Personalizar', 'editar', () => { location.hash = '#/editar/' + o.id; }], ['Copiar link para o OBS', 'link', () => copiarDe(o)], ['Duplicar', 'duplicar', () => { const n = adicionar(o, o.na_tela); n.nome = nomeLivre(o.nome); salvar(); depois(n); }], sem !== 'olho' && [o.na_tela ? 'Esconder da tela' : 'Mostrar na tela', o.na_tela ? 'semolho' : 'olho', () => { o.na_tela = !o.na_tela; salvar(); depois(); }], ...extra, null, ['Apagar', 'lixo', () => apagarOverlay(o, () => depois()), { perigo: true }]];
const nomeLivre = n => { const b = n.replace(/ \d+$/, ''); let i = 2; while (meus.some(o => o.nome === `${b} ${i}`)) i++; return `${b} ${i}`; };

/* ---------- Minha tela ---------- */
/* o desenho de cada família, quando ainda não há imagem */
const ICONE = { Alertas: 'alerta', Chat: 'comentario', Comunidade: 'pontos', Contadores: 'historico', 'Decoração': 'imagem', Destaques: 'trofeu', 'Dinâmicas': 'roleta', Efeitos: 'estrela', Jogos: 'jogos', Metas: 'metas', Presentes: 'presentes', Rankings: 'trofeu', Tempo: 'relogio' };
const retratar = criarRetratos({ MOD, tamanhoDe, desenho: o => ic(ICONE[MOD[o.tipo].grupo] || 'imagem'), estado: Exemplo.estado, conversa: Exemplo.conversa, imagens: () => comImagens(), amostra(peca, o) { if (o.lista) { encher(peca, o); if (['alerta', 'momento'].includes(o.tipo)) peca.receber({ t: 'alerta', v: alertaDe(o, 0) }); else if (o.tipo === 'fala' || MOD[o.tipo].laco && !o.opcoes?.amostra) peca.testar(0); else if (o.tipo === 'clube' && o.opcoes?.formato !== 'membros') peca.testar(0, { vez: 0 }); return; } if (['alerta', 'momento'].includes(o.tipo)) peca.receber({ t: 'alerta', v: alertaDeMentira() }); if (o.tipo === 'fala') peca.testar(0); } });
function palco({ mini, som } = {}) { // só para olhar (Início e simulador): o que o link único mostra, em 1080x1920 ou 1920x1080
  const tela = h('div.tela' + (mini ? '.pequena' : '')), dentro = h('div.dentro'), pecas = new Map(), box = h('div.moldura-tela.cena.c-' + ajustes.fundo, null, tela); tela.append(dentro); let k = 1;
  const eixo = () => ajustes.deitada ? 'h' : 'v', W = () => ajustes.deitada ? 1920 : 1080, A = () => ajustes.deitada ? 1080 : 1920;
  const pos = o => { const p = pecas.get(o.id); if (!p) return; const [w, a] = p.peca.tamanho(); Object.assign(p.el.style, { left: 0, top: 0, width: w + 'px', height: a + 'px', transform: lugarDe(o, [w, a], eixo()), opacity: (o.opaco ?? 100) / 100 }); };
  const medir = () => { k = tela.clientWidth / W(); dentro.style.transform = `scale(${k})`; dentro.style.width = W() + 'px'; dentro.style.height = A() + 'px'; meus.forEach(pos); };
  const erguer = () => { box.style.aspectRatio = `${W()}/${A()}`; box.classList.toggle('deitada', ajustes.deitada); pecas.forEach(p => p.peca.tirar()); pecas.clear(); dentro.replaceChildren(); for (const o of meus) if (o.na_tela) { const peca = !som && parada() ? retratar(o) : montar(o, MOD[o.tipo], som ? comSomDoSimulador : Exemplo.estado, Exemplo.conversa), el = h('div.posta', { 'data-id': o.id }, peca.el); pecas.set(o.id, { peca, el }); dentro.append(el); } medir(); alertas(); };
  /* a tela é uma foto: só anda quando a pessoa pede, uma vez */
  let ate = 0, td; const parada = () => som ? quieto() && Date.now() >= ate : Date.now() >= ate, dorme = () => { clearTimeout(td); td = setTimeout(() => { if (parada()) pecas.forEach(p => p.peca.parar(true)); }, Math.max(0, ate - Date.now()) + 30); };
  /* o simulador só anda quando acontece alguma coisa: parado ele não gasta o PC */
  const acorda = ms => { ate = Math.max(ate, Date.now() + ms); pecas.forEach(p => p.peca.parar(false)); dorme(); }, refazer = () => { clearTimeout(ta); if (som) { erguer(); if (quieto()) acorda(4000); return; } erguer(); };
  let ta; const alertas = () => { clearTimeout(ta); if (som) return; if (!box.isConnected && ta) return; if (parada()) return; for (const o of meus) if (o.na_tela && ['alerta', 'momento'].includes(o.tipo)) { const a = amostra('presente'); pecas.get(o.id)?.peca.receber({ t: 'alerta', v: { ...a, estilo: a.estilo, texto: `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 } }); } meus.forEach(o => o.na_tela && o.tipo === 'fala' && !(vez % 2) && pecas.get(o.id)?.peca.testar(0)); vez++; };
  const obs = new ResizeObserver(medir); obs.observe(box); const v = { vestirModo: () => som || refazer(), receber(m) { if (som) { /* a live de exemplo que roda sozinha (quieto) não acorda nada: só o que a pessoa dispara */ if (quieto()) { if (m.t === 'alerta' || m.t === 'evento' && !m.v.quieto || m.t === 'parte' && m.n === 'jogo' && ['entrada', 'vale'].includes(Exemplo.estado.jogo?.fase)) acorda(12000); else if (parada()) return; } } else if (m.t === 'alerta' || parada()) return; pecas.forEach(p => p.peca.receber(m)); if (m.t === 'parte' && m.n === 'enquete') meus.forEach(pos); }, largar() { clearTimeout(ta); clearTimeout(td); obs.disconnect(); pecas.forEach(p => p.peca.tirar()); vivas.delete(v); } }; vivas.add(v);
  comImagens().then(refazer); return { el: box, vivo: v, refazer, tocar() { ate = Date.now() + 8000; clearTimeout(td); erguer(); td = setTimeout(() => box.isConnected && refazer(), 8050); } };
}

/* ---------- Sons ---------- */
let filtroSom = { grupo: 'Todos', busca: '' };
function sons() {
  const lista = h('div.sons'), abas = h('div.abas', { role: 'group', 'aria-label': 'Categorias de som' }); let todos = [], tocando;
  const parar = () => { tocando?.classList.remove('toca'); tocando = null; };
  const pintar = () => {
    abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === filtroSom.grupo)); const l = todos.filter(s => (filtroSom.grupo === 'Todos' || (filtroSom.grupo === 'Favoritos' ? ajustes.favoritos.includes(s.id) : s.grupo === filtroSom.grupo)) && semAcento(s.nome + ' ' + s.grupo).includes(semAcento(filtroSom.busca)));
    lista.replaceChildren(...l.map(s => { const fav = soIcone('Favorito', 'estrela', () => { const i = ajustes.favoritos.indexOf(s.id); i < 0 ? ajustes.favoritos.push(s.id) : ajustes.favoritos.splice(i, 1); guardarAjustes(); fav.setAttribute('aria-pressed', i < 0); if (filtroSom.grupo === 'Favoritos') pintar(); }, '.fav'); fav.setAttribute('aria-pressed', ajustes.favoritos.includes(s.id));
      const d = h('div.som', { style: `--d:${s.segundos}s` }, h('button.toque', { type: 'button', 'aria-label': 'Ouvir ' + s.nome, async onclick() { if (tocando === d) { pararSom(); return parar(); } parar(); tocando = d; try { await tocar(s.id, ajustes.volume, () => tocando === d && parar()); if (tocando === d) d.classList.add('toca'); } catch { parar(); avisar('Não deu para tocar esse som aqui.'); } } }, ic('tocar'), ic('parar')), h('div', null, h('b', null, s.nome), h('small', null, `${s.grupo} · ${String(s.segundos).replace('.', ',')} s`)), soIcone('Pôr na mesa de som', 'mais', () => PG.porNaMesa(s.id, s.nome)), fav, h('i.anda')); return comMenu(d, () => [['Ouvir', 'tocar', () => d.querySelector('.toque').click()], ['Pôr na mesa de som', 'mais', () => PG.porNaMesa(s.id, s.nome)], [ajustes.favoritos.includes(s.id) ? 'Tirar dos favoritos' : 'Favorito', 'estrela', () => fav.click()]], s.nome); })); if (!l.length) lista.append(h('p.nada', null, filtroSom.grupo === 'Favoritos' ? 'Toque na estrela de um som para guardar aqui.' : 'Nenhum som com esse nome.'));
  };
  catalogo().then(l => { todos = l; abas.append(...['Todos', 'Favoritos', ...new Set(l.map(s => s.grupo))].map(g => h('button', { type: 'button', 'data-g': g, onclick() { filtroSom.grupo = g; pintar(); } }, g))); pintar(); });
  const busca = h('input', { type: 'search', placeholder: 'Buscar som', 'aria-label': 'Buscar som', value: filtroSom.busca, oninput: e => { filtroSom.busca = e.target.value; pintar(); } });
  return [h('div.barra', null, abas, h('label.busca', null, ic('busca'), busca)), lista];
}

/* ---------- Áreas das próximas etapas ---------- */
/* ---------- Rotas ---------- */
const PG = criarPaginas({ ic, botao, soIcone, avisar, cabeca, faixaDe, ajustes, guardarAjustes, semAcento, cenas: () => CN.faixa(), meus: () => meus, adicionar, copiarDe, trocarMeus: l => { meus = l; salvar(); }, abrirSimulador: () => abrirSimulador(true), numerosAoVivo: () => { const n = h('div.av-nums', null, [['assistindo', 'assistindo'], ['moedas', 'moedas'], ['curtidas', 'curtidas'], ['seguidores', 'seguidores']].map(([k, t]) => h('span', null, h('b', { 'data-num': k }), ' ' + t))); setTimeout(numerosVivos, 0); return n; } });
Acoes.aoMexer?.(({ overlay, fazer, volta }) => { const o = meus.find(x => x.id === overlay); if (!o) return; const antes = o.na_tela; o.na_tela = fazer === 'alterna' ? !antes : fazer === 'mostra'; vivo?.refazer(); if (volta) setTimeout(() => { o.na_tela = antes; vivo?.refazer(); }, volta * 1e3); });
const alertaDeMentira = () => { const a = amostra('presente'); vez++; return { ...a, estilo: a.estilo, texto: `mandou ${nomePresente(a.presente)}`, fim: Date.now() + 5200 }; };
const K7 = { TIPOS, apagarOverlay, amostra, contaPix, testarMeta, retratar, ICONE, copiarDe, linkDe, nomeLivre, nomeEstilo, vestirTudo, FAMILIAS, adiantar, quieto, raizDe, comImagens, semAcento, ic, botao, soIcone, avisar, cabeca, faixaDe, ajustes, guardarAjustes, fundos, previa, MOD, tamanhoDe, campo, padroes, opcoesDe, copiar, medida, adicionar, alertaDeMentira, meus: () => meus, trocarMeus: l => { meus = l; salvar(); }, salvarMeus: salvar, viva: v => vivas.add(v), idNovo: (tipo, novos) => { let i = 1; while ([...meus, ...novos].some(o => o.id === `${tipo}-${i}`)) i++; return `${tipo}-${i}`; } };
const CN = criarCenasTela(K7, PG), INT = criarConexoesTela(K7, PG), VM = criarVoicemodTela(K7, PG), RES = criarResumo(K7, PG), JG = PG.jogos;
ligarKit(K7, PG);
const PAGINAS = { inicio, 'alertas-cada': AL.cada, 'alertas-valor': AL.valor, 'alertas-gente': AL.gente, 'alertas-fila': AL.fila, galeria: MT.galeria, temas: MT.temas, meus: MT.lista, tela: () => CN.tela(), sons: () => PG.sons(sons()), voz: PG.voz, metas: MTS.pagina, rankings: PG.rankings, clube: PG.clube, maratona: PG.maratona, roleta: PG.roleta, batalha: PG.batalha, enquete: PG.enquete, especiais: PG.especiais, pontos: PG.pontos, comandos: PG.comandos, musica: PG.musica, acoes: PG.acoes, teclas: PG.atalhos, aovivo: PG.aovivo, cenas: CN.pagina, obs: INT.pagina, voicemod: VM.pagina, livepix: PG.livepix, historico: RES.pagina, config: () => CFG(), jogos: JG.pagina, minecraft: JG.minecraft };
const CFG = criarConfiguracoes({ ic, botao, cabeca, avisar, ajustes, guardarAjustes, vestir, fundos, AREAS: MENU, lado: () => ML.pintarMenu(), trocarPrevias: () => { marcarAnda(); vivas.forEach(v => v.vestirModo?.()); }, previa: () => faixaDe({ id: 'cf', tipo: 'momento', estilo: 'estadio', opcoes: {} }, 'cf-previa', { lista: true }),
  /* baixo desempenho das cenas em 3D: vale para todos os palcos de alerta */
  peso: { cenas: Object.entries(CENAS).filter(([, c]) => c.prepara).map(([id, c]) => [id, c.nome]),
    ler: () => meus.some(o => o.tipo === 'momento' && o.opcoes?.peso === 'baixo'),
    gravar(v) { const l = meus.filter(o => o.tipo === 'momento'); for (const o of l) { o.opcoes ||= {}; if (v) o.opcoes.peso = 'baixo'; else delete o.opcoes.peso; } salvar(); avisar(!l.length ? 'Você ainda não tem o Palco de alertas. Pegue na Galeria.' : v ? 'Baixo desempenho ligado nas cenas em 3D.' : 'Cenas em 3D na qualidade normal.'); },
    /* fora da lista de prévias: estas só tocam quando a pessoa pede, e desenham do tamanho do OBS */
    previa(q) { const el = h('div.cena.cf-lado.c-' + ajustes.fundo), sup = h('div.suporte'), peca = montar({ id: 'cf-' + q, tipo: 'momento', estilo: 'estadio', opcoes: { ...meus.find(o => o.tipo === 'momento')?.opcoes, peso: q, cheia: true, quais: 'tudo', cena: 'auto' } }, MOD.momento, Exemplo.estado, Exemplo.conversa); sup.style.cssText = 'position:absolute;left:0;top:0;width:1080px;height:1080px;transform-origin:0 0'; sup.append(peca.el); el.append(h('div.cf-dentro', null, sup));
      const cabe = new ResizeObserver(() => { sup.style.transform = `scale(${el.clientWidth / 1080})`; }); cabe.observe(el); addEventListener('hashchange', () => { cabe.disconnect(); peca.tirar(); }, { once: true }); return { el, peca }; },
    tocar(par, quais, cena) { const p = Exemplo.PRESENTES.find(x => x.nome === 'Lion') || Exemplo.PRESENTES[0]; for (const i of quais) par[i].peca.receber({ t: 'alerta', v: { ...Exemplo.PESSOAS[0], id: 'cf' + Date.now(), tipo: 'presente', presente: p.nome, imagem: p.imagem, quantidade: 1, moedas: p.moedas, nivel: 5, estilo: cena, som: 'nenhum', volume: 0, texto: 'mandou ' + nomePresente(p.nome), opcoes: {}, teste: true, fim: Date.now() + 8000 } }); } } });
let rolagem = {};
/* imagem de rolagem que nunca chegou a carregar segura na memória a tela inteira de onde saiu: quem sai sem carregar perde o endereço */
const orfas = new Set(), preguicosas = no => no.nodeType === 1 ? [...(no.matches('img[loading=lazy]') ? [no] : no.querySelectorAll('img[loading=lazy]'))].filter(i => !i.complete) : [];
new MutationObserver(l => { for (const m of l) for (const no of m.removedNodes) for (const i of preguicosas(no)) orfas.add(i); }).observe(document.body, { childList: true, subtree: true });
/* o navegador só larga a imagem que perde o endereço ainda dentro da página, por isso ela passa por um canto escondido */
const soltarOrfas = () => { const l = [...orfas].filter(i => !i.isConnected); orfas.clear(); if (!l.length) return; const canto = h('div', { hidden: true }); document.body.append(canto); canto.append(...l); for (const i of l) i.removeAttribute('src'); canto.remove(); };
/* a página que está montada; a janela de configurar abre por cima dela e volta para ela */
let fundo = '', nova = false;
function montarPagina(u, r) {
  rolagem[fundo] = ML.rola()?.scrollTop || 0; [...vivas].forEach(v => v !== vivo && v.largar()); vivas = new Set(vivo ? [vivo] : []); fundo = u;
  const p = PAGINAS[r.abre](r); nova = !Array.isArray(p); ML.montar(r, p); setTimeout(soltarOrfas, 400); ML.rola().scrollTop = rolagem[fundo] || 0; refazerAtividade();
}
function ir() {
  const [, area = '', x] = location.hash.split('/'); pararSom(); document.querySelectorAll('dialog.janela[open]').forEach(d => d.close()); document.body.classList.remove('lado-aberto');
  if (['criar', 'editar'].includes(area)) {
    const novo = area === 'criar', o = novo ? MOD[x] && MT.rascunhoDe(x) : meus.find(y => y.id === x); if (!o) return void (location.hash = '#/tela/lista');
    if (!fundo) { const u = novo ? 'tela/galeria' : donoDe(o); montarPagina(u, lerEndereco('#/' + u)); } return abrirConfigurar(o, novo, fundo);
  }
  const r = lerEndereco(location.hash) || lerEndereco('#/' + (ajustes.abre || 'aovivo')), u = location.hash.replace(/^#[/]?/, '') || enderecoDe(r.p, r.aba).slice(2), veio = fecharConfigurar(); if (veio && nova && u === fundo) return mudou(); montarPagina(u, r);
}
(async () => {
  Exemplo.estado.painel = true; Exemplo.estado.meus = () => meus; if (!ler('meus', null)) salvar(); Exemplo.preparar(); await Promise.all(TIPOS.map(async t => { MOD[t] = await carregar(t); })); meus = meus.filter(o => MOD[o.tipo]); CN.semear(); vestir(); ML.lado(); ML.topo(); marcarAnda(); addEventListener('hashchange', ir); ir(); document.body.append(pedidosDeConexao(K7)); Exemplo.ligar();
})();
