//! Exportar e importar tudo o que a pessoa fez no app, em um arquivo só.
//!
//! As senhas e as chaves das contas não vão, nem as vozes de IA, que são
//! grandes e se baixam de novo. Importar não troca nada com o app aberto: o
//! que veio fica separado, e entra no lugar quando ele abre outra vez.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::config::Config;
use crate::disco;

/// Muda só quando um app antigo não souber ler o arquivo.
const FORMATO: u32 = 1;
const FICHA: &str = "overlay-live.json";
const DADOS: [&str; 8] = [
    "config.json",
    "sessao.json",
    "lives.json",
    "periodos.json",
    "clube.json",
    "conta.json",
    "pontos.json",
    "presentes.json",
];
const MIDIAS: [&str; 3] = ["sons", "imagens", "videos"];
/// O que fica só neste computador: no arquivo vai vazio, e ao importar vale o
/// que já estava aqui.
const SO_DAQUI: [&str; 9] = [
    "/obs/senha",
    "/contas/spotify/renova",
    "/contas/youtube/chave",
    "/discord/endereco",
    "/integra/chave",
    "/minecraft/senha",
    "/voicemod/chave",
    "/elevenlabs/chave",
    "/local/iniciar",
];
const CHEGANDO: &str = "importar";
/// Escrito por último: sem ele, a importação parou no meio e não vale.
const PRONTO: &str = "pronto.json";
const COPIAS: &str = "copias";
const MAX_COPIAS: usize = 3;
const MAX_ARQUIVOS: usize = 5_000;
const MAX_DADOS: u64 = 200 * 1024 * 1024;
const MAX_MIDIA: u64 = 300 * 1024 * 1024;
const NAO_E: &str = "esse arquivo não é um backup do Overlay Live";

#[derive(Serialize, Deserialize)]
struct Ficha {
    app: String,
    formato: u32,
    versao: String,
    /// Os ajustes que moram no painel, como a cor e o menu.
    #[serde(default)]
    painel: Value,
}

#[derive(Serialize, Deserialize)]
struct Pronto {
    dados: Vec<String>,
    painel: Value,
    copia: String,
}

fn tira_segredos(config: &mut Value) {
    for onde in SO_DAQUI {
        if let Some((pai, campo)) = onde.rsplit_once('/')
            && let Some(pai) = config.pointer_mut(pai).and_then(Value::as_object_mut)
        {
            pai.remove(campo);
        }
    }
}

/// As chaves deste computador continuam nele.
fn com_os_daqui(config: &mut Value, daqui: &Value) {
    tira_segredos(config);
    for onde in SO_DAQUI {
        let Some(valor) = daqui.pointer(onde) else { continue };
        let mut aqui = &mut *config;
        let partes: Vec<&str> = onde.trim_start_matches('/').split('/').collect();
        for parte in &partes[..partes.len() - 1] {
            let Some(mapa) = aqui.as_object_mut() else { return };
            aqui = mapa.entry(*parte).or_insert_with(|| Value::Object(Map::new()));
        }
        if let Some(mapa) = aqui.as_object_mut() {
            mapa.insert(partes[partes.len() - 1].to_owned(), valor.clone());
        }
    }
}

fn erro(e: impl std::fmt::Display) -> String {
    format!("não consegui gravar o backup: {e}")
}

/// Escreve ao lado e troca no fim: cancelar no meio não deixa meio backup.
pub fn exportar(pasta: &Path, destino: &Path, painel: Value) -> Result<(), String> {
    let ao_lado = destino.with_extension("parte");
    let feito = escrever(pasta, &ao_lado, painel)
        .and_then(|()| fs::rename(&ao_lado, destino).map_err(erro));
    if feito.is_err() {
        let _ = fs::remove_file(&ao_lado);
    }
    feito
}

