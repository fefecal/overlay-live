import { h, acharPresente } from '../peca.js';
import { estilos } from '../familias.js';
import { faixa } from '../faixa.js';
const DO_TEMA = { estadio: 'destaque', filete: 'onda', vidro: 'onda', neon: 'falha', gala: 'destaque', impacto: 'gelatina', pixel: 'pulo', cordel: 'pulo', magma: 'gelatina', holo: 'cores', tatico: 'falha', limpo: 'onda' };
const qual = c => c.o.anim === 'tema' ? DO_TEMA[c.estilo] || 'onda' : c.o.anim || 'nenhuma';
const mensagens = o => [o.conteudo, o.msg2, o.msg3, o.msg4].filter(x => String(x || '').trim());
const emTela = c => { const o = c.o; return qual(c) !== 'nenhuma' || mensagens(o).length > 1 || o.sim !== 'losango' || o.sim_mov !== 'gira' || o.sim_tam !== 100 || o.espaco !== 100 || o.maius || o.italico || o.entre > 0 || !!o.degrade || o.contorno > 0 || o.relevo > 0 || o.sombra_s || o.direcao === 'dir' || o.respira || !!o.entrada || o.ef_faiscas || o.ef_falha || o.ef_arco || o.ef_batida || o.ef_flutua || o.desvanece > 0 || !!o.passa; };
export default {
  nome: 'Faixa de texto', grupo: 'Decoração', tamanho: [900, 120], usa: [], resumo: 'Um aviso parado ou passando, como regras da live ou "volto logo".',
  estilos: estilos(),
  /* quem escolhe um tema leva a animação dele; uma faixa que já estava na tela fica parada como era */
  novo: { anim: 'tema' }, vestir: { anim: 'tema' },
  opcoes: [
    { id: 'conteudo', nome: 'Mensagem', tipo: 'texto', padrao: 'Presente de 100 moedas escolhe o próximo desafio', g: 'Conteúdo' },
    ...[2, 3, 4].map(i => ({ id: 'msg' + i, nome: 'Mensagem ' + i, tipo: 'texto', padrao: '', g: 'Conteúdo', se: o => i === 2 || !!o['msg' + (i - 1)] || !!o['msg' + i] })),
    { id: 'sim', nome: 'Entre uma mensagem e outra', tipo: 'escolha', itens: [['losango', 'Losango'], ['estrela', 'Estrela'], ['coracao', 'Coração'], ['raio', 'Raio'], ['barras', 'Duas barras'], ['presente', 'Um presente do TikTok'], ['nada', 'Só o espaço']], padrao: 'losango', g: 'Entre as mensagens' },
    { id: 'sim_presente', nome: 'Qual presente', tipo: 'presente', padrao: 'Rose', g: 'Entre as mensagens', se: o => o.sim === 'presente' },
    { id: 'sim_mov', nome: 'Movimento do símbolo', tipo: 'escolha', itens: [['gira', 'Gira'], ['balanca', 'Balança'], ['pulsa', 'Pulsa'], ['parado', 'Parado']], padrao: 'gira', g: 'Entre as mensagens', se: o => o.sim !== 'nada' },
    { id: 'sim_tam', nome: 'Tamanho do símbolo', tipo: 'faixa', min: 50, max: 180, padrao: 100, unidade: '%', g: 'Entre as mensagens', se: o => o.sim !== 'nada' },
    { id: 'espaco', nome: 'Espaço entre mensagens', tipo: 'faixa', min: 40, max: 250, padrao: 100, unidade: '%', g: 'Entre as mensagens' },
    { id: 'corpo', nome: 'Tamanho da letra', tipo: 'faixa', min: 20, max: 80, padrao: 46, css: '--corpo', unidade: 'px', g: 'Letra' },
    { id: 'maius', nome: 'Tudo em maiúsculas', tipo: 'liga', padrao: false, g: 'Letra' }, { id: 'italico', nome: 'Itálico', tipo: 'liga', padrao: false, g: 'Letra' },
    { id: 'entre', nome: 'Espaço entre letras', tipo: 'faixa', min: 0, max: 20, padrao: 0, unidade: '%', g: 'Letra' },
    { id: 'degrade', nome: 'Degradê nas letras', tipo: 'escolha', itens: [['', 'Não'], ['2', 'Duas cores'], ['3', 'Três cores']], padrao: '', g: 'Cores' },
    { id: 'deg1', nome: 'Cor 1', tipo: 'cor', padrao: '#ffc24a', g: 'Cores', se: o => !!o.degrade }, { id: 'deg2', nome: 'Cor 2', tipo: 'cor', padrao: '#fe2c55', g: 'Cores', se: o => !!o.degrade }, { id: 'deg3', nome: 'Cor 3', tipo: 'cor', padrao: '#b48cff', g: 'Cores', se: o => o.degrade === '3' },
    { id: 'deg_t', nome: 'O degradê anda (0 = parado)', tipo: 'faixa', min: 0, max: 12, padrao: 3, unidade: ' s', g: 'Cores', se: o => !!o.degrade },
    { id: 'contorno', nome: 'Contorno (0 = o do tema)', tipo: 'faixa', min: 0, max: 8, padrao: 0, unidade: ' px', g: 'Brilho' }, { id: 'contorno_cor', nome: 'Cor do contorno', tipo: 'cor', padrao: '#1a0f14', g: 'Brilho', se: o => o.contorno > 0 || o.relevo > 0 },
    { id: 'relevo', nome: 'Relevo', tipo: 'faixa', min: 0, max: 10, padrao: 0, unidade: ' px', g: 'Brilho' }, { id: 'sombra_s', nome: 'Sombra suave', tipo: 'liga', padrao: false, g: 'Brilho' },
    { id: 'jeito', nome: 'Movimento', tipo: 'escolha', itens: [['passa', 'Passando'], ['parado', 'Parado']], padrao: 'passa', refaz: true, g: 'Movimento e som' },
    { id: 'direcao', nome: 'Direção', tipo: 'escolha', itens: [['esq', 'Esquerda'], ['dir', 'Direita']], padrao: 'esq', g: 'Movimento e som', se: o => o.jeito === 'passa' },
    { id: 'volta', nome: 'Segundos por volta', tipo: 'faixa', min: 4, max: 60, padrao: 16, css: '--volta', unidade: 's', g: 'Movimento e som', se: o => o.jeito === 'passa' },
    { id: 'respira', nome: 'Acelera e freia sozinha', tipo: 'liga', padrao: false, g: 'Movimento e som', se: o => o.jeito === 'passa' },
    { id: 'entrada', nome: 'Entrada', tipo: 'escolha', itens: [['', 'Nenhuma'], ['cai', 'Cai de cima'], ['sobe', 'Sobe de baixo'], ['surge', 'Surge aos poucos']], padrao: '', refaz: true, g: 'Movimento e som' },
    { id: 'anim', nome: 'Animação das letras', tipo: 'escolha', itens: [['nenhuma', 'Nenhuma'], ['tema', 'A do tema'], ['onda', 'Onda'], ['gelatina', 'Gelatina'], ['pulo', 'Pulinhos'], ['destaque', 'Uma letra de cada vez cresce'], ['falha', 'Falha de sinal'], ['cores', 'Duas cores em onda'], ['brilho', 'Luz que vai e volta'], ['dourado', 'Dourado com faíscas'], ['neon', 'Neon'], ['arcoiris', 'Arco-íris'], ['virada', 'Letras virando'], ['cascata', 'Cai e quica'], ['atencao', 'Chamar atenção']], padrao: 'nenhuma', refaz: true, g: 'Efeitos' },
    { id: 'anim_t', nome: 'Velocidade da animação', tipo: 'faixa', min: 50, max: 200, padrao: 100, unidade: '%', g: 'Efeitos', se: o => o.anim !== 'nenhuma' },
    ...[['faiscas', 'Faíscas'], ['falha', 'Falha digital de vez em quando'], ['arco', 'Cores girando'], ['batida', 'Batida, como um coração'], ['flutua', 'Flutuar']].map(([id, nome]) => ({ id: 'ef_' + id, nome, tipo: 'liga', padrao: false, refaz: true, g: 'Efeitos' })),
    { id: 'desvanece', nome: 'Sumir nas laterais', tipo: 'faixa', min: 0, max: 200, padrao: 0, unidade: ' px', g: 'Fundo' },
  ],
  semCaixa: true, semTarja: true,
  /* a faixa simples é texto da página; com qualquer enfeite, uma tela só (faixa.js) */
  criar: c => { const t = emTela(c), passa = c.o.jeito === 'passa'; return h('div.texto.caixa.f-' + c.o.jeito + '.a-' + qual(c), null, t ? faixa(900, 120) : h('div.fita', null, Array.from({ length: passa ? 4 : 1 }, () => h('span.conteudo')))); },
  pintar(n, c) {
    const { o } = c, tela = n.querySelector('.tela-faixa');
    /* uma opção que pede a tela (ou a dispensa) troca o desenho na hora */
    if (!!tela !== emTela(c)) { n.replaceChildren(...this.criar(c).childNodes); return this.pintar(n, c); }
    if (tela) return tela.mostrar({ ...o, anim: qual(c), mensagens: mensagens(o), imagem: o.sim === 'presente' ? acharPresente(c.estado.catalogo, o.sim_presente)?.imagem : '' }, c.estilo);
    n.querySelectorAll('.conteudo').forEach(e => { if (e.textContent !== o.conteudo) e.textContent = o.conteudo; });
  },
};
