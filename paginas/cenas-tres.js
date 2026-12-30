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
import { carro } from './carro.js';
import { carro3d } from './cena-carro.js';
import { kraken } from './kraken.js';
import { kraken3d } from './cena-kraken.js';
import { baleia } from './baleia.js';
import { baleia3d } from './cena-baleia.js';
import { carpa } from './carpa.js';
import { carpas3d } from './cena-carpas.js';
import { arvore } from './arvore.js';
import { arvore3d } from './cena-arvore.js';
import { fera } from './fera.js';
import { fera3d } from './cena-fera.js';
import { forja } from './forja.js';
import { forja3d } from './cena-forja.js';
import { palacio } from './palacio.js';
import { palacio3d } from './cena-palacio.js';
import { foguete } from './foguete.js';
import { foguete3d } from './cena-foguete.js';
const cena = (k, D, quadro, sem, o) => ({ forte: true, umGolpe: true, ...o, prepara: D.carregar, quadro(T, s, t, dt) { if (s.em3d ??= !!D.pronto()) { if (!D.pronto() || quadro(T, s, t, dt, k) !== false) return; s.em3d = false; /* a imagem do presente não deixou ler */ } return sem(k).quadro(T, s, t, dt); }, /* o estouro próprio só vale com a cena em 3D */ get suave() { return !!(o.suave && D.pronto()); }, get trilha() { return !!(o.trilha && D.pronto()); } });
export const tres = (k, outras, antigas, desenho = {}) => ({
  leao: cena(k, leao, leao3d, () => desenho.fera, { nome: 'Rei da savana', frase: 'O sol nasce, o leão ruge na sua cara e a coroa desce', suave: true, trilha: true, tensao: 2.5, centro: 590 }),
  estilhaco: cena(k, pecas, pecas3d, () => antigas.estilhaco, { nome: 'Quebra-cabeça', frase: 'As peças giram no ar, encaixam uma a uma e o presente sai do quadro', tensao: 2.9, centro: 405 }),
  diamante: cena(k, diamante, diamante3d, () => outras().coroa, { nome: 'Lapidação', frase: 'A pedra bruta é cortada com luz, vira diamante e desce num anel', tensao: 3.1, centro: 400 }),
  galeao: cena(k, galeao, galeao3d, () => desenho.baleia, { nome: 'Galeão nas nuvens', frase: 'Sobe das nuvens, abre as velas com o presente estampado e dispara os canhões', tensao: 2.9, centro: 380 }),
  fenix: cena(k, fenix, fenix3d, () => antigas.fenix, { nome: 'Fênix', frase: 'Sobe da coluna de fogo abraçando o presente, abre as asas e dá a volta deixando um rastro de chamas', suave: true, tensao: 2.6, centro: 415 }),
  ovo: cena(k, ovo, ovo3d, () => outras().bau, { nome: 'Ovo imperial', frase: 'Uma joia de ouro e esmalte na cor do presente abre em pétalas, como caixinha de música', suave: true, trilha: true, tensao: 3.0, centro: 330 }),
  forja: cena(k, forja, forja3d, () => outras().coroa, { nome: 'Forja de ouro', frase: 'O ouro derretido enche o molde, o molde abre e a taça sai em brasa com o presente', suave: true, trilha: true, tensao: 3.2, centro: 330 }),
  palacio: cena(k, palacio, palacio3d, () => outras().bau, { nome: 'Palácio nas nuvens', frase: 'As torres sobem das nuvens, as luzes acendem, o portão abre e o presente sobe até a sacada', suave: true, trilha: true, tensao: 3.0, centro: 330 }),
  foguete: cena(k, foguete, foguete3d, () => outras().bau, { nome: 'Lançamento', frase: 'Contagem, motores e nuvens: o foguete chega ao espaço, estoura a ponta e a nave abre os painéis com o presente', suave: true, trilha: true, tensao: 4.2, centro: 330 }),
  kraken: cena(k, kraken, kraken3d, () => desenho.kraken, { nome: 'Kraken', frase: 'O mar incha, os tentáculos furam a água e o monstro ergue o presente', suave: true, trilha: true, tensao: 2.9, centro: 330 }),
  baleia: cena(k, baleia, baleia3d, () => desenho.baleia, { nome: 'Baleia estelar', frase: 'Passa ao longe entre as nuvens, salta na sua frente e ergue o presente no esguicho', suave: true, trilha: true, tensao: 3.0, centro: 330 }),
  carpas: cena(k, carpa, carpas3d, () => desenho.carpas, { nome: 'Lago das carpas', frase: 'Duas carpas giram, saltam cruzando o ar e a flor de lótus abre com o presente', suave: true, trilha: true, tensao: 3.1, centro: 330 }),
  arvore: cena(k, arvore, arvore3d, () => desenho.arvore, { nome: 'Árvore de luz', frase: 'Uma semente cai numa ilha no céu, a árvore cresce em anel e floresce com o presente no meio', suave: true, trilha: true, tensao: 3.3, centro: 330 }),
  fera: cena(k, fera, fera3d, () => desenho.fera, { nome: 'Fera', frase: 'Bate, rasga o aço com as garras, arrebenta a chapa, ruge na sua cara e leva o presente amassado na boca', suave: true, trilha: true, tensao: 2.7, centro: 330 }),
  carro: cena(k, carro, carro3d, () => outras().bau, { nome: 'Supercarro', frase: 'Chega derrapando no escuro, para em pose no anel de luz e o presente sobe do teto', suave: true, trilha: true, tensao: 2.9, centro: 330 }),
  minidino: cena(k, mini, dino3d, () => outras().toque, { nome: 'Filhote no ovo', frase: 'O ovo racha, o filhote de dinossauro pula para fora e dança', forte: false, tensao: 1.05, centro: 460 }),
  minilion: cena(k, mini, leaozinho3d, () => outras().bau, { nome: 'Leãozinho e a moeda', frase: 'O filhote de leão caça a moeda, dá o bote e ruge baixinho', forte: false, suave: true, tensao: 2.45, centro: 480 }),
});
