/* O menu e as páginas: cada item diz o que tem dentro, e as partes de uma página são abas no alto dela. */
/* [id, nome, ícone, nome curto para o menu estreito] */
export const MENU = [
  ['', [['aovivo', 'Ao vivo', 'aovivo', 'Ao vivo'], ['resumo', 'Resumo da live', 'historico', 'Resumo']]],
  ['Na tela', [['tela', 'Minha tela', 'tela', 'Tela'], ['alertas', 'Alertas', 'alerta', 'Alertas'], ['metas', 'Metas', 'metas', 'Metas']]],
  ['Com o público', [['chat', 'Chat', 'comentario', 'Chat'], ['rankings', 'Ranking e pontos', 'trofeu', 'Ranking'], ['dinamicas', 'Dinâmicas e jogos', 'roleta', 'Jogos']]],
  ['Som', [['sons', 'Sons', 'sons', 'Sons'], ['voz', 'Voz do chat', 'voz', 'Voz'], ['musica', 'Música', 'musica', 'Música'], ['voicemod', 'Voicemod', 'fone', 'Voicemod']]],
  ['Bastidores', [['acoes', 'Ações e atalhos', 'acoes', 'Ações'], ['integracoes', 'OBS e programas', 'obs', 'OBS'], ['livepix', 'LivePix', 'pix', 'LivePix']]],
];
/* [nome, frase, abas]; cada aba: [id, nome, a página que abre] */
export const PAGINAS = {
  aovivo: ['Ao vivo', 'Chat, presentes e os botões da live, numa tela só.', [['', '', 'aovivo']]],
  resumo: ['Resumo da live', 'Como foi cada live, para comparar e para postar.', [['', '', 'historico']]],
  tela: ['Minha tela', 'Tudo o que a live vê.', [['arrumar', 'Arrumar', 'tela'], ['lista', 'Lista', 'meus'], ['galeria', 'Galeria', 'galeria'], ['temas', 'Temas', 'temas'], ['cenas', 'Cenas', 'cenas']]],
  alertas: ['Alertas', 'O que aparece quando chega um presente ou um seguidor.', [['cada', 'Um presente', 'alertas-cada'], ['valor', 'Por valor', 'alertas-valor'], ['gente', 'Seguidores e curtidas', 'alertas-gente'], ['fila', 'Combo e fila', 'alertas-fila']]],
  metas: ['Metas', 'O que cresce durante a live, com festa ao bater.', [['', '', 'metas']]],
  chat: ['Chat', 'O que o chat pode pedir, e como ele aparece na tela.', [['comandos', 'Comandos', 'comandos'], ['na-tela', 'Na tela', 'chat-na-tela']]],
  rankings: ['Ranking e pontos', 'Quem mais participa e o que ganha com isso.', [['ranking', 'Ranking', 'rankings'], ['clube', 'Clube e selos', 'clube'], ['pontos', 'Pontos e níveis', 'pontos']]],
  dinamicas: ['Dinâmicas e jogos', 'O que você abre no meio da live.', [['roleta', 'Roleta', 'roleta'], ['batalhas', 'Batalha', 'batalha'], ['enquetes', 'Enquete', 'enquete'], ['leilao', 'Leilão e especiais', 'especiais'], ['salvar', 'Reset ou Salvar', 'salvar'], ['maratona', 'Maratona', 'maratona'], ['jogos', 'Jogos do chat', 'jogos'], ['minecraft', 'Minecraft', 'minecraft']]],
  sons: ['Sons', 'Os sons que você toca na hora ou põe em um presente.', [['mesa', 'Mesa de som', 'sons'], ['meus', 'Meus sons', 'sons-meus'], ['biblioteca', 'Biblioteca', 'sons-livres'], ['alertas', 'Som dos alertas', 'sons-alertas']]],
  voz: ['Voz do chat', 'Lê os comentários e agradece os presentes.', [['voz', 'Voz', 'voz'], ['leitura', 'O que ela lê', 'voz-leitura'], ['obrigado', 'Agradecimentos', 'voz-obrigado'], ['contas', 'Pessoas e contas', 'voz-contas']]],
  musica: ['Música', 'O chat pede, você aprova e a música toca.', [['', '', 'musica']]],
  voicemod: ['Voicemod', 'Os seus sons e vozes do Voicemod, prontos para usar na live.', [['', '', 'voicemod']]],
  acoes: ['Ações e atalhos', 'Quando acontecer isto, ou você apertar aquela tecla, faça aquilo.', [['acoes', 'Ações', 'acoes'], ['atalhos', 'Atalhos', 'teclas']]],
  integracoes: ['OBS e programas', 'Os links da live e os outros programas.', [['', '', 'obs']]],
  livepix: ['LivePix', 'O Pix e a assinatura viram alerta na live.', [['', '', 'livepix']]],
  config: ['Configurações', 'Como o app se parece, quanto ele pesa e o que fica no menu.', [['', '', 'config']]],
};
/* de que assunto é cada overlay, e em que página se mexe nele: [nome, ícone, endereço] */
export const GRUPOS = { alertas: ['Alertas', 'alerta', 'alertas/cada'], metas: ['Metas', 'metas', 'metas'], rankings: ['Ranking e clube', 'trofeu', 'rankings/ranking'], chat: ['Chat', 'comentario', 'chat/na-tela'], dinamicas: ['Dinâmicas', 'roleta', 'dinamicas/roleta'], jogos: ['Jogos', 'jogos', 'dinamicas/jogos'], musica: ['Música', 'musica', 'musica'], enfeites: ['Textos e enfeites', 'imagem', 'tela/arrumar'] };
const DE = { alertas: 'momento alerta destaques melhorpresente melhorsequencia presentescombinados metapresente sequencia duelo presentes missao ultimo pote canhao', metas: 'meta metaviva contagem placar numeros', rankings: 'ranking tops curtidores mvp clube mural', chat: 'chat fala resposta nivel chuva loja', dinamicas: 'roleta batalha confronto enquete leilao salvar buraco maratona', jogos: 'chefe corrida arena palavra quiz', musica: 'musica tocador', enfeites: 'titulo texto redes imagem video revezar forma moldura cronometro efeito' };
export const ASSUNTO = Object.fromEntries(Object.entries(DE).flatMap(([a, l]) => l.split(' ').map(t => [t, a])));
export const ORDEM = Object.keys(DE), DO_GRUPO = g => DE[g].split(' ');

