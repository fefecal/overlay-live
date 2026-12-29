/* A coroa do primeiro lugar: ouro com volume, bolas nas pontas, três pedras na base e um brilho que pisca devagar. */
const no = (t, a, ...f) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
const grad = (tipo, id, a, ...cores) => no(tipo, { id, ...a }, ...cores.map(([offset, c]) => no('stop', { offset, 'stop-color': c })));
const CORPO = 'M19 68C15 52 9 40 8 27C17 39 27 45 35 42C39 34 37 25 36 18C44 29 52 30 60 9C68 30 76 29 84 18C83 25 81 34 85 42C93 45 103 39 112 27C111 40 105 52 101 68Q60 79 19 68Z';
const BORDA = '#7c3a03';
export const coroa = classe => {
  const linha = { stroke: BORDA, 'stroke-width': 2.2, 'stroke-linejoin': 'round' };
  const bola = (cx, cy, r) => [no('circle', { cx, cy, r, fill: 'url(#cr-bola)', ...linha }), no('circle', { cx: cx - r * .32, cy: cy - r * .34, r: r * .26, fill: '#fffbe6' })];
  const pedra = (cx, cy, rx, ry, id) => [no('ellipse', { cx, cy, rx: rx + 2.4, ry: ry + 2.4, fill: 'url(#cr-aro)', stroke: BORDA, 'stroke-width': 1.4 }), no('ellipse', { cx, cy, rx, ry, fill: `url(#${id})` }), no('ellipse', { cx: cx - rx * .3, cy: cy - ry * .38, rx: rx * .34, ry: ry * .26, fill: '#fff', opacity: .9 })];
  return no('svg', { viewBox: '-2 -4 124 100', class: classe },
    no('defs', {},
      grad('linearGradient', 'cr-ouro', { x1: 0, y1: 0, x2: 0, y2: 1 }, [0, '#fff3a6'], [.4, '#ffcb2b'], [.75, '#f29407'], [1, '#c96a02']),
      grad('linearGradient', 'cr-aro', { x1: 0, y1: 0, x2: 0, y2: 1 }, [0, '#fff8c4'], [.5, '#ffc21f'], [1, '#d97c03']),
      grad('radialGradient', 'cr-bola', { cx: .38, cy: .32, r: .75 }, [0, '#fff6b8'], [.5, '#ffc522'], [1, '#c26503']),
      grad('radialGradient', 'cr-rubi', { cx: .4, cy: .35, r: .8 }, [0, '#ff9aa8'], [.45, '#ec1845'], [1, '#85052a']),
      grad('radialGradient', 'cr-esm', { cx: .4, cy: .35, r: .8 }, [0, '#b4ffe4'], [.45, '#10c58c'], [1, '#046048']),
      grad('radialGradient', 'cr-saf', { cx: .4, cy: .35, r: .8 }, [0, '#b9e2ff'], [.45, '#1b86f0'], [1, '#0a2f8c'])),
    no('path', { d: CORPO, fill: 'url(#cr-ouro)', ...linha }),
    /* faces claras à esquerda de cada ponta dão o volume */
    no('path', { d: 'M60 13C54 29 46 33 40 29C45 40 52 52 58 68L60 68ZM12 33C14 46 19 56 23 66L34 68C27 55 20 46 12 33Z', fill: '#fff7c2', opacity: .55 }),
    no('path', { d: 'M60 13C66 29 74 33 80 29C75 40 68 52 62 68L60 68Z', fill: '#b85a02', opacity: .28 }),
    no('path', { d: 'M17 66Q60 78 103 66L101 83Q60 96 19 83Z', fill: 'url(#cr-aro)', ...linha }),
    no('path', { d: 'M20 70Q60 81 100 70', fill: 'none', stroke: '#fffbe0', 'stroke-width': 2, 'stroke-linecap': 'round', opacity: .85 }),
    no('path', { d: 'M21 80Q60 91 99 80', fill: 'none', stroke: '#a85303', 'stroke-width': 1.6, 'stroke-linecap': 'round', opacity: .7 }),
    ...bola(8, 25, 6.2), ...bola(36, 15, 5.6), ...bola(60, 7, 7.4), ...bola(84, 15, 5.6), ...bola(112, 25, 6.2),
    ...pedra(36, 78, 4.6, 5.2, 'cr-esm'), ...pedra(60, 80, 7, 7.6, 'cr-rubi'), ...pedra(84, 78, 4.6, 5.2, 'cr-saf'),
    no('path', { class: 'cr-luz', d: 'M92 30l2.6 7.400 7.400 2.600-7.400 2.600-2.600 7.400-2.600-7.400-7.400-2.600 7.400-2.600Z', fill: '#fff' }));
};
