import * as Som from './som-cena.js';
import { h, num, nomePresente } from './peca.js';
import { nivel } from './emocao.js';
import { atualizar, completar, regra, numeroDoMarco, PADRAO } from './regras.js';
import { tempoDoMarco, escolhaDoMarco, alvoDo, CENAS_COMBO } from './marcos.js';
import { figuraDoPresente } from './kit.js';
import { Exemplo, Lives, NoObs, Voicemod, Voz, carregarMeusSons, catalogo, enviarSom, guardar, ler, meusSons, nomeVm, pararSom, presentes, tocar } from './fonte.js';
/* O que as páginas dividem: a configuração dos alertas, a lista de presentes, os sons, o palco de prova e a janela. k traz os ajudantes do painel.js. */
export function criarPaginas(k) {
  const { ic, botao, soIcone, avisar, faixaDe, ajustes, meus } = k;
  const guardado = ler('alertas', null); if (atualizar(guardado)) guardar('alertas', guardado);
  let cfg = completar(guardado), lista = [], sonsApp = []; Exemplo.configurar(cfg);
  const salvar = () => { guardar('alertas', cfg); Exemplo.configurar(cfg); }, achar = n => lista.find(p => p.nome === n) || { nome: n, moedas: 0 }, seg = n => String(n).replace('.', ',') + ' s';
  const pronto = Promise.all([presentes().then(l => { lista = l; }), catalogo().then(l => { sonsApp = l; }), carregarMeusSons()]);
  const nomeSom = id => String(id).startsWith('vm:') ? nomeVm(id) || 'Som do Voicemod' : id === 'cena' ? 'Som da animação' : id === 'nenhum' ? 'Sem som' : [...meusSons, ...sonsApp].find(s => s.id === id)?.nome || 'Som apagado';
  const desenho = (p, cls = 'pimg') => figuraDoPresente(p, '.' + cls);

  /* ---------- Palco de prova: o overlay de verdade, com som ---------- */
  let soAqui = false; const calado = f => () => { soAqui = true; try { f(); } finally { soAqui = false; } }, dosAlertas = () => meus().filter(o => ['alerta', 'momento'].includes(o.tipo)).map(o => o.id);
  function palcoDeProva() {
    const m = meus().find(o => o.tipo === 'momento') || { tipo: 'momento', estilo: 'estadio', opcoes: {} }, v = faixaDe({ ...m, id: 'prova', amostra: arguments[0], opcoes: { ...m.opcoes, cena: 'auto', quais: 'tudo' } }, 'prova', { folga: 1, max: 2, live: false, som: true }); let tc, ts, n = 0, mudo;
    const mostra = a => { v.peca?.receber({ t: 'alerta', v: a }); mudo || NoObs.mandar({ mudo: ajustes.volume > 0 && !NoObs.somLa(dosAlertas(), true), tipos: ['alerta', 'momento'], m: { t: 'alerta', v: a } }); };
    const manda = (r, e, dura = r.dura) => { const a = { ...Exemplo.PESSOAS[e.p ?? Math.random() * 10 | 0], id: 'p' + ++n, quantidade: 1, ...e, estilo: r.cena, texto: r.texto, som: r.som === 'cena' ? '' : r.som, volume: r.volume, imagem_propria: r.imagem, nivel: e.nivel ?? (e.tipo === 'presente' ? nivel(e.moedas) : e.tipo === 'assinar' ? 3 : 2), opcoes: e.opcoes || { marcos: cfg.combo.ligado ? cfg.combo.marcos : [], sobe: cfg.combo.sobe, numeros: cfg.combo.numeros, cenas: cfg.combo.cenas }, fim: Date.now() + dura * 1e3 }; mostra(a); return a; };
    const parar = () => { mudo = NoObs.soAqui = soAqui; clearInterval(tc); clearTimeout(ts); Som.calar(); /* testar de novo recomeça do zero, sem somar os sons */ };
    return { get tocou() { return n; },
      el: v.el, largar: () => { clearInterval(tc); clearTimeout(ts); v.largar(); }, tocar(r, e) { parar(); v.acordar(); manda(r, e); v.solta?.(Math.max(12000, r.dura * 1e3 + 600)); /* com as prévias paradas, o teste vai até o fim da cena */ },
      presente(p, quantidade = 1, r) { const e = { tipo: 'presente', presente: p.nome, imagem: p.imagem, quantidade, moedas: p.moedas * quantidade }; r ||= regra(cfg, e); if (!r) return avisar('Esse presente está sem animação.'); this.tocar(r, e); },
      marco(tipo, degrau, escopo) { const e = { tipo, quantidade: numeroDoMarco(cfg, tipo === 'seguir' ? 'seguidores' : 'curtidas', degrau), degrau, escopo, opcoes: { marcos: [], degrau } }; this.tocar(regra(cfg, e), e); },
      /* a Meta da live: ninguém faz combo, é a soma da live que chegou lá */
      meta(m, cena) { const d = cfg.combo.meta, n = alvoDo(m, d), dura = tempoDoMarco(m); parar(); v.acordar(); manda({ cena: 'toque', som: 'cena', volume: cfg.marcos.volume, dura, texto: `completou ${num(n)} presentes na live` }, { tipo: 'presente', escopo: 'meta', presente: 'Rose', imagem: achar('Rose').imagem, quantidade: n, moedas: 0, opcoes: { marcos: [m], numeros: d.numeros, cenas: { [m]: escolhaDoMarco(m, cena || d.cenas[m]) } } }); v.solta?.(1e3 * dura + 600); },
      combo(p, ate = 30, r, cena) { const m = CENAS_COMBO[ate] ? ate : 0; /* 100, 1.000, 10.000 e 100.000 dizem qual cena; o número é o que a pessoa escolheu */ if (m) ate = alvoDo(m, cfg.combo); parar(); v.acordar(); const quem = Math.random() * 10 | 0; r ||= regra(cfg, { tipo: 'presente', presente: p.nome, moedas: p.moedas }); if (!r) return avisar('Esse presente está sem animação.'); const grande = m > 0; let q = grande ? Math.max(1, ate - 26) : 1; grande && v.solta?.(m > 10000 ? 40000 : 25000); /* com as prévias paradas, a cena grande também vai até o fim */ const a = manda(r, { tipo: 'presente', p: quem, presente: p.nome, imagem: p.imagem, quantidade: q, moedas: p.moedas * q, ...(grande && { opcoes: { marcos: [m], sobe: cfg.combo.sobe, numeros: cfg.combo.numeros, cenas: { ...cfg.combo.cenas, ...(CENAS_COMBO[m] && { [m]: escolhaDoMarco(m, cena || cfg.combo.cenas[m]) }) } } }) }); /* os grandes começam perto do marco */ const passo = grande ? 2 : Math.max(1, Math.round(ate / 26)); ts = setTimeout(() => { tc = setInterval(() => { q = Math.min(ate, q + passo); mostra({ ...a, quantidade: q, moedas: q * p.moedas, nivel: nivel(q * p.moedas), fim: Date.now() + Math.max(2600, q >= ate && grande ? 1e3 * tempoDoMarco(m) : 0) }); if (q >= ate) { clearInterval(tc); v.solta?.(Math.max(12000, 1e3 * tempoDoMarco(m) + 600)); } }, 190); }, 900); },
    };
  }

  /* o mesmo teste de combo, numa prévia qualquer do overlay de alerta */
  const numeroDe = m => alvoDo(m, cfg.combo);
  function comboEm(peca, m) {
    const ate = numeroDe(m);
    const p = achar('Rose'), r = regra(cfg, { tipo: 'presente', presente: p.nome, moedas: p.moedas }); if (!r) return avisar('A Rosa está sem animação.'); clearInterval(peca._tc); let q = Math.max(1, ate - 26);
    const a = { ...Exemplo.PESSOAS[Math.random() * 10 | 0], id: 'c' + Date.now(), tipo: 'presente', presente: p.nome, imagem: p.imagem, estilo: r.cena, texto: r.texto, som: r.som === 'cena' ? '' : r.som, volume: r.volume, imagem_propria: r.imagem, opcoes: { marcos: [m], sobe: cfg.combo.sobe, numeros: cfg.combo.numeros, cenas: { ...cfg.combo.cenas, ...(CENAS_COMBO[m] && { [m]: escolhaDoMarco(m, cfg.combo.cenas[m]) }) } } /* o sorteio do 'variar' é feito aqui, uma vez: a prévia e o OBS tocam a mesma */ }, manda = () => peca.receber({ t: 'alerta', v: { ...a, quantidade: q, moedas: q * p.moedas, nivel: nivel(q * p.moedas), fim: Date.now() + Math.max(2600, q >= ate ? 1e3 * tempoDoMarco(m) : 0) } });
    manda(); peca._tc = setInterval(() => { q = Math.min(ate, q + 2); manda(); if (q >= ate) clearInterval(peca._tc); }, 190);
  }

  /* ---------- Janela, favoritos e sons ---------- */
  function janela(titulo, corpo, cls = '') { const d = h('dialog.janela' + cls, { 'aria-label': titulo }, h('div.linha', null, h('h2', null, titulo), soIcone('Fechar', 'fechar', () => d.close())), corpo); d.addEventListener('close', () => { d.remove(); pararSom(); }); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); return d; }
  /* favoritos vêm sempre na frente; "mais recebidos" soma o que chegou nas lives guardadas */
  const favs = new Set(ler('presentes_favoritos', []));
  const favoritar = n => { favs.has(n) ? favs.delete(n) : favs.add(n); guardar('presentes_favoritos', [...favs]); };
  const recebidos = async () => { const soma = {}; for (const l of await Lives.listar().catch(() => [])) for (const x of l.presentes || []) soma[x.nome] = (soma[x.nome] || 0) + x.quantidade; return soma; };
  async function receberSons(arquivos, f) { let bons = 0, u; for (const a of arquivos) try { u = await enviarSom(a); bons++; } catch (e) { avisar(e.message); } if (bons) { avisar(bons > 1 ? `${bons} sons guardados.` : `${u.nome} foi guardado.`); f?.(u); } }
  const envio = (texto, f, cls = '') => { const i = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a', multiple: true, hidden: true, onchange: () => { receberSons([...i.files], f); i.value = ''; } }); return h('span', null, botao(texto, 'enviar', () => i.click(), cls), i); };
  const novaDe = p => { const r = structuredClone(regra(cfg, { tipo: 'presente', presente: p.nome, moedas: p.moedas }) || PADRAO.faixas[0]); delete r.de; delete r.desligado; return r; };
  /* a figura do presente com a animação e os efeitos dele, guardados por endereço da imagem */
  const mimos = ler('mimos', {}); Exemplo.porMimos(mimos);
  const guardarMimos = () => { guardar('mimos', mimos); Exemplo.porMimos(mimos); };

  /* um botão de ouvir por vez: vira parar, volta sozinho no fim e, tocando outro, a marca passa para ele */
  let marcado;
  const solta = () => { if (marcado) { marcado.classList.remove('toca'); marcado.setAttribute('aria-label', marcado._nome); } marcado = null; tiraQuadro(); };
  const calaMarcado = () => { if (!marcado) return; if (marcado._vm) Voicemod.fazer({ fazer: 'parar' }).catch(() => {}); solta(); pararSom(); };
  /* o som da animação é feito por ela: toca num quadro pequeno, no canto, só aqui no painel */
  let quadrinho; const tiraQuadro = () => { if (!quadrinho) return; clearTimeout(quadrinho.fim); Som.calar(); quadrinho.palco.largar(); quadrinho.el.remove(); quadrinho = null; };
  function ouvirCena([r, e], acabou) {
    tiraQuadro(); const palco = palcoDeProva(), el = h('div.ouve-cena', { role: 'status', 'aria-label': 'Animação tocando' }, palco.el), q = quadrinho = { palco, el }; document.body.append(el);
    requestAnimationFrame(() => { if (quadrinho !== q) return; calado(() => palco.tocar(r, e))(); q.fim = setTimeout(acabou, r.dura * 1e3 + 900); });
  }
  addEventListener('hashchange', () => { if (quadrinho) calaMarcado(); });
  function botaoTocar(id, nome, volume, cena) {
    const b = h('button.so.tocador', { type: 'button', 'aria-label': nome, title: nome, async onclick() {
      const era = marcado === b; calaMarcado(); if (era) return;
      const qual = String(id()), vm = qual.startsWith('vm:'); marcado = b; b._vm = vm; b._nome = nome; b.classList.add('toca'); b.setAttribute('aria-label', 'Parar');
      if (qual === 'cena') return ouvirCena(cena(), () => marcado === b && solta());
      try {
        await tocar(qual, volume(), vm ? undefined : () => marcado === b && solta());
        /* o app ouve a saída do Voicemod: '' é o fim, e o mesmo som de volta era só uma pausa no meio */
        if (vm) { b._larga?.(); const fim = b._larga = Voicemod.aoTocar(v => { if (marcado && marcado !== b || v && v !== qual.slice(3)) return fim(); if (!v && marcado === b) solta(); else if (v && !marcado) { marcado = b; b.classList.add('toca'); b.setAttribute('aria-label', 'Parar'); } }); }
      } catch (e) { if (marcado === b) solta(); avisar(vm && e?.message || 'Não deu para tocar esse som.'); }
    } }, ic('tocar'), ic('parar'));
    return b;
  }
  return { pronto, achar, desenho, nomeSom, palcoDeProva, cfg: () => cfg, salvarAlertas: salvar, trocarAlertas: c => { cfg = c; salvar(); }, calado, dosAlertas, favs, favoritar, recebidos, listaDePresentes: () => lista, recarregarPresentes: () => presentes(true).then(l => { lista = l; }), novaDe, mimos, guardarMimos, botaoTocar, calaMarcado, sonsDoApp: () => sonsApp, receberSons, envio, abrirSimulador: () => k.abrirSimulador(), ouvirFrase: texto => { const v = Voz.ler(); return Voz.ouvir({ texto, voz: v.voz, velocidade: v.velocidade, tom: v.tom, efeito: v.efeito }).catch(e => avisar(e?.message || 'Não deu para ouvir a voz.')); }, janela, comboEm, numeroDe, acoesTela: {} };
}
