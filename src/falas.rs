//! O que a voz fala: limpa o texto dos comentários e cuida da ordem. Uma fala
//! por vez; a próxima só começa quando a anterior termina.

use std::collections::VecDeque;

use serde::Serialize;
use serde_json::{Value, json};

use crate::config::{self, ModoBloqueio, Risada};
use crate::evento::{Evento, Selo, Tipo};
use crate::jeitos;
use crate::proibidas;
use crate::risada;

const MAX_AGRADECIMENTOS: usize = 12;
const MAX_RECUSADAS: usize = 12;
/// Quantas frases lidas o histórico guarda.
const MAX_LIDAS: usize = 200;
/// Respiro entre duas falas.
const RESPIRO_MS: u64 = 250;
/// Se o Windows não devolver o áudio nesse tempo, a fila segue.
const DESISTIR_MS: u64 = 15_000;
/// Com tantas esperando, `acelera` passa a valer.
const APRESSAR: usize = 3;
const PRESSA: f64 = 1.25;

/// Como falar: a voz e os ajustes dela.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Jeito {
    /// Nome da voz do Windows; vazio usa a padrão em português.
    pub voz: String,
    pub velocidade: f64,
    pub tom: f64,
    pub efeito: String,
    /// Escolhe uma voz instalada por este número, sempre a mesma.
    pub sorteio: Option<u64>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Fala {
    pub id: u64,
    pub tipo: Tipo,
    pub usuario: String,
    pub nome: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub selos: Vec<Selo>,
    pub foto: Option<String>,
    pub imagem: Option<String>,
    pub texto: String,
    #[serde(skip)]
    pub jeito: Jeito,
    #[serde(skip)]
    pub do_botao: Option<DoBotao>,
}

/// O botão da mesa de sons que pediu a fala, com o volume dele.
#[derive(Clone, Debug, PartialEq)]
pub struct DoBotao {
    pub id: String,
    pub volume: u8,
}

#[derive(Debug, PartialEq, Serialize)]
struct Recusada {
    tipo: Tipo,
    usuario: String,
    nome: String,
    foto: Option<String>,
    texto: String,
    motivo: &'static str,
}

/// Uma frase que a voz leu.
#[derive(Debug, PartialEq, Serialize)]
struct Lida {
    hora: u64,
    tipo: Tipo,
    usuario: String,
    nome: String,
    foto: Option<String>,
    texto: String,
}

#[derive(Default, Serialize)]
pub struct Falas {
    falando: Option<Fala>,
    espera: VecDeque<Fala>,
    recusadas: VecDeque<Recusada>,
    /// O que já foi lido, do mais novo ao mais antigo. Vai numa parte só dela.
    #[serde(skip)]
    lidas: VecDeque<Lida>,
    /// Por que a voz não funciona neste computador.
    erro: String,
    /// Começo e duração do áudio que está tocando.
    #[serde(skip)]
    tocando: Option<(u64, u64)>,
    #[serde(skip)]
    fim: u64,
    #[serde(skip)]
    contador: u64,
}

impl Falas {
    /// Comentários esperam a vez; o resto passa na frente deles.
    pub fn por(&mut self, mut fala: Fala, max: usize) {
        self.contador += 1;
        fala.id = self.contador;
        let comentario = |f: &Fala| f.tipo == Tipo::Comentario;
        if comentario(&fala) {
            if self.espera.iter().filter(|f| comentario(f)).count() >= max {
                return self.guardar_recusada(Recusada {
                    tipo: fala.tipo,
                    usuario: fala.usuario,
                    nome: fala.nome,
                    foto: fala.foto,
                    texto: fala.texto,
                    motivo: "a fila estava cheia",
                });
            }
            self.espera.push_back(fala);
            return;
        }
        let antes = self.espera.iter().take_while(|f| !comentario(f)).count();
        if antes < MAX_AGRADECIMENTOS {
            self.espera.insert(antes, fala);
        }
    }

    pub fn recusar(&mut self, e: &Evento, motivo: &'static str) {
        self.guardar_recusada(Recusada {
            tipo: e.tipo,
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            texto: e.texto.clone(),
            motivo,
        });
    }

    fn guardar_recusada(&mut self, recusada: Recusada) {
        self.recusadas.push_front(recusada);
        self.recusadas.truncate(MAX_RECUSADAS);
    }

    /// A fala que deve começar agora, se a anterior já terminou.
    pub fn avancar(&mut self, acelera: bool, agora: u64) -> Option<Fala> {
        if self.falando.is_some() && agora < self.fim {
            return None;
        }
        let pressa = acelera && self.espera.len() >= APRESSAR;
        self.tocando = None;
        self.falando = self.espera.pop_front();
        self.fim = agora + DESISTIR_MS;
        let mut fala = self.falando.clone()?;
        if pressa {
            fala.jeito.velocidade *= PRESSA;
        }
        Some(fala)
    }

