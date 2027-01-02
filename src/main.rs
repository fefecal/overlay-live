#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod acervo;
mod alertas;
mod amazon;
mod backup;
mod config;
mod correio;
mod disco;
mod eleven;
mod livepix;
mod evento;
mod falas;
mod fonemas;
mod jeitos;
// Fora do Windows, a janela antiga só é desenhada nos testes.
#[cfg_attr(not(windows), allow(dead_code))]
mod leve;
mod minecraft;
mod mods;
mod motor;
mod musica;
mod nucleo;
mod obs;
mod periodos;
mod ponte;
mod proibidas;
mod risada;
mod servidor;
mod sessao;
mod teclado;
mod conexao;
mod tiktok;
mod uso;
mod vizinho;
mod vmsom;
mod voicemod;
mod teste;
mod voz;
mod vozia;
mod vozmotor;

#[cfg(windows)]
mod janela;
#[cfg(windows)]
mod webview2;

use std::net::TcpListener;
use std::sync::Arc;
use std::sync::atomic::AtomicU64;

use tokio::sync::mpsc;

use crate::disco::Disco;
use crate::nucleo::Comando;

fn main() {
    if std::env::args().any(|a| a == vozmotor::SO_AS_VOZES) {
        vozmotor::atender();
        return;
    }
    #[cfg(windows)]
    if std::env::args().any(|a| a == "--painel") {
        janela::painel();
        return;
    }
    #[cfg(windows)]
    if std::env::args().any(|a| a == janela::SO_O_MODO_LEVE) {
        ::leve::abrir();
        return;
    }
    let ouvinte = match ocupar_a_porta() {
        Ok(ouvinte) => ouvinte,
        Err(erro) => {
            // Outra cópia já está aberta: mostra o painel dela.
            #[cfg(windows)]
            janela::ja_aberto(&erro);
            eprintln!("porta {} ocupada: {erro}", servidor::PORTA);
            return;
        }
    };
    let (comandos, chegando) = mpsc::channel(512);
    let motor = {
        let comandos = comandos.clone();
        std::thread::Builder::new()
            .name("motor".into())
            .spawn(move || rodar(ouvinte, comandos, chegando))
            .expect("thread do motor")
    };
    #[cfg(windows)]
    janela::bandeja(comandos, motor);
    #[cfg(not(windows))]
    {
        // Para testar a janela do modo leve sem Windows: o programa dela.
        let janela = std::env::var_os("OVERLAY_LIVE_JANELA_LEVE").map(|programa| {
            let programa = std::process::Command::new(programa);
            let avisar = |aviso| eprintln!("janela leve: {aviso:?}");
            ponte::Ponte::abrir(programa, comandos.clone(), avisar).expect("janela leve")
        });
        drop(comandos);
        let _ = motor.join();
        drop(janela);
        abrir_outra_vez();
    }
}

/// Depois de importar, o app abre outra vez, e o de antes ainda pode estar saindo.
const DE_NOVO: &str = "--de-novo";
/// Quando o motor terminar, o app abre outra vez.
static REABRIR: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn ocupar_a_porta() -> std::io::Result<TcpListener> {
    let voltando = std::env::args().any(|a| a == DE_NOVO);
    let ate = std::time::Instant::now() + std::time::Duration::from_secs(if voltando { 15 } else { 0 });
    loop {
        match TcpListener::bind(("127.0.0.1", servidor::PORTA)) {
            Err(_) if std::time::Instant::now() < ate => {
                std::thread::sleep(std::time::Duration::from_millis(150));
            }
            pronto => return pronto,
        }
    }
}

/// Só depois de o motor salvar tudo e terminar.
fn abrir_outra_vez() {
    if REABRIR.load(std::sync::atomic::Ordering::Relaxed) {
        let novo = std::env::current_exe().and_then(|exe| std::process::Command::new(exe).arg(DE_NOVO).spawn());
        if let Err(erro) = novo {
            eprintln!("não consegui abrir de novo: {erro}");
        }
    }
}

fn rodar(ouvinte: TcpListener, comandos: mpsc::Sender<Comando>, chegando: mpsc::Receiver<Comando>) {
    let resultado = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .and_then(|runtime| runtime.block_on(ligar(ouvinte, comandos, chegando)));
    if let Err(erro) = resultado {
        eprintln!("motor: {erro}");
        #[cfg(windows)]
        janela::aviso(&format!("O Overlay Live Teste não conseguiu abrir: {erro}"));
        std::process::exit(1);
    }
}

async fn ligar(
    ouvinte: TcpListener,
    comandos: mpsc::Sender<Comando>,
    chegando: mpsc::Receiver<Comando>,
) -> std::io::Result<()> {
    let pasta = disco::pasta_padrao();
    teste::preparar(&pasta).map_err(std::io::Error::other)?;
    backup::aplicar(&pasta);
    let disco = Disco::novo(pasta.clone())?;
    let usuario = disco.config().usuario;
    let voz = voz::Voz::nova(
        comandos.clone(),
        voz::DeFora {
            ia: vozia::Ia::nova(pasta.join("vozes-ia")),
            eleven: eleven::Eleven::nova(),
            amazon: amazon::Amazon::nova(),
        },
    )?;
    ouvinte.set_nonblocking(true)?;
    let ouvinte = tokio::net::TcpListener::from_std(ouvinte)?;
    let contexto = servidor::Contexto {
        comandos: comandos.clone(),
        voz: voz.clone(),
        pasta,
        proxima: Arc::new(AtomicU64::new(1)),
    };
    tokio::spawn(servidor::servir(ouvinte, contexto));
    if !usuario.is_empty() && std::env::var_os("OVERLAY_LIVE_SEM_TIKTOK").is_none() {
        tokio::spawn(nucleo::religar(comandos.clone(), usuario));
    }
    nucleo::rodar(disco, voz, comandos, chegando).await;
    Ok(())
}
