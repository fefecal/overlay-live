import { h, foto } from '../peca.js';
import { estilos } from '../familias.js';
import { insignia } from '../insignia.js';
import { selos } from '../selo.js';
export default {
  semCaixa: true, forma: { porte: 'medio', caixa_t: true, fotos: false },
  nome: 'Chat', grupo: 'Chat', tamanho: ({ o }) => [700, Math.max(260, o.linhas * o.corpo * 2.5)], usa: ['chat'], resumo: 'Os comentários da live, na tela.',
  estilos: estilos({ vidro: { cantos: 22 }, impacto: { cantos: 14 } }),
  opcoes: [
    { id: 'linhas', nome: 'Mensagens na tela', tipo: 'faixa', min: 1, max: 12, padrao: 5 }, { id: 'corpo', nome: 'Tamanho do texto', tipo: 'faixa', min: 18, max: 60, padrao: 32, css: '--corpo', unidade: 'px' },
    { id: 'fotos', nome: 'Mostrar fotos', tipo: 'liga', padrao: true, refaz: true }, { id: 'selo', nome: 'Selos ao lado do nome', tipo: 'liga', padrao: true, refaz: true }, { id: 'desenho', com: 'selo', nome: 'Desenho dos selos', tipo: 'escolha', itens: [['tiktok', 'Nível e clube, como no TikTok'], ['coracao', 'Só o clube, com o coração 3D']], padrao: 'tiktok', refaz: true }, { id: 'lado', nome: 'Alinhar', tipo: 'escolha', itens: [['flex-start', 'À esquerda'], ['flex-end', 'À direita']], padrao: 'flex-start', css: '--lado' },
    { id: 'esconder', nome: 'Esconder comandos', tipo: 'liga', padrao: true }, { id: 'some', nome: 'Sumir depois de (segundos, 0 = nunca)', tipo: 'numero', min: 0, padrao: 0 },
  ],
  criar: () => h('div.chat'),
  pintar(n, { o, conversa }) {
    const l = conversa.filter(m => !(o.esconder && /^[!/]/.test(m.texto)) && !(o.some && m.hora && Date.now() - m.hora > o.some * 1000)).slice(-o.linhas);
    for (const e of [...n.children]) if (!l.includes(e._m)) e.remove(); const tem = new Set([...n.children].map(e => e._m));
    for (const m of l) if (!tem.has(m)) { const e = h('p.msg.caixa', null, o.fotos && h('span.cara', null, foto(m.nome, m.foto)), h('span.fala', null, o.selo && o.desenho === 'coracao' && m.clube > 0 && insignia(m.clube), h('b', null, o.selo && o.desenho !== 'coracao' && selos(m), m.nome), ' ', h('span', null, String(m.texto).slice(0, 200)))); e._m = m; n.append(e); }
  },
  segundo(n, c) { if (c.o.some && n.children.length) this.pintar(n, c); },
};
