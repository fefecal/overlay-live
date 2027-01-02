/* Pontos do caminho da meta: a marca de cada prêmio na barra, com a cara do tema, e o nome dele sem cobrir ninguém.
   O desenho de cada tema está em overlays/meta.css, parte "pontos do caminho". Aqui fica a conta do lugar. */
import { h, curto } from './peca.js';
const g = 'Pontos do caminho', NA_BARRA = ['marcos', 'barra', 'etapas'], RODA = ['anel', 'termometro'];
/* em que formato há pontos: no caminho, sempre; nos outros, quando a pessoa liga */
export const temPontos = o => o.formato === 'marcos' || (!!o.pt_mais && o.formato !== 'faixa');
export const OPCOES_PONTOS = [
  { id: 'pt_mais', nome: 'Mostrar os prêmios do caminho neste formato', tipo: 'liga', padrao: false, refaz: true, g, se: o => !['marcos', 'faixa'].includes(o.formato) },
  { id: 'pt_nome', nome: 'Nomes dos prêmios', tipo: 'escolha', itens: [['auto', 'Todos, se couberem; senão, só o próximo'], ['todos', 'Todos'], ['proximo', 'Só o próximo'], ['nao', 'Nenhum']], padrao: 'auto', g, se: o => temPontos(o) && NA_BARRA.includes(o.formato) },
  { id: 'pt_falta', nome: 'Mostrar quanto falta para o próximo', tipo: 'liga', padrao: true, g, se: o => temPontos(o) && o.pt_nome !== 'nao' },
  { id: 'pt_lado', nome: 'Onde ficam os nomes', tipo: 'escolha', itens: [['baixo', 'Embaixo da barra'], ['cima', 'Em cima da barra']], padrao: 'baixo', refaz: true, g, se: o => temPontos(o) && NA_BARRA.includes(o.formato) && o.pt_nome !== 'nao' },
  { id: 'pt_tam', nome: 'Tamanho das marcas', tipo: 'faixa', min: 60, max: 140, padrao: 100, unidade: '%', g, se: o => temPontos(o) && o.formato !== 'numeros' },
  { id: 'pt_anim', nome: 'Animar a chegada no ponto', tipo: 'liga', padrao: true, g, se: temPontos },
];
/* quanto a peça cresce para os nomes caberem nos formatos que não tinham lugar para eles */
export const sobraDosPontos = o => !o.pt_mais || o.formato === 'marcos' || o.formato === 'faixa' ? 0 : NA_BARRA.includes(o.formato) ? (o.pt_nome === 'nao' ? 14 : 48) : o.pt_nome === 'nao' ? 0 : o.formato === 'numeros' ? 38 : o.formato === 'termometro' && o.pt_falta !== false ? 56 : 30;
/* os prêmios da meta escolhida; sem meta, os três textos da opção antiga. "onde" é a parte da barra, de 0 a 1 */
export function premiosDe(o, meta, m) {
  const l = meta.premios ? meta.premios.filter(x => x.em > 0 && x.em < 100).map(x => ({ onde: x.em / 100, texto: String(x.texto || '').trim() })) : String(o.marcas ?? '').split(',').slice(0, 3).map((t, i) => ({ onde: [.25, .5, .75][i], texto: t.trim() })).filter(x => x.texto);
  return l.sort((a, b) => a.onde - b.onde);
}
export const criarPontos = o => temPontos(o) ? [h('div.caminho.pt-' + (o.pt_lado === 'cima' ? 'cima' : 'baixo'), null, h('div.pinos'), h('div.nomes'))] : [];
/* lugar de um elemento dentro da peça, somando os pais */
const lugar = (e, n) => { let x = 0, y = 0; for (let p = e; p && p !== n; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; } return [x, y]; };
/* uma fileira: cada nome embaixo da marca dele; quem encosta empurra, e ninguém sai da caixa. Devolve null se algum ficar longe da marca */
function fileira(l, de, ate, folga, aperta) {
  const x = []; l.forEach((p, i) => { x[i] = Math.max(de, p.c - p.w / 2, i ? x[i - 1] + l[i - 1].w + folga : -1e9); });
  for (let i = l.length - 1, fim = ate; i >= 0; i--) { x[i] = Math.min(x[i], fim - l[i].w); fim = x[i] - folga; }
  if (l.length && x[0] < de - .5) return null; if (!aperta && l.some((p, i) => p.c < x[i] + p.w * .12 || p.c > x[i] + p.w * .88)) return null; return x;
}
export function arrumarPontos(n, o) {
  const cx = n.querySelector('.caminho'), P = n._pts; if (!cx || !P) return; const pinos = [...cx.firstChild.children], roda = RODA.includes(o.formato), t = n.querySelector(o.formato === 'etapas' ? '.etapas' : '.trilho'); if (o.formato === 'numeros' || !t?.offsetWidth) return;
  cx.classList.add('pronto'); let [x0, y0] = lugar(t, n); const L = t.offsetWidth, A = t.offsetHeight;
  if (roda) { const R = o.formato === 'anel' ? (L - 24) / 2 : 0; pinos.forEach((e, i) => { const q = P[i].onde, a = q * 6.28319 - 1.5708; e.style.setProperty('--ms', (o.pt_tam || 100) / 100); e.style.left = (R ? x0 + L / 2 + Math.cos(a) * R : x0 + L) + 'px'; e.style.top = (R ? y0 + A / 2 + Math.sin(a) * R : y0 + A * (1 - q)) + 'px'; }); return; }
  /* texto dentro da barra: as marcas vão para a beira dela, pequenas, e não cobrem o que está escrito */
  if (n.classList.contains('com-dentro')) cx.style.setProperty('--my', (o.pt_lado === 'cima' ? -1 : 1) * (A / 2 - 1) + 'px'); else cx.style.removeProperty('--my');
  /* marca colada na vizinha encolhe, e o pouco que ainda encostar se afasta alguns pixels */
  const m0 = pinos[0].firstChild, mw = m0.offsetWidth || 38, tam = (o.pt_tam || 100) / 100, real = P.map(p => p.onde * L), ms = real.map((x, i) => Math.max(.55, Math.min(1, Math.min(i ? x - real[i - 1] : 1e9, i < real.length - 1 ? real[i + 1] - x : 1e9) / (mw * tam * 1.04))) * tam), c = real.slice();
  for (let v = 0; v < 12; v++) for (let i = 1; i < c.length; i++) { const d = (ms[i] + ms[i - 1]) / 2 * mw * .98 - (c[i] - c[i - 1]); if (d > 0) { c[i - 1] -= d / 2; c[i] += d / 2; } }
  const nomes = [...cx.lastChild.children], cima = o.pt_lado === 'cima'; let filas = [], desce = 0, alto = 0; const mostra = new Set();
  if (nomes.length) { const W = n.clientWidth, de = Math.max(8, x0 - 14), ate = Math.min(W - 8, x0 + L + 14), vao = ate - de, quais = o.pt_nome || 'auto', todos = P.map((_, i) => i); cx.classList.remove('duas'); for (const e of nomes) { e.style.maxWidth = vao + 'px'; e.lastChild.hidden = !e.lastChild.textContent; }
    const mede = l => l.map(i => ({ i, w: Math.ceil(nomes[i].offsetWidth), c: x0 + c[i] }));
    if (quais !== 'proximo') { const l = mede(todos), f = fileira(l, de, ate, 20); if (f) filas = [[l, f]]; else if (quais === 'todos') { cx.classList.add('duas'); const teto = Math.floor(vao / Math.ceil(P.length / 2)) - 16; for (const e of nomes) { if (e.offsetWidth > teto) e.lastChild.hidden = true; e.style.maxWidth = teto + 'px'; } const T = mede(todos); filas = [0, 1].map(r => { const l = T.filter((_, i) => i % 2 === r); return [l, fileira(l, de, ate, 14, 1)]; }); } }
    if (!filas.length) { const l = mede([n._prox]); filas = [[l, fileira(l, de, ate, 0, 1)]]; }
    alto = nomes[filas[0][0][0].i].offsetHeight; desce = Math.max(A / 2, m0.offsetHeight * Math.max(...ms) / 2 + (parseFloat(getComputedStyle(m0).getPropertyValue('--my')) || 0) * (cima ? -1 : 1)) + 7; filas.forEach(([l]) => l.forEach(p => mostra.add(p.i))); }
  /* em cima da barra, o título sobe o bastante para os nomes ficarem entre os dois; embaixo, as duas fileiras ganham o lugar delas dentro da caixa */
  if (nomes.length) { const vao = Math.round(desce + alto * filas.length - A / 2 + 6); cx.parentElement.style.setProperty(cima ? '--vao' : '--pe', vao + 'px'); [x0, y0] = lugar(t, n); }
  pinos.forEach((e, i) => { e.style.left = x0 + c[i] + 'px'; e.style.top = y0 + A / 2 + 'px'; e.style.setProperty('--ms', ms[i].toFixed(3)); });
  filas.forEach(([l, f], r) => l.forEach((p, k) => { const e = nomes[p.i]; e.style.left = f[k] + 'px'; e.style.top = y0 + A / 2 + (cima ? -desce - alto * (r + 1) : desce + alto * r) + 'px'; })); nomes.forEach((e, i) => e.toggleAttribute('fora', !mostra.has(i)));
}
/* põe as marcas e os nomes, e acende quem já foi alcançado */
export function pintarPontos(n, o, meta, m, ganhou) {
  const cx = n.querySelector('.caminho'); if (!cx) return; const P = premiosDe(o, meta, m), k = JSON.stringify([P, meta.chave]), novo = n._pk !== k, curto_ = ['anel', 'termometro', 'numeros'].includes(o.formato); n._pts = P; cx.hidden = !P.length;
  if (novo) { n._pk = k; cx.firstChild.replaceChildren(...P.map(() => h('span.pino', null, h('i')))); cx.lastChild.replaceChildren(...(o.pt_nome === 'nao' ? [] : curto_ ? [h('span.nm.linha'), h('span.nm.linha.resto')] : P.map(p => h('span.nm', { fora: '' }, h('b.corta', null, p.texto || ' '), h('small'))))); }
  if (!P.length) return; const feito = P.map(p => m.q >= p.onde - .001), prox = feito.indexOf(false), alvo = prox < 0 ? P.length - 1 : prox; n._prox = alvo;
  [...cx.firstChild.children].forEach((e, i) => { const ja = e.classList.contains('sim'); e.classList.toggle('sim', feito[i]); e.classList.toggle('prox', i === prox); if (feito[i] && !ja && !novo && o.pt_anim !== false) chegou(e); });
  const falta = prox < 0 || o.pt_falta === false ? '' : `faltam ${curto(Math.max(1, Math.ceil((meta.premios ? m.de + (m.alvo - m.de) * P[prox].onde : P[prox].onde * m.alvo) - m.v)))}`;
  if (curto_) { const [e, r] = cx.lastChild.children, dois = o.formato === 'termometro', t = (prox < 0 ? '✓ ' : '') + P[alvo].texto + (falta && !dois ? `, ${falta}` : ''), f = dois ? falta : ''; if (e) { if (e.textContent !== t) e.textContent = t; if (r.textContent !== f) r.textContent = f; r.hidden = !f; e.classList.toggle('so', !f); e.classList.toggle('sim', prox < 0); } }
  else [...cx.lastChild.children].forEach((e, i) => { e.classList.toggle('sim', feito[i]); e.classList.toggle('prox', i === prox); const s = e.lastChild, t = i === prox ? falta : ''; if (s.textContent !== t) s.textContent = t; s.hidden = !t; });
  arrumarPontos(n, o); if (!n._olhaPontos) { n._olhaPontos = new ResizeObserver(() => arrumarPontos(n, n._o || o)); for (const q of ['.trilho', '.etapas', '.cab']) { const e = n.querySelector(q); if (e) n._olhaPontos.observe(e); } document.fonts?.ready.then(() => n.isConnected && arrumarPontos(n, n._o || o)); setTimeout(() => n.isConnected && arrumarPontos(n, n._o || o), 500); }
}
/* chegada discreta: a marca dá um pulo e solta um anel da cor dela */
function chegou(e) {
  const i = e.firstChild; i.animate([{ scale: 1, filter: 'brightness(1)' }, { scale: 1.5, filter: 'brightness(1.6)', offset: .3 }, { scale: .92, filter: 'brightness(1.15)', offset: .62 }, { scale: 1, filter: 'brightness(1)' }], { duration: 620, easing: 'ease-out', composite: 'replace' });
  const a = h('u.onda'); e.append(a); a.animate([{ scale: .5, opacity: .9 }, { scale: 2.1, opacity: 0 }], { duration: 620, easing: 'ease-out', fill: 'both' }).onfinish = () => a.remove();
}
