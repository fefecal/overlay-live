/* O kraken em 3D: a cabeça vem de kraken3d.js; os tentáculos, as ventosas e o mar são feitos aqui. Cada tentáculo é uma corda que dobra por inteiro: a pele e as ventosas andam juntas. */
import { cenario } from './tres.js';
import { malha, cartao, pintaCartao, RELEVO } from './formas3d.js';
export const COMP = 7, grosso = s => .43 * (1 - s) ** .80 * (1 + .10 * (1 - s) ** 6) + .022;
/* a mesma conta do shader, para saber onde está a ponta */
export function corda(d, e, t, ate = 1) { let x = 0, y = 0, z = 0; const N = 28, h = ate / N; for (let i = 0; i < N; i++) { const s = (i + .5) * h, a = d[0] + d[1] * s + d[2] * s ** 4 + e[1] * s * Math.sin(t * 1.7 + d[3] - s * 3.6), f = e[0] * s + .6 * e[1] * s * Math.sin(t * 1.2 + d[3] * 1.7 - s * 3); x += Math.sin(a) * Math.cos(f) * h; y += Math.cos(a) * Math.cos(f) * h; z += Math.sin(f) * h; } return [x * COMP * e[2], y * COMP * e[2], z * COMP * e[2]]; }
export const onda = (x, z, t, M) => { const dz = z + 1.1, r2 = x * x + dz * dz, r = Math.sqrt(r2); return M[0] * (.15 * Math.sin(x * 1.1 + t * 1.9) + .11 * Math.sin(z * 1.7 - t * 1.5 + x * .6) + .06 * Math.sin(x * 2.6 - z * 1.9 + t * 2.6)) + M[1] * Math.exp(-r2 / 3) + M[3] * Math.exp(-((r - M[2]) ** 2) / .16) * .5; };
const ONDA = `uniform vec4 mar; uniform float redemo; float onda(vec2 p){ vec2 d = p - vec2(0., -1.1); float r2 = dot(d, d), r = sqrt(r2); return mar.x * (.15 * sin(p.x * 1.1 + t * 1.9) + .11 * sin(p.y * 1.7 - t * 1.5 + p.x * .6) + .06 * sin(p.x * 2.6 - p.y * 1.9 + t * 2.6)) + mar.y * exp(-r2 / 3.) + mar.w * exp(-(r - mar.z) * (r - mar.z) / .16) * .5 - redemo * (.9 * exp(-r2 / 1.6) + .05 * sin(atan(d.y, d.x) * 3. + r * 4. + t * 7.) * exp(-r2 / 6.)); }`;
function gera() {
  const N = 96, P = Array.from({ length: N + 1 }, (_, i) => [0, i / N * COMP, 0]), T = malha().tubo(P, P.map((_, i) => grosso(i / N)), { seg: 26, mat: 1, osso: 1 });
  /* duas fileiras de ventosas do lado de dentro, menores perto da ponta */
  for (let y = .7, i = 0; y < COMP * .985; i++) { const R = grosso(y / COMP), r = R * .40; for (const l of [-1, 1]) { const b = l * .47, c = Math.cos(b), s = Math.sin(b), Y = y + (l > 0 ? r * .95 : 0), M = new Float32Array([0, r, 0, 0, c * r, 0, s * r, 0, s * r, 0, -c * r, 0, c * R * .95, Y, s * R * .95, 1]); if (Y < COMP) T.torno([[.86, -.45], [1.0, -.05], [1.02, .22], [.90, .38], [.70, .36], [.56, .16], [.36, .02], [0, -.02]], { seg: r > .05 ? 14 : 8, mat: 2, osso: 1, M }); } y += r * 2.02; }
  const v = [], n = [], x = [], tr = [], L = 44, C = 110; for (let i = 0; i <= L; i++) for (let j = 0; j <= C; j++) { const r = 5.3 * (i / L), a = j / C * 6.283185; v.push(Math.sin(a) * r, 0, Math.cos(a) * r); n.push(0, 1, 0); x.push(100, 0, 255); } for (let i = 0; i < L; i++) for (let j = 0; j < C; j++) { const a = i * (C + 1) + j, b = a + C + 1; tr.push(a, b, b + 1, a, b + 1, a + 1); }
  return { tent: T.m, agua: { v, n, x, t: tr }, cartao: cartao(6) };
}
export const kraken = cenario({ nome: 'Kraken', dados: () => import('./kraken3d.js'), gera,
  unisV: `uniform vec4 dobra, dobra2; ${ONDA}`,
  move: `
  if (b == 1) { float S = q.y / ${COMP}., h = S / 24., L = ${COMP}. * dobra2.z; vec3 o = vec3(0.); float a = dobra.x, f = 0.; for (int i = 0; i < 24; i++) { float s = (float(i) + .5) * h; a = dobra.x + dobra.y * s + dobra.z * s * s * s * s + dobra2.y * s * sin(t * 1.7 + dobra.w - s * 3.6); f = dobra2.x * s + .6 * dobra2.y * s * sin(t * 1.2 + dobra.w * 1.7 - s * 3.); o += vec3(sin(a) * cos(f), cos(a) * cos(f), sin(f)) * h; }
    vec3 T = vec3(sin(a) * cos(f), cos(a) * cos(f), sin(f)), X = vec3(cos(a), -sin(a), 0.), Z = cross(X, T); q = o * L + (X * q.x + Z * q.z) * dobra2.w; k = X * k.x + T * k.y + Z * k.z; }
  if (m == 5) q.y += onda(q.xz);`,
  unis: `vec3 ceu(vec3 d, float r); uniform vec4 bases[8]; uniform vec3 pele, pele2, ventre, neon, fundoM, mira; uniform float acende, fecha, brilhoF, funda, inteira; ${ONDA} ${RELEVO}`,
  pinta: `
  if (m != 5 && vP.y < onda(vP.xz) - .03) discard;
  if (m == 6) { ${pintaCartao} }
  float mo = m == 5 ? 1. : smoothstep(.35, .0, vP.y - onda(vP.xz)); /* molhado e escuro rente à água */
  if (m == 1) { vec3 q = vB == 1 ? p * vec3(1., 1., 1.) : p; float f = fb(q * 2.3 + 4.), g = fb(q * 9.), h = rd(q * 26.); float lado = vB == 1 ? smoothstep(.15, .75, cos(vU.x * 6.28319) * 0. + normalize(vec3(p.x, 0., p.z) + 1e-5).x) : smoothstep(.75, .0, p.y) * .5;
    a = mix(pele, pele2, smoothstep(.34, .68, f) * .8 + (g - .5) * .5); a = mix(a, pele * .35, smoothstep(.56, .72, fb(q * 4.6 + 9.)) * .7); a = mix(a, ventre * (.7 + .4 * g), lado * .92);
    n = relevo(n, vP, g * .8 + h * .05 + smoothstep(.50, .80, rd(q * 11.)) * .35, vB == 1 ? .045 : .070); rug = .36 - .12 * mo; vaza = .32; cap = 1.25;
    float an = abs(fb(q * 1.55 + 2.) - .50), li = smoothstep(.022, .004, an) * (1. - lado) * smoothstep(.35, .55, rd(q * 1.1 + 7.)); em = neon * li * acende * (.75 + .45 * sin(t * 2.4 - (vB == 1 ? p.y * 1.3 : p.y * 2.))); }
  else if (m == 2) { float d = vU.y; a = mix(ventre * 1.08, ventre * vec3(.52, .26, .30), smoothstep(.52, .80, d)); a = mix(a, vec3(.10, .03, .05), smoothstep(.86, 1., d)); rug = .22; vaza = .45; em = neon * acende * .10 * smoothstep(.7, 1., d); }
  else if (m == 4) { vec3 c = vec3(sign(p.x) * .80, 1.26, .70), q = normalize(p - c), f = normalize(mira + vec3(sign(p.x) * .10, 0., 0.)), u = normalize(cross(vec3(0., 1., 0.), f)), w = cross(f, u); float A = dot(q, u), B = dot(q, w), r = acos(clamp(dot(q, f), -1., 1.)); float rai = rd(vec3(atan(B, A) * 9., r * 5., 1.));
    a = mix(vec3(1., .74, .16), vec3(.80, .22, .02), smoothstep(.30, .85, r + (rai - .5) * .25)); float pu = smoothstep(.03, -.02, abs(B + .02) - .15 * sqrt(max(0., 1. - A * A * 2.6))) * step(abs(A), .62); em = a * (.55 + .75 * acende) * (1. - pu) * step(r, .95); a = mix(a, vec3(.005), pu); if (r > .95) { a = vec3(.05, .02, .03); em *= 0.; } if (B > mix(.42, -1.1, fecha) + A * sign(p.x) * .42) { a = pele * .7; em = vec3(0.); } rug = .04; cap = 1.7; }
  else if (m == 5) { vec2 e = vec2(.03, 0.); vec2 z = vP.xz; float h = onda(z); n = normalize(vec3((h - onda(z + e.xy)) / e.x, 1., (h - onda(z + e.yx)) / e.x)); float g1 = fb(vec3(z * 2.6, t * .8)), g2 = fb(vec3(z * 6.5 + t * .3, t * 1.4)); n = relevo(n, vP, g1 * .30 + g2 * .07, 1.);
    vec2 d0 = z - vec2(0., -1.1); float r = length(z), R = length(d0), esp = smoothstep(.20, .42, h + (g2 - .5) * .35) * .55; for (int i = 0; i < 8; i++) { float d = length(z - bases[i].xy); esp = max(esp, bases[i].w * smoothstep(bases[i].z + .42, bases[i].z + .02, d + (g2 - .5) * .55)); esp = max(esp, bases[i].w * .6 * smoothstep(.10, .0, abs(d - bases[i].z - .62 - .18 * sin(t * 2. + float(i))) + (g2 - .42) * .3)); }
    esp = max(esp, mar.w * 1.4 * smoothstep(.5, .1, abs(R - mar.z) + (g2 - .5) * .5)); float gi = sin(atan(d0.y, d0.x) * 3. + R * 4. + t * 7.); esp = max(esp, redemo * smoothstep(.35, .9, gi + (g2 - .5) * 1.2) * smoothstep(3.4, .8, R)); esp *= smoothstep(.30, .62, g2 + esp * .35);
    a = mix(fundoM, fundoM * 2.6 + vec3(.0, .05, .06), smoothstep(-.15, .45, h)); em = neon * funda * exp(-dot(d0, d0) / 3.4) * (.55 + .5 * g1) * .8 + fundoM * smoothstep(.1, .5, h) * .8; a = mix(a, vec3(.88, .95, 1.), clamp(esp, 0., 1.)); em *= 1. - esp; rug = mix(.10, .85, clamp(esp, 0., 1.)); vaza = .1; cap = 1.3; opaco = inteira * (1. - smoothstep(3.3, 5.1, r + (g1 - .5) * 1.3)); }` });
