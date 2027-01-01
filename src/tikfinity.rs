//! Atende, no endereço do TikFinity, os jogos e programas feitos para ele. O
//! formato foi conferido com mensagens que o TikFinity mandou numa live real.

use std::net::SocketAddr;
use std::time::Duration;

use axum::Router;
use axum::extract::ws::rejection::WebSocketUpgradeRejection;
use axum::extract::ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, Query, State};
use axum::http::{HeaderMap, header};
use axum::response::{IntoResponse, Response};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::net::TcpListener;
use tokio::sync::mpsc::{self, Sender};
use tokio::time::sleep;

use crate::evento::{Evento, Tipo};
use crate::nucleo::Comando;
use crate::vizinho::{self, Vizinho};

/// Está escrita dentro dos programas dos outros: não dá para escolher.
const PORTA: u16 = 21213;
const TENTAR_DE_NOVO: Duration = Duration::from_secs(4);
/// Uma live cheia cabe aqui por alguns segundos; quem atrasa mais é desligado.
const FILA: usize = 512;
/// Como o plugin do Stream Deck feito para o TikFinity se apresenta.
const STREAM_DECK: &str = "streamdeck-plugin";
/// Presente que se manda em sequência, e que avisa quando ela acaba.
const DE_SEQUENCIA: i32 = 1;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Desligado,
    Ligado,
    /// Outro programa, quase sempre o próprio TikFinity, está no endereço.
    Ocupado,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    /// Quem está no endereço, quando é outro programa.
    pub ocupa: String,
    pub programas: Vec<Conectado>,
}

/// Uma linha da lista. Duas conexões do mesmo programa são uma só.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Conectado {
    pub chave: String,
    pub nome: String,
    pub arquivo: String,
    pub stream_deck: bool,
    /// Espera a pessoa aprovar, e até lá não recebe nada.
    pub espera: bool,
}

pub enum Recado {
    Estado(Estado, String),
    Entrou(Programa),
    Saiu(u64),
    Pediu(u64, Value),
}

pub struct Programa {
    pub id: u64,
    pub quem: Vizinho,
    pub stream_deck: bool,
    pub fila: Sender<Utf8Bytes>,
}

#[derive(Deserialize)]
struct Quem {
    #[serde(default)]
    service: String,
}

/// Espera o endereço ficar livre e atende até ser descartado.
pub async fn atender(comandos: Sender<Comando>) {
    let dizer = async |estado, quem| {
        let _ = comandos
            .send(Comando::Tikfinity(Recado::Estado(estado, quem)))
            .await;
    };
    loop {
        match TcpListener::bind(("127.0.0.1", PORTA)).await {
            Ok(ouvinte) => {
                dizer(Estado::Ligado, String::new()).await;
                let rotas = Router::new().fallback(abrir).with_state(comandos.clone());
                let rotas = rotas.into_make_service_with_connect_info::<SocketAddr>();
                // Quem procura "localhost" pode tentar primeiro pelo IPv6.
                match TcpListener::bind(("::1", PORTA)).await {
                    Ok(v6) => {
                        let _ = tokio::join!(
                            axum::serve(ouvinte, rotas.clone()),
                            axum::serve(v6, rotas)
                        );
                    }
                    Err(_) => drop(axum::serve(ouvinte, rotas).await),
                }
            }
            Err(_) => {
                let quem = tokio::task::spawn_blocking(|| vizinho::na_porta(PORTA)).await;
                dizer(Estado::Ocupado, quem.unwrap_or_default().nome).await;
            }
        }
        sleep(TENTAR_DE_NOVO).await;
    }
}

async fn abrir(
    State(comandos): State<Sender<Comando>>,
    ConnectInfo(de): ConnectInfo<SocketAddr>,
    Query(quem): Query<Quem>,
    cabecalhos: HeaderMap,
    pedido: Result<WebSocketUpgrade, WebSocketUpgradeRejection>,
) -> Response {
    let Ok(pedido) = pedido else {
        return "Overlay Live".into_response();
    };
    // Todo navegador diz de que site veio. Um site pode ouvir a live, como no
    // TikFinity, mas só um programa daqui pode mandar rodar uma ação.
    let site = cabecalhos.get(header::ORIGIN).map(|o| {
        let o = o.to_str().unwrap_or_default();
        let o = o.split_once("://").map_or(o, |o| o.1);
        o.chars().take(60).collect::<String>()
    });
    let stream_deck = quem.service == STREAM_DECK;
    let achado = tokio::task::spawn_blocking(move || vizinho::de(de, PORTA)).await;
    let quem = apresentar(achado.unwrap_or_default(), site.as_deref(), stream_deck);
    let site = site.is_some();
    pedido
        .max_message_size(64 * 1_024)
        .on_upgrade(move |ws| conversar(ws, quem, stream_deck, site, comandos))
}

