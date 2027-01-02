//! A música que está tocando, pelos controles de mídia do Windows. Não pede conta
//! nem chave: é o mesmo que aparece no volume do Windows 11.

use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use axum::body::Bytes;

use crate::nucleo::Comando;

const OLHAR: Duration = Duration::from_secs(1);
/// Depois de um pedido o programa leva um instante para obedecer: olha mais
/// vezes, e até lá não acredita na leitura de antes.
const OLHAR_LOGO: Duration = Duration::from_millis(120);
const PACIENCIA: Duration = Duration::from_millis(2_500);

/// Só a capa da música de agora fica na memória, com o número dela.
static CAPA: Mutex<(u64, Bytes)> = Mutex::new((0, Bytes::new()));

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Situacao {
    pub titulo: String,
    pub artista: String,
    /// Como `Spotify` ou `navegador`.
    pub programa: String,
    /// Veio de um navegador e não diz de que álbum é: só vale se alguém pediu.
    pub video: bool,
    pub tocando: bool,
    pub pausa: bool,
    pub proxima: bool,
    pub anterior: bool,
    /// Deixa voltar ao começo.
    pub repete: bool,
    /// Zero se não tem.
    pub capa: u64,
    /// Em segundos. Nem todo programa diz; aí fica zero.
    pub duracao: u32,
    pub posicao: u32,
    /// Hora em que a música estava em `posicao`.
    pub lida: u64,
}

/// Quem toca música, pelo nome que o Windows dá ao programa. `true` é navegador,
/// onde também passa vídeo. O resto, como o OBS e o próprio painel, não conta.
#[cfg_attr(not(windows), allow(dead_code))]
fn programa(id: &str) -> Option<(&'static str, bool)> {
    // O YouTube Music instalado pelo navegador vem antes do navegador.
    const PROGRAMAS: [(&str, &[&str]); 4] = [
        (
            "YouTube Music",
            &[
                "music.youtube",
                "youtube music",
                "youtube-music",
                "youtubemusic",
                "ytmdesktop",
                "cinhimbnkkaeohfgghhklpknlkffjgod",
            ],
        ),
        ("Spotify", &["spotify"]),
        ("Apple Music", &["applemusic", "apple music"]),
        ("Amazon Music", &["amazonmusic", "amazon music"]),
    ];
    // O último é o nome do Firefox.
    const NAVEGADORES: [&str; 8] = [
        "chrome",
        "msedge",
        "firefox",
        "brave",
        "opera",
        "vivaldi",
        "thebrowsercompany",
        "308046b0af4a39cb",
    ];
    let id = id.to_lowercase();
    if id.contains("webview") {
        return None;
    }
    let tem = |nomes: &[&str]| nomes.iter().any(|n| id.contains(n));
    let achado = PROGRAMAS.iter().find(|(_, nomes)| tem(nomes));
    achado
        .map(|(nome, _)| (*nome, false))
        .or_else(|| tem(&NAVEGADORES).then_some(("navegador", true)))
}

/// O Apple Music manda o álbum junto do artista, depois de um travessão.
#[cfg_attr(not(windows), allow(dead_code))]
fn so_o_artista<'a>(programa: &str, artista: &'a str) -> &'a str {
    match artista.split_once(" \u{2014} ") {
        Some((so, _)) if programa == "Apple Music" => so,
        _ => artista,
    }
}

