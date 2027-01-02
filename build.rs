use std::time::{SystemTime, UNIX_EPOCH};

const SO_DO_MODO_LEVE: [&str; 8] = [
    "d3d11.dll",
    "dcomp.dll",
    "dwrite.dll",
    "dxgi.dll",
    "icuuc.dll",
    "uiautomationcore.dll",
    "userenv.dll",
    "winmm.dll",
];

fn main() {
    // Muda a cada compilação, para o OBS perceber páginas novas.
    let hora = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    println!("cargo:rustc-env=COMPILACAO={hora}");
    println!("cargo:rerun-if-changed=paginas");
    println!("cargo:rerun-if-changed=src");
    println!("cargo:rerun-if-changed=windows");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu") {
            // Só a janela do modo leve usa estas: o Windows carrega cada uma na
            // primeira chamada, e o resto do app não paga por elas.
            println!("cargo:rustc-link-arg-bins=--target=x86_64-w64-mingw32");
            println!("cargo:rustc-link-arg-bins=-fuse-ld=lld");
            // O GPUI traz outro manifesto; ferramentas/manifesto.py põe o do app no lugar.
            println!("cargo:rustc-link-arg-bins=-Wl,-Xlink=-force:multipleres");
            for dll in SO_DO_MODO_LEVE {
                println!("cargo:rustc-link-arg-bins=-Wl,--delayload={dll}");
            }
            println!("cargo:rustc-link-arg-bins=-ldelayimp");
            // O lld reserva 1 MB de pilha; o ligador de antes reservava 2, e desenhar pede mais.
            println!("cargo:rustc-link-arg-bins=-Wl,--stack,8388608");
        }
        let mut dados = winresource::WindowsResource::new();
        dados
            .set_icon("windows/icone.ico")
            .set_manifest_file("windows/app.manifest")
            .set("ProductName", "Overlay Live Teste")
            .set(
                "FileDescription",
                "Overlay Live Teste: painel novo, para experimentar",
            )
            .set("CompanyName", "Overlay Live")
            .set("LegalCopyright", "Overlay Live")
            .set("InternalName", "overlay-live")
            .set("OriginalFilename", "Overlay Live Teste.exe");
        if let Err(erro) = dados.compile() {
            println!("cargo:warning=ícone do programa: {erro}");
        }
    }
}
