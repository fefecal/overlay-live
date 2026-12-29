/* A ElevenLabs com a conta ligada: voz escolhida, catálogo, plano, modelo e jeito da voz.
   E é Voz.eleven: {ler, gravar, agora, minhas, catalogo, usar, abrirSite}. */
const PLANOS = [['free', 'Grátis', 'US$ 0', '10 mil'], ['starter', 'Starter', 'US$ 6', '75 mil'], ['creator', 'Creator', 'US$ 22', '275 mil'], ['pro', 'Pro', 'US$ 99', '1,2 milhão'], ['scale', 'Scale', 'US$ 299', '3,7 milhões'], ['business', 'Business', 'US$ 990', '12 milhões']];
const FILTROS = [['language', 'Idioma', [['pt', 'Português'], ['en', 'Inglês'], ['es', 'Espanhol'], ['', 'Todos']]], ['accent', 'Sotaque', [['', 'Todos'], ['brazilian', 'Brasileiro']]], ['gender', 'Gênero', [['', 'Todos'], ['female', 'Feminina'], ['male', 'Masculina']]], ['age', 'Idade', [['', 'Todas'], ['young', 'Jovem'], ['middle_aged', 'Adulta'], ['old', 'Idosa']]], ['use_cases', 'Uso', [['', 'Todos'], ['conversational', 'Conversa'], ['social_media', 'Redes sociais'], ['characters_animation', 'Personagens'], ['narrative_story', 'Narração'], ['entertainment_tv', 'Entretenimento']]], ['category', 'Qualidade', [['', 'Todas'], ['professional', 'Profissional'], ['high_quality', 'Alta qualidade'], ['famous', 'Famosas']]], ['include_custom_rates', 'Preço', [['', 'Todos'], ['false', 'Sem custo extra']]], ['sort', 'Ordem', [['trending', 'Em alta'], ['usage_character_count_1y', 'Mais usadas'], ['cloned_by_count', 'Mais salvas'], ['created_date', 'Novas']]]];
const PALAVRA = { female: 'Feminina', male: 'Masculina', young: 'jovem', middle_aged: 'adulta', old: 'idosa', brazilian: 'brasileiro', portuguese: 'de Portugal', pt: 'Português', en: 'Inglês', es: 'Espanhol' };
const dizer = x => PALAVRA[x] || x || '';
const nomeApp = n => 'ElevenLabs ' + n;
let filtro = { language: 'pt', sort: 'trending' };

