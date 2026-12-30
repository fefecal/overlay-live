/* A cena do quebra-cabeça em 3D: as peças giram no ar, encaixam uma a uma de fora para dentro, e a última crava no meio. Depois viram em onda e o presente sai do quadro. */
import { R, lim, vai, sai3, ent3, mola, passa } from './emocao.js';
import * as Som from './som-cena.js';
import { camera, lugar, gira, vezes, ponto, mix, cor3 } from './tres.js';
import { pecas, LADO } from './pecas.js';
const suave = x => x * x * (3 - 2 * x), TOTAL = LADO * LADO, MEIO = TOTAL >> 1, CY = 405;
/* a ordem de encaixe: em espiral, da borda para o meio */
const ORDEM = (() => { const l = []; let x = 0, y = 0, dx = 1, dy = 0; const foi = new Set(); for (let k = 0; k < TOTAL; k++) { l.push(y * LADO + x); foi.add(y * LADO + x); let a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= LADO || b >= LADO || foi.has(b * LADO + a)) { [dx, dy] = [-dy, dx]; a = x + dx; b = y + dy; } x = a; y = b; } return l; })();
const VEZ = ORDEM.reduce((o, i, k) => (o[i] = k, o), []);
export function pecas3d(T, s, t, dt, { inteiro, X }) {
  const D = pecas.pronto(), { g } = T, u = t - s.Ti, Ti = s.Ti, som = (n, d) => s.mudo || Som.efeito(n, d); if (!D.foto(s.im)) return false;
  const q0 = s.qc ||= (() => { const c1 = cor3(s.C[0]), c2 = cor3(s.C[1]); return { c1, c2, metal: [1, .74, .34], p: Array.from({ length: TOTAL }, (_, i) => ({ a: VEZ[i] * 2.399, r: R(3.3, 4.6), h: R(-2.4, 2.4), e: [R(-1, 1), R(-1, 1), R(-1, 1)], v: R(1.6, 3), f: R(6.28) })) }; })();
  const SAIDA = 1.9, comeca = Math.min(s.fim, Math.max(s.fim + .7 - SAIDA, Ti + .9)), quer = Math.max(vai(t, comeca, s.fim + .7), s.x > .93 ? 1 : 0), antes = s.sq || 0, sumiu = t - (s.visto ?? t) > .3, sq = s.sq = sumiu ? quer : antes + lim(quer - antes, -dt * 1.5, s.fim + .7 - comeca < 1 ? 1 : dt * 1.1); s.visto = t;
  const vira = comeca - Ti > 3, V0 = 1.05, sai = vira ? V0 + .55 : .45, solta = suave(vai(u, sai, sai + .8)) * (1 - 0), pouso = k => Ti * (.30 + .50 * (k / (TOTAL - 2)) ** .9);
  /* o quadro inteiro: leva um tranco no golpe, balança e respira */
  const tr = u > 0 ? Math.exp(-u * 5) * Math.cos(u * 19) : 0, junta = suave(vai(t, Ti * .3, Ti * .9)), quadro = vezes(lugar(0, 0, -.7 * (u > 0 ? Math.exp(-u * 6) : 0) - .9 * solta), gira('y', passa(-.62, 0, junta) + Math.sin(u * .75) * .30 * vai(u, .4, 1.6)), gira('x', passa(.34, 0, junta) - .16 * tr + Math.sin(u * .6 + 1) * .07 * vai(u, .4, 1.6)), gira('z', passa(-.10, 0, junta)));
  const cam = camera([0, 0, 13], [0, 0, 0], 13 * 116, 0, [540, CY]), objetos = [], ESC = passa(.92, 1, junta);
  for (let i = 0; i < TOTAL; i++) {
    const o = q0.p[i], k = VEZ[i], x = i % LADO - 2, y = (i / LADO | 0) - 2, casa = [x * ESC, y * ESC, 0], ultima = i === MEIO, chega = ultima ? Ti : pouso(k), voo = ultima ? Ti * .10 : .42;
    /* solta no ar: uma espiral que se fecha em volta do lugar do quadro */
    const giro = o.a + t * 1.5 + ent3(vai(t, 0, chega)) * 1.4, raio = o.r * passa(2.6, 1, sai3(vai(t, k * .012, .7 + k * .012))), ar = ultima ? [0, passa(-5, 0, sai3(vai(t, .1, Ti * .55))), passa(2, 5.6, suave(vai(t, .3, Ti * .8)))] : [Math.cos(giro) * raio, o.h + Math.sin(t * 1.3 + o.f) * .3, Math.sin(giro) * raio * .75 + 1];
    const q = vai(t, chega - voo, chega), e = ultima ? q * q * q : suave(q), pre = ultima ? 0 : Math.sin(Math.min(1, q * 1.02) * 3.14159) * 1.1; let p = mix(ar, casa, e); p[2] += pre;
    const bateu = t - chega, afunda = bateu > 0 ? -.16 * Math.exp(-bateu * 9) * Math.cos(bateu * 26) : 0, w = (1 - e) * (ultima ? 1 : 1), ang = ultima ? [Math.sin(t * 2) * .35 * w, (t * 3.4) * w * 1, .4 * w] : [o.e[0] * (t * o.v + 2) * w, o.e[1] * (t * o.v + 3) * w, o.e[2] * (t * o.v * .6 + 1) * w];
    let M; const dist = Math.hypot(x, y); if (u <= 0) { p[2] += afunda; M = vezes(lugar(...p, ESC * (.02 + .98 * sai3(vai(t, k * .012, .45 + k * .012)))), gira('y', ang[1]), gira('x', ang[0]), gira('z', ang[2])); if (e >= 1 || !ultima) M = vezes(mistura(quadro, e), M); }
    else {
      const f = vira ? suave(vai(u, V0 + (x - y + 4) * .10, V0 + (x - y + 4) * .10 + .85)) : 0, onda = .55 * Math.exp(-u * 2.2) * Math.sin(u * 13 - dist * 2.2) * Math.min(1, u * 6) * (dist > u * 9 ? 0 : 1), z = Math.sin(f * 3.14159) * 1.15 + onda + (ultima ? afunda : 0), eixo = f ? vezes(gira('z', -.785), gira('x', f * 6.28318), gira('z', .785)) : lugar();
      /* a saída: do meio para fora, cada peça levanta e sobe girando, uma atrás da outra */
      const at = (TOTAL - 1 - k) / TOTAL * .50, w2 = vai(sq, at, at + .50), l = w2 * w2, a = Math.atan2(y, x + .001) + l * 4.2, r2 = passa(dist, 3.4, suave(vai(w2, 0, .7))), fora = [Math.cos(a) * r2, Math.sin(a) * r2 * passa(1, .35, suave(w2)) + 9.5 * w2 ** 2.4, passa(0, 2.6, suave(vai(w2, 0, .4))) + Math.sin(a) * w2 * 1.6]; p = w2 ? mix(casa, fora, suave(vai(w2, 0, .25))) : casa;
      M = vezes(quadro, lugar(p[0], p[1], p[2] + z), gira('y', o.e[0] * 7 * l), gira('x', o.e[1] * 8 * l), eixo);
    }
    objetos.push({ p: 'p' + i, M, u: { acesa: (bateu > 0 && !ultima ? Math.exp(-bateu * 5) * .9 : 0) + (ultima && u < 0 ? .25 + .5 * vai(t, Ti * .5, Ti) : 0) } });
    if (!ultima) s.uma('pc' + k, chega, () => { som('peca', k); const [a, b] = cam.tela(ponto(quadro, casa)); T.brilho(a, b, 120, '#ffe2a0', .5); for (let z = 0; z < 5 * s.q; z++) T.por({ x: a, y: b, vx: R(-220, 220), vy: R(-220, 220), cor: ['#ffe9b0', s.C[0], '#ffffff'][z % 3], risco: .03, r: R(2, 4), v: R(.2, .45) }); });
  }
  const al = 1 - vai(s.x, .9, 1); T.brilho(X, CY, 430, s.C[0], (.25 + .4 * vai(t, 0, Ti)) * (1 - sq) * al); if (u > 0) T.raios(X, CY, 660, s.C[1], t * .15, .42 * sai3(vai(u, 0, .4)) * (1 - suave(sq)) * al, 16);
  if (t < Ti && t > Ti * .5) T.brilho(X, CY, 260 * vai(t, Ti * .5, Ti), '#fff0c4', .5 * vai(t, Ti * .5, Ti));
  T.ensaio || D.desenhar(1080 * T.k, { cam, t, foco: [0, 0, 0, 6.2], luz: { L: [-.45, .62, .70], sol: [1.15, 1.02, .86], ambC: [.50, .50, .58], ambB: [.30, .24, .26], contra: q0.c1.map(x => x * .9), fundo: [.7, .62, .55] }, objetos, u: { c1: q0.c1, c2: q0.c2, metal: q0.metal, solta, onda: u > 0 && u < 1.3 ? .02 + u * .95 : 0, acesa: 0 } }, el => { g.globalAlpha = al; g.drawImage(el, 0, 0, 1080, 1080); g.globalAlpha = 1; });
  /* o presente sai do quadro e fica na frente dele */
  if (solta > 0) { const f = suave(vai(sq, .10, .62)), e = Math.max(0, mola(vai(u, sai, sai + .9))); T.brilho(X, CY, 330, '#fff0c4', .55 * Math.sin(vai(u, sai, sai + .9) * 3.14)); inteiro(T, s, t, { y: CY + Math.sin(t * 1.7) * 9 - f * f * 520, k: passa(.86, 1.06, Math.min(1.1, e)) * (1 - .55 * f), al: solta * (1 - vai(f, .8, 1)) * al, branco: .5 * (1 - vai(u, sai, sai + .6)) }); }
  if (u > 0 && s.k % 6 === 0 && !sq) T.por({ x: X + R(-300, 300), y: CY + R(-260, 280), vy: -R(15, 60), cor: '#ffe6a8', luz: 1, r: R(4, 10), v: R(.8, 1.6), som: .3, al: .8 });
  s.uma('gira', 0, () => som('pcvento', Ti)); s.uma('ultima', Ti, () => { som('pcultima'); T.treme = 20 * s.tremor; }); if (vira) s.uma('onda', Ti + V0, () => som('pconda')); s.uma('salta', Ti + sai, () => som('pcsai')); if (sq > 0) s.uma('desmonta', 0, () => som('pcvai', SAIDA));
}
/* da identidade até a posição do quadro */
const ID = lugar(); const mistura = (M, k) => k >= 1 ? M : k <= 0 ? ID : M.map((x, i) => ID[i] + (x - ID[i]) * k);
