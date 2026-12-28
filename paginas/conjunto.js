/* Conjuntos: uma live inteira com arte própria, em peças que também funcionam sozinhas.
   Aqui fica só o que os conjuntos têm em comum: dados, opções, fila de texto e o que anda junto. O desenho e a montagem são de cada um
   (overlays/vigilia.js, overlays/clareira.js). A arte é imagem pronta de /conjuntos/, feita por ferramentas/conjuntos.
   Na live só mudam posição, giro e transparência, que a placa de vídeo resolve sem redesenhar. */
import { h, num, curto, txt, nomePresente } from './peca.js';
import { metaDe, Conta, CONTAS } from './metas.js';
import { nivel } from './emocao.js';
import * as Som from './som-cena.js';
import { frase } from './overlays/momento.js';
export { h, num, curto, txt };

export const arte = n => window.CONJUNTOS?.[n] ?? `/conjuntos/${n}.webp`;
/* figura(c): faz imagens da cor escolhida, já no lugar */
export const figura = (tema, c) => (n, x, y, w, a, cls = '') => h('img.' + n + (cls && '.' + cls), { src: arte(`${tema}-${c.estilo}-${n}`), alt: '', draggable: false, style: `left:${x}px;top:${y}px;width:${w}px;height:${a}px` });
export const lugar = (cls, x, y, w, a, ...f) => h('div.' + cls, { style: `left:${x}px;top:${y}px;width:${w}px;height:${a}px` }, ...f);
/* texto que encolhe antes de cortar: cheio = quantas letras cabem no tamanho normal */
export const dizer = (n, q, s, cheio = 16) => { const e = n.querySelector(q); s = String(s ?? ''); if (e.textContent === s) return; e.textContent = s; e.style.setProperty('--e', Math.max(.62, Math.min(1, cheio / Math.max(1, [...s].length)))); };
export const animar = (e, q, ms, x = {}) => e?.animate(q, { duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)', ...x });
const DIAS = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
export const hoje = () => (new Date(Date.now() - 5 * 36e5).getDay() + 6) % 7; // o dia vira às 5 h, como no motor

/* o que o painel de cima conta sobre a semana, em rodízio */
function semana(o, e) {
  const l = [], t = e.tops?.semana || {}, um = (k, rot, un) => { const p = t[k]?.[0]; if (p) l.push({ rot, texto: p.nome, num: `${curto(p.valor)} ${un}` }); };
  if (o.sem_metas) for (const m of e.metas || []) if (m.periodo === 'semana' && m.ligada !== false) l.push({ rot: m.nome, texto: `${curto(m.valor || 0)} de ${curto(m.alvo_agora ?? m.alvo)}`, num: '' });
  if (o.sem_curtidas) um('curtidas', 'Quem mais curtiu na semana', 'curtidas'); if (o.sem_conversa) um('comentarios', 'Quem mais conversou na semana', 'mensagens'); if (o.sem_apoio) um('moedas', 'Quem mais apoiou na semana', 'moedas');
  return l.length ? l : [{ rot: DIAS[hoje()], texto: o.arroba, num: '' }];
}
const FEZ = { seguir: 'chegou para acompanhar', compartilhar: 'espalhou a live', assinar: 'assinou o canal', curtidas: 'encheu a live de curtidas' }, TITULO = { seguidor: 'Último seguidor', compartilhou: 'Último a compartilhar', presente: 'Último presente' };

/* cada peça: { nome, tam: [w, h], pos: [x, y] na tela inteira, fazer(c, F) -> nó, e o que souber responder:
     dia(n, i), semana(n, item), ultimo(n, pessoa, chegou), meta(n, m, titulo), ganhou(n, m), festa(n, texto), fala(n, msg | null), entra(n, aviso), combo(n, aviso), sai(n) } */
export function criarConjunto({ tema, nome, resumo, estilos, pecas, atras = [], cenario = 'Enfeites nos cantos' }) {
  const ids = Object.keys(pecas), so = c => pecas[c.o.peca] ? [c.o.peca] : ids.filter(k => atras.includes(k) ? c.o.cantos : c.o['ver_' + k]);
  const liga = (id, nome, padrao = true, x = {}) => ({ id, nome, tipo: 'liga', padrao, ...x });
  const cada = (n, f, ...a) => { for (const [k, e] of Object.entries(n._p)) pecas[k][f]?.(e, ...a); };
  const META = { meta: '', lua: 2 };
  return {
    nome, grupo: 'Conjuntos', resumo, somProprio: true, semComuns: true, laco: 7000, usa: ['numeros', 'metas', 'tops', 'ultimo', 'chat', 'alerta', 'evento', 'toca'],
    tamanho: ({ o }) => pecas[o.peca]?.tam || [1920, 1080], estilos,
    opcoes: [
      { id: 'peca', nome: 'O que mostrar', tipo: 'escolha', itens: [['', 'A tela inteira (1920 × 1080)'], ...ids.filter(k => !atras.includes(k)).map(k => [k, 'Só: ' + pecas[k].nome])], padrao: '', refaz: true },
      ...ids.filter(k => !atras.includes(k)).map(k => liga('ver_' + k, pecas[k].nome, pecas[k].padrao !== false, { sem: 'peca', refaz: true })), liga('cantos', cenario, true, { sem: 'peca', refaz: true }), liga('soltos', 'Partículas no ar', true, { sem: 'peca', refaz: true }),
      { id: 'escala', nome: 'Tamanho das peças', tipo: 'faixa', min: 70, max: 125, padrao: 100, unidade: '%', sem: 'peca' },
      { id: 'movimento', nome: 'Movimento', tipo: 'escolha', itens: [['tudo', 'Completo'], ['pouco', 'Só avisos'], ['nada', 'Parado']], padrao: 'tudo' },
      { id: 'arroba', nome: 'Seu @', tipo: 'texto', padrao: '@seucanal' }, { id: 'que', nome: 'Placa de quem chegou', tipo: 'escolha', itens: [['seguidor', 'Último seguidor'], ['compartilhou', 'Último a compartilhar'], ['presente', 'Último presente']], padrao: 'seguidor' },
      { id: 'meta', nome: 'Primeira meta', tipo: 'meta', padrao: '' }, { id: 'titulo', sem: 'meta', nome: 'Primeira meta: título', tipo: 'texto', padrao: 'Meta de seguidores' }, { id: 'conta', sem: 'meta', nome: 'Primeira meta: contar', tipo: 'escolha', itens: CONTAS, padrao: 'seguidores' }, { id: 'alvo', sem: 'meta', nome: 'Primeira meta: chegar em', tipo: 'numero', min: 1, padrao: 100 }, { id: 'passo', sem: 'meta', nome: 'Ao bater, somar mais (0 = parar)', tipo: 'numero', min: 0, padrao: 50 },
      { id: 'meta2', nome: 'Segunda meta', tipo: 'meta', padrao: '' }, { id: 'conta2', sem: 'meta2', nome: 'Segunda meta: contar', tipo: 'escolha', itens: CONTAS, padrao: 'curtidas' }, { id: 'alvo2', sem: 'meta2', nome: 'Segunda meta: chegar em', tipo: 'numero', min: 1, padrao: 25000 }, { id: 'festa', nome: 'Texto ao bater a meta', tipo: 'texto', padrao: 'Meta batida!' },
      liga('sem_curtidas', 'Na semana: quem mais curtiu'), liga('sem_conversa', 'Na semana: quem mais conversou'), liga('sem_metas', 'Na semana: as metas semanais'), liga('sem_apoio', 'Na semana: quem mais apoiou', false), { id: 'cada', nome: 'Trocar a semana a cada', tipo: 'faixa', min: 5, max: 40, padrao: 12, unidade: ' s' },
      { id: 'dura', nome: 'Comentário fica na tela', tipo: 'faixa', min: 4, max: 30, padrao: 9, unidade: ' s' }, liga('comandos', 'Esconder comandos do chat'),
      { id: 'quais', nome: 'Avisos', tipo: 'escolha', itens: [['tudo', 'Todos'], ['presente', 'Só presentes'], ['outros', 'Tudo menos presentes']], padrao: 'tudo' }, liga('moedas', 'Mostrar moedas no aviso', false), liga('som', 'Som nos avisos'),
    ],
    criar(c) {
      const F = figura(tema, c), n = h('div.cj', null), l = so(c); n._p = {}; n._c = {}; n._i = 0; n._s = 0;
      for (const k of [...atras.filter(k => l.includes(k)), ...l.filter(k => !atras.includes(k))]) { const p = pecas[k], [w, a] = p.tam, [x, y] = c.o.peca ? [0, 0] : p.pos, e = h('div.pc.pc-' + k, { style: `left:${x}px;top:${y}px;width:${w}px;height:${a}px;transform-origin:${p.eixo || '50% 50%'}` }, p.fazer(c, F).flat(9)); n._p[k] = e; n.append(e); }
      if (c.o.soltos && !c.o.peca) n.append(h('div.soltos', null, Array.from({ length: 10 }, (_, i) => h('i', { style: `--i:${i};left:${(i * 197 + 60) % 1860}px;animation-duration:${15 + i * 7 % 11}s;animation-delay:${-i * 2.3}s` }))));
      return n;
    },
    pintar(n, c) {
      const { o, estado } = c; n.classList.toggle('m-pouco', o.movimento !== 'tudo'); n.classList.toggle('m-nada', o.movimento === 'nada'); n.style.setProperty('--tam', o.peca ? 1 : o.escala / 100);
      const p = n._p; if (p.nome) txt(p.nome, '.arroba', o.arroba); if (p.semana) { const l = semana(o, estado), x = l[n._i % l.length], k = x.rot + x.texto; n._n = l.length; if (n._k !== k) { const troca = n._k && n._r !== x.rot; n._k = k; n._r = x.rot; const e = p.semana, faz = () => { dizer(e, '.rot', x.rot, 34); dizer(e, '.gente', x.texto, 15); txt(e, '.num', x.num); }; if (troca && o.movimento !== 'nada') { const t = e.querySelector('.dados'); animar(t, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], 260, { easing: 'ease-in' }).onfinish = () => { faz(); animar(t, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 420); }; } else faz(); } else txt(p.semana, '.num', x.num); this.dia(n); }
      if (p.gente) { const u = estado.ultimo?.[o.que], k = u ? u.nome + (u.id || '') : '-', nv = n._u !== undefined && n._u !== k; if (n._u !== k) { n._u = k; const e = p.gente, faz = () => { txt(e, '.rot', u?.presente ? 'Presente: ' + nomePresente(u.presente) : TITULO[o.que]); dizer(e, '.gente', u?.nome || 'Pode ser você', 13); }; if (nv && o.movimento !== 'nada') pecas.gente.chegou(e, faz); else faz(); } else txt(p.gente, '.rot', u?.presente ? 'Presente: ' + nomePresente(u.presente) : TITULO[o.que]); }
      for (const [k, i] of Object.entries(META)) if (p[k]) { const g = metaDe(o, estado, i); if (!g) continue; const m = (n._c[k] ||= new Conta()).ler(g), e = p[k]; if (!e._f) txt(e, '.rot', g.titulo); dizer(e, '.num', pecas[k].conta(m, curto), k === 'lua' ? 13 : 24); pecas[k].meta(e, m); if (m.ganhou > 0 && o.movimento !== 'nada') { clearTimeout(e._g); e._g = setTimeout(() => pecas[k].ganhou?.(e, n._c[k].m), 90); } if (m.bateuAgora) { clearTimeout(e._f); txt(e, '.rot', g.festa || o.festa); e.classList.add('festa'); e._f = setTimeout(() => { e._f = 0; e.classList.remove('festa'); this.pintar(n, c); }, 5200); if (c.toca && o.som) { Som.saida.volume = c.toca / 200; Som.impacto(3); } } }
      if (p.fala) this.falar(n, c);
      for (const k in p) pecas[k].hora?.(p[k]);
    },
    dia(n) { const d = hoje(); if (n._d !== d) { n._d = d; pecas.semana.dia(n._p.semana, d); } },
    falar(n, c) {
      const { o, conversa } = c, m = [...conversa].reverse().find(x => !(o.comandos && /^[!/]/.test(x.texto))), e = n._p.fala; if (!m || n._m === m) return; const antes = n._m; n._m = m; if (antes === undefined && m.hora && Date.now() - m.hora > o.dura * 1e3) return;
      const agora = Date.now(); if (n._fe && agora < n._fe) { clearTimeout(n._ft); n._ft = setTimeout(() => { n._m = null; this.falar(n, c); }, n._fe - agora); return; } n._fe = agora + 2600; // tempo de ler antes de trocar
      const nova = !e.classList.contains('tem'); e.classList.add('tem'); dizer(e, '.gente', m.nome, 20); dizer(e, '.texto', String(m.texto).slice(0, 110), 44); if (o.movimento !== 'nada') pecas.fala.abre(e, nova); clearTimeout(n._fs); n._fs = setTimeout(() => e.classList.remove('tem'), o.dura * 1e3);
    },
    alerta(n, c, a) {
      const { o } = c, e = n._p.aviso; if (!e) return; const p = pecas.aviso, v = e._v; if (a && !a.saindo && v?.dataset.id === String(a.id)) { const sobe = a.quantidade > v._q; v._q = a.quantidade; this.escrever(v, c, a); if (sobe) { animar(v.querySelector('.vezes'), [{ transform: 'scale(1.6)' }, { transform: 'none' }], 300); animar(v.querySelector('.mimo'), [{ transform: 'scale(1.2) rotate(6deg)' }, { transform: 'none' }], 320); if (c.toca && o.som && a.som !== 'nenhum') { Som.saida.volume = c.toca * (a.volume ?? 70) / 9000; v._b = (v._b || 0) + 1; Som.passo(v._b); } } return; }
      if (v) { e._v = null; v.classList.add('sai'); clearTimeout(v._t); setTimeout(() => v.remove(), 700); } n.classList.remove('com-aviso'); if (!a || a.saindo || (o.quais === 'presente' && a.tipo !== 'presente') || (o.quais === 'outros' && a.tipo === 'presente')) return;
      const nv = a.nivel || (a.tipo === 'presente' ? nivel(a.moedas) : 2), x = p.montar(c, figura(tema, c), a, nv); x.dataset.id = a.id; x._q = a.quantidade; x.classList.add('aviso', 'n' + nv); if (!a.imagem) x.classList.add('sem-mimo'); this.escrever(x, c, a); e._v = x; e.append(x); n.classList.add('com-aviso');
      if (c.toca && o.som && a.som !== 'nenhum') { Som.saida.volume = c.toca * (a.volume ?? 70) / 9000; a.som ? Som.arquivo(a.som, c.fonteDoSom) : setTimeout(() => x.isConnected && Som.impacto(Math.min(4, nv)), 350); }
    },
    escrever(v, { o }, a) { dizer(v, '.gente', a.nome, 17); dizer(v, '.acao', [a.texto ? frase(a.texto, a) : a.tipo === 'presente' ? 'mandou ' + nomePresente(a.presente) : FEZ[a.tipo] || '', o.moedas && a.moedas ? `${num(a.moedas)} moedas` : ''].filter(Boolean).join(' · '), 40); txt(v, '.vezes', a.quantidade > 1 && a.tipo === 'presente' ? '×' + num(a.quantidade) : ''); },
    segundo(n, c) { for (const k in n._p) pecas[k].hora?.(n._p[k]); if (!n._p.semana) return; if (n._n > 1 && ++n._s >= c.o.cada) { n._s = 0; n._i++; this.pintar(n, c); } else this.dia(n); },
    testes: ['Presente', 'Presente grande', 'Novo seguidor', 'Comentário'],
    /* na prévia: um aviso ou, na peça que não tem aviso, o que ela sabe fazer */
    testar(n, c, i, sorteia) {
      const g = sorteia?.(i) || c.estado.ultimo?.presente || c.estado.catalogo?.[0], P = c.estado.ultimo?.seguidor || { nome: 'Marina' }, id = 't' + Date.now(), solta = a => { this.alerta(n, c, a); clearTimeout(n._at); n._at = setTimeout(() => this.alerta(n, c, null), 5600); };
      if (n._p.fala && (i === 3 || c.o.peca === 'fala')) { const e = n._p.fala; e.classList.add('tem'); dizer(e, '.gente', P.nome, 20); dizer(e, '.texto', 'que cenário lindo, dá vontade de ficar', 44); pecas.fala.abre(e, true); clearTimeout(n._fs); n._fs = setTimeout(() => e.classList.remove('tem'), 5200); }
      else if (c.o.peca === 'gente' || i === 2) { if (n._p.gente) pecas.gente.chegou(n._p.gente, () => {}); if (i === 2) solta({ id, tipo: 'seguir', ...P, nivel: 2 }); } else if (n._p.aviso) solta({ id, tipo: 'presente', nome: g?.nome && g.presente ? g.nome : P.nome, presente: g?.presente || g?.nome, imagem: g?.imagem, quantidade: 1, moedas: i ? 30000 : g?.moedas, nivel: i ? 5 : undefined });
      else for (const k of ['meta', 'lua']) if (n._p[k]) pecas[k].ganhou?.(n._p[k], n._c[k]?.m);
    },
    parar(n, c, v) { n.classList.toggle('dorme', !!v); },
    largar(n) { for (const t of [n._ft, n._fs, n._at]) clearTimeout(t); for (const e of Object.values(n._p)) { clearTimeout(e._g); clearTimeout(e._f); } },
  };
}
