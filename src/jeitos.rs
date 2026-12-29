//! "(sussurro)", "(sensual)" ou "(gato)" no comentário mudam o jeito da fala,
//! nas vozes que obedecem. Nas outras, a palavra não é lida.

use crate::falas::sem_acento;
use crate::risada;

/// O que a pessoa escreve e a ordem para a voz. As ordens são em inglês, que é
/// como a ElevenLabs documenta. Só entra o que está aqui: parênteses comuns
/// continuam sendo lidos.
const JEITOS: [(&[&str], &str); 22] = [
    (
        &[
            "sussurro",
            "sussurrando",
            "sussurra",
            "sussuro",
            "cochicho",
            "baixinho",
            "whisper",
        ],
        "whispers",
    ),
    (
        &["sensual", "sexy", "sedutor", "sedutora"],
        "sultry, breathy voice",
    ),
    (
        &["gato", "gatinho", "gata", "gatinha", "miau"],
        "speaking like a cat, meowing",
    ),
    (
        &["cachorro", "cachorrinho", "au au"],
        "speaking like a dog, barking",
    ),
    (&["grito", "gritando", "grita"], "shouting"),
    (
        &["bravo", "brava", "raiva", "irritado", "irritada"],
        "angry",
    ),
    (&["triste", "tristeza"], "sad"),
    (&["feliz", "alegre", "alegria"], "happy"),
    (&["animado", "animada", "empolgado", "empolgada"], "excited"),
    (
        &["medo", "assustado", "assustada"],
        "scared, trembling voice",
    ),
    (&["surpreso", "surpresa", "chocado", "chocada"], "surprised"),
    (
        &["sarcastico", "sarcastica", "ironico", "ironica", "deboche"],
        "sarcastic",
    ),
    (
        &["fofo", "fofa", "carinhoso", "carinhosa"],
        "sweet, cute voice",
    ),
    (&["cansado", "cansada", "sono"], "tired, sleepy voice"),
    (&["robo"], "robotic voice"),
    (
        &["velho", "velha", "velhinho", "velhinha"],
        "elderly, shaky voice",
    ),
    (&["crianca", "bebe"], "high-pitched, childlike voice"),
    (&["monstro", "demonio"], "deep, growling monster voice"),
    (&["locutor", "narrador"], "booming announcer voice"),
    (&["devagar", "lento"], "slowly"),
    (&["rapido"], "rushed"),
    (&["cantando", "canta"], "sings"),
];
/// Sons, que ficam no lugar em que a pessoa pôs.
const SONS: [(&[&str], &str); 11] = [
    (&["sirene"], "siren"),
    (&["tiro", "tiros"], "gunshot"),
    (&["explosao", "bomba"], "explosion"),
    (&["palmas", "aplausos"], "clapping"),
    (&["pausa"], "long pause"),
    (&["risada maligna", "risada do mal"], "evil laugh"),
    (&["choro", "chorando", "chora"], "crying"),
    (&["suspiro", "suspirando"], "sighs"),
    (&["tosse", "tossindo"], "coughs"),
    (&["susto"], "gasps"),
    (&["bocejo", "bocejando"], "yawns"),
];
/// Cada ordem gasta letras da conta, e muitas juntas confundem a voz.
const MAX_ORDENS: usize = 3;

