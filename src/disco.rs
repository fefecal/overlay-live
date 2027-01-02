//! Arquivos do usuário: configuração, sessão, resumos e pontos.

use base64::Engine;
use base64::prelude::BASE64_URL_SAFE_NO_PAD;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use crate::config::{Assunto, Config, PresenteMeu};
use crate::evento::{Evento, Tipo};
use crate::motor::Motor;

/// Sem a mesma sala para comparar, a sessão antiga ainda vale por este tempo.
/// Curto: passado disso, abrir o app mostraria os números da live anterior.
const SESSAO_VALE_MS: u64 = 60 * 60 * 1_000;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Presente {
    pub id: i64,
    pub nome: String,
    pub moedas: u64,
    pub imagem: Option<String>,
}

/// Os presentes que as amostras pedem pelo nome em inglês. Uma live pode
/// trazer o nome traduzido, e o teste ainda tem de achar o mesmo presente.
const AMOSTRAS: [(&str, i64); 6] = [
    ("rose", 5655),
    ("finger heart", 5487),
    ("doughnut", 5879),
    ("confetti", 5585),
    ("galaxy", 11046),
    ("lion", 6369),
];

/// Cópias do que o Voicemod manda: fora do backup.
const ICONES: &str = "icones-voicemod";

pub struct Disco {
    pasta: PathBuf,
    /// Só os que já chegaram em uma live; o resto vem do catálogo.
    presentes: Vec<Presente>,
    presentes_novos: bool,
}

/// `[id, nome, moedas, imagem]`: nomes e preços públicos do TikTok. O que
/// chega em uma live vale mais e fica guardado.
const CATALOGO: &str = include_str!("presentes.json");
const IMAGENS: &str = "https://p16-webcast.tiktokcdn.com/img/";

/// Lido só quando alguém pede, para não morar na memória.
fn catalogo() -> impl Iterator<Item = Presente> {
    let lidos: Vec<(i64, String, u64, String)> =
        serde_json::from_str(CATALOGO).expect("catálogo de presentes");
    lidos
        .into_iter()
        .map(|(id, nome, moedas, imagem)| Presente {
            id,
            nome,
            moedas,
            imagem: Some(format!("{IMAGENS}{imagem}")),
        })
}

impl Disco {
    /// A pessoa pediu a lista de novo: as imagens também podem ter mudado.
    pub fn esquecer_icones(&self) {
        let _ = fs::remove_dir_all(self.pasta.join(ICONES));
    }

    pub fn pasta(&self) -> &Path {
        &self.pasta
    }

    pub fn novo(pasta: PathBuf) -> std::io::Result<Self> {
        for tipo in ["sons", "imagens", "videos"] {
            fs::create_dir_all(pasta.join(tipo))?;
        }
        let mut presentes: Vec<Presente> = ler(&pasta.join("presentes.json")).unwrap_or_default();
        // A versão 1.0 gravava também os que ainda não tinham chegado.
        presentes.retain(|p| p.imagem.is_some());
        Ok(Self {
            pasta,
            presentes,
            presentes_novos: false,
        })
    }

