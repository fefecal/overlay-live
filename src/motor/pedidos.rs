//! Pedidos de música: a fila, a conta do Spotify e o tocador do YouTube.

use std::collections::{HashMap, VecDeque};

use serde_json::{Value, json};

use super::comunidade::{no_endereco, simples};
use super::{Motor, Parte, Saida, mesmo_presente};
use crate::acervo::{Achada, CLIENTE_DO_APP, Encomenda, Entrada, Servico, Volta, video};
use crate::config::AbreMusica;
use crate::evento::Evento;
use crate::musica;

/// Erros assim param o tocador só naquele vídeo.
const SEM_LICENCA: [u64; 2] = [101, 150];
/// Até quantas músicas dá para voltar no tocador do YouTube.
const MAX_PASSADAS: usize = 20;

/// Até onde o pedido já foi.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Passo {
    /// Sem conta para procurar: fica só o texto.
    #[default]
    Solto,
    Procurando,
    Achada,
    /// Indo para a fila do Spotify.
    Mandando,
    NaFila,
    NaoAchei,
    Erro,
}

impl Passo {
    fn nome(self) -> &'static str {
        match self {
            Passo::Solto => "",
            Passo::Procurando | Passo::Mandando => "procurando",
            Passo::Achada => "achada",
            Passo::NaFila => "na_fila",
            Passo::NaoAchei => "nao_achei",
            Passo::Erro => "erro",
        }
    }
}

#[derive(Default)]
struct PedidoDeMusica {
    id: String,
    texto: String,
    usuario: String,
    nome: String,
    foto: Option<String>,
    hora: u64,
    aprovado: bool,
    passo: Passo,
    achada: Option<Achada>,
    motivo: String,
}

/// O vídeo que o tocador mostra.
struct NoTubo {
    vez: u64,
    achada: Achada,
    usuario: String,
    nome: String,
    foto: Option<String>,
    tocando: bool,
    duracao: u32,
    /// Em segundos, na hora `lida`.
    posicao: u32,
    lida: u64,
}

impl NoTubo {
    fn posicao_em(&self, agora: u64) -> u32 {
        let andou = if self.tocando {
            agora.saturating_sub(self.lida) / 1_000
        } else {
            0
        };
        let posicao = u64::from(self.posicao) + andou;
        u32::try_from(posicao).unwrap_or(u32::MAX)
    }

    fn mudar(&mut self, tocando: bool, agora: u64) {
        self.posicao = self.posicao_em(agora);
        self.lida = agora;
        self.tocando = tocando;
    }
}

#[derive(Default)]
pub(super) struct Toca {
    pedidos: VecDeque<PedidoDeMusica>,
    /// Pedidos que cada um ainda pode fazer, quando custam um presente.
    creditos: HashMap<String, u32>,
    tocando: Option<musica::Situacao>,
    /// Quem pediu a que está tocando: nome, foto e usuário.
    pediu: Option<(String, Option<String>, String)>,
    contador: u64,
    tubo: Option<NoTubo>,
    /// As que já tocaram no tocador do YouTube, a mais nova por último, e as que
    /// ficaram na frente quando a pessoa voltou.
    passadas: Vec<NoTubo>,
    adiante: Vec<NoTubo>,
    /// Há um tocador do YouTube aberto.
    aberto: bool,
    entrada: Option<Entrada>,
    /// Por que a conta do Spotify não vale mais.
    caiu: String,
}

/// Quanto do pedido aparece no nome da música, de 0 a 1.
fn parecido(pedido: &str, musica: &str) -> f64 {
    let palavras = |t: &str| -> Vec<String> {
        let t = simples(t);
        let t = t.split(|c: char| !c.is_alphanumeric());
        t.filter(|p| p.chars().count() > 1)
            .map(Into::into)
            .collect()
    };
    let (pedido, musica) = (palavras(pedido), palavras(musica));
    let achadas = pedido.iter().filter(|p| musica.contains(p)).count();
    achadas as f64 / pedido.len().max(1) as f64
}

