/* O catálogo de presentes do motor, no formato da demonstração. As imagens ficam no endereço do TikTok; nada delas vem no app. */
const l = await fetch('/api/presentes').then(r => r.json()).catch(() => []), vistos = new Set();
const lista = l.filter(p => !vistos.has(p.nome) && vistos.add(p.nome)).map(({ nome, moedas, imagem }) => ({ nome, moedas, img: imagem || '' }));
/* As amostras pedem estes seis pelo nome em inglês. Uma live pode trazer o nome traduzido, e sem eles nenhuma tela abre. */
for (const [nome, id, moedas] of [['Rose', 5655, 1], ['Finger Heart', 5487, 5], ['Doughnut', 5879, 30], ['Confetti', 5585, 100], ['Galaxy', 11046, 1000], ['Lion', 6369, 29999]]) {
  if (vistos.has(nome)) continue; const p = l.find(x => x.id === id);
  lista.push({ nome, moedas: p?.moedas || moedas, img: p?.imagem || '' });
}
export default lista;
