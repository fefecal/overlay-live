import { aVista, acharPresente, encher, h, imagem, num, relogio, txt } from '../peca.js';
import { estilos } from '../familias.js';
import { Cena, CENA } from '../cena-reset.js';
import { brilhos, meio, voar, pulo, subir, soar, novoSegundo, M } from '../jogada.js';
/* Reset ou Salvar: um presente manda zerar e o outro salva antes de o tempo acabar. Quem conta é o motor.
   A classe leilao empresta as placas que os temas já têm (.lider e .tempo): tema novo veste este aqui sem regra própria. */
const T = { cena: CENA, linha: [380, 100], coluna: [170, 290] }, VAZIO = { fase: 'parado' };
const daqui = (n, c) => n._teste || c.estado.salvar || VAZIO, resta = s => Math.max(0, ((s.fim || 0) - (s.pausada || Date.now())) / 1000);
export default {
  enxuto: true, /* em cena o fundo é outro, e nasce desligado */ seCaixa: o => o.formato !== 'cena', novo: { caixa_t: false, formato: 'cena', t_salvou: 'Salvo!', t_zerou: 'Reset!' },
  nome: 'Reset ou Salvar', grupo: 'Dinâmicas', tamanho: ({ o }) => T[o.formato] || T.linha, usa: ['salvar', 'toca'], resumo: 'Um presente manda zerar e outro salva. O chat decide antes de o tempo acabar.',
  estilos: estilos(), testes: ['Alguém manda zerar', 'Alguém salva', 'O tempo acaba'],
  opcoes: [{ id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['cena', 'Animado, com chifres e asas'], ['linha', 'Enxuto, deitado'], ['coluna', 'Enxuto, em pé, para o canto']], padrao: 'linha', refaz: true }, { id: 't_reset', nome: 'Texto do reset', tipo: 'texto', padrao: 'Reset' }, { id: 't_salva', nome: 'Texto para salvar', tipo: 'texto', padrao: 'Salvar' }, { id: 't_salvou', nome: 'Texto ao salvar', tipo: 'texto', padrao: 'Salvou!' }, { id: 't_zerou', nome: 'Texto quando o tempo acaba', tipo: 'texto', padrao: 'Resetou!' }, { id: 'fundo_c', nome: 'Fundo atrás da palavra', tipo: 'liga', padrao: false, se: o => o.formato === 'cena' }, { id: 'quem', nome: 'Mostrar quem mandou e quem salvou', tipo: 'liga', padrao: true }, { id: 'guardados', nome: 'Mostrar quantos estão guardados', tipo: 'liga', padrao: true }, { id: 'so_conta', nome: 'Aparecer só quando alguém mandar zerar', tipo: 'liga', padrao: false }, { id: 'c_reset', nome: 'Cor do lado que zera', tipo: 'cor', padrao: '#ff4757' }, { id: 'c_salva', nome: 'Cor do lado que salva', tipo: 'cor', padrao: '#22c98a' }, { id: 'som', nome: 'Sons', tipo: 'liga', padrao: true }],
  criar({ o }) {
    if (o.formato === 'cena') { const n = h('div.salvar.f-cena'); n._cena = new Cena(n); return n; }
    const lado = q => h('div.lider.lado.' + q, null, h('span.mimo-c', null, h('span.quantos.tts', { hidden: true })), h('b.oq.corta'));
    return h('div.salvar.leilao.caixa.f-' + o.formato, null, h('div.fila', null, lado('reset'), h('div.conta', { hidden: true }, h('b.tempo'), h('span.quem.corta')), lado('salva')), h('div.trilho', { hidden: true }, h('i.cheio')), h('div.fim', { hidden: true }, h('b'), h('small.corta')));
  },
  pintar(n, c) {
    const { o, estado } = c, s = daqui(n, c), conta = s.fase === 'contando', acabou = s.fase === 'salvo' || s.fase === 'zerou', [w, a] = T[o.formato] || T.linha;
    if (!aVista(n, conta || acabou || n._teste || estado.demo || !o.so_conta)) { n._fase = s.fase; if (n._cena) n._cena.fase = s.fase; return; } if (n._cena) return n._cena.pintar(c, s); brilhos(n, w, a); n.style.setProperty('--cr', o.c_reset); n.style.setProperty('--cs', o.c_salva);
    for (const [q, p, t] of [['reset', s.reset, o.t_reset], ['salva', s.salva, o.t_salva]]) { const e = n.querySelector('.lado.' + q), src = acharPresente(estado.catalogo, p)?.imagem, m = e.firstChild; txt(e, '.oq', t); e.querySelector('.oq').hidden = !t || conta; if (m._k !== src) { m._k = src; m.querySelector('.mimo')?.remove(); if (src) m.prepend(imagem(src, 'mimo')); } }
    /* no presente que salva: contando, quantos faltam; esperando, quantos já estão guardados */
    const Q = n.querySelector('.salva .quantos'), falta = conta ? s.faltam || 1 : 0, tem = s.guardados || 0, mais = conta ? falta > 1 && '×' + num(falta) : o.guardados && tem > 0 && num(tem); Q.hidden = !mais; txt(Q.parentNode, '.quantos', mais || ''); Q.classList.toggle('tem', !conta); if (n._guard != null && tem > n._guard && !conta) pulo(Q.parentNode, 1.25); const segurou1 = n._guard > tem && s.pediu && !conta && !acabou; n._guard = tem;
    n.classList.toggle('contando', conta); n.querySelector('.conta').hidden = n.querySelector('.trilho').hidden = !conta; if (conta) { txt(n, '.quem', s.pausada ? 'Pausado' : o.quem ? s.pediu?.nome || '' : ''); }
    /* o que mudou desde a última vez */
    const antes = n._fase, pediu = conta && (antes !== 'contando' || (s.pedidos || 0) > (n._ped || 0)), segurou = conta && antes === 'contando' && (s.salvos || 0) > (n._sal || 0); n._fase = s.fase; n._ped = s.pedidos || 0; n._sal = s.salvos || 0; n.classList.toggle('acabou', acabou); if (!acabou) n.querySelector('.fim').hidden = true;
    if (antes !== undefined) { if (pediu) this.bate(n, c, 'reset', antes !== 'contando'); if (segurou) this.bate(n, c, 'salva'); if (segurou1) { this.bate(n, c, 'reset'); subir(n, 'Segurou!', [w / 2, a / 2 - 20], '.segura'); } if (acabou && antes !== s.fase) this.fecha(n, c, s, w, a); } else if (acabou) this.mostra(n, c, s); this.segundo(n, c);
  },
  bate(n, c, q, abriu) { const e = n.querySelector('.lado.' + q + ' .mimo-c'), cor = c.o[q === 'reset' ? 'c_reset' : 'c_salva'], [x, y] = meio(n, e), im = acharPresente(c.estado.catalogo, daqui(n, c)[q])?.imagem; voar(n, im, [x, y + 130], [x, y], () => { n._t.estouro(x + M, y + M, 20, [cor, '#ffffff'], 420); n._t.anel(x + M, y + M, 90, cor, 9, .45); n._t.rodar(); pulo(e, 1.2, 320); soar(c, S => q === 'reset' ? S.impacto(abriu ? 3 : 2) : S.passo(9)); }, { tam: 60, alto: 40 }); if (abriu) n.querySelector('.conta').animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,1.4,.4,1)' }); },
  mostra(n, c, s) { const ok = s.fase === 'salvo', p = ok ? s.salvou : s.pediu, G = n.querySelector('.fim'); G.hidden = false; G.style.setProperty('--lc', ok ? c.o.c_salva : c.o.c_reset); txt(G, 'b', ok ? c.o.t_salvou : c.o.t_zerou); txt(G, 'small', c.o.quem && p?.nome || ''); return G; },
  fecha(n, c, s, w, a) {
    const ok = s.fase === 'salvo', cor = ok ? c.o.c_salva : c.o.c_reset, G = this.mostra(n, c, s); G.animate([{ transform: 'scale(1.9)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 360, easing: 'ease-in' });
    clearTimeout(n._tg); n._tg = setTimeout(() => { if (n._t.fim) return; const x = w / 2 + M, y = a / 2 + M; n._t.anel(x, y, 190, cor, 14, .55); if (ok) { n._t.papeis(x, y, 34, [cor, c.o.cor, '#ffffff'], 620, 1.1); soar(c, S => S.impacto(4)); } else { n._t.estouro(x, y, 34, [cor, '#2a0d10', '#ffffff'], 620); n.animate([0, -7, 6, -4, 0].map(d => ({ translate: d + 'px 0' })), 300); soar(c, S => S.impacto(5)); } n._t.rodar(); }, 190);
  },
  segundo(n, c) { const s = daqui(n, c); if (n._cena) return void (n._cena.s && n._cena.segundo(c, s)); if (s.fase !== 'contando') return; const r = resta(s), u = r <= 10 && !s.pausada; txt(n, '.tempo', relogio(r)); encher(n.querySelector('.cheio'), r * 1000 / Math.max(1, s.fim - s.inicio)); n.classList.toggle('acaba', u); if (u && r > 0 && novoSegundo(n, r)) { pulo(n.querySelector('.tempo'), 1.3, 380); soar(c, S => S.tique(n._s), 60); } },
  testar(n, c, i) {
    const P = c.estado.top?.moedas || [], um = k => { const p = P[k % (P.length || 1)]; return p ? { nome: p.nome, foto: p.foto } : { nome: 'Alguém' }; }, k = Math.random() * 9 | 0, s = { ...VAZIO, reset: 'Rose', salva: 'Finger Heart', guardados: 0, ...c.estado.salvar, inicio: Date.now(), fim: Date.now() + (c.estado.salvar?.segundos || 60) * 1e3, pausada: null, fase: 'contando', faltam: 1, pedidos: 1, salvos: 0, pediu: um(k), salvou: null }, volta = ms => { n._tt = setTimeout(() => { n._teste = null; n._fase = undefined; if (!n._cena) n.querySelector('.fim').hidden = true; this.pintar(n, c); }, ms); };
    clearTimeout(n._tt); n._teste = s; n._fase = 'parado'; n._cena?.recomecar(); n._ped = n._sal = 0; this.pintar(n, c); if (!i) return volta(8000);
    if (i === 2) s.fim = Date.now() + 3200; n._tt = setTimeout(() => { n._teste = { ...s, fase: i === 1 ? 'salvo' : 'zerou', salvou: i === 1 ? um(k + 1) : null, faltam: 0 }; this.pintar(n, c); volta(6000); }, i === 1 ? 1800 : 3200);
  },
  largar(n) { ['_tt', '_tg'].forEach(k => clearTimeout(n[k])); n._t?.largar(); n._cena?.largar(); },
};
