//! Conversa com o Voicemod aberto neste computador, pela Control API dele.
//! A chave é de quem a pediu ao Voicemod, e fica só na configuração.

use std::time::Duration;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use serde_json::{Value, json};
use tokio::net::TcpStream;
use tokio::sync::mpsc::{Receiver, Sender};
use tokio::task::JoinSet;
use tokio::time::{sleep, timeout};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

use crate::config;
use crate::nucleo::Comando;

/// O Voicemod abre a primeira destas que estiver livre.
const PORTAS: [u16; 11] = [
    59129, 20000, 39273, 42152, 43782, 46667, 35679, 37170, 38501, 33952, 30546,
];
const TENTAR_DE_NOVO: Duration = Duration::from_secs(8);
const DEMORA: Duration = Duration::from_secs(5);
/// A voz limpa, sem efeito.
pub const SEM_EFEITO: &str = "nofx";

const NAO_ACHEI: &str = "Não achei o Voicemod. Abra o programa e entre na sua conta. Continuo \
     tentando.";
const FALTA_CHAVE: &str = "Falta a chave do Voicemod. Peça a sua no formulário deles e cole aqui.";
const CHAVE_ERRADA: &str = "O Voicemod não aceitou a chave. Copie de novo a que chegou no seu \
     e-mail.";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Desligado,
    Conectando,
    Ligado,
    Erro,
}

