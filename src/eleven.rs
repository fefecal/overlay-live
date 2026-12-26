//! Vozes da ElevenLabs, com a conta de quem usa. O app só conversa com ela
//! depois que a pessoa cola a chave, que fica na configuração.

use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use reqwest::{Client, RequestBuilder};
use serde::Serialize;
use serde_json::{Value, json};
use tokio::runtime::Handle;
use tokio::sync::mpsc::Sender;

use crate::config;
use crate::falas::Jeito;
use crate::jeitos;
use crate::nucleo::Comando;
use crate::risada;
use crate::voz::Instalada;

const SITE: &str = "https://api.elevenlabs.io";
/// Um pouco menos do que a fila espera por uma fala.
const DEMORA: Duration = Duration::from_secs(10);
const TAXA: u32 = 24_000;
const MAX_VOZES: usize = 60;
const MAX_LETRAS: usize = 400;
/// Do melhor para o mais antigo: vale o primeiro que a conta oferecer.
const EXPRESSIVOS: [&str; 3] = ["eleven_v4", "eleven_v3", "eleven_multilingual_v2"];
/// Gastam a metade.
const ECONOMICOS: [&str; 2] = ["eleven_v4_turbo", "eleven_flash_v2_5"];
/// Os que obedecem ordens no texto, como rir e sussurrar.
const OBEDECEM: [&str; 2] = ["eleven_v4", "eleven_v3"];

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Desligado,
    Conectando,
    Ligado,
    Erro,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    pub mensagem: String,
    pub vozes: usize,
    /// Letras já usadas no mês e o limite do plano; zero quando a conta não diz.
    pub usadas: u64,
    pub limite: u64,
}

#[derive(Clone, Default)]
struct Conta {
    chave: String,
    modelo: String,
    vozes: Vec<(Instalada, String)>,
}

#[derive(Clone)]
pub struct Eleven {
    conta: Arc<Mutex<Conta>>,
    cliente: Client,
    /// As falas são feitas numa linha própria, fora do laço do app.
    laco: Handle,
}

impl Eleven {
    pub fn nova() -> Self {
        Self {
            conta: Arc::default(),
            cliente: Client::builder()
                .timeout(DEMORA)
                .build()
                .unwrap_or_default(),
            laco: Handle::current(),
        }
    }

    fn conta(&self) -> Conta {
        let conta = self.conta.lock();
        conta.unwrap_or_else(PoisonError::into_inner).clone()
    }

    fn guardar(&self, conta: Conta) {
        *self.conta.lock().unwrap_or_else(PoisonError::into_inner) = conta;
    }

    pub fn desligar(&self) {
        self.guardar(Conta::default());
    }

    pub fn vozes(&self) -> Vec<Instalada> {
        self.conta().vozes.into_iter().map(|v| v.0).collect()
    }

    /// Lê os modelos e as vozes da conta, e conta ao motor como foi.
    pub async fn ligar(self, config: config::Elevenlabs, comandos: Sender<Comando>) {
        let situacao = match self.ler_conta(&config).await {
            Ok((conta, situacao)) => {
                self.guardar(conta);
                situacao
            }
            Err(mensagem) => {
                self.desligar();
                Situacao {
                    estado: Estado::Erro,
                    mensagem,
                    ..Default::default()
                }
            }
        };
        let _ = comandos.send(Comando::Eleven(situacao)).await;
    }

    async fn ler_conta(&self, config: &config::Elevenlabs) -> Result<(Conta, Situacao), String> {
        if config.chave.is_empty() {
            return Err("cole a chave da sua conta".into());
        }
        let pedir = |caminho: &str| {
            let pedido = self.cliente.get(format!("{}{caminho}", site()));
            ler(pedido.header("xi-api-key", &config.chave))
        };
        let (vozes, modelos, plano) = tokio::join!(
            pedir("/v1/voices"),
            pedir("/v1/models"),
            pedir("/v1/user/subscription")
        );
        let vozes = as_vozes(&vozes?);
        if vozes.is_empty() {
            return Err("a sua conta não tem nenhuma voz".into());
        }
        // Uma chave limitada pode não deixar ver os modelos nem o plano.
        let modelos = modelos.unwrap_or_default();
        let modelo = escolher_modelo(&modelos, config.economico);
        let plano = plano.unwrap_or_default();
        let situacao = Situacao {
            estado: Estado::Ligado,
            mensagem: String::new(),
            vozes: vozes.len(),
            usadas: plano["character_count"].as_u64().unwrap_or(0),
            limite: plano["character_limit"].as_u64().unwrap_or(0),
        };
        let conta = Conta {
            chave: config.chave.clone(),
            modelo: modelo.into(),
            vozes,
        };
        Ok((conta, situacao))
    }

    /// Se a voz obedece, a risada e o jeito de falar vão escritos no texto.
    pub fn obedece(&self) -> bool {
        OBEDECEM.contains(&self.conta().modelo.as_str())
    }

