//! A janela do modo leve: a tela Ao vivo do painel, em GPUI e sem navegador.
//!
//! Roda em outro processo e fala com o app por linhas de JSON: o que mostrar
//! chega pela entrada, o que a pessoa toca sai pela saída (`src/ponte.rs`).

mod campo;
mod conexao;
mod controles;
mod cores;
mod dados;
mod feed;
mod icones;
mod imagens;
mod partes;
mod tela;
mod uso;
mod vigia;

use std::borrow::Cow;
use std::io::{BufRead, Write};

use futures_channel::mpsc::unbounded;
use futures_util::StreamExt;
use gpui::{
    AppContext, Bounds, TitlebarOptions, WindowBounds, WindowDecorations, WindowOptions, point, px,
    size,
};
use serde_json::Value;

use crate::dados::Recado;
use crate::tela::Tela;

#[cfg(test)]
const ICONES_USADOS: &[&str] = &[
    "ajustes", "alfinete", "aovivo", "batalha", "certo", "cima", "comentario", "copiar", "coracao", "desfazer", "enquete", "estrela", "externo", "fechar", "grupo", "historico", "jogos", "link", "lixo", "mais", "menos", "menu", "mudo", "musica", "olho", "parar", "pausa", "pontos", "presentes", "pular", "refazer", "relogio", "roleta", "seguir", "semolho", "tela", "tirinha", "tocar", "usuarios", "volume",
];

/// Uma linha para o app. Se ele fechou, não há a quem contar.
fn contar(linha: &Value) {
    let mut saida = std::io::stdout().lock();
    let _ = writeln!(saida, "{linha}").and_then(|()| saida.flush());
}

/// Abre a janela e só volta quando ela fecha.
pub fn abrir() {
    let (envio, mut chegando) = unbounded();
    std::thread::spawn(move || {
        for linha in std::io::stdin().lock().lines().map_while(Result::ok) {
            // Um recado que esta versão não conhece fica de fora.
            if let Ok(recado) = serde_json::from_str::<Recado>(&linha)
                && envio.unbounded_send(recado).is_err()
            {
                return;
            }
        }
    });
    gpui_platform::application().run(|cx| {
        let letras: [&[u8]; 3] = [
            include_bytes!("../letras/onest-400.ttf"),
            include_bytes!("../letras/onest-500.ttf"),
            include_bytes!("../letras/onest-600.ttf"),
        ];
        // Sem elas, a janela usa a letra do sistema.
        let _ = cx.text_system().add_fonts(letras.map(Cow::Borrowed).to_vec());
        campo::teclas(cx);
        tela::teclas(cx);
        // Trocando uma janela por outra, a nova nasce no lugar da antiga, sem
        // tirar a pessoa do que ela está fazendo.
        let antes = vigia::jeito_de_antes();
        let (largura, altura) = tela::tamanho_guardado().unwrap_or((388., 780.));
        let (largura, altura) = antes.map_or((largura, altura), |j| (j.l, j.a));
        let origem = antes.map_or(point(px(60.), px(60.)), |j| point(px(j.x), px(j.y)));
        let meio = point(origem.x + px(largura / 2.), origem.y + px(20.));
        let monitor = cx.displays().into_iter().find(|m| m.bounds().contains(&meio));
        let opcoes = WindowOptions {
            window_bounds: Some(WindowBounds::Windowed(Bounds {
                origin: origem,
                size: size(px(largura), px(altura)),
            })),
            window_min_size: Some(size(px(340.), px(480.))),
            titlebar: Some(TitlebarOptions {
                title: Some("Overlay Live - Modo leve".into()),
                appears_transparent: true,
                ..Default::default()
            }),
            window_decorations: Some(WindowDecorations::Client),
            display_id: monitor.filter(|_| antes.is_some()).map(|m| m.id()),
            focus: antes.is_none(),
            ..Default::default()
        };
        let aberta = cx.open_window(opcoes, |window, cx| {
            window.on_window_should_close(cx, |_, cx| {
                contar(&serde_json::json!({"t": "fechar"}));
                cx.quit();
                true
            });
            cx.new(|cx| Tela::nova(window, cx))
        });
        cx.spawn(async move |cx| {
            let janela = match aberta.await {
                Ok(janela) => janela,
                Err(erro) => {
                    // Sem a janela, sair avisa o app, que abre a de reserva.
                    eprintln!("a janela não abriu: {erro:#}");
                    std::process::exit(1);
                }
            };
            while let Some(recado) = chegando.next().await {
                let vive = janela.update(cx, |tela, window, cx| tela.recebeu(recado, window, cx));
                if vive.is_err() {
                    break;
                }
            }
            // O app fechou: a janela vai junto.
            cx.update(|cx| cx.quit());
        })
        .detach();
    });
}
