//! As vozes que rodam no PC ficam num processo à parte, que é este mesmo app
//! aberto com `--vozes`: ele carrega o modelo na primeira fala, atende as
//! seguintes na hora e fecha sozinho quando o chat para, devolvendo a memória.

use std::collections::VecDeque;
use std::ffi::{CString, c_char, c_void};
use std::io::{BufRead, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::ptr::null;
use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::fonemas;

pub const SO_AS_VOZES: &str = "--vozes";
/// Sem fala nova por este tempo, o processo fecha.
const PARADO: Duration = Duration::from_secs(30);
/// Um modelo grande e um leve ao mesmo tempo, ou dois leves.
const MODELOS: usize = 2;
/// Nenhuma fala chega perto disto: é sinal de conversa embaralhada.
const MAX_AUDIO: usize = 64 * 1024 * 1024;
#[cfg(windows)]
pub const BIBLIOTECA: &str = "sherpa-onnx-c-api.dll";
#[cfg(not(windows))]
pub const BIBLIOTECA: &str = "libsherpa-onnx-c-api.so";
/// Pasta da biblioteca, ao lado das pastas dos modelos.
pub const MOTOR: &str = "motor-2.0.4";
/// O modelo da Beatriz e do Rafael, e os arquivos dele, que o app monta ao
/// baixar.
pub const CANORA: &str = "canora-1/";
pub const CANORA_MODELO: &str = "modelo.onnx";
pub const CANORA_VOZES: &str = "vozes.bin";
pub const CANORA_SIMBOLOS: &str = "simbolos.txt";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Pedido {
    /// `supertonic-3/`, `canora-1/` ou o caminho de um modelo leve, sem o
    /// `.onnx`.
    pub modelo: String,
    pub texto: String,
    pub voz: i32,
    pub velocidade: f32,
    /// Quantas vezes o Supertonic refina a fala. Os outros não usam.
    pub passos: i32,
}

// ---- quem pede ----

struct Aberto {
    filho: Child,
    entrada: ChildStdin,
    respostas: Receiver<Option<Vec<u8>>>,
}

impl Drop for Aberto {
    fn drop(&mut self) {
        let _ = self.filho.kill();
        let _ = self.filho.wait();
    }
}

#[derive(Default)]
pub struct Motor(Mutex<Option<Aberto>>);

pub enum Falha {
    /// O processo não abre aqui: vale tentar de outro jeito.
    NaoAbre,
    Demorou,
}

impl Motor {
    pub fn pedir(&self, pasta: &Path, pedido: &Pedido, demora: Duration, arrumar: fn(&mut Command)) -> Result<Vec<u8>, Falha> {
        let mut aberto = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let linha = serde_json::to_string(pedido).map_err(|_| Falha::NaoAbre)?;
        // Ele pode ter fechado de parado bem agora: a segunda vez abre outro.
        for _ in 0..2 {
            if aberto.is_none() {
                *aberto = Some(abrir(pasta, arrumar).ok_or(Falha::NaoAbre)?);
            }
            let Some(a) = aberto.as_mut() else { break };
            if writeln!(a.entrada, "{linha}").and_then(|()| a.entrada.flush()).is_ok() {
                match a.respostas.recv_timeout(demora) {
                    Ok(Some(audio)) => return Ok(audio),
                    Ok(None) => return Err(Falha::NaoAbre),
                    Err(RecvTimeoutError::Timeout) => {
                        *aberto = None;
                        return Err(Falha::Demorou);
                    }
                    Err(RecvTimeoutError::Disconnected) => {}
                }
            }
            *aberto = None;
        }
        Err(Falha::NaoAbre)
    }

    /// Antes de apagar os arquivos, que ele segura abertos.
    pub fn fechar(&self) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = None;
    }
}