fn escrever(pasta: &Path, destino: &Path, painel: Value) -> Result<(), String> {
    let mut zip = ZipWriter::new(File::create(destino).map_err(erro)?);
    let texto = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    // Som e vídeo já vêm comprimidos.
    let midia = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Stored)
        .large_file(true);
    let ficha = Ficha {
        app: "Overlay Live".into(),
        formato: FORMATO,
        versao: env!("CARGO_PKG_VERSION").into(),
        painel,
    };
    zip.start_file(FICHA, texto).map_err(erro)?;
    serde_json::to_writer(&mut zip, &ficha).map_err(erro)?;
    for nome in DADOS {
        let mut dados = match fs::read(pasta.join(nome)) {
            Ok(dados) => dados,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => return Err(erro(e)),
        };
        if nome == "config.json" {
            let mut config: Value = serde_json::from_slice(&dados).map_err(erro)?;
            tira_segredos(&mut config);
            dados = serde_json::to_vec(&config).map_err(erro)?;
        }
        zip.start_file(format!("dados/{nome}"), texto).map_err(erro)?;
        zip.write_all(&dados).map_err(erro)?;
    }
    for tipo in MIDIAS {
        for nome in disco::arquivos(pasta, tipo) {
            let mut arquivo = File::open(pasta.join(tipo).join(&nome)).map_err(erro)?;
            zip.start_file(format!("{tipo}/{nome}"), midia).map_err(erro)?;
            std::io::copy(&mut arquivo, &mut zip).map_err(erro)?;
        }
    }
    let arquivo = zip.finish().map_err(erro)?;
    arquivo.sync_all().map_err(erro)
}

/// Um nome que só pode cair dentro da pasta dele.
fn nome_seguro(nome: &str) -> bool {
    let ruim = |c: char| c.is_control() || r#"<>:"/\|?*"#.contains(c);
    let inicio = nome.split('.').next().unwrap_or_default().trim().to_ascii_lowercase();
    let porta = |p: &str| inicio.strip_prefix(p).is_some_and(|n| n.len() == 1);
    !nome.contains(ruim)
        && !nome.starts_with('.')
        && nome.len() <= 255
        && !matches!(inicio.as_str(), "" | "con" | "prn" | "aux" | "nul")
        && !porta("com")
        && !porta("lpt")
}

