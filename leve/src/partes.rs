//! As peças da janela: botões, cartões, faixas de abas e o jeito de se mexerem.

use std::time::Duration;

use gpui::{
    Animation, AnimationExt, AnyElement, AnyView, App, AppContext, BoxShadow, ClickEvent, Context,
    Div, ElementId, FontWeight, Hsla, IntoElement, ParentElement, Render, SharedString,
    SpringAnimation, SpringConfig, Stateful, Styled, Window, div, ease_out_quint, point,
    prelude::*, px, relative,
};

use crate::cores::{Cores, mistura};
use crate::icones::icone;

pub const MEDIO: FontWeight = FontWeight(500.);
pub const FORTE: FontWeight = FontWeight(600.);

/// Rápida e sem balançar, para o que muda de lugar ou de cor.
pub fn mola() -> SpringConfig {
    SpringConfig::new(420., 38., 1.)
}

/// Com um pouco de quique, para o que aparece.
pub fn quique() -> SpringConfig {
    SpringConfig::new(520., 24., 1.)
}

pub fn numero(n: u64) -> String {
    let mut texto = n.to_string();
    let mut fim = texto.len();
    while fim > 3 {
        fim -= 3;
        texto.insert(fim, '.');
    }
    texto
}

pub fn cartao(c: &Cores) -> Div {
    div()
        .bg(c.sup)
        .border_1()
        .border_color(c.linha)
        .rounded(px(12.))
}

pub fn sombra(c: &Cores, forca: f32) -> Vec<BoxShadow> {
    let cor = gpui::black().opacity(if c.escuro { 0.5 } else { 0.16 } * forca);
    vec![BoxShadow {
        color: cor,
        offset: point(px(0.), px(6. * forca)),
        blur_radius: px(22. * forca),
        spread_radius: px(0.),
        inset: false,
    }]
}

pub fn titulo(c: &Cores, texto: impl Into<SharedString>) -> Div {
    div()
        .text_size(px(12.5))
        .font_weight(FORTE)
        .text_color(c.suave)
        .child(texto.into())
}

/// Aparece subindo um pouco, uma vez só para cada `id`.
pub fn surge<E: Styled + IntoElement + 'static>(e: E, id: impl Into<ElementId>, ms: u64) -> AnyElement {
    let anima = Animation::new(Duration::from_millis(ms)).with_easing(ease_out_quint());
    e.with_animation(id, anima, |e, t| e.opacity(t).mt(px(8. * (1. - t))))
        .into_any_element()
}

/// O nome que aparece ao parar o mouse em cima de um botão só com ícone.
struct Dica {
    texto: SharedString,
    c: Cores,
}

impl Render for Dica {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        let c = &self.c;
        div()
            .m(px(6.))
            .px(px(9.))
            .py(px(5.))
            .rounded(px(7.))
            .bg(c.texto)
            .text_color(c.fundo)
            .font_family("Onest")
            .text_size(px(12.))
            .font_weight(MEDIO)
            .child(self.texto.clone())
    }
}

pub type AbreDica = Box<dyn Fn(&mut Window, &mut App) -> AnyView>;

pub fn dica(c: &Cores, texto: impl Into<SharedString>) -> AbreDica {
    let (texto, c) = (texto.into(), *c);
    Box::new(move |_, cx| cx.new(|_| Dica { texto: texto.clone(), c }).into())
}

type AoTocar = dyn Fn(&ClickEvent, &mut Window, &mut App);