fn abrir(pasta: &Path, arrumar: fn(&mut Command)) -> Option<Aberto> {
    let mut comando = Command::new(std::env::current_exe().ok()?);
    comando
        .arg(SO_AS_VOZES)
        // Os caminhos dos modelos são a partir daqui: a pasta da pessoa pode
        // ter acentos, que a biblioteca não lê.
        .current_dir(pasta)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    arrumar(&mut comando);
    let mut filho = comando.spawn().ok()?;
    let (entrada, saida) = (filho.stdin.take()?, filho.stdout.take()?);
    let (avisar, respostas) = channel();
    let ler = move || {
        let mut saida = saida;
        loop {
            let mut tamanho = [0; 4];
            if saida.read_exact(&mut tamanho).is_err() {
                return;
            }
            let tamanho = u32::from_le_bytes(tamanho) as usize;
            if tamanho > MAX_AUDIO {
                return;
            }
            let mut audio = vec![0; tamanho];
            if saida.read_exact(&mut audio).is_err() {
                return;
            }
            if avisar.send((tamanho > 0).then_some(audio)).is_err() {
                return;
            }
        }
    };
    std::thread::Builder::new()
        .name("ouve-vozes".into())
        .stack_size(256 * 1024)
        .spawn(ler)
        .ok()?;
    Some(Aberto {
        filho,
        entrada,
        respostas,
    })
}

// ---- o processo das vozes ----

/// Atende pela entrada até ficar parado ou o app fechar.
pub fn atender() {
    let (avisar, chegando) = channel::<String>();
    std::thread::spawn(move || {
        for linha in std::io::stdin().lock().lines() {
            let Ok(linha) = linha else { return };
            if avisar.send(linha).is_err() {
                return;
            }
        }
    });
    let mut biblioteca = None;
    let mut saida = std::io::stdout();
    while let Ok(linha) = chegando.recv_timeout(PARADO) {
        if biblioteca.is_none() {
            biblioteca = Biblioteca::abrir(&PathBuf::from(MOTOR).join(BIBLIOTECA));
        }
        let pedido = serde_json::from_str::<Pedido>(&linha).ok();
        let audio = pedido.and_then(|p| biblioteca.as_mut()?.falar(&p)).unwrap_or_default();
        let tamanho = (audio.len() as u32).to_le_bytes();
        let foi = saida.write_all(&tamanho).and_then(|()| saida.write_all(&audio));
        if foi.and_then(|()| saida.flush()).is_err() {
            break;
        }
    }
    // Direto, sem desmontar os modelos: o Windows recolhe tudo.
    std::process::exit(0);
}

// As estruturas de `sherpa-onnx/c-api/c-api.h`, da mesma versão que o app
// baixa e confere (2.0.4).

type Texto = *const c_char;

#[repr(C)]
struct Vits {
    modelo: Texto,
    lexico: Texto,
    simbolos: Texto,
    dados: Texto,
    ruido: f32,
    ruido_duracao: f32,
    comprimento: f32,
    dicionario: Texto,
}

#[repr(C)]
struct Matcha {
    textos: [Texto; 5],
    numeros: [f32; 2],
    dicionario: Texto,
}

#[repr(C)]
struct Kokoro {
    textos: [Texto; 4],
    comprimento: f32,
    resto: [Texto; 3],
}

#[repr(C)]
struct Kitten {
    textos: [Texto; 4],
    comprimento: f32,
    lexico: Texto,
}

#[repr(C)]
struct Zipvoice {
    textos: [Texto; 6],
    numeros: [f32; 4],
}

#[repr(C)]
struct Pocket {
    textos: [Texto; 7],
    guardadas: i32,
}

#[repr(C)]
struct Modelo {
    vits: Vits,
    linhas: i32,
    depurar: i32,
    onde: Texto,
    matcha: Matcha,
    kokoro: Kokoro,
    kitten: Kitten,
    zipvoice: Zipvoice,
    pocket: Pocket,
    supertonic: [Texto; 7],
}

