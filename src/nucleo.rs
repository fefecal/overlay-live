//! Laço único que junta motor, páginas, TikTok, voz e disco. Dorme até ter
//! algo a fazer: parado, não gasta processador.

use std::pin::Pin;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use axum::extract::ws::Utf8Bytes;
use serde_json::{Value, json};
use tokio::sync::{mpsc, oneshot};
use tokio::task::AbortHandle;
use tokio::time::{Instant, sleep, sleep_until};

use crate::acervo::{self, Passes, Volta};
use crate::config::{self, Camada, Config, Gatilho, OndeToca, Overlay};
use crate::correio::{self, De};
use crate::disco::Disco;
use crate::amazon;
use crate::eleven;
use crate::livepix;
use crate::evento::Evento;
use crate::minecraft;
use crate::motor::acoes;
use crate::motor::na_conexao::Chaves;
use crate::motor::{AUDIO, CONFIG, Estado, Motor, Saida};
use crate::musica;
use crate::obs;
use crate::conexao;
use crate::tiktok::{self, Noticia};
use crate::uso::Medidor;
use crate::vmsom;
use crate::voicemod;
use crate::voz::Voz;
use crate::vozia;

/// Mudanças de estado são juntadas neste intervalo.
const JUNTAR: Duration = Duration::from_millis(100);
const SALVAR: Duration = Duration::from_secs(20);
const MEDIR: Duration = Duration::from_secs(3);
/// A memória do motor fica anotada: o que cresce com as horas não aparece em teste.
const ANOTAR: Duration = Duration::from_secs(3_600);
/// O tempo de as páginas do OBS se ligarem ao app antes de recarregar as que faltam.
const ESPERAR_PAGINAS: Duration = Duration::from_secs(8);
/// O link da página que toca o YouTube.
pub const TOCADOR: &str = "youtube";

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Papel {
    Painel,
    Overlay,
}

pub enum Pedido {
    Config(String, Value),
    Acao(String, Value),
    /// Ação, posição (sem ela, o perfil em uso) e nome.
    Perfil(String, Option<usize>, String),
    Teste(Box<Evento>),
    Conectar(String),
    Desconectar,
    Lives,
    /// Busca, ordem e página.
    Pessoas(String, String, usize),
    Extrato(String),
    Presentes,
    /// Overlays de um link da galeria.
    Overlays(String),
}

// Fora do Windows não há bandeja nem atalhos para mandar parte destes.
#[cfg_attr(not(windows), allow(dead_code))]
pub enum Comando {
    Tiktok(Noticia),
    Entrou(u64, Interesse, mpsc::Sender<Utf8Bytes>),
    Saiu(u64),
    Ouvida(u64, Ouvida),
    Pedido(Pedido, oneshot::Sender<Result<Value, String>>),
    /// Fala pronta, com o número do áudio e a duração em milissegundos.
    Falou(u64, u64),
    NaoFalou(u64, String),
    /// Teclas de atalho que não deu para usar.
    TeclasRecusadas(Vec<String>),
    /// Pedido por uma tecla de atalho ou pela bandeja.
    Acao(String, Value),
    /// Um botão do modo leve, que mostra por que não deu.
    #[cfg(windows)]
    AcaoDoLeve(String, Value, std::sync::mpsc::Sender<Result<(), String>>),
    Obs(obs::Situacao),
    Musica(Option<musica::Situacao>),
    /// Um pedido a outro programa que não deu certo, e de qual ação ele veio.
    Carta(Option<(String, usize)>, String),
    Encomenda(Volta),
    Minecraft(De, Result<(), String>),
    /// As vozes de IA estão descendo, prontas ou falharam.
    VozIa(vozia::Parte, vozia::Situacao),
    Voicemod(voicemod::Situacao),
    PedirIcone(voicemod::Icone, oneshot::Sender<Vec<u8>>),
    IconeDoVoicemod(voicemod::Icone, Vec<u8>),
    /// De que vez é, e o que houve com o som.
    SomDoVoicemod(u64, vmsom::Aviso),
    Eleven(eleven::Situacao),
    Amazon(amazon::Situacao),
    Livepix(livepix::Situacao),
    Pix(Box<Evento>),
    LivepixRecusou(String),
    /// De quem fala com o app pensando que ele é o TikFinity.
    Tikfinity(conexao::Recado),
    /// O navegador voltou do Spotify com o estado e o código, ou sem ele.
    Spotify(String, Option<String>, oneshot::Sender<Result<(), String>>),
    EntrouNoSpotify(String, Result<String, String>),
    /// O que a janela do modo leve mostra.
    #[cfg(windows)]
    Leve(std::sync::mpsc::Sender<crate::leve::Resumo>),
    /// O que a janela nova do modo leve mostra.
    JanelaLeve(std::sync::mpsc::Sender<Value>),
    Planilha(oneshot::Sender<String>),
    /// Grava já o que falta. Diz não se a live está no ar e a pessoa quer importar.
    Guardar(bool, oneshot::Sender<Result<(), String>>),
    /// O OBS se ligou há pouco: ver se as fontes dele chegaram até aqui.
    ConferirObs,
    Encerrar,
}

/// O que uma página de overlay desenha e o que ela precisa receber.
pub struct Interesse {
    pub papel: Papel,
    pub quer: u64,
    /// Página da galeria: um overlay pelo `id`, ou `tela` com todos os ligados.
    pub alvo: Option<String>,
}

/// O que a página diz do próprio som.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ouvida {
    Sim,
    /// A fonte está numa cena do OBS que não está no ar.
    Fora,
    /// O navegador não deixa tocar sem um clique na página.
    Nao,
}

struct Pagina {
    id: u64,
    ouvida: Ouvida,
    papel: Papel,
    quer: u64,
    alvo: Option<String>,
    /// Última lista de overlays mandada, para não repetir a mesma.
    lista: String,
    /// Último aviso de quais overlays fazem som nesta página.
    toca: String,
    fila: mpsc::Sender<Utf8Bytes>,
}

pub fn agora() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

struct Nucleo {
    motor: Motor,
    disco: Disco,
    voz: Arc<Voz>,
    paginas: Vec<Pagina>,
    comandos: mpsc::Sender<Comando>,
    /// Teclas de atalho, como estão registradas no Windows.
    #[cfg(windows)]
    atalhos: Vec<Atalho>,
    obs: Option<Ligacao<config::Obs, obs::Pedido>>,
    voicemod: Option<Ligacao<config::Voicemod, voicemod::Pedido>>,
    /// Páginas que esperam uma imagem do Voicemod.
    icones: Vec<(voicemod::Icone, oneshot::Sender<Vec<u8>>)>,
    /// Lendo a conta da ElevenLabs.
    eleven: Option<AbortHandle>,
    amazon: Option<AbortHandle>,
    livepix: Option<Ligacao<(), livepix::Pedido>>,
    vigia: livepix::Vigia,
    /// Atendendo os programas feitos para o TikFinity.
    tikfinity: Option<Atendimento>,
    musica: Option<std::sync::mpsc::Sender<musica::Pedido>>,
    passes: Passes,
    minecraft: mpsc::Sender<(config::Minecraft, Vec<String>, De)>,
    /// As vozes de IA descendo.
    /// As vozes que estão descendo, na ordem de `Parte::TODAS`.
    baixando: [Option<AbortHandle>; vozia::Parte::TODAS.len()],
    live: Option<Pin<Box<dyn Future<Output = ()> + Send>>>,
    /// A voz de IA já foi aquecida para a live.
    aquecida: bool,
}

/// Uma tecla de atalho e o que ela pede ao motor.
#[derive(Clone, Debug, PartialEq)]
pub struct Atalho {
    pub tecla: String,
    pub acao: &'static str,
    pub dados: Value,
}

/// A conversa aberta com outro programa, e com que configuração.
struct Ligacao<C, P> {
    config: C,
    pedidos: mpsc::Sender<P>,
    tarefa: AbortHandle,
}

impl<C, P> Drop for Ligacao<C, P> {
    fn drop(&mut self) {
        self.tarefa.abort();
    }
}

