/* O que se solta no meio da live com um toque: chuva, roleta, enquete, batalha, leilão, jogo, maratona, Reset ou Salvar e música.
   Cada um diz se está no ar, o que dá para começar e o que dá para fazer enquanto roda. Regras e preços ficam na página de cada coisa. */
import { h, num, relogio } from './peca.js';
import { Dinamicas as D } from './fonte.js';
import { JOGOS } from './jogos-nova.js';
import { restaBatalha } from './jogada.js';
import { avisar, fecharSolta, flutua, ic, ir, painel } from './kit.js';
import { rascunhoDe } from './minha-tela.js';

/* a enquete já encerrada que o overlay ainda mostra */
export const enqueteParada = (q, meus) => { const o = meus.find(x => x.tipo === 'enquete' && !x.solto); return !!o && !!q && !q.ativa && !q.fora && !!q.opcoes?.length && (o.opcoes?.some === false || Date.now() < (q.fim || 0) + (o.opcoes?.fica ?? 20) * 1e3); };

const meus = () => painel().meus(), seg = f => relogio(Math.max(0, (f - Date.now()) / 1e3)), A = n => D.agora(n) || {};
const tem = tipo => meus().some(o => (o.tipo === tipo || tipo === 'batalha' && o.tipo === 'confronto') && !o.solto);
const poe = tipo => { const o = painel().adicionar(rascunhoDe(tipo)); avisar(`${o.nome} entrou na tela.`); };
const naTela = (tipo, nome) => { if (!tem(tipo)) avisar(`${nome} começou, mas a live ainda não vê.`, () => poe(tipo), 'Pôr na tela'); };
/* sem nada criado, o aviso leva para onde se cria */
export const semNada = x => avisar(x.vazio, () => ir(x.pagina), 'Abrir');
const solta = (acao, dados, tipo, dito) => () => { D.acao(acao, dados); if (tipo) naTela(tipo, dito); }, faz = (acao, dados) => () => D.acao(acao, dados);
const JEITOS = { sozinha: ['Aparecer sozinha', 'Automática'], mostrar: ['Mostrar sempre', 'Sempre'], esconder: ['Esconder', 'Escondida'] };
const fase = () => { const j = A('jogo'); return ['entrada', 'vale'].includes(j.fase) && j.fase; }, dobro = () => (A('maratona').dobro_ate || 0) > Date.now();

/* no(): o texto de quem está no ar, ou nada. dito(): o que está rodando. lista(): o que dá para começar. roda(): o que dá para fazer rodando.
   Cada toque é [nome, ícone, o que faz, 1 se for dos que ficam à vista em "Rodando agora"] */
