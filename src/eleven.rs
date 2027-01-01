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
const MAX_VOZES: usize = 300;
const MAX_LETRAS: usize = 400;
/// O que o painel pode pedir ao catálogo.
const FILTROS: [&str; 11] = [
    "search",
    "language",
    "accent",
    "gender",
    "age",
    "category",
    "use_cases",
    "sort",
    "page",
    "featured",
    "include_custom_rates",
];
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
    /// O nome do plano, como `free` ou `creator`; vazio se a chave não deixa ver.
    pub plano: String,
    /// Se o plano deixa clonar a voz; `None` se a conta não diz.
    pub clona: Option<bool>,
    /// Quando a conta volta a zero, em segundos desde 1970.
    pub renova: u64,
    /// O modelo que está falando e os que a conta oferece.
    pub modelo: String,
    pub modelos: Vec<Modelo>,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Modelo {
    pub id: String,
    pub nome: String,
    /// Créditos gastos por letra.
    pub custo: f64,
    /// Se entende risada e outras ordens no texto.
    pub obedece: bool,
}

#[derive(Clone, Default)]
struct Conta {
    config: config::Elevenlabs,
    chave: String,
    modelo: String,
    vozes: Vec<(Instalada, String)>,
    /// Os dados de cada voz da conta, para o catálogo.
    fichas: Vec<Value>,
    /// Plano grátis: as vozes do catálogo não falam pela API.
    gratis: bool,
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
        let lidas = vozes?;
        let vozes = as_vozes(&lidas);
        if vozes.is_empty() {
            return Err("a sua conta não tem nenhuma voz".into());
        }
        let fichas = as_minhas(&lidas);
        // Uma chave limitada pode não deixar ver os modelos nem o plano.
        let modelos = modelos.unwrap_or_default();
        let modelo = escolher_modelo(&modelos, &config.modelo, config.economico);
        let plano = plano.unwrap_or_default();
        let situacao = Situacao {
            estado: Estado::Ligado,
            mensagem: String::new(),
            vozes: vozes.len(),
            usadas: plano["character_count"].as_u64().unwrap_or(0),
            limite: plano["character_limit"].as_u64().unwrap_or(0),
            plano: plano["tier"].as_str().unwrap_or_default().to_owned(),
            clona: plano["can_use_instant_voice_cloning"].as_bool(),
            renova: plano["next_character_count_reset_unix"]
                .as_u64()
                .unwrap_or(0),
            modelo: modelo.clone(),
            modelos: os_modelos(&modelos),
        };
        let conta = Conta {
            config: config.clone(),
            chave: config.chave.clone(),
            modelo,
            vozes,
            fichas,
            gratis: plano["tier"] == "free",
        };
        Ok((conta, situacao))
    }

    /// Se o que mudou na configuração pede ler a conta de novo.
    pub fn precisa_ler(&self, config: &config::Elevenlabs) -> bool {
        let conta = self.conta();
        let atual = &conta.config;
        conta.chave.is_empty()
            || (&atual.chave, atual.economico, &atual.modelo)
                != (&config.chave, config.economico, &config.modelo)
    }

    /// Guarda o que muda só a próxima fala.
    pub fn ajustar(&self, config: &config::Elevenlabs) {
        let mut conta = self.conta.lock().unwrap_or_else(PoisonError::into_inner);
        conta.config = config.clone();
    }

    /// Quem assinou um plano agora não precisa colar a chave de novo: enquanto a
    /// conta consta como grátis, ela é lida outra vez antes de listar as vozes.
    pub async fn conferir_plano(&self, comandos: Sender<Comando>) {
        let conta = self.conta();
        if conta.gratis && !conta.chave.is_empty() {
            self.clone().ligar(conta.config, comandos).await;
        }
    }

    /// As vozes que já estão na conta, pelos filtros que a ficha permite. A
    /// língua fica de fora: as de fábrica vêm marcadas em inglês e falam várias.
    pub fn minhas(&self, filtros: &[(String, String)]) -> Vec<Value> {
        let conta = self.conta();
        let gratis = conta.gratis;
        conta
            .fichas
            .into_iter()
            .filter(|f| passa(f, filtros))
            .map(|f| com_uso(f, gratis))
            .collect()
    }

    /// Uma página do catálogo público da ElevenLabs.
    pub async fn catalogo(&self, filtros: &[(String, String)]) -> Result<Value, String> {
        let conta = self.conta();
        let (chave, gratis) = (conta.chave, conta.gratis);
        if chave.is_empty() {
            return Err("ligue a sua conta da ElevenLabs primeiro".into());
        }
        let aceitos: Vec<_> = filtros
            .iter()
            .filter(|(nome, valor)| FILTROS.contains(&nome.as_str()) && !valor.is_empty())
            .collect();
        let pedido = self.cliente.get(format!("{}/v1/shared-voices", site()));
        let resposta = ler(pedido
            .query(&[("page_size", "30")])
            .query(&aceitos)
            .header("xi-api-key", chave))
        .await?;
        let vozes: Vec<Value> = resposta["voices"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(da_biblioteca)
            .map(|f| com_uso(f, gratis))
            .collect();
        // No plano grátis nenhuma do catálogo fala pelo app: o painel diz isso
        // uma vez, em vez de em cada linha.
        Ok(json!({"vozes": vozes, "mais": resposta["has_more"] == true,
            "total": resposta["total_count"], "bloqueado": gratis}))
    }

    /// Põe uma voz do catálogo na conta, se ainda não estiver, e devolve o
    /// nome com que o app a chama.
    pub async fn usar(
        &self,
        dono: &str,
        id: &str,
        nome: &str,
        comandos: Sender<Comando>,
    ) -> Result<String, String> {
        let conta = self.conta();
        if let Some(voz) = conta.vozes.iter().find(|v| v.1 == id) {
            return Ok(voz.0.nome.clone());
        }
        if !id_bom(id) || !id_bom(dono) {
            return Err("essa voz não veio do catálogo".into());
        }
        let nome: String = nome.trim().chars().take(80).collect();
        let endereco = format!("{}/v1/voices/add/{dono}/{id}", site());
        let pedido = self
            .cliente
            .post(endereco)
            .header("xi-api-key", &conta.chave)
            .header("Content-Type", "application/json");
        let resposta = ler(pedido.body(json!({"new_name": nome}).to_string())).await?;
        let novo = resposta["voice_id"].as_str().unwrap_or(id).to_owned();
        self.clone().ligar(conta.config, comandos).await;
        let conta = self.conta();
        let voz = conta.vozes.iter().find(|v| v.1 == novo);
        voz.map(|v| v.0.nome.clone())
            .ok_or_else(|| "a voz entrou na conta, mas não apareceu: aperte Atualizar".into())
    }

    /// Faz um efeito sonoro a partir de uma descrição, em MP3.
    pub async fn efeito(&self, texto: &str, segundos: Option<f64>) -> Result<Vec<u8>, String> {
        let chave = self.conta().chave;
        if chave.is_empty() {
            return Err("ligue a sua conta da ElevenLabs primeiro".into());
        }
        let texto: String = texto.trim().chars().take(450).collect();
        if texto.is_empty() {
            return Err("descreva o som que você quer".into());
        }
        let mut corpo = json!({"text": texto, "model_id": "eleven_text_to_sound_v3"});
        if let Some(s) = segundos {
            corpo["duration_seconds"] = json!(s.clamp(0.5, 30.0));
        }
        let endereco = format!("{}/v1/sound-generation?output_format=mp3_44100_128", site());
        let pedido = self
            .cliente
            .post(endereco)
            .timeout(Duration::from_secs(60))
            .header("xi-api-key", chave)
            .header("Content-Type", "application/json");
        let som = responder(pedido.body(corpo.to_string())).await?;
        if som.len() < 200 {
            return Err("a ElevenLabs não mandou o áudio".into());
        }
        Ok(som)
    }

    /// Cria uma voz a partir de gravações. O painel monta o formulário com o
    /// nome e os arquivos, e ele segue como veio para a ElevenLabs.
    pub async fn clonar(
        &self,
        tipo: &str,
        formulario: Vec<u8>,
        comandos: Sender<Comando>,
    ) -> Result<Value, String> {
        let conta = self.conta();
        if conta.chave.is_empty() {
            return Err("ligue a sua conta da ElevenLabs primeiro".into());
        }
        if !tipo.starts_with("multipart/form-data") {
            return Err("faltam as gravações".into());
        }
        // Mandar as gravações demora mais do que uma fala.
        let pedido = self
            .cliente
            .post(format!("{}/v1/voices/add", site()))
            .timeout(Duration::from_secs(120))
            .header("xi-api-key", &conta.chave)
            .header("Content-Type", tipo);
        let resposta = ler(pedido.body(formulario)).await?;
        let id = resposta["voice_id"].as_str().unwrap_or_default().to_owned();
        self.clone().ligar(conta.config, comandos).await;
        let conta = self.conta();
        let voz = conta.vozes.iter().find(|v| v.1 == id);
        Ok(json!({"voz": voz.map(|v| v.0.nome.clone()),
            "verificar": resposta["requires_verification"] == true}))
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
        // Sem os dois, a ElevenLabs quase ignora a velocidade.
        corpo["voice_settings"]["stability"] = json!(conta.config.estabilidade.clamp(0.0, 1.0));
        corpo["voice_settings"]["similarity_boost"] =
            json!(conta.config.semelhanca.clamp(0.0, 1.0));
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
    let codigo = erro["detail"]["status"]
        .as_str()
        .or_else(|| erro["detail"]["code"].as_str())
        .unwrap_or_default();
    Err(em_portugues(numero, codigo))
}

fn em_portugues(numero: u16, codigo: &str) -> String {
    match (numero, codigo) {
        (_, "quota_exceeded") => "as letras do mês acabaram na sua conta da ElevenLabs".into(),
        (_, "missing_permissions") => {
            "essa chave não tem permissão: ligue Text to Speech, Voices (escrita), User e Sound Effects"
                .into()
        }
        (_, "voice_limit_reached") => {
            "a sua conta não aceita mais vozes: apague alguma no site da ElevenLabs".into()
        }
        (_, "can_not_use_instant_voice_cloning") => {
            "o seu plano da ElevenLabs não deixa clonar a voz".into()
        }
        (_, "paid_plan_required") => "essa voz do catálogo só fala com um plano pago".into(),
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
        if !id_bom(id) {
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
    let mut lista: Vec<(Instalada, String)> = vozes.filter_map(uma).take(MAX_VOZES).collect();
    // O app chama a voz pelo nome: dois iguais precisam ficar diferentes.
    for i in 1..lista.len() {
        let mut n = 2;
        let base = lista[i].0.nome.clone();
        while lista[..i].iter().any(|v| v.0.nome == lista[i].0.nome) {
            lista[i].0.nome = format!("{base} {n}");
            n += 1;
        }
    }
    lista
}

/// O id vira parte de um endereço.
fn id_bom(id: &str) -> bool {
    !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

/// Só endereços seguros vão para o painel.
fn endereco(v: &Value) -> &str {
    v.as_str()
        .filter(|u| u.starts_with("https://"))
        .unwrap_or_default()
}

fn as_minhas(resposta: &Value) -> Vec<Value> {
    let nomes = as_vozes(resposta);
    let vozes = resposta["voices"].as_array().into_iter().flatten();
    let uma = |v: &Value| {
        let id = v["voice_id"].as_str()?;
        let nome = &nomes.iter().find(|n| n.1 == id)?.0.nome;
        let l = &v["labels"];
        Some(json!({"id": id, "nome": nome.trim_start_matches("ElevenLabs "),
            "voz": nome, "previa": endereco(&v["preview_url"]), "genero": l["gender"],
            "idade": l["age"], "sotaque": l["accent"], "lingua": l["language"],
            "uso": l["use_case"], "categoria": v["category"],
            "descricao": v["description"], "conta": true,
            "fabrica": v["category"] == "premade",
            "da_biblioteca": v["category"] == "professional" || !v["sharing"].is_null()}))
    };
    vozes.filter_map(uma).collect()
}

/// Diz se a voz fala pelo app com o plano da pessoa, e por quê não.
fn com_uso(mut ficha: Value, gratis: bool) -> Value {
    let presa = gratis && ficha["da_biblioteca"] == true;
    ficha["usavel"] = json!(!presa);
    ficha["motivo"] = json!(if presa {
        "vozes do catálogo só falam pelo app com plano pago"
    } else {
        ""
    });
    ficha
}

fn passa(ficha: &Value, filtros: &[(String, String)]) -> bool {
    let simples = |t: &str| t.to_lowercase().replace(['-', ' '], "_");
    filtros.iter().all(|(nome, quer)| {
        let tem = |campo: &str| simples(ficha[campo].as_str().unwrap_or_default());
        match nome.as_str() {
            _ if quer.is_empty() => true,
            "search" => tem("nome").contains(&simples(quer)),
            "gender" => tem("genero") == simples(quer),
            "age" => tem("idade") == simples(quer),
            _ => true,
        }
    })
}

fn da_biblioteca(v: &Value) -> Option<Value> {
    let id = v["voice_id"].as_str().filter(|i| id_bom(i))?;
    let dono = v["public_owner_id"].as_str().filter(|i| id_bom(i))?;
    Some(json!({"id": id, "dono": dono, "nome": v["name"].as_str()?.trim(),
        "previa": endereco(&v["preview_url"]), "genero": v["gender"], "idade": v["age"],
        "sotaque": v["accent"], "lingua": v["language"], "uso": v["use_case"],
        "categoria": v["category"], "descricao": v["description"],
        "usos": v["cloned_by_count"], "custo": v["rate"],
        "da_biblioteca": true}))
}

fn os_modelos(modelos: &Value) -> Vec<Modelo> {
    let lista = modelos.as_array().into_iter().flatten();
    let um = |m: &Value| {
        let id = m["model_id"].as_str()?;
        if m["can_do_text_to_speech"] == false {
            return None;
        }
        let metade = ["turbo", "flash", "conversational"]
            .iter()
            .any(|p| id.contains(p));
        Some(Modelo {
            id: id.to_owned(),
            nome: m["name"].as_str().unwrap_or(id).to_owned(),
            custo: m["model_rates"]["character_cost_multiplier"]
                .as_f64()
                .unwrap_or(if metade { 0.5 } else { 1.0 }),
            obedece: OBEDECEM.contains(&id),
        })
    };
    lista.filter_map(um).collect()
}

fn escolher_modelo(modelos: &Value, pedido: &str, economico: bool) -> String {
    let tem = |id: &str| {
        let mut l = modelos.as_array().into_iter().flatten();
        l.any(|m| m["model_id"] == id && m["can_do_text_to_speech"] != false)
    };
    if !pedido.is_empty() && tem(pedido) {
        return pedido.to_owned();
    }
    let (lista, padrao): (&[&str], _) = match economico {
        true => (&ECONOMICOS, "eleven_flash_v2_5"),
        false => (&EXPRESSIVOS, "eleven_v3"),
    };
    lista.iter().find(|id| tem(id)).map_or(padrao, |id| *id).to_owned()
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
        assert_eq!(escolher_modelo(&conta, "", false), "eleven_v3");
        assert_eq!(escolher_modelo(&conta, "", true), "eleven_v4_turbo");
        assert_eq!(escolher_modelo(&Value::Null, "", true), "eleven_flash_v2_5");
    }

    #[test]
    fn o_modelo_escolhido_vale_se_a_conta_tiver() {
        let conta = json!([{"model_id": "eleven_v3"}, {"model_id": "eleven_flash_v2_5",
            "model_rates": {"character_cost_multiplier": 0.5}}]);
        assert_eq!(
            escolher_modelo(&conta, "eleven_flash_v2_5", false),
            "eleven_flash_v2_5"
        );
        assert_eq!(escolher_modelo(&conta, "eleven_v9", false), "eleven_v3");
        let m = os_modelos(&conta);
        assert_eq!((m[0].custo, m[1].custo, m[0].obedece), (1.0, 0.5, true));
    }

    #[test]
    fn catalogo_so_leva_endereco_e_id_seguros() {
        let ruim = json!({"voice_id": "a/b", "public_owner_id": "x", "name": "A"});
        assert!(da_biblioteca(&ruim).is_none());
        let v = json!({"voice_id": "a1", "public_owner_id": "b2", "name": " A ",
            "preview_url": "javascript:alert(1)"});
        let v = da_biblioteca(&v).unwrap_or_default();
        assert_eq!((v["nome"].as_str(), v["previa"].as_str()), (Some("A"), Some("")));
        let iguais = json!({"voices": [{"voice_id": "a", "name": "Ana"},
            {"voice_id": "b", "name": "Ana"}]});
        assert_eq!(as_vozes(&iguais)[1].0.nome, "ElevenLabs Ana 2");
    }

    #[test]
    fn voz_de_fabrica_vem_marcada() {
        let r = json!({"voices": [{"voice_id": "Ab1", "name": "Sarah", "category": "premade"},
            {"voice_id": "Ab2", "name": "Eu", "category": "cloned"}]});
        let v = as_minhas(&r);
        assert_eq!((&v[0]["fabrica"], &v[1]["fabrica"]), (&json!(true), &json!(false)));
    }

    #[test]
    fn no_gratis_so_as_do_catalogo_ficam_presas() {
        let minha = json!({"nome": "Sarah", "genero": "female", "idade": "middle-aged",
            "da_biblioteca": false});
        assert_eq!(com_uso(minha.clone(), true)["usavel"], true);
        let dela = com_uso(json!({"da_biblioteca": true}), true);
        assert_eq!(dela["usavel"], false);
        assert_eq!(com_uso(dela, false)["usavel"], true);
        let f = |n: &str, v: &str| vec![(n.to_owned(), v.to_owned())];
        assert!(passa(&minha, &f("age", "middle_aged")));
        assert!(passa(&minha, &f("language", "pt")));
        assert!(!passa(&minha, &f("gender", "male")));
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