    /// Não pode ser chamada dentro do laço do app: espera a resposta parada.
    pub fn falar(&self, texto: &str, voz: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
        let conta = self.conta();
        let id = conta.vozes.iter().find(|v| v.0.nome == voz);
        let id = &id
            .ok_or("essa voz não está mais na sua conta da ElevenLabs")?
            .1;
        let limpo: String = texto.chars().take(MAX_LETRAS).collect();
        let limpo = match OBEDECEM.contains(&conta.modelo.as_str()) {
            true => jeitos::para_eleven(&limpo),
            false => limpo.replace(['[', ']', '<', '>'], " "),
        };
        let mut corpo = json!({
            "text": limpo,
            "model_id": conta.modelo,
            "voice_settings": {"speed": jeito.velocidade.clamp(0.7, 1.2)},
        });
        if conta.modelo != "eleven_multilingual_v2" {
            corpo["language_code"] = json!("pt");
        }
        let endereco = format!("{}/v1/text-to-speech/{id}?output_format=pcm_{TAXA}", site());
        let pedido = self
            .cliente
            .post(endereco)
            .header("xi-api-key", conta.chave);
        let pedido = pedido.header("Content-Type", "application/json");
        let som = self
            .laco
            .block_on(responder(pedido.body(corpo.to_string())))?;
        if som.len() < 200 {
            return Err("a ElevenLabs não mandou o áudio".into());
        }
        let som: Vec<i16> = som
            .chunks_exact(2)
            .map(|p| i16::from_le_bytes([p[0], p[1]]))
            .collect();
        Ok(risada::gravar(&som, TAXA, 1))
    }
}

async fn ler(pedido: RequestBuilder) -> Result<Value, String> {
    let corpo = responder(pedido).await?;
    serde_json::from_slice(&corpo).map_err(|_| "a ElevenLabs respondeu algo estranho".into())
}

async fn responder(pedido: RequestBuilder) -> Result<Vec<u8>, String> {
    let sem_rede = |_| "não consegui falar com a ElevenLabs: veja a internet".to_owned();
    let resposta = pedido.send().await.map_err(sem_rede)?;
    let numero = resposta.status().as_u16();
    let corpo = resposta.bytes().await.map_err(sem_rede)?;
    if (200..300).contains(&numero) {
        return Ok(corpo.into());
    }
    let erro: Value = serde_json::from_slice(&corpo).unwrap_or_default();
    let codigo = erro["detail"]["status"].as_str().unwrap_or_default();
    Err(em_portugues(numero, codigo))
}

fn em_portugues(numero: u16, codigo: &str) -> String {
    match (numero, codigo) {
        (_, "quota_exceeded") => "as letras do mês acabaram na sua conta da ElevenLabs".into(),
        (_, "missing_permissions") => {
            "essa chave não tem permissão: ligue Text to Speech e Voices ao criar a chave".into()
        }
        (401, _) => "a ElevenLabs não aceitou essa chave".into(),
        (402 | 403, _) => "o seu plano da ElevenLabs não deixa usar essa voz".into(),
        (429, _) => "a ElevenLabs está recebendo falas demais: a próxima tenta de novo".into(),
        _ => format!("a ElevenLabs não respondeu direito ({numero})"),
    }
}

fn as_vozes(resposta: &Value) -> Vec<(Instalada, String)> {
    let vozes = resposta["voices"].as_array().into_iter().flatten();
    let uma = |v: &Value| {
        // O id vira parte de um endereço.
        let id = v["voice_id"].as_str()?;
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
            return None;
        }
        let voz = Instalada {
            nome: format!("ElevenLabs {}", v["name"].as_str()?.trim()),
            lingua: "pt-BR".into(),
            genero: match v["labels"]["gender"].as_str() {
                Some("female") => "f",
                Some("male") => "m",
                _ => "",
            },
            ia: false,
            conta: true,
        };
        Some((voz, id.to_owned()))
    };
    vozes.filter_map(uma).take(MAX_VOZES).collect()
}

fn escolher_modelo(modelos: &Value, economico: bool) -> &'static str {
    let tem = |id: &&&str| {
        let mut l = modelos.as_array().into_iter().flatten();
        l.any(|m| m["model_id"] == **id && m["can_do_text_to_speech"] != false)
    };
    let (lista, padrao): (&[&'static str], _) = match economico {
        true => (&ECONOMICOS, "eleven_flash_v2_5"),
        false => (&EXPRESSIVOS, "eleven_v3"),
    };
    lista.iter().find(tem).copied().unwrap_or(padrao)
}

/// Fora do Windows os testes usam um servidor deles.
#[cfg(not(windows))]
fn site() -> String {
    std::env::var("OVERLAY_LIVE_SITES_FALSOS").unwrap_or_else(|_| SITE.into())
}

#[cfg(windows)]
fn site() -> &'static str {
    SITE
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn usa_o_melhor_modelo_que_a_conta_tem() {
        let conta = json!([{"model_id": "eleven_v3", "can_do_text_to_speech": true},
            {"model_id": "eleven_v4", "can_do_text_to_speech": false},
            {"model_id": "eleven_v4_turbo"}]);
        assert_eq!(escolher_modelo(&conta, false), "eleven_v3");
        assert_eq!(escolher_modelo(&conta, true), "eleven_v4_turbo");
        assert_eq!(escolher_modelo(&Value::Null, true), "eleven_flash_v2_5");
    }

    #[test]
    fn id_de_voz_estranho_nao_vira_endereco() {
        let r = json!({"voices": [{"voice_id": "../x", "name": "A"},
            {"voice_id": "Ab12", "name": " Sarah ", "labels": {"gender": "female"}}]});
        let v = as_vozes(&r);
        assert_eq!(v.len(), 1);
        assert_eq!(
            (v[0].0.nome.as_str(), v[0].0.genero),
            ("ElevenLabs Sarah", "f")
        );
    }
}