/// O que há no Voicemod da pessoa.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    pub mensagem: String,
    pub sons: Vec<Item>,
    pub vozes: Vec<Item>,
    /// A voz escolhida, e se o efeito está valendo no microfone.
    pub voz: String,
    pub voz_ligada: bool,
    /// A voz da pessoa também sai no fone dela.
    pub se_ouvindo: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Item {
    pub id: String,
    pub nome: String,
    /// A mesa de sons em que está; vazio numa voz.
    pub grupo: String,
    /// Falso no que só o Voicemod Pro libera.
    pub pode: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Pedido {
    /// O segundo diz se nenhum outro som estava tocando.
    Som(String, bool),
    PararSons,
    Voz(String),
    Sortear,
    /// Ligar ou desligar o efeito de voz.
    Efeito(bool),
    /// Ligar ou desligar a própria voz no fone.
    Fone,
    /// Ler os sons e as vozes de novo.
    Ler,
    Icone(Icone),
}

/// De quem é uma imagem: de uma voz ou de um som.
#[derive(Clone, Debug, PartialEq)]
pub struct Icone {
    pub voz: bool,
    pub id: String,
}

impl Pedido {
    fn mensagens(&self) -> Vec<(&'static str, Value)> {
        match self {
            Self::Som(id, _) => vec![("playMeme", json!({"FileName": id, "IsKeyDown": true}))],
            Self::PararSons => vec![("stopAllMemeSounds", json!({}))],
            Self::Voz(id) => vec![("loadVoice", json!({"voiceID": id}))],
            Self::Sortear => vec![("selectRandomVoice", json!({}))],
            Self::Fone => vec![("toggleHearMyVoice", json!({}))],
            // Só há como alternar, então antes pergunta como está.
            Self::Efeito(_) => vec![("getVoiceChangerStatus", json!({}))],
            // Um `getBitmap` com os dois campos é recusado.
            Self::Icone(i) if i.voz => vec![("getBitmap", json!({"voiceID": i.id}))],
            Self::Icone(i) => vec![("getBitmap", json!({"memeId": i.id}))],
            Self::Ler => vec![
                ("getAllSoundboard", json!({})),
                ("getVoices", json!({})),
                ("getCurrentVoice", json!({})),
                ("getVoiceChangerStatus", json!({})),
                ("getHearMyselfStatus", json!({})),
            ],
        }
    }
}

type Conversa = WebSocketStream<MaybeTlsStream<TcpStream>>;

enum Fim {
    /// Tentar de novo não resolve: falta a pessoa mudar a chave.
    Parar(&'static str),
    Tentar,
}

/// Fica ligado ao Voicemod até ser descartado, e volta sozinho quando ele reabre.
pub async fn acompanhar(
    config: config::Voicemod,
    comandos: Sender<Comando>,
    mut pedidos: Receiver<Pedido>,
) {
    let dizer = async |estado, mensagem: &str| {
        let situacao = Situacao {
            estado,
            mensagem: mensagem.into(),
            ..Default::default()
        };
        let _ = comandos.send(Comando::Voicemod(situacao)).await;
    };
    if config.chave.is_empty() {
        return dizer(Estado::Erro, FALTA_CHAVE).await;
    }
    dizer(Estado::Conectando, "").await;
    loop {
        match conversar(&config, &comandos, &mut pedidos).await {
            Err(Fim::Parar(motivo)) => return dizer(Estado::Erro, motivo).await,
            Err(Fim::Tentar) => dizer(Estado::Erro, NAO_ACHEI).await,
            Ok(()) => return,
        }
        sleep(TENTAR_DE_NOVO).await;
        // Pedido feito com o Voicemod fechado não vale quando ele abrir.
        while pedidos.try_recv().is_ok() {}
    }
}

/// Todas as portas de uma vez: no Windows, cada porta fechada demora a dizer.
async fn achar() -> Option<Conversa> {
    let mut tentativas = JoinSet::new();
    for porta in PORTAS {
        tentativas.spawn(connect_async(format!("ws://localhost:{porta}/v1")));
    }
    while let Some(ligou) = tentativas.join_next().await {
        if let Ok(Ok((ws, _))) = ligou {
            return Some(ws);
        }
    }
    None
}

async fn mandar(ws: &mut Conversa, pedido: (&str, Value)) -> Result<(), Fim> {
    let (acao, payload) = pedido;
    let texto = json!({"id": acao, "action": acao, "payload": payload}).to_string();
    let feito = ws.send(Message::text(texto)).await;
    feito.map_err(|_| Fim::Tentar)
}

/// O nome e o conteúdo da próxima mensagem. Ela vem em dois formatos.
async fn ouvir(ws: &mut Conversa) -> Result<(String, Value), Fim> {
    loop {
        let texto = match ws.next().await {
            Some(Ok(Message::Text(texto))) => texto,
            Some(Ok(Message::Close(_)) | Err(_)) | None => return Err(Fim::Tentar),
            Some(Ok(_)) => continue,
        };
        if let Ok(lido) = serde_json::from_str(&texto) {
            return Ok(abrir(lido));
        }
    }
}

fn abrir(mut lido: Value) -> (String, Value) {
    let nome = |lido: &Value, campo: &str| lido[campo].as_str().map(str::to_owned);
    let nome = nome(&lido, "actionType").or_else(|| nome(&lido, "action"));
    let dados = match lido["actionObject"].take() {
        Value::Null => lido["payload"].take(),
        // Algumas versões mandam o conteúdo como texto.
        Value::String(texto) => serde_json::from_str(&texto).unwrap_or_default(),
        dados => dados,
    };
    (nome.unwrap_or_default(), dados)
}

async fn entrar(chave: &str) -> Result<Conversa, Fim> {
    let mut ws = achar().await.ok_or(Fim::Tentar)?;
    mandar(&mut ws, ("registerClient", json!({"clientKey": chave}))).await?;
    loop {
        let (nome, dados) = ouvir(&mut ws).await?;
        if nome != "registerClient" {
            continue;
        }
        return match dados["status"]["code"].as_u64() {
            Some(200) => Ok(ws),
            _ => Err(Fim::Parar(CHAVE_ERRADA)),
        };
    }
}

async fn conversar(
    config: &config::Voicemod,
    comandos: &Sender<Comando>,
    pedidos: &mut Receiver<Pedido>,
) -> Result<(), Fim> {
    let entrou = timeout(DEMORA, entrar(&config.chave)).await;
    let mut ws = entrou.unwrap_or(Err(Fim::Tentar))?;
    let mut agora = Situacao {
        estado: Estado::Ligado,
        ..Default::default()
    };
    let mut efeito = Efeito::default();
    let _ = comandos.send(Comando::Voicemod(agora.clone())).await;
    for pedido in Pedido::Ler.mensagens() {
        mandar(&mut ws, pedido).await?;
    }
    loop {
        tokio::select! {
            pedido = pedidos.recv() => match pedido {
                Some(pedido) => {
                    if let Pedido::Efeito(ligado) = pedido
                        && !efeito.querer(ligado)
                    {
                        continue;
                    }
                    for pedido in pedido.mensagens() {
                        mandar(&mut ws, pedido).await?;
                    }
                }
                None => return Ok(()),
            },
            lido = ouvir(&mut ws) => {
                let (nome, dados) = lido?;
                if nome == "getBitmap" {
                    if let Some((de, imagem)) = icone(&dados) {
                        let _ = comandos.send(Comando::IconeDoVoicemod(de, imagem)).await;
                    }
                    continue;
                }
                let mudou = agora.mudou(&nome, &dados);
                let conta = matches!(&*nome, "toggleVoiceChanger" | "getVoiceChangerStatus")
                    && dados["value"].is_boolean();
                if conta && efeito.esta(agora.voz_ligada) {
                    mandar(&mut ws, ("toggleVoiceChanger", json!({}))).await?;
                    continue;
                }
                if mudou {
                    let _ = comandos.send(Comando::Voicemod(agora.clone())).await;
                }
            }
        }
    }
}

/// O efeito de voz que o app quer. Uma pergunta por vez: duas respostas atrasadas
/// fariam alternar duas vezes.
#[derive(Default)]
struct Efeito {
    quer: Option<bool>,
    esperando: bool,
    tentativas: u8,
}

impl Efeito {
    /// Diz se é hora de perguntar como está.
    fn querer(&mut self, ligado: bool) -> bool {
        self.quer = Some(ligado);
        self.tentativas = 0;
        !std::mem::replace(&mut self.esperando, true)
    }

    /// O Voicemod disse como está. Devolve se é preciso alternar.
    fn esta(&mut self, ligado: bool) -> bool {
        self.esperando = self.quer.is_some_and(|q| q != ligado) && self.tentativas < 3;
        if self.esperando {
            self.tentativas += 1;
        } else {
            self.quer = None;
        }
        self.esperando
    }
}

impl Situacao {
    fn mudou(&mut self, nome: &str, dados: &Value) -> bool {
        match nome {
            "getAllSoundboard" => {
                self.sons = lista(dados, "soundboards").flat_map(da_mesa).collect();
            }
            "getVoices" => {
                let vozes = lista(dados, "voices");
                self.vozes = vozes.filter_map(|v| item(v, "")).collect();
                if let Some(voz) = dados["currentVoice"].as_str() {
                    voz.clone_into(&mut self.voz);
                }
            }
            "getCurrentVoice" | "voiceChangedEvent" | "voiceLoadedEvent" => {
                match texto(dados, &["voiceID", "voiceId"]) {
                    Some(voz) if voz != self.voz => voz.clone_into(&mut self.voz),
                    _ => return false,
                }
            }
            "toggleVoiceChanger" | "getVoiceChangerStatus" => match dados["value"].as_bool() {
                Some(ligada) if ligada != self.voz_ligada => self.voz_ligada = ligada,
                _ => return false,
            },
            "getHearMyselfStatus" | "toggleHearMyVoice" => match dados["value"].as_bool() {
                Some(sim) if sim != self.se_ouvindo => self.se_ouvindo = sim,
                _ => return false,
            },
            "hearMySelfEnabledEvent" if !self.se_ouvindo => self.se_ouvindo = true,
            "hearMySelfDisabledEvent" if self.se_ouvindo => self.se_ouvindo = false,
            "voiceChangerEnabledEvent" if !self.voz_ligada => self.voz_ligada = true,
            "voiceChangerDisabledEvent" if self.voz_ligada => self.voz_ligada = false,
            _ => return false,
        }
        true
    }
}

fn lista<'a>(dados: &'a Value, campo: &str) -> impl Iterator<Item = &'a Value> {
    dados[campo].as_array().into_iter().flatten()
}