struct Atendimento {
    estado: conexao::Estado,
    ocupa: String,
    programas: Vec<conexao::Programa>,
    /// Conectados, mas sem receber nada até a pessoa aprovar.
    esperando: Vec<conexao::Programa>,
    /// O que os programas já sabem, para só avisar o que muda.
    chaves: Chaves,
    ao_vivo: bool,
    tarefa: AbortHandle,
}

impl Atendimento {
    /// Quem não dá conta é desligado, e volta sozinho.
    fn mandar(&mut self, mensagem: String) {
        let texto = Utf8Bytes::from(mensagem);
        self.programas
            .retain(|p| p.fila.try_send(texto.clone()).is_ok());
    }

    fn situacao(&self) -> conexao::Situacao {
        let mut programas: Vec<conexao::Conectado> = Vec::new();
        let todos = self.esperando.iter().map(|p| (p, true));
        for (p, espera) in todos.chain(self.programas.iter().map(|p| (p, false))) {
            let chave = Self::chave(p);
            if !programas.iter().any(|c| c.chave == chave) {
                programas.push(conexao::Conectado {
                    chave,
                    nome: p.quem.nome.clone(),
                    arquivo: p.quem.arquivo.clone(),
                    stream_deck: p.stream_deck,
                    espera,
                });
            }
        }
        conexao::Situacao {
            estado: self.estado,
            ocupa: self.ocupa.clone(),
            programas,
        }
    }

    /// Quem o Windows não disse quem é vale só por esta conexão.
    fn chave(p: &conexao::Programa) -> String {
        match p.quem.chave.as_str() {
            "" => format!("?{:x}", p.id),
            chave => chave.to_owned(),
        }
    }

    /// Deixa entrar quem foi aprovado, com o que já se sabe da live.
    fn receber(&mut self, programa: conexao::Programa, assistindo: u64) {
        for mensagem in [
            self.chaves.mensagem(),
            conexao::ao_vivo(self.ao_vivo),
            conexao::publico(if self.ao_vivo { assistindo } else { 0 }),
        ] {
            let _ = programa.fila.try_send(mensagem.into());
        }
        self.programas.push(programa);
    }
}

impl Drop for Atendimento {
    fn drop(&mut self) {
        self.tarefa.abort();
    }
}

fn conhecido(p: &conexao::Programa) -> crate::config::Conhecido {
    crate::config::Conhecido {
        chave: p.quem.chave.clone(),
        nome: p.quem.nome.clone(),
        arquivo: p.quem.arquivo.clone(),
        apelido: String::new(),
    }
}

pub async fn rodar(
    disco: Disco,
    voz: Arc<Voz>,
    comandos: mpsc::Sender<Comando>,
    mut chegando: mpsc::Receiver<Comando>,
) {
    let minecraft = falar_com_o_minecraft(comandos.clone());
    let mut n = Nucleo {
        motor: disco.abrir(),
        disco,
        voz,
        paginas: Vec::new(),
        comandos,
        #[cfg(windows)]
        atalhos: Vec::new(),
        obs: None,
        voicemod: None,
        icones: Vec::new(),
        eleven: None,
        amazon: None,
        livepix: None,
        vigia: livepix::Vigia::default(),
        tikfinity: None,
        musica: None,
        passes: Passes::default(),
        minecraft,
        baixando: Default::default(),
        live: None,
        aquecida: false,
    };
    #[cfg(windows)]
    n.registrar_atalhos();
    n.ligar_obs(false);
    n.ligar_voicemod(false);
    n.voz.fora.ia.caprichar(n.motor.config.voz.caprichada);
    n.ligar_eleven();
    n.ligar_amazon(n.disco.conta_da_amazon());
    n.ligar_livepix(n.disco.conta_do_livepix());
    n.ligar_tikfinity();
    n.ligar_musica();
    n.motor.fuso = crate::uso::fuso();
    n.motor.abriu(agora());
    n.motor.conferir_minecraft();
    n.contar_vozes();
    n.cumprir();
    let inicio = Instant::now();
    let hora_inicio = agora();
    let mut juntar: Option<Instant> = None;
    let mut salvar: Option<Instant> = None;
    let mut medidor = Medidor::novo();
    let mut medir = inicio;
    let mut medidor_da_hora = Medidor::novo();
    let mut anotar = inicio + Duration::from_secs(60);
    loop {
        // O relógio do motor só acorda o laço quando ele tem hora marcada.
        let proximo = n.motor.proximo();
        let alarme = proximo.map(|em| {
            let falta = em.saturating_sub(agora().max(hora_inicio));
            Instant::now() + Duration::from_millis(falta)
        });
        let com_painel = n.paginas.iter().any(|p| p.papel == Papel::Painel);
        tokio::select! {
            comando = chegando.recv() => match comando {
                Some(Comando::Encerrar) | None => break,
                Some(comando) => n.tratar(comando),
            },
            () = async { n.live.as_mut().unwrap().await }, if n.live.is_some() => n.live = None,
            () = dormir(alarme), if alarme.is_some() => n.motor.tique(agora()),
            () = dormir(juntar), if juntar.is_some() => {
                juntar = None;
                for (assunto, mensagem) in n.motor.mudancas(agora()) {
                    n.espalhar(assunto, &mensagem);
                }
            }
            () = dormir(salvar), if salvar.is_some() => {
                salvar = None;
                n.motor.fuso = crate::uso::fuso();
                n.disco.salvar(&mut n.motor);
            }
            () = sleep_until(anotar) => {
                anotar = Instant::now() + ANOTAR;
                if let Some(uso) = medidor_da_hora.medir() {
                    n.anotar_uso(&uso, inicio.elapsed());
                }
            }
            () = sleep_until(medir), if com_painel => {
                medir = Instant::now() + MEDIR;
                if let Some(uso) = medidor.medir() {
                    let parte = json!({"t": "parte", "n": "uso", "v": uso}).to_string();
                    n.para_painel(&parte);
                }
            }
        }
        n.cumprir();
        if std::mem::take(&mut n.motor.salvar_config)
            && let Err(erro) = n.disco.salvar_config(&n.motor.config)
        {
            eprintln!("{erro}");
        }
        if juntar.is_none() && n.motor.tem_mudanca() {
            juntar = Some(Instant::now() + JUNTAR);
        }
        if salvar.is_none() && Disco::pendente(&n.motor) {
            salvar = Some(Instant::now() + SALVAR);
        }
    }
    n.disco.salvar(&mut n.motor);
}

async fn dormir(ate: Option<Instant>) {
    if let Some(ate) = ate {
        sleep_until(ate).await;
    }
}

/// Um pedido por vez, na ordem em que os presentes chegaram.
fn falar_com_o_minecraft(
    comandos: mpsc::Sender<Comando>,
) -> mpsc::Sender<(config::Minecraft, Vec<String>, De)> {
    let (envio, mut chegando) = mpsc::channel::<(config::Minecraft, Vec<String>, De)>(64);
    tokio::spawn(async move {
        while let Some((config, linhas, de)) = chegando.recv().await {
            let feito = minecraft::mandar(&config, &linhas).await;
            let _ = comandos.send(Comando::Minecraft(de, feito)).await;
        }
    });
    envio
}

