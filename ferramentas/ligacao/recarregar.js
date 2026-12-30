/* Não é um overlay. O motor pede este módulo a uma página do OBS que ficou aberta desde outra versão do app, e ela se atualiza sozinha.
   Uma vez só para cada versão. A espera sem fim deixa os overlays como estão até a página sair, ou se ela já tentou. */
const nova = await fetch('/galeria.js', { cache: 'no-store' }).then(r => r.headers.get('etag'));
let ja; try { ja = sessionStorage.getItem('recarregou') === nova; sessionStorage.setItem('recarregou', nova); } catch {}
if (nova && !ja) location.reload();
await new Promise(() => {});
