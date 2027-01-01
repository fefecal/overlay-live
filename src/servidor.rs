//! Servidor local: páginas, WebSocket e comandos do painel. Só este
//! computador alcança, e só as nossas páginas podem usar.

use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use axum::body::{Body, Bytes};
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{DefaultBodyLimit, Path, Query, Request, State};
use axum::http::{HeaderMap, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use include_dir::{Dir, include_dir};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::fs::File;
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot};

use crate::disco;
use crate::evento::{Evento, Tipo};
use crate::falas::Jeito;
use crate::motor::assuntos;
use crate::nucleo::{Comando, Interesse, Ouvida, Papel, Pedido, agora};
use crate::voz::{self, Voz};

/// A porta é fixa para o link salvo no OBS nunca mudar.
pub const PORTA: u16 = 7788;
/// Maior som ou imagem que a pessoa pode enviar.
const MAX_ARQUIVO: usize = 25 * 1024 * 1024;
const MAX_VIDEO: usize = 100 * 1024 * 1024;
const PEDACO: u64 = 256 * 1024;
const FILA_DA_PAGINA: usize = 256;
const POLITICA: &str = "default-src 'self'; img-src 'self' https: data: blob:; \
     media-src 'self' https: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'";

/// Só a página do tocador fala com o YouTube, que exige saber de onde vem o pedido.
const POLITICA_DO_TOCADOR: &str = "default-src 'self'; style-src 'self' 'unsafe-inline'; \
     script-src 'self' https://www.youtube.com https://s.ytimg.com; \
     frame-src https://www.youtube.com https://www.youtube-nocookie.com";

/// Esta compilação do app.
const ESTA: &str = concat!(env!("CARGO_PKG_VERSION"), "-", env!("COMPILACAO"));

/// Pede um overlay que não existe: o módulo dele só recarrega a página. As
/// páginas de versões antigas, ainda abertas no OBS, também sabem fazer isso.
const RECARREGUE: &str = r#"{"t":"overlays","v":[{"id":"-","tipo":"recarregar"}]}"#;

static PAGINAS: Dir = include_dir!("$CARGO_MANIFEST_DIR/paginas");

#[derive(Clone)]
pub struct Contexto {
    pub comandos: mpsc::Sender<Comando>,
    pub voz: Arc<Voz>,
    pub pasta: PathBuf,
    pub proxima: Arc<AtomicU64>,
}

pub async fn servir(ouvinte: TcpListener, contexto: Contexto) -> std::io::Result<()> {
    let rotas = Router::new()
        .route("/ws", get(abrir_ws))
        .route("/voz/{arquivo}", get(fala))
        .route("/sons/{arquivo}", get(som))
        .route("/imagens/{arquivo}", get(imagem))
        .route("/videos/{arquivo}", get(video))
        .route("/spotify/volta", get(spotify))
        .route("/api/config/{secao}", put(config))
        .route("/api/acao", post(acao))
        .route("/api/perfil", post(perfil))
        .route("/api/teste", post(teste))
        .route("/api/conectar", post(conectar))
        .route("/api/desconectar", post(desconectar))
        .route("/api/painel", post(painel))
        .route("/api/leve", post(leve))
        .route("/api/leve/economico", post(economico))
        .route("/api/versao", get(versao))
        .route("/api/lives", get(lives))
        .route("/api/lives/planilha", get(planilha).post(salvar_planilha))
        .route("/api/voicemod/icone/{tipo}", get(icone_do_voicemod))
        .route("/api/backup/exportar", post(backup_exportar))
        .route("/api/backup/escolher", post(backup_escolher))
        .route("/api/backup/importar", post(backup_importar))
        .route("/api/backup/novidade", get(backup_novidade))
        .route("/api/disparar/{id}", get(disparar).post(disparar))
        .route("/api/pessoas", get(pessoas))
        .route("/api/pessoas/extrato", get(extrato))
        .route("/api/capa/{numero}", get(capa))
        .route("/api/cartao", post(cartao))
        .route("/api/presentes", get(presentes))
        .route("/api/mods/{porta}", get(mods))
        .route("/api/vozes", get(vozes))
        .route("/api/vozes/detalhes", get(vozes_detalhes))
        .route("/api/ouvir", post(ouvir))
        .route("/api/eleven/minhas", get(eleven_minhas))
        .route("/api/eleven/catalogo", get(eleven_catalogo))
        .route("/api/eleven/usar", post(eleven_usar))
        .route("/api/eleven/clonar", post(eleven_clonar))
        .route("/api/eleven/som", post(eleven_som))
        .route("/api/overlays/{link}", get(overlays))
        .route("/api/modulos", get(modulos))
        .route("/api/sons", get(sons))
        .route("/api/sons/abrir", post(abrir_sons))
        .route("/api/abrir", post(abrir))
        .route("/api/imagens", get(imagens))
        .route("/api/videos", get(videos))
        .route(
            "/api/arquivos/videos/{nome}",
            put(enviar_video).delete(apagar_video),
        )
        .route("/api/arquivos/{pasta}/{nome}", put(enviar).delete(apagar))
        .layer(DefaultBodyLimit::max(MAX_ARQUIVO))
        .fallback(get(pagina))
        .layer(middleware::from_fn(so_daqui))
        .with_state(contexto);
    axum::serve(ouvinte, rotas).await
}

/// Uma fonte do OBS que abre uma página do app.
pub fn link_nosso(endereco: &str) -> bool {
    ["127.0.0.1", "localhost"]
        .iter()
        .any(|host| endereco.starts_with(&format!("http://{host}:{PORTA}/")))
}

