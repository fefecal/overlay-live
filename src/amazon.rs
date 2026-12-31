//! Vozes da Amazon Polly, com a conta de quem usa. Nada vem no app: a pessoa
//! cola a chave dela, que fica protegida pelo Windows e não volta ao painel.

use std::path::Path;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use reqwest::{Client, Method};
use serde::Serialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use tokio::runtime::Handle;
use tokio::sync::mpsc::Sender;

use crate::eleven::Estado;
use crate::falas::Jeito;
use crate::livepix::Conta;
use crate::nucleo::Comando;
use crate::risada;
use crate::voz::Instalada;
use crate::vozia::mudar_taxa;

pub const ARQUIVO: &str = "amazon.json";
/// São Paulo: a mais perto, e tem as vozes brasileiras.
const REGIAO: &str = "sa-east-1";
/// Um pouco menos do que a fila espera por uma fala.
const DEMORA: Duration = Duration::from_secs(10);
/// O máximo que a Polly dá em som sem compressão.
const TAXA: u32 = 16_000;
const MAX_LETRAS: usize = 400;

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    pub mensagem: String,
    pub tem_conta: bool,
    pub vozes: usize,
}

struct UmaVoz {
    ficha: Instalada,
    id: String,
    motor: &'static str,
}

#[derive(Default)]
struct Ligada {
    conta: Option<Conta>,
    vozes: Vec<UmaVoz>,
}

#[derive(Clone)]
pub struct Amazon {
    ligada: Arc<Mutex<Ligada>>,
    cliente: Client,
    laco: Handle,
}

pub fn e_dela(voz: &str) -> bool {
    voz.starts_with("Amazon ")
}

pub fn ler(pasta: &Path) -> Option<Conta> {
    Conta::ler_de(pasta, ARQUIVO)
}

/// O par que o site da Amazon mostra: "Access key ID" e "Secret access key".
pub fn colada(dados: &Value) -> Result<Conta, String> {
    let campo = |nome: &str| dados[nome].as_str().unwrap_or_default().trim().to_owned();
    let conta = Conta {
        cliente: campo("cliente"),
        segredo: campo("segredo"),
    };
    let id = &conta.cliente;
    if !(16..=128).contains(&id.len()) || !id.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Err("cole a chave de acesso (Access key ID) que a Amazon mostrou".into());
    }
    if conta.segredo.len() < 20 || !conta.segredo.chars().all(|c| c.is_ascii_graphic()) {
        return Err("cole a chave secreta (Secret access key) que a Amazon mostrou".into());
    }
    Ok(conta)
}

impl Amazon {
    pub fn nova() -> Self {
        Self {
            ligada: Arc::default(),
            cliente: Client::builder().timeout(DEMORA).build().unwrap_or_default(),
            laco: Handle::current(),
        }
    }

    fn por(&self, nova: Ligada) {
        *self.ligada.lock().unwrap_or_else(PoisonError::into_inner) = nova;
    }

    pub fn desligar(&self) {
        self.por(Ligada::default());
    }

    pub fn vozes(&self) -> Vec<Instalada> {
        let ligada = self.ligada.lock().unwrap_or_else(PoisonError::into_inner);
        ligada.vozes.iter().map(|v| v.ficha.clone()).collect()
    }

    /// Lê as vozes brasileiras da conta e conta ao motor como foi.
    pub async fn ligar(self, conta: Conta, comandos: Sender<Comando>) {
        let lidas = self.pedir(&conta, Method::GET, "/v1/voices", "LanguageCode=pt-BR", String::new()).await;
        let vozes = lidas.and_then(|corpo| {
            let vozes = as_vozes(&serde_json::from_slice(&corpo).unwrap_or_default());
            if vozes.is_empty() { Err("a Amazon não mostrou nenhuma voz brasileira".into()) } else { Ok(vozes) }
        });
        let mut situacao = Situacao {
            tem_conta: true,
            ..Default::default()
        };
        match vozes {
            Ok(vozes) => {
                situacao.estado = Estado::Ligado;
                situacao.vozes = vozes.len();
                self.por(Ligada {
                    conta: Some(conta),
                    vozes,
                });
            }
            Err(erro) => {
                situacao.estado = Estado::Erro;
                situacao.mensagem = erro;
                self.desligar();
            }
        }
        let _ = comandos.send(Comando::Amazon(situacao)).await;
    }