impl Situacao {
    /// A música não está onde deveria pela leitura de antes.
    #[cfg_attr(not(windows), allow(dead_code))]
    fn pulou(&self, antes: &Self) -> bool {
        let passou = if self.tocando {
            self.lida.saturating_sub(antes.lida) / 1_000
        } else {
            0
        };
        let devia = u64::from(antes.posicao) + passou;
        self.tocando != antes.tocando
            || self.duracao != antes.duracao
            || devia.abs_diff(self.posicao.into()) > 2
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pedido {
    Pausar,
    Proxima,
    Anterior,
    /// A mesma música, do começo.
    Repetir,
}

/// O que se espera ver depois de um pedido, e até quando.
struct Espera {
    pedido: Pedido,
    era: Situacao,
    ate: Instant,
}

impl Espera {
    fn chegou(&self, agora: Option<&Situacao>) -> bool {
        agora.is_none_or(|a| {
            let outra = a.titulo != self.era.titulo || a.artista != self.era.artista;
            outra
                || match self.pedido {
                    Pedido::Pausar => a.tocando != self.era.tocando,
                    // Muito programa volta ao começo antes de ir para a anterior.
                    Pedido::Anterior | Pedido::Repetir => a.posicao < self.era.posicao,
                    Pedido::Proxima => false,
                }
        })
    }
}

/// Como fica depois de pausar ou voltar, para mostrar na hora.
fn trocada(s: &Situacao, agora: u64) -> Situacao {
    let andou = if s.tocando {
        agora.saturating_sub(s.lida) / 1_000
    } else {
        0
    };
    let posicao = u64::from(s.posicao) + andou;
    Situacao {
        tocando: !s.tocando,
        posicao: u32::try_from(posicao).unwrap_or(0).min(s.duracao),
        lida: agora,
        ..s.clone()
    }
}

pub fn capa(numero: u64) -> Option<Bytes> {
    let capa = CAPA.lock().unwrap_or_else(PoisonError::into_inner);
    (capa.0 == numero && numero > 0).then(|| capa.1.clone())
}

fn guardar_capa(imagem: Vec<u8>) -> u64 {
    let mut capa = CAPA.lock().unwrap_or_else(PoisonError::into_inner);
    let numero = if imagem.is_empty() {
        0
    } else {
        crate::nucleo::agora()
    };
    *capa = (numero, imagem.into());
    numero
}

/// Olha até o outro lado ser descartado.
pub fn acompanhar(comandos: tokio::sync::mpsc::Sender<Comando>) -> std::io::Result<Sender<Pedido>> {
    let (pedidos, chegando) = channel();
    std::thread::Builder::new()
        .name("musica".into())
        .stack_size(512 * 1024)
        .spawn(move || olhar(&comandos, &chegando))?;
    Ok(pedidos)
}

fn olhar(comandos: &tokio::sync::mpsc::Sender<Comando>, chegando: &Receiver<Pedido>) {
    use std::sync::mpsc::RecvTimeoutError::Disconnected;
    let mut antes: Option<Situacao> = None;
    let mut espera: Option<Espera> = None;
    let mut ouvido = sistema::Ouvido::default();
    loop {
        // Sem programa de música aberto o Windows responde com erro: é o mesmo
        // que não estar tocando nada.
        let agora = if espera.is_some() || ouvido.precisa(antes.as_ref()) {
            ouvido.ler(antes.as_ref()).unwrap_or(None)
        } else {
            antes.clone()
        };
        let velha = espera
            .take_if(|e| e.chegou(agora.as_ref()) || Instant::now() > e.ate)
            .is_none()
            && espera.is_some();
        if !velha && agora != antes {
            antes.clone_from(&agora);
            if comandos.blocking_send(Comando::Musica(agora)).is_err() {
                return;
            }
        }
        let quanto = if espera.is_some() { OLHAR_LOGO } else { OLHAR };
        match chegando.recv_timeout(quanto) {
            Ok(pedido) => {
                let Some(era) = antes.clone() else { continue };
                if !ouvido.mandar(pedido, &era).unwrap_or(false) {
                    continue;
                }
                if pedido == Pedido::Pausar {
                    antes = Some(trocada(&era, crate::nucleo::agora()));
                    if comandos
                        .blocking_send(Comando::Musica(antes.clone()))
                        .is_err()
                    {
                        return;
                    }
                }
                espera = Some(Espera {
                    pedido,
                    era,
                    ate: Instant::now() + PACIENCIA,
                });
            }
            Err(Disconnected) => return,
            Err(_) => {}
        }
    }
}

/// O Windows avisa quando algo muda. Até a 4.59 o app pedia o controle de mídia de
/// novo a cada segundo; o que o Windows guarda de cada pedido somava com as horas.
/// Agora o controle é um só, e sem aviso a leitura é de tempos em tempos.
#[cfg(windows)]
mod sistema {
    use std::cell::Cell;
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
    use std::time::{Duration, Instant};

    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Sessao,
        GlobalSystemMediaTransportControlsSessionManager as Gerente,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Estado,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
    use windows::core::Result;

    use super::{Pedido, Situacao, guardar_capa, programa, so_o_artista};

    const MAX_CAPA: u64 = 3_000_000;
    /// Para o caso de um programa não avisar.
    const SEM_AVISO: Duration = Duration::from_secs(5);
    const SEM_AVISO_PARADA: Duration = Duration::from_secs(15);
    const MIDIA_SEM_AVISO: Duration = Duration::from_secs(30);
    const RELIGAR: Duration = Duration::from_secs(10);
    /// Erros seguidos até largar o controle de mídia e pedir outro.
    const FALHAS: u32 = 3;
    /// Alguns programas mandam a capa um pouco depois do nome.
    const VEZES_DA_CAPA: u32 = 8;

    #[derive(Default)]
    struct Avisos {
        /// Abriu ou fechou um programa, ou outro virou o principal.
        lista: AtomicBool,
        /// Mudou a música, a posição ou se está tocando.
        algo: AtomicBool,
        /// Mudou o nome, o artista ou a capa.
        midia: AtomicBool,
    }

    /// Um programa com som, e os avisos que ele dá.
    struct Programa {
        sessao: Sessao,
        nome: &'static str,
        navegador: bool,
        /// O que o navegador mostra pode ter mudado desde a última olhada.
        mudou: Arc<AtomicBool>,
        video: Cell<bool>,
        fichas: [Option<i64>; 3],
    }

    impl Programa {
        fn novo(sessao: Sessao, avisos: &Arc<Avisos>) -> Result<Option<Self>> {
            let id = sessao.SourceAppUserModelId()?.to_string();
            let Some((nome, navegador)) = programa(&id) else {
                return Ok(None);
            };
            let mudou = Arc::new(AtomicBool::new(true));
            let outro = mudou.clone();
            let (a, b, c) = (avisos.clone(), avisos.clone(), avisos.clone());
            let midia = sessao.MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
                outro.store(true, Relaxed);
                a.midia.store(true, Relaxed);
                a.algo.store(true, Relaxed);
                Ok(())
            }));
            let toque = sessao.PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
                b.algo.store(true, Relaxed);
                Ok(())
            }));
            let tempo = sessao.TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| {
                c.algo.store(true, Relaxed);
                Ok(())
            }));
            let fichas = [midia.ok(), toque.ok(), tempo.ok()];
            Ok(Some(Self {
                sessao,
                nome,
                navegador,
                mudou,
                video: Cell::new(navegador),
                fichas,
            }))
        }

        /// O Windows não diz o site. Os de música, como o YouTube Music, mandam o
        /// álbum; um vídeo comum do YouTube, não.
        fn video(&self) -> bool {
            if self.navegador && self.mudou.swap(false, Relaxed) {
                let midia = self.sessao.TryGetMediaPropertiesAsync();
                let album = midia.and_then(|m| m.join()).and_then(|m| m.AlbumTitle());
                self.video.set(!album.is_ok_and(|a| !a.is_empty()));
            }
            self.video.get()
        }

        fn tocando(&self) -> bool {
            self.sessao
                .GetPlaybackInfo()
                .and_then(|t| t.PlaybackStatus())
                .is_ok_and(|e| e == Estado::Playing)
        }
    }

    impl Drop for Programa {
        fn drop(&mut self) {
            let [midia, toque, tempo] = self.fichas;
            let _ = midia.map(|f| self.sessao.RemoveMediaPropertiesChanged(f));
            let _ = toque.map(|f| self.sessao.RemovePlaybackInfoChanged(f));
            let _ = tempo.map(|f| self.sessao.RemoveTimelinePropertiesChanged(f));
        }
    }

    struct Ligado {
        gerente: Gerente,
        fichas: [Option<i64>; 2],
        programas: Vec<Programa>,
        /// O último em que a pessoa mexeu, na conta do Windows.
        principal: Option<usize>,
    }

    impl Ligado {
        fn novo(avisos: &Arc<Avisos>) -> Result<Self> {
            let gerente = Gerente::RequestAsync()?.join()?;
            let (a, b) = (avisos.clone(), avisos.clone());
            let lista = gerente.SessionsChanged(&TypedEventHandler::new(move |_, _| {
                a.lista.store(true, Relaxed);
                Ok(())
            }));
            let principal = gerente.CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
                b.lista.store(true, Relaxed);
                Ok(())
            }));
            Ok(Self {
                gerente,
                fichas: [lista.ok(), principal.ok()],
                programas: Vec::new(),
                principal: None,
            })
        }

        fn listar(&mut self, avisos: &Arc<Avisos>) -> Result<()> {
            let todas = self.gerente.GetSessions()?;
            self.programas.clear();
            // Um por um: o iterador do crate derruba o app quando a chamada falha.
            for i in 0..todas.Size()? {
                let novo = todas.GetAt(i).and_then(|s| Programa::novo(s, avisos));
                self.programas.extend(novo.ok().flatten());
            }
            // Sem programa nenhum, o Windows responde com erro.
            let principal = self.gerente.GetCurrentSession();
            let principal = principal.and_then(|s| s.SourceAppUserModelId());
            let nome = principal.ok().and_then(|n| programa(&n.to_string()));
            self.principal = nome.and_then(|n| self.programas.iter().position(|p| p.nome == n.0));
            Ok(())
        }

        /// Música vem antes de vídeo, e quem está tocando antes de quem parou.
        /// Depois vale o que já se mostrava, e por fim o principal do Windows.
        fn escolher(&self, antes: Option<&Situacao>) -> Option<&Programa> {
            let mesma = |p: &Programa| antes.is_some_and(|a| a.programa == p.nome);
            let ordem = |(i, p): &(usize, &Programa)| {
                let principal = self.principal == Some(*i);
                (p.video(), !p.tocando(), !mesma(p), !principal)
            };
            let todos = self.programas.iter().enumerate();
            todos.min_by_key(ordem).map(|(_, p)| p)
        }
    }

    impl Drop for Ligado {
        fn drop(&mut self) {
            let [lista, principal] = self.fichas;
            let _ = lista.map(|f| self.gerente.RemoveSessionsChanged(f));
            let _ = principal.map(|f| self.gerente.RemoveCurrentSessionChanged(f));
        }
    }

    /// Fica com a mesma ligação ao Windows enquanto os pedidos de música estão ligados.
    #[derive(Default)]
    pub struct Ouvido {
        avisos: Arc<Avisos>,
        ligado: Option<Ligado>,
        religar: Option<Instant>,
        lida: Option<Instant>,
        midia_lida: Option<Instant>,
        falhas: u32,
        /// Quantas vezes já se procurou a capa desta música.
        vezes: u32,
    }

    impl Ouvido {
        /// Nada mudou desde a última leitura: vale a de antes.
        pub fn precisa(&self, antes: Option<&Situacao>) -> bool {
            let folga = if self.falhas > 0 || antes.is_some_and(|a| a.tocando) {
                SEM_AVISO
            } else {
                SEM_AVISO_PARADA
            };
            self.avisos.lista.load(Relaxed)
                || self.avisos.algo.load(Relaxed)
                || self.lida.is_none_or(|l| l.elapsed() >= folga)
                || antes.is_some_and(|a| a.capa == 0) && self.vezes < VEZES_DA_CAPA
        }

        pub fn ler(&mut self, antes: Option<&Situacao>) -> Result<Option<Situacao>> {
            self.lida = Some(Instant::now());
            self.avisos.algo.store(false, Relaxed);
            let lida = self.conferir(antes);
            if lida.is_ok() {
                self.falhas = 0;
                return lida;
            }
            // O programa fechou no meio, ou o serviço do Windows caiu.
            self.falhas += 1;
            if self.falhas >= FALHAS {
                self.falhas = 0;
                self.ligado = None;
            }
            lida
        }

        fn conferir(&mut self, antes: Option<&Situacao>) -> Result<Option<Situacao>> {
            if self.ligado.is_none() {
                if self.religar.is_some_and(|r| r > Instant::now()) {
                    return Ok(None);
                }
                self.religar = Some(Instant::now() + RELIGAR);
                self.ligado = Some(Ligado::novo(&self.avisos)?);
                self.avisos.lista.store(true, Relaxed);
            }
            let Some(ligado) = &mut self.ligado else {
                return Ok(None);
            };
            // Sem programa nenhum ou com erro, confere a lista mesmo sem aviso.
            let duvida = self.falhas > 0 || ligado.programas.is_empty();
            if self.avisos.lista.swap(false, Relaxed) || duvida {
                self.avisos.midia.store(true, Relaxed);
                if let Err(erro) = ligado.listar(&self.avisos) {
                    self.ligado = None;
                    return Err(erro);
                }
            }
            let Some(p) = ligado.escolher(antes) else {
                return Ok(None);
            };
            let toque = p.sessao.GetPlaybackInfo()?;
            let controles = toque.Controls()?;
            let mut s = Situacao {
                programa: p.nome.to_owned(),
                video: p.video(),
                tocando: toque.PlaybackStatus()? == Estado::Playing,
                pausa: controles.IsPlayPauseToggleEnabled()?,
                proxima: controles.IsNextEnabled()?,
                anterior: controles.IsPreviousEnabled()?,
                repete: controles.IsPlaybackPositionEnabled()?,
                ..Default::default()
            };
            if let Ok(tempo) = p.sessao.GetTimelineProperties() {
                s.duracao = segundos(tempo.EndTime()?);
                s.posicao = segundos(tempo.Position()?);
                // De 100 em 100 ns, desde 1601.
                let lida = tempo.LastUpdatedTime()?.UniversalTime / 10_000 - 11_644_473_600_000;
                s.lida = u64::try_from(lida).unwrap_or(0);
            }
            // O nome e a capa custam mais que o resto: só quando podem ter mudado.
            let falta_capa = antes.is_some_and(|a| a.capa == 0) && self.vezes < VEZES_DA_CAPA;
            let igual = antes.filter(|a| {
                a.programa == s.programa && a.video == s.video && a.duracao == s.duracao
            });
            let velha = self
                .midia_lida
                .is_none_or(|l| l.elapsed() >= MIDIA_SEM_AVISO);
            match igual.filter(|_| !velha && !falta_capa) {
                Some(a) if !self.avisos.midia.swap(false, Relaxed) => {
                    s.titulo.clone_from(&a.titulo);
                    s.artista.clone_from(&a.artista);
                    s.capa = a.capa;
                }
                _ => {
                    self.avisos.midia.store(false, Relaxed);
                    self.midia_lida = Some(Instant::now());
                    let midia = p.sessao.TryGetMediaPropertiesAsync()?.join()?;
                    s.titulo = midia.Title()?.to_string();
                    s.artista = so_o_artista(p.nome, &midia.Artist()?.to_string()).to_owned();
                    if s.titulo.is_empty() {
                        return Ok(None);
                    }
                    let mesma = antes.filter(|a| a.titulo == s.titulo && a.artista == s.artista);
                    if mesma.is_none() {
                        self.vezes = 0;
                    }
                    s.capa = match mesma.filter(|a| a.capa > 0 || self.vezes >= VEZES_DA_CAPA) {
                        Some(a) => a.capa,
                        None => {
                            self.vezes += 1;
                            let capa = midia.Thumbnail().and_then(|c| imagem(&c));
                            guardar_capa(capa.unwrap_or_default())
                        }
                    };
                }
            }
            // O programa repete a posição toda hora: só importa se a música pulou.
            if let Some(a) = antes.filter(|a| a.titulo == s.titulo && !s.pulou(a)) {
                (s.posicao, s.lida) = (a.posicao, a.lida);
            }
            Ok(Some(s))
        }

        /// Pausa ou volta conforme o que a pessoa está vendo: dois cliques seguidos
        /// não se desfazem sem querer.
        pub fn mandar(&self, pedido: Pedido, vista: &Situacao) -> Result<bool> {
            let ligado = self.ligado.as_ref();
            let Some(p) = ligado.and_then(|l| l.escolher(Some(vista))) else {
                return Ok(false);
            };
            match pedido {
                Pedido::Pausar if vista.tocando => p.sessao.TryPauseAsync()?.join(),
                Pedido::Pausar => p.sessao.TryPlayAsync()?.join(),
                Pedido::Proxima => p.sessao.TrySkipNextAsync()?.join(),
                Pedido::Anterior => p.sessao.TrySkipPreviousAsync()?.join(),
                Pedido::Repetir => p.sessao.TryChangePlaybackPositionAsync(0)?.join(),
            }
        }
    }

    fn segundos(tempo: windows::Foundation::TimeSpan) -> u32 {
        u32::try_from(tempo.Duration / 10_000_000).unwrap_or(0)
    }

    fn imagem(capa: &IRandomAccessStreamReference) -> Result<Vec<u8>> {
        let fluxo = capa.OpenReadAsync()?.join()?;
        let tamanho = fluxo.Size()?;
        if tamanho > MAX_CAPA {
            return Ok(Vec::new());
        }
        let leitor = DataReader::CreateDataReader(&fluxo.GetInputStreamAt(0)?)?;
        leitor.LoadAsync(tamanho as u32)?.join()?;
        let mut bytes = vec![0; tamanho as usize];
        leitor.ReadBytes(&mut bytes)?;
        Ok(bytes)
    }
}