enum Parte {
    Ficha,
    Dados(&'static str),
    Midia(&'static str, String),
}

fn parte(nome: &str) -> Option<Parte> {
    if nome == FICHA {
        return Some(Parte::Ficha);
    }
    let (pasta, arquivo) = nome.split_once('/')?;
    if pasta == "dados" {
        return DADOS.iter().find(|d| **d == arquivo).map(|d| Parte::Dados(d));
    }
    let tipo = MIDIAS.iter().find(|m| **m == pasta)?;
    let serve = nome_seguro(arquivo) && disco::formato(tipo, arquivo).is_some();
    serve.then(|| Parte::Midia(tipo, arquivo.to_owned()))
}

/// O mesmo que o app vai tentar ler quando abrir.
fn confere(nome: &str, dados: &[u8]) -> bool {
    fn le<T: DeserializeOwned>(dados: &[u8]) -> bool {
        serde_json::from_slice::<T>(dados).is_ok()
    }
    match nome {
        "config.json" => le::<Config>(dados),
        "presentes.json" => le::<Vec<disco::Presente>>(dados),
        outro => crate::motor::Motor::le_o_arquivo(outro, dados),
    }
}

fn mais_nova(outra: &str) -> bool {
    let numeros = |v: &str| v.split('.').map(|n| n.parse().unwrap_or(0)).collect::<Vec<u32>>();
    numeros(outra) > numeros(env!("CARGO_PKG_VERSION"))
}

fn abrir(arquivo: &Path) -> Result<(ZipArchive<File>, Ficha), String> {
    let arquivo = File::open(arquivo).map_err(|e| format!("não consegui abrir o arquivo: {e}"))?;
    let mut zip = ZipArchive::new(arquivo).map_err(|_| NAO_E)?;
    let ficha: Ficha = {
        let ficha = zip.by_name(FICHA).map_err(|_| NAO_E)?;
        serde_json::from_reader(ficha.take(4 * 1024 * 1024)).map_err(|_| NAO_E)?
    };
    if ficha.app != "Overlay Live" {
        return Err(NAO_E.into());
    }
    if ficha.formato > FORMATO || mais_nova(&ficha.versao) {
        return Err(format!(
            "esse backup é da versão {}, mais nova que esta: atualize o app primeiro",
            ficha.versao
        ));
    }
    Ok((zip, ficha))
}

/// O que o arquivo tem, para a pessoa conferir antes de trocar.
pub fn olhar(arquivo: &Path) -> Result<Value, String> {
    let (mut zip, ficha) = abrir(arquivo)?;
    let mut conta = Map::new();
    for nome in zip.file_names() {
        if let Some(Parte::Midia(tipo, _)) = parte(nome) {
            let antes = conta.get(tipo).and_then(Value::as_u64).unwrap_or(0);
            conta.insert(tipo.to_owned(), json!(antes + 1));
        }
    }
    let quantos = |zip: &mut ZipArchive<File>, nome: &str, campo: &str| {
        let dados = zip.by_name(nome).ok()?;
        let v: Value = serde_json::from_reader(dados.take(MAX_DADOS)).ok()?;
        v.pointer(campo)?.as_array().map(Vec::len)
    };
    conta.insert("overlays".into(), json!(quantos(&mut zip, "dados/config.json", "/overlays")));
    conta.insert("lives".into(), json!(quantos(&mut zip, "dados/lives.json", "")));
    let nome = arquivo.file_name().unwrap_or_default().to_string_lossy();
    Ok(json!({"arquivo": nome, "versao": ficha.versao, "tem": conta}))
}

/// Guarda uma cópia do que está aqui e deixa o que veio pronto para entrar.
pub fn preparar(pasta: &Path, arquivo: &Path, painel_daqui: Value, dia: &str) -> Result<(), String> {
    let chegando = pasta.join(CHEGANDO);
    let _ = fs::remove_dir_all(&chegando);
    let feito = separar(pasta, arquivo, &chegando).and_then(|(dados, painel)| {
        let copia = copiar(pasta, painel_daqui, dia)?;
        let pronto = Pronto { dados, painel, copia: copia.to_string_lossy().into_owned() };
        let pronto = serde_json::to_vec(&pronto).map_err(erro)?;
        fs::write(chegando.join("parte"), pronto).map_err(erro)?;
        fs::rename(chegando.join("parte"), chegando.join(PRONTO)).map_err(erro)
    });
    if feito.is_err() {
        let _ = fs::remove_dir_all(&chegando);
    }
    feito
}

fn separar(pasta: &Path, arquivo: &Path, chegando: &Path) -> Result<(Vec<String>, Value), String> {
    let (mut zip, ficha) = abrir(arquivo)?;
    if zip.len() > MAX_ARQUIVOS {
        return Err("esse backup tem arquivos demais".into());
    }
    let falhou = |e: std::io::Error| format!("não consegui ler o backup: {e}");
    for tipo in MIDIAS {
        fs::create_dir_all(chegando.join(tipo)).map_err(falhou)?;
    }
    let mut vieram = Vec::new();
    for i in 0..zip.len() {
        let dentro = zip.by_index(i).map_err(|_| "esse backup está estragado")?;
        let Some(qual) = parte(dentro.name()) else { continue };
        match qual {
            Parte::Ficha => {}
            Parte::Dados(nome) => {
                let mut dados = Vec::new();
                dentro.take(MAX_DADOS + 1).read_to_end(&mut dados).map_err(falhou)?;
                if dados.len() as u64 > MAX_DADOS || !confere(nome, &dados) {
                    return Err("esse backup está estragado".into());
                }
                if nome == "config.json" {
                    let daqui = fs::read(pasta.join(nome)).unwrap_or_default();
                    let daqui = serde_json::from_slice(&daqui).unwrap_or_default();
                    let mut config = serde_json::from_slice(&dados).map_err(erro)?;
                    com_os_daqui(&mut config, &daqui);
                    dados = serde_json::to_vec(&config).map_err(erro)?;
                }
                fs::write(chegando.join(nome), dados).map_err(falhou)?;
                vieram.push(nome.to_owned());
            }
            Parte::Midia(tipo, nome) => {
                let mut novo = File::create(chegando.join(tipo).join(nome)).map_err(falhou)?;
                let copiou = std::io::copy(&mut dentro.take(MAX_MIDIA + 1), &mut novo);
                if copiou.map_err(falhou)? > MAX_MIDIA {
                    return Err("um dos arquivos do backup é grande demais".into());
                }
            }
        }
    }
    if !vieram.iter().any(|n| n == "config.json") {
        return Err(NAO_E.into());
    }
    Ok((vieram, ficha.painel))
}

/// Ficam só as últimas: com vídeos, cada uma pode ser grande.
fn copiar(pasta: &Path, painel: Value, dia: &str) -> Result<PathBuf, String> {
    let copias = pasta.join(COPIAS);
    fs::create_dir_all(&copias).map_err(erro)?;
    let destino = copias.join(format!("Antes de importar {}.zip", nome_do_dia(dia)));
    exportar(pasta, &destino, painel)?;
    let mut todas: Vec<_> = fs::read_dir(&copias)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|f| f.file_name().to_string_lossy().starts_with("Antes de importar "))
        .filter_map(|f| Some((f.metadata().ok()?.modified().ok()?, f.path())))
        .collect();
    todas.sort();
    let sobra = todas.len().saturating_sub(MAX_COPIAS);
    for (_, velha) in todas.into_iter().take(sobra) {
        let _ = fs::remove_file(velha);
    }
    Ok(destino)
}

pub fn nome_do_dia(dia: &str) -> String {
    let serve = |c: &char| c.is_ascii_alphanumeric() || " -".contains(*c);
    let limpo: String = dia.chars().filter(serve).take(20).collect();
    if limpo.trim().is_empty() {
        crate::nucleo::agora().to_string()
    } else {
        limpo.trim().to_owned()
    }
}

/// Ao abrir, antes de ler qualquer coisa: põe no lugar o que foi importado. Se
/// parar no meio, na próxima vez continua de onde estava.
pub fn aplicar(pasta: &Path) {
    let chegando = pasta.join(CHEGANDO);
    let Ok(dados) = fs::read(chegando.join(PRONTO)) else {
        let _ = fs::remove_dir_all(chegando);
        return;
    };
    let feito = por_no_lugar(pasta, &chegando, &dados);
    match feito {
        Ok(()) => drop(fs::remove_dir_all(chegando)),
        Err(e) => eprintln!("importar: {e}"),
    }
}

fn por_no_lugar(pasta: &Path, chegando: &Path, dados: &[u8]) -> Result<(), String> {
    let pronto: Pronto = serde_json::from_slice(dados).map_err(|e| e.to_string())?;
    let mover = |nome: PathBuf| match fs::rename(chegando.join(&nome), pasta.join(&nome)) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    };
    for tipo in MIDIAS {
        fs::create_dir_all(pasta.join(tipo)).map_err(|e| e.to_string())?;
        // Os que já estavam aqui e não vieram continuam.
        for nome in disco::arquivos(chegando, tipo) {
            mover(Path::new(tipo).join(nome))?;
        }
    }
    for nome in DADOS {
        if pronto.dados.iter().any(|d| d == nome) {
            mover(nome.into())?;
        } else {
            let _ = fs::remove_file(pasta.join(nome));
        }
    }
    let novidade = json!({"painel": pronto.painel, "copia": pronto.copia});
    fs::write(pasta.join("importado.json"), novidade.to_string()).map_err(|e| e.to_string())
}

