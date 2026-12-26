import { h, num, txt, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, R, lim, mola, sai3, vai } from '../emocao.js';
import { pulo } from '../jogada.js';
import { insignia, degrau, desenharCoracao, corDaFace, FACES, DEGRAUS } from '../insignia.js';
import * as Som from '../som-cena.js';
/* Clube de fãs. Quem sobe vê o coração antigo bater cada vez mais forte, rachar e estourar, e o novo nascer dos pedaços.
   "Coração do clube" fica na tela: as fotos dos fãs correm pelo contorno e o miolo bate com o total. */
const M = 150, T = { subiu: [760, 640], faixa: [760, 300], membros: [780, 240], coracao: [640, 690] }, CENA = o => o.formato !== 'membros' && o.formato !== 'coracao';
const LUGAR = { subiu: [380, 262, 128], faixa: [622, 158, 78] }, QUEBRA = 1.55, FIM = [6.2, 7.6], BATE = [.55, .85, 1.08, 1.26, 1.4];
const RACHAS = [[[-.05, -.62], [.1, -.3], [-.12, -.05], [.08, .3], [-.02, .95]], [[.1, -.3], [.45, -.42], [.72, -.2]], [[-.12, -.05], [-.5, -.1], [-.8, -.35]], [[.08, .3], [.42, .2], [.6, .1]], [[-.12, -.05], [-.38, .28]]];
export default {
  nome: 'Clube de fãs', grupo: 'Rankings', tamanho: ({ o }) => T[o.formato] || T.subiu, usa: ['clube', 'toca'], resumo: 'O coração do clube quebra e renasce quando um fã sobe de nível, ou bate na tela com as fotos de todos.',
  estilos: estilos(), testes: ['Subiu de nível', 'Entrou no clube', 'Mudou de coração'],
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['subiu', 'Subiu de nível, no palco'], ['faixa', 'Subiu de nível, em faixa'], ['coracao', 'Coração do clube'], ['membros', 'Membros passando']], padrao: 'subiu', refaz: true }, { id: 'frase', nome: 'Subiu: o que dizer', tipo: 'texto', padrao: 'subiu no clube' }, { id: 'entrou', nome: 'Entrou: o que dizer', tipo: 'texto', padrao: 'entrou para o clube' },
    { id: 'nivel', nome: 'Só a partir do nível (0 = todos)', tipo: 'numero', min: 0, padrao: 0 }, { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Clube de fãs' }, { id: 'troca', nome: 'Membros: trocar a cada', tipo: 'faixa', min: 4, max: 30, padrao: 8, unidade: ' s' }, { id: 'som', nome: 'Som', tipo: 'liga', padrao: true },
  ],
  criar({ o }) {
    const [w, a] = T[o.formato] || T.subiu, cena = CENA(o), placa = () => h('div.placa-c.caixa', null, h('span.cara'), h('div.quem', null, h('b.nome.corta'), h('span.dito.corta')), h('b.grau'));
    const n = o.formato === 'membros' ? h('div.clube.membros.caixa', null, h('div.cab', null, h('b.tit.corta'), h('span.total')), h('ol')) : o.formato === 'coracao' ? h('div.clube.coracao', null, h('div.volta'), h('div.miolo'), h('div.legenda.caixa', null, h('b.tit.corta'), h('span.total.corta'))) : h('div.clube.subiu.f-' + (o.formato === 'faixa' ? 'faixa' : 'palco'), { hidden: true }, placa());
    n._t = new Tela(w + 2 * M, a + 2 * M, cena ? (g, dt) => this.quadro(n, g, dt) : undefined); n._t.borda = 90; n._t.escala(.8); n._t.el.className = 'fogo'; n.append(n._t.el); n._fila = []; n._i = 0; n._s = 0; return n;
  },
  pintar(n, c) {
    const { o, estado } = c, cl = estado.clube || {}, l = cl.membros || []; if (CENA(o)) return; const total = cl.total ?? l.length, fas = `${num(total)} ${total === 1 ? 'fã' : 'fãs'}`; txt(n, '.tit', o.titulo);
    if (o.formato === 'coracao') {
      if (!n._festa) txt(n, '.total', fas); const topo = l[0]?.nivel || 1, k = topo + '/' + total; if (n._m !== k) { n._m = k; const m = document.createElement('canvas'); m.width = 520; m.height = 400; desenharCoracao(m.getContext('2d'), 260, 222, 100, topo, { numero: total }); n.querySelector('.miolo').replaceChildren(m); }
      const v = l.slice(0, 12), q = Math.max(6, v.length), ch = v.map(x => x.nome + x.nivel).join(); if (n._k !== ch) { n._k = ch; n.querySelector('.volta').replaceChildren(...v.map((x, i) => { const e = h('span.fa.d' + degrau(x.nivel), { style: `--onde:${-i / q * 36}s;--anel:${DEGRAUS[degrau(x.nivel)][1]}` }, h('span.cara')); e._n = x.nome; trocarFoto(e, '.cara', x); return e; })); } return;
    }
    const por = 4, pg = Math.max(1, Math.ceil(l.length / por)); n._i %= pg; txt(n, '.total', fas); const v = l.slice(n._i * por, n._i * por + por), k = v.map(x => x.nome + x.nivel).join() + n._i; if (n._k === k) return; const novo = n._k !== undefined; n._k = k;
    n.querySelector('ol').replaceChildren(...v.map((x, i) => { const li = h('li', { style: `--i:${i};--anel:${DEGRAUS[degrau(x.nivel)][1]}` }, h('span.rosto-c', null, h('span.cara'), insignia(x.nivel)), h('span.nome.corta', null, x.nome)); trocarFoto(li, '.cara', x); if (novo) li.animate([{ transform: 'translateY(70px) scale(.3) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.08) rotate(3deg)', opacity: 1, offset: .65 }, { transform: 'none' }], { duration: 560, delay: i * 95, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1)' }); return li; }));
  },
  evento(n, c, e) {
    if (e.tipo !== 'clube') return; e = { ...e, nivel: e.clube }; if (c.o.formato === 'coracao') return this.bateu(n, c, e); if (c.o.formato === 'membros') { n._k = n._k && n._k + ' '; return this.pintar(n, c); }
    if (c.o.nivel && e.nivel < c.o.nivel) return; n._fila.push(e); if (n._fila.length > 12) n._fila.shift(); if (!n._e) this.proximo(n, c);
  },
  /* coração do clube: quem subiu sai da volta, entra no miolo e o coração responde */
  bateu(n, c, e) {
    const { o } = c, t = n._t, C = [o.cor, o.cor2, '#ffffff'], x = M + 320, y = M + 290, f = h('span.salta', null, h('span.cara')); this.pintar(n, c); trocarFoto(f, '.cara', e); n.append(f); f.animate([{ transform: 'translate(0,330px) scale(.3)', opacity: 0 }, { transform: 'translate(0,60px) scale(1.5)', opacity: 1, offset: .4 }, { transform: 'translate(0,20px) scale(1.4)', offset: .7 }, { transform: 'none', opacity: 0, scale: .2 }], { duration: 1100, easing: 'ease-in-out' }).onfinish = () => { f.remove(); if (t.fim) return; pulo(n.querySelector('.miolo'), 1.5, 700); t.anel(x, y, 380, o.cor, 26, .9); t.anel(x, y, 260, '#ffffff', 10, .7, .1); t.estouro(x, y, 44, C, 900); t.papeis(x, y, 50, C, 900, 2); t.clarao = .6; t.cx = x; t.cy = y; t.corClarao = o.cor; t.rodar(); this.som(c, S => S.impacto(4)); };
    n._festa = 1; txt(n, '.tit', e.nome); txt(n, '.total', e.entrou ? o.entrou : `${o.frase}, nível ${e.nivel}`); pulo(n.querySelector('.legenda'), 1.1); clearTimeout(n._x); n._x = setTimeout(() => { n._festa = 0; this.pintar(n, c); }, 5200);
  },
  som(c, f) { if (!c.toca || !c.o.som) return; Som.saida.volume = c.toca / 150; f(Som); },
  proximo(n, c) {
    const e = n._fila.shift(); n._e = null; if (!e) { n.hidden = true; return; } const { o } = c, d = degrau(e.nivel), grande = !e.entrou && d > degrau(e.nivel - 1); n._e = { ...e, c, t: 0, d, grande, dura: FIM[grande ? 1 : 0], batidas: 0, cacos: [], lugar: LUGAR[o.formato] || LUGAR.subiu };
    trocarFoto(n, '.cara', e); txt(n, '.nome', e.nome); txt(n, '.dito', e.entrou ? o.entrou : o.frase); txt(n, '.grau', grande ? DEGRAUS[d][0] : `Nível ${e.nivel}`); n.style.setProperty('--grau', DEGRAUS[d][1]); n.hidden = false; n.classList.remove('sai', 'abre'); n.offsetWidth; if (n.classList.contains('f-faixa')) n.classList.add('abre'); this.som(c, S => S.subida(QUEBRA, grande ? 5 : 3)); n._t.p = []; n._t.rodar();
  },
  quadro(n, g, dt) {
    const e = n._e, t = n._t; if (!e) return false; e.t += dt; const s = e.t, { o } = e.c, [lx, ly, r] = e.lugar, x = lx + M, y = ly + M, [, claro, escuro, metal] = DEGRAUS[e.d], C = [claro, metal, '#ffffff'], sai = vai(s, e.dura - .45, e.dura);
    if (s >= e.dura) { this.proximo(n, e.c); return !!n._e; } if (sai && !e.saiu) { e.saiu = 1; n.classList.add('sai'); }
    if (s < QUEBRA) {
      const q = s / QUEBRA, antes = e.entrou ? 0 : e.nivel - 1; let b = 0; BATE.forEach((h, i) => { if (s > h) { b = Math.max(0, 1 - (s - h) / .2) * (.12 + i * .045); if (e.batidas <= i) { e.batidas = i + 1; t.anel(x, y, r * (1.7 + i * .22), claro, 7 + i * 3, .5); if (antes) { t.estouro(x + R(-r, r) * .5, y + R(-r, r) * .4, 4 + i * 2, C, 300 + i * 70); this.som(e.c, S => S.passo(i * 2)); } } } }); if (!e.puxou) { e.puxou = 1; t.suga(x, y, e.grande ? 90 : 46, C, r * 3.4, QUEBRA * .95); }
      t.brilho(x, y, r * (1.6 + q * 1.5), claro, .2 + q * .65); const tr = q ** 3 * 9;
      if (antes) { desenharCoracao(g, x + R(-tr, tr), y + R(-tr, tr), r * mola(vai(s, 0, .5)) * (1 + b), antes, { bate: Math.sin(s * 9) }); /* rachaduras com luz por dentro */
        if (s > BATE[0]) { g.save(); g.translate(x, y); g.scale(r, r); g.lineJoin = 'round'; g.lineCap = 'round'; const ate = vai(s, BATE[0], QUEBRA - .05) * RACHAS.length; RACHAS.forEach((l, i) => { const p = lim(ate - i * .8) * (l.length - 1); if (p <= 0) return; const faz = () => { g.beginPath(); l.forEach(([a, b], j) => { if (j > p + 1) return; const k = lim(p - j + 1), [u, v] = l[Math.max(0, j - 1)]; j ? g.lineTo(u + (a - u) * k, v + (b - v) * k) : g.moveTo(a, b); }); g.stroke(); }; g.strokeStyle = '#1b0610'; g.lineWidth = .085; faz(); g.strokeStyle = '#fffbe0'; g.lineWidth = .035 + q * .03; faz(); }); g.restore(); }
      } else { /* primeira vez: a luz escreve o coração */ const k = sai3(q); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; for (const [cor, w] of [[claro, 16], ['#ffffff', 5]]) for (const lado of [-1, 1]) { g.beginPath(); for (let i = 0; i <= 44 * k; i++) { const a = i / 44 * 3.1416, px = x + lado * Math.sin(a) ** 3 * r * 1.06, py = y - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16.5 * r * 1.06; i ? g.lineTo(px, py) : g.moveTo(px, py); if (i + 1 > 44 * k && cor === claro && R() < .7) t.por({ x: px, y: py, vx: R(-90, 90), vy: R(-90, 90), cor: metal, luz: 1, r: R(8, 20), v: .5, encolhe: 1 }); } g.strokeStyle = cor; g.lineWidth = w; g.stroke(); } g.restore(); }
      return true;
    }
    if (!e.quebrou) {
      e.quebrou = 1; n.classList.add('abre'); if (!e.entrou) { const v = degrau(e.nivel - 1); e.cacos = FACES.map(f => { const a = Math.atan2(f.y, f.x) + R(-.35, .35), k = R(320, 860) * (e.grande ? 1.2 : 1); return { p: f.p.map(([a, b]) => [(a - f.x) * r, (b - f.y) * r]), x: x + f.x * r, y: y + f.y * r, vx: Math.cos(a) * k, vy: Math.sin(a) * k - 190, ang: 0, gira: R(-9, 9), vira: R(3, 10), cor: corDaFace(v, f.luz) }; }); }
      t.clarao = e.grande ? 1.2 : .85; t.cx = x; t.cy = y; t.corClarao = claro; t.anel(x, y, r * 3.3, claro, 30, .85); t.anel(x, y, r * 2.4, '#ffffff', 12, .65, .08); t.estouro(x, y, e.grande ? 90 : 52, C, 1050); t.papeis(x, y, e.grande ? 120 : 60, [claro, metal, o.cor, o.cor2], 1050, 1.7); if (e.grande) { t.anel(x, y, r * 4, metal, 20, 1.1, .2); t.moedas(x, y, 22, 1000); } t.treme = e.grande ? 20 : 11; this.som(e.c, S => S.impacto(e.grande ? 5 : 4));
    }
    const u = s - QUEBRA, calma = 1 - sai; t.raios(x, y, r * (3 + Math.sin(u) * .1), claro, u * .35, .55 * vai(u, 0, .3) * calma, 14); t.raios(x, y, r * 2.3, metal, -u * .5, .4 * vai(u, .1, .5) * calma, 10); t.brilho(x, y, r * 2.2, claro, (.5 + .12 * Math.sin(u * 5.7)) * calma);
    const ciclo = u % 1.15, tum = Math.max(0, 1 - ciclo / .16) * .075 + (ciclo > .24 ? Math.max(0, 1 - (ciclo - .24) / .18) * .05 : 0), nasce = mola(vai(u, 0, .62)) * (1.9 - .9 * sai3(vai(u, 0, .3))), asas = mola(vai(u, .22, .95)), cai = vai(u, .55, .85), S = nasce * (u > .7 ? 1 + tum : 1) * (1 + sai * .5);
    if (cai === 1 && !e.coroou) { e.coroou = 1; if (e.d > 2) { t.anel(x, y - r * .9, r * 1.4, '#ffe58a', 12, .5); t.estouro(x, y - r * .9, 18, ['#ffe58a', '#ffffff'], 460); this.som(e.c, S => S.passo(12)); } }
    desenharCoracao(g, x, y + Math.sin(u * 2.2) * 5, r * S, e.nivel, { abre: asas, bate: Math.sin(u * 5) * (1 - vai(u, 1, 3) * .55), topo: sai3(cai), al: calma, ang: Math.sin(u * 14) * .13 * Math.exp(-u * 3) });
    /* uma luz que passa pela joia e as faíscas que sobem */
    const f = u % 2.3; if (f < .55 && u > .8) { const k = f / .55; g.save(); g.translate(x, y); g.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283, q = [Math.sin(a) ** 3 * r * .98, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16.5 * r]; i ? g.lineTo(...q) : g.moveTo(...q); } g.clip(); g.rotate(.45); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55 * calma; g.fillStyle = '#ffffff'; g.fillRect((-1.6 + 3.2 * k) * r, -2 * r, r * .26, 4 * r); g.fillRect((-1.2 + 3.2 * k) * r, -2 * r, r * .08, 4 * r); g.restore(); }
    if (R() < dt * 26 * calma) t.brasas(x, y + r * .7, r * 1.7, 1, C);
    if (e.cacos.length) { e.cacos = e.cacos.filter(p => p.y < t.a + 60 && u < 1.7); for (const p of e.cacos) { p.vy += 1500 * dt; p.vx *= .985; p.x += p.vx * dt; p.y += p.vy * dt; p.ang += p.gira * dt; g.save(); g.globalAlpha = 1 - vai(u, 1, 1.7); g.translate(p.x, p.y); g.rotate(p.ang); g.scale(Math.cos(u * p.vira) || .02, 1.15); g.beginPath(); p.p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); g.fillStyle = p.cor; g.fill(); g.strokeStyle = '#ffffffb0'; g.lineWidth = 1.5; g.stroke(); g.restore(); } }
    return true;
  },
  segundo(n, c) { if (c.o.formato !== 'membros' || ++n._s < c.o.troca) return; n._s = 0; n._i++; this.pintar(n, c); },
  testar(n, c, i) { const l = c.estado.clube?.membros || [], m = l[Math.random() * l.length | 0] || { nome: 'Luma' }; n._fila.length = 0; n._e = null; this.evento(n, c, { tipo: 'clube', ...m, clube: i === 1 ? 1 : i === 2 ? [11, 21, 31, 41][Math.random() * 4 | 0] : (m.nivel || 9) % 10 ? (m.nivel || 9) + 1 : 8, entrou: i === 1 }); if (n._fila.length) this.proximo(n, c); },
  largar(n) { clearTimeout(n._x); n._t.largar(); },
};
