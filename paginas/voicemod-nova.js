/* Voicemod: a voz de agora, qual presente muda ela, e os sons de lá com a imagem de cada um.
   O som marcado é o que está tocando: o motor ouve a saída do Voicemod e avisa quando acaba. */
import { Acoes, Voicemod } from './fonte.js';
import { imagemVm } from './mesa.js';
import { novaRegra } from './passos.js';
import { rolo, contarMesas, nomeMesa } from './rolo.js';
import { h, avisar, botao, duplo, enquanto, escolhePresente, escutando, ic, ir, linha, lista, paginas, parte, passo, seMudou, sel, semAcento, situacao, soIcone, tenta } from './kit.js';

const TONS = ['#3f6cf0', '#1d9a6c', '#c2387a', '#d08a1d', '#8a4fd0', '#1580a8', '#c1492e', '#6b7385'];
const figura = (tipo, x) => h('span.fig.sem', null, ic(tipo === 'som' ? 'sons' : x.id === 'nofx' ? 'microfone' : 'voz'), x.id !== 'nofx' && imagemVm(tipo, x.id));
const faz = d => tenta(() => Voicemod.fazer(d))(), nomeVoz = x => x.id === 'nofx' ? 'Minha voz' : x.nome, soPro = x => x.pode === false;
const criarAcao = r => paginas().acoesTela.nova({ gatilho: { tipo: 'presente', presente: '', min_moedas: 1 }, ...r });

/* ---------- presente que muda a voz: fica guardado em Ações e vale nos dois lugares ---------- */
function presentes() {
  const el = h('div.cartao.x-lista'), minha = r => r.gatilho.tipo === 'presente' && r.acoes.length === 1 && r.acoes[0].tipo === 'voicemod' && r.acoes[0].fazer === 'voz';
  const por = () => { const todas = Acoes.ler(), l = todas.filter(minha), vozes = Voicemod.agora.vozes.filter(x => x.id !== 'nofx'), grava = () => Acoes.gravar(todas);
    el.replaceChildren(...l.map(r => { const a = r.acoes[0], opc = vozes.map(x => [x.id, x.nome + (soPro(x) ? ' (Pro)' : '')]); if (!opc.some(x => x[0] === a.qual)) opc.unshift([a.qual, a.qual ? 'Voz que saiu do Voicemod' : 'Escolha a voz']);
      return h('div.x-l.vm-u' + (r.ligada ? '' : '.fora'), null, escolhePresente(r.gatilho.presente, n => { r.gatilho.presente = n; grava(); }, { vazio: 'Qualquer presente' }), ic('seta'), sel('Voz', opc, a.qual, v => { a.qual = v; grava(); }), passo('Por quanto tempo', a.volta || 0, { de: 5, max: 3600, un: ' s', ao: v => { a.volta = v; grava(); } }), soIcone('Tirar', 'lixo', () => { const antes = structuredClone(todas); todas.splice(todas.indexOf(r), 1); grava(); por(); avisar('Tirei. Em Ações também.', () => { Acoes.gravar(antes); por(); }); })); }),
    h('button.x-novo', { type: 'button', onclick() { const v = vozes.find(x => !soPro(x)); todas.push(novaRegra({ nome: 'Presente muda a minha voz', gatilho: { tipo: 'presente', presente: 'Doughnut' }, acoes: [{ tipo: 'voicemod', fazer: 'voz', qual: v?.id || '', volta: 15 }] })); grava(); por(); } }, ic('mais'), h('span', null, l.length ? 'Outro presente' : 'Escolher um presente'))); };
  por(); paginas().pronto.then(por); return el;
}