    pub fn abrir(&self) -> Motor {
        let mut motor = Motor::novo(self.config());
        motor.sessao = ler(&self.pasta.join("sessao.json")).unwrap_or_default();
        if crate::nucleo::agora() > motor.sessao.ultima_vez + SESSAO_VALE_MS {
            let mut antiga = std::mem::take(&mut motor.sessao);
            if !motor.config.batalha.zera {
                motor.sessao.tabela = std::mem::take(&mut antiga.tabela);
            }
            if !motor.config.local.zerar_a_cada_live {
                motor.sessao.antes = antiga.para_a_proxima();
                motor.sessao.alvo = antiga.alvo;
                motor.sessao.batida = antiga.batida;
            } else {
                let seguem = &motor.config.local.seguem;
                motor.sessao.antes = antiga.so_o_que_segue(seguem);
                if seguem.contains(&Assunto::Metas) {
                    motor.sessao.antes_da_meta = Some(antiga.das_metas());
                    motor.sessao.alvo = antiga.alvo;
                    motor.sessao.batida = antiga.batida;
                }
            }
        }
        motor.lembrar_guardados();
        motor.periodos = ler(&self.pasta.join("periodos.json")).unwrap_or_default();
        motor.conta = ler(&self.pasta.join("conta.json")).unwrap_or_default();
        motor.clube = ler(&self.pasta.join("clube.json")).unwrap_or_default();
        motor.lives = ler(&self.pasta.join("lives.json")).unwrap_or_default();
        motor.espectadores = ler(&self.pasta.join("pontos.json")).unwrap_or_default();
        for p in motor.espectadores.values_mut() {
            // Até a 2.6 só havia o saldo.
            p.ganhos = p.ganhos.max(p.pontos);
            if p.visto == 0 {
                p.visto = crate::nucleo::agora();
            }
        }
        motor
    }

    pub fn config(&self) -> Config {
        let config: Config = ler(&self.pasta.join("config.json")).unwrap_or_default();
        config.atualizar()
    }

    /// Uma linha por hora. Sem ela só se perde a pista, por isso erro não importa.
    pub fn anotar_memoria(&self, linha: &str) {
        use std::io::Write;
        let onde = self.pasta.join("motor-memoria.txt");
        let cheio = std::fs::metadata(&onde).is_ok_and(|m| m.len() > 32 * 1024);
        let arquivo = std::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(!cheio)
            .truncate(cheio)
            .open(onde);
        if let Ok(mut arquivo) = arquivo {
            let _ = writeln!(arquivo, "{linha}");
        }
    }

    pub fn conta_da_amazon(&self) -> Option<crate::livepix::Conta> {
        crate::amazon::ler(&self.pasta)
    }

    pub fn guardar_conta_da_amazon(&self, conta: &crate::livepix::Conta) -> Result<(), String> {
        conta.guardar_em(&self.pasta, crate::amazon::ARQUIVO)
    }

    pub fn esquecer_conta_da_amazon(&self) {
        let _ = std::fs::remove_file(self.pasta.join(crate::amazon::ARQUIVO));
    }

    pub fn conta_do_livepix(&self) -> Option<crate::livepix::Conta> {
        crate::livepix::Conta::ler(&self.pasta)
    }

    pub fn guardar_conta_do_livepix(&self, conta: &crate::livepix::Conta) -> Result<(), String> {
        conta.guardar(&self.pasta)
    }

    pub fn esquecer_conta_do_livepix(&self) {
        crate::livepix::Conta::apagar(&self.pasta);
    }

    pub fn salvar_config(&self, config: &Config) -> Result<(), String> {
        gravar(&self.pasta.join("config.json"), config)
            .map_err(|e| format!("não consegui salvar: {e}"))
    }

    pub fn pendente(motor: &Motor) -> bool {
        motor.salvar_sessao
            || motor.salvar_espectadores
            || motor.salvar_lives
            || motor.salvar_periodos
            || motor.salvar_clube
            || motor.salvar_conta
    }

