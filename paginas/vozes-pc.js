/* de onde cada voz vem */
const LEVES = /^Sint[eé]tica /, NATURAIS = /^IA (Beatriz|Rafael)$/, IA = /^IA (?!Beatriz$|Rafael$)/;
export const daAmazon = n => /^Amazon /.test(n || '');
export const grupoDaVoz = x => daAmazon(x.nome) ? 'amazon' : x.conta || /^ElevenLabs /.test(x.nome) ? 'conta' : LEVES.test(x.nome) ? 'leves' : NATURAIS.test(x.nome) ? 'naturais' : x.ia || IA.test(x.nome) ? 'ia' : /^pt/i.test(x.lingua || 'pt') ? 'windows' : 'outras';
