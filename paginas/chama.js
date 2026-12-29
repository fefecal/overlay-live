/* Fogo em volta de uma foto redonda: três camadas de línguas em degradê, miolo claro, halo quente e brasas que sobem.
   Uma tela pequena a 30 quadros por segundo, parada quando sai da página. Cores: [fundo, meio, claro, miolo]. */
export const CORES_CHAMA = { ouro: ['#e8290b', '#ff8a00', '#ffc62b', '#fff4bd'], azul: ['#1630d8', '#1e8bff', '#5fd4ff', '#eafcff'], rosa: ['#b8106a', '#f23f93', '#ff8fc6', '#fff0f7'] };
const alfa = (c, a) => c + Math.round(a * 255).toString(16).padStart(2, '0');
export function chama(lado = 200, cores = CORES_CHAMA.ouro) {
  const e = document.createElement("canvas"), K = 1.5; e.width = e.height = lado * K; e.className = 'chama-1'; const g = e.getContext('2d');
  const S = lado / 200, R = 56 * S, cx = lado / 2, cy = lado * .64; let pausada = false, antes = 0, q = 0, tintas, semHalo = false;
  /* cada língua nasce na borda da foto (ângulo a, 0 é o alto): [ângulo, altura, largura, para onde a ponta vira] */
  const linguas = [[-2.2, 22, 12, -1], [-1.72, 40, 14, -1], [-1.24, 50, 17, 1], [-.82, 70, 19, -1], [-.4, 58, 18, 1], [0, 94, 24, 1], [.42, 60, 18, -1], [.86, 74, 19, 1], [1.3, 48, 17, -1], [1.76, 40, 14, 1], [2.22, 22, 12, 1]];
  const brasas = Array.from({ length: 9 }, (_, i) => ({ f: (i * .618) % 1, x: Math.sin(i * 2.4) * 62, v: .42 + (i % 4) * .09, r: 2.2 + (i % 3) * .8 }));
  const pintar = () => {
    const corpo = (de, ate, a) => { const l = g.createLinearGradient(0, cy + R, 0, cy - R - 82 * S); l.addColorStop(0, de); l.addColorStop(.55, de); l.addColorStop(1, alfa(ate, a)); return l; };
    const halo = g.createRadialGradient(cx, cy - 10 * S, R * .7, cx, cy - 10 * S, R * 1.45); halo.addColorStop(0, alfa(cores[1], .55)); halo.addColorStop(.55, alfa(cores[0], .2)); halo.addColorStop(1, alfa(cores[0], 0));
    tintas = { halo, camadas: [corpo(cores[0], cores[0], .15), corpo(cores[1], cores[0], .55), corpo(cores[2], cores[1], .65), corpo(cores[3], cores[2], .5)] };
  };
  /* a ponta faz um S: sobe, dobra para um lado e vira de volta */
  const lingua = ([a, alt, larg, vira], t, i, escala) => {
    const vivo = 1 + .17 * Math.sin(t * 6.1 + i * 1.7) + .11 * Math.sin(t * 9.7 + i * 4.1) + .06 * Math.sin(t * 15.3 + i), h = alt * .56 * S * vivo * (.35 + escala * .65), w = larg * S * escala, r = R - 5 * S, sobe = .5 + .5 * Math.max(0, Math.cos(a));
    const bx = cx + Math.sin(a) * r, by = cy - Math.cos(a) * r, vento = Math.sin(t * 3.7 + i * 2.2) * 6 * S, tx = bx + Math.sin(a) * h * .3 + vira * w * .55 + vento, ty = by - h * sobe - w * .4, curva = Math.sin(t * 5.2 + i * 3) * 8 * S;
    g.beginPath(); g.moveTo(bx - w, by + w * .25);
    g.bezierCurveTo(bx - w * 1.2, by - h * .3, tx - vira * w * 1.25 + curva, ty + h * .46, tx, ty);
    g.bezierCurveTo(tx - vira * w * .2 + curva, ty + h * .34, bx + w * 1.35, by - h * .36, bx + w, by + w * .25);
    g.quadraticCurveTo(bx, by + w * 1.15, bx - w, by + w * .25); g.fill();
  };
  const desenhar = t => {
    g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, lado, lado);
    g.fillStyle = tintas.halo; g.globalAlpha = .85 + .15 * Math.sin(t * 4.3); if (!semHalo) g.fillRect(0, 0, lado, lado); g.globalAlpha = 1;
    [1, .76, .52, .3].forEach((escala, c) => { g.fillStyle = tintas.camadas[c]; g.beginPath(); g.arc(cx, cy, R + (8 - c * 2.6) * S, 0, 7); g.fill(); linguas.forEach((l, i) => lingua(l, t + c * .13, i, escala)); });
    g.globalCompositeOperation = 'lighter';
    for (const p of brasas) { const v = (t * p.v + p.f) % 1, x = cx + p.x * S * (1 - v * .35) + Math.sin(t * 3 + p.f * 9) * 6 * S, y = cy - R * .6 - v * 80 * S, r = p.r * S * (1 - v * .7); g.globalAlpha = Math.min(1, v * 6) * (1 - v); g.fillStyle = cores[1]; g.beginPath(); g.arc(x, y, r * 2.2, 0, 7); g.fill(); g.fillStyle = cores[3]; g.beginPath(); g.ellipse(x, y, r * .7, r * 1.3, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  };
  const passo = agora => { if (pausada || !e.isConnected && q++ > 90) { antes = 0; return; } requestAnimationFrame(passo); if (!e.isConnected || agora - antes < 32) return; q = 0; antes = agora; desenhar(agora / 1000); };
  pintar(); desenhar(.4); requestAnimationFrame(passo);
  e._tela = { parar(v) { if (v === pausada) return; pausada = v; if (!v) { q = 0; requestAnimationFrame(passo); } } };
  e.halo = v => { if (semHalo !== !v) { semHalo = !v; desenhar(performance.now() / 1000); } };
  e.cores = c => { if (c !== cores) { cores = c; pintar(); desenhar(performance.now() / 1000); } };
  return e;
}
