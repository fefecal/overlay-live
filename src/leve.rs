//! O modo leve: o essencial do Ao vivo numa janela desenhada aqui mesmo, sem
//! navegador. Este arquivo só desenha e diz onde estão os botões; a janela do
//! Windows fica em `janela.rs`.

use ab_glyph::{Font, FontVec, PxScale, ScaleFont};
use serde_json::{Value, json};
use tiny_skia::{Color, FillRule, Paint, PathBuilder, Pixmap, Transform};

/// Tamanho da janela, antes da escala da tela.
pub const LARGURA: f32 = 360.0;
pub const ALTURA: f32 = 640.0;

/// O que a janela mostra, tirado do motor.
#[derive(Clone, Default, PartialEq)]
pub struct Resumo {
    /// O fundo e a cor escolhidos em Configurações, iguais aos do painel.
    pub escuro: bool,
    pub cor: String,
    pub ao_vivo: bool,
    pub estado: &'static str,
    pub usuario: String,
    pub assistindo: u64,
    pub moedas: u64,
    pub curtidas: u64,
    pub seguidores: u64,
    pub pausada: bool,
    pub muda: bool,
    pub limpa: bool,
    /// O alerta que está na tela: quem e o quê.
    pub agora: Option<(String, String)>,
    pub na_fila: usize,
    /// Música esperando aprovação: id, o pedido e quem pediu.
    pub musica: Option<(String, String, String)>,
    /// Comentários e presentes, o mais novo primeiro: quem, o quê, se é presente.
    pub recentes: Vec<(String, String, bool)>,
}