/// Onde a pessoa toca a música pedida. Um link do chat só abre se for de um
/// site de música; o resto vira busca.
fn endereco(texto: &str, abre: AbreMusica) -> String {
    const SITES: [&str; 6] = [
        "https://open.spotify.com/",
        "https://www.youtube.com/",
        "https://youtube.com/",
        "https://m.youtube.com/",
        "https://music.youtube.com/",
        "https://youtu.be/",
    ];
    let limpo = |c: char| c.is_ascii_alphanumeric() || "-._~:/?=&%".contains(c);
    if SITES.iter().any(|s| texto.starts_with(s)) && texto.chars().all(limpo) {
        return texto.to_owned();
    }
    let busca = no_endereco(texto);
    match abre {
        AbreMusica::Spotify => format!("spotify:search:{busca}"),
        AbreMusica::Youtube => format!("https://www.youtube.com/results?search_query={busca}"),
        AbreMusica::Apple => format!("https://music.apple.com/br/search?term={busca}"),
        AbreMusica::Amazon => format!("https://music.amazon.com.br/search/{busca}"),
    }
}

impl Motor {
    pub(super) fn acao_de_musica(
        &mut self,
        nome: &str,
        dados: &Value,
        agora: u64,
    ) -> Result<Option<()>, String> {
        let texto = |campo: &str| dados[campo].as_str().unwrap_or_default().trim();
        let id = texto("id");
        match nome {
            "musica_pedir" => {
                let e = Evento {
                    nome: texto("quem").into(),
                    ..Default::default()
                };
                self.guardar_pedido(&e, texto("texto"), true, agora)?;
            }
            "musica_abrir" => {
                let abre = self.config.musica.abre;
                let p = self.pedido_da_fila(id)?;
                p.aprovado = true;
                let site = endereco(&p.texto, abre);
                self.saidas.push(Saida::Abrir(site));
            }
            "musica_aprovar" => {
                self.pedido_da_fila(id)?.aprovado = true;
                self.seguir_pedido(id, agora);
            }
            "musica_tentar" => {
                let p = self.pedido_da_fila(id)?;
                match p.passo {
                    // Já se sabe qual é: faltou só entrar na fila.
                    Passo::Erro if p.achada.is_some() => {
                        p.passo = Passo::Achada;
                        self.seguir_pedido(id, agora);
                    }
                    Passo::Erro | Passo::NaoAchei | Passo::Solto => self.procurar(id),
                    _ => {}
                }
            }
            "musica_link" => {
                let link = texto("link");
                if !link.starts_with("https://") {
                    return Err("cole o link inteiro, que começa com https://".into());
                }
                let link: String = link.chars().take(200).collect();
                let p = self.pedido_da_fila(id)?;
                if matches!(p.passo, Passo::NaFila | Passo::Mandando) {
                    return Err("essa já está na fila do Spotify".into());
                }
                (p.texto, p.aprovado, p.achada) = (link, true, None);
                self.procurar(id);
            }
            "musica_tirar" => self.toca().pedidos.retain(|p| p.id != id),
            "musica_limpar" => self.toca().pedidos.clear(),
            "musica_pausar" => self.mandar_na_musica(musica::Pedido::Pausar, agora)?,
            "musica_proxima" => self.mandar_na_musica(musica::Pedido::Proxima, agora)?,
            "musica_anterior" => self.mandar_na_musica(musica::Pedido::Anterior, agora)?,
            "musica_repetir" => self.mandar_na_musica(musica::Pedido::Repetir, agora)?,
            "musica_tela" => {
                self.sessao.musica_na_mao = match texto("como") {
                    "mostrar" => Some(true),
                    "esconder" => Some(false),
                    _ => None,
                };
                self.salvar_sessao = true;
            }
            "musica_volume" => {
                let volume = dados["volume"].as_u64().unwrap_or(70).min(100);
                self.config.musica.volume = volume as u32;
                self.contas_mudaram();
            }
            "tocador_diz" => self.tocador_diz(dados, agora),
            "spotify_conectar" => {
                let guardado = self.config.contas.spotify.cliente.as_str();
                // Quem já conectou uma vez só confirma na página do Spotify.
                let cliente = match texto("cliente") {
                    "" if guardado.is_empty() => CLIENTE_DO_APP,
                    "" => guardado,
                    novo => novo,
                };
                let certo = cliente.len() == 32 && cliente.bytes().all(|b| b.is_ascii_hexdigit());
                if !certo {
                    return Err("o Client ID tem 32 letras e números".into());
                }
                let entrada = Entrada::nova(cliente);
                self.saidas.push(Saida::Abrir(entrada.pagina()));
                self.toca().entrada = Some(entrada);
            }
            "spotify_sair" => {
                self.config.contas.spotify.renova.clear();
                self.toca().entrada = None;
                self.toca().caiu.clear();
                self.saidas.push(Saida::EsquecerSpotify);
                self.contas_mudaram();
                self.procurar_todos();
            }
            "youtube_chave" => {
                let chave = texto("chave");
                if chave.len() > 100 || !chave.bytes().all(|b| b.is_ascii_graphic()) {
                    return Err("essa chave não parece certa".into());
                }
                self.config.contas.youtube.chave = chave.to_owned();
                self.contas_mudaram();
                self.procurar_todos();
            }
            _ => return self.acao_de_jogo(nome, dados, agora),
        }
        self.sujar(Parte::Musica);
        Ok(Some(()))
    }

