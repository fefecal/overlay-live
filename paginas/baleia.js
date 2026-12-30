/* A baleia em 3D: a malha vem de baleia3d.js; aqui ficam a coluna que ondula, as nadadeiras, os sulcos do papo e a noite estrelada na pele. */
import { cenario } from './tres.js';
import { malha, cartao, pintaCartao, RELEVO } from './formas3d.js';
/* a mesma conta do shader: onde um ponto do corpo vai parar com a coluna dobrada */
export function coluna(p, [arco, bate, fase, lado]) { const N = 14, h = p[2] / N; let y = 0, z = 0, x = 0, a = 0, b = 0; for (let i = 0; i < N; i++) { const s = (i + .5) * h, w = Math.min(1, Math.max(0, (.9 - s) / 4.1)), q = w * w * (3 - 2 * w); a = arco * s * .30 + bate * q * Math.sin(fase + s * .95); b = lado * s * .22; y += Math.sin(a) * h; x += Math.sin(b) * h; z += Math.cos(a) * h; } const c = Math.cos(a), k = Math.sin(a); return [p[0] + x, y + c * p[1], z - k * p[1]]; }
export const baleia = cenario({ nome: 'Baleia', dados: () => import('./baleia3d.js'), gera: () => ({ cartao: cartao(6) }),
  unisV: 'uniform vec4 col; uniform vec4 nada; uniform vec2 rabo;',
  move: `
  if (b == 2) { float s = vX.x < 0. ? -1. : 1.; q.x *= s; k.x *= s; float u = clamp((q.x - .62) / 2.4, 0., 1.), a = nada.x + (s < 0. ? nada.w : 0.) + nada.y * u * u; vec3 J = vec3(.62, -.44, 1.); mat3 r = gy(nada.z) * gz(a) * gx(-.25 + nada.y * u * .6); q = r * (q - J) + J; k = r * k; q.x *= s; k.x *= s; }
  if (b > 0) { float zz = b == 2 ? 1. : q.z, h = zz / 14., a = 0., l = 0.; vec3 o = vec3(0.); for (int i = 0; i < 14; i++) { float s = (float(i) + .5) * h, w = smoothstep(.9, -3.2, s); a = col.x * s * .30 + col.y * w * sin(col.z + s * .95) + rabo.x * smoothstep(-2.6, -3.3, s); l = col.w * s * .22; o += vec3(sin(l), sin(a), cos(a)) * h; } mat3 r = gy(l) * gx(-a) * gz(rabo.y * smoothstep(.6, -3.6, zz)); q = o + r * vec3(q.xy, q.z - zz); k = r * k; }`,
  unis: `uniform vec3 pele, ventre, neon, astro; uniform float acende, brilhoF, corta; vec3 ceu(vec3 d, float r); ${RELEVO}
vec2 estrelas(vec3 q, float n){ vec3 c = floor(q * n), f = fract(q * n); float a = fract(sin(dot(c, vec3(12.98, 78.23, 37.71))) * 43758.5); vec3 o = .25 + .5 * fract(vec3(a * 17.3, a * 91.7, a * 53.1)); return vec2(step(.70, a) * smoothstep(.13 + .10 * fract(a * 7.), .0, length(f - o)), fract(a * 131.)); }`,
  pinta: `
  if (m == 6) { if (vP.y < corta) discard; ${pintaCartao} }
  if (m == 2) { a = vec3(.012); rug = .03; cap = 2.2; em = neon * .10; }
  else if (m == 1) { a = pele * .12; rug = .5; cap = .4; }
  else { float g = fb(p * 3.1), h = fb(p * 9.), lim = vA + (g - .5) * .55; float cos_ = smoothstep(.40, .62, lim); a = mix(ventre * (.72 + .4 * g), pele * (.75 + .6 * h), cos_);
    /* sulcos do papo, do queixo ao umbigo */
    if (m == 0) { float an = atan(p.x, -p.y - .02), fx = smoothstep(-.6, .1, p.z) * smoothstep(2.93, 2.6, p.z) * smoothstep(1.62, 1.15, abs(an)) * step(p.y, .05), s = abs(fract(an * 8.2 + .5) - .5) * 2.; float v = smoothstep(.0, .42, s); vec3 ta = relevo(n, vP, an, 1.) - n; float dv = (fract(an * 8.2 + .5) - .5) * 2.; n = normalize(n + normalize(ta + 1e-5) * sign(dv) * -1. * smoothstep(.55, .05, abs(dv)) * smoothstep(.0, .06, abs(dv)) * .75 * fx); a *= mix(1., mix(.34, 1.04, v), fx); }
    a = mix(a, vec3(.55, .58, .60), smoothstep(.70, .76, rd(p * 13.)) * .35 * smoothstep(1.4, 2.6, p.z)); /* cracas */ a *= mix(1., .55, smoothstep(.018, .0, abs(fb(p * vec3(1.3, 4., .8) + 5.) - .5)) * (m == 0 ? .5 : .12));
    n = relevo(n, vP, g * .5 + h * .22, .035); rug = .22; vaza = .26; cap = 1.35;
    vec2 e1 = estrelas(p, 5.2), e2 = estrelas(p + 3.7, 9.5); float via = smoothstep(.50, .78, fb(p * vec3(1.5, 1.5, .8) + vec3(0., 0., t * .05))); em = (neon * e1.x * 1.5 * (.55 + .45 * sin(t * 3. + e1.y * 40.)) + astro * e2.x * .9 * (.6 + .4 * sin(t * 4. + e2.y * 50.)) + mix(neon, astro, h) * via * .34) * cos_ * acende; }
  opaco = smoothstep(corta - .30, corta + .30, vP.y); if (opaco < .01) discard; /* o que está debaixo das nuvens não aparece */` });
