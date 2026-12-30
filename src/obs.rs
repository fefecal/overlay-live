//! Conversa com o OBS pelo obs-websocket 5, que já vem no OBS desde a versão 28.

use std::time::Duration;

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use futures_util::{SinkExt, StreamExt};
use serde::{Serialize, Serializer};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tokio::net::TcpStream;
use tokio::sync::mpsc::{Receiver, Sender};
use tokio::time::{Instant, sleep, sleep_until, timeout};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async};

use crate::config;
use crate::nucleo::Comando;

const PORTA: &str = "4455";
const NAVEGADOR: &str = "browser_source";
const TENTAR_DE_NOVO: Duration = Duration::from_secs(5);
const DEMORA: Duration = Duration::from_secs(5);
/// O OBS avisa cada fonte criada; ler tudo de novo espera ele acabar.
const JUNTAR: Duration = Duration::from_millis(300);
/// Avisos sobre cenas (4), som das fontes (8), gravação (64) e fontes das cenas (128).
const AVISOS: u32 = 4 | 8 | 64 | 128;
const SENHA_ERRADA: u16 = 4009;

const NAO_ACHEI: &str = "Não achei o OBS. Abra o OBS e, em Ferramentas, Configurações do servidor \
     WebSocket, ligue o servidor. Continuo tentando.";
const PEDE_SENHA: &str = "O OBS pede uma senha. Ela está em Ferramentas, Configurações do \
     servidor WebSocket, Mostrar informações de conexão.";
const SENHA_NAO_ENTROU: &str = "O OBS não aceitou a senha. Copie de novo em Ferramentas, \
     Configurações do servidor WebSocket, Mostrar informações de conexão.";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Desligado,
    Conectando,
    Ligado,
    Erro,
}

