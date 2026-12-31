//! Lista pronta de palavras que costumam dar problema em live. É nossa: o
//! TikTok não publica uma. A pessoa libera o que quiser na página de voz.

use crate::falas::sem_acento;

/// Uma por item; frases valem inteiras. Sem acento e em minúsculas.
const LISTA: &[&str] = &[
    // palavrão pesado
    "porra",
    "caralho",
    "caralhos",
    "merda",
    "puta",
    "putas",
    "puto",
    "putaria",
    "fdp",
    "pqp",
    "vsf",
    "vtnc",
    "tnc",
    "krl",
    "crl",
    "foda-se",
    "fodase",
    "foder",
    "fodendo",
    "fodido",
    "cuzao",
    "cuzona",
    "arrombado",
    "arrombada",
    "filho da puta",
    "filha da puta",
    "vai tomar no cu",
    "tomar no cu",
    "vai se foder",
    "vai se fuder",
    "fuder",
    // sexual
    "cu",
    "buceta",
    "bucetas",
    "boceta",
    "xoxota",
    "xereca",
    "piroca",
    "pirocas",
    "punheta",
    "boquete",
    "chupeta no pau",
    "gozar",
    "gozada",
    "siririca",
    "xvideos",
    "pornhub",
    "porno",
    "pornografia",
    "onlyfans",
    "nudes",
    "manda nude",
    "sexo oral",
    "sexo anal",
    "transar",
    // xingamento e ofensa
    "vadia",
    "vagabunda",
    "vagabundo",
    "vagabundos",
    "corno",
    "cornos",
    "retardado",
    "retardada",
    "mongoloide",
    "aleijado",
    // discurso de ódio
    "viado",
    "viadinho",
    "viadao",
    "bicha",
    "bichona",
    "boiola",
    "sapatao",
    "traveco",
    "preto imundo",
    "macaco imundo",
    "seu macaco",
    "volta pra senzala",
    "judeu imundo",
    "nazista",
    "nazismo",
    "hitler",
    "heil hitler",
    // violência, autolesão e abuso
    "se mata",
    "se matar",
    "vai se matar",
    "me matar",
    "vou me matar",
    "suicidio",
    "suicidar",
    "se suicida",
    "cortar os pulsos",
    "estupro",
    "estuprar",
    "estuprador",
    "pedofilia",
    "pedofilo",
    "vou te matar",
    // drogas
    "maconha",
    "cocaina",
    "crack",
    "heroina",
    "lsd",
    "ecstasy",
    // site de doação, que o TikTok não aceita
    "livepix",
    "live pix",
    // golpe e aposta
    "pix premiado",
    "renda extra garantida",
    "ganhe dinheiro facil",
    "dinheiro facil",
    "tigrinho",
    "jogo do tigre",
    "casa de aposta",
    "casa de apostas",
    // o básico em inglês
    "fuck",
    "fucking",
    "motherfucker",
    "shit",
    "bitch",
    "asshole",
    "pussy",
    "porn",
    "nigger",
    "nigga",
    "faggot",
    "retard",
    "rape",
    "kys",
    "kill yourself",
    "whore",
    "slut",
];

/// "P0RR@", "poooorra" e "p.o.r.r.a" viram a mesma coisa.
fn palavras(texto: &str) -> Vec<String> {
    let mut saida: Vec<String> = Vec::new();
    let mut soltas = String::new();
    for bruta in texto.split(|c: char| c.is_whitespace() || ",;:!?()[]\"'".contains(c)) {
        let tem_letra = bruta.chars().any(char::is_alphabetic);
        let mut limpa = String::new();
        for c in bruta.chars().flat_map(char::to_lowercase).map(sem_acento) {
            let c = match c {
                '0' if tem_letra => 'o',
                '1' if tem_letra => 'i',
                '3' if tem_letra => 'e',
                '4' | '@' if tem_letra => 'a',
                '5' | '$' if tem_letra => 's',
                '7' if tem_letra => 't',
                c => c,
            };
            if c.is_alphanumeric() && !limpa.ends_with(c) {
                limpa.push(c);
            }
        }
        if limpa.chars().count() == 1 {
            // Letra solta: junta com as vizinhas ("p u t a").
            if !soltas.ends_with(&limpa) {
                soltas.push_str(&limpa);
            }
            continue;
        }
        if !soltas.is_empty() {
            saida.push(std::mem::take(&mut soltas));
        }
        if !limpa.is_empty() {
            saida.push(limpa);
        }
    }
    if !soltas.is_empty() {
        saida.push(soltas);
    }
    saida
}

/// A primeira palavra ou frase da lista que aparece no texto, fora as liberadas.
pub fn achar(texto: &str, liberadas: &[String]) -> Option<&'static str> {
    let ditas = palavras(texto);
    let liberadas: Vec<_> = liberadas.iter().map(|l| palavras(l)).collect();
    LISTA.iter().copied().find(|item| {
        let item = palavras(item);
        !item.is_empty()
            && !liberadas.contains(&item)
            && ditas.windows(item.len()).any(|j| j == item)
    })
}

/// O texto sem as palavras da lista.
pub fn tirar(texto: &str, liberadas: &[String]) -> String {
    let mut resto: Vec<&str> = texto.split_whitespace().collect();
    let lista: Vec<Vec<String>> = LISTA
        .iter()
        .filter(|item| achar(item, liberadas).is_some())
        .map(|item| palavras(item))
        .collect();
    // Frases antes das palavras soltas que há dentro delas; 12 cobre letra por letra.
    for n in (1..=12).rev() {
        let mut i = 0;
        while i + n <= resto.len() {
            if lista.contains(&palavras(&resto[i..i + n].join(" "))) {
                resto.drain(i..i + n);
            } else {
                i += 1;
            }
        }
    }
    resto.join(" ")
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn pega_disfarces_e_poupa_palavra_comum() {
        for t in [
            "PORRA",
            "p0rr@",
            "pooorraaa",
            "p.o.r.r.a",
            "p u t a",
            "filho  da puta!",
            "vai se matar",
        ] {
            assert!(achar(t, &[]).is_some(), "{t}");
        }
        for t in [
            "computador",
            "cuidado com o boss",
            "vou matar o chefe",
            "que droga",
            "10 vezes",
            "pica-pau",
            "acumulou",
        ] {
            assert_eq!(achar(t, &[]), None, "{t}");
        }
        assert_eq!(achar("merda", &["MERDA".into()]), None);
        assert_eq!(tirar("que merda de jogo", &[]), "que de jogo");
        assert_eq!(tirar("oi filho da puta tchau", &[]), "oi tchau");
    }
}
