//! Parte do Windows: ícone na bandeja, atalhos globais e o painel, que roda em
//! outro processo para devolver toda a memória do navegador ao fechar.

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::{Arc, Mutex, PoisonError};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use global_hotkey::hotkey::{HotKey, Modifiers};
use global_hotkey::{GlobalHotKeyEvent, GlobalHotKeyManager, HotKeyState};
use serde_json::Value;
use tao::dpi::LogicalSize;
use tao::event::{
    ElementState, Event, MouseButton as MouseDaJanela, MouseScrollDelta, StartCause, WindowEvent,
};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy, EventLoopWindowTarget};
use tao::platform::windows::{WindowBuilderExtWindows, WindowExtWindows};
use tao::window::{Icon as IconeDaJanela, Window, WindowBuilder};
use tokio::sync::mpsc::Sender;
use tray_icon::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem};
use tray_icon::{Icon, MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use windows::Win32::Foundation::{HANDLE, HWND, LPARAM, POINT, WPARAM};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Memory::{GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalUnlock};
use windows::Win32::Graphics::Gdi::{
    BI_RGB, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, GetDC, ReleaseDC, SetDIBitsToDevice,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, ReleaseCapture, VK_LBUTTON, VK_RBUTTON,
};
use windows::Win32::UI::WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY};
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowW, GetCursorPos, GetSystemMetrics, HTBOTTOM, HTBOTTOMLEFT, HTBOTTOMRIGHT, HTCAPTION,
    HTLEFT, HTRIGHT, HTTOP, HTTOPLEFT, HTTOPRIGHT, IsIconic, MB_ICONERROR, MB_OK, MessageBoxW,
    PostMessageW, SM_SWAPBUTTON, SW_RESTORE, SetForegroundWindow, ShowWindow, WM_NCLBUTTONDOWN,
};
use windows::core::{HSTRING, PCWSTR, w};
use wry::{
    MemoryUsageLevel, WebContext, WebViewBuilder, WebViewBuilderExtWindows, WebViewExtWindows,
};

use crate::leve::{ALTURA, Aba, LARGURA, LISTA, Letras, Resumo, Toque, Vista};
use crate::nucleo::{Atalho, Comando};
use crate::ponte::{DaJanela, Ponte};
use crate::servidor::PORTA;
use crate::uso::Medidor;

/// Pede ao programa só a janela do modo leve. Ela roda em outro processo: o peso
/// do GPUI não entra no app, e uma queda dela não derruba a live.
pub const SO_O_MODO_LEVE: &str = "--leve";
/// Sem desenhar nada até aqui, a janela não vai abrir.
const PACIENCIA: Duration = Duration::from_secs(12);
const NAO_ABRIU: &str = "O Modo leve não abriu. Usando o Super econômico";
const TITULO: PCWSTR = w!("Overlay Live Teste");
/// Ações da bandeja, que mostram ao lado a tecla escolhida.
const DA_BANDEJA: [(&str, &str); 5] = [
    ("pausar", "Pausar ou soltar alertas"),
    ("calar", "Calar ou soltar voz"),
    ("limpar", "Limpar ou mostrar tela"),
    ("sem_presentes", "Tirar ou voltar alertas de presente"),
    ("sem_som_presentes", "Tirar ou voltar som dos presentes"),
];
const ICONE: &[u8] = include_bytes!("../windows/icone.rgba");
const LADO_DO_ICONE: u32 = 64;

pub fn pasta_local() -> PathBuf {
    PathBuf::from(std::env::var_os("LOCALAPPDATA").unwrap_or_default()).join("Overlay Live Teste")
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
            let _ = RegDeleteKeyValueW(HKEY_CURRENT_USER, chave, w!("Overlay Live Teste"));
            return Ok(());
        }
        let dados = Some(comando.as_ptr().cast());
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            chave,
            w!("Overlay Live Teste"),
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
    if versao_aberta().is_some_and(|v| !v.ends_with("-teste")) {
        return aviso(
            "O Overlay Live que você usa nas lives está aberto.\n\n\
             Saia dele pelo ícone ao lado do relógio, em Sair, e abra o teste de novo. \
             Os dois usam o mesmo link do OBS, então só um fica aberto por vez.",
        );
    }
    if !pedir_ao_motor("painel").unwrap_or(false) {
        aviso(&format!(
            "Outro programa está usando a porta {PORTA}, que é a do link do OBS.\n\n\
             Feche o Hype ou o Overlay Live antigo, se algum estiver aberto, e tente de novo.\n\n({erro})"
        ));
    }
}