    /// O áudio ficou pronto. Devolve o efeito e o botão que a pediu, se essa fala ainda é a da vez.
    pub fn pronta(&mut self, id: u64, ms: u64, agora: u64) -> Option<(String, Option<DoBotao>)> {
        let fala = self.da_vez(id)?;
        let (efeito, botao) = (fala.jeito.efeito.clone(), fala.do_botao.clone());
        let lida = Lida {
            hora: agora,
            tipo: fala.tipo,
            usuario: fala.usuario.clone(),
            nome: fala.nome.clone(),
            foto: fala.foto.clone(),
            texto: fala.texto.clone(),
        };
        self.lidas.push_front(lida);
        self.lidas.truncate(MAX_LIDAS);
        let dura = duracao(ms, &efeito);
        self.tocando = Some((agora, dura));
        self.fim = agora + dura + RESPIRO_MS;
        self.erro.clear();
        Some((efeito, botao))
    }

    pub fn falhou(&mut self, id: u64, erro: String) {
        self.erro = erro;
        if self.da_vez(id).is_some() {
            self.falando = None;
        }
    }

    fn da_vez(&self, id: u64) -> Option<&Fala> {
        self.falando.as_ref().filter(|f| f.id == id)
    }

    /// Tira uma fala; `true` se era a que estava tocando.
    pub fn pular(&mut self, id: Option<u64>) -> bool {
        let atual = self.falando.as_ref().map(|f| f.id);
        if atual.is_some() && id.is_none_or(|id| Some(id) == atual) {
            self.falando = None;
            return true;
        }
        self.espera.retain(|f| Some(f.id) != id);
        false
    }

    /// Tira as frases da mesa de sons; `true` se uma estava tocando.
    pub fn parar_botoes(&mut self) -> bool {
        self.espera.retain(|f| f.do_botao.is_none());
        let tocava = self.falando.as_ref().is_some_and(|f| f.do_botao.is_some());
        if tocava {
            self.falando = None;
        }
        tocava
    }

    pub fn limpar(&mut self) {
        self.falando = None;
        self.espera.clear();
    }

    /// O histórico, para o painel mostrar e filtrar.
    pub fn lidas(&self) -> Value {
        json!(self.lidas)
    }

    pub fn esquecer_lidas(&mut self) {
        self.lidas.clear();
    }

    /// A fala com som saindo agora, com os tempos para a página acompanhar.
    pub fn no_ar(&self) -> Value {
        let Some((fala, (inicio, dura))) = self.falando.as_ref().zip(self.tocando) else {
            return Value::Null;
        };
        let mut v = json!(fala);
        v["inicio"] = json!(inicio);
        v["dura"] = json!(dura as f64 / 1_000.0);
        v
    }

    pub fn proximo(&self) -> Option<u64> {
        self.falando.as_ref().map(|_| self.fim)
    }
}

/// Os efeitos são feitos na página: uns mudam a duração, outros deixam rastro.
fn duracao(ms: u64, efeito: &str) -> u64 {
    match efeito {
        "esquilo" => ms * 100 / 135,
        "monstro" => ms * 100 / 78,
        "eco" => ms + 700,
        "caverna" => ms + 1_200,
        _ => ms,
    }
}

/// O comentário pronto para falar, ou por que ele não deve ser lido.
pub fn limpar_texto(texto: &str, voz: &config::Voz) -> Result<String, &'static str> {
    let f = &voz.filtros;
    let baixo = texto.to_lowercase();
    if f.links && (baixo.contains("http") || baixo.contains("www.")) {
        return Err("tem link");
    }
    if f.comandos && texto.starts_with('!') {
        return Err("é um comando");
    }
    let mut limpo = texto.to_owned();
    if f.mencoes {
        let palavras = limpo.split_whitespace().filter(|p| !p.starts_with('@'));
        limpo = palavras.collect::<Vec<_>>().join(" ");
    }
    if f.emojis {
        limpo = sem_emojis(&limpo);
    }
    limpo = match voz.risada {
        Risada::Nunca => risada::trocar(&limpo, ""),
        Risada::Pedida => limpo,
        Risada::Letras => risada::das_letras(&limpo),
    };
    if !voz.jeitos {
        limpo = jeitos::tirar(&limpo);
    }
    if f.esticadas {
        limpo = encurtar(&limpo);
    }
    if !limpo.chars().any(char::is_alphanumeric) {
        return Err("não tem o que ler");
    }
    let bloqueadas: Vec<_> = voz.bloqueio.palavras.iter().map(|p| (p, "")).collect();
    if let Some(sem) = trocar_palavras(&limpo, bloqueadas) {
        if voz.bloqueio.modo == ModoBloqueio::Pular || !sem.chars().any(char::is_alphanumeric) {
            return Err("tem palavra bloqueada");
        }
        limpo = sem;
    }
    let liberadas = &voz.bloqueio.liberadas;
    if voz.bloqueio.lista_pronta && proibidas::achar(&limpo, liberadas).is_some() {
        if voz.bloqueio.modo == ModoBloqueio::Pular {
            return Err("tem palavra bloqueada");
        }
        limpo = proibidas::tirar(&limpo, liberadas);
        if !limpo.chars().any(char::is_alphanumeric) {
            return Err("tem palavra bloqueada");
        }
    }
    let curto = cortar(&limpo, voz.max_letras.clamp(10, 400));
    Ok(pronuncia(curto, voz))
}

