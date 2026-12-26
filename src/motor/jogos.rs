//! Jogos da tela: chefão, corrida, arena, palavra secreta e quiz, um por vez.

use std::collections::{HashMap, HashSet};

use serde_json::{Value, json};

use super::comunidade::simples;
use super::{EVENTO, Motor, Parte, Saida};
use crate::config::{Pergunta, QualJogo};
use crate::evento::{Evento, Resultado, Tipo};
use crate::sessao::Ranking;

const PASSO_DA_CORRIDA_MS: u64 = 250;
/// Um presente só dá até este tempo de turbo.
const TURBO_MS: u64 = 6_000;
/// O 3, 2, 1 antes da corrida e da arena.
const LARGADA_MS: u64 = 3_000;
/// Quanto um presente cura, no máximo.
const MAX_CURA: u64 = 60;
const GOLPE_MS: u64 = 700;
const GOLPE_FINAL_MS: u64 = 400;
/// Uma arena com muita cura não pode durar para sempre.
const MAX_ARENA_MS: u64 = 300_000;
/// Curtidas e comentários viram um golpe só a cada tanto.
const JUNTAR_MS: u64 = 500;
/// Quem repete comentário não bate mais forte.
const ENTRE_COMENTARIOS_MS: u64 = 2_000;
const RESPOSTA_MS: u64 = 6_000;
const MAX_VAGAS: u32 = 30;
/// O chefão entra em fúria abaixo desta parte da vida.
const FURIA: f64 = 0.3;

#[derive(Clone, Default)]
struct Jogador {
    usuario: String,
    nome: String,
    foto: Option<String>,
    teste: bool,
}

impl From<&Evento> for Jogador {
    fn from(e: &Evento) -> Self {
        Self {
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            teste: e.teste,
        }
    }
}

impl Jogador {
    fn com(&self, campo: &str, valor: impl Into<Value>) -> Value {
        let mut v = json!({"nome": self.nome, "foto": self.foto});
        v[campo] = valor.into();
        v
    }
}

#[derive(Clone, Copy, Default, PartialEq)]
enum Fase {
    #[default]
    Parado,
    Entrada,
    Vale,
    Fim,
}

#[derive(Default)]
enum Partida {
    #[default]
    Nenhuma,
    Chefe(Chefe),
    Corrida(Vec<Corredor>),
    Arena(Arena),
    Palavra(Palavra),
    Quiz(Quiz),
}

struct Golpe {
    quem: Jogador,
    dano: u64,
    quantidade: u32,
    por: &'static str,
}

struct Chefe {
    nivel: u32,
    vida: u64,
    vida_max: u64,
    danos: Ranking,
    /// Curtidas de cada um que ainda não deram um golpe.
    curtidas: HashMap<String, u32>,
    comentou: HashMap<String, u64>,
    juntos: Vec<Golpe>,
    mandar: Option<u64>,
    venceu: bool,
}

struct Corredor {
    quem: Jogador,
    x: f64,
    turbo: u64,
    lugar: usize,
}

struct Lutador {
    quem: Jogador,
    vida: u32,
    forca: u32,
    lugar: usize,
    /// Hora em que caiu, para a ordem no fim.
    caiu: u64,
    voltou: bool,
    /// Moedas que ainda não viraram cura.
    moedas: u64,
}

struct Arena {
    lutadores: Vec<Lutador>,
}

#[derive(Default)]
struct Palavra {
    texto: Vec<char>,
    dica: String,
    abertas: Vec<bool>,
    revela: u64,
    tentativas: u32,
    ultimas: Vec<Value>,
}

struct Quiz {
    perguntas: Vec<Pergunta>,
    rodada: usize,
    respostas: HashMap<String, (usize, u64, Jogador)>,
    mostra: bool,
    pontos: Ranking,
    acertaram: Vec<(u64, Jogador)>,
}

#[derive(Default)]
pub(super) struct Jogos {
    qual: QualJogo,
    fase: Fase,
    inicio: u64,
    fim: u64,
    proximo: Option<u64>,
    partida: Partida,
    vencedor: Option<Jogador>,
    podio: Vec<(Jogador, u64)>,
    /// Pessoas de teste não ganham pontos, e o ranking não guarda quem é.
    testes: HashSet<String>,
    contador: u64,
    rodada: u32,
    usadas: HashSet<String>,
}

impl Jogos {
    fn do_ranking(&self, r: &Ranking) -> Vec<(Jogador, u64)> {
        let um = |c: &crate::sessao::Colocado| {
            let quem = Jogador {
                usuario: c.usuario.clone(),
                nome: c.nome.clone(),
                foto: c.foto.clone(),
                teste: self.testes.contains(&c.usuario),
            };
            (quem, c.valor)
        };
        r.top.iter().map(um).collect()
    }
}

fn nome(qual: QualJogo) -> &'static str {
    match qual {
        QualJogo::Chefe => "chefe",
        QualJogo::Corrida => "corrida",
        QualJogo::Arena => "arena",
        QualJogo::Palavra => "palavra",
        QualJogo::Quiz => "quiz",
    }
}

fn ms(segundos: u32, min: u32, max: u32) -> u64 {
    u64::from(segundos.clamp(min, max)) * 1_000
}