    /// Chamada da linha das falas, que pode esperar.
    pub fn falar(&self, texto: &str, voz: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
        let (conta, id, motor) = {
            let ligada = self.ligada.lock().unwrap_or_else(PoisonError::into_inner);
            let achou = ligada.vozes.iter().find(|v| v.ficha.nome == voz);
            let v = achou.ok_or("a conta da Amazon não está ligada")?;
            let conta = ligada.conta.clone().ok_or("a conta da Amazon não está ligada")?;
            (conta, v.id.clone(), v.motor)
        };
        // O tom vem de tocar mais rápido, e a fala compensa.
        let tom = 2_f64.powf((jeito.tom.clamp(0.0, 2.0) - 1.0) * 0.4);
        let velocidade = (jeito.velocidade.clamp(0.5, 3.0) / tom * 100.0).clamp(20.0, 200.0);
        let corpo = json!({
            "Engine": motor, "LanguageCode": "pt-BR", "OutputFormat": "pcm",
            "SampleRate": TAXA.to_string(), "TextType": "ssml", "VoiceId": id,
            "Text": format!("<speak><prosody rate=\"{velocidade:.0}%\">{}</prosody></speak>", escapado(texto)),
        });
        let som = self.laco.block_on(self.pedir(&conta, Method::POST, "/v1/speech", "", corpo.to_string()))?;
        let amostras: Vec<i16> = som.chunks_exact(2).map(|p| i16::from_le_bytes([p[0], p[1]])).collect();
        if amostras.is_empty() {
            return Err("a Amazon não mandou o áudio".into());
        }
        let mut wav = risada::gravar(&amostras, TAXA, 1);
        mudar_taxa(&mut wav, tom);
        Ok(wav)
    }

    async fn pedir(&self, conta: &Conta, metodo: Method, caminho: &str, busca: &str, corpo: String) -> Result<Vec<u8>, String> {
        let segundos = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs());
        let hora = hora_da_amazon(segundos);
        let oficial = format!("polly.{REGIAO}.amazonaws.com");
        let autorizacao = assinar(conta, metodo.as_str(), &oficial, caminho, busca, &corpo, &hora);
        let mut endereco = format!("{}{caminho}", site(&oficial));
        if !busca.is_empty() {
            endereco += &format!("?{busca}");
        }
        let pedido = self
            .cliente
            .request(metodo, endereco)
            .header("Host", oficial)
            .header("Content-Type", "application/json")
            .header("X-Amz-Date", hora)
            .header("Authorization", autorizacao)
            .body(corpo);
        let resposta = pedido.send().await.map_err(|_| "a Amazon não respondeu: veja a internet")?;
        let (certo, codigo) = (resposta.status().is_success(), resposta.status().as_u16());
        let tipo = resposta.headers().get("x-amzn-errortype");
        let tipo = tipo.and_then(|t| t.to_str().ok()).unwrap_or_default().to_owned();
        let corpo = resposta.bytes().await.map_err(|_| "a resposta da Amazon veio cortada")?;
        if certo {
            return Ok(corpo.to_vec());
        }
        let texto = String::from_utf8_lossy(&corpo);
        Err(motivo(codigo, &format!("{tipo} {texto}")))
    }
}

fn motivo(codigo: u16, texto: &str) -> String {
    let tem = |t: &str| texto.contains(t);
    if tem("Signature expired") || tem("not yet current") {
        "a hora do Windows está errada: acerte o relógio e tente de novo".into()
    } else if tem("InvalidSignature") {
        "a chave secreta não confere com a chave de acesso".into()
    } else if tem("UnrecognizedClient") || tem("InvalidClientTokenId") {
        "a Amazon não reconheceu essa chave de acesso".into()
    } else if tem("AccessDenied") || tem("not authorized") {
        "essa chave não tem permissão para a voz: junte AmazonPollyReadOnlyAccess a ela".into()
    } else if codigo == 429 || tem("Throttling") {
        "a Amazon pediu para esperar um pouco".into()
    } else if tem("SubscriptionRequired") || tem("OptInRequired") {
        "a sua conta da Amazon ainda não está liberada: termine o cadastro por lá".into()
    } else {
        format!("a Amazon recusou o pedido ({codigo})")
    }
}

/// Uma linha por voz e por qualidade que a Amazon oferece no plano comum.
fn as_vozes(lidas: &Value) -> Vec<UmaVoz> {
    let mut vozes = Vec::new();
    for v in lidas["Voices"].as_array().into_iter().flatten() {
        let (Some(id), Some(nome)) = (v["Id"].as_str(), v["Name"].as_str()) else {
            continue;
        };
        let tem = |motor: &str| v["SupportedEngines"].as_array().is_some_and(|l| l.iter().any(|m| m == motor));
        for (motor, sobra) in [("standard", ""), ("neural", " neural")] {
            if tem(motor) {
                vozes.push(UmaVoz {
                    ficha: Instalada {
                        nome: format!("Amazon {nome}{sobra}"),
                        lingua: "pt-BR".into(),
                        genero: if v["Gender"] == "Male" { "m" } else { "f" },
                        ia: false,
                        conta: true,
                    },
                    id: id.to_owned(),
                    motor,
                });
            }
        }
    }
    vozes.sort_by_key(|v| !v.ficha.nome.contains("Vit"));
    vozes
}

