//! A voz do Windows, as de IA e as da conta da pessoa. O áudio pronto fica na memória só até o overlay buscar.

use std::collections::VecDeque;
use std::sync::mpsc::{SyncSender, sync_channel};
use std::sync::{Arc, Mutex, PoisonError};

use axum::body::Bytes;
use serde::Serialize;
use tokio::sync::mpsc::Sender;

use crate::amazon::{self, Amazon};
use crate::eleven::Eleven;
use crate::falas::{Fala, Jeito};
use crate::jeitos;
use crate::nucleo::Comando;
use crate::risada::{self, Trecho};
use crate::vozia::Ia;

const MAX_PRONTAS: usize = 4;
/// O motor pede uma fala por vez; sobra lugar para as que foram puladas.
const MAX_ESPERA: usize = 6;
/// Frases dos botões da mesa de sons, que se repetem: guardadas, saem na hora
/// e não gastam a conta outra vez.
const MAX_GUARDADAS: usize = 8;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Instalada {
    pub nome: String,
    /// Como `pt-BR`.
    pub lingua: String,
    /// `f` ou `m`.
    pub genero: &'static str,
    /// Uma das vozes que o app baixa, e não do Windows.
    pub ia: bool,
    /// Da conta que a pessoa ligou, e gasta o plano dela.
    pub conta: bool,
}

/// As vozes que não são do Windows.
#[derive(Clone)]
pub struct DeFora {
    pub ia: Ia,
    pub eleven: Eleven,
    pub amazon: Amazon,
}

pub struct Voz {
    pedidos: SyncSender<Fala>,
    prontas: Mutex<VecDeque<(u64, Bytes)>>,
    pub fora: DeFora,
}

impl Voz {
    pub fn nova(comandos: Sender<Comando>, fora: DeFora) -> std::io::Result<Arc<Self>> {
        let (pedidos, chegando) = sync_channel::<Fala>(MAX_ESPERA);
        let voz = Arc::new(Self {
            pedidos,
            prontas: Mutex::default(),
            fora: fora.clone(),
        });
        let fraca = Arc::downgrade(&voz);
        std::thread::Builder::new()
            .name("voz".into())
            .stack_size(512 * 1024)
            .spawn(move || {
                let mut guardadas = VecDeque::new();
                while let Ok(fala) = chegando.recv() {
                    let feito = da_vez(&fora, &fala, &mut guardadas);
                    let Some(voz) = fraca.upgrade() else { return };
                    let aviso = match feito {
                        Ok(audio) => {
                            let ms = duracao_ms(&audio);
                            voz.guardar(fala.id, audio);
                            Comando::Falou(fala.id, ms)
                        }
                        Err(erro) => Comando::NaoFalou(fala.id, erro),
                    };
                    if comandos.blocking_send(aviso).is_err() {
                        return;
                    }
                }
            })?;
        Ok(voz)
    }

    /// Se não couber, o motor desiste dela sozinho e segue a fila.
    pub fn falar(&self, fala: Fala) {
        let _ = self.pedidos.try_send(fala);
    }

    /// Quando a live começa: deixa a voz de IA pronta para a primeira fala.
    pub fn aquecer(&self, voz: &str) {
        let (ia, voz) = (self.fora.ia.clone(), voz.to_owned());
        let _ = std::thread::Builder::new()
            .name("aquece-voz".into())
            .stack_size(256 * 1024)
            .spawn(move || ia.aquecer(&voz));
    }

    fn guardar(&self, numero: u64, audio: Bytes) {
        let mut prontas = self.prontas.lock().unwrap_or_else(PoisonError::into_inner);
        prontas.push_back((numero, audio));
        if prontas.len() > MAX_PRONTAS {
            prontas.pop_front();
        }
    }

    pub fn audio(&self, numero: u64) -> Option<Bytes> {
        let prontas = self.prontas.lock().unwrap_or_else(PoisonError::into_inner);
        prontas
            .iter()
            .find(|(n, _)| *n == numero)
            .map(|(_, a)| a.clone())
    }
}