/// Quantas letras separam uma palavra da outra.
fn distancia(a: &[char], b: &[char]) -> usize {
    let mut linha: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.iter().enumerate() {
        let mut canto = linha[0];
        linha[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let troca = canto + usize::from(ca != cb);
            canto = linha[j + 1];
            linha[j + 1] = troca.min(canto + 1).min(linha[j] + 1);
        }
    }
    linha[b.len()]
}

/// `b`, `B)` ou `2` escolhem a segunda opção.
fn letra(texto: &str, opcoes: usize) -> Option<usize> {
    let texto = texto.trim().trim_end_matches([')', '.', '!']);
    let mut letras = texto.chars();
    let (c, None) = (letras.next()?, letras.next()) else {
        return None;
    };
    let i = match c.to_ascii_lowercase() {
        c @ 'a'..='d' => c as usize - 'a' as usize,
        c @ '1'..='4' => c as usize - '1' as usize,
        _ => return None,
    };
    (i < opcoes).then_some(i)
}

impl Motor {
    pub(super) fn acao_de_jogo(
        &mut self,
        nome: &str,
        dados: &Value,
        agora: u64,
    ) -> Result<Option<()>, String> {
        match nome {
            // Na regra, a ação se chama só `jogo`.
            "jogo_abrir" | "jogo" => {
                let qual = serde_json::from_value(dados["qual"].clone());
                self.abrir_jogo(qual.map_err(|_| "esse jogo não existe")?, agora)?;
            }
            "jogo_comecar" => {
                if self.jogos.fase != Fase::Entrada {
                    return Err("não há entrada aberta".into());
                }
                self.fechar_a_entrada(agora)?;
            }
            "jogo_parar" => {
                self.jogos.fase = Fase::Parado;
                self.jogos.partida = Partida::Nenhuma;
                self.jogos.proximo = None;
            }
            "jogo_proximo" => self.proximo_jogo(agora)?,
            _ => return Ok(None),
        }
        self.sujar(Parte::Jogo);
        Ok(Some(()))
    }

    fn abrir_jogo(&mut self, qual: QualJogo, agora: u64) -> Result<(), String> {
        let config = &self.config.jogos;
        let (partida, fase, dura) = match qual {
            QualJogo::Chefe => {
                let c = self.novo_chefe(1, config.chefe.vida);
                let dura = ms(config.chefe.segundos, 10, 7_200);
                (Partida::Chefe(c), Fase::Vale, dura)
            }
            QualJogo::Corrida => {
                let espera = ms(config.corrida.espera, 5, 600);
                (Partida::Corrida(Vec::new()), Fase::Entrada, espera)
            }
            QualJogo::Arena => {
                let espera = ms(config.arena.espera, 5, 600);
                let arena = Arena {
                    lutadores: Vec::new(),
                };
                (Partida::Arena(arena), Fase::Entrada, espera)
            }
            QualJogo::Palavra => {
                let palavra = self.sortear_palavra()?;
                let dura = ms(self.config.jogos.palavra.segundos, 10, 3_600);
                (Partida::Palavra(palavra), Fase::Vale, dura)
            }
            QualJogo::Quiz => {
                let mut perguntas = config.quiz.lista.clone();
                perguntas.retain(Pergunta::serve);
                if perguntas.is_empty() {
                    return Err("escreva pelo menos uma pergunta com duas opções".into());
                }
                fastrand::shuffle(&mut perguntas);
                perguntas.truncate(config.quiz.rodadas.clamp(1, 50) as usize);
                let quiz = Quiz {
                    perguntas,
                    rodada: 0,
                    respostas: HashMap::new(),
                    mostra: false,
                    pontos: Ranking::default(),
                    acertaram: Vec::new(),
                };
                (
                    Partida::Quiz(quiz),
                    Fase::Vale,
                    ms(config.quiz.segundos, 5, 600),
                )
            }
        };
        let j = &mut self.jogos;
        j.rodada = if qual == j.qual { j.rodada + 1 } else { 1 };
        j.testes.clear();
        self.comecar_partida(qual, partida, fase, agora, dura);
        Ok(())
    }

    fn comecar_partida(
        &mut self,
        qual: QualJogo,
        partida: Partida,
        fase: Fase,
        agora: u64,
        dura: u64,
    ) {
        let revela = ms(self.config.jogos.palavra.revela, 1, 600);
        let j = &mut self.jogos;
        (j.qual, j.partida, j.fase) = (qual, partida, fase);
        (j.inicio, j.fim) = (agora, agora + dura);
        j.vencedor = None;
        j.podio.clear();
        j.proximo = match &j.partida {
            Partida::Palavra(_) => Some(j.fim.min(agora + revela)),
            _ => Some(j.fim),
        };
        if let Partida::Palavra(p) = &mut j.partida {
            p.revela = agora + revela;
        }
        self.sujar(Parte::Jogo);
    }

    fn novo_chefe(&self, nivel: u32, vida: u64) -> Chefe {
        let vida = vida.clamp(1, 1_000_000_000);
        Chefe {
            nivel,
            vida,
            vida_max: vida,
            danos: Ranking::default(),
            curtidas: HashMap::new(),
            comentou: HashMap::new(),
            juntos: Vec::new(),
            mandar: None,
            venceu: false,
        }
    }

