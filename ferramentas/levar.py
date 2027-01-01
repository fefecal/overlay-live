"""Traz o design para dentro do app: copia as páginas e troca só o que liga o painel ao motor.
Uso: levar.py <pasta do design> <pasta paginas>. Para na primeira troca que não couber."""
import json, shutil, sys
from pathlib import Path

origem, destino = Path(sys.argv[1]), Path(sys.argv[2])
aqui = Path(__file__).parent / 'ligacao'

def trocar(texto, lista, nome):
    for antes, depois in lista:
        if texto.count(antes) != 1:
            sys.exit(f'{nome}: {texto.count(antes)}x {antes[:110]!r}')
        texto = texto.replace(antes, depois)
    return texto

PAINEL = [
    ("function vestir() { document.documentElement.dataset.tema = ajustes.tema;", "/* a live começou: mostra o Ao vivo, uma vez por live */\nlet noAr = false; Live.ouvir(() => { const e = Live.estado.conexao?.estado; if (e === 'ao_vivo') { if (!noAr && ajustes.irAoVivo !== false && !location.hash.startsWith('#/aovivo') && !document.querySelector('dialog[open]')) location.hash = '#/aovivo'; noAr = true; } else if (e === 'desligado' || e === 'fora_do_ar') noAr = false; });\nfunction vestir() { document.documentElement.dataset.tema = ajustes.tema;"),
    ("const avisar = (t, desfazer) => {", "const avisar = (t, desfazer, rotulo = 'Desfazer') => {"),
    ("desfazer(); a.remove(); } }, 'Desfazer'));", "desfazer(); a.remove(); } }, rotulo));"),
    ("const doCombo = { receber: m => v.peca?.receber(m), testar: i => v.peca?.testar(i) };",
     "/* os tamanhos de combo também vão para a fonte aberta no OBS */\n  const doCombo = { receber(m) { v.peca?.receber(m); noObs({ m: m.t === 'evento' ? { t: 'evento', v: { soma: m.v.quantidade || 1, ...m.v, teste: true } } : m }); }, testar };"),
    ("import { TIPOS, INICIAIS, Exemplo, ler, guardar, link, catalogo, tocar, pararSom } from './fonte.js';",
     "import { TIPOS, INICIAIS, Exemplo, Live, NoObs, ler, guardar, link, catalogo, tocar, pararSom, aoMudar, aoFalhar } from './fonte.js';\nimport { versao, testesNoObs } from './ligacao.js';\nimport { folga } from './folga.js';"),
    ("const salvar = () => {", "aoMudar(v => { const antes = new Map(meus.map(o => [o.id, o])); meus = v.filter(o => MOD[o.tipo]).map(o => antes.has(o.id) ? Object.assign(antes.get(o.id), o) : o); contagem(); }); aoFalhar(t => avisar(t));\nconst salvar = () => {"),
    # Atividade e números são da live de verdade
    ("if (m.t === 'evento') atividade(m.v); if (m.t === 'parte' && m.n === 'numeros' && !batendo) batendo = setTimeout(() => { batendo = 0; numerosVivos(); }, 300); });",
     "});\nLive.ouvir(m => { if (m.t === 'evento') atividade(m.v); if (m.t === 'historico') refazerAtividade(); if (m.t === 'parte' && m.n === 'numeros' && !batendo) batendo = setTimeout(() => { batendo = 0; numerosVivos(); }, 300); });"),
    ("h('img', { src: e.foto, alt: '' }), h('b', null, e.nome)", "e.foto ? h('img', { src: e.foto, alt: '' }) : h('i.semfoto', null, [...e.nome || '?'][0].toUpperCase()), h('b', null, e.nome)"),
    ("h('b', null, 'Overlay Live')), CX.cartao()", "h('b', null, 'Overlay Live'), versao()), CX.cartao()"),
    ("comentario: e => e.texto }", "comentario: e => e.texto, assinar: () => 'assinou o canal', aviso: e => e.texto, jogo: e => e.resultado?.indice < 0 ? 'O chefe venceu' : 'venceu ' + ({ chefe: 'o chefão', corrida: 'a corrida', arena: 'a arena', palavra: 'a palavra secreta', quiz: 'o quiz' }[e.resultado?.id] || 'o jogo') }"),
    ("function atividade(e) { const l = $('#atividade'); if (!l) return;", "const refazerAtividade = () => { const l = $('#atividade'); if (!l) return; l.replaceChildren(); Live.historico.forEach(atividade); if (!l.children.length) l.append(h('li.vazia', null, 'Quando a live começar, os presentes, seguidores e comentários aparecem aqui.')); };\nfunction atividade(e) { const l = $('#atividade'); if (!l) return; l.querySelector('.vazia')?.remove();"),
    ("e.textContent = num(Exemplo.estado.numeros[e.dataset.num]);", "e.textContent = num(Live.estado.numeros[e.dataset.num]);"),
    ("h('b', { 'data-num': k }, num(Exemplo.estado.numeros[k]))", "h('b', { 'data-num': k }, num(Live.estado.numeros[k]))"),
    ("if (area === 'inicio' || !area) for (const t of ['seguir', 'comentario', 'curtidas', 'presente', 'comentario', 'compartilhar']) Exemplo.disparar(t, { quieto: true });", "refazerAtividade();"),
    # Com um link aberto no OBS, o som do simulador sai só por lá; fechar o simulador não mexe na fila de verdade
    ("const amostra = (tipo, x = {})", "const comSomDoSimulador = Object.create(comSom, { toca: { get: () => Live.toca ? ajustes.volume : 0 } });\nconst comSomNoPalco = o => Object.create(comSom, { toca: { get: () => o.id === 'jg' && !Live.toca && meus.some(x => x.tipo === o.tipo && NoObs.noAr(x.id)) || NoObs.somLa(o.id === 'prova' ? meus.filter(x => ['alerta', 'momento'].includes(x.tipo)).map(x => x.id) : [o.id], o.id === 'prova') ? 0 : ajustes.volume } }); // o teste toca aqui, junto da prévia, e a cópia no OBS vai muda; com a live no ar é o contrário, porque quem assiste vê o OBS\nconst semJogo = Object.create(Exemplo.estado, { jogo: { value: null } }); // os cartões da página Jogos ficam sempre na amostra\nconst amostra = (tipo, x = {})"),
    ("montar(o, MOD[o.tipo], som ? comSom : Exemplo.estado", "montar(o, MOD[o.tipo], som ? comSomDoSimulador : Exemplo.estado"),
    ("som ? soNoTeste(comSom) : Exemplo.estado, Exemplo.conversa); suporte", "som ? soNoTeste(comSomNoPalco(o)) : o.id.startsWith('j-') ? semJogo : Exemplo.estado, Exemplo.conversa); suporte"),
    # Os botões de teste também aparecem no OBS
    ("  let tc; const prova = f => {", "  const noObs = x => { novo || NoObs.mandar({ ids: [o.id], mudo: ajustes.volume > 0 && !NoObs.somLa([o.id]), ...x }); }, noFim = a => ({ t: 'alerta', v: { ...a, fim: Date.now() + 5200 } });\n  const testar = i => { v.peca?.testar(i, () => amostra('presente')); noObs({ i, amostras: Array.from({ length: 12 }, () => amostra('presente')), partes: NoObs.partes(m.usa) }); }, dispara = (...x) => { const e = Exemplo.disparar(...x); noObs({ m: { t: 'evento', v: { soma: e.quantidade || 1, ...e, teste: true } } }); };\n  const testaMeta = q => { noObs({}); setTimeout(() => testarMeta(o, q), 60); /* o OBS fica mudo antes, porque o som sai daqui */ if (q === 'mais') return; const op = { ...padroes(m, o.estilo), ...o.opcoes }; if (!op.meta || !Metas.ler().some(x => x.id === op.meta)) noObs({ quase: { conta: op.conta, alvo: op.alvo, passo: op.passo, modo: op.modo, q }, m: { t: 'evento', v: { ...amostra('presente'), teste: true } } }); };\n  let tc; const prova = f => {"),
    ("const manda = a => v.peca?.receber({ t: 'alerta', v: a }); if (f !== 'combo')", "const manda = a => { v.peca?.receber({ t: 'alerta', v: a }); noObs({ m: noFim(a) }); }; if (f !== 'combo')"),
    ("botao(n, 'tocar', () => v.peca?.testar(i, () => amostra('presente')), i", "botao(n, 'tocar', () => testar(i), i"),
    ("const mostraFala = x => v.peca?.testar(x);", "const mostraFala = x => testar(x);"),
    ("botao('Mandar presente', 'tocar', () => Exemplo.disparar(", "botao('Mandar presente', 'tocar', () => dispara("),
    ("() => testarMeta(o, .92))", "() => testaMeta(.92))"),
    ("() => testarMeta(o, 1))]", "() => testaMeta(1))]"),
    ("() => testarMeta(o, 'mais'))", "() => testaMeta('mais'))"),
    ("setTimeout(() => v.peca.receber({ t: 'evento', v: amostra(t) }), i * 200);", "setTimeout(() => { const e = { ...amostra(t), soma: 1, teste: true }; v.peca.receber({ t: 'evento', v: e }); noObs({ m: { t: 'evento', v: e } }); }, i * 200);"),
    ("...o.opcoes }; Exemplo.disparar('presente', { presente: Math.random() < .5 ? op.a : op.b", "...o.opcoes }; dispara('presente', { presente: Math.random() < .5 ? op.a : op.b"),
    ("setTimeout(() => Exemplo.disparar('presente', { id, pessoa,", "setTimeout(() => dispara('presente', { id, pessoa,"),
    ("} else Exemplo.disparar('presente', {", "} else if (o.tipo === 'ultimo' && { seguidor: 'seguir', compartilhou: 'compartilhar' }[o.opcoes.que ?? 'seguidor']) dispara({ seguidor: 'seguir', compartilhou: 'compartilhar' }[o.opcoes.que ?? 'seguidor'], { quieto: true }); else dispara('presente', {"),
    ("() => Exemplo.disparar('comentario')) : '')), h('h3', null, 'Estilo')", "() => dispara('comentario')) : '')), m.testes || testes || ['meta', 'metaviva', 'presentes', 'efeito', 'destaques', 'sequencia', 'duelo', 'ultimo', 'chat'].includes(o.tipo) ? testesNoObs(() => [o.id], novo) : '', h('h3', null, 'Estilo')"),
    ("$('#sim').replaceChildren(); Exemplo.limpar(); return;", "$('#sim').replaceChildren(); Exemplo.limpar(true); return;"),
    ("medida = o => tamanhoDe(o).map(Math.round)", "medida = o => tamanhoDe(o).map(x => Math.round(x + 2 * folga(o.tipo)))"),
    ("Exemplo.preparar(); await", "if (!ler('meus', null)) salvar(); Exemplo.preparar(); await"),
]
PAGINAS = [
    ("import { Exemplo, ler, guardar, catalogo,", "import { abrirSite, enviar, Exemplo, ler, guardar, catalogo,"),
    ("const l = new FileReader(); l.onload = () => { r.imagem = l.result; feito(); pintarImg(); provar(); }; l.readAsDataURL(a); }",
     "enviar('imagens', a).then(n => { r.imagem = '/imagens/' + encodeURIComponent(n); feito(); pintarImg(); provar(); }, e => avisar(e.message)); }"),
    # O palco de prova também aparece nos overlays de alerta abertos no OBS. Só os botões de teste: mudar uma regra mostra apenas aqui
    ("import { abrirSite, enviar, Exemplo,", "import { testesNoObs } from './ligacao.js';\nimport { abrirSite, enviar, NoObs, Exemplo,"),
    ("  function palcoDeProva() {", "  let soAqui = false; const calado = f => () => { soAqui = true; try { f(); } finally { soAqui = false; } }, dosAlertas = () => meus().filter(o => ['alerta', 'momento'].includes(o.tipo)).map(o => o.id);\n  function palcoDeProva() {"),
    ("let tc, ts, n = 0;\n", "let tc, ts, n = 0, mudo;\n    const mostra = a => { v.peca?.receber({ t: 'alerta', v: a }); mudo || NoObs.mandar({ mudo: ajustes.volume > 0 && !NoObs.somLa(dosAlertas(), true), tipos: ['alerta', 'momento'], m: { t: 'alerta', v: a } }); };\n"),
    ("fim: Date.now() + dura * 1e3 }; v.peca?.receber({ t: 'alerta', v: a }); return a;", "fim: Date.now() + dura * 1e3 }; mostra(a); return a;"),
    ("const parar = () => { clearInterval(tc);", "const parar = () => { mudo = NoObs.soAqui = soAqui; clearInterval(tc);"),
    ("v.peca?.receber({ t: 'alerta', v: { ...a, quantidade: q, moedas: q * p.moedas, nivel: nivel(q * p.moedas), fim: Date.now() + Math.max(2600, q >= ate && grande ? 1e3 * tempoDoMarco(m) : 0) } });", "mostra({ ...a, quantidade: q, moedas: q * p.moedas, nivel: nivel(q * p.moedas), fim: Date.now() + Math.max(2600, q >= ate && grande ? 1e3 * tempoDoMarco(m) : 0) });"),
    ("editorRegra(r, provar, pintarCab, presente)", "editorRegra(r, calado(provar), pintarCab, presente)"),
    ("editorRegra(r, provar)]", "editorRegra(r, calado(provar))]"),
    ("!prova.tocou && prova.presente(achar('Galaxy')), 700)", "!prova.tocou && calado(() => prova.presente(achar('Galaxy')))(), 700)"),
    ("prova.el, testes, controleSom()", "prova.el, testes, testesNoObs(dosAlertas), controleSom()"),
    ("h('aside.al-lado', null, prova.el, ficha)", "h('aside.al-lado', null, prova.el, testesNoObs(dosAlertas), ficha)"),
    # No app este volume é o da live
    ("'aria-label': 'Volume dos testes'", "'aria-label': 'Volume geral'"),
    ("'Volume dos testes', i)", "'Volume geral', i)"),
    ("target: '_blank', rel: 'noopener' }", "onclick: e => { e.preventDefault(); abrirSite('myinstants'); } }"),
]
# O mesmo overlay pode estar aberto em outro link: cada um sabe se é ele que faz som
CENA = [("monta(o, mod, estado, conversa)", "monta(o, mod, typeof estado === 'function' ? estado(o.id) : estado, conversa)")]
RESUMO = [("if (Lives.planilha) return Lives.planilha();",
           "if (Lives.planilha) return Lives.planilha().then(c => avisar(`Planilha salva em ${c}`, Lives.abrirBaixados, 'Abrir pasta'), e => avisar(e.message));")]