fn texto<'a>(dados: &'a Value, campos: &[&str]) -> Option<&'a str> {
    campos.iter().find_map(|c| dados[*c].as_str())
}

/// A documentação deles usa `id` e `Id` para a mesma coisa.
fn item(v: &Value, grupo: &str) -> Option<Item> {
    let id = texto(v, &["id", "Id"]).filter(|id| !id.is_empty())?;
    let nome = texto(v, &["friendlyName", "name", "Name"]).unwrap_or(id);
    let pode = v["enabled"].as_bool().or(v["Enabled"].as_bool());
    Some(Item {
        id: id.into(),
        nome: nome.into(),
        grupo: grupo.into(),
        pode: pode.unwrap_or(true),
    })
}

/// O do som vem em `image`, e o da voz em três versões. Vazio quando não há.
fn icone(dados: &Value) -> Option<(Icone, Vec<u8>)> {
    let (voz, id) = match texto(dados, &["memeId", "memeID"]) {
        Some(id) => (false, id),
        None => (true, texto(dados, &["voiceID", "voiceId"])?),
    };
    let result = &dados["result"];
    let onde = if result.is_object() { result } else { dados };
    let imagem = ["image", "transparent", "default"]
        .iter()
        .filter_map(|c| BASE64_STANDARD.decode(onde[*c].as_str()?.trim()).ok())
        .find(|i| formato_do_icone(i).is_some());
    let de = Icone { voz, id: id.into() };
    Some((de, imagem.unwrap_or_default()))
}