    /// Só repete quando todas já saíram.
    fn sortear_palavra(&mut self) -> Result<Palavra, String> {
        let lista = &self.config.jogos.palavra.lista;
        let serve: Vec<_> = lista
            .iter()
            .filter(|p| !p.palavra.trim().is_empty())
            .collect();
        if serve.is_empty() {
            return Err("escreva pelo menos uma palavra".into());
        }
        let nova = |usadas: &HashSet<String>| {
            let novas = serve.iter().filter(|p| !usadas.contains(&p.palavra));
            fastrand::choice(novas.copied().collect::<Vec<_>>())
        };
        let sorteada = nova(&self.jogos.usadas).or_else(|| {
            self.jogos.usadas.clear();
            nova(&self.jogos.usadas)
        });
        let sorteada = sorteada.ok_or("escreva pelo menos uma palavra")?;
        self.jogos.usadas.insert(sorteada.palavra.clone());
        let texto: Vec<char> = sorteada.palavra.trim().chars().take(40).collect();
        Ok(Palavra {
            abertas: texto.iter().map(|c| !c.is_alphanumeric()).collect(),
            texto,
            dica: sorteada.dica.clone(),
            ..Default::default()
        })
    }

    fn proximo_jogo(&mut self, agora: u64) -> Result<(), String> {
        let fim = self.jogos.fase == Fase::Fim;
        match &self.jogos.partida {
            Partida::Chefe(c) if fim => {
                let config = &self.config.jogos.chefe;
                // Quem perdeu tenta o mesmo de novo.
                let (nivel, vida) = if c.venceu {
                    let vida = c.vida_max as f64 * config.cresce.clamp(1.0, 10.0);
                    (c.nivel + 1, vida.round() as u64)
                } else {
                    (c.nivel, c.vida_max)
                };
                let chefe = Partida::Chefe(self.novo_chefe(nivel, vida));
                let dura = ms(config.segundos, 10, 7_200);
                self.comecar_partida(QualJogo::Chefe, chefe, Fase::Vale, agora, dura);
                Ok(())
            }
            Partida::Palavra(_) => self.abrir_jogo(QualJogo::Palavra, agora),
            Partida::Nenhuma => Err("nenhum jogo está aberto".into()),
            _ if fim => self.abrir_jogo(self.jogos.qual, agora),
            _ => Err("espere este jogo acabar".into()),
        }
    }

    fn fechar_a_entrada(&mut self, agora: u64) -> Result<(), String> {
        let config = &self.config.jogos;
        let segundos = ms(config.corrida.segundos, 10, 600);
        let j = &mut self.jogos;
        let (quantos, dura) = match &j.partida {
            Partida::Corrida(c) => (c.len(), segundos),
            Partida::Arena(a) => (a.lutadores.len(), MAX_ARENA_MS),
            _ => return Ok(()),
        };
        if quantos < 2 {
            return Err("precisa de pelo menos duas pessoas".into());
        }
        j.fase = Fase::Vale;
        j.inicio = agora + LARGADA_MS;
        j.fim = j.inicio + dura;
        j.proximo = Some(j.inicio);
        self.sujar(Parte::Jogo);
        Ok(())
    }

    pub(super) fn proximo_dos_jogos(&self) -> Option<u64> {
        self.jogos.proximo
    }

    pub(super) fn jogos_na_hora(&mut self, agora: u64) {
        if self.jogos.proximo.is_none_or(|hora| agora < hora) {
            return;
        }
        if self.jogos.fase == Fase::Entrada {
            if let Err(motivo) = self.fechar_a_entrada(agora) {
                self.jogos.fase = Fase::Parado;
                self.jogos.partida = Partida::Nenhuma;
                self.jogos.proximo = None;
                self.sujar(Parte::Jogo);
                let v = format!("O jogo não começou: {motivo}.");
                let aviso = json!({"t": "aviso", "v": v}).to_string();
                self.saidas.push(Saida::Painel(aviso));
            }
            return;
        }
        match self.jogos.partida {
            Partida::Nenhuma => self.jogos.proximo = None,
            Partida::Chefe(_) => self.chefe_na_hora(agora),
            Partida::Corrida(_) => self.correr(agora),
            Partida::Arena(_) => self.lutar(agora),
            Partida::Palavra(_) => self.palavra_na_hora(agora),
            Partida::Quiz(_) => self.quiz_na_hora(agora),
        }
    }

    // ---- o que a live manda ----

