import { h, num, curto, txt, imagem } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela } from '../emocao.js';
import { Conta, OPCOES_META, CONTAS, metaDe } from '../metas.js';
import * as Som from '../som-cena.js';
const M = 150, T = { anel: [300, 340], numeros: [560, 150], marcos: [860, 210], termometro: [220, 620] }, SEGUNDAS = [['', 'Nenhuma'], ...CONTAS];
const lista = (o, e) => ['', 2, 3].map(i => metaDe(o, e, i)).filter(Boolean);
const ponta = (n, o, q) => { const [w, a] = T[o.formato] || [760, 150], t = n.querySelector('.trilho,.etapas'); if (o.formato === 'anel') { const g = q * 6.283 - 1.571; return [M + w / 2 + Math.cos(g) * 104, M + 145 + Math.sin(g) * 104]; } if (o.formato === 'numeros' || !t) return [M + w / 2, M + a / 2]; let x = 0, y = 0; for (let e = t; e && e !== n; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return o.formato === 'termometro' ? [M + x + t.offsetWidth / 2, M + y + t.offsetHeight * (1 - q)] : [M + x + t.offsetWidth * q, M + y + t.offsetHeight / 2]; };
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Meta', grupo: 'Metas', tamanho: ({ o }) => T[o.formato] || [760, 150], usa: ['numeros', 'metas', 'evento', 'toca'], resumo: 'O presente voa até a barra, ela reage, e bater a meta vira festa. Aceita até três metas em rodízio.',
  estilos: estilos(),
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['barra', 'Barra'], ['marcos', 'Caminho com marcos'], ['termometro', 'Termômetro'], ['etapas', 'Dez etapas'], ['anel', 'Anel'], ['numeros', 'Só números']], padrao: 'barra', refaz: true }, ...OPCOES_META, { id: 'voa', nome: 'O presente voa até a barra', tipo: 'liga', padrao: true }, { id: 'corre', nome: 'Velocidade das listras', tipo: 'faixa', min: 0, max: 250, padrao: 100, unidade: '%' }, { id: 'porcento', nome: 'Mostrar porcentagem', tipo: 'liga', padrao: false },
    { id: 'marcas', sem: 'meta', nome: 'Prêmio em 25, 50 e 75% (separe com vírgula)', tipo: 'texto', padrao: 'Dança, Salve geral, Troca de skin' },
    { id: 'meta2', nome: 'Segunda meta da lista', tipo: 'meta', padrao: '', com: 'meta' }, { id: 'meta3', nome: 'Terceira meta da lista', tipo: 'meta', padrao: '', com: 'meta' }, { id: 'conta2', sem: 'meta', nome: 'Segunda meta', tipo: 'escolha', itens: SEGUNDAS, padrao: '' }, { id: 'alvo2', sem: 'meta', nome: 'Segunda: chegar em', tipo: 'numero', min: 1, padrao: 20000 }, { id: 'conta3', sem: 'meta', nome: 'Terceira meta', tipo: 'escolha', itens: SEGUNDAS, padrao: '' }, { id: 'alvo3', sem: 'meta', nome: 'Terceira: chegar em', tipo: 'numero', min: 1, padrao: 100 }, { id: 'cada', nome: 'Trocar de meta a cada', tipo: 'faixa', min: 4, max: 40, padrao: 9, unidade: ' s' },
  ],
  criar({ o }) {
    const [w, a] = T[o.formato] || [760, 150], t = new Tela(w + 2 * M, a + 2 * M), n = h('div.meta.caixa.f-' + o.formato, null, h('div.miolo', null, h('div.cab', null, h('span.tit.corta'), h('b.val')), o.formato === 'etapas' ? h('div.etapas', null, Array.from({ length: 10 }, () => h('i'))) : h('div.trilho', null, h('i.cheio', null, h('i.listras'), h('i.volume')))), o.formato === 'marcos' && h('div.marcos'), h('div.festa', null, h('b')));
    t.borda = 90; t.el.className = 'fogo'; n.append(t.el); n._t = t; n._c = new Conta(); n._i = 0; n._s = 0; return n;
  },
  pintar(n, c) {
    const { o, estado } = c, l = lista(o, estado); if (!l.length) return; const g = l[n._i %= l.length], m = n._c.ler(g); n._m = m; n._l = l.length;
    if (m.bateuAgora) return this.festejar(n, c, g, m); if (!n._festa) this.mostrar(n, c, g, m); if (m.ganhou) { n._g = (n._g || 0) + m.ganhou; n._gm = m.marco || n._gm; clearTimeout(n._gt); n._gt = setTimeout(() => { const g = { ...n._m, ganhou: n._g, marco: n._gm }; n._g = n._gm = 0; if (!n._festa) this.ganhar(n, c, g); }, 60); }
  },
  mostrar(n, { o }, g, m) {
    const f = curto; txt(n, '.tit', g.titulo); txt(n, '.val', o.porcento ? Math.floor(m.q * 100) + '%' : ['anel', 'termometro'].includes(o.formato) ? `${f(m.v)}\nde ${f(m.alvo)}` : `${f(m.v)} / ${f(m.alvo)}`); n.classList.toggle('bateu', m.bateu); n.classList.toggle('quase', m.q > .9 && !m.bateu);
    n.style.setProperty('--q', m.q); n.style.setProperty('--volta', (o.corre ? 90 / o.corre : 0) + 's'); this.correr(n, m.bateu ? 2 : m.q > .9 ? 1.8 : 1); const c = n.querySelector('.cheio'); if (c) c.style.transform = o.formato === 'anel' ? '' : o.formato === 'termometro' ? `translateY(${(1 - m.q) * 100}%)` : `translateX(${(m.q - 1) * 100}%)`; n.querySelectorAll('.etapas i').forEach((e, i) => e.classList.toggle('sim', i < Math.floor(m.q * 10 + .001)));
    if (o.formato === 'marcos') { const p = g.premios ? g.premios.filter(x => x.em > 0 && x.em < 100) : String(o.marcas).split(',').map((texto, i) => ({ em: [25, 50, 75][i], texto: texto.trim() })).slice(0, 3), onde = x => g.premios ? 100 * (m.de + (m.alvo - m.de) * x.em / 100) / m.alvo : x.em, k = JSON.stringify([p, m.de, m.alvo]), cx = n.querySelector('.marcos'); if (n._mk !== k) { n._mk = k; cx.style.setProperty('--n', Math.max(3, p.length)); cx.replaceChildren(...p.map(x => h('div.marco', { style: `left:${onde(x)}%` }, h('i'), h('span.corta', null, x.texto)))); } cx.querySelectorAll('.marco').forEach((e, i) => e.classList.toggle('sim', m.q >= onde(p[i]) / 100 - .001)); }
  },
  /* as listras andam sem parar, como no poste de barbearia. Só o navegador as move, sem redesenhar; um presente as acelera por um instante */
  correr(n, v, volta) { n._v = v; const a = n.querySelector('.listras')?.getAnimations()[0]; if (!a) return; clearTimeout(n._vt); a.updatePlaybackRate(volta ? 5 : v); if (volta) n._vt = setTimeout(() => this.correr(n, v), 900); },
  ganhar(n, c, m) {
    const { o } = c, C = [o.cor, o.cor2, '#ffffff'], bate = () => { if (n._t.fim || n._festa) return; const [x, y] = ponta(n, o, m.q), f = Math.min(1, m.ganhou / Math.max(1, m.alvo) * 8); this.correr(n, n._v || 1, true); n._t.estouro(x, y, 10 + f * 44, C, 300 + f * 420); n._t.anel(x, y, 70 + f * 160, o.cor, 5 + f * 12, .45); n._t.rodar(); n.querySelector('.miolo').animate([{ transform: `scale(${1.012 + f * .04})`, filter: `brightness(${1.2 + f * .5})` }, { transform: 'none', filter: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,1.5,.4,1)' }); if (c.toca && o.som && f > .02) { Som.saida.volume = c.toca / 200; Som.passo(Math.round(m.q * 14)); } if (m.marco) { n._t.papeis(x, y, 34, C, 850); if (c.toca && o.som) Som.impacto(2); } };
    const mais = h('b.mais', null, '+' + num(m.ganhou)), [x, y] = ponta(n, o, m.q); mais.style.left = x - M + 'px'; mais.style.top = y - M + 'px'; if (m.ganhou >= m.alvo / 400 || m.ganhou > 9) { n.append(mais); mais.animate([{ opacity: 0, transform: 'translate(-50%,0) scale(.5)' }, { opacity: 1, transform: 'translate(-50%,-95px) scale(1.15)', offset: .3 }, { opacity: 0, transform: 'translate(-50%,-150px) scale(1)' }], { duration: 1300, delay: o.voa && n._voa ? 420 : 0, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }).onfinish = () => mais.remove(); }
    if (o.voa && n._voa) { const i = imagem(n._voa, 'voando'), [w] = T[o.formato] || [760]; n._voa = 0; n.append(i); const X = x - M, Y = y - M; i.animate([{ transform: `translate(${w * .5}px,-190px) scale(.3) rotate(-60deg)`, opacity: 0 }, { transform: `translate(${(w * .5 + X) / 2}px,-150px) scale(1.25) rotate(0deg)`, opacity: 1, offset: .5, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: `translate(${X - 55}px,${Y - 55}px) scale(.35) rotate(120deg)`, opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = () => { i.remove(); bate(); }; } else bate();
  },
  festejar(n, c, g, m) {
    const { o } = c, [w, a] = T[o.formato] || [760, 150], C = [o.cor, o.cor2, '#ffffff'], X = M + w / 2, Y = M + a / 2, t = n._t; clearTimeout(n._festa); this.mostrar(n, c, g, { ...m, v: m.alvoVelho, alvo: m.alvoVelho, q: 1 }); txt(n, '.festa b', g.festa || o.festa); n.classList.add('em-festa');
    const bum = (k, x) => { if (t.fim) return; t.papeis(x, Y, 60, C, 1100); t.moedas(x, Y, 14, 900); t.anel(x, Y, 420, C[k % 2], 20, .8); t.clarao = .6; t.corClarao = o.cor; t.cx = x; t.cy = Y; t.rodar(); }; bum(0, X); setTimeout(() => bum(1, M + w * .15), 420); setTimeout(() => bum(0, M + w * .85), 760); if (c.toca && o.som) { Som.saida.volume = c.toca / 130; Som.impacto(4); setTimeout(() => Som.impacto(3), 420); }
    n._festa = setTimeout(() => { n._festa = 0; n.classList.remove('em-festa'); this.mostrar(n, c, g, n._m); }, 4200);
  },
  evento(n, c, e) { if (e.tipo === 'presente' && e.imagem) { n._voa = e.imagem; clearTimeout(n._vv); n._vv = setTimeout(() => { n._voa = 0; }, 400); } },
  segundo(n, c) { if (n._l < 2 || n._festa || ++n._s < c.o.cada) return; n._s = 0; n._i++; const m = n.querySelector('.miolo'); m.animate([{ transform: 'none', opacity: 1 }, { transform: 'rotateX(90deg)', opacity: .2 }], { duration: 230, easing: 'ease-in' }).onfinish = () => { this.pintar(n, c); m.animate([{ transform: 'rotateX(-90deg)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,1.4,.4,1)' }); }; },
  largar(n) { clearTimeout(n._festa); clearTimeout(n._gt); clearTimeout(n._vv); clearTimeout(n._vt); n._t.largar(); },
};