/// Fora do Windows só os testes usam: `OVERLAY_LIVE_MUSICA_FALSA` é um arquivo
/// com o título na primeira linha, o artista na segunda e `pausa` ou `video` na terceira. O
/// pedido escreve nele meio segundo depois, como um programa de verdade.
#[cfg(not(windows))]
mod sistema {
    use super::{Pedido, Situacao};

    #[derive(Default)]
    pub struct Ouvido;

    impl Ouvido {
        pub fn precisa(&self, _: Option<&Situacao>) -> bool {
            true
        }

        pub fn ler(&mut self, _: Option<&Situacao>) -> std::io::Result<Option<Situacao>> {
            ler()
        }

        pub fn mandar(&self, pedido: Pedido, vista: &Situacao) -> std::io::Result<bool> {
            mandar(pedido, vista)
        }
    }

    fn ler() -> std::io::Result<Option<Situacao>> {
        let Some(arquivo) = std::env::var_os("OVERLAY_LIVE_MUSICA_FALSA") else {
            return Ok(None);
        };
        let texto = std::fs::read_to_string(arquivo)?;
        let mut linhas = texto.lines().map(str::to_owned);
        Ok(linhas.next().map(|titulo| Situacao {
            titulo,
            artista: linhas.next().unwrap_or_default(),
            programa: "Falso".into(),
            tocando: texto.lines().nth(2) != Some("pausa"),
            video: texto.lines().nth(2) == Some("video"),
            pausa: true,
            proxima: true,
            anterior: true,
            repete: true,
            ..Default::default()
        }))
    }

