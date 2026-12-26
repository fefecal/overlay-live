/* Ligação do painel com o motor: WebSocket para o estado, HTTP para os comandos.
   O painel edita Motor.config direto e chama Motor.guardar(secao). */
(() => {
  const PROPRIAS = ['usuario', 'cena', 'regras', 'voz', 'meta', 'roleta', 'batalha', 'maratona', 'pontos', 'teclas', 'local'];
  const config = {}, partes = {}, ouvintes = new Set(), sujas = new Map(), emitir = m => ouvintes.forEach(f => f(m));
  let historico = [], ws, pronto = false, chegouConfig = () => {};

  async function pedir(caminho, dados, metodo = 'POST') {
    let r; try { r = await fetch('/api/' + caminho, { method: metodo, ...(dados !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) }) }); } catch { return emitir({ t: 'erro', v: 'O app não respondeu.' }), null; }
    const v = await r.json().catch(() => null); if (!r.ok) { emitir({ t: 'erro', v: v?.erro || 'O app recusou o pedido.' }); return null; }
    return { v };
  }

  // Atualiza por dentro: os campos abertos na tela continuam apontando para os mesmos objetos.
  function fundir(a, b) {
    for (const k of Object.keys(a)) if (!(k in b)) Array.isArray(a) ? 0 : delete a[k];
    if (Array.isArray(a)) a.length = Math.min(a.length, b.length);
    for (const k in b) { const x = a[k], y = b[k]; if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) fundir(x, y); else a[k] = y; }
  }
  function receberConfig(v) {
    const antes = JSON.stringify(config);
    for (const k in v) if (!sujas.has(k)) fundir(config, { ...config, [k]: v[k] }); // o que está sendo editado aqui vale mais
    if (antes !== JSON.stringify(config)) emitir({ t: 'config', v: config });
    chegouConfig();
  }

  /* Uma seção por vez no caminho; edições seguidas viram um pedido só. */
  function guardar(secao) {
    emitir({ t: 'config', v: config });
    const s = sujas.get(secao) || {}; sujas.set(secao, s); clearTimeout(s.espera); s.espera = setTimeout(() => mandar(secao), 200);
  }
  async function mandar(secao) {
    const s = sujas.get(secao); if (!s) return; clearTimeout(s.espera); s.espera = 0;
    if (s.indo) { await s.indo; if (sujas.get(secao) !== s || s.espera) return; }
    s.indo = pedir('config/' + secao, config[secao], 'PUT'); const ok = await s.indo; s.indo = null;
    if (!s.espera) sujas.delete(secao); if (!ok) ws?.close(); // recusado: volta ao que o motor tem
  }
  const descarregar = () => Promise.all([...sujas.keys()].map(mandar));
  async function perfil(acao, dados) {
    await descarregar(); const veio = new Promise(f => { chegouConfig = f; });
    if (await pedir('perfil', { acao, ...dados })) await veio; chegouConfig = () => {};
  }

  function ligar() {
    ws = new WebSocket(`ws://${location.host}/ws?papel=painel`);
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'config') return receberConfig(m.v);
      if (m.t === 'parte') partes[m.n] = m.v;
      if (m.t === 'evento' && !m.v.teste) { const i = historico.findIndex(x => x.id === m.v.id); if (i < 0) historico.push(m.v); else historico[i] = m.v; if (historico.length > 60) historico.shift(); }
      if (m.t === 'historico') { historico = m.v; if (!pronto) { pronto = true; const s = document.createElement('script'); s.src = 'antigo.js'; document.body.append(s); return; } emitir({ t: 'ligado', v: true }); }
      emitir(m);
    };
    ws.onclose = () => { emitir({ t: 'ligado', v: false }); emitir({ t: 'alerta', v: null }); setTimeout(ligar, 1500); };
  }

  let ultimoTeste = 0;
  window.Motor = {
    link: `http://127.0.0.1:${location.port || 80}/overlay`, config, partes, get historico() { return historico; },
    get perfis() { return config.perfis; }, get ativo() { return config.perfil; }, presentes: [],
    ouvir: f => ouvintes.add(f), emitirTudo() { emitir({ t: 'config', v: config }); for (const n in partes) emitir({ t: 'parte', n, v: partes[n] }); emitir({ t: 'historico', v: historico }); },
    guardar(secao) { if (PROPRIAS.includes(secao)) guardar(secao); }, pedir,
    ler: async c => (await pedir(c, undefined, 'GET'))?.v,
    acao: async (acao, dados) => { await descarregar(); return pedir('acao', { ...dados, acao }); },
    teste: async e => { await descarregar(); return pedir('teste', { id: `teste-${Date.now()}-${ultimoTeste++}`, final: true, ...e }); }, // a regra recém-editada já vale no teste
    conectar: usuario => pedir('conectar', { usuario }),
    perfil: { usar: indice => perfil('usar', { indice }), novo: copiar => perfil(copiar ? 'duplicar' : 'novo'), renomear: nome => perfil('renomear', { nome }), apagar: () => perfil('apagar') },
  };
  ligar();
})();
