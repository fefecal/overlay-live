//! Comandos para um servidor de Minecraft Java da pessoa, por RCON.

use std::time::Duration;

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;

use crate::config::Minecraft;

const DEMORA: Duration = Duration::from_secs(5);
const ENTRAR: i32 = 3;
const COMANDO: i32 = 2;
/// O servidor nunca manda pacote maior que isto.
const MAX_PACOTE: usize = 4_096 + 64;

/// Sem comandos, só confere a senha.
pub async fn mandar(config: &Minecraft, comandos: &[String]) -> Result<(), String> {
    let conversa = tokio::time::timeout(DEMORA, conversar(config, comandos));
    conversa
        .await
        .unwrap_or_else(|_| Err("o servidor do Minecraft demorou demais".into()))
}

async fn conversar(config: &Minecraft, comandos: &[String]) -> Result<(), String> {
    let onde = (config.endereco.as_str(), config.porta);
    let mut fio = TcpStream::connect(onde).await.map_err(
        |_| "não achei o servidor do Minecraft: confira se ele está aberto, com o RCON ligado",
    )?;
    let (id, _) = pedir(&mut fio, 1, ENTRAR, &config.senha).await?;
    if id != 1 {
        return Err("a senha do RCON não está certa".into());
    }
    for (i, comando) in comandos.iter().enumerate() {
        pedir(&mut fio, i as i32 + 2, COMANDO, comando).await?;
    }
    Ok(())
}

async fn pedir(
    fio: &mut TcpStream,
    id: i32,
    tipo: i32,
    texto: &str,
) -> Result<(i32, Vec<u8>), String> {
    let caiu = |_| "a conversa com o servidor do Minecraft caiu".to_owned();
    fio.write_all(&pacote(id, tipo, texto))
        .await
        .map_err(caiu)?;
    let tamanho = fio.read_i32_le().await.map_err(caiu)?;
    let tamanho = usize::try_from(tamanho).unwrap_or(0);
    if !(10..=MAX_PACOTE).contains(&tamanho) {
        return Err("esse endereço não parece um RCON do Minecraft".into());
    }
    let mut resposta = vec![0; tamanho];
    fio.read_exact(&mut resposta).await.map_err(caiu)?;
    let id = i32::from_le_bytes([resposta[0], resposta[1], resposta[2], resposta[3]]);
    Ok((id, resposta))
}

fn pacote(id: i32, tipo: i32, texto: &str) -> Vec<u8> {
    let tamanho = texto.len() as i32 + 10;
    let mut p = Vec::with_capacity(texto.len() + 14);
    for n in [tamanho, id, tipo] {
        p.extend(n.to_le_bytes());
    }
    p.extend(texto.as_bytes());
    p.extend([0, 0]);
    p
}

/// Texto de um espectador dentro de um comando: sem aspas, colchetes nem
/// barras, ninguém muda o comando pelo nome.
pub fn limpar(texto: String) -> String {
    let certo = |c: &char| c.is_alphanumeric() || matches!(c, '_' | ' ');
    let limpo: String = texto.chars().filter(certo).take(60).collect();
    limpo.trim().to_owned()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn nome_nao_vira_comando() {
        let ruim = "Zé\"}]\n/op eu @a".to_owned();
        assert_eq!(limpar(ruim), "Zéop eu a");
    }

    #[test]
    fn pacote_do_rcon() {
        let p = pacote(1, ENTRAR, "ab");
        assert_eq!(p, [12, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0, b'a', b'b', 0, 0]);
    }

    /// Um servidor de mentira, que aceita uma senha.
    #[tokio::test]
    async fn conversa_com_um_servidor() {
        let porta = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let config = Minecraft {
            endereco: "127.0.0.1".into(),
            porta: porta.local_addr().unwrap().port(),
            senha: "certa".into(),
            ..Default::default()
        };
        let servidor = tokio::spawn(async move {
            let mut ouvidos = Vec::new();
            for _ in 0..2 {
                let (mut fio, _) = porta.accept().await.unwrap();
                while let Ok(n) = fio.read_i32_le().await {
                    let mut p = vec![0; n as usize];
                    fio.read_exact(&mut p).await.unwrap();
                    let id = i32::from_le_bytes([p[0], p[1], p[2], p[3]]);
                    let texto = String::from_utf8(p[8..p.len() - 2].to_vec()).unwrap();
                    let errada = p[4] == 3 && texto != "certa";
                    let id = if errada { -1 } else { id };
                    fio.write_all(&pacote(id, 0, "")).await.unwrap();
                    ouvidos.push(texto);
                }
            }
            ouvidos
        });
        mandar(&config, &["say oi".into()]).await.unwrap();
        let errada = Minecraft {
            senha: "outra".into(),
            ..config
        };
        assert!(mandar(&errada, &[]).await.unwrap_err().contains("senha"));
        assert_eq!(servidor.await.unwrap(), ["certa", "say oi", "outra"]);
    }
}
