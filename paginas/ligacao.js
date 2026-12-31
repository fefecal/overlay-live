/* As partes do painel que só existem com o motor: o envio de arquivos e o que ainda mora no painel 1.0. */
import { h } from './peca.js';
import { arquivos, enviar, NoObs } from './fonte.js';

/* Área de soltar arquivos, com botão. Aceita vários de uma vez. */
export function soltar(pasta, { texto, avisar, pronto }) {
  const escolher = h('input', { type: 'file', multiple: true, hidden: true, accept: '.png,.jpg,.jpeg,.gif,.webp', onchange: () => { mandar([...escolher.files]); escolher.value = ''; } });
  async function mandar(l) { if (!l.length) return; area.classList.add('indo'); const foi = [], erros = []; for (const f of l) try { foi.push(await enviar(pasta, f)); } catch (e) { erros.push(e.message); } area.classList.remove('indo'); if (foi.length) pronto(foi); avisar(erros[0] || (foi.length > 1 ? `${foi.length} arquivos guardados.` : 'Arquivo guardado.')); }
  const area = h('div.soltar', { ondragover: e => { e.preventDefault(); area.classList.add('em-cima'); }, ondragleave: () => area.classList.remove('em-cima'), ondrop: e => { e.preventDefault(); area.classList.remove('em-cima'); mandar([...e.dataTransfer.files]); } }, h('span', null, texto), h('button.bt.forte', { type: 'button', onclick: () => escolher.click() }, 'Escolher arquivos'), escolher); return area;
}
for (const t of ['dragover', 'drop']) addEventListener(t, e => e.preventDefault()); // soltar fora da área não troca a página pelo arquivo

/* Qual versão está aberta, ao lado do nome do app. */
export function versao() {
  const e = h('small.versao');
  fetch('/api/versao').then(r => r.text()).then(t => { e.textContent = t; }, () => {});
  return e;
}

/* Ao lado dos botões de teste: se eles também aparecem no OBS, e se a fonte está aberta lá. */
export function testesNoObs(quais, novo) {
  const liga = h('input', { type: 'checkbox', checked: NoObs.ligado, 'aria-label': 'Mostrar os testes também no OBS', onchange: () => { NoObs.ligado = liga.checked; dizer(); } }), diz = h('small', { role: 'status' });
  const dizer = () => { const t = !liga.checked ? 'Os testes aparecem só aqui.' : novo ? 'Adicione à sua tela para testar no OBS.' : quais().some(NoObs.noAr) ? 'Aberto no OBS agora. Não conta nos números da live. ' + (NoObs.somLa(quais()) ? 'Com a live no ar, o som do teste sai pelo OBS, junto da imagem.' : 'O som do teste sai só por aqui.') : 'Nenhuma fonte aberta no OBS mostra este overlay agora.'; if (diz.textContent !== t) diz.textContent = t; };
  const e = h('div.no-obs', null, h('label.liga', null, liga, h('i.chave')), h('span', null, 'Testar também no OBS'), diz); let visto; dizer();
  const larga = NoObs.escutar(() => { if (e.isConnected) visto = true; else if (visto) return larga(); dizer(); }); return e;
}
