import { h, txt, encher } from '../peca.js';
import { estilos } from '../familias.js';
const p2 = n => String(n).padStart(2, '0');
export default {
  /* quem escolhe um tema leva sem a caixa; quem já estava na tela fica como está */
  enxuto: true, novo: { caixa_t: false },
  nome: 'Cronômetro', grupo: 'Tempo', tamanho: [420, 130], usa: ['conexao'], resumo: 'Hora certa, tempo ao vivo ou contagem para voltar.',
  estilos: estilos(),
  opcoes: [{ id: 'que', nome: 'Mostrar', tipo: 'escolha', itens: [['live', 'Tempo ao vivo'], ['hora', 'Hora certa'], ['volta', 'Contagem para trás']], padrao: 'live' }, { id: 'minutos', nome: 'Contar quantos minutos', tipo: 'numero', min: 1, padrao: 5 }, { id: 'barra', nome: 'Barra que mostra quanto falta', tipo: 'liga', padrao: false, se: o => o.que === 'volta' }, { id: 'zerou', nome: 'Quando zera', tipo: 'texto', padrao: 'Já vai!' }, { id: 'titulo', nome: 'Texto', tipo: 'texto', padrao: 'ao vivo há' }, { id: 'segundos', nome: 'Mostrar segundos', tipo: 'liga', padrao: true }],
  criar: () => { const n = h('div.crono.caixa', null, h('span.tit.corta'), h('b.val')); n._de = Date.now(); return n; } /* a contagem começa quando entra na tela */, pintar(n, c) { txt(n, '.tit', c.o.titulo); const b = c.o.barra && c.o.que === 'volta', t = n.querySelector('.trilho'); n.classList.toggle('com-barra', !!b); if (!!b !== !!t) t ? t.remove() : n.append(h('div.trilho', null, h('i.cheio'))); this.segundo(n, c); },
  segundo(n, { o, estado }) { if (o.que === 'volta') { const B = n.querySelector('.trilho>.cheio'); if (B) encher(B, Math.max(0, 1 - (Date.now() - n._de) / (o.minutos * 60000))); const f = Math.max(0, Math.ceil(o.minutos * 60 - (Date.now() - n._de) / 1000)); txt(n, '.val', f ? `${Math.floor(f / 60)}:${p2(f % 60)}` : o.zerou); return; } const d = new Date(), s = o.que === 'hora' ? d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() : Math.max(0, Math.floor((Date.now() - (estado.conexao?.inicio || Date.now())) / 1000)); txt(n, '.val', `${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}${o.segundos ? ':' + p2(s % 60) : ''}`); },
};
