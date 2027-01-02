import { h, carregar, pronto, montar, medidaDe, valoresDe } from '../peca.js';
import { estilos } from '../familias.js';
import { vestirTema } from '../aparte.js';
/* Dois ou mais overlays que já existem, um por vez no mesmo lugar. Cada um continua sendo ele mesmo: as opções, o tema e o link próprio não mudam.
   Quem são eles vem em "dentro", que o motor manda junto com este overlay; no painel, de estado.meus(). */
const LADO = { esq: 0, centro: .5, dir: 1 }, ALTO = { cima: 0, meio: .5, baixo: 1 }, FORA = new Set(['revezar', 'tocador', 'recarregar', 'moldura']), MAX = 8;
/* estes aparecem por poucos segundos: quando chegam, ficam até acabar */
const BREVES = new Set(['alerta', 'momento', 'roleta', 'chuva', 'nivel', 'fala', 'clube', 'titulo', 'resposta']);
const PASSA = {
  esmaece: [[{ opacity: 0 }, { opacity: 1 }], [{ opacity: 1 }, { opacity: 0 }]], sobe: [[{ opacity: 0, translate: '0 70px' }, { opacity: 1, translate: '0 0' }], [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -70px' }]],
  desliza: [[{ opacity: 0, translate: '110px 0' }, { opacity: 1, translate: '0 0' }], [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '-110px 0' }]], surge: [[{ opacity: 0, filter: 'brightness(2.4)' }, { opacity: 1, filter: 'none' }], [{ opacity: 1 }, { opacity: 0 }]],
};
const AMOSTRA = [{ id: 'am-1', tipo: 'meta' }, { id: 'am-2', tipo: 'ultimo' }, { id: 'am-3', tipo: 'destaques' }];
const quem = (o, dentro, estado, estilo) => {
  const ids = Array.isArray(o.quais) ? o.quais : [], l = dentro || ids.map(id => estado?.meus?.().find(x => x.id === id)).filter(Boolean), vistos = new Set();
  return (l.length || !estado?.painel ? l : AMOSTRA.map(x => ({ ...x, estilo, opcoes: { caixa_t: false } }))).filter(x => !FORA.has(x.tipo) && !vistos.has(x.id) && vistos.add(x.id)).slice(0, MAX);
};
/* com "todos com o tema deste", o overlay de dentro só troca de roupa aqui; no lugar dele continua como era */
const vestido = (x, o, estilo) => { const mod = pronto.get(x.tipo); if (!o.igual || !mod?.estilos[estilo] || x.estilo === estilo && !x.opcoes) return x; const n = { ...x, opcoes: structuredClone(x.opcoes || {}) }; vestirTema(mod, n, estilo); return n; };
const medida = (x, estado) => { const mod = pronto.get(x.tipo); if (!mod) return null; const o = valoresDe(mod, mod.estilos[x.estilo] ? x.estilo : Object.keys(mod.estilos)[0], x.opcoes); return medidaDe(x.tipo, o, typeof mod.tamanho === 'function' ? mod.tamanho({ o, estado, estilo: x.estilo }) : mod.tamanho); };
/* o lugar é do tamanho do maior. "Mesma largura" aproxima os menores do mais largo, sem passar de 1,8 vez */
function arranjo(l, o) {
  const m = l.map(x => x || [1, 1]), W = Math.max(1, ...m.map(x => x[0])), A = Math.max(1, ...m.map(x => x[1])), k = m.map(([w, a]) => o.encaixe === 'largura' ? Math.max(1, Math.min(1.8, W / w, Math.max(A, 260) / a)) : 1), w = m.map((x, i) => x[0] * k[i]), a = m.map((x, i) => x[1] * k[i]), L = Math.ceil(Math.max(...w)), H = Math.ceil(Math.max(...a));
  return { tam: [L, H], lugares: m.map((_, i) => [(L - w[i]) * (LADO[o.lado] ?? .5), (H - a[i]) * (ALTO[o.alto] ?? 0), k[i]]) };
}
const dosDentro = c => quem(c.o, c.dentro, c.estado, c.estilo).map(x => vestido(x, c.o, c.estilo));
export default {
  nome: 'Revezar overlays', grupo: 'Decoração', usa: [], semComuns: true, resumo: 'Dois ou mais overlays seus no mesmo lugar, um por vez. O que não tem nada para mostrar é pulado, e um alerta ou uma batalha entra na hora.', /* o tema daqui só serve para vestir os de dentro */ estilos: Object.fromEntries(Object.entries(estilos()).map(([k, v]) => [k, { ...v, opcoes: {} }])),
  tamanho: c => { const l = dosDentro(c); return l.length ? arranjo(l.map(x => medida(x, c.estado)), c.o).tam : [600, 200]; },
  opcoes: [
    { id: 'quais', nome: 'Quais overlays se revezam', tipo: 'overlays', padrao: [], max: MAX, fora: [...FORA] },
    { id: 'cada', nome: 'Trocar a cada', tipo: 'faixa', min: 3, max: 120, padrao: 10, unidade: ' s' },
    { id: 'passa_v', nome: 'Passagem', tipo: 'escolha', itens: [['esmaece', 'Esmaecer'], ['sobe', 'Subir'], ['desliza', 'Deslizar'], ['surge', 'Clarão'], ['corte', 'Corte seco']], padrao: 'esmaece' },
    { id: 'na_hora', nome: 'O que chega na live entra na hora (alerta, roleta, batalha)', tipo: 'liga', padrao: true },
    { id: 'pula', nome: 'Pular o que não tem nada para mostrar', tipo: 'liga', padrao: true },
    { id: 'so_som', nome: 'Som só do que está à vista', tipo: 'liga', padrao: true },
    { id: 'igual', nome: 'Todos com o tema escolhido aqui', tipo: 'liga', padrao: false },
    { id: 'encaixe', nome: 'Tamanho de cada um', tipo: 'escolha', itens: [['natural', 'O dele'], ['largura', 'Mesma largura']], padrao: 'natural' },
    { id: 'lado', nome: 'Encostar', tipo: 'escolha', itens: [['esq', 'Esquerda'], ['centro', 'Centro'], ['dir', 'Direita']], padrao: 'centro' },
    { id: 'alto', nome: 'Na altura', tipo: 'escolha', itens: [['cima', 'Em cima'], ['meio', 'No meio'], ['baixo', 'Embaixo']], padrao: 'cima' },
  ],
  async aquecer({ o, estado }) { await Promise.all(quem(o, null, estado, '').map(x => carregar(x.tipo).then(m => m.aquecer?.({ o: valoresDe(m, x.estilo, x.opcoes), estado })).catch(() => {}))); },
  criar() { const n = h('div.revezar'); n._p = new Map(); n._s = 0; n._tinha = new Map(); return n; },
  pintar(n, c) {
    const l = dosDentro(c), faltam = l.filter(x => !pronto.has(x.tipo));
    if (faltam.length) { const k = faltam.map(x => x.tipo).join(); if (n._pede !== k) { n._pede = k; Promise.all(faltam.map(x => carregar(x.tipo).catch(() => null))).then(() => { if (!n._fim) c.repintar(); }); } }
    const tem = l.filter(x => pronto.has(x.tipo)), ids = new Set(tem.map(x => x.id)); n._ordem = tem.map(x => x.id);
    for (const [id, p] of n._p) if (!ids.has(id)) { p.peca.tirar(); p.el.remove(); n._p.delete(id); n._tinha.delete(id); if (n._vez === id) n._vez = null; }
    for (const x of tem) {
      const k = JSON.stringify(x), p = n._p.get(x.id); if (p) { if (p.k !== k) { p.k = k; p.peca.atualizar(x); } continue; }
      const meu = c.estado.de ? c.estado.de(x.id) : c.estado, E = Object.create(meu, { toca: { get: () => c.o.so_som && n._vez !== x.id ? 0 : meu.toca || 0 } }), peca = montar(x, pronto.get(x.tipo), E, c.conversa), el = h('div.lug', null, peca.el); n._p.set(x.id, { k, tipo: x.tipo, peca, el }); n.append(el);
    }
    const q = arranjo(tem.map(x => n._p.get(x.id).peca.tamanho()), c.o); tem.forEach((x, i) => { const [a, b, k] = q.lugares[i]; n._p.get(x.id).el.style.transform = `translate(${a}px,${b}px) scale(${k})`; });
    n.hidden = !tem.length; this.olhar(n, c);
  },
  /* tem o que mostrar? Escondido por uma ação também não conta */
  tem(n, c, id) { const p = n._p.get(id); if (!p || c.estado.ocultos?.[id] === true) return false; const e = p.peca.el.shadowRoot?.querySelector('.peca'); if (!e || e.hidden) return false; return p.tipo === 'alerta' ? !!e.querySelector('.alerta:not(.sai)') : p.tipo === 'momento' ? p.peca.ocupada() : true; },
  serve(n, c, id) { return c.o.pula ? this.tem(n, c, id) : c.estado.ocultos?.[id] !== true && n._p.has(id); },
  olhar(n, c) {
    const o = c.o, l = n._ordem || [], antes = n._tinha, agora = new Map(l.map(id => [id, this.tem(n, c, id)])); n._tinha = agora; if (!l.length) return;
    /* o que acabou de chegar passa na frente */
    const novo = o.na_hora && l.find(id => agora.get(id) && antes.get(id) === false && id !== n._vez); if (novo && !(n._preso && this.tem(n, c, n._vez))) return this.ir(n, c, novo, BREVES.has(n._p.get(novo).tipo));
    if (n._vez && this.serve(n, c, n._vez)) return; n._preso = false; this.passar(n, c);
  },
  passar(n, c) { const l = n._ordem || [], i = l.indexOf(n._vez); for (let k = 1; k <= l.length; k++) { const id = l[(i + k + l.length) % l.length]; if (this.serve(n, c, id)) return id !== n._vez && this.ir(n, c, id); } /* ninguém tem nada: some */ if (n._vez && !this.serve(n, c, n._vez)) this.ir(n, c, null); },
  ir(n, c, id, preso) {
    const sai = n._p.get(n._vez), entra = n._p.get(id), jeito = PASSA[c.o.passa_v], f = { duration: 460, easing: 'cubic-bezier(.16,1,.3,1)' }, primeira = !sai && !n._ja; n._vez = id; n._preso = !!preso; n._s = 0; n._ja = true;
    for (const p of n._p.values()) { p.el.classList.toggle('on', p === entra); if (p !== sai) p._sai?.cancel(); }
    if (entra) { entra._sai?.cancel(); jeito && !primeira && !preso && entra.el.animate(jeito[0], { ...f, delay: sai ? 120 : 0, fill: 'backwards' }); }
    if (sai && sai !== entra && jeito) { sai.el.classList.add('indo'); const a = sai._sai = sai.el.animate(jeito[1], { ...f, duration: 320, fill: 'forwards' }), fim = () => { if (sai._sai !== a) return; sai._sai = null; sai.el.classList.remove('indo'); a.cancel(); }; a.onfinish = fim; a.oncancel = () => { if (sai._sai === a) { sai._sai = null; sai.el.classList.remove('indo'); } }; }
  },
  receber(n, c, m) { for (const p of [...n._p.values()]) p.peca.receber(m); clearTimeout(n._t); n._t = setTimeout(() => { if (!n._fim) this.olhar(n, c); }, 40); },
  segundo(n, c) { this.olhar(n, c); if (++n._s < c.o.cada) return; if (n._preso && this.tem(n, c, n._vez)) return; if (n._p.get(n._vez)?.peca.ocupada()) return; n._s = 0; this.passar(n, c); },
  testar(n, c) { this.passar(n, c); },
  dentro: n => [...n._p].map(([id, p]) => [id, p.peca, p.tipo]),
  parar(n, c, v) { for (const p of n._p.values()) p.peca.parar(v); },
  largar(n) { n._fim = 1; clearTimeout(n._t); for (const p of n._p.values()) { p._sai?.cancel(); p.peca.tirar(); } n._p.clear(); },
};
