import { h } from './peca.js';
import { Dinamicas, Exemplo, LivePix } from './fonte.js';
/* LivePix: a ligação com a conta da pessoa (Integrações) e os botões dos alertas de lá (Ao vivo).
   Os códigos só vão, nunca voltam: LivePix.agora diz se há uma conta guardada, e mais nada dela. */
const SELO = { ligado: 'Conectado', conectando: 'Conectando', erro: 'Não conectou' };
/* um Pix de mentira, com o valor escrito como a pessoa escolheu */
export const pixDeTeste = (reais = 10, mais = {}) => Exemplo.disparar('pix', { presente: 'Pix', bruto: String(reais).replace('.', ','), valor: LivePix.valor(reais), imagem: 'pix.svg', foto: undefined, texto: LivePix.ler().mostra_mensagem ? 'Boa live!' : '', ...mais });
export function criarLivePix(k, { chave, ligar, acoesTela }) {
  const { ic, botao, soIcone, avisar } = k;
  const tenta = async (f, bom) => { try { await f(); if (bom) avisar(bom); return true; } catch (e) { avisar(e?.message || 'Não deu certo. Tente de novo.'); } };
  /* os alertas do próprio LivePix: servem para quem usa o widget de lá no OBS */
  const controles = () => { const m = LivePix.agora; return [
    botao('Pular o alerta de lá', 'pular', () => tenta(() => LivePix.fazer('pular'))), botao('Repetir o último de lá', 'desfazer', () => tenta(() => LivePix.fazer('repetir'))),
    botao(m.automatico === false ? 'Voltar os alertas de lá' : 'Pausar os alertas de lá', m.automatico === false ? 'tocar' : 'pausa', () => tenta(() => LivePix.fazer(m.automatico === false ? 'voltar' : 'pausar')), m.automatico === false ? '.ligado' : '')]; };
  function cartao() {
    const selo = h('span.selo-obs.bt'), q = h('div.in-obs.lp'), id = h('input', { type: 'text', id: 'lp-id', autocomplete: 'off', spellcheck: false, placeholder: 'Client ID' }), seg = h('input', { type: 'password', id: 'lp-seg', autocomplete: 'off', spellcheck: false, placeholder: 'Client Secret' }); let feito = '';
    const c = () => LivePix.ler(), grava = v => LivePix.gravar({ ...c(), ...v }), liga = (campo, nome, sub, depende) => { const on = !depende || c()[depende]; return h('div.campo' + (on ? '' : '.apagado'), null, h('span', null, nome, sub && h('small', null, sub)), chave(c()[campo], v => { grava({ [campo]: v }); feito = ''; pintar(); }, nome)); };
    const mandar = async () => { const cliente = id.value.trim(), segredo = seg.value.trim(); if (!cliente || !segredo) { avisar(cliente ? 'Cole o segredo também.' : 'Cole o Client ID primeiro.'); return (cliente ? seg : id).focus(); } if (await tenta(() => LivePix.conectar({ cliente, segredo }))) seg.value = id.value = ''; };
    const formulario = m => [
      h('p.dica', null, 'O Pix e a assinatura viram alerta no seu tema, na mesma fila dos presentes. Cada pessoa usa os códigos da própria conta.'), m.estado === 'erro' && h('p.falha', { role: 'status' }, m.mensagem || 'Confira os códigos e tente de novo.'),
      h('ol.passos-obs', null, h('li', null, 'No LivePix, abra Configurações, API, e toque em Nova Aplicação. ', h('a.bt', { href: 'https://dashboard.livepix.gg/', target: '_blank', rel: 'noopener', onclick: e => { if (Dinamicas.abrirSite) { e.preventDefault(); Dinamicas.abrirSite('livepix'); } } }, ic('externo'), h('span', null, 'Abrir o LivePix'))), h('li', null, 'Copie os dois códigos que aparecem e cole aqui.')),
      h('form.form.lp-codigos', { onsubmit: e => { e.preventDefault(); mandar(); } }, h('div.campo.larga', null, h('label', { htmlFor: 'lp-id' }, 'Client ID'), id), h('div.campo.larga', null, h('label', { htmlFor: 'lp-seg' }, 'Segredo', h('small', null, 'Fica só neste computador, protegido pelo Windows. Não aparece nos overlays nem vai no perfil que você passa para alguém.')), seg), h('div.linha', null, m.tem_conta ? botao('Esquecer os códigos', 'lixo', sair) : h('span'), h('button.bt.forte', { type: 'submit', disabled: m.estado === 'conectando' }, ic('link'), h('span', null, m.estado === 'conectando' ? 'Conectando' : 'Conectar'))))];
    const sair = () => tenta(() => LivePix.sair(), 'Conta do LivePix retirada deste computador.');
    const real = () => { const i = h('input', { type: 'number', min: 0, max: 100000, step: 'any', value: c().por_real, 'aria-label': 'Quantas moedas vale 1 real', onchange: () => { const v = Math.min(1e5, Math.max(0, +i.value || 0)); i.value = v; grava({ por_real: v }); } }); return h('div.campo', null, h('span', null, '1 real vale', h('small', null, 'Em moedas, para somar junto com os presentes.')), h('label.mini-campo', null, i, h('small', null, 'moedas'))); };
    const dentro = m => [
      h('div.linha.cola', null, botao('Testar um Pix', 'tocar', () => { pixDeTeste(10); avisar('Pix de teste mandado. Ele não conta na live.'); }), botao('Criar ação', 'mais', () => acoesTela.nova({ nome: 'Pix chega', gatilho: { tipo: 'pix', de: 'pix', min: 0 }, acoes: [] })), h('a.bt', { href: '#/alertas' }, ic('alerta'), h('span', null, 'Escolher a animação')), botao('Sair da conta', 'fechar', sair)),
      h('h3', null, 'Na tela'), h('div.form.lp-op', null, liga('mostra_valor', 'Mostrar o valor'), liga('mostra_simbolo', 'Mostrar o R$', `Desligado, aparece só o número. A voz também não diz "reais".`), liga('mostra_mensagem', 'Mostrar a mensagem', 'O que o filtro de palavras pegar não aparece.')),
      h('h3', null, 'Na voz'), h('div.form.lp-op', null, liga('fala_valor', 'Falar o valor'), liga('fala_mensagem', 'Ler a mensagem'), h('p.dica', null, 'O agradecimento e a frase ficam em ', h('a', { href: '#/voz' }, 'Voz do chat'), ', Agradecimentos.')),
      h('h3', null, 'O Pix conta em'), h('div.form.lp-op', null, liga('nas_metas', 'Metas de moedas'), liga('nos_rankings', 'Rankings de moedas'), liga('na_maratona', 'Tempo da maratona'), real(), h('p.dica', null, 'Quer uma meta só de Pix? Em ', h('a', { href: '#/metas' }, 'Metas'), ', escolha contar Pix.')),
      ...(m.completo ? [h('h3', null, 'Alertas do próprio LivePix'), h('p.dica', null, 'Se o widget do LivePix também está no seu OBS, o mesmo Pix aparece duas vezes. Deixe só um dos dois: tire o de lá do OBS, pause aqui, ou desligue o Pix em Alertas.'), h('div.linha.cola', null, controles())] : [h('p.dica', null, 'Esta aplicação só deixa ler as mensagens. Assinaturas, recompensas e os controles de lá ficam de fora.')])];
    const pintar = () => { const m = LivePix.agora, on = m.estado === 'ligado', k2 = JSON.stringify([m, c()]); if (k2 === feito) return; feito = k2; selo.className = 'bt selo-obs ' + m.estado; selo.replaceChildren(h('i'), h('span', null, SELO[m.estado] || 'Não conectado')); q.replaceChildren(...(on ? dentro(m) : formulario(m)).filter(Boolean)); };
    pintar(); const s = h('section.cartao.form', { id: 'livepix' }, h('div.linha', null, h('h2', null, 'LivePix'), selo), q); ligar(LivePix, pintar, s); return s;
  }
  /* só aparece no Ao vivo de quem conectou e deixou usar os controles */
  function aoVivo() {
    const s = h('div.linha.cola.lp-vivo'), por = () => { const m = LivePix.agora, on = m.estado === 'ligado' && m.completo; (s.parentNode?.matches?.('section') ? s.parentNode : s).hidden = !on; s.replaceChildren(...(on ? controles() : [])); }; por(); requestAnimationFrame(por); ligar(LivePix, por, s); return s;
  }
  return { cartao, aoVivo };
}
