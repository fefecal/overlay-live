/* Ajustes finos do ranking (e dos que usam o mesmo desenho): título, tamanhos, lado, espaço, fundo e borda de cada pessoa, foto, selos, movimento e aviso.
   O padrão de todos é "como sempre foi": sem escolha, nenhuma classe entra e nada muda para quem já usa. O desenho está no fim de overlays/ranking.css. */
import { h } from './peca.js';
const faixa = (id, nome, min, max, padrao, unidade, x) => ({ id, nome, tipo: 'faixa', min, max, padrao, unidade, ...x }), liga = (id, nome, padrao, x) => ({ id, nome, tipo: 'liga', padrao, ...x }), escolha = (id, nome, itens, padrao, x) => ({ id, nome, tipo: 'escolha', itens, padrao, ...x }), cor = (id, nome, x) => ({ id, nome, tipo: 'cor', auto: true, padrao: '', ...x }), no = (g, l) => l.map(x => ({ ...x, g }));
const sem = o => ['medalhas', 'enxuto', 'podiolivre'].includes(o.formato), rola = o => !!o.desfile && ['lista', 'medalhas', 'enxuto', 'trono'].includes(o.formato), empilha = o => ['lista', 'medalhas', 'enxuto', 'trono'].includes(o.formato), fundo = o => o.ln_fundo > 0 || o.ln_borda > 0 || o.ln_luz > 0;
export const FORMAS = [['', 'Do tema'], ['redonda', 'Redonda'], ['canto', 'Cantos arredondados'], ['quadrada', 'Quadrada'], ['hexagono', 'Hexágono'], ['losango', 'Losango'], ['escudo', 'Escudo']];
const AROS = { sem: 0, fino: 3, medio: 6, grosso: 11 };
export const DO_RANKING = [
  ...no('Título', [faixa('t_tam', 'Tamanho do título', 50, 180, 100, '%'), cor('t_cor', 'Cor do título', { se: o => o.formato !== 'medalhas' })]),
  ...no('Lista', [liga('v_simbolo', 'Símbolo ao lado do número', true, { se: sem }), liga('v_sobe', 'O número sobe aos poucos', false), faixa('v_seg', 'Quanto demora para subir', 1, 5, 1, ' s', { se: o => o.v_sobe })]),
  ...no('Selos', [liga('s_doador', 'Nível de quem manda presente', false), liga('s_clube', 'Clube de fãs', false)]),
  ...no('Tamanho e espaço', [faixa('n_tam', 'Tamanho dos nomes', 60, 160, 100, '%'), faixa('v_tam', 'Tamanho do número', 60, 160, 100, '%'), escolha('lado', 'Lado da tela', [['esquerda', 'Esquerda'], ['direita', 'Direita']], 'esquerda', { se: empilha }), faixa('espaco', 'Espaço entre as pessoas', -30, 60, 0, 'px', { refaz: true }), faixa('larg', 'Largura máxima do nome (0 = automática)', 0, 430, 0, 'px')]),
  ...no('Cor dos nomes', [escolha('n_cor', 'Cor dos nomes', [['', 'Do tema'], ['lugar', 'Cor da medalha'], ['uma', 'Uma cor só']], '', { se: o => o.formato !== 'medalhas' }), cor('n_cor1', 'Qual cor', { padrao: '#ffffff', auto: false, se: o => o.n_cor === 'uma' && o.formato !== 'medalhas' })]),
  ...no('Cores por lugar', [escolha('med_ate', 'Quem leva cor de medalha', [['1', 'Só o primeiro'], ['3', 'Os três primeiros'], ['5', 'Os cinco primeiros'], ['10', 'Todos'], ['0', 'Ninguém']], '3')]),
  ...no('Fundo e borda', [faixa('ln_fundo', 'Fundo em cada pessoa', 0, 100, 0, '%'), cor('ln_cor', 'Cor desse fundo', { se: o => o.ln_fundo > 0 && !o.ln_med }), liga('ln_med', 'Fundo com a cor da medalha', false, { se: o => o.ln_fundo > 0 }), faixa('ln_borda', 'Borda', 0, 12, 0, 'px'), cor('ln_borda_cor', 'Cor da borda (automática = a da medalha)', { se: o => o.ln_borda > 0 }), faixa('ln_borda_op', 'Quanto a borda aparece', 10, 100, 100, '%', { se: o => o.ln_borda > 0 }), faixa('ln_luz', 'Brilho em volta', 0, 30, 0, 'px'), faixa('ln_canto', 'Cantos arredondados', 0, 60, 18, 'px', { se: fundo }), faixa('ln_lados', 'Espaço dos lados', 0, 50, 12, 'px', { se: fundo }), faixa('ln_alto', 'Espaço em cima e embaixo', -12, 20, 0, 'px', { se: fundo }), liga('ln_igual', 'Todos com a mesma largura', true, { se: o => fundo(o) && empilha(o) })]),
  ...no('Foto', [escolha('f_forma', 'Formato da foto', FORMAS, '', { se: o => o.fotos !== false }), faixa('f_tam', 'Tamanho da foto', 50, 125, 100, '%', { se: o => o.fotos !== false }), escolha('f_aro', 'Anel da foto', [['', 'Do tema'], ['sem', 'Sem anel'], ['fino', 'Fino'], ['medio', 'Médio'], ['grosso', 'Grosso']], '', { se: o => o.fotos !== false }), cor('f_aro_cor', 'Cor do anel (automática = a da medalha)', { se: o => o.fotos !== false && !!(o.f_aro || o.f_forma) && o.f_aro !== 'sem' })]),
  ...no('Movimento da lista', [faixa('fixos', 'Lugares parados no alto', 0, 5, 3, '', { se: rola, refaz: true }), faixa('na_janela', 'Quantas pessoas passam por vez (0 = automático)', 0, 7, 0, '', { se: rola, refaz: true }), faixa('d_tam', 'Tamanho de quem passa', 50, 100, 100, '%', { se: rola, refaz: true }), liga('d_some', 'Entram e saem suavemente', true, { se: rola }), escolha('mexe', 'Troca de lugar', [['desliza', 'Desliza'], ['salta', 'Salta por cima'], ['gira', 'Gira'], ['some', 'Some e aparece'], ['nada', 'Sem animação']], 'desliza'), faixa('mexe_vel', 'Velocidade da troca', 30, 250, 100, '%', { se: o => o.mexe !== 'nada' })]),
  ...no('Aviso de novo top', [liga('av_faixa', 'Mostrar a faixa do aviso neste formato', false, { se: o => sem(o) && o.lider }), escolha('av_ate', 'Avisar quando alguém chega', [['1', 'Ao primeiro lugar'], ['3', 'Aos três primeiros'], ['5', 'Aos cinco primeiros'], ['10', 'A qualquer lugar da lista']], '1', { se: o => o.lider }), { id: 'av_texto', nome: 'Texto do aviso (use {lugar}; vazio = o de sempre)', tipo: 'texto', padrao: '', se: o => o.lider }, faixa('av_seg', 'Quanto tempo fica', 2, 10, 3, ' s', { se: o => o.lider }), faixa('av_borra', 'Quanto o ranking desfoca', 0, 14, 0, 'px', { se: o => o.lider }), liga('av_cor', 'Aviso com a cor da medalha', false, { se: o => o.lider })]),
];
/* as que mudam aparência: o painel usa para copiar o estilo de um ranking para outro sem levar o conteúdo */
export const IDS_AJUSTE = DO_RANKING.map(x => x.id);
export const quantasParadas = o => Math.min(5, o.fixos ?? 3), fatiaQuePassa = o => (o.d_tam || 100) / 100, folgaEntre = o => +o.espaco || 0;
const mesma = (v, x) => v === undefined || v === x;
/* por na peça só o que a pessoa mudou */
export function ajustar(n, o) {
  const S = n.style, c = (q, v) => n.classList.toggle(q, !!v), v = (k, x) => x === null ? S.removeProperty(k) : S.setProperty(k, x), pc = (k, q, x) => { const muda = !mesma(x, 100); c(q, muda); v(k, muda ? x / 100 : null); };
  pc('--a-tt', 'a-tt', o.t_tam); c('a-ft', (o.f_tam || 100) !== 100); v('--a-ft', (o.f_tam || 100) === 100 ? null : o.f_tam / 100); c('a-nt', (o.n_tam || 100) > 100); c('a-tc', o.t_cor); v('--a-tc', o.t_cor || null); c('a-nc', o.n_cor); v('--a-nc', o.n_cor === 'uma' ? o.n_cor1 || '#ffffff' : null);
  c('a-dir', o.lado === 'direita' && empilha(o)); c('a-esp', folgaEntre(o)); v('--a-esp', folgaEntre(o) ? folgaEntre(o) + 'px' : null); c('a-larg', o.larg > 0); v('--a-larg', o.larg > 0 ? Math.max(180, o.larg) + 'px' : null); c('sem-simbolo', o.v_simbolo === false);
  const f = fundo(o); c('a-fdo', f); c('a-bd', o.ln_borda > 0); c('a-lz', o.ln_luz > 0); c('a-justo', f && o.ln_igual === false && empilha(o)); if (f) { v('--lf', o.ln_med ? null : o.ln_cor || 'var(--fundo)'); v('--lfo', (o.ln_fundo || 0) + '%'); v('--lb', (o.ln_borda || 0) + 'px'); v('--lbc', o.ln_borda_cor || null); v('--lbo', (o.ln_borda_op ?? 100) + '%'); v('--lz', (o.ln_luz || 0) + 'px'); v('--lr', (o.ln_canto ?? 18) + 'px'); v('--ll', (o.ln_lados ?? 12) + 'px'); v('--la', (o.ln_alto ?? 0) + 'px'); }
  const aro = !!(o.f_forma || o.f_aro) && o.fotos !== false; c('a-aro', aro); for (const [k] of FORMAS) if (k) c('fo-' + k, aro && (o.f_forma || 'redonda') === k); if (aro) { v('--ar', AROS[o.f_aro || 'medio'] + 'px'); v('--arc', o.f_aro_cor || null); }
  c('a-desf', rola(o) && (o.d_some === false || (o.d_tam || 100) !== 100 || o.na_janela || (o.fixos ?? 3) !== 3)); v('--a-dt', fatiaQuePassa(o) === 1 ? null : fatiaQuePassa(o)); c('a-dt', fatiaQuePassa(o) !== 1);
  c('a-seco', o.d_some === false); c('a-faixa', o.av_faixa); c('a-borra', o.av_borra > 0); v('--avb', o.av_borra > 0 ? o.av_borra + 'px' : null); v('--avs', mesma(o.av_seg, 3) ? null : o.av_seg + 's');
}
/* as partes a mais de cada linha: só existem quando alguém pediu */
export function partes(li, o) {
  const f = li.querySelector(':scope>.fdo'); if (fundo(o) !== !!f) f ? f.remove() : li.prepend(h('i.fdo')); const r = li.querySelector('.rosto-c'), a = r.querySelector('.aro'), quer = !!(o.f_forma || o.f_aro) && o.fotos !== false; if (quer !== !!a) a ? a.remove() : r.querySelector('.cara').before(h('i.aro'));
}
/* tamanhos: o CSS de cada tema diz quanto a parte mede, e aqui ela cresce ou encolhe a partir disso. No lado direito, a folga de dentro das placas também troca de lado */
export function medir(n, o) {
  /* carta em pé (o nome embaixo da foto): a letra só cresce até caber na carta */ const r0 = n.querySelector('li>.rosto-c'), n0 = r0?.parentElement.querySelector(':scope>.nome'), teto = r0?.offsetHeight && n0 && n0.offsetLeft < r0.offsetLeft + r0.offsetWidth * .5 && n.matches('.f-medalhas:not(.f-podiolivre)') ? 115 : 999;
  const fs = { '.nome': Math.min(teto, o.n_tam || 100), '.val': Math.min(teto, o.v_tam || 100), '.unid': o.v_tam || 100 }, ft = (o.f_tam || 100) / 100, dir = n.classList.contains('a-dir'), caixas = n.matches('.a-fdo.f-medalhas:not(.f-podiolivre)'), /* placa do tema tem largura certa: o nome cresce até onde ela vai */ placas = n.matches('.tx.f-medalhas:not(.semcx)'); if (ft === 1 && !dir && !caixas && Object.values(fs).every(x => x === 100) && !n._medido) return; n._medido = 1;
  const junto = n.matches('.f-podio,.f-fila,.f-podiolivre'), L = [...n.querySelectorAll('li')], F = []; for (const li of L) { if (caixas || n._caixas) li.style.width = ''; for (const q in fs) { const e = li.querySelector(':scope>' + q); if (e) { if (fs[q] !== 100 || e._mt) { e.style.fontSize = e.style.maxWidth = e._mt = ''; /* a letra que já tinha apertado volta ao tamanho inteiro antes da medida */ for (const l of e.querySelectorAll('.lt')) if (l.style.fontSize) { l.style.fontSize = l.style.width = ''; e._visto = null; } } if (e._dx) e.style.left = e._dx = ''; F.push([e, fs[q] / 100, q]); } } for (const e of li.querySelectorAll('.rosto-c,.cara')) { if (ft !== 1 || e._mt) e.style.width = e.style.height = e._mt = ''; F.push([e, ft, 'foto']); } if (dir) for (const e of li.querySelectorAll(':scope>:is(.nome,.val,.pos)')) { e.style.paddingLeft = e.style.paddingRight = ''; F.push([e, 0, 'lado']); } }
  const M = F.map(([e, k, q]) => { const C = getComputedStyle(e); return q === 'foto' ? [e.offsetWidth, e.offsetHeight] : q === 'lado' ? [C.paddingLeft, C.paddingRight] : q === '.unid' ? [e.firstElementChild?.offsetWidth || 0] : [parseFloat(C.fontSize), parseFloat(C.maxWidth), C.position === 'absolute' ? parseFloat(C.left) || 0 : 0]; }), por = (e, p, v) => e.style.setProperty(p, v, 'important');
  F.forEach(([e, k, q], i) => { const m = M[i]; if (q === 'lado') { if (m[0] !== m[1]) { por(e, 'padding-left', m[1]); por(e, 'padding-right', m[0]); } return; } if (k === 1) return; e._mt = 1; if (q === 'foto') { por(e, 'width', m[0] * k + 'px'); por(e, 'height', m[1] * k + 'px'); } else if (q === '.unid') { const f = e.firstElementChild; if (f) { f.style.scale = k; f.style.transformOrigin = ''; } } else { por(e, 'font-size', m[0] * k + 'px'); if (q === '.nome' && k > 1 && m[1] && !junto && !placas) por(e, 'max-width', Math.min(430, m[1] * k) + 'px'); } });
  n._caixas = caixas;
  /* a foto maior empurra o resto da linha; a menor deixa chegar mais perto */
  if (ft !== 1 && o.fotos !== false && n.matches('.f-medalhas') && !junto) { let dx = 0; F.forEach(([e, k, q], i) => { if (q === 'foto' && e.classList.contains('rosto-c')) dx = M[i][0] * (ft - 1); }); F.forEach(([e, , q], i) => { if (q[0] !== '.' || e.closest('.f-trono .p1')) return; e._dx = 1; por(e, 'left', (q === '.unid' ? 0 : M[i][2]) + dx + 'px'); }); }
}
/* com fundo em cada pessoa: nome e número ficam juntos no meio da altura da caixa, e a largura acompanha o conteúdo (cada um na sua, ou todos na do maior).
   A conta é com a letra de verdade, do alto da maiúscula até a linha de base: a caixa do texto tem sobras que mudam de fonte para fonte */
