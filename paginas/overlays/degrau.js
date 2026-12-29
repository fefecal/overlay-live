/* Cada tamanho de combo tem a sua reação na Sequência, no Pote e no Canhão: ×100 ondas azuis, ×1.000 fonte de ouro,
   ×10.000 puxa tudo e solta um raio violeta, ×100.000 uma galáxia com cometas. Tudo são partículas da Tela da peça, com atraso: param junto com ela. */
import { R } from '../emocao.js';
const MARCAS = [100, 1000, 10000, 100000];
export const degrau = (antes, agora) => { for (let i = 3; i >= 0; i--) if (antes < MARCAS[i] && agora >= MARCAS[i]) return i + 1; return 0; };
const AZUL = ['#48d8ff', '#9be8ff', '#ffffff'], OURO = ['#ffc93c', '#ffe59a', '#ff9f1c', '#ffffff'], VIOLETA = ['#a86bff', '#d7b4ff', '#6a5cff', '#ffffff'], CEU = ['#ff6fd0', '#a86bff', '#4fb8ff', '#ffe59a', '#ffffff'];
/* faíscas que saem do centro depois de `atraso` segundos */
const solta = (T, x, y, n, cores, forca, atraso, risco) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(-.2, .2), f = forca * R(.35, 1); T.por({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, cor: cores[i % cores.length], r: risco ? R(3, 7) : R(9, 22), v: R(.6, 1.2), t: -atraso, freio: 2.2, ...(risco ? { risco: .07 } : { luz: 1 }) }); } };
export function festa(T, x, y, d, s = 1) {
  if (!d) return;
  if (d === 1) { for (let i = 0; i < 3; i++) T.anel(x, y, 210 * s, AZUL[i], 14, .8, i * .22); solta(T, x, y, 46, AZUL, 640 * s, 0); solta(T, x, y, 30, AZUL, 420 * s, .44, true); }
  if (d === 2) {
    for (let i = 0; i < 90; i++) { const a = -1.5708 + R(-.6, .6), f = R(420, 980) * s; T.por({ x: x + R(-40, 40) * s, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, g: 1500, cor: OURO[i % 4], r: R(8, 17) * s, v: R(1.2, 2), t: -i * .012, ...(i % 3 ? { vira: R(5, 12) } : { luz: 1 }) }); }
    T.anel(x, y, 240 * s, '#ffc93c', 20, .9); T.anel(x, y, 170 * s, '#ffe59a', 9, .9, .5, .35); T.moedas(x, y, 26, 900 * s);
  }
  if (d === 3) {
    T.suga(x, y, 110, VIOLETA, 330 * s, 1.1);
    solta(T, x, y, 90, VIOLETA, 1500 * s, .95, true); solta(T, x, y, 70, VIOLETA, 720 * s, .95);
    for (let i = 0; i < 4; i++) T.anel(x, y, (160 + i * 70) * s, VIOLETA[i], 22 - i * 3, .9, .95 + i * .13, i % 2 ? .4 : 1);
    solta(T, x, y, 40, OURO, 520 * s, 1.7);
  }
  if (d === 4) {
    for (let i = 0; i < 250; i++) { const braco = i % 3, q = i / 250, a = braco * 2.094 + q * 5.2 + R(-.15, .15), r = (30 + q * 390) * s, giro = (230 - q * 100) * s; T.por({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * .55, vx: -Math.sin(a) * giro, vy: Math.cos(a) * giro * .55, puxa: { x, y, f: 1.6 }, cor: CEU[i % 5], luz: 1, r: R(7, 19) * s, v: R(2.4, 3.2), som: .2, t: -q * .7 }); }
    for (let i = 0; i < 9; i++) { const lado = i % 2 ? 1 : -1, y0 = y - R(60, 260) * s; T.por({ x: x - lado * 420 * s, y: y0, vx: lado * R(700, 1050) * s, vy: R(120, 330) * s, cor: CEU[i % 5], r: 8 * s, v: .9, risco: .16, t: -.5 - i * .28 }); }
    for (let i = 0; i < 3; i++) T.anel(x, y, (220 + i * 90) * s, CEU[i], 18, 1.2, 2.5 + i * .2, .5);
    solta(T, x, y, 90, OURO, 1100 * s, 2.5, true); solta(T, x, y, 60, CEU, 620 * s, 2.5);
  }
  T.rodar();
}
