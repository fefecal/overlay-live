import { h, textoDoPix, falaDoPix } from './peca.js';
import { Dinamicas, Exemplo, LivePix, Metas, Voz } from './fonte.js';
import { nivel } from './emocao.js';
import { catalogoVozes, nomeVoz, origemVoz } from './eleven.js';
import { utensilios } from './metas-tela.js';
import { EFEITOS } from './voz.js';
/* LivePix: a página própria (criarLivePixTela) e os botões dos alertas de lá no Ao vivo (criarLivePix).
   Os códigos só vão, nunca voltam: LivePix.agora diz se há uma conta guardada, e mais nada dela.
   O nome do site só aparece aqui no painel: nada do que vai para a live o traz. */
const SELO = { ligado: 'Conectado', conectando: 'Conectando', erro: 'Não conectou' }, RECADO = 'Boa live! Adoro o canal, não para nunca.', DESENHO = new URL('pix.svg', location.href).pathname;
const comRecado = (t, r) => LivePix.ler().mostra_mensagem && !t.includes('{comentario}') ? r : '';
/* um Pix de mentira, com o valor e a mensagem como a pessoa escolheu */
export const pixDeTeste = (reais = 10, mais = {}) => { const c = LivePix.ler(), recado = mais.recado ?? RECADO; return Exemplo.disparar('pix', { presente: (c.nome || '').trim() || 'Pix', bruto: String(reais).replace('.', ','), valor: LivePix.valor(reais), imagem: DESENHO, foto: undefined, texto: recado, recado: c.mostra_mensagem ? recado : '', visual: c.visual, cor_faixa: c.cor, monta: t => textoDoPix(t, c, { reais, mensagem: recado }), ...mais }); };
const criarTenta = avisar => async (f, bom) => { try { await f(); if (bom) avisar(bom); return true; } catch (e) { avisar(e?.message || 'Não deu certo. Tente de novo.'); } };
/* os alertas do próprio LivePix: servem para quem usa o widget de lá no OBS */
const controles = (botao, tenta) => { const m = LivePix.agora, parado = m.automatico === false; return [
  botao('Pular o alerta de lá', 'pular', () => tenta(() => LivePix.fazer('pular'))), botao('Repetir o último de lá', 'desfazer', () => tenta(() => LivePix.fazer('repetir'))),
  botao(parado ? 'Voltar os alertas de lá' : 'Pausar os alertas de lá', parado ? 'tocar' : 'pausa', () => tenta(() => LivePix.fazer(parado ? 'voltar' : 'pausar')), parado ? '.ligado' : '')]; };
export function criarLivePix(k, { ligar }) {
  const tenta = criarTenta(k.avisar);
  /* só aparece no Ao vivo de quem conectou e deixou usar os controles */
  function aoVivo() {
    const s = h('div.linha.cola.lp-vivo'), por = () => { const m = LivePix.agora, on = m.estado === 'ligado' && m.completo; (s.parentNode?.matches?.('section') ? s.parentNode : s).hidden = !on; s.replaceChildren(...(on ? controles(k.botao, tenta) : [])); }; por(); requestAnimationFrame(por); ligar(LivePix, por, s); return s;
  }
  return { aoVivo };
}

