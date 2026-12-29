import { h, txt } from '../peca.js';
import { estilos } from '../familias.js';
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Suas redes', grupo: 'Decoração', tamanho: [560, 110], usa: [], resumo: 'Mostra suas redes uma por vez.',
  estilos: estilos(), opcoes: [{ id: 'a', nome: 'Primeira', tipo: 'texto', padrao: 'YouTube: /seucanal' }, { id: 'b', nome: 'Segunda', tipo: 'texto', padrao: 'Instagram: @seunome' }, { id: 'c', nome: 'Terceira', tipo: 'texto', padrao: 'Discord: seu servidor' }, { id: 'troca', nome: 'Trocar a cada', tipo: 'faixa', min: 3, max: 30, padrao: 5, unidade: 's' }],
  criar: () => h('div.redes.caixa', null, h('b.onde'), h('span.qual.corta')),
  mostrar(n, o, i) { const [x, ...y] = String(i).split(':'); txt(n, '.onde', y.length ? x.trim() : ''); txt(n, '.qual', (y.length ? y.join(':') : x).trim()); },
  pintar(n, { o }) { const l = [o.a, o.b, o.c].filter(Boolean); n.hidden = !l.length; n._i = 0; n._s = 0; if (l.length) this.mostrar(n, o, l[0]); },
  segundo(n, { o }) { const l = [o.a, o.b, o.c].filter(Boolean); if (l.length < 2 || ++n._s < o.troca) return; n._s = 0; n._i = (n._i + 1) % l.length; this.mostrar(n, o, l[n._i]); n.animate([{ clipPath: 'inset(-12px 100% -12px 0)' }, { clipPath: 'inset(-12px -12px -12px 0)' }], { duration: 520, easing: 'cubic-bezier(.16,1,.3,1)' }); },
};
