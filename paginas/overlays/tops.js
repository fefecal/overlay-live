/* Rankings combinados: o mesmo ranking, passando sozinho pelos que a pessoa ligar. */
import { ranking } from './ranking.js';
import { h, carregar, montar, opcoesDe, CORTES } from '../peca.js';
const fora = ['titulo', 'de', 'periodo'], liga = (id, nome, padrao = true) => ({ id, nome, tipo: 'liga', padrao });
const LISTAS = ['c_moedas', 'c_curtidas', 'c_comentarios', 'c_dia', 'c_semana', 'c_mes', 'c_sempre'], quantas = o => LISTAS.filter(k => o[k]).length;
/* o primeiro lugar em destaque é o overlay dele, inteiro, na vez dele e com o tema deste aqui */
const DELE = [...CORTES, 'titulo', 'de', 'periodo', 'porte', 'coroa', 'valores', 'fotos'], doRei = (mod, o) => ({ ...Object.fromEntries(opcoesDe(mod).filter(x => x.id in o && !DELE.includes(x.id)).map(x => [x.id, o[x.id]])), porte: 'cheio', titulo: o.mvp_tit, periodo: o.mvp_per });
export default {
  ...ranking, folha: 'ranking', nome: 'Rankings combinados', resumo: 'Top presentes, curtidas, semana, mês, o primeiro lugar e os outros se revezando em uma fonte só.',
  opcoes: [liga('c_moedas', 'Top presentes'), liga('c_curtidas', 'Top curtidas'), liga('c_comentarios', 'Top comentários', false), liga('c_dia', 'Top de hoje', false), liga('c_semana', 'Top da semana'), liga('c_mes', 'Top do mês'), liga('c_sempre', 'Top de sempre'), { ...liga('c_mvp', 'O primeiro lugar em destaque', false), refaz: true }, { id: 'mvp_per', nome: 'Primeiro lugar em destaque: de quando', tipo: 'escolha', itens: [['live', 'Esta live'], ['dia', 'Hoje'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['sempre', 'De sempre']], padrao: 'live', se: o => o.c_mvp, refaz: true }, { id: 'mvp_tit', nome: 'Primeiro lugar em destaque: título', tipo: 'texto', padrao: 'Primeiro lugar', se: o => o.c_mvp, refaz: true }, ...ranking.opcoes.filter(o => !fora.includes(o.id)).map(o => o.id === 'giro' ? { ...o, nome: 'Trocar a cada', padrao: 10 } : o.id === 'formato' ? { ...o, padrao: 'medalhas' } : o)],
  criar(c) {
    const n = ranking.criar.call(this, c), { o } = c; if (!o.c_mvp) return n; const e = h('div.rei', { hidden: true }); n.append(e); n._e = e; n._sr = 0;
    n._vem = carregar('mvp').then(mod => { if (n._t.fim) return; n._rei = montar({ id: 'rei', tipo: 'mvp', estilo: c.estilo, opcoes: doRei(mod, o) }, mod, c.estado); const [w, a] = this.tamanho(c), k = Math.min(1.2, w / 420, a / 500); n._rei.el.style.scale = k; e.append(n._rei.el); if (!quantas(o)) this.vez(n, true); }).catch(() => {}); return n;
  },
  vez(n, dele) { if (n._noRei === dele || !n._rei) return; n._noRei = dele; n._sr = 0; n._e.hidden = !dele; n.classList.toggle('so-rei', dele); if (dele) { n._rei.receber({ t: 'parte', n: 'top' }); n._e.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.05)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.9,.3,1)' }); } },
  pintar(n, c) { ranking.pintar.call(this, n, c); if (n._noRei) { n.classList.add('so-rei'); n._rei.receber({ t: 'parte', n: 'top' }); } },
  segundo(n, c) {
    const { o } = c, V = quantas(o); if (!n._rei || !V || n._teste) return ranking.segundo.call(this, n, c);
    if (n._noRei) { n._cabe?.(); if (++n._sr < o.giro) return; this.vez(n, false); n._sp = 0; n._per = 0; return this.pintar(n, c); }
    /* a vez dele é depois da última lista. Sem ninguém no ranking, ela não existe */
    if ((n._per || 0) % V === V - 1 && ++n._sr >= o.giro) { const t = o.mvp_per === 'live' ? c.estado.top : c.estado.tops?.[o.mvp_per]; n._sr = 0; if (t?.moedas?.length) return this.vez(n, true); }
    ranking.segundo.call(this, n, c);
  },
  testar(n, c, i) { if (n._noRei && quantas(c.o)) this.vez(n, false); return ranking.testar.call(this, n, c, i); },
  largar(n) { n._rei?.tirar(); ranking.largar.call(this, n); },
};
