//! As cores de `paginas/painel.css`, no claro e no escuro.

use gpui::{Hsla, Rgba, rgb};

#[derive(Clone, Copy)]
pub struct Cores {
    pub escuro: bool,
    pub fundo: Hsla,
    pub chao: Hsla,
    pub sup: Hsla,
    pub linha: Hsla,
    pub forte: Hsla,
    pub texto: Hsla,
    pub suave: Hsla,
    /// Debaixo do mouse e nas faixas de abas.
    pub passa: Hsla,
    pub vivo: Hsla,
    pub ouro: Hsla,
    /// A cor que a pessoa escolheu e a letra por cima dela.
    pub cor: Hsla,
    pub na: Hsla,
}

impl Cores {
    pub fn de(escuro: bool, nome: &str) -> Self {
        let (claro, no_escuro, na) = match nome {
            "verde" => (0x0b7a55, 0x5bd3a4, 0x062318),
            "ambar" => (0x9a5b00, 0xf2b24a, 0x2a1800),
            "rubi" => (0xb8234a, 0xff8fab, 0x3a0716),
            "grafite" => (0x2b313d, 0xe3e7ef, 0x14161b),
            _ => (0x2453d6, 0x8fb0ff, 0x0c1530),
        };
        let c = |n: u32| Hsla::from(rgb(n));
        if escuro {
            Self {
                escuro,
                fundo: c(0x14161b),
                chao: c(0x0f1115),
                sup: c(0x1b1e25),
                linha: c(0x2a2f39),
                forte: c(0x414857),
                texto: c(0xeef0f4),
                suave: c(0xa0a8b8),
                passa: c(0x252a33),
                vivo: c(0xff6163),
                ouro: c(0xffcc4d),
                cor: c(no_escuro),
                na: c(na),
            }
        } else {
            Self {
                escuro,
                fundo: c(0xffffff),
                chao: c(0xf5f6f8),
                sup: c(0xffffff),
                linha: c(0xe2e5eb),
                forte: c(0xc9ced8),
                texto: c(0x14171e),
                suave: c(0x586173),
                passa: c(0xeceef2),
                vivo: c(0xd92d2f),
                ouro: c(0x9a5b00),
                cor: c(claro),
                na: c(0xffffff),
            }
        }
    }
}

/// O fundo de um selo do TikTok, por cima do escuro do chat de lá.
pub fn cor_do_selo(codigo: &str, clube: bool) -> Hsla {
    let reserva = if clube { 0x8f3a2c } else { 0x3566c9 };
    let n = codigo.strip_prefix('#').unwrap_or_default();
    let (cor, forca) = match (n.len(), u32::from_str_radix(n, 16)) {
        (6, Ok(cor)) => (cor, 1.),
        (8, Ok(cor)) => (cor >> 8, (cor & 0xff) as f32 / 255.),
        _ => (reserva, 1.),
    };
    mistura(rgb(0x15161d).into(), rgb(cor).into(), forca)
}

/// O caminho de uma cor a outra; `t` vai de 0 a 1.
pub fn mistura(a: Hsla, b: Hsla, t: f32) -> Hsla {
    let (a, b, t) = (Rgba::from(a), Rgba::from(b), t.clamp(0., 1.));
    let entre = |a: f32, b: f32| a + (b - a) * t;
    Rgba {
        r: entre(a.r, b.r),
        g: entre(a.g, b.g),
        b: entre(a.b, b.b),
        a: entre(a.a, b.a),
    }
    .into()
}

/// Uma cor `#rrggbb` escolhida pela pessoa.
pub fn da_pessoa(texto: &str) -> Option<Hsla> {
    let n = u32::from_str_radix(texto.strip_prefix('#')?, 16).ok()?;
    (texto.len() == 7).then(|| rgb(n).into())
}
