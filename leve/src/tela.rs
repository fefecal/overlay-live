//! A janela inteira: o que ela guarda, o que chega do app e como as partes se
//! arrumam na largura que houver.

use std::collections::{HashMap, HashSet};
use std::time::{Duration, Instant};

use gpui::{
    Anchor, AnimationExt, AnyElement, App, Context, Entity, FocusHandle, IntoElement, KeyBinding, ListAlignment,
    ListState, MouseButton, ParentElement, Pixels, Point, Render, SharedString, SpringAnimation,
    Styled, Subscription, Window, WindowControlArea, actions, anchored, deferred, div, prelude::*,
    px,
};
use serde_json::{Value, json};

use crate::campo::{Campo, Enviou};
use crate::conexao::nome_do_estado;
use crate::cores::{Cores, mistura};
use crate::dados::{Dados, Linha, Recado};
use crate::icones::icone;
use crate::imagens::Imagens;
use crate::partes::{
    FORTE, MEDIO, aba, bolinha, chave, dica, faixa, mola, numero, quique, so_icone, sombra,
};
use crate::vigia::{Jeito, Vigia, jeito_de_antes};
use crate::{contar, uso};

/// Daqui para cima as listas e os controles ficam lado a lado.
const LARGA: f32 = 760.;
/// Uma linha é nova enquanto está entrando e apagando o realce.
pub const NOVA: Duration = Duration::from_millis(1_400);
const LINK: &str = "http://127.0.0.1:7788/tela";

actions!(leve, [Voltar]);

pub fn teclas(cx: &mut App) {
    cx.bind_keys([KeyBinding::new("escape", Voltar, Some("Tela"))]);
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Aba {
    Tudo,
    Agradecer,
    Chat,
    Presentes,
    Chegando,
    Controles,
}

pub const ABAS: [(Aba, &str, &str); 6] = [
    (Aba::Tudo, "Tudo", "aovivo"),
    (Aba::Agradecer, "Agradecer", "certo"),
    (Aba::Chat, "Chat", "comentario"),
    (Aba::Presentes, "Presentes", "presentes"),
    (Aba::Chegando, "Chegando", "seguir"),
    (Aba::Controles, "Controles", "ajustes"),
];

/// As quatro listas, na ordem de `Tela::listas`.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Qual {
    Agradecer,
    Chat,
    Presentes,
    Chegando,
}

pub const LISTAS: [Qual; 4] = [Qual::Agradecer, Qual::Chat, Qual::Presentes, Qual::Chegando];

