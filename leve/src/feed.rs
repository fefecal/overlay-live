//! As listas: quem falta agradecer, o chat, os presentes e quem chegou.

use std::time::Duration;

use gpui::{
    Animation, AnimationExt, AnyElement, Context, IntoElement, ListOffset, MouseButton,
    ObjectFit, ParentElement, Pixels, Point, SpringAnimation, Styled, StyledImage, div,
    ease_out_quint, img, list, prelude::*, px, rgb,
};
use serde_json::json;

use crate::cores::{cor_do_selo, mistura};
use crate::dados::{Linha, Selo};
use crate::icones::icone;
use crate::partes::{FORTE, Jeito, aba, bolinha, botao, cartao, faixa, numero, quique, so_icone, sombra};
use crate::tela::{Faz, ItemDoMenu, LISTAS, Menu, NOVA, Qual, Tela};

fn nada(qual: Qual) -> &'static str {
    match qual {
        Qual::Agradecer => "Ninguém esperando.",
        Qual::Chat => "Os comentários aparecem aqui.",
        Qual::Presentes => "Os presentes aparecem aqui.",
        Qual::Chegando => "Quem segue, assina ou compartilha aparece aqui.",
    }
}

impl Tela {
    fn posicao(qual: Qual) -> usize {
        LISTAS.iter().position(|l| *l == qual).unwrap_or(0)
    }

    /// Um cartão com a lista. `titulo` é quando há mais de uma à vista.
    pub fn lista(&self, qual: Qual, titulo: bool, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let guardada = &self.listas[Self::posicao(qual)];
        let linhas = qual.em(&self.d);
        let divide = matches!(qual, Qual::Presentes | Qual::Chegando);
        let cabeca = match (titulo, divide) {
            (false, _) => None,
            (true, true) => Some(self.par_de_listas(cx)),
            (true, false) => {
                let (nome, ic) = match qual {
                    Qual::Agradecer => ("Falta agradecer", "certo"),
                    _ => ("Chat", "comentario"),
                };
                let quantos = if qual == Qual::Agradecer { linhas.len() } else { 0 };
                Some(
                    div()
                        .flex()
                        .items_center()
                        .gap(px(7.))
                        .px(px(11.))
                        .pt(px(9.))
                        .pb(px(3.))
                        .child(icone(ic, 15., c.suave))
                        .child(div().font_weight(FORTE).child(nome))
                        .child(bolinha(&c, nome, quantos))
                        .into_any_element(),
                )
            }
        };
        let corpo = if linhas.is_empty() {
            let vazio = div().flex_1().flex().items_center().justify_center().p(px(16.));
            vazio.text_color(c.suave).child(nada(qual)).into_any_element()
        } else {
            let linha = cx.processor(move |tela: &mut Self, i: usize, _, cx| tela.linha(qual, i, cx));
            list(guardada.estado.clone(), linha).flex_1().min_h_0().py(px(3.)).into_any_element()
        };
        let novas = (guardada.novas > 0).then(|| {
            let nome = match guardada.novas {
                1 => "1 nova".to_owned(),
                n => format!("{n} novas"),
            };
            let i = Self::posicao(qual);
            let subir = cx.listener(move |tela, _, _, cx| {
                tela.listas[i].novas = 0;
                tela.listas[i].estado.scroll_to(ListOffset::default());
                cx.notify();
            });
            let pilula = botao(&c, ("novas", i), "cima", nome, Jeito::Principal, subir);
            let pilula = pilula.h(px(28.)).rounded(px(14.)).shadow(sombra(&c, 0.6));
            let sobe = SpringAnimation::new(quique()).to(1.).from(0.);
            div()
                .absolute()
                .left_0()
                .right_0()
                .flex()
                .justify_center()
                .child(pilula)
                .with_spring(("novas-sobe", i), sobe, |e, t: f32| {
                    e.opacity(t.clamp(0., 1.)).bottom(px(8. * t))
                })
        });
        // Quem falta agradecer só ocupa o que precisa, para sobrar para o chat.
        let pouco = titulo && qual == Qual::Agradecer;
        let altura = 34. + 48. * linhas.len().clamp(1, 3) as f32;
        cartao(&c)
            .relative()
            .flex()
            .flex_col()
            .overflow_hidden()
            .min_h(px(if titulo && !pouco && !self.larga { 148. } else { 0. }))
            .map(|e| match pouco {
                true => e.flex_none().h(px(if self.larga { altura.max(200.) } else { altura.min(148.) })),
                false => e.flex_1().when(titulo && qual == Qual::Chat, |e| e.flex_grow(1.7)),
            })
            .children(cabeca)
            .child(corpo)
            .children(novas)
            .into_any_element()
    }