impl Nucleo {
    fn tratar(&mut self, comando: Comando) {
        let hora = agora();
        match comando {
            Comando::Tiktok(noticia) => self.noticia(noticia, hora),
            Comando::Entrou(id, interesse, fila) => {
                let Interesse { papel, quer, alvo } = interesse;
                // A fila é maior que o retrato; se fechou, a página já saiu.
                for mensagem in self.motor.retrato(quer, hora) {
                    let _ = fila.try_send(mensagem.into());
                }
                self.paginas.push(Pagina {
                    id,
                    ouvida: Ouvida::Sim,
                    papel,
                    quer,
                    alvo,
                    lista: String::new(),
                    toca: String::new(),
                    fila,
                });
                self.listar_overlays();
                self.contar_fontes();
                self.dizer_quem_toca();
            }
            Comando::Ouvida(id, ouvida) => {
                if let Some(p) = self.paginas.iter_mut().find(|p| p.id == id) {
                    p.ouvida = ouvida;
                }
                self.dizer_quem_toca();
            }
            Comando::Saiu(id) => {
                self.paginas.retain(|p| p.id != id);
                self.contar_fontes();
                self.dizer_quem_toca();
            }
            Comando::Pedido(pedido, resposta) => {
                let _ = resposta.send(self.pedido(pedido, hora));
            }
            Comando::Falou(numero, ms) => {
                if let Some((efeito, volume)) = self.motor.fala_pronta(numero, ms, hora) {
                    let url = format!("/voz/{numero}.wav");
                    let volume = volume.unwrap_or(self.motor.config.voz.volume);
                    let v = json!({"url": url, "volume": volume, "efeito": efeito});
                    self.para_audio(&json!({"t": "voz", "v": v}).to_string());
                }
            }
            Comando::NaoFalou(numero, erro) => self.motor.fala_falhou(numero, erro, hora),
            Comando::TeclasRecusadas(teclas) => self.motor.atalhos_falharam(teclas),
            Comando::Acao(nome, dados) => {
                let _ = self.motor.acao(&nome, &dados, hora);
            }
            #[cfg(windows)]
            Comando::AcaoDoLeve(nome, dados, resposta) => {
                let _ = resposta.send(self.motor.acao(&nome, &dados, hora));
            }
            // Uma notícia da ligação que acabou de ser trocada não vale.
            Comando::Obs(situacao) => {
                if self.obs.is_some() {
                    let ligou = situacao.estado == obs::Estado::Ligado && !self.motor.obs_ligado();
                    self.motor.obs_mudou(situacao);
                    if ligou {
                        let comandos = self.comandos.clone();
                        tokio::spawn(async move {
                            sleep(ESPERAR_PAGINAS).await;
                            let _ = comandos.send(Comando::ConferirObs).await;
                        });
                    }
                }
            }
            // Com o OBS aberto antes do app, a fonte fica numa página de erro para sempre.
            Comando::ConferirObs => {
                let abertos = self.paginas.iter().filter_map(|p| p.alvo.clone()).collect();
                let pedido = obs::Pedido::RecarregarParadas(abertos);
                if let Some(obs) = &self.obs {
                    let _ = obs.pedidos.try_send(pedido);
                }
            }
            Comando::PedirIcone(de, resposta) => {
                self.icones.retain(|(_, r)| !r.is_closed());
                let ligado = self.motor.voicemod_ligado();
                if let Some(v) = self.voicemod.as_ref().filter(|_| ligado) {
                    let _ = v.pedidos.try_send(voicemod::Pedido::Icone(de.clone()));
                    self.icones.push((de, resposta));
                }
            }
            Comando::IconeDoVoicemod(de, imagem) => {
                for (_, resposta) in self.icones.extract_if(.., |(i, _)| *i == de) {
                    let _ = resposta.send(imagem.clone());
                }
            }
            Comando::SomDoVoicemod(vez, aviso) => {
                if vmsom::atual(vez) {
                    self.motor.som_do_voicemod(aviso);
                }
            }
            Comando::Voicemod(situacao) => {
                if self.voicemod.is_some() {
                    self.motor.voicemod_mudou(situacao);
                }
            }
            Comando::Eleven(situacao) => self.motor.eleven_mudou(situacao),
            Comando::Amazon(situacao) => self.motor.amazon_mudou(situacao),
            // Podem chegar uns últimos depois de sair da conta.
            Comando::Livepix(situacao) => {
                if self.livepix.is_some() {
                    self.motor.livepix_mudou(situacao);
                }
            }
            Comando::Pix(e) => {
                if self.livepix.is_some() {
                    self.motor.evento(*e, hora);
                }
            }
            Comando::LivepixRecusou(erro) => self.motor.livepix_recusou(&erro),
            Comando::Tikfinity(recado) => self.do_tikfinity(recado, hora),
            // Pode chegar uma última depois de desligar.
            Comando::Musica(situacao) => {
                let ligada = self.musica.is_some();
                self.motor.musica_mudou(situacao.filter(|_| ligada));
            }
            Comando::Carta(de, erro) => self.motor.carta_voltou(de, &erro),
            Comando::Minecraft(de, feito) => self.motor.minecraft_voltou(de, feito),
            Comando::VozIa(parte, situacao) => {
                // Pode chegar uma última depois de cancelar.
                if self.baixando[parte as usize].is_none() {
                    return;
                }
                let acabou = matches!(situacao.estado, vozia::Estado::Pronta | vozia::Estado::Erro);
                self.motor.voz_ia_mudou(parte, situacao);
                if acabou {
                    self.baixando[parte as usize] = None;
                    self.contar_vozes();
                }
            }
            Comando::Encomenda(volta) => self.motor.encomenda_voltou(volta, hora),
            Comando::EntrouNoSpotify(cliente, feito) => {
                self.motor.entrou_no_spotify(cliente, feito);
            }
            Comando::Spotify(estado, codigo, resposta) => {
                let entrada = self.motor.entrada_do_spotify(&estado);
                let (Some(entrada), Some(codigo)) = (entrada, codigo) else {
                    let _ = resposta.send(Err("a conta não foi conectada".into()));
                    return;
                };
                let (comandos, passes) = (self.comandos.clone(), self.passes.clone());
                tokio::spawn(async move {
                    let feito = acervo::entrar(&entrada, &codigo, &passes).await;
                    let _ = resposta.send(feito.clone().map(drop));
                    let pronto = Comando::EntrouNoSpotify(entrada.cliente, feito);
                    let _ = comandos.send(pronto).await;
                });
            }
            Comando::JanelaLeve(resposta) => {
                let _ = resposta.send(self.motor.janela_leve(agora()));
            }
            #[cfg(windows)]
            Comando::Leve(resposta) => {
                let _ = resposta.send(self.motor.resumo_leve(agora()));
            }
            Comando::Planilha(resposta) => {
                let _ = resposta.send(self.motor.planilha());
            }
            Comando::Guardar(importando, resposta) => {
                let no_ar = importando && self.motor.ao_vivo() == Some(true);
                let _ = resposta.send(if no_ar {
                    Err("a live está no ar: termine antes de importar".into())
                } else {
                    self.disco.salvar(&mut self.motor);
                    self.disco.salvar_config(&self.motor.config)
                });
            }
            Comando::Encerrar => {}
        }
    }

    fn noticia(&mut self, noticia: Noticia, hora: u64) {
        match noticia {
            Noticia::Estado(estado, texto) => {
                let voz = &self.motor.config.voz;
                let de_ia = voz.sortear || self.voz.fora.ia.tem(&voz.voz);
                if estado == Estado::AoVivo && !self.aquecida && voz.ligada && de_ia {
                    self.aquecida = true;
                    self.voz.aquecer(if voz.sortear { "" } else { &voz.voz });
                }
                self.motor.conexao(estado, &texto, hora);
                // Entrar na live ou sair dela muda quem faz o som.
                self.dizer_quem_toca();
            }
            Noticia::Sala(sala) => self.motor.sala(&sala, hora),
            Noticia::Publico(quantos) => {
                self.motor.publico(quantos, hora);
                if let Some(a) = &mut self.tikfinity {
                    a.mandar(conexao::publico(quantos));
                }
            }
            Noticia::Acabou => {
                self.motor.live_acabou(hora);
                self.dizer_quem_toca();
            }
            Noticia::Evento(mut e, mensagem) => {
                if mensagem == 0 || self.motor.nova(&mensagem.to_string()) {
                    self.disco.aprender_presente(&e);
                    let meus = &self.motor.config.presentes_meus;
                    self.disco.completar_imagem(&mut e, meus);
                    let copia = self.alguem_ouve().then(|| e.clone());
                    self.motor.evento(*e, hora);
                    if let (Some(e), Some(a)) = (copia, &mut self.tikfinity) {
                        // Sem número, os programas achariam que é repetida.
                        let numero = match mensagem {
                            0 => fastrand::i64(1..),
                            numero => numero,
                        };
                        let curtidas = self.motor.sessao.numeros.curtidas;
                        if let Some(texto) = conexao::traduzir(&e, numero, curtidas, hora) {
                            a.mandar(texto);
                        }
                    }
                }
            }
        }
    }

