import { pacotesDeVoz, grupoDaVoz, GRUPOS, daAmazon } from './vozes-pc.js';
/* Vozes e sons: o catálogo único (grátis do app, da conta e da ElevenLabs), a conta ligada e os sons criados.
   E é Voz.eleven: {ler, gravar, agora, minhas, catalogo, usar, som, clonar, atualizar, abrirSite}. */
const PLANOS = [['free', 'Grátis', 'US$ 0', '10 mil'], ['starter', 'Starter', 'US$ 6', '75 mil'], ['creator', 'Creator', 'US$ 22', '275 mil'], ['pro', 'Pro', 'US$ 99', '1,2 milhão'], ['scale', 'Scale', 'US$ 299', '3,7 milhões'], ['business', 'Business', 'US$ 990', '12 milhões']];
const FILTROS = [['language', 'Idioma', [['pt', 'Português'], ['en', 'Inglês'], ['es', 'Espanhol'], ['', 'Todos os idiomas']]], ['accent', 'Sotaque', [['', 'Qualquer sotaque'], ['brazilian', 'Brasileiro']]], ['gender', 'Gênero', [['', 'Todo gênero'], ['female', 'Feminina'], ['male', 'Masculina']]], ['age', 'Idade', [['', 'Toda idade'], ['young', 'Jovem'], ['middle_aged', 'Adulta'], ['old', 'Idosa']]], ['use_cases', 'Uso', [['', 'Todo uso'], ['conversational', 'Conversa'], ['social_media', 'Redes sociais'], ['characters_animation', 'Personagens'], ['narrative_story', 'Narração'], ['entertainment_tv', 'Entretenimento']]], ['category', 'Qualidade', [['', 'Toda qualidade'], ['professional', 'Profissional'], ['high_quality', 'Alta qualidade'], ['famous', 'Famosas']]], ['sort', 'Ordem', [['trending', 'Em alta'], ['usage_character_count_1y', 'Mais usadas'], ['cloned_by_count', 'Mais salvas'], ['created_date', 'Novas']]]];
const PALAVRA = { female: 'Feminina', male: 'Masculina', f: 'Feminina', m: 'Masculina', young: 'jovem', middle_aged: 'adulta', old: 'idosa', brazilian: 'brasileiro', portuguese: 'de Portugal', pt: 'Português', en: 'Inglês', es: 'Espanhol', 'pt-BR': 'Português', 'pt-PT': 'Português de Portugal' };
const dizer = x => PALAVRA[x] || x || '';
export const nomeVoz = n => n ? n.replace(/^(Microsoft|IA|Sintética|ElevenLabs|Amazon)\s+/, '') : 'Automática';
export const origemVoz = n => /^ElevenLabs /.test(n || '') ? 'ElevenLabs, gasta créditos' : daAmazon(n) ? 'Amazon Polly, na sua conta de lá' : /^IA /.test(n || '') ? 'Voz de IA, neste computador' : /^Sintética /.test(n || '') ? 'Sintetizada, neste computador' : 'Voz do Windows, grátis';
const FRASE = 'Oi, é assim que eu vou ler o chat na sua live.';
let filtro = { language: 'pt', sort: 'trending' }, genero = '';
const ligada = (E) => !!E && E.ler().ligado && E.agora.estado === 'ligado';
const nomePlano = id => PLANOS.find(p => p[0] === id)?.[1] || id || 'da conta';

