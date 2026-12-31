//! Pix, assinaturas e controles do LivePix, com a conta de quem usa. O app só
//! conversa com ele depois que a pessoa cola os próprios códigos. O segredo fica
//! num arquivo à parte, preso ao usuário do Windows, e nunca vai para as páginas.

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use reqwest::{Client, Method, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::sync::mpsc::{Receiver, Sender};
use tokio::time::{Instant, sleep_until};

use crate::evento::{Evento, Origem, Tipo};
use crate::nucleo::Comando;

const LOGIN: &str = "https://oauth.livepix.gg/oauth2/token";
const SITE: &str = "https://api.livepix.gg";
/// Só o que o app usa: nada que mova dinheiro.
const TUDO: &str = "messages:read subscriptions:read rewards:read controls";
const SO_PIX: &str = "messages:read";
const DEMORA: Duration = Duration::from_secs(15);
/// O LivePix aceita mil leituras por minuto; isto gasta doze.
const OLHAR: Duration = Duration::from_secs(5);
const OLHAR_O_RESTO: Duration = Duration::from_secs(45);
const POR_PAGINA: usize = 50;
/// Páginas lidas de uma vez, depois de um tempo sem internet.
const PAGINAS: usize = 5;
const PAGINAS_DE_ASSINANTES: usize = 10;
const LEMBRAR: usize = 5_000;
/// O passe novo é pedido um pouco antes de o velho vencer.
const FOLGA: Duration = Duration::from_secs(60);
/// Um passe recusado antes da hora só é trocado de tempos em tempos: pedir
/// passes demais pode suspender a conta da pessoa.
const ENTRE_PASSES: Duration = Duration::from_secs(300);
const ESPERA_MAXIMA: Duration = Duration::from_secs(300);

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
    /// Há códigos guardados neste computador.
    pub tem_conta: bool,
    /// A aplicação da pessoa também deixa ler assinaturas e usar os controles.
    pub completo: bool,
    /// Se os alertas do próprio LivePix tocam sozinhos; `None` se não deu para ver.
    pub automatico: Option<bool>,
}

/// O que se pede aos alertas do próprio LivePix.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pedido {
    Pular,
    Repetir,
    Automatico(bool),
    /// Liga ou desliga, conforme estava.
    Alternar,
    Ler,
}

/// O que veio do LivePix.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum De {
    #[default]
    Pix,
    Assinou,
    Renovou,
    Recompensa,
}

/// Não tem `Debug`: o segredo não pode parar num registro.
#[derive(Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Conta {
    pub cliente: String,
    pub segredo: String,
}

const ARQUIVO: &str = "livepix.json";

impl Conta {
    pub fn ler(pasta: &Path) -> Option<Self> {
        Self::ler_de(pasta, ARQUIVO)
    }

    /// Outras contas da pessoa usam a mesma proteção, cada uma no seu arquivo.
    pub fn ler_de(pasta: &Path, arquivo: &str) -> Option<Self> {
        let guardada: Self = serde_json::from_slice(&std::fs::read(pasta.join(arquivo)).ok()?).ok()?;
        let segredo = cofre::abrir(&guardada.segredo)?;
        Some(Self {
            segredo,
            ..guardada
        })
    }

    pub fn guardar(&self, pasta: &Path) -> Result<(), String> {
        self.guardar_em(pasta, ARQUIVO)
    }

    pub fn guardar_em(&self, pasta: &Path, arquivo: &str) -> Result<(), String> {
        let arquivo = pasta.join(arquivo);
        let falhou = |_| "não consegui guardar os códigos neste computador".to_owned();
        let protegida = Self {
            cliente: self.cliente.clone(),
            segredo: cofre::fechar(&self.segredo)
                .ok_or("o Windows não deixou proteger o segredo, então ele não foi guardado")?,
        };
        let novo = arquivo.with_extension("novo");
        std::fs::write(&novo, json!(protegida).to_string()).map_err(falhou)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&novo, std::fs::Permissions::from_mode(0o600));
        }
        std::fs::rename(novo, arquivo).map_err(falhou)
    }

    pub fn apagar(pasta: &Path) {
        let _ = std::fs::remove_file(pasta.join(ARQUIVO));
        esquecer_passe();
    }

    /// O que a pessoa colou, sem espaços; códigos têm só letras, números e traços.
    pub fn colada(dados: &Value) -> Result<Self, String> {
        let campo = |nome: &str| dados[nome].as_str().unwrap_or_default().trim().to_owned();
        let conta = Self {
            cliente: campo("cliente"),
            segredo: campo("segredo"),
        };
        let serve = |t: &str| {
            (4..=400).contains(&t.len()) && t.chars().all(|c| c.is_ascii_graphic())
        };
        if !serve(&conta.cliente) {
            return Err("cole o Client ID que o LivePix mostrou".into());
        }
        if !serve(&conta.segredo) {
            return Err("cole o segredo (Client Secret) que o LivePix mostrou".into());
        }
        Ok(conta)
    }
}