/* ---------- ligado ---------- */
function ligado() {
  let tocando = Voicemod.tocando, indo = false, mesa = '*', q = '', feito = '', vezes = '';
  const vozes = h('div.vm-v'), sons = h('div.vm-s.vm-rola', { role: 'group', 'aria-label': 'Sons do Voicemod', tabIndex: -1 }), R = rolo(sons), nada = h('p.nada', { hidden: true }), onde = h('span'), pV = parte('Minha voz agora', vozes), conta = h('small');
  const marca = id => { tocando = id; sons.querySelectorAll('button').forEach(b => { const t = b.dataset.som === id; b.classList.toggle('toca', t); b.setAttribute('aria-pressed', t); }); };
  const toca = async id => { const antes = tocando, era = antes === id; indo = true; marca(era ? '' : id); if (antes) await faz({ fazer: 'parar' }); if (!era && !await faz({ fazer: 'som', qual: id }) && tocando === id) marca(''); indo = false; };
  const serve = x => !q || semAcento(nomeVoz(x)).includes(q), cadeado = x => soPro(x) && h('small.vm-pro', { 'data-dica': 'Só com o Voicemod Pro' }, ic('cadeado'));
  const porV = () => { const m = Voicemod.agora, l = [{ id: 'nofx', nome: 'Minha voz' }, ...m.vozes.filter(x => x.id !== 'nofx')].filter(serve), usa = m.voz_ligada ? m.voz : 'nofx', k = JSON.stringify([l.map(x => [x.id, x.pode]), usa]); if (k === vezes) return; vezes = k; pV.hidden = !l.length;
    const y = vozes.scrollTop; vozes.replaceChildren(...l.map(x => h('button', { type: 'button', 'aria-pressed': x.id === usa, disabled: soPro(x), onclick: () => faz({ fazer: 'voz', qual: x.id }) }, figura('voz', x), h('b', null, nomeVoz(x)), cadeado(x)))); vozes.scrollTop = y; };
  const porS = () => { const m = Voicemod.agora, l = m.sons.filter(serve), M = contarMesas(l); if (mesa !== '*' && !M.some(x => x[0] === mesa)) mesa = '*'; const ver = mesa === '*' ? l : l.filter(x => nomeMesa(x) === mesa), k = JSON.stringify([mesa, q, ver.map(x => [x.id, x.pode])]); conta.textContent = `${l.length} de ${m.sons.length}`; conta.hidden = !q; if (k === feito) return; feito = k;
    seMudou(onde, [M, mesa], () => M.length > 1 && sel('Mesa do Voicemod', [['*', `Todas as mesas, ${l.length}`], ...M.map(([g, n]) => [g, `${g}, ${n}`])], mesa, v => { mesa = v; porS(); }));
    R.por(ver, (x, antes) => [mesa === '*' && M.length > 1 && (!antes || nomeMesa(antes) !== nomeMesa(x)) && h('h3', null, nomeMesa(x)), h('button' + (tocando === x.id ? '.toca' : ''), { type: 'button', 'data-som': x.id, disabled: soPro(x), title: x.nome, 'aria-pressed': tocando === x.id, style: `--c:${TONS[[...x.nome].reduce((a, c) => a + c.charCodeAt(0), 0) % 8]}`, onclick: () => toca(x.id) }, figura('som', x), h('b', null, x.nome), cadeado(x))].filter(Boolean)); nada.hidden = !!ver.length; nada.textContent = q ? 'Nenhum som com esse nome.' : 'O Voicemod não mandou sons.'; };
  const por = () => { porV(); porS(); }; por();
  const busca = h('input', { type: 'search', placeholder: 'Buscar som ou voz', 'aria-label': 'Buscar som ou voz', oninput: () => { q = semAcento(busca.value.trim()); mesa = '*'; por(); } });
  const el = h('div', null, h('div.x-barra', null, h('label.busca', null, ic('busca'), busca)), pV, parte('Presente muda a minha voz', presentes()), parte(h('div.x-tit', null, h('h2', null, 'Sons'), h('span', null, conta, onde)), sons, nada),
    lista('Usar na live', linha('acoes', 'Um presente toca um som daqui', botao('Criar ação', 'mais', () => criarAcao({ nome: 'Presente no Voicemod', acoes: [{ tipo: 'voicemod', fazer: 'som', qual: '', volta: 0 }] }), '.peq')), linha('sons', 'Na mesa de som e nos alertas', [botao('Mesa de som', null, () => ir('sons/mesa'), '.peq.fraco'), botao('Alertas', null, () => ir('alertas/cada'), '.peq.fraco')], { valor: 'Estes sons aparecem em todo lugar que escolhe som' })),
    lista('Conexão', linha('link', 'Chave do Voicemod', botao('Desconectar', null, () => Voicemod.gravar({ ligado: false }), '.peq'), { valor: 'Guardada neste computador' })));
  escutando(el, Voicemod.escutar, por); enquanto(el, vivo => Voicemod.aoTocar(v => { if (vivo() && v !== tocando && !(indo && !v)) marca(v); })); return el;
}