#[repr(C)]
struct Configuracao {
    modelo: Modelo,
    regras: Texto,
    frases: i32,
    arquivos: Texto,
    silencio: f32,
}

#[repr(C)]
struct Geracao {
    silencio: f32,
    velocidade: f32,
    voz: i32,
    referencia: *const f32,
    referencia_tamanho: i32,
    referencia_taxa: i32,
    referencia_texto: Texto,
    passos: i32,
    extra: Texto,
    fonemas: *const i32,
    fonemas_tamanhos: *const i32,
    fonemas_frases: i32,
    simbolos: *const Texto,
    simbolos_tamanhos: *const i32,
    simbolos_frases: i32,
}

#[repr(C)]
struct Audio {
    amostras: *const f32,
    quantas: i32,
    taxa: i32,
}

type Criar = unsafe extern "C" fn(*const Configuracao) -> *const c_void;
type Soltar = unsafe extern "C" fn(*const c_void);
type Gerar = unsafe extern "C" fn(*const c_void, Texto, *const Geracao, *const c_void, *const c_void) -> *const Audio;
type SoltarAudio = unsafe extern "C" fn(*const Audio);

struct Biblioteca {
    criar: Criar,
    soltar: Soltar,
    gerar: Gerar,
    soltar_audio: SoltarAudio,
    abertos: VecDeque<(String, *const c_void)>,
}

impl Biblioteca {
    fn abrir(arquivo: &Path) -> Option<Self> {
        let arquivo = std::path::absolute(arquivo).ok()?;
        let achar = sistema::carregar(&arquivo)?;
        // SAFETY: nomes e assinaturas do cabeçalho desta mesma versão, que o
        // app só guarda depois de conferir o sha256.
        unsafe {
            Some(Self {
                criar: std::mem::transmute::<*const c_void, Criar>(achar(c"SherpaOnnxCreateOfflineTts")?),
                soltar: std::mem::transmute::<*const c_void, Soltar>(achar(c"SherpaOnnxDestroyOfflineTts")?),
                gerar: std::mem::transmute::<*const c_void, Gerar>(achar(c"SherpaOnnxOfflineTtsGenerateWithConfig")?),
                soltar_audio: std::mem::transmute::<*const c_void, SoltarAudio>(achar(
                    c"SherpaOnnxDestroyOfflineTtsGeneratedAudio",
                )?),
                abertos: VecDeque::new(),
            })
        }
    }