let aba = '';
const ABAS = [['tela', 'Na tela'], ['voz', 'Na voz'], ['anima', 'Animação e som'], ['conta', 'Metas e ações'], ['ligar', 'Conta']];
const CASOS = [['pix', 'Pix', 10], ['pix_maior', 'Pix maior', 50], ['pix_assinatura', 'Assinatura', 20], ['renovou', 'Renovação', 20]];
export function criarLivePixTela(k, { chave, janela, acoesTela, palcoDeProva, linhasDe, controleSom, cfg, salvar, escolheuPagina }) {
  const { ic, botao, soIcone, avisar, cabeca } = k, { ligar, novoId, estilo, naTela } = utensilios(k), tenta = criarTenta(avisar);
  const c = () => LivePix.ler(), grava = v => LivePix.gravar({ ...c(), ...v }), cartao = (t, ...x) => h('section.cartao.form', null, t && h('h2', null, t), ...x.filter(Boolean));
  function pagina() {
    escolheuPagina(); if (!aba) aba = LivePix.agora.tem_conta ? 'tela' : 'ligar';
    const prova = palcoDeProva(() => { const [r, e] = montar('pix'); return { ...Exemplo.PESSOAS[0], id: 'pix-am' + Date.now() + Math.random(), quantidade: 1, ...e, estilo: r.cena, texto: r.texto, som: 'nenhum', imagem_propria: r.imagem }; }), corpo = h('div.corpo-al'), selo = h('span.selo-obs.bt'), abas = h('div.troca.grande', { role: 'group', 'aria-label': 'Partes' }, ABAS.map(([a, n]) => h('button', { type: 'button', 'data-a': a, onclick() { aba = a; escolheuPagina(); pintar(); } }, n)));
    const liga = (campo, nome, sub, depende) => { const on = !depende || c()[depende]; return h('div.campo' + (on ? '' : '.apagado'), null, h('span', null, nome, sub && h('small', null, sub)), chave(c()[campo], v => { grava({ [campo]: v }); pintar(); }, nome)); };
    const regraDe = t => t === 'renovou' ? { ...cfg().eventos.pix_assinatura, texto: c().renovou } : cfg().eventos[t], quanto = (t, padrao) => t === 'pix_maior' ? +cfg().eventos.pix_maior.de || padrao : padrao;
    const montar = (t, r = regraDe(t)) => { const x = c(), caso = CASOS.find(y => y[0] === t), reais = quanto(t, caso[2]), modelo = r.texto || '', pix = t.startsWith('pix') && t !== 'pix_assinatura', recado = pix ? RECADO : '';
      const texto = textoDoPix(modelo, x, { reais, mensagem: recado, meses: 3 }), mensagem = comRecado(modelo, recado);
      return [{ ...r, texto, dura: Math.max(r.dura, mensagem ? 3 + mensagem.length / 15 : 0) }, { tipo: 'pix', presente: pix ? (x.nome || '').trim() || 'Pix' : 'Assinatura', imagem: DESENHO, foto: undefined, valor: modelo.includes('{valor}') ? '' : LivePix.valor(reais), mensagem, nivel: Math.max(3, nivel(reais * 10)), opcoes: { marcos: [], ...(x.visual === 'mensagem' && { visual: 'mensagem', cor: x.cor }) } }]; }, testar = t => prova.tocar(...montar(t));
    /* as fichas entram no campo em que a pessoa estava escrevendo */
    const comFichas = (campos, fichas) => { let u = campos[0]; campos.forEach(i => i.addEventListener('focus', () => { u = i; })); return h('div.fichas', null, h('small', null, 'Pôr no texto'), fichas.map(([t, n]) => h('button', { type: 'button', title: t, onclick() { const i = u.selectionStart ?? u.value.length; u.setRangeText((i && u.value[i - 1] !== ' ' ? ' ' : '') + t, i, u.selectionEnd ?? i, 'end'); u.dispatchEvent(new Event('input')); u.dispatchEvent(new Event('change')); u.focus(); } }, n))); };
    const texto = (id, nome, valor, gravar, provar, max = 90) => { const i = h('input', { type: 'text', id: 'lp-' + id, value: valor || '', maxLength: max, onchange: () => gravar(i.value.trim()) }); return [h('div.campo.larga.lp-texto', null, h('label', { htmlFor: 'lp-' + id }, nome), h('div.linha.cola', null, i, provar && soIcone('Testar ' + nome, 'tocar', provar))), i]; };

    /* a meta em reais: cria e põe na tela de uma vez, na faixa clara; o resto se muda em Metas */
    const metaDePix = () => {
      const l = Metas.ler().filter(m => m.conta === 'pix'), usos = k.meus().filter(o => ['meta', 'meta2', 'meta3'].some(x => l.some(m => m.id === o.opcoes?.[x])));
      const criar = () => { const m = l[0] || { id: novoId('g'), nome: 'Meta da live', ligada: true, conta: 'pix', presente: '', periodo: 'live', alvo: 200, modo: 'parar', passo: 100, premios: [], festa: 'Meta batida!' }; if (!l[0]) Metas.gravar([...Metas.ler(), m]); k.adicionar({ tipo: 'meta', estilo: estilo(), opcoes: { formato: 'faixa', meta: m.id } }); pintar(); avisar('A meta está na sua tela.'); };
      return [h('p.dica', null, 'Soma em reais e não mistura com os presentes. O R$ aparece se estiver ligado em Na tela.'), usos.length > 0 && naTela(usos), h('div.linha.cola', null, !usos.length && botao('Pôr a meta na tela', 'mais', criar), h('a.bt', { href: '#/metas' }, ic('metas'), h('span', null, l.length ? 'Mudar nome e valor' : 'Abrir Metas')))];
    };

    const partes = {
      tela() {
        const nome = h('input', { type: 'text', id: 'lp-nome', maxLength: 30, value: c().nome, placeholder: 'Pix', onchange: () => { nome.value = nome.value.trim() || 'Pix'; grava({ nome: nome.value }); } });
        const campos = CASOS.map(([t, n]) => texto(t, n, t === 'renovou' ? c().renovou : cfg().eventos[t].texto, v => { if (t === 'renovou') return grava({ renovou: v }); cfg().eventos[t].texto = v; salvar(); }, () => testar(t)));
        const visuais = h('div.lp-visuais', { role: 'group', 'aria-label': 'Visual' }, [['tema', 'No seu tema', 'A animação escolhida, com o cartão do seu tema.'], ['mensagem', 'Faixa com mensagem', 'Uma faixa clara com o desenho, a frase e a mensagem embaixo.']].map(([v, n, s]) => h('button', { type: 'button', 'aria-pressed': c().visual === v, onclick: () => { grava({ visual: v }); pintar(); testar('pix'); } }, h('span.lp-mini.v-' + v, { ariaHidden: 'true' }, h('i'), h('i'), h('i')), h('b', null, n), h('small', null, s))));
        const cor = h('input', { type: 'color', id: 'lp-cor', value: c().cor, onchange: () => { grava({ cor: cor.value }); testar('pix'); } });
        return [cartao('Visual', visuais, c().visual === 'mensagem' && h('div.campo', null, h('label', { htmlFor: 'lp-cor' }, 'Cor da faixa', h('small', null, 'O desenho dentro dela você troca em Animação e som.')), cor)),
          cartao('O que aparece', liga('mostra_mensagem', 'A mensagem da pessoa', 'Não aparece se tiver palavra bloqueada, link ou o nome do site.'), liga('mostra_valor', 'O valor'), liga('mostra_simbolo', 'O R$ junto do valor', 'Desligado, aparece só o número, e a voz não diz "reais".', 'mostra_valor')),
          cartao('Texto depois do nome', ...campos.map(x => x[0]), comFichas(campos.map(x => x[1]), [['{pix}', 'Pix'], ['{valor}', 'Valor'], ['{comentario}', 'Mensagem'], ['{meses}', 'Meses de assinatura']]), h('p.dica', null, 'Sem a ficha Valor ou Mensagem no texto, elas aparecem no lugar de sempre.')),
          cartao('Como chamar o Pix na live', h('div.campo.larga', null, h('label', { htmlFor: 'lp-nome' }, 'Palavra usada', h('small', null, 'Entra onde o texto tem a ficha Pix, e nos outros overlays. Troque se preferir não usar essa palavra no TikTok.')), nome))];
      },
      voz() {
        const v = Voz.ler(), a = v.agradecer.pix ||= { ligado: true, min_moedas: 0, frases: ['Obrigado {nome} pelo {pix}'], proprias: {} }, gravaVoz = () => Voz.gravar({ ...v, ativo: true });
        const jeito = () => { const x = c(); return { voz: x.voz || v.voz, velocidade: x.velocidade || v.velocidade, tom: x.tom || v.tom, efeito: x.efeito || v.efeito }; }, ouvir = (frase, taxa) => tenta(() => Voz.ouvir({ texto: falaDoPix(frase, c(), { nome: 'Marina', reais: 10, mensagem: RECADO, taxa }), ...jeito() }));
        const topo = cartao('', h('div.campo', null, h('b', null, 'Agradecer em voz alta'), chave(a.ligado, x => { a.ligado = x; gravaVoz(); pintar(); }, 'Agradecer em voz alta')), a.ligado && !v.ligada && h('p.falha', { role: 'status' }, 'A voz do app está desligada. Ligue em ', h('a', { href: '#/voz' }, 'Voz do chat'), '.')); if (!a.ligado) return [topo];
        const linhas = h('div.frases'), ins = [], pf = () => { ins.length = 0; linhas.replaceChildren(...a.frases.map((t, i) => { const x = h('input', { type: 'text', value: t, maxLength: 160, 'aria-label': `Frase ${i + 1} do Pix`, onchange: () => { a.frases[i] = x.value; gravaVoz(); } }); ins.push(x); return h('div', null, x, soIcone('Ouvir a frase', 'tocar', () => ouvir(x.value)), a.frases.length > 1 && soIcone('Tirar a frase', 'fechar', () => { a.frases.splice(i, 1); gravaVoz(); pintar(); })); })); }; pf();
        const [assina, iA] = texto('fala', 'Assinatura', c().fala_assinatura, x => grava({ fala_assinatura: x }), () => ouvir(iA.value), 160);
        const [daTaxa] = texto('taxa', 'O que dizer da taxa', c().taxa, x => grava({ taxa: x }), () => ouvir(a.frases[0] || 'Obrigado {nome}', true), 90);
        const escolher = x => { grava({ voz: x }); pintar(); }, faixa = (nome, id, min, max, txt) => { const s = h('output', null, txt(c()[id] || v[id])), i = h('input', { type: 'range', min, max, step: .05, value: c()[id] || v[id], 'aria-label': nome, oninput: () => { s.textContent = txt(+i.value); }, onchange: () => { grava({ [id]: +i.value || .05 }); volta.hidden = false; } }); return h('div.campo.larga', null, h('span', null, nome), s, i); };
        const ef = h('select.sel', { 'aria-label': 'Efeito', onchange: () => { grava({ efeito: ef.value }); volta.hidden = false; } }, EFEITOS.map(([x, n]) => h('option', { value: x, selected: (c().efeito || '') === x }, x ? n : 'O mesmo do chat'))), x = c(), volta = botao('Usar tudo do chat', 'desfazer', () => { grava({ voz: '', velocidade: 0, tom: 0, efeito: '' }); pintar(); }); volta.hidden = !(x.voz || x.velocidade || x.tom || x.efeito);
        return [topo,
          cartao('O que ela diz', h('div.campo.larga', null, h('span', null, 'Pix', h('small', null, 'Com mais de uma frase, ela sorteia.')), linhas), h('div.linha', null, botao('Outra frase', 'mais', () => { a.frases.push('Valeu {nome}'); gravaVoz(); pintar(); })), assina, comFichas([...ins, iA], [['{nome}', 'Nome'], ['{pix}', 'Pix'], ['{valor}', 'Valor'], ['{comentario}', 'Mensagem']]),
            liga('fala_nome', 'Falar o nome'), liga('fala_mensagem', 'Ler a mensagem da pessoa', 'Passa pelos mesmos filtros do chat.'), liga('fala_valor', 'Falar o valor'), liga('fala_taxa', 'Falar quando a taxa for coberta', 'Quando a pessoa paga a taxa para o valor chegar inteiro para você.'), c().fala_taxa && daTaxa),
          cartao('Qual voz', h('div.vz-atual', null, soIcone('Ouvir a voz', 'tocar', () => ouvir(a.frases[0] || 'Obrigado {nome}')), h('span.vz-que', null, h('b', null, x.voz ? nomeVoz(x.voz) : 'A mesma do chat'), h('small', null, x.voz ? origemVoz(x.voz) : nomeVoz(v.voz)))), h('div.linha.cola', null, botao('Escolher outra voz', 'voz', () => catalogoVozes({ h, ic, janela, avisar, num: k.num || (n => Number(n).toLocaleString('pt-BR')) }, Voz, { atual: x.voz || v.voz, titulo: 'Voz do Pix', escolher, irConectar: () => { location.hash = '#/voz'; } })), volta),
            faixa('Velocidade', 'velocidade', .5, 2.5, y => String(Math.round(y * 100) / 100).replace('.', ',') + '×'), faixa('Tom', 'tom', .05, 2, y => y < .95 ? 'mais grave' : y > 1.05 ? 'mais agudo' : 'natural'), h('div.campo', null, h('span', null, 'Efeito'), ef))];
      },
      anima() {
        const linha = linhasDe(prova, pintar);
        const pe = c().visual === 'mensagem' && h('p.dica', null, 'Na Faixa com mensagem, valem a imagem, o som e o tempo. A animação só aparece no visual do seu tema.');
        return [h('p.dica', null, 'Cada tipo tem a sua animação, o seu som, o tempo na tela e a imagem. Mensagem comprida ganha mais tempo sozinha.'), pe, ...CASOS.slice(0, 3).map(([t, n]) => { const r = cfg().eventos[t], de = t !== 'pix_assinatura' && h('input.de', { type: 'number', min: 0, step: 'any', value: r.de, 'aria-label': n + ': a partir de quantos reais', onchange: () => { r.de = Math.max(t === 'pix' ? 0 : 1, +de.value || 0); de.value = r.de; salvar(); } });
          return linha('e' + t, n, r.ligado ? 'Ligado' : 'Desligado', r, () => testar(t), [de && h('label.cada', null, 'de', de, h('small', null, 'reais')), chave(r.ligado, v => { r.ligado = v; salvar(); pintar(); }, 'Mostrar ' + n)], 'pix'); })].filter(Boolean);
      },
      conta() {
        const i = h('input', { type: 'number', id: 'lp-real', min: 0, max: 100000, step: 'any', value: c().por_real, onchange: () => { const v = Math.min(1e5, Math.max(0, +i.value || 0)); i.value = v; grava({ por_real: v }); } });
        return [cartao('O Pix soma em', liga('nas_metas', 'Metas de moedas'), liga('nos_rankings', 'Rankings de moedas'), liga('na_maratona', 'Tempo da maratona'), h('div.campo', null, h('label', { htmlFor: 'lp-real' }, '1 real vale', h('small', null, 'Em moedas, para somar junto com os presentes.')), h('label.mini-campo', null, i, h('small', null, 'moedas')))),
          cartao('Meta de Pix', ...metaDePix()),
          cartao('Ações', h('p.dica', null, 'Um Pix, uma assinatura ou uma recompensa pode mudar a cena do OBS, tocar um som ou apertar uma tecla no jogo.'), h('div.linha.cola', null, botao('Criar ação', 'mais', () => acoesTela.nova({ nome: 'Pix chega', gatilho: { tipo: 'pix', de: 'pix', min: 0 }, acoes: [] }))))];
      },
      ligar() {
        const m = LivePix.agora, on = m.estado === 'ligado', sair = () => tenta(() => LivePix.sair(), 'Conta retirada deste computador.');
        if (on) return [cartao('Conta conectada', h('p.dica', null, 'Os códigos ficam só neste computador, protegidos pelo Windows.'), !m.completo && h('p.dica', null, 'Esta aplicação só deixa ler as mensagens. Assinaturas, recompensas e os controles de lá ficam de fora.'), h('div.linha.cola', null, botao('Sair da conta', 'fechar', sair))),
          m.completo && cartao('Alertas do próprio LivePix', h('p.dica', null, 'Se o widget do LivePix também está no seu OBS, o mesmo Pix aparece duas vezes. Deixe só um: tire o de lá do OBS ou pause aqui. Estes botões também ficam em Ao vivo.'), h('div.linha.cola', null, controles(botao, tenta)))].filter(Boolean);
        const id = h('input', { type: 'text', id: 'lp-id', autocomplete: 'off', spellcheck: false, placeholder: 'Client ID' }), seg = h('input', { type: 'password', id: 'lp-seg', autocomplete: 'off', spellcheck: false, placeholder: 'Client Secret' });
        const mandar = async () => { const cliente = id.value.trim(), segredo = seg.value.trim(); if (!cliente || !segredo) { avisar(cliente ? 'Cole o segredo também.' : 'Cole o Client ID primeiro.'); return (cliente ? seg : id).focus(); } if (await tenta(() => LivePix.conectar({ cliente, segredo }))) seg.value = id.value = ''; };
        return [cartao('Conectar a sua conta', m.estado === 'erro' && h('p.falha', { role: 'status' }, m.mensagem || 'Confira os códigos e tente de novo.'),
          h('ol.passos-obs', null, h('li', null, 'No LivePix, abra Configurações, API, e toque em Nova Aplicação. ', h('a.bt', { href: 'https://dashboard.livepix.gg/', target: '_blank', rel: 'noopener', onclick: e => { if (Dinamicas.abrirSite) { e.preventDefault(); Dinamicas.abrirSite('livepix'); } } }, ic('externo'), h('span', null, 'Abrir o LivePix'))), h('li', null, 'Copie os dois códigos que aparecem e cole aqui.')),
          h('form.form.lp-codigos', { onsubmit: e => { e.preventDefault(); mandar(); } }, h('div.campo.larga', null, h('label', { htmlFor: 'lp-id' }, 'Client ID'), id), h('div.campo.larga', null, h('label', { htmlFor: 'lp-seg' }, 'Segredo', h('small', null, 'Fica só neste computador, protegido pelo Windows. Não aparece nos overlays nem vai no perfil que você passa para alguém.')), seg), h('div.linha', null, m.tem_conta ? botao('Esquecer os códigos', 'lixo', sair) : h('span'), h('button.bt.forte', { type: 'submit', disabled: m.estado === 'conectando' }, ic('link'), h('span', null, m.estado === 'conectando' ? 'Conectando' : 'Conectar'))))),
          h('p.dica', null, 'As outras abas já funcionam antes de conectar: dá para deixar tudo pronto e testar.')];
      },
    };
    const pintar = () => { abas.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.a === aba)); corpo.replaceChildren(...partes[aba]()); };
    let feito; const mudou = () => { const m = LivePix.agora, j = JSON.stringify(m); if (j === feito) return; const primeira = !feito; feito = j; selo.className = 'bt selo-obs ' + m.estado; selo.replaceChildren(h('i'), h('span', null, SELO[m.estado] || 'Não conectado')); if (!primeira && aba === 'ligar') pintar(); };
    pintar(); mudou(); ligar(LivePix, mudou, corpo);
    const testes = h('div.testes', null, CASOS.slice(0, 3).map(([t, n]) => botao(n, 'tocar', () => testar(t))));
    return [cabeca('LivePix', 'O Pix e a assinatura viram alerta na live, do jeito que você escrever aqui.', selo), h('div.al-grade', null, h('div', null, abas, corpo), h('aside.al-lado', null, prova.el, h('b.lp-prova', null, 'Testar'), testes, controleSom()))];
  }
  return { pagina };
}