    pub fn salvar(&mut self, motor: &mut Motor) {
        let guardar = |sujo: &mut bool, resultado: std::io::Result<()>, nome: &str| match resultado
        {
            Ok(()) => *sujo = false,
            Err(erro) => eprintln!("não consegui salvar {nome}: {erro}"),
        };
        if motor.salvar_sessao {
            let feito = gravar(&self.pasta.join("sessao.json"), &motor.sessao);
            guardar(&mut motor.salvar_sessao, feito, "a sessão");
        }
        if motor.salvar_lives {
            let feito = gravar(&self.pasta.join("lives.json"), &motor.lives);
            guardar(&mut motor.salvar_lives, feito, "as lives");
        }
        if motor.salvar_periodos {
            let feito = gravar(&self.pasta.join("periodos.json"), &motor.periodos);
            guardar(&mut motor.salvar_periodos, feito, "o dia, a semana e o mês");
        }
        if motor.salvar_clube {
            let feito = gravar(&self.pasta.join("clube.json"), &motor.clube);
            guardar(&mut motor.salvar_clube, feito, "o clube");
        }
        if motor.salvar_conta {
            let feito = gravar(&self.pasta.join("conta.json"), &motor.conta);
            guardar(&mut motor.salvar_conta, feito, "o total da conta");
        }
        if motor.salvar_espectadores {
            let feito = gravar(&self.pasta.join("pontos.json"), &motor.espectadores);
            guardar(&mut motor.salvar_espectadores, feito, "os pontos");
        }
        if self.presentes_novos {
            let feito = gravar(&self.pasta.join("presentes.json"), &self.presentes);
            guardar(&mut self.presentes_novos, feito, "os presentes");
        }
    }

    /// O catálogo com o que as lives já corrigiram, do mais barato ao mais caro.
    pub fn presentes(&self) -> Vec<Presente> {
        let visto = |p: &Presente| self.presentes.iter().any(|v| v.id == p.id);
        let mut todos: Vec<_> = catalogo().filter(|p| !visto(p)).collect();
        todos.extend(self.presentes.iter().cloned());
        todos.sort_by_key(|p| p.moedas);
        todos
    }

    /// O catálogo com os que a pessoa cadastrou. De um que a lista já tem, só
    /// entra o que faltava nele.
    pub fn presentes_com(&self, meus: &[PresenteMeu]) -> Vec<Presente> {
        let mut todos = self.presentes();
        for (i, meu) in meus.iter().enumerate() {
            let imagem = Some(&meu.imagem).filter(|i| !i.is_empty()).cloned();
            let nome = meu.nome.to_lowercase();
            if let Some(p) = todos.iter_mut().find(|p| p.nome.to_lowercase() == nome) {
                p.imagem = p.imagem.take().or(imagem);
                if p.moedas == 0 {
                    p.moedas = meu.moedas;
                }
                continue;
            }
            todos.push(Presente {
                // O TikTok não usa número negativo.
                id: -1 - i as i64,
                nome: meu.nome.clone(),
                moedas: meu.moedas,
                imagem,
            });
        }
        todos.sort_by_key(|p| p.moedas);
        todos
    }

    /// O presente novo que veio da live sem imagem usa a que a pessoa escolheu.
    pub fn completar_imagem(&self, e: &mut Evento, meus: &[PresenteMeu]) {
        if e.tipo == Tipo::Presente && e.imagem.is_none() && !meus.is_empty() {
            let nome = e.presente.to_lowercase();
            let meu = meus.iter().find(|p| p.nome.to_lowercase() == nome && !p.imagem.is_empty());
            e.imagem = meu.map(|p| p.imagem.clone());
        }
    }

    /// Um teste diz só o nome do presente; o preço e a imagem saem daqui.
    pub fn completar_teste(&self, e: &mut Evento, meus: &[PresenteMeu]) {
        if e.tipo != Tipo::Presente || (e.imagem.is_some() && e.moedas > 0) {
            return;
        }
        let pedido = e.presente.to_lowercase();
        let presentes = self.presentes_com(meus);
        let mesmo = |p: &&Presente| p.nome.to_lowercase() == pedido || p.id.to_string() == pedido;
        let amostra = AMOSTRAS.iter().find(|(nome, _)| *nome == pedido);
        let achado = presentes
            .iter()
            .find(mesmo)
            .or_else(|| amostra.and_then(|(_, id)| presentes.iter().find(|p| p.id == *id)));
        if let Some(p) = achado {
            e.presente.clone_from(&p.nome);
            e.origem.presente_id = p.id;
            e.imagem = e.imagem.take().or_else(|| p.imagem.clone());
            if e.moedas == 0 {
                e.moedas = p.moedas * u64::from(e.quantidade.max(1));
            }
        }
    }

