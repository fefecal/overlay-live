/* Overlay Live: só desenha. Quem decide (regras, fila, contagens) é o motor.
   Recebe as mensagens do CONTRATO.md:
     Overlay.mensagem({ t:'config'|'parte'|'evento'|'alerta'|'som'|'voz'|'calar'|'historico', ... })
     Overlay.parte('batalha', v)   Overlay.alerta(v | null)   Overlay.evento(v)
   Montagem: Overlay.montar(el, cena, opcoes) -> { desenhar, trocar, posicionar, cena }
   Texto e foto vindos da live entram por nó de texto e atributo src, nunca como HTML. */
(() => {
  const h = (tag, props, ...filhos) => {
    const [t, ...cls] = tag.split('.'), n = document.createElement(t || 'div');
    if (cls.length) n.className = cls.join(' ');
    for (const k in props) k.startsWith('on') ? n.addEventListener(k.slice(2), props[k]) : k in n ? n[k] = props[k] : n.setAttribute(k, props[k]);
    n.append(...filhos.flat().filter(f => f != null && f !== false));
    return n;
  };
  const arte = s => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstChild; }; // só para desenhos de arte.js
  const num = n => Math.round(n || 0).toLocaleString('pt-BR');
  const curto = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : n >= 1e4 ? (n / 1e3).toFixed(1).replace('.0', '').replace('.', ',') + ' mil' : num(n);
  const relogio = s => { s = Math.max(0, Math.ceil(s)); const p = n => String(n).padStart(2, '0'), H = s / 3600 | 0; return (H ? H + ':' + p((s / 60 | 0) % 60) : (s / 60 | 0)) + ':' + p(s % 60); };
  const limitar = (n, a, b) => Math.min(b, Math.max(a, n));

  /* ---------- Presentes e fotos ---------- */
  const PRESENTES = { Rose: ['Rosa', 1, 'rosa'], 'Finger Heart': ['Coração', 5, 'coracao'], Galaxy: ['Galáxia', 1000, 'galaxia'], Lion: ['Leão', 29999, 'leao'] };
  const nomePresente = p => PRESENTES[p]?.[0] || p || 'um presente';
  const imagem = (src, cls) => h('img.' + cls, { src, alt: '', decoding: 'async', draggable: false });
  const presente = (p, tema, url) => url && !PRESENTES[p] ? imagem(url, 'pimg') : arte(Arte.presente(PRESENTES[p]?.[2] || (p === 'seguir' ? p : 'coracao'), tema));
  function foto(nome, url) { // foto redonda, com a inicial como reserva
    const inicial = h('span.inicial', null, [...(nome || '?').replace(/^[@_.\s]+/, '')][0]?.toUpperCase() || '?'), n = h('span.foto', null, inicial);
    if (url) { const i = imagem(url, 'rosto'); i.onerror = () => i.remove(); n.append(i); }
    return n;
  }

  /* ---------- Dígitos que rolam ---------- */
  function rolar(el, texto) {
    texto = String(texto); if (el._t === texto) return; el._t = texto; el.classList.add('rolo'); el.setAttribute('aria-label', texto);
    while (el.children.length > texto.length) el.firstChild.remove();
    while (el.children.length < texto.length) el.prepend(h('span'));
    [...texto].forEach((c, i) => {
      const s = el.children[i], d = c >= '0' && c <= '9';
      if (d !== s.classList.contains('dg') || !s.firstChild) { s.className = d ? 'dg' : 'sep'; s.replaceChildren(d ? h('i', null, '0123456789'.split('').map(x => h('b', null, x))) : c); }
      if (d) s.firstChild.style.transform = `translateY(-${c * 10}%)`; else s.textContent = c;
    });
  }

  /* ---------- Tema ---------- */
  const luz = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const sobre = c => contraste(c, '#ffffff') >= contraste(c, '#0d0d10') ? '#ffffff' : '#0d0d10';
  const LETRAS = { Onest: ['Onest,sans-serif', 750, 1], Grenze: ['Grenze,serif', 600, 1.12], 'Jersey 15': ['"Jersey 15",monospace', 400, 1.22], 'Bowlby One': ['"Bowlby One",sans-serif', 400, .84] };
  function derivar(m, escuro) {
    const { mistura } = Arte, base = escuro ? '#0f1114' : '#ffffff', texto = escuro ? '#f5f5f2' : '#17191e';
    const fundo = mistura(m.cor, base, escuro ? .1 : .04), sup = escuro ? mistura(m.cor, '#15181c', .17) : '#ffffff', sup2 = mistura(m.cor, sup, escuro ? .13 : .14), lado = escuro ? sup : mistura(m.cor, base, .08);
    let destL = m.cor, i = 0; while (Math.min(contraste(destL, fundo), contraste(destL, sup2)) < 4.6 && i++ < 20) destL = mistura(destL, texto, .88);
    const apoio = mistura(m.cor, texto, .35), [titulo, peso, corpo] = LETRAS[m.letra] || LETRAS.Onest;
    return { fundo, sup, sup2, lado, texto, suave: mistura(texto, fundo, .72), linha: mistura(texto, fundo, .17), dest: m.cor, 'dest-t': sobre(m.cor), 'dest-l': destL, apoio, 'apoio-t': sobre(apoio), titulo, peso, corpo };
  }
  const MOV = { brisa: 'brisa', seda: 'seda', fliperama: 'fliperama', recorte: 'recorte' };
  function tema(el, c) {
    const meu = c.tema === 'meu'; el.dataset.tema = c.tema; el.dataset.mov = meu ? c.meu.mov : MOV[c.tema];
    el.dataset.modo = c.tema === 'recorte' ? 'claro' : c.tema === 'brisa' || meu ? (c.escuro ? 'escuro' : 'claro') : 'escuro';
    if (meu) el.dataset.cantos = c.meu.cantos; else delete el.dataset.cantos;
    const v = derivar(c.meu, c.escuro); for (const k in v) meu ? el.style.setProperty('--' + k, v[k]) : el.style.removeProperty('--' + k);
  }

  /* ---------- Estado recebido do motor ---------- */
  const E = { numeros: {}, meta: {}, top: { moedas: [] }, fila: { espera: [] }, roleta: {}, batalha: { times: [] }, maratona: {}, enquete: { opcoes: [] }, fontes: {}, agradecer: [], conexao: {}, uso: {}, ultimo: {} };
  const conversa = [], telas = new Set(); let config = {}, alertaAtual = null;
  const pintar = (...ids) => telas.forEach(t => ids.forEach(id => t.pintar(id)));
  const barra = tema => { const p = Arte.PONTA[tema]; return h('div.trilho', null, h('i.cheio'), h('i.ponta', null, p && arte(p))); };
  const encher = (n, q) => { q = limitar(q || 0, 0, 1) * 100; n.querySelector('.cheio').style.transform = `translateX(${q - 100}%)`; n.querySelector('.ponta').style.transform = `translateX(${q}%)`; };
  const txt = (n, q, s) => { const e = n.querySelector(q); if (e.textContent !== String(s ?? '')) e.textContent = s ?? ''; };
  const trocarFoto = (n, q, p) => { const e = n.querySelector(q), k = (p?.nome || '') + (p?.foto || ''); if (e._k !== k) { e._k = k; e.replaceChildren(foto(p?.nome, p?.foto)); } };

  /* ---------- Peças: cria() monta uma vez, pinta() só atualiza com o estado ---------- */
  const PECAS = {
    webcam: { nome: 'Webcam', grupo: 'tela', cria: (p, t) => h(`div.webcam.f-${p.forma}`, null, t.op.exemplo && h('div.camera', null, imagem('avatares/vini.svg', 'rosto')),
      arte('<svg class="costura" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M1 13 15 1H76L99 19V88L86 99H24L1 82Z"/><path class="ponto" d="M70 6 94 25M80 3 88 26M4 74 30 95M8 92 22 80"/></svg>')) },
    meta: { nome: 'Meta', grupo: 'tela', cria: (p, t) => h('div.meta.cx', null, h('div.linha1', null, h('span.tit'), h('b.val')), barra(t.tema)),
      pinta(n) { const { titulo, valor = 0, alvo = 1 } = E.meta, mil = valor >= 1e4 && valor < 1e6 && alvo >= 1e4 && alvo < 1e6; txt(n, '.tit', titulo); txt(n, '.val', `${mil ? curto(valor).replace(' mil', '') : curto(valor)}/${curto(alvo)}`); encher(n, valor / alvo); } },
    top: { nome: 'Top apoiadores', grupo: 'tela', cria: () => h('ol.top', null, [1, 2, 3].map(i => h('li', null, h('div.fo', null, h('span.cara'), h('i.pos', null, String(i))), h('div.dados', null, h('span.nome'), h('b.val'))))),
      pinta(n, p) { [...n.children].forEach((li, i) => { const x = E.top.moedas[i]; li.hidden = !x; if (x) { trocarFoto(li, '.cara', x); txt(li, '.nome', x.nome); txt(li, '.val', p.valores ? curto(x.valor) : ''); } }); } },
    chat: { nome: 'Chat', grupo: 'tela', cria: p => h('div.chat', { style: `height:${p.max * 29}px` }),
      pinta(n, p) {
        const l = conversa.filter(m => !p.esconder || !/^[!/]/.test(m.texto)).slice(-p.max);
        [...n.children].forEach(c => l.includes(c._m) || c.remove());
        l.forEach(m => { if (![...n.children].some(c => c._m === m)) { const e = h('p.msg', null, h('b', null, m.nome), ' ', h('span', null, m.texto)); e._m = m; n.append(e); } });
      } },
    curtidas: { nome: 'Curtidas', grupo: 'aviso', cria: (p, t) => h('div.curtidas', null, presente('Finger Heart', t.tema), h('b.val')), pinta(n) { txt(n, '.val', curto(E.numeros.curtidas)); } },
    presente: { nome: 'Alerta de presente', grupo: 'aviso', cria: () => h('div.lugar', null, h('span', null, 'O alerta de presente aparece aqui')) },
    seguidor: { nome: 'Novo seguidor', grupo: 'aviso', cria: () => h('div.lugar.baixo', null, h('span', null, 'Novo seguidor aparece aqui')) },
    roleta: { nome: 'Roleta', grupo: 'jogo', cria: p => h('div.roleta', null, disco((config.roleta?.fatias || []).map(f => f.texto)), h('i.pino'), h('div.premio')),
      pinta(n) { // {giro, indice, inicio, fim}: gira até a fatia do índice e só então mostra o prêmio
        const r = E.roleta, d = n.querySelector('.disco'), pr = n.querySelector('.premio'), fatias = config.roleta?.fatias || [], dur = Math.max(0, (r.fim || 0) - Date.now());
        d.style.transitionDuration = dur + 'ms'; if (r.fim) d.style.transform = `rotate(${(r.giro || 1) * 1800 + 360 - (r.indice + .5) * 360 / fatias.length}deg)`;
        clearTimeout(n._t); pr.hidden = true;
        const mostra = () => { pr.textContent = fatias[r.indice]?.texto || ''; pr.hidden = false; n._t = setTimeout(() => pr.hidden = true, 6000); };
        if (r.fim && r.fim > Date.now() - 5000) n._t = setTimeout(mostra, dur);
      } },
    batalha: { nome: 'Batalha', grupo: 'jogo', cria: (p, t) => h('div.batalha', null, [0, 1].map(i => h('div.rival.l' + i, null, h('span.cara'), h('div.dados', null, h('span.nome'), h('b.pts'), h('span.vit')))), h('div.meio', null, h('time.val'), h('span.ven')), barra(t.tema)),
      pinta(n) {
        const b = E.batalha, [x, y] = [b.times[0] || {}, b.times[1] || {}], v = b.vencedor;
        [x, y].forEach((q, i) => { const l = n.children[i], pr = !q.foto && q.presente; if (pr) { const c = l.querySelector('.cara'); if (c._k !== pr) { c._k = pr; c.replaceChildren(presente(pr, n.closest('.ov').dataset.tema, q.imagem)); } } else trocarFoto(l, '.cara', q); txt(l, '.nome', q.nome || 'Esperando'); rolar(l.querySelector('.pts'), num(q.pontos)); txt(l, '.vit', q.vitorias ? `${q.vitorias} ${q.vitorias > 1 ? 'vitórias' : 'vitória'}` : ''); });
        n.classList.toggle('acabou', !b.ativa && v != null); n.dataset.frente = v != null && !b.ativa ? v : (x.pontos || 0) === (y.pontos || 0) ? '' : (x.pontos || 0) > (y.pontos || 0) ? 0 : 1;
        txt(n, '.val', b.ativa ? b.sem_tempo ? 'VS' : relogio((b.fim - (b.pausada || Date.now())) / 1000) : v != null ? (v < 0 ? 'Empate' : 'Fim') : relogio(config.batalha?.segundos)); txt(n, '.ven', !b.ativa && v >= 0 && v != null ? `${b.times[v].nome} venceu` : ''); encher(n, x.pontos + y.pontos ? x.pontos / (x.pontos + y.pontos) : .5); contar();
      } },
    maratona: { nome: 'Maratona', grupo: 'jogo', cria: () => h('div.maratona', null, h('div.cx.visor', null, h('span.leg', null, 'A live acaba em'), h('time.val')), h('div.placa')),
      pinta(n) {
        const m = E.maratona; rolar(n.querySelector('.val'), relogio(m.rodando ? (m.fim - Date.now()) / 1000 : m.restante ?? config.maratona?.inicial)); contar();
        if (m.ultimo && n._u !== m.ultimo.id) { const primeira = n._u === undefined && !m.ultimo.agora; n._u = m.ultimo.id; if (!primeira) somaTempo(n, m.ultimo); }
      } },
  };
  PECAS.enquete = { nome: 'Enquete', grupo: 'jogo', cria: () => h('div.enquete.cx', null, h('b.tit'), h('div.votos'), h('span.como')),
    pinta(n, p, t) {
      const q = E.enquete, l = q.opcoes.length ? q.opcoes : t.op.dono ? [{ texto: 'Sim', votos: 3 }, { texto: 'Não', votos: 1 }] : [], total = l.reduce((s, o) => s + o.votos, 0), v = n.querySelector('.votos'), maior = Math.max(1, ...l.map(o => o.votos));
      n.hidden = !l.length || (!q.ativa && !t.op.dono && Date.now() > q.fim + 15000); clearTimeout(n._t); if (!q.ativa && q.fim && !n.hidden && !t.op.dono) n._t = setTimeout(() => n.hidden = true, 15000);
      txt(n, '.tit', q.pergunta || 'Enquete'); txt(n, '.como', q.ativa || !q.opcoes.length ? 'Vote no chat com o número' : 'Votação encerrada');
      if (v.children.length !== l.length) v.replaceChildren(...l.map((_, i) => h('div.voto', null, h('span', null, h('i', null, String(i + 1)), h('span.opcao'), h('b.val')), barra(t.tema))));
      l.forEach((o, i) => { const d = v.children[i]; txt(d, '.opcao', o.texto); txt(d, '.val', Math.round(total ? o.votos / total * 100 : 0) + '%'); encher(d, total ? o.votos / total : 0); d.classList.toggle('frente', !q.ativa && o.votos === maior); });
    } };
  const TAMANHO = { webcam: [108, 108], meta: [216, 48], top: [216, 66], chat: [226, 58], curtidas: [62, 58], roleta: [150, 150], batalha: [336, 98], maratona: [160, 124], enquete: [216, 130] };
  const ORDEM = ['webcam', 'meta', 'top', 'chat', 'curtidas', 'roleta', 'batalha', 'maratona', 'enquete', 'seguidor', 'presente'];

  // Placa de quem somou tempo; as moedas saem dela e batem no relógio. Espera o alerta grande sair da frente.
  function somaTempo(n, u) {
    if (alertaAtual && !alertaAtual.saindo) { n._espera = u; return; }
    const placa = n.querySelector('.placa'), ov = n.closest('.ov'); if (!ov) return;
    placa.replaceChildren(foto(u.nome, u.foto), u.presente ? presente(u.presente, ov.dataset.tema, u.imagem) : '', h('b', null, '+' + (u.segundos >= 120 ? Math.round(u.segundos / 60) + ' min' : u.segundos + ' s')),
      ...Array.from({ length: 7 }, (_, i) => h('i.moeda', { style: `--i:${i};--x:${(i * 37 % 90) - 45}px` })));
    n.classList.remove('soma'); void n.offsetWidth; n.classList.add('soma'); clearTimeout(n._s); n._s = setTimeout(() => n.classList.remove('soma'), 3600);
  }

  function disco(premios) {
    const n = Math.max(2, premios.length), NS = 'http://www.w3.org/2000/svg', s = arte('<svg class="disco" viewBox="-100 -100 200 200" aria-hidden="true"></svg>');
    premios.forEach((nome, i) => {
      const a = i / n * Math.PI * 2 - Math.PI / 2, b = (i + 1) / n * Math.PI * 2 - Math.PI / 2, f = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'text'), cor = i === n - 1 && n % 3 === 1 ? 1 : i % 3;
      f.setAttribute('d', `M0 0L${96 * Math.cos(a)} ${96 * Math.sin(a)}A96 96 0 0 1 ${96 * Math.cos(b)} ${96 * Math.sin(b)}Z`); f.setAttribute('class', 'fatia f' + cor);
      t.setAttribute('transform', `rotate(${(a + b) / 2 * 57.296}) translate(88 5)`); t.setAttribute('class', 't' + cor); t.textContent = nome.slice(0, 13); s.append(f, t);
    });
    s.append(arte('<svg><circle r="15" class="miolo"/></svg>').firstChild);
    return s;
  }

  // Um só relógio, e apenas enquanto houver contagem
  let batida; function contar() { if (batida || !(E.batalha.ativa || E.maratona.rodando)) return; batida = setTimeout(() => { batida = 0; pintar('batalha', 'maratona'); ouvintes.forEach(f => f('batida')); }, 1000 - Date.now() % 1000); }

  /* ---------- Alerta: Retrato, Faixa, Bilhete ---------- */
  const sorteio = id => ['retrato', 'faixa', 'bilhete'][[...String(id)].reduce((s, c) => s * 31 + c.charCodeAt() >>> 0, 7) % 3]; // painel e OBS sorteiam igual
  const medidor = document.createElement('canvas').getContext('2d');
  function caber(el, texto, larg, max, t) { const s = getComputedStyle(t.cam), fam = s.getPropertyValue('--titulo'), peso = s.getPropertyValue('--peso'); medidor.font = `${peso} 100px ${fam}`; const w = medidor.measureText(texto).width || 1; el.style.fontSize = limitar(larg / w * 100, 17, max) + 'px'; }
  const LETRA_MAX = { brisa: 42, seda: 50, fliperama: 56, recorte: 34, meu: 42 };
  function escrever(n, a, estilo, t) { // textos que mudam quando o combo cresce
    const seguir = a.tipo !== 'presente', q = a.quantidade || 1;
    const acao = { seguir: 'agora segue você', compartilhar: 'compartilhou a live', assinar: 'assinou o canal' }[a.tipo] || (seguir ? a.texto : `mandou ${nomePresente(a.presente)}`);
    txt(n, '.acao', acao); const v = n.querySelector('.vezes'); v.hidden = seguir || q < 2; if (v.textContent !== 'x' + q) { v.textContent = 'x' + q; if (n.isConnected) { v.classList.remove('pulo'); void v.offsetWidth; v.classList.add('pulo'); } }
    const m = n.querySelector('.moedas'); m.hidden = seguir || !a.moedas; if (!m.hidden) { txt(m, '.un', a.moedas === 1 ? 'moeda' : 'moedas'); const d = m.querySelector('.rol'); if (n.isConnected || t.op.parado || estilo === 'bilhete') rolar(d, num(a.moedas)); else { rolar(d, num(a.moedas).replace(/\d/g, '0')); setTimeout(() => rolar(d, num(a.moedas)), estilo === 'retrato' ? 850 : 450); } }
  }
  function montarAlerta(a, t) {
    const pedido = a.estilo || 'bilhete', estilo = pedido === 'surpresa' ? sorteio(a.id) : pedido, tm = t.tema, seguir = a.tipo !== 'presente';
    const nome = h('div.quem'); if (tm === 'recorte' && estilo === 'retrato') [...a.nome].slice(0, 16).forEach((c, i) => nome.append(h(c === ' ' ? 'span.vao' : 'span.letra.k' + (i * 7 + a.nome.length) % 5, { style: `--g:${(i * 47 % 13) - 6}deg` }, c))); else nome.textContent = a.nome;
    const [tras, frente] = estilo === 'retrato' ? Arte.retrato(tm) : estilo === 'faixa' ? Arte.faixa(tm) : [];
    const n = h(`div.alerta.${estilo}${a.tamanho === 'normal' ? '.breve' : ''}`, null, h('div.cena', null,
      tras && arte(tras), foto(a.nome, a.foto), frente && arte(frente),
      tm === 'fliperama' && estilo === 'retrato' ? h('div.recorde', null, a.tipo === 'seguir' ? 'NOVO SEGUIDOR' : seguir ? 'AVISO' : 'NOVO RECORDE') : null,
      h('div.mimo', null, presente(seguir ? 'seguir' : a.presente, tm, a.imagem), h('b.vezes')),
      h('div.letreiro', null, nome, h('div.legenda', null, h('span.acao'), h('span.moedas', null, h('i.ficha'), h('b.rol'), h('span.un')))),
      estilo === 'retrato' && !t.op.parado ? arte(Arte.confete(tm)) : null));
    n.dataset.id = a.id; n._estilo = estilo; escrever(n, a, estilo, t);
    const esp = { retrato: 270, faixa: 120, bilhete: 122 }[estilo], max = estilo === 'retrato' ? LETRA_MAX[tm] : estilo === 'faixa' ? { recorte: 18, seda: 26 }[tm] || 24 : 19;
    if (tm === 'recorte' && estilo === 'retrato') nome.style.fontSize = limitar(255 / Math.max(5, Math.min(16, a.nome.length)) * 1.15, 14, 33) + 'px'; else caber(nome, a.nome, esp, max, t);
    return n;
  }

  /* ---------- Entradas do motor ---------- */
  const ouvintes = new Set();
  function parte(n, v) {
    E[n] = v;
    pintar(...({ numeros: ['curtidas'], meta: ['meta'], top: ['top'], roleta: ['roleta'], batalha: ['batalha'], maratona: ['maratona'], enquete: ['enquete'] }[n] || []));
    if (n === 'fila') telas.forEach(t => t.cam.classList.toggle('limpo', !!v.limpa));
  }
  function alerta(a) { alertaAtual = a; telas.forEach(t => t.alerta(a)); if (!a || a.saindo) telas.forEach(t => { const m = t.nos.maratona?.firstChild; if (m?._espera) { const u = m._espera; m._espera = null; setTimeout(() => somaTempo(m, u), 320); } }); }
  function evento(e) {
    if (e.tipo === 'comentario') { conversa.push({ nome: e.nome, texto: String(e.texto).slice(0, 140) }); if (conversa.length > 20) conversa.shift(); pintar('chat'); }
    if (e.tipo === 'curtidas') telas.forEach(t => t.coracoes());
  }
  function mensagem(m) {
    if (m.t === 'config') { const antes = config._s; config = { ...m.v, _s: JSON.stringify([m.v.cena, m.v.roleta]) }; if (m.v.cena && antes !== config._s) telas.forEach(t => { if (!t.op.dono) { Object.assign(t.cena, m.v.cena, t.op.formato ? { formato: t.op.formato } : null); t.desenhar(); } }); pintar('batalha', 'maratona'); }
    if (m.t === 'parte') parte(m.n, m.v);
    if (m.t === 'evento') evento(m.v);
    if (m.t === 'historico') conversa.length = 0, m.v.forEach(e => e.tipo === 'comentario' && evento(e));
    if (m.t === 'alerta') alerta(m.v);
    if (m.t === 'resposta') evento({ tipo: 'comentario', nome: m.v.nome, texto: m.v.texto }); // !pontos e !girar respondem no chat da tela
    if (m.t === 'som') som(m.v.som, m.v.volume);
    if (m.t === 'voz') voz(m.v);
    if (['calar', 'calar_fala', 'parar_sons'].includes(m.t)) calar();
  }

  /* ---------- Som e voz ---------- */
  const SONS = { // [frequência, início, duração, onda, volume]
    sino: [[880, 0, 1.3, 'sine', .5], [1318, .01, 1, 'sine', .3], [1760, .16, 1.2, 'sine', .3], [2637, .17, .6, 'sine', .1]],
    moeda: [[988, 0, .09, 'square', .16], [1319, .09, .38, 'square', .16]], papel: [[210, 0, .07, 'triangle', .7], [320, .1, .06, 'triangle', .6], [480, .19, .16, 'triangle', .5]],
    gota: [[520, 0, .18, 'sine', .5], [780, .12, .3, 'sine', .4]], premio: [[523, 0, .16, 'triangle', .5], [659, .12, .16, 'triangle', .5], [784, .24, .16, 'triangle', .5], [1047, .36, .8, 'triangle', .5], [1568, .38, .7, 'sine', .2]],
  };
  let audio, fala; const falas = [], tocando = new Set();
  function som(nome, volume = 60) {
    if (!SONS[nome]) { if (!nome || nome === 'nenhum') return; const a = new Audio('/sons/' + encodeURIComponent(nome)); a.volume = volume / 100; tocando.add(a); a.onended = a.onerror = () => tocando.delete(a); a.play().catch(() => tocando.delete(a)); return; } // arquivo da pasta de sons
    try {
      audio ||= new AudioContext(); audio.resume();
      for (const [f, ini, dur, onda, v] of SONS[nome]) {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + ini;
        o.type = onda; o.frequency.value = f; g.gain.setValueAtTime(Math.max(.0009, v * volume / 100), t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
      }
    } catch {}
  }
  function voz(v) { falas.push(v); if (falas.length > 8) falas.shift(); if (!fala) proximaFala(); } // uma fala por vez
  function proximaFala() {
    const v = falas.shift(); fala = null; if (!v) return;
    const a = fala = new Audio(v.url), segue = () => fala === a && proximaFala(); a.volume = v.volume / 100; a.onended = a.onerror = segue; a.play().catch(segue);
  }
  function calar() { falas.length = 0; const a = fala; fala = null; a?.pause(); tocando.forEach(x => x.pause()); tocando.clear(); audio?.close(); audio = null; }

  /* ---------- Montagem ---------- */
  function montar(raiz, cena, op = {}) {
    if (!document.getElementById('degrades')) { const d = arte(Arte.DEFS); d.id = 'degrades'; document.body.prepend(d); }
    const cam = h('div.ov'); raiz.append(cam);
    const t = { cena, op, cam, nos: {}, tema: cena.tema }; let al = null, k = 1;
    const medidas = () => op.medidas || (cena.formato === 'h' ? [960, 540] : [360, 640]);
    const escala = () => { k = raiz.clientWidth / medidas()[0]; cam.style.transform = `scale(${k})`; };
    t.escala = () => k;
    t.posicionar = id => { const n = t.nos[id], p = cena.pecas[id]; if (n) { const [x, y] = p[cena.formato]; n.style.left = x + 'px'; n.style.top = y + 'px'; n.firstChild.style.zoom = p.tam; } };
    t.pintar = id => { const n = t.nos[id]; if (n) PECAS[id].pinta?.(n.firstChild, cena.pecas[id], t); };
    t.trocar = id => { // refaz uma peça só
      t.nos[id]?.remove(); delete t.nos[id]; const p = cena.pecas[id]; if (!p?.ligada) return;
      const aviso = id === 'presente' || id === 'seguidor';
      t.nos[id] = h('div.peca', { 'data-id': id }, aviso && !op.dono ? h('div') : PECAS[id].cria(p, t));
      cam.insertBefore(t.nos[id], ORDEM.slice(ORDEM.indexOf(id) + 1).map(i => t.nos[i]).find(Boolean) || null); t.posicionar(id); t.pintar(id); op.aoCriar?.(id, t.nos[id]);
    };
    t.desenhar = () => {
      t.tema = cena.tema; tema(cam, cena); const [w, H] = medidas(); cam.style.width = w + 'px'; cam.style.height = H + 'px';
      cam.classList.toggle('parado', !!op.parado); cam.classList.toggle('limpo', !op.parado && !!E.fila.limpa); cam.classList.remove('com-retrato');
      cam.replaceChildren(); t.nos = {}; al = null; ORDEM.forEach(t.trocar); escala(); const a = op.parado || alertaAtual; if (a && !a.saindo) t.alerta(a);
    };
    t.alerta = a => {
      if (a && al && al.dataset.id === String(a.id) && !a.saindo && !al.classList.contains('sai')) return escrever(al, a, al._estilo, t); // mesmo id: atualiza no lugar
      if (al) { const v = al, n = v.parentNode; al = null; v.classList.add('sai'); cam.classList.remove('com-retrato'); setTimeout(() => { v.remove(); if (!n.querySelector('.alerta')) n.classList.remove('cheia'); }, op.parado ? 0 : 290); }
      if (!a || a.saindo) return;
      const n = t.nos[a.tipo === 'presente' ? 'presente' : 'seguidor'] || t.nos.presente; if (!n) return;
      al = montarAlerta(a, t); al.style.zoom = cena.pecas[n.dataset.id].tam * (al._estilo === 'retrato' && n.dataset.id === 'seguidor' ? .85 : 1); n.classList.add('cheia'); cam.classList.toggle('com-retrato', al._estilo === 'retrato'); n.append(al);
      if (al._estilo === 'retrato') { // o que ele cobriria sai de cena enquanto dura
        const z = +al.style.zoom, [x, y] = cena.pecas[n.dataset.id][cena.formato];
        for (const id in t.nos) { const p = cena.pecas[id], [px, py] = p[cena.formato], [w, a] = TAMANHO[id] || [0, 0]; t.nos[id].classList.toggle('cede', px < x + 270 * z && px + w * p.tam > x + 30 * z && py < y + 276 * z && py + (id === 'chat' ? p.max * 29 : a) * p.tam > y + 2); }
      }
    };
    t.coracoes = () => { const n = t.nos.curtidas; if (!n || op.parado || !cena.pecas.curtidas.coracoes || cam.offsetParent === null || n.querySelectorAll('.voa').length > 8) return; for (let i = 0; i < 4; i++) { const c = h('i.voa', null, presente('Finger Heart', t.tema)); c.style.cssText = `--x:${(Math.random() * 60 - 40) | 0}px;animation-delay:${i * 130}ms`; n.append(c); setTimeout(() => c.remove(), 1500 + i * 130); } };
    const ro = new ResizeObserver(escala); ro.observe(raiz); t.largar = () => { ro.disconnect(); telas.delete(t); cam.remove(); };
    if (!op.parado) telas.add(t); t.desenhar();
    return t;
  }

  window.Overlay = { montar, mensagem, parte, alerta, evento, tema, som, voz, calar, contraste, sobre, estado: E, config: () => config, PRESENTES, PECAS, LETRAS, SONS: Object.keys(SONS), ouvir: f => ouvintes.add(f), util: { h, arte, num, curto, relogio, limitar, presente, nomePresente, foto, rolar, sorteio } };
})();