let regua; /* mudar só o tamanho não avisa a letra desenhada; mexer na classe avisa */ const refaz = e => { if (e.querySelector('.lt')) { e.classList.add('mede'); e.classList.remove('mede'); } }, px = v => parseFloat(v) || 0, torto = C => { const r = /rotate\((-?[\d.]+)deg/.exec(C.transform) || /^(-?[\d.]+)deg/.exec(C.rotate), m = /matrix\(([^,]+),([^,]+)/.exec(C.transform); return Math.abs(r ? Math.sin(r[1] * Math.PI / 180) : m ? Math.sin(Math.atan2(+m[2], Math.abs(+m[1]))) : 0); };
function letraDe(e) {
  const C = getComputedStyle(e), M = e.querySelector('.metal'); regua ||= document.createElement('canvas').getContext('2d'); regua.font = `${C.fontStyle === 'italic' ? 'italic ' : ''}${C.fontWeight} ${C.fontSize} ${C.fontFamily}`; const m = regua.measureText('H');
  /* meio da linha: nas letras de metal é o meio do desenho, nas outras o meio do texto */ const topo = e.offsetTop + px(C.borderTopWidth), meio = M ? M.offsetHeight / 2 + (M.offsetParent === e ? topo + M.offsetTop : M.offsetTop) : topo + px(C.paddingTop) + (e.clientHeight - px(C.paddingTop) - px(C.paddingBottom)) / 2;
  const base = meio + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2, mais = torto(C) * e.offsetWidth / 2, sobra = M ? px(C.fontSize) * .1 : 0; return [base - m.actualBoundingBoxAscent - mais, base + mais + sobra];
}
export function encaixar(n, o) {
  const L = [...n.querySelectorAll('li')], por = (e, p, v) => e.style.setProperty(p, v, 'important'), caixas = n.matches('.a-fdo.f-medalhas:not(.f-podiolivre)'), ativo = caixas || n.matches('.f-medalhas:not(.f-podiolivre)') && ((o.n_tam || 100) !== 100 || (o.v_tam || 100) !== 100), folga = n.matches('.tx:not(.semcx)') ? 36 : 8; if (!ativo && !n._encaixe) return; n._encaixe = ativo;
  const T = L.map(li => ({ li, f: li.querySelector(':scope>.fdo'), t: [...li.querySelectorAll(':scope>:is(.nome,.val)')].filter(e => e.offsetHeight), u: li.querySelector(':scope>.unid') })), vt = (o.v_tam || 100) / 100, moeda = (u, k) => { const f = u?.firstElementChild; if (f) f.style.scale = k === 1 ? '' : k; };
  for (const x of T) { for (const e of [...x.t, x.u]) if (e?._ty) { e.style.top = ''; e._ty = 0; } moeda(x.u, vt); } if (!ativo) return;
  /* carta em pé, com o nome embaixo da foto: fica como o tema pôs */ const emPe = x => { const r = x.li.querySelector(':scope>.rosto-c'), e = x.t[0]; return r && e && r.offsetHeight && e.offsetLeft < r.offsetLeft + r.offsetWidth * .5; }; if (T.length && emPe(T[0])) { n._encaixe = true; return; }
  /* nome e número na mesma linha são centrados um por um; um embaixo do outro, os dois juntos, sem encostar */
  const grupos = x => { const R = x.t.map(e => [e, ...letraDe(e)]); if (R.length < 2) return R.map(r => [[r[0]], r[1], r[2], 0]); const [a, b] = R, mesma = Math.abs(a[1] + a[2] - b[1] - b[2]) / 2 < .35 * Math.max(a[2] - a[1], b[2] - b[1]); if (mesma) return R.map(r => [[r[0]], r[1], r[2], 0]);
    const perto = a[1] < b[1] ? Math.max(0, 4 + .24 * (b[2] - b[1]) - (b[1] - a[2])) : 0; return [[[a[0], b[0]], Math.min(a[1], b[1]), Math.max(a[2], b[2]) + perto, perto]]; };
  /* o que não cabe na altura encolhe, igual em todas as pessoas */
  let k = 1; for (const x of T) { const livre = x.f ? x.f.offsetHeight - 2 * ((o.ln_borda || 0) + 8) : x.li.clientHeight - folga; for (const [, a, b] of grupos(x)) k = Math.min(k, livre / (b - a)); } k = Math.max(.5, k);
  if (k < .99) for (const x of T) { for (const e of x.t) { por(e, 'font-size', px(getComputedStyle(e).fontSize) * k + 'px'); e._mt = 1; } moeda(x.u, vt * k); }
  /* na mesma linha, o nome vai só até onde o número começa */
  for (const x of T) { const [e, v] = x.t; if (x.t.length !== 2 || grupos(x).length !== 2 || v.offsetLeft < e.offsetLeft) continue; const lim = v.offsetLeft - e.offsetLeft - (getComputedStyle(v).position === 'absolute' ? 6 : 0), cheio = e.offsetWidth; if (lim > 40 && cheio > lim + 2) { por(e, 'font-size', px(getComputedStyle(e).fontSize) * Math.max(.62, lim / cheio) + 'px'); por(e, 'max-width', lim + 'px'); e._mt = 1; } }
  const desce = (e, d) => { const C = getComputedStyle(e); if (C.position === 'static') e.style.position = 'relative'; e._ty = 1; por(e, 'top', px(C.top) + d + 'px'); };
  for (const x of T) { const meio = x.f ? x.f.offsetTop + x.f.offsetHeight / 2 : x.li.clientHeight / 2; for (const [E, a, b, perto] of grupos(x)) { const d = meio - (a + b) / 2; if (Math.abs(d) < .6 && !perto) continue; for (const e of E) { const q = d + (e.matches('.val') ? perto : 0); desce(e, q); if (x.u && e.matches('.val')) desce(x.u, q); } } }
  /* a moeda cresce para longe do número */ const dir = n.classList.contains('a-dir'), cresce = vt * k > 1 ? vt * k - 1 : 0;
  const fim = T.map(x => { const v = x.li.querySelector(':scope>.val'), depois = x.u && v && x.u.offsetLeft > v.offsetLeft, f = x.u?.firstElementChild; if (f) f.style.transformOrigin = cresce ? `${depois === dir ? 100 : 0}% 50%` : ''; return Math.max(0, ...x.t.map(e => e.offsetLeft + e.offsetWidth), x.u ? x.u.offsetLeft + x.u.offsetWidth * (1 + (depois ? cresce : 0)) : 0) + 6; }), m = Math.max(...fim);
  if (caixas) L.forEach((li, i) => por(li, 'width', (o.ln_igual === false ? fim[i] : m) + 'px'));
}
/* a letra desenhada não percebe mudança de tamanho feita aqui: quem mudou se redesenha */
export function redesenhar(n) { for (const e of n.querySelectorAll('.nome,.val')) { const t = e.style.fontSize; if (e._visto === null || (e._visto || '') !== t) { e._visto = t; refaz(e); } } }
/* nome com selos: quando os dois não cabem no lugar, o nome encolhe. Mexer na classe faz a letra desenhada se medir de novo */
export function caberSelos(n) {
  for (const e of n.querySelectorAll('.nome')) {
    if (!e.matches('.tem-selo') && !(e._mt && n.matches('.tx') && !e.querySelector('.lt')) || e.querySelector('.metal')) continue; const antes = e.style.fontSize; if (e._cs && !e._mt) e.style.fontSize = ''; const C = getComputedStyle(e), l = e.querySelector('.lt'), pad = (parseFloat(C.paddingLeft) || 0) + (parseFloat(C.paddingRight) || 0), t = e.querySelector('.tts'), px = parseFloat(C.fontSize), livre = e.clientWidth - pad;
    /* a letra desenhada pode já ter encolhido: a conta é com o nome no tamanho inteiro */ const cheio = l ? l.offsetWidth * px / (parseFloat(l.style.fontSize) || px) + (t ? t.offsetWidth + (parseFloat(getComputedStyle(t).marginLeft) || 0) : 0) : e.scrollWidth - (parseFloat(C.paddingLeft) || 0);
    if (livre > 20 && cheio > livre + 1) { e._cs = 1; e.style.setProperty('font-size', (px * Math.max(.62, livre / cheio * .97)).toFixed(1) + 'px', 'important'); } else e._cs = 0;
    if (l && e.style.fontSize !== antes) refaz(e);
  }
}
/* número que sobe aos poucos */
export function subir(li, de, para, seg, mostra) {
  clearInterval(li._sobe); const t0 = Date.now(); li._sobe = setInterval(() => { if (!li.isConnected) return clearInterval(li._sobe); const q = Math.min(1, (Date.now() - t0) / (seg * 1000)); mostra(Math.round(de + (para - de) * (1 - (1 - q) ** 3))); if (q === 1) { clearInterval(li._sobe); li._sobe = 0; } }, 50);
}
/* como cada linha troca de lugar: x e y são de onde ela vem */
export function trocaDeLugar(x, y, sobe, o) {
  const t = `translate(${x}px,${y}px)`, ms = 70000 / (o.mexe_vel || 100), J = {
    salta: sobe ? [{ transform: t }, { transform: `translate(${x * .5 + 46}px,${y * .5 - 12}px) scale(1.14)`, filter: 'brightness(1.35)', offset: .45 }, { transform: 'translate(0,5px) scale(1.04,.94)', offset: .8 }, { transform: 'none' }] : [{ transform: t }, { transform: `translate(${x * .5 - 10}px,${y * .5}px) scale(.94)`, offset: .45 }, { transform: 'none' }],
    gira: [{ transform: t + ' perspective(700px) rotateX(0deg)' }, { transform: `translate(${x * .5}px,${y * .5}px) perspective(700px) rotateX(${sobe ? 90 : -90}deg)`, offset: .5 }, { transform: 'perspective(700px) rotateX(0deg)' }],
    some: [{ transform: t, opacity: 1 }, { transform: t + ' scale(.9)', opacity: 0, offset: .42 }, { transform: 'scale(.9)', opacity: 0, offset: .58 }, { transform: 'none', opacity: 1 }],
  }[o.mexe]; return J && [J, { duration: ms, easing: o.mexe === 'salta' ? 'cubic-bezier(.3,.9,.4,1)' : 'ease-in-out' }];
}
/* selos do TikTok ao lado do nome. O ranking chega sem eles, então o overlay guarda os que viu no chat e nos presentes desta live */
const vistos = new Map(); let S; const chave = p => p.usuario || p.nome;
export const guardarSelos = e => { if (e?.selos?.length) { if (vistos.size > 900) vistos.clear(); vistos.set(chave(e), e.selos); } };
export const pedirSelos = depois => { S ||= import('/selo.js').catch(() => null); S.then(m => { if (m?.selo) { S.pronto = m; depois(); } }); };
export function selosDaPessoa(p, o, conversa) {
  if (!o.s_doador && !o.s_clube || !S?.pronto) return null; for (const m of conversa || []) guardarSelos(m);
  const l = (p.selos || vistos.get(chave(p)) || []).filter(s => s.tipo === 'nivel' ? o.s_doador : s.tipo === 'clube' && o.s_clube).map(s => s.tipo === 'clube' ? /* no ranking o lugar é curto: o nível, sem o nome do time */ { ...s, texto: String(s.nivel) } : s); return l.length ? { k: l.map(s => s.tipo + s.nivel + (s.texto || '')).join(), el: () => h('span.tts', null, l.map(S.pronto.selo)) } : null;
}

/* ---- presentes em destaque (joias.js): foto de quem mandou, fundo e borda do conjunto, largura, espaço e o que aparece ao lado do texto ---- */
const fora = o => o.visual !== 'tema', foto = o => o.vira !== 0 || o.com_seq !== false;
export const DAS_JOIAS = [
  ...no('Foto', [escolha('pf_forma', 'Formato da foto', FORMAS, '', { se: foto }), faixa('pf_tam', 'Tamanho da foto', 50, 125, 100, '%', { se: foto }), escolha('pf_aro', 'Anel da foto', [['', 'Do tema'], ['sem', 'Sem anel'], ['fino', 'Fino'], ['medio', 'Médio'], ['grosso', 'Grosso']], '', { se: foto }), cor('pf_aro_cor', 'Cor do anel', { se: o => foto(o) && !!(o.pf_forma || o.pf_aro) && o.pf_aro !== 'sem' })]),
  ...no('Fundo e borda', [faixa('pn_fundo', 'Fundo atrás de tudo', 0, 100, 0, '%', { se: fora }), cor('pn_cor', 'Cor desse fundo', { se: o => fora(o) && o.pn_fundo > 0 }), faixa('pn_borda', 'Borda', 0, 14, 0, 'px', { se: fora }), cor('pn_borda_cor', 'Cor da borda', { se: o => fora(o) && o.pn_borda > 0 }), faixa('pn_luz', 'Brilho em volta', 0, 40, 0, 'px', { se: fora }), faixa('pn_canto', 'Cantos arredondados', 0, 80, 30, 'px', { se: o => fora(o) && (o.pn_fundo > 0 || o.pn_borda > 0 || o.pn_luz > 0) })]),
  ...no('Espaço e largura', [faixa('pn_larg', 'Largura máxima do nome', 40, 100, 100, '%'), faixa('pn_esp', 'Espaço entre o presente e o texto', -40, 40, 0, 'px', { se: fora }), liga('ver_mini', 'Presente pequeno ao lado do nome', true, { se: o => o.com_seq !== false }), liga('ver_moeda', 'Moeda ao lado do número', true, { se: o => o.com_maior !== false })]),
];
export const IDS_JOIAS = DAS_JOIAS.map(x => x.id);
export function ajustarJoia(n, o) {
  const S = n.style, c = (q, v) => n.classList.toggle(q, !!v), v = (k, x) => x === null ? S.removeProperty(k) : S.setProperty(k, x), p = fora(o) && (o.pn_fundo > 0 || o.pn_borda > 0 || o.pn_luz > 0), f = n.querySelector('.palco>.pn');
  if (!!f !== !!p) f ? f.remove() : n.querySelector('.palco').prepend(h('div.pn')); if (p) { v('--pnf', o.pn_cor || 'var(--fundo)'); v('--pno', (o.pn_fundo || 0) + '%'); v('--pnb', (o.pn_borda || 0) + 'px'); v('--pnc', o.pn_borda_cor || null); v('--pnl', (o.pn_luz || 0) + 'px'); v('--pnr', (o.pn_canto ?? 30) + 'px'); }
  c('a-pn', p); c('a-pe', fora(o) && o.pn_esp); v('--pne', fora(o) && o.pn_esp ? o.pn_esp + 'px' : null); c('sem-mini', o.ver_mini === false); c('sem-moeda', o.ver_moeda === false); const t = (o.pf_tam || 100) / 100; c('a-pt', t !== 1); v('--a-pt', t === 1 ? null : t);
  const aro = !!(o.pf_forma || o.pf_aro); c('a-aro', aro); for (const [k] of FORMAS) if (k) c('fo-' + k, aro && (o.pf_forma || 'redonda') === k); if (aro) { v('--ar', AROS[o.pf_aro || 'medio'] * 1.7 + 'px'); v('--arc', o.pf_aro_cor || null); }
  for (const r of n.querySelectorAll('.face .cara')) { const e = r.parentElement, a = e.querySelector(':scope>.aro'); if (aro !== !!a) a ? a.remove() : r.before(h('i.aro')); }
}
