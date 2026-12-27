//! Procura a música pedida e a põe na fila do Spotify, pela conta da pessoa.
//! O app não tem chave própria: a pessoa usa a dela, e nada passa por outro servidor.

use std::collections::VecDeque;
use std::sync::{Arc, PoisonError};
use std::time::{Duration, Instant};

use base64::Engine;
use base64::prelude::BASE64_URL_SAFE_NO_PAD;
use reqwest::{Client, RequestBuilder, StatusCode};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tokio::sync::Mutex;

use crate::falas::sem_acento;
use crate::servidor::PORTA;

const DEMORA: Duration = Duration::from_secs(10);
const ESCOPO: &str = "user-modify-playback-state user-read-playback-state";
/// O Client ID do Spotify que vem com o app; não é segredo. Vazio, a pessoa usa
/// o dela.
pub const CLIENTE_DO_APP: &str = "";
const RECONECTE: &str = "o Spotify pediu para conectar a conta de novo";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Achada {
    pub titulo: String,
    pub artista: String,
    pub capa: String,
    /// Em segundos; zero se não dá para saber.
    pub duracao: u32,
    /// `spotify:track:…` ou o número do vídeo.
    pub endereco: String,
    /// O Spotify marca assim; no YouTube, é vídeo só para maiores.
    pub explicita: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Servico {
    Spotify { cliente: String, renova: String },
    Youtube { chave: String },
}

/// O que o motor manda fazer. O texto é do pedido na fila.
#[derive(Clone, Debug, PartialEq)]
pub enum Encomenda {
    Procurar { id: String, texto: String },
    PorNaFila { id: String, endereco: String },
}

pub enum Volta {
    Achou(String, Result<Option<Achada>, String>),
    NaFila(String, Result<(), String>),
    /// O Spotify troca a senha guardada de tempos em tempos.
    Renovou(String),
    /// A conta não vale mais: só a pessoa resolve.
    Caiu(String),
}

/// A chave de uma hora do Spotify. A trava também põe os pedidos em ordem.
#[derive(Default)]
pub struct Passe {
    token: String,
    vence: Option<Instant>,
    renova: String,
}

pub type Passes = Arc<Mutex<Passe>>;

/// O pedido de autorização que está aberto no navegador.
#[derive(Clone, Debug, PartialEq)]
pub struct Entrada {
    pub cliente: String,
    pub prova: String,
    pub estado: String,
}

impl Entrada {
    pub fn nova(cliente: &str) -> Self {
        Self {
            cliente: cliente.to_owned(),
            prova: sorteado(48),
            estado: sorteado(18),
        }
    }

    /// A página do Spotify em que a pessoa autoriza o app.
    pub fn pagina(&self) -> String {
        let desafio = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(self.prova.as_bytes()));
        let protegido = crate::motor::comunidade::no_endereco;
        format!(
            "https://accounts.spotify.com/authorize?response_type=code&client_id={}&scope={}\
             &redirect_uri={}&state={}&code_challenge_method=S256&code_challenge={desafio}",
            self.cliente,
            protegido(ESCOPO),
            protegido(&volta_do_spotify()),
            self.estado,
        )
    }
}

fn sorteado(bytes: usize) -> String {
    let mut sorte = vec![0; bytes];
    getrandom::fill(&mut sorte).expect("o sistema sorteia números");
    BASE64_URL_SAFE_NO_PAD.encode(sorte)
}

fn volta_do_spotify() -> String {
    format!("http://127.0.0.1:{PORTA}/spotify/volta")
}

/// Fora do Windows os testes trocam os sites por um de mentira.
fn site(verdadeiro: &str) -> String {
    #[cfg(not(windows))]
    if let Ok(falso) = std::env::var("OVERLAY_LIVE_SITES_FALSOS") {
        return falso;
    }
    verdadeiro.to_owned()
}

fn cliente() -> Result<Client, String> {
    let cliente = Client::builder().timeout(DEMORA).build();
    cliente.map_err(|_| "não consegui preparar o pedido".into())
}

/// Nenhum erro repete o endereço, que pode ter a chave.
async fn mandar(pedido: RequestBuilder, quem: &str) -> Result<(StatusCode, Value), String> {
    let resposta = pedido
        .send()
        .await
        .map_err(|_| format!("não consegui falar com o {quem}"))?;
    let status = resposta.status();
    let corpo = resposta.bytes().await.unwrap_or_default();
    Ok((
        status,
        serde_json::from_slice(&corpo).unwrap_or(Value::Null),
    ))
}

