//! O que acontece na live, já traduzido do formato do TikTok.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Tipo {
    #[default]
    Presente,
    Seguir,
    Compartilhar,
    Curtidas,
    Comentario,
    Entrar,
    Assinar,
    /// Resultado da roleta ou da batalha, para o fluxo do painel.
    Aviso,
    /// Uma meta bateu ou chegou num prêmio.
    Meta,
    /// Alguém entrou no clube de fãs ou subiu de nível.
    Clube,
    /// Alguém subiu no nível de doador do TikTok.
    Doador,
    /// Terminou um giro, uma batalha, uma enquete, um leilão, ou o tempo da maratona.
    Roleta,
    Batalha,
    Enquete,
    Leilao,
    Maratona,
    /// Começou, acabou ou foi segurada uma contagem do Reset ou Salvar.
    Salvar,
    /// Um jogo da tela terminou.
    Jogo,
    /// Alguém subiu de nível nos pontos.
    Nivel,
    /// Pix, assinatura ou recompensa do LivePix.
    Pix,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Quando {
    #[default]
    Bater,
    Premio,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct MetaBatida {
    pub id: String,
    pub nome: String,
    pub alvo: u64,
    pub vezes: u64,
    pub quando: Quando,
}

/// De qual roleta ou enquete, e a posição do que saiu; -1 é empate.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Resultado {
    pub id: String,
    pub indice: i32,
}

/// Os selos que o TikTok põe ao lado do nome e que o app entende.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TipoDeSelo {
    /// O nível de quem manda presentes, que vale em qualquer live.
    #[default]
    Nivel,
    Clube,
}

/// Um selo do jeito que o TikTok mandou para aquela pessoa.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Selo {
    pub tipo: TipoDeSelo,
    pub nivel: u32,
    /// O que vem escrito: o número, ou o nome do time. Pode ser nada.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub texto: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
    /// Desenho por trás do selo, quando há.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub fundo: Option<String>,
    /// `#rrggbb` ou `#rrggbbaa`, como as páginas leem.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub cor: String,
}

fn zero(n: &u32) -> bool {
    *n == 0
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Evento {
    /// Combos (e curtidas seguidas) repetem o mesmo `id` com o total atualizado.
    pub id: String,
    pub tipo: Tipo,
    pub nome: String,
    pub usuario: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub texto: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub presente: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
    /// Total acumulado do combo.
    pub quantidade: u32,
    /// Quanto entrou desde a última mensagem deste `id`.
    pub soma: u32,
    /// Moedas do total acumulado.
    pub moedas: u64,
    /// O valor de um Pix, já escrito como a pessoa quer que apareça.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub valor: String,
    pub r#final: bool,
    pub hora: u64,
    pub teste: bool,
    /// Teste que já toca no painel: a fonte do OBS mostra sem som.
    #[serde(skip_serializing)]
    pub mudo: bool,
    /// Nível no clube de fãs; zero se não é membro ou o TikTok não disse.
    #[serde(skip_serializing_if = "zero")]
    pub clube: u32,
    /// Os selos do TikTok ao lado do nome.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub selos: Vec<Selo>,
    /// Nível novo de doador, quando é disso que o evento fala.
    #[serde(skip_serializing_if = "zero")]
    pub doador: u32,
    /// O nível de antes de subir, e o desenho que ele tinha.
    #[serde(skip_serializing_if = "zero")]
    pub antes: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selo_antes: Option<String>,
    /// Nível novo nos pontos do canal.
    #[serde(skip_serializing_if = "zero")]
    pub nivel: u32,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub titulo: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub cor_titulo: String,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub entrou: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub meta: Option<MetaBatida>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub resultado: Option<Resultado>,
    /// Só em testes: as cenas de combo que a prévia do painel já sorteou.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cenas: Option<std::collections::BTreeMap<String, String>>,
    #[serde(skip)]
    pub origem: Origem,
}

impl Evento {
    /// Numa assinatura a quantidade é de meses, não de assinaturas.
    pub fn quantidade_vista(&self) -> u32 {
        if self.tipo == Tipo::Pix { 1 } else { self.quantidade }
    }
}

/// Dados que servem às regras e não interessam às páginas.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Origem {
    pub presente_id: i64,
    /// O @ da pessoa: `usuario` é o número, que não muda.
    pub arroba: String,
    /// Como o TikTok classifica o presente, e a sequência de que ele faz parte.
    pub tipo_de_presente: i32,
    pub grupo: u64,
    pub seguidor: bool,
    pub assinante: bool,
    pub moderador: bool,
    /// Total de curtidas da sala, quando o TikTok informa.
    pub curtidas_da_sala: u64,
    /// Total de seguidores da conta, que vem junto de quem segue.
    pub seguidores_da_conta: u64,
    /// Nível do clube antes de subir.
    pub clube_antes: u32,
    /// Do LivePix: o que foi, quanto e em que moeda (vazia é real).
    pub pix: crate::livepix::De,
    pub centavos: u64,
    pub dinheiro: String,
    /// Quem mandou pagou a taxa, para o valor chegar inteiro.
    pub cobriu_taxa: bool,
}

/// Nome falado e escrito em português; o TikTok manda em inglês.
pub fn nome_do_presente(nome: &str) -> &str {
    match nome {
        "Rose" => "Rosa",
        "Ice Cream Cone" => "Sorvete",
        "Heart Me" => "Coração pra mim",
        "Finger Heart" => "Coração com os dedos",
        "Rosa" => "Rosa cor-de-rosa",
        "Friendship Necklace" => "Colar da amizade",
        "Doughnut" => "Rosquinha",
        "Cap" => "Boné",
        "Hat and Mustache" => "Chapéu e bigode",
        "Little Crown" => "Coroinha",
        "Paper Crane" => "Tsuru",
        "Confetti" => "Confete",
        "Hand Heart" => "Mãos de coração",
        "Mishka Bear" => "Urso Mishka",
        "Sunglasses" => "Óculos de sol",
        "Boxing Gloves" => "Luvas de boxe",
        "Money Gun" => "Pistola de dinheiro",
        "Gem Gun" => "Pistola de joias",
        "Swan" => "Cisne",
        "Train" => "Trem",
        "Galaxy" => "Galáxia",
        "Fireworks" => "Fogos",
        "Pumpkin Carriage" => "Carruagem",
        "Star of Red Carpet" => "Estrela do tapete",
        "Cooper Flies Home" => "Cooper volta para casa",
        "Whale Diving" => "Mergulho da baleia",
        "Motorcycle" => "Moto",
        "Meteor Shower" => "Chuva de meteoros",
        "Private Jet" => "Jato",
        "Sports Car" => "Carro esportivo",
        "Unicorn Fantasy" => "Unicórnio",
        "Wolf" => "Lobo",
        "Star Throne" => "Trono de estrelas",
        "Interstellar" => "Interestelar",
        "Fly Love" => "Voo do amor",
        "TikTok Shuttle" => "Ônibus espacial",
        "Castle Fantasy" => "Castelo",
        "Phoenix" => "Fênix",
        "Dragon Flame" => "Dragão",
        "Lion" => "Leão",
        "Leon and Lion" => "Leon e o leão",
        "Thunder Falcon" => "Falcão do trovão",
        "Pegasus" => "Pégaso",
        "TikTok Universe" => "Universo TikTok",
        outro => outro,
    }
}