/// O segredo só abre no mesmo usuário do mesmo Windows que o guardou.
#[cfg(windows)]
mod cofre {
    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use windows::Win32::Foundation::{HLOCAL, LocalFree};
    use windows::Win32::Security::Cryptography::{
        CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
    };

    fn passar(dados: &[u8], fecha: bool) -> Option<Vec<u8>> {
        let entra = CRYPT_INTEGER_BLOB {
            cbData: u32::try_from(dados.len()).ok()?,
            pbData: dados.as_ptr().cast_mut(),
        };
        let mut sai = CRYPT_INTEGER_BLOB::default();
        let sem_janela = CRYPTPROTECT_UI_FORBIDDEN;
        // SAFETY: os dois blocos valem durante a chamada, e o que o Windows
        // devolve é copiado antes de ser solto.
        unsafe {
            if fecha {
                CryptProtectData(&entra, None, None, None, None, sem_janela, &mut sai).ok()?;
            } else {
                CryptUnprotectData(&entra, None, None, None, None, sem_janela, &mut sai).ok()?;
            }
            let copia = std::slice::from_raw_parts(sai.pbData, sai.cbData as usize).to_vec();
            LocalFree(Some(HLOCAL(sai.pbData.cast())));
            Some(copia)
        }
    }

    pub fn fechar(segredo: &str) -> Option<String> {
        passar(segredo.as_bytes(), true).map(|d| STANDARD.encode(d))
    }

    pub fn abrir(guardado: &str) -> Option<String> {
        String::from_utf8(passar(&STANDARD.decode(guardado).ok()?, false)?).ok()
    }
}

/// Fora do Windows o app só roda em testes.
#[cfg(not(windows))]
mod cofre {
    pub fn fechar(segredo: &str) -> Option<String> {
        Some(segredo.to_owned())
    }

    pub fn abrir(guardado: &str) -> Option<String> {
        Some(guardado.to_owned())
    }
}

/// O que as ações da pessoa pedem para vigiar.
#[derive(Clone, Default)]
pub struct Vigia {
    pub assinaturas: Arc<AtomicBool>,
    pub recompensas: Arc<AtomicBool>,
}

#[derive(Clone)]
struct Passe {
    de: String,
    codigo: String,
    completo: bool,
    pedido: Instant,
    vence: Instant,
}

/// Sobrevive a desligar e ligar de novo: o mesmo passe vale até vencer.
static PASSE: Mutex<Option<Passe>> = Mutex::new(None);

fn passe() -> std::sync::MutexGuard<'static, Option<Passe>> {
    PASSE.lock().unwrap_or_else(PoisonError::into_inner)
}

fn esquecer_passe() {
    *passe() = None;
}

enum Falha {
    /// Só a pessoa resolve: tentar de novo não adianta.
    Codigos(String),
    /// Passa com o tempo.
    Agora(String),
    /// A aplicação da pessoa não deixa fazer isto.
    Proibido,
}

impl Falha {
    fn texto(self) -> String {
        match self {
            Self::Codigos(t) | Self::Agora(t) => t,
            Self::Proibido => {
                "a sua aplicação no LivePix não deixa mexer nos alertas: marque a permissão de controles".into()
            }
        }
    }
}

type Resposta<T> = Result<T, Falha>;

/// Nas provas do código, um LivePix de mentira neste computador.
fn endereco(oficial: &str) -> String {
    #[cfg(debug_assertions)]
    if let Ok(falso) = std::env::var("OVERLAY_LIVE_LIVEPIX") {
        let caminho = if oficial == LOGIN { "/oauth2/token" } else { "" };
        return format!("{falso}{caminho}");
    }
    oficial.to_owned()
}

struct Site {
    cliente: Client,
    conta: Conta,
}