/// Até `max` letras, sem partir uma palavra ao meio.
fn cortar(texto: &str, max: usize) -> &str {
    let Some((fim, letra)) = texto.char_indices().nth(max) else {
        return texto;
    };
    let curto = &texto[..fim];
    match curto.rfind(' ') {
        Some(espaco) if letra != ' ' => &curto[..espaco],
        _ => curto,
    }
}

/// Diz se não pode aparecer na tela da live.
pub fn improprio(texto: &str, voz: &config::Voz) -> bool {
    let b = &voz.bloqueio;
    let dela = b.palavras.iter().map(|p| (p, "")).collect();
    (b.lista_pronta && proibidas::achar(texto, &b.liberadas).is_some())
        || trocar_palavras(texto, dela).is_some()
}

/// Nome de quem falou, sem enfeites que a voz soletraria.
pub fn limpar_nome(nome: &str, voz: &config::Voz) -> String {
    let limpo = sem_emojis(nome);
    let b = &voz.bloqueio;
    if b.lista_pronta && proibidas::achar(&limpo, &b.liberadas).is_some() {
        return "Alguém".into();
    }
    let limpo = limpo.trim_matches(|c: char| !c.is_alphanumeric());
    if limpo.is_empty() {
        return "Alguém".into();
    }
    pronuncia(limpo, voz)
}

fn pronuncia(texto: &str, voz: &config::Voz) -> String {
    let trocas = voz.trocas.iter().map(|t| (&t.de, t.para.as_str()));
    trocar_palavras(texto, trocas.collect()).unwrap_or_else(|| texto.to_owned())
}

