/* Página dos links do OBS. /tela junta os overlays ligados; /cena/{id} segue as camadas de uma cena; /o/{id} mostra um só, no tamanho da fonte.
   Carrega apenas os módulos que vai desenhar e pede ao motor apenas os assuntos que eles usam. */
import { preparo } from './placa.js';
import { carregar, carregarComDentro, pronto, montar } from './peca.js';
import { criarCena, medidas, lugarDe } from './cena.js';
import { folga } from './folga.js';
import { calcular } from './metas.js';
import { som, voz, calar, calarFala, pararSons } from './audio.js';

const [, tipo, id] = location.pathname.split('/').map(decodeURIComponent), cena = tipo === 'cena', link = tipo === 'tela' ? 'tela' : cena ? 'cena/' + id : id || '', junto = tipo === 'tela' || cena;
const palco = document.getElementById('palco'), pecas = new Map(), estado = {}, conversa = [];
let ws, pedido = '', lista = [], alerta = null, toca = 0, comSom = new Set(), limpa = false, quadro;
// o motor diz quais overlays desta página fazem som, porque o mesmo pode estar aberto em outro link
/* overlay zerado no meio da live: ele desconta o que já tinha contado, e os outros seguem iguais */
const semOQueJaTinha = id => ({
  numeros: { get() { const z = estado.zerados?.[id]?.numeros, n = estado.numeros; if (!z || !n) return n; const r = { ...n }; for (const k in z) if (z[k]) r[k] = Math.max(0, (n[k] || 0) - z[k]); return r; } },
  por_presente: { get() { const z = estado.zerados?.[id]?.presentes, p = estado.por_presente; if (!z || !p) return p; const r = Object.fromEntries(Object.entries(p).map(([k, x]) => [k, z[k] ? { ...x, quantidade: Math.max(0, x.quantidade - z[k]) } : x]).filter(([, x]) => x.quantidade)); return p.prova ? Object.defineProperty(r, 'prova', { value: p.prova }) : r; } },
  /* o mural e os destaques só mostram o que veio depois */
  mural: { get() { const z = estado.zerados?.[id]?.hora, m = estado.mural; return z && m ? Object.fromEntries(Object.entries(m).map(([k, l]) => [k, l.filter(p => p.hora > z)])) : m; } },
}), zeradas = new Map();
/* um overlay que reveza leva outros dentro; zerar, testar e o som valem para eles também */
const comDentro = l => l.flatMap(o => [o, ...(o.dentro || [])]), pecasDaqui = () => (cena ? [...quadro?.pecas || []].map(([id, p]) => [id, p.peca]) : [...pecas]).flatMap(([id, p]) => [...p.dentro(), [id, p]]);
function zerar() {
  for (const o of comDentro(lista)) { const hora = estado.zerados?.[o.id]?.hora; if (!hora || zeradas.get(o.id) === hora) continue; zeradas.set(o.id, hora); if (o.tipo === 'chat') conversa.splice(0, conversa.length, ...conversa.filter(e => (e.hora || 0) > hora)); pecasDaqui().forEach(([id, p]) => id === o.id && p.zerar()); }
}
const calados = new Map(); /* testes que já tocam no painel passam mudos aqui */ const estados = new Map(), estadoDe = id => { if (!estados.has(id)) estados.set(id, Object.create(estado, { ...semOQueJaTinha(id), toca: { get: () => limpa || !comSom.has(id) || calados.has(id) ? 0 : toca } })); return estados.get(id); };

function ajustar() {
  if (cena) { const deitada = innerWidth > innerHeight; quadro?.virar(deitada); palco.style.transform = `scale(${innerWidth / medidas(deitada)[0]})`; return; }
  if (junto) { // posições gravadas em 1080x1920 ou 1920x1080
    const deitada = innerWidth > innerHeight; palco.style.transform = `scale(${innerWidth / (deitada ? 1920 : 1080)})`;
    for (const o of lista) { const p = pecas.get(o.id); if (p) Object.assign(p.el.style, { position: 'absolute', left: 0, top: 0, transform: lugarDe(o, p.tamanho(), deitada ? 'h' : 'v'), transformOrigin: '0 0' }); }
  } else for (const o of lista) { const p = pecas.get(o.id); if (!p) continue; const f = folga(o.tipo), [w, h] = p.quadro(); palco.style.transform = `scale(${Math.min(innerWidth / (w + 2 * f), innerHeight / (h + 2 * f))}) translate(${f}px,${f}px)`; }
}

