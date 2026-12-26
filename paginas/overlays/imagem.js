import { h, imagem } from '../peca.js';
import { endereco } from '../arquivo.js';
export default {
  nome: 'Imagem ou GIF', grupo: 'Decoração', tamanho: ({ o }) => [o.largura, o.altura], usa: [], semComuns: true, resumo: 'Uma imagem ou GIF seu: logo, mascote, aviso ou moldura.',
  estilos: { solta: { nome: 'Solta' }, moldura: { nome: 'Com moldura' } },
  opcoes: [{ id: 'arquivo', nome: 'Imagem', tipo: 'imagem', padrao: '', refaz: true }, { id: 'largura', nome: 'Largura', tipo: 'numero', min: 20, padrao: 400, css: '--largura', unidade: 'px' }, { id: 'altura', nome: 'Altura', tipo: 'numero', min: 20, padrao: 400, css: '--altura', unidade: 'px' }, { id: 'cor', nome: 'Cor da moldura', tipo: 'cor', padrao: '#ffffff', css: '--cor' }, { id: 'cantos', nome: 'Cantos', tipo: 'faixa', min: 0, max: 200, padrao: 12, css: '--cantos', unidade: 'px' }],
  criar: c => { const s = endereco(c, 'imagens', c.o.arquivo); return h('div.imagem', null, s ? imagem(s, 'img') : c.estado.painel && h('span.falta', null, 'Sua imagem aqui')); }, // no OBS, sem imagem escolhida não aparece nada
};
