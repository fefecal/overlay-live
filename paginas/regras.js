/* Qual animação cada acontecimento ganha. Guardado em config.alertas; a ordem é: presente com regra própria, faixa de valor, acontecimento. */
export const PADRAO = {
  faixas: [ // "de" em moedas; a última que couber vale
    { de: 1, cena: 'toque', som: 'cena', volume: 60, dura: 2.6, texto: 'mandou {presente}' }, { de: 10, cena: 'toque', som: 'cena', volume: 65, dura: 3.4, texto: 'mandou {presente}' },
    { de: 100, cena: 'bau', som: 'cena', volume: 70, dura: 4.8, texto: 'mandou {presente}' }, { de: 1000, cena: 'cometa', som: 'cena', volume: 80, dura: 6.4, texto: 'mandou {presente}' }, { de: 10000, cena: 'ovo', som: 'cena', volume: 90, dura: 10, texto: 'parou a live com {presente}' },
    { de: 20000, cena: 'forja', som: 'cena', volume: 90, dura: 10.5, texto: 'parou a live com {presente}' }, { de: 30000, cena: 'palacio', som: 'cena', volume: 90, dura: 11.5, texto: 'parou a live com {presente}' }, { de: 40000, cena: 'foguete', som: 'cena', volume: 90, dura: 12.5, texto: 'parou a live com {presente}' },
  ],
  presentes: { Galaxy: { cena: 'portal', som: 'cena', volume: 80, dura: 7, texto: 'abriu uma {presente}' }, Lion: { cena: 'leao', som: 'cena', volume: 90, dura: 9, texto: 'soltou o {presente}' }, 'Dragon Flame': { cena: 'dragao', som: 'cena', volume: 90, dura: 9, texto: 'soltou o {presente}' }, Phoenix: { cena: 'fenix', som: 'cena', volume: 90, dura: 9, texto: 'acordou a {presente}' }, Interstellar: { cena: 'dobra', som: 'cena', volume: 85, dura: 8, texto: 'mandou {presente}' }, 'Whale Diving': { cena: 'baleia', som: 'cena', volume: 80, dura: 7.4, texto: 'mandou {presente}' }, 'Fly Love': { cena: 'drones', som: 'cena', volume: 80, dura: 9, texto: 'mandou {presente}' }, 'Tiny Diny': { cena: 'minidino', som: 'cena', volume: 70, dura: 4.6, texto: 'mandou {presente}' }, 'Leon the Kitten': { cena: 'minilion', som: 'cena', volume: 80, dura: 8.2, texto: 'mandou {presente}' }, 'Diamond Ring': { cena: 'diamante', som: 'cena', volume: 85, dura: 9, texto: 'mandou {presente}' } },
  eventos: {
    seguir: { ligado: true, cena: 'toque', som: 'cena', volume: 50, dura: 3, texto: 'agora segue você' }, compartilhar: { ligado: true, cena: 'toque', som: 'cena', volume: 50, dura: 3, texto: 'compartilhou a live' },
    assinar: { ligado: true, cena: 'palco', som: 'cena', volume: 75, dura: 5.5, texto: 'assinou o canal' }, curtidas: { ligado: true, cada: 1000, cena: 'toque', som: 'cena', volume: 50, dura: 3, texto: 'chegamos a {curtidas} curtidas' },
    /* do LivePix: o de é em reais */
    pix: { ligado: true, de: 0, cena: 'bau', som: 'cena', volume: 70, dura: 4.8, texto: 'mandou um Pix' }, pix_maior: { ligado: true, de: 50, cena: 'cometa', som: 'cena', volume: 80, dura: 6.4, texto: 'mandou um Pix' }, pix_assinatura: { ligado: true, cena: 'palco', som: 'cena', volume: 75, dura: 5.5, texto: 'assinou pelo LivePix' },
  },
  /* marcos de seguidores e curtidas, separados do combo: quais números ligados, contando só esta live ou a conta toda. Curtida conta só a live */
  marcos: { volume: 80, seguidores: { live: [10000, 100000, 1000000], conta: [10000, 100000, 1000000] }, curtidas: { live: [10000, 100000, 1000000] } },
  /* meta: a Meta da live, que não é combo. Soma os presentes de todo mundo e toca uma vez por live; usa as mesmas cenas e o mesmo formato */
  /* marcos: os pequenos e o lugar de cada cena grande que está ligada. numeros: quando a pessoa troca o número de uma delas, como { 10000: 3000 } */
  combo: { ligado: true, marcos: [10, 25, 50, 100, 500, 1000, 10000, 100000], sobe: true, cenas: { 100: 'orbita', 1000: 'coracao', 10000: 'eclipse', 100000: 'galaxia' }, meta: { marcos: [10000, 100000], cenas: { 10000: 'subida', 100000: 'drones' } } }, fila: { ordem: 'chegada', max: 8, fura: 1000, junta: true, pausa: .3 }, geral: { treme: 100, clarao: 60, particulas: 100, cores: true, milhao: true, leao: true, minis: true, ovo: true, altas: true },
};
export const MARCOS = [100, 1000, 10000, 100000, 1000000]; // de seguidores e curtidas: o nome do lugar de cada animação
/* o número que dispara cada uma: o de fábrica ou o que a pessoa escolheu em marcos.seguidores.numeros e marcos.curtidas.numeros */
export const numeroDoMarco = (cfg, qual, q) => +cfg.marcos[qual].numeros?.[q] || q;
/* o marco de 1.000.000 entra ligado, uma vez só, onde o de 100.000 já estava ligado. Quem desligou tudo continua sem nada */
function comMilhao(c) {
  if (c.geral?.milhao) return false; c.geral = { ...c.geral, milhao: true };
  for (const l of [c.marcos?.seguidores?.live, c.marcos?.seguidores?.conta, c.marcos?.curtidas?.live]) if (l?.includes(100000) && !l.includes(1000000)) l.push(1000000); return true;
}
/* o Leão ganhou uma cena própria: troca, uma vez só, em quem ainda estava com o quebra-cabeça original, sem nada mudado */
const LEAO = { cena: 'estilhaco', som: 'cena', volume: 90, dura: 9, texto: 'soltou o {presente}' };
function comLeao(c) { if (c.geral?.leao) return false; c.geral = { ...c.geral, leao: true }; const p = c.presentes?.Lion; if (p && !p.imagem && !p.desligado && Object.entries(LEAO).every(([k, v]) => p[k] === v)) p.cena = 'leao'; return true; }
/* as cenas do filhote de dinossauro, do leãozinho e do diamante entram uma vez só, em presente que ainda não tinha regra própria */
function comMinis(c) { if (c.geral?.minis) return false; c.geral = { ...c.geral, minis: true }; if (c.presentes) for (const n of ['Tiny Diny', 'Leon the Kitten', 'Diamond Ring']) c.presentes[n] ??= structuredClone(PADRAO.presentes[n]); return true; }
const DEZ = () => PADRAO.faixas.find(f => f.de === 10000), igual = (f, o) => !f.imagem && Object.entries(o).every(([k, v]) => f[k] === v);
/* o ovo imperial entra uma vez só na faixa de 10 mil de quem ainda estava com o salão de fábrica. O salão continua na lista */
const SALAO = { cena: 'salao', som: 'cena', volume: 90, dura: 13, texto: 'parou a live com {presente}' };
function comOvo(c) { if (c.geral?.ovo) return false; c.geral = { ...c.geral, ovo: true }; c.faixas?.forEach(f => { if (f.de === 10000 && !f.imagem && Object.entries(SALAO).every(([k, v]) => f[k] === v)) Object.assign(f, structuredClone(DEZ())); }); return true; }
/* as faixas de 20, 30 e 40 mil entram uma vez só, e só para quem está com a de 10 mil de fábrica e nada acima dela */
function comAltas(c) { if (c.geral?.altas) return false; c.geral = { ...c.geral, altas: true }; /* até a 4.38, quem pulava versão perdia a troca do ovo e as regras dos minis */ if (c.presentes) for (const n of ['Tiny Diny', 'Leon the Kitten', 'Diamond Ring']) c.presentes[n] ??= structuredClone(PADRAO.presentes[n]); const d = c.faixas?.find(f => f.de === 10000); if (d && igual(d, SALAO)) Object.assign(d, structuredClone(DEZ())); if (d && !c.faixas.some(f => f.de > 10000) && (igual(d, DEZ()) || !c.combo?.cenas && igual(d, ERA))) c.faixas.push(...structuredClone(PADRAO.faixas.filter(f => f.de > 10000))); return true; }
/* quem já usava o app: o marco de 10.000 entra ligado, e a faixa de 10 mil moedas só troca de animação se ainda era a original, sem nada mudado. Roda uma vez, porque depois combo.cenas existe */
const ERA = { cena: 'coroa', som: 'cena', volume: 90, dura: 9, texto: 'parou a live com {presente}' };
export function atualizar(c) {
  if (!c) return false; const milhao = [comMilhao(c), comLeao(c), comMinis(c), comOvo(c), comAltas(c)].includes(true);
  if (c.combo?.cenas) { /* o marco de 100.000 entra ligado em quem já tinha o de 10.000; também uma vez só */
    if (c.combo.cenas[100000]) return milhao; c.combo.cenas[100000] = 'galaxia'; const l = c.combo.marcos || []; if (l.includes(10000) && !l.includes(100000)) c.combo.marcos = [...l, 100000]; return true; } const m = c.combo?.marcos || PADRAO.combo.marcos; c.combo = { ...PADRAO.combo, ...c.combo, marcos: m.includes(1000) && !m.includes(10000) ? [...m, 10000, 100000] : m.includes(10000) && !m.includes(100000) ? [...m, 100000] : m, cenas: { ...PADRAO.combo.cenas } };
  c.faixas?.forEach(f => { if (f.de === 10000 && !f.imagem && Object.entries(ERA).every(([k, v]) => f[k] === v)) Object.assign(f, structuredClone(DEZ())); }); return true;
}
export const completar = c => ({ ...structuredClone(PADRAO), ...c, eventos: { ...structuredClone(PADRAO.eventos), ...c?.eventos }, marcos: { volume: c?.marcos?.volume ?? 80, seguidores: { ...structuredClone(PADRAO.marcos.seguidores), ...c?.marcos?.seguidores }, curtidas: { live: c?.marcos?.curtidas?.live ?? [...PADRAO.marcos.curtidas.live], numeros: { ...c?.marcos?.curtidas?.numeros } } }, combo: { ...PADRAO.combo, ...c?.combo, cenas: { ...PADRAO.combo.cenas, ...c?.combo?.cenas }, meta: { ...structuredClone(PADRAO.combo.meta), ...c?.combo?.meta, cenas: { ...PADRAO.combo.meta.cenas, ...c?.combo?.meta?.cenas } } }, fila: { ...PADRAO.fila, ...c?.fila }, geral: { ...PADRAO.geral, ...c?.geral } });
/* o marco que esta subida atravessou. O da conta passa na frente do da live, e só sai um por vez */
export function marcoAtravessado(cfg, qual, live, conta) { for (const [escopo, par] of [['conta', conta], ['live', live]]) { const m = par && (cfg.marcos[qual][escopo] || []).map(q => [numeroDoMarco(cfg, qual, q), q]).sort((a, b) => b[0] - a[0] || b[1] - a[1]).find(([n]) => par[0] < n && par[1] >= n); if (m) return { quantidade: m[0], degrau: m[1], escopo }; } return null; }
/* o TikTok às vezes manda o mesmo presente com o nome da tela em vez do nome do catálogo */
const APELIDO = { 'mini dino': 'Tiny Diny', 'mini lion': 'Leon the Kitten', 'mini leão': 'Leon the Kitten' };
export function regra(cfg, e) {
  if (e.escopo) return { cena: 'toque', som: 'cena', volume: cfg.marcos.volume, dura: { 100: 5, 1000: 6.5, 10000: 9, 100000: 13, 1000000: e.tipo === 'seguir' ? 17 : 16.5 }[e.degrau || e.quantidade] + .4, texto: `${e.escopo === 'conta' ? 'a conta' : 'a live'} chegou a ${Number(e.quantidade).toLocaleString('pt-BR')} ${e.tipo === 'seguir' ? 'seguidores' : 'curtidas'}` }; /* marco de seguidores ou curtidas: sai mesmo com o aviso comum desligado */
  if (e.tipo === 'pix') { const v = cfg.eventos, reais = +String(e.bruto ?? 0).replace(',', '.') || 0, r = e.presente === 'Assinatura' ? v.pix_assinatura : v.pix_maior.ligado && v.pix_maior.de > 0 && reais >= v.pix_maior.de ? v.pix_maior : reais >= (v.pix.de || 0) ? v.pix : null; return r?.ligado ? r : null; }
  if (e.tipo !== 'presente') { const r = cfg.eventos[e.tipo]; return r?.ligado ? r : null; }
  const p = cfg.presentes[e.presente] || cfg.presentes[APELIDO[String(e.presente || '').toLowerCase()]]; if (p) return p.desligado ? null : p; const l = [...cfg.faixas].sort((a, b) => a.de - b.de).filter(f => (e.moedas || 1) >= f.de); const f = l.at(-1); return !f || f.cena === 'nada' ? null : f;
}
