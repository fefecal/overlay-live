/* As vozes que moram no computador: quais existem, o que falta baixar e onde se escolhe. Usado em Voz do chat, no catálogo e em Criar som.
   Voz.ia = { estado, mb, total, mensagem (as de IA), leves: {...}, rapida: {...}, naturais: {...} } */
const LEVES = /^Sint[eé]tica /, NATURAIS = /^IA (Beatriz|Rafael)$/, IA = /^IA (?!Beatriz$|Rafael$)/;
export const daAmazon = n => /^Amazon /.test(n || '');
export const grupoDaVoz = x => daAmazon(x.nome) ? 'amazon' : x.conta || /^ElevenLabs /.test(x.nome) ? 'conta' : LEVES.test(x.nome) ? 'leves' : NATURAIS.test(x.nome) ? 'naturais' : x.ia || IA.test(x.nome) ? 'ia' : /^pt/i.test(x.lingua || 'pt') ? 'windows' : 'outras';
export const GRUPOS = [['naturais', 'Beatriz e Rafael', 'As mais naturais das que rodam no computador'], ['leves', 'Sintetizadas', 'Leitura de computador, começam a falar quase na hora'], ['ia', 'Vozes de IA', 'Dez vozes naturais, mais leves que a Beatriz'], ['windows', 'Do Windows', 'Já vêm no Windows, sem baixar nada'], ['outras', 'Do Windows, outras línguas', 'Leem português com sotaque']];
const andando = s => !!s && ['baixando', 'preparando'].includes(s.estado);
/* aoApagar(testa): antes de apagar, quem usa uma voz daquele grupo volta para a automática */
export function pacotesDeVoz(k, Voz, { aoApagar } = {}) {
  const { h, botao, avisar } = k, caixa = h('ul.vpc'); let kk, windows = null;
  const pede = nome => async () => { try { await Voz.acaoIa(nome); } catch (e) { avisar(e?.message || 'Não deu certo. Tente de novo.'); } };
  const barra = s => [h('span.ia-mb', null, s.estado === 'preparando' ? 'Preparando' : `${Math.round(s.mb || 0)} de ${s.total} MB`), h('div.ia-barra' + (s.estado === 'preparando' ? '.fim' : ''), null, h('i', { style: `--p:${s.estado === 'preparando' ? 100 : Math.min(100, 100 * (s.mb || 0) / (s.total || 1))}%` }))];
  const linha = (id, nome, sobre, s, pre, testa) => { const pronta = s.estado === 'pronta', anda = andando(s);
    return h('li' + (pronta ? '.tem' : ''), { 'data-p': id }, h('div.vpc-que', null, h('b', null, nome), h('span.ia-selo', null, pronta ? 'Pronta para usar' : anda ? 'Baixando' : 'Falta baixar'), h('small', null, sobre), s.estado === 'erro' && h('p.falha', { role: 'status' }, s.mensagem || 'Não deu para baixar. Tente de novo.')),
      anda ? h('div.ia-anda', { role: 'status' }, barra(s)) : '', h('div.vz-acoes', null, s.estado === 'baixando' ? botao('Cancelar', 'fechar', pede(pre + 'cancelar')) : pronta ? testa && botao('Apagar', 'lixo', () => { aoApagar?.(testa); pede(pre + 'apagar')(); }) : !anda && botao(s.estado === 'erro' ? 'Tentar de novo' : `Baixar, ${s.total} MB`, 'baixar', pede(pre + 'baixar'), '.forte'))); };
  const pintar = () => { const s = Voz.ia; if (!s) return void (caixa.hidden = true); caixa.hidden = false; const l = s.leves, r = s.rapida, n = s.naturais, cada = [[l, 'leves'], [n, 'naturais'], [s, 'ia'], [r, 'rapida']], novo = JSON.stringify([cada.map(([x]) => [x?.estado, x?.mensagem, x?.total]), windows]);
    if (novo === kk) { for (const [x, id] of cada) { const e = x && caixa.querySelector(`[data-p="${id}"]`), mb = e?.querySelector('.ia-mb'); if (mb && x.estado === 'baixando') { mb.textContent = `${Math.round(x.mb || 0)} de ${x.total} MB`; e.querySelector('.ia-barra i').style.setProperty('--p', Math.min(100, 100 * (x.mb || 0) / (x.total || 1)) + '%'); } } return; } kk = novo;
    const acelera = s.estado === 'pronta' && r && r.estado !== 'pronta';
    caixa.replaceChildren(...[n && linha('naturais', 'Beatriz e Rafael', 'As duas vozes mais naturais. Falando, ocupam perto de 600 MB de memória, o dobro das outras de IA.', n, 'naturais_', NATURAIS),
      l && linha('leves', 'Sintetizadas', 'Quatro vozes com jeito de leitura de computador: Fábio, Caco, Fina e Grave. São as mais rápidas para começar a falar.', l, 'leves_', LEVES),
      linha('ia', 'Vozes de IA', 'Dez vozes naturais, com a Clara entre elas.', { total: 175, ...s }, '', IA),
      acelera && linha('rapida', 'Deixar as de IA mais rápidas', 'A voz fica pronta entre uma fala e outra. Com o chat parado por 30 segundos ela fecha e devolve a memória.', r, 'rapida_'),
      windows && h('li' + (windows.length ? '.tem' : ''), null, h('div.vpc-que', null, h('b', null, 'Do Windows'), h('span.ia-selo', null, windows.length ? 'Pronta para usar' : 'Nenhuma em português'), h('small', null, windows.length ? `Já vêm no Windows. No seu: ${windows.join(', ')}.` : 'O seu Windows não tem voz em português.'), h('small', null, 'Para ter outras: Configurações do Windows, Hora e idioma, Fala, Adicionar vozes.')))].filter(Boolean)); };
  Voz.vozes().then(v => { windows = v.filter(x => grupoDaVoz(x) === 'windows').map(x => x.nome.replace(/^Microsoft\s+/, '')); pintar(); }).catch(() => { windows = []; pintar(); });
  pintar(); let foi = 0; const larga = Voz.escutar(() => { if (!caixa.isConnected) return foi && larga(); pintar(); }); requestAnimationFrame(() => { foi = 1; }); return caixa;
}