/* os endereços de antes continuam levando para o lugar certo: os que já estão no app, nos atalhos da tela e no que a pessoa guardou */
export const ANTES = { inicio: 'aovivo', historico: 'resumo', meus: 'tela/lista', galeria: 'tela/galeria', temas: 'tela/temas', cenas: 'tela/cenas', presentes: 'alertas/cada', clube: 'rankings/clube', pontos: 'rankings/pontos', comandos: 'chat/comandos', teclas: 'acoes/atalhos', obs: 'integracoes', roleta: 'dinamicas/roleta', batalha: 'dinamicas/batalhas', enquete: 'dinamicas/enquetes', especiais: 'dinamicas/leilao', maratona: 'dinamicas/maratona', jogos: 'dinamicas/jogos', minecraft: 'dinamicas/minecraft', tela: 'tela/arrumar', alertas: 'alertas/valor', rankings: 'rankings/ranking', acoes: 'acoes/acoes', chat: 'chat/comandos', dinamicas: 'dinamicas/roleta', sons: 'sons/mesa', voz: 'voz/voz' };
const IGUAIS = {};
/* '#/tela/lista' -> { p: 'tela', aba: 'lista', abre: 'meus' } */
export function lerEndereco(hash) {
  let u = String(hash).replace(/^#?\/?/, '').replace(/\/$/, ''); if (!u.includes('/') && ANTES[u]) u = ANTES[u]; const [p, a = ''] = u.split('/'), P = PAGINAS[p]; if (!P) return null;
  const x = P[2].find(y => y[0] === a) || P[2].find(y => `${p}/${y[0]}` === IGUAIS[u]) || P[2][0]; return { p, aba: x[0], abre: x[2] };
}
export const enderecoDe = (p, aba) => '#/' + p + (aba ? '/' + aba : '');
/* o nome de uma página ou de uma aba, como a busca e a etiqueta do alto mostram */
export const nomeDe = u => { const r = lerEndereco('#/' + u); if (!r) return ''; const P = PAGINAS[r.p], a = P[2].find(x => x[0] === r.aba); return P[0] + (P[2].length > 1 && a[1] ? ', ' + a[1] : ''); };
/* quem escondeu páginas no menu antigo continua sem ver um item, quando tudo o que virou aquele item estava escondido */
export const esconderDeAntes = l => MENU.flatMap(x => x[1]).map(x => x[0]).filter(id => { const v = Object.keys(ANTES).filter(k => ANTES[k].split('/')[0] === id && !['inicio', 'chat', 'dinamicas'].includes(k)); return id !== 'aovivo' && (v.length ? v.every(x => l.includes(x)) : l.includes(id)); });
