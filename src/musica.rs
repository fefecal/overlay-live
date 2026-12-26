//! O que está tocando em qualquer programa, pelos controles de mídia do Windows.
//! Não pede conta nem chave: é o mesmo que aparece no volume do Windows 11.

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
    /// Como `Spotify` ou `chrome`.
    pub programa: String,
    pub tocando: bool,
    pub pausa: bool,
    pub proxima: bool,
    /// Zero se não tem.
    pub capa: u64,
    /// Em segundos. Nem todo programa diz; aí fica zero.
    pub duracao: u32,
    pub posicao: u32,
    /// Hora em que a música estava em `posicao`.
    pub lida: u64,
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
            outra || self.pedido == Pedido::Pausar && a.tocando != self.era.tocando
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
    loop {
        // Sem programa de música aberto o Windows responde com erro: é o mesmo
        // que não estar tocando nada.
        let agora = sistema::ler(antes.as_ref()).unwrap_or(None);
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
                if !sistema::mandar(pedido, &era).unwrap_or(false) {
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

#[cfg(windows)]
mod sistema {
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Sessao,
        GlobalSystemMediaTransportControlsSessionManager as Gerente,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Estado,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
    use windows::core::Result;

    use super::{Pedido, Situacao, guardar_capa};

    const MAX_CAPA: u64 = 3_000_000;

    fn tocando(sessao: &Sessao) -> bool {
        sessao
            .GetPlaybackInfo()
            .and_then(|t| t.PlaybackStatus())
            .is_ok_and(|e| e == Estado::Playing)
    }

    /// O Windows escolhe o último programa em que a pessoa mexeu, que pode ser um
    /// vídeo parado. Quem está tocando vem antes, e depois o que já se mostrava.
    fn sessao(antes: Option<&Situacao>) -> Result<Sessao> {
        let gerente = Gerente::RequestAsync()?.join()?;
        let atual = gerente.GetCurrentSession();
        let todas = gerente.GetSessions()?;
        let mut mostrada = None;
        let mut soando = None;
        for i in 0..todas.Size()? {
            let Ok(sessao) = todas.GetAt(i) else { continue };
            let nome = sessao
                .SourceAppUserModelId()
                .map(|n| programa(&n.to_string()));
            let mesma = antes.is_some_and(|a| nome.as_deref() == Ok(a.programa.as_str()));
            if tocando(&sessao) && (mesma || soando.is_none()) {
                soando = Some(sessao.clone());
            }
            if mesma {
                mostrada = Some(sessao);
            }
        }
        soando.or(mostrada).map_or(atual, Ok)
    }

    pub fn ler(antes: Option<&Situacao>) -> Result<Option<Situacao>> {
        let sessao = sessao(antes)?;
        let midia = sessao.TryGetMediaPropertiesAsync()?.join()?;
        let toque = sessao.GetPlaybackInfo()?;
        let controles = toque.Controls()?;
        let mut s = Situacao {
            titulo: midia.Title()?.to_string(),
            artista: midia.Artist()?.to_string(),
            programa: programa(&sessao.SourceAppUserModelId()?.to_string()),
            tocando: toque.PlaybackStatus()? == Estado::Playing,
            pausa: controles.IsPlayPauseToggleEnabled()?,
            proxima: controles.IsNextEnabled()?,
            ..Default::default()
        };
        if s.titulo.is_empty() {
            return Ok(None);
        }
        if let Ok(tempo) = sessao.GetTimelineProperties() {
            s.duracao = segundos(tempo.EndTime()?);
            s.posicao = segundos(tempo.Position()?);
            // De 100 em 100 ns, desde 1601.
            let lida = tempo.LastUpdatedTime()?.UniversalTime / 10_000 - 11_644_473_600_000;
            s.lida = u64::try_from(lida).unwrap_or(0);
        }
        // O programa repete a posição toda hora: só importa se a música pulou.
        if let Some(a) = antes.filter(|a| a.titulo == s.titulo && !s.pulou(a)) {
            (s.posicao, s.lida) = (a.posicao, a.lida);
        }
        // Ler a imagem custa mais que o resto: só quando a música muda. Alguns
        // programas mandam a capa um pouco depois do nome.
        let mesma = antes.filter(|a| a.titulo == s.titulo && a.artista == s.artista && a.capa > 0);
        s.capa = match mesma {
            Some(a) => a.capa,
            None => guardar_capa(
                midia
                    .Thumbnail()
                    .and_then(|c| imagem(&c))
                    .unwrap_or_default(),
            ),
        };
        Ok(Some(s))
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

    /// `Spotify.exe` e `SpotifyAB.SpotifyMusic_zpd!Spotify` viram `Spotify`.
    fn programa(id: &str) -> String {
        let nome = id.rsplit(['!', '\\']).next().unwrap_or(id);
        nome.trim_end_matches(".exe").to_owned()
    }

    /// Pausa ou volta conforme o que a pessoa está vendo: dois cliques seguidos não
    /// se desfazem sem querer.
    pub fn mandar(pedido: Pedido, vista: &Situacao) -> Result<bool> {
        let sessao = sessao(Some(vista))?;
        match pedido {
            Pedido::Pausar if vista.tocando => sessao.TryPauseAsync()?.join(),
            Pedido::Pausar => sessao.TryPlayAsync()?.join(),
            Pedido::Proxima => sessao.TrySkipNextAsync()?.join(),
        }
    }
}

/// Fora do Windows só os testes usam: `OVERLAY_LIVE_MUSICA_FALSA` é um arquivo
/// com o título na primeira linha, o artista na segunda e `pausa` na terceira. O
/// pedido escreve nele meio segundo depois, como um programa de verdade.
#[cfg(not(windows))]
mod sistema {
    use super::{Pedido, Situacao};

    pub fn ler(_: Option<&Situacao>) -> std::io::Result<Option<Situacao>> {
        let Some(arquivo) = std::env::var_os("OVERLAY_LIVE_MUSICA_FALSA") else {
            return Ok(None);
        };
        let texto = std::fs::read_to_string(arquivo)?;
        let mut linhas = texto.lines().map(str::to_owned);
        Ok(linhas.next().map(|titulo| Situacao {
            titulo,
            artista: linhas.next().unwrap_or_default(),
            programa: "Falso".into(),
            tocando: linhas.next().as_deref() != Some("pausa"),
            pausa: true,
            proxima: true,
            ..Default::default()
        }))
    }

    pub fn mandar(pedido: Pedido, vista: &Situacao) -> std::io::Result<bool> {
        let _ = super::guardar_capa;
        let Some(arquivo) = std::env::var_os("OVERLAY_LIVE_MUSICA_FALSA") else {
            return Ok(false);
        };
        let (titulo, artista) = (&vista.titulo, &vista.artista);
        let texto = match pedido {
            Pedido::Pausar if vista.tocando => format!("{titulo}\n{artista}\npausa"),
            Pedido::Pausar => format!("{titulo}\n{artista}"),
            Pedido::Proxima => format!("Depois de {titulo}\n{artista}"),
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
    }
}
