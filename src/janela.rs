//! Parte do Windows: ícone na bandeja, atalhos globais e o painel, que roda em
//! outro processo para devolver toda a memória do navegador ao fechar.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread::JoinHandle;
use std::time::Duration;

use global_hotkey::hotkey::{HotKey, Modifiers};
use global_hotkey::{GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState};
use serde_json::Value;
use tao::dpi::LogicalSize;
use tao::event::{Event, StartCause, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::platform::windows::WindowBuilderExtWindows;
use tao::window::{Icon as IconeDaJanela, ResizeDirection, Window, WindowBuilder};
use tokio::sync::mpsc::Sender;
use tray_icon::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tray_icon::{Icon, MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowW, IsIconic, MB_ICONERROR, MB_OK, MessageBoxW, SW_RESTORE, SetForegroundWindow,
    ShowWindow,
};
use windows::core::{HSTRING, PCWSTR, w};
use wry::{
    MemoryUsageLevel, WebContext, WebViewBuilder, WebViewBuilderExtWindows, WebViewExtWindows,
};

use crate::nucleo::{Atalho, Comando};
use crate::servidor::PORTA;

const TITULO: PCWSTR = w!("Overlay Live");
/// Ações da bandeja, que mostram ao lado a tecla escolhida.
const DA_BANDEJA: [(&str, &str); 3] = [
    ("pausar", "Pausar ou soltar alertas"),
    ("calar", "Calar ou soltar voz"),
    ("limpar", "Limpar ou mostrar tela"),
];
const ICONE: &[u8] = include_bytes!("../windows/icone.rgba");
const LADO_DO_ICONE: u32 = 64;

pub fn pasta_local() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Overlay Live")
}

/// Liga ou desliga a abertura junto com o Windows, direto na bandeja.
pub fn iniciar_com_windows(ligar: bool) -> Result<(), String> {
    use windows::Win32::System::Registry::{
        HKEY_CURRENT_USER, REG_SZ, RegDeleteKeyValueW, RegSetKeyValueW,
    };
    let chave = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let comando = HSTRING::from(format!("\"{}\" --bandeja", exe.display()));
    let bytes = (comando.len() as u32 + 1) * 2;
    // SAFETY: `comando` termina em zero, que está contado em `bytes`.
    let feito = unsafe {
        if !ligar {
            // Já não existir também serve.
            let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, chave, w!("Overlay Live"));
            return Ok(());
        }
        let dados = Some(comando.as_ptr().cast());
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            chave,
            w!("Overlay Live"),
            REG_SZ.0,
            dados,
            bytes,
        )
    };
    feito
        .ok()
        .map_err(|e| format!("não consegui ligar com o Windows: {e}"))
}

pub fn aviso(texto: &str) {
    // SAFETY: os textos vivem até a caixa fechar.
    unsafe {
        MessageBoxW(None, &HSTRING::from(texto), TITULO, MB_OK | MB_ICONERROR);
    }
}

/// A porta está ocupada: se for por outra cópia nossa, pede o painel a ela.
pub fn ja_aberto(erro: &std::io::Error) {
    let pedir = || -> std::io::Result<bool> {
        let mut conexao = TcpStream::connect(("127.0.0.1", PORTA))?;
        conexao.set_read_timeout(Some(Duration::from_secs(3)))?;
        write!(
            conexao,
            "POST /api/painel HTTP/1.1\r\nHost: 127.0.0.1:{PORTA}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
        )?;
        let mut resposta = String::new();
        conexao.read_to_string(&mut resposta)?;
        Ok(resposta.contains("overlay-live"))
    };
    if !pedir().unwrap_or(false) {
        aviso(&format!(
            "Outro programa está usando a porta {PORTA}, que é a do link do OBS.\n\n\
             Feche o Hype ou o Overlay Live antigo, se algum estiver aberto, e tente de novo.\n\n({erro})"
        ));
    }
}

pub enum Aviso {
    AbrirPainel,
    /// Todas as teclas de atalho, no lugar das de antes.
    Atalhos(Vec<Atalho>),
    Menu(MenuEvent),
}

static AVISOS: std::sync::OnceLock<EventLoopProxy<Aviso>> = std::sync::OnceLock::new();

