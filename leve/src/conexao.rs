//! A conexão com o TikTok, como a do painel: o estado no alto e a folha que
//! abre ao tocar nele.

use gpui::{
    AnimationExt, AnyElement, Context, Focusable, IntoElement, ParentElement, SpringAnimation, Styled, Window,
    div, prelude::*, px,
};
use serde_json::json;

use crate::partes::{FORTE, Jeito, botao, mola, so_icone, sombra};
use crate::tela::{Depois, Tela};

pub fn nome_do_estado(estado: &str) -> &'static str {
    match estado {
        "conectando" => "Conectando",
        "ao_vivo" => "Ao vivo",
        "fora_do_ar" => "Esperando a live",
        "reconectando" => "Reconectando",
        "erro" => "Não conectou",
        _ => "Desconectado",
    }
}

/// Aceita @nome, nome ou o endereço do perfil ou da live.
pub fn ler_usuario(texto: &str) -> Result<String, &'static str> {
    let texto = texto.trim();
    let depois = texto.to_lowercase().find("tiktok.com/@").map(|i| &texto[i + 12..]);
    let nome = match depois {
        Some(resto) => resto.split(['/', '?', '#']).next().unwrap_or_default(),
        None => texto.trim_start_matches('@'),
    };
    if nome.is_empty() {
        return Err("Escreva o seu usuário do TikTok.");
    }
    if nome.contains('/') || nome.contains("tiktok.com") {
        return Err("Esse link não mostra o seu usuário. Escreva só o nome, como @seucanal.");
    }
    let vale = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '.';
    if !(2..=30).contains(&nome.len()) || !nome.chars().all(vale) {
        return Err("Um usuário do TikTok só tem letras, números, ponto e _.");
    }
    Ok(nome.to_owned())
}

impl Tela {
    pub fn conectar(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let escrito = self.usuario.read(cx).texto().to_owned();
        match ler_usuario(&escrito) {
            Ok(usuario) => {
                self.falha = None;
                self.trocando = false;
                window.focus(&self.foco, cx);
                self.pedir(json!({"t": "conectar", "usuario": usuario}), Depois::Nada);
            }
            Err(porque) => self.falha = Some(porque.into()),
        }
        window.refresh();
        cx.notify();
    }

    fn reconectar(&mut self) {
        let usuario = self.d.conexao.usuario.clone();
        self.pedir(json!({"t": "conectar", "usuario": usuario}), Depois::Nada);
    }