// ---- Spotify ----

fn formulario(campos: &[(&str, &str)]) -> String {
    let protegido = crate::motor::comunidade::no_endereco;
    let campos = campos
        .iter()
        .map(|(n, v)| format!("{n}={}", protegido(v)))
        .collect::<Vec<_>>();
    campos.join("&")
}

async fn pedir_passe(campos: &[(&str, &str)]) -> Result<Passe, (bool, String)> {
    let endereco = format!("{}/api/token", site("https://accounts.spotify.com"));
    let pedido = cliente()
        .map_err(|e| (false, e))?
        .post(endereco)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(formulario(campos));
    let (status, v) = mandar(pedido, "Spotify").await.map_err(|e| (false, e))?;
    let token = v["access_token"].as_str().unwrap_or_default();
    if !status.is_success() || token.is_empty() {
        let morreu = status == StatusCode::BAD_REQUEST || status == StatusCode::UNAUTHORIZED;
        let motivo = if morreu {
            RECONECTE.to_owned()
        } else {
            format!("o Spotify respondeu {}", status.as_u16())
        };
        return Err((morreu, motivo));
    }
    let segundos = v["expires_in"].as_u64().unwrap_or(3_600).max(120) - 60;
    Ok(Passe {
        token: token.to_owned(),
        vence: Some(Instant::now() + Duration::from_secs(segundos)),
        renova: v["refresh_token"].as_str().unwrap_or_default().to_owned(),
    })
}

/// Troca o código que o Spotify mandou pelo navegador. Devolve a senha a guardar.
pub async fn entrar(entrada: &Entrada, codigo: &str, passes: &Passes) -> Result<String, String> {
    let mut passe = passes.lock().await;
    let novo = pedir_passe(&[
        ("grant_type", "authorization_code"),
        ("code", codigo),
        ("redirect_uri", &volta_do_spotify()),
        ("client_id", &entrada.cliente),
        ("code_verifier", &entrada.prova),
    ])
    .await
    .map_err(|(_, e)| e)?;
    if novo.renova.is_empty() {
        return Err(RECONECTE.into());
    }
    *passe = novo;
    Ok(passe.renova.clone())
}

struct Conta<'a> {
    passe: &'a mut Passe,
    cliente: &'a str,
    renovada: Option<String>,
    caiu: bool,
}

impl Conta<'_> {
    async fn renovar(&mut self) -> Result<(), String> {
        let antiga = self.passe.renova.clone();
        let mut novo = pedir_passe(&[
            ("grant_type", "refresh_token"),
            ("refresh_token", &antiga),
            ("client_id", self.cliente),
        ])
        .await
        .map_err(|(morreu, e)| {
            self.caiu = morreu;
            e
        })?;
        if novo.renova.is_empty() {
            novo.renova = antiga;
        } else if novo.renova != antiga {
            self.renovada = Some(novo.renova.clone());
        }
        *self.passe = novo;
        Ok(())
    }

    async fn pedir(&mut self, post: bool, caminho: &str) -> Result<(StatusCode, Value), String> {
        if self.passe.vence.is_none_or(|v| v < Instant::now()) {
            self.renovar().await?;
        }
        let endereco = format!("{}/v1/{caminho}", site("https://api.spotify.com"));
        for ultima in [false, true] {
            let c = cliente()?;
            let pedido = if post {
                c.post(&endereco).header("Content-Length", 0)
            } else {
                c.get(&endereco)
            };
            let pedido = pedido.bearer_auth(&self.passe.token);
            let (status, v) = mandar(pedido, "Spotify").await?;
            if status == StatusCode::UNAUTHORIZED && !ultima {
                self.renovar().await?;
                continue;
            }
            return Ok((status, v));
        }
        Err(RECONECTE.into())
    }
}

fn recusa_do_spotify(status: StatusCode, v: &Value) -> String {
    let motivo = v["error"]["reason"].as_str().unwrap_or_default();
    match status.as_u16() {
        404 => "abra o Spotify, toque uma música e tente de novo".into(),
        403 if motivo == "PREMIUM_REQUIRED" => "a fila do Spotify só funciona com Premium".into(),
        403 => {
            "o Spotify não deixou: confira se a conta é Premium e se é a dona do Client ID".into()
        }
        429 => "o Spotify pediu um tempo: tente de novo daqui a pouco".into(),
        s => format!("o Spotify respondeu {s}"),
    }
}