type Guardada = (String, Jeito, Bytes);

fn da_vez(fora: &DeFora, fala: &Fala, guardadas: &mut VecDeque<Guardada>) -> Result<Bytes, String> {
    let mesma = |g: &&Guardada| g.0 == fala.texto && g.1 == fala.jeito;
    if fala.do_botao.is_some()
        && let Some(guardada) = guardadas.iter().find(mesma)
    {
        return Ok(guardada.2.clone());
    }
    let (audio, reserva) = com_reserva(fora, &fala.texto, &fala.jeito)?;
    let audio = Bytes::from(audio);
    // A de reserva não fica: a voz escolhida pode voltar.
    if fala.do_botao.is_some() && !reserva {
        guardadas.truncate(MAX_GUARDADAS - 1);
        guardadas.push_front((fala.texto.clone(), fala.jeito.clone(), audio.clone()));
    }
    Ok(audio)
}

pub fn sintetizar(fora: &DeFora, texto: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
    com_reserva(fora, texto, jeito).map(|(audio, _)| audio)
}

/// O áudio, e se ele saiu numa voz que não é a pedida.
fn com_reserva(fora: &DeFora, texto: &str, jeito: &Jeito) -> Result<(Vec<u8>, bool), String> {
    let instaladas = listar(fora)?;
    let voz = escolher(&instaladas, jeito).ok_or("O Windows não tem nenhuma voz instalada.")?;
    let outra = !jeito.voz.is_empty() && voz.nome != jeito.voz;
    let feito = com_risada(fora, texto, voz, jeito).map(|audio| (audio, outra));
    feito.or_else(|erro| {
        // A live não fica muda porque uma voz falhou: tenta a de IA e, por
        // último, a do Windows.
        let resta = |v: &&Instalada| !v.conta && (voz.conta && v.ia || !v.ia);
        let (de_ia, do_windows): (Vec<_>, Vec<_>) =
            instaladas.iter().filter(resta).cloned().partition(|v| v.ia);
        let sem_nome = Jeito {
            voz: String::new(),
            sorteio: None,
            ..jeito.clone()
        };
        let mesmo_genero = de_ia.iter().find(|v| v.genero == voz.genero);
        let outras = [
            mesmo_genero.or(de_ia.first()),
            escolher(&do_windows, &sem_nome),
        ];
        let mut outras = outras.into_iter().flatten();
        let feito = |v| (v != voz).then(|| com_risada(fora, texto, v, jeito).ok())?;
        let audio = outras.find_map(feito).ok_or(erro)?;
        Ok((audio, true))
    })
}

/// Se a voz não obedece ordens, tira do texto o jeito de falar e troca cada
/// "(risada)" por uma gravação.
fn com_risada(
    fora: &DeFora,
    texto: &str,
    voz: &Instalada,
    jeito: &Jeito,
) -> Result<Vec<u8>, String> {
    if voz.conta && !amazon::e_dela(&voz.nome) && fora.eleven.obedece() {
        return falar(fora, texto, voz, jeito);
    }
    let texto = &jeitos::tirar(texto);
    let trechos = risada::separar(texto);
    if trechos.is_empty() {
        // Só tinha o jeito de falar: um instante de silêncio.
        return Ok(risada::gravar(&[0; 2_400], 24_000, 1));
    }
    if !trechos.contains(&Trecho::Risada) {
        return falar(fora, texto, voz, jeito);
    }
    let partes: Result<Vec<_>, String> = trechos
        .iter()
        .map(|t| match t {
            Trecho::Fala(fala) => falar(fora, fala, voz, jeito).map(Some),
            Trecho::Risada => Ok(None),
        })
        .collect();
    let tom = 2_f64.powf((jeito.tom.clamp(0.0, 2.0) - 1.0) * 0.4);
    risada::juntar(&partes?, voz.genero != "m", tom)
}

