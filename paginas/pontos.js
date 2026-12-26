/* A conta dos níveis, igual à do motor: o 1 é de graça, o 2 pede nivel_1 e cada seguinte pede "cresce" vezes o anterior. */
export const custoDe = (n, c) => Math.round(c.nivel_1 * c.cresce ** (n - 2)); // quanto falta juntar do nível n-1 até o n
export function nivelDe(ganhos, c) { let n = 1, de = 0; for (; n < 999; n++) { const q = Math.max(1, custoDe(n + 1, c)); if (ganhos < de + q) return { nivel: n, de, ate: de + q, trecho: (ganhos - de) / q }; de += q; } return { nivel: n, de, ate: de, trecho: 1 }; }
export const totalAte = (nivel, c) => { let s = 0; for (let n = 2; n <= nivel; n++) s += Math.max(1, custoDe(n, c)); return s; };
export const tituloDe = (nivel, c) => (c.titulos || []).filter(t => t.nivel <= nivel).sort((a, b) => b.nivel - a.nivel)[0];
/* o que cada comando sabe fazer: [nome, ícone, resposta de fábrica, o que digitar depois da palavra, nome para o chat ver] */
export const FAZ_COMANDO = {
  pontos: ['Dizer quantos pontos a pessoa tem', 'pontos', '{nome} tem {pontos} pontos', '', 'Ver seus pontos'], nivel: ['Dizer o nível da pessoa', 'estrela', '{nome} está no nível {nivel}. Faltam {faltam} para o próximo', '', 'Ver seu nível'], ranking: ['Dizer a posição no ranking', 'metas', '{nome} está em {posicao}º lugar', '', 'Ver seu lugar no ranking'], ajuda: ['Listar os comandos', 'ajustes', '{comandos}', '', 'Ver os comandos'],
  presenca: ['Marcar presença na live', 'certo', '{nome} já veio em {seguidas} lives seguidas', '', 'Marcar presença'], dar: ['Dar pontos a outra pessoa', 'compartilhar', '{nome} deu pontos para {texto}', '@nome 50', 'Dar pontos a alguém'], girar: ['Girar a roleta', 'roleta', '{nome} girou a roleta', '', 'Girar a roleta'], pegar: ['Pegar pontos da chuva', 'enviar', '{nome} pegou', '', 'Pegar pontos da chuva'],
  pedir: ['Pedir uma música', 'musica', '{nome} pediu {musica}', 'nome da música', 'Pedir uma música'], tirar: ['Tirar o próprio pedido', 'lixo', '{nome} tirou o pedido', '', 'Tirar seu pedido'], pular: ['Pular a música', 'pular', 'Música pulada', '', 'Pular a música'], tocando: ['Dizer a música que toca', 'volume', 'Tocando: {musica}, de {artista}', '', 'Saber que música toca'],
  resposta: ['Só responder um texto', 'comentario', '', '', 'Ver a resposta'], acao: ['Fazer ações: som, overlay, cena, tecla', 'acoes', '', '', 'Mexer na live'],
};