/// O número da música num link ou endereço do Spotify.
fn faixa(texto: &str) -> Option<&str> {
    let resto = match texto.strip_prefix("spotify:track:") {
        Some(resto) => resto,
        None => {
            let caminho = texto.strip_prefix("https://open.spotify.com/")?;
            caminho.split_once("track/")?.1
        }
    };
    let numero = resto.split(['?', '/', '#']).next()?;
    let certo = numero.len() == 22 && numero.bytes().all(|b| b.is_ascii_alphanumeric());
    certo.then_some(numero)
}

fn do_spotify(v: &Value) -> Option<Achada> {
    let endereco = v["uri"].as_str()?;
    let artistas = v["artists"].as_array().into_iter().flatten();
    let artistas: Vec<&str> = artistas.filter_map(|a| a["name"].as_str()).collect();
    // Da maior para a menor: a do meio basta.
    let capas = v["album"]["images"].as_array();
    let capa = capas.and_then(|c| c.get(1).or(c.first()));
    Some(Achada {
        titulo: v["name"].as_str()?.to_owned(),
        artista: artistas.join(", "),
        capa: foto(capa.and_then(|c| c["url"].as_str())),
        duracao: u32::try_from(v["duration_ms"].as_u64().unwrap_or(0) / 1_000).unwrap_or(0),
        endereco: endereco.to_owned(),
        explicita: v["explicit"] == json!(true),
    })
}

fn foto(endereco: Option<&str>) -> String {
    let certa = endereco.filter(|e| e.starts_with("https://"));
    certa.unwrap_or_default().to_owned()
}

async fn procurar_no_spotify(conta: &mut Conta<'_>, texto: &str) -> Result<Option<Achada>, String> {
    if let Some(numero) = faixa(texto) {
        let (status, v) = conta.pedir(false, &format!("tracks/{numero}")).await?;
        return match status.as_u16() {
            200 => Ok(do_spotify(&v)),
            400 | 404 => Ok(None),
            _ => Err(recusa_do_spotify(status, &v)),
        };
    }
    if texto.contains("://") {
        return Err("esse link não é de uma música do Spotify".into());
    }
    let busca = crate::motor::comunidade::no_endereco(texto);
    let caminho = format!("search?type=track&limit=1&q={busca}");
    let (status, v) = conta.pedir(false, &caminho).await?;
    if !status.is_success() {
        return Err(recusa_do_spotify(status, &v));
    }
    Ok(do_spotify(&v["tracks"]["items"][0]))
}

async fn por_na_fila(conta: &mut Conta<'_>, endereco: &str) -> Result<(), String> {
    let uri = crate::motor::comunidade::no_endereco(endereco);
    let (status, v) = conta
        .pedir(true, &format!("me/player/queue?uri={uri}"))
        .await?;
    if status.is_success() {
        Ok(())
    } else {
        Err(recusa_do_spotify(status, &v))
    }
}

// ---- YouTube ----

/// O número do vídeo num link do YouTube.
pub fn video(texto: &str) -> Option<&str> {
    let resto = texto.strip_prefix("https://")?;
    let (site, caminho) = resto.split_once('/')?;
    let numero = match site {
        "youtu.be" => caminho,
        "www.youtube.com" | "youtube.com" | "m.youtube.com" | "music.youtube.com" => {
            if let Some(busca) = caminho.strip_prefix("watch?") {
                busca.split('&').find_map(|c| c.strip_prefix("v="))?
            } else {
                let curto = caminho.strip_prefix("shorts/");
                curto.or_else(|| caminho.strip_prefix("live/"))?
            }
        }
        _ => return None,
    };
    let numero = numero.split(['?', '&', '/', '#']).next()?;
    let letra = |b: u8| b.is_ascii_alphanumeric() || b == b'-' || b == b'_';
    (numero.len() == 11 && numero.bytes().all(letra)).then_some(numero)
}

/// `PT1H2M3S` em segundos.
fn duracao(texto: &str) -> u32 {
    let (mut total, mut numero) = (0u32, 0u32);
    for c in texto.chars() {
        match c {
            '0'..='9' => {
                numero = numero
                    .saturating_mul(10)
                    .saturating_add(c as u32 - '0' as u32)
            }
            _ => {
                let vale = match c {
                    'D' => 86_400,
                    'H' => 3_600,
                    'M' => 60,
                    'S' => 1,
                    _ => 0,
                };
                total = total.saturating_add(numero.saturating_mul(vale));
                numero = 0;
            }
        }
    }
    total
}

