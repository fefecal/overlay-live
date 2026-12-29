/* Animação em sincronia: título, presente (ou foto), nome e número se mexem no mesmo instante, com um brilho branco que vai e volta.
   A pessoa escolhe uma animação para todos e para os que quiser, ou uma para cada. O CSS está em overlays/comum.css. */
const ANIM = [['brilho', 'Brilho que vai e volta'], ['onda', 'Onda'], ['virada', 'Virada']], PARTES = [['t', 'o título'], ['p', 'o presente'], ['n', 'o nome'], ['v', 'o número e a moeda']];
const mesma = o => o.sinc && o.sinc !== 'separado';
/* foto: nos rankings o desenho é a foto da pessoa; onde: em que formatos a escolha aparece */
export const opcoesSinc = ({ foto = false, onde = () => true } = {}) => {
  const nome = (k, t) => foto && k === 'p' ? 'a foto' : t, g = 'Movimento e som';
  return [{ id: 'sinc', nome: 'Animação em sincronia', tipo: 'escolha', itens: [['', 'Desligada'], ...ANIM, ['separado', 'Uma para cada elemento']], padrao: '', refaz: true, g, se: onde },
    { id: 'sinc_r', nome: 'Ritmo', tipo: 'escolha', itens: [['junto', 'Tudo no mesmo instante'], ['cadencia', 'Em cadência, um de cada vez']], padrao: 'junto', refaz: true, g, se: o => onde(o) && !!o.sinc },
    ...PARTES.filter(([k]) => k !== 'p' || foto).map(([k, t]) => ({ id: 'sinc_' + k, nome: 'Animar ' + nome(k, t), tipo: 'liga', padrao: true, refaz: true, g, se: o => onde(o) && mesma(o) })),
    /* o presente tem movimento próprio (flutua e vira na foto); dá para ele seguir o conjunto ou o dele */
    ...foto ? [] : [{ id: 'sinc_pr', nome: 'O presente', tipo: 'escolha', itens: [['junto', 'Segue o conjunto'], ['propria', 'Segue a própria animação'], ['nao', 'Parado']], padrao: 'junto', refaz: true, g, se: o => onde(o) && mesma(o) }],
    ...PARTES.map(([k, t]) => ({ id: 'sinc_a' + k, nome: 'Animação d' + nome(k, t), tipo: 'escolha', itens: [['nao', 'Parado'], ...k === 'p' && !foto ? [['propria', 'A própria']] : [], ...ANIM], padrao: 'brilho', refaz: true, g, se: o => onde(o) && o.sinc === 'separado' }))];
};
/* o que cada parte faz: 'nao', 'propria' (só o presente) ou uma das animações */
export const parteSinc = (o, k) => o.sinc === 'separado' ? o['sinc_a' + k] || 'brilho' : k === 'p' && o.sinc_pr && o.sinc_pr !== 'junto' ? o.sinc_pr : o['sinc_' + k] === false ? 'nao' : o.sinc;
export const classeSinc = o => !o.sinc ? '' : '.sinc' + PARTES.map(([k]) => '.' + k + '-' + parteSinc(o, k)).join('') + (o.sinc_r === 'cadencia' ? '.r-cadencia' : '');