    fn pedido(&mut self, pedido: Pedido, hora: u64) -> Result<Value, String> {
        match pedido {
            Pedido::Config(secao, valor) => {
                self.motor.trocar_config(&secao, valor, hora)?;
                self.disco.salvar_config(&self.motor.config)?;
                if secao == "obs" {
                    // Conectar de novo com os mesmos dados é um pedido para tentar já.
                    self.ligar_obs(!self.motor.obs_ligado());
                }
                if matches!(&*secao, "regras" | "alertas") {
                    self.vigiar_livepix();
                }
                if secao == "voicemod" {
                    self.ligar_voicemod(!self.motor.voicemod_ligado());
                }
                if secao == "voz" {
                    self.voz.fora.ia.caprichar(self.motor.config.voz.caprichada);
                }
                if secao == "elevenlabs" {
                    // Favoritar uma voz não pode derrubar a conta.
                    let config = &self.motor.config.elevenlabs;
                    let eleven = &self.voz.fora.eleven;
                    if !config.ligado || eleven.precisa_ler(config) {
                        self.ligar_eleven();
                    } else {
                        eleven.ajustar(config);
                    }
                }
                if secao == "tikfinity" {
                    self.ligar_tikfinity();
                    self.rever_programas(hora);
                }
                #[cfg(windows)]
                if secao == "local" {
                    crate::janela::iniciar_com_windows(self.motor.config.local.iniciar)?;
                }
            }
            Pedido::Perfil(acao, indice, nome) => {
                self.motor.perfil(&acao, indice, &nome, hora)?;
                self.vigiar_livepix();
                self.disco.salvar_config(&self.motor.config)?;
            }
            Pedido::Acao(nome, _) if nome == "obs_atualizar" => {
                let pronto = self.obs.as_ref().filter(|_| self.motor.obs_ligado());
                match pronto {
                    Some(obs) => drop(obs.pedidos.try_send(obs::Pedido::Ler)),
                    None => self.ligar_obs(true),
                }
            }
            Pedido::Acao(nome, _) if nome == "voicemod_atualizar" => {
                self.disco.esquecer_icones();
                let pronto = self.voicemod.as_ref();
                match pronto.filter(|_| self.motor.voicemod_ligado()) {
                    Some(v) => drop(v.pedidos.try_send(voicemod::Pedido::Ler)),
                    None => self.ligar_voicemod(true),
                }
            }
            Pedido::Acao(nome, _) if nome == "eleven_atualizar" => self.ligar_eleven(),
            Pedido::Acao(nome, dados) if nome == "amazon_conectar" => {
                let conta = amazon::colada(&dados)?;
                self.disco.guardar_conta_da_amazon(&conta)?;
                self.ligar_amazon(Some(conta));
            }
            Pedido::Acao(nome, _) if nome == "amazon_atualizar" => {
                self.ligar_amazon(self.disco.conta_da_amazon());
            }
            Pedido::Acao(nome, _) if nome == "amazon_sair" => {
                self.disco.esquecer_conta_da_amazon();
                self.ligar_amazon(None);
            }
            Pedido::Acao(nome, dados) if nome == "livepix_conectar" => {
                let conta = livepix::Conta::colada(&dados)?;
                self.disco.guardar_conta_do_livepix(&conta)?;
                self.ligar_livepix(Some(conta));
            }
            Pedido::Acao(nome, _) if nome == "livepix_sair" => {
                self.disco.esquecer_conta_do_livepix();
                self.ligar_livepix(None);
            }
            Pedido::Acao(nome, _) if nome == "livepix_atualizar" => {
                let parado = self.livepix.as_ref().is_none_or(|l| l.tarefa.is_finished());
                match self.livepix.as_ref().filter(|_| !parado) {
                    Some(l) => drop(l.pedidos.try_send(livepix::Pedido::Ler)),
                    None => self.ligar_livepix(self.disco.conta_do_livepix()),
                }
            }
            Pedido::Acao(nome, dados) if nome == "tikfinity_decidir" => {
                let chave = dados["chave"].as_str().unwrap_or_default();
                self.decidir_programa(chave, dados["aprova"].as_bool(), hora);
            }
            Pedido::Acao(nome, dados) if nome == "tikfinity_apelidar" => {
                let texto = |c: &str| dados[c].as_str().unwrap_or_default();
                self.motor.apelidar_programa(texto("chave"), texto("apelido"), hora)?;
            }
            Pedido::Acao(nome, _) if nome == "tikfinity_testar" => {
                let ouvindo = self.alguem_ouve();
                let atendimento = self.tikfinity.as_mut().filter(|_| ouvindo);
                let atendimento = atendimento
                    .ok_or("nenhum programa está conectado: abra o jogo e tente de novo")?;
                for mensagem in conexao::teste(hora) {
                    atendimento.mandar(mensagem);
                }
            }
            Pedido::Acao(nome, mut dados) if nome == "testar_regra" => {
                let regra = serde_json::from_value(dados["regra"].clone());
                let mut e = acoes::exemplo(&regra.map_err(|e| e.to_string())?, hora);
                self.disco.completar_teste(&mut e, &self.motor.config.presentes_meus);
                dados["evento"] = json!(e);
                self.motor.acao(&nome, &dados, hora)?;
            }
            Pedido::Acao(nome, dados) => self.motor.acao(&nome, &dados, hora)?,
            Pedido::Teste(mut e) => {
                self.disco.completar_teste(&mut e, &self.motor.config.presentes_meus);
                self.motor.evento(*e, hora);
            }
            Pedido::Conectar(usuario) => {
                let usuario = limpar_usuario(&usuario).ok_or("digite o @ do seu canal")?;
                self.motor.trocar_config("usuario", json!(usuario), hora)?;
                self.disco.salvar_config(&self.motor.config)?;
                // Trocar a conexão descarta a anterior, e isso fecha o socket dela.
                self.live = Some(Box::pin(tiktok::acompanhar(usuario, self.comandos.clone())));
                self.motor.conexao(Estado::Conectando, "", hora);
            }
            Pedido::Desconectar => {
                self.live = None;
                self.motor.conexao(Estado::Desligado, "", hora);
                self.dizer_quem_toca();
            }
            Pedido::Overlays(alvo) => return Ok(lista_do_link(&self.motor, &alvo)["v"].take()),
            Pedido::Pessoas(busca, ordem, pagina) => {
                return Ok(self.motor.pessoas(&busca, &ordem, pagina));
            }
            Pedido::Extrato(usuario) => return Ok(self.motor.extrato(&usuario)),
            Pedido::Lives => return Ok(json!(self.motor.todas_as_lives())),
            Pedido::Presentes => return Ok(json!(self.disco.presentes_com(&self.motor.config.presentes_meus))),
        }
        Ok(Value::Null)
    }