AOVIVO = [("h('h1', null, 'Ao vivo'), nums, tam)",
           "h('h1', null, 'Ao vivo'), nums, h('span.linha', null, botaoLeve(k, Vivo.leve), tam))")]
METAS = [("'Testar aqui:'", "'Testar aqui e no OBS:'")]
# Os botões de simular do design viram eventos de teste no motor
JOGOS = [("D.demo && botao('Encher de gente'", "botao('Encher de gente'"), ("D.demo && botao(['palavra', 'quiz']", "botao(['palavra', 'quiz']")]
PECA = [
    ("el, atualizar, tamanho,", "el, atualizar, tamanho, mod,"),
    ("if (m.t === 'alerta') mod.alerta?.(no, c, m.v);", "if (m.t === 'alerta') { const a = m.v, meu = a && (!a.overlay || a.overlay === overlay.id); mod.alerta?.(no, c, !meu ? null : a.imagem_propria ? { ...a, imagem: a.imagem_propria } : a); }\n      if (m.t === 'por_cima') porCima(m.v);"),
]

# Conjuntos: Vigília e Clareira foram recusados; a Vila entra
FORA = ('tema-vila*', 'tema-catedral*', 'vigilia*', 'clareira*', 'vila.*', 'catedral.*', 'conjunto.js', 'conjuntos', 'almendra*', 'bellota*', 'goudy*', 'cormorant*', 'OFL-almendra.txt', 'OFL-bellota*', 'OFL-goudy*', 'OFL-cormorant*')
shutil.rmtree(destino / 'overlays')
for item in origem.iterdir():
    if item.name in ('folha.html', 'peso.html', 'voz-exemplo.js', 'acoes-exemplo.js', 'metas-exemplo.js', 'conexoes-exemplo.js', 'jogos-exemplo.js', 'fonte.js', 'mimos.js', 'sons', 'sons.json', *FORA):
        continue
    if item.is_dir():
        shutil.copytree(item, destino / item.name, dirs_exist_ok=True, ignore=shutil.ignore_patterns(*FORA))
    else:
        shutil.copyfile(item, destino / item.name)
