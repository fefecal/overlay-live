import { h } from '../peca.js';
import { buscar } from '../emocao.js';
/* Partículas em um canvas só, que para de desenhar quando não há nada na tela. */
const FORMAS = {
  coracao(g, r) { g.beginPath(); g.moveTo(0, r * .9); g.bezierCurveTo(-r * 1.5, -r * .2, -r * .8, -r * 1.2, 0, -r * .45); g.bezierCurveTo(r * .8, -r * 1.2, r * 1.5, -r * .2, 0, r * .9); g.fill(); }, bola(g, r) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }, papel(g, r) { g.fillRect(-r * .5, -r, r, r * 2); }, estrela(g, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); },
};
const MODOS = {
  coracoes: { forma: 'coracao', quando: 'coracoes', sobe: 1 }, fogos: { forma: 'bola', quando: 'presente', estoura: 1 }, confete: { forma: 'papel', quando: 'seguir', cai: 1 }, neve: { forma: 'bola', sempre: 1, neva: 1 }, brasas: { forma: 'bola', sempre: 1, brasa: 1 }, mimos: { quando: 'presente', imagem: 1 },
};
export default {
  nome: 'Efeito de tela', grupo: 'Efeitos', tamanho: [1080, 1080], usa: ['evento', 'coracoes'], semComuns: true, resumo: 'Corações, fogos, confete, neve, brasas ou os presentes voando.',
  estilos: { coracoes: { nome: 'Corações', opcoes: { cor: '#ff3b6b', cor2: '#ff9db5' } }, mimos: { nome: 'Presentes voando' }, fogos: { nome: 'Fogos', opcoes: { cor: '#ffd23f', cor2: '#ff5d73' } }, confete: { nome: 'Confete', opcoes: { cor: '#ffc800', cor2: '#2f80ff' } }, neve: { nome: 'Neve', opcoes: { cor: '#ffffff', cor2: '#cfe6ff' } }, brasas: { nome: 'Brasas', opcoes: { cor: '#ff7a1a', cor2: '#ffd27a' } } },
  opcoes: [{ id: 'cor', nome: 'Primeira cor', tipo: 'cor', padrao: '#ff3b6b' }, { id: 'cor2', nome: 'Segunda cor', tipo: 'cor', padrao: '#ffffff' }, { id: 'quanto', nome: 'Quantidade', tipo: 'faixa', min: 10, max: 100, padrao: 50, unidade: '%' }, { id: 'tam', nome: 'Tamanho', tipo: 'faixa', min: 40, max: 200, padrao: 100, unidade: '%' }],
  criar() { const n = h('canvas', { width: 1080, height: 1080 }); n.style.cssText = 'display:block;width:1080px;height:1080px'; n._p = []; return n; },
  pintar(n, c) { n._c = c; const m = MODOS[c.estilo]; if (m.sempre && !n._r) this.rodar(n); },
  por(n, x) { if (n._p.length < 260) n._p.push(x); if (!n._r) this.rodar(n); },
  evento(n, c, e) {
    const m = MODOS[c.estilo], q = c.o.quanto / 50, t = c.o.tam / 100, R = Math.random; if (m.quando === 'coracoes' ? e.tipo !== 'curtidas' : m.quando !== e.tipo && !(m.cai && e.tipo === 'presente')) return;
    const cor = () => R() < .6 ? c.o.cor : c.o.cor2;
    if (m.sobe) for (let i = 0; i < 9 * q; i++) this.por(n, { x: 760 + R() * 240, y: 1090 + R() * 160, vx: R() * 1.6 - .8, vy: -5 - R() * 5, r: (18 + R() * 24) * t, cor: cor(), v: 200, g: 0, bal: R() * 6 });
    if (m.cai) for (let i = 0; i < 60 * q; i++) this.por(n, { x: R() * 1080, y: -20 - R() * 500, vx: R() * 4 - 2, vy: 5 + R() * 5, r: (9 + R() * 9) * t, cor: cor(), v: 280, g: .02, gira: R() * .3 - .15 });
    if (m.estoura) for (let k = 0; k < 3; k++) { const X = 200 + R() * 680, Y = 180 + R() * 380, C = cor(); for (let i = 0; i < 44 * q; i++) { const a = R() * 7, f = 3 + R() * 9; this.por(n, { x: X, y: Y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, r: (3 + R() * 5) * t, cor: C, v: 90, g: .12, atraso: k * 22, freio: .97 }); } }
    if (m.imagem && e.imagem) buscar(e.imagem).then(im => { if (im && !n._fim) for (let i = 0; i < Math.min(14, 5 * q); i++) this.por(n, { x: 80 + R() * 920, y: 1140 + R() * 260, vx: R() * 4 - 2, vy: -17 - R() * 9, r: (54 + R() * 46) * t, im, v: 260, g: .22, gira: R() * .06 - .03 }); });
  },
  rodar(n) {
    const g = n.getContext('2d'), eu = this; let antes = 0; n._r = 1; n._tela = { parar: v => { n._parada = v; if (!v && !n._r) eu.rodar(n); } };
    const quadro = agora => {
      if (n._fim) return; if (n._parada) { n._r = 0; return; } n._r = requestAnimationFrame(quadro); if (agora - antes < 30) return; antes = agora; const c = n._c, m = MODOS[c.estilo], R = Math.random; // 30 quadros bastam e poupam o PC
      if (m.neva) while (n._p.length < 1.6 * c.o.quanto) n._p.push({ x: R() * 1080, y: n._cheio ? -10 : R() * 1080, vx: 0, vy: 1.4 + R() * 3, r: (2 + R() * 6) * c.o.tam / 100, cor: R() < .6 ? c.o.cor : c.o.cor2, v: 1e9, g: 0, bal: R() * 6 });
      if (m.brasa) while (n._p.length < 1.2 * c.o.quanto) n._p.push({ x: R() * 1080, y: n._cheio ? 1090 : R() * 1080, vx: R() - .5, vy: -1.5 - R() * 4, r: (1.5 + R() * 4) * c.o.tam / 100, cor: R() < .6 ? c.o.cor : c.o.cor2, v: 260, g: 0, bal: R() * 6 }); n._cheio = 1;
      g.clearRect(0, 0, 1080, 1080);
      n._p = n._p.filter(p => { if (p.atraso-- > 0) return true; p.t = (p.t || 0) + 1; p.vx *= p.freio || 1; p.vy = p.vy * (p.freio || 1) + p.g * 2; p.x += p.vx * 2 + (p.bal != null ? Math.sin(p.t / 18 + p.bal) * 1.6 : 0); p.y += p.vy * 2; const q = p.t * 2 / p.v; if (q >= 1 || p.y > 1400 || p.y < -760) return false; g.save(); g.globalAlpha = q > .7 ? (1 - q) / .3 : 1; g.translate(p.x, p.y); g.rotate((p.gira || 0) * p.t * 2); if (p.gira && !p.im) g.scale(Math.cos(p.t / 5), 1); if (p.im) g.drawImage(p.im, -p.r, -p.r, p.r * 2, p.r * 2); else { g.fillStyle = p.cor; FORMAS[m.forma](g, p.r); } g.restore(); return true; });
      if (!n._p.length && !m.sempre) { cancelAnimationFrame(n._r); n._r = 0; }
    }; quadro(0);
  }, largar(n) { n._fim = 1; cancelAnimationFrame(n._r); },
  /* parado (só acontece nas prévias do painel): um quadro montado, com o efeito espalhado, em vez do que sobrou no ar */
  parar(n, c, v) {
    if (!v) return; const g = n.getContext('2d'), m = MODOS[c.estilo], t = c.o.tam / 100; let z = 7; const R = () => (z = (z * 16807) % 2147483647) / 2147483647, cor = () => R() < .6 ? c.o.cor : c.o.cor2;
    const um = (x, y, r, forma, giro = 0, al = 1) => { g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(giro); g.fillStyle = cor(); FORMAS[forma](g, r); g.restore(); };
    requestAnimationFrame(() => { if (n._fim || !n._parada) return; g.clearRect(0, 0, 1080, 1080);
      if (m.sobe) for (let i = 0; i < 26; i++) um(640 + R() * 400, 120 + i * 36, (26 + R() * 40) * t, m.forma, R() * .4 - .2, .55 + R() * .45);
      else if (m.estoura) for (const [X, Y, q] of [[330, 330, 1], [720, 250, .8], [600, 640, .9]]) { const C = cor(); for (let i = 0; i < 46; i++) { const a = i * .41, f = (110 + R() * 150) * q; g.save(); g.fillStyle = C; g.translate(X + Math.cos(a) * f, Y + Math.sin(a) * f); FORMAS.bola(g, (7 + R() * 8) * t); g.restore(); } }
      else if (m.cai) for (let i = 0; i < 130; i++) um(R() * 1080, R() * 1080, (14 + R() * 12) * t, m.forma, R() * 6);
      else if (m.neva || m.brasa) for (let i = 0; i < 110; i++) um(R() * 1080, m.brasa ? 1080 - R() * R() * 1000 : R() * 1080, (6 + R() * 10) * t, m.forma, 0, .6 + R() * .4);
      else if (m.imagem) { const l = (c.estado.catalogo || []).filter(x => x.imagem).slice(0, 8); l.forEach((p, i) => buscar(p.imagem).then(im => { if (im && n._parada && !n._fim) { const r = (90 + (i % 3) * 25) * t; g.drawImage(im, 60 + (i % 4) * 260, 200 + Math.floor(i / 4) * 420 + (i % 2) * 130, r * 2, r * 2); } })); }
    });
  },
};