    fn cumprir(&mut self) {
        for saida in self.motor.saidas() {
            match saida {
                Saida::Todos(assunto, mensagem) => {
                    self.espalhar(assunto, &mensagem);
                    if assunto == CONFIG {
                        #[cfg(windows)]
                        self.registrar_atalhos();
                        self.listar_overlays();
                        self.dizer_quem_toca();
                        self.contar_fontes();
                        self.ligar_musica();
                    }
                }
                Saida::Audio(mensagem) => self.para_audio(&mensagem),
                // O overlay de alerta aberto toca junto com a própria animação.
                Saida::SomDoAlerta(mensagem) => {
                    if !self.alerta_com_som() {
                        self.para_audio(&mensagem);
                    }
                }
                Saida::Painel(mensagem) => self.para_painel(&mensagem),
                Saida::Prova(mensagem) => self.para_overlays(&mensagem),
                Saida::Falar(fala) => self.voz.falar(fala),
                Saida::CalarFala => self.espalhar(AUDIO, r#"{"t":"calar_fala"}"#),
                Saida::Calar => self.espalhar(AUDIO, r#"{"t":"calar"}"#),
                Saida::Tecla { tecla, ms, vezes } => crate::teclado::apertar(tecla, ms, vezes),
                Saida::Obs(pedido) => {
                    if let Some(obs) = &self.obs {
                        let _ = obs.pedidos.try_send(pedido);
                    }
                }
                Saida::Livepix(pedido) => {
                    if let Some(l) = &self.livepix {
                        let _ = l.pedidos.try_send(pedido);
                    }
                }
                Saida::Voicemod(pedido) => {
                    if let Some(voicemod) = &self.voicemod {
                        match &pedido {
                            voicemod::Pedido::Som(id, limpo) => vmsom::acompanhar(
                                id.clone(),
                                *limpo,
                                self.motor.se_ouvindo(),
                                self.disco.pasta().to_owned(),
                                self.comandos.clone(),
                            ),
                            voicemod::Pedido::PararSons => vmsom::parar(),
                            _ => {}
                        }
                        let _ = voicemod.pedidos.try_send(pedido);
                    }
                }
                Saida::Musica(pedido) => {
                    if let Some(musica) = &self.musica {
                        let _ = musica.send(pedido);
                    }
                }
                Saida::Carta(carta) => {
                    let comandos = self.comandos.clone();
                    tokio::spawn(async move {
                        if let Err(erro) = correio::mandar(&carta).await {
                            let _ = comandos.send(Comando::Carta(carta.de, erro)).await;
                        }
                    });
                }
                Saida::Encomenda(encomenda, servico) => {
                    let (comandos, passes) = (self.comandos.clone(), self.passes.clone());
                    tokio::spawn(async move {
                        for volta in acervo::atender(encomenda, servico, passes).await {
                            let _ = comandos.send(Comando::Encomenda(volta)).await;
                        }
                    });
                }
                Saida::Minecraft(linhas, de) => {
                    let config = self.motor.config.minecraft.clone();
                    if self
                        .minecraft
                        .try_send((config, linhas, de.clone()))
                        .is_err()
                    {
                        let erro = "o servidor está atrasado".into();
                        self.motor.minecraft_voltou(de, Err(erro));
                    }
                }
                Saida::VozIa(parte, pedido) => self.mexer_na_voz_ia(parte, pedido),
                Saida::EsquecerSpotify => self.passes = Passes::default(),
                Saida::Abrir(endereco) => {
                    if let Err(erro) = crate::servidor::abrir_no_computador(endereco.as_ref()) {
                        eprintln!("não consegui abrir {endereco}: {erro}");
                    }
                }
                Saida::Listar => {
                    self.listar_overlays();
                    self.dizer_quem_toca();
                    self.contar_fontes();
                }
            }
        }
        self.contar_ao_tikfinity();
    }

    fn alguem_ouve(&self) -> bool {
        let atendimento = self.tikfinity.as_ref();
        atendimento.is_some_and(|a| !a.programas.is_empty())
    }

    fn ligar_tikfinity(&mut self) {
        let ligado = self.motor.config.tikfinity.ligado;
        if ligado == self.tikfinity.is_some() {
            return;
        }
        self.tikfinity = ligado.then(|| Atendimento {
            estado: conexao::Estado::default(),
            ocupa: String::new(),
            programas: Vec::new(),
            esperando: Vec::new(),
            chaves: Chaves::default(),
            ao_vivo: false,
            tarefa: tokio::spawn(conexao::atender(self.comandos.clone())).abort_handle(),
        });
    }

    fn do_tikfinity(&mut self, recado: conexao::Recado, hora: u64) {
        // Pode chegar um último depois de desligar: o programa é solto aqui.
        let Some(a) = &mut self.tikfinity else { return };
        match recado {
            conexao::Recado::Estado(estado, quem) => (a.estado, a.ocupa) = (estado, quem),
            conexao::Recado::Entrou(programa) => {
                a.esperando.push(programa);
                self.rever_programas(hora);
            }
            conexao::Recado::Saiu(id) => {
                a.programas.retain(|p| p.id != id);
                a.esperando.retain(|p| p.id != id);
            }
            // Quem espera aprovação não manda nada no app.
            conexao::Recado::Pediu(id, _) if !a.programas.iter().any(|p| p.id == id) => {}
            conexao::Recado::Pediu(id, pedido) => {
                match self.motor.pedido_do_tikfinity(&pedido, hora) {
                    Ok(Some(resposta)) => {
                        if let Some(p) = a.programas.iter().find(|p| p.id == id) {
                            let _ = p.fila.try_send(resposta.into());
                        }
                    }
                    Ok(None) => {}
                    Err(erro) => {
                        self.para_painel(&json!({"t": "aviso", "v": erro}).to_string());
                    }
                }
            }
        }
    }

    /// Separa de novo quem entra, quem espera e quem fica de fora.
    fn rever_programas(&mut self, hora: u64) {
        let Some(a) = &mut self.tikfinity else { return };
        let assistindo = self.motor.sessao.numeros.assistindo;
        let mut novos = Vec::new();
        // Solto, o programa é desconectado.
        a.programas.retain(|p| self.motor.config.tikfinity.aprova(&p.quem.chave) != Some(false));
        for p in std::mem::take(&mut a.esperando) {
            match self.motor.config.tikfinity.aprova(&p.quem.chave) {
                Some(true) => {
                    novos.push(conhecido(&p));
                    a.receber(p, assistindo);
                }
                Some(false) => {}
                None => a.esperando.push(p),
            }
        }
        for quem in novos {
            let guardados = &self.motor.config.tikfinity.aprovados;
            if !quem.chave.is_empty() && !guardados.iter().any(|c| c.chave == quem.chave) {
                self.motor.decidir_programa(quem, Some(true), hora);
            }
        }
    }

    /// `None` esquece: o programa volta a pedir.
    fn decidir_programa(&mut self, chave: &str, aprova: Option<bool>, hora: u64) {
        let config = &self.motor.config.tikfinity;
        let guardados = config.aprovados.iter().chain(&config.bloqueados);
        let mut quem = guardados.into_iter().find(|c| c.chave == chave).cloned();
        let assistindo = self.motor.sessao.numeros.assistindo;
        if let Some(a) = &mut self.tikfinity {
            let deste = |p: &conexao::Programa| Atendimento::chave(p) == chave;
            quem = quem.or_else(|| {
                let todos = a.esperando.iter().chain(&a.programas);
                todos.into_iter().find(|p| deste(p)).map(conhecido)
            });
            let (dele, outros) = std::mem::take(&mut a.esperando).into_iter().partition(deste);
            a.esperando = outros;
            let mut dele: Vec<_> = dele;
            if aprova == Some(true) {
                dele.drain(..).for_each(|p| a.receber(p, assistindo));
            } else {
                // Solto aqui, ele desconecta, e volta a pedir se foi esquecido.
                a.programas.retain(|p| !deste(p));
            }
        }
        if let Some(quem) = quem {
            self.motor.decidir_programa(quem, aprova, hora);
        }
    }

    /// O painel sabe quem está conectado, e os programas, o que está ligado.
    fn contar_ao_tikfinity(&mut self) {
        let Some(a) = &mut self.tikfinity else {
            self.motor.tikfinity_mudou(Default::default());
            return;
        };
        let chaves = self.motor.chaves();
        if a.chaves != chaves {
            a.chaves = chaves;
            a.mandar(chaves.mensagem());
        }
        if let Some(ao_vivo) = self.motor.ao_vivo().filter(|v| *v != a.ao_vivo) {
            a.ao_vivo = ao_vivo;
            a.mandar(conexao::ao_vivo(ao_vivo));
        }
        self.motor.tikfinity_mudou(a.situacao());
    }

    /// Uma parte pode trazer ou apagar a biblioteca que serve às outras. O erro
    /// de uma fica na tela até a pessoa tentar de novo.
    fn contar_vozes(&mut self) {
        for parte in vozia::Parte::TODAS {
            let com_erro = self.motor.voz_ia_estado(parte) == vozia::Estado::Erro;
            if self.baixando[parte as usize].is_none() && !com_erro {
                self.motor.voz_ia_mudou(parte, self.voz.fora.ia.situacao(parte));
            }
        }
    }

    fn mexer_na_voz_ia(&mut self, parte: vozia::Parte, pedido: vozia::Pedido) {
        let vaga = &mut self.baixando[parte as usize];
        if let Some(baixando) = vaga.take() {
            // Um segundo clique em Baixar não começa de novo.
            if pedido == vozia::Pedido::Baixar && !baixando.is_finished() {
                *vaga = Some(baixando);
                return;
            }
            baixando.abort();
        }
        let ia = self.voz.fora.ia.clone();
        let situacao = match pedido {
            vozia::Pedido::Baixar => {
                let tarefa = tokio::spawn(ia.baixar(parte, self.comandos.clone()));
                *vaga = Some(tarefa.abort_handle());
                return;
            }
            vozia::Pedido::Cancelar => ia.situacao(parte),
            vozia::Pedido::Apagar => match ia.apagar(parte) {
                Ok(()) => ia.situacao(parte),
                Err(erro) => ia.erro(parte, erro),
            },
        };
        self.motor.voz_ia_mudou(parte, situacao);
        self.contar_vozes();
    }

    /// O texto é partilhado entre as páginas. Quem não dá conta é desligado,
    /// reconecta sozinho e recebe um retrato novo.
    fn espalhar(&mut self, assunto: u64, mensagem: &str) {
        let texto = Utf8Bytes::from(mensagem);
        self.paginas
            .retain(|p| p.quer & assunto == 0 || p.fila.try_send(texto.clone()).is_ok());
    }

    fn para_painel(&mut self, mensagem: &str) {
        let texto = Utf8Bytes::from(mensagem);
        self.paginas
            .retain(|p| p.papel != Papel::Painel || p.fila.try_send(texto.clone()).is_ok());
    }

    fn para_overlays(&mut self, mensagem: &str) {
        let texto = Utf8Bytes::from(mensagem);
        self.paginas
            .retain(|p| p.alvo.is_none() || p.fila.try_send(texto.clone()).is_ok());
    }

    /// Só uma página recebe voz e som solto, para não sair em dobro.
    fn para_audio(&mut self, mensagem: &str) {
        if let Some(i) = self.quem_toca() {
            let _ = self.paginas[i].fila.try_send(Utf8Bytes::from(mensagem));
        }
    }

    /// Fora da live, o painel: a fonte aberta no OBS quase nunca é ouvida por
    /// quem está no PC. Com a live no ar, o OBS, que é o que o público ouve.
    fn quem_toca(&self) -> Option<usize> {
        let local = &self.motor.config.local;
        quem_toca(&self.paginas, self.painel_antes(), local.painel)
    }

    fn painel_antes(&self) -> bool {
        match self.motor.config.local.som_onde {
            OndeToca::Auto => self.motor.ao_vivo() == Some(false),
            OndeToca::Painel => true,
            OndeToca::Obs => false,
        }
    }

    /// Que página faz o som de cada overlay. O mesmo overlay aberto no link
    /// único e no separado toca numa só, a mais recente.
    fn donos(&self) -> Vec<(usize, &Overlay)> {
        let mut donos: Vec<(usize, &Overlay)> = Vec::new();
        for (i, p) in self.paginas.iter().enumerate().rev() {
            let serve = p.quer & AUDIO != 0 && p.ouvida != Ouvida::Nao;
            let Some(alvo) = p.alvo.as_deref().filter(|_| serve) else {
                continue;
            };
            for o in com_os_de_dentro(&self.motor, alvo) {
                if self.motor.escondido(&o.id) {
                    continue;
                }
                if !donos.iter().any(|(_, d)| d.id == o.id) {
                    donos.push((i, o));
                }
            }
        }
        // Dois overlays que mostram o mesmo alerta também não tocam em dobro.
        let alertas = donos.iter().map(|(_, o)| *o).filter(|o| de_alerta(o));
        let vozes = vozes_dos_alertas(alertas.collect());
        donos.retain(|(_, o)| !de_alerta(o) || vozes.contains(&o.id));
        donos
    }

    fn alerta_com_som(&self) -> bool {
        self.donos().iter().any(|(_, o)| de_alerta(o))
    }

    /// Cada página da galeria sabe quais dos seus overlays fazem som, e em que
    /// volume. O simulador do painel só faz som sem overlay de alerta aberto.
    fn dizer_quem_toca(&mut self) {
        let volume = self.motor.volume_geral();
        let donos = self.donos();
        let com_alerta = donos.iter().any(|(_, o)| de_alerta(o));
        let no_painel = if com_alerta && !self.painel_antes() {
            0
        } else {
            100
        };
        let avisos: Vec<String> = (0..self.paginas.len())
            .map(|i| {
                let meus = donos.iter().filter(|(dono, _)| *dono == i);
                let ids: Vec<&str> = meus.map(|(_, o)| o.id.as_str()).collect();
                let v = match self.paginas[i].papel {
                    Papel::Painel => no_painel,
                    Papel::Overlay => volume,
                };
                json!({"t": "toca", "v": v, "ids": ids, "alerta": com_alerta}).to_string()
            })
            .collect();
        // Dois tocadores do YouTube tocariam a mesma música em dobro.
        let dono = self.paginas.iter().rposition(e_tocador);
        for (i, p) in self.paginas.iter_mut().enumerate() {
            let aviso = json!({"t": "dono", "v": Some(i) == dono}).to_string();
            if e_tocador(p) && p.toca != aviso {
                let _ = p.fila.try_send(Utf8Bytes::from(aviso.as_str()));
                p.toca = aviso;
            }
        }
        for (p, aviso) in self.paginas.iter_mut().zip(avisos) {
            let serve = p.papel == Papel::Painel || p.alvo.is_some();
            if serve && p.quer & AUDIO != 0 && p.toca != aviso {
                let _ = p.fila.try_send(Utf8Bytes::from(aviso.as_str()));
                p.toca = aviso;
            }
        }
    }

    /// Cada página da galeria recebe só os overlays que desenha, e só se mudaram.
    fn listar_overlays(&mut self) {
        for p in &mut self.paginas {
            let Some(alvo) = p.alvo.as_ref().filter(|_| !e_tocador(p)) else {
                continue;
            };
            let lista = lista_do_link(&self.motor, alvo).to_string();
            if lista != p.lista {
                let _ = p.fila.try_send(Utf8Bytes::from(lista.as_str()));
                p.lista = lista;
            }
        }
    }

    fn anotar_uso(&self, uso: &crate::uso::Uso, aberto: Duration) {
        let sim = |v: bool| if v { "sim" } else { "não" };
        let linha = format!(
            "{:.1} MB e {:.2}% aos {} min; música {}, OBS {}, Voicemod {}, páginas {}",
            uso.ram_mb,
            uso.cpu,
            aberto.as_secs() / 60,
            sim(self.musica.is_some()),
            sim(self.obs.is_some()),
            sim(self.voicemod.is_some()),
            self.paginas.len(),
        );
        self.disco.anotar_memoria(&linha);
    }

    /// Só olha o que está tocando se a pessoa usa os pedidos de música.
    fn ligar_musica(&mut self) {
        match (self.motor.config.musica.ligado, &self.musica) {
            (true, None) => self.musica = musica::acompanhar(self.comandos.clone()).ok(),
            (false, Some(_)) => {
                self.musica = None;
                self.motor.musica_mudou(None);
            }
            _ => {}
        }
    }

    /// Liga, troca ou desliga a conversa com o OBS, conforme a configuração.
    fn ligar_obs(&mut self, de_novo: bool) {
        let config = self.motor.config.obs.clone();
        let mesma = self.obs.as_ref().is_some_and(|o| o.config == config);
        if mesma && !de_novo {
            return;
        }
        self.obs = config.ligado.then(|| {
            let (pedidos, chegando) = mpsc::channel(64);
            let comandos = self.comandos.clone();
            let tarefa = tokio::spawn(obs::acompanhar(config.clone(), comandos, chegando));
            Ligacao {
                config,
                pedidos,
                tarefa: tarefa.abort_handle(),
            }
        });
        self.motor.obs_mudou(Default::default());
    }

    fn ligar_voicemod(&mut self, de_novo: bool) {
        let config = self.motor.config.voicemod.clone();
        let mesma = self.voicemod.as_ref().is_some_and(|v| v.config == config);
        if mesma && !de_novo {
            return;
        }
        self.voicemod = config.ligado.then(|| {
            let (pedidos, chegando) = mpsc::channel(64);
            let comandos = self.comandos.clone();
            let tarefa = tokio::spawn(voicemod::acompanhar(config.clone(), comandos, chegando));
            Ligacao {
                config,
                pedidos,
                tarefa: tarefa.abort_handle(),
            }
        });
        self.motor.voicemod_mudou(Default::default());
    }

    fn ligar_livepix(&mut self, conta: Option<livepix::Conta>) {
        self.livepix = None;
        let mut situacao = livepix::Situacao::default();
        if let Some(conta) = conta {
            situacao.tem_conta = true;
            situacao.estado = livepix::Estado::Conectando;
            self.vigiar_livepix();
            let (pedidos, chegando) = mpsc::channel(16);
            let comandos = self.comandos.clone();
            let vigia = self.vigia.clone();
            let tarefa = tokio::spawn(livepix::acompanhar(conta, vigia, comandos, chegando));
            self.livepix = Some(Ligacao {
                config: (),
                pedidos,
                tarefa: tarefa.abort_handle(),
            });
        }
        self.motor.livepix_mudou(situacao);
    }

    /// Só lê de lá o que algum alerta ou ação da pessoa usa.
    fn vigiar_livepix(&self) {
        let (assinaturas, recompensas) = self.motor.livepix_vigia();
        let ordem = std::sync::atomic::Ordering::Relaxed;
        self.vigia.assinaturas.store(assinaturas, ordem);
        self.vigia.recompensas.store(recompensas, ordem);
    }

    fn ligar_eleven(&mut self) {
        if let Some(antes) = self.eleven.take() {
            antes.abort();
        }
        let config = self.motor.config.elevenlabs.clone();
        let eleven = self.voz.fora.eleven.clone();
        let mut situacao = eleven::Situacao::default();
        if config.ligado {
            situacao.estado = eleven::Estado::Conectando;
            let tarefa = tokio::spawn(eleven.ligar(config, self.comandos.clone()));
            self.eleven = Some(tarefa.abort_handle());
        } else {
            eleven.desligar();
        }
        self.motor.eleven_mudou(situacao);
    }

    fn ligar_amazon(&mut self, conta: Option<livepix::Conta>) {
        if let Some(antes) = self.amazon.take() {
            antes.abort();
        }
        let amazon = self.voz.fora.amazon.clone();
        let mut situacao = amazon::Situacao::default();
        if let Some(conta) = conta {
            situacao.tem_conta = true;
            situacao.estado = eleven::Estado::Conectando;
            let tarefa = tokio::spawn(amazon.ligar(conta, self.comandos.clone()));
            self.amazon = Some(tarefa.abort_handle());
        } else {
            amazon.desligar();
        }
        self.motor.amazon_mudou(situacao);
    }

    /// Manda ao Windows as teclas de atalho, se alguma mudou.
    #[cfg(windows)]
    fn registrar_atalhos(&mut self) {
        let atalhos = atalhos(&self.motor.config);
        if atalhos != self.atalhos {
            self.atalhos.clone_from(&atalhos);
            crate::janela::avisar(crate::janela::Aviso::Atalhos(atalhos));
        }
    }

    fn contar_fontes(&mut self) {
        let overlays = || {
            let certa = |p: &&Pagina| p.papel == Papel::Overlay && !e_tocador(p);
            self.paginas.iter().filter(certa)
        };
        // Quais links estão abertos, para o painel mostrar em cada overlay.
        let abertos: Vec<_> = overlays().filter_map(|p| p.alvo.as_deref()).collect();
        let no_ar = abertos
            .iter()
            .flat_map(|a| com_os_de_dentro(&self.motor, a));
        let no_ar: std::collections::BTreeSet<_> = no_ar
            .filter(|o| !self.motor.escondido(&o.id))
            .map(|o| o.id.as_str())
            .collect();
        let v = json!({"overlays": overlays().count(), "abertos": abertos, "no_ar": no_ar});
        let abertos = abertos.into_iter().map(str::to_owned).collect();
        self.motor.links_abertos(abertos);
        let tocador = self.paginas.iter().any(e_tocador);
        self.motor.tocador_aberto(tocador, agora());
        let parte = json!({"t": "parte", "n": "fontes", "v": v});
        self.para_painel(&parte.to_string());
    }
}

/// O link único mais recente, depois o último link separado. Página que não
/// seria ouvida só serve quando não há outra.
fn quem_toca(paginas: &[Pagina], painel_antes: bool, com_painel: bool) -> Option<usize> {
    let ultima = |serve: &dyn Fn(&Pagina) -> bool| {
        let toca = |p: &Pagina| p.quer & AUDIO != 0 && serve(p);
        paginas.iter().rposition(toca)
    };
    let junta = |link: &str| link == "tela" || link.starts_with("cena/");
    let do_obs = |p: &Pagina| p.papel == Papel::Overlay;
    let painel = || ultima(&|p| p.papel == Papel::Painel);
    painel()
        .filter(|_| painel_antes)
        .or_else(|| ultima(&|p| p.ouvida == Ouvida::Sim && p.alvo.as_deref().is_some_and(junta)))
        .or_else(|| ultima(&|p| p.ouvida == Ouvida::Sim && do_obs(p)))
        .or_else(|| painel().filter(|_| com_painel))
        .or_else(|| ultima(&|p| p.ouvida == Ouvida::Fora && do_obs(p)))
        .or_else(|| ultima(&do_obs))
}

/// A página do tocador do YouTube, que vive dentro do overlay dele.
fn e_tocador(p: &Pagina) -> bool {
    p.alvo.as_deref() == Some(TOCADOR)
}

/// Todas as teclas de atalho. As do app vêm primeiro: numa repetida, valem elas.
#[cfg_attr(not(windows), allow(dead_code))]
fn atalhos(config: &Config) -> Vec<Atalho> {
    let mapa = &config.teclas.mapa;
    let com_placar = config.overlays.iter().any(|o| o.tipo == "placar");
    let do_app = [
        (&mapa.pausar, "pausar", Value::Null),
        (&mapa.calar, "calar", Value::Null),
        (&mapa.limpar, "limpar", Value::Null),
        (&mapa.pular, "pular", Value::Null),
        (&mapa.repetir, "repetir", Value::Null),
        (&mapa.parar_sons, "parar_sons", Value::Null),
        (&mapa.sem_presentes, "sem_presentes", Value::Null),
        (&mapa.sem_som_presentes, "sem_som_presentes", Value::Null),
        (&mapa.placar_mais, "placar", json!({"quanto": 1})),
        (&mapa.placar_menos, "placar", json!({"quanto": -1})),
        (&mapa.batalha_seguir, "batalha_seguir", Value::Null),
        (&mapa.batalha_fim, "batalha_fim", Value::Null),
        (&mapa.batalha_pausar, "batalha_pausar", Value::Null),
        (&mapa.batalha_anular, "batalha_anular", Value::Null),
        (&mapa.batalha_desfazer, "batalha_desfazer", Value::Null),
        (&mapa.batalha_zerar, "batalha_zerar", Value::Null),
        (&mapa.salvar_reset, "salvar_reset", Value::Null),
        (&mapa.salvar_salva, "salvar_salva", Value::Null),
        (&mapa.salvar_pausar, "salvar_pausar", Value::Null),
        (&mapa.salvar_limpar, "salvar_limpar", Value::Null),
        (&mapa.maratona_pausar, "maratona_alternar", Value::Null),
        (&mapa.maratona_zerar, "maratona_zerar", Value::Null),
        (&mapa.placar_rival_mais, "placar", json!({"quanto": 1, "rival": true})),
        (&mapa.placar_rival_menos, "placar", json!({"quanto": -1, "rival": true})),
    ];
    let do_app = do_app.into_iter();
    let mesa = config.biblioteca.mesa.iter();
    let regras = config.todas_as_regras().filter(|r| r.nova && r.ligada);
    do_app
        .filter(|(_, acao, _)| com_placar || *acao != "placar")
        .chain(mesa.map(|b| (&b.tecla, "mesa", json!({"id": b.id}))))
        .chain(regras.filter_map(|r| match &r.gatilho {
            Gatilho::Tecla { tecla } => Some((tecla, "regra", json!({"id": r.id}))),
            _ => None,
        }))
        .chain(config.contadores.iter().flat_map(|c| {
            let passo = c.passo.max(1);
            let muda = |quanto: i64| json!({"id": c.id, "quanto": quanto});
            [
                (&c.mais, "contador", muda(passo)),
                (&c.menos, "contador", muda(-passo)),
            ]
        }))
        .chain(config.overlays.iter().flat_map(|o| {
            let ponto = |quanto: i64, rival: bool| {
                ("placar", json!({"id": o.id, "quanto": quanto, "rival": rival}))
            };
            let t = &o.teclas;
            let zerar = (&t.zerar, ("overlay_zerar", json!({"id": o.id})));
            let pontos = [
                (&t.mais, ponto(1, false)),
                (&t.menos, ponto(-1, false)),
                (&t.rival_mais, ponto(1, true)),
                (&t.rival_menos, ponto(-1, true)),
            ];
            let pontos = pontos.into_iter().filter(|_| o.tipo == "placar");
            let todas = std::iter::once(zerar).chain(pontos);
            todas.map(|(tecla, (acao, dados))| (tecla, acao, dados))
        }))
        .filter(|(tecla, ..)| !tecla.trim().is_empty())
        .map(|(tecla, acao, dados)| Atalho {
            tecla: tecla.clone(),
            acao,
            dados,
        })
        .collect()
}

/// `tela` junta os ligados, `cena/{id}` segue as camadas dela, e qualquer outro
/// nome é o link próprio de um overlay.
fn overlays_do_link<'a>(motor: &'a Motor, alvo: &str) -> Vec<&'a Overlay> {
    if alvo.starts_with("cena/") {
        let camadas = camadas_do_link(motor, alvo).into_iter();
        return camadas.map(|(_, o)| o).collect();
    }
    let overlays = motor.config.overlays.iter();
    overlays
        .filter(|o| {
            if alvo == "tela" {
                motor.no_link_unico(o)
            } else {
                o.id == alvo
            }
        })
        .collect()
}