fn falar(fora: &DeFora, texto: &str, voz: &Instalada, jeito: &Jeito) -> Result<Vec<u8>, String> {
    if amazon::e_dela(&voz.nome) {
        fora.amazon.falar(texto, &voz.nome, jeito)
    } else if voz.conta {
        fora.eleven.falar(texto, &voz.nome, jeito)
    } else if voz.ia {
        fora.ia.falar(texto, &voz.nome, jeito)
    } else {
        do_windows(texto, voz, jeito)
    }
}

fn do_windows(texto: &str, voz: &Instalada, jeito: &Jeito) -> Result<Vec<u8>, String> {
    let velocidade = jeito.velocidade.clamp(0.5, 3.0);
    let tom = jeito.tom.clamp(0.0, 2.0);
    sistema::sintetizar(texto, &voz.nome, velocidade, tom)
        .map_err(|e| format!("A voz do Windows falhou: {e}"))
}

/// As do Windows e, depois delas, as de IA que a pessoa baixou e as da conta.
pub fn listar(fora: &DeFora) -> Result<Vec<Instalada>, String> {
    let mut de_ia = fora.ia.vozes();
    de_ia.extend(fora.eleven.vozes());
    de_ia.extend(fora.amazon.vozes());
    match sistema::listar() {
        Ok(vozes) => Ok(vozes.into_iter().chain(de_ia).collect()),
        Err(_) if !de_ia.is_empty() => Ok(de_ia),
        Err(erro) => Err(erro.to_string()),
    }
}

/// A pedida; sem ela, em português antes de qualquer outra língua do sistema.
fn escolher<'a>(instaladas: &'a [Instalada], jeito: &Jeito) -> Option<&'a Instalada> {
    // As da conta gastam o plano: só entram quando a pessoa escolhe.
    let gratis = || instaladas.iter().filter(|v| !v.conta);
    let brasil: Vec<_> = gratis().filter(|v| v.lingua == "pt-BR").collect();
    if let Some(numero) = jeito.sorteio
        && !brasil.is_empty()
    {
        return Some(brasil[(numero % brasil.len() as u64) as usize]);
    }
    let pedida = instaladas.iter().find(|v| v.nome == jeito.voz);
    let portugues = || gratis().find(|v| v.lingua.starts_with("pt"));
    pedida
        .or_else(|| brasil.first().copied())
        .or_else(portugues)
        .or_else(|| gratis().next())
}

/// Duração de um WAV pelo cabeçalho.
fn duracao_ms(wav: &[u8]) -> u64 {
    let numero = |i: usize| {
        let quatro = wav.get(i..i + 4)?;
        Some(u32::from_le_bytes(quatro.try_into().ok()?) as usize)
    };
    let (mut i, mut por_segundo) = (12, 0);
    while let Some(tamanho) = numero(i + 4) {
        match &wav[i..i + 4] {
            b"fmt " => por_segundo = numero(i + 16).unwrap_or(0),
            b"data" if por_segundo > 0 => {
                let bytes = tamanho.min(wav.len() - i - 8);
                return (bytes * 1_000 / por_segundo) as u64;
            }
            _ => {}
        }
        i += 8 + tamanho + tamanho % 2;
    }
    0
}

#[cfg(windows)]
mod sistema {
    use windows::Media::SpeechSynthesis::{SpeechSynthesizer, VoiceGender};
    use windows::Storage::Streams::DataReader;
    use windows::core::{HSTRING, Result};

    use super::Instalada;

    pub fn sintetizar(texto: &str, voz: &str, velocidade: f64, tom: f64) -> Result<Vec<u8>> {
        let sintetizador = SpeechSynthesizer::new()?;
        let vozes = SpeechSynthesizer::AllVoices()?;
        // Pelo número: o iterador da biblioteca derruba o app se o Windows falhar.
        for i in 0..vozes.Size()? {
            let v = vozes.GetAt(i)?;
            if v.DisplayName()? == voz {
                sintetizador.SetVoice(&v)?;
                break;
            }
        }
        let opcoes = sintetizador.Options()?;
        opcoes.SetSpeakingRate(velocidade)?;
        opcoes.SetAudioPitch(tom)?;
        let fluxo = sintetizador
            .SynthesizeTextToStreamAsync(&HSTRING::from(texto))?
            .join()?;
        let tamanho = fluxo.Size()? as u32;
        let leitor = DataReader::CreateDataReader(&fluxo.GetInputStreamAt(0)?)?;
        leitor.LoadAsync(tamanho)?.join()?;
        let mut audio = vec![0; tamanho as usize];
        leitor.ReadBytes(&mut audio)?;
        Ok(audio)
    }