    pub(super) fn jogo_presente(&mut self, e: &Evento, moedas: u64, agora: u64) {
        let config = &self.config.jogos;
        let turbo = config.corrida.turbo_moedas.max(1);
        let por_cura = config.arena.cura_moedas.max(1);
        let entra = config.arena.presente_entra;
        let vagas = config.arena.vagas.clamp(2, MAX_VAGAS) as usize;
        let por_moeda = config.chefe.por_moeda;
        let (fase, inicio) = (self.jogos.fase, self.jogos.inicio);
        match &mut self.jogos.partida {
            Partida::Chefe(_) if fase == Fase::Vale => {
                let dano = moedas as f64 * por_moeda.max(0.0);
                self.bater(&e.into(), dano as u64, "presente", Some(e), agora);
            }
            Partida::Corrida(corredores) if fase == Fase::Vale => {
                let dele = |c: &&mut Corredor| c.quem.usuario == e.usuario && c.lugar == 0;
                if let Some(c) = corredores.iter_mut().find(dele) {
                    let dura = (moedas.saturating_mul(1_000) / turbo).min(TURBO_MS);
                    c.turbo = c.turbo.max(agora).max(inicio) + dura;
                    self.sujar(Parte::Jogo);
                }
            }
            Partida::Arena(a) => {
                let cabe = a.lutadores.len() < vagas;
                let dele = a.lutadores.iter_mut().find(|l| l.quem.usuario == e.usuario);
                match dele {
                    Some(l) if fase == Fase::Vale && (l.vida > 0 || !l.voltou) => {
                        // Um combo barato chega aos poucos e vale o mesmo que um presente caro.
                        l.moedas = l.moedas.saturating_add(moedas);
                        let cura = (l.moedas.saturating_mul(10) / por_cura).min(MAX_CURA) as u32;
                        if cura == 0 || (l.vida == 0 && cura < 10) {
                            return;
                        }
                        if l.vida == 0 {
                            (l.voltou, l.lugar) = (true, 0);
                        }
                        l.vida = (l.vida + cura).min(100);
                        l.forca = (l.forca + u32::from(cura >= 10)).min(5);
                        l.moedas = 0;
                        let quem = l.quem.clone();
                        let extra = json!({"cura": true, "alvo": quem.usuario});
                        self.golpe("arena", &quem, cura.into(), "presente", Some(e), extra);
                        self.sujar(Parte::Jogo);
                    }
                    None if fase == Fase::Entrada && entra && cabe => {
                        a.lutadores.push(lutador(e.into()));
                        if a.lutadores.len() == vagas {
                            self.jogos.proximo = Some(agora);
                        }
                        self.sujar(Parte::Jogo);
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }

    pub(super) fn jogo_curtidas(&mut self, e: &Evento, agora: u64) {
        let por_10 = u64::from(self.config.jogos.chefe.por_10_curtidas);
        let vale = self.config.jogos.corrida.curtida;
        let correndo = agora >= self.jogos.inicio;
        if self.jogos.fase != Fase::Vale {
            return;
        }
        match &mut self.jogos.partida {
            Partida::Chefe(c) => {
                let dela = c.curtidas.entry(e.usuario.clone()).or_default();
                *dela += e.soma;
                let dezenas = *dela / 10;
                *dela %= 10;
                if dezenas > 0 && por_10 > 0 {
                    let dano = u64::from(dezenas) * por_10;
                    self.juntar_golpe(e, dano, dezenas * 10, "curtidas", agora);
                }
            }
            Partida::Corrida(corredores) if vale && correndo => {
                empurrar(
                    corredores,
                    &e.usuario,
                    (f64::from(e.soma) * 0.000_4).min(0.01),
                );
            }
            _ => {}
        }
    }

    /// `true` se o comentário era uma jogada.
    pub(super) fn jogo_comentario(&mut self, e: &Evento, agora: u64) -> bool {
        let config = &self.config.jogos;
        let texto = simples(&e.texto);
        let por_comentario = u64::from(config.chefe.por_comentario);
        let (entra, vagas) = match self.jogos.qual {
            QualJogo::Corrida => (&config.corrida.entra, config.corrida.vagas),
            _ => (&config.arena.entra, config.arena.vagas),
        };
        let quer_entrar = !entra.trim().is_empty() && texto == simples(entra);
        let vagas = vagas.clamp(2, MAX_VAGAS) as usize;
        let mut lotou = false;
        let j = &mut self.jogos;
        match (j.fase, &mut j.partida) {
            (Fase::Entrada, Partida::Corrida(c)) if quer_entrar => {
                if c.len() < vagas && !c.iter().any(|c| c.quem.usuario == e.usuario) {
                    c.push(Corredor {
                        quem: e.into(),
                        x: 0.0,
                        turbo: 0,
                        lugar: 0,
                    });
                    lotou = c.len() == vagas;
                }
            }
            (Fase::Entrada, Partida::Arena(a)) if quer_entrar => {
                let l = &mut a.lutadores;
                if l.len() < vagas && !l.iter().any(|l| l.quem.usuario == e.usuario) {
                    l.push(lutador(e.into()));
                    lotou = l.len() == vagas;
                }
            }
            (Fase::Vale, Partida::Corrida(c)) => {
                if agora >= j.inicio {
                    empurrar(c, &e.usuario, 0.004);
                }
                return false;
            }
            (Fase::Vale, Partida::Chefe(c)) => {
                let ultimo = c.comentou.insert(e.usuario.clone(), agora);
                let pode = ultimo.is_none_or(|u| agora >= u + ENTRE_COMENTARIOS_MS);
                if pode && por_comentario > 0 {
                    self.juntar_golpe(e, por_comentario, 1, "comentario", agora);
                } else if let (false, Some(u), Partida::Chefe(c)) =
                    (pode, ultimo, &mut self.jogos.partida)
                {
                    c.comentou.insert(e.usuario.clone(), u);
                }
                return false;
            }
            (Fase::Vale, Partida::Palavra(p)) => {
                let tentou: Vec<char> = texto.chars().collect();
                let certa: String = p.texto.iter().collect();
                let certa: Vec<char> = simples(&certa).chars().collect();
                if tentou.len().abs_diff(certa.len()) > 3 {
                    return false;
                }
                p.tentativas += 1;
                if tentou == certa {
                    self.acabar_a_palavra(Some(e.into()), agora);
                } else {
                    let perto = distancia(&tentou, &certa) <= 1 + certa.len() / 8;
                    let quem = Jogador::from(e);
                    let mut v = quem.com("texto", e.texto.trim());
                    v["perto"] = json!(perto);
                    p.ultimas.insert(0, v);
                    p.ultimas.truncate(4);
                }
            }
            (Fase::Vale, Partida::Quiz(q)) if !q.mostra => {
                let opcoes = q.perguntas[q.rodada].opcoes().count();
                let mut todas = q.perguntas[q.rodada].opcoes();
                let inteira = || todas.position(|o| simples(o) == texto);
                let Some(i) = letra(&e.texto, opcoes).or_else(inteira) else {
                    return false;
                };
                let demorou = agora.saturating_sub(j.inicio);
                let resposta = (i, demorou, e.into());
                q.respostas.entry(e.usuario.clone()).or_insert(resposta);
            }
            _ => return false,
        }
        if lotou {
            // Sem vaga sobrando não há o que esperar.
            self.jogos.proximo = Some(agora);
        }
        self.sujar(Parte::Jogo);
        true
    }

    fn golpe(
        &mut self,
        jogo: &str,
        quem: &Jogador,
        dano: u64,
        por: &str,
        e: Option<&Evento>,
        extra: Value,
    ) {
        self.jogos.contador += 1;
        let mut v = json!({
            "id": format!("golpe-{}", self.jogos.contador), "tipo": "golpe", "jogo": jogo,
            "nome": quem.nome, "foto": quem.foto, "usuario": quem.usuario,
            "dano": dano, "por": por, "critico": false, "cura": false, "caiu": false,
        });
        if let Some(e) = e {
            v["presente"] = json!(e.presente);
            v["imagem"] = json!(e.imagem);
            v["quantidade"] = json!(e.soma);
        }
        for (campo, valor) in extra.as_object().into_iter().flatten() {
            v[campo] = valor.clone();
        }
        let mensagem = json!({"t": "evento", "v": v}).to_string();
        self.saidas.push(Saida::Todos(EVENTO, mensagem));
    }

    /// O fim de qualquer jogo: pódio, pontos e o aviso para as regras.
    fn acabar_jogo(&mut self, podio: Vec<(Jogador, u64)>, venceu: bool, texto: String, agora: u64) {
        let config = &self.config.jogos;
        let premios = [config.premio, config.segundo, config.terceiro];
        let j = &mut self.jogos;
        j.fase = Fase::Fim;
        j.proximo = None;
        j.fim = agora;
        j.contador += 1;
        j.podio = podio;
        j.podio.truncate(3);
        j.vencedor = venceu
            .then(|| j.podio.first().map(|p| p.0.clone()))
            .flatten();
        let ganhou = j.podio.first().map(|p| p.0.clone()).unwrap_or_default();
        let id = format!("jogo-{agora}-{}", j.contador);
        let qual = nome(j.qual).to_owned();
        if venceu {
            for ((quem, _), premio) in j.podio.clone().iter().zip(premios) {
                let e = Evento {
                    nome: quem.nome.clone(),
                    usuario: quem.usuario.clone(),
                    foto: quem.foto.clone(),
                    teste: quem.teste,
                    ..Default::default()
                };
                self.ganhar(&e, premio.into(), "Jogo", agora);
            }
        }
        let e = Evento {
            id,
            tipo: Tipo::Jogo,
            nome: ganhou.nome,
            usuario: ganhou.usuario,
            foto: ganhou.foto,
            teste: ganhou.teste,
            texto,
            quantidade: 1,
            resultado: Some(Resultado {
                id: qual,
                indice: if venceu { 0 } else { -1 },
            }),
            ..Default::default()
        };
        self.anunciar(e, agora);
        self.sujar(Parte::Jogo);
    }

    // ---- chefão ----

    fn bater(
        &mut self,
        quem: &Jogador,
        dano: u64,
        por: &'static str,
        e: Option<&Evento>,
        agora: u64,
    ) {
        let chance = self.config.jogos.chefe.critico;
        let Partida::Chefe(c) = &mut self.jogos.partida else {
            return;
        };
        if dano == 0 || c.vida == 0 {
            return;
        }
        let critico = fastrand::u32(0..100) < chance;
        let dano = if critico { dano * 2 } else { dano }.min(c.vida);
        c.vida -= dano;
        c.danos
            .somar(&quem.usuario, &quem.nome, quem.foto.as_ref(), dano);
        let caiu = c.vida == 0;
        c.venceu = caiu;
        if quem.teste {
            self.jogos.testes.insert(quem.usuario.clone());
        }
        let extra = json!({"critico": critico, "caiu": caiu});
        self.golpe("chefe", quem, dano, por, e, extra);
        self.sujar(Parte::Jogo);
        if caiu {
            self.acabar_o_chefe(true, agora);
        }
    }

    fn acabar_o_chefe(&mut self, venceu: bool, agora: u64) {
        let Partida::Chefe(c) = &self.jogos.partida else {
            return;
        };
        let podio = self.jogos.do_ranking(&c.danos);
        let config = &self.config.jogos.chefe;
        let texto = if venceu {
            format!("{} caiu", config.nome)
        } else {
            config.castigo.clone()
        };
        self.acabar_jogo(podio, venceu, texto, agora);
    }

    fn juntar_golpe(&mut self, e: &Evento, dano: u64, n: u32, por: &'static str, agora: u64) {
        let Partida::Chefe(c) = &mut self.jogos.partida else {
            return;
        };
        let mut juntos = c.juntos.iter_mut();
        match juntos.find(|g| g.por == por && g.quem.usuario == e.usuario) {
            Some(g) => {
                g.dano += dano;
                g.quantidade += n;
            }
            None => c.juntos.push(Golpe {
                quem: e.into(),
                dano,
                quantidade: n,
                por,
            }),
        }
        let mandar = *c.mandar.get_or_insert(agora + JUNTAR_MS);
        self.jogos.proximo = Some(mandar.min(self.jogos.fim));
    }

    fn chefe_na_hora(&mut self, agora: u64) {
        let Partida::Chefe(c) = &mut self.jogos.partida else {
            return;
        };
        c.mandar = None;
        let juntos = std::mem::take(&mut c.juntos);
        self.jogos.proximo = Some(self.jogos.fim);
        for g in juntos {
            let e = Evento {
                soma: g.quantidade,
                ..Default::default()
            };
            self.bater(&g.quem, g.dano, g.por, Some(&e), agora);
        }
        if self.jogos.fase == Fase::Vale && agora >= self.jogos.fim {
            self.acabar_o_chefe(false, agora);
        }
    }

    // ---- corrida ----

    fn correr(&mut self, agora: u64) {
        let segundos = f64::from(self.config.jogos.corrida.segundos.clamp(10, 600));
        let j = &mut self.jogos;
        let (fim, inicio) = (j.fim, j.inicio);
        let Partida::Corrida(corredores) = &mut j.partida else {
            return;
        };
        // Sem ajuda nenhuma, chega um pouco antes de o tempo acabar.
        let passo = PASSO_DA_CORRIDA_MS as f64 / 1_000.0 / (segundos * 0.8);
        let lider = corredores.iter().map(|c| c.x).fold(0.0, f64::max);
        let ja = corredores.iter().filter(|c| c.lugar > 0).count();
        let mut chegaram = Vec::new();
        for (i, c) in corredores.iter_mut().enumerate() {
            if c.lugar > 0 {
                continue;
            }
            let mut anda = passo * (0.5 + fastrand::f64());
            if c.turbo > agora {
                anda *= 2.2;
            }
            if lider - c.x > 0.15 {
                anda *= 1.25;
            }
            c.x += anda;
            if c.x >= 1.0 {
                chegaram.push((c.x, i));
            }
        }
        chegaram.sort_by(|a, b| b.0.total_cmp(&a.0));
        for (n, (_, i)) in chegaram.iter().enumerate() {
            corredores[*i].x = 1.0;
            corredores[*i].lugar = ja + n + 1;
        }
        let total = ja + chegaram.len();
        let acabou = total >= corredores.len().min(3) || agora >= fim;
        if acabou {
            // Quem não chegou fica pela distância.
            let mut faltam: Vec<usize> = (0..corredores.len())
                .filter(|&i| corredores[i].lugar == 0)
                .collect();
            faltam.sort_by(|&a, &b| corredores[b].x.total_cmp(&corredores[a].x));
            for (n, i) in faltam.into_iter().enumerate() {
                corredores[i].lugar = total + n + 1;
            }
            let mut ordem: Vec<&Corredor> = corredores.iter().collect();
            ordem.sort_by_key(|c| c.lugar);
            let tempo = (agora - inicio) / 1_000;
            let podio = ordem.into_iter().take(3).map(|c| (c.quem.clone(), tempo));
            let podio: Vec<_> = podio.collect();
            let texto = format!("{} venceu a corrida", podio[0].0.nome);
            self.acabar_jogo(podio, true, texto, agora);
        } else {
            j.proximo = Some(agora + PASSO_DA_CORRIDA_MS);
        }
        self.sujar(Parte::Jogo);
    }

    // ---- arena ----

    fn lutar(&mut self, agora: u64) {
        let fim = self.jogos.fim;
        let Partida::Arena(a) = &mut self.jogos.partida else {
            return;
        };
        let vivos: Vec<usize> = (0..a.lutadores.len())
            .filter(|&i| a.lutadores[i].vida > 0)
            .collect();
        if vivos.len() > 1 && agora < fim {
            let peso = |i: &usize| a.lutadores[*i].forca + 1;
            let mut sorte = fastrand::u32(0..vivos.iter().map(peso).sum());
            let mut bate = vivos[0];
            for i in &vivos {
                if sorte < peso(i) {
                    bate = *i;
                    break;
                }
                sorte -= peso(i);
            }
            let outros: Vec<usize> = vivos.iter().copied().filter(|&i| i != bate).collect();
            let leva = outros[fastrand::usize(0..outros.len())];
            let critico = fastrand::u32(0..100) < 15;
            let dano = fastrand::u32(8..=18) + a.lutadores[bate].forca * 3;
            let dano = if critico { dano * 2 } else { dano }.min(a.lutadores[leva].vida);
            let caiu = {
                let l = &mut a.lutadores[leva];
                l.vida -= dano;
                l.vida == 0
            };
            if caiu {
                a.lutadores[leva].lugar = vivos.len();
                a.lutadores[leva].caiu = agora;
            }
            let sobram = vivos.len() - usize::from(caiu);
            let quem = a.lutadores[bate].quem.clone();
            let alvo = a.lutadores[leva].quem.usuario.clone();
            let espera = if sobram <= 3 {
                GOLPE_FINAL_MS
            } else {
                GOLPE_MS
            };
            self.jogos.proximo = Some(agora + espera);
            let extra = json!({"alvo": alvo, "critico": critico, "caiu": caiu});
            self.golpe("arena", &quem, dano.into(), "luta", None, extra);
            self.sujar(Parte::Jogo);
            if sobram > 1 {
                return;
            }
        }
        let Partida::Arena(a) = &mut self.jogos.partida else {
            return;
        };
        // Quem ainda está de pé vem antes, pela vida que sobrou; depois, quem caiu por último.
        let mut ordem: Vec<usize> = (0..a.lutadores.len()).collect();
        ordem.sort_by_key(|&i| {
            let l = &a.lutadores[i];
            std::cmp::Reverse((l.vida, l.caiu))
        });
        for (n, &i) in ordem.iter().enumerate() {
            a.lutadores[i].lugar = n + 1;
        }
        let podio = ordem.iter().take(3).map(|&i| {
            let l = &a.lutadores[i];
            (l.quem.clone(), l.vida.into())
        });
        let podio: Vec<_> = podio.collect();
        let texto = format!("{} venceu a arena", podio[0].0.nome);
        self.acabar_jogo(podio, true, texto, agora);
    }

    // ---- palavra secreta ----

    fn palavra_na_hora(&mut self, agora: u64) {
        let revela = ms(self.config.jogos.palavra.revela, 1, 600);
        let fim = self.jogos.fim;
        if agora >= fim {
            return self.acabar_a_palavra(None, agora);
        }
        let Partida::Palavra(p) = &mut self.jogos.partida else {
            return;
        };
        let fechadas: Vec<usize> = (0..p.abertas.len()).filter(|&i| !p.abertas[i]).collect();
        // A última letra é de quem acertar.
        if fechadas.len() > 1 {
            p.abertas[fechadas[fastrand::usize(0..fechadas.len())]] = true;
        }
        p.revela = agora + revela;
        self.jogos.proximo = Some(p.revela.min(fim));
        self.sujar(Parte::Jogo);
    }

    fn acabar_a_palavra(&mut self, quem: Option<Jogador>, agora: u64) {
        let Partida::Palavra(p) = &mut self.jogos.partida else {
            return;
        };
        p.abertas.fill(true);
        let texto = p.texto.iter().collect();
        let demorou = agora.saturating_sub(self.jogos.inicio) / 1_000;
        let venceu = quem.is_some();
        let podio = quem.into_iter().map(|q| (q, demorou)).collect();
        self.acabar_jogo(podio, venceu, texto, agora);
    }

    // ---- quiz ----

    fn quiz_na_hora(&mut self, agora: u64) {
        let config = &self.config.jogos.quiz;
        let (dura, rapido) = (ms(config.segundos, 5, 600), config.rapido);
        let j = &mut self.jogos;
        let Partida::Quiz(q) = &mut j.partida else {
            return;
        };
        if !q.mostra {
            let certa = q.perguntas[q.rodada].certa();
            for (i, demorou, quem) in q.respostas.values() {
                if *i != certa {
                    continue;
                }
                let desconto = if rapido {
                    500 * demorou.min(&dura) / dura
                } else {
                    0
                };
                q.pontos.somar(
                    &quem.usuario,
                    &quem.nome,
                    quem.foto.as_ref(),
                    1_000 - desconto,
                );
                if quem.teste {
                    j.testes.insert(quem.usuario.clone());
                }
                q.acertaram.push((*demorou, quem.clone()));
            }
            q.acertaram.sort_by_key(|a| a.0);
            q.acertaram.truncate(5);
            q.mostra = true;
            j.fim = agora + RESPOSTA_MS;
            j.proximo = Some(j.fim);
        } else if q.rodada + 1 < q.perguntas.len() {
            q.rodada += 1;
            q.mostra = false;
            q.respostas.clear();
            q.acertaram.clear();
            (j.inicio, j.fim) = (agora, agora + dura);
            j.proximo = Some(j.fim);
        } else {
            let Partida::Quiz(q) = &self.jogos.partida else {
                return;
            };
            let podio = self.jogos.do_ranking(&q.pontos);
            let texto = match podio.first() {
                Some(p) => format!("{} venceu o quiz", p.0.nome),
                None => "Ninguém acertou".into(),
            };
            let venceu = !podio.is_empty();
            self.acabar_jogo(podio, venceu, texto, agora);
        }
        self.sujar(Parte::Jogo);
    }

    // ---- para as páginas ----

    pub(super) fn parte_jogo(&self) -> Value {
        let j = &self.jogos;
        let config = &self.config.jogos;
        let fase = match j.fase {
            Fase::Parado => "parado",
            Fase::Entrada => "entrada",
            Fase::Vale => "vale",
            Fase::Fim => "fim",
        };
        let podio: Vec<Value> = j.podio.iter().map(|(q, v)| q.com("valor", *v)).collect();
        let mut v = json!({
            "qual": nome(j.qual), "fase": fase, "inicio": j.inicio, "fim": j.fim, "podio": podio,
            "vencedor": j.vencedor.as_ref().map(|q| json!({"nome": q.nome, "foto": q.foto})),
        });
        let do_ranking = |r: &Ranking, campo: &str| -> Value {
            let top = r.top.iter().take(5);
            top.map(|c| {
                let mut v = json!({"nome": c.nome, "foto": c.foto});
                v[campo] = json!(c.valor);
                v
            })
            .collect()
        };
        let mais = match &j.partida {
            Partida::Nenhuma => json!({}),
            Partida::Chefe(c) => json!({
                "nome": config.chefe.nome, "cara": config.chefe.cara, "nivel": c.nivel,
                "vida": c.vida, "vida_max": c.vida_max, "castigo": config.chefe.castigo,
                "furia": c.vida > 0 && (c.vida as f64) < c.vida_max as f64 * FURIA,
                "top": do_ranking(&c.danos, "dano"), "venceu": c.venceu,
            }),
            Partida::Corrida(corredores) => {
                let um = |c: &Corredor| {
                    json!({
                        "usuario": c.quem.usuario, "nome": c.quem.nome, "foto": c.quem.foto,
                        "x": (c.x * 1_000.0).round() / 1_000.0, "turbo": c.turbo, "lugar": c.lugar,
                    })
                };
                json!({
                    "entra": config.corrida.entra,
                    "vagas": config.corrida.vagas.clamp(2, MAX_VAGAS),
                    "corredores": corredores.iter().map(um).collect::<Vec<_>>(),
                })
            }
            Partida::Arena(a) => {
                let um = |l: &Lutador| {
                    json!({
                        "usuario": l.quem.usuario, "nome": l.quem.nome, "foto": l.quem.foto,
                        "vida": l.vida, "forca": l.forca, "vivo": l.vida > 0, "lugar": l.lugar,
                    })
                };
                json!({
                    "entra": config.arena.entra,
                    "vagas": config.arena.vagas.clamp(2, MAX_VAGAS),
                    "lutadores": a.lutadores.iter().map(um).collect::<Vec<_>>(),
                    "vivos": a.lutadores.iter().filter(|l| l.vida > 0).count(),
                })
            }
            Partida::Palavra(p) => {
                // O link da tela é aberto: letra escondida não sai daqui.
                let letras = p.texto.iter().zip(&p.abertas);
                let letras = letras.map(|(c, aberta)| aberta.then(|| c.to_uppercase().to_string()));
                json!({
                    "dica": p.dica, "letras": letras.collect::<Vec<_>>(), "rodada": j.rodada,
                    "tentativas": p.tentativas, "ultimas": p.ultimas, "revela": p.revela,
                    "texto": (j.fase == Fase::Fim).then(|| p.texto.iter().collect::<String>()),
                })
            }
            Partida::Quiz(q) => {
                let pergunta = &q.perguntas[q.rodada];
                let mut contas = vec![0; pergunta.opcoes().count()];
                for (i, _, _) in q.respostas.values() {
                    contas[*i] += 1;
                }
                let acertaram = q.acertaram.iter().map(|(ms, quem)| quem.com("ms", *ms));
                json!({
                    "pergunta": pergunta.pergunta,
                    "opcoes": pergunta.opcoes().collect::<Vec<_>>(),
                    "rodada": q.rodada + 1, "rodadas": q.perguntas.len(),
                    "respostas": contas, "total": q.respostas.len(), "mostra": q.mostra,
                    "certa": q.mostra.then(|| pergunta.certa()),
                    "acertaram": acertaram.collect::<Vec<_>>(),
                    "top": do_ranking(&q.pontos, "pontos"),
                })
            }
        };
        for (campo, valor) in mais.as_object().into_iter().flatten() {
            v[campo] = valor.clone();
        }
        v
    }
}

fn lutador(quem: Jogador) -> Lutador {
    Lutador {
        quem,
        vida: 100,
        forca: 1,
        lugar: 0,
        caiu: 0,
        voltou: false,
        moedas: 0,
    }
}

fn empurrar(corredores: &mut [Corredor], usuario: &str, quanto: f64) {
    let dele = |c: &&mut Corredor| c.quem.usuario == usuario && c.lugar == 0;
    if let Some(c) = corredores.iter_mut().find(dele) {
        // Quem cruza a linha é o passo da corrida.
        c.x = (c.x + quanto).min(0.999);
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn letras_do_quiz() {
        assert_eq!(letra(" B) ", 4), Some(1));
        assert_eq!(letra("4", 4), Some(3));
        assert_eq!(letra("d", 2), None);
        assert_eq!(letra("abacate", 4), None);
        assert_eq!(letra("é", 4), None);
    }

    #[test]
    fn distancia_entre_palavras() {
        let d = |a: &str, b: &str| {
            let v = |t: &str| t.chars().collect::<Vec<_>>();
            distancia(&v(a), &v(b))
        };
        assert_eq!(d("abacate", "abacate"), 0);
        assert_eq!(d("abacte", "abacate"), 1);
        assert_eq!(d("gato", "rato"), 1);
        assert_eq!(d("", "sol"), 3);
    }
}
