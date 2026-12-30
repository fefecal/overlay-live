/* Passa por uma cena inteira sem desenhar e devolve os sons dela, cada um com o seu instante. Ver partitura(), em som-cena.js. */
import * as Som from './som-cena.js';
const nada = () => {};
const grad = { addColorStop: nada }, g2d = new Proxy({}, { get: (o, k) => k in o ? o[k] : /Gradient|Pattern/.test(String(k)) ? () => grad : k === 'measureText' ? () => ({ width: 100 }) : nada, set: (o, k, v) => { o[k] = v; return true; } });
/* a tela de mentira: guarda números, e desenhar não faz nada. Cena com placa de vídeo olha T.ensaio e não desenha: são centenas de quadros de uma vez */
const telaVazia = T => { const meu = { g: g2d, p: [], aneis: [], ensaio: true }; return new Proxy(meu, { get: (o, k) => k in o ? o[k] : typeof T[k] === 'function' ? nada : T[k], set: (o, k, v) => { o[k] = v; return true; } }); };
/* cópia do estado da cena, para o ensaio não gastar o de verdade. Imagens e funções são as mesmas */
const copia = (v, vistos = new Map()) => { if (!v || typeof v !== 'object') return v; if (vistos.has(v)) return vistos.get(v); if (v instanceof Set) return new Set(v); const p = Object.getPrototypeOf(v); if (Array.isArray(v)) { const l = []; vistos.set(v, l); for (const x of v) l.push(copia(x, vistos)); return l; } if (p !== Object.prototype) return v; const o = {}; vistos.set(v, o); for (const k in v) o[k] = k === 'cena' ? v[k] : copia(v[k], vistos); return o; };
/* estado: o da cena, com t, feito e uma(). quadro(T, estado, dt) desenha um instante. ouvidos recebe os momentos que já têm o som marcado */
export function ensaiar(T, estado, dura, quadro, ouvidos) { const PASSO = dura > 12 ? .1 : .05;
  const sons = [], E = copia(estado), V = telaVazia(T); let em = 0, id = null; E.t = 0;
  const uma = dono => { dono.feito = new Set(dono.feito); dono.uma = (nome, quando, f) => { if (E.t < quando || dono.feito.has(nome)) return; dono.feito.add(nome); em = quando > E.t - PASSO - .001 ? Math.max(0, quando) : E.t; id = nome; try { f(); } finally { id = null; } }; };
  uma(E); if (E.s?.uma) uma(E.s);
  try { Som.ensaiando(toca => { if (id == null) return; ouvidos.add(id); sons.push([em, toca]); }, () => { for (let t = 0; t < dura; t += PASSO) { E.t = t; quadro(V, E, PASSO); } }); } catch (e) { console.error(e); ouvidos.clear(); return []; } /* sem ensaio, cada som sai na hora do quadro dele */
  return sons;
}
