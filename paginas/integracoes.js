import { h } from './peca.js';
import { Programas } from './fonte.js';
/* Em qualquer página: um programa novo pede para entrar, e a resposta fica guardada. */
export function pedidosDeConexao({ ic, avisar }) {
  const cx = h('div.pede-cx', { role: 'region', 'aria-label': 'Programas pedindo para entrar' }); let visto = '';
  const pintar = () => {
    const l = (Programas.agora.programas || []).filter(x => x.espera), novo = JSON.stringify(l.map(x => x.chave)); if (novo === visto) return; visto = novo; cx.hidden = !l.length;
    const diz = (x, sim) => Promise.resolve(Programas.decidir(x.chave, sim)).catch(e => avisar(e?.message || 'Não deu certo. Tente de novo.')), b = (nome, i, f, forte = '') => h('button.bt' + forte, { type: 'button', onclick: f }, ic(i), h('span', null, nome));
    cx.replaceChildren(...l.slice(0, 3).map(x => h('div.pede', { role: 'status' }, h('b', null, x.nome), h('p', null, 'Este programa quer receber os eventos da sua live. ', x.arquivo && h('small', null, x.arquivo)), h('div', null, b('Bloquear', 'fechar', () => diz(x, false)), b('Aprovar', 'certo', () => diz(x, true), '.forte')))));
  };
  pintar(); Programas.escutar(pintar); return cx;
}
