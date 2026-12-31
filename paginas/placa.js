/* Prepara a placa de vídeo para as cenas em 3D sem travar a página: monta os programas, espera ficarem prontos e só então deixa a cena usar. */
const pausa = ms => new Promise(r => setTimeout(r, ms));
/* pares: [[vértice, fragmento]]. Todos começam a montar juntos, e a página segue livre enquanto isso */
export async function programas(g, pares) {
  const par = g.getExtension('KHR_parallel_shader_compile'), l = pares.map(([a, b]) => { const p = g.createProgram(), hs = [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]].map(([t, s]) => { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); return h; }); g.linkProgram(p); return { p, hs }; });
  g.flush(); if (par) while (!g.isContextLost() && l.some(q => !g.getProgramParameter(q.p, par.COMPLETION_STATUS_KHR))) await pausa(12);
  return l.map(({ p, hs }) => { if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw Error(hs.map(h => g.getShaderInfoLog(h)).join('') || g.getProgramInfoLog(p)); for (const h of hs) g.deleteShader(h); /* já está dentro do programa */ const u = {}; return { p, u: n => n in u ? u[n] : u[n] = g.getUniformLocation(p, n) }; });
}
/* espera a placa terminar tudo que já foi pedido */
export async function assentar(g) { const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); if (!f) return; while (!g.isContextLost() && g.getSyncParameter(f, g.SYNC_STATUS) !== g.SIGNALED) await pausa(12); g.deleteSync(f); }
/* o alerta espera a cena 3D só até aqui. Se não der tempo, ele sai com o desenho antigo, e a 3D fica pronta para o próximo */
export const ESPERA = 1500; export const noPrazo = (p, ms = ESPERA) => p && (globalThis.CHEIO_3D ? p : Promise.race([p, pausa(ms)]));
/* Num teste ninguém tem pressa: a cena espera a placa e nunca troca pelo desenho antigo. O painel liga painel, e usa cena(nome) para o OBS só começar quando a prévia também estiver pronta. Na live, o OBS nunca espera o painel. */
export const PACIENCIA = 12000, preparo = { painel: false, /* ligado só enquanto uma cena em baixo desempenho desenha: menos pontos e sem sombra */ baixo: false, cena: () => null };
