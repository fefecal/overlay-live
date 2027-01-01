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
    sistema::da_conexao(outro, porta).map(|(c, script)| ficha(c, script)).unwrap_or_default()
}

/// Quem ocupa uma porta deste computador.
pub fn na_porta(porta: u16) -> Vizinho {
    sistema::ouvindo(porta).map(|(c, script)| ficha(c, script)).unwrap_or_default()
}

fn ficha(caminho: PathBuf, comando: Vec<String>) -> Vizinho {
    let parte = |p: Option<&std::ffi::OsStr>| p.unwrap_or_default().to_string_lossy().into_owned();
    let arquivo = parte(caminho.file_name());
    let nome = match sistema::descricao(&caminho) {
        Some(d) if !d.trim().is_empty() => d.trim().chars().take(60).collect(),
        _ => parte(caminho.file_stem()),
    };
    let base = chave(&caminho, &arquivo);
    // O Node, o Python e o Java abrem muitos programas: quem diz qual é o script.
    let Some(script) = script(&arquivo, &comando) else {
        return Vizinho { chave: base, nome, arquivo };
    };
    let (nome, curto) = nome_do_script(&script);
    Vizinho {
        chave: format!("{base}~{}", resumo(&script)),
        nome,
        arquivo: format!("{arquivo}, {curto}"),
    }
}

/// O arquivo que um destes programas está rodando. Nada mais da linha de
/// comando sai daqui: ela pode ter senhas.
fn script(arquivo: &str, comando: &[String]) -> Option<String> {
    let arquivo = arquivo.to_lowercase();
    let quem = arquivo.trim_end_matches(".exe").trim_end_matches(|c: char| c.is_ascii_digit() || c == '.');
    let java = matches!(quem, "java" | "javaw");
    if !java && !matches!(quem, "node" | "python" | "pythonw" | "bun" | "deno") {
        return None;
    }
    let com_valor = ["-r", "--require", "--import", "--loader", "--experimental-loader", "-x", "-w"];
    let mut partes = comando.iter().skip(1);
    while let Some(p) = partes.next() {
        if java {
            if p == "-jar" {
                return partes.next().cloned();
            }
        } else if com_valor.contains(&p.to_lowercase().as_str()) {
            partes.next();
        } else if !p.starts_with('-') && p != "run" {
            let fim = p.to_lowercase();
            let serve = [".js", ".mjs", ".cjs", ".ts", ".py", ".pyw"].iter().any(|f| fim.ends_with(f));
            return serve.then(|| p.clone());
        } else if matches!(p.as_str(), "-e" | "--eval" | "-c" | "-m" | "-p") {
            return None;
        }
    }
    None
}

/// O nome da pasta diz mais que `index.js`. A da pessoa não entra.
fn nome_do_script(script: &str) -> (String, String) {
    let partes: Vec<&str> = script.split(['/', '\\']).filter(|p| !p.is_empty() && *p != ".").collect();
    let curto = partes.last().copied().unwrap_or(script).to_owned();
    let comuns = ["dist", "build", "src", "bin", "out", "lib", "app", "scripts"];
    let pastas = &partes[..partes.len().saturating_sub(1)];
    let qual = pastas.iter().rposition(|p| !comuns.contains(&p.to_lowercase().as_str()));
    let pasta = qual.filter(|&i| {
        let de_gente = i > 0 && matches!(pastas[i - 1].to_lowercase().as_str(), "users" | "home");
        !de_gente && !pastas[i].ends_with(':') && pastas[i] != ".."
    });
    let nome = pasta.map_or(curto.as_str(), |i| pastas[i]).chars().take(60).collect();
    (nome, curto.chars().take(60).collect())
}

/// Sem os números: muitos programas mudam de pasta a cada versão.
fn chave(caminho: &Path, arquivo: &str) -> String {
    format!("{}#{}", arquivo.to_lowercase(), resumo(&caminho.to_string_lossy()))
}

fn resumo(caminho: &str) -> String {
    let caminho = caminho.to_lowercase();
    let sem: String = caminho.chars().filter(|c| !c.is_ascii_digit()).collect();
    let resumo = Sha256::digest(sem);
    resumo.iter().take(6).map(|b| format!("{b:02x}")).collect()
}

#[cfg(windows)]
mod sistema {
    use std::ffi::c_void;
    use std::net::{IpAddr, SocketAddr};
    use std::path::{Path, PathBuf};

    use windows::Win32::Foundation::{CloseHandle, HANDLE, HLOCAL, LocalFree, UNICODE_STRING};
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
    use windows::Win32::UI::Shell::CommandLineToArgvW;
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

    #[link(name = "ntdll")]
    unsafe extern "system" {
        fn NtQueryInformationProcess(alca: HANDLE, o_que: u32, onde: *mut c_void, tamanho: u32, leu: *mut u32) -> i32;
    }
    /// `ProcessCommandLineInformation`, do Windows 8.1 em diante.
    const COMANDO: u32 = 60;