impl Qual {
    pub fn em(self, d: &Dados) -> &[Linha] {
        match self {
            Self::Agradecer => &d.agradecer,
            Self::Chat => &d.chat,
            Self::Presentes => &d.presentes,
            Self::Chegando => &d.chegaram,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Grupo {
    Soltar,
    NoAr,
    Tela,
}

const GRUPOS: [Grupo; 3] = [Grupo::Soltar, Grupo::NoAr, Grupo::Tela];

/// O que fazer quando o app responde que deu certo.
pub enum Depois {
    Nada,
    Dizer(SharedString),
    /// Diz e deixa voltar atrás.
    Desfazer(SharedString),
    LimparFrase,
}

/// O que um item do menu faz.
#[derive(Clone)]
pub enum Faz {
    Acao(&'static str, Value),
    /// Pontos dados: diz o que deu.
    Pontos(Value, SharedString),
    Copiar(String, &'static str),
    Painel(&'static str),
}

pub struct ItemDoMenu {
    pub nome: SharedString,
    pub icone: &'static str,
    pub perigo: bool,
    pub faz: Faz,
}

pub struct Menu {
    pub onde: Point<Pixels>,
    pub titulo: SharedString,
    pub itens: Vec<ItemDoMenu>,
}

struct Aviso {
    n: u64,
    texto: SharedString,
    desfazer: bool,
    saindo: bool,
}

pub struct Lista {
    pub estado: ListState,
    /// Quantas chegaram com a lista rolada para baixo.
    pub novas: usize,
}

pub struct Tela {
    pub d: Dados,
    pub c: Cores,
    pub listas: [Lista; 4],
    pub entraram: HashMap<String, Instant>,
    pub imagens: Imagens,
    pub aba: Aba,
    pub grupo: Grupo,
    /// Presentes ou quem chegou, quando dividem o mesmo cartão.
    pub par: Qual,
    /// O item de "Soltar" com as escolhas à mostra.
    pub aberto: Option<String>,
    pub menu: Option<Menu>,
    pub conexao_aberta: bool,
    pub trocando: bool,
    pub falha: Option<SharedString>,
    pub usuario: Entity<Campo>,
    pub frase: Entity<Campo>,
    pub larga: bool,
    chegou: bool,
    aviso: Option<Aviso>,
    avisos: u64,
    pedidos: HashMap<u64, Depois>,
    pedido: u64,
    ram: f32,
    ram_daqui: f32,
    tempo_visto: Option<String>,
    por_cima: bool,
    vigia: Vigia,
    /// Para o Esc valer mesmo sem um campo aberto.
    pub foco: FocusHandle,
    _escutas: Vec<Subscription>,
}

impl Tela {
    pub fn nova(window: &mut Window, cx: &mut Context<Self>) -> Self {
        let usuario = cx.new(|cx| Campo::novo("seucanal", 120, cx));
        let frase = cx.new(|cx| Campo::novo("Escreva e a voz fala", 300, cx));
        let escutas = vec![
            cx.subscribe_in(&usuario, window, |tela, _, _: &Enviou, window, cx| {
                tela.conectar(window, cx);
            }),
            cx.subscribe_in(&frase, window, |tela, _, _: &Enviou, _, cx| tela.falar(cx)),
            cx.observe_window_bounds(window, |_, window, _| guardar_tamanho(window)),
        ];
        let (imagens, mut prontas) = Imagens::novas();
        cx.spawn(async move |tela, cx| {
            use futures_util::StreamExt;
            while let Some(pronta) = prontas.next().await {
                let vive = tela.update(cx, |tela: &mut Self, cx| {
                    tela.imagens.chegou(pronta);
                    cx.notify();
                });
                if vive.is_err() {
                    return;
                }
            }
        })
        .detach();
        // Só para o tempo no ar e a memória, que mudam devagar.
        cx.spawn_in(window, async move |tela, cx| {
            let mut espera = 2;
            loop {
                cx.background_executor().timer(Duration::from_secs(espera)).await;
                espera = 10;
                let vive = tela.update_in(cx, Self::cuidar);
                if vive.is_err() {
                    return;
                }
            }
        })
        .detach();
        // O primeiro quadro na tela é a prova de que a janela abriu.
        window.on_next_frame(|window, _| {
            window.on_next_frame(|_, _| contar(&json!({"t": "pronta"})));
        });
        let foco = cx.focus_handle();
        window.focus(&foco, cx);
        let jeito = jeito_de_antes().unwrap_or_default();
        if jeito.por_cima {
            por_cima(window, true);
        }
        let lista = || Lista {
            estado: ListState::new(0, ListAlignment::Top, px(120.)),
            novas: 0,
        };
        Self {
            d: Dados::default(),
            c: Cores::de(false, "azul"),
            listas: std::array::from_fn(|_| lista()),
            entraram: HashMap::new(),
            imagens,
            aba: ABAS.get(jeito.aba).map_or(Aba::Tudo, |a| a.0),
            grupo: GRUPOS.get(jeito.grupo).copied().unwrap_or(Grupo::Soltar),
            par: if jeito.chegaram { Qual::Chegando } else { Qual::Presentes },
            aberto: None,
            menu: None,
            conexao_aberta: false,
            trocando: false,
            falha: None,
            usuario,
            frase,
            larga: false,
            chegou: false,
            aviso: None,
            avisos: 0,
            pedidos: HashMap::new(),
            pedido: 0,
            ram: 0.,
            ram_daqui: 0.,
            tempo_visto: None,
            por_cima: jeito.por_cima,
            vigia: Vigia::nova(jeito.seguidas),
            foco,
            _escutas: escutas,
        }
    }

    /// De tempos em tempos. Só redesenha se algo do que aparece mudou: um
    /// desenho à toa a cada dez segundos, por horas, é memória da placa.
    fn cuidar(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let agora = uso::memoria_mb();
        self.entraram.retain(|_, quando| quando.elapsed() < NOVA);
        let tempo = self.tempo();
        let nova = (agora - self.ram_daqui).abs() >= 1. || tempo != self.tempo_visto;
        if nova {
            self.ram_daqui = agora;
            self.tempo_visto = tempo;
            cx.notify();
        }
        let no_alto = self.listas.iter().all(|l| l.estado.logical_scroll_top().item_ix == 0);
        // Minimizada, a nova não teria como desenhar antes de a antiga sair.
        let livre = no_alto
            && !minimizada(window)
            && self.menu.is_none()
            && !self.conexao_aberta
            && self.aviso.is_none()
            && self.pedidos.is_empty()
            && self.frase.read(cx).texto().is_empty();
        if self.vigia.olhar(agora, livre, Instant::now()) {
            contar(&json!({"t": "renovar", "jeito": self.jeito(window)}));
        }
    }

    fn jeito(&self, window: &Window) -> Jeito {
        let onde = window.window_bounds().get_bounds();
        Jeito {
            x: onde.origin.x.into(),
            y: onde.origin.y.into(),
            l: onde.size.width.into(),
            a: onde.size.height.into(),
            aba: ABAS.iter().position(|a| a.0 == self.aba).unwrap_or(0),
            grupo: GRUPOS.iter().position(|g| *g == self.grupo).unwrap_or(0),
            chegaram: self.par == Qual::Chegando,
            por_cima: self.por_cima,
            seguidas: self.vigia.proximas(),
        }
    }

    fn tempo(&self) -> Option<String> {
        let x = &self.d.conexao;
        (x.estado == "ao_vivo" && x.inicio > 0).then(|| tempo_no_ar(x.inicio))
    }

    pub fn recebeu(&mut self, recado: Recado, window: &mut Window, cx: &mut Context<Self>) {
        match recado {
            Recado::Dados { v } => self.trocar_dados(*v, window, cx),
            Recado::Ram { v } => self.ram = v,
            Recado::Feito { n, erro } => self.feito(n, erro, window, cx),
            Recado::Mostrar => window.activate_window(),
        }
        cx.notify();
    }

    fn trocar_dados(&mut self, novos: Dados, window: &mut Window, cx: &mut Context<Self>) {
        let antes = std::mem::replace(&mut self.d, novos);
        self.c = Cores::de(self.d.escuro, &self.d.cor);
        for (campo, c) in [(&self.usuario, self.c), (&self.frase, self.c)] {
            campo.update(cx, |campo, _| (campo.cor, campo.suave) = (c.texto, c.suave));
        }
        let agora = Instant::now();
        for (qual, lista) in LISTAS.into_iter().zip(&mut self.listas) {
            let (velha, nova) = (qual.em(&antes), qual.em(&self.d));
            if velha == nova {
                continue;
            }
            let topo = lista.estado.logical_scroll_top();
            let no_alto = topo.item_ix == 0 && topo.offset_in_item < px(8.);
            let entraram = acertar(&lista.estado, velha, nova);
            // Na primeira vez tudo já estava lá: nada entra se mexendo.
            if self.chegou {
                let ids = nova[..entraram].iter().map(|l| (l.id.clone(), agora));
                self.entraram.extend(ids);
            }
            if no_alto {
                lista.estado.scroll_to(gpui::ListOffset::default());
                lista.novas = 0;
            } else {
                lista.novas += entraram;
            }
        }
        if self.d.soltas.iter().all(|s| Some(&s.id) != self.aberto.as_ref()) {
            self.aberto = None;
        }
        self.chegou = true;
        let em_uso = self.d.imagens();
        for imagem in self.imagens.limpar(&em_uso) {
            let _ = window.drop_image(imagem);
        }
    }

    fn feito(&mut self, n: u64, erro: Option<String>, window: &mut Window, cx: &mut Context<Self>) {
        let depois = self.pedidos.remove(&n).unwrap_or(Depois::Nada);
        match (erro, depois) {
            (Some(porque), _) => {
                let mut letras = porque.chars();
                let maiuscula = letras.next().into_iter().flat_map(char::to_uppercase);
                let mut frase: String = maiuscula.chain(letras).collect();
                if !frase.ends_with(['.', '!', '?']) {
                    frase.push('.');
                }
                self.avisar(frase, false, cx);
            }
            (None, Depois::Nada) => {}
            (None, Depois::Dizer(texto)) => self.avisar(texto, false, cx),
            (None, Depois::Desfazer(texto)) => self.avisar(texto, true, cx),
            (None, Depois::LimparFrase) => {
                self.frase.update(cx, |campo, cx| campo.escrever("", window, cx));
            }
        }
    }

    /// Manda ao app; a resposta chega em `feito`.
    pub fn pedir(&mut self, mut pedido: Value, depois: Depois) {
        self.pedido += 1;
        pedido["n"] = self.pedido.into();
        self.pedidos.insert(self.pedido, depois);
        contar(&pedido);
    }

    pub fn acao(&mut self, nome: &str, dados: Value) {
        self.acao_e(nome, dados, Depois::Nada);
    }

    pub fn acao_e(&mut self, nome: &str, dados: Value, depois: Depois) {
        self.pedir(json!({"t": "acao", "nome": nome, "dados": dados}), depois);
    }

    pub fn avisar(&mut self, texto: impl Into<SharedString>, desfazer: bool, cx: &mut Context<Self>) {
        self.avisos += 1;
        let n = self.avisos;
        self.aviso = Some(Aviso { n, texto: texto.into(), desfazer, saindo: false });
        cx.notify();
        let fica = Duration::from_millis(if desfazer { 7_000 } else { 4_000 });
        cx.spawn(async move |tela, cx| {
            cx.background_executor().timer(fica).await;
            let _ = tela.update(cx, |tela, cx| tela.tirar_aviso(n, cx));
        })
        .detach();
    }

    fn tirar_aviso(&mut self, n: u64, cx: &mut Context<Self>) {
        let Some(aviso) = self.aviso.as_mut().filter(|a| a.n == n) else {
            return;
        };
        aviso.saindo = true;
        cx.notify();
        cx.spawn(async move |tela, cx| {
            cx.background_executor().timer(Duration::from_millis(260)).await;
            let _ = tela.update(cx, |tela, cx| {
                if tela.aviso.as_ref().is_some_and(|a| a.n == n) {
                    tela.aviso = None;
                    cx.notify();
                }
            });
        })
        .detach();
    }

    pub fn painel(&self, tela: &str) {
        contar(&json!({"t": "painel", "tela": tela}));
    }

    pub fn fazer(&mut self, faz: Faz, cx: &mut Context<Self>) {
        match faz {
            Faz::Acao(nome, dados) => self.acao(nome, dados),
            Faz::Pontos(dados, texto) => self.acao_e("pontos_dar", dados, Depois::Dizer(texto)),
            Faz::Copiar(texto, dito) => {
                cx.write_to_clipboard(gpui::ClipboardItem::new_string(texto));
                self.avisar(dito, false, cx);
            }
            Faz::Painel(tela) => self.painel(tela),
        }
    }

    pub fn falar(&mut self, cx: &mut Context<Self>) {
        let texto = self.frase.read(cx).texto().trim().to_owned();
        if texto.is_empty() {
            return;
        }
        if self.d.muda {
            return self.avisar("A voz está calada. Toque em Voltar a voz.", false, cx);
        }
        self.acao_e("falar", json!({"texto": texto}), Depois::LimparFrase);
    }

    pub fn fechar_por_cima(&mut self, cx: &mut Context<Self>) {
        self.menu = None;
        self.conexao_aberta = false;
        self.trocando = false;
        self.falha = None;
        cx.notify();
    }

    pub fn cor_do_estado(&self) -> gpui::Hsla {
        match self.d.conexao.estado.as_str() {
            "ao_vivo" => self.c.vivo,
            "conectando" | "reconectando" | "fora_do_ar" | "erro" => self.c.ouro,
            _ => self.c.suave,
        }
    }

    /// O alto da janela: estado da live, e os botões que o Windows teria.
    fn barra(&self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = self.c;
        let x = &self.d.conexao;
        let passa = c.passa;
        let no_ar = self.tempo();
        let quem = match (x.usuario.as_str(), no_ar) {
            ("", _) => "Tocar para conectar".to_owned(),
            (usuario, Some(tempo)) => format!("@{usuario}, {tempo}"),
            (usuario, None) => format!("@{usuario}"),
        };
        let estado = div()
            .id("estado")
            .flex()
            .items_center()
            .gap(px(8.))
            .min_w_0()
            .h(px(34.))
            .px(px(9.))
            .rounded(px(9.))
            .cursor_pointer()
            .hover(move |e| e.bg(passa))
            .tooltip(dica(&c, "Conexão com o TikTok"))
            .on_click(cx.listener(|tela, _, _, cx| {
                tela.conexao_aberta = true;
                cx.notify();
            }))
            .child(div().flex_none().size(px(9.)).rounded_full().bg(self.cor_do_estado()))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .min_w_0()
                    .child(div().font_weight(FORTE).text_size(px(13.)).line_height(px(16.)).child(nome_do_estado(&x.estado)))
                    .child(div().truncate().text_color(c.suave).text_size(px(11.)).line_height(px(14.)).child(quem)),
            );
        let preso = self.por_cima;
        let texto = if preso { "Soltar da frente" } else { "Deixar sempre na frente" };
        let fixar = cx.listener(|tela, _, window, cx| {
            tela.por_cima = !tela.por_cima;
            por_cima(window, tela.por_cima);
            cx.notify();
        });
        let fixar = so_icone(&c, "fixar", "alfinete", texto, fixar);
        let fixar = fixar.when(preso, |e| e.bg(mistura(c.chao, c.cor, 0.2)));
        let ativa = window.is_window_active();
        div()
            .flex_none()
            .flex()
            .items_center()
            .h(px(46.))
            .pl(px(6.))
            .pr(px(6.))
            .gap(px(2.))
            .when(!ativa, |e| e.opacity(0.86))
            .child(estado)
            .child(
                // O vazio do meio arrasta a janela.
                div()
                    .id("arrastar")
                    .flex_1()
                    .h_full()
                    .min_w(px(18.))
                    .window_control_area(WindowControlArea::Drag)
                    .when(cfg!(not(windows)), |e| {
                        e.on_mouse_down(MouseButton::Left, |_, window, _| window.start_window_move())
                    }),
            )
            .child(fixar)
            .child(so_icone(&c, "painel", "externo", "Voltar ao painel completo", cx.listener(|tela, _, _, _| tela.painel("aovivo"))))
            .child(so_icone(&c, "minimizar", "tirinha", "Minimizar", |_, window, _| window.minimize_window()))
            .child(so_icone(&c, "fechar", "fechar", "Fechar a janela", |_, _, cx| {
                contar(&json!({"t": "fechar"}));
                cx.quit();
            }))
    }

    fn numeros(&self) -> impl IntoElement {
        let c = self.c;
        let quatro = [
            ("assistindo", self.d.assistindo, c.texto),
            ("moedas", self.d.moedas, c.ouro),
            ("curtidas", self.d.curtidas, c.texto),
            ("seguidores", self.d.seguidores, c.texto),
        ];
        let um = |(nome, valor, cor): (&'static str, u64, gpui::Hsla)| {
            // O número corre até o novo valor.
            let anda = SpringAnimation::new(mola()).to(valor as f32).with_epsilon(0.5);
            let n = div().text_size(px(19.)).line_height(px(24.)).font_weight(FORTE).text_color(cor);
            let n = n.truncate().with_spring(nome, anda, move |e, v: f32| {
                let perto = (v - valor as f32).abs() < 0.5 + valor as f32 * 1e-6;
                e.child(numero(if perto { valor } else { v.max(0.) as u64 }))
            });
            div()
                .flex_1()
                .min_w_0()
                .flex()
                .flex_col()
                .items_center()
                .child(n)
                .child(div().text_size(px(11.)).line_height(px(14.)).text_color(c.suave).child(nome))
        };
        div()
            .flex_none()
            .flex()
            .py(px(8.))
            .rounded(px(12.))
            .bg(c.sup)
            .border_1()
            .border_color(c.linha)
            .children(quatro.map(um))
    }

    /// Os botões que se usa sem olhar.
    fn comandos(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let d = &self.d;
        let presentes = if d.sem_presentes { "Voltar alertas de presente" } else { "Tirar alertas de presente" };
        let som = if d.sem_som_presentes { "Voltar som dos presentes" } else { "Tirar som dos presentes" };
        let botoes = [
            ("pausar", if d.pausada { "Voltar alertas" } else { "Pausar alertas" }, if d.pausada { "tocar" } else { "pausa" }, d.pausada),
            ("calar", if d.muda { "Voltar a voz" } else { "Calar a voz" }, if d.muda { "volume" } else { "mudo" }, d.muda),
            ("limpar", if d.limpa { "Mostrar a tela" } else { "Limpar a tela" }, if d.limpa { "olho" } else { "semolho" }, d.limpa),
            ("pular", "Pular", "pular", false),
            ("repetir", "Repetir", "refazer", false),
            ("parar_sons", "Parar sons", "parar", false),
            ("sem_presentes", presentes, "presentes", d.sem_presentes),
            ("sem_som_presentes", som, if d.sem_som_presentes { "volume" } else { "mudo" }, d.sem_som_presentes),
        ];
        let c = self.c;
        let um = |(acao, nome, ic, ligado): (&'static str, &'static str, &'static str, bool)| {
            let base = div()
                .id(acao)
                .flex_1()
                .min_w_0()
                .on_click(cx.listener(move |tela, _, _, _| tela.acao(acao, Value::Null)));
            chave(&c, acao, ligado, c.vivo, base, |e, letra| {
                e.h(px(46.))
                    .flex()
                    .flex_col()
                    .items_center()
                    .justify_center()
                    .gap(px(3.))
                    .text_color(letra)
                    .text_size(px(11.5))
                    .line_height(px(14.))
                    .font_weight(MEDIO)
                    .child(icone(ic, 17., letra))
                    .child(div().max_w_full().px(px(4.)).truncate().child(nome))
            })
        };
        let mut todos: Vec<AnyElement> = botoes.map(|b| um(b).into_any_element()).into();
        let presentes = todos.split_off(6);
        let resto = todos.split_off(3);
        let fila = |b: Vec<AnyElement>| div().flex().flex_1().gap(px(6.)).children(b);
        div()
            .flex_none()
            .flex()
            .gap(px(6.))
            .when(!self.larga, Styled::flex_col)
            .child(fila(todos))
            .child(fila(resto))
            .child(fila(presentes))
    }

    fn abas(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let c = self.c;
        let qual = ABAS.iter().position(|a| a.0 == self.aba).unwrap_or(0);
        let abas = ABAS.map(|(aba_, nome, ic)| {
            let sim = aba_ == self.aba;
            let quantos = match aba_ {
                Aba::Agradecer => self.d.agradecer.len(),
                Aba::Controles => self.d.rodando(),
                _ => 0,
            };
            let ao = cx.listener(move |tela, _, window, cx| {
                window.focus(&tela.foco, cx);
                tela.aba = aba_;
                cx.notify();
            });
            aba(&c, nome, sim, Box::new(ao))
                .flex_col()
                .gap(px(1.))
                .text_size(px(10.5))
                .line_height(px(13.))
                .child(icone(ic, 16., if sim { c.cor } else { c.suave }))
                .child(div().max_w_full().truncate().child(nome))
                .child(div().absolute().top(px(1.)).right(px(6.)).child(bolinha(&c, (nome, 1usize), quantos)))
                .into_any_element()
        });
        faixa(&c, "abas", qual, 40., abas.into())
    }

    fn rodape(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let c = self.c;
        let passa = c.passa;
        let total = self.ram + self.ram_daqui;
        let ram = format!("{total:.0} MB de memória");
        let partes = format!("{:.0} MB do app e {:.0} MB desta janela", self.ram, self.ram_daqui);
        div()
            .flex_none()
            .flex()
            .items_center()
            .justify_between()
            .h(px(28.))
            .px(px(10.))
            .border_t_1()
            .border_color(c.linha)
            .text_size(px(11.5))
            .text_color(c.suave)
            .child(
                div()
                    .id("link")
                    .flex()
                    .items_center()
                    .gap(px(5.))
                    .px(px(6.))
                    .py(px(2.))
                    .rounded(px(6.))
                    .cursor_pointer()
                    .hover(move |e| e.bg(passa))
                    .tooltip(dica(&c, "Copia o endereço para colar no OBS"))
                    .on_click(cx.listener(|tela, _, _, cx| {
                        tela.fazer(Faz::Copiar(LINK.into(), "Link copiado. Cole no OBS, em Navegador."), cx);
                    }))
                    .child(icone("copiar", 13., c.suave))
                    .child("Link de tudo junto"),
            )
            .when(self.ram > 0., |e| {
                e.child(div().id("ram").tooltip(dica(&c, partes)).child(ram))
            })
    }

    fn menu_aberto(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let menu = self.menu.as_ref()?;
        let c = self.c;
        let itens = menu.itens.iter().enumerate().map(|(i, item)| {
            let (cor, faz) = (if item.perigo { c.vivo } else { c.texto }, item.faz.clone());
            let passa = if item.perigo { mistura(c.sup, c.vivo, 0.1) } else { c.passa };
            div()
                .id(("item", i))
                .flex()
                .items_center()
                .gap(px(9.))
                .h(px(32.))
                .px(px(9.))
                .rounded(px(7.))
                .text_color(cor)
                .cursor_pointer()
                .hover(move |e| e.bg(passa))
                .on_click(cx.listener(move |tela, _, _, cx| {
                    tela.menu = None;
                    tela.fazer(faz.clone(), cx);
                    cx.notify();
                }))
                .child(icone(item.icone, 15., if item.perigo { c.vivo } else { c.suave }))
                .child(div().min_w_0().truncate().child(item.nome.clone()))
        });
        let caixa = div()
            .id("menu")
            .occlude()
            .w(px(264.))
            .p(px(5.))
            .rounded(px(12.))
            .bg(c.sup)
            .border_1()
            .border_color(c.linha)
            .on_mouse_down_out(cx.listener(|tela, _, _, cx| tela.fechar_por_cima(cx)))
            .child(div().px(px(9.)).py(px(5.)).truncate().text_size(px(11.5)).text_color(c.suave).child(menu.titulo.clone()))
            .children(itens);
        let abre = SpringAnimation::new(quique()).to(1.).from(0.);
        let caixa = caixa.with_spring("menu-abre", abre, move |e, t: f32| {
            let t = t.clamp(0., 1.2);
            e.opacity(t.min(1.)).mt(px(-8. * (1. - t))).shadow(sombra(&c, t))
        });
        let posto = anchored().position(menu.onde).anchor(Anchor::TopLeft);
        let posto = posto.snap_to_window_with_margin(px(8.)).child(caixa);
        Some(deferred(posto).with_priority(2).into_any_element())
    }

    fn aviso_aberto(&self, cx: &mut Context<Self>) -> Option<AnyElement> {
        let aviso = self.aviso.as_ref()?;
        let c = self.c;
        let n = aviso.n;
        let anda = SpringAnimation::new(quique()).to(if aviso.saindo { 0. } else { 1. }).from(0.);
        let caixa = div()
            .id("aviso")
            .occlude()
            .flex()
            .items_center()
            .gap(px(10.))
            .min_w_0()
            .max_w(px(420.))
            .px(px(14.))
            .py(px(10.))
            .rounded(px(11.))
            .bg(c.texto)
            .text_color(c.fundo)
            .font_weight(MEDIO)
            .cursor_pointer()
            .on_click(cx.listener(move |tela, _, _, cx| tela.tirar_aviso(n, cx)))
            .child(div().flex_1().min_w_0().child(aviso.texto.clone()))
            .when(aviso.desfazer, |e| {
                e.child(
                    div()
                        .id("desfazer")
                        .flex_none()
                        .px(px(10.))
                        .py(px(4.))
                        .rounded(px(7.))
                        .bg(c.fundo)
                        .text_color(c.texto)
                        .hover(|e| e.opacity(0.85))
                        .on_click(cx.listener(move |tela, _, _, cx| {
                            cx.stop_propagation();
                            tela.acao("contador_voltar", Value::Null);
                            tela.tirar_aviso(n, cx);
                        }))
                        .child("Desfazer"),
                )
            });
        let posto = div()
            .absolute()
            .left_0()
            .right_0()
            .px(px(12.))
            .flex()
            .justify_center()
            .child(caixa)
            .with_spring(("aviso", n), anda, |e, t: f32| {
                e.opacity(t.clamp(0., 1.)).bottom(px(12. + 28. * t))
            });
        Some(deferred(posto).with_priority(1).into_any_element())
    }
}

impl Render for Tela {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let c = self.c;
        self.vigia.quadros += 1;
        self.larga = window.viewport_size().width >= px(LARGA);
        let corpo = if self.larga {
            div()
                .id("lado-a-lado")
                .flex()
                .flex_1()
                .min_h_0()
                .gap(px(8.))
                .child(div().flex().flex_col().flex_1().min_w_0().child(self.lista(Qual::Chat, true, cx)))
                .child(
                    div()
                        .flex()
                        .flex_col()
                        .flex_1()
                        .min_w_0()
                        .gap(px(8.))
                        .child(self.lista(Qual::Agradecer, true, cx))
                        .child(self.lista(self.par, true, cx)),
                )
                .child(div().flex().flex_col().flex_none().w(px(316.)).child(self.controles(window, cx)))
        } else {
            let corpo = div().flex().flex_col().flex_1().min_h_0().gap(px(8.));
            match self.aba {
                // Com tudo aceso ao mesmo tempo, as listas não somem: rola.
                Aba::Tudo => corpo
                    .children(self.pedidos_de_musica(1, cx))
                    .children(self.alerta_de_agora(cx))
                    .when(!self.d.agradecer.is_empty(), |e| e.child(self.lista(Qual::Agradecer, true, cx)))
                    .child(self.lista(Qual::Chat, true, cx))
                    .child(self.lista(self.par, true, cx))
                    .id("tudo")
                    .overflow_y_scroll(),
                Aba::Agradecer => corpo.id("uma").child(self.lista(Qual::Agradecer, false, cx)),
                Aba::Chat => corpo.id("uma").child(self.lista(Qual::Chat, false, cx)),
                Aba::Presentes => corpo.id("uma").child(self.lista(Qual::Presentes, false, cx)),
                Aba::Chegando => corpo.id("uma").child(self.lista(Qual::Chegando, false, cx)),
                Aba::Controles => corpo.id("uma").child(self.controles(window, cx)),
            }
        };
        let folha = self.conexao_aberta.then(|| self.folha_da_conexao(window, cx));
        div()
            .key_context("Tela")
            .on_mouse_move(cx.listener(|tela, _, _, _| tela.vigia.mexeu()))
            .capture_any_mouse_down(cx.listener(|tela, _, _, _| tela.vigia.mexeu()))
            .on_scroll(cx.listener(|tela, _, _, _| tela.vigia.mexeu()))
            .capture_key_down(cx.listener(|tela, _, _, _| tela.vigia.mexeu()))
            .track_focus(&self.foco)
            .on_action(cx.listener(|tela, _: &Voltar, window, cx| {
                window.focus(&tela.foco, cx);
                tela.fechar_por_cima(cx);
            }))
            .relative()
            .size_full()
            .flex()
            .flex_col()
            .bg(c.chao)
            .text_color(c.texto)
            .font_family("Onest")
            .text_size(px(13.))
            .line_height(px(18.))
            .child(self.barra(window, cx))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_1()
                    .min_h_0()
                    .px(px(10.))
                    .pb(px(8.))
                    .gap(px(8.))
                    .child(self.numeros())
                    .child(self.comandos(cx))
                    .when(!self.larga, |e| e.child(self.abas(cx)))
                    .child(corpo),
            )
            .child(self.rodape(cx))
            .children(folha)
            .children(self.aviso_aberto(cx))
            .children(self.menu_aberto(cx))
    }
}

impl Dados {
    /// Todas as imagens que alguma lista ainda mostra.
    fn imagens(&self) -> HashSet<&str> {
        let linhas = [&self.chat, &self.presentes, &self.chegaram, &self.agradecer, &self.fila];
        let linhas = linhas.into_iter().flatten().chain(&self.agora);
        let linhas = linhas.flat_map(|l| l.selos.iter().map(|s| &s.imagem).chain([&l.imagem]));
        let musicas = self.pedidos.iter().map(|p| &p.imagem);
        let musicas = musicas.chain(self.tocando.iter().map(|t| &t.imagem));
        linhas.chain(musicas).map(String::as_str).collect()
    }
}

/// Mexe na lista só onde ela mudou, para a rolagem ficar onde estava. Diz
/// quantas linhas entraram no alto.
fn acertar(estado: &ListState, velha: &[Linha], nova: &[Linha]) -> usize {
    let primeira = velha.first().map(|l| &l.id);
    let entraram = nova.iter().position(|l| Some(&l.id) == primeira);
    // A primeira saiu, como em "já agradeci": nada entrou no alto.
    let sobrou = |l: &&Linha| velha.iter().any(|v| v.id == l.id);
    let entraram = entraram.unwrap_or_else(|| nova.iter().position(|l| sobrou(&l)).unwrap_or(nova.len()));
    if entraram > 0 {
        estado.splice(0..0, entraram);
    }
    let depois = &nova[entraram..];
    let iguais = velha.iter().zip(depois).take_while(|(a, b)| a.id == b.id).count();
    let (velhas, novas) = (&velha[iguais..], &depois[iguais..]);
    let fim = velhas.iter().rev().zip(novas.iter().rev()).take_while(|(a, b)| a.id == b.id).count();
    let de = entraram + iguais;
    if velhas.len() > fim || novas.len() > fim {
        estado.splice(de..de + velhas.len() - fim, novas.len() - fim);
    }
    // A mesma linha com outro texto, como um combo que cresceu.
    for (i, linha) in nova.iter().enumerate().skip(entraram) {
        if velha.iter().any(|v| v.id == linha.id && v != linha) {
            estado.remeasure_items(i..i + 1);
        }
    }
    entraram
}

fn tempo_no_ar(inicio: u64) -> String {
    let agora = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH);
    let agora = agora.map_or(0, |d| d.as_millis() as u64);
    match agora.saturating_sub(inicio) / 60_000 {
        0 => "começou agora".to_owned(),
        m @ 1..60 => format!("há {m} min"),
        m => format!("há {} h {:02}", m / 60, m % 60),
    }
}

/// Onde o tamanho fica guardado; quem abre a janela diz.
pub fn arquivo() -> Option<std::path::PathBuf> {
    std::env::var_os("OVERLAY_LIVE_LEVE_TAMANHO").map(Into::into)
}

fn guardar_tamanho(window: &Window) {
    let tamanho = window.viewport_size();
    if let Some(arquivo) = arquivo() {
        let (l, a) = (f32::from(tamanho.width), f32::from(tamanho.height));
        // Perder isto só faz a janela abrir no tamanho de fábrica.
        let _ = std::fs::write(arquivo, format!("{l:.0}x{a:.0}"));
    }
}

pub fn tamanho_guardado() -> Option<(f32, f32)> {
    let texto = std::fs::read_to_string(arquivo()?).ok()?;
    let (l, a) = texto.trim().split_once('x')?;
    let (l, a) = (l.parse::<f32>().ok()?, a.parse::<f32>().ok()?);
    ((340. ..=3_000.).contains(&l) && (480. ..=2_000.).contains(&a)).then_some((l, a))
}

#[cfg(windows)]
fn alca(window: &Window) -> Option<windows::Win32::Foundation::HWND> {
    use raw_window_handle::{HasWindowHandle, RawWindowHandle};

    match HasWindowHandle::window_handle(window).ok()?.as_raw() {
        RawWindowHandle::Win32(alca) => Some(windows::Win32::Foundation::HWND(alca.hwnd.get() as *mut _)),
        _ => None,
    }
}

#[cfg(windows)]
fn minimizada(window: &Window) -> bool {
    // SAFETY: a janela está viva enquanto `window` existe.
    alca(window).is_some_and(|j| unsafe { windows::Win32::UI::WindowsAndMessaging::IsIconic(j) }.as_bool())
}

#[cfg(not(windows))]
fn minimizada(_: &Window) -> bool {
    false
}

#[cfg(windows)]
fn por_cima(window: &Window, sim: bool) {
    use windows::Win32::UI::WindowsAndMessaging::{
        HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
    };

    let Some(janela) = alca(window) else {
        return;
    };
    let onde = if sim { HWND_TOPMOST } else { HWND_NOTOPMOST };
    // SAFETY: a janela está viva enquanto `window` existe.
    let _ = unsafe {
        SetWindowPos(janela, Some(onde), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
    };
}

#[cfg(not(windows))]
fn por_cima(_: &Window, _: bool) {}

#[cfg(test)]
mod testes {
    use super::*;

    fn linhas(ids: &[&str]) -> Vec<Linha> {
        let linha = |id: &&str| Linha { id: (*id).to_owned(), ..Linha::default() };
        ids.iter().map(linha).collect()
    }

    #[test]
    fn a_lista_acompanha_o_que_entra_e_sai() {
        let casos: [(&[&str], &[&str], usize); 7] = [
            (&[], &["a", "b"], 2),
            (&["b", "c"], &["a", "b", "c"], 1),
            (&["b", "c"], &["a", "b"], 1),
            (&["a", "b", "c"], &["b", "c"], 0),
            (&["a", "b", "c"], &["a", "c"], 0),
            (&["a", "b"], &[], 0),
            (&["a", "b"], &["x", "y"], 2),
        ];
        for (velha, nova, entram) in casos {
            let estado = ListState::new(velha.len(), ListAlignment::Top, px(10.));
            let entraram = acertar(&estado, &linhas(velha), &linhas(nova));
            assert_eq!((entraram, estado.item_count()), (entram, nova.len()), "{velha:?} {nova:?}");
        }
    }
}
