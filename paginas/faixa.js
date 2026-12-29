/* A faixa de texto animada, numa tela só a 30 quadros por segundo. Cada letra é desenhada uma vez e depois só copiada,
   então o peso quase não muda com o tamanho do texto. Antes cada letra era uma peça animada da página, e pesava muito. */
const partes = t => Intl.Segmenter ? [...new Intl.Segmenter('pt-BR').segment(t)].map(x => x.segment) : [...t];
const ARCO = ['#ff4d6d', '#ff8a3d', '#ffd23f', '#5ee27a', '#3fd0ff', '#6f8bff', '#c77bff'];
const frac = v => v - Math.floor(v), lim = v => v < 0 ? 0 : v > 1 ? 1 : v, sino = (v, a, b) => v < a || v > b ? 0 : Math.sin((v - a) / (b - a) * Math.PI);
export function faixa(L = 900, A = 120) {
  const e = document.createElement('canvas'); e.width = L; e.height = A; e.className = 'tela-faixa'; const g = e.getContext('2d');
  let S, chave = '', frases = [], imagem = null, imagemDe = '', guardadas = new Map(), pausada = false, rodando = false, antes = 0, fora = 0;
  const estilo = () => {
    const c = getComputedStyle(e), v = n => c.getPropertyValue(n).trim(), px = parseFloat(c.fontSize) || 46, som = c.textShadow.match(/^(rgba?\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px (?:([\d.]+)px)?/);
    return { px, peso: c.fontWeight, italico: c.fontStyle, familia: c.fontFamily, fonte: `${c.fontStyle} ${c.fontWeight} ${px}px ${c.fontFamily}`, mai: c.textTransform === 'uppercase', cor: c.color, c1: v('--onda1') || v('--cor') || '#ffb224', c2: v('--onda2') || v('--cor2') || '#ffffff', luz: v('--brilho') || v('--cor') || '#ffd166', traco: parseFloat(c.webkitTextStrokeWidth) || 0, tinta: c.webkitTextStrokeColor, sombra: som && { c: som[1], x: +som[2], y: +som[3], b: +(som[4] || 0) } };
  };
  /* a letra pronta numa imagem pequena, uma por cor e acabamento */
  const figura = (l, cor, jeito = '') => {
    const k = l + cor + jeito; let f = guardadas.get(k); if (f) return f; const P = Math.ceil(S.px * .45), w = Math.ceil(g.measureText(l).width); f = document.createElement('canvas'); f.width = w + P * 2; f.height = Math.ceil(S.px * 1.4) + P * 2; const q = f.getContext('2d'); q.font = S.fonte; q.textBaseline = 'middle'; const y = f.height / 2;
    if (S.sombra && !jeito) { q.shadowColor = S.sombra.c; q.shadowOffsetX = S.sombra.x; q.shadowOffsetY = S.sombra.y; q.shadowBlur = S.sombra.b; }
    const o = S.o, traco = o.contorno > 0 ? o.contorno * 2 : S.traco, tinta = o.contorno > 0 ? o.contorno_cor : S.tinta;
    if (o.sombra_s && !jeito) { q.shadowColor = '#000a'; q.shadowOffsetX = 0; q.shadowOffsetY = S.px * .1; q.shadowBlur = S.px * .18; }
    if (o.relevo > 0 && jeito !== 'luz') { q.fillStyle = q.strokeStyle = o.contorno_cor; q.lineJoin = 'round'; q.lineWidth = traco || 1; for (let d = o.relevo; d > 0; d -= 1) { if (traco) q.strokeText(l, P, y + d); q.fillText(l, P, y + d); } q.shadowColor = 'transparent'; }
    if (jeito === 'neon') { q.shadowColor = cor; q.shadowBlur = S.px * .35; q.fillStyle = cor; q.fillText(l, P, y); q.fillText(l, P, y); q.shadowBlur = S.px * .12; q.fillStyle = '#fff'; q.fillText(l, P, y); }
    else if (jeito === 'ouro') { const d = q.createLinearGradient(0, y - S.px * .45, 0, y + S.px * .45); [[0, '#fff6c2'], [.48, '#ffcf3a'], [.52, '#d98a00'], [1, '#ffe27a']].forEach(([p, c]) => d.addColorStop(p, c)); q.lineJoin = 'round'; q.lineWidth = S.px * .14; q.strokeStyle = '#3a1c00'; q.strokeText(l, P, y); q.fillStyle = d; q.fillText(l, P, y); }
    else { if (traco && jeito !== 'luz') { q.lineJoin = 'round'; q.lineWidth = traco; q.strokeStyle = tinta; q.strokeText(l, P, y); q.shadowColor = 'transparent'; } q.fillStyle = cor; q.fillText(l, P, y); }
    f._p = P; f._w = w; guardadas.set(k, f); return f;
  };
  /* cada mensagem medida de uma vez; o degradê é pintado por cima das letras prontas, na tela */
  const medir = lista => { g.font = S.fonte; guardadas = new Map(); const extra = S.px * (S.o.entre || 0) / 100; let i = 0; frases = lista.map(texto => { let x = 0; const l = partes(S.mai ? texto.toUpperCase() : texto).map(c => { const w = g.measureText(c).width, r = { l: c, x, w, i: i++ }; x += w + extra; return r; }); return { l, largura: x - extra }; }); };
  const estrela = (x, y, r, al) => { if (al < .02) return; g.save(); g.globalAlpha = al; g.fillStyle = '#fff'; g.translate(x, y); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * .22 : r; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); g.restore(); };
  /* desenha uma letra; x e y são o pé dela, já com o movimento */
  const uma = (p, x, t, anim) => {
    const px = S.px, meio = A / 2, f = t * 1; let dy = 0, ex = 1, ey = 1, giro = 0, al = 1, cor = S.cor, jeito = '';
    const fase = (dur, passo) => frac(f / dur - p.i * passo);
    if (anim === 'onda' || anim === 'cores') { const s = Math.sin((f / 1.8 - p.i * .04) * 6.283); dy = -s * px * .16; giro = -s * .08; if (anim === 'cores') cor = Math.sin((f / 2.4 - p.i * .04) * 6.283) > 0 ? S.c1 : S.c2; }
    else if (anim === 'gelatina') { const v = fase(1.9, .035); if (v < .5) { const s = Math.sin(v * 37) * (1 - v * 2); ex = 1 + s * .34; ey = 1 - s * .34; } }
    else if (anim === 'pulo') { const v = fase(1.5, .045), alto = sino(v, .05, .4); dy = -alto * px * .36; ey = 1 + alto * .1 - (sino(v, 0, .08) + sino(v, .38, .48)) * .2; ex = 2 - ey; }
    else if (anim === 'destaque') { const k = sino(fase(3, .02), 0, .22); ex = ey = 1 + k * .45; dy = -k * px * .14; if (k > .3) cor = S.luz; }
    else if (anim === 'falha') { const v = frac(f / 4.2); if (v > .86) { const s = Math.sin(p.i * 7.3 + Math.floor(f * 14)); dy = s * px * .12; ex = 1 + s * .08; const d = 7 * s; g.globalAlpha = .7; const a = figura(p.l, S.c2), b = figura(p.l, S.c1); g.drawImage(a, x - a._p + d + 5, meio - a.height / 2 + dy); g.drawImage(b, x - b._p - d - 5, meio - b.height / 2 + dy); g.globalAlpha = 1; } }
    else if (anim === 'arcoiris') { cor = ARCO[((p.i - Math.floor(f * 6)) % ARCO.length + ARCO.length) % ARCO.length]; dy = -Math.sin((f / 1.6 - p.i * .05) * 6.283) * px * .07; }
    else if (anim === 'neon') { jeito = 'neon'; cor = S.c1; const v = frac(f / 3.1 + Math.sin(p.i * 12.9)); al = v > .93 ? .45 : 1; }
    else if (anim === 'virada') { const v = fase(3.2, .025); if (v < .3) { const a = v / .3 * 6.283; ex = Math.abs(Math.cos(a)) * .92 + .08; ey = 1 + Math.sin(a / 2) * .12; if (Math.cos(a) < 0) cor = S.luz; } }
    else if (anim === 'cascata') { const v = fase(4, .018); if (v < .3) { const k = v / .3, b = Math.abs(Math.cos(k * 3.5 * Math.PI)) * (1 - k) ** 2; dy = -b * px * 1.1; al = lim(k * 8); if (k > .14 && b < .08 && k < .7) { ex = 1.18; ey = .82; } } }
    else if (anim === 'atencao') { const v = frac(f / 2.6); if (v < .34) { const k = sino(v, 0, .34); ex = ey = 1 + k * .2; giro = Math.sin(v * 95 + p.i) * .16 * k; cor = k > .5 ? S.luz : cor; } }
    else if (anim === 'dourado') jeito = 'ouro';
    const img = figura(p.l, cor, jeito), w = img._w;
    if (al < 1) g.globalAlpha = al;
    if (ex === 1 && ey === 1 && !giro) g.drawImage(img, x - img._p, meio - img.height / 2 + dy);
    else { g.save(); g.translate(x + w / 2, meio + px * .36 + dy); g.rotate(giro); g.scale(ex, ey); g.drawImage(img, -w / 2 - img._p, -px * .36 - img.height / 2); g.restore(); }
    g.globalAlpha = 1;
    /* a luz que varre a faixa: a cópia branca aparece perto dela, indo e voltando */
    if (anim === 'brilho' || anim === 'dourado') { const c = frac(f / 3.2), onde = (c < .5 ? c * 2 : 2 - c * 2) * (L + 300) - 150, k = lim(1 - Math.abs(x + w / 2 - onde) / 110); if (k > 0) { const b = figura(p.l, '#ffffff', 'luz'); g.globalAlpha = k; g.drawImage(b, x - b._p, meio - b.height / 2); g.globalAlpha = 1; if (anim === 'dourado' && p.i % 7 === 3) estrela(x + w * .8, meio - px * .42, px * .26 * k, k); } }
    /* 'Luz que passa nas letras', de Contorno e brilho: uma varrida de tempos em tempos, com ou sem movimento e animação */
    else if (S.o.passa) { const c = f % (S.o.passa_t || 4) / 1.3; if (c < 1) { const k = lim(1 - Math.abs(x + w / 2 - (c * (L + 300) - 150)) / 100); if (k > 0) { const b = figura(p.l, '#ffffff', 'luz'); g.globalAlpha = k; g.drawImage(b, x - b._p, meio - b.height / 2); g.globalAlpha = 1; } } }
  };
  const simbolo = (x, t) => {
    const o = S.o; if (o.sim === 'nada') return; const r = S.px * .2 * (o.sim_tam || 100) / 100, v = frac(t / 1.6), m = o.sim_mov, cor = S.c2 === S.cor && S.e !== 'estadio' ? S.c1 : S.c2;
    g.save(); g.translate(x, A / 2); if (m === 'gira') { g.rotate(v * Math.PI * (o.sim === 'losango' ? 1 : 2)); const k = 1 + .5 * sino(v, 0, 1); g.scale(k, k); } else if (m === 'balanca') g.rotate(Math.sin(v * 6.283) * .35); else if (m === 'pulsa') { const k = 1 + .35 * (sino(v, 0, .25) + sino(v, .3, .55)); g.scale(k, k); }
    g.fillStyle = cor; g.beginPath();
    if (o.sim === 'presente' && imagem?.complete && imagem.naturalWidth) g.drawImage(imagem, -r * 2.2, -r * 2.2, r * 4.4, r * 4.4);
    else if (o.sim === 'estrela') { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, d = i % 2 ? r * .72 : r * 1.6; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
    else if (o.sim === 'coracao') { g.moveTo(0, r * 1.3); g.bezierCurveTo(-r * 2.3, -r * .2, -r * 1.1, -r * 1.9, 0, -r * .5); g.bezierCurveTo(r * 1.1, -r * 1.9, r * 2.3, -r * .2, 0, r * 1.3); g.fill(); }
    else if (o.sim === 'raio') { [[.35, -1.7], [-1, .25], [-.05, .25], [-.35, 1.7], [1, -.25], [.05, -.25]].forEach(([px, py]) => g.lineTo(px * r, py * r)); g.fill(); }
    else if (o.sim === 'barras') { for (const d of [-.55, .55]) { g.moveTo((d - .15) * r, r * 1.2); g.lineTo((d + .45) * r, -r * 1.2); g.lineTo((d + .9) * r, -r * 1.2); g.lineTo((d + .3) * r, r * 1.2); } g.fill(); }
    else { g.rotate(Math.PI / 4); g.fillRect(-r * .85, -r * .85, r * 1.7, r * 1.7); }
    g.restore();
  };
  let nasceu = 0;
  const desenhar = t => {
    const o = S.o, anim = o.anim; g.clearRect(0, 0, L, A); g.font = S.fonte; if (!frases.length) return;
    const ritmo = t * (o.anim_t || 100) / 100, vivo = t - nasceu;
    g.save();
    if (o.ef_flutua) g.translate(0, Math.sin(t * 2.1) * A * .06);
    if (o.ef_batida) { const v = frac(t / 1.4), k = 1 + .07 * (sino(v, 0, .18) + sino(v, .22, .4)); g.translate(L / 2, A / 2); g.scale(k, k); g.translate(-L / 2, -A / 2); }
    if (o.entrada && vivo < 1) { const k = 1 - (1 - lim(vivo)) ** 3; if (o.entrada === 'surge') g.globalAlpha = k; else g.translate(0, (o.entrada === 'cai' ? -1 : 1) * A * (1 - k)); }
    if (o.jeito === 'parado') {
      const f = frases[Math.floor(t / 4) % frases.length], k = Math.min(1, (L - 60) / f.largura); g.save(); g.translate(L / 2, A / 2); g.scale(k, k); g.translate(-L / 2, -A / 2); for (const p of f.l) uma(p, (L - f.largura) / 2 + p.x, ritmo, anim); g.restore();
    } else {
      const vao = S.px * 2.3 * (o.espaco || 100) / 100, periodo = frases.reduce((s, f) => s + f.largura + vao, 0), passo = (frases[0].largura + vao) / (o.volta || 16);
      /* "respira": a velocidade sobe e desce sem nunca voltar para trás */
      const percorrido = passo * (t + (o.respira ? Math.sin(t * .8) * .75 : 0)), andou = frac(percorrido / periodo) * periodo;
      for (let base = o.direcao === 'dir' ? andou - periodo + S.px * .5 : -andou + S.px * .5; base < L; base += periodo) {
        let x0 = base; for (const f of frases) { if (x0 < L + 40 && x0 + f.largura > -40) for (const p of f.l) { const x = x0 + p.x; if (x <= L + 40 && x + p.w >= -40) uma(p, x, ritmo, anim); } const sx = x0 + f.largura + vao / 2; if (sx > -60 && sx < L + 60) { g.globalCompositeOperation = 'source-over'; simbolo(sx, t); } x0 += f.largura + vao; }
      }
    }
    /* o degradê (e as cores girando) tinge o que já está desenhado, sem redesenhar letra por letra */
    if (o.degrade || o.ef_arco) {
      const cores = o.degrade ? [o.deg1, o.deg2, ...o.degrade === '3' ? [o.deg3] : []] : ARCO, volta = o.degrade ? o.deg_t : 4, anda = volta > 0 ? frac(t / volta) : 0, d = g.createLinearGradient(-L + anda * L, 0, L + anda * L, 0), n = cores.length * 2;
      for (let i = 0; i <= n; i++) d.addColorStop(i / n, cores[i % cores.length]); g.globalCompositeOperation = 'source-atop'; g.fillStyle = d; g.fillRect(0, -A, L, A * 3); g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    if (o.ef_faiscas) for (let i = 0; i < 9; i++) { const v = frac(t / 1.7 + i * .618), k = Math.floor(t / 1.7 + i * .618); estrela(frac(Math.sin(i * 91.7 + k * 12.3) * 437.5) * L, frac(Math.sin(i * 47.3 + k * 7.7) * 291.3) * A, S.px * .2 * sino(v, 0, .6), sino(v, 0, .6)); }
    if (o.ef_falha) { const v = frac(t / 3.6); if (v > .9) for (let i = 0; i < 3; i++) { const y = frac(Math.sin(Math.floor(t * 16) * 3.1 + i * 17) * 97) * A, alto = 8 + i * 7, d = Math.sin(Math.floor(t * 16) + i * 2) * 22; g.drawImage(e, 0, y, L, alto, d, y, L, alto); } }
    if (o.desvanece > 0) { const q = Math.min(.45, o.desvanece / L), d = g.createLinearGradient(0, 0, L, 0); d.addColorStop(0, '#000'); d.addColorStop(q, '#0000'); d.addColorStop(1 - q, '#0000'); d.addColorStop(1, '#000'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = d; g.fillRect(0, 0, L, A); g.globalCompositeOperation = 'source-over'; }
  };
  const passo = agora => { if (pausada || !e.isConnected && fora++ > 90) { rodando = false; return; } requestAnimationFrame(passo); if (!e.isConnected || agora - antes < 32) return; fora = 0; antes = agora; if (S) desenhar(agora / 1000); };
  const andar = () => { if (!rodando && !pausada) { rodando = true; fora = 0; requestAnimationFrame(passo); } };
  e._tela = { parar(v) { pausada = v; if (!v) andar(); } };
  /* o: texto, jeito, volta, anim; o desenho só recomeça quando muda o texto, a letra ou as cores */
  e.mostrar = (o, tema) => {
    e.style.fontStyle = o.italico ? 'italic' : ''; e.style.textTransform = o.maius ? 'uppercase' : '';
    if (o.imagem && o.imagem !== imagemDe) { imagemDe = o.imagem; imagem = new Image(); imagem.src = o.imagem; }
    const pronto = () => { if (!e.isConnected || !e.clientWidth) return requestAnimationFrame(pronto); if (L !== e.clientWidth || A !== e.clientHeight) { e.width = L = e.clientWidth; e.height = A = e.clientHeight; chave = ''; } const s = estilo(), k = JSON.stringify([o.mensagens, s, tema, o.entre, o.contorno, o.contorno_cor, o.relevo, o.sombra_s]); if (k !== chave) { chave = k; S = { ...s, e: tema }; S.o = o; medir(o.mensagens); nasceu = performance.now() / 1000; if (!document.fonts.check(s.fonte)) document.fonts.load(s.fonte, o.mensagens.join('')).then(() => { chave = ''; pronto(); }).catch(() => {}); } S.o = o; desenhar(antes / 1000 || performance.now() / 1000 + 1); };
    e.setAttribute('aria-label', o.mensagens.join('. ')); pronto(); andar();
  };
  return e;
}