    fn mandar(pedido: Pedido, vista: &Situacao) -> std::io::Result<bool> {
        let _ = super::guardar_capa;
        let Some(arquivo) = std::env::var_os("OVERLAY_LIVE_MUSICA_FALSA") else {
            return Ok(false);
        };
        let (titulo, artista) = (&vista.titulo, &vista.artista);
        let texto = match pedido {
            Pedido::Pausar if vista.tocando => format!("{titulo}\n{artista}\npausa"),
            Pedido::Pausar => format!("{titulo}\n{artista}"),
            Pedido::Proxima => format!("Depois de {titulo}\n{artista}"),
            Pedido::Anterior => format!("Antes de {titulo}\n{artista}"),
            Pedido::Repetir => format!("{titulo}\n{artista}"),
        };
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(500));
            let _ = std::fs::write(arquivo, texto);
        });
        Ok(true)
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_programa_de_musica_conta() {
        let casos = [
            ("Spotify.exe", Some(("Spotify", false))),
            ("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify", Some(("Spotify", false))),
            ("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App", Some(("Apple Music", false))),
            (
                "AmazonMobileLLC.AmazonMusic_kc6t79cpj4tp0!AmazonMobileLLC.AmazonMusic",
                Some(("Amazon Music", false)),
            ),
            ("Amazon Music.exe", Some(("Amazon Music", false))),
            (
                "Chrome._crx_cinhimbnkkaeohfgghhklpknlkffjgod",
                Some(("YouTube Music", false)),
            ),
            ("Chrome", Some(("navegador", true))),
            ("MSEdge", Some(("navegador", true))),
            ("308046B0AF4A39CB", Some(("navegador", true))),
            ("msedgewebview2.exe", None),
            ("Overlay Live.exe", None),
            ("obs64.exe", None),
            ("VLC.exe", None),
        ];
        for (id, quem) in casos {
            assert_eq!(programa(id), quem, "{id}");
        }
        let junto = "Ana \u{2014} Disco";
        assert_eq!(so_o_artista("Apple Music", junto), "Ana");
        assert_eq!(so_o_artista("Spotify", junto), junto);
    }

    #[test]
    fn depois_do_pedido_espera_a_leitura_nova() {
        let era = Situacao {
            titulo: "A".into(),
            tocando: true,
            duracao: 200,
            posicao: 10,
            lida: 1_000,
            ..Default::default()
        };
        let nova = trocada(&era, 6_000);
        assert!(!nova.tocando);
        assert_eq!((nova.posicao, nova.lida), (15, 6_000));
        let mut e = Espera {
            pedido: Pedido::Pausar,
            era: era.clone(),
            ate: Instant::now(),
        };
        assert!(!e.chegou(Some(&era)));
        assert!(e.chegou(Some(&nova)));
        e.pedido = Pedido::Proxima;
        assert!(!e.chegou(Some(&nova)));
        assert!(e.chegou(None));
        e.pedido = Pedido::Repetir;
        assert!(!e.chegou(Some(&nova)));
        assert!(e.chegou(Some(&Situacao { posicao: 0, ..era.clone() })));
    }
}
