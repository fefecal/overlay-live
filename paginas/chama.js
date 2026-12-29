/* Fogo de desenho em volta de uma foto redonda: línguas cheias que sobem, miolo claro e gotas que se soltam.
   Uma tela pequena a 30 quadros por segundo, parada quando sai da página. */
export const CORES_CHAMA = { ouro: ['#ff6a14', '#ffab1f', '#ffe27a'], azul: ['#1d5cff', '#3fb4ff', '#d6f6ff'], rosa: ['#e62878', '#ff72b4', '#ffe0ef'] };
export function chama(lado = 200, cores = CORES_CHAMA.ouro) {
  const e = document.createElement("canvas"), K = 1.5; e.width = e.height = lado * K; e.className = 'chama-1'; const g = e.getContext('2d');
  const S = lado / 200, R = 56 * S, cx = lado / 2, cy = lado * .62; let pausada = false, antes = 0, q = 0;
  /* cada língua nasce na borda da foto (ângulo a, 0 é o alto) e sobe */
  const linguas = [[-1.95, 34, 15], [-1.35, 52, 20], [-.75, 62, 23], [-.12, 88, 28], [.5, 66, 23], [1.15, 54, 20], [1.85, 36, 15]];
  const gotas = Array.from({ length: 6 }, (_, i) => ({ f: i / 6, x: Math.sin(i * 2.4) * 58, v: .5 + (i % 3) * .12 }));
  const lingua = (a, alt, larg, t, i, escala, cor) => {
    const vivo = 1 + .2 * Math.sin(t * 7.3 + i * 1.7) + .12 * Math.sin(t * 11.9 + i * 4.1), h = alt * S * vivo * escala, w = larg * S * escala, r = R - 4 * S;
    const bx = cx + Math.sin(a) * r, by = cy - Math.cos(a) * r, tx = bx + Math.sin(a) * h * .34 + Math.sin(t * 5.1 + i * 2) * 7 * S, ty = by - h * (.55 + .45 * Math.max(0, Math.cos(a))), dobra = Math.sin(t * 6.4 + i * 3) * 11 * S;
    g.fillStyle = cor; g.beginPath(); g.moveTo(bx - w, by + w * .3); g.bezierCurveTo(bx - w * 1.15, by - h * .38, tx + dobra - w * .2, ty + h * .34, tx, ty); g.bezierCurveTo(tx + dobra * .2 + w * .1, ty + h * .3, bx + w * 1.15, by - h * .34, bx + w, by + w * .3); g.quadraticCurveTo(bx, by + w * 1.1, bx - w, by + w * .3); g.fill();
  };
  const desenhar = t => {
    g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, lado, lado);
    for (const [camada, escala] of [[0, 1], [1, .7], [2, .4]]) { g.fillStyle = cores[camada]; g.beginPath(); g.arc(cx, cy + 1 * S, R + (7 - camada * 3) * S, 0, 7); g.fill(); linguas.forEach(([a, alt, larg], i) => lingua(a, alt, larg, t + camada * .11, i, escala, cores[camada])); }
    for (const [i, p] of gotas.entries()) { const v = (t * p.v + p.f) % 1, x = cx + p.x * S * (1 - v * .3) + Math.sin(t * 4 + i) * 4 * S, y = cy - R * .5 - v * 92 * S, r = 5.5 * S * (1 - v); if (r < .5) continue; g.fillStyle = cores[i % 2 + 1]; g.beginPath(); g.moveTo(x, y - r * 2.1); g.quadraticCurveTo(x + r * 1.3, y, x, y + r); g.quadraticCurveTo(x - r * 1.3, y, x, y - r * 2.1); g.fill(); }
  };
  const passo = agora => { if (pausada || !e.isConnected && q++ > 90) { antes = 0; return; } requestAnimationFrame(passo); if (!e.isConnected || agora - antes < 32) return; q = 0; antes = agora; desenhar(agora / 1000); };
  desenhar(.4); requestAnimationFrame(passo);
  e._tela = { parar(v) { if (v === pausada) return; pausada = v; if (!v) { q = 0; requestAnimationFrame(passo); } } };
  e.cores = c => { if (c !== cores) { cores = c; desenhar(performance.now() / 1000); } };
  return e;
}