/// Para o painel, uma vez só: os ajustes dele e onde ficou a cópia.
pub fn novidade(pasta: &Path) -> Value {
    let onde = pasta.join("importado.json");
    let Ok(dados) = fs::read(&onde) else { return Value::Null };
    let _ = fs::remove_file(onde);
    serde_json::from_slice(&dados).unwrap_or_default()
}

/// Onde salvar, ou qual abrir. `None`: a pessoa desistiu.
#[cfg(not(windows))]
pub fn perguntar(_: Option<&str>) -> Option<PathBuf> {
    std::env::var_os("OVERLAY_LIVE_BACKUP").map(PathBuf::from)
}

#[cfg(windows)]
pub fn perguntar(salvar_como: Option<&str>) -> Option<PathBuf> {
    use windows::Win32::UI::Controls::Dialogs::{
        GetOpenFileNameW, GetSaveFileNameW, OFN_FILEMUSTEXIST, OFN_HIDEREADONLY, OFN_NOCHANGEDIR,
        OFN_OVERWRITEPROMPT, OFN_PATHMUSTEXIST, OPENFILENAMEW,
    };
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    use windows::core::{PCWSTR, PWSTR, w};
    let mut nome: Vec<u16> = salvar_como.unwrap_or_default().encode_utf16().collect();
    nome.resize(4_096, 0);
    // SAFETY: todos os textos vivem até a janela fechar, e `nome` tem o tamanho dito.
    let escolheu = unsafe {
        let mut pedido = OPENFILENAMEW {
            lStructSize: size_of::<OPENFILENAMEW>() as u32,
            // A janela do painel: sem dona, esta abriria atrás dela.
            hwndOwner: GetForegroundWindow(),
            lpstrFilter: w!("Backup do Overlay Live (*.zip)\0*.zip\0"),
            lpstrFile: PWSTR(nome.as_mut_ptr()),
            nMaxFile: nome.len() as u32,
            lpstrDefExt: w!("zip"),
            lpstrTitle: if salvar_como.is_some() { w!("Salvar o backup") } else { w!("Abrir um backup") },
            lpstrInitialDir: PCWSTR::null(),
            Flags: OFN_HIDEREADONLY | OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST,
            ..Default::default()
        };
        if salvar_como.is_some() {
            pedido.Flags |= OFN_OVERWRITEPROMPT;
            GetSaveFileNameW(&mut pedido).as_bool()
        } else {
            pedido.Flags |= OFN_FILEMUSTEXIST;
            GetOpenFileNameW(&mut pedido).as_bool()
        }
    };
    let fim = nome.iter().position(|c| *c == 0)?;
    (escolheu && fim > 0).then(|| PathBuf::from(String::from_utf16_lossy(&nome[..fim])))
}