/// O link da galeria que um endereço nosso abre: `tela`, `cena/{id}` ou o overlay.
pub fn alvo_do_endereco(endereco: &str) -> Option<String> {
    if !link_nosso(endereco) {
        return None;
    }
    let url = reqwest::Url::parse(endereco).ok()?;
    let caminho = url.path().trim_matches('/');
    let limpo = |t: &str| {
        percent_encoding::percent_decode_str(t)
            .decode_utf8_lossy()
            .into_owned()
    };
    match caminho.split_once('/') {
        None if caminho == "tela" => Some(limpo(caminho)),
        Some(("o", id)) => Some(limpo(id)),
        Some(("cena", _)) => Some(limpo(caminho)),
        _ => None,
    }
}

/// Recusa outros sites: tanto os que apontam um domínio para cá quanto os que
/// tentam abrir o WebSocket ou mandar comandos.
async fn so_daqui(pedido: Request, seguir: Next) -> Response {
    if vem_daqui(&pedido) {
        seguir.run(pedido).await
    } else {
        StatusCode::FORBIDDEN.into_response()
    }
}

fn vem_daqui(pedido: &Request) -> bool {
    let texto = |nome| pedido.headers().get(nome).and_then(|v| v.to_str().ok());
    let nosso =
        |host: &str| host == format!("127.0.0.1:{PORTA}") || host == format!("localhost:{PORTA}");
    let host_certo = texto(header::HOST).is_some_and(nosso);
    let origem_certa = match texto(header::ORIGIN) {
        Some(origem) => origem.strip_prefix("http://").is_some_and(nosso),
        // Navegadores sempre mandam a origem em WebSocket e em comandos.
        None => pedido.method() == Method::GET || pedido.headers().get("sec-fetch-site").is_none(),
    };
    host_certo && origem_certa
}

async fn pagina(pedidos: HeaderMap, uri: axum::http::Uri) -> Response {
    let caminho = match uri.path().trim_start_matches('/') {
        "" => "index.html",
        "overlay" => "overlay.html",
        // Painel 1.0, enquanto as áreas dele não chegam ao novo.
        "antigo" => "antigo.html",
        // Links da galeria: `/tela` junta tudo, `/o/{id}` mostra um e `/cena/{id}`, uma cena.
        "tela" => "galeria.html",
        o if o.starts_with("o/") || o.starts_with("cena/") => "galeria.html",
        outro => outro,
    };
    let Some(arquivo) = PAGINAS.get_file(caminho) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    // Versão nova do app troca a etiqueta e o OBS busca as páginas de novo.
    let etiqueta = concat!(
        "\"",
        env!("CARGO_PKG_VERSION"),
        "-",
        env!("COMPILACAO"),
        "\""
    );
    if pedidos
        .get(header::IF_NONE_MATCH)
        .is_some_and(|v| v == etiqueta)
    {
        return StatusCode::NOT_MODIFIED.into_response();
    }
    let tipo = match caminho.rsplit_once('.').map(|(_, fim)| fim) {
        Some("html") => "text/html; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("js") => "text/javascript; charset=utf-8",
        Some("json") => "application/json",
        Some("ogg") => "audio/ogg",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("woff2") => "font/woff2",
        Some("webp") => "image/webp",
        _ => "application/octet-stream",
    };
    let (politica, de_onde) = match caminho {
        "youtube.html" => (POLITICA_DO_TOCADOR, "strict-origin-when-cross-origin"),
        _ => (POLITICA, "no-referrer"),
    };
    let cabecalhos = [
        (header::CONTENT_TYPE, tipo),
        (header::CACHE_CONTROL, "no-cache"),
        (header::ETAG, etiqueta),
        (header::CONTENT_SECURITY_POLICY, politica),
        (header::REFERRER_POLICY, de_onde),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::X_FRAME_OPTIONS, "SAMEORIGIN"),
    ];
    if caminho == "galeria.html" {
        // A página do OBS diz de qual versão ela é quando se liga ao motor.
        let texto = arquivo.contents_utf8().unwrap_or_default();
        return (cabecalhos, texto.replace("{{versao}}", ESTA)).into_response();
    }
    (cabecalhos, arquivo.contents()).into_response()
}

#[derive(Deserialize)]
struct Quem {
    papel: Option<String>,
    /// Da galeria: o link aberto e os assuntos que os overlays dele usam.
    link: Option<String>,
    #[serde(default)]
    quer: String,
    /// De qual versão do app é a página. As da 4.29 para trás não dizem.
    v: Option<String>,
}

async fn abrir_ws(
    pedido: WebSocketUpgrade,
    Query(quem): Query<Quem>,
    State(contexto): State<Contexto>,
) -> Response {
    let velha = pagina_velha(quem.link.as_deref(), quem.v.as_deref());
    let interesse = Interesse {
        papel: match quem.papel.as_deref() {
            Some("painel") => Papel::Painel,
            _ => Papel::Overlay,
        },
        quer: match quem.link {
            Some(_) => assuntos(&quem.quer),
            None => u64::MAX,
        },
        alvo: quem.link,
    };
    pedido
        .max_message_size(1_024)
        .on_upgrade(move |ws| conversar(ws, interesse, velha, contexto))
}

/// A página do OBS foi aberta por outra versão do app e nunca mais recarregou.
fn pagina_velha(link: Option<&str>, versao: Option<&str>) -> bool {
    link.is_some_and(|l| l != crate::nucleo::TOCADOR) && versao != Some(ESTA)
}

