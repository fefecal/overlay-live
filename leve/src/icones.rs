//! Os ícones do painel, do mesmo arquivo que ele usa.

use std::collections::HashMap;
use std::sync::LazyLock;

use gpui::{Hsla, Styled, Svg, px, svg};

const DO_PAINEL: &str = include_str!("../../paginas/icones.js");

/// O que só esta janela usa.
const DAQUI: &str = r##"
alfinete: "<path d='M9 3.5h6l-.8 6 3 3.2v1.8H6.8v-1.8l3-3.2zM12 14.5V21'/>",
tirinha: "<path d='M5 12h14'/>",
"##;

static PRONTOS: LazyLock<HashMap<&'static str, &'static [u8]>> = LazyLock::new(|| {
    let linhas = DO_PAINEL.lines().chain(DAQUI.lines()).filter_map(|linha| {
        let (nome, resto) = linha.trim().split_once(": \"")?;
        let dentro = resto.strip_suffix("\",")?.replace("\\\"", "\"");
        let svg = format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" \
             stroke=\"black\" stroke-width=\"1.9\" stroke-linecap=\"round\" \
             stroke-linejoin=\"round\">{dentro}</svg>"
        );
        Some((nome, &*svg.into_bytes().leak()))
    });
    linhas.collect()
});

pub fn icone(nome: &str, lado: f32, cor: Hsla) -> Svg {
    let desenho = PRONTOS.get(nome).copied().unwrap_or_default();
    svg().data(desenho).size(px(lado)).flex_none().text_color(cor)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn os_icones_da_janela_existem_no_painel() {
        for nome in crate::ICONES_USADOS {
            assert!(PRONTOS.contains_key(nome), "{nome}");
        }
    }
}
