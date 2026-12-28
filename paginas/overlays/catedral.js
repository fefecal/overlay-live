/* Catedral: cidade gótica em pedra, sob a lua. Os vitrais sobem com a primeira meta, os lampiões da ponte com a segunda, e o aviso é uma janela de pedra que acende. */
import { criarConjunto, h, lugar, animar, arte } from '../conjunto.js';
/* o que cada camada de luz acrescenta à pedra: [x, y, largura, altura] na tela inteira */
const LUZ = {"vit0": [348, 966, 71, 69], "vit1": [337, 879, 124, 129], "vit2": [42, 923, 276, 123], "vit3": [128, 896, 171, 87], "vit4": [175, 812, 134, 129], "vit5": [301, 725, 132, 209], "vit6": [294, 778, 74, 109], "vit7": [276, 795, 78, 95], "vit8": [210, 726, 119, 136], "vit9": [229, 715, 163, 117], "pet0": [317, 876, 32, 33], "pet1": [328, 882, 35, 36], "pet2": [334, 898, 31, 31], "pet3": [327, 907, 29, 31], "pet4": [312, 907, 32, 31], "pet5": [305, 895, 31, 33], "pet6": [306, 884, 32, 33], "lam0": [516, 955, 55, 55], "lam1": [600, 956, 51, 54], "lam2": [676, 951, 61, 61], "lam3": [763, 956, 52, 53], "lam4": [844, 954, 52, 55], "lam5": [926, 958, 48, 49], "lam6": [1009, 959, 47, 47], "lam7": [1085, 953, 58, 59], "lam8": [1167, 955, 56, 55], "lam9": [1259, 964, 35, 37], "nome": [1438, 900, 325, 122]};
const luzes = (F, k, n, dx, dy, cls = '') => Array.from({ length: n }, (_, i) => { const [x, y, w, a] = LUZ[k + i]; return F(k + i, x - dx, y - dy, w, a, 'luz ' + cls); });
const inteira = c => !c.o.peca && c.o.cantos;
/* peça sozinha, ou sem o cenário: leva junto o seu pedaço da cidade */
const chao = (c, x, y, w, a, lados) => !inteira(c) && h('div.chao.' + lados, { style: `left:0;top:0;width:${w}px;height:${a}px;background-image:url("${arte(`catedral-${c.estilo}-cena`)}");background-position:${-x}px ${380 - y}px` });
const corvos = (n, cls = '') => h('div.corvos' + cls, null, Array.from({ length: n }, (_, i) => h('span.v' + i, null, h('i'))));
const [NX, NY, NW, NA] = LUZ.nome;
export default criarConjunto({
  tema: 'catedral', nome: 'Catedral', resumo: 'Uma cidade gótica de pedra sob a lua: os vitrais e os lampiões da ponte acendem com as metas, e cada aviso é uma janela que se ilumina.', atras: ['cena'], cenario: 'Cenário inteiro da cidade',
  estilos: { luar: { nome: 'Luar', opcoes: { cor: '#e8a24e', fundo: '#2c3d47' } }, eclipse: { nome: 'Eclipse', opcoes: { cor: '#f0a050', fundo: '#5a3230' } } },
  pecas: {
    cena: { nome: 'A cidade', tam: [1920, 700], pos: [0, 380], fazer: (c, F) => [corvos(5), F('cena', 0, 0, 1920, 700), F('nevoa0', 420, 470, 960, 190), F('nevoa1', 1000, 490, 960, 190), !c.o.ver_meta && luzes(F, 'vit', 10, 0, 380, 'sim'), !c.o.ver_lua && luzes(F, 'lam', 10, 0, 380, 'sim'), !c.o.ver_semana && luzes(F, 'pet', 7, 0, 380, 'sim')] },
    meta: {
      nome: 'Vitrais da catedral: primeira meta', tam: [440, 640], pos: [40, 440], eixo: '0 100%', conta: (m, f) => `${f(m.v)} de ${f(m.alvo)}`,
      fazer: (c, F) => [chao(c, 40, 440, 440, 640, 'dois'), luzes(F, 'vit', 10, 40, 440), h('div.dados', null, h('span.rot'), h('b.num'))],
      meta(n, m) { const q = m.bateu ? 1 : m.trecho; n.querySelectorAll('.luz').forEach((e, i) => e.classList.toggle('sim', q >= (i + 1) / 10 - .001)); },
      ganhou(n) { n.querySelectorAll('.luz.sim').forEach((e, i) => animar(e, [{ opacity: 1 }, { opacity: .3 }, { opacity: 1 }], 800, { delay: i * 70, easing: 'ease-in-out' })); },
    },
    lua: {
      nome: 'Lampiões da ponte: segunda meta', tam: [840, 170], pos: [490, 910], eixo: '0 100%', conta: (m, f) => `${f(m.v)} de ${f(m.alvo)}`,
      fazer: (c, F) => [chao(c, 490, 910, 840, 170, 'dois'), h('div.chamas', null, luzes(F, 'lam', 10, 490, 910)), h('div.dados', null, h('span.rot'), h('b.num'))],
      meta(n, m) { const q = m.bateu ? 1 : m.trecho; n.querySelectorAll('.luz').forEach((e, i) => e.classList.toggle('sim', q >= (i + 1) / 10 - .001)); },
      ganhou(n) { n.querySelectorAll('.luz.sim').forEach((e, i) => animar(e, [{ opacity: 1 }, { opacity: .25 }, { opacity: 1 }], 520, { delay: i * 55, easing: 'ease-in-out' })); },
    },
    nome: { nome: 'Seu nome', tam: [NW, NA + 58], pos: [NX, NY], eixo: '100% 100%', fazer: (c, F) => [F('nome', 0, 0, NW, NA), h('span.arroba' + (inteira(c) ? '' : '.junto'))] },
    semana: {
      nome: 'Destaque da semana', tam: [500, 100], pos: [464, 630], eixo: '0 0', fazer: (c, F) => [inteira(c) && luzes(F, 'pet', 7, 464, 630), h('div.dados', null, h('span.rot'), h('b.gente'), h('span.num'))],
      dia: (n, d) => n.querySelectorAll('.luz').forEach((e, i) => e.classList.toggle('sim', i <= d)),
    },
    gente: {
      nome: 'Quem chegou por último', tam: [500, 84], pos: [464, 746], eixo: '0 0', fazer: () => [h('div.dados', null, h('span.rot'), h('b.gente'))],
      chegou(n, faz) { const t = n.querySelector('.dados'); animar(t, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-14px)' }], 420, { easing: 'ease-in' }).onfinish = () => { faz(); animar(t, [{ opacity: 0, letterSpacing: '.16em' }, { opacity: 1, letterSpacing: '0' }], 1100); }; },
    },
    fala: {
      nome: 'Comentário do chat', tam: [500, 124], pos: [1392, 738], eixo: '0 100%', fazer: () => [h('div.dados', null, h('b.gente'), h('p.texto'))],
      abre(n) { animar(n.querySelector('.dados'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 620); },
    },
    aviso: {
      nome: 'Aviso no vitral', tam: [840, 640], pos: [540, 20],
      fazer: () => [],
      montar: (c, F, a) => h('div', null, F('raios', 70, -60, 700, 700), corvos(7, '.revoada'), lugar('nave', 190, 0, 460, 460, F('janela', 0, 0, 460, 460), F('janela-acesa', 0, 0, 460, 460), a.imagem && h('span.mimo', null, h('img', { src: a.imagem, alt: '' }))), lugar('faixa', 0, 440, 840, 172, F('laje', 0, 0, 840, 172), h('div.dados', null, h('b.gente'), h('span.linha', null, h('span.acao'), h('b.vezes'))))),
    },
  },
});
