//! O modo leve: o essencial do Ao vivo numa janela desenhada aqui mesmo, sem
//! navegador. Este arquivo só desenha e diz onde estão os botões; a janela do
//! Windows fica em `janela.rs`.

use ab_glyph::{Font, FontVec, PxScale, ScaleFont};
use serde_json::{Value, json};
use tiny_skia::{Color, FillRule, Paint, PathBuilder, Pixmap, Transform};

/// Tamanho da janela, antes da escala da tela.
pub const LARGURA: f32 = 360.0;
pub const ALTURA: f32 = 672.0;

/// Uma linha das listas: quem, o que fez e um detalhe à direita.
#[derive(Clone, Default, PartialEq)]
pub struct Linha {
    pub id: String,
    pub nome: String,
    pub que: String,
    pub lado: String,
}

/// Um botão: o nome, a ação e os dados dela.
pub type Escolha = (String, &'static str, Value);

/// Algo que se solta na live.
#[derive(Clone, PartialEq)]
pub struct Solta {
    pub id: &'static str,
    pub nome: String,
    /// O tempo que falta, quando já está no ar.
    pub no_ar: Option<String>,
    /// Para começar; no ar, os controles.
    pub escolhas: Vec<Escolha>,
    /// Por que não dá para começar, quando não há escolha.
    pub falta: &'static str,
    /// Existe um overlay disso: sem ele, a live não vê.
    pub visto: bool,
}

/// O OBS conectado.
#[derive(Clone, PartialEq)]
pub struct NoObs {
    /// Nome e se é a que está no ar.
    pub cenas: Vec<(String, bool)>,
    /// Nome e se está mudo.
    pub sons: Vec<(String, bool)>,
    pub gravando: bool,
    pub replay: bool,
}

#[derive(Clone, PartialEq)]
pub struct Tocando {
    pub titulo: String,
    pub artista: String,
    pub tocando: bool,
    pub pausa: bool,
    pub proxima: bool,
}

#[derive(Clone, PartialEq)]
pub struct Pedido {
    pub id: String,
    pub titulo: String,
    pub quem: String,
    /// Não achou a música: só dá para recusar.
    pub ruim: bool,
}

/// O que a janela mostra, tirado do motor. As listas vêm do mais novo para o
/// mais antigo.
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
    pub fila: Vec<Linha>,
    pub chat: Vec<Linha>,
    pub agradecer: Vec<Linha>,
    pub presentes: Vec<Linha>,
    pub chegaram: Vec<Linha>,
    pub tocando: Option<Tocando>,
    /// Músicas esperando aprovação.
    pub pedidos: Vec<Pedido>,
    /// id, nome e se é a que está no ar.
    pub cenas: Vec<(String, String, bool)>,
    pub soltas: Vec<Solta>,
    /// id, nome, valor e de quanto em quanto muda.
    pub contadores: Vec<(String, String, i64, i64, bool)>,
    /// id, nome e cor do botão da mesa de som.
    pub mesa: Vec<(String, String, String)>,
    pub obs: Option<NoObs>,
    /// id, nome e se está na tela.
    pub overlays: Vec<(String, String, bool)>,
    /// Os tipos de overlay que existem, onde se procura o de cada jogo.
    pub tipos: Vec<String>,
}

#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub enum Aba {
    #[default]
    Chat,
    Agradecer,
    Presentes,
    Chegando,
    Soltar,
    NoAr,
    TelaEVoz,
}

/// O que só a janela sabe.
pub struct Vista<'a> {
    pub mouse: (f32, f32),
    pub fixada: bool,
    pub ram: Option<f32>,
    pub aba: Aba,
    /// Quanto a lista foi rolada para baixo.
    pub rolagem: f32,
    /// Um recado passageiro, como "Copiado".
    pub recado: Option<&'a str>,
    /// Contador com o × tocado uma vez, esperando o segundo toque.
    pub apagar: Option<&'a str>,
    /// O que está com as escolhas abertas em Soltar.
    pub aberto: Option<&'a str>,
    /// A frase sendo escrita, e se o teclado vai para ela.
    pub frase: &'a str,
    pub digitando: bool,
}

