import { h, num, relogio } from './peca.js';
import { Dinamicas, Obs, Voz } from './fonte.js';
import { JOGOS } from './jogos.js';
/* a enquete já encerrada que o overlay ainda mostra */
export const enqueteParada = (q, meus) => { const o = meus.find(x => x.tipo === 'enquete' && !x.solto); return !!o && !!q && !q.ativa && !q.fora && !!q.opcoes?.length && (o.opcoes?.some === false || Date.now() < (q.fim || 0) + (o.opcoes?.fica ?? 20) * 1e3); };
/* Os controles do Ao vivo: soltar dinâmicas e jogos com um toque, ligar overlays, mexer no OBS e falar uma frase.
   Aqui só entra o que se usa durante a live. Regras, preços e testes ficam na página de cada coisa. */
export function criarControles(k) {
  const { ic, botao, avisar, meus, trocarMeus } = k, D = Dinamicas;
  const naTela = (tipo, nome) => { if (!meus().some(o => (o.tipo === tipo || tipo === 'batalha' && o.tipo === 'confronto') && !o.solto)) avisar(`${nome} começou, mas a live não vê: falta pôr esse overlay pela Galeria.`); };
  const seMudou = (e, c, f) => { if (e._k !== c) { e._k = c; e.replaceChildren(...f().flat().filter(Boolean)); } }, seg = f => relogio(Math.max(0, (f - Date.now()) / 1e3));
  /* repinta quando a parte muda e, se houver relógio, duas vezes por segundo */
  const vivo = (escutar, no, f, ritmo) => { let foi, t, sai; const g = () => { if (no.isConnected) { foi = 1; f(); } else if (foi) { sai(); clearInterval(t); } }; sai = escutar(g); if (ritmo) t = setInterval(g, ritmo); f(); return no; };

  /* ---------- Soltar ---------- */
  let aberto = '';
  function soltar() {
    const grade = h('div.av-soltar'), escolha = h('div.av-escolha', { hidden: true }), PARTES = ['chuva', 'roletas', 'enquete', 'batalha', 'leilao', 'jogo', 'maratona', 'musica', 'comandos', 'pontos'];
    const faz = (nome, dados, tipo, dito) => () => { D.acao(nome, dados); if (tipo) naTela(tipo, dito); aberto = ''; pinta(); };
    const op = (nome, f, parar) => h('button.bt' + (parar ? '.pare' : ''), { type: 'button', onclick: f }, nome);
    const tem = tipo => meus().some(o => o.tipo === tipo && !o.solto), tela = () => D.agora('musica')?.tela || 'sozinha', JEITOS = { sozinha: ['Aparecer sozinha', 'Automática'], mostrar: ['Mostrar sempre', 'Sempre'], esconder: ['Esconder', 'Escondida'] };
    const ITENS = {
      chuva: { nome: 'Chuva', icone: 'pontos', no: () => { const u = D.agora('chuva') || {}; return u.ativa && `${seg(u.fim)}, ${(u.pegaram || []).length}/${u.vagas}`; }, sub: () => { const p = D.ler('pontos'); return `${num(p.chuva.pontos)} ${p.nome}`; },
        toca() { const p = D.ler('pontos'); if (!p.ligado) return avisar('Os pontos estão desligados. Ligue em Pontos e níveis.'); if (!D.ler('comandos').some(c => c.ligado && c.faz === 'pegar')) return avisar('Ligue o comando de pegar na página Comandos.'); D.acao('chuva'); naTela('chuva', 'A chuva'); } },
      roleta: { nome: 'Roleta', icone: 'roleta', lista: () => D.ler('roletas').filter(r => r.ligada).map(r => [r.nome, faz('roleta', { roleta: r.id }, 'roleta', 'A roleta')]), vazio: 'Crie uma roleta primeiro.' },
      enquete: { nome: 'Enquete', icone: 'enquete', no: () => { const q = D.agora('enquete') || {}; return q.ativa ? q.fim ? seg(q.fim) : 'No ar' : enqueteParada(q, meus()) && 'Tirar da tela'; },
        parada: () => enqueteParada(D.agora('enquete'), meus()) && 'enquete_tirar', lista: () => D.ler('enquetes').map(q => [q.pergunta, faz('enquete', { id: q.id }, 'enquete', 'A enquete')]), vazio: 'Crie uma enquete primeiro.', extra: () => D.agora('enquete')?.ativa && [op('Encerrar e tirar da tela', faz('enquete_tirar'))], get fim() { return D.agora('enquete')?.ativa ? ['Encerrar a enquete', 'enquete_fim'] : ['Tirar a enquete da tela', 'enquete_tirar']; } },
      batalha: { nome: 'Batalha', icone: 'batalha', no: () => { const b = D.agora('batalha') || {}; return b.ativa && (b.pausada ? 'Pausada' : b.sem_tempo ? 'Sem tempo' : seg(b.fim)); }, lista: () => [['Começar', faz('batalha', undefined, 'batalha', 'A batalha')]], fim: ['Encerrar a batalha', 'batalha_fim'] },
      leilao: { nome: 'Leilão', icone: 'estrela', no: () => { const l = D.agora('leilao') || {}; return l.ativo && seg(l.fim); }, sub: () => D.ler('leilao').item, lista: () => [['Abrir', faz('leilao', undefined, 'leilao', 'O leilão')]], fim: ['Bater o martelo', 'leilao_fim'] },
      jogo: { nome: 'Jogo', icone: 'jogos', no: () => { const j = D.agora('jogo') || {}; return ['entrada', 'vale'].includes(j.fase) && JOGOS[j.qual]?.[0]; }, lista: () => Object.entries(JOGOS).map(([id, [n]]) => [n, faz('jogo_abrir', { qual: id }, id, n)]), extra: () => D.agora('jogo')?.fase === 'entrada' && [op('Dar a largada', faz('jogo_comecar'))], fim: ['Parar o jogo', 'jogo_parar'] },
      maratona: { nome: 'Maratona', icone: 'relogio', no: () => { const m = D.agora('maratona') || {}; return m.rodando && seg(m.fim); }, sub: () => { const m = D.agora('maratona') || {}; return m.fora ? 'Fora da tela' : ''; }, fim: ['Finalizar e tirar da tela', 'maratona_finalizar'],
        lista: () => { const comeca = n => [n, faz('maratona_iniciar', undefined, 'maratona', 'A maratona')]; return D.agora('maratona')?.fora ? [D.agora('maratona').restante > 0 && ['Continuar de onde parou', faz('maratona_iniciar', { continua: true }, 'maratona', 'A maratona')], comeca('Começar de novo'), ['Mostrar parado', faz('maratona_mostrar')]].filter(Boolean) : [comeca('Começar o relógio'), tem('maratona') && ['Finalizar e tirar da tela', faz('maratona_finalizar'), true]].filter(Boolean); },
        extra: () => { const dobro = (D.agora('maratona').dobro_ate || 0) > Date.now(); return [op('−5 min', () => D.acao('maratona_somar', { segundos: -300 })), op('+5 min', () => D.acao('maratona_somar', { segundos: 300 })), dobro ? op('Tirar o dobro', faz('maratona_dobro', { segundos: 0 })) : op('Dobro por 5 min', faz('maratona_dobro', { segundos: 300 })), op('Pausar', faz('maratona_pausar'))]; } },
      musica: { nome: 'Música', icone: 'musica', se: () => tem('musica'), sub: () => JEITOS[tela()][1], lista: () => Object.entries(JEITOS).filter(([k]) => k !== tela()).map(([k, [n]]) => [n, faz('musica_tela', { como: k })]) },
    };
    const bts = Object.entries(ITENS).map(([id, x]) => { const s = h('small'), b = h('button', { type: 'button', 'data-i': id, onclick: () => { const no = x.no?.(), tira = x.parada?.(); if (tira) return faz(tira)(); if (no && id === 'chuva') return; if (!no) { if (x.toca) return x.toca(), pinta(); const l = x.lista(); if (!l.length) return avisar(x.vazio); if (l.length === 1) return l[0][1](); } aberto = aberto === id ? '' : id; pinta(); } }, ic(x.icone), h('span', null, h('b', null, x.nome), s)); return { id, x, b, s }; });
    grade.append(...bts.flatMap(y => y.b), escolha);
    const pinta = () => {
      for (const { id, x, b, s } of bts) { if (x.se) b.hidden = !x.se(); const no = x.no?.() || '', t = no || x.sub?.() || ''; if (s.textContent !== t) s.textContent = t; s.hidden = !t; b.classList.toggle('no-ar', !!no); if (x.toca) b.disabled = !!no; else b.setAttribute('aria-expanded', aberto === id); }
      const x = ITENS[aberto], no = !!x?.no?.(), l = x ? no ? null : x.lista() : []; escolha.hidden = !x; if (!x) { escolha._k = ''; return; }
      /* a escolha abre logo abaixo da linha do botão tocado */
      const i = bts.findIndex(y => y.id === aberto), alvo = bts[Math.min(bts.length - 1, i | 1)].b; if (alvo.nextSibling !== escolha) alvo.after(escolha);
      seMudou(escolha, JSON.stringify([aberto, no, no && x.fim?.[1], l?.map(y => y[0]), no && aberto === 'jogo' && D.agora('jogo').fase, no && aberto === 'maratona' && (D.agora('maratona').dobro_ate || 0) > Date.now()]), () => no ? [...(x.extra?.() || []), x.fim && op(x.fim[0], faz(x.fim[1]), true)] : l.map(([n, f, fim]) => op(n, f, fim)));
    };
    return vivo(f => D.escutar(PARTES, f), grade, pinta, 500);
  }

  /* ---------- Overlays: aparece ou some, sem sair daqui ---------- */
  function overlays() {
    const e = h('div.av-over'), por = () => e.replaceChildren(...meus().filter(o => !o.solto).map(o => h('button', { type: 'button', 'aria-pressed': !!o.na_tela, title: o.na_tela ? 'Na tela: toque para esconder' : 'Escondido: toque para mostrar', onclick: () => { o.na_tela = !o.na_tela; trocarMeus(meus()); por(); } }, ic(o.na_tela ? 'olho' : 'semolho'), h('span', null, o.nome)))); por(); return e;
  }

  /* ---------- OBS: só aparece conectado ---------- */
  function obs() {
    const e = h('div.av-obs'), tenta = (d, feito) => async () => { try { await Obs.fazer(d); if (feito) avisar(feito); } catch (x) { avisar(x.message); } };
    const pinta = () => { const o = Obs.agora, on = o.estado === 'ligado', cenas = o.cenas || [], sons = o.sons || []; seMudou(e, JSON.stringify(on && [o.gravando, o.replay, o.cena, cenas.map(c => c.nome), sons]), () => !on ? [] : [
      cenas.length > 1 && h('div.av-cenas', { role: 'group', 'aria-label': 'Cena do OBS' }, cenas.slice(0, 6).map(c => h('button', { type: 'button', 'aria-pressed': c.nome === o.cena, onclick: tenta({ fazer: 'cena', cena: c.nome }) }, c.nome))),
      h('div.av-over', null, sons.slice(0, 4).map(s => h('button', { type: 'button', 'aria-pressed': !s.mudo, title: s.mudo ? 'Sem som: toque para voltar' : 'Com som: toque para calar', onclick: tenta({ fazer: 'mudo', fonte: s.nome }) }, ic(s.mudo ? 'mudo' : 'volume'), h('span', null, s.nome)))),
      h('div.av-dois', null, botao(o.gravando ? 'Parar de gravar' : 'Gravar', o.gravando ? 'parar' : 'aovivo', tenta({ fazer: 'gravar' }), o.gravando ? '.pare' : ''), o.replay && botao('Salvar replay', 'historico', tenta({ fazer: 'replay' }, 'Replay salvo.')))]); const s = e.closest('section'); if (s) s.hidden = !on; };
    return vivo(f => Obs.escutar(f), e, pinta);
  }

  /* ---------- Falar uma frase com a voz da live ---------- */
  function falar() {
    const i = h('input', { type: 'text', maxLength: 300, placeholder: 'Escreva e a voz fala', 'aria-label': 'Frase para a voz falar' });
    return h('form.av-falar', { onsubmit: async e => { e.preventDefault(); const texto = i.value.trim(); if (!texto) return i.focus(); if (Voz.falas.muda) return avisar('A voz está calada. Toque em Voltar a voz.'); try { await Voz.acao('falar', { texto }); i.value = ''; } catch (x) { avisar(x.message); } } }, i, h('button.bt.forte', { type: 'submit', 'aria-label': 'Falar a frase', title: 'Falar a frase' }, ic('tocar')));
  }
  const rodando = () => { const f = D.agora('jogo')?.fase; return [D.agora('maratona')?.rodando, D.agora('batalha')?.ativa, D.agora('enquete')?.ativa, D.agora('leilao')?.ativo, D.agora('chuva')?.ativa, f === 'entrada' || f === 'vale'].filter(Boolean).length; };
  return { soltar, overlays, obs, falar, rodando, escutar: f => D.escutar(['maratona', 'batalha', 'enquete', 'leilao', 'chuva', 'jogo'], f) };
}
