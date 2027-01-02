/* A joia e o coração do selo em 3D, para a festa de subida de nível. Cada folha é um giro já desenhado, em cinza; a cor entra aqui,
   e é a do selo que o TikTok mandou. Uma folha só é lida quando alguém sobe de nível. */
const T = 288, FOLHAS = [() => import('./selo3d-joia0.js'), () => import('./selo3d-joia1.js'), () => import('./selo3d-joia2.js'), () => import('./selo3d-joia3.js')], CORACAO = () => import('./selo3d-coracao.js');
const VOLTA = [4, 6, 8, 8], LADO = { joia: 1.16, clube: 1.14 }, guardadas = new Map();
export const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mistura = (a, b, k) => { const A = rgb(a), B = rgb(b); return '#' + A.map((x, i) => Math.round(x + (B[i] - x) * k).toString(16).padStart(2, '0')).join(''); };
const tela = (w, a = w) => { const c = document.createElement('canvas'); c.width = w; c.height = a; return c; }, respira = () => new Promise(f => setTimeout(f));
/* de sombra a cor e de cor a luz, em 256 passos */
const rampa = (a, b, c, meio) => { const A = rgb(a), B = rgb(b), C = rgb(c), r = new Float32Array(768); for (let i = 0; i < 256; i++) { const q = i / 255, m = q / meio, w = (q - meio) / (1 - meio); for (let z = 0; z < 3; z++) r[i * 3 + z] = q < meio ? A[z] + (B[z] - A[z]) * m : B[z] + (C[z] - B[z]) * w; } return r; };
/* quem pinta os quadros de uma folha, na cor pedida. corte: 0 a 3 para a joia. cores: { cor, cor2, som, luz, fio }. fio é a cor das arestas da joia e do friso do coração */
async function pintor(tipo, corte, cores) {
  const joia = tipo !== 'clube';
  const im = new Image(); im.src = (await (joia ? FOLHAS[corte] : CORACAO)()).default; await im.decode(); /* sem prazo: num PC ocupado demora, mas a festa sai */ const n = joia ? 24 : 36, col = joia ? 6 : 9, lin = n / col, le = tela(T, T * 4), g = le.getContext('2d', { willReadFrequently: true }), P = T * T * 4;
  const { cor, cor2, som, luz, fio } = cores, A = rampa(som, cor, '#ffffff', .62), B = rampa(mistura(som, cor2, .12), cor2, '#ffffff', .62), F = rgb(fio), E = rampa(mistura(som, cor, .18), cor, luz, .7), X = rampa(mistura(som, fio, .5), fio, '#ffffff', .74);
  return { n, pinta(i) {
    g.clearRect(0, 0, T, T * 4); for (let c = 0; c < 4; c++) g.drawImage(im, i % col * T, (c * lin + (i / col | 0)) * T, T, T, 0, c * T, T, T);
    const v = g.getImageData(0, 0, T, T * 4).data, c = tela(T), o = c.getContext('2d'), s = o.createImageData(T, T), p = s.data;
    for (let j = 0; j < P; j += 4) {
      const a = v[3 * P + j]; if (a < 8) continue; p[j + 3] = a;
      if (joia) { const l = v[j] * .3 + v[j + 1] * .5 + v[j + 2] * .2, L = (l | 0) * 3, m = Math.min(1, Math.max(0, (v[2 * P + j] / 255 - .5) * 2.2 + .5)), e = v[P + j] / 255 * .78; for (let z = 0; z < 3; z++) { const x = A[L + z] * (1 - m) + B[L + z] * m + (v[j + z] - l) * 1.1; p[j + z] = x + (F[z] - x) * e; } }
      else { const L = Math.min(255, v[j] * 1.24 | 0) * 3, m = v[2 * P + j] / 255, e = v[P + j] / 255 * .95; for (let z = 0; z < 3; z++) { const x = E[L + z] * (1 - m) + X[L + z] * m; p[j + z] = x + (255 - x) * e; } }
    }
    o.putImageData(s, 0, 0); return c;
  } };
}
export async function peca3d(tipo, corte, cores) {
  const joia = tipo !== 'clube', k = [tipo, corte, ...Object.values(cores)].join(); if (guardadas.has(k)) { const p = guardadas.get(k); guardadas.delete(k); guardadas.set(k, p); return p; }
  const { n, pinta } = await pintor(tipo, corte, cores), quadros = []; for (let i = 0; i < n; i++) { quadros.push(pinta(i)); if (i % 2) await respira(); /* dois quadros por vez, para não engasgar a live */ }
  const r = { tipo, quadros, n, volta: joia ? Math.PI * 2 / VOLTA[corte] : Math.PI, lado: LADO[joia ? 'joia' : 'clube'], ...cores, mini: [], foco: [] };
  /* pequenos: os que voam em volta, e os fora de foco, que passam perto da câmera */
  for (let i = 0; i < 12; i++) { const q = quadros[Math.round(i * n / 12) % n], m = tela(144), c = tela(72), d = m.getContext('2d'); d.imageSmoothingQuality = 'high'; d.drawImage(q, 0, 0, 144, 144); c.getContext('2d').drawImage(m, 0, 0, 72, 72); r.mini.push(c); if (i % 3) continue; const b = tela(160), e = b.getContext('2d'); e.filter = 'blur(7px)'; e.drawImage(m, 24, 24, 112, 112); r.foco.push(b); }
  if (guardadas.size > 2) guardadas.delete(guardadas.keys().next().value); guardadas.set(k, r); return r;
}
/* o coração em tamanho de insígnia: w pontos de lado e, quando fica parado, só os quadros daquele giro. Serve no desenhar3d */
export async function coracaoPequeno(cores, w, giro) {
  const { n, pinta } = await pintor('clube', 0, cores), f = ((giro / Math.PI * n) % n + n) % n | 0, quadros = []; for (let i = 0; i < n; i++) { if (giro !== undefined && i !== f && i !== (f + 1) % n) continue; const c = quadros[i] = tela(w), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pinta(i), 0, 0, w, w); if (i % 2) await respira(); }
  return { quadros, n, volta: Math.PI, lado: LADO.clube };
}
/* r é meia largura. Entre dois quadros do giro um se dissolve no outro; no giro rápido não precisa */
export function desenhar3d(g, p, x, y, r, giro, { sx = 1, sy = 1, ang = 0, al = 1, acende = 0, rapido = false } = {}) {
  if (al <= .01 || r <= .5) return; const f = ((giro / p.volta * p.n) % p.n + p.n) % p.n, i = rapido ? Math.round(f) % p.n : f | 0, q = rapido ? 0 : f - i, L = r * p.lado * 2; g.save(); g.globalAlpha *= al; g.translate(x, y); if (ang) g.rotate(ang); g.scale(sx, sy); const a = g.globalAlpha; g.drawImage(p.quadros[i], -L / 2, -L / 2, L, L);
  if (q > .06) { g.globalAlpha = a * q; g.drawImage(p.quadros[(i + 1) % p.n], -L / 2, -L / 2, L, L); } if (acende > .02) { g.globalCompositeOperation = 'lighter'; for (let k = acende; k > 0; k -= 1) { g.globalAlpha = a * Math.min(1, k); g.drawImage(p.quadros[i], -L / 2, -L / 2, L, L); } } g.restore();
}
/* O número em 3D de verdade: cada algarismo é uma peça com base, lateral e topo, desenhada em 35 ângulos, e gira com o selo.
   A primeira linha da tira é a peça inteira; a segunda é só o topo, que passa por cima da base do vizinho. cores: { som, topo, meio, lado } */
