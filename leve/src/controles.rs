//! Os controles da live: o que se solta, o que está no ar e o que aparece na
//! tela. É a coluna da direita do Ao vivo.

use gpui::{
    AnyElement, AnimationExt, Context, IntoElement, ParentElement, SharedString, SpringAnimation,
    Styled, Window, div, prelude::*, px, relative,
};
use serde_json::{Value, json};

use crate::cores::{da_pessoa, mistura};
use crate::dados::{Escolha, Marcavel, Solta};
use crate::icones::icone;
use crate::partes::{
    FORTE, Jeito, MEDIO, aba, bolinha, botao, cartao, chave, faixa, mola, quique, so_icone, surge,
    titulo,
};
use crate::tela::{Depois, Faz, Grupo, ItemDoMenu, Menu, Tela};

const GRUPOS: [(Grupo, &str); 3] = [
    (Grupo::Soltar, "Soltar"),
    (Grupo::NoAr, "No ar"),
    (Grupo::Tela, "Tela e voz"),
];

fn icone_de(id: &str) -> &'static str {
    match id {
        "chuva" => "pontos",
        "roleta" => "roleta",
        "enquete" => "enquete",
        "batalha" => "batalha",
        "leilao" => "estrela",
        "jogo" => "jogos",
        "musica" => "musica",
        _ => "relogio",
    }
}

/// O que encerra vai em vermelho.
fn jeito_de(acao: &str) -> Jeito {
    match acao {
        "enquete_fim" | "enquete_tirar" | "maratona_finalizar" | "batalha_fim" | "leilao_fim" | "jogo_parar" => Jeito::Perigo,
        _ => Jeito::Comum,
    }
}

impl Tela {
    fn soltar(&mut self, nome: &str, escolha: &Escolha, cx: &mut Context<Self>) {
        // Os jogos têm um overlay cada; a escolha é que diz qual.
        let nome = if escolha.acao == "jogo_abrir" { &escolha.nome } else { nome };
        let depois = match escolha.visto {
            true => Depois::Nada,
            false => Depois::Dizer(
                format!("{nome} começou, mas a live não vê: falta pôr esse overlay pela Galeria.").into(),
            ),
        };
        self.acao_e(&escolha.acao, escolha.dados.clone(), depois);
        self.aberto = None;
        cx.notify();
    }

    fn tocou_em(&mut self, id: &str, cx: &mut Context<Self>) {
        let Some(s) = self.d.soltas.iter().find(|s| s.id == id).cloned() else {
            return;
        };
        match s.escolhas.as_slice() {
            [] if s.no_ar.is_some() => {}
            [] => {
                let falta = format!("{}.", s.falta.trim_end_matches('.'));
                self.avisar(falta, false, cx);
            }
            [uma] if s.no_ar.is_none() => self.soltar(&s.nome, uma, cx),
            _ => {
                let era = self.aberto.as_deref() == Some(id);
                self.aberto = (!era).then(|| id.to_owned());
            }
        }
        cx.notify();
    }

    pub fn controles(&mut self, window: &mut Window, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let qual = GRUPOS.iter().position(|(g, _)| *g == self.grupo).unwrap_or(0);
        let rodando = self.d.rodando();
        let abas = GRUPOS.map(|(g, nome)| {
            let ao = cx.listener(move |tela, _, window, cx| {
                window.focus(&tela.foco, cx);
                tela.grupo = g;
                cx.notify();
            });
            aba(&c, nome, g == self.grupo, Box::new(ao))
                .gap(px(5.))
                .text_size(px(12.5))
                .child(nome)
                .child(bolinha(&c, (nome, 1usize), if g == Grupo::NoAr { rodando } else { 0 }))
                .into_any_element()
        });
        let faixa = faixa(&c, "grupos", qual, 30., abas.into());
        let dentro = match self.grupo {
            Grupo::Soltar => self.grupo_soltar(cx),
            Grupo::NoAr => self.grupo_no_ar(cx),
            Grupo::Tela => self.grupo_tela(window, cx),
        };
        div()
            .flex()
            .flex_col()
            .flex_1()
            .min_h_0()
            .gap(px(8.))
            .children(self.pedidos_de_musica(3, cx))
            .child(faixa)
            .child(
                div()
                    .id(("rola", qual))
                    .flex_1()
                    .min_h_0()
                    .overflow_y_scroll()
                    .child(surge(
                        div().flex().flex_col().gap(px(8.)).pb(px(4.)).children(dentro),
                        ("grupo", qual),
                        260,
                    )),
            )
            .into_any_element()
    }

