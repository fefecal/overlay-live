/* Barra da janela, sem a do Windows. Entra em toda página que o painel abre, então não depende de nenhum arquivo dela. */
(() => {
  if (window.top !== window && !window.demoJanela) return;
  const pedir = p => window.ipc.postMessage(p), svg = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  const CHEIA = 'M5.7 5.2V4.400A1.600 1.600 0 0 1 7.300 2.800h4.300a1.600 1.600 0 0 1 1.600 1.600v4.300a1.600 1.600 0 0 1-1.600 1.600h-.8M4.400 5.400h4.300a1.600 1.600 0 0 1 1.600 1.600v4.300a1.600 1.600 0 0 1-1.600 1.600H4.400a1.600 1.600 0 0 1-1.600-1.600V7a1.600 1.600 0 0 1 1.600-1.600z', SOLTA = 'M5.200 3.200h5.600a2 2 0 0 1 2 2v5.600a2 2 0 0 1-2 2H5.200a2 2 0 0 1-2-2V5.200a2 2 0 0 1 2-2z', PEGAR = 'a,button,input,select,textarea,label,form,[role=button],dialog,.menu';
  function montar() {
    if (!document.body || document.getElementById('barra-da-janela')) return;
    const casa = document.createElement('div'), raiz = casa.attachShadow({ mode: 'open' }); casa.id = 'barra-da-janela';
    raiz.innerHTML = `<style>
      :host{all:initial;color:var(--texto,#888)}
      /* uma cápsula igual aos botões do alto da página: mesma altura, borda, canto e traço dos ícones */
      nav{position:fixed;top:11px;right:14px;z-index:2147483000;display:flex;gap:2px;height:38px;box-sizing:border-box;padding:3px;border:1px solid var(--forte,#8886);border-radius:11px;background:var(--sup,transparent)}
      button{position:relative;width:34px;height:30px;padding:0;border:0;border-radius:8px;background:none;color:var(--suave,currentColor);display:grid;place-items:center;transition:background .14s,color .14s}
      button:hover{background:color-mix(in srgb,var(--cor,currentColor) 15%,transparent);color:var(--cor,currentColor)}button:active svg{transform:scale(.84)}button:focus-visible{outline:2px solid var(--cor,currentColor);outline-offset:1px}
      button.fechar:hover{background:var(--vivo,#d92d2f);color:#fff}.fechar:hover svg{transform:rotate(90deg)}button.fechar:active{background:#b32426}.fechar:active svg{transform:rotate(90deg) scale(.84)}
      .fechar::after{content:"";position:absolute;inset:-15px -18px 0 0} /* o canto da tela também fecha */
      svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;overflow:visible;transition:transform .2s cubic-bezier(.2,1.4,.4,1)}@media(prefers-reduced-motion:reduce){svg{transition:none}}
      i{position:fixed;z-index:2147483001}.cheia i{display:none}
      .n{top:0;left:8px;right:8px;height:4px;cursor:ns-resize}.s{bottom:0;left:8px;right:8px;height:5px;cursor:ns-resize}
      .w{left:0;top:8px;bottom:8px;width:5px;cursor:ew-resize}.e{right:0;top:8px;bottom:8px;width:4px;cursor:ew-resize}
      .nw,.se{width:9px;height:9px;cursor:nwse-resize}.ne,.sw{width:9px;height:9px;cursor:nesw-resize}
      .nw{left:0;top:0}.se{right:0;bottom:0}.ne{right:0;top:0}.sw{left:0;bottom:0}
    </style><div class="tudo"><nav aria-label="Janela"><button title="Minimizar" aria-label="Minimizar" data-p="minimizar">${svg('M3.500 8h9')}</button><button class="tamanho" data-p="maximizar"></button><button class="fechar" title="Fechar" aria-label="Fechar" data-p="fechar">${svg('m4 4 8 8m0-8-8 8')}</button></nav>${['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(b => `<i class="${b}" data-b="${b}"></i>`).join('')}</div>`;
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