/* Uma ação pode esconder ou mostrar um overlay por um tempo, sem mudar o que a pessoa escolheu. */
function esconder() {
  for (const o of lista) { const el = (cena ? quadro?.pecas.get(o.id)?.peca : pecas.get(o.id))?.el; if (!el) continue; const some = estado.ocultos?.[o.id] ?? (junto && !o.na_tela); el.style.transition = 'opacity .35s, visibility .35s'; el.style.opacity = some ? 0 : cena ? 1 : (o.opaco ?? 100) / 100; el.style.visibility = some ? 'hidden' : 'visible'; }
}
async function mostrar(nova, qual) {
  const modulos = await Promise.all(nova.map(o => carregarComDentro(o).catch(() => null))); lista = nova; estado.de = estadoDe;
  if (!estado.catalogo && comDentro(nova).some(o => ['duelo', 'missao', 'metapresente', 'presentescombinados', 'salvar'].includes(o.tipo) || o.opcoes?.fonte === 'presente')) estado.catalogo = await fetch('/api/presentes').then(r => r.json()).catch(() => []); // imagem dos presentes que ainda não chegaram
  if (cena) await montarCena(nova.filter((_, i) => modulos[i]), qual); else {
  for (const [id, p] of pecas) if (!nova.some(o => o.id === id)) { p.tirar(); pecas.delete(id); }
  nova.forEach((o, i) => {
    if (!modulos[i]) return; // tipo de uma versão mais nova do app
    let p = pecas.get(o.id); if (p && p.tipo_ !== o.tipo) { p.tirar(); p.el.remove(); pecas.delete(o.id); p = null; } /* a meta que virou outro desenho: o mesmo link, outra peça */ if (p) p.atualizar(o); else { const nova = montar(o, modulos[i], estadoDe(o.id), conversa); nova.tipo_ = o.tipo; pecas.set(o.id, nova); palco.append(nova.el); if (alerta) nova.receber({ t: 'alerta', v: alerta }); }
  }); }
  ajustar(); esconder();
  const quer = new Set(['fila', 'audio', 'ocultos', 'mimos', 'zerados', ...modulos.flatMap(m => m?.usa || [])]), doDentro = nova.flatMap(o => o.dentro || []).map(o => pronto.get(o.tipo)); doDentro.forEach(m => m?.usa.forEach(n => quer.add(n)));
  if ([...modulos, ...doDentro].some(m => m?.evento) || Object.keys(PROVA).some(n => quer.has(n))) quer.add('evento'); // a prova é para os testes chegarem
  if (cena) pedido.split(',').filter(Boolean).forEach(n => quer.add(n)); // trocar de cena de um lado para o outro não reabre a conversa a cada vez
  return [...quer].sort().join();
}

/* Na cena, quem põe cada camada no lugar e faz a passagem é cena.js. O que uma ação escondeu some por dentro da camada. */
let espera, passando;
async function montarCena(v, qual) {
  if (!quadro) { quadro = criarCena({ estado: estadoDe, conversa, deitada: innerWidth > innerHeight }); palco.append(quadro.el); }
  espera = [v, qual]; if (passando) return; // uma passagem de cada vez: do que chegar no meio, vale o último
  const primeira = !quadro.pecas.size; passando = passar().finally(() => { passando = null; }); if (primeira) await passando;
}
async function passar() {
  while (espera) {
    const [v, qual] = espera, antes = new Map([...quadro.pecas].map(([id, p]) => [id, p.peca])); espera = null;
    if (qual && quadro.cena?.id === '-') quadro.cena.id = qual.id; // a primeira lista não diz qual é a cena: não é uma troca
    await quadro.mensagem({ v: v.map(o => ({ ...o, na_tela: true })), cena: qual || { id: '-' } }); esconder();
    if (alerta) quadro.pecas.forEach((p, id) => { if (antes.get(id) !== p.peca) p.peca.receber({ t: 'alerta', v: alerta }); });
  }
}
const todas = m => cena ? quadro?.receber(m) : pecas.forEach(p => p.receber(m));

