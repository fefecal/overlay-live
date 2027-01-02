import { marcosDe } from '../marcos.js';
import { h, num, txt, foto, imagem, nomePresente, encaixa } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, nivel, paleta, buscar } from '../emocao.js';
import * as Som from '../som-cena.js';
import { frase, cartaDe } from './momento.js';
const M = 170; // o canvas passa da borda da peça para a explosão não ser cortada
const mimoEm = v => { const m = v.querySelector('.mimo'), p = v.querySelector('.placa'); return [M + p.offsetLeft + m.offsetLeft + m.offsetWidth / 2, M + p.offsetTop + m.offsetTop + m.offsetHeight / 2]; };
const FAZ = { seguir: 'agora segue você', compartilhar: 'compartilhou a live', assinar: 'assinou o canal', pix: 'mandou um Pix' };
const escrever = (n, a) => {
  txt(n, '.acao', a.texto ? frase(a.texto, a) : a.tipo === 'presente' ? `mandou ${nomePresente(a.presente)}` : FAZ[a.tipo] || a.texto);
  const v = n.querySelector('.vezes'), t = a.tipo === 'presente' && a.quantidade > 1 ? '×' + num(a.quantidade) : '';
  if (v.textContent !== t) { v.textContent = t; v.getAnimations().forEach(x => x.cancel()); t && v.animate([{ transform: 'scale(1.7)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' }); }
  txt(n, '.moedas', a.valor || (a.moedas ? `${num(a.moedas)} ${a.moedas === 1 ? 'moeda' : 'moedas'}` : ''));
};
const sair = (n, ja) => { const v = n.querySelector('.alerta:not(.sai)'); if (v) { v.classList.add('sai'); setTimeout(() => v.remove(), ja ? 0 : 520); } };
export default {
  semCaixa: true, semTarja: true,
  nome: 'Alerta em tarja', grupo: 'Alertas', tamanho: [900, 460], usa: ['alerta', 'toca'], somProprio: true, resumo: 'Tarja com o nome e o presente, que explode mais forte quanto maior o valor.',
  estilos: estilos(),
  opcoes: [
    { id: 'quais', nome: 'Mostrar', tipo: 'escolha', itens: [['tudo', 'Todos os alertas'], ['presente', 'Só presentes'], ['outros', 'Tudo menos presentes']], padrao: 'tudo' },
    { id: 'moedas', nome: 'Mostrar moedas', tipo: 'liga', padrao: true }, { id: 'fotos', nome: 'Mostrar foto da pessoa', tipo: 'liga', padrao: true }, { id: 'mimo', nome: 'Mostrar o presente', tipo: 'liga', padrao: true },
    { id: 'ritmo', nome: 'Velocidade da entrada', tipo: 'escolha', itens: [['.7s', 'Normal'], ['.45s', 'Rápida'], ['1.1s', 'Lenta']], padrao: '.7s', css: '--ritmo' },
  ],
  criar() { const t = new Tela(900 + 2 * M, 460 + 2 * M), n = h('div.lugar', null, t.el); t.el.className = 'fogo'; n._t = t; return n; }, largar(n) { n._t.largar(); },
  alerta(n, c, a) { if (a?.so_som) a = null; const { o } = c; // mesmo id: o combo cresce no lugar
    const v = n.querySelector('.alerta:not(.sai)'); if (a && !a.saindo && v?.dataset.id === String(a.id)) return this.combo(n, c, v, a);
    if (a && !a.saindo && v && c.toca) Som.calar(.05, a.id); sair(n); if (!a || a.saindo || (o.quais === 'presente' && a.tipo !== 'presente') || (o.quais === 'outros' && a.tipo === 'presente')) return;
    const daMensagem = a.opcoes?.visual === 'mensagem', e = h('div.alerta' + (daMensagem ? '.so-carta' : a.mensagem ? '.com-recado' : '') + (o.moedas || a.valor ? '' : '.sem-moedas') + (o.fotos ? '' : '.sem-foto') + (a.imagem && o.mimo ? '' : '.sem-mimo'), null,
      h('i.enfeite'), h('div.placa.caixa', null, h('span.cara', null, foto(a.nome, a.foto)), h('div.dados', null, h('b.nome.corta', null, h('span', null, a.nome)), h('span.acao.corta'), h('span.moedas')), h('span.mimo', null, a.imagem && o.mimo && imagem(a.imagem, 'img'), h('b.vezes'))), daMensagem && h('div.carta', null, cartaDe(a)), !daMensagem && a.mensagem && h('div.recado', null, a.mensagem));
    e.dataset.id = a.id; e._q = a.quantidade; const nv = a.nivel || (a.tipo === 'presente' ? nivel(a.moedas) : 2), som = c.toca && a.som !== 'nenhum', bate = parseFloat(o.ritmo) * 760; e.style.setProperty('--niv', 1 + (nv - 1) * .09); escrever(e, a); n.append(e); encaixa(e.querySelector('.nome'));
    if (som) { Som.saida.volume = c.toca * (a.volume ?? 70) / 7000; Som.subida(bate / 1000, nv); } buscar(a.imagem).then(im => { e._c = (im && paleta(im)) || [o.cor, o.cor2]; });
    setTimeout(() => {
      if (!e.isConnected || e.matches('.sai')) return; const C = e._c || [o.cor, o.cor2], T = n._t, [x, y] = e.matches('.sem-mimo') ? [M + 450, M + 300] : mimoEm(e); if (som) a.som ? Som.arquivo(a.som, c.fonteDoSom) : Som.impacto(nv);
      if (daMensagem) return; /* a faixa fica limpa, para a mensagem ser lida */ T.cx = x; T.cy = y; T.corClarao = C[0]; T.clarao = [0, .1, .3, .5, .8][nv - 1]; T.estouro(x, y, 10 + nv * 18, [...C, '#ffffff'], 300 + nv * 130); for (let i = 0; i < nv; i++) T.anel(x, y, 130 + nv * 40 + i * 50, C[i % 2], 4 + nv * 3, .55, i * .09); if (nv > 2) T.moedas(x, y, nv * 7, 700 + nv * 60); if (nv > 3) T.papeis(x, y, 50, [...C, '#ffffff'], 1000); T.rodar();
    }, bate);
  },
  combo(n, c, v, a) { // o presente pula, solta faíscas e a nota sobe; nos marcos, tudo mais forte
    const q = v._q || 1; v._q = a.quantidade; escrever(v, a); if (!(a.quantidade > q) || v.matches('.sem-mimo')) return; const [x, y] = mimoEm(v), marco = marcosDe(a.opcoes).some(m => q < m && a.quantidade >= m), C = v._c || [c.o.cor, c.o.cor2];
    n._t.estouro(x, y, marco ? 46 : 12, [...C, '#ffffff'], marco ? 760 : 460); n._t.anel(x, y, marco ? 300 : 150, C[0], marco ? 16 : 8, .5); n._t.rodar(); v.querySelector('.img')?.animate([{ transform: 'scale(1.4) rotate(9deg)' }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    if (c.toca && a.som !== 'nenhum') { Som.saida.volume = c.toca * (a.volume ?? 70) / 7000; v._b = (v._b || 0) + 1; a.opcoes?.sobe !== false && Som.passo(v._b); marco && Som.impacto(3); }
  },
};