async fn conversar(mut ws: WebSocket, interesse: Interesse, velha: bool, contexto: Contexto) {
    // Antes de qualquer alerta, para nenhum ser cortado no meio.
    if velha && ws.send(Message::Text(RECARREGUE.into())).await.is_err() {
        return;
    }
    let id = contexto.proxima.fetch_add(1, Ordering::Relaxed);
    let (fila, mut chegando) = mpsc::channel(FILA_DA_PAGINA);
    let entrou = Comando::Entrou(id, interesse, fila);
    if contexto.comandos.send(entrou).await.is_err() {
        return;
    }
    let (mut envio, mut leitura) = ws.split();
    loop {
        tokio::select! {
            mensagem = chegando.recv() => {
                let Some(texto) = mensagem else { break };
                if envio.send(Message::Text(texto)).await.is_err() {
                    break;
                }
            }
            // A página só conta se consegue fazer som; ler serve também para
            // saber que ela fechou.
            lido = leitura.next() => match lido {
                Some(Ok(Message::Text(texto))) => {
                    let ouvida = match texto.as_str() {
                        "som:sim" => Ouvida::Sim,
                        "som:fora" => Ouvida::Fora,
                        "som:nao" => Ouvida::Nao,
                        _ => continue,
                    };
                    let _ = contexto.comandos.send(Comando::Ouvida(id, ouvida)).await;
                }
                Some(Ok(_)) => {}
                _ => break,
            },
        }
    }
    let _ = envio.close().await;
    let _ = contexto.comandos.send(Comando::Saiu(id)).await;
}

async fn pedir(contexto: &Contexto, pedido: Pedido) -> Response {
    let (envio, resposta) = oneshot::channel();
    let _ = contexto.comandos.send(Comando::Pedido(pedido, envio)).await;
    match resposta.await {
        Ok(Ok(valor)) => Json(valor).into_response(),
        Ok(Err(erro)) => recusar(&erro),
        Err(_) => StatusCode::SERVICE_UNAVAILABLE.into_response(),
    }
}

async fn config(
    State(c): State<Contexto>,
    Path(secao): Path<String>,
    Json(valor): Json<Value>,
) -> Response {
    pedir(&c, Pedido::Config(secao, valor)).await
}

async fn acao(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    let nome = dados["acao"].as_str().unwrap_or_default().to_owned();
    pedir(&c, Pedido::Acao(nome, dados)).await
}

async fn perfil(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    let texto = |campo: &str| dados[campo].as_str().unwrap_or_default().to_owned();
    let indice = dados["indice"].as_u64().map(|i| i as usize);
    pedir(&c, Pedido::Perfil(texto("acao"), indice, texto("nome"))).await
}

async fn teste(State(c): State<Contexto>, Json(mut e): Json<Evento>) -> Response {
    // Nas provas do código, um evento falso pode passar pelo caminho da live.
    e.teste = !(cfg!(debug_assertions) && std::env::var_os("OVERLAY_LIVE_TESTE_VIVO").is_some());
    e.quantidade = e.quantidade.max(1);
    e.r#final |= e.tipo != Tipo::Presente || e.id.is_empty();
    if e.id.is_empty() {
        e.id = format!("teste-{}-{}", agora(), fastrand::u16(..));
    }
    if e.usuario.is_empty() {
        e.usuario = format!("teste-{}", e.nome);
    }
    pedir(&c, Pedido::Teste(Box::new(e))).await
}

async fn conectar(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    let usuario = dados["usuario"].as_str().unwrap_or_default().to_owned();
    pedir(&c, Pedido::Conectar(usuario)).await
}

async fn desconectar(State(c): State<Contexto>) -> Response {
    pedir(&c, Pedido::Desconectar).await
}

#[derive(Deserialize)]
struct VoltaDoSpotify {
    code: Option<String>,
    #[serde(default)]
    state: String,
}

/// O Spotify manda o navegador para cá depois que a pessoa autoriza.
async fn spotify(State(c): State<Contexto>, Query(volta): Query<VoltaDoSpotify>) -> Response {
    let (envio, resposta) = oneshot::channel();
    let recado = Comando::Spotify(volta.state, volta.code, envio);
    let _ = c.comandos.send(recado).await;
    // Volta para uma página nossa: o código não fica no endereço do navegador.
    let foi = matches!(resposta.await, Ok(Ok(())));
    let destino = if foi {
        "/spotify.html"
    } else {
        "/spotify.html#nao"
    };
    (StatusCode::SEE_OTHER, [(header::LOCATION, destino)]).into_response()
}

/// Usado pela segunda cópia do app, que só quer mostrar o painel desta.
async fn versao() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

async fn painel() -> &'static str {
    #[cfg(windows)]
    crate::janela::avisar(crate::janela::Aviso::AbrirPainel);
    "overlay-live"
}

async fn leve() -> &'static str {
    #[cfg(windows)]
    crate::janela::avisar(crate::janela::Aviso::AbrirLeve);
    "overlay-live"
}

async fn economico() -> &'static str {
    #[cfg(windows)]
    crate::janela::avisar(crate::janela::Aviso::AbrirEconomico);
    "overlay-live"
}

/// Uma linha por live, para abrir no Excel ou no Google Planilhas.
async fn planilha(State(c): State<Contexto>) -> Response {
    let (envio, resposta) = oneshot::channel();
    let _ = c.comandos.send(Comando::Planilha(envio)).await;
    let Ok(texto) = resposta.await else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    let cabecalhos = [
        (header::CONTENT_TYPE, "text/csv; charset=utf-8"),
        (
            header::CONTENT_DISPOSITION,
            "attachment; filename=\"lives.csv\"",
        ),
    ];
    (cabecalhos, texto).into_response()
}