export function painelEleven(k, E, v, salvar, mudou) {
  const { h, botao, chave, num } = k, c = E.ler(), s = E.agora, modelos = s.modelos || [], atual = modelos.find(m => m.id === s.modelo), gratis = s.plano === 'free';
  const minha = /^ElevenLabs /.test(v.voz || ''), quantas = Math.round(100 * (atual?.custo ?? 1));
  const voz = h('div.el-atual', null, h('span', null, h('small', null, 'Voz do chat'), h('b', null, minha ? v.voz.slice(11) : 'Nenhuma voz da ElevenLabs escolhida')), h('button.bt.forte', { type: 'button', onclick: () => catalogo(k, E, v, salvar, mudou) }, 'Escolher no catálogo'));
  const resta = Math.max(0, s.limite - s.usadas), plano = PLANOS.find(p => p[0] === s.plano);
  const conta = s.limite > 0 && h('div.ia-anda', null, h('b', null, `Plano ${plano?.[1] || s.plano || 'da conta'}: restam ${num(resta)} créditos`), h('span.ia-mb', null, `${num(s.usadas)} de ${num(s.limite)} usados`), h('div.ia-barra', null, h('i', { style: `transform:scaleX(${Math.min(1, s.usadas / s.limite)})` })),
    s.renova > 0 && h('small.dica', null, 'Volta a zero em ' + new Date(s.renova * 1000).toLocaleDateString('pt-BR')));
  const aviso = gratis && h('p.falha', null, 'No plano grátis, as vozes do catálogo não falam pelo app, e as vozes de fábrica da ElevenLabs acabam em 31/12/2026. Para continuar, é preciso um plano pago.');
  const planos = h('details.el-mais', null, h('summary', null, 'Ver os planos'), h('table.el-planos', null, h('tbody', null, PLANOS.map(([id, nome, preco, letras]) => h('tr' + (id === s.plano ? '.meu' : ''), null, h('th', null, nome), h('td', null, preco + ' por mês'), h('td', null, letras + ' letras'))))), h('p.dica', null, 'Preços do site em 29/12/2026, sem imposto. As letras valem para os modelos completos; nos econômicos rendem o dobro. Uso em live com presentes pede plano pago. '), botao('Conferir no site', 'externo', () => E.abrirSite('eleven_precos').catch(e => k.avisar(e.message))));
  const opcao = (lista, valor, por, nome) => h('div.troca.el-quebra', { role: 'group', 'aria-label': nome }, lista.map(([x, n]) => h('button', { type: 'button', 'aria-pressed': x === valor, onclick: () => por(x) }, n)));
  const modelo = h('div.campo.larga', null, h('span', null, 'Modelo', h('small', null, atual ? `${atual.nome}: cerca de ${quantas} créditos a cada 100 letras. ${atual.obedece ? 'Entende (risada), (sussurro), (sirene) e outras marcas.' : 'Não entende marcas: a risada é gravada.'}` : 'O app escolhe o melhor da conta.')),
    modelos.length > 0 && opcao([['', 'Automático'], ...modelos.map(m => [m.id, `${m.nome.replace(/^Eleven /, '')} · ${String(m.custo).replace('.', ',')}×`])], c.modelo || '', x => E.gravar({ modelo: x }), 'Modelo'));
  const economico = !c.modelo && h('div.campo', null, h('span', null, 'Gastar menos', h('small', null, 'Usa o modelo rápido, que gasta cerca da metade.')), chave(c.economico, x => E.gravar({ economico: x }), 'Gastar menos'));
  const jeito = h('div.campo.larga', null, h('span', null, 'Como a voz se comporta'), opcao([[0, 'Solta'], [0.5, 'Natural'], [1, 'Firme']], c.estabilidade ?? 0.5, x => E.gravar({ estabilidade: x }), 'Como a voz se comporta'));
  const saida = h('output', null, Math.round((c.semelhanca ?? 0.75) * 100) + '%'), igual = h('div.campo.larga', null, h('span', null, 'Fidelidade à voz original'), saida, h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round((c.semelhanca ?? 0.75) * 100), 'aria-label': 'Fidelidade à voz original', oninput: e => { saida.textContent = e.target.value + '%'; }, onchange: e => E.gravar({ semelhanca: e.target.value / 100 }) }));
  return [voz, aviso, conta, planos, clonagem(k, E, v, salvar, mudou), modelo, economico, jeito, igual].filter(Boolean);
}

