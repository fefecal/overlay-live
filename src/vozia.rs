//! Vozes que rodam no computador da pessoa: as de IA e as sintetizadas, mais
//! leves. O app baixa uma vez os modelos e a biblioteca que os usa, e quem fala
//! é o processo de `vozmotor`. Sem a biblioteca, ou se ela falhar, as de IA
//! usam o programa pronto, que abre de novo a cada fala.

use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{Duration, Instant};

use reqwest::Client;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tokio::sync::mpsc::Sender;

use crate::falas::Jeito;
use crate::nucleo::Comando;
use crate::voz::Instalada;
use crate::vozmotor::{
    self, BIBLIOTECA, CANORA, CANORA_MODELO, CANORA_SIMBOLOS, CANORA_VOZES, Falha, MOTOR, Motor,
};

/// Um pouco menos do que a fila espera por uma fala.
const DEMORA: Duration = Duration::from_secs(12);
/// A fala de aquecimento, que ninguém espera.
const AQUECER: Duration = Duration::from_secs(60);
/// Sem chegar nada por este tempo, a internet caiu.
const SEM_INTERNET: Duration = Duration::from_secs(30);
const PROGRAMA: &str = "sherpa-onnx-offline-tts.exe";
/// Pasta com tudo pronto. Um modelo novo pede outro nome.
const PRONTA: &str = "supertonic-3";
/// As sintetizadas.
const LEVES: &str = "leves-1";
/// A Beatriz e o Rafael: `CANORA` sem a barra.
const NATURAIS: &str = "canora-1";
const BAIXANDO: &str = "baixando";
const MAX_LETRAS: usize = 400;
/// Quantas vezes as de IA refinam a fala: caprichada ou rápida.
const CAPRICHADA: i32 = 12;
const RAPIDA: i32 = 5;
/// Acima disto a fala caprichada passaria do prazo num PC mais fraco.
const COMPRIDA: usize = 200;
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

/// Nome, gênero e número de cada voz no modelo delas.
const DA_CANORA: [(&str, &str, u32); 2] = [("IA Beatriz", "f", 0), ("IA Rafael", "m", 1)];

/// Nome, gênero, arquivo do modelo e quanto o tom sobe.
const SINTETICAS: [(&str, &str, &str, f64); 4] = [
    ("Sintética Fábio", "m", "faber", 1.0),
    ("Sintética Caco", "m", "cadu", 1.0),
    ("Sintética Fina", "f", "cadu", 1.32),
    ("Sintética Grave", "m", "faber", 0.84),
];

struct Pacote {
    endereco: &'static str,
    /// Conferido antes de abrir: o programa dentro dele vai rodar.
    sha256: &'static str,
    bytes: u64,
    /// A pasta que ele enche.
    para: &'static str,
    dentro: Dentro,
}