    fn modelo(&mut self, nome: &str) -> Option<*const c_void> {
        if let Some(i) = self.abertos.iter().position(|a| a.0 == nome) {
            let este = self.abertos.remove(i)?;
            let ponteiro = este.1;
            self.abertos.push_back(este);
            return Some(ponteiro);
        }
        // A biblioteca encerra o processo se faltar um arquivo.
        let mut textos = Vec::new();
        let mut texto = |s: String| {
            let c = CString::new(s).ok()?;
            let ponteiro = c.as_ptr();
            textos.push(c);
            Some(ponteiro)
        };
        // SAFETY: só ponteiros e números, e zero é "não informado" em todos.
        let mut c: Configuracao = unsafe { std::mem::zeroed() };
        c.modelo.onde = texto("cpu".into())?;
        c.modelo.linhas = linhas();
        c.frases = 1;
        c.silencio = 0.2;
        if nome == CANORA {
            let lugares = c.modelo.kokoro.textos.iter_mut();
            for (lugar, arquivo) in lugares.zip([CANORA_MODELO, CANORA_VOZES, CANORA_SIMBOLOS]) {
                let caminho = format!("{nome}{arquivo}");
                if !Path::new(&caminho).is_file() {
                    return None;
                }
                *lugar = texto(caminho)?;
            }
            c.modelo.kokoro.comprimento = 1.0;
        } else if nome.ends_with('/') {
            let arquivos = [
                "duration_predictor.int8.onnx",
                "text_encoder.int8.onnx",
                "vector_estimator.int8.onnx",
                "vocoder.int8.onnx",
                "tts.json",
                "unicode_indexer.bin",
                "voice.bin",
            ];
            for (lugar, arquivo) in c.modelo.supertonic.iter_mut().zip(arquivos) {
                let caminho = format!("{nome}{arquivo}");
                if !Path::new(&caminho).is_file() {
                    return None;
                }
                *lugar = texto(caminho)?;
            }
        } else {
            let (modelo, simbolos) = (format!("{nome}.onnx"), format!("{nome}.txt"));
            if !Path::new(&modelo).is_file() || !Path::new(&simbolos).is_file() {
                return None;
            }
            c.modelo.vits.modelo = texto(modelo)?;
            c.modelo.vits.simbolos = texto(simbolos)?;
            c.modelo.vits.ruido = 0.667;
            c.modelo.vits.ruido_duracao = 0.8;
            c.modelo.vits.comprimento = 1.0;
        }
        if self.abertos.len() >= MODELOS
            && let Some((_, velho)) = self.abertos.pop_front()
        {
            // SAFETY: veio de `criar` e saiu da lista.
            unsafe { (self.soltar)(velho) };
        }
        // SAFETY: `c` e os textos vivem até o fim da chamada, que os copia.
        let novo = unsafe { (self.criar)(&c) };
        drop(textos);
        if novo.is_null() {
            return None;
        }
        self.abertos.push_back((nome.to_owned(), novo));
        Some(novo)
    }

