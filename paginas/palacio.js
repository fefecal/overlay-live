/* O palácio em 3D: torres de pedra clara com telhado na cor do presente, portão de duas folhas, sacada de ouro no alto. Tudo por fórmula; cada torre é uma peça, para subir na sua vez. */
import { cenario, lugar, gira, vezes } from './tres.js';
import { malha, cartao, pintaCartao, RELEVO } from './formas3d.js';
const PI = Math.PI, lim01 = x => Math.max(0, Math.min(1, x));
export const CHAO = -2.55;
/* x, z, raio, altura da pedra, altura do telhado, janelas em volta. A ordem é a da subida */
export const TORRES = [[-3.05, .55, .50, 1.95, 1.25, 7], [3.05, .55, .50, 1.95, 1.25, 7], [-2.45, -1.05, .40, 2.75, 1.15, 6], [2.45, -1.05, .40, 2.75, 1.15, 6], [-1.62, -.45, .52, 3.45, 1.55, 7], [1.62, -.45, .52, 3.45, 1.55, 7]];
export const ALTO = 3.05; /* a sacada da torre do meio */
const bandeira = (m, x, y, z) => { m.tubo([[x, y - .1, z], [x, y + .42, z]], .014, { mat: 2, seg: 6 }).bola([x, y + .44, z], .035, { mat: 2, lat: 6, seg: 8 }); const o = { mat: 5, aux: p => (p[0] - x) / .46 }, N = 9; for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, e = q => .10 * (1 - q * .72); m.faces([[[x + a * .46, y + .30 - e(a), z], [x + b * .46, y + .30 - e(b), z], [x + b * .46, y + .30 + e(b), z], [x + a * .46, y + .30 + e(a), z]]], o); } };
function torre([x, z, r, h, ht, n]) {
  const m = malha(), M = lugar(x, 0, z), o = k => ({ M, seg: 44, ...k });
  m.torno([[r * 1.2, 0], [r * 1.2, .10], [r * 1.12, .15], [r, .24]], o({ mat: 7 })).torno([[r, .24], [r, h - .42]], o({ mat: 0, osso: n, aux: 1 })).torno([[r, h - .42], [r * 1.05, h - .40], [r * 1.05, h - .36], [r, h - .34], [r * 1.05, h - .22], [r * 1.24, h - .10], [r * 1.26, h], [r * 1.1, h + .01]], o({ mat: 7 }));
  for (let i = 0; i < 14; i++) m.caixa([0, h - .20, r * 1.12], [.05, .13, .12], { mat: 7, ao: .7, M: vezes(M, gira('y', i / 14 * 2 * PI)) });
  m.torno([[r * 1.27, h - .005], [r * 1.31, h + .02], [r * 1.27, h + .045]], o({ mat: 2 })).torno([[r * 1.36, h + .03], [r * 1.33, h + .07], [r * 1.02, h + ht * .22], [r * .66, h + ht * .47], [r * .33, h + ht * .74], [r * .06, h + ht]], o({ mat: 1 })).torno([[r * .13, h + ht * .93], [r * .16, h + ht * .95], [r * .08, h + ht], [0, h + ht + .02]], o({ mat: 2 }));
  /* lucarnas no telhado */
  for (let i = 0; i < 4; i++) { const Q = vezes(M, gira('y', (i + .5) * PI / 2 + .3 * n)), y = h + ht * .20, d = r * .98; m.caixa([0, y + .07, d - .03], [.13, .17, .16], { mat: 7, M: Q }).caixa([0, y + .07, d + .053], [.07, .11, .01], { mat: 8, M: Q }); m.faces([[[-.10, y + .14, d + .08], [0, y + .27, d + .08], [0, y + .27, d - .26], [-.10, y + .14, d - .26]], [[0, y + .27, d + .08], [.10, y + .14, d + .08], [.10, y + .14, d - .26], [0, y + .27, d - .26]], [[-.10, y + .14, d + .07], [.10, y + .14, d + .07], [0, y + .27, d + .07]]], { mat: 2, M: Q }); }
  bandeira(m, x, h + ht, z); return m.m;
}
function formas() {
  const G = {}; TORRES.forEach((q, i) => G['torre' + i] = torre(q));
  /* torre do meio: três corpos que afinam e a sacada de ouro */
  const c = malha(), K = lugar(0, 0, -.35), o = k => ({ M: K, seg: 64, ...k }), corpo = (r, a, b, n) => c.torno([[r, a], [r, b]], o({ mat: 0, osso: n, aux: 1 }));
  corpo(1.02, .1, 1.72, 13); c.torno([[1.02, 1.72], [1.16, 1.84], [1.18, 1.92], [1.10, 1.94], [.84, 1.94]], o({ mat: 7 })); for (let i = 0; i < 22; i++) c.caixa([0, 1.99, 1.12], [.13, .13, .08], { mat: 7, M: vezes(K, gira('y', i / 22 * 2 * PI)) });
  corpo(.80, 1.94, 2.66, 11); c.torno([[.80, 2.66], [.84, 2.70], [1.02, 2.86], [1.06, 2.94], [1.06, 3.0], [0, 3.0]], o({ mat: 7 })).torno([[1.05, 2.95], [1.10, 2.97], [1.10, 3.02], [1.05, 3.04]], o({ mat: 2 })).torno([[1.02, 3.24], [1.06, 3.26], [1.02, 3.29], [.98, 3.26], [1.02, 3.24]], o({ mat: 2 }));
  for (let i = 0; i < 28; i++) c.torno([[.030, 3.0], [.018, 3.05], [.034, 3.12], [.018, 3.19], [.030, 3.25]], { mat: 2, seg: 8, M: vezes(K, gira('y', i / 28 * 2 * PI), lugar(0, 0, 1.02)) });
  for (let i = 0; i < 16; i++) c.caixa([0, 2.76, .90], [.07, .17, .20], { mat: 7, ao: .7, M: vezes(K, gira('y', i / 16 * 2 * PI)) });
  /* pedestal com a pedra na cor do presente */
  c.torno([[.52, 3.0], [.50, 3.08], [.34, 3.12], [.22, 3.26], [.30, 3.38], [.46, 3.44], [.46, 3.50], [.30, 3.46], [0, 3.42]], o({ mat: 2 }));
  G.meio = c.m;
  /* salão, muralhas e torreões do portão */
  const s = malha(); for (const l of [-1, 1]) { s.caixa([l * 1.55, .70, .10], [1.5, 1.4, 1.1], { mat: 0, osso: 0, aux: 1 }).caixa([l * 1.55, 1.42, .10], [1.6, .07, 1.2], { mat: 7 }); const x0 = l * .70, x1 = l * 2.34, T = [[[x0, 1.45, .74], [x1, 1.45, .74], [x1, 2.02, .10], [x0, 2.02, .10]], [[x0, 2.02, .10], [x1, 2.02, .10], [x1, 1.45, -.54], [x0, 1.45, -.54]]]; s.faces(T.map(q => l < 0 ? q.slice().reverse() : q), { mat: 1, aux: 1 }); s.tubo([[x0, 2.03, .10], [x1, 2.03, .10]], .028, { mat: 2, seg: 8 });
    s.caixa([l * 1.98, .46, 1.12], [2.0, .92, .22], { mat: 7, aux: 1 }).caixa([l * 1.98, .94, 1.14], [2.0, .06, .32], { mat: 7 }); for (let i = 0; i < 8; i++) s.caixa([l * (1.14 + i * .245), 1.03, 1.24], [.13, .14, .08], { mat: 7 }); }
  G.salao = s.m;
  const p = malha(), W = .92, H = 1.72, w = .46, a0 = .80, Z = 1.62, arco = []; for (let i = 0; i <= 16; i++) { const a = PI - i / 16 * PI; arco.push([Math.cos(a) * w, a0 + Math.sin(a) * w]); } const vao = [[-w, 0], ...arco, [w, 0]], fora = vao.map(([x, y], i) => i === 0 ? [-W, 0] : i === vao.length - 1 ? [W, 0] : y - a0 > Math.abs(x) * .9 ? [x / (y - a0) * (H - a0), H].map((v, k) => k ? v : Math.max(-W, Math.min(W, v))) : [Math.sign(x) * W, Math.min(H, a0 + (y - a0) / Math.max(.05, Math.abs(x)) * W)]);
  for (let i = 0; i < vao.length - 1; i++) { const [a, b, A, B] = [vao[i], vao[i + 1], fora[i], fora[i + 1]]; p.faces([[[...A, Z], [...a, Z], [...b, Z], [...B, Z]]], { mat: 7, aux: 1 }); p.faces([[[...a, Z], [...a, Z - .5], [...b, Z - .5], [...b, Z]]], { mat: 7, ao: .7 }); }
  p.tubo(vao.map(([x, y]) => [x * 1.07, y < a0 ? y : a0 + (y - a0) * 1.07, Z + .01]), .035, { mat: 2, seg: 8 }); for (const l of [-1, 1]) p.caixa([l * W, H / 2, Z - .35], [.02, H, .7], { mat: 7, aux: 1 }); p.caixa([0, H + .03, Z - .30], [2 * W + .16, .08, .86], { mat: 7 }); for (let i = 0; i < 7; i++) p.caixa([-.78 + i * .26, H + .14, Z + .06], [.14, .15, .09], { mat: 7 }); p.bola([0, 1.50, Z + .02], .10, { mat: 3, lat: 8, seg: 14 }).torno([[.12, 0], [.155, .02], [.12, .04]], { mat: 2, seg: 20, M: vezes(lugar(0, 1.50, Z), gira('x', PI / 2)) });
  p.faces([[[-w - .05, 0, Z - .52], [w + .05, 0, Z - .52], [w + .05, a0 + w + .05, Z - .52], [-w - .05, a0 + w + .05, Z - .52]]], { mat: 4 });
  for (const l of [-1, 1]) { const M = lugar(l * 1.06, 0, 1.55), r = .24, h = 1.95, ht = .85, q = k => ({ M, seg: 32, ...k }); p.torno([[r * 1.2, 0], [r * 1.2, .1], [r, .18]], q({ mat: 7 })).torno([[r, .18], [r, h - .2]], q({ mat: 0, osso: 4, aux: 1 })).torno([[r, h - .2], [r * 1.3, h - .05], [r * 1.3, h], [r, h + .01]], q({ mat: 7 })).torno([[r * 1.32, h], [r * 1.38, h + .02], [r * 1.32, h + .04]], q({ mat: 2 })).torno([[r * 1.42, h + .03], [r * 1.38, h + .06], [r * .72, h + ht * .45], [r * .3, h + ht * .75], [r * .06, h + ht]], q({ mat: 1 })); bandeira(p, l * 1.06, h + ht, 1.55); }
  /* escadaria */
  for (let i = 0; i < 5; i++) p.caixa([0, -.05 - i * .075, 1.75 + i * .15], [1.5 + i * .18, .15, .5], { mat: 7 }); G.portao = p.m;
  /* folha do portão, com a dobradiça em x = 0 */
  const f = malha(), Q = [[0, 0], ...Array.from({ length: 9 }, (_, i) => { const a = PI - i / 8 * PI / 2; return [w + Math.cos(a) * w, a0 + Math.sin(a) * w]; }), [w, 0]], frente = Q.slice().reverse(); f.faces([frente.map(([x, y]) => [x, y, .035]), Q.map(([x, y]) => [x, y, -.035])], { mat: 3 }); for (let i = 0; i < Q.length - 1; i++) f.faces([[[...Q[i], .035], [...Q[i], -.035], [...Q[i + 1], -.035], [...Q[i + 1], .035]]], { mat: 3 }); for (const h of [.18, .52, .86]) f.caixa([w / 2, h, .045], [w - .04, .05, .02], { mat: 2 }); f.bola([w - .08, .60, .07], .035, { mat: 2, lat: 6, seg: 10 }); G.folha = f.m;
  /* terraço e a rocha embaixo */
  const b = malha(), E = lugar(0, 0, 0, [1, 1, .62]); b.torno([[0, -.36], [3.9, -.36], [4.0, -.30], [4.0, -.20], [3.9, -.16], [3.88, -.06], [3.96, 0], [0, .001]].map(([r, y]) => [r, y]), { mat: 7, seg: 96, M: E, aux: 0 }).torno([[3.94, -.19], [4.03, -.17], [3.94, -.14]], { mat: 2, seg: 96, M: E }); b.torno([[0, -1.35], [.8, -1.2], [1.7, -1.0], [2.8, -.7], [3.5, -.45], [3.7, -.34]], { mat: 6, seg: 72, M: E }); for (let i = 0; i < b.m.v.length; i += 3) if (b.m.x[i] === 120) { const [x, y, z] = b.m.v.slice(i, i + 3), a = Math.atan2(x, z), q = (Math.sin(a * 5 + y * 3) + Math.sin(a * 9 - y * 7 + 1) * .6 + Math.sin(a * 17 + y * 11) * .35) * .10, d = lim01(-y - .34); b.m.v[i] = x * (1 + q * d * 1.6); b.m.v[i + 2] = z * (1 + q * d * 1.6); b.m.v[i + 1] = y + q * d * 2.4; b.m.n[i] += Math.sin(a * 13) * .5; b.m.n[i + 2] += Math.cos(a * 11 + y * 9) * .5; } G.base = b.m;
  G.cartao = cartao(9); return G;
}
export const palacio = cenario({ nome: 'Palácio', gera: formas, unisV: 'uniform float pano;',
  move: `if (m == 5) { float a = A; q.x -= a * .46 * (1. - pano); q.y -= a * .30 * (1. - pano); q.z += a * sin(t * 5. - a * 6. + vX.x * 3.) * .07; q.y += a * sin(t * 3.7 - a * 4. + vX.x) * .03; k = normalize(vec3(-cos(t * 5. - a * 6. + vX.x * 3.) * .7 * a, 0., 1.)); }`,
  unis: `uniform vec3 teto, ouro, joia; uniform float acende, corte, brilhoF, aberto; vec3 ceu(vec3 d, float r);\n${RELEVO}
float vao(vec2 q, vec2 h){ float topo = length(vec2(q.x, max(q.y - h.y + h.x, 0.))) - h.x; return max(topo, -q.y - h.y); }`,
  pinta: `
  if (m == 9) { ${pintaCartao} }
  if (vP.y < corte) discard;
  float az = atan(vX.x, vX.z), g = rd(p * 7.), g2 = rd(p * 31.); vec3 janela = vec3(2.1, 1.12, .34);
  if (m == 0 || m == 7) { bool plano = m == 0 && vB == 0, lx = abs(normalize(cross(dFdx(p), dFdy(p))).x) > .6; float ang = atan(vN.x, vN.z), quant = float(max(vB, 1)), c1 = m == 0 && !plano ? vU.x * quant : plano ? (lx ? p.z : p.x) * 3.2 + .5 : 0., li = floor(p.y / .50);
    a = mix(vec3(.50, .50, .56), vec3(.80, .78, .74), .35 + .45 * g + .25 * g2); rug = .62; float h = g2 * .006 + g * .008, bl = p.y * 9., fi = floor(bl), hx = (m == 0 && !plano ? vU.x * quant * 2.2 : (lx ? p.z : p.x) * 5.) + mod(fi, 2.) * .5, ju = max(smoothstep(.42, .5, abs(fract(bl) - .5)), smoothstep(.455, .5, abs(fract(hx) - .5))); if (vA > .5) { h -= ju * .010; a *= mix(1., .70, ju) * (.90 + .2 * hs(vec3(floor(hx), fi, 3.))); }
    if (m == 0) { float esc = plano ? 1. / 3.2 : .42; vec2 q = vec2((fract(c1) - .5) * esc, p.y - (li + .5) * .50); float d = vao(q, vec2(.062, .135)), id = hs(vec3(floor(c1) + quant, li, 7.)), lig = smoothstep(0., .12, acende * 4.4 - p.y - id * .55) * (.80 + .20 * sin(t * (1.5 + id * 3.) + id * 40.)) * (.70 + .5 * id); bool tem = plano ? p.y > .15 && p.y < 1.3 : p.y > .38; if (plano && n.y > .5) tem = false;
      if (tem) { h += smoothstep(.040, .028, d) * .030; a = mix(a, vec3(.95, .88, .78), smoothstep(.042, .036, d)); if (d < 0.) { float cz = min(abs(q.x), abs(q.y - .02)); a = vec3(.05, .06, .10); rug = .08; h = 0.; em = janela * lig * mix(.45, 1.1, smoothstep(.003, .010, cz)) * mix(1.15, .75, smoothstep(-.13, .13, q.y)); } else { float hal = exp(-max(d, 0.) * 16.) * lig; em = janela * hal * .42; } } }
    n = relevo(n, vP, h, 1.); a *= mix(1., .72, smoothstep(.5, 0., p.y) * .6); }
  else if (m == 1) { vec2 q = vA > .5 ? vec2(p.x * 9., p.z * 9.) : vec2(vU.x * 26., vU.y * 15.); float l = floor(q.y); q.x += mod(l, 2.) * .5; vec2 f = vec2(fract(q.x) - .5, fract(q.y)); float e = smoothstep(.0, .22, f.y - .28 + sqrt(max(0., .25 - f.x * f.x)) * .5), va = hs(vec3(floor(q.x), l, 2.)); a = teto * (.72 + .5 * va) * mix(.55, 1., e); n = relevo(n, vP, e * .018, 1.); rug = .30; met = .15; }
  else if (m == 2) { a = ouro; met = 1.; rug = .18; n = normalize(n + (vec3(rd(p * 34.), rd(p * 34. + 5.), g2) - .5) * .06); }
  else if (m == 3) { float s = abs(fract(p.x * 9.) - .5), v1 = rd(vec3(p.x * 40., p.y * 4., 1.)); a = mix(vec3(.16, .07, .03), vec3(.36, .18, .08), v1) * mix(.45, 1., smoothstep(.5, .42, s)); rug = .5; if (p.z > 1.) { a = joia * .8; em = joia * .5; rug = .06; } }
  else if (m == 4) { em = vec3(1.9, 1.22, .55) * (.12 + aberto * .75) * (1.05 - .25 * length(p.xy - vec2(0., .6))); a = vec3(0.); }
  else if (m == 5) { a = mix(teto * 1.15, ouro, smoothstep(.05, .0, abs(vA - .16) - .03)); rug = .7; vaza = .6; cap = .3; }
  else if (m == 6) { a = mix(vec3(.22, .19, .24), vec3(.50, .42, .42), g); rug = .85; cap = .4; }
  else { a = vec3(.04); em = janela * smoothstep(.0, .1, acende - .72) * .95; }` });