    pub(super) fn tocando_pedida(&self) -> bool {
        self.comunidade.toca.pediu.is_some()
    }

    /// A que está tocando foi esta pessoa que pediu?
    pub(super) fn tocando_a_de(&self, usuario: &str) -> bool {
        let toca = &self.comunidade.toca;
        let dono = match &toca.tubo {
            Some(t) => Some(&t.usuario),
            None => toca.pediu.as_ref().map(|p| &p.2),
        };
        !usuario.is_empty() && dono.is_some_and(|d| d == usuario)
    }

    fn toca(&mut self) -> &mut Toca {
        &mut self.comunidade.toca
    }

    fn pedido_da_fila(&mut self, id: &str) -> Result<&mut PedidoDeMusica, String> {
        let p = self.toca().pedidos.iter_mut().find(|p| p.id == id);
        p.ok_or_else(|| "esse pedido não está mais na fila".into())
    }

    fn contas_mudaram(&mut self) {
        self.salvar_config = true;
        let config = self.mensagem_config();
        self.saidas.push(Saida::Todos(super::CONFIG, config));
    }

    // ---- quem pede ----

    pub(super) fn pedir_no_chat(
        &mut self,
        palavra: &str,
        e: &Evento,
        texto: &str,
        agora: u64,
    ) -> Result<(), String> {
        if texto.is_empty() {
            return Err(format!("escreva {palavra} e o nome da música"));
        }
        let musica = &self.config.musica;
        if !self.pode(musica.quem, &musica.grupos, e) {
            return Err("os pedidos de música são só para alguns grupos".into());
        }
        // Sem presente escolhido, todo mundo que usa o comando pode pedir.
        let presente = self.config.musica.presente.trim();
        let creditos = self.comunidade.toca.creditos.get(&e.usuario);
        if !presente.is_empty() && !e.teste && creditos.is_none_or(|c| *c == 0) {
            let presente = super::nome_do_presente(presente);
            return Err(format!("para pedir, mande {presente}"));
        }
        let aprovado = !self.config.musica.aprovar;
        self.guardar_pedido(e, texto, aprovado, agora)?;
        if let Some(c) = self.toca().creditos.get_mut(&e.usuario) {
            *c = c.saturating_sub(1);
        }
        Ok(())
    }

    pub(super) fn tirar_o_ultimo_pedido(&mut self, usuario: &str) -> Result<(), String> {
        let pedidos = &mut self.toca().pedidos;
        // Da fila do Spotify ninguém tira.
        let livre = |p: &PedidoDeMusica| !matches!(p.passo, Passo::NaFila | Passo::Mandando);
        let ultimo = pedidos
            .iter()
            .rposition(|p| p.usuario == usuario && livre(p));
        pedidos.remove(ultimo.ok_or("você não tem pedido na fila")?);
        self.sujar(Parte::Musica);
        Ok(())
    }