export const SOLTAVEIS = {
  chuva: { nome: 'Chuva', icone: 'pontos', pagina: 'rankings/pontos', no: () => { const u = A('chuva'); return u.ativa && seg(u.fim); }, dito: () => { const u = A('chuva'); return `${(u.pegaram || []).length} de ${u.vagas} pegaram`; }, sub: () => { const p = D.ler('pontos'); return `${num(p.chuva.pontos)} ${p.nome}`; },
    comeca() { const p = D.ler('pontos'); if (!p.ligado) return avisar('Os pontos estão desligados.', () => ir('rankings/pontos'), 'Abrir'); if (!D.ler('comandos').some(c => c.ligado && c.faz === 'pegar')) return avisar('O comando de pegar está desligado.', () => ir('chat/comandos'), 'Abrir'); D.acao('chuva'); naTela('chuva', 'A chuva'); } },
  roleta: { nome: 'Roleta', icone: 'roleta', pagina: 'dinamicas/roleta', vazio: 'Crie uma roleta primeiro.', lista: () => D.ler('roletas').filter(r => r.ligada).map(r => [r.nome, 'roleta', solta('roleta', { roleta: r.id }, 'roleta', 'A roleta')]) },
  enquete: { nome: 'Enquete', icone: 'enquete', pagina: 'dinamicas/enquetes', vazio: 'Crie uma enquete primeiro.', no: () => { const q = A('enquete'); return q.ativa ? q.fim ? seg(q.fim) : 'No ar' : enqueteParada(q, meus()) && 'Na tela'; }, dito: () => A('enquete').pergunta,
    lista: () => D.ler('enquetes').map(q => [q.pergunta, 'enquete', solta('enquete', { id: q.id }, 'enquete', 'A enquete')]), roda: () => A('enquete').ativa ? [['Encerrar a enquete', 'parar', faz('enquete_fim'), 1], ['Encerrar e tirar da tela', 'semolho', faz('enquete_tirar')]] : [['Tirar da tela', 'semolho', faz('enquete_tirar'), 1]] },
  batalha: { nome: 'Batalha', icone: 'batalha', pagina: 'dinamicas/batalhas', no: () => { const b = A('batalha'); return b.ativa ? b.pausada ? 'Pausada' : b.sem_tempo ? 'Sem tempo' : relogio(Math.max(0, restaBatalha(b))) : b.proxima && 'Intervalo'; }, dito: () => (A('batalha').times || []).slice(0, 2).map(t => t.nome).filter(Boolean).join(' contra '),
    lista: () => [['Começar', 'batalha', solta('batalha', undefined, 'batalha', 'A batalha')]],
    roda: () => { const b = A('batalha'), anda = b.ativa && !b.sem_tempo; return [b.ativa && [b.pausada ? 'Continuar' : 'Pausar', b.pausada ? 'tocar' : 'pausa', faz('batalha_pausar'), 1], (b.proxima || b.sem_parar) && ['Próxima rodada', 'pular', faz('batalha_seguir'), 1], anda && ['Somar 30 segundos', 'mais', faz('batalha_tempo', { segundos: 30 })], anda && ['Tirar 30 segundos', 'menos', faz('batalha_tempo', { segundos: -30 })], b.ativa && ['Anular a rodada', 'fechar', faz('batalha_anular')], b.da_para_desfazer && ['Desfazer a última vitória', 'desfazer', faz('batalha_desfazer')], ['Encerrar a batalha', 'parar', faz('batalha_fim'), 1]]; } },
  leilao: { nome: 'Leilão', icone: 'estrela', pagina: 'dinamicas/leilao', no: () => { const l = A('leilao'); return l.ativo && seg(l.fim); }, dito: () => A('leilao').item, sub: () => D.ler('leilao').item, lista: () => [['Abrir', 'estrela', solta('leilao', undefined, 'leilao', 'O leilão')]],
    roda: () => [['Somar 30 segundos', 'mais', faz('leilao_tempo', { segundos: 30 }), 1], ['Bater o martelo', 'certo', faz('leilao_fim'), 1]] },
  jogo: { nome: 'Jogo', icone: 'jogos', pagina: 'dinamicas/jogos', no: () => fase() && (fase() === 'entrada' ? 'Entrando' : 'No ar'), dito: () => JOGOS[A('jogo').qual]?.[0], lista: () => Object.entries(JOGOS).map(([id, [n]]) => [n, 'jogos', solta('jogo_abrir', { qual: id }, id, n)]),
    roda: () => [fase() === 'entrada' && ['Dar a largada', 'tocar', faz('jogo_comecar'), 1], ['Parar o jogo', 'parar', faz('jogo_parar'), 1]] },
  maratona: { nome: 'Maratona', icone: 'relogio', pagina: 'dinamicas/maratona', no: () => { const m = A('maratona'); return m.rodando && seg(m.fim); }, dito: () => dobro() ? `Em dobro por ${seg(A('maratona').dobro_ate)}` : 'O relógio está correndo', sub: () => A('maratona').fora ? 'Fora da tela' : '',
    lista: () => { const m = A('maratona'), comeca = n => [n, 'tocar', () => { const ja = tem('maratona'); if (!ja) poe('maratona'); setTimeout(() => D.acao('maratona_iniciar'), ja ? 0 : 400); }]; return m.fora ? [m.restante > 0 && ['Continuar de onde parou', 'tocar', solta('maratona_iniciar', { continua: true }, 'maratona', 'A maratona')], comeca('Começar de novo'), ['Mostrar parado', 'olho', faz('maratona_mostrar')]] : [comeca('Começar o relógio'), tem('maratona') && ['Finalizar e tirar da tela', 'semolho', faz('maratona_finalizar')]]; },
    roda: () => [['Tirar 5 minutos', 'menos', faz('maratona_somar', { segundos: -300 }), 1], ['Somar 5 minutos', 'mais', faz('maratona_somar', { segundos: 300 }), 1], dobro() ? ['Tirar o dobro', 'fechar', faz('maratona_dobro', { segundos: 0 })] : ['Dobro por 5 minutos', 'estrela', faz('maratona_dobro', { segundos: 300 })], ['Pausar', 'pausa', faz('maratona_pausar')], ['Finalizar e tirar da tela', 'parar', faz('maratona_finalizar'), 1]] },
  salvar: { nome: 'Reset', icone: 'desfazer', pagina: 'dinamicas/salvar', se: () => tem('salvar') || !!D.ler('salvar')?.ligado, no: () => { const s = A('salvar'); return s.fase === 'contando' && (s.pausada ? 'Pausado' : seg(s.fim)); }, dito: () => { const s = A('salvar'); return s.faltam ? `Falta ${num(s.faltam)} para salvar` : 'Reset ou Salvar'; },
    lista: () => [['Mandar um reset', 'desfazer', () => { if (!D.ler('salvar')?.ligado) return avisar('O Reset ou Salvar está desligado.', () => ir('dinamicas/salvar'), 'Abrir'); D.acao('salvar_reset', { quantos: 1 }); naTela('salvar', 'O Reset ou Salvar'); }]],
    roda: () => [['Salvar', 'certo', faz('salvar_salva', { quantos: 1 }), 1], ['Mais um reset', 'desfazer', faz('salvar_reset', { quantos: 1 })], [A('salvar').pausada ? 'Continuar' : 'Pausar', A('salvar').pausada ? 'tocar' : 'pausa', faz('salvar_pausar'), 1], ['Limpar', 'parar', faz('salvar_limpar'), 1]] },
  musica: { nome: 'Música', icone: 'musica', pagina: 'musica', se: () => tem('musica'), sub: () => JEITOS[A('musica').tela || 'sozinha'][1], lista: () => Object.entries(JEITOS).filter(([k]) => k !== (A('musica').tela || 'sozinha')).map(([k, [n]]) => [n, 'musica', faz('musica_tela', { como: k })]) },
};
export const PARTES = ['chuva', 'roletas', 'enquete', 'batalha', 'leilao', 'jogo', 'maratona', 'musica', 'comandos', 'pontos', 'salvar'];
export const noAr = () => Object.entries(SOLTAVEIS).filter(([, x]) => x.no?.());
/* uma lista de toques presa ao botão. O mesmo toque que abre, fecha */
export const escolhas = (ancora, titulo, l, larg = 230) => flutua(ancora, h('div.x-op', null, l.filter(Boolean).map(([n, i, f]) => h('button', { type: 'button', onclick() { fecharSolta(true); f(); } }, ic(i), h('span', null, n)))), { larg, titulo });