#[derive(Clone, Copy)]
enum Ordem {
    Jeito(&'static str),
    Som(&'static str),
}

fn ordem(dentro: &str) -> Option<Ordem> {
    let baixo: String = dentro
        .trim()
        .to_lowercase()
        .chars()
        .map(sem_acento)
        .collect();
    let tirar = ["com voz de ", "voz de ", "com ", "de "];
    let nome = tirar.iter().find_map(|t| baixo.strip_prefix(t));
    let nome = nome.unwrap_or(&baixo).trim();
    let achar = |lista: &[(&[&str], &'static str)]| {
        let achado = lista.iter().find(|(nomes, _)| nomes.contains(&nome));
        achado.map(|(_, ordem)| *ordem)
    };
    let jeito = achar(&JEITOS).map(Ordem::Jeito);
    jeito.or_else(|| achar(&SONS).map(Ordem::Som))
}

/// Percorre o texto e entrega cada fala comum e cada ordem, em sequência.
fn percorrer(texto: &str, mut fala: impl FnMut(&str), mut feita: impl FnMut(Ordem, &str)) {
    let mut resto = texto;
    while let Some(inicio) = resto.find(['(', '[', '*']) {
        let fecha = match resto.as_bytes()[inicio] {
            b'(' => ')',
            b'[' => ']',
            _ => '*',
        };
        let daqui = &resto[inicio + 1..];
        let achada = daqui
            .split_once(fecha)
            .and_then(|(dentro, depois)| Some((ordem(dentro)?, depois)));
        let Some((qual, depois)) = achada else {
            fala(&resto[..=inicio]);
            resto = daqui;
            continue;
        };
        fala(&resto[..inicio]);
        feita(qual, depois);
        resto = depois;
    }
    fala(resto);
}

fn tem_fala(texto: &str) -> bool {
    texto.chars().any(char::is_alphanumeric)
}

fn arrumar(texto: &str) -> String {
    texto.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// O texto sem as ordens, para as vozes que não obedecem.
pub fn tirar(texto: &str) -> String {
    let mut limpo = String::new();
    let juntar = std::cell::RefCell::new(&mut limpo);
    percorrer(
        texto,
        |f| juntar.borrow_mut().push_str(f),
        |_, _| juntar.borrow_mut().push(' '),
    );
    arrumar(&limpo)
}

/// O texto com as ordens que a ElevenLabs entende. Os colchetes de quem
/// escreveu saem, para o chat não dar ordens que o app não conhece.
pub fn para_eleven(texto: &str) -> String {
    let texto = risada::trocar(texto, risada::MARCA);
    let escrito = std::cell::RefCell::new((String::new(), String::new(), 0));
    percorrer(
        &texto,
        |f| {
            let f: String = f
                .chars()
                .map(|c| if "[]<>".contains(c) { ' ' } else { c })
                .collect();
            escrito.borrow_mut().1.push_str(&f);
        },
        |qual, depois| {
            let (antes, meio, quantas) = &mut *escrito.borrow_mut();
            if *quantas == MAX_ORDENS {
                meio.push(' ');
                return;
            }
            *quantas += 1;
            // A ordem vale para o que vem depois: no fim da frase, ela sobe.
            match qual {
                Ordem::Jeito(o) if !tem_fala(&tirar(depois)) => {
                    antes.push_str(&format!("[{o}] "));
                }
                Ordem::Jeito(o) | Ordem::Som(o) => meio.push_str(&format!(" [{o}] ")),
            }
        },
    );
    let (antes, meio, _) = escrito.into_inner();
    arrumar(&risada::trocar(&(antes + &meio), "[laughs]"))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn ordem_conhecida_vira_marca() {
        let e = para_eleven;
        assert_eq!(e("(sussurro) vem cá"), "[whispers] vem cá");
        assert_eq!(
            e("Leo disse: vem cá (Com Raiva)"),
            "[angry] Leo disse: vem cá"
        );
        assert_eq!(
            e("*voz de robô* oi (suspiro)"),
            "[robotic voice] oi [sighs]"
        );
        assert_eq!(e("oi (risada) tchau (triste)"), "[sad] oi [laughs] tchau");
        assert_eq!(e("(gato)"), "[speaking like a cat, meowing]");
    }

    #[test]
    fn o_resto_continua_sendo_lido() {
        assert_eq!(
            para_eleven("cheguei (finalmente) [gunshot] <b>"),
            "cheguei (finalmente) gunshot b"
        );
        assert_eq!(
            tirar("cheguei (finalmente) (sensual) oi"),
            "cheguei (finalmente) oi"
        );
        assert_eq!(tirar("2 * 3 (sem fim"), "2 * 3 (sem fim");
        let muitas = para_eleven("(triste) a (feliz) b (bravo) c (fofo) d");
        assert_eq!(muitas, "[sad] a [happy] b [angry] c d");
    }
}
