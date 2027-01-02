import { aVista, h, trocarFoto, txt } from '../peca.js';
import { estilos } from '../familias.js';
import { brilhos, meio, pulo, soar, M } from '../jogada.js';
import { coresDoSelo, selos } from '../selo.js';
import { comSelos } from '../coracao-clube.js';
/* Mural de quem subiu hoje, no clube de fãs ou como doador: fica na tela, do maior nível para o menor.
   As classes presentes e linha emprestam as placas que os temas já têm: tema novo veste este aqui sem regra própria. */
const LADO = 252, ALTO = 60, VAO = 8, CAB = 34, T = { faixa: q => [q * (LADO + VAO) - VAO + 12, CAB + ALTO + 10], coluna: q => [LADO + 12, CAB + q * (ALTO + VAO) + 4] };
const medida = o => (T[o.formato] || T.faixa)(o.quantos), TIT = { clube: 'Subiram no clube', doador: 'Subiram como doador', dois: 'Subiram hoje' }, chave = p => p.tipo + p.nome;
export default {
  enxuto: true, novo: { caixa_t: false },
  nome: 'Mural de quem subiu', grupo: 'Rankings', tamanho: ({ o }) => medida(o), usa: ['mural', 'toca'], resumo: 'Quem subiu hoje no clube de fãs ou como doador continua na tela, do maior nível para o menor.',
  estilos: estilos(), testes: ['Alguém sobe', 'Alguém entra no clube'],
  opcoes: [{ id: 'que', nome: 'Quem aparece', tipo: 'escolha', itens: [['clube', 'Quem subiu no clube de fãs'], ['doador', 'Quem subiu como doador'], ['dois', 'Os dois juntos']], padrao: 'clube' }, { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['faixa', 'Deitado'], ['coluna', 'Em pé, para o canto']], padrao: 'faixa', refaz: true }, { id: 'quantos', nome: 'Pessoas por vez', tipo: 'faixa', min: 1, max: 8, padrao: 3, refaz: true }, { id: 'troca', nome: 'Passar para as próximas a cada', tipo: 'faixa', min: 3, max: 30, padrao: 7, unidade: ' s' }, { id: 'ordem', nome: 'Ordem', tipo: 'escolha', itens: [['nivel', 'Maior nível primeiro'], ['hora', 'Quem subiu agora primeiro']], padrao: 'nivel' }, { id: 'titulo', nome: 'Título (vazio = o nome do mural)', tipo: 'texto', padrao: '' }, { id: 'com_titulo', nome: 'Mostrar o título', tipo: 'liga', padrao: true }, { id: 'detalhe', nome: 'Mostrar de qual nível a pessoa veio', tipo: 'liga', padrao: false }, { id: 'entrou', nome: 'Mostrar também quem entrou no clube', tipo: 'liga', padrao: true, se: o => o.que !== 'doador' }, { id: 'minimo', nome: 'Só a partir do nível (0 = todos)', tipo: 'numero', min: 0, padrao: 0 }, { id: 'som', nome: 'Som quando alguém sobe', tipo: 'liga', padrao: true }],
  criar({ o }) { const n = h('div.mural.presentes.f-' + o.formato, null, h('b.tit.corta'), h('div.lugar')); n._i = n._s = 0; return n; },
  lista({ o, estado }, n) {
    const m = estado.mural || {}, l = (o.que === 'dois' ? ['clube', 'doador'] : [o.que]).flatMap(t => comSelos(m[t] || []).map(p => ({ ...p, tipo: t }))), T = n._teste, tem = T ? [...l.filter(p => chave(p) !== chave(T)), T] : l;
    return tem.filter(p => p === T || (p.entrou ? o.entrou || p.nivel > 1 : true) && p.nivel >= o.minimo).sort((a, b) => o.ordem === 'hora' ? b.hora - a.hora : b.nivel - a.nivel || b.hora - a.hora);
  },
  pintar(n, c) {
    const { o } = c, l = this.lista(c, n), q = o.quantos, pg = Math.max(1, Math.ceil(l.length / q)), antes = n._niveis; if (!aVista(n, l.length)) { n._niveis = new Map(); n._k = ''; return; } brilhos(n, ...medida(o));
    /* quem acabou de subir chama a página dele */
    n._niveis = new Map(l.map(p => [chave(p), p.nivel])); const novo = antes && l.reduce((a, p) => antes.get(chave(p)) !== p.nivel && (!a || p.hora > a.hora) ? p : a, null); if (novo) { n._i = l.indexOf(novo) / q | 0; n._s = 0; }
    n._i = (n._i || 0) % pg; txt(n, '.tit', o.titulo || TIT[o.que]); n.querySelector('.tit').hidden = !o.com_titulo;
    const v = l.slice(n._i * q, n._i * q + q), k = n._i + v.map(chave).join() + o.detalhe, L = n.querySelector('.lugar'), velhas = new Map([...L.children].map(e => [e._c, e])), trocou = n._k !== undefined && n._k !== k; n._k = k;
    const nova = v.map((p, i) => {
      const e = velhas.get(chave(p)) || h('div.linha.caixa', null, h('span.cara'), h('div.dados', null, h('b.nome.corta'), h('span.que.corta')), h('span.nv')), tipo = p.tipo === 'doador' ? 'nivel' : 'clube', s = p.nivel + (p.selo || ''); e._c = chave(p); e.style.setProperty('--anel', coresDoSelo(tipo, p.nivel)[0]); trocarFoto(e, '.cara', p); txt(e, '.nome', p.nome);
      txt(e, '.que', p.entrou && p.nivel <= 1 ? 'entrou hoje' : p.antes ? `veio do ${p.antes}` : ''); e.querySelector('.que').hidden = !o.detalhe;
      if (e._s !== s) { e._s = s; e.querySelector('.nv').replaceChildren(selos({ selos: [{ tipo, nivel: p.nivel, imagem: p.selo, ...(tipo === 'nivel' && { texto: String(p.nivel) }) }] })); }
      if (trocou && !velhas.has(chave(p))) e.animate([{ transform: o.formato === 'coluna' ? 'translateX(-50px)' : 'translateY(36px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: i * 70, fill: 'backwards', easing: 'cubic-bezier(.2,1.1,.35,1)' }); return e;
    }); if (nova.some((e, i) => L.children[i] !== e) || L.children.length !== nova.length) L.replaceChildren(...nova);
    if (novo) this.festa(n, c, nova[v.indexOf(novo)]);
  },
  festa(n, c, e) { clearTimeout(n._tf); n._tf = setTimeout(() => { if (!e?.isConnected || n._t.fim) return; const s = e.querySelector('.nv'), cor = e.style.getPropertyValue('--anel').trim(), [x, y] = meio(n, s), [X, Y] = meio(n, e); pulo(s, 1.7, 520); pulo(e, 1.06, 420); n._t.estouro(x + M, y + M, 26, [cor, '#ffffff'], 460); n._t.anel(x + M, y + M, 80, cor, 8, .5); n._t.anel(X + M, Y + M, 150, cor, 5, .6, .06); n._t.rodar(); soar(c, S => S.impacto(2)); }, 260); },
  segundo(n, c) { if (n.hidden || ++n._s < c.o.troca) return; n._s = 0; if (this.lista(c, n).length > c.o.quantos) { n._i++; this.pintar(n, c); } },
  testar(n, c, i) {
    const tipo = i || c.o.que === 'clube' ? 'clube' : c.o.que === 'doador' ? 'doador' : 'clube', P = c.estado.top?.moedas || [], p = P[Math.random() * P.length | 0] || { nome: 'Luma' }, ja = (c.estado.mural?.[tipo] || []).find(x => x.nome === p.nome), de = i ? 0 : ja?.nivel || Math.max(c.o.minimo, 7 + Math.random() * 20 | 0);
    clearTimeout(n._tt); n._niveis ||= new Map(); n._teste = { tipo, nome: p.nome, foto: p.foto, antes: de, nivel: de + 1, entrou: !!i, hora: Date.now() }; this.pintar(n, c); n._tt = setTimeout(() => { n._teste = null; n._niveis = undefined; this.pintar(n, c); }, 9000);
  },
  largar(n) { clearTimeout(n._tt); clearTimeout(n._tf); n._t?.largar(); },
};