enum Dentro {
    /// Um `.tar.bz2` com uma pasta só, de onde vem tudo.
    Tudo,
    /// Um `.tar.bz2` de que só interessam o modelo e os símbolos, com este nome.
    Leve(&'static str),
    /// Um `.zip` de que só interessam estes arquivos.
    Arquivos(&'static [&'static str]),
    /// O próprio arquivo, que fica com este nome.
    Como(&'static str),
}

const DO_MOTOR: Pacote = Pacote {
    endereco: "https://files.pythonhosted.org/packages/17/1c/c257f40d17c228c627961f7d65fbb2aa4397c7393cb6779b99eeb32f9947/sherpa_onnx_core-2.0.4-py3-none-win_amd64.whl",
    sha256: "c4ae7a06bedc35b52f1278c2dbddd5d33758ae0573a11357bcf87577c8502574",
    bytes: 18_346_926,
    para: MOTOR,
    dentro: Dentro::Arquivos(&["sherpa_onnx/lib/onnxruntime.dll", "sherpa_onnx/lib/sherpa-onnx-c-api.dll"]),
};

const DAS_LEVES: [Pacote; 2] = [
    leve(
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2",
        "7add3f923ad6bc25ca8a192805fd1a64d1b3893e4611c4a9719545a825039a83",
        67_183_065,
        "faber",
    ),
    leve(
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-cadu-medium.tar.bz2",
        "aba78157d4b89acc17ddef15a70f4b2474f4c189d4de6035002ac7fec9d5d303",
        67_207_562,
        "cadu",
    ),
];

const fn leve(endereco: &'static str, sha256: &'static str, bytes: u64, nome: &'static str) -> Pacote {
    Pacote {
        endereco,
        sha256,
        bytes,
        para: LEVES,
        dentro: Dentro::Leve(nome),
    }
}

const DAS_IA: [Pacote; 2] = [
    Pacote {
        endereco: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2",
        sha256: "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427",
        bytes: 128_774_318,
        para: PRONTA,
        dentro: Dentro::Tudo,
    },
    Pacote {
        endereco: "https://files.pythonhosted.org/packages/5e/bf/f3b28c07d853841d163e5e9a4b4b8fbdf12fae46ac27709b1830ad52ab0b/sherpa_onnx_bin-2.0.4-py3-none-win_amd64.whl",
        sha256: "9e5f3b53046bcc065a6ea8bd8624b754515b2b7a43c94c66616df0c15488ba3d",
        bytes: 28_743_711,
        para: PRONTA,
        dentro: Dentro::Arquivos(&["sherpa_onnx_bin-2.0.4.data/data/Scripts/sherpa-onnx-offline-tts.exe"]),
    },
];

const DA_BEATRIZ: [Pacote; 4] = [
    canora(
        "https://huggingface.co/empiriolabsai/canora-portuguese/resolve/31b9c7c904c196c84c530df7d3211e64dc8cd4b4/onnx/model.onnx",
        "b0c55f6b4125b551159bc13b6d27a31750f670392dacf0c7e829b1a7b304d1c7",
        325_500_111,
        CANORA_MODELO,
    ),
    canora(
        "https://huggingface.co/empiriolabsai/canora-portuguese/resolve/31b9c7c904c196c84c530df7d3211e64dc8cd4b4/voices/beatriz.bin",
        "2de1d337b1c2083ce6f2968f25899b87e2f3befd7c13046d47b4b1fd23c6e783",
        BYTES_DO_ESTILO as u64,
        "beatriz.bin",
    ),
    canora(
        "https://huggingface.co/empiriolabsai/canora-portuguese/resolve/31b9c7c904c196c84c530df7d3211e64dc8cd4b4/voices/rafael.bin",
        "124e865dee641d8887094fe7ecc1c043e0ee8b38341290a3bb12329902a61a23",
        BYTES_DO_ESTILO as u64,
        "rafael.bin",
    ),
    canora(
        "https://huggingface.co/empiriolabsai/canora-portuguese/resolve/31b9c7c904c196c84c530df7d3211e64dc8cd4b4/tokenizer.json",
        "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34",
        3_497,
        "tokenizer.json",
    ),
];

const fn canora(endereco: &'static str, sha256: &'static str, bytes: u64, nome: &'static str) -> Pacote {
    Pacote {
        endereco,
        sha256,
        bytes,
        para: NATURAIS,
        dentro: Dentro::Como(nome),
    }
}

/// Cada voz dela traz 510 estilos, um por tamanho de fala, de 256 números.
const UM_ESTILO: usize = 256 * 4;
const BYTES_DO_ESTILO: usize = 510 * UM_ESTILO;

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

/// O que se baixa e se apaga de uma vez.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Parte {
    Ia,
    Leves,
    /// Só a biblioteca, para quem baixou as de IA antes de ela existir.
    Rapida,
    /// A Beatriz e o Rafael.
    Naturais,
}

impl Parte {
    pub const TODAS: [Self; 4] = [Self::Ia, Self::Leves, Self::Rapida, Self::Naturais];

    /// Do nome da ação: `voz_ia_leves_baixar` pede as leves.
    pub fn da_acao(nome: &str) -> (Self, &str) {
        if let Some(oque) = nome.strip_prefix("leves_") {
            (Self::Leves, oque)
        } else if let Some(oque) = nome.strip_prefix("rapida_") {
            (Self::Rapida, oque)
        } else if let Some(oque) = nome.strip_prefix("naturais_") {
            (Self::Naturais, oque)
        } else {
            (Self::Ia, nome)
        }
    }

    fn pacotes(self) -> &'static [Pacote] {
        match self {
            Self::Ia => &DAS_IA,
            Self::Leves => &DAS_LEVES,
            Self::Rapida => &[],
            Self::Naturais => &DA_BEATRIZ,
        }
    }
}

