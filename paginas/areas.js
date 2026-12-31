/* O mapa do app, em oito etapas. etapa 1 = pronto para usar; as outras áreas já têm lugar e dizem o que vão ter. */
export const AREAS = [
  ['', [['inicio', 'Início', 'inicio', 1], ['aovivo', 'Ao vivo', 'aovivo', 1], ['historico', 'Resumo da live', 'historico', 1]]],
  ['Na tela', [['meus', 'Meus overlays', 'meus', 1], ['galeria', 'Galeria de overlays', 'galeria', 1], ['tela', 'Minha tela', 'tela', 1], ['cenas', 'Cenas', 'cenas', 1], ['temas', 'Temas', 'cor', 1]]],
  ['Alertas e som', [['alertas', 'Alertas', 'alerta', 1], ['presentes', 'Presentes', 'presentes', 1], ['sons', 'Sons', 'sons', 1], ['voz', 'Voz do chat', 'voz', 1]]],
  ['Metas e rankings', [['metas', 'Metas', 'metas', 1], ['rankings', 'Rankings', 'trofeu', 1], ['clube', 'Clube de fãs', 'usuarios', 1]]],
  ['Automação', [['acoes', 'Ações', 'acoes', 1], ['teclas', 'Atalhos', 'teclas', 1]]],
  ['Conexões', [['obs', 'Integrações', 'obs', 1], ['livepix', 'LivePix', 'pix', 1], ['voicemod', 'Voicemod', 'fone', 1]]],
  ['Chat', [['comandos', 'Comandos', 'comandos', 1], ['pontos', 'Pontos e níveis', 'pontos', 1], ['musica', 'Pedidos de música', 'musica', 1]]],
  ['Dinâmicas e jogos', [['roleta', 'Roleta', 'roleta', 1], ['batalha', 'Batalhas', 'batalha', 1], ['enquete', 'Enquetes', 'enquete', 1], ['maratona', 'Maratona', 'relogio', 1], ['especiais', 'Especiais', 'estrela', 1], ['jogos', 'Jogos da live', 'jogos', 1], ['minecraft', 'Minecraft', 'cubo', 1]]],
];
/* só o ícone, ao lado da busca do menu */
export const PE = [['config', 'Configurações', 'config', 1]];
/* outras palavras que levam à página, para a busca do menu */
export const PALAVRAS = { aovivo: 'painel chat pausar', historico: 'relatorio estatisticas historico planilha', meus: 'link obs excluir', galeria: 'adicionar widget', tela: 'posicao arrastar editor', cenas: 'obs troca', temas: 'cores estilo visual', alertas: 'animacao dragao fenix leao galaxia combo fila', presentes: 'gift moedas', sons: 'mesa voicemod botao biblioteca audio', voz: 'tts ia ler comentario eleven', metas: 'contador contadores objetivo', rankings: 'top semana mes diario', clube: 'membros', acoes: 'tecla jogo automatico perfil', teclas: 'atalho hotkey', comandos: 'exclamacao bot', pontos: 'nivel moeda loja', musica: 'spotify youtube', maratona: 'relogio tempo subathon', especiais: 'leilao', obs: 'tikfinity spotify discord stream deck conectar', livepix: 'pix doacao dinheiro assinatura conectar', voicemod: 'soundboard voz efeito conectar', config: 'desempenho previa animacao tema escuro claro cor ajuste', jogos: 'forca quiz corrida arena' };
export const FUTURO = {
};