/// Fica com letras de qualquer língua, números e pontuação comum.
fn sem_emojis(texto: &str) -> String {
    let fica = |c: char| c.is_alphanumeric() || c.is_ascii() || "“”‘’…–—¿¡".contains(c);
    let limpo: String = texto
        .chars()
        .map(|c| if fica(c) { c } else { ' ' })
        .collect();
    limpo.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// "kkkkkkkk" vira "kkk". Números ficam como estão.
fn encurtar(texto: &str) -> String {
    let (mut curto, mut ultima, mut vezes) = (String::new(), ' ', 0);
    for c in texto.chars() {
        vezes = if c.to_lowercase().eq(ultima.to_lowercase()) {
            vezes + 1
        } else {
            1
        };
        ultima = c;
        if vezes <= 3 || c.is_ascii_digit() {
            curto.push(c);
        }
    }
    curto
}

/// Troca palavras ou frases inteiras; `None` se nenhuma apareceu.
fn trocar_palavras(texto: &str, trocas: Vec<(&String, &str)>) -> Option<String> {
    let palavras = separar(texto);
    let mut trocas: Vec<(Vec<String>, &str)> = trocas
        .into_iter()
        .map(|(de, para)| (separar(de).into_iter().map(|p| p.2).collect(), para))
        .filter(|(de, _): &(Vec<String>, _)| !de.is_empty())
        .collect();
    // A frase mais longa ganha da palavra que está dentro dela.
    trocas.sort_by_key(|(de, _)| std::cmp::Reverse(de.len()));
    let (mut novo, mut copiado, mut i) = (String::new(), 0, 0);
    while i < palavras.len() {
        let igual = |(de, _): &&(Vec<String>, &str)| {
            let trecho = palavras.get(i..i + de.len());
            trecho.is_some_and(|t| t.iter().map(|p| &p.2).eq(de))
        };
        let Some((de, para)) = trocas.iter().find(igual) else {
            i += 1;
            continue;
        };
        novo.push_str(&texto[copiado..palavras[i].0]);
        novo.push_str(para);
        i += de.len();
        copiado = palavras[i - 1].1;
    }
    if copiado == 0 {
        return None;
    }
    novo.push_str(&texto[copiado..]);
    Some(novo)
}

/// Começo, fim e forma simples de cada palavra.
fn separar(texto: &str) -> Vec<(usize, usize, String)> {
    let mut palavras: Vec<(usize, usize, String)> = Vec::new();
    for (i, c) in texto.char_indices().filter(|(_, c)| c.is_alphanumeric()) {
        let fim = i + c.len_utf8();
        let simples = c.to_lowercase().map(sem_acento);
        match palavras.last_mut().filter(|p| p.1 == i) {
            Some(p) => {
                p.1 = fim;
                p.2.extend(simples);
            }
            None => palavras.push((i, fim, simples.collect())),
        }
    }
    palavras
}

pub fn sem_acento(c: char) -> char {
    match c {
        'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        outra => outra,
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::config::Troca;

    fn fala(tipo: Tipo, texto: &str) -> Fala {
        Fala {
            id: 0,
            tipo,
            usuario: "ana".into(),
            selos: Vec::new(),
            nome: "Ana".into(),
            foto: None,
            imagem: None,
            texto: texto.into(),
            jeito: Jeito {
                velocidade: 1.0,
                ..Default::default()
            },
            do_botao: None,
        }
    }

    #[test]
    fn agradecimento_passa_na_frente_e_cada_fala_espera_a_outra() {
        let mut f = Falas::default();
        for texto in ["um", "dois", "tres"] {
            f.por(fala(Tipo::Comentario, texto), 2);
        }
        assert_eq!(f.recusadas[0].motivo, "a fila estava cheia");
        let um = f.avancar(true, 0).unwrap();
        assert_eq!(um.texto, "um");
        f.por(fala(Tipo::Presente, "obrigado"), 2);
        assert!(f.avancar(true, 100).is_none());
        assert_eq!(f.pronta(um.id, 1_000, 200), Some((String::new(), None)));
        assert_eq!(f.proximo(), Some(1_450));
        assert_eq!(f.avancar(true, 1_450).unwrap().texto, "obrigado");
        // O áudio de uma fala pulada não toca mais.
        assert!(f.pular(None));
        assert_eq!(f.pronta(4, 1_000, 1_500), None);
        assert_eq!(f.avancar(true, 1_500).unwrap().texto, "dois");
        assert!(f.avancar(true, 20_000).is_none());
        assert_eq!(f.proximo(), None);
    }

    #[test]
    fn fila_grande_acelera_e_falha_nao_trava() {
        let mut f = Falas::default();
        for texto in ["um", "dois", "tres"] {
            f.por(fala(Tipo::Comentario, texto), 9);
        }
        let um = f.avancar(true, 0).unwrap();
        assert_eq!(um.jeito.velocidade, 1.25);
        f.falhou(um.id, "sem voz".into());
        assert_eq!(f.avancar(true, 1).unwrap().jeito.velocidade, 1.0);
        assert_eq!(f.erro, "sem voz");
    }

    #[test]
    fn texto_limpo() {
        let mut voz = config::Voz {
            trocas: vec![Troca {
                de: "vc".into(),
                para: "você".into(),
            }],
            ..Default::default()
        };
        voz.filtros.mencoes = true;
        voz.bloqueio.palavras = vec!["feio".into(), "cala a boca".into()];
        let limpo = |t: &str, voz: &config::Voz| limpar_texto(t, voz);
        assert_eq!(
            limpo("@leo VC é top 🔥🔥 kkkkkkkkk 10000", &voz).unwrap(),
            "você é top kkk 10000"
        );
        assert!(limpo("veja WWW.x.com", &voz).is_err());
        assert!(limpo("!girar", &voz).is_err());
        assert!(limpo("🔥 @leo", &voz).is_err());
        assert!(limpo("que FÉIO!", &voz).is_err());
        assert_eq!(limpo("feioso", &voz).unwrap(), "feioso");
        voz.max_letras = 10;
        assert_eq!(limpo("uma frase comprida", &voz).unwrap(), "uma frase");
        assert_eq!(limpo("abcdefghijklmn", &voz).unwrap(), "abcdefghij");
        voz.max_letras = 120;
        voz.bloqueio.modo = ModoBloqueio::Trocar;
        assert_eq!(limpo("oi, cala a boca, leo", &voz).unwrap(), "oi, , leo");
        assert!(limpo("Feio", &voz).is_err());
        assert_eq!(limpar_nome("✨_vc_✨", &voz), "você");
        assert_eq!(limpar_nome("🔥", &voz), "Alguém");
    }
}
