import { h } from './peca.js';
/* As duas janelas que fecham o painel para gastar menos memória. A pessoa escolhe vendo a diferença. */
export function botaoLeve({ ic, botao }, abrir) {
  if (!abrir) return '';
  const MODOS = [['', 'Modo leve', 'aovivo', 'Tudo do Ao vivo, com fotos, letra nítida e animações.'], ['economico', 'Super econômico', 'acoes', 'O essencial da live, com a menor memória possível.']];
  const escolher = () => {
    const d = h('dialog.janela.lv-janela', { 'aria-label': 'Escolher o modo leve' }), vai = modo => () => { d.close(); abrir(modo); };
    d.append(h('button.so.cx-fecha', { type: 'button', 'aria-label': 'Fechar', onclick: () => d.close() }, ic('fechar')), h('h2', null, 'Fechar o painel e gastar menos'), h('p', null, 'O painel fecha e uma janela menor abre no lugar. Os overlays continuam na live. Dá para voltar quando quiser.'),
      h('div.lv-modos', null, MODOS.map(([modo, nome, icone, texto]) => h('button.lv-modo', { type: 'button', onclick: vai(modo) }, ic(icone), h('span', null, h('b', null, nome), h('small', null, texto))))));
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); d.querySelector('.lv-modo').focus();
  };
  return Object.assign(botao('Modo leve', 'tela', escolher), { title: 'Fecha o painel e abre uma janela que gasta muito menos' });
}
