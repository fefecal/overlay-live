//! Pedidos HTTP que a pessoa mandou o app fazer: Discord, Streamer.bot e outros.

use std::time::Duration;

use reqwest::{Client, Method};

use crate::config::Metodo;

const DEMORA: Duration = Duration::from_secs(10);

/// A regra e o passo de onde saiu, para contar se não deu.
pub type De = Option<(String, usize)>;

#[derive(Clone, Debug, PartialEq)]
pub struct Carta {
    pub metodo: Metodo,
    pub endereco: String,
    /// Vazio num GET.
    pub corpo: String,
    /// A regra e a posição da ação, para o diário dizer se falhou.
    pub de: De,
}

/// O endereço pode ter um segredo: nenhum erro o repete.
pub async fn mandar(carta: &Carta) -> Result<(), String> {
    let cliente = Client::builder().timeout(DEMORA).build();
    let cliente = cliente.map_err(|_| "não consegui preparar o pedido")?;
    let metodo = match carta.metodo {
        Metodo::Get => Method::GET,
        Metodo::Post => Method::POST,
    };
    let mut pedido = cliente.request(metodo, &carta.endereco);
    if !carta.corpo.is_empty() {
        pedido = pedido
            .header("Content-Type", "application/json")
            .body(carta.corpo.clone());
    }
    let resposta = pedido.send().await.map_err(|e| {
        let motivo = if e.is_timeout() {
            "o outro programa demorou demais"
        } else if e.is_builder() {
            "o endereço não está certo"
        } else {
            "não achei o outro programa nesse endereço"
        };
        motivo.to_owned()
    })?;
    match resposta.status() {
        s if s.is_success() => Ok(()),
        s => Err(format!("o outro programa respondeu {}", s.as_u16())),
    }
}
