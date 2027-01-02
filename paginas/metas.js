/* A conta das metas, igual para todos os formatos: alvo da vez, quanto falta e a hora exata em que bateu. */
import { nomePresente, num } from './peca.js';
export const CONTAS = [['moedas', 'Moedas'], ['curtidas', 'Curtidas'], ['seguidores', 'Seguidores novos'], ['seguidores_total', 'Seguidores da conta (total)'], ['compartilhamentos', 'Compartilhamentos'], ['presentes', 'Presentes'], ['assinantes', 'Assinantes'], ['pix', 'Pix']];
export const nomeConta = k => CONTAS.find(x => x[0] === k)?.[1] || k;
export const MODOS = [['somar', 'Somar mais'], ['dobrar', 'Dobrar'], ['recomecar', 'Começar de novo'], ['parar', 'Parar'], ['redondo', 'Próximo número redondo']];
/* o próximo número redondo, igual ao do motor: 10 em 10 até 100, 50 em 50 até mil, 10 mil vai para 11 mil e 20 mil para 25 mil. Com passo, de tanto em tanto */
export function redondo(v, passo) { let p = passo, de = 0, n = 0; if (!(p > 0)) { if (v < 100) p = 10; else if (v < 1000) { p = 50; de = 100; n = 10; } else { const e = Math.floor(Math.log10(v) + 1e-9), c = 10 ** e; n = 28 + 26 * (e - 3); if (v < 2 * c) { p = c / 10; de = c; } else { p = c / 2; de = 2 * c; n += 10; } } } const a = Math.floor(v / p) * p, t = Math.min(1, (v - a) / p); return { v, vezes: n + Math.round((a - de) / p), alvo: a + p, de: a, bateu: false, q: t, trecho: t }; }
/* v = quanto já tem. vezes = quantas vezes bateu; de e alvo = começo e fim do trecho da vez */
export function calcular(v, alvo, passo, modo = passo > 0 ? 'somar' : 'parar') {
  if (modo === 'redondo') return redondo(v, passo); alvo = Math.max(1, alvo); if (modo === 'somar' && !(passo > 0)) modo = 'parar'; let n = 0, fim = alvo, de = 0;
  if (modo === 'recomecar') { n = Math.floor(v / alvo); v -= n * alvo; } else if (v >= alvo) { if (modo === 'dobrar') { n = Math.floor(Math.log2(v / alvo)) + 1; fim = alvo * 2 ** n; de = fim / 2; } else if (modo === 'somar') { n = Math.floor((v - alvo) / passo) + 1; fim = alvo + n * passo; de = fim - passo; } else n = 1; }
  return { v, vezes: n, alvo: fim, de, bateu: modo === 'parar' && v >= alvo, q: Math.min(1, v / fim), trecho: Math.min(1, Math.max(0, (v - de) / (fim - de))) };
}
/* a parte metas do motor já traz a conta feita: alvo_agora, de, vezes e batida */
export const feita = m => { const v = m.valor || 0, fim = Math.max(1, m.alvo_agora ?? m.alvo), de = m.de || 0; return { v, vezes: m.vezes || 0, alvo: fim, de, bateu: !!m.batida && m.modo !== 'redondo', q: m.modo === 'redondo' ? Math.min(1, Math.max(0, (v - de) / (fim - de || 1))) : Math.min(1, v / fim), trecho: m.batida && m.modo !== 'redondo' ? 1 : Math.min(1, Math.max(0, (v - de) / (fim - de || 1))) }; };
/* A meta que o overlay mostra: uma da página Metas, quando escolhida, ou a que está nas opções dele. i = 2 ou 3 no rodízio. */
export function metaDe(o, estado, i = '') {
  const m = o['meta' + i] && estado.metas?.find(x => x.id === o['meta' + i]); if (m) return { chave: m.id, titulo: m.nome, valor: m.valor || 0, alvo: m.alvo, passo: m.passo, modo: m.modo, festa: m.festa, conta: m.conta, premios: m.premios || [], antes: m.antes, espera: !!m.sem_total, pronta: feita(m) };
  const conta = o['conta' + i]; if (!conta) return null; const alvo = o['alvo' + i]; return { chave: conta + i, titulo: i ? 'Meta de ' + nomeConta(conta).toLowerCase() : o.titulo, valor: estado.numeros?.[conta] || 0, alvo, passo: i ? Math.max(1, Math.round(alvo / 5)) : o.passo, modo: i || !o.modo || o.modo === 'somar' ? undefined : o.modo, festa: o.festa, conta, espera: conta === 'seguidores_total' && !estado.numeros?.[conta] };
}
/* Todo presente, seguidor ou Pix faz som, por menor que seja perto do alvo. Curtida chega às centenas: só soa quando enche de verdade. */
export const soaGanho = (conta, parte) => conta !== 'curtidas' || parte > .0025;
/* Guarda o valor anterior e diz o que mudou desde a última pintura */
export class Conta {
  ler(g) { const m = g.pronta || calcular(g.valor, g.alvo, g.passo, g.modo), chave = [g.chave, g.alvo, g.passo, g.modo].join(), novo = this.chave !== chave; const ant = novo ? null : this.m; this.chave = chave; this.m = m; return { ...m, ganhou: ant ? Math.max(0, m.vezes > ant.vezes && g.modo === 'recomecar' ? m.v : m.v - ant.v) : 0, bateuAgora: !!ant && m.vezes > ant.vezes, alvoVelho: ant?.alvo, marco: ant && m.vezes === ant.vezes ? [.25, .5, .75].find(x => ant.trecho < x && m.trecho >= x) : 0 }; }
}
export const OPCOES_META = [
  { id: 'meta', nome: 'Qual meta', tipo: 'meta', padrao: '' },
  { id: 'titulo', sem: 'meta', nome: 'Título', tipo: 'texto', padrao: 'Meta de moedas' }, { id: 'conta', sem: 'meta', nome: 'Contar', tipo: 'escolha', itens: CONTAS, padrao: 'moedas' },
  { id: 'alvo', sem: 'meta', nome: 'Chegar em', tipo: 'numero', min: 1, padrao: 5000 }, { id: 'modo', sem: 'meta', nome: 'Ao bater a meta', tipo: 'escolha', itens: MODOS, padrao: 'somar' }, { id: 'passo', sem: 'meta', se: o => ['somar', 'redondo'].includes(o.modo || 'somar'), nome: 'Somar mais (0 = parar; no número redondo, 0 = o app escolhe)', tipo: 'numero', min: 0, padrao: 1000 },
  { id: 'festa', sem: 'meta', nome: 'Texto ao bater', tipo: 'texto', padrao: 'Meta batida!' }, { id: 'som', nome: 'Som ao ganhar e ao bater', tipo: 'liga', padrao: true },
];
/* dois textos à parte: o título e, dentro da barra, o que acontece se bater. Cada um sai com um botão */
const TEXTOS = [
  { id: 'ver_titulo', nome: 'Mostrar o título', tipo: 'liga', padrao: true }, { id: 'titulo_dele', com: 'meta', nome: 'Título (vazio usa o nome da meta)', tipo: 'texto', padrao: '', se: o => o.ver_titulo !== false },
  { id: 'ver_dentro', nome: 'Mostrar o texto de dentro da barra', tipo: 'liga', padrao: true }, { id: 'dentro', nome: 'Dentro da barra: o que acontece se bater', tipo: 'texto', padrao: '', se: o => o.ver_dentro !== false },
];
export const comTextos = (l, cabe = () => true) => l.flatMap(x => x.id === 'titulo' ? [TEXTOS[0], { ...x, se: o => o.ver_titulo !== false }, TEXTOS[1], ...TEXTOS.slice(2).map(y => ({ ...y, se: o => cabe(o) && (!y.se || y.se(o)) }))] : [x]);
export const textosDe = (o, g, cabe = true) => { const minha = !o.meta || g.chave === o.meta; return { titulo: o.ver_titulo === false ? '' : minha && o.meta && o.titulo_dele || g.titulo, dentro: cabe && minha && o.ver_dentro !== false ? String(o.dentro || '').trim() : '' }; };
export const premio = e => e?.tipo === 'presente' && `${e.nome} mandou ${e.quantidade > 1 ? num(e.quantidade) + '× ' : ''}${nomePresente(e.presente)}`;