function receber(m) {
  if (m.t === 'overlays') return mostrar(m.v, m.cena).then(quer => { if (quer !== pedido) { pedido = quer; ws.close(); } }); // passou a usar outro assunto: abre de novo pedindo
  if (m.t === 'prova') return provar(m.v);
  if (m.t === 'som') return som(m.v.som, m.v.volume, m.v);
  if (m.t === 'toca') { toca = m.v; comSom = new Set(m.ids); estado.alertaSoa = !!m.alerta; return; }
  if (m.t === 'voz') return voz(m.v);
  if (m.t === 'calar') return calar();
  if (m.t === 'calar_fala') return calarFala();
  if (m.t === 'parar_sons') return pararSons();
  if (m.t === 'parte' && PROVA[m.n]) { reais[m.n] = m.v; if (provas.length) m = { ...m, v: PROVA[m.n](structuredClone(m.v) || {}, provas) }; }
  if (m.t === 'parte') { estado[m.n] = m.v; if (m.n === 'ocultos') esconder(); if (m.n === 'zerados') { zerar(); return; } if (m.n === 'fila') { limpa = !!m.v.limpa; document.body.classList.toggle('limpa', limpa); } }
  if (m.t === 'alerta') alerta = m.v;
  if (m.t === 'historico') { conversa.length = 0; const de = Math.max(0, ...comDentro(lista).filter(o => o.tipo === 'chat').map(o => estado.zerados?.[o.id]?.hora || 0)); m.v.filter(e => e.tipo === 'comentario' && (e.hora || 0) >= de).forEach(guardar); }
  if (m.t === 'evento' && m.v.tipo === 'comentario') guardar(m.v);
  if (m.t === 'resposta') guardar({ ...m.v, tipo: 'comentario' });
  todas(m);
  if (m.t === 'resposta') todas({ t: 'evento', v: { ...m.v, tipo: 'resposta' } }); // o chat lê como comentário, o overlay de respostas como evento
  if (m.t === 'evento' && m.v.teste) experimentar(m.v);
}
/* O teste não conta na live, mas metas, missão, duelo e ranking reagem a ele por alguns segundos e voltam ao valor de verdade. */
let provas = [], volta; const reais = {}, custo = e => e.soma * e.moedas / Math.max(1, e.quantidade), somar = (l = [], e, v) => { const x = l.find(y => y.nome === e.nome); x ? x.valor += v : l.push({ nome: e.nome, foto: e.foto, valor: v }); return l.sort((a, b) => b.valor - a.valor); };
const PROVA = {
  numeros(n, l) { const mais = (k, q) => { n[k] = (n[k] || 0) + q; }; for (const e of l) if (e.tipo === 'presente') { mais('presentes', e.soma); mais('moedas', custo(e)); } else if (e.tipo === 'curtidas') mais('curtidas', e.soma); else if (e.tipo === 'seguir') { mais('seguidores', 1); mais('seguidores_total', 1); } else if (e.tipo === 'compartilhar') mais('compartilhamentos', 1); else if (e.tipo === 'assinar') mais('assinantes', 1); return n; },
  /* 'prova' diz quanto daqui é teste: quem conta de verdade, como o pote, desconta */
  por_presente(v, l) { const q = {}, ids = new Set(); for (const e of l) if (e.tipo === 'presente') { const p = v[e.presente] ||= { quantidade: 0 }; p.quantidade += e.soma; p.imagem ||= e.imagem; q[e.presente] = (q[e.presente] || 0) + e.soma; ids.add(e.id); } return Object.defineProperty(v, 'prova', { value: { q, ids } }); },
  top(v, l) { for (const e of l) if (e.tipo === 'presente') v.moedas = somar(v.moedas, e, custo(e)); else if (e.tipo === 'curtidas') v.curtidas = somar(v.curtidas, e, e.soma); return v; },
  tops(v, l) { for (const k in v) v[k] = PROVA.top(v[k], l); return v; },
  metas(v, l) {
    for (const m of v) {
      let tem = m.valor + (m.modo === 'recomecar' ? m.vezes * m.alvo : 0);
      for (const e of l) tem += e.tipo !== 'meta' ? quantoVale(m, e) : e.meta.id === m.id && e.meta.quando === 'bater' ? Math.max(0, m.alvo_agora - m.valor) : 0;
      const c = calcular(tem, m.alvo, m.passo, m.modo); Object.assign(m, { valor: c.v, alvo_agora: c.alvo, de: c.de, vezes: c.vezes, batida: c.vezes > 0 });
    }
    return v;
  },
  ultimo(v, l) { for (const e of l) if (e.tipo === 'presente') { v.presente = e; if (!v.maior || e.moedas >= v.maior.moedas) v.maior = e; } else if (e.tipo === 'seguir') v.seguidor = e; else if (e.tipo === 'compartilhar') v.compartilhou = e; return v; },
  sequencia(v, l) { return l.filter(e => e.tipo === 'presente').reduce((a, e) => e.quantidade > (a?.quantidade || 0) ? e : a, v); },
  mural(v, l) { for (const e of l) { const t = e.tipo; if (t === 'presente' && custo(e) >= 99) v.grandes = [...(v.grandes || []).filter(p => p.id !== e.id), { ...e, hora: e.hora || Date.now() }]; if (t !== 'clube' && t !== 'doador') continue; v[t] = [{ nome: e.nome, foto: e.foto, nivel: e[t], antes: e.antes || e[t] - 1, entrou: e.entrou, hora: e.hora || Date.now(), selo: e.selos?.find(s => s.tipo === (t === 'doador' ? 'nivel' : t))?.imagem }, ...(v[t] || []).filter(p => p.nome !== e.nome)]; } return v; },
  clube(v, l) { const e = l.findLast(e => e.tipo === 'clube'); if (e) v.subiu = { nome: e.nome, foto: e.foto, nivel: e.clube, entrou: e.entrou, hora: e.hora }; return v; },
};
const quantoVale = (m, e) => m.conta === 'moedas' ? e.tipo === 'presente' ? custo(e) : 0 : m.conta === 'seguidores_total' ? e.tipo === 'seguir' ? 1 : 0 : m.conta === 'presente' ? e.tipo === 'presente' && e.presente === m.presente ? e.soma : 0
  : { presente: 'presentes', curtidas: 'curtidas', seguir: 'seguidores', compartilhar: 'compartilhamentos', assinar: 'assinantes', comentario: 'comentarios' }[e.tipo] === m.conta ? e.soma || 1 : 0;
