/* O supercarro em 3D: a malha vem de carro3d.js; aqui ficam a pintura envernizada, os vidros, as luzes e o piso que reflete. */
import { cenario } from './tres.js';
import { cartao, pintaCartao } from './formas3d.js';
export const carro = cenario({ nome: 'Supercarro', dados: () => import('./carro3d.js'), gera: () => ({ cartao: cartao(10) }),
  unisV: '',
  unis: 'uniform vec3 tinta, neon; uniform float farol, freio, piso, reflexo, gira, opacoP, brilhoF;',
  pinta: `
  if (m == 10) { ${pintaCartao} }
  if (m == 9) { vec2 w = vP.xz; float r = length(w), an = atan(w.x, w.y); float varre = smoothstep(0., .06, piso - abs(an) / 3.1416 * .94), anel = (smoothstep(.055, .02, abs(r - 3.05)) + .55 * smoothstep(.03, .01, abs(r - 2.84)) * step(.32, abs(fract(an * 3.8197 + gira) - .5)) + .35 * smoothstep(.02, .006, abs(r - 3.24))) * varre, hal = exp(-abs(r - 3.05) * 2.6) * .34 * varre, borda = smoothstep(4.6, 2.6, r), gr = smoothstep(.485, .5, max(abs(fract(w.x * 1.1) - .5), abs(fract(w.y * 1.1) - .5))) * .5; float so = sombra(vec3(0., 1., 0.)); vec3 k = neon * (anel * 1.5 + hal) + neon * gr * .10 * borda * piso; float al = clamp((.80 + .15 * (1. - so)) * borda * opacoP + anel * .8, 0., 1.); cor = vec4(k * opacoP + vec3(.010, .012, .020) * al, al); return; }
  if (m == 0) { a = tinta * mix(.70, 1.05, smoothstep(-.2, .9, n.y)); float fl = rd(p * 260.); a *= .94 + .12 * fl; rug = .05; cap = 1.9; met = .28; vaza = .10;
    if (abs(p.x) > .66 && p.y < .70) { vec2 q = vec2(p.z - .02 + (p.y - .45) * .35, p.y - .44); float d = length(max(abs(q) - vec2(.60, .22) + .06, 0.)) - .06, l = smoothstep(.010, .003, abs(d)); a *= 1. - .8 * l; cap *= 1. - l; float m2 = smoothstep(.004, .0, abs(p.y - .585 - (p.z + .3) * .02) - .012) * step(abs(p.z + .42), .07); a = mix(a, vec3(.02), m2); }
    float cen = abs(p.x); if (p.y > .30 && p.z > .95 && cen > .30 && cen < .325 && p.z < 2.0) a *= .35; }
  else if (m == 1) { float tr = step(.5, fract((p.x + p.y) * 26.)) * step(.5, fract((p.z - p.y) * 26.)) + step(.5, fract((p.x + p.y) * 26. + .5)) * step(.5, fract((p.z - p.y) * 26. + .5)); a = mix(vec3(.014), vec3(.034), tr); rug = .40; cap = .35; }
  else if (m == 2) { a = vec3(.010, .014, .020); rug = .03; cap = 2.2; float lado = vA, z = p.z, y = p.y; bool pil = lado > .74 && lado < .86 && z > -.30 && y > .60, tras = z < -.98, teto = y > 1.035 && z < .28; float ja = abs(z + .42 + (y - .8) * .5); if (lado > .80 && y > .58 && ja < .035) pil = true; if (pil) { a = vec3(.02); rug = .12; cap = 1.4; } if (tras) { a = tinta * .85; rug = .06; cap = 1.7; float rip = fract((z + 2.) * 9.); if (lado < .62 && z > -1.75) { a = mix(vec3(.02), a, step(.55, rip)); n = normalize(n + vec3(0., 0., (rip - .5) * .9)); } } else if (teto) { a = tinta * .9; cap = 1.9; rug = .05; if (lado < .16) a = vec3(.03); } }
  else if (m == 3) { a = vec3(.72, .74, .80); met = 1.; rug = .16; }
  else if (m == 4) { a = vec3(.6); em = vec3(1., 1.02, 1.12) * farol * 1.9; rug = .05; }
  else if (m == 5) { a = vec3(.30, .01, .01); em = vec3(1., .05, .03) * (.35 + 1.3 * freio) * step(.02, farol + freio); rug = .1; }
  else if (m == 6) { a = vec3(.022); rug = .75; cap = .4; }
  else if (m == 7) { a = vec3(.85, .10, .04); rug = .25; }
  else if (m == 8) { a = vec3(.42); met = .8; rug = .35; }
  if (reflexo > .5) { a *= .5; cap *= .4; em *= .6; }` });
