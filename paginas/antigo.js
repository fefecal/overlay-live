/* Painel: mostra e edita a configuração do motor (Motor) e desenha o palco (Overlay). */
(() => {
  const { h, arte, num, relogio, limitar, nomePresente, foto } = Overlay.util, { PRESENTES, PECAS, estado: S } = Overlay;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], C = () => Motor.config, cena = Motor.config.cena; // o mesmo objeto que o palco usa; a ligação atualiza por dentro
  const doCatalogo = p => Motor.presentes.find(x => x.nome === p), presente = (p, tema, url) => Overlay.util.presente(p, tema, url || doCatalogo(p)?.imagem);
  const TEMAS = { brisa: ['Brisa', 'Roseta de prêmio, leve e clara'], seda: ['Seda', 'Agulha, fio e manto escarlate'], fliperama: ['Fliperama', 'Tela de novo recorde'], recorte: ['Recorte', 'Papel colado, fita e tesoura'], meu: ['Meu tema', 'Do seu jeito'] };

  /* ---------- Ícones ---------- */
  const IC = {
    voz2: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6', sons: 'M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', lua: 'M20 14A8.500 8.500 0 1 1 10 4a7 7 0 0 0 10 10z', sol: 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19', perfil: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5', abrir: 'M7 10l5 5 5-5', duplicar: 'M8 8h12v12H8zM16 8V4H4v12h4',
    outros: 'M13 2 4 14h7l-1 8 9-12h-7z', enquete: 'M5 20v-8M12 20V4M19 20v-5', pontos: 'M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z',
    presente: 'M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6C9 6 7 5 7 3.500S10 2 12 6c2-4 5-4 5-2.500S15 6 12 6', seguidor: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-5 3-7 7-7s7 2 7 7M19 7v6M16 10h6', curtidas: 'M12 20C5 15 3 12 3 8.500 3 4 9 3 12 7.500 15 3 21 4 21 8.500 21 12 19 15 12 20z',
    chat: 'M4 4h16v12H11l-5 4v-4H4zM8 9h8M8 12h5', meta: 'M5 21V4M5 4h13l-3 4 3 4H5', top: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3 5M17 6h3c0 4-1 5-3 5M12 14v4M8 20h8', webcam: 'M3 6h12v12H3zM15 11l6-4v10l-6-4',
    roleta: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9', batalha: 'M4 4l12 12M20 4 8 16M13 19l6-6M11 19l-6-6M17 17l3 3M7 17l-3 3', maratona: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l3 2M9 2h6',
    ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', pular: 'M5 5l9 7-9 7zM18 5v14', repetir: 'M4 12a8 8 0 1 0 3-6.200M7 2v4h4', compacto: 'M3 4h18v16H3zM14 4v16', expandir: 'M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6',
    pausar: 'M8 5v14M16 5v14', tocar: 'M7 4l12 8-12 8z', calar: 'M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6', voz: 'M4 9h4l5-4v14l-5-4H4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11', limpar: 'M3 5h18v12H3zM8 21h8M4 18 20 4', tela: 'M3 5h18v12H3zM8 21h8', ok: 'M5 12.500l4.500 4.500L19 7', copiar: 'M8 8h12v12H8zM16 8V4H4v12h4', mais: 'M12 5v14M5 12h14', lixo: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', voltar: 'M11 5l-7 7 7 7M4 12h16', girar: 'M20 12a8 8 0 1 1-3-6.200M17 2v4h-4', baixar: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  };

  const icone = n => arte(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`);
  const bt = (rotulo, ic, fn, cls = '', extra) => h('button.bt' + cls, { type: 'button', onclick: fn, ...extra }, ic && icone(ic), rotulo);
  const mimo = (ev, cls) => ev.tipo === 'seguir' ? arte(Arte.presente('seguir', cena.tema)) : presente(ev.presente, cena.tema, ev.imagem);
  $$('[data-icone]').forEach(b => b.prepend(icone(b.dataset.icone)));

  /* ---------- Campos genéricos ---------- */
  const seg = (alvo, nome, ops, val, fn) => alvo.replaceChildren(...ops.map(([v, r]) => h('label', null, h('input', { type: 'radio', name: nome, checked: v === val, onchange: () => fn(v) }), h('span', null, r))));
  let uid = 0;
  const campoSeg = (rotulo, ops, val, fn) => { const d = h('div.seg', { role: 'radiogroup', 'aria-label': rotulo }); seg(d, 's' + ++uid, ops, val, fn); return h('div.campo', null, h('span.rot', null, rotulo), d); };
  const selecao = (ops, val, fn, rotulo) => { const s = h('select', { 'aria-label': rotulo, onchange: () => fn(s.value) }, ops.map(([v, r]) => h('option', { value: v }, r))); s.value = val; return s; };
  const campoSel = (rotulo, ops, val, fn) => h('div.campo', null, h('span.rot', null, rotulo), selecao(ops, val, fn, rotulo));
  const campoTexto = (rotulo, val, fn, extra) => h('label.campo', null, h('span.rot', null, rotulo), h('input', { type: 'text', value: val, maxLength: 24, oninput: e => fn(e.target.value), ...extra }));
  const campoNum = (rotulo, val, fn, min = 1, max = 9999999) => h('label.campo', null, h('span.rot', null, rotulo), h('input', { type: 'number', value: val, min, max, oninput: e => { const v = +e.target.value; if (v >= min) fn(Math.min(v, max)); } }));
  const chave = (rotulo, val, fn, extra) => h('label.chave', null, h('span', null, rotulo), h('input', { type: 'checkbox', role: 'switch', checked: val, onchange: e => fn(e.target.checked), ...extra }));
  const faixa = (rotulo, val, min, max, passo, mostra, fn) => { const o = h('output', null, mostra(val)); return h('label.campo', null, h('span.rot', null, rotulo, o), h('input', { type: 'range', min, max, step: passo, value: val, oninput: e => { o.textContent = mostra(+e.target.value); fn(+e.target.value); } })); };

  /* ---------- Navegação ---------- */
  let estreito = false, tela = 'preparar', anterior = 'preparar', relogioVivo, idRecado;
  const palcoEl = $('#palco');
  function ir(t) {
    if (tela === t && (t === 'temas' || t === 'ajustes')) t = anterior;
    if (['preparar', 'aovivo', 'depois'].includes(tela)) anterior = tela;
    tela = t; document.body.dataset.tela = t;
    $$('.tela').forEach(m => m.hidden = m.id !== t);
    $$('[data-ir]').forEach(b => b.dataset.ir === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    const casa = t === 'aovivo' ? $('#palcoVivo') : $('#casaPalco'); if (palcoEl.parentNode !== casa) casa.append(palcoEl); // um palco só, que muda de lugar
    palcoEl.inert = t === 'aovivo'; clearInterval(relogioVivo);
    if (t === 'aovivo' || t === 'compacto') { relogioVivo = setInterval(pintarPlacar, 1000); pintarVivo(); }
    if (t === 'temas') montarTemas(); else soltarTemas();
    if (t === 'preparar') montarAjuste(); else soltarGaleria();
    if (t === 'depois') montarDepois(true);
    if (t === 'ajustes') montarAjustes();
    if ((t === 'compacto') !== estreito) { estreito = !estreito; window.ipc?.postMessage(estreito ? 'compacto' : 'completo'); }
    scrollTo(0, 0);
  }
  $$('[data-ir]').forEach(b => b.addEventListener('click', () => ir(b.dataset.ir)));
  $('#entrar').onclick = () => { if (!C().usuario) { ir('ajustes'); $('#ajustes input').focus(); return recado('Digite o @ do seu canal primeiro.'); } if (['desligado', 'erro', 'fora_do_ar'].includes(S.conexao.estado)) Motor.conectar(C().usuario); ir('aovivo'); }; $('#irCompacto').onclick = () => ir('compacto'); $('#sairCompacto').onclick = () => ir('aovivo');
  $('#encerrar').onclick = () => ir('depois');
  const recado = s => { const r = $('#recado'); r.textContent = s; r.classList.add('on'); clearTimeout(idRecado); idRecado = setTimeout(() => r.classList.remove('on'), 2600); };

  /* ---------- Palco: seleção, arrasto e teclado ---------- */
  let sel = 'presente';
  const salvar = () => Motor.guardar('cena', cena);
  const palco = Overlay.montar(palcoEl, cena, {
    dono: true, exemplo: true,
    aoCriar(id, n) {
      n.tabIndex = 0; n.setAttribute('role', 'button'); n.setAttribute('aria-label', `${PECAS[id].nome}: selecionar e mover`); n.classList.toggle('selecionada', id === sel);
      n.onfocus = () => id !== sel && selecionar(id);
      n.onpointerdown = e => {
        e.preventDefault(); n.focus({ preventScroll: true }); n.setPointerCapture(e.pointerId);
        const [x, y] = cena.pecas[id][cena.formato], k = palco.escala(), sx = e.clientX, sy = e.clientY; let mexeu = false;
        n.onpointermove = m => { const dx = (m.clientX - sx) / k, dy = (m.clientY - sy) / k; if (!mexeu && Math.hypot(dx, dy) < 4) return; mexeu = true; palcoEl.classList.add('arrastando'); n.classList.add('arrastando'); mover(id, x + dx, y + dy); };
        n.onpointerup = n.onpointercancel = () => { n.onpointermove = null; palcoEl.classList.remove('arrastando'); n.classList.remove('arrastando'); if (mexeu) salvar(); };
      };
      n.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const q = e.shiftKey ? 20 : 4, [x, y] = cena.pecas[id][cena.formato]; mover(id, x + d[0] * q, y + d[1] * q); salvar(); };
    },
  });
  function mover(id, x, y) {
    const n = palco.nos[id], [W, H] = cena.formato === 'h' ? [960, 540] : [360, 640];
    cena.pecas[id][cena.formato] = [Math.round(limitar(x, 0, Math.max(0, W - n.offsetWidth))), Math.round(limitar(y, 0, Math.max(0, H - n.offsetHeight)))]; palco.posicionar(id);
  }
  function selecionar(id) {
    sel = id; for (const k in palco.nos) palco.nos[k].classList.toggle('selecionada', k === id);
    $$('#pecas .peca-linha').forEach(l => l.classList.toggle('ativa', l.dataset.id === id)); if (tela === 'preparar') montarAjuste();
  }
  const mudou = (id, secao) => { Motor.guardar(secao || 'cena'); palco.trocar(id); };

  /* ---------- Lista da esquerda: perfil e grupos ---------- */
  const GRUPOS = [['Avisos', ['presente', 'seguidor', 'curtidas', 'outros']], ['Na tela', ['chat', 'meta', 'top', 'webcam']], ['Som', ['voz', 'sons']]];
  const NOME = { voz: 'Voz do chat', sons: 'Sons', outros: 'Outras regras', ...Object.fromEntries(Object.entries(PECAS).map(([k, p]) => [k, p.nome])) };
  const ligada = id => id === 'voz' ? C().voz.ligada : id === 'sons' ? C().local.sons : id === 'outros' ? null : cena.pecas[id].ligada;
  function ligar(id, v) { if (id === 'voz') { C().voz.ligada = v; Motor.guardar('voz'); } else if (id === 'sons') { C().local.sons = v; Motor.guardar('local'); } else { cena.pecas[id].ligada = v; salvar(); palco.trocar(id); } selecionar(id); pintarJogos(); }
  function montarPecas() {
    const nome = h('input', { type: 'text', value: Motor.perfis[Motor.ativo], maxLength: 24, 'aria-label': 'Nome do perfil', onchange: async e => { await Motor.perfil.renomear(e.target.value.trim() || 'Perfil'); montarPecas(); } }), muda = fn => async () => { await fn(); trocouPerfil(); };
    $('#pecas').replaceChildren(h('details.perfil', null, h('summary', null, icone('perfil'), h('span', null, h('small', null, 'Perfil'), h('b', null, Motor.perfis[Motor.ativo])), icone('abrir')),
      h('div.perfil-lista', null, Motor.perfis.map((p, i) => h('button.op' + (i === Motor.ativo ? '.ativa' : ''), { type: 'button', 'aria-pressed': i === Motor.ativo, onclick: muda(() => Motor.perfil.usar(i)) }, p, i === Motor.ativo && icone('ok'))), h('label.campo', null, h('span.rot', null, 'Nome deste perfil'), nome),
        h('div.linha', null, bt('Novo', 'mais', muda(() => Motor.perfil.novo())), bt('Duplicar', 'duplicar', muda(() => Motor.perfil.novo(true))), Motor.perfis.length > 1 && bt('', 'lixo', muda(() => Motor.perfil.apagar()), '.so-icone', { 'aria-label': 'Apagar este perfil' })))),
      ...GRUPOS.map(([g, ids]) => h('section', null, h('h2', null, g), h('ul', null, ids.map(id => h('li.peca-linha' + (id === sel ? '.ativa' : ''), { 'data-id': id }, h('button', { type: 'button', onclick: () => selecionar(id) }, icone(id), NOME[id]),
        ligada(id) !== null && h('label.liga', null, h('input', { type: 'checkbox', role: 'switch', checked: ligada(id), 'aria-label': `Ligar ${NOME[id]}`, onchange: e => ligar(id, e.target.checked) }))))))));
  }
  function trocouPerfil() { iRegra = iOutra = 0; montarPecas(); montarVista(); aplicarTema(); palco.desenhar(); montarAjuste(); pintarPronto(); recado(`Perfil ${Motor.perfis[Motor.ativo]}`); }

  /* ---------- Galeria de estilos: o alerta de verdade, em miniatura e parado ---------- */
  const ESTILOS = { retrato: 'Retrato', faixa: 'Faixa', bilhete: 'Bilhete', surpresa: 'Surpresa' }, CAIXA = { retrato: [[330, 272], [16, 4], 1], faixa: [[340, 280], [10, 88], 1], bilhete: [[290, 239], [19, 92], 1] };
  let vitrine = []; const soltarGaleria = () => { vitrine.forEach(v => v.largar()); vitrine = []; };
  function exemplo(r, estilo) { const seguir = r.gatilho.tipo === 'seguir', p = r.gatilho.presente || 'Rose', [nome, f] = seguir ? ['Téo do Forró', 'teo'] : { Lion: ['Bia Rocha', 'bia'], Galaxy: ['luma.arts', 'luma'], 'Finger Heart': ['caiozera', 'caio'] }[p] || ['Nina', 'nina']; return { id: 'x' + estilo, tipo: seguir ? 'seguir' : 'presente', estilo, tamanho: 'grande', nome, foto: `avatares/${f}.svg`, presente: seguir ? '' : p, quantidade: 1, moedas: seguir ? 0 : PRESENTES[p]?.[1] || 1 }; }
  function galeria(r, al) {
    soltarGaleria();
    const caixas = Object.entries(ESTILOS).map(([e, nome]) => {
      const q = h('div.vitrine'), b = h('button.estilo' + (al.estilo === e ? '.ativo' : ''), { type: 'button', 'aria-pressed': al.estilo === e, onclick: () => { al.estilo = e; Motor.guardar('regras'); montarAjuste(); testarRegra(r); $(`.estilo:nth-child(${Object.keys(ESTILOS).indexOf(e) + 1})`)?.focus({ preventScroll: true }); } }, q, h('span', null, nome));
      if (e === 'surpresa') { q.classList.add('sorte'); ['bilhete', 'faixa', 'retrato'].forEach(x => q.append(vitrineDe(r, x))); return b; }
      q.append(vitrineDe(r, e)); const v = vitrine.at(-1);
      b.onpointerenter = () => { v.cam.classList.remove('parado'); v.op.parado = null; v.alerta({ ...exemplo(r, e), id: 'h' + Date.now() }); };
      b.onpointerleave = () => { v.op.parado = exemplo(r, e); v.desenhar(); };
      return b;
    });
    return h('div.galeria', { role: 'group', 'aria-label': 'Estilo do alerta' }, caixas);
  }
  function vitrineDe(r, e) { const d = h('div.quadro'), [m, pos, tam] = CAIXA[e], p = { ligada: true, v: pos, h: pos, tam }; vitrine.push(Overlay.montar(d, { ...cena, pecas: { presente: p } }, { medidas: m, parado: exemplo(r, e) })); return d; }

  /* ---------- Regra em frase ---------- */
  const catalogo = [], SONS = [['premio', 'fanfarra'], ['sino', 'sino'], ['moeda', 'moeda'], ['papel', 'papel'], ['gota', 'gota'], ['nenhum', 'nenhum som']], VOZES = [];
  async function atualizarListas() { // o catálogo cresce durante a live; os sons, quando a pessoa põe arquivos na pasta
    const [p, s, v] = await Promise.all([Motor.ler('presentes'), Motor.ler('sons'), VOZES.length ? VOZES : Motor.ler('vozes')]);
    Motor.presentes = p || []; const nomes = new Set([...Object.keys(PRESENTES), ...Motor.presentes.map(x => x.nome)]);
    catalogo.splice(0, Infinity, ...[...nomes].map(n => [n, nomePresente(n)]).sort((a, b) => a[1].localeCompare(b[1], 'pt')));
    SONS.splice(6, Infinity, ...(s || []).map(n => [n, n.replace(/\.\w+$/, '')])); if (v !== VOZES) VOZES.splice(0, Infinity, ...(v || []));
  }
  const FALAS = [['', 'nada'], ['Obrigado {nome}', 'o nome'], ['Obrigado {nome} por {quantidade} {presente}', 'o nome e o presente']], QUEM = [['todos', 'qualquer pessoa'], ['seguidores', 'quem me segue'], ['assinantes', 'assinantes'], ['moderadores', 'moderadores']];
  const acao = (r, t) => { let a = r.acoes.find(x => x.tipo === t); if (!a) r.acoes.push(a = t === 'som' ? { tipo: t, som: 'nenhum', volume: 100 } : t === 'alerta' ? { tipo: t, estilo: 'bilhete', tamanho: 'normal', texto: '', segundos: 4 } : { tipo: t, texto: '' }); return a; };
  let iRegra = 0;
  let iOutra = 0;
  const testarRegra = r => r.gatilho.tipo === 'seguir' ? testarSeguidor() : testarPresente(r.gatilho.presente || 'Rose', r);
  function editor(r, i) { // galeria, tempo e a frase com os trechos editáveis
    const al = acao(r, 'alerta'), so = acao(r, 'som'), vz = acao(r, 'voz'), g = () => { Motor.guardar('regras'); montarAjuste(); }, seguir = r.gatilho.tipo === 'seguir';
    const pega = (ops, v, fn, rot) => selecao(ops.some(o => o[0] === v) ? ops : [...ops, [v, v]], v, x => { fn(x); g(); }, rot);
    return [galeria(r, al),
      campoSeg('Tempo na tela', [[7, 'Normal, 7 s'], [4, 'Curto, 4 s']], al.segundos > 4 ? 7 : 4, v => { al.segundos = v; al.tamanho = v > 4 ? 'grande' : 'normal'; Motor.guardar('regras'); }),
      h('p.frase', null, ...(seguir ? ['Quando ', h('b', null, 'alguém seguir'), ', mostrar '] : ['Quando chegar ', pega([['', 'qualquer outro presente'], ...catalogo], r.gatilho.presente, v => { r.gatilho.presente = v; r.nome = v || 'presente'; r.reserva = !v; }, 'Presente'), ' de ', pega(QUEM, r.quem, v => r.quem = v, 'De quem'), ', mostrar ']),
        pega(Object.entries(ESTILOS).map(([k, v]) => [k, v.toLowerCase()]), al.estilo, v => al.estilo = v, 'Estilo'), ', tocar ', pega(SONS, so.som, v => { so.som = v; Overlay.som(v, C().local.volume); }, 'Som'), ' e falar ', pega(seguir ? FALAS.slice(0, 2) : FALAS, vz.texto, v => vz.texto = v, 'Fala'), '.'),
      h('div.linha', null, bt('Testar', 'tocar', () => testarRegra(r)), !seguir && C().regras.filter(x => x.gatilho.tipo === 'presente').length > 1 && bt('Apagar regra', 'lixo', () => { C().regras.splice(C().regras.indexOf(r), 1); iRegra = 0; g(); }))];
  }

  /* Regras que não são de presente nem de seguidor: comando no chat, curtidas, relógio... */
  const GATILHOS = { comentario: ['alguém escrever', { texto: '!oi' }], curtidas: ['a live somar curtidas', { cada: 1000 }], compartilhar: ['alguém compartilhar'], assinar: ['alguém assinar'], entrar: ['alguém entrar'], relogio: ['passar um tempo', { minutos: 15 }] };
  const TEXTO = { comentario: '{comentario}', curtidas: '{curtidas} curtidas!', compartilhar: '', assinar: '', entrar: 'chegou na live', relogio: 'Segue a live!' };
  const semAcao = (r, t) => { r.acoes = r.acoes.filter(a => a.tipo !== t); };
  function outros() {
    const l = C().regras.filter(r => !['presente', 'seguir'].includes(r.gatilho.tipo)), r = l[iOutra] || l[0], g = () => { Motor.guardar('regras'); montarAjuste(); }, so = () => Motor.guardar('regras');
    const nova = () => { C().regras.push({ id: 'r' + Date.now(), nome: 'comentario', ligada: true, reserva: false, quem: 'todos', espera: 5, espera_pessoa: 0, gatilho: { tipo: 'comentario', texto: '!oi' }, acoes: [{ tipo: 'alerta', estilo: 'bilhete', tamanho: 'normal', texto: '{comentario}', segundos: 4 }, { tipo: 'som', som: 'gota', volume: 100 }] }); iOutra = l.length; g(); };
    const abas = h('div.abas', { role: 'group', 'aria-label': 'Regras' }, l.map((x, i) => h('button.aba' + (x === r ? '.ativa' : ''), { type: 'button', 'aria-pressed': x === r, onclick: () => { iOutra = i; montarAjuste(); } }, icone(x.gatilho.tipo === 'relogio' ? 'maratona' : x.gatilho.tipo === 'comentario' ? 'chat' : x.gatilho.tipo === 'curtidas' ? 'curtidas' : 'seguidor'), h('span', null, x.gatilho.texto || GATILHOS[x.gatilho.tipo][0].replace('alguém ', '').replace('a live somar ', '').replace('passar um ', '')))), h('button.aba', { type: 'button', onclick: nova }, icone('mais'), h('span', null, 'Nova')));
    if (!r) return [h('p.nota', null, 'Um comando no chat, um marco de curtidas ou um aviso a cada tantos minutos.'), abas];
    const t = r.gatilho.tipo, al = r.acoes.find(a => a.tipo === 'alerta'), tecla = r.acoes.find(a => a.tipo === 'tecla'), tempo = t === 'relogio', gira = r.acoes.some(a => a.tipo === 'roleta');
    return [abas, campoSel('Quando', Object.entries(GATILHOS).map(([k, v]) => [k, v[0]]), t, v => { r.gatilho = { tipo: v, ...GATILHOS[v][1] }; r.nome = v; if (al) al.texto = TEXTO[v]; g(); }),
      ...(t === 'comentario' ? [campoTexto('A mensagem começa com', r.gatilho.texto, v => { r.gatilho.texto = v; so(); }), campoSel('De quem', QUEM, r.quem, v => { r.quem = v; so(); })] : []),
      ...(t === 'curtidas' ? [campoNum('A cada quantas curtidas', r.gatilho.cada, v => { r.gatilho.cada = v; so(); })] : []), ...(tempo ? [campoNum('A cada quantos minutos', r.gatilho.minutos, v => { r.gatilho.minutos = v; so(); }, 1, 600)] : []),
      campoSel('Mostrar', [['', 'nada'], ...Object.entries(ESTILOS)], al?.estilo || '', v => { if (!v) semAcao(r, 'alerta'); else if (al) al.estilo = v; else r.acoes.push({ tipo: 'alerta', estilo: v, tamanho: 'normal', texto: TEXTO[t], segundos: 4 }); g(); }),
      ...(al && !['compartilhar', 'assinar'].includes(t) ? [campoTexto('Texto', al.texto, v => { al.texto = v; so(); }, { maxLength: 60 })] : []),
      campoSel('Som', SONS, acao(r, 'som').som || 'nenhum', v => { acao(r, 'som').som = v; Overlay.som(v, C().local.volume); so(); }),
      campoTexto('Falar', acao(r, 'voz').texto, v => { acao(r, 'voz').texto = v; so(); }, { maxLength: 100, placeholder: 'Ex.: {nome} chegou!' }),
      chave('Girar a roleta', gira, v => { v ? r.acoes.push({ tipo: 'roleta' }) : semAcao(r, 'roleta'); so(); }),
      ...(C().teclas.ligadas ? [campoTexto('Apertar a tecla', tecla?.tecla || '', v => { semAcao(r, 'tecla'); if (v.trim()) r.acoes.push({ tipo: 'tecla', tecla: v.trim(), ms: 80 }); so(); }, { placeholder: 'Ex.: F5' })] : []),
      ...(tempo ? [] : [campoNum('Esperar entre uma e outra (segundos)', r.espera, v => { r.espera = v; so(); }, 0, 3600)]),
      h('div.linha', null, !tempo && bt('Testar', 'tocar', () => Motor.teste({ tipo: t, nome: 'Nina', foto: 'avatares/nina.svg', texto: t === 'comentario' ? `${r.gatilho.texto} testando` : '', quantidade: 1 })), bt('Apagar regra', 'lixo', () => { C().regras.splice(C().regras.indexOf(r), 1); iOutra = 0; g(); }))];
  }
  function regras() {
    const l = C().regras.filter(r => r.gatilho.tipo === 'presente'), r = l[iRegra] || l[0];
    return [h('div.abas', { role: 'group', 'aria-label': 'Regras' }, l.map((x, i) => h('button.aba' + (x === r ? '.ativa' : ''), { type: 'button', 'aria-pressed': x === r, title: x.gatilho.presente ? nomePresente(x.gatilho.presente) : 'Qualquer outro presente', onclick: () => { iRegra = i; montarAjuste(); } }, x.gatilho.presente ? presente(x.gatilho.presente, cena.tema) : icone('presente'), h('span', null, x.gatilho.presente ? nomePresente(x.gatilho.presente) : 'Outros'))),
      h('button.aba', { type: 'button', onclick: () => { C().regras.push({ ...JSON.parse(JSON.stringify(l[0])), id: 'r' + Date.now(), gatilho: { tipo: 'presente', presente: 'Finger Heart', min_moedas: 0 }, nome: 'Finger Heart', reserva: false }); iRegra = l.length; Motor.guardar('regras'); montarAjuste(); } }, icone('mais'), h('span', null, 'Nova'))), ...editor(r)];
  }

  /* ---------- Ajustes de cada peça ---------- */
  const AJUSTE = {
    presente: regras, outros,
    seguidor: () => editor(C().regras.find(r => r.gatilho.tipo === 'seguir')),
    curtidas: p => [chave('Corações subindo', p.coracoes, v => { p.coracoes = v; salvar(); }), bt('Testar corações', 'tocar', () => Motor.teste({ tipo: 'curtidas', nome: 'Nina', quantidade: 15 }))],
    chat: p => [campoSeg('Mensagens na tela', [[2, '2'], [3, '3'], [4, '4'], [5, '5']], p.max, v => { const d = (v - p.max) * 29; p.max = v; p.v[1] = Math.max(0, p.v[1] - d); p.h[1] = Math.max(0, p.h[1] - d); mudou('chat'); }), chave('Esconder comandos (! e /)', p.esconder, v => { p.esconder = v; mudou('chat'); }), h('p.nota', null, 'No celular, o TikTok já mostra os comentários embaixo. Aqui ficam só os últimos.'), bt('Mensagem de teste', 'tocar', () => Motor.teste({ tipo: 'comentario', nome: 'Téo do Forró', texto: 'testando, tá me ouvindo?' }))],
    meta: () => { const m = C().meta, g = () => { mudou('meta', 'meta'); pintarPronto(); }; return [campoTexto('Título', m.titulo, v => { m.titulo = v; g(); }), campoSeg('Contar', [['moedas', 'Moedas'], ['seguidores', 'Seguidores'], ['curtidas', 'Curtidas']], m.tipo, v => { m.tipo = v; m.alvo = { moedas: 12000, seguidores: 100, curtidas: 20000 }[v]; g(); montarAjuste(); }), campoNum('Chegar em', m.alvo, v => { m.alvo = v; g(); })]; },
    top: p => [chave('Mostrar moedas', p.valores, v => { p.valores = v; mudou('top'); }), h('p.nota', null, 'Os três que mais apoiaram nesta live, com a foto. A ordem muda sozinha.')],
    webcam: p => [campoSeg('Formato', [['quadrado', 'Quadrado'], ['retrato', 'Em pé'], ['paisagem', 'Deitado']], p.forma, v => { p.forma = v; mudou('webcam'); }), h('p.nota', null, 'É só a moldura, com o meio vazado. No OBS, deixe a webcam logo abaixo do overlay.')],
    voz: () => { const v = C().voz, g = k => x => { v[k] = x; Motor.guardar('voz'); }; return [campoSel('Ler o chat de', [['ninguem', 'Ninguém, só os alertas'], ['seguidores', 'Quem me segue'], ['todos', 'Todo mundo']], v.chat, g('chat')), campoTexto('Só mensagens que começam com', v.prefixo, g('prefixo'), { placeholder: 'Ex.: !fala' }), faixa('Volume da voz', v.volume, 0, 100, 5, x => x + '%', g('volume')), faixa('Velocidade', v.velocidade, .7, 1.6, .1, x => x.toFixed(1).replace('.', ',') + 'x', g('velocidade')), ...(VOZES.length ? [campoSel('Voz', [['', 'Automática, em português'], ...VOZES.map(n => [n, n])], v.voz, g('voz'))] : []), bt('Ouvir a voz', 'voz', () => Motor.acao('falar', { texto: 'Bia Rocha disse: boa live!' })), h('p.nota', null, 'São as vozes do Windows. Links e comandos não são lidos.')]; },
    sons: () => { const l = C().local; return [faixa('Volume dos sons', l.volume, 0, 100, 5, x => x + '%', x => { l.volume = x; Motor.guardar('local'); }), h('div.campo', null, h('span.rot', null, 'Toque para ouvir'), h('div.linha', null, SONS.slice(0, 5).map(([k, n]) => bt(n[0].toUpperCase() + n.slice(1), 'tocar', () => { Overlay.som(k, l.volume); testouSom(); })))), SONS.length > 6 && h('div.linha', null, SONS.slice(6).map(([k, n]) => bt(n, 'tocar', () => Overlay.som(k, l.volume)))), h('div.linha', null, bt('Pôr meus sons', 'mais', () => Motor.pedir('sons/abrir')), bt('Atualizar', 'girar', async () => { await atualizarListas(); montarAjuste(); })), h('p.nota', null, 'Coloque arquivos mp3, wav ou ogg na pasta. O som de cada alerta se escolhe na frase da regra.')].filter(Boolean); },
  };
  function montarAjuste() {
    soltarGaleria(); const p = cena.pecas[sel], topo = $('#ajuste').scrollTop;
    $('#ajuste').replaceChildren(h('h1', null, NOME[sel]), ...(p && !p.ligada ? [h('p.nota.desl', null, 'Desligada. ', h('button.elo', { type: 'button', onclick: () => $(`.peca-linha[data-id=${sel}] input`).click() }, 'Ligar no overlay'))] : []), ...AJUSTE[sel](p || {}),
      ...(p ? [faixa('Tamanho', Math.round(p.tam * 100), 60, 150, 2, v => v + '%', v => { p.tam = v / 100; palco.posicionar(sel); const [x, y] = p[cena.formato]; palco.nos[sel] && mover(sel, x, y); salvar(); })] : []));
    $('#ajuste').scrollTop = topo;
  }

  /* ---------- Formato, área coberta e testes ---------- */
  let cobertas = false;
  function montarVista() {
    seg($('#formato'), 'fmt', [['v', 'Celular 9:16'], ['h', 'Tela 16:9']], cena.formato, v => { cena.formato = v; montarVista(); palco.desenhar(); salvar(); });
    document.body.dataset.formato = cena.formato; $('#cobertas').checked = cobertas; $('#lbCobertas').hidden = cena.formato === 'h'; palcoEl.classList.toggle('cobertas', cobertas);
  }
  $('#cobertas').onchange = e => { cobertas = e.target.checked; montarVista(); };
  const TESTES = { Rose: ['Nina', 'boa live!', 5], 'Finger Heart': ['caiozera', 'essa fase é difícil', 1], Galaxy: ['luma.arts', 'pra você não desistir do chefe', 1], Lion: ['Bia Rocha', 'você merece, joga demais!', 1] };
  const ROSTO = { Nina: 'nina', caiozera: 'caio', 'luma.arts': 'luma', 'Bia Rocha': 'bia', 'Téo do Forró': 'teo' }, rosto = nome => ROSTO[nome] && `avatares/${ROSTO[nome]}.svg`;
  const mandarPresente = (nome, p, quantidade) => { const c = doCatalogo(p); return Motor.teste({ tipo: 'presente', nome, foto: rosto(nome), presente: p, imagem: c?.imagem, quantidade, moedas: (PRESENTES[p]?.[1] || c?.moedas || 1) * quantidade }); };
  function testarPresente(p) { const [nome, , quantidade] = TESTES[p] || ['Nina', '', 1]; if (!cena.pecas.presente.ligada) recado('O alerta de presente está desligado.'); else if (S.fila.pausada) recado('Os alertas estão pausados. Este entrou na fila.'); mandarPresente(nome, p, quantidade); }
  function testarSeguidor() { if (!cena.pecas.seguidor.ligada) recado('O aviso de seguidor está desligado.'); Motor.teste({ tipo: 'seguir', nome: 'Téo do Forró', foto: rosto('Téo do Forró') }); }
  const pintarTestes = () => $('#testes').replaceChildren(...Object.entries(PRESENTES).map(([id, p]) => h('button.teste', { type: 'button', onclick: () => testarPresente(id), 'aria-label': `Testar ${p[0]}, ${num(p[1])} moedas` }, presente(id, cena.tema), h('span', null, h('b', null, p[0]), num(p[1])))));

  /* ---------- Pronto para a live ---------- */
  const testouSom = () => { if (!C().local.testado) { C().local.testado = true; Motor.guardar('local'); pintarPronto(); } };
  const ESTADOS = { desligado: 'Desconectado', conectando: 'Conectando...', ao_vivo: 'Ao vivo', fora_do_ar: 'Esperando a live começar', reconectando: 'Voltando...', erro: 'Não conectou' };
  const textoConexao = () => S.conexao.mensagem || ESTADOS[S.conexao.estado] || '';
  function pintarPronto() {
    const m = C().meta, l = C().local, item = (ok, t, sub, ac) => h('div.item' + (ok ? '.ok' : ''), null, h('i.selo', null, ok && icone('ok')), h('div', null, h('b', null, t), h('span', null, sub)), ac || '');
    $('#itens').replaceChildren(item(S.conexao.estado === 'ao_vivo', C().usuario ? '@' + C().usuario : 'Sua conta', textoConexao(), C().usuario ? '' : bt('Escolher', null, () => { ir('ajustes'); $('#ajustes input').focus(); })),
      item(S.fontes.overlays > 0, 'Link no OBS', S.fontes.overlays > 0 ? 'Aberto' : l.link ? 'Copiado, ainda não aberto' : 'Ainda não aberto', bt('Copiar', 'copiar', async () => { let ok = true; try { await navigator.clipboard.writeText(Motor.link); } catch { ok = copiarNaMao(); } if (ok) { l.link = true; Motor.guardar('local'); pintarPronto(); recado('Link copiado. Cole em uma fonte Navegador no OBS.'); } else recado('Não deu para copiar. O link é ' + Motor.link); })),
      item(l.testado, l.testado ? 'Som testado' : 'Som', l.testado ? 'Volume ' + l.volume + '%' : 'Ainda não testado', bt('Ouvir', 'voz', () => { Overlay.som('premio', l.volume); testouSom(); })),
      item(cena.pecas.meta.ligada, 'Meta do dia', `${num(m.alvo)} ${m.tipo}`, bt('Mudar', null, () => { selecionar('meta'); $('#ajuste input')?.focus(); })));
    $('#conta').textContent = C().usuario ? '@' + C().usuario : 'sem conta'; $('.conta').dataset.estado = S.conexao.estado; $('.conta').title = textoConexao();
  }
  function copiarNaMao() { const t = h('textarea', { value: Motor.link }); document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok; }

  /* ---------- Ao vivo ---------- */
  let segurados = new Map();
  const agradecer = ids => { ids.forEach(id => Motor.acao('agradecer', { id })); };
  const falta = ev => !ev.final || S.agradecer.some(a => a.id === ev.id);
  function pintarAgradecer() { $$('.ev.e-presente').forEach(li => li._ev.final && li.classList.toggle('feito', !falta(li._ev))); if (tela === 'depois') montarDepois(); }
  function linhaEvento(ev) {
    const li = h(`li.ev.e-${ev.tipo}${ev.moedas >= 1000 ? '.forte' : ''}${ev.tipo === 'presente' && !falta(ev) ? '.feito' : ''}`, { 'data-ev': ev.id }), p = (...x) => h('p', null, h('b', null, ev.nome), h('span', null, ...x)); li._ev = ev;
    if (ev.tipo === 'presente') { const t = p(`mandou ${ev.quantidade > 1 ? ev.quantidade + 'x ' : ''}${nomePresente(ev.presente)}, ${num(ev.moedas)} ${ev.moedas === 1 ? 'moeda' : 'moedas'}`); if (ev.texto) t.append(h('q', null, ev.texto)); li.append(h('div.par', null, foto(ev.nome, ev.foto), mimo(ev)), t, h('button.bt.agradeci', { type: 'button', onclick: () => agradecer([ev.id]) }, 'Agradeci'), h('span.obrigado', null, icone('ok'), 'Agradecido')); }
    else if (ev.tipo === 'aviso') li.append(icone(ev.nome === 'Roleta' ? 'roleta' : 'batalha'), p(ev.texto));
    else li.append(foto(ev.nome, ev.foto), p({ seguir: 'começou a seguir', compartilhar: 'compartilhou a live', assinar: 'assinou o canal' }[ev.tipo] || ev.texto));
    return li;
  }
  function por(ul, ev, max) { const v = ul.querySelector(`[data-ev="${ev.id}"]`); if (v) return v.replaceWith(linhaEvento(ev)); ul.prepend(linhaEvento(ev)); while (ul.children.length > max) ul.lastChild.remove(); }
  function novoEvento(ev) {
    if (ev.tipo === 'curtidas' || ev.teste) return;
    const f = $('#fluxo'); if (f.matches(':hover') && !f.querySelector(`[data-ev="${ev.id}"]`)) segurados.set(ev.id, ev); else por(f, ev, 60);
    por($('#fluxoMini'), ev, 14);
  }
  $('#fluxo').addEventListener('pointerleave', () => { segurados.forEach(e => por($('#fluxo'), e, 60)); segurados.clear(); }); // a lista não anda enquanto o mouse está nela
  seg($('#filtro'), 'flt', [['tudo', 'Tudo'], ['presente', 'Presentes'], ['comentario', 'Chat'], ['seguir', 'Seguidores']], 'tudo', v => $('#fluxo').dataset.filtro = v);

  const ctl = [['pausar', 'pausada', 'F9', ['Pausar alertas', 'Voltar alertas'], ['pausar', 'tocar']], ['calar', 'muda', 'F10', ['Calar voz', 'Voltar voz'], ['voz', 'calar']], ['limpar', 'limpa', 'F11', ['Limpar tela', 'Mostrar tela'], ['tela', 'limpar']]];
  $$('[data-emergencia]').forEach(d => d.append(...ctl.map(c => h('button', { type: 'button', 'data-ctl': c[0], onclick: () => Motor.acao(c[0]) }))));
  const pintarControles = () => ctl.forEach(c => { const on = !!S.fila[c[1]]; $$(`[data-ctl=${c[0]}]`).forEach(b => { if (b._on === on) return; b._on = on; b.setAttribute('aria-pressed', on); b.replaceChildren(icone(c[4][+on]), h('span', null, c[3][+on]), h('kbd', null, 'Ctrl ' + c[2])); }); });
  addEventListener('keydown', e => { const c = e.ctrlKey && ctl.find(c => c[2] === e.key); if (c) { e.preventDefault(); recado(c[3][+!!S.fila[c[1]]] + ': feito'); Motor.acao(c[0]); } if (e.key === 'Escape') { if (tela === 'temas' || tela === 'ajustes') ir(anterior); else if (tela === 'compacto') ir('aovivo'); } });
  $$('[data-fila]').forEach(b => b.onclick = () => Motor.acao(b.dataset.fila));

  const tempoVivo = () => ['ao_vivo', 'reconectando'].includes(S.conexao.estado) && S.conexao.inicio ? (Date.now() - S.conexao.inicio) / 1000 : 0;
  function pintarPlacar() { const v = { tempo: relogio(tempoVivo()), assistindo: num(S.numeros.assistindo), moedas: num(S.numeros.moedas) }; $$('[data-v]').forEach(b => { const s = v[b.dataset.v]; if (b.textContent !== s) b.textContent = s; }); }
  function pintarMeta() {
    const { titulo, valor: v = 0, alvo = 1, tipo } = S.meta, q = limitar(v / alvo, 0, 1);
    $('#metaVivo').replaceChildren(h('div.cab', null, h('h2', null, titulo), h('b', null, Math.floor(q * 100) + '%')), h('div.barra', { role: 'progressbar', 'aria-valuenow': Math.floor(q * 100), 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': titulo }, h('i', { style: `transform:translateX(${q * 100 - 100}%)` })), h('p', null, v < alvo ? `Faltam ${num(alvo - v)} ${tipo}` : 'Meta batida!'));
  }
  let teveAlerta = false;
  function pintarFila() {
    const { atual, espera = [], pausada } = S.fila, linha = (a, r) => h('div.na-fila' + (r === 'Na tela' ? '.agora' : ''), null, foto(a.nome, a.foto), h('b', null, a.nome), h('span', null, r), mimo(a)); teveAlerta ||= !!atual;
    $$('[data-lista-fila]').forEach(d => { const mini = !!d.closest('#compacto'), l = espera.slice(0, mini ? +!atual : 2); d.replaceChildren(...(atual ? [linha(atual, 'Na tela')] : []), ...l.map((a, i) => linha(a, i ? '' : pausada ? 'Pausado' : 'A seguir')), ...(espera.length > l.length && !mini ? [h('p.nota', null, `e mais ${espera.length - l.length}`)] : []), ...(!atual && !espera.length ? [h('p.nota', null, pausada ? 'Alertas pausados.' : 'Nenhum alerta esperando.')] : [])); });
    $$('[data-fila=pular]').forEach(b => b.disabled = !atual); $$('[data-fila=repetir]').forEach(b => b.disabled = !teveAlerta);
  }
  function pintarJogos() { $('#jogos').replaceChildren(h('h2', null, 'Brincadeiras'), h('p.nota', null, 'Roleta, batalha, maratona, enquete, pontos e comandos agora ficam no ', h('a.elo', { href: '/' }, 'painel novo'), '.')); }
  function pintarVivo() { pintarPlacar(); pintarMeta(); pintarFila(); pintarJogos(); pintarControles(); }
  function pintarConexao() {
    const e = S.conexao.estado; pintarPronto(); pintarPlacar(); $('#situacao').textContent = tela !== 'preparar' && e === 'ao_vivo' ? '' : textoConexao(); $('#situacao').hidden = e === 'ao_vivo';
    if (pintarConexao.antes === 'ao_vivo' && e === 'fora_do_ar') { recado('A live terminou.'); if (tela === 'aovivo') ir('depois'); } pintarConexao.antes = e;
  }
  const PINTA = { conexao: pintarConexao, fontes: () => pintarPronto(), agradecer: () => pintarAgradecer(), uso: () => { $('#mem').textContent = `${Math.round(S.uso.ram_mb)} MB`; }, numeros: pintarPlacar, meta: pintarMeta, fila: () => { pintarFila(); pintarControles(); } };

  /* ---------- Depois ---------- */
  let momento = 0, lives = [], qualLive = 0; // 0 é a mais recente
  async function montarDepois(buscar) {
    if (buscar || !lives.length) { lives = (await Motor.ler('lives') || []).filter(l => l.curva.length || l.numeros.moedas).reverse(); qualLive = Math.min(qualLive, Math.max(0, lives.length - 1)); }
    if (tela !== 'depois') return;
    const L = lives[qualLive]; if (!L) return $('#depois').replaceChildren(h('div.placar', null, h('div.titulo', null, h('h1', null, 'Como foi a live'))), h('p.nota', null, 'Depois da primeira live, aqui aparecem o público, quem mais apoiou e quem falta agradecer.'));
    const dur = Math.max(1, (L.fim - L.inicio) / 1000), curva = L.curva.length > 1 ? L.curva : [[L.inicio, L.numeros.assistindo], [L.fim, L.numeros.assistindo]], W = 1000, A = 200, pico = Math.max(4, L.numeros.pico, ...curva.map(c => c[1])), max = pico * 1.2, px = t => limitar((t - L.inicio) / 1000 / dur, 0, 1) * W, py = v => A - v / max * A;
    const d = curva.map(([t, v], i) => { if (!i) return `M${px(t)} ${py(v)}`; const x0 = px(curva[i - 1][0]), x1 = px(t), m = (x0 + x1) / 2; return `C${m} ${py(curva[i - 1][1])} ${m} ${py(v)} ${x1} ${py(v)}`; }).join(''), quando = t => relogio((t - L.inicio) / 1000);
    const publico = t => curva.reduce((a, c) => Math.abs(c[0] - t) < Math.abs(a[0] - t) ? c : a)[1], maior = curva.reduce((a, c) => c[1] > a[1] ? c : a), passo = 10 ** Math.floor(Math.log10(pico)) * (pico / 10 ** Math.floor(Math.log10(pico)) >= 5 ? 2 : pico / 10 ** Math.floor(Math.log10(pico)) >= 2 ? 1 : .5), eixos = [1, 2, 3, 4].map(i => i * passo).filter(v => v <= pico && Number.isInteger(v));
    const marcos = [{ t: maior[0], v: maior[1], ic: 'pico', nome: 'Pico da live', texto: `${num(L.numeros.pico)} pessoas assistindo.` }];
    for (const m of [...L.momentos].sort((a, b) => b.moedas - a.moedas)) if (marcos.length < 5 && marcos.every(x => Math.abs(px(x.t) - px(m.hora)) > 55)) marcos.push({ t: m.hora, v: publico(m.hora), m, nome: `${nomePresente(m.presente)} de ${m.nome}`, texto: `${m.quantidade > 1 ? m.quantidade + 'x, ' : ''}${num(m.moedas)} ${m.moedas === 1 ? 'moeda' : 'moedas'}.` });
    marcos.sort((a, b) => a.t - b.t); const M = marcos[momento] || marcos[0], apoio = L.top_moedas.slice(0, 5), topo = apoio[0]?.valor || 1, resta = {}; (qualLive ? [] : S.agradecer).forEach(e => (resta[e.nome] ||= []).push(e));
    const dia = l => new Date(l.inicio).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    $('#depois').replaceChildren(
      h('div.placar', null, h('div.titulo', null, h('h1', null, 'Como foi a live'), lives.length > 1 && selecao(lives.map((l, i) => [String(i), dia(l)]), String(qualLive), v => { qualLive = +v; momento = 0; montarDepois(); }, 'Qual live')), h('p', null, h('b', null, relogio(dur)), h('span', null, 'de duração')), h('p', null, h('b', null, num(L.numeros.pico)), h('span', null, 'no pico')), h('p', null, h('b', null, num(L.numeros.moedas)), h('span', null, 'moedas'))),
      h('section.curva', { 'aria-label': 'Espectadores ao longo da live' }, h('div.cab', null, h('h2', null, 'Quem estava assistindo'), h('p', null, h('b', null, `${quando(M.t)}, ${M.nome}. `), M.texto)),
        h('div.grafico', null, arte(`<svg viewBox="0 0 ${W} ${A}" preserveAspectRatio="none" aria-hidden="true"><path class="guia" d="${eixos.map(v => `M0 ${py(v)}H${W}`).join('')}"/><path class="area" d="${d}V${A}H${px(curva[0][0])}Z"/><path class="traco" d="${d}"/></svg>`),
          eixos.map(v => h('span.eixo', { style: `top:${py(v) / A * 100}%` }, num(v))),
          marcos.map((x, k) => h('button.marco' + (x === M ? '.ativo' : ''), { type: 'button', style: `left:${limitar(px(x.t) / W * 100, 2, 98)}%;top:${py(x.v) / A * 100}%`, 'aria-label': `${quando(x.t)}: ${x.nome}`, 'aria-pressed': x === M, onclick: async () => { momento = k; await montarDepois(); $$('.marco')[k]?.focus(); } }, x.m ? presente(x.m.presente, cena.tema, x.m.imagem) : icone('meta')))),
        h('div.tempos', null, [0, .25, .5, .75, 1].map(q => h('span', null, relogio(q * dur))))),
      h('section.apoio', null, h('h2', null, 'Quem mais apoiou'), apoio.length ? h('ol', null, apoio.map(a => h('li', null, foto(a.nome, a.foto), h('span', null, a.nome), h('i', null, h('i', { style: `transform:scaleX(${a.valor / topo})` })), h('b', null, num(a.valor))))) : h('p.nota', null, 'Nenhum presente nesta live.')),
      h('section.falta', null, h('h2', null, 'Quem falta agradecer'), Object.keys(resta).length ? h('ul', null, Object.entries(resta).slice(0, 8).map(([n, es]) => h('li', null, foto(n, es[0].foto), h('p', null, h('b', null, n), h('span', null, `${es.length > 1 ? es.length + ' presentes' : nomePresente(es[0].presente)}, ${num(es.reduce((s, e) => s + e.moedas, 0))} moedas`)), bt('Agradeci', null, () => agradecer(es.map(e => e.id)))))) : h('p.nota', null, qualLive ? 'A lista vale só para a última live.' : 'Ninguém. Você agradeceu todo mundo.')),
      h('section.cartao', null, h('div.cartao-live', null, h('span', null, '@' + C().usuario), h('b', null, relogio(dur)), h('span', null, `${num(L.numeros.pico)} no pico, ${num(L.numeros.moedas)} moedas`), h('div.valeu', null, apoio.slice(0, 3).map(a => foto(a.nome, a.foto)), h('span', null, `Valeu, ${apoio[0]?.nome || 'pessoal'}!`))), bt('Salvar cartão da live', 'baixar', () => salvarCartao(L, dur, apoio), '.principal')));
  }
  function salvarCartao(L, dur, apoio) { // desenhado em canvas; sem as fotos, que são de outro endereço e travariam a imagem
    const c = h('canvas', { width: 1080, height: 1350 }), x = c.getContext('2d'), v = n => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim(), W = 1080;
    const linha = (t, y, corpo, cor, fonte = 'Onest,sans-serif', peso = 500) => { x.font = `${peso} ${corpo}px ${fonte}`; const w = x.measureText(t).width; if (w > 900) x.font = `${peso} ${corpo * 900 / w}px ${fonte}`; x.fillStyle = cor; x.fillText(t, W / 2, y); };
    x.fillStyle = v('dest'); x.fillRect(0, 0, W, 1350); x.fillStyle = v('sup'); x.beginPath(); x.roundRect(60, 60, 960, 1230, 40); x.fill(); x.textAlign = 'center';
    linha('@' + C().usuario, 190, 52, v('suave')); linha(relogio(dur), 400, 200, v('dest-l'), v('titulo'), v('peso')); linha('ao vivo', 465, 44, v('suave'));
    linha(num(L.numeros.pico), 640, 96, v('texto'), v('titulo'), v('peso')); linha('no pico', 695, 40, v('suave')); linha(num(L.numeros.moedas), 850, 96, v('texto'), v('titulo'), v('peso')); linha('moedas', 905, 40, v('suave'));
    if (apoio.length) linha('Valeu!', 1040, 60, v('dest-l'), v('titulo'), v('peso')); apoio.slice(0, 3).forEach((a, i) => linha(a.nome, 1110 + i * 60, 44, v('texto')));
    c.toBlob(async b => { let ok = false; try { ok = (await fetch('/api/cartao', { method: 'POST', body: b })).ok; } catch {} recado(ok ? 'Salvo em Imagens, na pasta Overlay Live.' : 'Não consegui salvar a imagem.'); }, 'image/png');
  }

  /* ---------- Temas ---------- */
  const NOTAVEL = { id: 'tema', tipo: 'presente', nome: 'Bia Rocha', foto: 'avatares/bia.svg', presente: 'Lion', quantidade: 1, moedas: 29999, estilo: 'retrato', tamanho: 'grande' };
  let minis = {};
  const soltarTemas = () => { for (const k in minis) minis[k].largar(); minis = {}; $('#temas').replaceChildren(); };
  function mini(t) {
    const q = h('div.mini-palco'), pecas = JSON.parse(JSON.stringify(cena.pecas)), por = (id, x, y) => { pecas[id].ligada = true; pecas[id].v = [x, y]; pecas[id].tam = 1; };
    for (const k in pecas) pecas[k].ligada = false; por('webcam', 12, 70); por('meta', 128, 70); por('top', 128, 123); por('presente', 30, 180); por('chat', 12, 443); pecas.webcam.forma = 'quadrado'; pecas.chat.max = 2;
    minis[t] = Overlay.montar(q, { ...cena, tema: t, formato: 'v', pecas }, { parado: NOTAVEL, exemplo: true });
    return h('button.tema' + (cena.tema === t ? '.ativo' : ''), { type: 'button', 'data-t': t, 'aria-pressed': cena.tema === t, onclick: () => trocarTema(t) }, q, h('b', null, TEMAS[t][0]), h('span', null, TEMAS[t][1]));
  }
  function montarTemas() {
    soltarTemas(); const m = cena.meu, muda = (k, v) => { m[k] = v; minis.meu.desenhar(); if (cena.tema !== 'meu') trocarTema('meu'); else { aplicarTema(); palco.desenhar(); salvar(); } };
    const cor = h('input', { type: 'color', value: m.cor, 'aria-label': 'Cor principal', oninput: e => { muda('cor', e.target.value); razao(); } }), nota = h('p.nota'), razao = () => nota.textContent = `Texto ${Overlay.sobre(m.cor) === '#ffffff' ? 'branco' : 'escuro'} sobre a cor, contraste ${Overlay.contraste(m.cor, Overlay.sobre(m.cor)).toFixed(1).replace('.', ',')}:1, escolhido sozinho.`; razao();
    $('#temas').replaceChildren(h('div.cab', null, h('h1', null, 'Temas'), h('p', null, 'Muda o painel e o que o público vê: cor, letra, forma e movimento.'), bt('Voltar', 'voltar', () => ir(anterior))),
      h('div.temas-linha', null, Object.keys(TEMAS).map(mini)),
      h('section.meu', null, h('div', null, h('h2', null, 'Meu tema'), nota),
        h('div.campo', null, h('span.rot', null, 'Cor principal'), h('div.cores', null, cor, ['#4b7bd8', '#3f9d6b', '#d4572f', '#e2a336', '#efe9dc'].map(c => h('button', { type: 'button', style: `background:${c}`, 'aria-label': 'Usar ' + c, onclick: () => { cor.value = c; muda('cor', c); razao(); } })))),
        campoSeg('Fundo', [[false, 'Claro'], [true, 'Escuro']], cena.escuro, v => { cena.escuro = v; for (const k in minis) { minis[k].cena.escuro = v; if (k === 'brisa') minis[k].desenhar(); } muda('fundo', v ? 'escuro' : 'claro'); }), campoSeg('Cantos', [['retos', 'Retos'], ['suaves', 'Suaves'], ['redondos', 'Redondos']], m.cantos, v => muda('cantos', v)),
        campoSel('Letra', Object.keys(Overlay.LETRAS).map(l => [l, l]), m.letra, v => muda('letra', v)), campoSel('Movimento', [['brisa', 'Desliza e assenta'], ['seda', 'Abre do meio'], ['fliperama', 'Entra em degraus'], ['recorte', 'Cai e balança']], m.mov, v => muda('mov', v))));
  }
  function aplicarTema() {
    Overlay.tema(document.documentElement, cena); $('#temaNome').textContent = TEMAS[cena.tema][0]; pintarTestes(); pintarFila();
    const b = $('#modo'); b.hidden = !['brisa', 'meu'].includes(cena.tema); b.replaceChildren(icone(cena.escuro ? 'sol' : 'lua')); b.setAttribute('aria-label', b.title = cena.escuro ? 'Usar fundo claro' : 'Usar fundo escuro');
  }
  $('#modo').onclick = () => { cena.escuro = !cena.escuro; aplicarTema(); palco.desenhar(); salvar(); if (tela === 'temas') montarTemas(); if (tela === 'preparar') montarAjuste(); };
  function trocarTema(t) {
    cena.tema = t; aplicarTema(); palco.desenhar(); salvar();
    $$('.tema').forEach(b => { const a = b.dataset.t === t; b.classList.toggle('ativo', a); b.setAttribute('aria-pressed', a); });
    const v = minis[t]; if (v) { v.cam.classList.remove('parado'); v.op.parado = null; v.alerta({ ...NOTAVEL, id: 'm' + Date.now() }); v.op.parado = NOTAVEL; } // toca o movimento na miniatura
    $('#fluxo').replaceChildren(); $('#fluxoMini').replaceChildren(); Motor.historico.forEach(novoEvento);
  }

  /* ---------- Ajustes ---------- */
  function montarAjustes() {
    const l = C().local, v = C().voz, s = k => x => { l[k] = x; Motor.guardar('local'); pintarPronto(); }, sv = k => x => { v[k] = x; Motor.guardar('voz'); };
    let novo = C().usuario; const conectar = async () => { if (await Motor.conectar(novo)) { recado('Conectando...'); ir('preparar'); } };
    $('#ajustes').replaceChildren(h('div.cab', null, h('h1', null, 'Ajustes'), bt('Voltar', 'voltar', () => ir(anterior))),
      h('section', null, h('h2', null, 'Conta'), campoTexto('Usuário do TikTok', C().usuario ? '@' + C().usuario : '', x => { novo = x; }, { maxLength: 80, placeholder: '@seucanal', onkeydown: e => e.key === 'Enter' && conectar() }), h('div.linha', null, bt('Conectar', 'ok', conectar, '.principal'), S.conexao.estado !== 'desligado' && bt('Desconectar', null, () => Motor.pedir('desconectar'))), h('p.nota', null, 'Só o nome. O app não pede sua senha e entra sozinho quando a live começar.')),
      h('section', null, h('h2', null, 'Voz e som'), chave('Voz lê nomes e mensagens', v.ligada, x => { sv('ligada')(x); montarPecas(); }), faixa('Volume dos sons', l.volume, 0, 100, 5, x => x + '%', s('volume')), chave('Tocar no painel com o OBS fechado', l.painel, s('painel'))),
      h('section', null, h('h2', null, 'Atalhos'), h('ul.atalhos', null, ctl.map(c => h('li', null, c[3][0], h('kbd', null, 'Ctrl ' + c[2])))), h('p.nota', null, 'Funcionam com o jogo em primeiro plano.'), chave('Regras podem apertar teclas', C().teclas.ligadas, x => { C().teclas.ligadas = x; Motor.guardar('teclas'); }), h('p.nota', null, 'Ligue só se quiser que o chat mexa no jogo. A tecla se escolhe em Outras regras.')),
      h('section', null, h('h2', null, 'Computador'), chave('Iniciar com o Windows', l.iniciar, s('iniciar')), h('p.nota', null, 'Fechar o painel libera a memória. Os overlays continuam no OBS, e o ícone perto do relógio abre o painel de novo.')));
  }

  /* ---------- Início ---------- */
  Overlay.ouvir(o => o === 'batida' && pintarJogos());
  Motor.ouvir(m => {
    if (m.t === 'erro') return recado(m.v);
    if (m.t === 'ligado') { $('#semApp').hidden = m.v; return; }
    Overlay.mensagem(m);
    if (m.t === 'historico') m.v.forEach(novoEvento);
    if (m.t === 'evento') novoEvento(m.v);
    if (m.t === 'parte') PINTA[m.n]?.();
  });
  Overlay.tema(document.documentElement, cena); Motor.emitirTudo(); palco.desenhar();
  montarPecas(); montarVista(); aplicarTema(); pintarPronto(); pintarControles(); ir(S.conexao.estado === 'ao_vivo' ? 'aovivo' : 'preparar');
  atualizarListas().then(() => tela === 'preparar' && montarAjuste());
})();