    /// Presentes e quem chegou dividem o mesmo cartão.
    fn par_de_listas(&self, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let dois = [(Qual::Presentes, "Presentes"), (Qual::Chegando, "Chegaram")];
        let qual = dois.iter().position(|(q, _)| *q == self.par).unwrap_or(0);
        let abas = dois.map(|(q, nome)| {
            let ao = cx.listener(move |tela, _, _, cx| {
                tela.par = q;
                cx.notify();
            });
            aba(&c, ("par", q as usize), q == self.par, Box::new(ao))
                .text_size(px(12.5))
                .child(nome)
                .into_any_element()
        });
        div()
            .px(px(8.))
            .pt(px(8.))
            .pb(px(2.))
            .child(faixa(&c, "par", qual, 26., abas.into()))
            .into_any_element()
    }

    /// A foto ou o presente, redonda ou solta.
    pub fn imagem(&mut self, endereco: &str, nome: &str, lado: f32, redonda: bool) -> AnyElement {
        let c = self.c;
        let raio = if redonda { lado / 2. } else { 6. };
        if let Some(pronta) = self.imagens.ver(endereco) {
            let imagem = img(pronta).size(px(lado)).flex_none().rounded(px(raio));
            let jeito = if redonda { ObjectFit::Cover } else { ObjectFit::Contain };
            let chega = Animation::new(Duration::from_millis(220));
            let id = gpui::SharedString::from(format!("{endereco}{nome}"));
            return imagem
                .object_fit(jeito)
                .with_animation(id, chega, |e, t| e.opacity(t))
                .into_any_element();
        }
        let dentro = match nome.chars().find(|c| c.is_alphanumeric()) {
            Some(letra) if redonda => letra.to_uppercase().to_string().into_any_element(),
            _ => icone(if redonda { "usuarios" } else { "presentes" }, lado * 0.55, c.suave).into_any_element(),
        };
        div()
            .flex_none()
            .flex()
            .items_center()
            .justify_center()
            .size(px(lado))
            .rounded(px(raio))
            .bg(c.passa)
            .text_color(c.suave)
            .font_weight(FORTE)
            .child(dentro)
            .into_any_element()
    }

    /// Um selo do TikTok, como aparece no chat de lá.
    fn selo(&mut self, s: &Selo) -> AnyElement {
        let (clube, branco) = (s.tipo == "clube", rgb(0xffffff).into());
        let desenho = match self.imagens.ver(&s.imagem) {
            Some(pronta) => img(pronta).size(px(13.)).flex_none().object_fit(ObjectFit::Contain).into_any_element(),
            None => icone(if clube { "coracao" } else { "estrela" }, 11., branco).into_any_element(),
        };
        // No clube, o texto é o nome do time; sem nome, o desenho já diz o nível.
        let escrito = match s.texto.as_str() {
            "" if clube && !s.imagem.is_empty() => String::new(),
            "" => s.nivel.to_string(),
            texto => texto.to_owned(),
        };
        div()
            .flex_none()
            .flex()
            .items_center()
            .gap(px(3.))
            .h(px(16.))
            .px(px(4.))
            .rounded(px(4.))
            .bg(cor_do_selo(&s.cor, clube))
            .text_color(branco)
            .text_size(px(10.5))
            .font_weight(FORTE)
            .child(desenho)
            .when(!escrito.is_empty(), |e| e.child(div().max_w(px(72.)).truncate().child(escrito)))
            .into_any_element()
    }