/// A versão de quem está com a porta, se for um Overlay Live.
fn versao_aberta() -> Option<String> {
    let mut conexao = TcpStream::connect(("127.0.0.1", PORTA)).ok()?;
    conexao.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    write!(
        conexao,
        "GET /api/versao HTTP/1.1\r\nHost: 127.0.0.1:{PORTA}\r\nConnection: close\r\n\r\n"
    )
    .ok()?;
    let mut resposta = String::new();
    conexao.read_to_string(&mut resposta).ok()?;
    let (cabeca, corpo) = resposta.split_once("\r\n\r\n")?;
    let versao = corpo.trim();
    (cabeca.contains(" 200 ") && versao.starts_with(|c: char| c.is_ascii_digit()) && versao.len() < 30)
        .then(|| versao.to_owned())
}

/// Um pedido ao processo que tem o motor. Diz se quem respondeu somos nós.
fn pedir_ao_motor(caminho: &str) -> std::io::Result<bool> {
    let mut conexao = TcpStream::connect(("127.0.0.1", PORTA))?;
    conexao.set_read_timeout(Some(Duration::from_secs(3)))?;
    write!(
        conexao,
        "POST /api/{caminho} HTTP/1.1\r\nHost: 127.0.0.1:{PORTA}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    )?;
    let mut resposta = String::new();
    conexao.read_to_string(&mut resposta)?;
    Ok(resposta.contains("overlay-live"))
}

pub enum Aviso {
    AbrirPainel,
    /// Troca o painel, com o navegador junto, pela janela do modo leve.
    AbrirLeve,
    /// O mesmo, pela janela que gasta menos ainda.
    AbrirEconomico,
    /// O que a janela do modo leve de número tal contou.
    DaJanela(u64, DaJanela),
    /// Todas as teclas de atalho, no lugar das de antes.
    Atalhos(Vec<Atalho>),
    Menu(MenuEvent),
    /// Os dados mudaram por baixo: fecha tudo e abre outra vez.
    Reabrir,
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
    let mut leve: Option<Leve> = None;
    let mut nova = Nova::default();
    let mut motor = Some(motor);
    let mut icone = None;
    let itens = DA_BANDEJA.map(|(acao, texto)| MenuItem::with_id(acao, texto, true, None));
    laco.run(move |evento, alvo, controle| {
        *controle = ControlFlow::Wait;
        match evento {
            Event::NewEvents(StartCause::Init) => {
                icone = montar_icone(&itens);
                if !std::env::args().any(|a| a == "--bandeja") {
                    abrir_painel(&mut painel);
                }
            }
            Event::UserEvent(Aviso::AbrirPainel) => {
                leve = None;
                nova.fechar();
                abrir_painel(&mut painel);
            }
            Event::UserEvent(Aviso::AbrirLeve) => {
                leve = None;
                if nova.abrir(&comandos).is_err() {
                    abrir_reserva(&mut leve, &mut painel, alvo);
                }
            }
            Event::UserEvent(Aviso::AbrirEconomico) => {
                nova.fechar();
                abrir_leve(&mut leve, &mut painel, alvo);
            }
            // Durante a troca, fechar a que está saindo fecha as duas.
            Event::UserEvent(Aviso::DaJanela(vez, contou))
                if vez == nova.vez || (nova.saindo(vez) && contou.da_pessoa()) => match contou {
                DaJanela::Pronta => {
                    nova.pronta = true;
                    nova.antiga = None;
                    fechar_painel(&mut painel);
                }
                DaJanela::Painel(tela) => {
                    nova.fechar();
                    abrir_painel_em(&mut painel, &tela);
                }
                DaJanela::Renovar(jeito) => {
                    // Não deu: a de agora continua, só mais pesada.
                    let _ = nova.renovar(&comandos, jeito);
                }
                // A que ia entrar caiu, e a de antes ainda está na tela.
                DaJanela::Fechou { de_proposito: false } if nova.voltar() => {}
                DaJanela::Fechou { de_proposito } => {
                    nova.fechar();
                    // No meio da live, a pessoa não pode ficar sem os botões.
                    if !de_proposito {
                        abrir_reserva(&mut leve, &mut painel, alvo);
                    }
                }
            },
            Event::WindowEvent {
                window_id,
                ref event,
                ..
            } if leve.as_ref().is_some_and(|l| l.janela.id() == window_id) => {
                let aberta = leve.as_mut().expect("conferido acima");
                match aberta.acontecimento(event) {
                    Some(Toque::Acao(nome, dados)) => {
                        aberta.apagar = None;
                        aberta.aberto = None;
                        aberta.mandar(&comandos, nome, dados);
                    }
                    Some(Toque::SemOverlay(nome, dados)) => {
                        aberta.aberto = None;
                        if aberta.mandar(&comandos, nome, dados) {
                            aberta.dizer("A live não vê: falta pôr esse overlay pela Galeria");
                        }
                    }
                    Some(Toque::Dizer(recado)) => aberta.dizer(recado),
                    Some(Toque::Abrir(id)) => {
                        aberta.aberto = (aberta.aberto != Some(id)).then_some(id);
                        aberta.janela.request_redraw();
                    }
                    Some(Toque::Frase) => {
                        aberta.digitando = true;
                        aberta.janela.request_redraw();
                    }
                    Some(Toque::Falar) => {
                        let frase = aberta.frase.trim().to_owned();
                        if frase.is_empty() {
                            aberta.digitando = true;
                            aberta.janela.request_redraw();
                        } else if aberta.resumo.muda {
                            aberta.dizer("A voz está calada. Toque em Soltar voz");
                        } else {
                            aberta.frase.clear();
                            let dados = serde_json::json!({ "texto": frase });
                            aberta.mandar(&comandos, "falar", dados);
                        }
                    }
                    // Voltando do modo leve, o painel abre no Ao vivo.
                    Some(Toque::Painel) => {
                        leve = None;
                        abrir_painel_em(&mut painel, "aovivo");
                    }
                    Some(Toque::Fechar) => leve = None,
                    Some(Toque::Fixar) => {
                        aberta.fixada = !aberta.fixada;
                        aberta.janela.set_always_on_top(aberta.fixada);
                        aberta.janela.request_redraw();
                    }
                    Some(Toque::Minimizar) => aberta.janela.set_minimized(true),
                    Some(Toque::Aba(aba)) => {
                        aberta.aba = aba;
                        aberta.rolagem = 0.0;
                        aberta.apagar = None;
                        aberta.aberto = None;
                        aberta.digitando = false;
                        aberta.janela.request_redraw();
                    }
                    Some(Toque::Apagar(id)) => {
                        aberta.apagar = Some(id);
                        aberta.janela.request_redraw();
                    }
                    // O clique esquerdo numa linha não faz nada.
                    Some(Toque::Linha(_)) => {}
                    None => {}
                }
            }
            Event::RedrawRequested(id) => {
                if let Some(aberta) = leve.as_mut().filter(|l| l.janela.id() == id) {
                    aberta.pintar();
                }
            }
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
            Event::UserEvent(Aviso::Reabrir) => {
                icone = None;
                leve = None;
                nova.fechar();
                fechar_painel(&mut painel);
                let _ = comandos.blocking_send(Comando::Encerrar);
                if let Some(motor) = motor.take() {
                    let _ = motor.join();
                }
                crate::abrir_outra_vez();
                *controle = ControlFlow::Exit;
            }
            Event::UserEvent(Aviso::Menu(evento)) => match evento.id.as_ref() {
                "abrir" => avisar(Aviso::AbrirPainel),
                "leve" => avisar(Aviso::AbrirLeve),
                "economico" => avisar(Aviso::AbrirEconomico),
                "sair" => {
                    icone = None;
                    nova.fechar();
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
        // Com a janela leve aberta, ela pergunta ao motor de tempos em tempos.
        if let Some(aberta) = leve.as_mut() {
            if Instant::now() >= aberta.proxima {
                aberta.atualizar(&comandos);
            }
            if *controle == ControlFlow::Wait {
                *controle = ControlFlow::WaitUntil(aberta.proxima);
            }
        }
        // Sem placa de vídeo que sirva, a janela pode nunca aparecer.
        if let Some(prazo) = nova.prazo() {
            if Instant::now() >= prazo {
                if !nova.voltar() {
                    nova.fechar();
                    abrir_reserva(&mut leve, &mut painel, alvo);
                }
            } else if *controle == ControlFlow::Wait {
                *controle = ControlFlow::WaitUntil(prazo);
            }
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

fn montar_icone(itens: &[MenuItem; 5]) -> Option<tray_icon::TrayIcon> {
    let item = |id: &str, texto: &str| MenuItem::with_id(id, texto, true, None);
    let menu = Menu::with_items(&[
        &item("abrir", "Abrir painel"),
        &item("leve", "Modo leve"),
        &item("economico", "Super econômico"),
        &PredefinedMenuItem::separator(),
        &itens[0],
        &itens[1],
        &itens[2],
        &itens[3],
        &itens[4],
        &PredefinedMenuItem::separator(),
        &item("sair", "Sair"),
    ]);
    let icone = Icon::from_rgba(ICONE.to_vec(), LADO_DO_ICONE, LADO_DO_ICONE).ok()?;
    TrayIconBuilder::new()
        .with_tooltip("Overlay Live Teste")
        .with_icon(icone)
        .with_menu(Box::new(menu.ok()?))
        .with_menu_on_left_click(false)
        .build()
        .map_err(|erro| eprintln!("bandeja: {erro}"))
        .ok()
}

fn abrir_painel(painel: &mut Option<Child>) {
    abrir_painel_em(painel, "");
}

fn abrir_painel_em(painel: &mut Option<Child>, tela: &str) {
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
    let novo = std::env::current_exe().and_then(|exe| Command::new(exe).arg("--painel").arg(tela).spawn());
    match novo {
        Ok(processo) => *painel = Some(processo),
        Err(erro) => aviso(&format!("Não consegui abrir o painel: {erro}")),
    }
}

/// A janela do modo leve, em outro processo: fechar devolve toda a memória dela.
#[derive(Default)]
struct Nova {
    ponte: Option<Ponte>,
    /// Muda a cada janela, para o recado de uma já fechada não valer.
    vez: u64,
    ultima: u64,
    pronta: bool,
    desde: Option<Instant>,
    /// Durante a troca de uma janela por outra, a que ainda está na tela.
    antiga: Option<(u64, Ponte)>,
}

impl Nova {
    fn abrir(&mut self, comandos: &Sender<Comando>) -> std::io::Result<()> {
        if let Some(ponte) = &self.ponte {
            ponte.mostrar();
            return Ok(());
        }
        self.fechar();
        self.lancar(comandos, None)
    }

    fn lancar(&mut self, comandos: &Sender<Comando>, jeito: Option<String>) -> std::io::Result<()> {
        let vez = self.vez;
        let mut programa = Command::new(std::env::current_exe()?);
        programa.arg(SO_O_MODO_LEVE);
        let tamanho = crate::disco::pasta_padrao().join("janela-leve.txt");
        programa.env("OVERLAY_LIVE_LEVE_TAMANHO", tamanho);
        if let Some(jeito) = jeito {
            programa.env("OVERLAY_LIVE_LEVE_JEITO", jeito);
        }
        let aviso = move |contou| avisar(Aviso::DaJanela(vez, contou));
        self.ponte = Some(Ponte::abrir(programa, comandos.clone(), aviso)?);
        self.desde = Some(Instant::now());
        Ok(())
    }

    /// Abre outra por cima; a de agora só sai quando a nova desenhar.
    fn renovar(&mut self, comandos: &Sender<Comando>, jeito: String) -> std::io::Result<()> {
        let Some(ponte) = self.ponte.take() else {
            return Ok(());
        };
        self.antiga = Some((self.vez, ponte));
        self.seguinte();
        self.lancar(comandos, Some(jeito)).inspect_err(|_| {
            self.voltar();
        })
    }

    fn saindo(&self, vez: u64) -> bool {
        self.antiga.as_ref().is_some_and(|(v, _)| *v == vez)
    }

    /// Desiste da nova e fica com a de antes, se houver.
    fn voltar(&mut self) -> bool {
        let Some((vez, ponte)) = self.antiga.take() else {
            return false;
        };
        (self.vez, self.ponte, self.pronta) = (vez, Some(ponte), true);
        true
    }

    fn seguinte(&mut self) {
        self.ultima += 1;
        self.vez = self.ultima;
        self.pronta = false;
        self.desde = None;
    }

    fn fechar(&mut self) {
        self.seguinte();
        self.antiga = None;
        self.ponte = None;
    }

    /// Até quando esperar pelo primeiro desenho.
    fn prazo(&self) -> Option<Instant> {
        self.desde.filter(|_| !self.pronta).map(|d| d + PACIENCIA)
    }
}

/// Quando o modo leve não abre ou cai, a outra janela assume e diz por quê.
fn abrir_reserva(
    leve: &mut Option<Leve>,
    painel: &mut Option<Child>,
    alvo: &EventLoopWindowTarget<Aviso>,
) {
    abrir_leve(leve, painel, alvo);
    if let Some(aberta) = leve {
        aberta.recado = Some((NAO_ABRIU.to_owned(), Instant::now() + Duration::from_secs(12)));
        aberta.janela.request_redraw();
    }
}

/// Fechar o processo do painel é o que devolve a memória do navegador.
fn fechar_painel(painel: &mut Option<Child>) {
    if let Some(mut aberto) = painel.take() {
        let _ = aberto.kill();
        let _ = aberto.wait();
    }
}

/// A janela Super econômica: o mesmo processo do motor, sem navegador.
struct Leve {
    janela: Window,
    letras: Letras,
    resumo: Resumo,
    botoes: Vec<crate::leve::Botao>,
    /// Onde o mouse está, antes da escala.
    mouse: (f32, f32),
    fixada: bool,
    aba: Aba,
    rolagem: f32,
    sobra: f32,
    /// Recado no rodapé e até quando ele fica.
    recado: Option<(String, Instant)>,
    /// Contador esperando o segundo toque no ×.
    apagar: Option<String>,
    /// O que está com as escolhas abertas em Soltar.
    aberto: Option<&'static str>,
    /// A frase para a voz, e se o teclado escreve nela.
    frase: String,
    digitando: bool,
    medidor: Medidor,
    ram: Option<f32>,
    medir: Instant,
    proxima: Instant,
}

fn abrir_leve(
    leve: &mut Option<Leve>,
    painel: &mut Option<Child>,
    alvo: &EventLoopWindowTarget<Aviso>,
) {
    fechar_painel(painel);
    if let Some(aberta) = leve {
        aberta.janela.set_minimized(false);
        aberta.janela.set_focus();
        return;
    }
    let Some(letras) = Letras::do_sistema() else {
        aviso("O Super econômico não achou as letras do Windows.");
        return;
    };
    let icone = IconeDaJanela::from_rgba(ICONE.to_vec(), LADO_DO_ICONE, LADO_DO_ICONE).ok();
    let janela = WindowBuilder::new()
        .with_title("Overlay Live Teste - Super econômico")
        .with_window_icon(icone)
        .with_inner_size(LogicalSize::new(LARGURA, ALTURA))
        .with_resizable(false)
        .with_maximizable(false)
        .with_decorations(false)
        .with_always_on_top(true)
        .with_background_color((255, 255, 255, 255))
        .build(alvo);
    match janela {
        Ok(janela) => {
            *leve = Some(Leve {
                janela,
                letras,
                resumo: Resumo::default(),
                botoes: Vec::new(),
                mouse: (-1.0, -1.0),
                fixada: true,
                aba: Aba::default(),
                rolagem: 0.0,
                sobra: 0.0,
                recado: None,
                apagar: None,
                aberto: None,
                frase: String::new(),
                digitando: false,
                medidor: Medidor::novo(),
                ram: None,
                medir: Instant::now(),
                proxima: Instant::now(),
            });
        }
        Err(erro) => aviso(&format!("Não consegui abrir o Super econômico: {erro}")),
    }
}

impl Leve {
    fn atualizar(&mut self, comandos: &Sender<Comando>) {
        let agora = Instant::now();
        self.proxima = agora + Duration::from_millis(400);
        // Minimizada, não desenha nem pergunta.
        if self.janela.is_minimized() {
            return;
        }
        let mut mudou = false;
        if self.recado.as_ref().is_some_and(|(_, ate)| agora >= *ate) {
            self.recado = None;
            mudou = true;
        }
        if agora >= self.medir {
            self.medir = agora + Duration::from_secs(2);
            let ram = self.medidor.medir().map(|u| u.ram_mb.round());
            let ram = ram.filter(|mb| *mb >= 1.0);
            mudou = ram != self.ram;
            self.ram = ram;
        }
        let (envio, resposta) = std::sync::mpsc::channel();
        if comandos.blocking_send(Comando::Leve(envio)).is_ok()
            && let Ok(resumo) = resposta.recv_timeout(Duration::from_secs(1))
            && resumo != self.resumo
        {
            self.resumo = resumo;
            mudou = true;
        }
        if mudou {
            self.janela.request_redraw();
        }
    }

    /// Um recado passageiro no rodapé.
    fn dizer(&mut self, recado: &str) {
        self.recado = Some((recado.to_owned(), Instant::now() + Duration::from_secs(3)));
        self.janela.request_redraw();
    }

    /// Manda a ação ao motor; se não der, o motivo fica no rodapé.
    fn mandar(&mut self, comandos: &Sender<Comando>, nome: &str, dados: Value) -> bool {
        let (envio, resposta) = std::sync::mpsc::channel();
        let pedido = Comando::AcaoDoLeve(nome.to_owned(), dados, envio);
        let _ = comandos.blocking_send(pedido);
        self.proxima = Instant::now();
        self.janela.request_redraw();
        let feito = resposta.recv_timeout(Duration::from_secs(1));
        if let Ok(Err(erro)) = &feito {
            self.dizer(erro);
        }
        !matches!(feito, Ok(Err(_)))
    }

    /// Uma tecla no campo da frase.
    fn tecla(&mut self, texto: &str) -> Option<Toque> {
        for letra in texto.chars() {
            match letra {
                '\r' | '\n' => return Some(Toque::Falar),
                '\u{8}' => {
                    self.frase.pop();
                }
                '\u{1b}' => self.digitando = false,
                l if !l.is_control() && self.frase.chars().count() < 300 => self.frase.push(l),
                _ => {}
            }
        }
        self.janela.request_redraw();
        None
    }

    fn em_cima(&self) -> Option<usize> {
        let (x, y) = self.mouse;
        self.botoes.iter().position(|b| b.tem(x, y))
    }

    fn acontecimento(&mut self, evento: &WindowEvent) -> Option<Toque> {
        match evento {
            WindowEvent::CloseRequested => return Some(Toque::Fechar),
            WindowEvent::CursorMoved { position, .. } => {
                let antes = self.em_cima();
                let p = position.to_logical::<f32>(self.janela.scale_factor());
                self.mouse = (p.x, p.y);
                if antes != self.em_cima() {
                    self.janela.request_redraw();
                }
            }
            WindowEvent::KeyboardInput { event, .. }
                if self.digitando && event.state == ElementState::Pressed =>
            {
                // Com Ctrl vem um caractere de controle, que não entra na frase.
                return self.tecla(event.text_with_all_modifiers().unwrap_or_default());
            }
            WindowEvent::ReceivedImeText(texto) if self.digitando => {
                let texto = texto.clone();
                return self.tecla(&texto);
            }
            WindowEvent::CursorLeft { .. } => {
                self.mouse = (-1.0, -1.0);
                self.janela.request_redraw();
            }
            WindowEvent::MouseWheel { delta, .. } => {
                let (x, y) = self.mouse;
                let [lx, ly, l, a] = LISTA;
                if x >= lx && x < lx + l && y >= ly && y < ly + a {
                    let anda = match delta {
                        MouseScrollDelta::LineDelta(_, linhas) => -linhas * 50.0,
                        MouseScrollDelta::PixelDelta(p) => {
                            -(p.y / self.janela.scale_factor()) as f32
                        }
                        _ => 0.0,
                    };
                    self.rolagem = (self.rolagem + anda).clamp(0.0, self.sobra);
                    self.janela.request_redraw();
                }
            }
            WindowEvent::MouseInput {
                state: ElementState::Released,
                button: MouseDaJanela::Right,
                ..
            } => {
                if let Some(Toque::Linha(texto)) = self.em_cima().map(|i| &self.botoes[i].toque) {
                    let texto = texto.clone();
                    let feito = copiar(HWND(self.janela.hwnd() as *mut _), &texto);
                    let recado = if feito { "Copiado" } else { "Não deu para copiar" };
                    self.dizer(recado);
                }
            }
            WindowEvent::MouseInput {
                state,
                button: MouseDaJanela::Left,
                ..
            } => match (state, self.em_cima()) {
                (ElementState::Released, Some(i)) => return Some(self.botoes[i].toque.clone()),
                // Pela barra de cima a janela anda.
                (ElementState::Pressed, None) if self.mouse.1 < 42.0 => {
                    levar_janela(&self.janela, HTCAPTION);
                }
                _ => {}
            },
            WindowEvent::ScaleFactorChanged { .. } => self.janela.request_redraw(),
            _ => {}
        }
        None
    }

    fn pintar(&mut self) {
        let escala = self.janela.scale_factor() as f32;
        let vista = Vista {
            mouse: self.mouse,
            fixada: self.fixada,
            ram: self.ram,
            aba: self.aba,
            rolagem: self.rolagem,
            recado: self.recado.as_ref().map(|(texto, _)| texto.as_str()),
            apagar: self.apagar.as_deref(),
            aberto: self.aberto,
            frase: &self.frase,
            digitando: self.digitando,
        };
        let Some(mut d) = crate::leve::desenhar(&self.resumo, &self.letras, escala, &vista) else {
            return;
        };
        // A lista encurtou com a rolagem lá embaixo: desenha de novo no fim dela.
        if self.rolagem > d.sobra {
            self.rolagem = d.sobra;
            self.janela.request_redraw();
        }
        self.sobra = d.sobra;
        self.botoes = d.botoes;
        let imagem = &mut d.imagem;
        // O Windows quer azul, verde, vermelho.
        for ponto in imagem.data_mut().chunks_exact_mut(4) {
            ponto.swap(0, 2);
        }
        let (largura, altura) = (imagem.width(), imagem.height());
        let formato = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: largura as i32,
                // Negativa: a primeira linha é a de cima.
                biHeight: -(altura as i32),
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let janela = HWND(self.janela.hwnd() as *mut _);
        // SAFETY: a janela é desta thread e a imagem tem o tamanho que o
        // cabeçalho diz.
        unsafe {
            let tela = GetDC(Some(janela));
            SetDIBitsToDevice(
                tela,
                0,
                0,
                largura,
                altura,
                0,
                0,
                0,
                altura,
                imagem.data().as_ptr().cast(),
                &formato,
                DIB_RGB_COLORS,
            );
            ReleaseDC(Some(janela), tela);
        }
    }
}

/// Põe o texto na área de transferência.
fn copiar(janela: HWND, texto: &str) -> bool {
    const TEXTO_UNICODE: u32 = 13;
    let letras: Vec<u16> = texto.encode_utf16().chain([0]).collect();
    // SAFETY: o bloco tem o tamanho das letras copiadas; depois de entregue,
    // quem cuida dele é o Windows.
    unsafe {
        if OpenClipboard(Some(janela)).is_err() {
            return false;
        }
        let feito = EmptyClipboard().is_ok()
            && GlobalAlloc(GMEM_MOVEABLE, letras.len() * 2).is_ok_and(|bloco| {
                let destino = GlobalLock(bloco).cast::<u16>();
                if destino.is_null() {
                    return false;
                }
                destino.copy_from_nonoverlapping(letras.as_ptr(), letras.len());
                let _ = GlobalUnlock(bloco);
                SetClipboardData(TEXTO_UNICODE, Some(HANDLE(bloco.0))).is_ok()
            });
        let _ = CloseClipboard();
        feito
    }
}

/// Botões da janela, arrasto e bordas, desenhados pela página.
const BARRA: &str = include_str!("../windows/janela.js");

/// A página troca o desenho do botão e solta as bordas quando maximizada.
fn mostrar_estado(pagina: &wry::WebView, janela: &Window) {
    let cheia = janela.is_maximized();
    let _ = pagina.evaluate_script(&format!("window.janelaCheia?.({cheia})"));
}

/// O botão do mouse que clica está apertado agora? Conta quem trocou os botões.
fn clique_apertado() -> bool {
    // SAFETY: só leem o estado do mouse.
    unsafe {
        let trocado = GetSystemMetrics(SM_SWAPBUTTON) != 0;
        let botao = if trocado { VK_RBUTTON } else { VK_LBUTTON };
        GetAsyncKeyState(i32::from(botao.0)) < 0
    }
}

/// Entrega ao Windows o arrasto da janela, ou de uma borda dela.
/// O tao tem isto pronto, mas marca "arrastando" e só desmarca no fim de um
/// arrasto: um clique rápido, que não chega a começar um, prendia a janela no
/// lugar até o app reabrir. Aqui não fica nada marcado.
fn levar_janela(janela: &Window, onde: u32) {
    if !clique_apertado() {
        return;
    }
    let mut p = POINT::default();
    // SAFETY: a janela é desta thread e `p` vive até o fim das chamadas.
    unsafe {
        let _ = GetCursorPos(&mut p);
        let _ = ReleaseCapture();
        // Cada metade leva 16 bits; à esquerda do monitor principal é negativo.
        let ponto = (p.y as u16 as isize) << 16 | p.x as u16 as isize;
        let _ = PostMessageW(
            Some(HWND(janela.hwnd() as *mut _)),
            WM_NCLBUTTONDOWN,
            WPARAM(onde as usize),
            LPARAM(ponto),
        );
    }
}

/// Pedido da barra que não fecha o painel.
fn mexer_na_janela(janela: &Window, pedido: &str) {
    let onde = match pedido {
        "arrastar" => HTCAPTION,
        "minimizar" => return janela.set_minimized(true),
        "maximizar" => return janela.set_maximized(!janela.is_maximized()),
        // Maximizada, a janela não tem borda para puxar.
        _ if janela.is_maximized() => return,
        "borda:n" => HTTOP,
        "borda:s" => HTBOTTOM,
        "borda:e" => HTRIGHT,
        "borda:w" => HTLEFT,
        "borda:ne" => HTTOPRIGHT,
        "borda:nw" => HTTOPLEFT,
        "borda:se" => HTBOTTOMRIGHT,
        "borda:sw" => HTBOTTOMLEFT,
        _ => return,
    };
    levar_janela(janela, onde);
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
        .with_title("Overlay Live Teste")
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
        .with_url(format!(
            "http://127.0.0.1:{PORTA}/#/{}",
            std::env::args().nth(2).unwrap_or_default()
        ))
        .with_background_color((28, 18, 20, 255))
        .with_additional_browser_args(
            // A última tira o painel dos controles de mídia: som dele não é música.
            "--disable-features=msWebOOUI,msPdfOOUI,Translate,HardwareMediaKeyHandling \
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
                // A janela de salvar é do processo do motor: sem licença, abriria atrás desta.
                "frente" => {
                    // SAFETY: só dá a licença, que vale até o próximo clique.
                    unsafe {
                        let _ = AllowSetForegroundWindow(ASFW_ANY);
                    }
                }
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