    pub fn listar() -> Result<Vec<Instalada>> {
        let vozes = SpeechSynthesizer::AllVoices()?;
        (0..vozes.Size()?)
            .map(|i| {
                let v = vozes.GetAt(i)?;
                let feminina = v.Gender()? == VoiceGender::Female;
                Ok(Instalada {
                    nome: v.DisplayName()?.to_string(),
                    lingua: v.Language()?.to_string(),
                    genero: if feminina { "f" } else { "m" },
                    ia: false,
                    conta: false,
                })
            })
            .collect()
    }
}

/// Fora do Windows só existe para os testes: com `OVERLAY_LIVE_VOZ_FALSA` uma
/// fala é um apito do tamanho do texto.
#[cfg(not(windows))]
mod sistema {
    use super::Instalada;

    const SEM_VOZ: &str = "A voz só funciona no Windows.";
    const TAXA: u32 = 8_000;

    fn falsa() -> bool {
        std::env::var_os("OVERLAY_LIVE_VOZ_FALSA").is_some()
    }

    pub fn sintetizar(texto: &str, _: &str, velocidade: f64, _: f64) -> Result<Vec<u8>, String> {
        let quantas = (texto.chars().count() as f64 * 0.06 * f64::from(TAXA) / velocidade) as u32;
        let mut wav = b"RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0".to_vec();
        wav.extend(TAXA.to_le_bytes());
        wav.extend((TAXA * 2).to_le_bytes());
        wav.extend(b"\x02\0\x10\0data");
        wav.extend((quantas * 2).to_le_bytes());
        let onda = |i| (f64::from(i) * 0.35).sin() * 6_000.0;
        wav.extend((0..quantas).flat_map(|i| (onda(i) as i16).to_le_bytes()));
        Ok(wav)
    }

    pub fn listar() -> Result<Vec<Instalada>, String> {
        if !falsa() {
            return Err(SEM_VOZ.into());
        }
        let voz = |nome: &str, genero| Instalada {
            nome: nome.into(),
            lingua: "pt-BR".into(),
            genero,
            ia: false,
            conta: false,
        };
        Ok(vec![
            voz("Microsoft Maria", "f"),
            voz("Microsoft Daniel", "m"),
        ])
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn duracao_do_wav() {
        let wav = sistema::sintetizar(&"a".repeat(50), "", 1.0, 1.0).unwrap();
        assert_eq!(duracao_ms(&wav), 3_000);
        assert_eq!(duracao_ms(&wav[..40]), 0);
        assert_eq!(duracao_ms(b"nada"), 0);
    }

    #[test]
    fn prefere_portugues() {
        let voz = |nome: &str, lingua: &str| Instalada {
            nome: nome.into(),
            lingua: lingua.into(),
            genero: "f",
            ia: false,
            conta: false,
        };
        let todas = [
            voz("Zira", "en-US"),
            voz("Helia", "pt-PT"),
            voz("Maria", "pt-BR"),
            voz("Daniel", "pt-BR"),
        ];
        let de = |nome: &str, sorteio| {
            let jeito = Jeito {
                voz: nome.into(),
                sorteio,
                ..Default::default()
            };
            escolher(&todas, &jeito).unwrap().nome.clone()
        };
        assert_eq!(de("", None), "Maria");
        assert_eq!(de("Zira", None), "Zira");
        assert_eq!(de("apagada", None), "Maria");
        assert_eq!(de("Zira", Some(3)), "Daniel");
        assert!(escolher(&[], &Jeito::default()).is_none());
    }
}