/// Quem está fora da thread principal fala com ela por aqui. O motor liga
/// antes da janela, então espera por ela em vez de perder o aviso.
pub fn avisar(aviso: Aviso) {
    let _ = AVISOS.wait().send_event(aviso);
}

pub fn bandeja(comandos: Sender<Comando>, motor: JoinHandle<()>) {
    let laco = EventLoopBuilder::<Aviso>::with_user_event().build();
    let abrir: EventLoopProxy<Aviso> = laco.create_proxy();
    let _ = AVISOS.set(abrir.clone());
    TrayIconEvent::set_event_handler(Some({
        let abrir = abrir.clone();
        move |evento| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = evento
            {
                let _ = abrir.send_event(Aviso::AbrirPainel);
            }
        }
    }));
    MenuEvent::set_event_handler(Some(Arc::new(move |evento| {
        let _ = abrir.send_event(Aviso::Menu(evento));
    })));

    let teclas = GlobalHotKeyManager::new().ok();
    let atalhos = Arc::new(Mutex::new(Vec::<(HotKey, Atalho)>::new()));
    if teclas.is_some() {
        let comandos = comandos.clone();
        let atalhos = atalhos.clone();
        GlobalHotKeyEvent::set_event_handler(Some(move |evento: GlobalHotKeyEvent| {
            if evento.state != HotKeyState::Pressed {
                return;
            }
            let atalhos = atalhos.lock().unwrap_or_else(PoisonError::into_inner);
            if let Some((_, a)) = atalhos.iter().find(|(h, _)| h.id() == evento.id) {
                let acao = Comando::Acao(a.acao.to_owned(), a.dados.clone());
                let _ = comandos.try_send(acao);
            }
        }));
    }

    let mut painel: Option<Child> = None;
    let mut motor = Some(motor);
    let mut icone = None;
    let itens = DA_BANDEJA.map(|(acao, texto)| MenuItem::with_id(acao, texto, true, None));
    laco.run(move |evento, _, controle| {
        *controle = ControlFlow::Wait;
        match evento {
            Event::NewEvents(StartCause::Init) => {
                icone = montar_icone(&itens);
                if !std::env::args().any(|a| a == "--bandeja") {
                    abrir_painel(&mut painel);
                }
            }
            Event::UserEvent(Aviso::AbrirPainel) => abrir_painel(&mut painel),
            Event::UserEvent(Aviso::Atalhos(novos)) => {
                for (item, (acao, texto)) in itens.iter().zip(DA_BANDEJA) {
                    let tecla = novos.iter().find(|a| a.acao == acao);
                    let tecla = tecla.map(|a| format!("\t{}", a.tecla.to_uppercase()));
                    item.set_text(texto.to_owned() + &tecla.unwrap_or_default());
                }
                let recusadas = match &teclas {
                    Some(teclas) => {
                        let mut atalhos = atalhos.lock().unwrap_or_else(PoisonError::into_inner);
                        trocar_atalhos(teclas, &mut atalhos, novos)
                    }
                    None => novos.into_iter().map(|a| a.tecla).collect(),
                };
                let _ = comandos.try_send(Comando::TeclasRecusadas(recusadas));
            }
            Event::UserEvent(Aviso::Menu(evento)) => match evento.id.as_ref() {
                "abrir" => abrir_painel(&mut painel),
                "sair" => {
                    icone = None;
                    if let Some(mut painel) = painel.take() {
                        let _ = painel.kill();
                    }
                    // Espera o motor salvar a sessão antes de terminar.
                    let _ = comandos.blocking_send(Comando::Encerrar);
                    if let Some(motor) = motor.take() {
                        let _ = motor.join();
                    }
                    *controle = ControlFlow::Exit;
                }
                acao => {
                    let acao = Comando::Acao(acao.to_owned(), Value::Null);
                    let _ = comandos.blocking_send(acao);
                }
            },
            _ => {}
        }
        let _ = &icone;
    });
}