    pub(super) fn musica_presente(&mut self, e: &Evento) {
        let config = &self.config.musica;
        let presente = config.presente.trim();
        if config.ligado && !presente.is_empty() && !e.teste && mesmo_presente(presente, e) {
            *self.toca().creditos.entry(e.usuario.clone()).or_default() += e.soma;
        }
    }

    pub(super) fn pedidos_de_outra_live(&mut self) {
        self.toca().creditos.clear();
        self.toca().pedidos.clear();
    }

    fn guardar_pedido(
        &mut self,
        e: &Evento,
        texto: &str,
        aprovado: bool,
        agora: u64,
    ) -> Result<(), String> {
        let texto: String = texto.trim().chars().take(200).collect();
        if texto.is_empty() {
            return Err("escreva o nome da música".into());
        }
        let config = &self.config.musica;
        let liberadas = &self.config.voz.bloqueio.liberadas;
        if config.sem_explicita
            && !texto.starts_with("https://")
            && crate::proibidas::achar(&texto, liberadas).is_some()
        {
            return Err("esse pedido tem palavra proibida".into());
        }
        let pedidos = &self.comunidade.toca.pedidos;
        if pedidos.len() >= config.max_fila.clamp(1, 200) as usize {
            return Err("a fila de músicas está cheia".into());
        }
        let dela = pedidos.iter().filter(|p| p.usuario == e.usuario).count();
        let max = config.max_pessoa as usize;
        if max > 0 && !e.usuario.is_empty() && dela >= max {
            return Err(format!("você já tem {dela} na fila"));
        }
        if pedidos.iter().any(|p| simples(&p.texto) == simples(&texto)) {
            return Err("essa já está na fila".into());
        }
        let toca = self.toca();
        toca.contador += 1;
        let id = format!("m{agora}-{}", toca.contador);
        toca.pedidos.push_back(PedidoDeMusica {
            id: id.clone(),
            texto,
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            hora: agora,
            aprovado,
            ..Default::default()
        });
        self.procurar(&id);
        self.sujar(Parte::Musica);
        Ok(())
    }

    // ---- procurar e pôr na fila ----

    /// A conta com que dá para procurar este texto.
    fn servico(&self, texto: &str) -> Option<Servico> {
        let contas = &self.config.contas;
        match self.config.musica.abre {
            // Nenhum dos dois deixa um app de fora pôr música na fila.
            AbreMusica::Apple | AbreMusica::Amazon => None,
            AbreMusica::Spotify if contas.spotify.renova.is_empty() => None,
            AbreMusica::Spotify => Some(Servico::Spotify {
                cliente: contas.spotify.cliente.clone(),
                renova: contas.spotify.renova.clone(),
            }),
            AbreMusica::Youtube if contas.youtube.chave.is_empty() && video(texto).is_none() => {
                None
            }
            AbreMusica::Youtube => Some(Servico::Youtube {
                chave: contas.youtube.chave.clone(),
            }),
        }
    }

    fn procurar(&mut self, id: &str) {
        let Ok(texto) = self.pedido_da_fila(id).map(|p| p.texto.clone()) else {
            return;
        };
        let servico = self.servico(&texto);
        let Ok(p) = self.pedido_da_fila(id) else {
            return;
        };
        p.motivo.clear();
        p.achada = None;
        p.passo = match servico {
            Some(_) => Passo::Procurando,
            None => Passo::Solto,
        };
        if let Some(servico) = servico {
            let id = id.to_owned();
            let encomenda = Encomenda::Procurar { id, texto };
            self.saidas.push(Saida::Encomenda(encomenda, servico));
        }
    }

    /// Mudou a conta ou o lugar onde toca: o que já foi achado não serve mais.
    pub(super) fn procurar_todos(&mut self) {
        // O que já entrou na fila do Spotify fica lá: procurar de novo repetiria.
        let livre = |p: &&PedidoDeMusica| !matches!(p.passo, Passo::NaFila | Passo::Mandando);
        let pedidos = self.toca().pedidos.iter().filter(livre);
        let ids: Vec<String> = pedidos.map(|p| p.id.clone()).collect();
        for id in ids {
            self.procurar(&id);
        }
        self.sujar(Parte::Musica);
    }

