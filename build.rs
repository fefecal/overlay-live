use std::time::{SystemTime, UNIX_EPOCH};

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
        let mut dados = winresource::WindowsResource::new();
        dados
            .set_icon("windows/icone.ico")
            .set_manifest_file("windows/app.manifest")
            .set("ProductName", "Overlay Live")
            .set("FileDescription", "Overlay Live");
        if let Err(erro) = dados.compile() {
            println!("cargo:warning=ícone do programa: {erro}");
        }
    }
}
