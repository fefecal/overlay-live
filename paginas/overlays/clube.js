import { h, num, txt, trocarFoto } from '../peca.js';
import { estilos } from '../familias.js';
import { Tela, R, lim, mola, sai3, vai } from '../emocao.js';
import { pulo } from '../jogada.js';
import { coracaoDoClube, coracaoGrande, aquecerCoracoes, comSelos } from '../coracao-clube.js';
import { desenhar3d } from '../selo3d.js';
import { degrau, desenharCoracao, corpo, algarismos, quandoPronto, DEGRAUS } from '../insignia.js';
import { coresDoSelo, selos } from '../selo.js';
import { prepararSubida, subida, ATE } from '../subida.js';
import * as Som from '../som-cena.js';
/* Clube de fãs. A subida aparece de dois jeitos: com o selo do TikTok (subida.js), que também serve ao nível de doador, ou com o coração 3D daqui.
   No coração, quem sobe vê o vidro encher a cada batida, rodopiar e parar na cor e no número novos.
   "Coração do clube" fica na tela, com as fotos dos fãs em órbita, e também tem os dois desenhos. "Membros passando" usa o coração do selo. */
const M = 150, T = { subiu: [760, 640], faixa: [760, 300], membros: [780, 240], coracao: [640, 640] }, CENA = o => o.formato !== 'membros' && o.formato !== 'coracao';
const PALCO = { subiu: [380, 236, 150], faixa: [634, 148, 82] }, LUGAR = { subiu: [380, 246, 128], faixa: [634, 148, 80] }, BATE = [.55, .95, 1.3], CHEIO = 1.6, NASCE = 2.3, FIM = [6.6, 8], VOLTAS = 5;
const POR = 4, provado = m => (m.nivel || 9) % 10 ? (m.nivel || 9) + 1 : 8; /* o nível a que a amostra sobe */
export default {
  enxuto: true, novo: { caixa_t: false, visual: 'selo', doador: true }, /* quem já usava continua com o coração */
  nome: 'Clube de fãs', grupo: 'Rankings', tamanho: ({ o }) => T[o.formato] || T.subiu, usa: ['clube', 'toca'], resumo: 'O coração enche, rodopia e muda quando um fã sobe de nível, ou fica na tela com as fotos de todos em volta.',
  estilos: estilos(), testes: ['Subiu de nível', 'Entrou no clube', 'Mudou de coração', 'Subiu de nível de doador'],
  opcoes: [
    { id: 'formato', nome: 'Formato', tipo: 'escolha', itens: [['subiu', 'Subiu de nível, no palco'], ['faixa', 'Subiu de nível, em faixa'], ['coracao', 'Coração do clube'], ['membros', 'Membros passando']], padrao: 'subiu', refaz: true }, { id: 'visual', se: o => o.formato !== 'membros', nome: 'Desenho', tipo: 'escolha', itens: [['selo', 'Novo, com o selo do TikTok'], ['coracao', 'Coração antigo']], padrao: 'coracao', refaz: true },
    { id: 'frase', nome: 'Subiu: o que dizer', tipo: 'texto', padrao: 'subiu no clube' }, { id: 'entrou', nome: 'Entrou: o que dizer', tipo: 'texto', padrao: 'entrou para o clube' },
    { id: 'nivel', nome: 'Só a partir do nível (0 = todos)', tipo: 'numero', min: 0, padrao: 0 }, { id: 'doador', se: CENA, nome: 'Mostrar também quem sobe de nível de doador', tipo: 'liga', padrao: false }, { id: 'frase_doador', se: o => CENA(o) && o.doador, nome: 'Doador: o que dizer', tipo: 'texto', padrao: 'subiu de nível' }, { id: 'nivel_doador', se: o => CENA(o) && o.doador, nome: 'Doador: só a partir do nível (0 = todos)', tipo: 'numero', min: 0, padrao: 0 },
    { id: 'titulo', nome: 'Título', tipo: 'texto', padrao: 'Clube de fãs' }, { id: 'troca', nome: 'Membros: trocar a cada', tipo: 'faixa', min: 4, max: 30, padrao: 8, unidade: ' s' }, { id: 'som', nome: 'Som', tipo: 'liga', padrao: true },
  ],
  criar({ o }) {
    const [w, a] = T[o.formato] || T.subiu, cena = CENA(o), placa = () => h('div.placa-c.caixa', null, h('span.cara'), h('div.quem', null, h('b.nome.corta'), h('span.dito.corta')), h('b.grau'));
    const n = o.formato === 'membros' ? h('div.clube.membros.caixa', null, h('div.cab', null, h('b.tit.corta'), h('span.total')), h('ol')) : o.formato === 'coracao' ? h('div.clube.coracao', null, h('i.trilho'), h('i.trilho.frente'), h('div.volta'), h('div.miolo', null, h('canvas', { width: 340, height: 340 })), h('div.legenda.caixa', null, h('b.tit.corta'), h('span.total.corta'))) : h('div.clube.subiu.f-' + (o.formato === 'faixa' ? 'faixa' : 'palco'), { hidden: true }, placa());
    n._t = new Tela(w + 2 * M, a + 2 * M, cena ? (g, dt) => this.quadro(n, g, dt) : undefined); n._t.borda = 90; n._t.escala(.8); n._t.el.className = 'fogo'; n.append(n._t.el); n._fila = []; n._i = 0; n._s = 0; return n;
  },
  pintar(n, c) {
    const { o, estado } = c, cl = estado.clube || {}, l = cl.membros || []; if (CENA(o)) return; const total = cl.total ?? l.length, fas = `${num(total)} ${total === 1 ? 'fã' : 'fãs'}`; txt(n, '.tit', o.titulo);
    if (o.formato === 'coracao') {
      if (!n._festa) txt(n, '.total', fas); const selo = o.visual === 'selo'; if (selo) { const x = comSelos(l)[0] || { nivel: 1 }, q = coracaoGrande(x.nivel, x.selo), pronto = () => { if (!q.v || n._q !== q) return; n._novo = q.v; n.style.setProperty('--luz', q.v.cor); }; if (n._q !== q) { n._q = q; q.v ? pronto() : q.p.then(pronto); } } const topo = degrau(l[0]?.nivel || 1); if (n._d !== topo) { n._d = topo; if (!selo) n.style.setProperty('--luz', DEGRAUS[topo][1]); } if (!n._iv) { const e = n.querySelector('.miolo canvas'), g = e.getContext('2d'); n._gira = -9; const p = () => { const t = performance.now() / 1000, u = t - n._gira, G = u < 1.1 ? (1 - (1 - u / 1.1) ** 3) * 12.566 : Math.sin(t * .8) * .42; if (!e.isConnected && n._posto) return; n._posto = e.isConnected; g.clearRect(0, 0, 340, 340); if (!selo) corpo(g, 170, 170, 138, n._d, G); else if (n._novo) desenhar3d(g, n._novo.peca, 170, 170, 138, G); }; selo ? p() : quandoPronto(p); n._iv = setInterval(() => { p(); clearInterval(n._rapido); if (performance.now() / 1000 - n._gira < 1.2) n._rapido = setInterval(p, 32); }, 50); }
      const v = l.slice(0, 10), q = Math.max(5, v.length), ch = v.map(x => x.nome + x.nivel).join(); if (n._k !== ch) { n._k = ch; n.querySelector('.volta').replaceChildren(...v.map((x, i) => { const e = h('span.fa', { style: `--onde:${-i / q * 30}s;--anel:${selo ? coresDoSelo('clube', x.nivel)[0] : DEGRAUS[degrau(x.nivel)][1]}` }, h('span.cara')); trocarFoto(e, '.cara', x); return e; })); } return;
    }
    const pg = Math.max(1, Math.ceil(l.length / POR)); n._i %= pg; txt(n, '.total', fas); const v = comSelos(l).slice(n._i * POR, n._i * POR + POR), k = v.map(x => x.nome).join() + n._i, ol = n.querySelector('ol');
    const veste = (li, x, gira) => { const c = coracaoDoClube(x, { roda: true, aoVestir: cor => li.style.setProperty('--anel', cor) }), r = li.querySelector('.rosto-c'); r.querySelector('canvas')?.remove(); r.append(c); li._q = x.nivel + (x.selo || ''); if (gira !== undefined) c.gira(gira); };
    if (n._k === k) return v.forEach((x, i) => { const li = ol.children[i], subiu = li._n < x.nivel; if (li._q !== x.nivel + (x.selo || '')) veste(li, x, subiu ? 0 : undefined); if (subiu) this.brinda(n, li); li._n = x.nivel; }); const novo = n._k !== undefined; n._k = k;
    ol.replaceChildren(...v.map((x, i) => { const li = h('li', { style: `--i:${i};--anel:${coresDoSelo('clube', x.nivel)[0]}` }, h('span.rosto-c', null, h('span.cara')), h('span.nome.corta', null, x.nome)); li._n = x.nivel; trocarFoto(li, '.cara', x); veste(li, x, novo ? 180 + i * 95 : undefined); if (novo) li.animate([{ transform: 'translateY(70px) scale(.3) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.08) rotate(3deg)', opacity: 1, offset: .65 }, { transform: 'none' }], { duration: 560, delay: i * 95, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1)' }); return li; }));
  },
  evento(n, c, e) {
    if (e.tipo === 'doador') { const { o } = c; if (!CENA(o) || !e.prova && (!o.doador || e.doador < o.nivel_doador)) return; return this.entrarNaFila(n, c, { ...e, nivel: e.doador }); }
    if (e.tipo !== 'clube') return; e = { ...e, nivel: e.clube }; if (c.o.formato === 'coracao') return this.bateu(n, c, e); if (c.o.formato === 'membros') return this.acharMembro(n, c, e);
    if (c.o.nivel && e.nivel < c.o.nivel) return; this.entrarNaFila(n, c, e);
  },
  entrarNaFila(n, c, e) { n._fila.push(e); if (n._fila.length > 12) n._fila.shift(); if (!n._e) this.proximo(n, c); },
  /* membros: a lista vai até quem subiu, e o coração da pessoa roda e acende. Num teste o nível não muda, então a festa é chamada aqui */
  acharMembro(n, c, e) {
    const i = (c.estado.clube?.membros || []).findIndex(x => x.nome === e.nome); if (i < 0) return this.pintar(n, c); const antes = n._i; n._i = i / POR | 0; n._s = 0; this.pintar(n, c); const li = n.querySelector('ol').children[i % POR]; if (!li) return;
    clearTimeout(n._x); n._x = setTimeout(() => { if (li.isConnected && this.brinda(n, li)) li.querySelector('canvas').gira(); }, antes === n._i ? 0 : 900);
  },
  brinda(n, li) {
    if (performance.now() - (li._festa ?? -9e9) < 1500) return false; /* o nível novo e o aviso chegam quase juntos */
    const t = n._t, r = li.querySelector('.rosto-c'), cor = li.style.getPropertyValue('--anel').trim(); li._festa = performance.now(); pulo(r, 1.14, 600); let x = M, y = M; for (let i = r; i && i !== n; i = i.offsetParent) { x += i.offsetLeft; y += i.offsetTop; } x += r.offsetWidth / 2; y += r.offsetHeight / 2;
    t.anel(x, y, 120, cor, 9, .7); t.estouro(x, y, 16, [cor, '#ffffff'], 420); t.rodar(); return true;
  },
  /* coração do clube: ele rodopia e, quando para, mostra a foto de quem subiu */
  bateu(n, c, e) {
    const { o } = c, t = n._t, d = degrau(e.nivel), selo = o.visual === 'selo', [cor, , luz] = selo ? coresDoSelo('clube', e.nivel) : [DEGRAUS[d][1], 0, DEGRAUS[d][3]], C = [cor, luz, '#ffffff'], x = M + 320, y = M + 236; this.pintar(n, c); n._gira = performance.now() / 1000; n.querySelector('.salta')?.remove(); const f = h('span.salta', { style: `--anel:${cor}` }, h('span.cara')); trocarFoto(f, '.cara', e); if (selo) { const k = coracaoDoClube({ nivel: e.nivel, selo: e.selos?.find(s => s.tipo === 'clube')?.imagem }, { roda: true, aoVestir: v => f.style.setProperty('--anel', v) }); f.append(k); k.gira(760); } n.append(f);
    f.animate([{ transform: 'scale(0)', offset: 0 }, { transform: 'scale(0)', offset: .14 }, { transform: 'scale(1.18)', offset: .2 }, { transform: 'none', offset: .25 }, { transform: 'none', offset: .94 }, { transform: 'scale(0)' }], { duration: 5000, easing: 'ease-out', fill: 'both' }).onfinish = () => f.remove(); setTimeout(() => { if (t.fim) return; pulo(n.querySelector('.miolo'), 1.2, 600); t.anel(x, y, 330, cor, 16, .8); t.estouro(x, y, 34, C, 760); t.clarao = .4; t.cx = x; t.cy = y; t.corClarao = cor; t.rodar(); this.som(c, S => S.impacto(3)); }, 720); this.som(c, S => S.subida(.7, 3));
    n._festa = 1; txt(n, '.tit', e.nome); txt(n, '.total', e.entrou ? o.entrou : `${o.frase}, nível ${e.nivel}`); pulo(n.querySelector('.legenda'), 1.1); clearTimeout(n._x); n._x = setTimeout(() => { n._festa = 0; this.pintar(n, c); }, 5200);
  },
  som(c, f) { if (!c.toca || !c.o.som) return; Som.saida.volume = c.toca / 150; f(Som); },
  proximo(n, c) {
    const e = n._fila.shift(); n._e = null; if (!e) { n.hidden = true; return; } if (c.o.visual === 'selo' || e.tipo === 'doador') return this.comSelo(n, c, e); n.classList.remove('com-selo', 'fora'); const { o } = c, d = degrau(e.nivel), grande = !e.entrou && d > degrau(e.nivel - 1); n._e = { ...e, c, t: 0, d, grande, dura: FIM[grande ? 1 : 0], batidas: 0, enche: 0, v: 0, onda: 0, voa: [], lugar: LUGAR[o.formato] || LUGAR.subiu };
    trocarFoto(n, '.cara', e); txt(n, '.nome', e.nome); txt(n, '.dito', e.entrou ? o.entrou : o.frase); txt(n, '.grau', e.entrou ? 'Novo fã' : `Nível ${e.nivel - 1}`); n.style.setProperty('--grau', DEGRAUS[e.entrou ? 0 : degrau(e.nivel - 1)][1]); n.hidden = false; n.classList.remove('sai', 'abre'); n.offsetWidth; n.classList.add('abre'); this.som(c, S => S.subida(NASCE, grande ? 5 : 3)); n._t.p = []; n._t.rodar();
  },
  /* com o selo do TikTok: a linha de baixo da placa mostra o selo como ele aparece no chat. É dele que o selo grande salta, e é para ele que volta */
  pedido: e => { const tipo = e.tipo === 'doador' ? 'nivel' : 'clube'; return { tipo, antes: e.entrou ? 0 : e.antes || e.nivel - 1, nivel: e.nivel, selo: e.selos?.find(s => s.tipo === tipo)?.imagem, selo_antes: e.selo_antes }; },
  /* antes da foto parada: carrega o desenho da amostra que o testar(0, { vez: 0 }) vai pedir */
  async aquecer({ o, estado }) { if (o.formato === 'membros') return aquecerCoracoes(comSelos(estado.clube?.membros || []).slice(0, POR), true); if (o.formato === 'coracao') { const x = comSelos(estado.clube?.membros || [])[0] || { nivel: 1 }; return o.visual === 'selo' ? coracaoGrande(x.nivel, x.selo).p : null; } const m = estado.clube?.membros?.[0]; if (CENA(o) && o.visual === 'selo' && m) await prepararSubida(this.pedido({ tipo: 'clube', ...m, nivel: provado(m) })).catch(() => null); },
  async comSelo(n, c, e) {
    const { o } = c, doador = e.tipo === 'doador', tipo = doador ? 'nivel' : 'clube', selo = e.selos?.find(s => s.tipo === tipo), antes = e.entrou ? 0 : e.antes || e.nivel - 1, meu = n._e = { espera: 1 }, cena = await prepararSubida(this.pedido(e)).catch(() => null);
    if (n._e !== meu || n._t.fim) return; if (!cena) return this.proximo(n, c); const frase = doador ? o.frase_doador : e.entrou ? o.entrou : o.frase, dela = { tipo, nivel: e.nivel, ...selo }, linha = (nivel, imagem) => n.querySelector('.dito').replaceChildren(...[nivel && selos({ selos: [{ ...dela, nivel, imagem: imagem || dela.imagem, ...(doador && { texto: String(nivel) }) }] }), h('span.corta', null, frase)].filter(Boolean));
    n._e = { c, cena, lugar: PALCO[o.formato] || PALCO.subiu, troca: () => { linha(e.nivel); pulo(n.querySelector('.dito .tt'), 1.25, 420); } }; trocarFoto(n, '.cara', e); txt(n, '.nome', e.nome); linha(antes, e.selo_antes); n.style.setProperty('--grau', cena.novo.cor); n.hidden = false; n.classList.add('com-selo'); n.classList.remove('sai', 'abre', 'fora'); n.offsetWidth; n.classList.add('abre'); this.som(c, S => S.subida(ATE[tipo], cena.grande ? 5 : 3)); n._t.p = []; n._t.rodar();
  },
  /* onde está o desenho do selo na etiqueta, medido sem contar a animação da placa */
  casa(n) { let i = n.querySelector('.dito .tt img'), x = 0, y = 0; if (!i?.offsetWidth) return null; const r = i.offsetWidth / 2; for (; i && i !== n; i = i.offsetParent) { x += i.offsetLeft; y += i.offsetTop; } return [x + r + M, y + r + M, r]; },
  quadroSelo(n, g, dt) {
    const e = n._e, { o } = e.c, [x, y, r] = e.lugar, d = e.cena, segue = subida(n._t, g, dt, d, { x: x + M, y: y + M, r, casa: e.casa || (e.casa = this.casa(n)), placa: o.formato === 'faixa' ? null : [M + 380, M + 560, 640, 130], avisa: (q, v) => { if (q === 'batida') return this.som(e.c, S => S.passo(v * 3)); if (q === 'salta') return n.classList.add('fora'); if (q === 'volta') { pulo(n.querySelector('.dito .tt') || n.querySelector('.dito'), 1.5, 380); return this.som(e.c, S => S.tique(1)); } n.classList.remove('fora'); e.troca(); e.casa = this.casa(n); pulo(n.querySelector('.nome'), 1.08, 420); this.som(e.c, S => S.impacto(v ? 5 : 3)); } });
    if (!segue) { this.proximo(n, e.c); return !!n._e; } if (!e.saiu && d.t > d.dura - .3) { e.saiu = 1; n.classList.add('sai'); } return true;
  },
  quadro(n, g, dt) {
    const e = n._e, t = n._t; if (!e) return false; if (e.espera) return false; if (e.cena) return this.quadroSelo(n, g, dt); e.t += dt; const s = e.t, { o } = e.c, [lx, ly, r] = e.lugar, x = lx + M, y = ly + M, [, cor, , luz] = DEGRAUS[e.d], C = [cor, luz, '#ffffff'], sai = vai(s, e.dura - .5, e.dura);
    if (s >= e.dura) { this.proximo(n, e.c); return !!n._e; } if (sai && !e.saiu) { e.saiu = 1; n.classList.add('sai'); }
    let bate = 0; const u = s - NASCE;
    BATE.forEach((b, i) => { if (s < b) return; bate = Math.max(bate, Math.exp(-(s - b) * 9) * Math.sin(Math.min(3.14, (s - b) * 16)) * .17); if (e.batidas > i) return; e.batidas = i + 1; e.onda = 1; t.anel(x, y, r * (1.5 + i * .25), cor, 5 + i * 3, .55); t.suga(x, y, 16 + i * 8, C, r * 2.7, .4); this.som(e.c, S => S.passo(i * 3)); });
    if (s < NASCE) {
      /* enche de cor, um terço por batida, com a superfície balançando */
      const meta = e.batidas / 3; e.v += ((meta - e.enche) * 160 - e.v * 13) * dt; e.enche += e.v * dt; e.onda *= Math.exp(-dt * 2.4); const q = vai(s, CHEIO, NASCE), giro = q * q * Math.PI * VOLTAS, S = mola(vai(s, 0, .5)) * (1 + bate) * (1 - .2 * Math.sin(q * 3.14)), tr = q * 5, X = x + R(-tr, tr), Y = y + R(-tr, tr);
      t.brilho(x, y, r * (1.4 + e.enche * .7), cor, .12 + Math.max(0, e.enche) * .4); if (e.enche < .985 && !q) corpo(g, X, Y, r * S, 5, 0);
      if (e.enche > .01) { g.save(); if (e.enche < .985 && !q) { const h0 = Y + r * S * (1 - 2 * e.enche); g.beginPath(); g.moveTo(X - 2 * r, Y + 2 * r); for (let i = -20; i <= 20; i++) g.lineTo(X + i / 20 * 1.3 * r * S, h0 + (Math.sin(i * .32 + s * 11) + .6 * Math.sin(i * .19 - s * 7)) * r * .055 * (.35 + e.onda * 1.5)); g.lineTo(X + 2 * r, Y + 2 * r); g.closePath(); g.clip(); } corpo(g, X, Y, r * S, e.d, giro); g.restore(); }
      if (!e.entrou && !q) algarismos(g, X, Y, r * S, e.nivel - 1, '#0b0e16'); return true;
    }
    if (!e.nasceu) {
      e.nasceu = 1; t.clarao = e.grande ? .9 : .5; t.cx = x; t.cy = y; t.corClarao = cor; t.anel(x, y, r * 2.7, cor, e.grande ? 26 : 16, .75); t.anel(x, y, r * 2, '#ffffff', 6, .5, .06); t.estouro(x, y, e.grande ? 70 : 34, C, 820); t.treme = e.grande ? 14 : 6; if (e.grande) { t.anel(x, y, r * 3.4, luz, 12, 1, .16); t.papeis(x, y, 70, [cor, luz, o.cor, o.cor2], 950, 1.8); }
      for (let i = 0; i < (e.grande ? 26 : 14); i++) { const a = R(-2.75, -.4), k = R(420, 900); e.voa.push({ x, y, vx: Math.cos(a) * k, vy: Math.sin(a) * k, r: r * R(.09, .23), g: R(0, 6), vg: R(-7, 7), ang: R(-.5, .5), t: 0, v: R(1.2, 2), peso: 1150 }); }
      txt(n, '.grau', e.grande ? DEGRAUS[e.d][0] : e.entrou ? 'Nível 1' : `Nível ${e.nivel}`); n.style.setProperty('--grau', cor); pulo(n.querySelector('.grau'), 1.5, 520); this.som(e.c, S => S.impacto(e.grande ? 5 : 3));
    }
    const tum = u % 1.25, vivo = u > .9 ? (Math.exp(-tum * 11) * Math.sin(Math.min(3.14, tum * 18)) + .6 * (tum > .26 ? Math.exp(-(tum - .26) * 11) * Math.sin(Math.min(3.14, (tum - .26) * 18)) : 0)) * .11 : 0, para = Math.max(0, 1 - u / .75) ** 3, giro = -para * Math.PI * 2 + Math.sin(Math.max(0, u - .7) * 1.35) * .38 * vai(u, .7, 1.2) + sai * sai * 7, S = (1 + .34 * Math.exp(-u * 5.5) * Math.cos(u * 15) + vivo) * (1 - sai ** 3), calma = 1 - sai;
    /* corações pequenos: os da festa caem, os outros sobem devagar */
    if (u > .8 && R() < dt * (e.grande ? 7 : 4.5) * calma) e.voa.push({ x: x + R(-1.1, 1.1) * r, y: y + r * .5, vx: R(-22, 22), vy: -R(80, 170), r: r * R(.06, .15), g: R(0, 6), vg: R(-2, 2), ang: R(-.3, .3), t: 0, v: R(1.3, 2.1), peso: 0 });
    const pinta = frente => { for (const p of e.voa) if ((p.peso > 0) === frente) { g.save(); g.globalAlpha = Math.min(1, p.t * 8) * vai(p.v - p.t, 0, .45) * calma; g.translate(p.x + (p.peso ? 0 : Math.sin(p.t * 3 + p.g) * 14), p.y); g.rotate(p.ang); corpo(g, 0, 0, p.r, e.d, p.g); g.restore(); } };
    e.voa = e.voa.filter(p => (p.t += dt) < p.v); for (const p of e.voa) { p.vy += p.peso * dt; if (p.peso) p.vx *= Math.exp(-dt * .8); p.x += p.vx * dt; p.y += p.vy * dt; p.g += p.vg * dt; }
    t.brilho(x, y, r * 1.9, cor, (.42 + vivo * 1.6) * calma); pinta(false); desenharCoracao(g, x, y + Math.sin(u * 1.9) * 4 * vai(u, .8, 1.6), r * S, e.nivel, { giro, t: u, aneis: vai(u, .3, 1) * vai(sai, 1, .4), al: Math.min(1, calma * 3) }); pinta(true); return true;
  },
  segundo(n, c) { if (c.o.formato !== 'membros' || ++n._s < c.o.troca) return; n._s = 0; n._i++; this.pintar(n, c); },
  testar(n, c, i, s) { const r = k => s?.vez != null ? s.vez % k : Math.random() * k | 0, l = c.estado.clube?.membros || [], m = l[r(l.length || 1)] || { nome: 'Luma' }; n._fila.length = 0; n._e = null; if (i === 3) { const nivel = [8, 19, 27, 29, 33, 39][r(6)]; return this.evento(n, c, { tipo: 'doador', prova: 1, nome: m.nome, foto: m.foto, antes: nivel, doador: nivel + 1 }); } this.evento(n, c, { tipo: 'clube', ...m, clube: i === 1 ? 1 : i === 2 ? [11, 21, 31, 41][r(4)] : provado(m), entrou: i === 1 }); if (n._fila.length) this.proximo(n, c); },
  largar(n) { clearTimeout(n._x); clearInterval(n._iv); clearInterval(n._rapido); n._t.largar(); },
};