    /// Só procura de novo se a pessoa trocou o programa.
    pub(super) fn musica_trocou_de_lugar(&mut self, antes: AbreMusica) {
        if antes != self.config.musica.abre {
            self.toca().tubo = None;
            self.procurar_todos();
        }
    }

    /// Um pedido achado e aprovado vai para a fila do Spotify ou para o tocador.
    fn seguir_pedido(&mut self, id: &str, agora: u64) {
        if self.config.musica.abre == AbreMusica::Youtube {
            return self.andar_o_tubo(agora);
        }
        let Some(servico) = self.servico("") else {
            return;
        };
        let Ok(p) = self.pedido_da_fila(id) else {
            return;
        };
        if p.aprovado
            && p.passo == Passo::Achada
            && let Some(achada) = &p.achada
        {
            let encomenda = Encomenda::PorNaFila {
                id: p.id.clone(),
                endereco: achada.endereco.clone(),
            };
            p.passo = Passo::Mandando;
            self.saidas.push(Saida::Encomenda(encomenda, servico));
        }
    }

    pub fn encomenda_voltou(&mut self, volta: Volta, agora: u64) {
        match volta {
            Volta::Achou(id, achado) => {
                let max = self.config.musica.max_minutos;
                let limpa = self.config.musica.sem_explicita;
                let liberadas = self.config.voz.bloqueio.liberadas.clone();
                let impropria = |a: &Achada| {
                    let nome = format!("{} {}", a.titulo, a.artista);
                    limpa && (a.explicita || crate::proibidas::achar(&nome, &liberadas).is_some())
                };
                let Ok(p) = self.pedido_da_fila(&id) else {
                    return;
                };
                if p.passo != Passo::Procurando {
                    return;
                }
                (p.passo, p.motivo) = match achado {
                    Ok(Some(a)) if max > 0 && a.duracao > max * 60 => {
                        p.achada = Some(a);
                        (Passo::NaoAchei, format!("passa de {max} minutos"))
                    }
                    // Sem guardar o que achou: o nome não pode ir parar na tela.
                    Ok(Some(a)) if impropria(&a) => {
                        (Passo::NaoAchei, "música explícita: não entrou".into())
                    }
                    Ok(Some(a)) => {
                        p.achada = Some(a);
                        (Passo::Achada, String::new())
                    }
                    Ok(None) => (Passo::NaoAchei, "não achei essa música".into()),
                    Err(motivo) => (Passo::Erro, motivo),
                };
                self.seguir_pedido(&id, agora);
            }
            Volta::NaFila(id, feito) => {
                if let Ok(p) = self.pedido_da_fila(&id) {
                    (p.passo, p.motivo) = match feito {
                        Ok(()) => (Passo::NaFila, String::new()),
                        Err(motivo) => (Passo::Erro, motivo),
                    };
                }
            }
            Volta::Renovou(renova) => {
                if !self.config.contas.spotify.renova.is_empty() {
                    self.config.contas.spotify.renova = renova;
                    self.salvar_config = true;
                }
                return;
            }
            Volta::Caiu(motivo) => {
                self.config.contas.spotify.renova.clear();
                self.toca().caiu = motivo;
                self.saidas.push(Saida::EsquecerSpotify);
                self.contas_mudaram();
            }
        }
        self.sujar(Parte::Musica);
    }

    /// O navegador voltou do Spotify. Só vale para a entrada que este app abriu.
    pub fn entrada_do_spotify(&mut self, estado: &str) -> Option<Entrada> {
        let entrada = self.toca().entrada.take_if(|e| e.estado == estado);
        self.sujar(Parte::Musica);
        entrada
    }

