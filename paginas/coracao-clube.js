import { h } from './peca.js';
import { coresDe, noCoracao } from './subida.js';
import { coracaoPequeno, desenhar3d, numero3d, peca3d } from './selo3d.js';
/* O coração do clube pequeno: o mesmo 3D da subida de nível, na cor do selo que o TikTok mandou, com o número em relevo.
   Parado custa um desenho só. Quem quiser que ele rode chama gira(). */
const L = 168, POSE = .12, R = 66, MEIO = L / 2, VOLTA = 1150, feitos = new Map();
const guarda = (k, f) => { if (feitos.has(k)) return feitos.get(k); if (feitos.size > 90) feitos.delete(feitos.keys().next().value); const q = {}; feitos.set(k, q); q.p = f().then(v => q.v = v, () => { feitos.delete(k); return null; }); return q; };
/* roda: pinta também os outros ângulos. Sem isso, só a pose parada. Os algarismos são divididos entre todos da mesma cor */
const preparar = (nivel, selo, roda) => guarda([nivel, selo, !!roda].join('|'), async () => {
  const c = await coresDe('clube', nivel, selo), giro = roda ? undefined : POSE, k = Object.values(c.peca).join() + !!roda, { peca, cofre } = await guarda(k, async () => ({ peca: await coracaoPequeno(c.peca, L, giro), cofre: {} })).p;
  return { peca, numero: await numero3d(nivel, c.numero, { giro, lado: 80, cofre }), cor: c.cor };
});
export const aquecerCoracoes = (l, roda) => Promise.all(l.map(x => preparar(x.nivel, x.selo, roda).p));
/* o grande, sem número, para o Coração do clube. v: { peca, cor, luz } quando fica pronto */
export const coracaoGrande = (nivel, selo) => guarda(['g', Math.floor(nivel / 10), selo].join('|'), async () => { const c = await coresDe('clube', nivel, selo); return { ...c, peca: await peca3d('clube', 0, c.peca) }; });
/* quando a lista não traz o desenho de alguém, serve o de quem está na mesma faixa de nível */
export const comSelos = l => { const f = x => Math.floor(x.nivel / 10), por = {}; for (const x of l) if (x.selo) por[f(x)] ||= x.selo; return l.map(x => x.selo ? x : { ...x, selo: por[f(x)] }); };
/* aoVestir recebe a cor do selo, para quem quiser combinar o resto */
export function coracaoDoClube({ nivel, selo }, { roda = false, aoVestir } = {}) {
  const c = h('canvas.insignia.nova', { width: L, height: L, role: 'img', ariaLabel: `Clube de fãs, nível ${nivel}` }), g = c.getContext('2d'), q = preparar(nivel, selo, roda); let vez = 0;
  const pinta = (giro, s = 1) => { const { peca, numero } = q.v; g.clearRect(0, 0, L, L); desenhar3d(g, peca, MEIO, MEIO, R * s, giro); noCoracao(g, numero, MEIO, MEIO, R * s, giro, 1); }, pronto = () => { if (!q.v) return; aoVestir?.(q.v.cor); pinta(POSE); };
  c.gira = (espera = 0) => q.p.then(() => { if (!q.v) return; const meu = ++vez; let t0; const passo = t => { if (meu !== vez) return; t0 ??= t + espera; const u = Math.min(1, Math.max(0, (t - t0) / VOLTA)); pinta(POSE - (1 - (1 - u) ** 3) * Math.PI * 2, 1 + .16 * Math.sin(Math.PI * u) ** 2); if (u < 1 && (c.isConnected || u < .1)) requestAnimationFrame(passo); else pinta(POSE); }; requestAnimationFrame(passo); });
  q.v ? pronto() : q.p.then(pronto); return c;
}