impl Site {
    async fn passe(&self) -> Resposta<Passe> {
        let agora = Instant::now();
        let guardado = passe().clone().filter(|p| p.de == self.conta.cliente);
        if let Some(p) = guardado.filter(|p| agora < p.vence) {
            return Ok(p);
        }
        match self.pedir_passe(TUDO).await? {
            Some(p) => Ok(p),
            // Uma aplicação criada só com a leitura de mensagens ainda serve.
            None => self.pedir_passe(SO_PIX).await?.ok_or_else(|| {
                Falha::Codigos(
                    "o LivePix não deixou ler as mensagens: marque essa permissão na aplicação"
                        .into(),
                )
            }),
        }
    }

    /// `None` se o LivePix recusou o que foi pedido, e não os códigos.
    async fn pedir_passe(&self, permissoes: &str) -> Resposta<Option<Passe>> {
        let campos = [
            ("grant_type", "client_credentials"),
            ("client_id", &self.conta.cliente),
            ("client_secret", &self.conta.segredo),
            ("scope", permissoes),
        ];
        let corpo: Vec<String> = campos
            .iter()
            .map(|(nome, valor)| {
                let valor =
                    percent_encoding::utf8_percent_encode(valor, percent_encoding::NON_ALPHANUMERIC);
                format!("{nome}={valor}")
            })
            .collect();
        let pedido = self
            .cliente
            .post(endereco(LOGIN))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body(corpo.join("&"));
        let resposta = pedido.send().await.map_err(|_| sem_internet())?;
        let codigo = resposta.status();
        let v = corpo_json(resposta).await;
        let erro = v["error"].as_str().unwrap_or_default();
        if erro == "invalid_scope" {
            return Ok(None);
        }
        if erro == "invalid_client"
            || erro == "unauthorized_client"
            || codigo == StatusCode::UNAUTHORIZED
        {
            return Err(Falha::Codigos(
                "o LivePix não reconheceu esses códigos: confira o Client ID e o segredo".into(),
            ));
        }
        let Some(codigo) = v["access_token"].as_str().filter(|_| codigo.is_success()) else {
            return Err(Falha::Agora(format!("o LivePix respondeu com erro {codigo}")));
        };
        let dura = Duration::from_secs(v["expires_in"].as_u64().unwrap_or(3_600));
        let agora = Instant::now();
        let novo = Passe {
            de: self.conta.cliente.clone(),
            codigo: codigo.to_owned(),
            completo: permissoes == TUDO,
            pedido: agora,
            vence: agora + dura.saturating_sub(FOLGA).max(FOLGA),
        };
        *passe() = Some(novo.clone());
        Ok(Some(novo))
    }

    async fn pedir(&self, metodo: Method, caminho: &str, corpo: Option<Value>) -> Resposta<Value> {
        let p = self.passe().await?;
        let mut pedido = self
            .cliente
            .request(metodo, format!("{}{caminho}", endereco(SITE)))
            .bearer_auth(&p.codigo)
            .header("Accept", "application/json");
        if let Some(corpo) = corpo {
            pedido = pedido
                .header("Content-Type", "application/json")
                .body(corpo.to_string());
        }
        let resposta = pedido.send().await.map_err(|_| sem_internet())?;
        let codigo = resposta.status();
        if codigo.is_success() {
            return Ok(corpo_json(resposta).await);
        }
        match codigo {
            StatusCode::UNAUTHORIZED => {
                if p.pedido.elapsed() >= ENTRE_PASSES {
                    esquecer_passe();
                }
                Err(Falha::Agora("o LivePix recusou a entrada; tentando de novo".into()))
            }
            StatusCode::FORBIDDEN => Err(Falha::Proibido),
            StatusCode::TOO_MANY_REQUESTS => {
                Err(Falha::Agora("o LivePix pediu para esperar um pouco".into()))
            }
            _ => Err(Falha::Agora(format!("o LivePix respondeu com erro {codigo}"))),
        }
    }

    async fn pagina<T: for<'a> Deserialize<'a>>(
        &self,
        caminho: &str,
        pagina: usize,
        por_pagina: usize,
    ) -> Resposta<(Vec<T>, bool)> {
        let junta = if caminho.contains('?') { '&' } else { '?' };
        let caminho = format!("{caminho}{junta}page={pagina}&limit={por_pagina}");
        let mut v = self.pedir(Method::GET, &caminho, None).await?;
        let Value::Array(itens) = v["data"].take() else {
            return Err(Falha::Agora("o LivePix respondeu de um jeito inesperado".into()));
        };
        let cheia = itens.len() >= por_pagina;
        let lidos = itens.into_iter().filter_map(|i| serde_json::from_value(i).ok());
        Ok((lidos.collect(), cheia))
    }
}