#[derive(Deserialize)]
struct Chave {
    #[serde(default)]
    chave: String,
}

/// A janela do app não mostra downloads: o próprio motor grava o arquivo na
/// pasta de Downloads e diz onde ficou.
async fn salvar_planilha(State(c): State<Contexto>) -> Response {
    let (envio, resposta) = oneshot::channel();
    let _ = c.comandos.send(Comando::Planilha(envio)).await;
    let Ok(texto) = resposta.await else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    // Só o cabeçalho: não há o que salvar.
    if texto.lines().count() < 2 {
        return recusar("ainda não há nenhuma live guardada");
    }
    match gravar_sem_apagar(&baixados(), "lives", "csv", texto.as_bytes()) {
        Ok(caminho) => Json(json!({"caminho": caminho.to_string_lossy()})).into_response(),
        Err(erro) => recusar(&format!("não consegui salvar a planilha: {erro}")),
    }
}

/// Uma janela de arquivo por vez, e o backup que a pessoa escolheu nela. O
/// caminho nunca vem da página.
static ESCOLHIDO: std::sync::Mutex<Option<PathBuf>> = std::sync::Mutex::new(None);

async fn guardar_tudo(c: &Contexto, importando: bool) -> Result<(), String> {
    let (envio, resposta) = oneshot::channel();
    let _ = c.comandos.send(Comando::Guardar(importando, envio)).await;
    resposta.await.unwrap_or_else(|_| Err("o app está fechando".into()))
}

/// Ler e gravar o backup demora, e o motor não pode esperar.
async fn de_lado(faz: impl FnOnce() -> Result<Value, String> + Send + 'static) -> Response {
    match tokio::task::spawn_blocking(faz).await {
        Ok(Ok(valor)) => Json(valor).into_response(),
        Ok(Err(erro)) => recusar(&erro),
        Err(_) => recusar("o backup parou no meio"),
    }
}

async fn backup_exportar(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    if let Err(erro) = guardar_tudo(&c, false).await {
        return recusar(&erro);
    }
    de_lado(move || {
        let Ok(_vez) = ESCOLHIDO.try_lock() else {
            return Err("a janela do backup já está aberta".into());
        };
        let dia = crate::backup::nome_do_dia(dados["dia"].as_str().unwrap_or_default());
        let Some(destino) = crate::backup::perguntar(Some(&format!("Overlay Live {dia}.zip"))) else {
            return Ok(Value::Null);
        };
        crate::backup::exportar(&c.pasta, &destino, dados["painel"].clone())?;
        Ok(json!({"caminho": destino.to_string_lossy()}))
    })
    .await
}

async fn backup_escolher() -> Response {
    de_lado(|| {
        let Ok(mut escolhido) = ESCOLHIDO.try_lock() else {
            return Err("a janela do backup já está aberta".into());
        };
        *escolhido = None;
        let Some(arquivo) = crate::backup::perguntar(None) else {
            return Ok(Value::Null);
        };
        let tem = crate::backup::olhar(&arquivo)?;
        *escolhido = Some(arquivo);
        Ok(tem)
    })
    .await
}

async fn backup_importar(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    if let Err(erro) = guardar_tudo(&c, true).await {
        return recusar(&erro);
    }
    let comandos = c.comandos.clone();
    let resposta = de_lado(move || {
        let arquivo = ESCOLHIDO.try_lock().ok().and_then(|mut e| e.take());
        let arquivo = arquivo.ok_or("escolha o arquivo do backup de novo")?;
        let dia = dados["dia"].as_str().unwrap_or_default();
        crate::backup::preparar(&c.pasta, &arquivo, dados["painel"].clone(), dia)?;
        Ok(json!({"reabre": true}))
    })
    .await;
    if resposta.status().is_success() {
        crate::REABRIR.store(true, Ordering::Relaxed);
        // Depois da resposta, para a página dizer o que está acontecendo.
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(600)).await;
            #[cfg(windows)]
            {
                let _ = comandos;
                crate::janela::avisar(crate::janela::Aviso::Reabrir);
            }
            #[cfg(not(windows))]
            let _ = comandos.send(Comando::Encerrar).await;
        });
    }
    resposta
}

async fn backup_novidade(State(c): State<Contexto>) -> Response {
    Json(crate::backup::novidade(&c.pasta)).into_response()
}

/// Grava com um nome que ainda não existe: `lives.csv`, `lives (2).csv`...
fn gravar_sem_apagar(
    pasta: &std::path::Path,
    nome: &str,
    tipo: &str,
    dados: &[u8],
) -> std::io::Result<PathBuf> {
    use std::io::{ErrorKind, Write};
    std::fs::create_dir_all(pasta)?;
    for numero in 1..1000 {
        let arquivo = match numero {
            1 => format!("{nome}.{tipo}"),
            n => format!("{nome} ({n}).{tipo}"),
        };
        let caminho = pasta.join(arquivo);
        match std::fs::File::create_new(&caminho) {
            Ok(mut novo) => return novo.write_all(dados).map(|()| caminho),
            Err(erro) if erro.kind() == ErrorKind::AlreadyExists => {}
            Err(erro) => return Err(erro),
        }
    }
    Err(std::io::Error::other("há arquivos demais com esse nome"))
}

