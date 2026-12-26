/* Barra da janela, sem a do Windows. Entra em toda página que o painel abre, então não depende de nenhum arquivo dela. */
(() => {
  if (window.top !== window) return;
  const pedir = p => window.ipc.postMessage(p), svg = d => `<svg viewBox="0 0 10 10" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEIA = 'M2.5 2.5V.5h7v7h-2M.5 2.5h7v7h-7z', SOLTA = 'M.5.5h9v9h-9z', PEGAR = 'a,button,input,select,textarea,label,form,[role=button],dialog,.menu';
  function montar() {
    if (!document.body || document.getElementById('barra-da-janela')) return;
    const casa = document.createElement('div'), raiz = casa.attachShadow({ mode: 'open' }); casa.id = 'barra-da-janela';
    raiz.innerHTML = `<style>
      :host{all:initial;color:var(--texto,#888)}
      nav{position:fixed;top:0;right:0;z-index:2147483000;display:flex;height:40px}
      button{width:46px;height:40px;padding:0;border:0;background:none;color:inherit;display:grid;place-items:center;outline-offset:-3px;transition:background .12s}
      button:hover{background:color-mix(in srgb,currentColor 12%,transparent)}button:active{background:color-mix(in srgb,currentColor 20%,transparent)}
      button.fechar:hover{background:#d92d2f;color:#fff}button.fechar:active{background:#b32426;color:#fff}
      svg{width:10px;height:10px;fill:none;stroke:currentColor;stroke-width:1;shape-rendering:geometricPrecision;overflow:visible}
      i{position:fixed;z-index:2147483001}.cheia i{display:none}
      .n{top:0;left:8px;right:8px;height:4px;cursor:ns-resize}.s{bottom:0;left:8px;right:8px;height:5px;cursor:ns-resize}
      .w{left:0;top:8px;bottom:8px;width:5px;cursor:ew-resize}.e{right:0;top:8px;bottom:8px;width:4px;cursor:ew-resize}
      .nw,.se{width:9px;height:9px;cursor:nwse-resize}.ne,.sw{width:9px;height:9px;cursor:nesw-resize}
      .nw{left:0;top:0}.se{right:0;bottom:0}.ne{right:0;top:0}.sw{left:0;bottom:0}
    </style><div class="tudo"><nav aria-label="Janela"><button title="Minimizar" aria-label="Minimizar" data-p="minimizar">${svg('M.5 5h9')}</button><button class="tamanho" data-p="maximizar"></button><button class="fechar" title="Fechar" aria-label="Fechar" data-p="fechar">${svg('m.5.5 9 9m0-9-9 9')}</button></nav>${['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(b => `<i class="${b}" data-b="${b}"></i>`).join('')}</div>`;
    const tudo = raiz.querySelector('.tudo'), tamanho = raiz.querySelector('.tamanho');
    raiz.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); pedir(b.dataset.p); } });
    raiz.addEventListener('mousedown', e => { const b = e.target.dataset?.b; if (b && !e.button) { e.preventDefault(); pedir('borda:' + b); } });
    window.janelaCheia = v => { tudo.classList.toggle('cheia', v); tamanho.innerHTML = svg(v ? CHEIA : SOLTA); tamanho.title = v ? 'Restaurar' : 'Maximizar'; tamanho.setAttribute('aria-label', tamanho.title); };
    window.janelaCheia(false); document.documentElement.classList.add('janela-propria'); document.body.append(casa); pedir('janela');
  }
  // Arrasta por qualquer parte vazia do alto da página; dois cliques maximizam
  addEventListener('mousedown', e => {
    if (e.button || e.composedPath()[0].closest?.('#barra-da-janela') || e.target.id === 'barra-da-janela' || e.target.closest?.(PEGAR)) return;
    if (e.clientY > 40 && !e.target.closest?.('#topo,header.topo')) return;
    if (e.offsetX > e.target.clientWidth && e.target.clientWidth) return; // barra de rolagem
    e.preventDefault(); pedir(e.detail === 2 ? 'maximizar' : 'arrastar');
  });
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', montar) : montar();
})();
