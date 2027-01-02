import { textoDoPix } from './peca.js';
import { Exemplo, LivePix } from './fonte.js';
const RECADO = 'Boa live! Adoro o canal, não para nunca.', DESENHO = new URL('pix.svg', location.href).pathname;
/* um Pix de mentira, com o valor e a mensagem como a pessoa escolheu */
export const pixDeTeste = (reais = 10, mais = {}) => { const c = LivePix.ler(), recado = mais.recado ?? RECADO; return Exemplo.disparar('pix', { presente: (c.nome || '').trim() || 'Pix', bruto: String(reais).replace('.', ','), valor: LivePix.valor(reais), imagem: DESENHO, foto: undefined, texto: recado, recado: c.mostra_mensagem ? recado : '', visual: c.visual, cor_faixa: c.cor, monta: t => textoDoPix(t, c, { reais, mensagem: recado }), ...mais }); };
