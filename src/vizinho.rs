//! Descobre qual programa deste computador abriu uma conexão com o app, para a
//! pessoa saber quem está pedindo para ouvir a live.

use std::net::SocketAddr;
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Vizinho {
    /// O que se guarda para reconhecer o programa depois. Vazia: não deu para saber.
    pub chave: String,
    pub nome: String,
    /// Como `javaw.exe`, sem a pasta, que pode ter o nome da pessoa.
    pub arquivo: String,
}

/// Quem está do outro lado de uma conexão que chegou em `porta`.
pub fn de(outro: SocketAddr, porta: u16) -> Vizinho {
    sistema::da_conexao(outro, porta).map(ficha).unwrap_or_default()
}

/// Quem ocupa uma porta deste computador.
pub fn na_porta(porta: u16) -> Vizinho {
    sistema::ouvindo(porta).map(ficha).unwrap_or_default()
}

fn ficha(caminho: PathBuf) -> Vizinho {
    let parte = |p: Option<&std::ffi::OsStr>| p.unwrap_or_default().to_string_lossy().into_owned();
    let arquivo = parte(caminho.file_name());
    let nome = match sistema::descricao(&caminho) {
        Some(d) if !d.trim().is_empty() => d.trim().chars().take(60).collect(),
        _ => parte(caminho.file_stem()),
    };
    Vizinho {
        chave: chave(&caminho, &arquivo),
        nome,
        arquivo,
    }
}

/// Sem os números: muitos programas mudam de pasta a cada versão.
fn chave(caminho: &Path, arquivo: &str) -> String {
    let caminho = caminho.to_string_lossy().to_lowercase();
    let sem: String = caminho.chars().filter(|c| !c.is_ascii_digit()).collect();
    let resumo = Sha256::digest(sem);
    let curto: String = resumo.iter().take(6).map(|b| format!("{b:02x}")).collect();
    format!("{}#{curto}", arquivo.to_lowercase())
}

#[cfg(windows)]
mod sistema {
    use std::net::{IpAddr, SocketAddr};
    use std::path::{Path, PathBuf};

    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::NetworkManagement::IpHelper::{
        GetExtendedTcpTable, TCP_TABLE_OWNER_PID_ALL,
    };
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
        QueryFullProcessImageNameW,
    };
    use windows::core::{HSTRING, PWSTR};

    const V4: u32 = 2;
    const V6: u32 = 23;
    const ESPERANDO: u32 = 2;

    struct Linha {
        estado: u32,
        daqui: u16,
        de_la: u16,
        processo: u32,
    }

    fn tabela(familia: u32) -> Vec<Linha> {
        let mut tamanho = 0_u32;
        let mut dados: Vec<u32> = Vec::new();
        // A tabela pode crescer entre perguntar o tamanho e ler.
        for _ in 0..4 {
            let onde = (!dados.is_empty()).then(|| dados.as_mut_ptr().cast());
            // SAFETY: `onde` tem `tamanho` bytes, ou é nulo e só se pergunta.
            let erro = unsafe {
                GetExtendedTcpTable(onde, &mut tamanho, false, familia, TCP_TABLE_OWNER_PID_ALL, 0)
            };
            if erro == 0 && !dados.is_empty() {
                break;
            }
            tamanho += 2_048;
            dados = vec![0; tamanho as usize / 4 + 1];
            tamanho = (dados.len() * 4) as u32;
        }
        let Some((&quantas, linhas)) = dados.split_first() else {
            return Vec::new();
        };
        let porta = |n: u32| u16::from_be(n as u16);
        // Cada linha, em números de 32 bits, como no cabeçalho do Windows.
        let (passo, estado, daqui, de_la, processo) =
            if familia == V4 { (6, 0, 2, 4, 5) } else { (14, 12, 5, 11, 13) };
        linhas
            .chunks_exact(passo)
            .take(quantas as usize)
            .map(|l| Linha {
                estado: l[estado],
                daqui: porta(l[daqui]),
                de_la: porta(l[de_la]),
                processo: l[processo],
            })
            .collect()
    }

    fn caminho(processo: u32) -> Option<PathBuf> {
        // SAFETY: a alça é fechada, e o tamanho é o do espaço.
        unsafe {
            let alca = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, processo).ok()?;
            let mut letras = [0_u16; 1_024];
            let mut n = letras.len() as u32;
            let leu = QueryFullProcessImageNameW(alca, PROCESS_NAME_WIN32, PWSTR(letras.as_mut_ptr()), &mut n);
            let _ = CloseHandle(alca);
            leu.ok()?;
            Some(PathBuf::from(String::from_utf16_lossy(&letras[..n as usize])))
        }
    }

    pub fn da_conexao(outro: SocketAddr, porta: u16) -> Option<PathBuf> {
        let familia = if matches!(outro.ip(), IpAddr::V4(_)) { V4 } else { V6 };
        let linhas = tabela(familia);
        let achou = linhas.iter().find(|l| l.daqui == outro.port() && l.de_la == porta)?;
        caminho(achou.processo)
    }

    pub fn ouvindo(porta: u16) -> Option<PathBuf> {
        let linhas = tabela(V4).into_iter().chain(tabela(V6));
        let achou = linhas.into_iter().find(|l| l.estado == ESPERANDO && l.daqui == porta)?;
        caminho(achou.processo)
    }

    /// O nome que o programa mostra no Gerenciador de Tarefas.
    pub fn descricao(caminho: &Path) -> Option<String> {
        let arquivo = HSTRING::from(caminho.as_os_str());
        // SAFETY: os ponteiros que `VerQueryValueW` devolve ficam dentro de
        // `dados`, que vive até o fim, e o texto é copiado.
        unsafe {
            let tamanho = GetFileVersionInfoSizeW(&arquivo, None);
            if tamanho == 0 {
                return None;
            }
            let mut dados = vec![0_u8; tamanho as usize];
            GetFileVersionInfoW(&arquivo, None, tamanho, dados.as_mut_ptr().cast()).ok()?;
            let ler = |chave: &str| {
                let (mut onde, mut n) = (std::ptr::null_mut(), 0_u32);
                let achou = VerQueryValueW(dados.as_ptr().cast(), &HSTRING::from(chave), &mut onde, &mut n);
                (achou.as_bool() && !onde.is_null() && n > 0).then_some((onde, n as usize))
            };
            let (lingua, n) = ler(r"\VarFileInfo\Translation")?;
            if n < 4 {
                return None;
            }
            let lingua = std::slice::from_raw_parts(lingua.cast::<u16>(), 2);
            let chave = format!(r"\StringFileInfo\{:04x}{:04x}\FileDescription", lingua[0], lingua[1]);
            let (texto, n) = ler(&chave)?;
            let texto = std::slice::from_raw_parts(texto.cast::<u16>(), n);
            Some(String::from_utf16_lossy(texto).trim_end_matches('\0').to_owned())
        }
    }
}

