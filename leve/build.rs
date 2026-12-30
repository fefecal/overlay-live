fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=../windows/icone.ico");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        // O manifesto vem do GPUI.
        let mut dados = winresource::WindowsResource::new();
        dados
            .set_icon("../windows/icone.ico")
            .set("ProductName", "Overlay Live")
            .set("FileDescription", "Overlay Live: Modo leve")
            .set("CompanyName", "Overlay Live")
            .set("LegalCopyright", "Overlay Live")
            .set("InternalName", "modo-leve")
            .set("OriginalFilename", "Modo leve.exe");
        if let Err(erro) = dados.compile() {
            println!("cargo:warning=ícone do programa: {erro}");
        }
    }
}