#[derive(Clone, PartialEq, Debug)]
pub enum Toque {
    Acao(&'static str, Value),
    Aba(Aba),
    /// Uma linha de lista: o botão direito copia o texto.
    Linha(String),
    /// Abre ou fecha as escolhas de algo em Soltar.
    Abrir(&'static str),
    /// Solta algo que a live não vê, por falta do overlay.
    SemOverlay(&'static str, Value),
    /// Só um recado no rodapé.
    Dizer(&'static str),
    /// O campo da frase, e mandar a voz falar.
    Frase,
    Falar,
    /// O primeiro toque no × de um contador.
    Apagar(String),
    /// Fechar esta e abrir o painel inteiro.
    Painel,
    Fixar,
    Minimizar,
    Fechar,
}

pub struct Desenho {
    pub imagem: Pixmap,
    pub botoes: Vec<Botao>,
    /// Até onde a lista rola.
    pub sobra: f32,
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
        self.botao_letra(area, texto, 10.5, jeito, toque);
    }

    fn botao_letra(&mut self, area: [f32; 4], texto: &str, letra_t: f32, jeito: Jeito, toque: Toque) {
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
        self.meio(area, texto, letra_t, letra);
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

/// A área da lista, que rola.
pub const LISTA: [f32; 4] = [12.0, 320.0, 336.0, 268.0];

/// Desenha a janela inteira.
pub fn desenhar(r: &Resumo, letras: &Letras, escala: f32, v: &Vista) -> Option<Desenho> {
    let mut px = Pixmap::new((LARGURA * escala) as u32, (ALTURA * escala) as u32)?;
    let c = Cores::de(r.escuro, &r.cor);
    px.fill(Color::from_rgba8(c.fundo[0], c.fundo[1], c.fundo[2], 255));
    let mut t = Tela { px, escala, letras, botoes: Vec::new(), mouse: v.mouse, c };
    topo(&mut t, r, v.fixada);

    let acao = |a: &'static str| Toque::Acao(a, Value::Null);
    let ligado = |sim: bool| if sim { Jeito::Ligado } else { Jeito::Comum };
    let (l, a) = (108.0, 36.0);
    let col = |i: u8| 12.0 + f32::from(i) * (l + 6.0);
    let pausar = if r.pausada { "Soltar alertas" } else { "Pausar alertas" };
    t.botao([col(0), 170.0, l, a], pausar, ligado(r.pausada), acao("pausar"));
    let calar = if r.muda { "Soltar voz" } else { "Calar voz" };
    t.botao([col(1), 170.0, l, a], calar, ligado(r.muda), acao("calar"));
    let limpar = if r.limpa { "Mostrar tela" } else { "Limpar tela" };
    t.botao([col(2), 170.0, l, a], limpar, ligado(r.limpa), acao("limpar"));
    t.botao([col(0), 211.0, l, a], "Pular", Jeito::Comum, acao("pular"));
    t.botao([col(1), 211.0, l, a], "Repetir", Jeito::Comum, acao("repetir"));
    t.botao([col(2), 211.0, l, a], "Parar sons", Jeito::Comum, acao("parar_sons"));

    let abas = [
        (Aba::Chat, "Chat".to_owned(), 60.0),
        (Aba::Agradecer, contado("Agradecer", r.agradecer.len()), 100.0),
        (Aba::Presentes, "Presentes".to_owned(), 89.0),
        (Aba::Chegando, "Chegando".to_owned(), 89.0),
        (Aba::Soltar, "Soltar".to_owned(), 112.0),
        (Aba::NoAr, contado("No ar", r.no_ar()), 113.0),
        (Aba::TelaEVoz, "Tela e voz".to_owned(), 113.0),
    ];
    let mut x = 12.0;
    for (i, (aba, nome, largo)) in abas.into_iter().enumerate() {
        // As listas em cima, os controles embaixo.
        if i == 4 {
            x = 12.0;
        }
        let y = if i < 4 { 254.0 } else { 286.0 };
        let jeito = if aba == v.aba { Jeito::Principal } else { Jeito::Comum };
        t.botao_letra([x, y, largo - 2.0, 28.0], &nome, 9.0, jeito, Toque::Aba(aba));
        x += largo;
    }

    let sobra = lista(&mut t, r, v);

    t.caixa([12.0, 594.0, 336.0, 1.0], 0.0, c.linha);
    t.botao([12.0, 602.0, 336.0, 38.0], "Voltar ao painel completo", Jeito::Principal, Toque::Painel);
    let rodape = match (v.recado, v.ram) {
        (Some(recado), _) => recado.to_owned(),
        (None, Some(ram)) => format!("O app está usando {} MB agora", ram.round() as u32),
        (None, None) => String::new(),
    };
    let w = t.mede(&rodape, 9.0, false);
    t.texto((LARGURA - w) / 2.0, 656.0, 336.0, &rodape, 9.0, false, c.suave);
    Some(Desenho { imagem: t.px, botoes: t.botoes, sobra })
}

fn contado(nome: &str, quantos: usize) -> String {
    match quantos {
        0 => nome.to_owned(),
        n => format!("{nome} ({n})"),
    }
}

/// Título, estado, números e o alerta da vez.
fn topo(t: &mut Tela, r: &Resumo, fixada: bool) {
    let c = t.c;
    t.texto(14.0, 21.0, 150.0, "Super econômico", 12.0, true, c.texto);
    let fixa = if fixada { Jeito::Principal } else { Jeito::Comum };
    t.botao([214.0, 8.0, 62.0, 27.0], "Fixada", fixa, Toque::Fixar);
    t.botao([282.0, 8.0, 30.0, 27.0], "–", Jeito::Comum, Toque::Minimizar);
    t.botao([318.0, 8.0, 30.0, 27.0], "×", Jeito::Comum, Toque::Fechar);

    t.caixa([14.0, 45.0, 9.0, 9.0], 5.0, if r.ao_vivo { VERDE } else { c.suave });
    let linha = match r.usuario.as_str() {
        "" => r.estado.to_owned(),
        u => format!("{} · @{u}", r.estado),
    };
    t.texto(29.0, 49.5, 315.0, &linha, 10.0, false, c.suave);

    let numeros = [
        ("Assistindo", r.assistindo),
        ("Moedas", r.moedas),
        ("Curtidas", r.curtidas),
        ("Seguidores", r.seguidores),
    ];
    for (i, (nome, valor)) in numeros.into_iter().enumerate() {
        let x = 12.0 + i as f32 * 85.0;
        t.cartao([x, 62.0, 81.0, 46.0], 10.0, c.chao, c.linha);
        t.texto(x + 9.0, 74.0, 66.0, nome, 8.5, false, c.suave);
        t.texto(x + 9.0, 94.0, 66.0, &numero(valor), 11.5, true, c.texto);
    }

    t.cartao([12.0, 114.0, 336.0, 50.0], 12.0, c.chao, c.linha);
    let largo = if r.na_fila > 0 { 232.0 } else { 312.0 };
    match &r.agora {
        Some((quem, que)) => {
            t.texto(24.0, 129.0, largo, quem, 11.5, true, c.texto);
            t.texto(24.0, 148.0, largo, que, 9.5, false, c.suave);
        }
        None => {
            let parado = if r.pausada { "Alertas pausados" } else { "Nenhum alerta na tela" };
            t.texto(24.0, 139.0, largo, parado, 10.0, false, c.suave);
        }
    }
    if r.na_fila > 0 {
        let texto = format!("Esvaziar ({})", r.na_fila);
        let toque = Toque::Acao("limpar_fila", Value::Null);
        t.botao_letra([262.0, 124.0, 78.0, 30.0], &texto, 9.0, Jeito::Comum, toque);
    }
}

/// A aba escolhida, desenhada à parte para poder rolar. Devolve quanto sobra.
fn lista(t: &mut Tela, r: &Resumo, v: &Vista) -> f32 {
    let c = t.c;
    let [x, y, l, a] = LISTA;
    t.cartao([x, y, l, a], 12.0, c.chao, c.linha);
    let (dentro_l, dentro_a) = (l - 2.0, a - 12.0);
    let Some(mut px) = Pixmap::new((dentro_l * t.escala) as u32, (dentro_a * t.escala) as u32)
    else {
        return 0.0;
    };
    px.fill(Color::from_rgba8(c.chao[0], c.chao[1], c.chao[2], 255));
    let mouse = (v.mouse.0 - x - 1.0, v.mouse.1 - y - 6.0);
    let mut d = Tela { px, escala: t.escala, letras: t.letras, botoes: Vec::new(), mouse, c };
    // O conteúdo é desenhado já deslocado; os botões guardam a posição na tela.
    let mut linha = 3.0 - v.rolagem;
    if v.aba != Aba::NoAr {
        if let Some(p) = r.pedidos.first() {
            linha = pedido(&mut d, linha, p);
        }
    }
    linha = match v.aba {
        Aba::Chat => linhas(&mut d, linha, &r.chat, "Os comentários aparecem aqui.", c.suave, false),
        Aba::Presentes => linhas(&mut d, linha, &r.presentes, "Os presentes aparecem aqui.", c.ouro, false),
        Aba::Chegando => linhas(&mut d, linha, &r.chegaram, "Seguidores e quem compartilha.", c.suave, false),
        Aba::Agradecer => linhas(&mut d, linha, &r.agradecer, "Ninguém esperando.", c.ouro, true),
        Aba::Soltar => soltar(&mut d, linha, r, v.aberto),
        Aba::NoAr => no_ar(&mut d, linha, r, v.apagar),
        Aba::TelaEVoz => tela_e_voz(&mut d, linha, r, v),
    };
    let sobra = (linha + v.rolagem + 4.0 - dentro_a).max(0.0);
    let (ox, oy) = (((x + 1.0) * t.escala) as i32, ((y + 6.0) * t.escala) as i32);
    colar(&mut t.px, &d.px, ox, oy);
    for mut b in d.botoes {
        // Só responde o que está à vista.
        let cima = b.area[1].max(0.0);
        let baixo = (b.area[1] + b.area[3]).min(dentro_a);
        if baixo - cima < 4.0 {
            continue;
        }
        b.area = [b.area[0] + x + 1.0, cima + y + 6.0, b.area[2], baixo - cima];
        t.botoes.push(b);
    }
    sobra
}

fn colar(destino: &mut Pixmap, origem: &Pixmap, x: i32, y: i32) {
    let (dl, da) = (destino.width() as usize, destino.height() as usize);
    let (l, x, y) = (origem.width() as usize, x as usize, y as usize);
    let cabe = l.min(dl.saturating_sub(x)) * 4;
    for (i, fileira) in origem.data().chunks_exact(l * 4).enumerate() {
        if y + i >= da {
            break;
        }
        let ini = ((y + i) * dl + x) * 4;
        destino.data_mut()[ini..ini + cabe].copy_from_slice(&fileira[..cabe]);
    }
}

fn pedido(d: &mut Tela, y: f32, p: &Pedido) -> f32 {
    let c = d.c;
    let altura = 70.0;
    d.cartao([8.0, y, 318.0, altura], 10.0, c.sup, c.forte);
    d.texto(18.0, y + 14.0, 298.0, &p.titulo, 10.5, true, c.texto);
    let quem = if p.ruim {
        format!("não achei a música que {} pediu", p.quem)
    } else {
        format!("música pedida por {}", p.quem)
    };
    d.texto(18.0, y + 30.0, 298.0, &quem, 9.0, false, c.suave);
    let sobre = |a: &'static str| Toque::Acao(a, json!({"id": p.id}));
    if !p.ruim {
        d.botao([16.0, y + 40.0, 148.0, 24.0], "Aprovar", Jeito::Principal, sobre("musica_aprovar"));
    }
    d.botao([170.0, y + 40.0, 148.0, 24.0], "Recusar", Jeito::Comum, sobre("musica_tirar"));
    y + altura + 6.0
}

fn linhas(
    d: &mut Tela,
    mut y: f32,
    lista: &[Linha],
    vazia: &str,
    cor_do_nome: Cor,
    agradece: bool,
) -> f32 {
    let c = d.c;
    if lista.is_empty() {
        d.texto(12.0, y + 12.0, 312.0, vazia, 10.0, false, c.suave);
        return y + 28.0;
    }
    for e in lista {
        let fim = if agradece { 288.0 } else { 326.0 };
        let lado = d.mede(&e.lado, 9.0, false);
        if !e.lado.is_empty() {
            d.texto(fim - lado, y + 10.0, lado + 1.0, &e.lado, 9.0, false, c.suave);
        }
        let largo = fim - lado - 20.0;
        let nome = d.mede(&e.nome, 10.0, true).min(120.0);
        d.texto(12.0, y + 10.0, 121.0, &e.nome, 10.0, true, cor_do_nome);
        d.texto(19.0 + nome, y + 10.0, largo - nome, &e.que, 10.0, false, c.texto);
        let copia = format!("{}: {}", e.nome, e.que);
        d.botoes.push(Botao { area: [8.0, y - 1.0, fim - 12.0, 23.0], toque: Toque::Linha(copia) });
        if agradece {
            let toque = Toque::Acao("agradecer", json!({"id": e.id}));
            d.botao_letra([296.0, y - 1.0, 30.0, 22.0], "Ok", 9.0, Jeito::Comum, toque);
        }
        y += 25.0;
    }
    y
}

fn titulo(d: &mut Tela, y: f32, nome: &str) -> f32 {
    let c = d.c;
    d.texto(10.0, y + 9.0, 312.0, nome, 9.0, true, c.suave);
    y + 20.0
}

/// Uma cor `#rrggbb`, escurecida ou clareada até dar para ler por cima do fundo.
fn cor_do_botao(texto: &str) -> Option<Cor> {
    let n = u32::from_str_radix(texto.strip_prefix('#')?, 16).ok()?;
    (texto.len() == 7).then(|| hex(n))
}

impl Resumo {
    /// Quantas coisas pedem um olhar na aba No ar.
    fn no_ar(&self) -> usize {
        self.pedidos.len() + self.soltas.iter().filter(|s| s.no_ar.is_some()).count()
    }
}

/// O toque de uma escolha; o que a live não vai ver sai com um aviso.
fn ao_soltar(r: &Resumo, s: &Solta, (_, acao, dados): &Escolha) -> Toque {
    let jogo = dados["qual"].as_str();
    let visto = s.no_ar.is_some() || jogo.map_or(s.visto, |j| r.tipos.iter().any(|t| t == j));
    match visto {
        true => Toque::Acao(acao, dados.clone()),
        false => Toque::SemOverlay(acao, dados.clone()),
    }
}

/// O que se solta na live, dois por linha, e a mesa de som.
fn soltar(d: &mut Tela, mut y: f32, r: &Resumo, aberto: Option<&str>) -> f32 {
    let c = d.c;
    y += 4.0;
    for par in r.soltas.chunks(2) {
        for (i, s) in par.iter().enumerate() {
            let toque = match (&s.no_ar, s.escolhas.as_slice()) {
                (None, []) => Toque::Dizer(s.falta),
                (Some(_), []) => Toque::Dizer("Já está no ar"),
                (None, [so]) => ao_soltar(r, s, so),
                _ => Toque::Abrir(s.id),
            };
            let area = [8.0 + i as f32 * 160.5, y, 157.0, 34.0];
            let (nome, jeito) = match &s.no_ar {
                Some(tempo) => (format!("{} · {tempo}", s.nome), Jeito::Ligado),
                None if aberto == Some(s.id) => (s.nome.clone(), Jeito::Principal),
                None => (s.nome.clone(), Jeito::Comum),
            };
            d.botao_letra(area, &nome, 10.0, jeito, toque);
        }
        y += 40.0;
        // As escolhas abrem logo abaixo da linha tocada.
        if let Some(s) = par.iter().find(|s| aberto == Some(s.id) && s.escolhas.len() + usize::from(s.no_ar.is_some()) > 1) {
            let altura = s.escolhas.len().div_ceil(3) as f32 * 36.0 + 6.0;
            d.caixa([4.0, y - 3.0, 326.0, altura], 8.0, c.linha);
            let botoes = s.escolhas.iter().map(|e| (e.0.clone(), Jeito::Comum, ao_soltar(r, s, e)));
            y = grade(d, y, botoes.collect()) + 6.0;
        }
    }
    if !r.mesa.is_empty() {
        y = titulo(d, y, "Mesa de som");
        for (i, (id, nome, cor)) in r.mesa.iter().enumerate() {
            let area = [8.0 + (i % 3) as f32 * 107.0, y + (i / 3) as f32 * 40.0, 104.0, 34.0];
            d.botao_letra(area, nome, 9.5, Jeito::Comum, Toque::Acao("mesa", json!({"id": id})));
            if let Some(cor) = cor_do_botao(cor) {
                d.caixa([area[0] + 8.0, area[1] + area[3] - 6.0, area[2] - 16.0, 3.0], 1.5, cor);
            }
        }
        y += r.mesa.len().div_ceil(3) as f32 * 40.0;
    }
    y
}

/// O que está acontecendo: alertas, música, dinâmicas e contadores.
fn no_ar(d: &mut Tela, mut y: f32, r: &Resumo, apagar: Option<&str>) -> f32 {
    let c = d.c;
    let comeco = y;
    if !r.fila.is_empty() {
        y = titulo(d, y, "Fila de alertas");
        y = linhas(d, y, &r.fila, "", c.suave, false);
    }
    if let Some(m) = &r.tocando {
        y = titulo(d, y, "Música tocando");
        d.texto(12.0, y + 8.0, 190.0, &m.titulo, 10.0, true, c.texto);
        d.texto(12.0, y + 23.0, 190.0, &m.artista, 9.0, false, c.suave);
        let so = |a: &'static str| Toque::Acao(a, Value::Null);
        if m.pausa {
            let nome = if m.tocando { "Pausar" } else { "Tocar" };
            d.botao([210.0, y + 2.0, 56.0, 28.0], nome, Jeito::Comum, so("musica_pausar"));
        }
        if m.proxima {
            d.botao([270.0, y + 2.0, 56.0, 28.0], "Passar", Jeito::Comum, so("musica_proxima"));
        }
        y += 38.0;
    }
    if !r.pedidos.is_empty() {
        y = titulo(d, y, "Músicas para aprovar");
        for p in &r.pedidos {
            y = pedido(d, y, p);
        }
    }
    for s in &r.soltas {
        let Some(tempo) = &s.no_ar else { continue };
        d.texto(12.0, y + 13.0, 318.0, &format!("{}  {tempo}", s.nome), 10.0, true, c.texto);
        let botoes = s.escolhas.iter().map(|e| (e.0.clone(), Jeito::Comum, ao_soltar(r, s, e)));
        y = grade(d, y + 26.0, botoes.collect());
    }
    if !r.contadores.is_empty() {
        y = titulo(d, y, "Contadores");
        for (id, nome, valor, passo, oculto) in &r.contadores {
            let muda = |q: i64| Toque::Acao("contador", json!({"id": id, "quanto": q}));
            let cor = if *oculto { c.suave } else { c.texto };
            d.texto(12.0, y + 14.0, 96.0, nome, 10.0, false, cor);
            d.botao([112.0, y, 30.0, 28.0], "–", Jeito::Comum, muda(-passo));
            d.meio([144.0, y, 46.0, 28.0], &valor.to_string(), 11.0, c.texto);
            d.botao([192.0, y, 30.0, 28.0], "+", Jeito::Comum, muda(*passo));
            let (olho, ver) = match oculto {
                true => ("Mostrar", Jeito::Ligado),
                false => ("Ocultar", Jeito::Comum),
            };
            let um = |a| Toque::Acao(a, json!({ "id": id }));
            d.botao([226.0, y, 66.0, 28.0], olho, ver, um("contador_ocultar"));
            // Apagar pede um segundo toque: não tem como desfazer daqui.
            match apagar == Some(id.as_str()) {
                true => d.botao([296.0, y, 30.0, 28.0], "?", Jeito::Ligado, um("contador_apagar")),
                false => d.botao([296.0, y, 30.0, 28.0], "×", Jeito::Comum, Toque::Apagar(id.clone())),
            }
            y += 34.0;
        }
    }
    if y == comeco {
        d.texto(12.0, y + 12.0, 312.0, "Nada rodando agora.", 10.0, false, c.suave);
        y += 28.0;
    }
    y
}

/// Cena, frase para a voz, OBS e quais overlays aparecem.
fn tela_e_voz(d: &mut Tela, mut y: f32, r: &Resumo, v: &Vista) -> f32 {
    let c = d.c;
    if r.cenas.len() > 1 {
        y = titulo(d, y, "Cena");
        let nomes: Vec<(String, Jeito, Toque)> = r
            .cenas
            .iter()
            .map(|(id, nome, ativa)| {
                let jeito = if *ativa { Jeito::Principal } else { Jeito::Comum };
                let toque = Toque::Acao("cena", json!({"cena": id}));
                (nome.clone(), jeito, toque)
            })
            .collect();
        y = grade(d, y, nomes);
    }
    y = titulo(d, y, "Falar uma frase");
    let campo = [8.0, y, 246.0, 32.0];
    d.cartao(campo, 9.0, c.sup, if v.digitando { c.cor } else { c.forte });
    if v.frase.is_empty() && !v.digitando {
        d.texto(18.0, y + 16.0, 226.0, "Escreva e a voz fala", 10.0, false, c.suave);
    } else {
        // Numa frase comprida, o que se vê é o fim dela.
        let mut fim = v.frase;
        while d.mede(fim, 10.0, false) > 222.0 {
            fim = &fim[fim.chars().next().map_or(0, char::len_utf8)..];
        }
        d.texto(18.0, y + 16.0, 228.0, fim, 10.0, false, c.texto);
        if v.digitando {
            let x = 19.0 + d.mede(fim, 10.0, false);
            d.caixa([x, y + 8.0, 1.5, 16.0], 0.0, c.cor);
        }
    }
    d.botoes.push(Botao { area: campo, toque: Toque::Frase });
    d.botao([260.0, y, 66.0, 32.0], "Falar", Jeito::Principal, Toque::Falar);
    y += 42.0;
    if let Some(o) = &r.obs {
        y = titulo(d, y, "OBS");
        let fazer = |dados| Toque::Acao("obs_fazer", dados);
        let mut botoes = Vec::new();
        if o.cenas.len() > 1 {
            for (nome, ativa) in &o.cenas {
                let jeito = if *ativa { Jeito::Principal } else { Jeito::Comum };
                botoes.push((nome.clone(), jeito, fazer(json!({"fazer": "cena", "cena": nome}))));
            }
            y = grade(d, y, std::mem::take(&mut botoes));
        }
        for (nome, mudo) in &o.sons {
            let (nome_do_botao, jeito) = match mudo {
                true => (format!("Mudo: {nome}"), Jeito::Ligado),
                false => (nome.clone(), Jeito::Comum),
            };
            botoes.push((nome_do_botao, jeito, fazer(json!({"fazer": "mudo", "fonte": nome}))));
        }
        let (gravar, jeito) = match o.gravando {
            true => ("Parar de gravar", Jeito::Ligado),
            false => ("Gravar", Jeito::Comum),
        };
        botoes.push((gravar.to_owned(), jeito, fazer(json!({"fazer": "gravar"}))));
        if o.replay {
            botoes.push(("Salvar replay".to_owned(), Jeito::Comum, fazer(json!({"fazer": "replay"}))));
        }
        y = grade(d, y, botoes);
    }
    if !r.overlays.is_empty() {
        y = titulo(d, y, "Overlays na tela");
        let botoes = r.overlays.iter().map(|(id, nome, na_tela)| {
            let jeito = if *na_tela { Jeito::Principal } else { Jeito::Comum };
            (nome.clone(), jeito, Toque::Acao("overlay_tela", json!({ "id": id })))
        });
        y = grade(d, y, botoes.collect());
    }
    y
}

/// Botões em três colunas.
fn grade(d: &mut Tela, y: f32, botoes: Vec<(String, Jeito, Toque)>) -> f32 {
    let linhas = botoes.len().div_ceil(3);
    for (i, (nome, jeito, toque)) in botoes.into_iter().enumerate() {
        let area = [8.0 + (i % 3) as f32 * 107.0, y + (i / 3) as f32 * 36.0, 104.0, 30.0];
        d.botao_letra(area, &nome, 9.5, jeito, toque);
    }
    y + linhas as f32 * 36.0 + 2.0
}

#[cfg(test)]
mod testes {
    use super::*;

    fn linha(id: &str, nome: &str, que: &str, lado: &str) -> Linha {
        Linha { id: id.into(), nome: nome.into(), que: que.into(), lado: lado.into() }
    }

    fn soltas() -> Vec<Solta> {
        let solta = |id, nome: &str, no_ar: Option<&str>, escolhas: &[(&str, &'static str)], visto| Solta {
            id,
            nome: nome.into(),
            no_ar: no_ar.map(Into::into),
            escolhas: escolhas.iter().map(|(n, a)| ((*n).to_owned(), *a, Value::Null)).collect(),
            falta: "Os pontos estão desligados",
            visto,
        };
        vec![
            solta("chuva", "Chuva", None, &[], true),
            solta("roleta", "Roleta", None, &[("Prêmios", "roleta"), ("Castigos", "roleta")], true),
            solta("enquete", "Enquete", None, &[("Qual jogo?", "enquete")], false),
            solta("batalha", "Batalha", Some("1:20"), &[("Encerrar", "batalha_fim")], true),
            solta("leilao", "Leilão", None, &[("Abrir", "leilao")], true),
            solta("jogo", "Jogo", None, &[("Chefão", "jogo_abrir"), ("Corrida", "jogo_abrir")], true),
            solta("maratona", "Maratona", None, &[("Começar o relógio", "maratona_iniciar")], true),
        ]
    }

    fn exemplo() -> Resumo {
        let chat = (0..30).map(|i| linha(&i.to_string(), "Ana", "boa noite gente, cheguei agora na live 🎉", ""));
        Resumo {
            cor: "azul".into(),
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
            fila: vec![linha("f", "João", "Galáxia", "")],
            chat: chat.collect(),
            agradecer: vec![linha("a1", "João", "Galáxia", "2 min")],
            pedidos: vec![Pedido { id: "m1".into(), titulo: "Legião Urbana - Tempo Perdido".into(), quem: "João".into(), ruim: false }],
            tocando: Some(Tocando { titulo: "Evidências".into(), artista: "Chitãozinho e Xororó".into(), tocando: true, pausa: true, proxima: true }),
            cenas: vec![("c1".into(), "Jogo".into(), true), ("c2".into(), "Conversa".into(), false)],
            soltas: soltas(),
            obs: Some(NoObs { cenas: vec![("Jogo".into(), true), ("Pausa".into(), false)], sons: vec![("Microfone".into(), true)], gravando: false, replay: true }),
            overlays: vec![("o1".into(), "Meta de presentes".into(), true), ("o2".into(), "Chat".into(), false)],
            contadores: vec![("k".into(), "Mortes".into(), 7, 1, false)],
            mesa: (0..7).map(|i| (format!("b{i}"), format!("Som {i}"), "#d92d2f".into())).collect(),
            ..Default::default()
        }
    }

    #[test]
    fn todas_as_abas_desenham_e_os_botoes_respondem() {
        let letras = Letras::do_sistema().expect("uma letra do sistema");
        let r = exemplo();
        let foto = std::env::var("OVERLAY_LIVE_FOTO").ok();
        let pinta = |aba, rolagem, nome: &str| {
            let v = Vista { mouse: (-1.0, -1.0), fixada: true, ram: Some(9.4), aba, rolagem, recado: None, apagar: None, aberto: Some("roleta"), frase: "boa noite, gente", digitando: true };
            let d = desenhar(&r, &letras, 1.0, &v).unwrap();
            if let Some(onde) = &foto {
                d.imagem.save_png(format!("{onde}-{nome}.png")).unwrap();
            }
            d
        };
        let tem = |d: &Desenho, t: Toque| d.botoes.iter().any(|b| b.toque == t);
        let chat = pinta(Aba::Chat, 0.0, "chat");
        assert!(chat.sobra > 0.0, "30 comentários rolam");
        assert!(tem(&chat, Toque::Acao("musica_aprovar", json!({"id": "m1"}))));
        assert!(tem(&chat, Toque::Acao("limpar_fila", Value::Null)));
        let em = |x, y| chat.botoes.iter().find(|b| b.tem(x, y)).map(|b| b.toque.clone());
        assert_eq!(em(60.0, 185.0), Some(Toque::Acao("pausar", Value::Null)));
        assert_eq!(em(100.0, 620.0), Some(Toque::Painel));
        assert_eq!(em(100.0, 21.0), None);
        // Nada da lista responde fora dela.
        assert!(chat.botoes.iter().all(|b| !matches!(b.toque, Toque::Linha(_)) || (b.area[1] >= LISTA[1] && b.area[1] + b.area[3] <= LISTA[1] + LISTA[3])));
        let obrigado = pinta(Aba::Agradecer, 0.0, "agradecer");
        assert!(tem(&obrigado, Toque::Acao("agradecer", json!({"id": "a1"}))));
        let alto = pinta(Aba::Soltar, 0.0, "soltar");
        assert!(tem(&alto, Toque::Dizer("Os pontos estão desligados")));
        assert!(tem(&alto, Toque::Abrir("roleta")));
        assert!(tem(&alto, Toque::Abrir("batalha")), "no ar, abre os controles");
        assert!(tem(&alto, Toque::SemOverlay("enquete", Value::Null)));
        assert!(tem(&alto, Toque::Acao("leilao", Value::Null)));
        assert!(!tem(&alto, Toque::Acao("mesa", json!({"id": "b6"}))), "ainda abaixo");
        let fim = pinta(Aba::Soltar, alto.sobra, "soltar-fim");
        assert!(tem(&fim, Toque::Acao("mesa", json!({"id": "b6"}))));
        let no_ar = pinta(Aba::NoAr, 0.0, "no-ar");
        let fim = pinta(Aba::NoAr, no_ar.sobra, "no-ar-fim");
        let nos_dois = |t: Toque| tem(&no_ar, t.clone()) || tem(&fim, t);
        assert!(nos_dois(Toque::Acao("batalha_fim", Value::Null)));
        assert!(nos_dois(Toque::Acao("contador", json!({"id": "k", "quanto": 1}))));
        let tela = pinta(Aba::TelaEVoz, 0.0, "tela");
        let fim = pinta(Aba::TelaEVoz, tela.sobra, "tela-fim");
        let nos_dois = |t: Toque| tem(&tela, t.clone()) || tem(&fim, t);
        assert!(nos_dois(Toque::Acao("cena", json!({"cena": "c2"}))));
        assert!(nos_dois(Toque::Frase) && nos_dois(Toque::Falar));
        assert!(nos_dois(Toque::Acao("obs_fazer", json!({"fazer": "mudo", "fonte": "Microfone"}))));
        assert!(nos_dois(Toque::Acao("overlay_tela", json!({"id": "o2"}))));
    }
}
