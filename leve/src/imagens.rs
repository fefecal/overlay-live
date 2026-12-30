//! Fotos e presentes: baixados uma vez, encolhidos para o tamanho em que
//! aparecem e jogados fora quando ninguém mais usa.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;

use futures_channel::mpsc::{UnboundedReceiver, UnboundedSender, unbounded};
use futures_util::StreamExt;
use gpui::RenderImage;
use image::{DynamicImage, Frame, ImageReader, Limits};
use smallvec::smallvec;

/// O dobro do maior tamanho na janela, para telas em 200%.
const LADO: u32 = 72;
const MAIOR: usize = 4 * 1024 * 1024;
const GUARDADAS: usize = 120;

pub type Baixada = (String, Option<Arc<RenderImage>>);

pub struct Imagens {
    /// `None` é que ainda não chegou, ou não deu.
    prontas: HashMap<String, Option<Arc<RenderImage>>>,
    pedir: UnboundedSender<String>,
}

impl Imagens {
    pub fn novas() -> (Self, UnboundedReceiver<Baixada>) {
        let (pedir, pedidos) = unbounded();
        let (entregar, prontas) = unbounded();
        std::thread::spawn(move || baixar(pedidos, &entregar));
        (Self { prontas: HashMap::new(), pedir }, prontas)
    }

    /// A imagem, se já chegou; na primeira vez, manda buscar.
    pub fn ver(&mut self, endereco: &str) -> Option<Arc<RenderImage>> {
        if endereco.is_empty() {
            return None;
        }
        if let Some(pronta) = self.prontas.get(endereco) {
            return pronta.clone();
        }
        self.prontas.insert(endereco.to_owned(), None);
        let _ = self.pedir.unbounded_send(endereco.to_owned());
        None
    }

    pub fn chegou(&mut self, (endereco, imagem): Baixada) {
        self.prontas.insert(endereco, imagem);
    }

    /// Tira as que saíram das listas e devolve o que soltar da placa de vídeo.
    pub fn limpar(&mut self, em_uso: &HashSet<&str>) -> Vec<Arc<RenderImage>> {
        if self.prontas.len() <= GUARDADAS {
            return Vec::new();
        }
        let fora = self.prontas.extract_if(|endereco, _| !em_uso.contains(endereco.as_str()));
        fora.filter_map(|(_, imagem)| imagem).collect()
    }
}

fn baixar(mut pedidos: UnboundedReceiver<String>, entregar: &UnboundedSender<Baixada>) {
    let Ok(motor) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
        return;
    };
    motor.block_on(async {
        let cliente = reqwest::Client::builder().timeout(Duration::from_secs(12)).build();
        let Ok(cliente) = cliente else { return };
        while let Some(endereco) = pedidos.next().await {
            let imagem = buscar(&cliente, &endereco).await;
            if entregar.unbounded_send((endereco, imagem)).is_err() {
                return;
            }
        }
    });
}

async fn buscar(cliente: &reqwest::Client, endereco: &str) -> Option<Arc<RenderImage>> {
    let inteiro = match endereco {
        e if e.starts_with("https://") => e.to_owned(),
        // As capas e as imagens da pessoa são do próprio app.
        e if e.starts_with('/') => format!("http://127.0.0.1:7788{e}"),
        _ => return None,
    };
    let mut resposta = cliente.get(inteiro).send().await.ok()?.error_for_status().ok()?;
    let mut dados = Vec::new();
    while let Some(pedaco) = resposta.chunk().await.ok()? {
        dados.extend_from_slice(&pedaco);
        if dados.len() > MAIOR {
            return None;
        }
    }
    encolher(dados)
}

fn encolher(dados: Vec<u8>) -> Option<Arc<RenderImage>> {
    let mut leitor = ImageReader::new(std::io::Cursor::new(dados)).with_guessed_format().ok()?;
    let mut limites = Limits::default();
    limites.max_alloc = Some(64 * 1024 * 1024);
    leitor.limits(limites);
    let imagem: DynamicImage = leitor.decode().ok()?;
    let mut pequena = imagem.thumbnail(LADO, LADO).into_rgba8();
    // O GPUI quer azul, verde, vermelho.
    for ponto in pequena.pixels_mut() {
        ponto.0.swap(0, 2);
    }
    Some(Arc::new(RenderImage::new(smallvec![Frame::new(pequena)])))
}