fn sem_internet() -> Falha {
    Falha::Agora("não consegui falar com o LivePix; tentando de novo".into())
}

async fn corpo_json(resposta: reqwest::Response) -> Value {
    let corpo = resposta.bytes().await.unwrap_or_default();
    serde_json::from_slice(&corpo).unwrap_or_default()
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Mensagem {
    id: String,
    #[serde(default)]
    username: Option<String>,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    amount: f64,
    #[serde(default)]
    currency: Option<String>,
    /// A tarifa, em centavos, e se quem mandou somou ela ao pagamento.
    #[serde(default)]
    fee: Option<f64>,
    #[serde(default)]
    cover_fees: Option<bool>,
    #[serde(default)]
    flagged: Option<bool>,
    #[serde(default)]
    created_at: String,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Assinatura {
    id: String,
    #[serde(default)]
    subscriber: Option<String>,
    #[serde(default)]
    months: u32,
    #[serde(default)]
    amount: f64,
    #[serde(default)]
    currency: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
struct Recompensa {
    id: String,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    status: String,
}

#[derive(Clone, Debug, Default, Deserialize)]
struct Resgate {
    id: String,
    #[serde(default)]
    user: Value,
}

/// Uma conta nova é a que já estava lá quando o app ligou: nada dela toca.
#[derive(Default)]
struct Vistos {
    ids: HashSet<String>,
    ordem: std::collections::VecDeque<String>,
    /// A hora da mais nova que já existia. Uma antiga que reaparece não toca.
    desde: String,
    /// A lista vem da mais velha para a mais nova; então o que chega está no fim.
    crescente: bool,
    /// Onde a lista crescente termina.
    ultima: usize,
}

impl Vistos {
    fn marcar(&mut self, id: &str) -> bool {
        if !self.ids.insert(id.to_owned()) {
            return false;
        }
        self.ordem.push_back(id.to_owned());
        if self.ordem.len() > LEMBRAR
            && let Some(velho) = self.ordem.pop_front()
        {
            self.ids.remove(&velho);
        }
        true
    }

    /// As que chegaram agora, da mais velha para a mais nova.
    fn novas(&mut self, lidas: Vec<Mensagem>) -> Vec<Mensagem> {
        let mut novas: Vec<_> = lidas
            .into_iter()
            .filter(|m| m.created_at >= self.desde && self.marcar(&m.id))
            .collect();
        novas.sort_by(|a, b| a.created_at.cmp(&b.created_at));
        novas
    }
}

async fn primeira_leitura(site: &Site) -> Resposta<Vistos> {
    let mut v = Vistos {
        ultima: 1,
        ..Default::default()
    };
    let ler = |p| site.pagina::<Mensagem>("/v2/messages", p, POR_PAGINA);
    let (mut lidas, cheia) = ler(1).await?;
    let ponta = |l: &[Mensagem]| Some((l.first()?.created_at.clone(), l.last()?.created_at.clone()));
    v.crescente = ponta(&lidas).is_some_and(|(a, b)| a < b);
    if v.crescente && cheia {
        // Acha o fim da lista sem passar por todas as páginas.
        let (mut tem, mut nao) = (1, 2);
        loop {
            let (outras, cheia) = ler(nao).await?;
            let vazia = outras.is_empty();
            if !vazia {
                lidas = outras;
                tem = nao;
            }
            if vazia || !cheia {
                break;
            }
            nao *= 2;
        }
        while tem + 1 < nao && lidas.len() >= POR_PAGINA {
            let meio = usize::midpoint(tem, nao);
            let (outras, _) = ler(meio).await?;
            if outras.is_empty() {
                nao = meio;
            } else {
                tem = meio;
                lidas = outras;
            }
        }
        v.ultima = tem;
    }
    v.desde = lidas.iter().map(|m| m.created_at.clone()).max().unwrap_or_default();
    for m in &lidas {
        v.marcar(&m.id);
    }
    Ok(v)
}

async fn chegaram(site: &Site, v: &mut Vistos) -> Resposta<Vec<Mensagem>> {
    let mut todas = Vec::new();
    let mut pagina = if v.crescente { v.ultima } else { 1 };
    for _ in 0..PAGINAS {
        let (lidas, cheia) = site
            .pagina::<Mensagem>("/v2/messages", pagina, POR_PAGINA)
            .await?;
        if lidas.is_empty() {
            break;
        }
        v.ultima = pagina;
        if todas.is_empty() && !v.crescente && lidas.len() > 1 {
            // Com uma mensagem só não dava para saber a ordem da lista.
            v.crescente = lidas[0].created_at < lidas[lidas.len() - 1].created_at;
        }
        let todas_novas = lidas.iter().all(|m| !v.ids.contains(&m.id));
        todas.extend(lidas);
        if !cheia || (!v.crescente && !todas_novas) {
            break;
        }
        pagina += 1;
    }
    Ok(v.novas(todas))
}

/// Meses de cada assinatura ativa; `None` antes da primeira leitura.
async fn assinantes(
    site: &Site,
    antes: &mut Option<HashMap<String, u32>>,
) -> Resposta<Vec<(Assinatura, bool)>> {
    let mut agora = Vec::new();
    for pagina in 1..=PAGINAS_DE_ASSINANTES {
        let caminho = "/v2/subscriptions?status=active";
        let (lidas, cheia) = site.pagina::<Assinatura>(caminho, pagina, 100).await?;
        agora.extend(lidas);
        if !cheia {
            break;
        }
    }
    let mapa = agora.iter().map(|a| (a.id.clone(), a.months)).collect();
    let mut novas = Vec::new();
    if let Some(antes) = antes {
        for a in agora {
            match antes.get(&a.id) {
                None => novas.push((a, false)),
                Some(meses) if a.months > *meses => novas.push((a, true)),
                Some(_) => {}
            }
        }
        // Quem sumiu da lista por um instante não vira assinante novo.
        antes.extend(mapa);
    } else {
        *antes = Some(mapa);
    }
    Ok(novas)
}

async fn resgates(
    site: &Site,
    antes: &mut Option<HashSet<String>>,
) -> Resposta<Vec<(Resgate, String)>> {
    let (lista, _) = site.pagina::<Recompensa>("/v2/rewards", 1, 100).await?;
    let mut lidos = Vec::new();
    for r in lista.into_iter().filter(|r| r.status == "Enabled").take(30) {
        let caminho = format!("/v2/rewards/{}/grants", r.id);
        // Vale só para quem recebe pouco de uma vez, que é o caso de recompensa.
        let (g, _) = site.pagina::<Resgate>(&caminho, 1, 100).await?;
        let titulo = r.title.unwrap_or_default();
        lidos.extend(g.into_iter().map(|g| (g, titulo.clone())));
    }
    let primeira = antes.is_none();
    let vistos = antes.get_or_insert_default();
    lidos.retain(|(g, _)| vistos.insert(g.id.clone()));
    Ok(if primeira { Vec::new() } else { lidos })
}

fn evento(id: String, nome: Option<String>, de: De, centavos: f64, moeda: Option<String>) -> Evento {
    let nome: String = nome.unwrap_or_default().trim().chars().take(40).collect();
    Evento {
        id: format!("pix-{id}"),
        tipo: Tipo::Pix,
        // Sem o @ do TikTok, a pessoa é o nome que ela escreveu no LivePix.
        usuario: format!("pix:{}", nome.to_lowercase()),
        nome,
        quantidade: 1,
        soma: 1,
        r#final: true,
        origem: Origem {
            pix: de,
            centavos: centavos.clamp(0.0, 1e12) as u64,
            dinheiro: moeda.unwrap_or_default(),
            ..Default::default()
        },
        ..Default::default()
    }
}

fn de_mensagem(m: Mensagem) -> Evento {
    // Com a taxa coberta, o total cobrado traz ela junto: a pessoa quis mandar o resto.
    let cobriu = m.cover_fees == Some(true);
    let taxa = m.fee.filter(|t| cobriu && *t > 0.0 && *t < m.amount).unwrap_or(0.0);
    let mut e = evento(m.id, m.username, De::Pix, m.amount - taxa, m.currency);
    e.origem.cobriu_taxa = cobriu;
    if m.flagged != Some(true) {
        e.texto = m.message.unwrap_or_default().trim().to_owned();
    }
    e
}

/// Mantém a conversa até ser descartado.
pub async fn acompanhar(
    conta: Conta,
    vigia: Vigia,
    comandos: Sender<Comando>,
    mut pedidos: Receiver<Pedido>,
) {
    let site = Site {
        cliente: Client::builder().timeout(DEMORA).build().unwrap_or_default(),
        conta,
    };
    let mut s = Situacao {
        estado: Estado::Conectando,
        tem_conta: true,
        ..Default::default()
    };
    let mut vistos: Option<Vistos> = None;
    let (mut assinam, mut ganharam) = (None, None);
    let mut resto = Instant::now();
    let mut espera = OLHAR;
    let mut proxima = Instant::now();
    loop {
        let mut mudou = None;
        tokio::select! {
            () = sleep_until(proxima) => {
                let feito = match &mut vistos {
                    Some(v) => chegaram(&site, v).await,
                    None => primeira_leitura(&site).await.map(|v| { vistos = Some(v); Vec::new() }),
                };
                let mut nova = s.clone();
                match feito {
                    Ok(novas) => {
                        for m in novas {
                            if !mandar(&comandos, de_mensagem(m)).await { return; }
                        }
                        espera = OLHAR;
                        nova.estado = Estado::Ligado;
                        nova.mensagem.clear();
                        nova.completo = passe().as_ref().is_some_and(|p| p.completo);
                    }
                    Err(Falha::Codigos(texto)) => {
                        nova.estado = Estado::Erro;
                        nova.mensagem = texto;
                        let _ = comandos.send(Comando::Livepix(nova)).await;
                        return;
                    }
                    Err(f) => {
                        espera = (espera * 2).min(ESPERA_MAXIMA);
                        // Uma falha sozinha não apaga o "conectado" da tela.
                        if espera > OLHAR * 2 || s.estado != Estado::Ligado {
                            nova.estado = Estado::Erro;
                            nova.mensagem = match f {
                                Falha::Proibido => "a sua aplicação no LivePix não deixa ler as mensagens: marque essa permissão".into(),
                                f => f.texto(),
                            };
                        }
                    }
                }
                if nova.completo && nova.estado == Estado::Ligado && Instant::now() >= resto {
                    resto = Instant::now() + OLHAR_O_RESTO;
                    if let Ok(v) = site.pedir(Method::GET, "/v2/controls", None).await {
                        nova.automatico = v["data"]["autoPlay"].as_bool();
                    }
                    if !o_resto(&site, &vigia, &comandos, &mut assinam, &mut ganharam).await {
                        return;
                    }
                }
                proxima = Instant::now() + espera;
                mudou = Some(nova);
            }
            pedido = pedidos.recv() => {
                let Some(pedido) = pedido else { return };
                if pedido == Pedido::Ler {
                    (proxima, resto) = (Instant::now(), Instant::now());
                    continue;
                }
                match controlar(&site, pedido, s.automatico).await {
                    Ok(automatico) => mudou = Some(Situacao { automatico, ..s.clone() }),
                    Err(f) => {
                        let _ = comandos.send(Comando::LivepixRecusou(f.texto())).await;
                    }
                }
            }
        }
        if let Some(nova) = mudou.filter(|n| *n != s) {
            s = nova;
            if comandos.send(Comando::Livepix(s.clone())).await.is_err() {
                return;
            }
        }
    }
}

async fn controlar(site: &Site, pedido: Pedido, era: Option<bool>) -> Resposta<Option<bool>> {
    let liga = match pedido {
        Pedido::Pular | Pedido::Repetir => {
            let qual = if pedido == Pedido::Pular { "skip" } else { "replay" };
            let caminho = format!("/v2/controls/{qual}");
            site.pedir(Method::POST, &caminho, None).await?;
            return Ok(era);
        }
        Pedido::Automatico(liga) => liga,
        Pedido::Alternar => !era.unwrap_or(true),
        Pedido::Ler => return Ok(era),
    };
    let corpo = json!({"autoPlay": liga});
    site.pedir(Method::PATCH, "/v2/controls", Some(corpo)).await?;
    Ok(Some(liga))
}

/// Assinaturas e recompensas. Falhar aqui não derruba os Pix. `false` se o app fechou.
async fn o_resto(
    site: &Site,
    vigia: &Vigia,
    comandos: &Sender<Comando>,
    assinam: &mut Option<HashMap<String, u32>>,
    ganharam: &mut Option<HashSet<String>>,
) -> bool {
    if !vigia.assinaturas.load(Ordering::Relaxed) {
        // Ao ligar de novo, quem assinou nesse meio tempo não toca de uma vez.
        *assinam = None;
    } else if let Ok(novas) = assinantes(site, assinam).await {
        for (a, renovou) in novas {
            let de = if renovou { De::Renovou } else { De::Assinou };
            let id = format!("a-{}-{}", a.id, a.months);
            let mut e = evento(id, a.subscriber, de, a.amount, a.currency);
            e.quantidade = a.months.max(1);
            if !mandar(comandos, e).await {
                return false;
            }
        }
    }
    if !vigia.recompensas.load(Ordering::Relaxed) {
        *ganharam = None;
    } else if let Ok(novos) = resgates(site, ganharam).await {
        for (g, titulo) in novos {
            let nome = g.user["username"].as_str().map(str::to_owned);
            let mut e = evento(format!("r-{}", g.id), nome, De::Recompensa, 0.0, None);
            e.texto = titulo;
            if !mandar(comandos, e).await {
                return false;
            }
        }
    }
    true
}

async fn mandar(comandos: &Sender<Comando>, e: Evento) -> bool {
    comandos.send(Comando::Pix(Box::new(e))).await.is_ok()
}

#[cfg(test)]
mod testes {
    use super::*;

    fn m(id: &str, quando: &str) -> Mensagem {
        Mensagem {
            id: id.into(),
            created_at: quando.into(),
            ..Default::default()
        }
    }

    #[test]
    fn so_o_que_chega_depois_e_novo() {
        let mut v = Vistos {
            desde: "2026-12-31T20:00:00Z".into(),
            ..Default::default()
        };
        v.marcar("a");
        let lidas = vec![
            m("d", "2026-12-31T20:03:00Z"),
            m("c", "2026-12-31T20:02:00Z"),
            m("a", "2026-12-31T20:00:00Z"),
            // Antiga que subiu de página porque outra foi apagada.
            m("velha", "2026-12-30T10:00:00Z"),
        ];
        let ids = |l: Vec<Mensagem>| l.into_iter().map(|m| m.id).collect::<Vec<_>>();
        assert_eq!(ids(v.novas(lidas.clone())), ["c", "d"]);
        assert!(v.novas(lidas).is_empty());
    }

    #[test]
    fn o_que_o_livepix_marcou_nao_traz_o_texto() {
        let mut x = m("a", "");
        x.message = Some(" oi ".into());
        assert_eq!(de_mensagem(x.clone()).texto, "oi");
        x.flagged = Some(true);
        assert_eq!(de_mensagem(x).texto, "");
    }

    #[test]
    fn taxa_coberta_nao_conta_como_valor() {
        let de = |dados: Value| de_mensagem(serde_json::from_value(dados).unwrap()).origem;
        let o = de(json!({"id": "1", "amount": 1053, "fee": 53, "coverFees": true}));
        assert_eq!((o.centavos, o.cobriu_taxa), (1_000, true));
        let o = de(json!({"id": "2", "amount": 1000, "fee": 53, "coverFees": false}));
        assert_eq!((o.centavos, o.cobriu_taxa), (1_000, false));
        // Sem o tamanho da taxa, fica o total.
        let o = de(json!({"id": "3", "amount": 1000, "coverFees": true}));
        assert_eq!((o.centavos, o.cobriu_taxa), (1_000, true));
        assert!(!de(json!({"id": "4", "amount": 1000})).cobriu_taxa);
    }

    #[test]
    fn a_conta_vai_e_volta_do_arquivo() {
        let pasta = std::env::temp_dir().join(format!("ol-pix-{}", fastrand::u64(..)));
        std::fs::create_dir_all(&pasta).unwrap();
        let dados = json!({"cliente": " abcd ", "segredo": "s3gr3do\n"});
        let conta = Conta::colada(&dados).ok().unwrap();
        conta.guardar(&pasta).unwrap();
        let lida = Conta::ler(&pasta).unwrap();
        assert!(lida.cliente == "abcd" && lida.segredo == "s3gr3do");
        Conta::apagar(&pasta);
        assert!(Conta::ler(&pasta).is_none());
        assert!(Conta::colada(&json!({"cliente": "abcd"})).is_err());
        std::fs::remove_dir_all(pasta).unwrap();
    }
}
