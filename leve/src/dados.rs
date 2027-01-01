//! O que o app conta para a janela. O outro lado é `src/motor/leve.rs`.

use serde::Deserialize;
use serde_json::Value;

/// Um selo do TikTok ao lado do nome: o nível de presentes ou o clube de fãs.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Selo {
    pub tipo: String,
    pub nivel: u32,
    pub texto: String,
    pub imagem: String,
    /// `#rrggbb` ou `#rrggbbaa`.
    pub cor: String,
}

/// Uma linha de lista: quem, o que fez e a imagem.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Linha {
    pub id: String,
    pub tipo: String,
    pub nome: String,
    pub selos: Vec<Selo>,
    pub usuario: String,
    pub que: String,
    /// Há quanto tempo, quando importa.
    pub lado: String,
    pub imagem: String,
    pub moedas: u64,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Conexao {
    pub estado: String,
    pub usuario: String,
    pub mensagem: String,
    pub inicio: u64,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Tocando {
    pub titulo: String,
    pub artista: String,
    pub tocando: bool,
    pub pausa: bool,
    pub proxima: bool,
    pub imagem: String,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Pedido {
    pub id: String,
    pub titulo: String,
    pub artista: String,
    pub quem: String,
    pub imagem: String,
    /// Por que não dá para tocar; vazio, dá.
    pub motivo: String,
}

/// Algo que se liga e desliga: cena, som, overlay.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Marcavel {
    pub id: String,
    pub nome: String,
    pub sim: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Escolha {
    pub nome: String,
    pub acao: String,
    pub dados: Value,
    /// Tem um overlay disso na live.
    pub visto: bool,
}

/// O que se solta na live. No ar, as escolhas são os controles.
#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Solta {
    pub id: String,
    pub nome: String,
    pub sub: String,
    pub no_ar: Option<String>,
    pub falta: String,
    pub escolhas: Vec<Escolha>,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Contador {
    pub id: String,
    pub nome: String,
    pub valor: i64,
    pub passo: i64,
    pub oculto: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct BotaoDeSom {
    pub id: String,
    pub nome: String,
    pub cor: String,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct NoObs {
    pub cenas: Vec<Marcavel>,
    /// `sim` é estar mudo.
    pub sons: Vec<Marcavel>,
    pub gravando: bool,
    pub replay: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Deserialize)]
#[serde(default)]
pub struct Dados {
    pub escuro: bool,
    pub cor: String,
    pub conexao: Conexao,
    pub assistindo: u64,
    pub moedas: u64,
    pub curtidas: u64,
    pub seguidores: u64,
    pub pausada: bool,
    pub muda: bool,
    pub limpa: bool,
    pub sem_presentes: bool,
    pub sem_som_presentes: bool,
    pub agora: Option<Linha>,
    pub fila: Vec<Linha>,
    pub na_fila: usize,
    pub chat: Vec<Linha>,
    pub presentes: Vec<Linha>,
    pub chegaram: Vec<Linha>,
    pub agradecer: Vec<Linha>,
    /// O nome dos pontos, quando estão ligados.
    pub pontos: Option<String>,
    pub tocando: Option<Tocando>,
    pub pedidos: Vec<Pedido>,
    pub pedidos_total: usize,
    pub cenas: Vec<Marcavel>,
    pub soltas: Vec<Solta>,
    pub contadores: Vec<Contador>,
    pub mesa: Vec<BotaoDeSom>,
    pub obs: Option<NoObs>,
    pub overlays: Vec<Marcavel>,
}

impl Dados {
    pub fn rodando(&self) -> usize {
        self.soltas.iter().filter(|s| s.no_ar.is_some()).count()
    }
}

/// Uma linha que chega do app.
#[derive(Debug, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
pub enum Recado {
    Dados { v: Box<Dados> },
    /// A memória do app, sem esta janela.
    Ram { v: f32 },
    /// A resposta ao pedido `n`.
    Feito { n: u64, erro: Option<String> },
    /// Pediram a janela de novo: vem para a frente.
    Mostrar,
}