/// Um navegador abre muitos sites, e cada um é aprovado por si.
fn apresentar(mut quem: Vizinho, site: Option<&str>, stream_deck: bool) -> Vizinho {
    if stream_deck {
        quem.nome = "Stream Deck".into();
        if !quem.chave.is_empty() {
            quem.chave += "|streamdeck";
        }
    }
    if let Some(site) = site {
        if !quem.chave.is_empty() {
            quem.chave += &format!("|{site}");
        }
        quem.nome = match (site, quem.nome.as_str()) {
            ("" | "null", "") => "Uma página do navegador".into(),
            ("" | "null", navegador) => format!("Uma página no {navegador}"),
            (site, "") => site.to_owned(),
            (site, navegador) => format!("{site}, no {navegador}"),
        };
    }
    if quem.nome.is_empty() {
        quem.nome = "Programa sem nome".into();
    }
    quem
}

async fn conversar(ws: WebSocket, quem: Vizinho, stream_deck: bool, site: bool, comandos: Sender<Comando>) {
    let id = fastrand::u64(..);
    let (fila, mut chegando) = mpsc::channel(FILA);
    let dizer = async |recado| comandos.send(Comando::Tikfinity(recado)).await.is_ok();
    let programa = Programa {
        id,
        quem,
        stream_deck,
        fila,
    };
    if !dizer(Recado::Entrou(programa)).await {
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
            lido = leitura.next() => match lido {
                Some(Ok(Message::Text(texto))) if !site => {
                    if let Ok(pedido) = serde_json::from_str(&texto) {
                        dizer(Recado::Pediu(id, pedido)).await;
                    }
                }
                Some(Ok(Message::Close(_)) | Err(_)) | None => break,
                Some(Ok(_)) => {}
            },
        }
    }
    let _ = envio.close().await;
    dizer(Recado::Saiu(id)).await;
}

/// O evento como o TikFinity manda. `curtidas` é o total da live até aqui.
pub fn traduzir(e: &Evento, mensagem: i64, curtidas: u64, hora: u64) -> Option<String> {
    let o = &e.origem;
    let foto = e.foto.as_deref().unwrap_or_default();
    let mut d = json!({
        "userId": e.usuario,
        "uniqueId": if o.arroba.is_empty() { &e.usuario } else { &o.arroba },
        "nickname": e.nome,
        "profilePictureUrl": foto,
        "followRole": u8::from(o.seguidor),
        "userBadges": [],
        "userSceneTypes": [],
        "userDetails": {"createTime": "0", "bioDescription": "", "profilePictureUrls": [foto]},
        "followInfo": {
            "followingCount": 0, "followerCount": 0,
            "followStatus": u8::from(o.seguidor), "pushStatus": 0,
        },
        "isModerator": o.moderador,
        "isNewGifter": false,
        "isSubscriber": o.assinante,
        "topGifterRank": 0,
        "gifterLevel": 0,
        "teamMemberLevel": e.clube,
        "msgId": mensagem.to_string(),
        "createTime": hora.to_string(),
    });
    let nome = match e.tipo {
        Tipo::Presente => {
            let sequencia = o.tipo_de_presente == DE_SEQUENCIA;
            let acabou = sequencia && e.r#final;
            let dele = json!({
                "giftId": o.presente_id,
                "giftName": e.presente,
                "giftType": o.tipo_de_presente,
                "diamondCount": e.moedas / u64::from(e.quantidade.max(1)),
                "repeatCount": e.quantidade,
                "repeatEnd": acabou,
                "groupId": o.grupo.to_string(),
                "giftPictureUrl": e.imagem.as_deref().unwrap_or_default(),
                "describe": format!("Sent {}", e.presente),
                "monitorExtra": "",
                "timestamp": hora,
                "gift": {
                    "gift_id": o.presente_id, "repeat_count": e.quantidade,
                    "repeat_end": u8::from(acabou), "gift_type": o.tipo_de_presente,
                },
            });
            juntar(&mut d, dele);
            "gift"
        }
        Tipo::Comentario => {
            juntar(&mut d, json!({"comment": e.texto, "emotes": []}));
            "chat"
        }
        Tipo::Curtidas => {
            let dele = json!({"likeCount": e.quantidade, "totalLikeCount": curtidas});
            juntar(&mut d, dele);
            "like"
        }
        Tipo::Entrar => {
            d["actionId"] = json!(1);
            "member"
        }
        Tipo::Seguir => "follow",
        Tipo::Compartilhar => "share",
        Tipo::Assinar => "subscribe",
        _ => return None,
    };
    Some(json!({"event": nome, "data": d}).to_string())
}

