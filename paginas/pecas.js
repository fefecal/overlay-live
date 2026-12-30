/* O quebra-cabeça em 3D: 25 peças de encaixe com espessura, a borda em metal e a imagem do presente esmaltada na frente. As malhas são feitas na hora. */
import { cenario } from './tres.js';
export const LADO = 5;
const TAB = [[0, 0], [.2, -.012], [.35, -.006], [.425, .028], [.432, .078], [.392, .128], [.386, .19], [.43, .247], [.5, .268]], PERFIL = [...TAB, ...TAB.slice(0, -1).reverse().map(([s, p]) => [1 - s, p])];
const curva = (() => { const l = []; for (let i = 0; i < PERFIL.length - 1; i++) { const q = j => PERFIL[Math.max(0, Math.min(PERFIL.length - 1, j))], [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; for (let k = 0; k < 3; k++) { const t = k / 3; l.push([0, 1].map(z => .5 * (2 * b[z] + (c[z] - a[z]) * t + (2 * a[z] - 5 * b[z] + 4 * c[z] - d[z]) * t * t + (3 * b[z] - a[z] - 3 * c[z] + d[z]) * t * t * t))); } } return l; })();
const sorte = (i, j, k) => { const x = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };
/* lado de A para B; dente: 1 sai para a esquerda de quem anda, -1 entra, 0 é reto */
const lado = (A, B, dente) => { const dx = B[0] - A[0], dy = B[1] - A[1]; return (dente ? curva : [0, .2, .4, .6, .8].map(s => [s, 0])).map(([s, p]) => [A[0] + dx * s - dy * p * dente, A[1] + dy * s + dx * p * dente]); };
function contorno(i, j) { /* sentido anti-horário */
  const H = (a, b) => b <= 0 || b >= LADO ? 0 : sorte(a, b, 1) > .5 ? 1 : -1, V = (a, b) => a <= 0 || a >= LADO ? 0 : sorte(a, b, 2) > .5 ? 1 : -1, h = LADO / 2, x = i - h, y = j - h;
  return [...lado([x, y], [x + 1, y], H(i, j)), ...lado([x + 1, y], [x + 1, y + 1], V(i + 1, j)), ...lado([x + 1, y + 1], [x, y + 1], -H(i, j + 1)), ...lado([x, y + 1], [x, y], -V(i, j))];
}
function orelhas(p) { const l = p.map((_, i) => i), t = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let voltas = 0; while (l.length > 3 && voltas < l.length) { const n = l.length; let achou = false; for (let i = 0; i < n; i++) { const [a, b, c] = [l[(i + n - 1) % n], l[i], l[(i + 1) % n]], A = p[a], B = p[b], C = p[c]; const v = ar(A, B, C); if (Math.abs(v) < 1e-7) { l.splice(i, 1); achou = true; break; } if (v < 0) continue; if (l.some(q => q !== a && q !== b && q !== c && ar(A, B, p[q]) > 1e-9 && ar(B, C, p[q]) > 1e-9 && ar(C, A, p[q]) > 1e-9)) continue; t.push(a, b, c); l.splice(i, 1); achou = true; break; } if (!achou) break; } if (l.length === 3) t.push(...l); return t; }
function malha(i, j) {
  const C = contorno(i, j), n = C.length, N = C.map((_, k) => { const a = C[(k + n - 1) % n], b = C[(k + 1) % n], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }), cx = i + .5 - LADO / 2, cy = j + .5 - LADO / 2, o = { v: [], n: [], x: [], t: [], uv: [] };
  const anel = (off, z, m, nz) => { const i0 = o.v.length / 3; for (let k = 0; k < n; k++) { const x = C[k][0] - N[k][0] * off, y = C[k][1] - N[k][1] * off, l = Math.hypot(1, nz); o.v.push(x - cx, y - cy, z); o.n.push(...(m === 1 ? [N[k][0] / l, N[k][1] / l, nz / l] : [0, 0, nz])); o.x.push(m * 20, 255, 255); o.uv.push(x / LADO + .5, y / LADO + .5); } return i0; };
  const liga = (a, b) => { for (let k = 0; k < n; k++) { const q = (k + 1) % n; o.t.push(a + k, b + k, b + q, a + k, b + q, a + q); } }, E = .15, F = .012 /* folga */, B = .034;
  const f1 = anel(F + B, E, 0, 1), tri = orelhas(C); o.t.push(...tri.map(q => f1 + q)); const r0 = anel(F, -E + B, 1, -.35), r1 = anel(F, E - B, 1, .35), r2 = anel(F + B * .4, E - B * .25, 1, 1.4), r3 = anel(F + B, E, 1, 3); liga(r0, r1); liga(r1, r2); liga(r2, r3); const b0 = anel(F + B, -E, 1, -2), b1 = anel(F + B, -E, 2, -1); liga(b0, r0); for (let k = 0; k < tri.length; k += 3) o.t.push(b1 + tri[k], b1 + tri[k + 2], b1 + tri[k + 1]); return o;
}
export const pecas = cenario({ nome: 'Quebra-cabeça', gera: () => Object.fromEntries(Array.from({ length: LADO * LADO }, (_, k) => ['p' + k, malha(k % LADO, k / LADO | 0)])),
  unis: 'uniform vec3 c1, c2, metal; uniform float acesa, onda, solta;',
  pinta: `
  vec2 w = vU - .5; float d = length(w);
  if (m == 0) { /* esmalte: um leque nas cores do presente, com a imagem dele por cima */
    float an = atan(w.y, w.x), raio = .5 + .5 * sin(an * 16. + sin(d * 9.) * .5); float bri = max(c1.r, max(c1.g, c1.b)); vec3 fu = c1 / max(bri, .2); fu *= fu * fu; vec3 f = mix(fu * .62, fu * .10 + c2 * .03, smoothstep(.0, .60, d)); f *= mix(.70, 1.25, smoothstep(.3, .7, raio)); f = mix(f, metal * .8, smoothstep(.008, .003, abs(d - .455)) * .9);
    vec4 im = texture(foto, w / .84 + .5) * step(abs(w.x), .42) * step(abs(w.y), .42); float so = texture(foto, (w + vec2(-.012, .018)) / .84 + .5, 3.).a; f *= 1. - .45 * so * (1. - solta); float fi = im.a * (1. - solta); a = mix(f, pow(im.rgb, vec3(1.5)) * .72, fi); rug = mix(.10, .22, fi); cap = mix(1.5, .8, fi); vaza = .05; n = normalize(n + (vec3(rd(vec3(vU * 9., 1.)), rd(vec3(vU * 9., 5.)), .5) - .5) * .05);
    em = a * .12 * im.a * (1. - solta); }
  else if (m == 1) { a = metal; met = 1.; rug = .16; }
  else { a = metal * .9; met = 1.; vec2 q = fract(vU * 25.) - .5; float g = smoothstep(.05, .0, abs(abs(q.x) + abs(q.y) - .34)); rug = mix(.34, .14, g); n = normalize(n + vec3(q, 0.) * g * .6); }
  float ca = exp(-pow((d - onda) * 9., 2.)) * step(.001, onda); em += mix(c1, vec3(1., .92, .7), .55) * (m == 1 ? 1.5 : .22) * ca + mix(c1, vec3(1., .9, .66), .5) * acesa * (m == 1 ? 1.1 : .28);` });