    pub fn aprender_presente(&mut self, e: &Evento) {
        if e.tipo != Tipo::Presente || e.presente.is_empty() || e.teste {
            return;
        }
        let id = e.origem.presente_id;
        let mut visto = Presente {
            id,
            nome: e.presente.clone(),
            moedas: e.moedas / u64::from(e.quantidade.max(1)),
            imagem: e.imagem.clone(),
        };
        // Um evento sem imagem não apaga a que já se conhece.
        if visto.imagem.is_none() {
            let antes = self.presentes().into_iter().find(|p| p.id == id);
            visto.imagem = antes.and_then(|p| p.imagem);
        }
        let conhecido = |p: &&mut Presente| p.id == id;
        match self.presentes.iter_mut().find(conhecido) {
            // O endereço da imagem muda sozinho; não vale regravar por isso.
            Some(p) if p.nome == visto.nome && p.moedas == visto.moedas && p.imagem.is_some() => {
                return;
            }
            Some(p) => *p = visto,
            None => self.presentes.push(visto),
        }
        self.presentes_novos = true;
    }
}

fn ler<T: DeserializeOwned>(arquivo: &Path) -> Option<T> {
    let dados = fs::read(arquivo).ok()?;
    match serde_json::from_slice(&dados) {
        Ok(valor) => Some(valor),
        Err(erro) => {
            // Guarda o arquivo estragado em vez de escrever por cima.
            eprintln!("{}: {erro}", arquivo.display());
            let _ = fs::rename(arquivo, arquivo.with_extension("estragado.json"));
            None
        }
    }
}

/// Escreve ao lado e troca: uma queda de luz não deixa meio arquivo.
fn gravar<T: Serialize>(arquivo: &Path, valor: &T) -> std::io::Result<()> {
    let novo = arquivo.with_extension("novo");
    fs::write(&novo, serde_json::to_vec(valor)?)?;
    fs::rename(novo, arquivo)
}

pub fn pasta_padrao() -> PathBuf {
    let base = std::env::var_os("OVERLAY_LIVE_PASTA").map(PathBuf::from);
    base.unwrap_or_else(|| {
        let casa = if cfg!(windows) { "APPDATA" } else { "HOME" };
        PathBuf::from(std::env::var_os(casa).unwrap_or_default()).join("Overlay Live Teste")
    })
}

pub fn pasta_de_imagens() -> PathBuf {
    let casa = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"));
    PathBuf::from(casa.unwrap_or_default())
        .join("Pictures")
        .join("Overlay Live Teste")
}

/// Onde fica a imagem de uma voz ou de um som do Voicemod, para aparecer
/// também com ele fechado. O `id` vem de fora, e por isso não vira nome de arquivo.
pub fn icone_do_voicemod(pasta: &Path, de: &crate::voicemod::Icone) -> PathBuf {
    let id = BASE64_URL_SAFE_NO_PAD.encode(Sha256::digest(&de.id));
    let tipo = if de.voz { "voz" } else { "som" };
    pasta.join(ICONES).join(format!("{tipo}-{}", &id[..24]))
}

/// Nomes dos sons, imagens ou vídeos que a pessoa colocou na pasta.
pub fn arquivos(pasta: &Path, tipo: &str) -> Vec<String> {
    if !matches!(tipo, "sons" | "imagens" | "videos") {
        return Vec::new();
    }
    let mut nomes: Vec<String> = fs::read_dir(pasta.join(tipo))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|f| f.file_name().into_string().ok())
        .filter(|n| formato(tipo, n).is_some())
        .collect();
    nomes.sort();
    nomes
}

