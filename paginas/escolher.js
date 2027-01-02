/* As duas janelas de escolher, iguais no app inteiro: um som e um presente.
   A busca e os grupos ficam parados no alto; só a lista rola. Um toque escolhe e fecha. */
import { Voicemod, meusSons, nomeVm } from './fonte.js';
import { h, num, nomePresente, beirada, botao, duplo, escutando, fichas, ic, ir, mimo, paginas as P, painel, sel, semAcento } from './kit.js';
import { rolo, contarMesas, nomeMesa } from './rolo.js';
import { vezes, curto, PERIODO } from './populares.js';

const seg = s => s ? String(s).replace('.', ',') + ' s' : '', busca = (dica, nome, ao) => h('label.busca', null, ic('busca'), h('input', { type: 'search', placeholder: dica, 'aria-label': nome, oninput: e => ao(e.target.value.trim()) }));
const grupos = (nome, itens, ao) => { const g = h('div.x-abas', { role: 'group', 'aria-label': nome }, itens.map(([v, n, i]) => h('button', { type: 'button', 'data-g': v, onclick: () => ao(v) }, i && ic(i), n))); beirada(g); g.marca = v => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === String(v))); return g; };

/* soSons: sem "som da animação" e "sem som" */
export function escolherSom(atual, volume, f, soSons) {
  const PG = P(), A = painel().ajustes, doVm = String(atual).startsWith('vm:'), l = h('div.ej-l', { tabIndex: -1 }), rola = rolo(l, 80), mesas = h('div.ej-m', { hidden: true }), est = { q: '', m: '*', g: doVm ? 'Voicemod' : meusSons.some(s => s.id === atual) ? 'Meus sons' : 'Todos' };
  const vm = () => Voicemod.agora, liga = () => vm().estado === 'ligado', sonsVm = () => liga() ? (vm().sons || []).map(s => ({ id: 'vm:' + s.id, nome: s.nome, grupo: 'Voicemod', mesa: nomeMesa(s), sub: s.grupo || 'Voicemod', nao: s.pode === false })) : [];
  const fica = id => { d.close(); if (String(id).startsWith('vm:')) nomeVm(id); f(id); };
  const um = s => h('div.x-l.ej-i' + (s.id === atual ? '.esc' : ''), null, PG.botaoTocar(() => s.id, 'Ouvir ' + s.nome, () => volume), h('button.ej-b', { type: 'button', disabled: s.nao, 'aria-pressed': s.id === atual, onclick: () => fica(s.id) }, h('b', null, s.nome), h('small', null, s.nao ? 'Só com o Voicemod Pro' : s.sub || [s.grupo, seg(s.segundos)].filter(Boolean).join(', '))), s.id === atual && h('span.kt-ok', null, ic('certo'), 'Em uso'));
  const semVm = () => { const vai = vm().estado === 'conectando'; return h('div.ej-v', { role: 'status' }, ic('fone'), h('b', null, vai ? 'Conectando ao Voicemod' : 'O Voicemod não está conectado'), h('p', null, vai ? 'Os sons aparecem aqui assim que ele responder.' : doVm && atual.length > 3 ? `Agora usa ${PG.nomeSom(atual)}. Ele volta a tocar quando você conectar.` : 'Deixe o Voicemod aberto e conecte uma vez. Os sons de lá aparecem aqui.'), !vai && botao('Conectar', 'link', () => { d.close(); ir('voicemod'); }, '.peq.forte')); };
  const por = manter => {
    const noVm = est.g === 'Voicemod', q = semAcento(est.q).split(/\s+/).filter(Boolean); abas.marca(est.g); mesas.hidden = true;
    if (noVm && !liga()) { rola.por([]); return l.append(semVm()); }
    let t = [...meusSons, ...sonsVm(), ...PG.sonsDoApp()].filter(s => (est.g === 'Todos' || (est.g === 'Favoritos' ? A.favoritos.includes(s.id) : est.g === 'Meus sons' ? meusSons.includes(s) : s.grupo === est.g)) && q.every(x => semAcento(`${s.nome} ${s.sub || s.grupo}`).includes(x)));
    if (noVm) { const M = contarMesas(t.map(s => ({ grupo: s.mesa }))); if (!M.some(([n]) => n === est.m)) est.m = '*'; if (M.length > 1) { mesas.hidden = false; mesas.replaceChildren(sel('Mesa do Voicemod', [['*', `Todas as mesas, ${t.length}`], ...M.map(([n, c]) => [n, `${n}, ${c}`])], est.m, v => { est.m = v; por(); })); } if (est.m !== '*') t = t.filter(s => s.mesa === est.m); }
    rola.por(t, um, manter, manter ? 0 : t.findIndex(s => s.id === atual) + 1);
    if (!t.length) l.append(h('p.nada', null, est.q ? 'Nenhum som com esse nome.' : est.g === 'Meus sons' ? 'Nenhum som seu ainda. Use o botão Enviar som.' : est.g === 'Favoritos' ? 'Nenhum favorito ainda. Na Biblioteca, toque no coração de um som.' : noVm ? 'O Voicemod não mandou nenhum som. Ponha sons no soundboard de lá.' : 'Nenhum som aqui.'));
  };
  const abas = grupos('De onde vem o som', [['Todos', 'Todos'], ['Meus sons', 'Meus sons'], ['Voicemod', 'Voicemod', 'fone'], ['Favoritos', 'Favoritos', 'coracao'], ...[...new Set(PG.sonsDoApp().map(s => s.grupo))].map(g => [g, g])], g => { est.g = g; est.m = '*'; por(); });
  const d = PG.janela('Escolher som', h('div.ej', null, h('div.ej-t', null, busca('Buscar em todos os sons', 'Buscar som', q => { est.q = q; est.m = '*'; if (q && est.g !== 'Voicemod') est.g = 'Todos'; por(); }), ...(soSons ? [] : [botao('Da animação', 'estrela', () => fica('cena'), '.peq' + (atual === 'cena' ? '.esc' : '')), botao('Sem som', 'mudo', () => fica('nenhum'), '.peq' + (atual === 'nenhum' ? '.esc' : ''))]), PG.envio('Enviar som', x => fica(x.id), '.peq')), abas, mesas, l), '.esj');
  d.addEventListener('close', PG.calaMarcado); por(); l.querySelector('.esc')?.scrollIntoView({ block: 'nearest' }); abas.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const k = () => vm().estado + (vm().sons?.length || 0); let k0 = k(); escutando(d, Voicemod.escutar, () => { if (k0 !== (k0 = k())) por(true); });
}