/// Registra as teclas novas no lugar das antigas e devolve as que não deram:
/// outro programa já usa, repete outra daqui ou pararia de escrever.
fn trocar_atalhos(
    teclas: &GlobalHotKeyManager,
    atuais: &mut Vec<(HotKey, Atalho)>,
    novos: Vec<Atalho>,
) -> Vec<String> {
    for (antiga, _) in atuais.drain(..) {
        let _ = teclas.unregister(antiga);
    }
    let mut recusadas = Vec::new();
    for novo in novos {
        let livre = |a: &HotKey| atuais.iter().all(|(h, _)| h.id() != a.id());
        let atalho = atalho_de(&novo.tecla).filter(livre);
        match atalho.filter(|a| teclas.register(*a).is_ok()) {
            Some(atalho) => atuais.push((atalho, novo)),
            None => recusadas.push(novo.tecla),
        }
    }
    recusadas
}

/// Lê `ctrl+1`. Letra, número ou espaço sozinhos não valem: a tecla pararia de
/// escrever em todos os programas.
fn atalho_de(texto: &str) -> Option<HotKey> {
    let partes = texto
        .split('+')
        .map(|p| match p.trim().to_lowercase().as_str() {
            "espaço" | "espaco" => "space".to_owned(),
            "cima" => "up".to_owned(),
            "baixo" => "down".to_owned(),
            "esquerda" => "left".to_owned(),
            "direita" => "right".to_owned(),
            outra => outra.to_owned(),
        });
    let atalho: HotKey = partes.collect::<Vec<_>>().join("+").parse().ok()?;
    let nome = atalho.key.to_string();
    let livre = nome.starts_with("Numpad")
        || nome
            .strip_prefix('F')
            .is_some_and(|n| n.parse::<u8>().is_ok());
    let segura = Modifiers::CONTROL | Modifiers::ALT | Modifiers::SUPER;
    (livre || atalho.mods.intersects(segura)).then_some(atalho)
}

fn montar_icone(itens: &[MenuItem; 3]) -> Option<tray_icon::TrayIcon> {
    let item = |id: &str, texto: &str| MenuItem::with_id(id, texto, true, None);
    let menu = Menu::with_items(&[
        &item("abrir", "Abrir painel"),
        &PredefinedMenuItem::separator(),
        &itens[0],
        &itens[1],
        &itens[2],
        &PredefinedMenuItem::separator(),
        &item("sair", "Sair"),
    ]);
    let icone = Icon::from_rgba(ICONE.to_vec(), LADO_DO_ICONE, LADO_DO_ICONE).ok()?;
    TrayIconBuilder::new()
        .with_tooltip("Overlay Live")
        .with_icon(icone)
        .with_menu(Box::new(menu.ok()?))
        .with_menu_on_left_click(false)
        .build()
        .map_err(|erro| eprintln!("bandeja: {erro}"))
        .ok()
}

fn abrir_painel(painel: &mut Option<Child>) {
    if let Some(aberto) = painel
        && matches!(aberto.try_wait(), Ok(None))
    {
        // SAFETY: a janela pode ter fechado; nesse caso as chamadas só falham.
        unsafe {
            if let Ok(janela) = FindWindowW(PCWSTR::null(), TITULO) {
                // Restaurar uma janela maximizada tiraria ela do tamanho.
                if IsIconic(janela).as_bool() {
                    let _ = ShowWindow(janela, SW_RESTORE);
                }
                let _ = SetForegroundWindow(janela);
            }
        }
        return;
    }
    let novo = std::env::current_exe().and_then(|exe| Command::new(exe).arg("--painel").spawn());
    match novo {
        Ok(processo) => *painel = Some(processo),
        Err(erro) => aviso(&format!("Não consegui abrir o painel: {erro}")),
    }
}

/// Botões da janela, arrasto e bordas, desenhados pela página.
const BARRA: &str = include_str!("../windows/janela.js");

/// A página troca o desenho do botão e solta as bordas quando maximizada.
fn mostrar_estado(pagina: &wry::WebView, janela: &Window) {
    let cheia = janela.is_maximized();
    let _ = pagina.evaluate_script(&format!("window.janelaCheia?.({cheia})"));
}

/// Pedido da barra que não fecha o painel.
fn mexer_na_janela(janela: &Window, pedido: &str) {
    let borda = match pedido {
        "arrastar" => {
            let _ = janela.drag_window();
            return;
        }
        "minimizar" => return janela.set_minimized(true),
        "maximizar" => return janela.set_maximized(!janela.is_maximized()),
        "borda:n" => ResizeDirection::North,
        "borda:s" => ResizeDirection::South,
        "borda:e" => ResizeDirection::East,
        "borda:w" => ResizeDirection::West,
        "borda:ne" => ResizeDirection::NorthEast,
        "borda:nw" => ResizeDirection::NorthWest,
        "borda:se" => ResizeDirection::SouthEast,
        "borda:sw" => ResizeDirection::SouthWest,
        _ => return,
    };
    let _ = janela.drag_resize_window(borda);
}