# Os sons já estão no app; do design entram só os que faltam
nossos, deles = (json.loads((p / 'sons.json').read_text()) for p in (destino, origem))
tem = {s['id'] for s in nossos['sons']}
for s in deles['sons']:
    if s['id'] not in tem:
        shutil.copyfile(origem / 'sons' / f"{s['id']}.ogg", destino / 'sons' / f"{s['id']}.ogg")
        nossos['sons'].append(s)
(destino / 'sons.json').write_text(json.dumps(nossos, ensure_ascii=False, separators=(',', ':')))
for item in aqui.iterdir():
    # recarregar.js não é overlay, mas é de lá que a página do OBS carrega o que o motor pede.
    alvo = destino / 'overlays' if item.stem in ('imagem', 'recarregar') else destino
    shutil.copyfile(item, alvo / item.name)
for nome, lista in (('painel.js', PAINEL), ('paginas.js', PAGINAS), ('peca.js', PECA), ('cena.js', CENA), ('metas-tela.js', METAS), ('jogos.js', JOGOS), ('resumo.js', RESUMO), ('aovivo.js', AOVIVO)):
    arquivo = destino / nome
    arquivo.write_text(trocar(arquivo.read_text(), lista, nome))
inicio = destino / 'index.html'
inicio.write_text(trocar(inicio.read_text(), [
    ('<link rel="stylesheet" href="painel.css">', '<link rel="stylesheet" href="painel.css">\n<link rel="stylesheet" href="ligacao.css">'),
], 'index.html'))
