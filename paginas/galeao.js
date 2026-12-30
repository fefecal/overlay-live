/* O galeão em 3D: o navio vem de galeao3d.js; aqui ficam a madeira em tábuas, as velas que abrem e enchem de vento, as flâmulas e as janelas acesas. */
import { cenario } from './tres.js';
export const galeao = cenario({ nome: 'Galeão', dados: () => import('./galeao3d.js'),
  unisV: 'uniform vec3 abre; uniform float sopro;',
  move: `
  if (m == 5) { float yt = b == 1 ? 2.16 : b == 2 ? 2.72 : b == 3 ? 2.34 : b == 4 ? 3.32 : b == 5 ? 2.17 : 2.52, zt = b < 3 ? 1.375 : b < 5 ? .095 : -1.205, o = b < 3 ? abre.x : b < 5 ? abre.y : abre.z, h = yt - q.y; /* recolhida, a vela é um rolo na verga */
    float dob = sin(h * 34.) * .035 * (1. - o); q.y = yt - h * mix(.075, 1., o); q.z = zt + (q.z - zt) * mix(.16, 1., o) * sopro + dob; float f = A * o; q.z += f * (sin(t * 3.1 + vX.x * 2.4 + vX.y * 3.) * .035 + sin(t * 5.3 + vX.y * 6.) * .014); k = normalize(vec3(k.xy * mix(.4, 1., o), k.z)); }
  if (m == 6) { float a = A; q.x += a * sin(t * 6. - a * 6. + vX.y) * .13; q.y += a * sin(t * 4.3 - a * 5.) * .06; k = normalize(vec3(1., 0., -cos(t * 6. - a * 6. + vX.y) * .9 * a)); }`,
  unis: 'uniform vec3 pano, listra, ouro, janela, casco; uniform float acende, imagem;',
  pinta: `
  if (m == 0) { float g = vA; vec3 q = p; float ta = g * 21., li = abs(fract(ta) - .5), id = floor(ta), jun = abs(fract(q.z * 1.1 + rd(vec3(id * 3.7, 1., 2.)) * 5.) - .5); if (abs(n.z) > .8 && q.z < -2.) { ta = q.y * 13.; li = abs(fract(ta) - .5); id = floor(ta); }
    float v1 = rd(vec3(q.z * 3., q.y * 46., q.x * 20. + id * 7.)), v2 = rd(vec3(q.z * 9., q.y * 90., id)); a = mix(vec3(.20, .095, .045), vec3(.44, .235, .11), v1 * .6 + v2 * .25 + rd(vec3(id * 5.3, 3., 1.)) * .35); a *= mix(.42, 1., smoothstep(.5, .40, li)) * mix(.6, 1., smoothstep(.5, .488, jun));
    float faixa = smoothstep(.655, .67, g) * smoothstep(.805, .79, g) * step(abs(n.z), .8); a = mix(a, casco * mix(.75, 1.1, v1), faixa * .92); a = mix(a, vec3(.09, .06, .05), smoothstep(.40, .36, g) * .75); n = normalize(n + (vec3(v1, v2, .5) - .5) * .22); rug = .42; }
  else if (m == 1) { float ta = p.x * 11., v1 = rd(vec3(p.z * 4., p.x * 40., p.y * 9.)); a = mix(vec3(.34, .20, .10), vec3(.62, .42, .23), v1) * mix(.5, 1., smoothstep(.5, .42, abs(fract(ta) - .5))); rug = .6; }
  else if (m == 2) { a = ouro; met = 1.; rug = .20; n = normalize(n + (vec3(rd(p * 34.), rd(p * 34. + 5.), rd(p * 34. + 9.)) - .5) * .10); }
  else if (m == 3) { float v1 = rd(vec3(p.x * 40., p.y * 5., p.z * 40.)); a = mix(vec3(.30, .16, .08), vec3(.52, .31, .16), v1); rug = .4; }
  else if (m == 4) { a = vec3(.2, .1, .04); em = janela * acende * (.80 + .20 * sin(t * 7. + p.x * 9. + p.y * 5.)) * (1.15 + .5 * smoothstep(.5, 1., vA)); rug = .1; }
  else if (m == 5) { float mw = vB == 1 ? 1.06 : vB == 3 ? 1.19 : vB == 5 ? .85 : .75, yc = vB == 1 ? 1.50 : vB == 3 ? 1.47 : 0., s = abs(fract(p.x * 4.2 + .5) - .5); a = pano * mix(.90, 1.04, rd(vec3(p.x * 9., p.y * 4., 1.))); a *= mix(.80, 1., smoothstep(.0, .035, s)); a = mix(a, listra, (vB == 2 || vB == 4 || vB == 6 ? smoothstep(.0, .02, sin(p.x * 13.2 + 1.57)) : smoothstep(mw * .80, mw * .83, abs(p.x)) * smoothstep(mw * .93, mw * .90, abs(p.x))) * .88);
    if (yc > 0.) { vec2 w = vec2(p.x, p.y - yc) / (vB == 1 ? 1.36 : 1.56) * (gl_FrontFacing ? 1. : 1.) + .5; vec4 im = texture(foto, w) * step(abs(w.x - .5), .5) * step(abs(w.y - .5), .5); float so = texture(foto, w + vec2(-.012, .016), 3.).a; a *= 1. - .35 * so * imagem; a = mix(a, pow(im.rgb, vec3(1.35)) * .95, im.a * imagem); em = pow(im.rgb, vec3(1.4)) * .22 * im.a * imagem; }
    rug = .8; vaza = .55; cap = .3; }
  else if (m == 6) { a = mix(listra, ouro, smoothstep(.02, .0, abs(vA - .22) - .06)); rug = .7; vaza = .5; }
  else if (m == 7) { a = vec3(.16, .11, .07); rug = .8; } else { a = vec3(.03, .02, .02); rug = .7; }` });