/// O que o painel mostra: a das de IA vem solta, como sempre foi.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Situacoes {
    #[serde(flatten)]
    pub ia: Situacao,
    pub leves: Situacao,
    pub rapida: Situacao,
    pub naturais: Situacao,
}

impl Situacoes {
    pub fn de(&mut self, parte: Parte) -> &mut Situacao {
        match parte {
            Parte::Ia => &mut self.ia,
            Parte::Leves => &mut self.leves,
            Parte::Rapida => &mut self.rapida,
            Parte::Naturais => &mut self.naturais,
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
    motor: Arc<Motor>,
    /// As de IA não abriram por ele neste PC: até o app reabrir, só o programa.
    so_programa: Arc<AtomicBool>,
    /// A pessoa prefere começar a falar antes a falar melhor.
    apressada: Arc<AtomicBool>,
}

impl Ia {
    pub fn nova(pasta: PathBuf) -> Self {
        // O que ficou pela metade se o app fechou no meio.
        for sobra in fs::read_dir(&pasta).into_iter().flatten().flatten() {
            if sobra.file_name().to_string_lossy().starts_with(BAIXANDO) {
                let _ = fs::remove_dir_all(sobra.path());
            }
        }
        Self {
            pasta: Arc::new(pasta),
            motor: Arc::default(),
            so_programa: Arc::default(),
            apressada: Arc::default(),
        }
    }

    pub fn caprichar(&self, sim: bool) {
        self.apressada.store(!sim, Ordering::Relaxed);
    }

    fn passos(&self, texto: &str) -> i32 {
        if self.apressada.load(Ordering::Relaxed) {
            RAPIDA
        } else if texto.chars().count() > COMPRIDA {
            (CAPRICHADA + RAPIDA) / 2
        } else {
            CAPRICHADA
        }
    }

    fn pronta(&self) -> PathBuf {
        self.pasta.join(PRONTA)
    }

    fn tem_motor(&self) -> bool {
        self.pasta.join(MOTOR).join(BIBLIOTECA).is_file()
    }

    fn tem_leves(&self) -> bool {
        self.pasta.join(LEVES).is_dir() && self.tem_motor()
    }

    fn tem_naturais(&self) -> bool {
        self.pasta.join(NATURAIS).is_dir() && self.tem_motor()
    }

    /// O que falta descer: a biblioteca vem junto com o primeiro que a usa.
    fn faltam(&self, parte: Parte) -> Vec<&'static Pacote> {
        let motor = (!self.tem_motor()).then_some(&DO_MOTOR);
        parte.pacotes().iter().chain(motor).collect()
    }

    fn com(&self, parte: Parte, estado: Estado) -> Situacao {
        Situacao {
            estado,
            total: mb(self.faltam(parte).iter().map(|p| p.bytes).sum()),
            ..Default::default()
        }
    }

    pub fn erro(&self, parte: Parte, mensagem: String) -> Situacao {
        Situacao {
            mensagem,
            ..self.com(parte, Estado::Erro)
        }
    }

    pub fn situacao(&self, parte: Parte) -> Situacao {
        let pronta = match parte {
            Parte::Ia => self.pronta().is_dir(),
            Parte::Leves => self.tem_leves(),
            Parte::Rapida => self.tem_motor(),
            Parte::Naturais => self.tem_naturais(),
        };
        self.com(parte, if pronta { Estado::Pronta } else { Estado::Falta })
    }

    pub fn tem(&self, voz: &str) -> bool {
        VOZES.iter().chain(&DA_CANORA).any(|v| v.0 == voz) || SINTETICAS.iter().any(|v| v.0 == voz)
    }

    pub fn vozes(&self) -> Vec<Instalada> {
        let uma = |nome: &str, genero| Instalada {
            nome: nome.into(),
            lingua: "pt-BR".into(),
            genero,
            ia: true,
            conta: false,
        };
        let mut vozes = Vec::new();
        if self.pronta().is_dir() {
            vozes.extend(VOZES.iter().map(|v| uma(v.0, v.1)));
        }
        if self.tem_naturais() {
            vozes.extend(DA_CANORA.iter().map(|v| uma(v.0, v.1)));
        }
        if self.tem_leves() {
            vozes.extend(SINTETICAS.iter().map(|v| uma(v.0, v.1)));
        }
        vozes
    }

    pub fn apagar(&self, parte: Parte) -> Result<(), String> {
        // Ele segura os arquivos abertos.
        self.motor.fechar();
        let apagar = |pasta: PathBuf| match fs::remove_dir_all(pasta) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                Err("não consegui apagar as vozes agora: tente de novo".to_owned())
            }
            _ => Ok(()),
        };
        match parte {
            Parte::Ia => apagar(self.pronta())?,
            Parte::Leves => apagar(self.pasta.join(LEVES))?,
            Parte::Naturais => apagar(self.pasta.join(NATURAIS))?,
            Parte::Rapida => {}
        }
        // A biblioteca vai junto com a última que a usa.
        if [PRONTA, LEVES, NATURAIS].iter().any(|p| self.pasta.join(p).is_dir()) {
            return Ok(());
        }
        apagar(self.pasta.join(MOTOR))?;
        // Só sai vazia: outra parte pode estar descendo aqui dentro.
        let _ = fs::remove_dir(self.pasta.as_path());
        Ok(())
    }

    // ---- baixar ----

    /// Conta o andamento ao motor até ficar pronta ou falhar.
    pub async fn baixar(self, parte: Parte, comandos: Sender<Comando>) {
        let limpa = Limpa(self.baixando(parte));
        let feito = self.buscar(parte, &comandos).await;
        drop(limpa);
        let fim = match feito {
            Ok(()) => self.situacao(parte),
            Err(erro) => self.erro(parte, erro),
        };
        let _ = comandos.send(Comando::VozIa(parte, fim)).await;
    }

    /// Cada uma na sua, porque duas podem descer ao mesmo tempo.
    fn baixando(&self, parte: Parte) -> PathBuf {
        self.pasta.join(format!("{BAIXANDO}-{parte:?}").to_lowercase())
    }

    async fn buscar(&self, parte: Parte, comandos: &Sender<Comando>) -> Result<(), String> {
        let livres = if parte == Parte::Naturais { 500 } else { 400 };
        let sem_lugar = move |_| format!("não consegui gravar no disco: veja se há {livres} MB livres");
        let pasta = self.baixando(parte);
        let _ = fs::remove_dir_all(&pasta);
        fs::create_dir_all(&pasta).map_err(sem_lugar)?;
        let cliente = Client::builder().read_timeout(SEM_INTERNET).build();
        let cliente = cliente.map_err(|_| "não consegui preparar o pedido")?;
        let mut andou = self.com(parte, Estado::Baixando);
        let pacotes = self.faltam(parte);
        let mut antes = 0;
        for (i, p) in pacotes.iter().enumerate() {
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
                    let _ = comandos.send(Comando::VozIa(parte, andou.clone())).await;
                }
            }
            if chegou != p.bytes || !igual(&conta.finalize(), p.sha256) {
                return Err("o arquivo das vozes chegou diferente do esperado".into());
            }
            antes += p.bytes;
        }
        andou.estado = Estado::Preparando;
        andou.mb = andou.total;
        let _ = comandos.send(Comando::VozIa(parte, andou)).await;
        let aqui = self.clone();
        let abrir = move || aqui.abrir_pacotes(&pasta, &pacotes);
        let aberto = tokio::task::spawn_blocking(abrir).await;
        aberto.map_err(|_| "não consegui abrir as vozes")?.map_err(sem_lugar)
    }

    /// Cada pasta só aparece no lugar dela quando está inteira.
    fn abrir_pacotes(&self, pasta: &Path, pacotes: &[&Pacote]) -> std::io::Result<()> {
        let mut destinos = Vec::new();
        for (i, p) in pacotes.iter().enumerate() {
            let (arquivo, nova) = (pasta.join(i.to_string()), pasta.join(p.para));
            fs::create_dir_all(&nova)?;
            match p.dentro {
                Dentro::Tudo => abrir_tar(&arquivo, &nova, None)?,
                Dentro::Leve(nome) => abrir_tar(&arquivo, &nova, Some(nome))?,
                Dentro::Arquivos(quais) => {
                    for dentro in quais {
                        abrir_zip(&arquivo, dentro, &nova)?;
                    }
                }
                Dentro::Como(nome) => {
                    fs::rename(&arquivo, nova.join(nome))?;
                }
            }
            let _ = fs::remove_file(arquivo);
            if !destinos.contains(&p.para) {
                destinos.push(p.para);
            }
        }
        if destinos.contains(&NATURAIS) {
            montar_canora(&pasta.join(NATURAIS))?;
        }
        self.so_programa.store(false, Ordering::Relaxed);
        // O motor antes: é ele que diz que as leves funcionam.
        destinos.sort_by_key(|d| *d != MOTOR);
        self.motor.fechar();
        for destino in destinos {
            let lugar = self.pasta.join(destino);
            // Outra parte pode ter trazido o motor enquanto esta descia.
            if destino == MOTOR && self.tem_motor() {
                continue;
            }
            // Sobra de uma vez que não terminou.
            let _ = fs::remove_dir_all(&lugar);
            fs::rename(pasta.join(destino), &lugar)?;
        }
        // O programa que serve de reserva procura a biblioteca ao lado dele.
        let ao_lado = self.pronta().join("onnxruntime.dll");
        if self.pronta().is_dir() && !ao_lado.exists() {
            let da_pasta = self.pasta.join(MOTOR).join("onnxruntime.dll");
            let _ = fs::hard_link(&da_pasta, &ao_lado).or_else(|_| fs::copy(&da_pasta, &ao_lado).map(drop));
        }
        Ok(())
    }

    // ---- falar ----

    pub fn falar(&self, texto: &str, voz: &str, jeito: &Jeito) -> Result<Vec<u8>, String> {
        self.falar_em(texto, voz, jeito, DEMORA)
    }

    /// A primeira fala do dia lê o modelo inteiro do disco e, num PC ocupado,
    /// passa do prazo e se perde. Uma fala que ninguém ouve resolve antes.
    pub fn aquecer(&self, voz: &str) {
        let Some(voz) = self.vozes().into_iter().find(|v| voz.is_empty() || v.nome == voz) else {
            return;
        };
        let jeito = Jeito {
            velocidade: 1.0,
            tom: 1.0,
            ..Default::default()
        };
        let _ = self.falar_em("Oi", &voz.nome, &jeito, AQUECER);
    }

    fn falar_em(
        &self,
        texto: &str,
        voz: &str,
        jeito: &Jeito,
        demora: Duration,
    ) -> Result<Vec<u8>, String> {
        let leve = SINTETICAS.iter().find(|v| v.0 == voz);
        let natural = DA_CANORA.iter().find(|v| v.0 == voz);
        // Estas não têm outro programa de reserva.
        let so_motor = leve.is_some() || natural.is_some();
        let voz = natural.or_else(|| VOZES.iter().find(|v| v.0 == voz)).map_or(0, |v| v.2);
        let texto = seguro(texto);
        if texto.is_empty() {
            return Err("não há o que falar".into());
        }
        // O tom vem de tocar o áudio mais rápido, e a fala compensa.
        let tom = 2_f64.powf((jeito.tom.clamp(0.0, 2.0) - 1.0) * 0.6) * leve.map_or(1.0, |v| v.3);
        let velocidade = (jeito.velocidade.clamp(0.5, 3.0) / tom).clamp(0.4, 3.5);
        let passos = self.passos(&texto);
        let mut audio = Err(Falha::NaoAbre);
        if self.tem_motor() && (so_motor || !self.so_programa.load(Ordering::Relaxed)) {
            let modelo = match leve {
                Some(v) => format!("{LEVES}/{}", v.2),
                None if natural.is_some() => CANORA.to_owned(),
                None => format!("{PRONTA}/"),
            };
            let pedido = vozmotor::Pedido {
                modelo,
                texto: texto.clone(),
                voz: voz as i32,
                velocidade: velocidade as f32,
                passos,
            };
            audio = self.motor.pedir(&self.pasta, &pedido, demora, discreto);
            if !so_motor && matches!(audio, Err(Falha::NaoAbre)) {
                self.so_programa.store(true, Ordering::Relaxed);
            }
        }
        let mut audio = match audio {
            Ok(audio) => audio,
            Err(Falha::Demorou) => return Err("a voz demorou demais".into()),
            Err(Falha::NaoAbre) if so_motor => return Err("a voz não abriu".into()),
            Err(Falha::NaoAbre) => self.pelo_programa(&texto, voz, velocidade, passos, demora)?,
        };
        if audio.len() <= 44 {
            return Err("a voz de IA não respondeu".into());
        }
        encurtar_silencios(&mut audio);
        mudar_taxa(&mut audio, tom);
        Ok(audio)
    }

    /// Abre o programa pronto, que carrega o modelo de novo a cada fala.
    fn pelo_programa(
        &self,
        texto: &str,
        voz: u32,
        velocidade: f64,
        passos: i32,
        demora: Duration,
    ) -> Result<Vec<u8>, String> {
        static VEZ: AtomicU64 = AtomicU64::new(0);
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
            ])
            .arg(format!("--num-steps={passos}"))
            .arg(format!("--sid={voz}"))
            .arg(format!("--speed={velocidade:.2}"))
            .arg(format!("--output-filename={saida}"))
            .arg(argumento(texto))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        discreto(&mut comando);
        let rodou = rodar(&mut comando, demora);
        let caminho = pasta.join(saida);
        let audio = fs::read(&caminho);
        let _ = fs::remove_file(caminho);
        rodou?;
        audio.map_err(|_| "a voz de IA não respondeu".into())
    }
}