const refazer = () => { for (const n in PROVA) if (n in reais) receber({ t: 'parte', n, v: reais[n] }); };
function experimentar(e) { if (!['presente', 'seguir', 'compartilhar', 'curtidas', 'assinar', 'meta', 'clube', 'doador'].includes(e.tipo)) return; provas.push(e); clearTimeout(volta); volta = setTimeout(() => { provas = []; refazer(); }, 12000); refazer(); }

/* Um botão de teste do painel. Só as peças pedidas reagem, com valores postos por cima dos de verdade, que voltam sozinhos depois.
   v: { ids ou tipos, e um destes: i (qual teste da peça, com amostras e partes de exemplo), m (uma mensagem), quase (leva a meta até um ponto) } */
const DURA = { musica: 7200, tocador: 7200, enquete: 7200, leilao: 10200, maratona: 9200, batalha: 9200, salvar: 9500, mural: 9500, ranking: 15200 }, emProva = new Map();
const vazio = x => !x || (typeof x === 'object' && Object.values(x).every(vazio));
const completa = (real, exemplo) => vazio(real) && Array.isArray(exemplo) ? exemplo : { ...exemplo, ...real, ...Object.fromEntries(Object.entries(exemplo).map(([k, v]) => [k, real?.[k] !== undefined && (typeof v !== 'object' && typeof v !== 'string' || !vazio(real[k])) ? real[k] : typeof v === 'boolean' ? false : v])) };
async function provar(v) {
  if (v.prepara) return void preparo.cena(v.prepara); // o teste desta cena 3D vem logo depois
  if (v.i !== undefined && !estado.catalogo) estado.catalogo = await fetch('/api/presentes').then(r => r.json()).catch(() => []);
  const l = pecasDaqui();
  for (const [id, p] of l) if (v.ids ? v.ids.includes(id) : (v.tipos || []).includes(tipoDe(id)) || (v.quase?.id && p.mod.usa.includes('metas'))) provarPeca(id, p, v);
}
const tipoDe = id => comDentro(lista).find(o => o.id === id)?.tipo;
function provarPeca(id, p, v) {
  const meu = estadoDe(id), x = emProva.get(id) || { nomes: new Set(), eventos: [] }; emProva.set(id, x);
  const por = (n, valor) => { x.nomes.add(n); Object.defineProperty(meu, n, { value: valor, configurable: true }); p.receber({ t: 'parte', n, v: valor }); };
  const volta = (ms = 12200) => { clearTimeout(x.volta); x.volta = setTimeout(() => { emProva.delete(id); for (const n of x.nomes) delete meu[n]; for (const n of x.nomes) p.receber({ t: 'parte', n, v: estado[n] }); }, ms); };
  if (v.mudo) { if (v.m?.t === 'alerta') v = { ...v, m: { ...v.m, v: { ...v.m.v, som: 'nenhum' } } }; else { clearTimeout(calados.get(id)); calados.set(id, setTimeout(() => calados.delete(id), DURA[tipoDe(id)] || 12200)); } }
  if (v.mudo && !v.m && !v.quase && v.i === undefined) return; // só para calar: o teste vem por outro caminho
  if (v.m?.t === 'alerta') { // o da live, se houver, volta quando o teste acaba
    clearTimeout(x.alerta); const daLive = alerta && !alerta.teste && !alerta.saindo && alerta.tipo === 'presente'; /* um presente da live está na tela: o teste passa por cima e ele continua */
    p.receber({ t: daLive ? 'por_cima' : 'alerta', v: { ...v.m.v, teste: true } }); x.alerta = setTimeout(() => p.receber(daLive ? { t: 'por_cima', v: null } : { t: 'alerta', v: alerta }), Math.max(500, v.m.v.fim - Date.now())); return;
  }
  if (v.quase) for (const [ms, q] of passosDaMeta(v.quase)) setTimeout(() => { por(...metaEm(v.quase, q)); volta(); }, ms);
  if (v.m?.t === 'evento') {
    const e = v.m.v; if (e.tipo === 'comentario') guardar(e);
    if (!v.quase) { x.eventos = [...x.eventos.filter(y => y.id !== e.id), e]; for (const n of p.mod.usa) if (PROVA[n]) por(n, PROVA[n](structuredClone(estado[n]) || {}, x.eventos)); volta(); }
    p.receber({ t: 'evento', v: e });
  }
  if (v.i !== undefined) {
    // Meta de presente testa a partir do número de verdade: a amostra punha 45 de 50 na tela do OBS e disparava a festa.
    const daLive = ['metapresente', 'presentescombinados', 'pote'].includes(tipoDe(id)) ? ['por_presente', 'metas'] : [];
    for (const n in v.partes) if (!daLive.includes(n)) por(n, completa(estado[n], v.partes[n]));
    p.testar(v.i, () => v.amostras[Math.random() * v.amostras.length | 0]); volta(DURA[tipoDe(id)]);
  }
}
/* A meta sobe até o ponto pedido; se já passou dele, desce antes. */
const metaDaProva = q => { const m = q.id ? (estado.metas || []).find(m => m.id === q.id) : null, n = estado.numeros?.[q.conta] || 0; return m ? { valor: m.valor, de: m.de || 0, alvo: m.alvo_agora || m.alvo } : (c => ({ valor: c.v, de: c.de, alvo: c.alvo }))(calcular(n, q.alvo, q.passo, q.modo || undefined)); };
const passosDaMeta = q => { const m = metaDaProva(q), ponto = m.de + (m.alvo - m.de) * q.q; return m.valor >= ponto ? [[0, .35], [700, q.q]] : [[0, q.q]]; };
function metaEm(q, onde) {
  const m = metaDaProva(q), valor = Math.round(m.de + (m.alvo - m.de) * onde);
  return q.id ? ['metas', (estado.metas || []).map(x => x.id === q.id ? { ...x, valor, batida: false } : x)] : ['numeros', { ...estado.numeros, [q.conta]: valor }];
}
const guardar = e => { if (e.oculto) return; conversa.push(e); if (conversa.length > 30) conversa.shift(); };