/// Os do link e os que eles levam dentro: todos fazem som e estão no ar.
fn com_os_de_dentro<'a>(motor: &'a Motor, alvo: &str) -> Vec<&'a Overlay> {
    let todos = &motor.config.overlays;
    let lista = overlays_do_link(motor, alvo).into_iter();
    lista
        .flat_map(|o| std::iter::once(o).chain(o.dentro(todos)))
        .collect()
}

/// As camadas à mostra, e as que uma ação mostrou ou escondeu.
fn camadas_do_link<'a>(motor: &'a Motor, alvo: &str) -> Vec<(&'a Camada, &'a Overlay)> {
    let camadas = motor
        .cena_do_link(alvo)
        .into_iter()
        .flat_map(|c| &c.camadas);
    camadas
        .filter(|c| c.mostra || motor.mexido(&c.overlay))
        .filter_map(|c| {
            let mut overlays = motor.config.overlays.iter();
            Some((c, overlays.find(|o| o.id == c.overlay)?))
        })
        .collect()
}

/// O que a página do link desenha. Numa cena, o lugar é o da camada.
fn lista_do_link(motor: &Motor, alvo: &str) -> Value {
    if !alvo.starts_with("cena/") {
        let lista = overlays_do_link(motor, alvo).into_iter();
        let v: Vec<Value> = lista.map(|o| o.para_a_pagina(&motor.config.overlays)).collect();
        return json!({"t": "overlays", "v": v});
    }
    let um = |(c, o): (&Camada, &Overlay)| {
        let mut o = o.para_a_pagina(&motor.config.overlays);
        for (campo, valor) in [
            ("v", json!(c.v)),
            ("h", json!(c.h)),
            ("tam", json!(c.tam)),
            ("giro", json!(c.giro)),
            ("opaco", json!(c.opaco)),
            ("na_tela", json!(c.mostra)),
        ] {
            o[campo] = valor;
        }
        o
    };
    let v: Vec<Value> = camadas_do_link(motor, alvo).into_iter().map(um).collect();
    let cena = motor.cena_do_link(alvo);
    let cena = cena.map(|c| json!({"id": c.id, "entra": c.entra}));
    json!({"t": "overlays", "v": v, "cena": cena})
}

