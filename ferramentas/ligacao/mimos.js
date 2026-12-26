/* O catálogo de presentes do motor, no formato da demonstração. As imagens ficam no endereço do TikTok; nada delas vem no app. */
const l = await fetch('/api/presentes').then(r => r.json()).catch(() => []), vistos = new Set();
export default l.filter(p => !vistos.has(p.nome) && vistos.add(p.nome)).map(({ nome, moedas, imagem }) => ({ nome, moedas, img: imagem }));