/// O que o OBS tem e mostra.
#[derive(Clone, Debug, Default, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    pub mensagem: String,
    /// A cena no ar.
    pub cena: String,
    pub cenas: Vec<Cena>,
    /// As fontes com som, de todas as cenas e do computador.
    pub sons: Vec<Som>,
    pub gravando: bool,
    /// O buffer de replay está ligado.
    pub replay: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct Som {
    pub nome: String,
    pub mudo: bool,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct Cena {
    pub nome: String,
    #[serde(serialize_with = "so_nomes")]
    pub fontes: Vec<Fonte>,
}

#[derive(Clone, Debug, Default)]
pub struct Fonte {
    pub id: i64,
    pub nome: String,
    pub visivel: bool,
}

fn so_nomes<S: Serializer>(fontes: &[Fonte], s: S) -> Result<S::Ok, S::Error> {
    s.collect_seq(fontes.iter().map(|f| &f.nome))
}

impl Situacao {
    pub fn fonte(&mut self, cena: &str, fonte: &str) -> Option<&mut Fonte> {
        let cena = self.cenas.iter_mut().find(|c| c.nome == cena)?;
        cena.fontes.iter_mut().find(|f| f.nome == fonte)
    }
}

#[derive(Debug, PartialEq)]
pub enum Pedido {
    Cena(String),
    Fonte {
        cena: String,
        id: i64,
        visivel: bool,
    },
    /// Ler as cenas de novo.
    Ler,
    /// Põe um link nosso na cena no ar, ou arruma o que já está lá.
    Criar(Navegador),
    /// Recarrega as fontes que abrem os nossos links.
    Recarregar,
    /// Só as que não estão nesta lista de links ligados ao app: o OBS abriu antes dele.
    RecarregarParadas(Vec<String>),
    Replay,
    Gravar,
    /// Liga ou desliga o som de uma fonte.
    Mudo(String),
}

/// Uma fonte Navegador.
#[derive(Clone, Debug, PartialEq)]
pub struct Navegador {
    pub nome: String,
    pub endereco: String,
    pub largura: u32,
    pub altura: u32,
}

impl Navegador {
    fn ajustes(&self) -> Value {
        json!({"url": self.endereco, "width": self.largura, "height": self.altura})
    }
}

type Conversa = WebSocketStream<MaybeTlsStream<TcpStream>>;

enum Fim {
    /// Tentar de novo não resolve: falta a pessoa mudar a senha.
    Parar(&'static str),
    Tentar,
}

/// Fica ligado ao OBS até ser descartado, e volta sozinho quando ele reabre.
pub async fn acompanhar(
    config: config::Obs,
    comandos: Sender<Comando>,
    mut pedidos: Receiver<Pedido>,
) {
    let dizer = async |estado, mensagem: &str| {
        let situacao = Situacao {
            estado,
            mensagem: mensagem.into(),
            ..Default::default()
        };
        let _ = comandos.send(Comando::Obs(situacao)).await;
    };
    dizer(Estado::Conectando, "").await;
    loop {
        match conversar(&config, &comandos, &mut pedidos).await {
            Fim::Parar(motivo) => return dizer(Estado::Erro, motivo).await,
            Fim::Tentar => dizer(Estado::Erro, NAO_ACHEI).await,
        }
        sleep(TENTAR_DE_NOVO).await;
        // Pedido feito com o OBS fechado não vale quando ele abrir.
        while pedidos.try_recv().is_ok() {}
    }
}

fn endereco(texto: &str) -> String {
    let texto = texto.trim().trim_start_matches("ws://");
    let texto = texto.trim_end_matches('/');
    match texto {
        "" => format!("ws://127.0.0.1:{PORTA}"),
        t if t.contains(':') => format!("ws://{t}"),
        t => format!("ws://{t}:{PORTA}"),
    }
}

/// A resposta ao desafio do OBS, que evita mandar a senha.
fn resposta(senha: &str, sal: &str, desafio: &str) -> String {
    let resumo = |t: String| BASE64_STANDARD.encode(Sha256::digest(t.as_bytes()));
    resumo(resumo(format!("{senha}{sal}")) + desafio)
}

/// A próxima mensagem, ou por que não vem mais nenhuma.
async fn ouvir(ws: &mut Conversa) -> Result<Value, Fim> {
    loop {
        match ws.next().await {
            Some(Ok(Message::Text(texto))) => {
                return serde_json::from_str(&texto).map_err(|_| Fim::Tentar);
            }
            Some(Ok(Message::Close(Some(motivo)))) if u16::from(motivo.code) == SENHA_ERRADA => {
                return Err(Fim::Parar(SENHA_NAO_ENTROU));
            }
            Some(Ok(Message::Close(_)) | Err(_)) | None => return Err(Fim::Tentar),
            Some(Ok(_)) => {}
        }
    }
}

async fn mandar(ws: &mut Conversa, op: u8, d: Value) -> Result<(), Fim> {
    let texto = json!({"op": op, "d": d}).to_string();
    let feito = ws.send(Message::text(texto)).await;
    feito.map_err(|_| Fim::Tentar)
}

async fn pedir(ws: &mut Conversa, tipo: &str, id: &str, dados: Value) -> Result<(), Fim> {
    let d = json!({"requestType": tipo, "requestId": id, "requestData": dados});
    mandar(ws, 6, d).await
}

async fn entrar(config: &config::Obs) -> Result<Conversa, Fim> {
    let ligou = connect_async(endereco(&config.endereco)).await;
    let (mut ws, _) = ligou.map_err(|_| Fim::Tentar)?;
    let ola = ouvir(&mut ws).await?;
    let mut d = json!({"rpcVersion": 1, "eventSubscriptions": AVISOS});
    let prova = &ola["d"]["authentication"];
    if let (Some(sal), Some(desafio)) = (prova["salt"].as_str(), prova["challenge"].as_str()) {
        if config.senha.is_empty() {
            return Err(Fim::Parar(PEDE_SENHA));
        }
        d["authentication"] = json!(resposta(&config.senha, sal, desafio));
    }
    mandar(&mut ws, 1, d).await?;
    // Só chega resposta se a senha serviu.
    ouvir(&mut ws).await?;
    Ok(ws)
}

async fn conversar(
    config: &config::Obs,
    comandos: &Sender<Comando>,
    pedidos: &mut Receiver<Pedido>,
) -> Fim {
    let entrou = timeout(DEMORA, entrar(config)).await;
    let mut ws = match entrou.unwrap_or(Err(Fim::Tentar)) {
        Ok(ws) => ws,
        Err(fim) => return fim,
    };
    let mut leitor = Leitor::default();
    match leitor.seguir(&mut ws, comandos, pedidos).await {
        Err(fim) => fim,
        Ok(()) => Fim::Tentar,
    }
}

#[derive(Default)]
struct Leitor {
    agora: Situacao,
    /// Cenas pedidas que ainda não responderam.
    faltam: usize,
    /// Fontes que ainda não disseram se têm som, e as que têm.
    faltam_sons: usize,
    sons: Vec<Som>,
    criando: Vec<Navegador>,
    /// Links que já estão ligados ao app e não precisam recarregar.
    abertos: Vec<String>,
}

impl Leitor {
    async fn seguir(
        &mut self,
        ws: &mut Conversa,
        comandos: &Sender<Comando>,
        pedidos: &mut Receiver<Pedido>,
    ) -> Result<(), Fim> {
        let mut reler = Some(Instant::now());
        loop {
            let hora = reler.unwrap_or_else(Instant::now);
            tokio::select! {
                () = sleep_until(hora), if reler.is_some() => {
                    reler = None;
                    pedir(ws, "GetSceneList", "cenas", json!({})).await?;
                    pedir(ws, "GetInputList", "entradas", json!({})).await?;
                    pedir(ws, "GetRecordStatus", "gravando", json!({})).await?;
                    pedir(ws, "GetReplayBufferStatus", "buffer", json!({})).await?;
                }
                pedido = pedidos.recv() => match pedido {
                    Some(Pedido::Ler) => reler = Some(Instant::now()),
                    Some(Pedido::Cena(cena)) => {
                        let dados = json!({"sceneName": cena});
                        pedir(ws, "SetCurrentProgramScene", "", dados).await?;
                    }
                    Some(Pedido::Fonte { cena, id, visivel }) => {
                        let dados = json!({
                            "sceneName": cena, "sceneItemId": id, "sceneItemEnabled": visivel,
                        });
                        pedir(ws, "SetSceneItemEnabled", "", dados).await?;
                    }
                    Some(Pedido::Criar(fonte)) => {
                        let dados = json!({"inputName": fonte.nome});
                        let id = format!("existe:{}", fonte.nome);
                        self.criando.retain(|f| f.nome != fonte.nome);
                        self.criando.push(fonte);
                        pedir(ws, "GetInputSettings", &id, dados).await?;
                    }
                    Some(Pedido::RecarregarParadas(abertos)) => {
                        self.abertos = abertos;
                        let dados = json!({"inputKind": NAVEGADOR});
                        pedir(ws, "GetInputList", "paradas", dados).await?;
                    }
                    Some(Pedido::Recarregar) => {
                        let dados = json!({"inputKind": NAVEGADOR});
                        pedir(ws, "GetInputList", "navegadores", dados).await?;
                    }
                    Some(Pedido::Replay) => {
                        pedir(ws, "SaveReplayBuffer", "replay", json!({})).await?;
                    }
                    Some(Pedido::Gravar) => {
                        pedir(ws, "ToggleRecord", "gravar", json!({})).await?;
                    }
                    Some(Pedido::Mudo(fonte)) => {
                        let dados = json!({"inputName": fonte});
                        pedir(ws, "ToggleInputMute", "mudo", dados).await?;
                    }
                    None => return Ok(()),
                },
                lido = ouvir(ws) => {
                    let lido = lido?;
                    let d = &lido["d"];
                    let contar = match lido["op"].as_u64() {
                        Some(5) => match self.aviso(&d["eventType"], &d["eventData"]) {
                            Aviso::Contar => true,
                            Aviso::Reler => {
                                reler = Some(Instant::now() + JUNTAR);
                                false
                            }
                            Aviso::Nada => false,
                        },
                        Some(7) => {
                            for cena in self.respondeu(d) {
                                let id = format!("itens:{cena}");
                                let dados = json!({"sceneName": cena});
                                pedir(ws, "GetSceneItemList", &id, dados).await?;
                            }
                            for (tipo, id, dados) in self.continuar(d) {
                                pedir(ws, tipo, &id, dados).await?;
                            }
                            let falhou = self.falhou(d);
                            let sons = eh_som(d) && self.faltam_sons == 0;
                            falhou || (self.faltam == 0 && (sons || cenas_lidas(d)))
                        }
                        _ => false,
                    };
                    if contar {
                        let _ = comandos.send(Comando::Obs(self.agora.clone())).await;
                        self.agora.mensagem.clear();
                    }
                }
            }
        }
    }

    fn aviso(&mut self, tipo: &Value, dados: &Value) -> Aviso {
        let cena = dados["sceneName"].as_str().unwrap_or_default();
        match tipo.as_str().unwrap_or_default() {
            "CurrentProgramSceneChanged" => {
                cena.clone_into(&mut self.agora.cena);
                Aviso::Contar
            }
            "SceneItemEnableStateChanged" => {
                let id = dados["sceneItemId"].as_i64();
                let cena = self.agora.cenas.iter_mut().find(|c| c.nome == cena);
                let fonte = cena.and_then(|c| c.fontes.iter_mut().find(|f| Some(f.id) == id));
                let Some(fonte) = fonte else {
                    return Aviso::Nada;
                };
                fonte.visivel = dados["sceneItemEnabled"].as_bool().unwrap_or(true);
                Aviso::Contar
            }
            "InputMuteStateChanged" => {
                let mudo = dados["inputMuted"] == true;
                let mut sons = self.agora.sons.iter_mut();
                match sons.find(|s| dados["inputName"] == s.nome.as_str()) {
                    Some(som) => {
                        som.mudo = mudo;
                        Aviso::Contar
                    }
                    None => Aviso::Nada,
                }
            }
            "RecordStateChanged" => {
                self.agora.gravando = dados["outputActive"] == true;
                Aviso::Contar
            }
            "ReplayBufferStateChanged" => {
                self.agora.replay = dados["outputActive"] == true;
                Aviso::Contar
            }
            "InputCreated" | "InputRemoved" | "InputNameChanged" => Aviso::Reler,
            "SceneCreated" | "SceneRemoved" | "SceneNameChanged" | "SceneListChanged"
            | "SceneItemCreated" | "SceneItemRemoved" => Aviso::Reler,
            _ => Aviso::Nada,
        }
    }

    /// O próximo passo de criar uma fonte ou de recarregar as que existem.
    fn continuar(&mut self, d: &Value) -> Vec<(&'static str, String, Value)> {
        let id = d["requestId"].as_str().unwrap_or_default();
        let deu = d["requestStatus"]["result"] == true;
        let dados = &d["responseData"];
        if let Some(nome) = id.strip_prefix("existe:") {
            let Some(i) = self.criando.iter().position(|f| f.nome == nome) else {
                return Vec::new();
            };
            let fonte = self.criando.remove(i);
            let cena = &self.agora.cena;
            if !deu {
                let novo = json!({
                    "sceneName": cena, "inputName": nome, "inputKind": NAVEGADOR,
                    "inputSettings": fonte.ajustes(),
                });
                return vec![("CreateInput", "criar".into(), novo)];
            }
            if dados["inputKind"] != NAVEGADOR {
                self.agora.mensagem = format!("Já existe no OBS outra fonte chamada \"{nome}\".");
                return Vec::new();
            }
            let ajuste = json!({"inputName": nome, "inputSettings": fonte.ajustes()});
            let mut passos = vec![("SetInputSettings", "criar".into(), ajuste)];
            let nesta = self.agora.cenas.iter().find(|c| c.nome == *cena);
            if !nesta.is_some_and(|c| c.fontes.iter().any(|f| f.nome == nome)) {
                let item = json!({"sceneName": cena, "sourceName": nome});
                passos.push(("CreateSceneItem", "criar".into(), item));
            }
            return passos;
        }
        if id == "entradas" {
            let fontes = dados["inputs"].as_array().into_iter().flatten();
            let nomes: Vec<&str> = fontes.filter_map(|f| f["inputName"].as_str()).collect();
            self.faltam_sons = nomes.len();
            self.sons.clear();
            let ver = |nome: &&str| {
                (
                    "GetInputMute",
                    format!("som:{nome}"),
                    json!({"inputName": nome}),
                )
            };
            return nomes.iter().map(ver).collect();
        }
        // O OBS recusa o pedido quando a fonte não tem som.
        if let Some(nome) = id.strip_prefix("som:") {
            self.faltam_sons = self.faltam_sons.saturating_sub(1);
            if deu {
                self.sons.push(Som {
                    nome: nome.into(),
                    mudo: dados["inputMuted"] == true,
                });
            }
            if self.faltam_sons == 0 {
                self.agora.sons = std::mem::take(&mut self.sons);
            }
        }
        if id == "gravando" {
            self.agora.gravando = dados["outputActive"] == true;
        }
        if id == "buffer" {
            self.agora.replay = dados["outputActive"] == true;
        }
        if id == "navegadores" || id == "paradas" {
            let para = if id == "paradas" { "parada" } else { "ver" };
            let fontes = dados["inputs"].as_array().into_iter().flatten();
            let nomes = fontes.filter_map(|f| f["inputName"].as_str());
            let ver = |nome| {
                (
                    "GetInputSettings",
                    format!("{para}:{nome}"),
                    json!({"inputName": nome}),
                )
            };
            return nomes.map(ver).collect();
        }
        if let Some(nome) = id.strip_prefix("parada:") {
            let endereco = dados["inputSettings"]["url"].as_str().unwrap_or_default();
            let alvo = crate::servidor::alvo_do_endereco(endereco);
            if alvo.is_some_and(|a| !self.abertos.contains(&a)) {
                let botao = json!({"inputName": nome, "propertyName": "refreshnocache"});
                return vec![("PressInputPropertiesButton", "parado".into(), botao)];
            }
        }
        if let Some(nome) = id.strip_prefix("ver:") {
            let endereco = dados["inputSettings"]["url"].as_str().unwrap_or_default();
            if crate::servidor::link_nosso(endereco) {
                let botao = json!({"inputName": nome, "propertyName": "refreshnocache"});
                return vec![("PressInputPropertiesButton", "criar".into(), botao)];
            }
        }
        Vec::new()
    }

    /// Conta à pessoa o pedido que o OBS não fez.
    fn falhou(&mut self, d: &Value) -> bool {
        if d["requestStatus"]["result"] == false {
            self.agora.mensagem = match d["requestId"].as_str().unwrap_or_default() {
                "replay" => "O replay não salvou. No OBS, ligue o buffer de replay e inicie ele.",
                "gravar" => "O OBS não começou nem parou a gravação.",
                "mudo" => "O OBS não achou essa fonte de som.",
                "criar" => "O OBS não aceitou a fonte.",
                _ => "",
            }
            .into();
        }
        !self.agora.mensagem.is_empty()
    }

    /// Guarda a resposta e devolve as cenas de que falta pedir as fontes.
    fn respondeu(&mut self, d: &Value) -> Vec<String> {
        let id = d["requestId"].as_str().unwrap_or_default();
        let dados = &d["responseData"];
        let lista = |v: &Value| v.as_array().cloned().unwrap_or_default();
        let texto = |v: &Value| v.as_str().unwrap_or_default().to_owned();
        if id == "cenas" {
            let mut nomes: Vec<String> = lista(&dados["scenes"])
                .iter()
                .map(|c| texto(&c["sceneName"]))
                .collect();
            // O OBS conta de baixo para cima.
            nomes.reverse();
            self.agora = Situacao {
                estado: Estado::Ligado,
                mensagem: String::new(),
                cena: texto(&dados["currentProgramSceneName"]),
                cenas: nomes
                    .iter()
                    .map(|nome| Cena {
                        nome: nome.clone(),
                        fontes: Vec::new(),
                    })
                    .collect(),
                ..std::mem::take(&mut self.agora)
            };
            self.faltam = nomes.len();
            return nomes;
        }
        if let Some(nome) = id.strip_prefix("itens:") {
            self.faltam = self.faltam.saturating_sub(1);
            let itens = lista(&dados["sceneItems"]);
            let fontes = itens.iter().rev().map(|i| Fonte {
                id: i["sceneItemId"].as_i64().unwrap_or_default(),
                nome: texto(&i["sourceName"]),
                visivel: i["sceneItemEnabled"].as_bool().unwrap_or(true),
            });
            if let Some(cena) = self.agora.cenas.iter_mut().find(|c| c.nome == nome) {
                cena.fontes = fontes.collect();
            }
        }
        Vec::new()
    }
}

fn cenas_lidas(d: &Value) -> bool {
    let id = d["requestId"].as_str().unwrap_or_default();
    matches!(id, "cenas" | "gravando" | "buffer") || id.starts_with("itens:")
}

fn eh_som(d: &Value) -> bool {
    let id = d["requestId"].as_str().unwrap_or_default();
    id == "entradas" || id.starts_with("som:")
}

enum Aviso {
    Contar,
    Reler,
    Nada,
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Os valores são os do exemplo da documentação do obs-websocket.
    #[test]
    fn senha_e_endereco() {
        let sal = "lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=";
        let desafio = "+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY=";
        assert_eq!(
            resposta("supersecretpassword", sal, desafio),
            "1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4="
        );
        assert_eq!(endereco(" "), "ws://127.0.0.1:4455");
        assert_eq!(endereco("ws://10.0.0.2:5000/"), "ws://10.0.0.2:5000");
        assert_eq!(endereco("localhost"), "ws://localhost:4455");
    }
}