/// Um botão só com ícone. `texto` é a dica.
pub fn so_icone(
    c: &Cores,
    id: impl Into<ElementId>,
    nome: &str,
    texto: impl Into<SharedString>,
    ao: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> Stateful<Div> {
    let (passa, forte) = (c.passa, c.linha);
    div()
        .id(id)
        .flex()
        .flex_none()
        .items_center()
        .justify_center()
        .size(px(30.))
        .rounded(px(8.))
        .cursor_pointer()
        .hover(move |e| e.bg(passa))
        .active(move |e| e.bg(forte))
        .tooltip(dica(c, texto))
        .on_click(ao)
        .child(icone(nome, 17., c.suave))
}

#[derive(Clone, Copy, PartialEq)]
pub enum Jeito {
    Comum,
    /// Na cor do painel.
    Principal,
    /// Encerra ou recusa.
    Perigo,
}

/// Um botão com texto, e ícone se houver.
pub fn botao(
    c: &Cores,
    id: impl Into<ElementId>,
    nome: &str,
    texto: impl Into<SharedString>,
    jeito: Jeito,
    ao: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> Stateful<Div> {
    let (fundo, borda, letra) = match jeito {
        Jeito::Comum => (c.sup, c.forte, c.texto),
        Jeito::Principal => (c.cor, c.cor, c.na),
        Jeito::Perigo => (c.sup, c.vivo, c.vivo),
    };
    let em_cima = match jeito {
        Jeito::Comum => c.passa,
        Jeito::Principal => mistura(c.cor, c.fundo, 0.14),
        Jeito::Perigo => mistura(c.sup, c.vivo, 0.09),
    };
    let apertado = mistura(em_cima, c.texto, 0.1);
    div()
        .id(id)
        .flex()
        .items_center()
        .justify_center()
        .gap(px(6.))
        .min_w_0()
        .h(px(34.))
        .px(px(11.))
        .rounded(px(9.))
        .border_1()
        .border_color(borda)
        .bg(fundo)
        .text_color(letra)
        .text_size(px(13.))
        .font_weight(MEDIO)
        .cursor_pointer()
        .hover(move |e| e.bg(em_cima))
        .active(move |e| e.bg(apertado))
        .on_click(ao)
        .when(!nome.is_empty(), |e| e.child(icone(nome, 15., letra)))
        .child(div().min_w_0().truncate().child(texto.into()))
}

/// O que se liga e desliga: a cor vai e volta com mola.
pub fn chave(
    c: &Cores,
    id: impl Into<ElementId>,
    ligado: bool,
    cor: Hsla,
    base: Stateful<Div>,
    dentro: impl FnOnce(Div, Hsla) -> Div,
) -> AnyElement {
    let c = *c;
    let cheio = if cor == c.vivo { gpui::white() } else { c.na };
    let animacao = SpringAnimation::new(mola()).to(if ligado { 1. } else { 0. });
    let em_cima = if ligado { mistura(cor, c.fundo, 0.14) } else { c.passa };
    let letra = if ligado { cheio } else { c.texto };
    base.child(dentro(div(), letra))
        .border_1()
        .rounded(px(10.))
        .cursor_pointer()
        .hover(move |e| e.bg(em_cima))
        .with_spring(id, animacao, move |e, t: f32| {
            e.bg(mistura(c.sup, cor, t))
                .border_color(mistura(c.forte, cor, t))
        })
        .into_any_element()
}

/// Uma faixa de abas com a pastilha que desliza até a escolhida.
pub fn faixa(
    c: &Cores,
    id: &'static str,
    qual: usize,
    altura: f32,
    abas: Vec<AnyElement>,
) -> Div {
    let n = abas.len().max(1) as f32;
    let (sup, brilho) = (c.sup, sombra(c, 0.25));
    let animacao = SpringAnimation::new(mola()).to(qual as f32 / n);
    div()
        .flex_none()
        .p(px(3.))
        .rounded(px(11.))
        .bg(c.passa)
        .child(
            div()
                .relative()
                .flex()
                .h(px(altura))
                .child(
                    div()
                        .absolute()
                        .top_0()
                        .h_full()
                        .w(relative(1. / n))
                        .rounded(px(8.5))
                        .bg(sup)
                        .shadow(brilho)
                        .with_spring(id, animacao, |e, x: f32| e.left(relative(x))),
                )
                .children(abas),
        )
}

/// Uma aba da faixa.
pub fn aba(
    c: &Cores,
    id: impl Into<ElementId>,
    escolhida: bool,
    ao: Box<AoTocar>,
) -> Stateful<Div> {
    let texto = c.texto;
    div()
        .id(id)
        .relative()
        .flex_1()
        .min_w_0()
        .h_full()
        .flex()
        .items_center()
        .justify_center()
        .font_weight(MEDIO)
        .text_color(if escolhida { c.texto } else { c.suave })
        .cursor_pointer()
        .hover(move |e| e.text_color(texto))
        .on_click(ao)
}

/// Quantos há, numa bolinha.
pub fn bolinha(c: &Cores, id: impl Into<ElementId>, quantos: usize) -> AnyElement {
    if quantos == 0 {
        return div().into_any_element();
    }
    let animacao = SpringAnimation::new(quique()).to(1.).from(0.4);
    div()
        .flex()
        .items_center()
        .justify_center()
        .h(px(16.))
        .px(px(4.5))
        .rounded(px(8.))
        .bg(c.cor)
        .text_color(c.na)
        .text_size(px(10.5))
        .font_weight(FORTE)
        .child(quantos.to_string())
        .with_spring(id, animacao, |e, t: f32| {
            e.opacity(t.clamp(0., 1.)).min_w(px(16. * t))
        })
        .into_any_element()
}
