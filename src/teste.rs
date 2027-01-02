//! Só no programa de teste: ele tem pasta, nome e registro próprios, e não
//! escreve nada na pasta do Overlay Live que a pessoa usa nas lives.

use std::fs;
use std::path::Path;

use serde_json::{Value, json};

/// A pasta do app de sempre, que aqui só é lida.
const DE_SEMPRE: &str = "Overlay Live";
/// Cópias de segurança do app de sempre continuam só lá.
const NAO_VEM: [&str; 2] = ["copias", "importar"];

/// Na primeira vez, começa com uma cópia do que o app de sempre tem.
pub fn preparar(pasta: &Path) -> Result<(), String> {
    let origem = pasta.with_file_name(DE_SEMPRE);
    if pasta.exists() || origem == pasta || !origem.join("config.json").is_file() {
        return Ok(());
    }
    // Só ganha o nome certo quando estiver inteira.
    let chegando = pasta.with_extension("copiando");
    let feito = if chegando.exists() { fs::remove_dir_all(&chegando) } else { Ok(()) }
        .and_then(|()| copiar(&origem, &chegando, true))
        .and_then(|()| ajustar(&chegando.join("config.json")))
        .and_then(|()| fs::rename(&chegando, pasta));
    feito.map_err(|e| format!("não consegui copiar as suas configurações para o teste: {e}"))
}

fn copiar(de: &Path, para: &Path, raiz: bool) -> std::io::Result<()> {
    fs::create_dir_all(para)?;
    for item in fs::read_dir(de)? {
        let item = item?;
        let nome = item.file_name();
        if raiz && NAO_VEM.iter().any(|n| nome == *n) {
            continue;
        }
        let tipo = item.file_type()?;
        if tipo.is_dir() {
            copiar(&item.path(), &para.join(&nome), false)?;
        } else if tipo.is_file() {
            fs::copy(item.path(), para.join(&nome))?;
        }
    }
    Ok(())
}

/// O passe do Spotify troca a cada uso: usar o mesmo aqui desligaria o app de
/// sempre. E um teste não avisa ninguém no Discord nem abre com o Windows.
fn ajustar(arquivo: &Path) -> std::io::Result<()> {
    let mut config: Value = serde_json::from_slice(&fs::read(arquivo)?)?;
    for (onde, valor) in [
        ("/contas/spotify/renova", json!("")),
        ("/discord/ligado", json!(false)),
        ("/local/iniciar", json!(false)),
    ] {
        if let Some(v) = config.pointer_mut(onde) {
            *v = valor;
        }
    }
    fs::write(arquivo, serde_json::to_vec(&config)?)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn copia_uma_vez_e_nao_mexe_na_de_sempre() {
        let casa = std::env::temp_dir().join(format!("overlay-live-copia-{}", std::process::id()));
        let _ = fs::remove_dir_all(&casa);
        let (origem, pasta) = (casa.join(DE_SEMPRE), casa.join("Overlay Live Teste"));
        fs::create_dir_all(origem.join("sons")).unwrap();
        fs::create_dir_all(origem.join("copias")).unwrap();
        fs::write(origem.join("sons/a.mp3"), "som").unwrap();
        fs::write(origem.join("copias/c.zip"), "zip").unwrap();
        let antes = r#"{"usuario":"ze","contas":{"spotify":{"cliente":"c","renova":"r"}},"discord":{"ligado":true},"local":{"iniciar":true}}"#;
        fs::write(origem.join("config.json"), antes).unwrap();

        preparar(&pasta).unwrap();
        let lida = || -> Value { serde_json::from_slice(&fs::read(pasta.join("config.json")).unwrap()).unwrap() };
        assert_eq!(
            lida(),
            json!({"usuario": "ze", "contas": {"spotify": {"cliente": "c", "renova": ""}}, "discord": {"ligado": false}, "local": {"iniciar": false}})
        );
        assert!(pasta.join("sons/a.mp3").is_file() && !pasta.join("copias").exists());
        assert_eq!(fs::read_to_string(origem.join("config.json")).unwrap(), antes);

        // O que muda no teste fica, mesmo abrindo outra vez.
        fs::write(pasta.join("config.json"), r#"{"usuario":"outro"}"#).unwrap();
        preparar(&pasta).unwrap();
        assert_eq!(lida(), json!({"usuario": "outro"}));
        let _ = fs::remove_dir_all(&casa);
    }
}