    /// As partes da linha de comando. Vazia quando o Windows não conta.
    fn comando(alca: HANDLE) -> Vec<String> {
        let mut dados = vec![0_u64; 8_200];
        let mut leu = 0_u32;
        let tamanho = (dados.len() * 8) as u32;
        // SAFETY: `dados` tem `tamanho` bytes e está alinhado. O texto fica
        // dentro dele, o que se confere antes de ler, e as partes são copiadas.
        unsafe {
            if NtQueryInformationProcess(alca, COMANDO, dados.as_mut_ptr().cast(), tamanho, &mut leu) != 0 {
                return Vec::new();
            }
            let texto = &*dados.as_ptr().cast::<UNICODE_STRING>();
            let (inicio, letras) = (texto.Buffer.0 as usize, usize::from(texto.Length) / 2);
            let base = dados.as_ptr() as usize;
            if letras == 0 || inicio < base || inicio + letras * 2 > base + tamanho as usize {
                return Vec::new();
            }
            let texto = String::from_utf16_lossy(std::slice::from_raw_parts(texto.Buffer.0, letras));
            let mut n = 0;
            let partes = CommandLineToArgvW(&HSTRING::from(texto), &mut n);
            if partes.is_null() {
                return Vec::new();
            }
            let todas = std::slice::from_raw_parts(partes, n.max(0) as usize);
            let copia = todas.iter().map(|p| p.to_string().unwrap_or_default()).collect();
            let _ = LocalFree(Some(HLOCAL(partes.cast())));
            copia
        }
    }

    fn caminho(processo: u32) -> Option<(PathBuf, Vec<String>)> {
        // SAFETY: a alça é fechada, e o tamanho é o do espaço.
        unsafe {
            let alca = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, processo).ok()?;
            let mut letras = [0_u16; 1_024];
            let mut n = letras.len() as u32;
            let leu = QueryFullProcessImageNameW(alca, PROCESS_NAME_WIN32, PWSTR(letras.as_mut_ptr()), &mut n);
            let comando = comando(alca);
            let _ = CloseHandle(alca);
            leu.ok()?;
            Some((PathBuf::from(String::from_utf16_lossy(&letras[..n as usize])), comando))
        }
    }

    pub fn da_conexao(outro: SocketAddr, porta: u16) -> Option<(PathBuf, Vec<String>)> {
        let familia = if matches!(outro.ip(), IpAddr::V4(_)) { V4 } else { V6 };
        let linhas = tabela(familia);
        let achou = linhas.iter().find(|l| l.daqui == outro.port() && l.de_la == porta)?;
        caminho(achou.processo)
    }

    pub fn ouvindo(porta: u16) -> Option<(PathBuf, Vec<String>)> {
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

    fn dono(quer: impl Fn(u16, u16, &str) -> bool) -> Option<(PathBuf, Vec<String>)> {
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
            let comando = || {
                let tudo = std::fs::read(p.path().join("cmdline")).unwrap_or_default();
                let tudo = String::from_utf8_lossy(&tudo).into_owned();
                tudo.split_terminator('\0').map(str::to_owned).collect()
            };
            dele.then(|| Some((std::fs::read_link(p.path().join("exe")).ok()?, comando()))).flatten()
        })
    }

    pub fn da_conexao(outro: SocketAddr, porta: u16) -> Option<(PathBuf, Vec<String>)> {
        dono(|daqui, de_la, _| daqui == outro.port() && de_la == porta)
    }

    pub fn ouvindo(porta: u16) -> Option<(PathBuf, Vec<String>)> {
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
    fn cada_script_do_node_e_um_programa() {
        let abre = |partes: &[&str]| {
            let partes = partes.iter().map(|p| (*p).to_owned()).collect();
            ficha(PathBuf::from("/nodejs/node.exe"), partes)
        };
        let mod_ = abre(&["node", "--max-old-space-size=99", "-r", "x.js", r"C:\Users\Ana\blazerush-mod\dist\index.js", "--senha=1"]);
        assert_eq!((mod_.nome.as_str(), mod_.arquivo.as_str()), ("blazerush-mod", "node.exe, index.js"));
        let outro = abre(&["node", r"C:\Users\Ana\outro\index.js"]);
        assert_ne!(mod_.chave, outro.chave);
        let da_pessoa = abre(&["node", r"C:\Users\Ana\index.js"]);
        assert_eq!(da_pessoa.nome, "index.js");
        let solto = abre(&["node", "-e", "1"]);
        assert_eq!((solto.nome.as_str(), solto.chave.contains('~')), ("node", false));
        let jar = ["javaw", "-Xmx2G", "-jar", "/mods/servidor.jar"].map(str::to_owned);
        assert_eq!(script("javaw.exe", &jar).as_deref(), Some("/mods/servidor.jar"));
        assert_eq!(script("jogo.exe", &jar), None);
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
