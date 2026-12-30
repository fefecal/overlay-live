/* O diamante em 3D: a pedra é feita só de planos, e o shader segue a luz por dentro dela, com reflexo, refração e as cores que se separam na saída. O anel vem de anel3d.js. */
import { cenario } from './tres.js';
const G = Math.PI / 180, vira = (az, inc, y = 1) => [Math.sin(inc) * Math.cos(az), Math.cos(inc) * y, Math.sin(inc) * Math.sin(az)], por = (n, p) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
/* cada faceta: direção, distância e a leva em que é cortada. Proporções do brilhante redondo */
export const FACETAS = (() => {
  const l = [], poe = (leva, n, p, i, k) => l.push({ n, d: por(n, p), leva, i, k }), mesa = .315, rm = .55;
  for (let i = 0; i < 8; i++) { const a = i * 45 * G; poe(0, vira(a, 41 * G, -1), [Math.cos(a), -.025, Math.sin(a)], i, 8); }
  for (let i = 0; i < 16; i++) { const a = (i + .5) * 22.5 * G; poe(1, vira(a, 42.3 * G, -1), [Math.cos(a) * .992, -.025, Math.sin(a) * .992], i, 16); }
  for (let i = 0; i < 16; i++) { const a = (i + .5) * 22.5 * G; poe(1, [Math.cos(a), 0, Math.sin(a)], [Math.cos(a) * .985, 0, Math.sin(a) * .985], i, 16); }
  for (let i = 0; i < 8; i++) { const a = i * 45 * G; poe(2, vira(a, 34.5 * G), [Math.cos(a) * 1.0, .02, Math.sin(a) * 1.0], i, 8); }
  for (let i = 0; i < 16; i++) { const a = (i + .5) * 22.5 * G; poe(3, vira(a, 40.5 * G), [Math.cos(a) * .985, .022, Math.sin(a) * .985], i, 16); }
  for (let i = 0; i < 8; i++) { const a = (i + .5) * 45 * G; poe(3, vira(a, 22 * G), [Math.cos(a) * rm * .945, mesa, Math.sin(a) * rm * .945], i, 8); }
  poe(4, [0, 1, 0], [0, mesa, 0], 0, 1); return l;
})();
/* a pedra bruta: planos tortos em volta de tudo */
export const BRUTA = (() => { const l = []; for (let i = 0; i < 15; i++) { const y = 1 - (i + .5) / 15 * 2, a = i * 2.39996 + .4, r = Math.sqrt(1 - y * y), z = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1; l.push({ n: [r * Math.cos(a), y, r * Math.sin(a)], d: 1.03 + .16 * z - .12 * Math.abs(y) }); } return l; })();
export const NPL = FACETAS.length + BRUTA.length;
export const diamante = cenario({ nome: 'Diamante', dados: () => import('./anel3d.js'),
  unis: `uniform mat4 V, GR; uniform vec4 gp, pl[${NPL}]; uniform float np, brilhoG, corteY; uniform vec3 ouro, tc1, tc2;
vec3 est(vec3 d){ d = normalize(d); float az = atan(d.z, d.x), el = d.y; vec3 c = mix(vec3(.05, .055, .08), vec3(.30, .34, .44), smoothstep(-.6, 1., el)); float fx = smoothstep(.55, .75, sin(az * 3. + .7)) * smoothstep(-.35, -.05, el) * smoothstep(.75, .45, el); c += vec3(1.9, 1.95, 2.1) * fx; c += vec3(3.4, 3.3, 3.1) * smoothstep(.80, .88, el); c += tc1 * 1.5 * smoothstep(.5, .9, sin(az * 2. - 1.1)) * smoothstep(.1, -.35, el); c += tc2 * 1.1 * smoothstep(.55, .9, sin(az * 5. + 2.)) * smoothstep(-.2, .5, el) * smoothstep(.9, .6, el); c += vec3(5.) * smoothstep(.982, .992, dot(d, normalize(vec3(-.45, .62, .64)))) ; return c * smoothstep(-1.15, -.55, el); }`,
  pinta: `gl_FragDepth = gl_FragCoord.z;
  if (m == 0) { if (gl_FrontFacing) discard; mat3 G = mat3(GR), Gi = transpose(G); vec3 ro = Gi * (olho - gp.xyz) / gp.w, rq = normalize(Gi * (vP - olho)); int N = int(np); float tn = -1e6, tf = 1e6, bt = 0.; vec3 nn = vec3(0.);
    for (int i = 0; i < N; i++) { vec4 q = pl[i]; float dn = dot(rq, q.xyz), h = q.w - dot(ro, q.xyz); if (abs(dn) < 1e-6) { if (h < 0.) discard; continue; } float z = h / dn; if (dn < 0.) { if (z > tn) { tn = z; nn = q.xyz; bt = step(${FACETAS.length}. - .5, float(i)); } } else tf = min(tf, z); }
    if (tn > tf || tn < 0.) discard; vec3 po = ro + rq * tn, pw = G * po * gp.w + gp.xyz; vec4 cl = V * vec4(pw, 1.); gl_FragDepth = clamp(cl.z / cl.w * .5 + .5, 0., 1.); vec3 col, wn = G * nn, wd = G * rq;
    if (bt > .5) { /* casca bruta: fosca, com a luz presa dentro */ float z = fb(po * 3.2), z2 = fb(po * 13. + 4.); vec3 k = normalize(wn + G * (vec3(z, rd(po * 9.), z2) - .45) * .5); float df = max(dot(k, L), 0.), fr = pow(1. - max(dot(k, -wd), 0.), 3.); col = mix(vec3(.50, .52, .58), vec3(.72, .74, .80), z) * (.30 + .85 * df) + est(reflect(wd, k)) * (.07 + .35 * fr); float fundo = smoothstep(.35, .75, fb(po * 2.6 + 9.)); col += tc1 * (.25 + brilhoG) * fundo * (1. - fr); }
    else { float r0 = .172, cs = max(dot(-rq, nn), 0.), F = r0 + (1. - r0) * pow(1. - cs, 5.); col = est(reflect(wd, wn)) * F; vec3 d = refract(rq, nn, 1. / 2.42), p = po; float re = 1. - F;
      for (int b = 0; b < 6; b++) { float t1 = 1e6; vec3 n2 = vec3(0.); float br = 0.; for (int i = 0; i < N; i++) { vec4 q = pl[i]; float dn = dot(d, q.xyz); if (dn > 1e-5) { float z = (q.w - dot(p, q.xyz)) / dn; if (z < t1) { t1 = z; n2 = q.xyz; br = step(${FACETAS.length}. - .5, float(i)); } } } p += d * max(t1, 0.); if (br > .5) { col += re * (tc1 * (.30 + brilhoG) + .22) * (.6 + .5 * fb(p * 5.)); re = 0.; break; }
        vec3 og = refract(d, -n2, 2.42); if (dot(og, og) > .1) { float c2 = dot(og, n2), f2 = r0 + (1. - r0) * pow(1. - c2, 5.); vec3 oR = refract(d, -n2, 2.33), oB = refract(d, -n2, 2.52); if (dot(oB, oB) < .1) oB = og; if (dot(oR, oR) < .1) oR = og; col += re * (1. - f2) * vec3(est(G * oR).r, est(G * og).g, est(G * oB).b) * 1.12; re *= f2; if (re < .03) break; } d = reflect(d, n2); }
      col += re * vec3(.10, .11, .15) + tc1 * brilhoG * .35; }
    float lin = smoothstep(.035, .0, abs(po.y - corteY)) * step(-1.5, corteY); col += (tc1 * 2. + 1.4) * lin; a = vec3(0.); rug = 1.; cap = 0.; ao = 1.; vaza = 0.; em = col; n = wn; }
  else if (m == 1) { a = ouro; met = 1.; rug = .13; n = normalize(n + (vec3(rd(p * 30.), rd(p * 30. + 5.), .5) - .5) * .03); }
  else { vec3 k = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(k, v) < 0.) k = -k; n = k; vec3 r1 = refract(-v, k, .41), r2 = reflect(r1, normalize(vec3(sin(vA * 40.), .8, cos(vA * 31.)))); a = vec3(0.); em = est(reflect(-v, k)) * .30 + est(r2) * .55 + .10; rug = 1.; cap = 0.; }` });