#[cfg(test)]
mod testes {
    use super::*;

    fn pasta(nome: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("overlay-live-bk-{nome}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        disco::Disco::novo(p.clone()).unwrap();
        p
    }

    #[test]
    fn vai_e_volta_sem_levar_nenhuma_senha() {
        let (daqui, de_la) = (pasta("a"), pasta("b"));
        let config = |segredo: &str| {
            json!({"usuario": "canal", "obs": {"senha": segredo}, "minecraft": {"senha": segredo},
                "contas": {"spotify": {"cliente": "c", "renova": segredo}, "youtube": {"chave": segredo}},
                "discord": {"endereco": segredo}, "integra": {"chave": segredo},
                "voicemod": {"chave": segredo}, "elevenlabs": {"chave": segredo}})
        };
        fs::write(daqui.join("config.json"), config("SEGREDO").to_string()).unwrap();
        fs::write(daqui.join("livepix.json"), "SEGREDO").unwrap();
        fs::write(daqui.join("sons/meu som.mp3"), b"som").unwrap();
        fs::write(daqui.join("lives.json"), "[]").unwrap();
        let arquivo = daqui.join("b.zip");
        exportar(&daqui, &arquivo, json!({"ajustes": {"cor": "rubi"}})).unwrap();
        let mut zip = ZipArchive::new(File::open(&arquivo).unwrap()).unwrap();
        for i in 0..zip.len() {
            let mut texto = Vec::new();
            zip.by_index(i).unwrap().read_to_end(&mut texto).unwrap();
            assert!(!String::from_utf8_lossy(&texto).contains("SEGREDO"));
        }
        assert_eq!(olhar(&arquivo).unwrap()["tem"]["sons"], 1);

        // No outro computador, as chaves de lá continuam, e o clube, que não veio, sai.
        fs::write(de_la.join("config.json"), config("DE LA").to_string()).unwrap();
        fs::write(de_la.join("clube.json"), "{}").unwrap();
        fs::write(de_la.join("sons/de la.mp3"), b"x").unwrap();
        preparar(&de_la, &arquivo, Value::Null, "2027-01-01 00h10").unwrap();
        assert!(de_la.join("clube.json").exists(), "nada muda antes de reabrir");
        aplicar(&de_la);
        let lida: Value = serde_json::from_slice(&fs::read(de_la.join("config.json")).unwrap()).unwrap();
        assert_eq!((&lida["usuario"], &lida["obs"]["senha"]), (&json!("canal"), &json!("DE LA")));
        assert_eq!(lida["contas"]["spotify"], json!({"cliente": "c", "renova": "DE LA"}));
        assert!(!de_la.join("clube.json").exists() && !de_la.join(CHEGANDO).exists());
        assert_eq!(disco::arquivos(&de_la, "sons"), ["de la.mp3", "meu som.mp3"]);
        let nova = novidade(&de_la);
        assert_eq!(nova["painel"]["ajustes"]["cor"], "rubi");
        assert_eq!(novidade(&de_la), Value::Null);
        // A cópia de antes também se importa.
        assert!(olhar(Path::new(nova["copia"].as_str().unwrap())).is_ok());
        fs::remove_dir_all(daqui).unwrap();
        fs::remove_dir_all(de_la).unwrap();
    }

    #[test]
    fn arquivo_estranho_nao_muda_nada() {
        let p = pasta("c");
        fs::write(p.join("config.json"), "{}").unwrap();
        let arquivo = p.join("x.zip");
        fs::write(&arquivo, b"nada").unwrap();
        assert!(preparar(&p, &arquivo, Value::Null, "").is_err());
        let fazer = |versao: &str, outros: &[(&str, &str)]| {
            let mut zip = ZipWriter::new(File::create(&arquivo).unwrap());
            let op = SimpleFileOptions::default();
            zip.start_file(FICHA, op).unwrap();
            write!(zip, r#"{{"app":"Overlay Live","formato":1,"versao":"{versao}"}}"#).unwrap();
            for (nome, dados) in outros {
                zip.start_file(*nome, op).unwrap();
                zip.write_all(dados.as_bytes()).unwrap();
            }
            zip.finish().unwrap();
        };
        fazer("999.0.0", &[("dados/config.json", "{}")]);
        assert!(olhar(&arquivo).unwrap_err().contains("mais nova"));
        fazer("4.70.0", &[("dados/config.json", "{\"overlays\": 3}")]);
        assert!(preparar(&p, &arquivo, Value::Null, "").is_err());
        assert!(!p.join(CHEGANDO).exists());
        // O que tenta sair da pasta, ou rodar, fica de fora.
        fazer("4.70.0", &[("dados/config.json", "{}"), ("sons/../../fora.mp3", "x"), ("sons/a.exe", "x"),
            ("sons/con.mp3", "x"), ("../fora.mp3", "x"), ("sons/bom.mp3", "x")]);
        preparar(&p, &arquivo, Value::Null, "../..").unwrap();
        aplicar(&p);
        assert_eq!(disco::arquivos(&p, "sons"), ["bom.mp3"]);
        assert!(!p.parent().unwrap().join("fora.mp3").exists());
        fs::remove_dir_all(p).unwrap();
    }
}