pub fn formato(tipo: &str, nome: &str) -> Option<&'static str> {
    let fim = nome.rsplit_once('.')?.1.to_ascii_lowercase();
    match (tipo, fim.as_str()) {
        ("sons", "mp3") => Some("audio/mpeg"),
        ("sons", "wav") => Some("audio/wav"),
        ("sons", "ogg") => Some("audio/ogg"),
        ("sons", "m4a") => Some("audio/mp4"),
        ("imagens", "png") => Some("image/png"),
        ("imagens", "jpg" | "jpeg") => Some("image/jpeg"),
        ("imagens", "gif") => Some("image/gif"),
        ("imagens", "webp") => Some("image/webp"),
        ("videos", "mp4") => Some("video/mp4"),
        ("videos", "webm") => Some("video/webm"),
        _ => None,
    }
}

/// Guarda um arquivo enviado pelo painel sem apagar outro com o mesmo nome.
pub fn receber(pasta: &Path, tipo: &str, nome: &str, dados: &[u8]) -> Result<String, String> {
    let nome = nome_livre(pasta, tipo, nome)?;
    if dados.is_empty() {
        return Err("o arquivo está vazio".into());
    }
    fs::write(pasta.join(tipo).join(&nome), dados).map_err(|e| e.to_string())?;
    Ok(nome)
}

