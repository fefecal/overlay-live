/* O ovo imperial em 3D: casca de esmalte na cor do presente com treliça de ouro, que abre em seis pétalas. Tudo por fórmula. */
import { cenario } from './tres.js';
import { malha, cartao, pintaCartao, RELEVO } from './formas3d.js';
const PI = Math.PI, P0 = 1.92; /* ângulo do polo onde fica a dobradiça */
export const casca = (a, e = 0) => [Math.max(0, Math.sin(a) ** .93 * (1.12 - .10 * Math.cos(a)) + e * Math.sin(a)), Math.cos(a) * (a < PI / 2 ? 1.62 : 1.28) + e * Math.cos(a)]; /* a: 0 no topo */
export const DOBRA = casca(P0);
function formas() {
  const faixa = (a, b, n, e) => Array.from({ length: n + 1 }, (_, i) => casca(a + (b - a) * i / n, e)), o = malha(), S = PI / 6;
  /* copo de baixo */
  o.torno([...faixa(PI - .02, P0 + .03, 16, 0)], { mat: 1, seg: 72 }); o.torno([[DOBRA[0] + .02, DOBRA[1] - .10], [DOBRA[0] + .06, DOBRA[1] - .07], [DOBRA[0] + .06, DOBRA[1] - .02], [DOBRA[0] + .01, DOBRA[1]], [DOBRA[0] - .08, DOBRA[1]], [DOBRA[0] - .14, DOBRA[1] - .3], [.5, DOBRA[1] - .55], [0, DOBRA[1] - .6]], { mat: 0, seg: 72, ao: p => p[1] > DOBRA[1] - .12 ? 1 : .55 });
  /* seis pétalas: por fora, por dentro e a borda */
  for (let i = 0; i < 6; i++) { const c = i * PI / 3, d = { osso: i + 1, a0: c - S + .006, a1: c + S - .006, seg: 14 }; o.torno(faixa(P0, .035, 26, 0), { ...d, mat: 1 }); o.torno(faixa(.035, P0, 26, -.055), { ...d, mat: 2 }); o.torno([casca(P0, -.055), casca(P0, 0)], { ...d, mat: 0 });
    for (const l of [-1, 1]) { const a = c + l * (S - .012), P = faixa(P0, .03, 24, -.022).map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]); o.tubo(P, P.map((_, k) => .034 * (1 - .45 * k / 24)), { mat: 0, osso: i + 1, seg: 8 }); } }
  /* pedestal: pé torneado, três pernas e o anel que segura o ovo */
  const p = malha(), y0 = -2.55; p.torno([[1.0, y0], [1.02, y0 + .06], [.95, y0 + .12], [.86, y0 + .13], [.84, y0 + .24], [.74, y0 + .29], [.40, y0 + .36], [.24, y0 + .46], [.15, y0 + .62], [.17, y0 + .70], [.25, y0 + .76], [.17, y0 + .82], [.14, y0 + .92], [.24, y0 + 1.06], [.46, y0 + 1.22]], { mat: 0, seg: 64, ao: q => q[1] > y0 + .32 && q[1] < y0 + .6 ? .7 : 1 }); p.torno([[.866, y0 + .135], [.848, y0 + .235]], { mat: 6, seg: 64 });
  for (let k = 0; k < 6; k++) { const a = (k + .5) * PI / 3, Q = [[.20, y0 + 1.0], [.42, y0 + 1.08], [.66, y0 + 1.22], [.88, y0 + 1.46], [.99, y0 + 1.72], [1.10, y0 + 1.86], [1.20, y0 + 1.84], [1.21, y0 + 1.75]]; p.tubo(Q.map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]), [.05, .055, .055, .05, .045, .04, .035, .02], { mat: 0, seg: 8 }); }
  p.bola([0, y0 + .76, 0], .235, { mat: 6 });
  /* coroa do topo */
  const c = malha(); c.torno([[.20, 0], [.255, .02], [.255, .10], [.235, .115], [.20, .11], [.18, .02]], { mat: 0, seg: 48 }); for (let k = 0; k < 8; k++) { const a = k * PI / 4, q = Array.from({ length: 11 }, (_, i) => { const u = i / 10, r = .235 + .16 * Math.sin(u * PI) - .235 * u, y = .10 + .36 * Math.sin(u * PI / 2); return [Math.sin(a) * r, y, Math.cos(a) * r]; }); c.tubo(q, .020, { mat: 0, seg: 6 }); c.bola([Math.sin(a) * .262, .06, Math.cos(a) * .262], .030, { mat: k % 2 ? 4 : 3, lat: 6, seg: 8 }); } c.bola([0, .50, 0], .075, { mat: 6 }); c.tubo([[0, .56, 0], [0, .74, 0]], .018, { mat: 0, seg: 6 }); c.tubo([[-.06, .67, 0], [.06, .67, 0]], .018, { mat: 0, seg: 6 }); c.torno([[0, -.05], [.16, -.04], [.2, .02]], { mat: 0, seg: 32 }); c.torno([[.2, .10], [.17, .22], [.09, .32], [0, .34]], { mat: 6, seg: 32 });
  /* prato da caixinha de música, com a borda de pérolas */
  const r = malha(); r.torno([[0, -.5], [.10, -.5], [.09, -.12], [.30, -.08], [.62, -.05], [.66, 0], [.64, .05], [.58, .055], [.55, .03], [0, .03]], { mat: 0, seg: 64 }); for (let k = 0; k < 20; k++) { const a = k * PI / 10; r.bola([Math.sin(a) * .61, .065, Math.cos(a) * .61], .034, { mat: 4, lat: 6, seg: 8 }); }
  return { ovo: o.m, pe: p.m, coroa: c.m, prato: r.m, joia: malha().gema(1, { mat: 3 }).m, cartao: cartao(9) };
}
export const ovo = cenario({ nome: 'Ovo', gera: formas,
  unisV: 'uniform vec4 abre[2];',
  move: `if (b >= 1 && b <= 6) { float a = float(b - 1) * 1.047198, g = abre[(b - 1) / 4][(b - 1) % 4]; mat3 r = gy(a) * gx(g) * gy(-a); vec3 c = vec3(sin(a) * ${(DOBRA[0] + .02).toFixed(4)}, ${DOBRA[1].toFixed(4)}, cos(a) * ${(DOBRA[0] + .02).toFixed(4)}); q = r * (q - c) + c; k = r * k; }`,
  unis: `uniform vec3 ouro, tc1, tc2, corJ; uniform float acende, dentro, brilhoF, faisca; vec3 ceu(vec3 d, float r); float nv0(vec3 n, vec3 v){ return max(dot(n, v), 0.); }
${RELEVO}`,
  pinta: `
  if (m == 9) { ${pintaCartao} }
  float ar = rd(p * 34.) - .5; vec3 liso = normalize(n + (vec3(rd(p * 27.), rd(p * 27. + 5.), rd(p * 27. + 9.)) - .5) * .05);
  if (m == 0) { a = ouro; met = 1.; rug = .15; n = liso; em = ouro * dentro * .10 * smoothstep(1.4, .2, length(p.xz)) * smoothstep(-1.2, -.2, p.y); }
  else if (m == 1) { float az = atan(p.x, p.z), u = az * 12. / 6.28319, z = p.y * 1.32 + .10, g = max(length(p.xz), .02); vec2 d = vec2(abs(fract(u + z) - .5), abs(fract(u - z) - .5)); d = .5 - d; float l = min(d.x, d.y) * g * .42, no = length(d) * g * .5, fio = smoothstep(.030, .018, l), per = smoothstep(.105, .098, no);
    float h = fio * .022 + sqrt(max(0., 1. - no * no / .011)) * .075 * per; n = relevo(n, vP, h, 1.);
    vec2 cel = vec2(fract(u + z) - .5, fract(u - z) - .5); float gu = sin(length(cel) * 58.) * .5 + .5, flor = smoothstep(.17, .15, length(cel) * g * .9 * (1. + .35 * cos(atan(cel.y, cel.x) * 4.)));
    vec3 esm = mix(tc1 * .30, tc1 * .95, gu * .6 + .25); esm = mix(esm, tc1 * 1.5 + .06, pow(nv0(n, v), 3.) * .45); a = esm; rug = .10; cap = 1.7; vaza = .3; em = tc1 * (.05 + .10 * gu);
    if (fio > .5 || flor > .5) { a = ouro; met = 1.; rug = .18; em = vec3(0.); } if (per > .5) { a = vec3(.92, .88, .82); met = 0.; rug = .10; cap = 1.4; em = vec3(.03); }
    float sobe = smoothstep(.10, 0., abs(p.y - acende)) , ja = smoothstep(.05, -.05, p.y - acende); em += (ouro * 1.6 + tc1) * fio * (sobe * 1.6 + ja * .16 * (1. + .5 * faisca)) + vec3(1., .9, .7) * per * (sobe * 1.2 + ja * .10); }
  else if (m == 2) { float az = atan(p.x, p.z), s6 = abs(fract(az / 1.047198 + .5) - .5) * 2., h = p.y; float ra = sin(az * 60.) * .5 + .5; n = relevo(liso, vP, ra * .010 * smoothstep(0., .3, 1. - s6), 1.); a = mix(ouro, ouro * vec3(1.05, .95, .85), ra); met = 1.; rug = .20;
    float lin = abs(s6 * length(p.xz) * .52 - .10), q = fract(h * 9.) - .5, pe = smoothstep(.042, .034, length(vec2(s6 * length(p.xz) * .52, q / 9.))); if (pe > .5 && h > -.3 && h < 1.35) { em = pedraria(v, normalize(n + (vec3(rd(floor(vec3(h * 9.)) + 1.), rd(floor(vec3(h * 9.)) + 4.), .5) - .5) * 1.4), tc1 * .8 + .5, floor(h * 9.)); a = vec3(0.); met = 0.; rug = 1.; cap = 0.; } em += (ouro * .55 + tc2 * .25) * dentro * smoothstep(1.7, -.4, h) * .55; }
  else if (m == 3) { vec3 k = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(k, v) < 0.) k = -k; n = k; a = vec3(0.); em = pedraria(v, k, corJ, vA + float(vB)) * (1. + faisca * .5); rug = 1.; cap = 0.; }
  else if (m == 4) { a = vec3(.93, .89, .84); rug = .12; cap = 1.3; em = vec3(.03); }
  else if (m == 6) { a = tc1 * .55; rug = .08; cap = 1.7; vaza = .3; em = tc1 * .08; }` });