/// Fora do Windows, só para os testes: o Linux conta o mesmo em `/proc`.
#[cfg(not(windows))]
mod sistema {
    use std::net::SocketAddr;
    use std::path::{Path, PathBuf};

    fn dono(quer: impl Fn(u16, u16, &str) -> bool) -> Option<PathBuf> {
        let porta = |s: &str| u16::from_str_radix(s.rsplit(':').next()?, 16).ok();
        let soquete = ["/proc/net/tcp", "/proc/net/tcp6"].iter().find_map(|arquivo| {
            let texto = std::fs::read_to_string(arquivo).ok()?;
            texto.lines().skip(1).find_map(|linha| {
                let c: Vec<&str> = linha.split_whitespace().collect();
                let achou = quer(porta(c.get(1)?)?, porta(c.get(2)?)?, c.get(3)?);
                achou.then(|| format!("socket:[{}]", c.get(9).unwrap_or(&"")))
            })
        })?;
        std::fs::read_dir("/proc").ok()?.flatten().find_map(|p| {
            let mut abertos = std::fs::read_dir(p.path().join("fd")).ok()?.flatten();
            let dele = abertos.any(|f| {
                std::fs::read_link(f.path()).is_ok_and(|l| l.to_string_lossy() == soquete)
            });
            dele.then(|| std::fs::read_link(p.path().join("exe")).ok()).flatten()
        })
    }

    pub fn da_conexao(outro: SocketAddr, porta: u16) -> Option<PathBuf> {
        dono(|daqui, de_la, _| daqui == outro.port() && de_la == porta)
    }

    pub fn ouvindo(porta: u16) -> Option<PathBuf> {
        dono(|daqui, _, estado| daqui == porta && estado == "0A")
    }

    pub fn descricao(_: &Path) -> Option<String> {
        None
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn a_chave_nao_mostra_a_pasta_nem_muda_com_a_versao() {
        let uma = chave(Path::new("C:/Users/Ana/app-1.0.9/Jogo.exe"), "Jogo.exe");
        let outra = chave(Path::new("C:/Users/Ana/app-2.1.13/Jogo.exe"), "Jogo.exe");
        assert!(uma.starts_with("jogo.exe#") && !uma.contains("ana"));
        assert_eq!(uma, outra);
        assert_ne!(uma, chave(Path::new("C:/Outra/Jogo.exe"), "Jogo.exe"));
    }

    #[test]
    fn acha_o_proprio_programa() {
        let ouvinte = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let porta = ouvinte.local_addr().unwrap().port();
        let ponta = std::net::TcpStream::connect(("127.0.0.1", porta)).unwrap();
        let este = na_porta(porta);
        assert!(este.arquivo.starts_with("overlay"), "{este:?}");
        assert_eq!(de(ponta.local_addr().unwrap(), porta), este);
    }
}