#[derive(Clone, PartialEq, Debug)]
pub enum Toque {
    Acao(&'static str, Value),
    /// Fechar esta e abrir o painel inteiro.
    Painel,
    Fixar,
    Minimizar,
    Fechar,
}

#[derive(Clone)]
pub struct Botao {
    /// x, y, largura, altura, antes da escala.
    pub area: [f32; 4],
    pub toque: Toque,
}

impl Botao {
    pub fn tem(&self, x: f32, y: f32) -> bool {
        let [bx, by, l, a] = self.area;
        x >= bx && x < bx + l && y >= by && y < by + a
    }
}

pub struct Letras {
    normal: FontVec,
    forte: FontVec,
}

impl Letras {
    /// As letras que o Windows já tem, para não carregar outras na memória.
    pub fn do_sistema() -> Option<Self> {
        let ler = |caminhos: &[&str]| {
            caminhos
                .iter()
                .find_map(|c| FontVec::try_from_vec(std::fs::read(c).ok()?).ok())
        };
        Some(Self {
            normal: ler(&[
                "C:\\Windows\\Fonts\\segoeui.ttf",
                "C:\\Windows\\Fonts\\arial.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            ])?,
            forte: ler(&[
                "C:\\Windows\\Fonts\\seguisb.ttf",
                "C:\\Windows\\Fonts\\arialbd.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            ])?,
        })
    }
}

type Cor = [u8; 3];
const fn hex(n: u32) -> Cor {
    [(n >> 16) as u8, (n >> 8) as u8, n as u8]
}
const VERDE: Cor = hex(0x1f9d5f);

/// As mesmas cores de `paginas/painel.css`.
#[derive(Clone, Copy)]
struct Cores {
    fundo: Cor,
    /// Caixas de informação.
    chao: Cor,
    sup: Cor,
    linha: Cor,
    forte: Cor,
    texto: Cor,
    suave: Cor,
    vivo: Cor,
    ouro: Cor,
    /// A cor do painel e o texto por cima dela.
    cor: Cor,
    na: Cor,
}

impl Cores {
    fn de(escuro: bool, nome: &str) -> Self {
        let (claro, no_escuro, na) = match nome {
            "verde" => (0x0b7a55, 0x5bd3a4, 0x062318),
            "ambar" => (0x9a5b00, 0xf2b24a, 0x2a1800),
            "rubi" => (0xb8234a, 0xff8fab, 0x3a0716),
            "grafite" => (0x2b313d, 0xe3e7ef, 0x14161b),
            _ => (0x2453d6, 0x8fb0ff, 0x0c1530),
        };
        if escuro {
            Self {
                fundo: hex(0x14161b),
                chao: hex(0x0f1115),
                sup: hex(0x1b1e25),
                linha: hex(0x2a2f39),
                forte: hex(0x414857),
                texto: hex(0xeef0f4),
                suave: hex(0xa0a8b8),
                vivo: hex(0xff6163),
                ouro: hex(0xffcc4d),
                cor: hex(no_escuro),
                na: hex(na),
            }
        } else {
            Self {
                fundo: hex(0xffffff),
                chao: hex(0xf5f6f8),
                sup: hex(0xffffff),
                linha: hex(0xe2e5eb),
                forte: hex(0xc9ced8),
                texto: hex(0x14171e),
                suave: hex(0x586173),
                vivo: hex(0xd92d2f),
                ouro: hex(0x9a5b00),
                cor: hex(claro),
                na: hex(0xffffff),
            }
        }
    }
}

/// Como um botão se apresenta.
#[derive(Clone, Copy)]
enum Jeito {
    Comum,
    /// Na cor do painel.
    Principal,
    /// Ligado agora: pausado, calado ou limpo.
    Ligado,
}

struct Tela<'a> {
    px: Pixmap,
    escala: f32,
    letras: &'a Letras,
    botoes: Vec<Botao>,
    /// Onde o mouse está, antes da escala.
    mouse: (f32, f32),
    c: Cores,
}

impl Tela<'_> {
    fn caixa(&mut self, [x, y, l, a]: [f32; 4], raio: f32, cor: Cor) {
        let mut p = PathBuilder::new();
        let r = raio.min(l / 2.0).min(a / 2.0);
        p.move_to(x + r, y);
        p.line_to(x + l - r, y);
        p.quad_to(x + l, y, x + l, y + r);
        p.line_to(x + l, y + a - r);
        p.quad_to(x + l, y + a, x + l - r, y + a);
        p.line_to(x + r, y + a);
        p.quad_to(x, y + a, x, y + a - r);
        p.line_to(x, y + r);
        p.quad_to(x, y, x + r, y);
        p.close();
        let Some(p) = p.finish() else { return };
        let mut tinta = Paint::default();
        tinta.set_color_rgba8(cor[0], cor[1], cor[2], 255);
        tinta.anti_alias = true;
        let t = Transform::from_scale(self.escala, self.escala);
        self.px.fill_path(&p, &tinta, FillRule::Winding, t, None);
    }

    /// Largura que o texto ocupa, antes da escala.
    fn mede(&self, texto: &str, tamanho: f32, forte: bool) -> f32 {
        let f = if forte { &self.letras.forte } else { &self.letras.normal };
        let f = f.as_scaled(PxScale::from(tamanho * 1.3));
        texto.chars().map(|c| f.h_advance(f.glyph_id(c))).sum()
    }

    /// Escreve com o meio da linha em `y`, cortando com reticências em `max`.
    /// Emojis que a letra não tem ficam de fora.
    fn texto(&mut self, x: f32, y: f32, max: f32, texto: &str, tamanho: f32, forte: bool, cor: Cor) {
        let fonte = if forte { &self.letras.forte } else { &self.letras.normal };
        let limpo: String = texto
            .chars()
            .filter(|&c| c == ' ' || fonte.glyph_id(c).0 != 0)
            .collect();
        let mut cabe = limpo.clone();
        while self.mede(&cabe, tamanho, forte) > max && cabe.pop().is_some() {}
        if cabe.len() < limpo.len() {
            cabe.pop();
            cabe.push('…');
        }
        let fonte = if forte { &self.letras.forte } else { &self.letras.normal };
        let escala = PxScale::from(tamanho * 1.3 * self.escala);
        let f = fonte.as_scaled(escala);
        let base = (y * self.escala + (f.ascent() + f.descent()) / 2.0).round();
        let mut pena = x * self.escala;
        let (l, a) = (self.px.width() as i32, self.px.height() as i32);
        let dados = self.px.data_mut();
        for c in cabe.chars() {
            let id = f.glyph_id(c);
            let glifo = id.with_scale_and_position(escala, ab_glyph::point(pena, base));
            pena += f.h_advance(id);
            let Some(contorno) = fonte.outline_glyph(glifo) else {
                continue;
            };
            let caixa = contorno.px_bounds();
            contorno.draw(|gx, gy, quanto| {
                let (px, py) = (caixa.min.x as i32 + gx as i32, caixa.min.y as i32 + gy as i32);
                if px < 0 || py < 0 || px >= l || py >= a {
                    return;
                }
                let i = (py * l + px) as usize * 4;
                let q = quanto.clamp(0.0, 1.0);
                for (k, tinta) in cor.iter().enumerate() {
                    let antes = f32::from(dados[i + k]);
                    dados[i + k] = (antes + (f32::from(*tinta) - antes) * q) as u8;
                }
            });
        }
    }

    fn meio(&mut self, [x, y, l, a]: [f32; 4], texto: &str, tamanho: f32, cor: Cor) {
        let w = self.mede(texto, tamanho, true).min(l - 8.0);
        self.texto(x + (l - w) / 2.0, y + a / 2.0, l - 8.0, texto, tamanho, true, cor);
    }

    /// Caixa com a borda fina do painel.
    fn cartao(&mut self, [x, y, l, a]: [f32; 4], raio: f32, fundo: Cor, borda: Cor) {
        self.caixa([x, y, l, a], raio, borda);
        self.caixa([x + 1.0, y + 1.0, l - 2.0, a - 2.0], raio - 1.0, fundo);
    }

    fn botao(&mut self, area: [f32; 4], texto: &str, jeito: Jeito, toque: Toque) {
        let c = self.c;
        let em_cima = Botao { area, toque: toque.clone() }.tem(self.mouse.0, self.mouse.1);
        let (mut fundo, borda, letra) = match jeito {
            Jeito::Comum => (if em_cima { c.chao } else { c.sup }, c.forte, c.texto),
            Jeito::Principal => (c.cor, c.cor, c.na),
            Jeito::Ligado => (c.vivo, c.vivo, hex(0xffffff)),
        };
        if em_cima && !matches!(jeito, Jeito::Comum) {
            fundo = fundo.map(|v| (u16::from(v) * 9 / 10) as u8);
        }
        self.cartao(area, 10.0, fundo, borda);
        self.meio(area, texto, 10.5, letra);
        self.botoes.push(Botao { area, toque });
    }
}

fn numero(n: u64) -> String {
    let mut texto = n.to_string();
    let mut fim = texto.len();
    while fim > 3 {
        fim -= 3;
        texto.insert(fim, '.');
    }
    texto
}

/// Desenha a janela inteira. `ram` é a memória do app agora, em MB.
pub fn desenhar(
    r: &Resumo,
    letras: &Letras,
    escala: f32,
    mouse: (f32, f32),
    fixada: bool,
    ram: Option<f32>,
) -> Option<(Pixmap, Vec<Botao>)> {
    let mut px = Pixmap::new((LARGURA * escala) as u32, (ALTURA * escala) as u32)?;
    let c = Cores::de(r.escuro, &r.cor);
    px.fill(Color::from_rgba8(c.fundo[0], c.fundo[1], c.fundo[2], 255));
    let mut t = Tela { px, escala, letras, botoes: Vec::new(), mouse, c };

    // Barra própria: o resto dela arrasta a janela.
    t.texto(14.0, 21.0, 150.0, "Modo leve", 12.0, true, c.texto);
    t.botao([214.0, 8.0, 62.0, 27.0], "Fixada", if fixada { Jeito::Principal } else { Jeito::Comum }, Toque::Fixar);
    t.botao([282.0, 8.0, 30.0, 27.0], "–", Jeito::Comum, Toque::Minimizar);
    t.botao([318.0, 8.0, 30.0, 27.0], "×", Jeito::Comum, Toque::Fechar);

    t.caixa([14.0, 47.0, 9.0, 9.0], 5.0, if r.ao_vivo { VERDE } else { c.suave });
    let linha = match r.usuario.as_str() {
        "" => r.estado.to_owned(),
        u => format!("{} · @{u}", r.estado),
    };
    t.texto(29.0, 51.5, 315.0, &linha, 10.5, false, c.suave);

    let numeros = [
        ("Assistindo", r.assistindo),
        ("Moedas", r.moedas),
        ("Curtidas", r.curtidas),
        ("Seguidores", r.seguidores),
    ];
    for (i, (nome, valor)) in numeros.into_iter().enumerate() {
        let x = 12.0 + i as f32 * 85.0;
        t.cartao([x, 66.0, 81.0, 50.0], 10.0, c.chao, c.linha);
        t.texto(x + 9.0, 79.0, 66.0, nome, 8.5, false, c.suave);
        t.texto(x + 9.0, 100.0, 66.0, &numero(valor), 11.5, true, c.texto);
    }

    t.cartao([12.0, 124.0, 336.0, 54.0], 12.0, c.chao, c.linha);
    match &r.agora {
        Some((quem, que)) => {
            t.texto(24.0, 140.0, 312.0, quem, 12.0, true, c.texto);
            let mais = match r.na_fila {
                0 => que.clone(),
                n => format!("{que} · mais {n} na fila"),
            };
            t.texto(24.0, 161.0, 312.0, &mais, 10.0, false, c.suave);
        }
        None => {
            let parado = if r.pausada { "Alertas pausados" } else { "Nenhum alerta na tela" };
            let mais = match r.na_fila {
                0 => parado.to_owned(),
                n => format!("{parado} · {n} na fila"),
            };
            t.texto(24.0, 151.0, 312.0, &mais, 10.5, false, c.suave);
        }
    }

    let acao = |a: &'static str| Toque::Acao(a, Value::Null);
    let ligado = |sim: bool| if sim { Jeito::Ligado } else { Jeito::Comum };
    let (l, a) = (108.0, 40.0);
    let col = |i: u8| 12.0 + f32::from(i) * (l + 6.0);
    let pausar = if r.pausada { "Soltar alertas" } else { "Pausar alertas" };
    t.botao([col(0), 186.0, l, a], pausar, ligado(r.pausada), acao("pausar"));
    let calar = if r.muda { "Soltar voz" } else { "Calar voz" };
    t.botao([col(1), 186.0, l, a], calar, ligado(r.muda), acao("calar"));
    let limpar = if r.limpa { "Mostrar tela" } else { "Limpar tela" };
    t.botao([col(2), 186.0, l, a], limpar, ligado(r.limpa), acao("limpar"));
    t.botao([col(0), 232.0, l, a], "Pular", Jeito::Comum, acao("pular"));
    t.botao([col(1), 232.0, l, a], "Repetir", Jeito::Comum, acao("repetir"));
    t.botao([col(2), 232.0, l, a], "Parar sons", Jeito::Comum, acao("parar_sons"));
    t.botao([col(0), 278.0, 336.0, 32.0], "Esvaziar a fila", Jeito::Comum, acao("limpar_fila"));

    let mut y = 320.0;
    if let Some((id, pedido, quem)) = &r.musica {
        t.cartao([12.0, y, 336.0, 78.0], 12.0, c.chao, c.linha);
        t.texto(24.0, y + 16.0, 312.0, pedido, 11.0, true, c.texto);
        t.texto(24.0, y + 33.0, 312.0, &format!("música pedida por {quem}"), 9.0, false, c.suave);
        let sobre = |a: &'static str| Toque::Acao(a, json!({"id": id}));
        t.botao([22.0, y + 45.0, 155.0, 26.0], "Aprovar", Jeito::Principal, sobre("musica_aprovar"));
        t.botao([183.0, y + 45.0, 155.0, 26.0], "Recusar", Jeito::Comum, sobre("musica_tirar"));
        y += 86.0;
    }

    let rodape = 552.0;
    t.cartao([12.0, y, 336.0, rodape - y], 12.0, c.chao, c.linha);
    if r.recentes.is_empty() {
        t.texto(24.0, y + 20.0, 312.0, "O chat e os presentes aparecem aqui.", 10.0, false, c.suave);
    }
    let mut linha = y + 19.0;
    for (quem, que, presente) in &r.recentes {
        if linha > rodape - 12.0 {
            break;
        }
        let w = t.mede(quem, 10.0, true).min(120.0);
        t.texto(24.0, linha, 120.0, quem, 10.0, true, if *presente { c.ouro } else { c.suave });
        t.texto(31.0 + w, linha, 305.0 - w, que, 10.0, false, c.texto);
        linha += 23.0;
    }

    t.caixa([12.0, 560.0, 336.0, 1.0], 0.0, c.linha);
    t.botao([12.0, 570.0, 336.0, 40.0], "Voltar ao painel completo", Jeito::Principal, Toque::Painel);
    if let Some(ram) = ram {
        let texto = format!("O app está usando {} MB agora", ram.round() as u32);
        let w = t.mede(&texto, 9.0, false);
        t.texto((LARGURA - w) / 2.0, 625.0, 336.0, &texto, 9.0, false, c.suave);
    }
    Some((t.px, t.botoes))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn desenha_e_os_botoes_respondem() {
        let letras = Letras::do_sistema().expect("uma letra do sistema");
        let r = Resumo {
            ao_vivo: true,
            estado: "Ao vivo",
            usuario: "canal".into(),
            assistindo: 128,
            moedas: 35_420,
            curtidas: 104_300,
            seguidores: 57,
            muda: true,
            agora: Some(("Marina Lopes".into(), "Rosa ×25".into())),
            na_fila: 3,
            cor: "azul".into(),
            musica: Some(("m1".into(), "Legião Urbana - Tempo Perdido".into(), "João".into())),
            recentes: vec![
                ("Ana".into(), "boa noite gente, cheguei agora na live 🎉".into(), false),
                ("João".into(), "mandou Galáxia".into(), true),
                ("Bia".into(), "toca aquela".into(), false),
            ],
            ..Default::default()
        };
        let escuro = std::env::var_os("OVERLAY_LIVE_FOTO_ESCURA").is_some();
        let r = Resumo { escuro, ..r };
        let (px, botoes) = desenhar(&r, &letras, 1.5, (60.0, 200.0), true, Some(12.4)).unwrap();
        if let Ok(onde) = std::env::var("OVERLAY_LIVE_FOTO") {
            px.save_png(onde).unwrap();
        }
        let em = |x, y| botoes.iter().find(|b| b.tem(x, y)).map(|b| b.toque.clone());
        assert_eq!(em(60.0, 200.0), Some(Toque::Acao("pausar", Value::Null)));
        assert_eq!(em(100.0, 590.0), Some(Toque::Painel));
        assert_eq!(em(90.0, 380.0), Some(Toque::Acao("musica_aprovar", json!({"id": "m1"}))));
        assert_eq!(em(100.0, 21.0), None);
    }
}
