import { h, curto, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { metal, porMetal, porLiso, metalDe, ajeitar, moedinha } from '../joias.js';
import { chama, CORES_CHAMA } from '../chama.js';
import { atras, temAtras, temLuz, CORES_FOGO } from '../atras.js';
/* Destaque do primeiro lugar: foto grande com coroa e fogo, nome e quanto mandou. Ocupa pouco da live. */
import { coroa as desenhoCoroa } from '../coroa.js';
const coroa = () => h('div.coroa-m', null, h('i.cr-sobe', null, h('i.cr-gira', null, desenhoCoroa('cr-ouro'), h('i.cr-passa'), h('i.cr-pisca-m'))));
/* quem assume o primeiro lugar: a foto entra, a coroa cai com peso, amassa, quica duas vezes e assenta. Os tempos de queda seguem a gravidade: cada quique sobe menos e dura menos */
const POUSO = 800, CAI = 'cubic-bezier(.45,0,.95,.55)', SOBE = 'cubic-bezier(.1,.5,.5,1)';
const coroar = (coroa, foto) => {
  const e = (offset, y, sx, sy, r, easing) => ({ offset, transform: `translateY(${y}px) rotate(${r}deg) scale(${sx},${sy})`, easing });
  coroa.animate([{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: 1 }], { duration: 240, delay: POUSO - 300, fill: 'backwards' });
  coroa.animate([e(0, -44, 1.04, 1.04, -12, CAI), e(.24, 0, 1, 1.04, 2, 'ease-out'), e(.3, 3, 1.17, .76, 2, 'cubic-bezier(.3,0,.4,1)'), e(.37, 0, .97, 1.07, 0, SOBE), e(.52, -23, .97, 1.05, -5, CAI), e(.67, 0, 1, 1.02, 1, 'ease-out'), e(.71, 2, 1.08, .89, 1, 'cubic-bezier(.3,0,.4,1)'), e(.76, 0, .99, 1.02, 0, SOBE), e(.84, -6, 1, 1.01, 1.5, CAI), e(.92, 0, 1.03, .96, 0, 'ease-out'), e(1, 0, 1, 1, 0)], { duration: 1250, delay: POUSO - 300, fill: 'backwards' });
  /* a foto sente o peso */
  foto.animate([{ transform: 'none' }, { transform: 'translateY(7px) scale(1.03,.96)', offset: .22 }, { transform: 'translateY(-2px) scale(.995,1.01)', offset: .55 }, { transform: 'none' }], { duration: 420, delay: POUSO, easing: 'ease-out' });
};
const PERIODOS = [['live', 'Esta live'], ['dia', 'Hoje'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['sempre', 'De sempre']];
const o400 = n => n.classList.contains('com-chapa') ? 340 : 400;
export default {
  nome: 'Destaque do primeiro lugar', grupo: 'Rankings', tamanho: [420, 500], usa: ['top', 'tops', 'toca'], resumo: 'Só quem está em primeiro, com coroa e fogo. Por moedas ou por curtidas.', estilos: estilos(),
  testes: ['Trocar o primeiro'],
  opcoes: [
    { id: 'de', nome: 'Primeiro lugar em', tipo: 'escolha', itens: [['moedas', 'Moedas'], ['curtidas', 'Curtidas']], padrao: 'moedas' }, { id: 'periodo', nome: 'Período', tipo: 'escolha', itens: PERIODOS, padrao: 'live' },
    { id: 'titulo', nome: 'Título (vazio esconde)', tipo: 'texto', padrao: '' }, { id: 'ver_nome', nome: 'Nome', tipo: 'liga', padrao: true }, { id: 'valores', nome: 'Valor', tipo: 'liga', padrao: true },
    { id: 'coroa', nome: 'Coroa', tipo: 'liga', padrao: true }, { id: 'placa', nome: 'Nome na chapa do tema', tipo: 'liga', padrao: false }, 
    { id: 'atras', nome: 'Animação atrás da foto', tipo: 'escolha', itens: [['tema', 'Do tema'], ['fogo', 'Fogo simples, o de antes'], ['nao', 'Nenhuma']], padrao: 'tema' }, { id: 'atras_f', nome: 'Força da animação', tipo: 'faixa', min: 40, max: 140, padrao: 100, unidade: '%', se: o => o.atras === 'tema' },
    /* o liga e desliga do fogo de antes: não aparece mais, mas ainda vale para quem o deixou desligado */ { id: 'brasa', nome: 'Fogo', tipo: 'liga', padrao: true, se: () => false },
    { id: 'fogo', nome: 'Cor do fogo', tipo: 'escolha', itens: [['ouro', 'Laranja'], ['azul', 'Azul'], ['rosa', 'Rosa']], padrao: 'ouro', se: o => o.atras !== 'nao' },
  ],
  /* o tema veste só as letras e as cores, sem caixa: ocupa o mínimo da live */
  vestir: { placa: false },
  acertar(o, guardado) { o.de_fabrica = !('letra' in guardado); if (o.de_fabrica) o.letra = 'Lilita One'; /* quem tinha desligado o fogo continua sem nada atrás */ if (!('atras' in guardado) && guardado.brasa === false) o.atras = 'nao'; },
  criar() { return h('div.mvp', null, h('div.tit'), h('div.alto', null, h('span.cara'), h('i.luz-f'), coroa()), h('div.chapa', null, h('div.nome'), h('div.val', null, h('span.txt'), h('span.un')))); },
  dados: (n, { o, estado }) => (n._teste || (o.periodo === 'live' ? estado.top?.[o.de] : estado.tops?.[o.periodo]?.[o.de]) || [])[0],
  pintar(n, c) {
    const { o } = c, p = this.dados(n, c); n.hidden = !p; if (!p) return; const chave = p.usuario || p.nome, trocou = n._quem && n._quem !== chave; n._quem = chave;
    /* a medida das letras de pixel não vale para a letra de fábrica daqui */ n.classList.toggle('lilita', !!o.de_fabrica); this.fundo(n, c, trocou); n.querySelector('.coroa-m').style.display = o.coroa ? '' : 'none'; trocarFoto(n, '.cara', p);
    n.querySelector('.chapa').classList.toggle('caixa', o.placa); n.classList.toggle('com-chapa', o.placa);
    const escrever = (q, texto, cor) => { const l = n.querySelector(q); l.hidden = !texto; if (texto) o.placa && q !== '.tit' ? porLiso(l, texto) : porMetal(l, texto, metalDe(l, cor)); };
    escrever('.tit', o.titulo, o.cor || '#ffd64f'); escrever('.nome', o.ver_nome ? p.nome : '', '#ffffff'); n.querySelector('.val').hidden = !o.valores; escrever('.val .txt', o.valores ? curto(p.valor) : '', o.cor || '#ffd64f');
    const u = n.querySelector('.un'); if (u._d !== o.de) { u._d = o.de; u.replaceChildren(o.de === 'moedas' ? moedinha() : '♥'); }
    const cabe = () => { ajeitar(n.querySelector('.tit'), 390); ajeitar(n.querySelector('.nome'), o400(n)); }; cabe(); requestAnimationFrame(cabe);
    if (trocou) n.querySelector('.alto').animate([{ transform: 'scale(.3) rotate(-14deg)', opacity: 0 }, { transform: 'scale(1.14) rotate(4deg)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,.9,.3,1)' }), o.coroa && coroar(n.querySelector('.coroa-m'), n.querySelector('.cara'));
  },
  /* uma animação por vez atrás da foto: a do tema ou o fogo de antes; a que não está em uso sai da página */
  fundo(n, { o, estilo }, trocou) {
    const alto = n.querySelector('.alto'), tema = temAtras(estilo) ? estilo : 'limpo', qual = o.atras === 'tema' ? 'atras' : o.atras === 'fogo' ? 'chama-1' : ''; let t = alto.querySelector('.atras,.chama-1');
    if (t && !t.classList.contains(qual)) { t._tela.parar(true); t.remove(); t = null; } if (qual && !t) { t = qual === 'atras' ? atras() : chama(400); alto.prepend(t); } n.classList.toggle('luz', qual === 'atras' && temLuz(tema)); if (!t) return;
    if (qual === 'atras') { t.vestir(tema, { cor: o.cor, cor2: o.cor2, ...(tema === 'metalico' && { fogo: CORES_FOGO[o.fogo] || CORES_FOGO.ouro }) }, (o.atras_f || 100) / 100); if (trocou) t.assustar(o.coroa ? POUSO / 1000 : 0); n.style.setProperty('--luz', tema === 'metalico' ? (CORES_FOGO[o.fogo] || CORES_FOGO.ouro)[2] : o.cor); } else t.cores(CORES_CHAMA[o.fogo]);
  },
  segundo(n) { if (!n.hidden) { ajeitar(n.querySelector('.tit'), 390); ajeitar(n.querySelector('.nome'), o400(n)); } },
  testar(n, c) { const atual = this.dados(n, c), l = (c.estado.top?.moedas || []).filter(x => x.nome !== atual?.nome); if (!l.length) return; const p = l[Math.random() * l.length | 0]; n._teste = [{ ...p, valor: (atual?.valor || p.valor || 0) + 25 }]; this.pintar(n, c); clearTimeout(n._tt); n._tt = setTimeout(() => { n._teste = null; this.pintar(n, c); }, 9000); },
  largar(n) { clearTimeout(n._tt); },
};