/// Processo do painel: uma janela com a página que o motor serve.
pub fn painel() {
    let laco = EventLoopBuilder::<String>::with_user_event().build();
    let recados = laco.create_proxy();
    let grande = LogicalSize::new(1280.0, 800.0);
    let compacta = LogicalSize::new(360.0, 640.0);
    let menor = LogicalSize::new(720.0, 560.0);
    let icone = IconeDaJanela::from_rgba(ICONE.to_vec(), LADO_DO_ICONE, LADO_DO_ICONE).ok();
    let janela = WindowBuilder::new()
        .with_title("Overlay Live")
        .with_window_icon(icone)
        .with_inner_size(grande)
        .with_min_inner_size(menor)
        // A barra é da página; a sombra e o encaixe continuam do Windows.
        .with_decorations(false)
        .with_undecorated_shadow(true)
        .with_background_color((28, 18, 20, 255))
        .build(&laco)
        .expect("janela do painel");
    let mut dados = WebContext::new(Some(pasta_local().join("painel")));
    let pagina = WebViewBuilder::new_with_web_context(&mut dados)
        .with_url(format!("http://127.0.0.1:{PORTA}/"))
        .with_background_color((28, 18, 20, 255))
        .with_additional_browser_args(
            "--disable-features=msWebOOUI,msPdfOOUI,Translate \
             --autoplay-policy=no-user-gesture-required",
        )
        .with_navigation_handler(|url| url.starts_with(&format!("http://127.0.0.1:{PORTA}/")))
        // Vale para qualquer página, até a de erro: sempre dá para fechar.
        .with_initialization_script(BARRA)
        .with_ipc_handler(move |pedido| {
            let _ = recados.send_event(pedido.into_body());
        })
        .build(&janela);
    let pagina = match pagina {
        Ok(pagina) => pagina,
        Err(erro) => {
            aviso(&format!(
                "O painel precisa do WebView2, que vem com o Windows 11 e com o Edge.\n\
                 Instale em https://go.microsoft.com/fwlink/p/?LinkId=2124703 e abra de novo.\n\n({erro})"
            ));
            return;
        }
    };
    let mut minimizada = false;
    // Só existe na janela pequena: se ela estava maximizada antes.
    let mut antes_da_pequena: Option<bool> = None;
    laco.run(move |evento, _, controle| {
        *controle = ControlFlow::Wait;
        match evento {
            Event::UserEvent(recado) => match recado.as_str() {
                "compacto" => {
                    antes_da_pequena.get_or_insert(janela.is_maximized());
                    janela.set_min_inner_size(Some(LogicalSize::new(320.0, 420.0)));
                    janela.set_maximized(false);
                    janela.set_inner_size(compacta);
                    janela.set_always_on_top(true);
                }
                // A página pede "completo" também quando a janela nunca encolheu (ao sair do
                // Ao vivo, no primeiro acontecimento): aí não se mexe no tamanho dela.
                "completo" => {
                    if let Some(maximizada) = antes_da_pequena.take() {
                        janela.set_always_on_top(false);
                        janela.set_min_inner_size(Some(menor));
                        janela.set_inner_size(grande);
                        janela.set_maximized(maximizada);
                    }
                }
                "fechar" => *controle = ControlFlow::Exit,
                "janela" => mostrar_estado(&pagina, &janela),
                pedido => mexer_na_janela(&janela, pedido),
            },
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => *controle = ControlFlow::Exit,
            Event::WindowEvent {
                event: WindowEvent::Resized(_),
                ..
            } => {
                mostrar_estado(&pagina, &janela);
                let agora = janela.is_minimized();
                if agora != minimizada {
                    minimizada = agora;
                    let nivel = if agora {
                        MemoryUsageLevel::Low
                    } else {
                        MemoryUsageLevel::Normal
                    };
                    let _ = pagina.set_memory_usage_level(nivel);
                }
            }
            _ => {}
        }
    });
}