const D = 120, GRAUS = 35, PASSO = Math.PI / 36; let folhaNumero;
export async function numero3d(n, { som, topo = '#ffffff', meio, lado }, { giro, lado: W = D, cofre: tiras = {} } = {}) { /* para o número pequeno: lado é o tamanho de cada quadro, giro pede só os ângulos dali, e o cofre guarda algarismos já pintados nas mesmas cores */
  const parado = giro !== undefined, de = parado ? giro / PASSO + 17 | 0 : 0, quantos = parado ? 2 : GRAUS;
  folhaNumero ||= (await import('./selo3d-numero.js')).default; const t = [...String(n)].map(Number), X = rampa(lado, meio, topo, .66), B = rampa(mistura(som, '#000000', .55), mistura(som, '#000000', .12), mistura(som, '#ffffff', .4), .6);
  for (const d of new Set(t)) {
    if (tiras[d]) continue;
    const im = new Image(); im.src = folhaNumero[d][1]; await im.decode(); const c = tela(W * quantos, W * 2), g = c.getContext('2d'), um = W !== D && tela(D), u = um && um.getContext('2d'), le = tela(D, D * 4), l = le.getContext('2d', { willReadFrequently: true }), P = D * D * 4;
    g.imageSmoothingQuality = 'high'; const poe = (q, x, y) => um ? (u.putImageData(q, 0, 0), g.drawImage(um, x, y, W, W)) : g.putImageData(q, x, y);
    for (let i = de; i < de + quantos; i++) {
      l.clearRect(0, 0, D, D * 4); for (let k = 0; k < 4; k++) l.drawImage(im, i % 7 * D, (k * 5 + (i / 7 | 0)) * D, D, D, 0, k * D, D, D); const v = l.getImageData(0, 0, D, D * 4).data, a = g.createImageData(D, D), b = g.createImageData(D, D);
      for (let j = 0; j < P; j += 4) { const al = v[3 * P + j]; if (al < 8) continue; const L = v[j] * 3, m = v[2 * P + j] / 255, e = v[P + j] / 255; for (let z = 0; z < 3; z++) { const x = X[L + z] * (1 - m) + B[L + z] * m; a.data[j + z] = b.data[j + z] = x + (255 - x) * e; } a.data[j + 3] = al; b.data[j + 3] = al * Math.max(0, 1 - m * 1.6); }
      poe(a, (i - de) * W, 0); poe(b, (i - de) * W, W);
    } tiras[d] = c; await respira();
  }
  const w = t.reduce((s, d) => s + folhaNumero[d][0], 0); let x = -w / 2; return { w, de, W, l: t.map(d => { const L = folhaNumero[d][0], r = { c: tiras[d], x: x + L / 2 }; x += L; return r; }) };
}
/* (x, y) é o eixo do giro, alto a altura dos algarismos, fundo a distância do eixo até a base do número */
export function desenharNumero(g, q, x, y, alto, giro, { fundo = 0, sx = 1, sy = 1, al = 1, acende = 0 } = {}) {
  const c = Math.cos(giro), s = Math.sin(giro); al *= Math.min(1, Math.max(0, (c - .03) * 14)); if (al <= .01 || alto < 1) return; const k = alto / 1.34, f = Math.min(GRAUS - 1, Math.max(0, giro / PASSO + 17)), i = Math.min(GRAUS - 2, f | 0), mix = f - i, L = k * 2;
  const pecas = q.l.map(p => ({ c: p.c, x: c * p.x * k - s * fundo, z: s * p.x })).sort((a, b) => a.z - b.z); g.save(); g.translate(x, y); g.scale(sx, sy); const A = g.globalAlpha * al;
  const W = q.W, passa = (lin, a) => { for (const p of pecas) { g.globalAlpha = A * a; g.drawImage(p.c, (i - q.de) * W, lin * W, W, W, p.x - L / 2, -L / 2, L, L); if (mix > .06) { g.globalAlpha = A * a * mix; g.drawImage(p.c, (i + 1 - q.de) * W, lin * W, W, W, p.x - L / 2, -L / 2, L, L); } } };
  passa(0, 1); if (q.l.length > 1 && c > .6) passa(1, 1); if (acende > .02) { g.globalCompositeOperation = 'lighter'; passa(1, Math.min(1, acende)); } g.restore();
}