/* Clonar a própria voz: a clonagem rápida da ElevenLabs, que começa no plano Starter. */
function clonagem(k, E, v, salvar, mudou) {
  const { h, botao, janela, avisar } = k, s = E.agora, pode = s.clona ?? (s.plano !== 'free');
  const abrir = () => {
    const nome = h('input.de.largo', { type: 'text', maxLength: 60, placeholder: 'Minha voz', 'aria-label': 'Nome da voz' });
    const arqs = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.flac', multiple: true, 'aria-label': 'Gravações' });
    const limpar = h('input', { type: 'checkbox' }), minha = h('input', { type: 'checkbox' }), falha = h('p.falha', { hidden: true }), ir = h('button.bt.forte', { type: 'submit' }, 'Clonar a voz');
    const errar = t => { falha.textContent = t; falha.hidden = false; };
    const d = janela('Clonar a sua voz', h('form.form.el-clone', { async onsubmit(e) { e.preventDefault(); falha.hidden = true; const lista = [...arqs.files];
        if (!lista.length) return errar('Escolha pelo menos uma gravação.');
        if (lista.reduce((t, a) => t + a.size, 0) > 20 * 1024 * 1024) return errar('As gravações passam de 20 MB juntas. Um ou dois minutos bastam.');
        if (!minha.checked) return errar('Marque que a voz é sua ou que você tem autorização.');
        const f = new FormData(); f.append('name', nome.value.trim() || 'Minha voz'); f.append('remove_background_noise', limpar.checked ? 'true' : 'false'); for (const a of lista) f.append('files', a, a.name);
        ir.disabled = true; ir.textContent = 'Enviando';
        try { const r = await E.clonar(f); if (r.voz) { v.voz = r.voz; salvar(); } d.close(); mudou(); avisar(r.verificar ? 'Voz criada. A ElevenLabs pede uma confirmação no site antes de ela falar.' : 'Voz clonada e escolhida para o chat.'); }
        catch (x) { errar(x.message); ir.disabled = false; ir.textContent = 'Clonar a voz'; } } },
      h('p.dica', null, 'Grave de 30 segundos a 2 minutos falando normalmente, num lugar quieto, sem música. O Gravador de Som do Windows serve.'), nome, arqs,
      h('label.el-marca', null, limpar, 'Tirar ruído de fundo (só se a gravação tiver ruído)'), h('label.el-marca', null, minha, 'É a minha voz, ou tenho autorização de quem é.'), h('p.dica', null, 'As gravações são enviadas para a ElevenLabs e a voz fica na sua conta de lá, onde você também pode apagar.'), falha, ir));
  };
  return h('div.campo', null, h('span', null, 'Sua própria voz', h('small', null, pode ? 'Clone com uma gravação curta e use no chat como as outras.' : 'Clonar pede plano pago, a partir do Starter (US$ 6 por mês).')), pode ? h('button.bt', { type: 'button', onclick: abrir }, 'Clonar minha voz') : botao('Ver os planos', 'externo', () => E.abrirSite('eleven_precos').catch(e => avisar(e.message))));
}

