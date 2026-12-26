//! A voz do Windows e as de IA. O áudio pronto fica na memória só até o overlay buscar.

use std::collections::VecDeque;
use std::sync::mpsc::{SyncSender, sync_channel};
use std::sync::{Arc, Mutex, PoisonError};

use axum::body::Bytes;
use serde::Serialize;
use tokio::sync::mpsc::Sender;

use crate::falas::{Fala, Jeito};
use crate::nucleo::Comando;
use crate::vozia::Ia;

const MAX_PRONTAS: usize = 4;
/// O motor pede uma fala por vez; sobra lugar para as que foram puladas.
const MAX_ESPERA: usize = 6;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Instalada {
    pub nome: String,
    /// Como `pt-BR`.
    pub lingua: String,
    /// `f` ou `m`.
    pub genero: &'static str,
    /// Uma das vozes que o app baixa, e não do Windows.
    pub ia: bool,
}

pub struct Voz {
    pedidos: SyncSender<Fala>,
    prontas: Mutex<VecDeque<(u64, Bytes)>>,
    pub ia: Ia,
}

impl Voz {
    pub fn nova(comandos: Sender<Comando>, ia: Ia) -> std::io::Result<Arc<Self>> {
        let (pedidos, chegando) = sync_channel::<Fala>(MAX_ESPERA);
        let voz = Arc::new(Self {
            pedidos,
            prontas: Mutex::default(),
            ia: ia.clone(),
        });
        let fraca = Arc::downgrade(&voz);
        std::thread::Builder::new()
            .name("voz".into())
            .stack_size(512 * 1024)
            .spawn(move || {
                while let Ok(fala) = chegando.recv() {
                    let feito = sintetizar(&ia, &fala.texto, &fala.jeito);
                    let Some(voz) = fraca.upgrade() else { return };
                    let aviso = match feito {
                        Ok(audio) => {
                            let ms = duracao_ms(&audio);
                            voz.guardar(fala.id, audio.into());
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

pub fn sintetizar(ia: &Ia, texto: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
    let instaladas = listar(ia)?;
    let voz = escolher(&instaladas, jeito).ok_or("O Windows não tem nenhuma voz instalada.")?;
    if !voz.ia {
        return do_windows(texto, voz, jeito);
    }
    ia.falar(texto, &voz.nome, jeito).or_else(|erro| {
        // A live não fica muda porque a voz de IA falhou.
        let outras: Vec<_> = instaladas.iter().filter(|v| !v.ia).cloned().collect();
        let outra = escolher(&outras, jeito).ok_or(erro)?;
        do_windows(texto, outra, jeito)
    })
}

fn do_windows(texto: &str, voz: &Instalada, jeito: &Jeito) -> Result<Vec<u8>, String> {
    let velocidade = jeito.velocidade.clamp(0.5, 3.0);
    let tom = jeito.tom.clamp(0.0, 2.0);
    sistema::sintetizar(texto, &voz.nome, velocidade, tom)
        .map_err(|e| format!("A voz do Windows falhou: {e}"))
}

/// As do Windows e, depois delas, as de IA que a pessoa baixou.
pub fn listar(ia: &Ia) -> Result<Vec<Instalada>, String> {
    let de_ia = ia.vozes();
    match sistema::listar() {
        Ok(vozes) => Ok(vozes.into_iter().chain(de_ia).collect()),
        Err(_) if !de_ia.is_empty() => Ok(de_ia),
        Err(erro) => Err(erro.to_string()),
    }
}

/// A pedida; sem ela, em português antes de qualquer outra língua do sistema.
fn escolher<'a>(instaladas: &'a [Instalada], jeito: &Jeito) -> Option<&'a Instalada> {
    let brasil: Vec<_> = instaladas.iter().filter(|v| v.lingua == "pt-BR").collect();
    if let Some(numero) = jeito.sorteio
        && !brasil.is_empty()
    {
        return Some(brasil[(numero % brasil.len() as u64) as usize]);
    }
    let pedida = instaladas.iter().find(|v| v.nome == jeito.voz);
    let portugues = || instaladas.iter().find(|v| v.lingua.starts_with("pt"));
    pedida
        .or_else(|| brasil.first().copied())
        .or_else(portugues)
        .or_else(|| instaladas.first())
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