/* ---------- O catálogo: uma janela só para escolher qualquer voz ---------- */
export function catalogoVozes(k, Voz, { atual, escolher, titulo = 'Escolher voz', irConectar, abrirEm }) {
  const { h, ic, janela, avisar, num } = k, E = Voz.eleven;
  let aba = abrirEm || (/^ElevenLabs /.test(atual || '') ? 'conta' : daAmazon(atual) ? 'amazon' : 'gratis'), busca = '', pagina = 0, lista = [], mais = false, total = 0, bloqueado = false, erro = '', indo = false, vez = 0, som = null, tocando = '', ativa = atual || '';
  const conta = () => E?.ler() || {};
  /* a janela fica por cima do aviso do app: o erro aparece aqui dentro */
  const falha = h('p.falha', { role: 'status', hidden: true }), dizerFalha = t => { falha.textContent = t; falha.hidden = !t; };
  const calar = () => { som?.pause(); som = null; if (tocando.startsWith('app:')) Voz.parar?.(); tocando = ''; };
  const ouvir = x => { dizerFalha(''); const id = x.origem === 'app' ? 'app:' + x.id : x.id, era = tocando === id; calar(); if (!era) { tocando = id;
      const fim = () => { if (tocando === id) { tocando = ''; pintar(); } };
      if (x.origem === 'app') Voz.ouvir({ texto: FRASE, voz: x.voz }).catch(e => dizerFalha(e?.message || 'Não deu para ouvir essa voz.')).finally(fim);
      else if (!x.previa) { tocando = ''; dizerFalha('Essa voz não tem amostra.'); }
      else { som = new Audio(x.previa); som.onended = fim; som.play().catch(() => { dizerFalha('Não deu para tocar a amostra.'); fim(); }); } } pintar(); };
  const salvas = () => conta().favoritas || [], favorita = x => salvas().some(f => f.id === x.id);
  const guarda = x => { const { id, nome, voz, dono, genero, idade, lingua, sotaque, previa, origem } = x; return { id, nome, voz, dono, genero, idade, lingua, sotaque, previa, origem }; };
  const marcar = x => { E.gravar({ favoritas: favorita(x) ? salvas().filter(f => f.id !== x.id) : [guarda(x), ...salvas()] }); pintar(); };
  const usar = async (x, b) => { b.disabled = true; b.textContent = 'Um momento'; try { const voz = x.voz ?? (await E.usar(x)).voz; calar(); E?.gravar({ recentes: [guarda({ ...x, voz }), ...(conta().recentes || []).filter(r => r.id !== x.id)].slice(0, 8) }); d.close(); escolher(voz); } catch (e) { dizerFalha(e.message); pintar(); } };
  const linha = x => { const eleita = x.voz !== undefined ? ativa === x.voz : ativa === 'ElevenLabs ' + x.nome, trancada = x.origem === 'catalogo' ? bloqueado : x.usavel === false, cara = x.custo > 1 ? `${String(x.custo).replace('.', ',')}× créditos` : '';
    const detalhes = [dizer(x.genero), dizer(x.idade), dizer(x.lingua), x.sotaque && x.sotaque !== 'standard' && dizer(x.sotaque), x.usos > 0 && num(x.usos) + ' salvaram', x.usavel === false && x.motivo].filter(Boolean).join(' · ');
    const b = trancada ? h('span.vz-tranca', { title: x.motivo || 'Pede plano pago' }, ic('cadeado')) : h('button.bt' + (eleita ? '' : '.forte'), { type: 'button', disabled: eleita, onclick: () => usar(x, b) }, eleita ? 'Em uso' : 'Usar');
    const id = x.origem === 'app' ? 'app:' + x.id : x.id;
    return h('li' + (eleita ? '.eleita' : '') + (trancada ? '.trancada' : ''), null, h('button.toque' + (tocando === id ? '.toca' : ''), { type: 'button', 'aria-label': (tocando === id ? 'Parar ' : 'Ouvir ') + x.nome, onclick: () => ouvir(x) }, ic('tocar'), ic('parar')),
      h('span.vz-que', null, h('b', null, x.nome), h('small', null, detalhes)), cara && h('span.vz-selo', null, cara),
      E && h('button.vz-fav', { type: 'button', 'aria-pressed': favorita(x), 'aria-label': 'Salvar ' + x.nome, title: 'Salvar', onclick: () => marcar(x) }, favorita(x) ? '♥' : '♡'), b); };
  const corpo = h('div.vz-lista'), abas = h('div.troca.grande', { role: 'group', 'aria-label': 'De onde vem a voz' }), sobre = h('p.vz-sobre'), filtros = h('div.vz-filtros');
  const ABAS = [['gratis', 'No computador'], ['conta', 'Minha ElevenLabs'], ['catalogo', 'Catálogo ElevenLabs'], ['amazon', 'Amazon'], ['salvas', 'Salvas']];
  const SOBRE = { gratis: 'Grátis, sem conta e sem limite. Toque em ouvir para comparar.', conta: 'As que você salvou, criou ou clonou na ElevenLabs. Cada fala gasta créditos.', catalogo: 'Milhares de vozes da ElevenLabs.', amazon: 'As vozes brasileiras da Amazon Polly, na sua conta de lá. As neurais custam mais.', salvas: 'As que você marcou com o coração e as últimas que usou.' };
  const itensSalvos = () => { const v = new Set(); return [...salvas(), ...(conta().recentes || [])].filter(x => !v.has(x.id) && v.add(x.id)); };
  const passa = x => (!busca || x.nome.toLowerCase().includes(busca.toLowerCase())) && (!genero || [x.genero, x.genero === 'f' ? 'female' : x.genero === 'm' ? 'male' : ''].includes(genero));
  const limpos = () => filtro.language === 'pt' && filtro.sort === 'trending' && Object.keys(filtro).every(c => ['language', 'sort'].includes(c) || !filtro[c]) && !genero;
  const seletor = (nome, itens, valor, mudar) => h('select.sel', { 'aria-label': nome, onchange: e => mudar(e.target.value) }, itens.map(([x, n]) => h('option', { value: x, selected: x === valor }, n)));
  const pintarFiltros = () => { const porGenero = seletor('Gênero', FILTROS[2][2], genero, x => { genero = x; filtro = { ...filtro, gender: x }; aba === 'catalogo' ? procurar() : pintar(); });
    const limpar = !limpos() && h('button.bt', { type: 'button', onclick() { filtro = { language: 'pt', sort: 'trending' }; genero = ''; pintarFiltros(); aba === 'catalogo' ? procurar() : pintar(); } }, 'Limpar');
    filtros.replaceChildren(...(aba === 'catalogo' && ligada(E) ? [...FILTROS.map(([id, nome, itens]) => id === 'gender' ? porGenero : seletor(nome, itens, filtro[id] || '', x => { filtro = { ...filtro, [id]: x }; pintarFiltros(); procurar(); })),
      h('label.vz-marca', null, h('input', { type: 'checkbox', checked: filtro.include_custom_rates === 'false', onchange: e => { filtro = { ...filtro, include_custom_rates: e.target.checked ? 'false' : '' }; pintarFiltros(); procurar(); } }), 'Sem custo extra')] : [porGenero]), ...(limpar ? [limpar] : [])); };
  const conectar = () => h('div.vz-vazio', null, ic('voz'), h('b', null, 'Conecte a sua conta da ElevenLabs'), h('p', null, 'As vozes de lá aparecem aqui. A conta é opcional: as grátis funcionam sem ela.'), irConectar && h('button.bt.forte', { type: 'button', onclick() { d.close(); irConectar(); } }, 'Conectar'));
  /* as vozes de fábrica vêm em toda conta, feitas em inglês: ficam fechadas, para não esconder as da pessoa */
  let verFabrica = false;
  const daConta = itens => { const suas = itens.filter(x => !x.fabrica), prontas = itens.filter(x => x.fabrica), filtrando = busca || genero;
    return [suas.length > 0 && h('ul', null, suas.map(linha)),
      !suas.length && !filtrando && !indo && !erro && h('div.vz-aviso', null, h('span', null, h('b', null, 'Você ainda não tem voz sua na ElevenLabs. '), 'Escolha uma em português no catálogo e ela aparece aqui.'), h('button.bt', { type: 'button', onclick: () => trocar('catalogo') }, 'Ver em português')),
      prontas.length > 0 && h('details.vz-fabrica', { open: verFabrica || !!filtrando, ontoggle: e => { if (!filtrando) verFabrica = e.target.open; } }, h('summary', null, `Vozes de fábrica da ElevenLabs (${prontas.length})`, h('small', null, 'Vêm em toda conta. Foram feitas em inglês e leem português com sotaque.')), h('ul', null, prontas.map(linha)))]; };
  const pintar = () => {
    abas.replaceChildren(...ABAS.filter(([a]) => a === 'amazon' ? Voz.amazon?.agora.estado === 'ligado' : E || a === 'gratis').map(([a, n]) => h('button', { type: 'button', 'aria-pressed': a === aba, onclick: () => trocar(a) }, n)));
    const precisa = (aba === 'conta' || aba === 'catalogo') && !ligada(E);
    sobre.textContent = SOBRE[aba] + (aba === 'catalogo' && total > 0 && !precisa ? ` ${num(total)} com esses filtros.` : ''); filtros.hidden = precisa || aba === 'salvas';
    if (precisa) return corpo.replaceChildren(conectar());
    const itens = aba === 'salvas' ? itensSalvos().filter(x => !busca || x.nome.toLowerCase().includes(busca.toLowerCase())) : aba === 'catalogo' ? lista : lista.filter(passa);
    const tranca = aba === 'catalogo' && bloqueado && h('div.vz-aviso', null, ic('cadeado'), h('span', null, h('b', null, `No plano ${nomePlano(E.agora.plano)} você só ouve a amostra. `), 'Para a voz falar no app, é preciso o Starter (US$ 6 por mês) ou acima.'), h('button.bt', { type: 'button', onclick: () => E.abrirSite('eleven_precos').catch(e => avisar(e.message)) }, 'Ver planos'));
    olho?.disconnect();
    corpo.replaceChildren(...[tranca, erro && h('p.falha', null, erro), ...(aba === 'gratis' ? GRUPOS.flatMap(([g, n, sub]) => { const l = itens.filter(x => x.grupo === g); return l.length ? [h('h3.vz-grupo', null, n, h('small', null, sub)), h('ul', null, l.map(linha))] : []; }) : aba === 'conta' ? daConta(itens) : itens.length > 0 ? [h('ul', null, itens.map(linha))] : []), aba === 'gratis' && !busca && !genero && Voz.ia && [Voz.ia, Voz.ia.leves, Voz.ia.naturais].some(x => x && x.estado !== 'pronta') && h('div.vz-faltam', null, h('h3.vz-grupo', null, 'Dá para baixar mais'), pacotes ||= pacotesDeVoz({ h, botao: k.botao || ((t, i, f, c = '') => h('button.bt' + c, { type: 'button', onclick: f }, ic(i), h('span', null, t))), avisar }, Voz)),
      !itens.length && !erro && (aba !== 'conta' || indo || busca || genero) && h('p.nada', null, indo ? 'Procurando vozes' : aba === 'gratis' && !busca && !genero ? 'Nenhuma voz neste computador ainda. Baixe uma das opções abaixo.' : aba === 'salvas' ? 'Toque no coração de uma voz para guardar aqui.' : 'Nenhuma voz com esses filtros.'),
      aba === 'catalogo' && mais && h('button.bt.vz-mais', { type: 'button', disabled: indo, onclick: () => { pagina++; procurar(true); } }, indo ? 'Carregando' : 'Carregar mais')].filter(Boolean));
    /* chegou no fim da lista: já traz a próxima página. Com erro, só no toque. */
    const fim = corpo.querySelector('.vz-mais'); if (fim && !indo && !erro) olho?.observe(fim); };
  /* uma voz que acabou de descer entra na lista */
  let pacotes, tinha = JSON.stringify([Voz.ia?.estado, Voz.ia?.leves?.estado, Voz.ia?.naturais?.estado]); const soltaVoz = Voz.escutar?.(() => { const t = JSON.stringify([Voz.ia?.estado, Voz.ia?.leves?.estado, Voz.ia?.naturais?.estado]); if (t === tinha) return; tinha = t; if (aba === 'gratis') procurar(); });
  const olho = window.IntersectionObserver && new IntersectionObserver(l => { if (mais && !indo && !erro && l.some(x => x.isIntersecting)) { olho.disconnect(); pagina++; procurar(true); } });
  const doApp = async amazon => (await Voz.vozes()).filter(x => amazon ? daAmazon(x.nome) : !x.conta).map(x => ({ id: x.nome, voz: x.nome, nome: nomeVoz(x.nome), genero: x.genero, lingua: x.lingua, origem: 'app', pt: /^pt/i.test(x.lingua), ia: x.ia, grupo: grupoDaVoz(x) })).sort((a, b) => amazon ? 0 : (b.pt - a.pt) || (!!b.ia - !!a.ia));
  const procurar = async soma => { const minhaVez = ++vez, onde = aba; indo = true; erro = ''; if (!soma) { pagina = 0; lista = []; mais = false; total = 0; } pintar();
    try {
      if (onde === 'gratis') { const r = await doApp(); if (minhaVez !== vez) return; lista = r; }
      else if (onde === 'amazon') { const r = await doApp(true); if (minhaVez !== vez) return; lista = r; }
      else if (onde === 'conta' && ligada(E)) { const r = await E.minhas({}); if (minhaVez !== vez) return; lista = (r.vozes || r).map(x => ({ ...x, origem: 'conta' })).sort((a, b) => (a.usavel === false) - (b.usavel === false)); }
      else if (onde === 'catalogo' && ligada(E)) { const r = await E.catalogo({ ...filtro, search: busca, page: String(pagina) }); if (minhaVez !== vez) return; const ja = new Set(soma ? lista.map(x => x.id) : []), novas = r.vozes.filter(x => !ja.has(x.id)).map(x => ({ ...x, origem: 'catalogo' })); /* página repetida não duplica voz */ lista = soma ? lista.concat(novas) : novas; mais = r.mais && novas.length > 0; total = r.total || 0; bloqueado = r.bloqueado ?? E.agora.plano === 'free'; }
    } catch (e) { if (minhaVez !== vez) return; erro = e.message; } indo = false; pintar(); };
  const trocar = a => { aba = a; calar(); lista = []; total = 0; pintarFiltros(); if (a === 'salvas') { vez++; indo = false; erro = ''; pintar(); } else procurar(); };
  let espera; const campo = h('input.de.largo', { type: 'search', placeholder: 'Buscar pelo nome', 'aria-label': 'Buscar voz', oninput: () => { busca = campo.value.trim(); clearTimeout(espera); espera = setTimeout(() => aba === 'catalogo' ? procurar() : pintar(), 400); } });
  const d = janela(titulo, h('div.vz-corpo', null, h('p.vz-uso', null, 'Em uso agora: ', h('b', null, nomeVoz(atual))), h('div.vz-topo', null, abas, campo), filtros, sobre, falha, corpo), '.larga.catalogo');
  d.addEventListener('close', () => { soltaVoz?.(); calar(); clearTimeout(espera); olho?.disconnect(); vez++; });
  trocar(aba);
}

