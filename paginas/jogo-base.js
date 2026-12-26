/* O que os overlays de jogo têm em comum: qual estado mostrar, a chamada para entrar, o pódio e as amostras das prévias. */
import { h, num, txt, trocarFoto, relogio } from './peca.js';
import { pulo, festejar, soar, novoSegundo, M } from './jogada.js';
/* o teste do painel, o jogo que está no ar ou, só no painel, uma amostra parada */
export function vez(n, c, qual, amostra) { const j = c.estado.jogo; if (n._teste) return n._teste; if (j?.qual === qual && j.fase !== 'parado' && !(j.fase === 'fim' && Date.now() - j.fim > 15e3)) return j; return c.estado.painel || c.estado.demo ? n._am ||= amostra(c) : null; }
export const pessoas = (c, q) => { const l = c.estado.top?.moedas || []; return Array.from({ length: q }, (_, i) => ({ ...(l[i % Math.max(1, l.length)] || { nome: 'Jogador', foto: '' }), usuario: 'a' + i })); };
/* a entrada: a palavra grande, as vagas enchendo e o tempo */
export const entrada = () => h('div.entrada', { hidden: true }, h('small', null, 'Para jogar, escreva no chat'), h('b.pal'), h('div.vagas', null, h('span.cheio')), h('div.pe', null, h('span.qtd'), h('b.falta')));
export function pintarEntrada(n, j, q) { const e = n.querySelector('.entrada'), some = j.fase !== 'entrada'; if (e.hidden !== some) e.hidden = some; if (some) return; txt(e, '.pal', j.entra); txt(e, '.qtd', `${q} de ${j.vagas} vagas`); e.querySelector('.cheio').style.transform = `scaleX(${Math.min(1, q / j.vagas)})`; if (n._q !== undefined && q > n._q) pulo(e.querySelector('.qtd'), 1.15); n._q = q; txt(e, '.falta', relogio((j.fim - Date.now()) / 1e3)); }
/* 3, 2, 1, Vai! na largada */
export const largada = () => h('div.larga', { hidden: true }, h('b'));
export function pintarLargada(n, c, j) { const e = n.querySelector('.larga'), s = (j.inicio - Date.now()) / 1e3, t = j.fase !== 'vale' || s <= -1 ? '' : s > 0 ? String(Math.min(3, Math.ceil(s))) : 'Vai!'; if (e._t === t) return; e._t = t; e.hidden = !t; if (!t) return; e.firstChild.textContent = t; e.firstChild.animate([{ transform: 'scale(2.6)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: .35 }, { transform: 'none' }], 380); soar(c, S => t === 'Vai!' ? S.impacto(3) : S.passo(6), 200); }
/* o pódio: terceiro, segundo e, por último, quem venceu */
export const podio = () => h('div.podio', { hidden: true }, h('b.pt'), h('div.pd', null, [2, 1, 3].map(i => h('div.l' + i, null, h('span.cara'), h('span.nome.corta'), h('i', null, h('b', null, i))))));
export function pintarPodio(n, c, j, titulo, [w, a]) {
  const e = n.querySelector('.podio'), some = j.fase !== 'fim'; if (e.hidden !== some) { e.hidden = some; n._pod = 0; } if (some || n._pod === j.fim) return; n._pod = j.fim; txt(e, '.pt', titulo);
  [1, 2, 3].forEach(i => { const d = e.querySelector('.l' + i), p = j.podio?.[i - 1]; d.style.visibility = p ? '' : 'hidden'; if (!p) return; trocarFoto(d, '.cara', p); txt(d, '.nome', p.nome); d.animate([{ transform: 'translateY(110%)', opacity: 0 }, { transform: 'translateY(-4%)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 520, delay: (3 - i) * 420, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }); });
  e.querySelector('.pt').animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: .7 }, { transform: 'none' }], { duration: 420, delay: 1200, fill: 'backwards' }); clearTimeout(n._tf); n._tf = setTimeout(() => { if (!n._t || n._t.fim) return; festejar(n, w / 2 + M, a * .45 + M, [c.o.cor, c.o.cor2, '#ffffff'], 1); soar(c, S => S.impacto(4)); }, 1250);
}
/* o relógio do jogo, com pulo nos últimos segundos */
export function contar(n, q, j) { const s = (j.fim - Date.now()) / 1e3, e = n.querySelector(q); if (!e) return s; txt(n, q, relogio(s)); const pouco = j.fase === 'vale' && s <= 10; n.classList.toggle('pouco', pouco); if (pouco && s > 0 && novoSegundo(n, s)) pulo(e, 1.3, 350); return s; }
export const provaFim = (n, f, ms) => { clearTimeout(n._tt); n._tt = setTimeout(() => { n._teste = null; n._pod = 0; f(); }, ms); };
export const largarJogo = n => { ['_tt', '_tf', '_ti'].forEach(k => { clearTimeout(n[k]); clearInterval(n[k]); }); n._t?.largar(); };
export { num };