fn recusa_do_youtube(status: StatusCode, v: &Value) -> String {
    let motivo = v["error"]["errors"][0]["reason"]
        .as_str()
        .unwrap_or_default();
    match (status.as_u16(), motivo) {
        (_, "quotaExceeded" | "rateLimitExceeded") | (429, _) => {
            "acabaram as buscas de hoje no YouTube: cole o link da música".into()
        }
        (400 | 401, _) => "a chave do YouTube não está certa".into(),
        (403, _) => "a chave não pode usar a YouTube Data API v3: ligue essa API no Google".into(),
        (s, _) => format!("o YouTube respondeu {s}"),
    }
}

/// Buscas por nome desta sessão: são só 100 por dia, e o chat repete pedidos.
static BUSCADAS: std::sync::Mutex<VecDeque<(String, String)>> =
    std::sync::Mutex::new(VecDeque::new());
const MAX_BUSCADAS: usize = 200;

fn ja_buscada(busca: &str) -> Option<String> {
    let buscadas = BUSCADAS.lock().unwrap_or_else(PoisonError::into_inner);
    let achada = buscadas.iter().find(|(b, _)| b == busca);
    achada.map(|(_, numero)| numero.clone())
}

fn guardar_busca(busca: String, numero: String) {
    let mut buscadas = BUSCADAS.lock().unwrap_or_else(PoisonError::into_inner);
    if buscadas.len() == MAX_BUSCADAS {
        buscadas.pop_front();
    }
    buscadas.push_back((busca, numero));
}

/// "Evidências " e "evidencias" são o mesmo pedido.
fn simples(texto: &str) -> String {
    let letras = texto.to_lowercase();
    let palavras: Vec<&str> = letras.split_whitespace().collect();
    palavras.join(" ").chars().map(sem_acento).collect()
}

async fn procurar_no_youtube(chave: &str, texto: &str) -> Result<Option<Achada>, String> {
    let api = |resto: String| -> Result<RequestBuilder, String> {
        let endereco = format!("{}/youtube/v3/{resto}", site("https://www.googleapis.com"));
        // No cabeçalho, a chave não aparece em endereço nenhum.
        Ok(cliente()?.get(endereco).header("X-Goog-Api-Key", chave))
    };
    let numero = match video(texto)
        .map(str::to_owned)
        .or_else(|| ja_buscada(&simples(texto)))
    {
        Some(numero) => numero,
        None if texto.contains("://") => {
            return Err("esse link não é de um vídeo do YouTube".into());
        }
        None => {
            let busca = crate::motor::comunidade::no_endereco(texto);
            let caminho = format!(
                "search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10\
                 &maxResults=1&q={busca}"
            );
            let (status, v) = mandar(api(caminho)?, "YouTube").await?;
            if !status.is_success() {
                return Err(recusa_do_youtube(status, &v));
            }
            match v["items"][0]["id"]["videoId"].as_str() {
                Some(numero) => {
                    guardar_busca(simples(texto), numero.to_owned());
                    numero.to_owned()
                }
                None => return Ok(None),
            }
        }
    };
    if chave.is_empty() {
        return pelo_link(&numero).await;
    }
    let caminho = format!("videos?part=snippet,contentDetails,status&id={numero}");
    let (status, v) = mandar(api(caminho)?, "YouTube").await?;
    if !status.is_success() {
        return Err(recusa_do_youtube(status, &v));
    }
    let v = &v["items"][0];
    let Some(titulo) = v["snippet"]["title"].as_str() else {
        return Ok(None);
    };
    if v["status"]["embeddable"] == json!(false) {
        return Err("o dono desse vídeo não deixa tocar fora do YouTube".into());
    }
    Ok(Some(Achada {
        titulo: titulo.to_owned(),
        artista: canal(v["snippet"]["channelTitle"].as_str()),
        capa: foto(v["snippet"]["thumbnails"]["medium"]["url"].as_str()),
        duracao: duracao(v["contentDetails"]["duration"].as_str().unwrap_or_default()),
        endereco: numero,
        explicita: v["contentDetails"]["contentRating"]["ytRating"] == json!("ytAgeRestricted"),
    }))
}