    pub fn entrou_no_spotify(&mut self, cliente: String, feito: Result<String, String>) {
        match feito {
            Ok(renova) => {
                self.config.contas.spotify.cliente = cliente;
                self.config.contas.spotify.renova = renova;
                self.toca().caiu.clear();
                self.contas_mudaram();
                if self.config.musica.abre == AbreMusica::Spotify {
                    self.procurar_todos();
                }
            }
            Err(motivo) => self.toca().caiu = motivo,
        }
        self.sujar(Parte::Musica);
    }

    // ---- o que toca ----

    /// Título e artista.
    pub(super) fn tocando(&self) -> Option<(&str, &str)> {
        let toca = &self.comunidade.toca;
        let tubo = toca.tubo.as_ref().map(|t| &t.achada);
        tubo.map(|a| (a.titulo.as_str(), a.artista.as_str()))
            .or_else(|| {
                let t = toca.tocando.as_ref()?;
                Some((t.titulo.as_str(), t.artista.as_str()))
            })
    }

    pub(super) fn mandar_na_musica(
        &mut self,
        pedido: musica::Pedido,
        agora: u64,
    ) -> Result<(), String> {
        if !self.config.musica.ligado {
            return Err("ligue os pedidos de música primeiro".into());
        }
        if let Some(tubo) = &mut self.toca().tubo {
            match pedido {
                musica::Pedido::Pausar => tubo.mudar(!tubo.tocando, agora),
                musica::Pedido::Proxima => {
                    self.sair_do_tubo();
                    self.andar_o_tubo(agora);
                }
                musica::Pedido::Repetir => self.repor_no_tubo(None, agora),
                musica::Pedido::Anterior => {
                    let toca = self.toca();
                    let Some(antes) = toca.passadas.pop() else {
                        return Err("não tem música antes desta".into());
                    };
                    toca.adiante.extend(toca.tubo.take());
                    self.repor_no_tubo(Some(antes), agora);
                }
            }
            self.sujar(Parte::Musica);
            return Ok(());
        }
        // Parado depois da última, o tocador ainda volta para ela.
        let toca = self.toca();
        if pedido == musica::Pedido::Anterior && toca.aberto && toca.tocando.is_none() {
            if let Some(antes) = toca.passadas.pop() {
                self.repor_no_tubo(Some(antes), agora);
                return Ok(());
            }
        }
        if self.toca().tocando.is_none() {
            return Err("não achei nenhum programa tocando música".into());
        }
        self.saidas.push(Saida::Musica(pedido));
        Ok(())
    }

    /// O que o Windows diz que está tocando. Vídeo de navegador só conta se for uma
    /// música que alguém pediu.
    pub fn musica_mudou(&mut self, nova: Option<musica::Situacao>) {
        let toca = self.toca();
        let nome = |s: &musica::Situacao| format!("{} {}", s.titulo, s.artista);
        let combina = |p: &PedidoDeMusica, musica: &str| match &p.achada {
            Some(a) => parecido(&format!("{} {}", a.titulo, a.artista), musica) >= 0.6,
            None => parecido(&p.texto, musica) >= 0.6,
        };
        let nova = nova.filter(|n| {
            let musica = nome(n);
            let pedida = || toca.pedidos.iter().any(|p| p.aprovado && combina(p, &musica));
            let ja_era = || toca.tocando.as_ref().is_some_and(|t| nome(t) == musica);
            !n.video || ja_era() || pedida()
        });
        if toca.tocando == nova {
            return;
        }
        let antes = toca.tocando.as_ref().map(nome);
        let agora = nova.as_ref().map(nome);
        if antes != agora {
            toca.pediu = None;
            let pedidos = &mut toca.pedidos;
            let pedida = agora.and_then(|musica| {
                pedidos
                    .iter()
                    .position(|p| p.aprovado && combina(p, &musica))
            });
            if let Some(p) = pedida.and_then(|i| pedidos.remove(i)) {
                toca.pediu = Some((p.nome, p.foto, p.usuario));
            }
        }
        toca.tocando = nova;
        self.sujar(Parte::Musica);
    }

    // ---- tocador do YouTube ----

