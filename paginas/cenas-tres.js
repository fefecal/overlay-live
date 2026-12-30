/* As cenas em 3D do palco de alertas. Cada uma carrega só quando vai tocar (prepara). Sem WebGL2, a cena em "sem" toca no lugar. */
import { leao } from './leao.js';
import { leao3d } from './cena-leao.js';
import { diamante } from './diamante.js';
import { diamante3d } from './cena-diamante.js';
import { galeao } from './galeao.js';
import { galeao3d } from './cena-galeao.js';
import { pecas } from './pecas.js';
import { pecas3d } from './cena-pecas.js';
import { mini } from './mini.js';
import { dino3d, leaozinho3d } from './cena-mini.js';
import { fenix } from './fenix.js';
import { fenix3d } from './cena-fenix.js';
import { ovo } from './ovo.js';
import { ovo3d } from './cena-ovo.js';
const cena = (k, D, quadro, sem, o) => ({ forte: true, umGolpe: true, ...o, prepara: D.carregar, quadro(T, s, t, dt) { if (s.em3d ??= !!D.pronto()) { if (!D.pronto() || quadro(T, s, t, dt, k) !== false) return; s.em3d = false; /* a imagem do presente não deixou ler */ } return sem(k).quadro(T, s, t, dt); }, /* o estouro próprio só vale com a cena em 3D */ get suave() { return !!(o.suave && D.pronto()); }, get trilha() { return !!(o.trilha && D.pronto()); } });
export const tres = (k, outras, antigas) => ({
  leao: cena(k, leao, leao3d, () => outras().fera, { nome: 'Rei da savana', frase: 'O sol nasce, o leão ruge na sua cara e a coroa desce', suave: true, trilha: true, tensao: 2.5, centro: 590 }),
  estilhaco: cena(k, pecas, pecas3d, () => antigas.estilhaco, { nome: 'Quebra-cabeça', frase: 'As peças giram no ar, encaixam uma a uma e o presente sai do quadro', tensao: 2.9, centro: 405 }),
  diamante: cena(k, diamante, diamante3d, () => outras().coroa, { nome: 'Lapidação', frase: 'A pedra bruta é cortada com luz, vira diamante e desce num anel', tensao: 3.1, centro: 400 }),
  galeao: cena(k, galeao, galeao3d, () => outras().baleia, { nome: 'Galeão nas nuvens', frase: 'Sobe das nuvens, abre as velas com o presente estampado e dispara os canhões', tensao: 2.9, centro: 380 }),
  fenix: cena(k, fenix, fenix3d, () => antigas.fenix, { nome: 'Fênix', frase: 'Sobe da coluna de fogo abraçando o presente, abre as asas e dá a volta deixando um rastro de chamas', suave: true, tensao: 2.6, centro: 415 }),
  ovo: cena(k, ovo, ovo3d, () => outras().bau, { nome: 'Ovo imperial', frase: 'Uma joia de ouro e esmalte na cor do presente abre em pétalas, como caixinha de música', suave: true, trilha: true, tensao: 3.0, centro: 330 }),
  minidino: cena(k, mini, dino3d, () => outras().toque, { nome: 'Filhote no ovo', frase: 'O ovo racha, o filhote de dinossauro pula para fora e dança', forte: false, tensao: 1.05, centro: 460 }),
  minilion: cena(k, mini, leaozinho3d, () => outras().bau, { nome: 'Leãozinho e a moeda', frase: 'O filhote de leão caça a moeda, dá o bote e ruge baixinho', forte: false, suave: true, tensao: 2.45, centro: 480 }),
});