/// Os canais de música que o YouTube cria sozinho terminam assim.
fn canal(nome: Option<&str>) -> String {
    let nome = nome.unwrap_or_default();
    nome.trim_end_matches(" - Topic").to_owned()
}

/// Sem chave ainda dá para saber o nome de um vídeo.
async fn pelo_link(numero: &str) -> Result<Option<Achada>, String> {
    let link = format!("https://www.youtube.com/watch?v={numero}");
    let link = crate::motor::comunidade::no_endereco(&link);
    let endereco = format!(
        "{}/oembed?format=json&url={link}",
        site("https://www.youtube.com")
    );
    let (status, v) = mandar(cliente()?.get(endereco), "YouTube").await?;
    match status.as_u16() {
        200 => {}
        401 | 403 => return Err("o dono desse vídeo não deixa tocar fora do YouTube".into()),
        400 | 404 => return Ok(None),
        s => return Err(format!("o YouTube respondeu {s}")),
    }
    Ok(v["title"].as_str().map(|titulo| Achada {
        titulo: titulo.to_owned(),
        artista: canal(v["author_name"].as_str()),
        capa: foto(v["thumbnail_url"].as_str()),
        duracao: 0,
        endereco: numero.to_owned(),
        explicita: false,
    }))
}

/// Faz a encomenda e conta tudo o que o motor precisa saber.
pub async fn atender(encomenda: Encomenda, servico: Servico, passes: Passes) -> Vec<Volta> {
    let mut voltas = Vec::new();
    let achada = match (&servico, &encomenda) {
        (Servico::Youtube { chave }, Encomenda::Procurar { id, texto }) => {
            Volta::Achou(id.clone(), procurar_no_youtube(chave, texto).await)
        }
        (Servico::Youtube { .. }, Encomenda::PorNaFila { .. }) => return voltas,
        (Servico::Spotify { cliente, renova }, _) => {
            let mut passe = passes.lock().await;
            if passe.renova.is_empty() {
                passe.renova.clone_from(renova);
            }
            let mut conta = Conta {
                passe: &mut passe,
                cliente,
                renovada: None,
                caiu: false,
            };
            let volta = match encomenda {
                Encomenda::Procurar { id, texto } => {
                    Volta::Achou(id, procurar_no_spotify(&mut conta, &texto).await)
                }
                Encomenda::PorNaFila { id, endereco } => {
                    Volta::NaFila(id, por_na_fila(&mut conta, &endereco).await)
                }
            };
            voltas.extend(conta.renovada.map(Volta::Renovou));
            if conta.caiu {
                voltas.push(Volta::Caiu(RECONECTE.into()));
            }
            volta
        }
    };
    voltas.push(achada);
    voltas
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn links_viram_numeros() {
        let f = "4cOdK2wGLETKBW3PvgPWqT";
        for link in [
            format!("https://open.spotify.com/track/{f}?si=abc"),
            format!("https://open.spotify.com/intl-pt/track/{f}"),
            format!("spotify:track:{f}"),
        ] {
            assert_eq!(faixa(&link), Some(f), "{link}");
        }
        assert_eq!(faixa("https://open.spotify.com/album/abc"), None);
        assert_eq!(faixa(&format!("https://ruim.com/track/{f}")), None);
        for link in [
            "https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ&t=3",
            "https://youtu.be/dQw4w9WgXcQ?si=abc",
            "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
            "https://youtube.com/shorts/dQw4w9WgXcQ",
        ] {
            assert_eq!(video(link), Some("dQw4w9WgXcQ"), "{link}");
        }
        assert_eq!(video("https://youtu.be/curto"), None);
        assert_eq!(video("https://ruim.com/watch?v=dQw4w9WgXcQ"), None);
    }

    #[test]
    fn duracao_do_youtube() {
        assert_eq!(duracao("PT4M13S"), 253);
        assert_eq!(duracao("PT1H2S"), 3_602);
        assert_eq!(duracao(""), 0);
    }

    #[test]
    fn a_pagina_do_spotify_nao_mostra_a_prova() {
        let e = Entrada::nova("abc");
        assert_eq!(e.prova.len(), 64);
        let pagina = e.pagina();
        assert!(!pagina.contains(&e.prova) && pagina.contains(&e.estado));
        assert!(
            pagina.contains("redirect_uri=http%3A%2F%2F127%2E0%2E0%2E1%3A7788%2Fspotify%2Fvolta")
        );
    }
}