fn de_alerta(o: &Overlay) -> bool {
    matches!(o.tipo.as_str(), "momento" | "alerta")
}

/// Quais overlays de alerta tocam. Um que mostra tudo basta; sem ele, um para
/// presentes e outro para o resto. O palco vem antes da tarja.
fn vozes_dos_alertas(mut alertas: Vec<&Overlay>) -> Vec<String> {
    alertas.sort_by_key(|o| o.tipo != "momento");
    let de = |quais: &str| {
        let dele = |o: &&&Overlay| o.opcoes["quais"].as_str().unwrap_or("tudo") == quais;
        alertas.iter().find(dele).map(|o| o.id.clone())
    };
    match de("tudo") {
        Some(id) => vec![id],
        None => [de("presente"), de("outros")]
            .into_iter()
            .flatten()
            .collect(),
    }
}

/// Aceita `@canal`, `canal` ou o endereço da página.
fn limpar_usuario(texto: &str) -> Option<String> {
    let texto = texto.trim();
    let nome = match texto.split_once("tiktok.com/@") {
        Some((_, resto)) => resto.split(['/', '?']).next().unwrap_or_default(),
        None => texto.trim_start_matches('@'),
    };
    let certo = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '.';
    (!nome.is_empty() && nome.len() <= 40 && nome.chars().all(certo)).then(|| nome.to_owned())
}

