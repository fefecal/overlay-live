import { h } from '../peca.js';
import { endereco } from '../arquivo.js';
export default {
  nome: 'Vídeo', grupo: 'Decoração', tamanho: ({ o }) => [o.largura, o.altura], usa: ['toca'], semComuns: true, resumo: 'Um vídeo seu: abertura, fundo em movimento ou propaganda. WebM pode ter transparência.',
  estilos: { solta: { nome: 'Solto' }, moldura: { nome: 'Com moldura' } },
  opcoes: [{ id: 'arquivo', nome: 'Vídeo', tipo: 'video', padrao: '', refaz: true }, { id: 'encaixe', nome: 'Encaixe', tipo: 'escolha', itens: [['contain', 'Inteiro'], ['cover', 'Preencher']], padrao: 'contain', css: '--enc' }, { id: 'repete', nome: 'Repetir sem parar', tipo: 'liga', padrao: true }, { id: 'som', nome: 'Com som', tipo: 'liga', padrao: false }, { id: 'volume', nome: 'Volume', tipo: 'faixa', min: 0, max: 100, padrao: 60, unidade: '%', com: 'som' }, { id: 'largura', nome: 'Largura', tipo: 'numero', min: 20, padrao: 720, css: '--larg', unidade: 'px' }, { id: 'altura', nome: 'Altura', tipo: 'numero', min: 20, padrao: 405, css: '--alt', unidade: 'px' }, { id: 'cor', nome: 'Cor da moldura', tipo: 'cor', padrao: '#ffffff', css: '--cor' }, { id: 'cantos', nome: 'Cantos', tipo: 'faixa', min: 0, max: 200, padrao: 12, css: '--cantos', unidade: 'px' }],
  criar(c) { const src = endereco(c, 'videos', c.o.arquivo); return h('div.video', null, src ? h('video', { src, playsInline: true, autoplay: true, muted: true }) : c.estado.painel && h('span.falta', null, 'Seu vídeo aqui')); },
  pintar(n, c) { const v = n.querySelector('video'); if (!v) return; v.loop = c.o.repete; v.muted = !(c.o.som && c.toca); v.volume = c.o.volume / 100; if (v.paused && !v.ended) v.play().catch(() => {}); },
  largar(n) { const v = n.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } },
};
