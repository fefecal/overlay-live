import { h, txt, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { R } from '../emocao.js';
import { brilhos, pulo, subir, soar, festejar, M } from '../jogada.js';
import { vez, pessoas, entrada, pintarEntrada, largada, pintarLargada, podio, pintarPodio, contar, provaFim, largarJogo } from '../jogo-base.js';
/* Corrida: quem escreve a palavra ganha uma raia. Conversar e curtir empurram um pouco, presente liga o turbo. */
const CORES = ['#ff4d5e', '#3d8bff', '#ffc02e', '#2fc98a', '#b06bff', '#ff8a3d', '#22c7d6', '#ff6fb5', '#a5d63f', '#8f9bff', '#e0655a', '#5ad1a0'], RAIA = 88, TOPO = 122;
const amostra = c => ({ qual: 'corrida', fase: 'vale', inicio: Date.now() - 2e4, fim: Date.now() + 32e3, entra: '!correr', vagas: 6, corredores: pessoas(c, 6).map((p, i) => ({ ...p, x: [.62, .71, .5, .44, .57, .33][i], turbo: i === 1 ? Date.now() + 9e8 : 0, lugar: 0 })), podio: [] });
const raias = c => { const j = c.estado.jogo; return Math.min(12, Math.max(4, j?.qual === 'corrida' && j.fase !== 'parado' ? j.fase === 'entrada' ? j.vagas : j.corredores.length : 6)); };
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Corrida', grupo: 'Jogos', tamanho: c => c.o.formato === 'faixa' ? [1000, 210] : [1000, TOPO + raias(c) * RAIA + 24], usa: ['jogo', 'toca'], resumo: 'O chat escreve !correr e ganha uma raia. Curtir e comentar empurram, presente liga o turbo.',
  estilos: estilos(), testes: ['Alguém entra', 'Largada', 'Turbo', 'Chegada'],
  opcoes: [{ id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['pista', 'Pista com raias'], ['faixa', 'Uma raia só']], padrao: 'pista', refaz: true }, { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Corrida do chat' }, { id: 'som', nome: 'Sons do jogo', tipo: 'liga', padrao: true }],
  criar: ({ o }) => h('div.corrida.caixa.f-' + o.formato, null, h('div.cab', null, h('b.tit.corta'), h('span.lider.corta'), h('b.tempo')), h('div.pista', null, h('i.chegada'), h('div.rs')), entrada(), largada(), podio()),
  pintar(n, c) {
    const j = vez(n, c, 'corrida', amostra); n.hidden = !j; if (!j) return; const [w, a] = this.tamanho(c), l = j.corredores, faixa = c.o.formato === 'faixa'; n.style.height = a + 'px'; brilhos(n, w, a); txt(n, '.tit', c.o.titulo); n.classList.toggle('so', j.fase !== 'vale'); n.classList.toggle('acabou', j.fase === 'fim');
    pintarEntrada(n, j, l.length); pintarLargada(n, c, j); const Rs = n.querySelector('.rs'), ch = l.map(x => x.usuario).join();
    if (n._ch !== ch) { n._ch = ch; const ja = new Map([...Rs.children].map(e => [e._u, e])); Rs.replaceChildren(...l.map((x, i) => { const e = ja.get(x.usuario) || h('div.raia', null, h('div.carro', null, h('i.fogo-t'), h('span.nome.corta'), h('span.cara'), h('b.lug'))); e._u = x.usuario; e.style.setProperty('--c', CORES[i % 12]); return e; })); }
    const ordem = [...l].sort((x, y) => (x.lugar || 99) - (y.lugar || 99) || y.x - x.x), agora = Date.now(), larg = faixa ? 850 : 800; txt(n, '.lider', j.fase === 'vale' && ordem[0]?.x > .02 ? `${ordem[0].nome} na frente` : '');
    if (n._lid !== undefined && n._lid !== ordem[0]?.usuario && ordem[0]?.x > .1) pulo(n.querySelector('.lider'), 1.12); n._lid = ordem[0]?.usuario;
    l.forEach((x, i) => { const e = Rs.children[i], k = e.firstChild, t = x.turbo > agora, pos = ordem.indexOf(x) + 1; trocarFoto(e, '.cara', x); txt(e, '.nome', x.nome); txt(e, '.lug', x.lugar || pos); k.style.transform = `translateX(${Math.round(x.x * larg)}px)`; if (faixa) e.style.zIndex = 20 - pos; k.classList.toggle('esq', x.x < .34); k.classList.toggle('lider1', pos === 1 && x.x > .05);
      if (t && !e._t && n._visto) { const y = faixa ? 130 : TOPO + (i + .5) * RAIA; subir(n, 'Turbo!', [Math.min(860, x.x * larg + 110), y - 30], '.tb'); n._t.estouro(x.x * larg + 60 + M, y + M, 12, [CORES[i % 12], '#ffffff', '#ffb43c'], 420); n._t.rodar(); soar(c, S => S.subida(.3, 1), 230); } e._t = t; k.classList.toggle('turbo', t);
      if (x.lugar && !e._l && n._visto) { const y = faixa ? 130 : TOPO + (i + .5) * RAIA; if (x.lugar === 1) festejar(n, 900 + M, y + M, [CORES[i % 12], c.o.cor, '#ffffff'], .4); else { n._t.estouro(900 + M, y + M, 20, [CORES[i % 12], '#ffffff'], 520); n._t.rodar(); } soar(c, S => S.impacto(x.lugar === 1 ? 4 : 2)); } e._l = x.lugar; });
    pintarPodio(n, c, j, j.podio?.[0] ? `${j.podio[0].nome} venceu!` : 'Fim da corrida', [w, a]); contar(n, '.tempo', j); n._visto = 1;
  },
  segundo(n, c) { const j = vez(n, c, 'corrida', amostra); if (!!j === n.hidden) return this.pintar(n, c); if (!j) return; if (j.fase === 'entrada') pintarEntrada(n, j, j.corredores.length); else contar(n, '.tempo', j); pintarLargada(n, c, j); },
  testar(n, c, i) {
    clearInterval(n._ti); const p = () => this.pintar(n, c), j = n._teste = amostra(c); if (!i) { Object.assign(j, { fase: 'entrada', fim: Date.now() + 32e3 }); j.corredores = j.corredores.slice(0, 2); p(); n._ti = setInterval(() => { const g = pessoas(c, 6); if (n._teste && j.corredores.length < 5) { const x = g[j.corredores.length]; j.corredores.push({ ...x, x: 0, turbo: 0, lugar: 0 }); p(); } }, 700); }
    if (i === 1) { j.inicio = Date.now() + 3e3; j.corredores.forEach(x => { x.x = 0; x.turbo = 0; }); p(); } if (i === 2) { j.corredores[1].turbo = 0; p(); j.corredores[3].turbo = Date.now() + 3e3; p(); }
    if (i) n._ti = setInterval(() => { if (!n._teste || Date.now() < j.inicio || j.fase !== 'vale') return; let k = j.corredores.filter(x => x.lugar).length; for (const x of j.corredores) { if (x.lugar) continue; x.x = Math.min(1, x.x + R(.004, .012) * (i === 3 ? 4 : 1) * (x.turbo > Date.now() ? 2.5 : 1)); if (x.x >= 1) x.lugar = ++k; } if (k > 2) Object.assign(j, { fase: 'fim', fim: Date.now(), podio: [...j.corredores].filter(x => x.lugar).sort((a, b) => a.lugar - b.lugar) }); p(); }, 250);
    provaFim(n, () => { clearInterval(n._ti); p(); }, i === 3 ? 9500 : 7000);
  },
  largar: largarJogo,
};