    pub fn tocador_aberto(&mut self, aberto: bool, agora: u64) {
        let toca = self.toca();
        if toca.aberto == aberto {
            return;
        }
        toca.aberto = aberto;
        // Fechado, o vídeo espera no ponto em que estava e volta dali.
        if let Some(tubo) = &mut toca.tubo {
            if !aberto {
                tubo.posicao = tubo.posicao_em(agora);
            }
            tubo.lida = agora;
        }
        self.andar_o_tubo(agora);
        self.sujar(Parte::Musica);
    }

    /// Livre, o tocador pega o primeiro da fila que dá para tocar.
    fn andar_o_tubo(&mut self, agora: u64) {
        let do_youtube = self.config.musica.abre == AbreMusica::Youtube;
        let toca = self.toca();
        if !do_youtube || !toca.aberto || toca.tubo.is_some() {
            return;
        }
        // Quem voltou uma segue dali, antes de pegar o próximo pedido.
        if let Some(seguinte) = toca.adiante.pop() {
            return self.repor_no_tubo(Some(seguinte), agora);
        }
        let pronto = |p: &PedidoDeMusica| p.aprovado && p.passo == Passo::Achada;
        let Some(p) = toca
            .pedidos
            .iter()
            .position(pronto)
            .and_then(|i| toca.pedidos.remove(i))
        else {
            return;
        };
        let Some(achada) = p.achada else { return };
        toca.contador += 1;
        toca.tubo = Some(NoTubo {
            vez: toca.contador,
            duracao: achada.duracao,
            achada,
            usuario: p.usuario,
            nome: p.nome,
            foto: p.foto,
            tocando: true,
            posicao: 0,
            lida: agora,
        });
        self.sujar(Parte::Musica);
    }

    /// Põe uma música no tocador do começo. `None` repete a que já está.
    fn repor_no_tubo(&mut self, qual: Option<NoTubo>, agora: u64) {
        let toca = self.toca();
        if qual.is_some() {
            toca.tubo = qual;
        }
        toca.contador += 1;
        let vez = toca.contador;
        if let Some(tubo) = &mut toca.tubo {
            // A vez nova faz a página carregar o vídeo de novo.
            (tubo.vez, tubo.tocando) = (vez, true);
            (tubo.posicao, tubo.lida) = (0, agora);
        }
        self.sujar(Parte::Musica);
    }

    /// Tira a música do tocador e a guarda, para dar para voltar.
    fn sair_do_tubo(&mut self) {
        let toca = self.toca();
        toca.passadas.extend(toca.tubo.take());
        if toca.passadas.len() > MAX_PASSADAS {
            toca.passadas.remove(0);
        }
    }

    /// O que a página do tocador conta. O de um vídeo que já passou não vale.
    fn tocador_diz(&mut self, dados: &Value, agora: u64) {
        let numero = |campo: &str| dados[campo].as_f64().unwrap_or(0.0).max(0.0) as u32;
        let max = self.config.musica.max_minutos;
        let Some(tubo) = &mut self.toca().tubo else {
            return;
        };
        if dados["vez"].as_u64() != Some(tubo.vez) {
            return;
        }
        let nome = tubo.achada.titulo.clone();
        let motivo = match dados["estado"].as_str().unwrap_or_default() {
            estado @ ("tocando" | "pausada") => {
                tubo.tocando = estado == "tocando";
                tubo.duracao = numero("duracao");
                (tubo.posicao, tubo.lida) = (numero("posicao"), agora);
                if max == 0 || tubo.duracao <= max * 60 {
                    return;
                }
                format!("Pulei \"{nome}\": passa de {max} minutos.")
            }
            "acabou" => String::new(),
            "erro" if SEM_LICENCA.contains(&dados["codigo"].as_u64().unwrap_or(0)) => {
                format!("Pulei \"{nome}\": o dono do vídeo não deixa tocar fora do YouTube.")
            }
            "erro" => format!("Pulei \"{nome}\": o YouTube não conseguiu tocar."),
            _ => return,
        };
        if motivo.is_empty() {
            self.sair_do_tubo();
        } else {
            let aviso = json!({"t": "aviso", "v": motivo}).to_string();
            self.saidas.push(Saida::Painel(aviso));
            // A que não pôde tocar não volta.
            self.toca().tubo = None;
        }
        self.andar_o_tubo(agora);
    }

