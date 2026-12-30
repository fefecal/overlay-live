/* Os presentes mais enviados no TikTok, contados pelo TikMonitor (tikmonitor.com/gifts) nas lives que ele acompanha, de 11/11 a 10/12/2026.
   O TikTok não publica esse ranking, nem por país. É uma lista fixa: para atualizar, troque os números e o PERIODO.
   A tabela deles mostra 69 dos 4.751 presentes vistos, então um presente fora dela pode ter ficado de fora daqui. O nome é o do catálogo. */
export const PERIODO = '11/11 a 10/12/2026';
export const POPULARES = {
  'Rose': 3572188, 'Heart Me': 2867862, 'Popular Vote': 857395, 'TikTok': 487930, 'Hand Heart': 316535, 'Ice Cream Cone': 219022, 'Love you so much': 194993, 'Finger Heart': 169698, 'Doughnut': 164805, "You're awesome": 153223,
  'GG': 151221, 'Hearts': 105908, 'Blow a kiss': 102849, 'Galaxy': 87339, 'Rosa': 83934, 'Money Gun': 80249, 'Hat and Mustache': 73970, 'Cake Slice': 73621, 'Wink wink': 69067, 'Coffee': 51446,
  'Glow Stick': 51273, 'Corgi': 40187, 'Confetti': 28571, 'Gold Boxing Gloves': 26407, 'Super Popular': 25751, 'Perfume': 23417, 'Whale Diving': 22794, 'Swan': 17860, 'Flying Jets': 17132, 'Fireworks': 16103,
  'Paper Crane': 11810, 'Future Encounter': 9720, 'Meteor Shower': 8643, 'Gem Gun': 8558, 'XL Flowers': 8555, 'Love You': 8467, 'Boxing Gloves': 7110, 'Leon the Kitten': 6392, 'TikTok Universe': 5461, 'Shiny Air Balloon': 4826,
  'Interstellar': 4818, 'Hammer': 4796, 'Future City': 4539, 'Diamond Gun': 4514, 'Glowing Jellyfish': 4292, 'Lion': 4100,
};
const chave = n => String(n).trim();
export const vezes = n => Object.hasOwn(POPULARES, chave(n)) ? POPULARES[chave(n)] : 0;
/* 3572188 vira "3,6 mi" e 87339 vira "87 mil" */
export const curto = n => n >= 1e6 ? (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : n >= 1e4 ? Math.round(n / 1e3) + ' mil' : (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