/* ---------- sem ligação ---------- */
function ligar() {
  const el = h('div'), por = () => { const m = Voicemod.agora, tem = Voicemod.ler().tem_chave, indo = m.estado === 'conectando';
    seMudou(el, [m.estado, m.mensagem, tem], () => { const c = h('input.x-txt', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: tem ? 'Chave guardada neste computador' : 'A chave que chegou no seu e-mail', 'aria-label': 'Chave do Voicemod' });
      return [lista('Conectar', m.estado === 'erro' && h('p.dica.falta', { role: 'status' }, m.mensagem || 'Abra o Voicemod e tente de novo.'), h('ol.x-passos', null, h('li', null, 'Peça a chave no site do Voicemod. É de graça e chega por e-mail.'), h('li', null, 'Deixe o Voicemod aberto e cole a chave aqui.')), h('div.x-l.cheia', null, h('form.x-env.vm-por', { onsubmit(e) { e.preventDefault(); const x = c.value.trim(); if (!x && !tem) { avisar('Cole a chave primeiro.'); return c.focus(); } Voicemod.gravar({ ligado: true, ...(x && { chave: x }) }); } }, c, h('button.bt.peq.forte', { type: 'submit', disabled: indo }, indo ? 'Conectando' : 'Conectar'))), h('div.pt-a', null, botao('Pedir a chave', 'externo', tenta(() => abrirSite('voicemod_chave')), '.peq'))),
        lista('Sem a chave', linha('teclas', 'O app aperta a tecla do som', botao('Criar ação', 'mais', () => criarAcao({ nome: 'Som do Voicemod', acoes: [{ tipo: 'tecla', tecla: '', ms: 80, vezes: 1 }] }), '.peq'), { dica: 'Dê um atalho de teclado ao som no Voicemod. O app aperta essa tecla quando chega o presente.' }))]; }); };
  por(); return escutando(el, Voicemod.escutar, por);
}
const abrirSite = site => import('./fonte.js').then(f => f.Dinamicas.abrirSite(site));

export function voicemod() {
  const corpo = h('div'), alto = h('span.x-c'); let era;
  const situ = situacao(() => { const m = Voicemod.agora; return m.estado === 'ligado' ? [1, 'Voicemod conectado.', `${m.vozes.length} vozes e ${m.sons.length} sons, com a imagem de cada um.`] : [0, { conectando: 'Conectando ao Voicemod.', erro: 'O Voicemod não conectou.' }[m.estado] || 'O Voicemod não está conectado.', m.estado === 'conectando' ? 'Aceite o pedido se ele perguntar.' : 'Com a chave, os sons e as vozes de lá entram no app.']; });
  const por = () => { const m = Voicemod.agora, on = m.estado === 'ligado'; situ.por(); seMudou(alto, [on, m.se_ouvindo], () => on ? [duplo(m.se_ouvindo, ['Ouvir a minha voz mudada', 'Você está ouvindo. Parar'], ['semfone', 'fone'], () => faz({ fazer: 'fone' }), '.est'), soIcone('Sortear uma voz', 'estrela', () => faz({ fazer: 'sorteia' })), soIcone('Buscar de novo no Voicemod', 'refazer', tenta(() => Voicemod.atualizar(), 'Lista atualizada.')), soIcone('Parar os sons', 'parar', () => faz({ fazer: 'parar' }))] : []); if (on !== era) { era = on; corpo.replaceChildren(on ? ligado() : ligar()); } };
  por(); escutando(corpo, Voicemod.escutar, por); return { acoes: [alto], corpo: [situ, corpo] };
}