/* ---------- A conta ligada: um cartão curto, o resto em janelas ---------- */
export function painelConta(k, E, v, salvar, mudou) {
  const { h, botao, num, avisar } = k, s = E.agora, resta = Math.max(0, s.limite - s.usadas), pode = s.clona ?? (s.plano !== 'free');
  return [s.limite > 0 && h('div.ia-anda', null, h('b', null, `Plano ${nomePlano(s.plano)}: restam ${num(resta)} créditos`), h('span.ia-mb', null, s.renova > 0 ? 'Renova em ' + new Date(s.renova * 1000).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) : `de ${num(s.limite)}`), h('div.ia-barra', null, h('i', { style: `transform:scaleX(${Math.min(1, s.usadas / s.limite)})` }))),
    s.plano === 'free' && h('p.dica', null, 'No grátis, falam só as vozes de fábrica da sua conta, e a ElevenLabs avisou que elas acabam em 31/12/2026.'),
    h('div.vz-acoes', null, botao('Ajustes da voz', 'ajustes', () => ajustes(k, E, mudou)), botao('Clonar minha voz', pode ? 'mais' : 'cadeado', () => pode ? clonar(k, E, v, salvar, mudou) : planos(k, E, 'Clonar a própria voz começa no plano Starter, de US$ 6 por mês.')), botao('Planos', 'estrela', () => planos(k, E)), botao('Atualizar', 'desfazer', () => E.atualizar().catch(e => avisar(e.message))))];
}
function planos(k, E, frase) {
  const { h, botao, janela, avisar } = k, s = E.agora;
  janela('Planos da ElevenLabs', h('div.form', null, frase && h('p', null, frase), h('table.vz-planos', null, h('tbody', null, PLANOS.map(([id, nome, preco, letras]) => h('tr' + (id === s.plano ? '.meu' : ''), null, h('th', null, nome, id === s.plano && h('small', null, ' o seu')), h('td', null, preco + ' por mês'), h('td', null, letras + ' créditos'))))), h('p.dica', null, 'Preços do site em 29/12/2026, sem imposto. Live com presentes pede plano pago.'), botao('Conferir no site', 'externo', () => E.abrirSite('eleven_precos').catch(e => avisar(e.message)))));
}
function ajustes(k, E, mudou) {
  const { h, chave, janela } = k;
  const caixa = h('div.form'), pintar = () => { const c = E.ler(), s = E.agora, modelos = s.modelos || [], atual = modelos.find(m => m.id === s.modelo), quantos = Math.round(100 * (atual?.custo ?? 1));
    const modelo = h('select.sel', { 'aria-label': 'Modelo', onchange: e => { E.gravar({ modelo: e.target.value }); setTimeout(pintar, 300); } }, [['', 'Automático'], ...modelos.map(m => [m.id, `${m.nome.replace(/^Eleven /, '')} (${String(m.custo).replace('.', ',')}× créditos)`])].map(([x, n]) => h('option', { value: x, selected: x === (c.modelo || '') }, n)));
    const opcao = (lista, valor, por) => { const g = h('div.troca', { role: 'group', 'aria-label': 'Como a voz se comporta' }, lista.map(([x, n]) => h('button', { type: 'button', 'aria-pressed': x === valor, onclick() { g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); por(x); } }, n))); return g; };
    const saida = h('output', null, Math.round((c.semelhanca ?? 0.75) * 100) + '%');
    caixa.replaceChildren(...[h('div.campo', null, h('span', null, 'Modelo', h('small', null, atual ? `Cerca de ${quantos} créditos a cada 100 letras. ${atual.obedece ? 'Entende (risada) e (sussurro).' : 'Não entende marcas como (sussurro).'}` : 'O app escolhe o melhor da conta.')), modelo),
      !c.modelo && h('div.campo', null, h('span', null, 'Gastar menos', h('small', null, 'Modelo rápido, cerca da metade dos créditos.')), chave(c.economico, x => { E.gravar({ economico: x }); setTimeout(pintar, 300); }, 'Gastar menos')),
      h('div.campo.quebra', null, h('span', null, 'Como a voz se comporta'), opcao([[0, 'Solta'], [0.5, 'Natural'], [1, 'Firme']], c.estabilidade ?? 0.5, x => E.gravar({ estabilidade: x }))),
      h('div.campo.larga', null, h('span', null, 'Fidelidade à voz original'), saida, h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((c.semelhanca ?? 0.75) * 100), 'aria-label': 'Fidelidade à voz original', oninput: e => { saida.textContent = e.target.value + '%'; }, onchange: e => E.gravar({ semelhanca: e.target.value / 100 }) }))].filter(Boolean)); };
  pintar(); janela('Ajustes da voz ElevenLabs', caixa).addEventListener('close', mudou);
}
/* Clonar a própria voz: a clonagem rápida, que começa no plano Starter. */
function clonar(k, E, v, salvar, mudou) {
  const { h, janela, avisar } = k;
  const nome = h('input.de.largo', { type: 'text', maxLength: 60, placeholder: 'Minha voz', 'aria-label': 'Nome da voz' });
  const quais = h('small', null, 'Nenhuma gravação escolhida'), arqs = h('input', { type: 'file', hidden: true, accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac', multiple: true, 'aria-label': 'Gravações', onchange: () => { quais.textContent = [...arqs.files].map(a => a.name).join(', ') || 'Nenhuma gravação escolhida'; } });
  const envio = h('div.vz-envio', null, h('button.bt', { type: 'button', onclick: () => arqs.click() }, k.ic('enviar'), h('span', null, 'Escolher gravações')), quais, arqs);
  const limpar = h('input', { type: 'checkbox' }), minha = h('input', { type: 'checkbox' }), falha = h('p.falha', { hidden: true }), ir = h('button.bt.forte', { type: 'submit' }, 'Clonar a voz');
  const errar = t => { falha.textContent = t; falha.hidden = false; };
  const d = janela('Clonar a sua voz', h('form.form.vz-clone', { async onsubmit(e) { e.preventDefault(); falha.hidden = true; const lista = [...arqs.files];
      if (!lista.length) return errar('Escolha pelo menos uma gravação.');
      if (lista.reduce((t, a) => t + a.size, 0) > 20 * 1024 * 1024) return errar('As gravações passam de 20 MB juntas. Um ou dois minutos bastam.');
      if (!minha.checked) return errar('Marque que a voz é sua ou que você tem autorização.');
      const f = new FormData(); f.append('name', nome.value.trim() || 'Minha voz'); f.append('remove_background_noise', limpar.checked ? 'true' : 'false'); for (const a of lista) f.append('files', a, a.name);
      ir.disabled = true; ir.textContent = 'Enviando';
      try { const r = await E.clonar(f); if (r.voz) { v.voz = r.voz; salvar(); } d.close(); mudou(); avisar(r.verificar ? 'Voz criada. A ElevenLabs pede uma confirmação no site antes de ela falar.' : 'Voz clonada e escolhida para o chat.'); }
      catch (x) { errar(x.message); ir.disabled = false; ir.textContent = 'Clonar a voz'; } } },
    h('p.dica', null, 'Grave de 30 segundos a 2 minutos falando normalmente, num lugar quieto, sem música. O Gravador de Som do Windows serve.'), nome, envio,
    h('label.vz-marca', null, limpar, 'Tirar ruído de fundo (só se a gravação tiver ruído)'), h('label.vz-marca', null, minha, 'É a minha voz, ou tenho autorização de quem é.'), h('p.dica', null, 'As gravações são enviadas para a ElevenLabs e a voz fica na sua conta de lá, onde você também pode apagar.'), falha, ir));
}

/* ---------- Sons: criar um efeito sonoro e falas com as mesmas vozes ---------- */
const IDEIAS = ['Buzina de estádio', 'Plateia rindo alto', 'Moedas caindo num balde', 'Tambor de suspense', 'Vitória de videogame antigo', 'Trovão bem perto'];
/* Uma frase dita por uma voz, guardada em Meus sons como qualquer outro som. */
function somFalado(k, Voz, { usar, enviar }) {
  const { h, ic, botao, avisar, janela } = k; let voz = Voz.ler().voz || '', ouvindo = 0, feitos = [];
  const texto = h('textarea', { rows: 2, maxLength: 300, placeholder: 'O que a voz vai dizer. Ex.: chegou presente, muito obrigado', 'aria-label': 'O que a voz vai dizer', oninput: () => { ouvir.disabled = guardar.disabled = !texto.value.trim(); } }), nome = h('input.de.largo', { type: 'text', maxLength: 60, placeholder: 'Nome do som (opcional)', 'aria-label': 'Nome do som falado' }), falha = h('p.falha', { role: 'status', hidden: true }), qual = h('span.vz-que'), lista = h('div.meus-sons');
  const dizer = t => { falha.textContent = t || ''; falha.hidden = !t; }, pintarVoz = () => qual.replaceChildren(h('b', null, nomeVoz(voz)), h('small', null, voz ? origemVoz(voz) : 'A voz em português que estiver pronta')), jeito = () => { const c = Voz.ler(); return { texto: texto.value.trim(), voz, velocidade: c.velocidade, tom: c.tom }; };
  const rotulo = (b, t, i) => { b.querySelector('span').textContent = t; if (i) b.querySelector('.ic').replaceWith(ic(i)); };
  const ouvir = botao('Ouvir', 'tocar', async () => { dizer(); if (ouvindo) { ouvindo = 0; rotulo(ouvir, 'Ouvir', 'tocar'); return Voz.parar(); } const eu = ouvindo = Date.now(); rotulo(ouvir, 'Parar', 'parar'); try { await Voz.ouvir({ ...jeito(), efeito: '', volume: 80 }); } catch (e) { dizer(e.message); } if (ouvindo === eu) { ouvindo = 0; rotulo(ouvir, 'Ouvir', 'tocar'); } });
  const guardar = botao('Guardar em Meus sons', 'mais', async () => { dizer(); guardar.disabled = true; rotulo(guardar, 'Guardando'); try { const j = jeito(), dados = await Voz.audio(j), n = (nome.value.trim() || j.texto.replace(/\([^)]*\)/g, '')).replace(/[\\/:*?"<>|.,;!]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Fala', s = await enviar(new File([dados], n + '.wav', { type: 'audio/wav' })); feitos = [s, ...feitos]; lista.replaceChildren(...feitos.map(x => usar(x))); nome.value = ''; avisar(`${s.nome} está em Meus sons.`); } catch (e) { dizer(e.message); } guardar.disabled = !texto.value.trim(); rotulo(guardar, 'Guardar em Meus sons'); }, '.forte');
  ouvir.disabled = guardar.disabled = true; pintarVoz();
  return h('section.cartao.form', null, h('h2', null, 'Som falado'), h('p.dica', null, 'Escreva uma frase e escolha a voz. Ela vira um som em Meus sons e serve em presente, alerta e mesa.'), texto, h('div.vz-atual', null, qual, botao('Escolher voz', 'voz', () => catalogoVozes({ h, ic, janela, avisar, botao, num: n => Number(n).toLocaleString('pt-BR') }, Voz, { atual: voz, titulo: 'Voz do som', abrirEm: 'gratis', escolher: x => { voz = x; pintarVoz(); }, irConectar: () => { location.hash = '#/voz'; } }))), nome, falha, h('div.vz-acoes', null, ouvir, guardar), lista);
}
export function criarSons(k, Voz, { usar, novaFala, enviar }) {
  const { h, ic, botao, avisar } = k, E = Voz.eleven, caixa = h('div.criar');
  let feitos = [], segundos = 0, chaveTela;
  const texto = h('textarea', { rows: 3, maxLength: 450, placeholder: 'Descreva o som. Ex.: plateia gritando gol num estádio lotado', 'aria-label': 'Descrição do som' }), nome = h('input.de.largo', { type: 'text', maxLength: 60, placeholder: 'Nome do som (opcional)', 'aria-label': 'Nome do som' }), falha = h('p.falha', { role: 'status', hidden: true });
  const pintarFeitos = () => lista.replaceChildren(...feitos.map(s => usar(s)));
  const lista = h('div.meus-sons');
  const falado = Voz.audio && enviar && somFalado(k, Voz, { usar, enviar });
  const ir = botao('Criar som', 'estrela', async () => { const t = texto.value.trim(); if (!t) return texto.focus(); falha.hidden = true; ir.disabled = true; ir.querySelector('span').textContent = 'Criando';
    try { const s = await E.som({ texto: t, ...(segundos && { segundos }), ...(nome.value.trim() && { nome: nome.value.trim() }) }); feitos = [s, ...feitos]; nome.value = ''; pintarFeitos(); }
    catch (e) { falha.textContent = e.message; falha.hidden = false; } ir.disabled = false; ir.querySelector('span').textContent = 'Criar som'; }, '.forte');
  const dura = h('div.troca', { role: 'group', 'aria-label': 'Duração' }, [[0, 'Automática'], [2, '2 s'], [5, '5 s'], [10, '10 s'], [20, '20 s']].map(([x, n]) => h('button', { type: 'button', 'aria-pressed': x === segundos, onclick() { segundos = x; dura.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); } }, n)));
  const pintar = () => { const nova = E ? String(ligada(E)) : 'sem'; if (nova === chaveTela) return; chaveTela = nova;
    const fala = h('section.cartao.form', null, h('h2', null, 'Botão de fala na mesa'), h('p.dica', null, 'Um botão da mesa de som que fala uma frase na hora, com a voz que você quiser.'), h('div.vz-acoes', null, botao('Criar botão de fala', 'voz', novaFala, '.forte')));
    const efeito = !E ? null : ligada(E) ? h('section.cartao.form', null, h('h2', null, 'Efeito sonoro'), h('p.dica', null, 'Escreva o que quer ouvir e a ElevenLabs cria o som. Ele fica em Meus sons e serve em presente, alerta e mesa. Cada criação gasta créditos.'), texto,
        h('div.fichas', null, IDEIAS.map(n => h('button', { type: 'button', onclick() { texto.value = n; texto.focus(); } }, n))), h('div.campo.quebra', null, h('span', null, 'Duração'), dura), nome, falha, h('div.vz-acoes', null, ir), lista)
      : h('section.cartao.form', null, h('h2', null, 'Efeito sonoro'), h('p.dica', null, 'A ElevenLabs cria o som a partir de uma descrição. Para usar, conecte a sua conta.'), h('div.vz-acoes', null, h('a.bt.forte', { href: '#/voz' }, ic('link'), h('span', null, 'Conectar em Voz do chat'))));
    caixa.replaceChildren(...[falado, efeito, fala].filter(Boolean)); };
  pintar(); const larga = Voz.escutar(() => { if (!caixa.isConnected) return caixa._foi && larga(); pintar(); }); requestAnimationFrame(() => { caixa._foi = 1; });
  return caixa;
}