const FAIXAS = [['Todos', 0, 1e9], ['Até 9', 0, 9], ['10 a 99', 10, 99], ['100 a 999', 100, 999], ['1.000 a 9.999', 1000, 9999], ['10.000 ou mais', 1e4, 1e9]], lembra = { ordem: 'barato' };
export function escolherPresente(f, atual) {
  const PG = P(), cfg = PG.cfg(), g = h('div.ej-l.ej-g', { tabIndex: -1 }), rola = rolo(g, 90), conta = h('small.ej-n', { role: 'status' }), nota = h('p.dica', { hidden: true }, `Lista aproximada e fixa: os mais enviados nas lives que o site TikMonitor acompanhou, de ${PERIODO}. Junta vários países. O TikTok não publica esse ranking.`), est = { q: '', f: 0, o: lembra.ordem, fav: false, pop: false, rec: {} };
  const um = p => h('div.ej-p', null, h('button', { type: 'button', 'data-p': p.nome, 'aria-pressed': p.nome === atual, onclick: () => { d.close(); f(p); } }, mimo(p.nome), h('b', null, nomePresente(p.nome)), h('small', null, est.pop ? curto(vezes(p.nome)) + ' envios' : est.o === 'mais' ? `${num(est.rec[p.nome])} ${est.rec[p.nome] === 1 ? 'recebido' : 'recebidos'}` : `${num(p.moedas)} ${p.moedas === 1 ? 'moeda' : 'moedas'}`)),
    duplo(PG.favs.has(p.nome), ['Favoritar ' + nomePresente(p.nome), 'Tirar dos favoritos'], ['coracao', 'coracao'], () => { PG.favoritar(p.nome); if (est.fav) por(true); }, '.cora'));
  const por = manter => {
    const [, a, b] = FAIXAS[est.f], q = semAcento(est.q); faixas.marca(est.f); nota.hidden = !est.pop;
    let l = PG.listaDePresentes().filter(p => p.moedas >= a && p.moedas <= b && (!q || semAcento(p.nome + ' ' + nomePresente(p.nome)).includes(q) || String(p.moedas) === q.replace(/\D/g, '')));
    if (est.fav) l = l.filter(p => PG.favs.has(p.nome)); if (est.pop) l = l.filter(p => vezes(p.nome)); if (est.o === 'meus') l = l.filter(p => cfg.presentes[p.nome]); if (est.o === 'mais') l = l.filter(p => est.rec[p.nome]);
    l.sort(est.pop ? (x, y) => vezes(y.nome) - vezes(x.nome) : est.o === 'mais' ? (x, y) => est.rec[y.nome] - est.rec[x.nome] : est.o === 'nome' ? (x, y) => nomePresente(x.nome).localeCompare(nomePresente(y.nome)) : est.o === 'caro' ? (x, y) => y.moedas - x.moedas : (x, y) => x.moedas - y.moedas); if (!est.pop && est.o !== 'mais') l.sort((x, y) => PG.favs.has(y.nome) - PG.favs.has(x.nome));
    conta.textContent = l.length === 1 ? '1 presente' : num(l.length) + ' presentes'; rola.por(l, um, manter, manter ? 0 : atual ? Math.min(400, l.findIndex(p => p.nome === atual) + 1) : 0);
    if (!l.length) g.append(h('p.nada', null, est.q ? 'Nenhum presente com esse nome ou preço.' : est.fav ? 'Nenhum favorito aqui. Toque no coração de um presente.' : est.o === 'mais' ? 'Nenhum presente recebido nas lives guardadas ainda.' : est.o === 'meus' ? 'Nenhum presente com animação própria ainda.' : 'Nenhum presente nessa faixa.'));
  };
  const faixas = grupos('Faixa de preço', FAIXAS.map(([n], i) => [i, n]), i => { est.f = +i; por(); }), ordem = h('select.sel', { 'aria-label': 'Ordem', onchange: async e => { lembra.ordem = est.o = e.target.value; if (est.o === 'mais') est.rec = await PG.recebidos(); por(); } }, [['barato', 'Mais baratos'], ['caro', 'Mais caros'], ['nome', 'Por nome'], ['mais', 'Mais recebidos'], ['meus', 'Com animação própria']].map(([v, n]) => h('option', { value: v, selected: v === est.o }, n)));
  const d = PG.janela('Escolher presente', h('div.ej', null, h('div.ej-t', null, busca('Nome ou preço', 'Buscar presente', q => { est.q = q; por(); }), ordem, duplo(false, ['Só os favoritos', 'Ver todos'], ['coracao', 'coracao'], on => { est.fav = on; por(); }, '.cora'), duplo(false, ['Os mais enviados no TikTok', 'Ver todos'], ['trofeu', 'trofeu'], on => { est.pop = on; por(); })), faixas, nota, conta, g), '.esj');
  PG.pronto.then(async () => { if (est.o === 'mais') est.rec = await PG.recebidos(); por(); if (atual) g.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); });
}
