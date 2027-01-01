//! Jogos e mods que esperam ordens do TikFinity: cada um abre um endereço neste
//! computador e conta quais ações sabe fazer.

use std::time::Duration;

use reqwest::Client;
use serde_json::{Value, json};

const DEMORA: Duration = Duration::from_secs(4);
const MAX_CATEGORIAS: usize = 60;
const MAX_RESPOSTA: usize = 2 * 1_024 * 1_024;

const NAO_ACHEI: &str = "Não achei nenhum jogo ou mod nessa porta. Abra o jogo com o mod ligado e \
     confira o número.";
const NAO_ENTENDI: &str = "O programa dessa porta não mostrou nenhuma ação que o app entenda.";

/// O nome do mod e as ações dele, por categoria.
pub async fn listar(porta: u16) -> Result<Value, String> {
    let cliente = Client::builder().timeout(DEMORA).no_proxy().build();
    let cliente = cliente.map_err(|_| NAO_ACHEI)?;
    let base = format!("http://127.0.0.1:{porta}/api");
    let nomes = ler(&cliente, &format!("{base}/features/categories"), &[]).await?;
    // Só serve para mostrar o nome: há mods que não respondem.
    let sobre = ler(&cliente, &format!("{base}/app/info"), &[]).await;
    let sobre = sobre.unwrap_or_default();
    let mut categorias = Vec::new();
    for c in lista(&nomes).iter().take(MAX_CATEGORIAS) {
        let Some(id) = texto(&c["categoryId"]) else {
            continue;
        };
        let endereco = format!("{base}/features/actions");
        let acoes = ler(&cliente, &endereco, &[("categoryId", &id)]).await?;
        let acoes: Vec<Value> = lista(&acoes)
            .iter()
            .filter_map(|a| {
                let id = texto(&a["actionId"])?;
                let nome = texto(&a["actionName"]).unwrap_or_else(|| id.clone());
                Some(json!({"id": id, "nome": nome}))
            })
            .collect();
        let nome = texto(&c["categoryName"]).unwrap_or_else(|| id.clone());
        categorias.push(json!({"id": id, "nome": nome, "acoes": acoes}));
    }
    Ok(json!({"nome": texto(&sobre["name"]).unwrap_or_default(), "categorias": categorias}))
}

async fn ler(cliente: &Client, endereco: &str, busca: &[(&str, &str)]) -> Result<Value, String> {
    let resposta = cliente.get(endereco).query(busca).send().await;
    let mut resposta = resposta.map_err(|_| NAO_ACHEI)?;
    if !resposta.status().is_success() {
        return Err(NAO_ENTENDI.into());
    }
    let mut corpo = Vec::new();
    while let Some(parte) = resposta.chunk().await.map_err(|_| NAO_ENTENDI)? {
        corpo.extend_from_slice(&parte);
        if corpo.len() > MAX_RESPOSTA {
            return Err(NAO_ENTENDI.into());
        }
    }
    let mut v: Value = serde_json::from_slice(&corpo).map_err(|_| NAO_ENTENDI)?;
    match v["data"].take() {
        Value::Null => Err(NAO_ENTENDI.into()),
        dados => Ok(dados),
    }
}

/// Um mod em PowerShell manda uma lista de um só como o próprio objeto.
fn lista(v: &Value) -> &[Value] {
    match v {
        Value::Array(l) => l,
        Value::Object(o) if !o.is_empty() => std::slice::from_ref(v),
        _ => &[],
    }
}

/// O número também serve de nome e de id.
fn texto(v: &Value) -> Option<String> {
    match v {
        Value::String(s) if !s.trim().is_empty() => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn lista_de_um_so_e_id_em_numero() {
        let um = json!({"categoryId": 3});
        assert_eq!(lista(&um).len(), 1);
        assert_eq!(texto(&lista(&um)[0]["categoryId"]).as_deref(), Some("3"));
        assert!(lista(&json!({})).is_empty());
        assert_eq!(texto(&json!(" ")), None);
    }
}
