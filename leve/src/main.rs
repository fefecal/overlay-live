//! A janela do modo leve. Quem a abre é o app, que conversa com ela pela entrada
//! e pela saída; aberta com dois cliques, ela abre o app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if std::env::var_os("OVERLAY_LIVE_LEVE_TAMANHO").is_none() && cfg!(windows) {
        let app = std::env::current_exe().map(|eu| eu.with_file_name("Overlay Live.exe"));
        // Sem o app na mesma pasta, não há o que mostrar.
        let _ = app.and_then(|app| std::process::Command::new(app).spawn());
        return;
    }
    leve::abrir();
}
