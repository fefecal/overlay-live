//! Vozes de IA que rodam no computador da pessoa: o app baixa uma vez o
//! modelo e o programa que o usa, e chama esse programa a cada fala. Entre as
//! falas nada fica na memória.

use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use reqwest::Client;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tokio::sync::mpsc::Sender;

use crate::falas::Jeito;
use crate::nucleo::Comando;
use crate::voz::Instalada;

/// Um pouco menos do que a fila espera por uma fala.
const DEMORA: Duration = Duration::from_secs(12);
/// A fala de aquecimento, que ninguém espera.
const AQUECER: Duration = Duration::from_secs(60);
/// Sem chegar nada por este tempo, a internet caiu.
const SEM_INTERNET: Duration = Duration::from_secs(30);
const PROGRAMA: &str = "sherpa-onnx-offline-tts.exe";
/// Pasta com tudo pronto. Um modelo novo pede outro nome.
const PRONTA: &str = "supertonic-3";
const BAIXANDO: &str = "baixando";
const MAX_LETRAS: usize = 400;
/// O maior silêncio entre duas frases, em pedaços de 10 ms. O modelo deixa até
/// dois segundos, e a fila do chat não espera.
const SILENCIO: usize = 25;
/// Abaixo disto, numa escala até 32.767, ninguém ouve.
const MUDO: u16 = 260;

/// Nome, gênero e número de cada voz no modelo.
const VOZES: [(&str, &str, u32); 10] = [
    ("IA Clara", "f", 0),
    ("IA Bia", "f", 1),
    ("IA Dora", "f", 2),
    ("IA Nina", "f", 3),
    ("IA Helena", "f", 4),
    ("IA Caio", "m", 5),
    ("IA Bento", "m", 6),
    ("IA Rui", "m", 7),
    ("IA Leo", "m", 8),
    ("IA Davi", "m", 9),
];

struct Pacote {
    endereco: &'static str,
    /// Conferido antes de abrir: o programa dentro dele vai rodar.
    sha256: &'static str,
    bytes: u64,
    /// Num `.zip`, o único arquivo que interessa; nos outros, vem tudo.
    so: Option<&'static str>,
}

const PACOTES: [Pacote; 3] = [
    Pacote {
        endereco: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2",
        sha256: "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427",
        bytes: 128_774_318,
        so: None,
    },
    Pacote {
        endereco: "https://files.pythonhosted.org/packages/5e/bf/f3b28c07d853841d163e5e9a4b4b8fbdf12fae46ac27709b1830ad52ab0b/sherpa_onnx_bin-2.0.4-py3-none-win_amd64.whl",
        sha256: "9e5f3b53046bcc065a6ea8bd8624b754515b2b7a43c94c66616df0c15488ba3d",
        bytes: 28_743_711,
        so: Some("sherpa_onnx_bin-2.0.4.data/data/Scripts/sherpa-onnx-offline-tts.exe"),
    },
    Pacote {
        endereco: "https://files.pythonhosted.org/packages/17/1c/c257f40d17c228c627961f7d65fbb2aa4397c7393cb6779b99eeb32f9947/sherpa_onnx_core-2.0.4-py3-none-win_amd64.whl",
        sha256: "c4ae7a06bedc35b52f1278c2dbddd5d33758ae0573a11357bcf87577c8502574",
        bytes: 18_346_926,
        so: Some("sherpa_onnx/lib/onnxruntime.dll"),
    },
];

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Falta,
    Baixando,
    /// Já desceu tudo e está abrindo os pacotes.
    Preparando,
    Pronta,
    Erro,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Situacao {
    pub estado: Estado,
    /// Quanto já desceu, em MB, e o tamanho de tudo.
    pub mb: u64,
    pub total: u64,
    pub mensagem: String,
}

impl Situacao {
    fn nova(estado: Estado) -> Self {
        Self {
            estado,
            total: mb(PACOTES.iter().map(|p| p.bytes).sum()),
            ..Default::default()
        }
    }