    /// Um WAV de 16 bits.
    fn falar(&mut self, pedido: &Pedido) -> Option<Vec<u8>> {
        let modelo = self.modelo(&pedido.modelo)?;
        // SAFETY: como em `modelo`.
        let mut g: Geracao = unsafe { std::mem::zeroed() };
        g.silencio = 0.2;
        g.velocidade = pedido.velocidade;
        g.voz = pedido.voz;
        g.passos = pedido.passos;
        let extra = CString::new(r#"{"lang": "pt"}"#).ok()?;
        let texto = CString::new(pedido.texto.as_str()).ok()?;
        let (mut sons, mut tamanhos) = (Vec::new(), Vec::new());
        let canora = pedido.modelo == CANORA;
        if pedido.modelo.ends_with('/') && !canora {
            g.extra = extra.as_ptr();
        } else {
            let mut frases = fonemas::frases(&pedido.texto);
            if canora {
                // Ela entoa melhor com a fala inteira, e corta sozinha a que
                // passa do limite. A pausa entre as frases já vem dela.
                frases = vec![frases.join(" ")];
                g.silencio = 1.0;
            }
            for frase in frases {
                let antes = sons.len();
                sons.extend(frase.chars().flat_map(separar).map(|c| c as i32));
                tamanhos.push((sons.len() - antes) as i32);
            }
            if sons.is_empty() {
                return None;
            }
            g.fonemas = sons.as_ptr();
            g.fonemas_tamanhos = tamanhos.as_ptr();
            g.fonemas_frases = tamanhos.len() as i32;
        }
        // SAFETY: tudo o que `g` aponta vive até o fim da chamada.
        let audio = unsafe { (self.gerar)(modelo, texto.as_ptr(), &g, null(), null()) };
        if audio.is_null() {
            return None;
        }
        // SAFETY: a biblioteca devolve `quantas` amostras, e elas são copiadas
        // antes de soltar.
        let wav = unsafe {
            let (n, taxa) = ((*audio).quantas.max(0) as usize, (*audio).taxa.max(0) as u32);
            let wav = (n > 0 && taxa > 0 && !(*audio).amostras.is_null())
                .then(|| gravar(std::slice::from_raw_parts((*audio).amostras, n), taxa));
            (self.soltar_audio)(audio);
            wav
        };
        wav
    }
}

/// Estes modelos conhecem o til separado da letra.
fn separar(c: char) -> impl Iterator<Item = char> {
    let (base, til) = match c {
        'õ' => ('o', Some('\u{303}')),
        'ũ' => ('u', Some('\u{303}')),
        c => (c, None),
    };
    [Some(base), til].into_iter().flatten()
}

fn gravar(amostras: &[f32], taxa: u32) -> Vec<u8> {
    let bytes = amostras.len() as u32 * 2;
    let mut wav = Vec::with_capacity(44 + bytes as usize);
    wav.extend(b"RIFF");
    wav.extend((bytes + 36).to_le_bytes());
    wav.extend(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
    wav.extend(taxa.to_le_bytes());
    wav.extend((taxa * 2).to_le_bytes());
    wav.extend(b"\x02\0\x10\0data");
    wav.extend(bytes.to_le_bytes());
    wav.extend(amostras.iter().flat_map(|a| ((a.clamp(-1.0, 1.0) * 32_767.0) as i16).to_le_bytes()));
    wav
}

/// Metade do processador, para sobrar para o jogo e o OBS.
fn linhas() -> i32 {
    let todas = std::thread::available_parallelism().map_or(4, usize::from);
    (todas / 2).clamp(2, 4) as i32
}

#[cfg(windows)]
mod sistema {
    use std::ffi::{CStr, c_void};
    use std::path::Path;

    use windows::Win32::System::LibraryLoader::{GetProcAddress, LOAD_WITH_ALTERED_SEARCH_PATH, LoadLibraryExW};
    use windows::core::{HSTRING, PCSTR};

    /// A `onnxruntime.dll` que vale é a da mesma pasta, e não a do Windows, que
    /// é mais antiga.
    pub fn carregar(arquivo: &Path) -> Option<impl Fn(&CStr) -> Option<*const c_void>> {
        // SAFETY: caminho completo para a biblioteca que o app conferiu.
        let modulo = unsafe { LoadLibraryExW(&HSTRING::from(arquivo), None, LOAD_WITH_ALTERED_SEARCH_PATH) }.ok()?;
        Some(move |nome: &CStr| {
            // SAFETY: o módulo fica carregado até o processo terminar.
            let f = unsafe { GetProcAddress(modulo, PCSTR(nome.as_ptr().cast())) }?;
            Some(f as *const c_void)
        })
    }
}

#[cfg(not(windows))]
mod sistema {
    use std::ffi::{CStr, CString, c_char, c_int, c_void};
    use std::path::Path;

    unsafe extern "C" {
        fn dlopen(arquivo: *const c_char, modo: c_int) -> *mut c_void;
        fn dlsym(modulo: *mut c_void, nome: *const c_char) -> *mut c_void;
    }

    pub fn carregar(arquivo: &Path) -> Option<impl Fn(&CStr) -> Option<*const c_void>> {
        let arquivo = CString::new(arquivo.to_str()?).ok()?;
        // SAFETY: só nos testes, com a biblioteca da pasta de teste.
        let modulo = unsafe { dlopen(arquivo.as_ptr(), 2) };
        (!modulo.is_null()).then_some(move |nome: &CStr| {
            // SAFETY: como acima.
            let f = unsafe { dlsym(modulo, nome.as_ptr()) };
            (!f.is_null()).then_some(f.cast_const())
        })
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn estruturas_do_tamanho_do_cabecalho() {
        // Medidos com o c-api.h da 2.0.4 num compilador C de 64 bits.
        assert_eq!(size_of::<Configuracao>(), 456);
        assert_eq!(size_of::<Geracao>(), 104);
    }

    #[test]
    fn til_vai_separado() {
        let junto: String = "ũŋ ɐ̃ õy".chars().flat_map(separar).collect();
        assert_eq!(junto, "u\u{303}ŋ ɐ\u{303} o\u{303}y");
    }
}
