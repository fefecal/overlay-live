/* Efeitos da letra, para qualquer overlay e qualquer tema: sombra, 3D, contorno, brilho, metal e outros.
   Sem escolha ("Do tema") nada daqui roda: cada tema continua com o acabamento dele.
   A letra é desenhada em canvas, como nos temas desenhados: o Chromium do OBS às vezes não pinta degradê em texto comum. */
export const EFEITOS = [['', 'Do tema'], ['sem', 'Sem efeito'], ['suave', 'Sombra suave'], ['dura', 'Sombra dura'], ['relevo', '3D'], ['contorno', 'Contorno'], ['duplo', 'Contorno duplo'], ['brilho', 'Brilho'], ['metal', 'Metal'], ['degrade', 'Degradê']];
export const METAIS = [['casa', 'Cor de cada texto'], ['ouro', 'Ouro'], ['prata', 'Prata'], ['bronze', 'Bronze'], ['rose', 'Ouro rosa'], ['gelo', 'Gelo'], ['fogo', 'Fogo'], ['aco', 'Aço escuro']];
const LADOS = [['b', 'Para baixo'], ['bd', 'Para baixo e direita'], ['d', 'Para a direita'], ['cd', 'Para cima e direita'], ['c', 'Para cima'], ['ce', 'Para cima e esquerda'], ['e', 'Para a esquerda'], ['be', 'Para baixo e esquerda']];
const g = 'Letra', COM_PESO = ['Figtree', 'Onest'], tem = (...l) => o => l.includes(o.ef) || l.includes(o.ef_tit);
export const IDS_EFEITO = ['ef', 'ef_forca', 'ef_dir', 'ef_cor', 'ef_metal', 'ef_onde', 'ef_tit'], IDS_LETRA = ['letra_peso', 'letra_mai'];
export const opcoesEfeito = () => [
  { id: 'ef', nome: 'Efeito da letra', tipo: 'escolha', itens: EFEITOS, padrao: '', refaz: true, g },
  { id: 'ef_forca', nome: 'Força do efeito', tipo: 'faixa', min: 20, max: 200, padrao: 100, unidade: '%', g, se: o => (o.ef && o.ef !== 'sem') || (o.ef_tit && o.ef_tit !== 'sem') },
  { id: 'ef_dir', nome: 'Para que lado', tipo: 'escolha', itens: LADOS, padrao: 'bd', g, se: tem('suave', 'dura', 'relevo', 'degrade') },
  { id: 'ef_cor', nome: 'Cor do efeito', tipo: 'cor', auto: true, padrao: '', g, se: tem('suave', 'dura', 'relevo', 'contorno', 'duplo', 'brilho', 'degrade') },
  { id: 'ef_metal', nome: 'Qual metal', tipo: 'escolha', itens: METAIS, padrao: 'casa', g, se: tem('metal') },
  { id: 'ef_onde', nome: 'Onde vale o efeito', tipo: 'escolha', itens: [['principal', 'Títulos, nomes e números'], ['tudo', 'Em todos os textos']], padrao: 'principal', refaz: true, g, se: o => !!o.ef },
  { id: 'ef_tit', nome: 'Efeito do título', tipo: 'escolha', itens: [['', 'Igual às outras letras'], ...EFEITOS.slice(1)], padrao: '', refaz: true, g },
  /* só as letras que têm mais de uma grossura no arquivo */ { id: 'letra_peso', nome: 'Grossura da letra', tipo: 'escolha', itens: [['', 'Do tema'], ['300', 'Fina'], ['500', 'Média'], ['700', 'Grossa'], ['900', 'Extra grossa']], padrao: '', refaz: true, g, se: o => COM_PESO.includes(o.letra) },
  { id: 'letra_mai', nome: 'Maiúsculas', tipo: 'escolha', itens: [['', 'Do tema'], ['sim', 'Tudo em maiúsculas'], ['nao', 'Como foi escrito']], padrao: '', refaz: true, g },
];
/* há efeito em alguma letra? E o efeito que vale neste texto: o título pode ter o dele */
export const temEfeito = o => !!(o?.ef || o?.ef_tit);
export const efeitoDe = (o, e) => o?.ef_tit && e?.closest?.('.tit') ? { ...o, ef: o.ef_tit } : o;
/* qualquer cor do CSS vira [r, g, b] */
let prova; const lidas = new Map();
export const rgb = c => { let v = lidas.get(c); if (!v) { prova ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); prova.clearRect(0, 0, 1, 1); prova.fillStyle = '#fff'; prova.fillStyle = c; prova.fillRect(0, 0, 1, 1); v = [...prova.getImageData(0, 0, 1, 1).data].slice(0, 3); if (lidas.size > 400) lidas.clear(); lidas.set(c, v); } return v; };
const RAIO = Math.SQRT1_2, VETOR = { b: [0, 1], bd: [RAIO, RAIO], d: [1, 0], cd: [RAIO, -RAIO], c: [0, -1], ce: [-RAIO, -RAIO], e: [-1, 0], be: [-RAIO, RAIO] };
const lim = v => Math.max(0, Math.min(255, Math.round(v))), mix = (a, b, q) => a.map((v, i) => v + (b[i] - v) * q), css = (c, a = 1) => `rgba(${c.map(lim).join()},${a})`, luz = c => (c[0] * .299 + c[1] * .587 + c[2] * .114) / 255, BRANCO = [255, 255, 255], PRETO = [10, 10, 16];
/* o lado da sombra fica mais quente e vivo, como em metal e tinta de verdade: ouro vai para laranja, não para verde */
const escuro = (c, q) => mix(c.map(v => v * v / 255), [0, 0, 0], q * .75);
/* claro, corpo, vinco, luz de baixo, contorno: a mesma ordem das letras do Metálico */
const RECEITA = { ouro: ['#fffbe0', '#ffd64f', '#f0a01c', '#ffe08a', '#45200a'], prata: ['#f4f7fc', '#cfd9e9', '#8494b0', '#e2e9f4', '#1c2436'], bronze: ['#ffe3c4', '#f0a066', '#b8622a', '#ffc795', '#381706'], rose: ['#fff3ee', '#f7b9a6', '#d17d72', '#ffd9cb', '#43161a'], gelo: ['#ffffff', '#9fe8ff', '#37a4f0', '#c4f4ff', '#0a2350'], fogo: ['#fff7b8', '#ffb52e', '#ff5a1c', '#ff9a3d', '#4a0c05'], aco: ['#dfe6f2', '#8a96ad', '#3f4a60', '#a9b5ca', '#05070c'] };
const metalDe = (o, c) => RECEITA[o.ef_metal] || [css(mix(c, BRANCO, .82)), css(c), css(escuro(c, .34)), css(mix(c, BRANCO, .45)), css(mix(c, [0, 0, 0], .84))];
/* quanto sobra em volta da letra, em partes da altura dela */
export const folgaDe = o => ({ sem: .12, suave: .3, dura: .2, relevo: .3, contorno: .22, duplo: .34, brilho: .62, metal: .3, degrade: .3 }[o.ef] || .3) * Math.max(1, (o.ef_forca || 100) / 100);
export const chaveDe = o => IDS_EFEITO.map(k => o[k] ?? '').join('|');
/* g já está na escala certa e com a fonte posta; "cada" chama f(letra) com o ponto de base em 0,0; c é a cor do texto em [r, g, b]; alto: a altura das maiúsculas */
export function pintarEfeito(g, cada, { px, K, c, o, alto, placa = -1 }) {
  const f = (o.ef_forca || 100) / 100, [dx, dy] = VETOR[o.ef_dir] || VETOR.bd, pequena = Math.max(0, Math.min(1, (34 - px) / 20)), cor = o.ef_cor ? rgb(o.ef_cor) : null; g.lineJoin = 'round'; g.textAlign = 'center';
  /* letra escura mora em placa clara: o efeito dela é claro, senão vira um borrão */
  const noClaro = placa >= 0 ? placa > .58 && luz(c) < placa - .12 : luz(c) < (placa === -2 ? .5 : .3), NADA = [0, 0, 0], longe = noClaro ? BRANCO : NADA, rumo = q => mix(c, longe, q);
  const sombra = (q, cor, x = 0, y = 0) => { g.shadowColor = cor; g.shadowBlur = q * K; g.shadowOffsetX = x * K; g.shadowOffsetY = y * K; }, limpa = () => sombra(0, '#0000'), cheio = (cor, x = 0, y = 0) => { g.fillStyle = cor; cada(l => g.fillText(l, x, y)); }, traco = (cor, w, x = 0, y = 0) => { g.strokeStyle = cor; g.lineWidth = w; cada(l => g.strokeText(l, x, y)); };
  /* a letra pequena perde o miolo antes da grande: o contorno dela é mais fino */
  const fio = q => Math.max(px * q * (1 - .3 * pequena), 1.2), desce = (a, b) => { const G = g.createLinearGradient(0, -alto, 0, px * .05); G.addColorStop(0, css(a)); G.addColorStop(.55, css(c)); G.addColorStop(1, css(b)); return G; };
  if (o.ef === 'sem') return cheio(css(c));
  if (o.ef === 'suave') { const s = cor || NADA, a = noClaro ? .34 : .85; for (const [b, d] of [[.2, .07], [.08, .035]]) { sombra(px * b * f, css(s, a), dx * px * d * f, dy * px * d * f); cheio(css(c)); } limpa(); return cheio(css(c)); }
  if (o.ef === 'dura') { const s = cor || (noClaro ? mix(c, BRANCO, .62) : mix(c, NADA, .8)), d = px * .09 * f; if (!noClaro) { traco(css(s), fio(.05), dx * d, dy * d); traco(css(s), fio(.05)); } cheio(css(s), dx * d, dy * d); return cheio(css(c)); }
  if (o.ef === 'relevo' && noClaro) { /* letra escura em placa clara: o bloco é um tom claro dela, curto e com um fio branco na quina */ const lado = cor || mix(c, BRANCO, .5), D = px * .11 * f, n = Math.max(3, Math.min(18, Math.ceil(D * K))); for (let i = n; i > 0; i--) cheio(css(mix(lado, c, .35 * (1 - i / n))), dx * D * i / n, dy * D * i / n); return cheio(css(c)); }
  if (o.ef === 'relevo') {
    const lado = cor || escuro(c, .45), fundo = mix(lado, NADA, .5), borda = mix(lado, NADA, .82), D = px * .2 * f * (1 - .25 * pequena), n = Math.max(3, Math.min(26, Math.ceil(D * K * .8))), w = fio(.1);
    { sombra(px * .14, '#000b', dx * px * .05, px * .08); traco(css(borda), w, dx * D, dy * D); limpa(); } for (let i = n; i >= 0; i -= 2) traco(css(borda), w, dx * D * i / n, dy * D * i / n); traco(css(borda), w);
    for (let i = n; i > 0; i--) { const q = i / n; cheio(css(mix(lado, fundo, q)), dx * D * q, dy * D * q); } return cheio(desce(mix(c, BRANCO, .5), mix(c, lado, .25)));
  }
  if (o.ef === 'contorno') { const s = cor || (noClaro ? BRANCO : PRETO); if (!noClaro) sombra(px * .08, '#0008', 0, px * .03); traco(css(s), fio(.19) * f); limpa(); return cheio(css(c)); }
  if (o.ef === 'duplo' && noClaro) { const s = cor || BRANCO; if (px > 34) traco(css(luz(s) > .4 ? mix(c, PRETO, .3) : BRANCO), (fio(.1) + fio(.09)) * f); traco(css(s), fio(.1) * f); return cheio(css(c)); }
  if (o.ef === 'duplo') { const s = cor || (luz(c) > .75 ? [34, 37, 52] : BRANCO), fora = luz(s) > .4 ? PRETO : BRANCO; sombra(px * .1, '#0009', 0, px * .05); traco(css(fora), (fio(.14) + fio(.15)) * f); limpa(); traco(css(s), fio(.15) * f); return cheio(css(c)); }
  if (o.ef === 'brilho') {
    if (noClaro) { const s = cor || BRANCO; for (const [b, a] of [[.34, .9], [.16, 1]]) { sombra(px * b * f, css(s, a)); traco(css(s, .9), fio(.05)); } limpa(); return cheio(css(c)); }
    /* o escuro por baixo segura a leitura em cima de jogo claro; o miolo fica mais claro que a luz, sem perder a cor */
    const s = cor || c, v = luz(s) > .85 ? mix(s, [120, 190, 255], .55) : s; traco(css(mix(v, NADA, .86), .92), fio(.2)); for (const [b, a] of [[.46, .75], [.24, .8], [.1, .9]]) { sombra(px * b * f, css(v, a)); traco(css(v), fio(.045)); } limpa(); return cheio(css(mix(v, BRANCO, .72)));
  }
  if (o.ef === 'degrade') { const a = noClaro ? c : mix(c, BRANCO, .5), b = cor || (noClaro ? mix(c, BRANCO, .36) : luz(c) > .9 ? mix(c, [104, 132, 184], .55) : escuro(c, .12)), G = g.createLinearGradient(0, dy < 0 ? px * .05 : -alto, 0, dy < 0 ? -alto : px * .05); G.addColorStop(.12, css(a)); G.addColorStop(.92, css(b)); if (!noClaro) { sombra(px * .1 * f, '#000a', 0, px * .05 * f); traco(css(mix(b, NADA, .8)), fio(.12) * f); limpa(); } return cheio(G); }
  if (o.ef === 'metal' && noClaro && !RECEITA[o.ef_metal]) { /* aço escuro: o brilho fica dentro da letra, com uma luz fina embaixo */ const G = g.createLinearGradient(0, -alto * 1.02, 0, px * .04); [[0, .5], [.47, .16], [.53, 0], [1, .34]].forEach(([y, a]) => G.addColorStop(y, css(mix(c, BRANCO, a)))); cheio(css(mix(c, BRANCO, .85), .8), 0, px * .035 * f); return cheio(G); }
  /* metal: degradê com um vinco no meio, contorno e um degrau embaixo */
  const q = noClaro && !RECEITA[o.ef_metal] ? [mix(c, BRANCO, .6), c, mix(c, NADA, .35), mix(c, BRANCO, .38), mix(c, BRANCO, .9)].map(v => css(v)) : metalDe(o, c), cheia = 1 - pequena, d = (.4 + .6 * cheia) * f, w = px * (.1 + .03 * cheia) * (noClaro ? .7 : 1) + .6, G = g.createLinearGradient(0, -alto * 1.02, 0, px * .04); [0, .44, .56, 1].forEach((y, i) => G.addColorStop(y, q[i])); if (!noClaro || RECEITA[o.ef_metal]) { sombra(px * .16 * d, '#000a', 0, px * .06 * d); traco(q[4], w, 0, px * .12 * d); limpa(); } for (const y of [.09, .045, 0]) traco(q[4], w, 0, px * y * d); cheio(G); if (pequena) { g.globalAlpha = .6 * pequena; cheio(q[1]); g.globalAlpha = 1; }
}
/* amostra para o painel: desenha o texto com o efeito no canvas dado, no tamanho que ele tiver. valores: ef, ef_forca, ef_dir, ef_cor, ef_metal; "Do tema" sai como "Sem efeito" */
export function amostra(canvas, valores, { texto = 'Aa', letra = 'Figtree', cor = '#ffd64f', placa = -1 } = {}) {
  const R = Math.min(2, window.devicePixelRatio || 1), W = canvas.clientWidth || canvas.width, H = canvas.clientHeight || canvas.height, g = canvas.getContext('2d'), o = { ...valores, ef: valores.ef || 'sem' }; canvas.width = W * R; canvas.height = H * R; let px = H * .56; g.font = `700 ${px}px "${letra}"`; px *= Math.min(1, W * .78 / g.measureText(texto).width);
  g.setTransform(R, 0, 0, R, W / 2 * R, (H / 2 + px * .35) * R); g.font = `700 ${px}px "${letra}"`; pintarEfeito(g, f => f(texto), { px, K: R, c: rgb(cor), o, alto: px * .72, placa });
}