fn escapado(texto: &str) -> String {
    let texto: String = texto.chars().filter(|c| !c.is_control()).take(MAX_LETRAS).collect();
    texto.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

// ---- a assinatura que a Amazon exige em cada pedido (Signature Version 4) ----

fn em_hexa(dados: &[u8]) -> String {
    dados.iter().map(|b| format!("{b:02x}")).collect()
}

fn hmac(chave: &[u8], dados: &[u8]) -> Vec<u8> {
    let mut bloco = [0_u8; 64];
    if chave.len() > 64 {
        bloco[..32].copy_from_slice(&Sha256::digest(chave));
    } else {
        bloco[..chave.len()].copy_from_slice(chave);
    }
    let com = |x: u8, dados: &[u8]| {
        let mut conta = Sha256::new();
        conta.update(bloco.map(|b| b ^ x));
        conta.update(dados);
        conta.finalize().to_vec()
    };
    com(0x5c, &com(0x36, dados))
}

fn chave_do_dia(segredo: &str, dia: &str, regiao: &str, servico: &str) -> Vec<u8> {
    let partes = [dia, regiao, servico, "aws4_request"];
    let inicio = format!("AWS4{segredo}").into_bytes();
    partes.iter().fold(inicio, |chave, p| hmac(&chave, p.as_bytes()))
}

fn assinar(conta: &Conta, metodo: &str, host: &str, caminho: &str, busca: &str, corpo: &str, hora: &str) -> String {
    let dia = &hora[..8];
    let nomes = "content-type;host;x-amz-date";
    let pedido = format!(
        "{metodo}\n{caminho}\n{busca}\ncontent-type:application/json\nhost:{host}\nx-amz-date:{hora}\n\n{nomes}\n{}",
        em_hexa(&Sha256::digest(corpo))
    );
    let escopo = format!("{dia}/{REGIAO}/polly/aws4_request");
    let texto = format!("AWS4-HMAC-SHA256\n{hora}\n{escopo}\n{}", em_hexa(&Sha256::digest(pedido)));
    let assinatura = em_hexa(&hmac(&chave_do_dia(&conta.segredo, dia, REGIAO, "polly"), texto.as_bytes()));
    format!("AWS4-HMAC-SHA256 Credential={}/{escopo}, SignedHeaders={nomes}, Signature={assinatura}", conta.cliente)
}

/// Como `20150830T123600Z`.
fn hora_da_amazon(segundos: u64) -> String {
    let (dias, resto) = (segundos / 86_400, segundos % 86_400);
    // Calendário contado a partir de março, em eras de 400 anos.
    let z = dias + 719_468;
    let (era, dia_da_era) = (z / 146_097, z % 146_097);
    let ano = (dia_da_era - dia_da_era / 1_460 + dia_da_era / 36_524 - dia_da_era / 146_096) / 365;
    let dia_do_ano = dia_da_era - (365 * ano + ano / 4 - ano / 100);
    let m = (5 * dia_do_ano + 2) / 153;
    let dia = dia_do_ano - (153 * m + 2) / 5 + 1;
    let mes = if m < 10 { m + 3 } else { m - 9 };
    let ano = ano + era * 400 + u64::from(mes <= 2);
    format!("{ano:04}{mes:02}{dia:02}T{:02}{:02}{:02}Z", resto / 3_600, resto / 60 % 60, resto % 60)
}

#[cfg(windows)]
fn site(oficial: &str) -> String {
    format!("https://{oficial}")
}

/// Fora do Windows os testes usam um servidor deles.
#[cfg(not(windows))]
fn site(oficial: &str) -> String {
    std::env::var("OVERLAY_LIVE_AMAZON").unwrap_or_else(|_| format!("https://{oficial}"))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_assinatura_e_a_dos_exemplos_da_amazon() {
        let chave = chave_do_dia("wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", "20150830", "us-east-1", "iam");
        assert_eq!(em_hexa(&chave), "c4afb1cc5771d871763a393e44b703571b55cc28424d1a5e86da6ed3c154a4b9");
        assert_eq!(hora_da_amazon(1_440_938_160), "20150830T123600Z");
        assert_eq!(hora_da_amazon(1_709_210_096), "20240229T123456Z");
    }

    #[test]
    fn so_as_vozes_que_a_conta_tem() {
        let lidas = json!({"Voices": [
            {"Id": "Camila", "Name": "Camila", "Gender": "Female", "SupportedEngines": ["generative"]},
            {"Id": "Ricardo", "Name": "Ricardo", "Gender": "Male", "SupportedEngines": ["standard"]},
            {"Id": "Vitoria", "Name": "Vitória", "Gender": "Female", "SupportedEngines": ["neural", "standard"]},
        ]});
        let nomes: Vec<_> = as_vozes(&lidas).into_iter().map(|v| v.ficha.nome).collect();
        assert_eq!(nomes, ["Amazon Vitória", "Amazon Vitória neural", "Amazon Ricardo"]);
        assert_eq!(escapado("a <b> & c\n"), "a &lt;b&gt; &amp; c");
    }
}