/// Como o arquivo vai se chamar na pasta, sem apagar outro.
pub fn nome_livre(pasta: &Path, tipo: &str, nome: &str) -> Result<String, String> {
    if formato(tipo, nome).is_none() {
        return Err(match tipo {
            "videos" => "use mp4 ou webm para vídeo",
            _ => "use mp3, wav, ogg ou m4a para som, e png, jpg, gif ou webp para imagem",
        }
        .into());
    }
    let (inicio, fim) = nome.rsplit_once('.').unwrap_or_default();
    // O Windows não aceita alguns símbolos em nomes, nem nomes como `con`.
    let limpo = inicio.replace(|c: char| !(c.is_alphanumeric() || " -_()".contains(c)), " ");
    let curto: String = limpo.trim().chars().take(60).collect();
    let reservado = {
        let nome = curto.to_ascii_lowercase();
        let porta = |p: &str| {
            nome.strip_prefix(p)
                .is_some_and(|n| n.len() == 1 && n != "0")
        };
        matches!(nome.as_str(), "con" | "prn" | "aux" | "nul") || porta("com") || porta("lpt")
    };
    let base = match curto.trim_end() {
        "" => "arquivo".to_owned(),
        curto if reservado => format!("{tipo} {curto}"),
        curto => curto.to_owned(),
    };
    let existentes = arquivos(pasta, tipo);
    let livre = |n: &String| {
        !existentes
            .iter()
            .any(|e| e.to_lowercase() == n.to_lowercase())
    };
    let nome = std::iter::once(format!("{base}.{fim}"))
        .chain((2..).map(|i| format!("{base} {i}.{fim}")))
        .find(livre)
        .unwrap_or_default();
    Ok(nome)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn arquivo_enviado_ganha_nome_seguro_e_nao_apaga_outro() {
        let pasta = std::env::temp_dir().join(format!("overlay-live-arq-{}", std::process::id()));
        let disco = Disco::novo(pasta.clone()).unwrap();
        let enviar = |nome: &str| receber(&disco.pasta, "sons", nome, b"x");
        assert_eq!(enviar("../..\\Risada: boa.mp3").unwrap(), "Risada  boa.mp3");
        assert_eq!(enviar("risada  boa.mp3").unwrap(), "risada  boa 2.mp3");
        assert_eq!(enviar("con.wav").unwrap(), "sons con.wav");
        assert_eq!(enviar("faah.mp3").unwrap(), "faah.mp3");
        assert!(enviar("virus.exe").is_err());
        assert!(receber(&pasta, "..", "a.mp3", b"x").is_err());
        assert_eq!(arquivos(&pasta, "sons").len(), 4);
        fs::remove_dir_all(pasta).unwrap();
    }

    #[test]
    fn catalogo_completa_o_teste_e_aprende_com_a_live() {
        let pasta = std::env::temp_dir().join(format!("overlay-live-pre-{}", std::process::id()));
        let mut disco = Disco::novo(pasta.clone()).unwrap();
        let antes = disco.presentes().len();
        let mut e = Evento {
            presente: "lion".into(),
            quantidade: 2,
            teste: true,
            ..Default::default()
        };
        disco.completar_teste(&mut e, &[]);
        assert_eq!((e.presente.as_str(), e.moedas), ("Lion", 59_998));
        assert!(e.imagem.as_ref().unwrap().starts_with(IMAGENS));
        // O preço mudou no TikTok: vale o da live, sem repetir o presente.
        (e.teste, e.moedas) = (false, 60_000);
        disco.aprender_presente(&e);
        let todos = disco.presentes();
        let leao = todos.iter().find(|p| p.nome == "Lion").unwrap();
        assert_eq!((todos.len(), leao.moedas), (antes, 30_000));
        // Evento sem imagem não apaga a conhecida.
        (e.imagem, e.presente) = (None, "Leão".into());
        disco.aprender_presente(&e);
        assert!(disco.presentes().iter().any(|p| p.nome == "Leão" && p.imagem.is_some()));
        // O teste pede "Lion" e acha o mesmo presente, já traduzido.
        let mut outro = Evento {
            tipo: Tipo::Presente,
            presente: "Lion".into(),
            quantidade: 1,
            teste: true,
            ..Default::default()
        };
        disco.completar_teste(&mut outro, &[]);
        assert_eq!((outro.presente.as_str(), outro.origem.presente_id), ("Leão", 6369));
        assert!(outro.imagem.is_some());
        fs::remove_dir_all(pasta).unwrap();
    }

    #[test]
    fn config_estragada_e_guardada_e_o_app_abre() {
        let pasta = std::env::temp_dir().join(format!("overlay-live-{}", std::process::id()));
        let disco = Disco::novo(pasta.clone()).unwrap();
        fs::write(pasta.join("config.json"), "{ruim").unwrap();
        assert!(!disco.config().regras.is_empty());
        assert!(pasta.join("config.estragado.json").exists());
        fs::write(pasta.join("config.json"), r#"{"usuario":"ana"}"#).unwrap();
        let config = disco.config();
        assert_eq!((config.usuario.as_str(), config.meta.alvo), ("ana", 1_000));
        disco.salvar_config(&config).unwrap();
        assert_eq!(disco.config().regras.len(), config.regras.len());
        fs::remove_dir_all(pasta).unwrap();
    }

    #[test]
    fn presente_cadastrado_na_mao_so_completa_o_que_falta() {
        let pasta = std::env::temp_dir().join(format!("overlay-live-meu-{}", std::process::id()));
        let _ = fs::remove_dir_all(&pasta);
        let disco = Disco::novo(pasta.clone()).unwrap();
        let meu = |nome: &str, moedas| PresenteMeu {
            nome: nome.into(),
            moedas,
            imagem: "/imagens/meu.png".into(),
        };
        let meus = [meu("Presente Novinho", 77), meu("ROSE", 9)];
        let todos = disco.presentes_com(&meus);
        assert_eq!(todos.len(), disco.presentes().len() + 1, "a Rosa já estava na lista");
        let novo = todos.iter().find(|p| p.nome == "Presente Novinho").unwrap();
        assert!(novo.id < 0 && novo.moedas == 77);
        let rosa = todos.iter().find(|p| p.nome == "Rose").unwrap();
        assert!(rosa.moedas == 1 && rosa.imagem.as_deref() != Some("/imagens/meu.png"));
        let mut e = Evento { presente: "presente novinho".into(), quantidade: 2, ..Default::default() };
        disco.completar_imagem(&mut e, &meus);
        assert_eq!(e.imagem.as_deref(), Some("/imagens/meu.png"));
        e.imagem = None;
        disco.completar_teste(&mut e, &meus);
        assert_eq!((e.moedas, e.presente.as_str()), (154, "Presente Novinho"));
        let _ = fs::remove_dir_all(&pasta);
    }
}