pub fn formato_do_icone(dados: &[u8]) -> Option<&'static str> {
    match dados {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xff, 0xd8, 0xff, ..] => Some("image/jpeg"),
        [b'G', b'I', b'F', b'8', ..] => Some("image/gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("image/webp"),
        _ => None,
    }
}

fn da_mesa(mesa: &Value) -> Vec<Item> {
    let nome = texto(mesa, &["name", "Name"]).unwrap_or_default();
    lista(mesa, "sounds")
        .filter_map(|s| item(s, nome))
        .collect()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_os_dois_formatos_de_mensagem() {
        let novo = json!({"actionType": "a", "actionObject": {"x": 1}});
        assert_eq!(abrir(novo), ("a".into(), json!({"x": 1})));
        let velho = json!({"action": "a", "payload": {"x": 1}});
        assert_eq!(abrir(velho), ("a".into(), json!({"x": 1})));
        let texto = json!({"actionType": "a", "actionObject": "{\"x\":1}"});
        assert_eq!(abrir(texto), ("a".into(), json!({"x": 1})));
    }

    #[test]
    fn so_alterna_o_efeito_se_precisa() {
        let mut e = Efeito::default();
        // Já estava desligado, ou foi a pessoa que mexeu: nada a fazer.
        assert!(e.querer(false));
        assert!(!e.esta(false));
        assert!(!e.esta(true));
        // Dois pedidos seguidos fazem uma pergunta só, e vale o último.
        assert!(e.querer(true));
        assert!(!e.querer(false));
        assert!(e.esta(true));
        assert!(!e.esta(false));
        // Se ele não obedece, desiste.
        assert!(e.querer(false));
        let vezes = (0..9).filter(|_| e.esta(true)).count();
        assert_eq!(vezes, 3);
    }

    #[test]
    fn junta_sons_e_vozes() {
        let mut s = Situacao::default();
        let mesas = json!({"soundboards": [
            {"id": "m", "name": "Minha", "sounds": [
                {"id": "1", "name": "Buzina", "enabled": true},
                {"Id": "2", "Name": "Gongo", "Enabled": false},
                {"name": "sem id"},
            ]},
            {"id": "vazia"},
        ]});
        assert!(s.mudou("getAllSoundboard", &mesas));
        let quais: Vec<_> = s.sons.iter().map(|i| (i.nome.as_str(), i.pode)).collect();
        assert_eq!(quais, [("Buzina", true), ("Gongo", false)]);
        assert_eq!(s.sons[0].grupo, "Minha");
        let vozes = json!({"voices": [{"id": "baby", "friendlyName": "Baby"}],
                           "currentVoice": "nofx"});
        assert!(s.mudou("getVoices", &vozes));
        assert_eq!((s.vozes[0].nome.as_str(), s.voz.as_str()), ("Baby", "nofx"));
        assert!(s.mudou("voiceChangedEvent", &json!({"voiceID": "baby"})));
        assert!(!s.mudou("voiceLoadedEvent", &json!({"voiceID": "baby"})));
        assert!(s.mudou("toggleVoiceChanger", &json!({"value": true})));
        assert!(!s.mudou("getVoiceChangerStatus", &json!({"value": true})));
        assert!(!s.mudou("getBitmap", &json!({})));
    }

    #[test]
    fn le_a_imagem_de_um_som_e_a_de_uma_voz() {
        let png = BASE64_STANDARD.encode(b"\x89PNG resto");
        let (de, imagem) = icone(&json!({"memeId": "26", "result": {"image": png}})).unwrap();
        assert_eq!((de.voz, de.id.as_str(), &imagem[1..4]), (false, "26", &b"PNG"[..]));
        let voz = json!({"voiceID": "baby", "result": {"default": png, "transparent": ""}});
        let (de, imagem) = icone(&voz).unwrap();
        assert!(de.voz && !imagem.is_empty());
        // Sem imagem, ou com algo que não é uma.
        let nada = json!({"memeId": "1", "result": {"image": BASE64_STANDARD.encode("<svg>")}});
        assert!(icone(&nada).unwrap().1.is_empty());
        assert!(icone(&json!({"result": {"image": png}})).is_none());
    }
}