    fn secao(&self, nome: &'static str, dentro: AnyElement) -> AnyElement {
        let c = &self.c;
        cartao(c)
            .p(px(11.))
            .flex()
            .flex_col()
            .gap(px(8.))
            .child(titulo(c, nome))
            .child(dentro)
            .into_any_element()
    }

    /// Dois por fileira, do mesmo tamanho.
    fn grade(itens: Vec<AnyElement>) -> gpui::Div {
        div().flex().flex_wrap().mx(px(-3.)).my(px(-3.)).children(
            itens.into_iter().map(|i| div().w(relative(0.5)).p(px(3.)).child(i)),
        )
    }

    fn grupo_soltar(&self, cx: &mut Context<Self>) -> Vec<AnyElement> {
        let c = self.c;
        let mut fileiras = div().flex().flex_col().gap(px(6.));
        for par in self.d.soltas.chunks(2) {
            let botoes = par.iter().map(|s| self.botao_de_soltar(s, cx)).collect::<Vec<_>>();
            let falta = (par.len() == 1).then(|| div().flex_1());
            fileiras = fileiras.child(div().flex().gap(px(6.)).children(botoes).children(falta));
            // As escolhas abrem logo abaixo da fileira tocada.
            if let Some(s) = par.iter().find(|s| self.aberto.as_ref() == Some(&s.id)) {
                fileiras = fileiras.child(self.escolhas(s, cx));
            }
        }
        let mesa = self.d.mesa.iter().enumerate().map(|(i, b)| {
            let cor = da_pessoa(&b.cor).unwrap_or(c.cor);
            let (id, fundo) = (b.id.clone(), mistura(c.sup, cor, if c.escuro { 0.2 } else { 0.1 }));
            let (passa, aperta) = (mistura(c.sup, cor, 0.26), mistura(c.sup, cor, 0.42));
            div()
                .id(("som", i))
                .flex()
                .items_center()
                .gap(px(7.))
                .h(px(38.))
                .px(px(10.))
                .rounded(px(10.))
                .bg(fundo)
                .border_1()
                .border_color(mistura(c.linha, cor, 0.5))
                .font_weight(MEDIO)
                .cursor_pointer()
                .hover(move |e| e.bg(passa))
                .active(move |e| e.bg(aperta))
                .on_click(cx.listener(move |tela, _, _, _| tela.acao("mesa", json!({"id": id}))))
                .child(div().flex_none().size(px(8.)).rounded_full().bg(cor))
                .child(div().min_w_0().truncate().child(b.nome.clone()))
                .into_any_element()
        });
        let mesa = mesa.collect::<Vec<_>>();
        let mesa = match mesa.is_empty() {
            true => div()
                .text_color(c.suave)
                .child("Os sons que você puser na mesa, em Sons, aparecem aqui.")
                .into_any_element(),
            false => Self::grade(mesa).into_any_element(),
        };
        vec![fileiras.into_any_element(), self.secao("Mesa de som", mesa)]
    }

    fn botao_de_soltar(&self, s: &Solta, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let aberto = self.aberto.as_ref() == Some(&s.id);
        let no_ar = s.no_ar.is_some();
        let sub = s.no_ar.clone().unwrap_or_else(|| s.sub.clone());
        let id = s.id.clone();
        let base = div()
            .id(SharedString::from(s.id.clone()))
            .flex_1()
            .min_w_0()
            .on_click(cx.listener(move |tela, _, _, cx| tela.tocou_em(&id, cx)));
        let (borda, nome, ic) = (aberto && !no_ar, s.nome.clone(), icone_de(&s.id));
        let botao = chave(&c, SharedString::from(format!("s{}", s.id)), no_ar, c.cor, base, move |e, letra| {
            e.h(px(48.))
                .px(px(11.))
                .flex()
                .items_center()
                .gap(px(9.))
                .text_color(letra)
                .child(icone(ic, 18., if no_ar { letra } else { c.cor }))
                .child(
                    div()
                        .min_w_0()
                        .child(div().truncate().font_weight(FORTE).child(nome))
                        .when(!sub.is_empty(), |e| {
                            let cor = if no_ar { letra } else { c.suave };
                            e.child(div().truncate().text_size(px(11.)).line_height(px(14.)).text_color(cor).child(sub))
                        }),
                )
        });
        div()
            .flex_1()
            .min_w_0()
            .flex()
            .rounded(px(12.))
            .border_1()
            .border_color(if borda { c.cor } else { gpui::transparent_black() })
            .child(botao)
            .into_any_element()
    }

