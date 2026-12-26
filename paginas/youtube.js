/* O tocador do YouTube: obedece à parte `musica` e conta ao motor o que aconteceu.
   Mora numa página separada porque é a única que carrega código de fora. */
let tocador, pronto = false, dono = false, quer = {}, agora, vez, disse = '';

const diz = dados => fetch('/api/acao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'tocador_diz', vez, ...dados }) }).catch(() => {});

function contar(estado) {
  if (!dono || !vez) return;
  const posicao = tocador.getCurrentTime?.() || 0, chave = estado + vez + '/' + Math.round(posicao);
  if (chave === disse) return;
  disse = chave; diz({ estado, posicao, duracao: tocador.getDuration?.() || 0 });
}

function obedecer() {
  if (!pronto) return;
  document.body.style.visibility = dono && quer.video ? '' : 'hidden';
  if (!dono || !quer.video) { if (vez) { vez = null; tocador.stopVideo(); } return; }
  tocador.setVolume(quer.volume);
  if (vez !== quer.vez) {
    vez = quer.vez; disse = '';
    // Quem abre no meio continua de onde a música está.
    const passou = agora ? agora.posicao + (agora.tocando ? (Date.now() - agora.lida) / 1e3 : 0) : 0;
    tocador[quer.tocando ? 'loadVideoById' : 'cueVideoById'](quer.video, passou > 3 ? passou : 0);
    return;
  }
  const estado = tocador.getPlayerState();
  if (quer.tocando && estado === YT.PlayerState.PAUSED || quer.tocando && estado === YT.PlayerState.CUED) tocador.playVideo();
  if (!quer.tocando && (estado === YT.PlayerState.PLAYING || estado === YT.PlayerState.BUFFERING)) tocador.pauseVideo();
}

function ligar() {
  const ws = new WebSocket(`ws://${location.host}/ws?papel=overlay&link=youtube&quer=musica`);
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.t === 'dono') { dono = m.v; obedecer(); }
    if (m.t === 'parte' && m.n === 'musica') { quer = m.v.youtube; agora = m.v.agora; obedecer(); }
  };
  ws.onclose = () => setTimeout(ligar, 2000);
}

window.onYouTubeIframeAPIReady = () => {
  tocador = new YT.Player('lugar', {
    width: '100%', height: '100%',
    playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
    events: {
      onReady() { pronto = true; ligar(); },
      onStateChange({ data }) {
        const { PLAYING, PAUSED, ENDED } = YT.PlayerState;
        if (data === PLAYING) contar('tocando');
        if (data === PAUSED) contar('pausada');
        if (data === ENDED) contar('acabou');
      },
      onError({ data }) { if (dono && vez) diz({ estado: 'erro', codigo: data }); },
    },
  });
};

const codigo = document.createElement('script');
codigo.src = 'https://www.youtube.com/iframe_api';
document.head.append(codigo);