function ligar() {
  ws = new WebSocket(`ws://${location.host}/ws?link=${encodeURIComponent(link)}&quer=${pedido}&v=${encodeURIComponent(document.documentElement.dataset.v)}`);
  ws.onopen = dizerSom; ws.onmessage = e => receber(JSON.parse(e.data));
  ws.onclose = () => { receber({ t: 'alerta', v: null }); setTimeout(ligar, ligar.antes === pedido ? 1500 : 0); ligar.antes = pedido; };
}
/* conta ao motor se o som daqui é ouvido: o OBS avisa quando a fonte sai do ar, e um navegador comum só deixa tocar depois de um clique */
let preso = false, fora = false; const dizerSom = () => { if (ws?.readyState === 1) ws.send('som:' + (preso ? 'nao' : fora ? 'fora' : 'sim')); };
addEventListener('obsSourceActiveChanged', e => { fora = e.detail?.active === false; dizerSom(); });
if (!window.obsstudio) { const c = new AudioContext(); setTimeout(() => { preso = c.state !== 'running'; c.close(); if (!preso) return; dizerSom(); const solta = () => { preso = false; dizerSom(); removeEventListener('pointerdown', solta); removeEventListener('keydown', solta); }; addEventListener('pointerdown', solta); addEventListener('keydown', solta); }, 400); }
async function comecar() {
  try { { const v = await (await fetch('/api/overlays/' + encodeURIComponent(link))).json(); pedido = await mostrar(v, cena && { id: '-' }); } ligar.antes = pedido; ligar(); } catch { setTimeout(comecar, 1500); } // OBS aberto antes do app
}
addEventListener('resize', ajustar); comecar();