/// A pasta de Downloads da pessoa, mesmo que ela a tenha mudado de lugar.
#[cfg(windows)]
fn baixados() -> PathBuf {
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{FOLDERID_Downloads, KF_FLAG_DEFAULT, SHGetKnownFolderPath};
    let achada = unsafe {
        SHGetKnownFolderPath(&FOLDERID_Downloads, KF_FLAG_DEFAULT, None)
            .ok()
            .and_then(|texto| {
                let pasta = texto.to_string().ok();
                CoTaskMemFree(Some(texto.0 as *const _));
                pasta
            })
    };
    let perfil = || PathBuf::from(std::env::var_os("USERPROFILE").unwrap_or_default());
    achada.map_or_else(|| perfil().join("Downloads"), PathBuf::from)
}

#[cfg(not(windows))]
fn baixados() -> PathBuf {
    PathBuf::from(std::env::var_os("HOME").unwrap_or_default()).join("Downloads")
}

/// Para Stream Deck e outros programas deste computador.
async fn disparar(
    State(c): State<Contexto>,
    Path(id): Path<String>,
    Query(Chave { chave }): Query<Chave>,
) -> Response {
    let dados = json!({"id": id, "chave": chave});
    pedir(&c, Pedido::Acao("disparar".into(), dados)).await
}

async fn lives(State(c): State<Contexto>) -> Response {
    pedir(&c, Pedido::Lives).await
}

#[derive(Deserialize)]
#[serde(default)]
#[derive(Default)]
struct Busca {
    busca: String,
    ordem: String,
    pagina: usize,
    usuario: String,
}

async fn pessoas(State(c): State<Contexto>, Query(b): Query<Busca>) -> Response {
    pedir(&c, Pedido::Pessoas(b.busca, b.ordem, b.pagina)).await
}

async fn extrato(State(c): State<Contexto>, Query(b): Query<Busca>) -> Response {
    pedir(&c, Pedido::Extrato(b.usuario)).await
}

