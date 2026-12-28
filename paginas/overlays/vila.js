/* Vila: teatro de papel ao entardecer. As janelas da vila e o varal de lanternas são as metas; os avisos sobem numa lanterna de papel. */
import { criarConjunto, h, lugar, animar, arte } from '../conjunto.js';
/* 12 camadas de luz, uma por trecho da meta: [x, y, largura, altura] na tela inteira */
const JAN = [[1275, 885, 486, 143], [1596, 786, 284, 141], [1335, 779, 522, 239], [1327, 847, 565, 177], [1330, 755, 506, 269], [1390, 754, 474, 230], [1253, 785, 581, 243], [1265, 733, 598, 285], [1445, 839, 358, 160], [1391, 809, 421, 178], [1433, 761, 466, 223], [1407, 762, 456, 237]];
const FIO = i => { const x = 40 + i * 44.9; return [x, 832 - ((x - 242) / 226) ** 2 * 26]; };
const janelas = (F, dx, dy, cls = '') => JAN.map(([x, y, w, a], i) => F('jan' + i, x - dx, y - dy, w, a, 'jan ' + cls));
const lanternas = (F, dy, cls = '') => Array.from({ length: 10 }, (_, i) => { const [x, y] = FIO(i); const e = lugar('lan ' + cls, x - 14, y - 2 - dy, 28, 36, F('halo', -26, -34, 80, 100), F('lanterna', 0, 0, 28, 36), F('lanterna-acesa', 0, 0, 28, 36, 'acesa')); e.style.animationDelay = i * .16 + 's'; return e; });
const sobem = (F, x, y, w) => h('div.sobem', null, Array.from({ length: 6 }, (_, i) => F('ceu', x + i * w / 6, y + i * 37 % 50, 56, 56, 'c' + i)));
/* peça sozinha, ou sem o cenário: leva junto o seu pedaço da vila */
const chao = (c, x, y, w, a, lados) => (c.o.peca || !c.o.cantos) && h('div.chao.' + lados, { style: `left:0;top:${Math.max(0, 560 - y)}px;width:${w}px;height:${a - Math.max(0, 560 - y)}px;background-image:url("${arte(`vila-${c.estilo}-cena`)}");background-position:${-x}px ${-Math.max(0, y - 560)}px` });
const FUMO = [[1452, 836], [1592, 778], [1774, 708], [466, 906]], POSTES = [[1300, 1000], [1444, 966], [1628, 924]];
const relogio = (x, y) => lugar('relogio', x, y, 0, 0, h('i.hora'), h('i.minuto'));
function hora(n) { const t = new Date(), m = t.getMinutes(); const r = n.querySelector('.relogio'); if (!r || n._m === m) return; n._m = m; r.style.setProperty('--m', m * 6 + 'deg'); r.style.setProperty('--h', (t.getHours() % 12) * 30 + m / 2 + 'deg'); }
export default criarConjunto({
  tema: 'vila', nome: 'Vila', resumo: 'Um teatro de papel no pé da tela: as janelas da vila e o varal de lanternas acendem com as metas, e cada aviso sobe numa lanterna de papel.', atras: ['cena'], cenario: 'Cenário inteiro da vila',
  estilos: { entardecer: { nome: 'Entardecer', opcoes: { cor: '#ffb867', fundo: '#b0505a' } }, noite: { nome: 'Noite azul', opcoes: { cor: '#ffcf86', fundo: '#454a78' } } },
  pecas: {
    cena: {
      nome: 'A vila', tam: [1920, 520], pos: [0, 560],
      fazer: (c, F) => [F('cena', 0, 0, 1920, 520), !c.o.ver_lua && janelas(F, 0, 560, 'sim'), !c.o.ver_meta && lanternas(F, 560, 'sim'), F('velas', 456, 356, 128, 128), F('bandeira', 1684, 27, 22, 16), relogio(1686, 143), FUMO.map(([x, y], i) => Array.from({ length: 2 }, (_, k) => F('fumo', x - 14, y - 574, 28, 28, `f${i} g${k}`))), POSTES.map(([x, y], i) => F('halo', x - 50, y - 613, 100, 100, 'poste p' + i)), Array.from({ length: 3 }, (_, i) => F('folha' + i % 3, [1330, 1650, 1476, 1826, 660][i], [390, 270, 330, 268, 460][i], 13, 13, 'cai q' + i))],
      hora,
    },
    lua: {
      nome: 'Janelas da vila: segunda meta', tam: [740, 520], pos: [1180, 560], eixo: '100% 100%', conta: (m, f) => `${f(m.v)} de ${f(m.alvo)}`,
      fazer: (c, F) => [chao(c, 1180, 560, 740, 520, 'esq'), (c.o.peca || !c.o.cantos) && relogio(506, 143), janelas(F, 1180, 560), sobem(F, 120, 250, 560), h('div.dados', null, h('span.rot'), h('b.num'))],
      hora,
      meta(n, m) { const q = m.bateu ? 12 : Math.floor(m.trecho * 12 + .001); n.querySelectorAll('.jan').forEach((e, i) => e.classList.toggle('sim', i < q)); },
      ganhou(n) { n.querySelectorAll('.jan.sim').forEach((e, i) => animar(e, [{ opacity: 1 }, { opacity: .35 }, { opacity: 1 }], 620, { delay: i * 40, easing: 'ease-in-out' })); },
    },
    meta: {
      nome: 'Varal de lanternas: primeira meta', tam: [500, 290], pos: [0, 790], eixo: '0 100%', conta: (m, f) => `${f(m.v)} de ${f(m.alvo)}`,
      fazer: (c, F) => [chao(c, 0, 790, 500, 290, 'dir'), lanternas(F, 790), sobem(F, 40, 60, 420), h('div.dados', null, h('span.rot'), h('b.num'))],
      meta(n, m) { const q = m.bateu ? 1 : m.trecho; n.querySelectorAll('.lan').forEach((e, i) => e.classList.toggle('sim', q >= (i + 1) / 10 - .001)); },
      ganhou(n) { n.querySelectorAll('.lan').forEach((e, i) => animar(e, [{ transform: 'none' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(10deg)' }, { transform: 'none' }], 900, { delay: i * 45, easing: 'ease-in-out' })); },
    },
    nome: { nome: 'Seu nome', tam: [352, 176], pos: [60, 860], eixo: '0 100%', fazer: (c, F) => [F('nome', 0, 0, 352, 150), h('span.arroba' + (c.o.peca ? '.junto' : ''))] },
    gente: {
      nome: 'Quem chegou caminha com o viajante', tam: [460, 290], pos: [736, 790], eixo: '50% 100%',
      fazer: (c, F) => [chao(c, 736, 790, 460, 290, 'dois'), F('cauda', 54, 170, 110, 56), F('bicho', 144, 90, 132, 164), F('viajante', 254, 146, 90, 104), F('halo', 262, 106, 140, 140, 'lume'), F('luz', 319, 162, 24, 28), h('div.dados', null, h('span.rot'), h('b.gente'))],
      chegou(n, faz) { const t = n.querySelector('.dados'); animar(t, [{ opacity: 1 }, { opacity: 0 }], 320).onfinish = () => { faz(); animar(t, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 620); }; animar(n.querySelector('.bicho'), [{ transform: 'none' }, { transform: 'translateY(-9px) rotate(-3deg)' }, { transform: 'none' }], 760, { easing: 'ease-in-out' }); animar(n.querySelector('.lume'), [{ transform: 'none' }, { transform: 'scale(2.1)' }, { transform: 'none' }], 1700, { easing: 'ease-in-out' }); },
    },
    semana: { nome: 'Destaque da semana', tam: [460, 96], pos: [1176, 636], eixo: '100% 0', fazer: () => [h('div.dados', null, h('span.rot'), h('b.gente'), h('span.num'))], dia() {} },
    fala: {
      nome: 'Comentário do chat', tam: [560, 124], pos: [56, 664], eixo: '0 100%', fazer: () => [h('div.dados', null, h('b.gente'), h('p.texto'))],
      abre(n) { animar(n.querySelector('.dados'), [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 460); },
    },
    aviso: {
      nome: 'Aviso na lanterna de papel', tam: [840, 600], pos: [524, 50],
      fazer: () => [],
      montar: (c, F, a) => h('div', null, h('div.longe', null, Array.from({ length: 6 }, (_, i) => F('ceu', [60, 700, 170, 610, 10, 760][i], [300, 340, 380, 280, 200, 180][i], 78 - i * 5, 78 - i * 5, 'c' + i))), h('div.fogo', null, [[-40, 0, 300], [580, -30, 300], [270, -50, 300]].map(([x, y, w], i) => F('fogos', x, y, w, w, 'k' + i))), lugar('voo', 0, 0, 840, 600, lugar('nave', 240, 24, 360, 360, F('grande', 0, 0, 360, 360), a.imagem ? h('span.mimo', null, h('img', { src: a.imagem, alt: '' })) : F('bicho', 112, 86, 128, 159, 'sombra'))), lugar('faixa', 0, 398, 840, 170, F('faixa', 0, 0, 840, 170), h('div.dados', null, h('b.gente'), h('span.linha', null, h('span.acao'), h('b.vezes'))))),
    },
  },
});
