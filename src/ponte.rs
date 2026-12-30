//! A conversa com a janela do modo leve, que roda em outro processo: o que ela
//! mostra vai pela entrada dela, uma linha por vez, e o que se toca volta pela
//! saída. Se ela cair, o motor e a live seguem.

use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{Arc, Mutex, PoisonError, mpsc};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tokio::sync::mpsc::Sender;
use tokio::sync::oneshot;

use crate::nucleo::{Comando, Pedido};
use crate::uso::Medidor;

const RITMO: Duration = Duration::from_millis(250);

/// O que a janela quer de quem a abriu.
#[derive(Debug, PartialEq)]
pub enum DaJanela {
    /// Já desenhou: abriu de verdade.
    Pronta,
    /// Trocar pelo painel, na tela pedida.
    Painel(String),
    /// Pede outra janela no lugar desta, que ficou pesada; vem como ela estava.
    Renovar(String),
    Fechou {
        /// A pessoa fechou, em vez de o programa cair.
        de_proposito: bool,
    },
}

impl DaJanela {
    /// Veio de um toque, e não do programa.
    pub fn da_pessoa(&self) -> bool {
        matches!(self, Self::Painel(_) | Self::Fechou { de_proposito: true })
    }
}

pub struct Ponte {
    filho: Child,
    entrada: Entrada,
}

type Entrada = Arc<Mutex<ChildStdin>>;

fn mandar(entrada: &Entrada, linha: &Value) -> bool {
    let mut entrada = entrada.lock().unwrap_or_else(PoisonError::into_inner);
    writeln!(entrada, "{linha}").and_then(|()| entrada.flush()).is_ok()
}

impl Ponte {
    pub fn abrir(
        mut programa: Command,
        comandos: Sender<Comando>,
        aviso: impl Fn(DaJanela) + Send + 'static,
    ) -> std::io::Result<Self> {
        let mut filho = programa
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let faltou = || std::io::Error::other("a janela abriu sem ligação");
        let entrada = Arc::new(Mutex::new(filho.stdin.take().ok_or_else(faltou)?));
        let saida = filho.stdout.take().ok_or_else(faltou)?;
        thread::spawn({
            let (entrada, comandos) = (entrada.clone(), comandos.clone());
            move || contar(&entrada, &comandos)
        });
        thread::spawn({
            let entrada = entrada.clone();
            move || {
                let mut de_proposito = false;
                for linha in BufReader::new(saida).lines() {
                    let Ok(linha) = linha else { break };
                    let Ok(pedido) = serde_json::from_str::<Value>(&linha) else {
                        continue;
                    };
                    match pedido["t"].as_str().unwrap_or_default() {
                        "pronta" => aviso(DaJanela::Pronta),
                        "fechar" => de_proposito = true,
                        "renovar" => aviso(DaJanela::Renovar(pedido["jeito"].to_string())),
                        "painel" => {
                            de_proposito = true;
                            let tela = pedido["tela"].as_str().unwrap_or("aovivo");
                            aviso(DaJanela::Painel(tela.to_owned()));
                        }
                        _ => {
                            let feito = atender(&comandos, &pedido);
                            let erro = feito.err();
                            mandar(&entrada, &json!({"t": "feito", "n": pedido["n"], "erro": erro}));
                        }
                    }
                }
                aviso(DaJanela::Fechou { de_proposito });
            }
        });
        Ok(Self { filho, entrada })
    }

    /// Traz para a frente a que já está aberta.
    pub fn mostrar(&self) {
        mandar(&self.entrada, &json!({"t": "mostrar"}));
    }
}

impl Drop for Ponte {
    fn drop(&mut self) {
        let _ = self.filho.kill();
        let _ = self.filho.wait();
    }
}

/// Conta à janela o que mudou, até ela fechar.
fn contar(entrada: &Entrada, comandos: &Sender<Comando>) {
    let mut antes = Value::Null;
    let mut medidor = Medidor::novo();
    let mut medir = Instant::now();
    let mut ram = 0.0;
    loop {
        let (envio, resposta) = mpsc::channel();
        if comandos.blocking_send(Comando::JanelaLeve(envio)).is_err() {
            return;
        }
        // O motor ocupado não derruba a janela: ela fica com o último quadro.
        if let Ok(agora) = resposta.recv_timeout(Duration::from_secs(2))
            && agora != antes
        {
            if !mandar(entrada, &json!({"t": "dados", "v": agora})) {
                return;
            }
            antes = agora;
        }
        if Instant::now() >= medir {
            medir = Instant::now() + Duration::from_secs(2);
            let nova = medidor.medir().map_or(0.0, |u| u.ram_mb.round());
            if nova != ram {
                ram = nova;
                if !mandar(entrada, &json!({"t": "ram", "v": ram})) {
                    return;
                }
            }
        }
        thread::sleep(RITMO);
    }
}

fn atender(comandos: &Sender<Comando>, pedido: &Value) -> Result<(), String> {
    let fechado = || "o app está fechando".to_owned();
    let texto = |campo: &str| pedido[campo].as_str().unwrap_or_default().to_owned();
    let pedido = match pedido["t"].as_str().unwrap_or_default() {
        "acao" => Pedido::Acao(texto("nome"), pedido["dados"].clone()),
        "conectar" => Pedido::Conectar(texto("usuario")),
        "desconectar" => Pedido::Desconectar,
        _ => return Err("esse pedido não existe".into()),
    };
    let (envio, resposta) = oneshot::channel();
    let comando = Comando::Pedido(pedido, envio);
    comandos.blocking_send(comando).map_err(|_| fechado())?;
    resposta.blocking_recv().map_err(|_| fechado())?.map(drop)
}