    pub fn folha_da_conexao(&mut self, window: &mut Window, cx: &mut Context<Self>) -> AnyElement {
        let c = self.c;
        let x = &self.d.conexao;
        let estado = x.estado.as_str();
        let pede = self.trocando || x.usuario.is_empty();
        let novo = x.usuario.is_empty();
        let frase = match estado {
            _ if novo => "Escreva o seu usuário para os presentes, seguidores e comentários chegarem aos overlays.",
            "conectando" => "Procurando a sua live. Leva alguns segundos.",
            "fora_do_ar" => "Tudo pronto. O app entra sozinho quando você começar a live no TikTok.",
            "ao_vivo" => "Presentes, seguidores e comentários estão chegando.",
            "reconectando" => "A conexão caiu e o app está voltando sozinho. A contagem continua de onde parou.",
            "erro" if x.mensagem.is_empty() => "O TikTok não respondeu. Tente de novo em alguns segundos.",
            "erro" => x.mensagem.as_str(),
            _ => "Seus overlays estão sem receber nada da live.",
        };
        let titulo = if novo { "Conecte a sua live do TikTok" } else { nome_do_estado(estado) };
        let focado = self.usuario.focus_handle(cx).is_focused(window);
        let sair = |nome: &'static str| {
            botao(&c, "cx-sair", "", nome, Jeito::Comum, cx.listener(|tela, _, _, cx| {
                tela.pedir(json!({"t": "desconectar"}), Depois::Nada);
                cx.notify();
            }))
        };
        let entrar = |nome: &'static str| {
            botao(&c, "cx-entrar", "", nome, Jeito::Principal, cx.listener(|tela, _, _, cx| {
                tela.reconectar();
                cx.notify();
            }))
        };
        let outra = || {
            botao(&c, "cx-outra", "", "Usar outra conta", Jeito::Comum, cx.listener(|tela, _, window, cx| {
                tela.trocando = true;
                tela.usuario.update(cx, |campo, cx| campo.escrever("", window, cx));
                window.focus(&tela.usuario.focus_handle(cx), cx);
                cx.notify();
            }))
        };
        let botoes = match estado {
            "conectando" => vec![sair("Cancelar")],
            "fora_do_ar" => vec![sair("Parar de esperar"), outra()],
            "ao_vivo" => vec![sair("Desconectar"), outra()],
            "reconectando" => vec![sair("Desconectar")],
            "erro" => vec![entrar("Tentar de novo"), sair("Parar de tentar"), outra()],
            _ => vec![entrar("Conectar"), outra()],
        };
        let formulario = || {
            let campo = div()
                .flex()
                .flex_1()
                .items_center()
                .gap(px(4.))
                .h(px(38.))
                .px(px(10.))
                .rounded(px(9.))
                .border_1()
                .border_color(if focado { c.cor } else { c.forte })
                .bg(c.fundo)
                .text_size(px(14.))
                .child(div().text_color(c.suave).child("@"))
                .child(self.usuario.clone());
            let ir = cx.listener(|tela, _, window, cx| tela.conectar(window, cx));
            div()
                .flex()
                .flex_col()
                .gap(px(8.))
                .child(div().flex().gap(px(7.)).child(campo).child(
                    botao(&c, "cx-ir", "", "Conectar", Jeito::Principal, ir).h(px(38.)),
                ))
                .child(match &self.falha {
                    Some(porque) => div().text_color(c.vivo).child(porque.clone()),
                    None => div().text_color(c.suave).child("Só o nome ou o link do perfil. O app nunca pede a sua senha."),
                })
                .when(!novo, |e| {
                    e.child(botao(&c, "cx-volta", "", "Cancelar", Jeito::Comum, cx.listener(|tela, _, _, cx| {
                        tela.trocando = false;
                        tela.falha = None;
                        cx.notify();
                    })))
                })
        };
        let folha = div()
            .occlude()
            .w_full()
            .max_w(px(400.))
            .p(px(16.))
            .rounded(px(14.))
            .bg(c.sup)
            .border_1()
            .border_color(c.linha)
            .shadow(sombra(&c, 1.6))
            .flex()
            .flex_col()
            .gap(px(10.))
            .on_mouse_down_out(cx.listener(|tela, _, _, cx| tela.fechar_por_cima(cx)))
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap(px(9.))
                    .child(div().size(px(10.)).rounded_full().bg(self.cor_do_estado()))
                    .child(div().flex_1().text_size(px(16.)).font_weight(FORTE).child(titulo))
                    .child(so_icone(&c, "cx-fecha", "fechar", "Fechar", cx.listener(|tela, _, _, cx| {
                        tela.fechar_por_cima(cx);
                    }))),
            )
            .when(!novo, |e| {
                e.child(div().font_weight(FORTE).child(format!("@{}", self.d.conexao.usuario)))
            })
            .child(div().text_color(c.suave).child(frase.to_owned()))
            .child(if pede {
                formulario().into_any_element()
            } else {
                div().flex().flex_wrap().gap(px(7.)).children(botoes).into_any_element()
            });
        let animacao = SpringAnimation::new(mola()).to(1.).from(0.);
        div()
            .absolute()
            .inset_0()
            .occlude()
            .flex()
            .items_start()
            .justify_center()
            .p(px(14.))
            .child(folha)
            .with_spring("folha", animacao, |e, t: f32| {
                e.opacity(t.clamp(0., 1.))
                    .bg(gpui::black().opacity(0.34 * t.clamp(0., 1.)))
                    .pt(px(34. + 16. * t))
            })
            .into_any_element()
    }
}

#[cfg(test)]
mod testes {
    use super::ler_usuario;

    #[test]
    fn usuario_vem_do_nome_ou_do_link() {
        for texto in ["ana.b", "@ana.b", " https://www.TikTok.com/@ana.b/live?x=1 "] {
            assert_eq!(ler_usuario(texto).as_deref(), Ok("ana.b"));
        }
        for texto in ["", "a", "https://vm.tiktok.com/abc", "ana b", "ação"] {
            assert!(ler_usuario(texto).is_err(), "{texto}");
        }
    }
}