    /// As opções de um item. No ar, são os controles dele.
    fn escolhas(&self, s: &Solta, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let caixa = div()
            .p(px(8.))
            .rounded(px(11.))
            .bg(c.passa)
            .child(self.botoes_das_escolhas(s, "e", cx));
        surge(caixa, SharedString::from(format!("abre{}", s.id)), 240)
    }

    fn botoes_das_escolhas(&self, s: &Solta, onde: &str, cx: &mut Context<Self>) -> gpui::Div {
        let c = self.c;
        let itens = s.escolhas.iter().enumerate().map(|(i, e)| {
            let (nome, escolha) = (s.nome.clone(), e.clone());
            let id = SharedString::from(format!("{onde}{}{i}", s.id));
            let ao = cx.listener(move |tela, _, _, cx| tela.soltar(&nome, &escolha, cx));
            botao(&c, id, "", e.nome.clone(), jeito_de(&e.acao), ao).into_any_element()
        });
        Self::grade(itens.collect())
    }

    fn grupo_no_ar(&mut self, cx: &mut Context<Self>) -> Vec<AnyElement> {
        let c = self.c;
        let mut partes = Vec::new();
        partes.extend(self.musica(cx));
        partes.extend(self.fila(cx));
        let no_ar = self.d.soltas.iter().filter(|s| s.no_ar.is_some());
        let no_ar = no_ar.map(|s| {
            cartao(&c)
                .p(px(11.))
                .flex()
                .flex_col()
                .gap(px(9.))
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap(px(8.))
                        .child(icone(icone_de(&s.id), 17., c.cor))
                        .child(div().flex_1().min_w_0().truncate().font_weight(FORTE).child(s.nome.clone()))
                        .child(div().font_weight(FORTE).text_color(c.cor).child(s.no_ar.clone().unwrap_or_default())),
                )
                .when(!s.escolhas.is_empty(), |e| e.child(self.botoes_das_escolhas(s, "n", cx)))
                .into_any_element()
        });
        partes.extend(no_ar.collect::<Vec<_>>());
        if partes.is_empty() {
            partes.push(div().py(px(14.)).text_center().text_color(c.suave).child("Nada rodando agora.").into_any_element());
        }
        if !self.d.contadores.is_empty() {
            let linhas = self.contadores(cx);
            partes.push(self.secao("Contadores", linhas));
        }
        partes
    }

    fn contadores(&self, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let linhas = self.d.contadores.iter().enumerate().map(|(i, k)| {
            let muda = |quanto: i64| {
                let id = k.id.clone();
                cx.listener(move |tela: &mut Self, _: &gpui::ClickEvent, _, _| {
                    tela.acao("contador", json!({"id": id, "quanto": quanto}));
                })
            };
            let (valor, id) = (k.valor, k.id.clone());
            let ocultar = cx.listener(move |tela, _, _, _| tela.acao("contador_ocultar", json!({"id": id})));
            let (id, nome) = (k.id.clone(), k.nome.clone());
            let apagar = cx.listener(move |tela, _, _, _| {
                let depois = Depois::Desfazer(format!("{nome} foi excluído.").into());
                tela.acao_e("contador_apagar", json!({"id": id}), depois);
            });
            // O número pula quando muda.
            let pula = SpringAnimation::new(quique()).to(valor as f32);
            let numero = div()
                .min_w(px(42.))
                .text_center()
                .text_size(px(16.))
                .font_weight(FORTE)
                .with_spring(("valor", i), pula, move |e, v: f32| {
                    let longe = (v - valor as f32).clamp(-1., 1.);
                    e.child(valor.to_string()).mt(px(longe * 7.)).opacity(1. - longe.abs() * 0.5)
                });
            let borda = |b: gpui::Stateful<gpui::Div>| b.border_1().border_color(c.forte);
            div()
                .flex()
                .items_center()
                .gap(px(4.))
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .truncate()
                        .font_weight(MEDIO)
                        .when(k.oculto, |e| e.text_color(c.suave))
                        .child(k.nome.clone()),
                )
                .child(borda(so_icone(&c, ("menos", i), "menos", format!("Tirar {}", k.passo), muda(-k.passo))))
                .child(numero)
                .child(borda(so_icone(&c, ("soma", i), "mais", format!("Somar {}", k.passo), muda(k.passo))))
                .child(so_icone(
                    &c,
                    ("olho", i),
                    if k.oculto { "semolho" } else { "olho" },
                    if k.oculto { "Escondido: toque para mostrar" } else { "Na tela: toque para esconder" },
                    ocultar,
                ))
                .child(so_icone(&c, ("apaga", i), "lixo", "Excluir", apagar))
        });
        div().flex().flex_col().gap(px(6.)).children(linhas).into_any_element()
    }

    fn musica(&mut self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let c = self.c;
        let t = self.d.tocando.clone()?;
        let capa = self.capa(&t.imagem, 40.);
        let so = |acao: &'static str| cx.listener(move |tela: &mut Self, _: &gpui::ClickEvent, _, _| tela.acao(acao, Value::Null));
        let (ic, nome) = if t.tocando { ("pausa", "Pausar a música") } else { ("tocar", "Tocar a música") };
        Some(
            cartao(&c)
                .p(px(10.))
                .flex()
                .items_center()
                .gap(px(10.))
                .child(capa)
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .child(div().truncate().font_weight(FORTE).child(t.titulo))
                        .child(div().truncate().text_size(px(12.)).text_color(c.suave).child(t.artista)),
                )
                .when(t.pausa, |e| e.child(so_icone(&c, "m-pausa", ic, nome, so("musica_pausar"))))
                .when(t.proxima, |e| e.child(so_icone(&c, "m-prox", "pular", "Passar para a próxima", so("musica_proxima"))))
                .into_any_element(),
        )
    }

    fn capa(&mut self, endereco: &str, lado: f32) -> AnyElement {
        let c = self.c;
        match self.imagens.ver(endereco) {
            Some(_) => self.imagem(endereco, "", lado, false),
            None => div()
                .flex_none()
                .size(px(lado))
                .rounded(px(8.))
                .bg(c.passa)
                .flex()
                .items_center()
                .justify_center()
                .child(icone("musica", lado * 0.5, c.suave))
                .into_any_element(),
        }
    }

    /// O alerta que está na live e quantos esperam.
    pub fn alerta_de_agora(&mut self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let c = self.c;
        let na_fila = self.d.na_fila;
        let texto = match (&self.d.agora, self.d.pausada) {
            (Some(_), _) => "Na tela agora",
            (None, true) => "Pausados, o próximo é",
            (None, false) => "Próximo alerta",
        };
        // Entre um alerta e outro, já mostra quem vem.
        let vem = self.d.agora.is_none();
        let a = self.d.agora.as_ref().or(self.d.fila.first()).cloned()?;
        let na_fila = na_fila.saturating_sub(vem.into());
        let imagem = self.imagem(&a.imagem, &a.nome, 30., a.tipo != "presente");
        let espera = match na_fila {
            0 => String::new(),
            1 => "mais 1".to_owned(),
            n => format!("mais {n}"),
        };
        let chave = format!("a{}", a.id);
        let caixa = cartao(&c)
            .flex_none()
            .border_color(mistura(c.linha, c.cor, 0.45))
            .px(px(10.))
            .py(px(7.))
            .flex()
            .items_center()
            .gap(px(9.))
            .child(imagem)
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .child(div().text_size(px(11.)).line_height(px(14.)).font_weight(MEDIO).text_color(c.cor).child(texto))
                    .child(div().truncate().font_weight(FORTE).child(format!("{} {}", a.nome, a.que))),
            )
            .child(div().flex_none().text_size(px(11.5)).text_color(c.suave).child(espera))
            .when(na_fila > 0 || vem, |e| {
                let esvaziar = cx.listener(|tela, _, _, _| tela.acao("limpar_fila", Value::Null));
                e.child(so_icone(&c, "esvazia", "lixo", "Esvaziar a fila", esvaziar))
            });
        let chega = SpringAnimation::new(quique()).to(1.).from(0.);
        let caixa = caixa.with_spring(SharedString::from(chave), chega, |e, t: f32| {
            e.opacity(t.clamp(0., 1.)).mt(px(-10. * (1. - t)))
        });
        Some(caixa.into_any_element())
    }

    fn fila(&mut self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let agora = self.alerta_de_agora(cx)?;
        let c = self.c;
        let fila = self.d.fila.clone();
        let resto = self.d.na_fila.saturating_sub(fila.len());
        let linhas = fila.into_iter().map(|a| {
            div()
                .flex()
                .items_center()
                .gap(px(9.))
                .child(self.imagem(&a.imagem, &a.nome, 26., a.tipo != "presente"))
                .child(div().flex_1().min_w_0().truncate().child(format!("{} {}", a.nome, a.que)))
        });
        let linhas = linhas.collect::<Vec<_>>();
        let espera = (!linhas.is_empty()).then(|| {
            let dentro = div()
                .flex()
                .flex_col()
                .gap(px(7.))
                .children(linhas)
                .when(resto > 0, |e| e.child(div().text_color(c.suave).child(format!("e mais {resto}"))));
            self.secao("Próximos alertas", dentro.into_any_element())
        });
        Some(div().flex().flex_col().gap(px(8.)).child(agora).children(espera).into_any_element())
    }

    /// Músicas à espera do sim. Fica à vista em qualquer grupo.
    pub fn pedidos_de_musica(&mut self, quantos: usize, cx: &mut Context<Self>) -> Option<AnyElement> {
        if self.d.pedidos.is_empty() {
            return None;
        }
        let c = self.c;
        let pedidos: Vec<_> = self.d.pedidos.iter().take(quantos).cloned().collect();
        let resto = self.d.pedidos_total.saturating_sub(pedidos.len());
        let linhas = pedidos.into_iter().map(|p| {
            let capa = self.capa(&p.imagem, 34.);
            let ruim = !p.motivo.is_empty();
            let mut sub = vec![p.artista.clone(), format!("pediu {}", p.quem), p.motivo.clone()];
            sub.retain(|s| !s.is_empty());
            let sobre = |acao: &'static str| {
                let id = p.id.clone();
                cx.listener(move |tela: &mut Self, _: &gpui::ClickEvent, _, _| tela.acao(acao, json!({"id": id})))
            };
            let id = |nome: &str| SharedString::from(format!("{nome}{}", p.id));
            let sim = match ruim {
                true => botao(&c, id("ver"), "", "Ver", Jeito::Comum, cx.listener(|tela, _, _, _| tela.painel("musica"))),
                false => botao(&c, id("sim"), "", "Aprovar", Jeito::Principal, sobre("musica_aprovar")),
            };
            let (de_menu, nome) = (p.id.clone(), p.titulo.clone());
            let menu = cx.listener(move |tela, clique: &gpui::MouseDownEvent, _, cx| {
                let item = |nome: &'static str, icone, perigo, acao| ItemDoMenu {
                    nome: nome.into(),
                    icone,
                    perigo,
                    faz: Faz::Acao(acao, json!({"id": de_menu})),
                };
                let aprovar = (!ruim).then(|| item("Aprovar", "certo", false, "musica_aprovar"));
                let itens = aprovar.into_iter().chain([item("Recusar", "lixo", true, "musica_tirar")]);
                tela.menu = Some(Menu { onde: clique.position, titulo: nome.clone().into(), itens: itens.collect() });
                cx.notify();
            });
            let linha = div()
                .flex()
                .items_center()
                .gap(px(8.))
                .on_mouse_down(gpui::MouseButton::Right, menu)
                .child(capa)
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .child(div().truncate().font_weight(FORTE).child(p.titulo.clone()))
                        .child(div().truncate().text_size(px(11.5)).text_color(c.suave).child(sub.join(", "))),
                )
                .child(sim.h(px(30.)).flex_none())
                .child(so_icone(&c, id("nao"), "fechar", "Recusar", sobre("musica_tirar")));
            surge(linha, id("pedido"), 260)
        });
        let linhas = linhas.collect::<Vec<_>>();
        let outros = (resto > 0).then(|| {
            let nome = if resto == 1 { "Ver o outro pedido".to_owned() } else { format!("Ver os outros {resto}") };
            botao(&c, "outros", "", nome, Jeito::Comum, cx.listener(|tela, _, _, _| tela.painel("musica"))).h(px(28.))
        });
        Some(
            cartao(&c)
                .flex_none()
                .p(px(10.))
                .flex()
                .flex_col()
                .gap(px(8.))
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap(px(7.))
                        .child(icone("musica", 15., c.suave))
                        .child(div().font_weight(FORTE).child("Músicas para aprovar"))
                        .child(bolinha(&c, "pedidos", self.d.pedidos_total)),
                )
                .children(linhas)
                .children(outros)
                .into_any_element(),
        )
    }

    fn marcaveis(
        &self,
        lista: &[Marcavel],
        de: &'static str,
        icones: Option<(&'static str, &'static str)>,
        dados: fn(&str) -> (&'static str, Value),
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let c = self.c;
        let itens = lista.iter().enumerate().map(|(i, m)| {
            let (acao, dados) = dados(&m.id);
            let base = div()
                .id((de, i))
                .on_click(cx.listener(move |tela, _, _, _| tela.acao(acao, dados.clone())));
            // Mudo é o contrário de ligado: o som que passa é que fica cheio.
            let ligado = if de == "obs-som" { !m.sim } else { m.sim };
            let (nome, muda) = (m.nome.clone(), icones.map(|(sim, nao)| if ligado { sim } else { nao }));
            let anda = SharedString::from(format!("{de}{}", m.id));
            chave(&c, anda, ligado, c.cor, base, move |e, letra| {
                e.h(px(34.))
                    .px(px(10.))
                    .flex()
                    .items_center()
                    .justify_center()
                    .gap(px(7.))
                    .text_color(letra)
                    .font_weight(MEDIO)
                    .children(muda.map(|ic| icone(ic, 15., letra)))
                    .child(div().min_w_0().truncate().child(nome))
            })
            .into_any_element()
        });
        Self::grade(itens.collect()).into_any_element()
    }

    fn grupo_tela(&self, window: &mut Window, cx: &mut Context<Self>) -> Vec<AnyElement> {
        let c = self.c;
        let mut partes = Vec::new();
        if self.d.cenas.len() > 1 {
            let cenas = self.marcaveis(&self.d.cenas, "cena", None, |id| ("cena", json!({"cena": id})), cx);
            partes.push(self.secao("Cena do app", cenas));
        }
        let focado = gpui::Focusable::focus_handle(self.frase.read(cx), cx).is_focused(window);
        let cor = SpringAnimation::new(mola()).to(if focado { 1. } else { 0. });
        let campo = div()
            .flex_1()
            .min_w_0()
            .h(px(36.))
            .px(px(11.))
            .flex()
            .items_center()
            .rounded(px(9.))
            .border_1()
            .bg(c.fundo)
            .child(self.frase.clone())
            .with_spring("frase", cor, move |e, t: f32| e.border_color(mistura(c.forte, c.cor, t)));
        let falar = botao(&c, "falar", "tocar", "Falar", Jeito::Principal, cx.listener(|tela, _, _, cx| tela.falar(cx)));
        let frase = div().flex().gap(px(7.)).child(campo).child(falar.h(px(36.)).flex_none());
        partes.push(self.secao("Falar uma frase", frase.into_any_element()));
        if let Some(obs) = &self.d.obs {
            let cenas = (obs.cenas.len() > 1).then(|| {
                self.marcaveis(&obs.cenas, "obs-cena", None, |id| ("obs_fazer", json!({"fazer": "cena", "cena": id})), cx)
            });
            let sons = (!obs.sons.is_empty()).then(|| {
                self.marcaveis(&obs.sons, "obs-som", Some(("volume", "mudo")), |id| ("obs_fazer", json!({"fazer": "mudo", "fonte": id})), cx)
            });
            let fazer = |dados: Value, dito: Option<&'static str>| {
                cx.listener(move |tela: &mut Self, _: &gpui::ClickEvent, _, _| {
                    let depois = dito.map_or(Depois::Nada, |d| Depois::Dizer(d.into()));
                    tela.acao_e("obs_fazer", dados.clone(), depois);
                })
            };
            let gravar = match obs.gravando {
                true => botao(&c, "gravar", "parar", "Parar de gravar", Jeito::Perigo, fazer(json!({"fazer": "gravar"}), None)),
                false => botao(&c, "gravar", "aovivo", "Gravar", Jeito::Comum, fazer(json!({"fazer": "gravar"}), None)),
            };
            let replay = obs.replay.then(|| {
                botao(&c, "replay", "historico", "Salvar replay", Jeito::Comum, fazer(json!({"fazer": "replay"}), Some("Replay salvo."))).flex_1()
            });
            let dentro = div()
                .flex()
                .flex_col()
                .gap(px(9.))
                .children(cenas)
                .children(sons)
                .child(div().flex().gap(px(6.)).child(gravar.flex_1()).children(replay));
            partes.push(self.secao("OBS", dentro.into_any_element()));
        }
        if !self.d.overlays.is_empty() {
            let lista = self.marcaveis(&self.d.overlays, "overlay", Some(("olho", "semolho")), |id| ("overlay_tela", json!({"id": id})), cx);
            partes.push(self.secao("Overlays na tela", lista));
        }
        partes
    }
}
