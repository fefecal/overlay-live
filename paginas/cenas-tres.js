/* As cenas em 3D do palco de alertas. Cada uma carrega só quando vai tocar (prepara). Sem WebGL2, a cena em "sem" toca no lugar. */
import { leao } from './leao.js';
import { leao3d } from './cena-leao.js';
import { pecas } from './pecas.js';
import { pecas3d } from './cena-pecas.js';
const cena = (k, D, quadro, sem, o) => ({ forte: true, umGolpe: true, ...o, prepara: D.carregar, quadro(T, s, t, dt) { if (s.em3d ??= !!D.pronto()) { if (!D.pronto() || quadro(T, s, t, dt, k) !== false) return; s.em3d = false; /* a imagem do presente não deixou ler */ } return sem(k).quadro(T, s, t, dt); } });
export const tres = (k, outras, antigas) => ({
  leao: cena(k, leao, leao3d, () => outras().fera, { nome: 'Rei da savana', frase: 'O sol nasce, o leão ruge na sua cara e a coroa desce', tensao: 2.5, centro: 590 }),
  estilhaco: cena(k, pecas, pecas3d, () => antigas.estilhaco, { nome: 'Quebra-cabeça', frase: 'As peças giram no ar, encaixam uma a uma e o presente sai do quadro', tensao: 2.9, centro: 405 }),
});
