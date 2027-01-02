/* Espaço em volta no link separado: a ponta da roleta, o aviso de tempo em dobro e a festa e as moedas passam da borda da peça. */
const FOLGA = { roleta: 50, maratona: 50, batalha: 50, enquete: 50, leilao: 50, salvar: 50, nivel: 150, titulo: 50, chuva: 50 };
export const folga = tipo => FOLGA[tipo] || 0;