/// Liga sozinho ao abrir, se o canal já foi escolhido antes.
pub async fn religar(comandos: mpsc::Sender<Comando>, usuario: String) {
    sleep(Duration::from_millis(300)).await;
    let (resposta, _) = oneshot::channel();
    let _ = comandos
        .send(Comando::Pedido(Pedido::Conectar(usuario), resposta))
        .await;
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn som_solto_vai_para_onde_da_para_ouvir() {
        let pagina = |papel, alvo: Option<&str>, ouvida| Pagina {
            id: 0,
            ouvida,
            papel,
            quer: AUDIO,
            alvo: alvo.map(Into::into),
            lista: String::new(),
            toca: String::new(),
            fila: mpsc::channel(1).0,
        };
        let painel = || pagina(Papel::Painel, None, Ouvida::Sim);
        let tela = |ouvida| pagina(Papel::Overlay, Some("tela"), ouvida);
        let so = || pagina(Papel::Overlay, Some("x"), Ouvida::Sim);
        let p = [tela(Ouvida::Sim), painel(), so()];
        assert_eq!(quem_toca(&p, true, true), Some(1), "fora da live, no PC");
        assert_eq!(quem_toca(&p, false, true), Some(0), "na live, no OBS");
        let p = [tela(Ouvida::Fora), painel(), so()];
        assert_eq!(quem_toca(&p, false, true), Some(2), "a fonte que está no ar");
        let p = [tela(Ouvida::Nao), painel()];
        assert_eq!(quem_toca(&p, false, true), Some(1));
        assert_eq!(quem_toca(&p[..1], true, true), Some(0), "sem outra, vale tentar");
    }


    #[test]
    fn um_alerta_nao_toca_em_dobro() {
        let o = |id: &str, tipo: &str, quais: Value| Overlay {
            id: id.into(),
            tipo: tipo.into(),
            opcoes: quais,
            ..Default::default()
        };
        let tarja = o("tarja", "alerta", Value::Null);
        let palco = o("palco", "momento", json!({}));
        let so = o("so", "alerta", json!({"quais": "presente"}));
        let resto = o("resto", "alerta", json!({"quais": "outros"}));
        assert_eq!(vozes_dos_alertas(vec![&tarja, &palco, &so]), ["palco"]);
        assert_eq!(vozes_dos_alertas(vec![&resto, &so]), ["so", "resto"]);
        assert!(vozes_dos_alertas(vec![]).is_empty());
    }

    #[test]
    fn usuario_aceita_as_formas_comuns() {
        for texto in [
            "@ana.b",
            " ana.b ",
            "https://www.tiktok.com/@ana.b/live?x=1",
        ] {
            assert_eq!(limpar_usuario(texto).as_deref(), Some("ana.b"));
        }
        assert_eq!(limpar_usuario("ana b"), None);
        assert_eq!(limpar_usuario("@"), None);
    }
}