fn juntar(em: &mut Value, mais: Value) {
    if let (Value::Object(em), Value::Object(mais)) = (em, mais) {
        em.extend(mais);
    }
}

pub fn publico(assistindo: u64) -> String {
    json!({"event": "roomUser", "data": {"topViewers": [], "viewerCount": assistindo}}).to_string()
}

pub fn ao_vivo(sim: bool) -> String {
    json!({"event": "liveStatusChange", "data": {"isLive": sim}}).to_string()
}

/// Um presente e um seguidor de mentira, para ver se o jogo reage. Vão só aos
/// programas: não passam pelos overlays nem pelos números da live.
pub fn teste(hora: u64) -> Vec<String> {
    let alguem = |tipo| {
        let mut e = Evento {
            tipo,
            nome: "Teste do Overlay Live".into(),
            usuario: "1000000000000000001".into(),
            quantidade: 1,
            ..Default::default()
        };
        e.origem.arroba = "teste_overlay_live".into();
        e
    };
    let mut rosa = alguem(Tipo::Presente);
    rosa.presente = "Rose".into();
    rosa.moedas = 1;
    rosa.origem.presente_id = 5655;
    rosa.origem.tipo_de_presente = DE_SEQUENCIA;
    rosa.origem.grupo = hora;
    let mut fim = rosa.clone();
    fim.r#final = true;
    let todos = [rosa, fim, alguem(Tipo::Seguir)];
    let numerados = todos.iter().zip(hora as i64..);
    numerados
        .filter_map(|(e, numero)| traduzir(e, numero, 0, hora))
        .collect()
}

#[cfg(test)]
mod testes {
    use super::*;

    fn dados(texto: Option<String>) -> Value {
        serde_json::from_str(&texto.unwrap()).unwrap()
    }

    #[test]
    fn presente_sai_como_no_tikfinity() {
        let mut e = Evento {
            tipo: Tipo::Presente,
            nome: "Ana".into(),
            usuario: "7".into(),
            presente: "Perfume".into(),
            quantidade: 3,
            moedas: 60,
            r#final: true,
            ..Default::default()
        };
        e.origem.arroba = "ana.b".into();
        e.origem.tipo_de_presente = 1;
        e.origem.grupo = 42;
        let m = dados(traduzir(&e, 9, 0, 5));
        let d = &m["data"];
        assert_eq!(m["event"], "gift");
        assert_eq!(
            (&d["uniqueId"], &d["userId"]),
            (&json!("ana.b"), &json!("7"))
        );
        assert_eq!(
            (&d["diamondCount"], &d["repeatCount"]),
            (&json!(20), &json!(3))
        );
        assert_eq!(
            (&d["repeatEnd"], &d["groupId"]),
            (&json!(true), &json!("42"))
        );
        assert_eq!((&d["msgId"], &d["giftType"]), (&json!("9"), &json!(1)));

        // Fora de sequência, o TikFinity nunca diz que ela acabou.
        e.origem.tipo_de_presente = 4;
        e.origem.grupo = 0;
        let m = dados(traduzir(&e, 9, 0, 5));
        assert_eq!(m["data"]["repeatEnd"], false);
        assert_eq!(m["data"]["groupId"], "0");
    }

    #[test]
    fn curtida_leva_o_total_e_aviso_do_app_nao_sai() {
        let mut e = Evento {
            tipo: Tipo::Curtidas,
            quantidade: 15,
            ..Default::default()
        };
        let m = dados(traduzir(&e, 1, 900, 5));
        assert_eq!(m["event"], "like");
        assert_eq!(m["data"]["likeCount"], 15);
        assert_eq!(m["data"]["totalLikeCount"], 900);
        for tipo in [Tipo::Aviso, Tipo::Meta, Tipo::Roleta, Tipo::Jogo] {
            e.tipo = tipo;
            assert!(traduzir(&e, 1, 0, 5).is_none());
        }
    }
}