function catalogo(k, E, v, salvar, mudou) {
  const { h, ic, janela, avisar, num } = k;
  let aba = 'explorar', busca = '', pagina = 0, lista = [], mais = false, erro = '', indo = false, vez = 0, som = null, tocando = '';
  const conta = () => E.ler(), gratis = () => E.agora.plano === 'free';
  const calar = () => { som?.pause(); som = null; tocando = ''; };
  const ouvir = x => { const era = tocando === x.id; calar(); if (!era) { if (!x.previa) return avisar('Essa voz não tem amostra.'); tocando = x.id; som = new Audio(x.previa); som.onended = () => { tocando = ''; pintar(); }; som.play().catch(() => { calar(); avisar('Não deu para tocar a amostra.'); pintar(); }); } pintar(); };
  const favorita = x => (conta().favoritas || []).some(f => f.id === x.id);
  const marcar = x => { const antes = conta().favoritas || []; E.gravar({ favoritas: favorita(x) ? antes.filter(f => f.id !== x.id) : [x, ...antes] }); pintar(); };
  const escolher = async (x, b) => { b.disabled = true; b.textContent = 'Escolhendo'; try { const nome = x.voz || (await E.usar(x)).voz; v.voz = nome; salvar(); E.gravar({ recentes: [{ ...x, voz: nome }, ...(conta().recentes || []).filter(r => r.id !== x.id)].slice(0, 12) }); d.close(); mudou(); avisar('Voz escolhida: ' + nome.replace(/^ElevenLabs /, '')); } catch (e) { avisar(e.message); pintar(); } };
  const linha = x => { const eleita = v.voz === (x.voz || nomeApp(x.nome)), presa = !x.conta && gratis(), custo = x.custo > 1 ? `${String(x.custo).replace('.', ',')}× créditos` : '';
    const b = h('button.bt' + (eleita ? '' : '.forte'), { type: 'button', disabled: eleita || presa, onclick: () => escolher(x, b) }, eleita ? 'Ativa' : presa ? 'Plano pago' : 'Escolher');
    return h('li' + (eleita ? '.eleita' : ''), null, h('button.toque' + (tocando === x.id ? '.toca' : ''), { type: 'button', 'aria-label': (tocando === x.id ? 'Parar ' : 'Ouvir ') + x.nome, onclick: () => ouvir(x) }, ic('tocar'), ic('parar')),
      h('span.el-que', null, h('b', null, x.nome), h('small', null, [dizer(x.genero), dizer(x.idade), dizer(x.lingua), dizer(x.sotaque), x.usos > 0 && num(x.usos) + ' pessoas salvaram'].filter(Boolean).join(' · '))),
      custo && h('span.el-selo', null, custo), x.gratis === false && h('span.el-selo', null, 'Só plano pago'),
      h('button.el-fav', { type: 'button', 'aria-pressed': favorita(x), 'aria-label': 'Favorita: ' + x.nome, title: 'Favorita', onclick: () => marcar(x) }, favorita(x) ? '♥' : '♡'), b); };
  const corpoLista = h('div.el-lista'), filtros = h('div.el-filtros'), abas = h('div.troca', { role: 'group', 'aria-label': 'Onde procurar' });
  const pintar = () => { abas.replaceChildren(...[['explorar', 'Explorar'], ['minhas', 'Minhas'], ['favoritas', 'Favoritas'], ['recentes', 'Recentes']].map(([a, n]) => h('button', { type: 'button', 'aria-pressed': a === aba, onclick: () => trocar(a) }, n)));
    filtros.hidden = aba !== 'explorar';
    const itens = aba === 'favoritas' ? conta().favoritas || [] : aba === 'recentes' ? conta().recentes || [] : lista, vistos = aba === 'explorar' ? itens : itens.filter(x => x.nome.toLowerCase().includes(busca.toLowerCase()));
    corpoLista.replaceChildren(...[erro && h('p.falha', null, erro), vistos.length > 0 && h('ul', null, vistos.map(linha)), !vistos.length && !erro && h('p.nada', null, indo ? 'Procurando vozes' : aba === 'favoritas' ? 'Toque no coração de uma voz para guardar aqui.' : aba === 'recentes' ? 'As vozes que você escolher aparecem aqui.' : 'Nenhuma voz com esses filtros.'), aba === 'explorar' && mais && h('button.bt', { type: 'button', disabled: indo, onclick: () => { pagina++; procurar(true); } }, indo ? 'Carregando' : 'Carregar mais')].filter(Boolean)); };
  const procurar = async soma => { const minhaVez = ++vez, onde = aba; indo = true; erro = ''; if (!soma) { pagina = 0; lista = []; mais = false; } pintar();
    try { if (onde === 'minhas') { const r = await E.minhas(); if (minhaVez !== vez) return; lista = r.filter(x => x.nome.toLowerCase().includes(busca.toLowerCase())); }
      else { const r = await E.catalogo({ ...filtro, search: busca, page: String(pagina) }); if (minhaVez !== vez) return; lista = soma ? lista.concat(r.vozes) : r.vozes; mais = r.mais; } }
    catch (e) { if (minhaVez !== vez) return; erro = e.message; } indo = false; pintar(); };
  const trocar = a => { aba = a; calar(); if (a === 'explorar' || a === 'minhas') procurar(); else { vez++; erro = ''; pintar(); } };
  filtros.replaceChildren(...FILTROS.map(([id, nome, itens]) => { const g = h('div.el-filtro', null, h('small', null, nome), itens.map(([x, n]) => h('button', { type: 'button', 'aria-pressed': (filtro[id] || '') === x, onclick() { filtro = { ...filtro, [id]: x }; g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === this)); procurar(); } }, n))); return g; }));
  let espera; const campo = h('input.de.largo', { type: 'search', placeholder: 'Buscar vozes', 'aria-label': 'Buscar vozes', oninput: () => { busca = campo.value.trim(); clearTimeout(espera); espera = setTimeout(() => aba === 'explorar' || aba === 'minhas' ? procurar() : pintar(), 400); } });
  const d = janela('Escolha uma voz', h('div.el-corpo', null, h('div.el-topo', null, abas, campo), h('div.el-meio', null, filtros, corpoLista)), '.larga.catalogo');
  d.addEventListener('close', () => { calar(); clearTimeout(espera); vez++; });
  trocar('explorar');
}