    pub(super) fn parte_musica(&self) -> Value {
        let c = &self.comunidade.toca;
        let spotify = &self.config.contas.spotify;
        let do_windows = || {
            let t = c.tocando.as_ref()?;
            let pediu = c.pediu.as_ref();
            Some(json!({
                "titulo": t.titulo, "artista": t.artista, "programa": t.programa,
                "tocando": t.tocando, "duracao": t.duracao, "posicao": t.posicao, "lida": t.lida,
                "quem": pediu.map(|p| &p.0),
                "foto": pediu.and_then(|p| p.1.as_ref()),
                "capa": (t.capa > 0).then(|| format!("/api/capa/{}", t.capa)),
            }))
        };
        let do_tubo = c.tubo.as_ref().map(|t| {
            json!({
                "titulo": t.achada.titulo, "artista": t.achada.artista, "programa": "YouTube",
                "tocando": t.tocando && c.aberto, "duracao": t.duracao,
                "posicao": t.posicao, "lida": t.lida,
                "quem": t.nome, "foto": t.foto, "capa": t.achada.capa,
            })
        });
        let fila = c.pedidos.iter().map(|p| {
            let achada = p.achada.as_ref().map(|a| {
                json!({
                    "titulo": a.titulo, "artista": a.artista,
                    "capa": a.capa, "duracao": a.duracao,
                })
            });
            json!({
                "id": p.id, "texto": p.texto, "nome": p.nome, "foto": p.foto,
                "hora": p.hora, "aprovado": p.aprovado,
                "estado": p.passo.nome(), "achada": achada, "motivo": p.motivo,
            })
        });
        let estado = if c.entrada.is_some() {
            "conectando"
        } else if !c.caiu.is_empty() {
            "erro"
        } else if spotify.renova.is_empty() {
            "desligado"
        } else {
            "ligado"
        };
        let pode = |sim: fn(&musica::Situacao) -> bool| {
            c.tubo.is_some() || c.tocando.as_ref().is_some_and(sim)
        };
        json!({
            "ligado": self.config.musica.ligado,
            "tela": match self.sessao.musica_na_mao {
                Some(true) => "mostrar",
                Some(false) => "esconder",
                None => "sozinha",
            },
            "agora": do_tubo.or_else(do_windows),
            "fila": fila.collect::<Vec<_>>(),
            "pode": {
                "pausar": pode(|t| t.pausa), "proxima": pode(|t| t.proxima),
                "anterior": match &c.tubo {
                    Some(_) => !c.passadas.is_empty(),
                    None => match &c.tocando {
                        Some(t) => t.anterior,
                        None => c.aberto && !c.passadas.is_empty(),
                    },
                },
                "repetir": pode(|t| t.repete),
            },
            "spotify": {"estado": estado, "mensagem": c.caiu},
            "youtube": {
                "aberto": c.aberto, "volume": self.config.musica.volume,
                "video": c.tubo.as_ref().map(|t| &t.achada.endereco),
                "vez": c.tubo.as_ref().map(|t| t.vez),
                "tocando": c.tubo.as_ref().is_some_and(|t| t.tocando),
            },
        })
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn link_do_chat_so_abre_em_site_de_musica() {
        let e = |t| endereco(t, AbreMusica::Spotify);
        assert_eq!(e("https://youtu.be/abc?t=1"), "https://youtu.be/abc?t=1");
        assert_eq!(
            e("https://mau.site/x"),
            "spotify:search:https%3A%2F%2Fmau%2Esite%2Fx"
        );
        assert_eq!(e("é ela"), "spotify:search:%C3%A9%20ela");
        assert!(e("https://youtu.be/a\" & calc").starts_with("spotify:"));
    }

    #[test]
    fn pedido_parecido_com_a_musica() {
        assert!(parecido("evidencias chitaozinho", "Evidências Chitãozinho & Xororó") > 0.9);
        assert!(parecido("outra coisa boa", "Evidências Chitãozinho") < 0.1);
        assert!(parecido("🎵", "Evidências") < 0.1);
    }
}