    fn linha(&mut self, qual: Qual, i: usize, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let Some(l) = qual.em(&self.d).get(i).cloned() else {
            return div().into_any_element();
        };
        let grande = l.moedas >= 1_000 && matches!(qual, Qual::Presentes | Qual::Agradecer);
        let presente = matches!(qual, Qual::Presentes | Qual::Agradecer);
        let imagem = self.imagem(&l.imagem, &l.nome, 30., !presente);
        let selos: Vec<AnyElement> = l.selos.iter().map(|s| self.selo(s)).collect();
        let fundo = if grande { mistura(c.sup, c.ouro, 0.11) } else { c.sup };
        let passa = mistura(fundo, c.texto, 0.045);
        // Comentário é para ler inteiro; no resto, uma linha basta.
        let que = div().text_color(if qual == Qual::Chat { c.texto } else { c.suave });
        let texto = div()
            .flex_1()
            .min_w_0()
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(4.))
                    .font_weight(FORTE)
                    .when(qual == Qual::Chat, |e| e.text_size(px(12.)).text_color(c.suave).line_height(px(16.)))
                    .children(selos)
                    .child(div().flex_1().min_w_0().truncate().child(l.nome.clone())),
            )
            .child(if qual == Qual::Chat { que } else { que.truncate() }.child(l.que.clone()));
        let lado = match qual {
            Qual::Presentes => div().flex_none().font_weight(FORTE).text_color(c.ouro).child(numero(l.moedas)),
            Qual::Agradecer => div().flex_none().text_size(px(11.5)).text_color(c.suave).child(l.lado.clone()),
            _ => div(),
        };
        let id = l.id.clone();
        let certo = (qual == Qual::Agradecer).then(|| {
            let ja = cx.listener(move |tela, _, _, cx| {
                cx.stop_propagation();
                tela.acao("agradecer", json!({"id": id}));
            });
            so_icone(&c, "ja", "certo", "Já agradeci", ja).border_1().border_color(c.forte)
        });
        let grupo = gpui::SharedString::from(format!("g{}{}", qual as usize, l.id));
        let mais = {
            let l = l.clone();
            let abrir = cx.listener(move |tela, clique: &gpui::ClickEvent, _, cx| {
                tela.abrir_menu(qual, &l, clique.position(), cx);
            });
            so_icone(&c, "mais", "menu", "Mais opções", abrir)
                .size(px(24.))
                .opacity(0.)
                .group_hover(grupo.clone(), |e| e.opacity(1.))
        };
        let chave = gpui::SharedString::from(l.id.clone());
        let entrou = self.entraram.get(&l.id).filter(|quando| quando.elapsed() < NOVA);
        let nova = entrou.is_some();
        let base = div()
            .id(chave.clone())
            .group(grupo)
            .mx(px(5.))
            .px(px(7.))
            .py(px(6.))
            .rounded(px(9.))
            .flex()
            .gap(px(9.))
            .map(|e| if qual == Qual::Chat { e.items_start() } else { e.items_center() })
            .bg(fundo)
            .hover(move |e| e.bg(passa))
            .on_mouse_down(MouseButton::Right, cx.listener(move |tela, clique: &gpui::MouseDownEvent, _, cx| {
                tela.abrir_menu(qual, &l, clique.position, cx);
            }))
            .child(imagem)
            .child(texto)
            .child(mais)
            .child(lado)
            .children(certo);
        if !nova {
            return div().child(base).into_any_element();
        }
        // Entra vindo de cima e o realce apaga devagar, uma vez só.
        let realce = mistura(fundo, c.cor, 0.2);
        let entra = Animation::new(NOVA).with_max_fps(60.);
        let suave = ease_out_quint();
        let base = base.with_animation(chave, entra, move |e, t| {
            let chega = suave((t * 4.).min(1.));
            e.opacity(chega)
                .mt(px(-14. * (1. - chega)))
                .bg(mistura(realce, fundo, (t - 0.3) / 0.7))
        });
        div().child(base).into_any_element()
    }

    fn abrir_menu(&mut self, qual: Qual, l: &Linha, onde: Point<Pixels>, cx: &mut Context<Self>) {
        let mut itens = Vec::new();
        let mut por = |nome: &str, icone, faz| {
            itens.push(ItemDoMenu { nome: nome.to_owned().into(), icone, perigo: false, faz });
        };
        if qual == Qual::Agradecer {
            por("Já agradeci", "certo", Faz::Acao("agradecer", json!({"id": l.id})));
        }
        por("Copiar o nome", "copiar", Faz::Copiar(l.nome.clone(), "Nome copiado."));
        if qual == Qual::Chat {
            por("Copiar o comentário", "comentario", Faz::Copiar(l.que.clone(), "Comentário copiado."));
        }
        if matches!(qual, Qual::Presentes | Qual::Agradecer) {
            por("Mudar a animação dos presentes", "presentes", Faz::Painel("presentes"));
        }
        if let Some(pontos) = self.d.pontos.as_ref().filter(|_| !l.usuario.is_empty()) {
            let dito = format!("{} ganhou 100 {pontos}.", l.nome).into();
            let dados = json!({"usuario": l.usuario, "quanto": 100});
            por(&format!("Dar 100 {pontos}"), "pontos", Faz::Pontos(dados, dito));
            por("Ver em Pontos e níveis", "usuarios", Faz::Painel("pontos"));
        }
        self.menu = Some(Menu { onde, titulo: l.nome.clone().into(), itens });
        cx.notify();
    }
}