    pub fn erro(mensagem: String) -> Self {
        Self {
            mensagem,
            ..Self::nova(Estado::Erro)
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pedido {
    Baixar,
    Cancelar,
    Apagar,
}

fn mb(bytes: u64) -> u64 {
    bytes / 1_000_000
}

#[derive(Clone)]
pub struct Ia {
    pasta: Arc<PathBuf>,
}

impl Ia {
    pub fn nova(pasta: PathBuf) -> Self {
        Self {
            pasta: Arc::new(pasta),
        }
    }

    fn pronta(&self) -> PathBuf {
        self.pasta.join(PRONTA)
    }

    pub fn situacao(&self) -> Situacao {
        Situacao::nova(if self.pronta().is_dir() {
            Estado::Pronta
        } else {
            Estado::Falta
        })
    }

    pub fn tem(&self, voz: &str) -> bool {
        VOZES.iter().any(|v| v.0 == voz)
    }

    pub fn vozes(&self) -> Vec<Instalada> {
        if !self.pronta().is_dir() {
            return Vec::new();
        }
        let uma = |(nome, genero, _): &(&str, &'static str, u32)| Instalada {
            nome: (*nome).into(),
            lingua: "pt-BR".into(),
            genero,
            ia: true,
            conta: false,
        };
        VOZES.iter().map(uma).collect()
    }

    pub fn apagar(&self) -> Result<(), String> {
        match fs::remove_dir_all(self.pasta.as_path()) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                Err("não consegui apagar as vozes de IA agora: tente de novo".into())
            }
            _ => Ok(()),
        }
    }

    // ---- baixar ----

    /// Conta o andamento ao motor até ficar pronta ou falhar.
    pub async fn baixar(self, comandos: Sender<Comando>) {
        let feito = self.buscar(&comandos).await;
        let fim = match feito {
            Ok(()) => Situacao::nova(Estado::Pronta),
            Err(erro) => {
                let _ = fs::remove_dir_all(self.pasta.join(BAIXANDO));
                Situacao::erro(erro)
            }
        };
        let _ = comandos.send(Comando::VozIa(fim)).await;
    }

    async fn buscar(&self, comandos: &Sender<Comando>) -> Result<(), String> {
        let sem_lugar = |_| "não consegui gravar no disco: veja se há 400 MB livres".to_owned();
        let pasta = self.pasta.join(BAIXANDO);
        let _ = fs::remove_dir_all(&pasta);
        let nova = pasta.join(PRONTA);
        fs::create_dir_all(&nova).map_err(sem_lugar)?;
        let cliente = Client::builder().read_timeout(SEM_INTERNET).build();
        let cliente = cliente.map_err(|_| "não consegui preparar o pedido")?;
        let mut andou = Situacao::nova(Estado::Baixando);
        let mut antes = 0;
        for (i, p) in PACOTES.iter().enumerate() {
            let caiu = |_| "a internet caiu no meio: tente de novo".to_owned();
            let resposta = cliente.get(endereco(p.endereco)).send().await;
            let resposta = resposta.and_then(reqwest::Response::error_for_status);
            let mut resposta =
                resposta.map_err(|_| "não consegui baixar as vozes: veja a internet")?;
            let mut arquivo = File::create(pasta.join(i.to_string())).map_err(sem_lugar)?;
            let (mut conta, mut chegou) = (Sha256::new(), 0);
            while let Some(pedaco) = resposta.chunk().await.map_err(caiu)? {
                chegou += pedaco.len() as u64;
                if chegou > p.bytes {
                    break;
                }
                conta.update(&pedaco);
                arquivo.write_all(&pedaco).map_err(sem_lugar)?;
                if mb(antes + chegou) >= andou.mb + 2 || andou.mb == 0 {
                    andou.mb = mb(antes + chegou).max(1);
                    let _ = comandos.send(Comando::VozIa(andou.clone())).await;
                }
            }
            if chegou != p.bytes || !igual(&conta.finalize(), p.sha256) {
                return Err("o arquivo das vozes chegou diferente do esperado".into());
            }
            antes += p.bytes;
        }
        andou.estado = Estado::Preparando;
        andou.mb = andou.total;
        let _ = comandos.send(Comando::VozIa(andou)).await;
        let abrir = move || {
            PACOTES.iter().enumerate().try_for_each(|(i, p)| {
                let arquivo = pasta.join(i.to_string());
                match p.so {
                    Some(dentro) => abrir_zip(&arquivo, dentro, &nova),
                    None => abrir_tar(&arquivo, &nova),
                }?;
                fs::remove_file(arquivo)
            })?;
            Ok::<_, std::io::Error>((pasta, nova))
        };
        let aberto = tokio::task::spawn_blocking(abrir).await;
        let aberto = aberto.map_err(|_| "não consegui abrir as vozes")?;
        let (pasta, nova) = aberto.map_err(sem_lugar)?;
        fs::rename(nova, self.pronta()).map_err(sem_lugar)?;
        let _ = fs::remove_dir_all(pasta);
        Ok(())
    }

    // ---- falar ----

    pub fn falar(&self, texto: &str, voz: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
        self.falar_em(texto, voz, jeito, DEMORA)
    }

    /// A primeira fala do dia lê o modelo inteiro do disco e, num PC ocupado,
    /// passa do prazo e se perde. Uma fala que ninguém ouve resolve antes.
    pub fn aquecer(&self) {
        if !self.pronta().is_dir() {
            return;
        }
        let jeito = Jeito {
            velocidade: 1.0,
            tom: 1.0,
            ..Default::default()
        };
        let _ = self.falar_em("Oi", VOZES[0].0, &jeito, AQUECER);
    }

    fn falar_em(
        &self,
        texto: &str,
        voz: &str,
        jeito: &Jeito,
        demora: Duration,
    ) -> Result<Vec<u8>, String> {
        static VEZ: AtomicU64 = AtomicU64::new(0);
        let voz = VOZES.iter().find(|v| v.0 == voz).map_or(0, |v| v.2);
        let texto = seguro(texto);
        if texto.is_empty() {
            return Err("não há o que falar".into());
        }
        // O tom vem de tocar o áudio mais rápido, e a fala compensa.
        let tom = 2_f64.powf((jeito.tom.clamp(0.0, 2.0) - 1.0) * 0.6);
        let velocidade = (jeito.velocidade.clamp(0.5, 3.0) / tom).clamp(0.4, 3.5);
        let pasta = self.pronta();
        let saida = format!("fala-{}.wav", VEZ.fetch_add(1, Ordering::Relaxed));
        // Sempre a partir da pasta: o caminho dela pode ter acentos, que o
        // programa não lê.
        let mut comando = Command::new(programa(&pasta));
        comando
            .current_dir(&pasta)
            .args([
                "--supertonic-duration-predictor=duration_predictor.int8.onnx",
                "--supertonic-text-encoder=text_encoder.int8.onnx",
                "--supertonic-vector-estimator=vector_estimator.int8.onnx",
                "--supertonic-vocoder=vocoder.int8.onnx",
                "--supertonic-tts-json=tts.json",
                "--supertonic-unicode-indexer=unicode_indexer.bin",
                "--supertonic-voice-style=voice.bin",
                "--lang=pt",
                "--num-threads=2",
                // O programa usa 5; quem fez o modelo recomenda 8.
                "--num-steps=8",
            ])
            .arg(format!("--sid={voz}"))
            .arg(format!("--speed={velocidade:.2}"))
            .arg(format!("--output-filename={saida}"))
            .arg(argumento(&texto))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        discreto(&mut comando);
        let rodou = rodar(&mut comando, demora);
        let caminho = pasta.join(saida);
        let audio = fs::read(&caminho);
        let _ = fs::remove_file(caminho);
        rodou?;
        let mut audio = audio.map_err(|_| "a voz de IA não respondeu")?;
        if audio.len() <= 44 {
            return Err("a voz de IA não respondeu".into());
        }
        encurtar_silencios(&mut audio);
        mudar_taxa(&mut audio, tom);
        Ok(audio)
    }
}

fn rodar(comando: &mut Command, demora: Duration) -> Result<(), String> {
    let falhou = |_| "a voz de IA não abriu".to_owned();
    let mut filho = comando.spawn().map_err(falhou)?;
    let comeco = Instant::now();
    loop {
        match filho.try_wait().map_err(falhou)? {
            Some(fim) if fim.success() => return Ok(()),
            Some(_) => return Err("a voz de IA falhou".into()),
            None if comeco.elapsed() > demora => {
                let _ = filho.kill();
                let _ = filho.wait();
                return Err("a voz de IA demorou demais".into());
            }
            None => std::thread::sleep(Duration::from_millis(15)),
        }
    }
}

/// O comentário vira um argumento do programa: não pode parecer uma opção, e
/// só leva o que dá para falar.
fn seguro(texto: &str) -> String {
    let fica = |c: char| c.is_alphanumeric() || c == ' ' || ".,;:!?'%&+$€@#-".contains(c);
    let limpo: String = texto
        .chars()
        .map(|c| if fica(c) { c } else { ' ' })
        .take(MAX_LETRAS)
        .collect();
    let limpo = limpo.split_whitespace().collect::<Vec<_>>().join(" ");
    let comeco = |c: char| !c.is_alphanumeric();
    limpo.trim_start_matches(comeco).to_owned()
}

/// Corta o que passa de `SILENCIO`, também no começo e no fim. O áudio é o que
/// o programa grava: 16 bits, um canal e 44 bytes de cabeçalho.
fn encurtar_silencios(wav: &mut Vec<u8>) {
    let taxa = u32::from_le_bytes([wav[24], wav[25], wav[26], wav[27]]) as usize;
    let pedaco = (taxa / 100 * 2).max(2);
    let som = wav.split_off(44);
    let mut calado = 0;
    for trecho in som.chunks(pedaco) {
        let pico = |par: &[u8]| i16::from_le_bytes([par[0], par[1]]).unsigned_abs();
        let mudo = trecho.chunks_exact(2).all(|par| pico(par) < MUDO);
        calado = if mudo { calado + 1 } else { 0 };
        if calado <= SILENCIO {
            wav.extend(trecho);
        }
    }
    let bytes = wav.len() as u32;
    wav[4..8].copy_from_slice(&(bytes - 8).to_le_bytes());
    wav[40..44].copy_from_slice(&(bytes - 44).to_le_bytes());
}

/// Toca a mesma gravação em outra velocidade, mudando só o cabeçalho.
fn mudar_taxa(wav: &mut [u8], vezes: f64) {
    if (vezes - 1.0).abs() < 0.01 {
        return;
    }
    for i in [24, 28] {
        let Some(Ok(quatro)) = wav.get(i..i + 4).map(<[u8; 4]>::try_from) else {
            return;
        };
        // Par, para o segundo campo continuar o dobro do primeiro.
        let taxa = (f64::from(u32::from_le_bytes(quatro)) * vezes) as u32 & !1;
        wav[i..i + 4].copy_from_slice(&taxa.to_le_bytes());
    }
}

fn igual(conta: &[u8], esperado: &str) -> bool {
    let texto: String = conta.iter().map(|b| format!("{b:02x}")).collect();
    texto == esperado
}

/// O pacote tem uma pasta só; os arquivos dela vão direto para `para`.
fn abrir_tar(arquivo: &Path, para: &Path) -> std::io::Result<()> {
    let lido = BufReader::with_capacity(256 * 1024, File::open(arquivo)?);
    let mut pacote = tar::Archive::new(bzip2::read::BzDecoder::new(lido));
    for item in pacote.entries()? {
        let mut item = item?;
        if !item.header().entry_type().is_file() {
            continue;
        }
        let nome = item.path()?.file_name().map(ToOwned::to_owned);
        if let Some(nome) = nome {
            std::io::copy(&mut item, &mut File::create(para.join(nome))?)?;
        }
    }
    Ok(())
}

fn abrir_zip(arquivo: &Path, dentro: &str, para: &Path) -> std::io::Result<()> {
    let mut pacote = zip::ZipArchive::new(BufReader::new(File::open(arquivo)?))?;
    let mut item = pacote.by_name(dentro)?;
    let nome = dentro.rsplit('/').next().unwrap_or(dentro);
    let mut saida = File::create(para.join(nome))?;
    std::io::copy(&mut item.by_ref(), &mut saida).map(drop)
}

/// Fora do Windows os testes usam um servidor e um programa deles.
#[cfg(not(windows))]
fn endereco(verdadeiro: &str) -> String {
    match std::env::var("OVERLAY_LIVE_SITES_FALSOS") {
        Ok(falso) => format!("{falso}/{}", verdadeiro.rsplit('/').next().unwrap_or("")),
        Err(_) => verdadeiro.to_owned(),
    }
}

#[cfg(windows)]
fn endereco(verdadeiro: &str) -> &str {
    verdadeiro
}

#[cfg(not(windows))]
fn programa(pasta: &Path) -> PathBuf {
    std::env::var_os("OVERLAY_LIVE_VOZ_IA").map_or(pasta.join(PROGRAMA), Into::into)
}

#[cfg(windows)]
fn programa(pasta: &Path) -> PathBuf {
    pasta.join(PROGRAMA)
}

#[cfg(not(windows))]
fn argumento(texto: &str) -> OsString {
    texto.into()
}

/// O programa lê os argumentos na página de código do Windows e espera UTF-8:
/// cada byte vai disfarçado da letra que essa página traduz de volta para ele.
#[cfg(windows)]
fn argumento(texto: &str) -> OsString {
    use std::os::windows::ffi::OsStringExt;
    use windows::Win32::Globalization::{
        CP_ACP, MULTI_BYTE_TO_WIDE_CHAR_FLAGS, MultiByteToWideChar,
    };
    let mut letras = vec![0; texto.len()];
    let sem_opcao = MULTI_BYTE_TO_WIDE_CHAR_FLAGS(0);
    // SAFETY: os dois tamanhos vêm das próprias fatias, e nenhuma página de
    // código dá mais letras do que bytes.
    let n = unsafe { MultiByteToWideChar(CP_ACP, sem_opcao, texto.as_bytes(), Some(&mut letras)) };
    OsString::from_wide(&letras[..usize::try_from(n).unwrap_or(0)])
}

#[cfg(not(windows))]
fn discreto(_: &mut Command) {}

/// Sem janela, e cedendo a vez para o jogo e o OBS.
#[cfg(windows)]
fn discreto(comando: &mut Command) {
    use std::os::windows::process::CommandExt;
    use windows::Win32::System::Threading::{BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW};
    comando.creation_flags(CREATE_NO_WINDOW.0 | BELOW_NORMAL_PRIORITY_CLASS.0);
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn comentario_nao_vira_opcao_do_programa() {
        assert_eq!(
            seguro("--output-filename=C:\\x oi"),
            "output-filename C: x oi"
        );
        assert_eq!(seguro(" 🔥 é \"isso\" aí\n!"), "é isso aí !");
        assert_eq!(seguro("--"), "");
        assert_eq!(seguro(&"a".repeat(900)).len(), MAX_LETRAS);
    }

    #[test]
    fn tom_muda_so_o_cabecalho() {
        let mut wav = vec![0; 48];
        wav[24..28].copy_from_slice(&44_100_u32.to_le_bytes());
        wav[28..32].copy_from_slice(&88_200_u32.to_le_bytes());
        let antes = wav.clone();
        mudar_taxa(&mut wav, 1.0);
        assert_eq!(wav, antes);
        mudar_taxa(&mut wav, 1.5);
        assert_eq!(wav[24..28], 66_150_u32.to_le_bytes());
        assert_eq!(wav[28..32], 132_300_u32.to_le_bytes());
    }

    #[test]
    fn silencio_comprido_encurta() {
        // 100 amostras por segundo: cada pedaço de 10 ms é uma só.
        let mut wav = vec![0; 44];
        wav[24] = 100;
        for (vezes, valor) in [(80, 0_i16), (30, 9_000), (10, 0), (5, -9_000), (90, 3)] {
            wav.extend((0..vezes).flat_map(|_| valor.to_le_bytes()));
        }
        encurtar_silencios(&mut wav);
        let bytes = (SILENCIO + 30 + 10 + 5 + SILENCIO) * 2;
        assert_eq!(wav.len(), 44 + bytes);
        assert_eq!(wav[40..44], (bytes as u32).to_le_bytes());
    }

    #[test]
    fn so_ha_vozes_depois_de_baixar() {
        let pasta = std::env::temp_dir().join(format!("voz-ia-{}", std::process::id()));
        let ia = Ia::nova(pasta.clone());
        assert_eq!(ia.situacao().estado, Estado::Falta);
        assert!(ia.vozes().is_empty());
        fs::create_dir_all(pasta.join(PRONTA)).unwrap();
        assert_eq!(ia.situacao().estado, Estado::Pronta);
        assert_eq!(ia.vozes().len(), 10);
        ia.apagar().unwrap();
        ia.apagar().unwrap();
        assert_eq!(ia.situacao().estado, Estado::Falta);
    }
}