/// O navegador descobre o tipo da imagem pelo conteúdo.
async fn capa(Path(numero): Path<u64>) -> Response {
    match crate::musica::capa(numero) {
        Some(imagem) => ([(header::CACHE_CONTROL, "max-age=3600")], imagem).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn presentes(State(c): State<Contexto>) -> Response {
    pedir(&c, Pedido::Presentes).await
}

/// As ações que um jogo aberto neste computador oferece.
async fn mods(Path(porta): Path<u16>) -> Response {
    match crate::mods::listar(porta).await {
        Ok(achado) => Json(achado).into_response(),
        Err(erro) => recusar(&erro),
    }
}

/// Só os nomes, para o painel 1.0.
async fn vozes(State(c): State<Contexto>) -> Response {
    let vozes = instaladas(&c).await.unwrap_or_default();
    Json(vozes.into_iter().map(|v| v.nome).collect::<Vec<_>>()).into_response()
}

async fn vozes_detalhes(State(c): State<Contexto>) -> Response {
    match instaladas(&c).await {
        Ok(vozes) => Json(vozes).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn instaladas(c: &Contexto) -> Result<Vec<voz::Instalada>, String> {
    let fora = c.voz.fora.clone();
    let vozes = tokio::task::spawn_blocking(move || voz::listar(&fora)).await;
    vozes.map_err(|e| e.to_string())?
}

#[derive(Deserialize)]
#[serde(default)]
struct Prova {
    texto: String,
    voz: String,
    velocidade: f64,
    tom: f64,
}

impl Default for Prova {
    fn default() -> Self {
        Self {
            texto: String::new(),
            voz: String::new(),
            velocidade: 1.0,
            tom: 1.0,
        }
    }
}

/// O botão Ouvir do painel: o áudio volta na resposta e não entra na fila.
async fn ouvir(State(c): State<Contexto>, Json(prova): Json<Prova>) -> Response {
    let texto: String = prova.texto.chars().take(400).collect();
    let jeito = Jeito {
        voz: prova.voz,
        velocidade: prova.velocidade,
        tom: prova.tom,
        ..Default::default()
    };
    let fora = c.voz.fora.clone();
    let feito = tokio::task::spawn_blocking(move || voz::sintetizar(&fora, &texto, &jeito)).await;
    match feito.map_err(|e| e.to_string()).and_then(|f| f) {
        Ok(audio) => ([(header::CONTENT_TYPE, "audio/wav")], audio).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn eleven_minhas(
    State(c): State<Contexto>,
    Query(filtros): Query<Vec<(String, String)>>,
) -> Response {
    let eleven = &c.voz.fora.eleven;
    eleven.conferir_plano(c.comandos.clone()).await;
    Json(eleven.minhas(&filtros)).into_response()
}

/// Cria um som pela descrição e guarda junto dos sons da pessoa.
async fn eleven_som(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    let texto = dados["texto"].as_str().unwrap_or_default();
    let eleven = c.voz.fora.eleven.clone();
    let som = match eleven.efeito(texto, dados["segundos"].as_f64()).await {
        Ok(som) => som,
        Err(erro) => return recusar(&erro),
    };
    let nome = dados["nome"].as_str().filter(|n| !n.trim().is_empty());
    let nome: String = nome.unwrap_or(texto).trim().chars().take(40).collect();
    match disco::receber(&c.pasta, "sons", &format!("{nome}.mp3"), &som) {
        Ok(arquivo) => Json(json!({ "arquivo": arquivo })).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn eleven_catalogo(
    State(c): State<Contexto>,
    Query(filtros): Query<Vec<(String, String)>>,
) -> Response {
    let eleven = &c.voz.fora.eleven;
    eleven.conferir_plano(c.comandos.clone()).await;
    match eleven.catalogo(&filtros).await {
        Ok(pagina) => Json(pagina).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn eleven_usar(State(c): State<Contexto>, Json(dados): Json<Value>) -> Response {
    let texto = |nome: &str| dados[nome].as_str().unwrap_or_default().to_owned();
    let (dono, id, nome) = (texto("dono"), texto("id"), texto("nome"));
    let eleven = c.voz.fora.eleven.clone();
    match eleven.usar(&dono, &id, &nome, c.comandos.clone()).await {
        Ok(voz) => Json(json!({ "voz": voz })).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn eleven_clonar(State(c): State<Contexto>, cabecalhos: HeaderMap, corpo: Bytes) -> Response {
    let tipo = cabecalhos.get(header::CONTENT_TYPE);
    let tipo = tipo.and_then(|t| t.to_str().ok()).unwrap_or_default();
    let eleven = c.voz.fora.eleven.clone();
    match eleven.clonar(tipo, corpo.into(), c.comandos.clone()).await {
        Ok(feito) => Json(feito).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn sons(State(c): State<Contexto>) -> Response {
    Json(disco::arquivos(&c.pasta, "sons")).into_response()
}

async fn abrir_sons(State(c): State<Contexto>) -> Response {
    abrir_fora(c.pasta.join("sons").as_os_str())
}

/// Abre um site no navegador da pessoa: só os que o painel oferece.
async fn abrir(Json(dados): Json<Value>) -> Response {
    match dados["site"].as_str() {
        Some("baixados") => abrir_fora(baixados().as_os_str()),
        Some("myinstants") => abrir_fora("https://www.myinstants.com/".as_ref()),
        Some("spotify_painel") => abrir_fora("https://developer.spotify.com/dashboard".as_ref()),
        Some("google_api") => abrir_fora(
            "https://console.cloud.google.com/apis/library/youtube.googleapis.com".as_ref(),
        ),
        Some("google_chave") => {
            abrir_fora("https://console.cloud.google.com/apis/credentials".as_ref())
        }
        Some("voicemod_chave") => abrir_fora("https://voicemod.typeform.com/to/Zh5ZHRED".as_ref()),
        Some("eleven_conta") => abrir_fora("https://elevenlabs.io/".as_ref()),
        Some("eleven_precos") => abrir_fora("https://elevenlabs.io/pricing/api".as_ref()),
        Some("eleven_chave") => abrir_fora("https://elevenlabs.io/app/settings/api-keys".as_ref()),
        Some("amazon_conta") => abrir_fora("https://aws.amazon.com/pt/polly/".as_ref()),
        Some("amazon_precos") => abrir_fora("https://aws.amazon.com/pt/polly/pricing/".as_ref()),
        Some("amazon_chave") => {
            abrir_fora("https://console.aws.amazon.com/iam/home#/users/create".as_ref())
        }
        Some("livepix") => abrir_fora("https://dashboard.livepix.gg/".as_ref()),
        Some("google_console") => abrir_fora("https://console.cloud.google.com/".as_ref()),
        _ => recusar("site desconhecido"),
    }
}

/// Guarda a imagem que o painel desenhou e abre a pasta dela.
async fn cartao(imagem: Bytes) -> Response {
    if !imagem.starts_with(b"\x89PNG") {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let pasta = disco::pasta_de_imagens();
    let arquivo = pasta.join(format!("live-{}.png", agora() / 1_000));
    match std::fs::create_dir_all(&pasta).and_then(|()| std::fs::write(arquivo, imagem)) {
        Ok(()) => {
            // Já está salva: não abrir a pasta não é falha.
            let _ = abrir_fora(pasta.as_os_str());
            Json(Value::Null).into_response()
        }
        Err(erro) => recusar(&erro.to_string()),
    }
}

fn recusar(erro: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"erro": erro}))).into_response()
}

fn abrir_fora(alvo: &std::ffi::OsStr) -> Response {
    match abrir_no_computador(alvo) {
        Ok(()) => Json(Value::Null).into_response(),
        Err(erro) => recusar(&erro.to_string()),
    }
}

/// Mostra uma pasta ou um site com o programa padrão do computador.
#[cfg(not(windows))]
pub fn abrir_no_computador(alvo: &std::ffi::OsStr) -> std::io::Result<()> {
    std::process::Command::new("xdg-open").arg(alvo).spawn()?;
    Ok(())
}

/// O `explorer` se perde com endereços compridos, cheios de `&` e `=`.
#[cfg(windows)]
pub fn abrir_no_computador(alvo: &std::ffi::OsStr) -> std::io::Result<()> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    use windows::core::{HSTRING, w};
    let feito = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(alvo),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    // A função devolve um número maior que 32 quando dá certo.
    if feito.0 as usize > 32 {
        Ok(())
    } else {
        Err(std::io::Error::other("o Windows não abriu"))
    }
}

async fn som(State(c): State<Contexto>, Path(nome): Path<String>) -> Response {
    // Os sons do app não têm extensão no nome; os da pessoa sempre têm.
    if let Some(som) = PAGINAS.get_file(format!("sons/{nome}.ogg")) {
        return ([(header::CONTENT_TYPE, "audio/ogg")], som.contents()).into_response();
    }
    arquivo_da_pessoa(c.pasta, "sons", nome).await
}

async fn imagem(State(c): State<Contexto>, Path(nome): Path<String>) -> Response {
    arquivo_da_pessoa(c.pasta, "imagens", nome).await
}

async fn arquivo_da_pessoa(pasta: PathBuf, tipo: &'static str, nome: String) -> Response {
    // Só nomes que estão mesmo na pasta: nada de `..` ou caminho completo.
    if !disco::arquivos(&pasta, tipo).contains(&nome) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let formato = disco::formato(tipo, &nome).unwrap_or("application/octet-stream");
    let cabecalhos = [
        (header::CONTENT_TYPE, formato),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
    ];
    match tokio::fs::read(pasta.join(tipo).join(nome)).await {
        Ok(dados) => (cabecalhos, dados).into_response(),
        Err(_) => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn videos(State(c): State<Contexto>) -> Response {
    Json(disco::arquivos(&c.pasta, "videos")).into_response()
}

/// Um vídeo não passa inteiro pela memória, e o navegador pede os pedaços.
async fn video(
    State(c): State<Contexto>,
    Path(nome): Path<String>,
    pedidos: HeaderMap,
) -> Response {
    if !disco::arquivos(&c.pasta, "videos").contains(&nome) {
        return StatusCode::NOT_FOUND.into_response();
    }
    let tipo = disco::formato("videos", &nome).unwrap_or("application/octet-stream");
    let abrir = async {
        let mut arquivo = File::open(c.pasta.join("videos").join(&nome)).await?;
        let tamanho = arquivo.metadata().await?.len();
        let faixa = pedidos.get(header::RANGE).and_then(|v| v.to_str().ok());
        let (de, ate) = match faixa {
            Some(texto) => pedaco(texto, tamanho).unwrap_or((tamanho, tamanho)),
            None => (0, tamanho),
        };
        arquivo.seek(std::io::SeekFrom::Start(de)).await?;
        std::io::Result::Ok((arquivo, tamanho, faixa.is_some(), de, ate))
    };
    let Ok((arquivo, tamanho, em_partes, de, ate)) = abrir.await else {
        return StatusCode::NOT_FOUND.into_response();
    };
    if em_partes && de >= ate {
        let total = [(header::CONTENT_RANGE, format!("bytes */{tamanho}"))];
        return (StatusCode::RANGE_NOT_SATISFIABLE, total).into_response();
    }
    let ler = |(mut arquivo, falta): (File, u64)| async move {
        if falta == 0 {
            return None;
        }
        let mut dados = vec![0; falta.min(PEDACO) as usize];
        match arquivo.read(&mut dados).await {
            Ok(0) => None,
            Ok(lidos) => {
                dados.truncate(lidos);
                Some((Ok(Bytes::from(dados)), (arquivo, falta - lidos as u64)))
            }
            Err(erro) => Some((Err(erro), (arquivo, 0))),
        }
    };
    let corpo = Body::from_stream(futures_util::stream::unfold((arquivo, ate - de), ler));
    let cabecalhos = [
        (header::CONTENT_TYPE, tipo.to_owned()),
        (header::CONTENT_LENGTH, (ate - de).to_string()),
        (header::ACCEPT_RANGES, "bytes".to_owned()),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_owned()),
    ];
    if !em_partes {
        return (cabecalhos, corpo).into_response();
    }
    let faixa = format!("bytes {de}-{}/{tamanho}", ate - 1);
    let faixa = [(header::CONTENT_RANGE, faixa)];
    (StatusCode::PARTIAL_CONTENT, faixa, cabecalhos, corpo).into_response()
}

/// Começo e fim de `bytes=0-99`, `bytes=100-` ou `bytes=-50`, com o fim fora.
fn pedaco(texto: &str, tamanho: u64) -> Option<(u64, u64)> {
    let (de, ate) = texto.strip_prefix("bytes=")?.split_once('-')?;
    let (de, ate) = match (de.trim(), ate.trim()) {
        ("", fim) => (tamanho.saturating_sub(fim.parse().ok()?), tamanho),
        (de, "") => (de.parse().ok()?, tamanho),
        (de, ate) => (de.parse().ok()?, ate.parse::<u64>().ok()?.saturating_add(1)),
    };
    let ate = ate.min(tamanho);
    (de < ate).then_some((de, ate))
}

async fn enviar_video(
    State(c): State<Contexto>,
    Path(nome): Path<String>,
    dados: Body,
) -> Response {
    let nome = match disco::nome_livre(&c.pasta, "videos", &nome) {
        Ok(nome) => nome,
        Err(erro) => return recusar(&erro),
    };
    let pasta = c.pasta.join("videos");
    // Só ganha o nome de vídeo quando chega inteiro.
    let parcial = pasta.join(format!("{nome}.parcial"));
    let feito = guardar_video(&parcial, dados).await;
    let feito = feito
        .and_then(|()| std::fs::rename(&parcial, pasta.join(&nome)).map_err(|e| e.to_string()));
    match feito {
        Ok(()) => Json(nome).into_response(),
        Err(erro) => {
            let _ = std::fs::remove_file(parcial);
            recusar(&erro)
        }
    }
}

async fn guardar_video(destino: &std::path::Path, dados: Body) -> Result<(), String> {
    let mut arquivo = File::create(destino).await.map_err(|e| e.to_string())?;
    let mut chegando = dados.into_data_stream();
    let mut total = 0;
    while let Some(parte) = chegando.next().await {
        let parte = parte.map_err(|_| "o envio parou no meio")?;
        total += parte.len();
        if total > MAX_VIDEO {
            return Err("o vídeo passa de 100 MB".into());
        }
        arquivo.write_all(&parte).await.map_err(|e| e.to_string())?;
    }
    if total == 0 {
        return Err("o arquivo está vazio".into());
    }
    arquivo.flush().await.map_err(|e| e.to_string())
}

async fn apagar_video(State(c): State<Contexto>, Path(nome): Path<String>) -> Response {
    apagar(State(c), Path(("videos".into(), nome))).await
}

#[derive(Deserialize)]
struct DoVoicemod {
    id: String,
}

/// Da cópia guardada ou do Voicemod, que só responde a um pedido de cada vez.
async fn icone_do_voicemod(
    State(c): State<Contexto>,
    Path(tipo): Path<String>,
    Query(DoVoicemod { id }): Query<DoVoicemod>,
) -> Response {
    static VEZ: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    if id.is_empty() || id.len() > 300 {
        return StatusCode::NOT_FOUND.into_response();
    }
    let de = crate::voicemod::Icone { voz: tipo == "voz", id };
    let onde = disco::icone_do_voicemod(&c.pasta, &de);
    let imagem = match tokio::fs::read(&onde).await {
        Ok(imagem) => imagem,
        Err(_) => {
            let _vez = VEZ.lock().await;
            let (envio, resposta) = oneshot::channel();
            let _ = c.comandos.send(Comando::PedirIcone(de, envio)).await;
            let demora = std::time::Duration::from_secs(2);
            match tokio::time::timeout(demora, resposta).await {
                Ok(Ok(imagem)) if !imagem.is_empty() => {
                    if let Some(pasta) = onde.parent() {
                        let _ = tokio::fs::create_dir_all(pasta).await;
                        let _ = tokio::fs::write(&onde, &imagem).await;
                    }
                    imagem
                }
                // Sem Voicemod, ou sem imagem.
                Ok(_) => return StatusCode::NOT_FOUND.into_response(),
                Err(_) => return StatusCode::GATEWAY_TIMEOUT.into_response(),
            }
        }
    };
    let Some(formato) = crate::voicemod::formato_do_icone(&imagem) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    ([(header::CONTENT_TYPE, formato), (header::CACHE_CONTROL, "no-cache")], imagem).into_response()
}

async fn imagens(State(c): State<Contexto>) -> Response {
    Json(disco::arquivos(&c.pasta, "imagens")).into_response()
}

/// Guarda um som ou imagem e responde com o nome que ficou.
async fn enviar(
    State(c): State<Contexto>,
    Path((pasta, nome)): Path<(String, String)>,
    dados: Bytes,
) -> Response {
    match disco::receber(&c.pasta, &pasta, &nome, &dados) {
        Ok(nome) => Json(nome).into_response(),
        Err(erro) => recusar(&erro),
    }
}

async fn apagar(
    State(c): State<Contexto>,
    Path((pasta, nome)): Path<(String, String)>,
) -> Response {
    if !disco::arquivos(&c.pasta, &pasta).contains(&nome) {
        return StatusCode::NOT_FOUND.into_response();
    }
    match std::fs::remove_file(c.pasta.join(pasta).join(nome)) {
        Ok(()) => Json(Value::Null).into_response(),
        Err(erro) => recusar(&erro.to_string()),
    }
}

async fn overlays(State(c): State<Contexto>, Path(link): Path<String>) -> Response {
    pedir(&c, Pedido::Overlays(link)).await
}

/// Tipos de overlay que vêm no app: um arquivo em `paginas/overlays` para cada.
async fn modulos() -> Response {
    let pasta = PAGINAS.get_dir("overlays");
    let nomes: Vec<_> = pasta
        .into_iter()
        .flat_map(|p| p.files())
        .filter_map(|f| f.path().file_name()?.to_str()?.strip_suffix(".js"))
        // Overlay tem a sua folha de estilo; sem ela é só código que outros usam.
        .filter(|nome| PAGINAS.contains(format!("overlays/{nome}.css")))
        .collect();
    Json(nomes).into_response()
}

async fn fala(State(c): State<Contexto>, Path(arquivo): Path<String>) -> Response {
    let numero = arquivo.strip_suffix(".wav").and_then(|n| n.parse().ok());
    match numero.and_then(|n| c.voz.audio(n)) {
        Some(audio) => ([(header::CONTENT_TYPE, "audio/wav")], audio).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn paginas_velhas_e_links() {
        assert!(!pagina_velha(None, None), "o painel não recarrega");
        assert!(!pagina_velha(Some("tela"), Some(ESTA)));
        assert!(pagina_velha(Some("tela"), None));
        assert!(pagina_velha(Some("abc"), Some("4.30.0-1")));
        let alvo = |fim: &str| alvo_do_endereco(&format!("http://127.0.0.1:{PORTA}/{fim}"));
        assert_eq!(alvo("tela?som=1").as_deref(), Some("tela"));
        assert_eq!(alvo("o/a%20b").as_deref(), Some("a b"));
        assert_eq!(alvo("cena/x1").as_deref(), Some("cena/x1"));
        assert_eq!(alvo("youtube.html"), None);
        assert_eq!(alvo_do_endereco("https://exemplo.com/tela"), None);
    }

    #[test]
    fn pedaco_do_video() {
        assert_eq!(pedaco("bytes=0-99", 1_000), Some((0, 100)));
        assert_eq!(pedaco("bytes=900-", 1_000), Some((900, 1_000)));
        assert_eq!(pedaco("bytes=-50", 1_000), Some((950, 1_000)));
        assert_eq!(pedaco("bytes=10-5000", 1_000), Some((10, 1_000)));
        for ruim in ["bytes=1000-", "bytes=9-3", "0-1", "bytes=a-b"] {
            assert_eq!(pedaco(ruim, 1_000), None, "{ruim}");
        }
    }
}