/// Tira o que desceu pela metade, também quando a pessoa cancela.
struct Limpa(PathBuf);

impl Drop for Limpa {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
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
pub(crate) fn mudar_taxa(wav: &mut [u8], vezes: f64) {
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
/// Com `leve`, só o modelo e os símbolos, com esse nome.
fn abrir_tar(arquivo: &Path, para: &Path, leve: Option<&str>) -> std::io::Result<()> {
    let lido = BufReader::with_capacity(256 * 1024, File::open(arquivo)?);
    let mut pacote = tar::Archive::new(bzip2::read::BzDecoder::new(lido));
    for item in pacote.entries()? {
        let mut item = item?;
        if !item.header().entry_type().is_file() {
            continue;
        }
        let nome = item.path()?.file_name().map(ToOwned::to_owned);
        let nome = nome.and_then(|n| match (leve, n.to_str()) {
            (None, _) => Some(n),
            (Some(leve), Some("tokens.txt")) => Some(format!("{leve}.txt").into()),
            (Some(leve), Some(n)) if n.ends_with(".onnx") => Some(format!("{leve}.onnx").into()),
            _ => None,
        });
        if let Some(nome) = nome {
            std::io::copy(&mut item, &mut File::create(para.join(nome))?)?;
        }
    }
    Ok(())
}

/// Deixa a Canora como a biblioteca lê um Kokoro: o modelo com a ficha dele,
/// as duas vozes num arquivo só e a lista de símbolos.
fn montar_canora(pasta: &Path) -> std::io::Result<()> {
    let errado = || std::io::Error::from(std::io::ErrorKind::InvalidData);
    let mut modelo = fs::OpenOptions::new().append(true).open(pasta.join(CANORA_MODELO))?;
    modelo.write_all(&ficha(&[
        ("model_type", "kokoro"),
        ("sample_rate", "24000"),
        ("n_speakers", "2"),
        ("style_dim", "510,1,256"),
        ("version", "2"),
        ("voice", "pt-br"),
    ]))?;
    let mut vozes = Vec::with_capacity(2 * BYTES_DO_ESTILO);
    for nome in ["beatriz.bin", "rafael.bin"] {
        let estilos = fs::read(pasta.join(nome))?;
        if estilos.len() != BYTES_DO_ESTILO {
            return Err(errado());
        }
        // Para uma fala de n símbolos ela usa o estilo n - 1, e a biblioteca
        // pega o n: um a mais no começo acerta os dois.
        vozes.extend(&estilos[..UM_ESTILO]);
        vozes.extend(&estilos[..BYTES_DO_ESTILO - UM_ESTILO]);
        fs::remove_file(pasta.join(nome))?;
    }
    fs::write(pasta.join(CANORA_VOZES), vozes)?;
    let lido: serde_json::Value = serde_json::from_slice(&fs::read(pasta.join("tokenizer.json"))?)?;
    let tabela = lido["model"]["vocab"].as_object().ok_or_else(errado)?;
    let simbolos: String = tabela.iter().map(|(s, n)| format!("{s} {n}\n")).collect();
    fs::write(pasta.join(CANORA_SIMBOLOS), simbolos)?;
    fs::remove_file(pasta.join("tokenizer.json"))
}

/// Os `metadata_props` de um ONNX, campo 14 em protobuf: escritos depois do
/// fim do arquivo, valem como se sempre estivessem nele.
fn ficha(pares: &[(&str, &str)]) -> Vec<u8> {
    let campo = |numero: u8, dentro: &[u8]| {
        debug_assert!(dentro.len() < 128);
        let mut campo = vec![numero << 3 | 2, dentro.len() as u8];
        campo.extend(dentro);
        campo
    };
    let par = |(nome, valor): &(&str, &str)| {
        let dentro = [campo(1, nome.as_bytes()), campo(2, valor.as_bytes())].concat();
        campo(14, &dentro)
    };
    pares.iter().flat_map(par).collect()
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
    fn canora_fica_como_a_biblioteca_le() {
        assert_eq!(CANORA.trim_end_matches('/'), NATURAIS);
        assert_eq!(ficha(&[("a", "bc")]), b"\x72\x07\x0a\x01a\x12\x02bc");
        let pasta = std::env::temp_dir().join(format!("canora-{}", std::process::id()));
        fs::create_dir_all(&pasta).unwrap();
        fs::write(pasta.join(CANORA_MODELO), "onnx").unwrap();
        for (nome, marca) in [("beatriz.bin", 1), ("rafael.bin", 2)] {
            let mut estilos = vec![0_u8; BYTES_DO_ESTILO];
            (estilos[0], estilos[UM_ESTILO]) = (marca, marca + 10);
            fs::write(pasta.join(nome), estilos).unwrap();
        }
        fs::write(pasta.join("tokenizer.json"), r#"{"model":{"vocab":{" ":16,"ɐ":70}}}"#).unwrap();
        montar_canora(&pasta).unwrap();
        let vozes = fs::read(pasta.join(CANORA_VOZES)).unwrap();
        assert_eq!(vozes.len(), 2 * BYTES_DO_ESTILO);
        let estilo = |voz: usize, n: usize| vozes[voz * BYTES_DO_ESTILO + n * UM_ESTILO];
        assert_eq!([estilo(0, 1), estilo(0, 2), estilo(1, 1), estilo(1, 2)], [1, 11, 2, 12]);
        assert_eq!(fs::read_to_string(pasta.join(CANORA_SIMBOLOS)).unwrap(), "  16\nɐ 70\n");
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 3);
        fs::remove_dir_all(pasta).unwrap();
    }

    #[test]
    fn capricha_menos_na_fala_comprida() {
        let ia = Ia::nova(std::env::temp_dir().join("nao-existe"));
        assert_eq!((ia.passos("oi"), ia.passos(&"a".repeat(300))), (12, 8));
        ia.caprichar(false);
        assert_eq!(ia.passos("oi"), 5);
    }

    #[test]
    fn so_ha_vozes_depois_de_baixar() {
        let pasta = std::env::temp_dir().join(format!("voz-ia-{}", std::process::id()));
        let ia = Ia::nova(pasta.clone());
        let estado = |p| ia.situacao(p).estado;
        assert_eq!(estado(Parte::Ia), Estado::Falta);
        assert!(ia.vozes().is_empty());
        // Quem tinha as de IA antes da biblioteca segue com elas.
        fs::create_dir_all(pasta.join(PRONTA)).unwrap();
        assert_eq!((estado(Parte::Ia), estado(Parte::Rapida)), (Estado::Pronta, Estado::Falta));
        assert_eq!(ia.vozes().len(), 10);
        // As leves não falam sem ela.
        fs::create_dir_all(pasta.join(LEVES)).unwrap();
        assert_eq!((estado(Parte::Leves), ia.vozes().len()), (Estado::Falta, 10));
        fs::create_dir_all(pasta.join(MOTOR)).unwrap();
        fs::write(pasta.join(MOTOR).join(BIBLIOTECA), "").unwrap();
        assert_eq!((estado(Parte::Leves), ia.vozes().len()), (Estado::Pronta, 14));
        assert_eq!(ia.situacao(Parte::Rapida).total, 0);
        ia.apagar(Parte::Ia).unwrap();
        assert_eq!((estado(Parte::Leves), ia.vozes().len()), (Estado::Pronta, 4));
        fs::create_dir_all(pasta.join(NATURAIS)).unwrap();
        assert_eq!((estado(Parte::Naturais), ia.vozes().len()), (Estado::Pronta, 6));
        ia.apagar(Parte::Naturais).unwrap();
        assert_eq!((estado(Parte::Naturais), ia.vozes().len()), (Estado::Falta, 4));
        ia.apagar(Parte::Leves).unwrap();
        ia.apagar(Parte::Leves).unwrap();
        assert!(!pasta.exists());
    }
}
