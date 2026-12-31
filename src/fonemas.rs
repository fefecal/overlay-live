//! Do texto em português do Brasil para os sons que as vozes sintetizadas
//! entendem. As vozes foram treinadas com os símbolos do alfabeto fonético,
//! com `ˈ` antes da vogal forte, e não leem letras.

const VOGAIS: &str = "aeiouyáéíóúâêôãõàü";

/// Palavras que o som da vogal forte foge da regra, ou estrangeiras comuns.
const EXCECOES: &[(&str, &str)] = &[
    ("muito", "mwˈiŋtʊ"),
    ("muita", "mwˈiŋtæ"),
    ("muitos", "mwˈiŋtʊs"),
    ("muitas", "mwˈiŋtæs"),
    ("chat", "ʃˈatʃ"),
    ("live", "lˈaɪvy"),
    ("lives", "lˈaɪvys"),
    ("game", "ɡˈeɪmy"),
    ("games", "ɡˈeɪmys"),
    ("gamer", "ɡˈeɪmeɾ"),
    ("pix", "pˈiks"),
    ("like", "lˈaɪky"),
    ("likes", "lˈaɪkys"),
    ("nice", "nˈaɪsy"),
    ("top", "tˈɔpy"),
    ("show", "ʃˈow"),
    ("play", "plˈeɪ"),
    ("player", "plˈeɪeɾ"),
    ("team", "tʃˈiŋ"),
    ("tiktok", "tʃˌiky tˈɔky"),
    ("youtube", "jʊtˈuby"),
    ("lol", "lˈɔʊ"),
    ("boss", "bˈɔs"),
    ("online", "oŋlˈaɪny"),
    ("follow", "fˈɔlow"),
    ("hey", "xˈeɪ"),
    ("ok", "ˌokˈeɪ"),
    ("taxi", "tˈaksi"),
    ("táxi", "tˈaksi"),
    ("fixo", "fˈiksʊ"),
    ("sexo", "sˈɛksʊ"),
    ("próximo", "prˈɔsimʊ"),
    ("próxima", "prˈɔsimæ"),
    ("máximo", "mˈasimʊ"),
    ("máxima", "mˈasimæ"),
    ("trouxe", "trˈowsy"),
    ("obrigado", "ˌobriɡˈadʊ"),
    ("obrigada", "ˌobriɡˈadæ"),
    ("ele", "ˈely"),
    ("eles", "ˈelys"),
    ("ela", "ˈɛlæ"),
    ("elas", "ˈɛlæs"),
    ("dele", "dˈely"),
    ("dela", "dˈɛlæ"),
    ("nele", "nˈely"),
    ("aquele", "ˌakˈely"),
    ("esse", "ˈesy"),
    ("este", "ˈestʃy"),
    ("desse", "dˈesy"),
    ("deste", "dˈestʃy"),
    ("nesse", "nˈesy"),
    ("neste", "nˈestʃy"),
    ("esses", "ˈesys"),
    ("hoje", "ˈoʒy"),
    ("doze", "dˈozy"),
    ("treze", "trˈezy"),
    ("verde", "vˈeɾədʒy"),
    ("sede", "sˈedʒy"),
    ("agora", "ˌaɡˈɔɾæ"),
    ("toda", "tˈodæ"),
    ("todas", "tˈodæs"),
    ("outro", "ˈowtrʊ"),
    ("nosso", "nˈɔsʊ"),
    ("nossos", "nˈɔsʊs"),
    ("posso", "pˈɔsʊ"),
    ("gosto", "ɡˈɔstʊ"),
    ("jogo", "ʒˈoɡʊ"),
    ("jogos", "ʒˈɔɡʊs"),
    ("quero", "kˈɛɾʊ"),
    ("porque", "poɾəkˈe"),
    ("está", "estˈa"),
];

/// Ligam as outras palavras e saem sem força.
const FRACAS: &[(&str, &str)] = &[
    ("o", "ʊ"),
    ("a", "a"),
    ("à", "a"),
    ("e", "i"),
    ("os", "ʊs"),
    ("as", "as"),
    ("às", "as"),
    ("de", "dʒy"),
    ("do", "dʊ"),
    ("da", "da"),
    ("dos", "dʊs"),
    ("das", "das"),
    ("em", "eɪŋ"),
    ("no", "nʊ"),
    ("na", "na"),
    ("nos", "nʊs"),
    ("nas", "nas"),
    ("que", "ky"),
    ("se", "sy"),
    ("me", "my"),
    ("te", "tʃy"),
    ("lhe", "ljy"),
    ("um", "ũŋ"),
    ("com", "koŋ"),
    ("por", "por"),
    ("pra", "pra"),
    ("pro", "prʊ"),
    ("mas", "mas"),
    ("ao", "aʊ"),
    ("ou", "ow"),
    ("é", "ɛ"),
    ("eu", "eʊ"),
    ("para", "pˌaɾæ"),
    ("uma", "ˌumæ"),
    ("como", "kˌomʊ"),
];

/// No português do dia a dia, `e` e `o` fortes sem acento só se sabem fechados
/// de cor. Aqui estão os que a regra erraria.
const FECHADAS: &[&str] = &[
    "mesa", "mesas", "letra", "letras", "cabeça", "moça", "boca", "cesta", "preta", "gorda", "roxa",
    "ervilha", "seca", "cerveja", "igreja", "bandeja", "estrela", "pessoa", "pessoas", "boa", "boas", "sopa",
    "força", "forças", "folha", "folhas", "escolha", "sobre", "nome", "onze", "parede", "rede", "mês", "doce",
    "doces", "você", "corre", "torre", "besta", "raposa", "roupa", "rolha", "bolha", "esquerda", "lagoa",
    "coroa", "seja", "veja", "deseja", "esteja",
];
const ABERTAS: &[&str] = &[
    "certo", "perto", "velho", "sério", "aberto", "ferro", "inferno", "moderno", "terço", "neto", "teto", "resto",
    "gesto", "modesto", "bosque", "novos", "olhos", "ovos", "povos", "fogos", "colo", "solo", "polo", "dólar",
    "voto", "foto", "fotos", "moto", "copo", "corpos", "troco", "belo", "castelo", "prego", "cego", "melhor",
    "pior", "maior", "menor", "suor", "mulher", "colher", "qualquer", "quer", "só", "sol", "zero", "espero",
];

/// Uma frase por item, já em símbolos.
pub fn frases(texto: &str) -> Vec<String> {
    let mut frases = Vec::new();
    let mut atual: Vec<String> = Vec::new();
    let mut palavra = String::new();
    let texto = com_numeros(&texto.to_lowercase());
    for c in texto.chars().chain(['.']) {
        if c.is_alphanumeric() || (c == '-' && !palavra.is_empty()) {
            palavra.push(c);
            continue;
        }
        for p in palavra.split('-').filter(|p| !p.is_empty()) {
            atual.push(som(p));
        }
        palavra.clear();
        if ".!?,;:".contains(c)
            && let Some(ultima) = atual.last_mut()
            && !ultima.ends_with(['.', '!', '?', ',', ';', ':'])
        {
            ultima.push(c);
        }
        if ".!?".contains(c) && !atual.is_empty() {
            frases.push(ligar(&atual));
            atual.clear();
        }
    }
    frases
}

/// O `s` do fim soa `z` antes de vogal e de som com voz.
fn ligar(palavras: &[String]) -> String {
    let mut frase = String::new();
    for (i, p) in palavras.iter().enumerate() {
        let depois = palavras.get(i + 1);
        let primeiro = depois.and_then(|d| d.chars().find(|c| !"ˈˌ".contains(*c)));
        let sonoro = primeiro.is_some_and(|c| "aeiouɐɛɔæʊyũbdɡvzʒmnɲlɾw".contains(c));
        match p.strip_suffix('s') {
            Some(base) if sonoro => {
                frase += base;
                frase.push('z');
            }
            _ => frase += p,
        }
        if depois.is_some() {
            frase.push(' ');
        }
    }
    frase
}

fn som(palavra: &str) -> String {
    let de = |lista: &[(&str, &str)]| {
        let achou = lista.iter().find(|x| x.0 == palavra);
        achou.map(|x| x.1.to_owned())
    };
    if let Some(pronta) = de(FRACAS).or_else(|| de(EXCECOES)) {
        return pronta;
    }
    // Quem ri no chat ri em voz alta.
    if palavra.len() > 1 && palavra.chars().all(|c| c == 'k') {
        return "ka ka kˈa".into();
    }
    let mut letras: Vec<char> = Vec::new();
    // `goool` e `simmmm` viram a palavra de uma vez só.
    for c in palavra.chars() {
        let n = letras.len();
        let limite = if "rsaeo".contains(c) { 2 } else { 1 };
        if n >= limite && letras[n - limite..].iter().all(|x| *x == c) {
            continue;
        }
        letras.push(c);
    }
    if !letras.iter().any(|c| vogal(*c)) {
        return soletrar(&letras);
    }
    Palavra::nova(letras).soar()
}

fn soletrar(letras: &[char]) -> String {
    const NOMES: [&str; 26] = [
        "ˈa", "bˈe", "sˈe", "dˈe", "ˈɛ", "ˈɛfy", "ʒˈe", "ˌaɡˈa", "ˈi", "ʒˈɔtæ", "kˈa", "ˈɛly", "ˈemy", "ˈeny",
        "ˈɔ", "pˈe", "kˈe", "ˈɛxy", "ˈɛsy", "tˈe", "ˈu", "vˈe", "dˈablju", "ʃˈis", "ˈipsiloŋ", "zˈe",
    ];
    let nome = |c: &char| NOMES.get((*c as usize).wrapping_sub('a' as usize)).copied();
    letras.iter().filter_map(nome).collect::<Vec<_>>().join(" ")
}

fn vogal(c: char) -> bool {
    VOGAIS.contains(c)
}

fn marcada(c: char) -> bool {
    "áéíóúâêô".contains(c)
}

struct Palavra {
    letras: Vec<char>,
    /// Onde começa cada vogal que faz sílaba.
    nucleos: Vec<usize>,
    forte: usize,
    inteira: String,
}

impl Palavra {
    fn nova(letras: Vec<char>) -> Self {
        let mut p = Self {
            inteira: letras.iter().collect(),
            letras,
            nucleos: Vec::new(),
            forte: 0,
        };
        let mut i = 0;
        while i < p.letras.len() {
            if vogal(p.letras[i]) && !p.semivogal_antes(i) {
                p.nucleos.push(i);
                i += if p.ditongo(i) { 2 } else { 1 };
            } else {
                i += 1;
            }
        }
        p.forte = p.achar_forte();
        p
    }

    fn em(&self, i: usize) -> char {
        self.letras.get(i).copied().unwrap_or('\0')
    }

    fn antes(&self, i: usize) -> char {
        i.checked_sub(1).map_or('\0', |i| self.letras[i])
    }

    /// O `u` de `quando`, `guerra`: não faz sílaba.
    fn semivogal_antes(&self, i: usize) -> bool {
        self.letras[i] == 'u' && "qg".contains(self.antes(i)) && i > 0 && "aeiouáéíóúâêôãõ".contains(self.em(i + 1))
    }

    fn ditongo(&self, i: usize) -> bool {
        let (a, b, c) = (self.em(i), self.em(i + 1), self.em(i + 2));
        let par = match b {
            'i' | 'y' => "aeouáéóúâêô".contains(a),
            'u' => "aeioáéíóâêô".contains(a),
            'e' => "ãõ".contains(a),
            'o' => a == 'ã' || (a == 'a' && c == '\0'),
            _ => false,
        };
        // `ra-iz`, `sa-ir`, `a-in-da`, `ra-i-nha`, `ju-iz`.
        let fecha = "lrzmn".contains(c) && c != '\0' && !vogal(self.em(i + 3));
        par && !(fecha || (c == 'n' && self.em(i + 3) == 'h')) || (b == 'e' || b == 'o') && par
    }

    fn achar_forte(&self) -> usize {
        let n = self.nucleos.len();
        if n < 2 {
            return 0;
        }
        let tem = |f: &dyn Fn(char) -> bool| {
            let acha = |inicio: &usize| f(self.letras[*inicio]);
            self.nucleos.iter().rposition(acha)
        };
        if let Some(i) = tem(&marcada).or_else(|| tem(&|c| "ãõ".contains(c))) {
            return i;
        }
        let w = &self.inteira;
        let ultimo = self.nucleos[n - 1];
        let ditongo = self.ditongo(ultimo);
        let finais = ["a", "e", "o", "as", "es", "os", "am", "em", "ens"];
        if !ditongo && finais.iter().any(|f| w.ends_with(f)) { n - 2 } else { n - 1 }
    }

    /// A vogal forte sem acento: aberta ou fechada.
    fn aberta(&self, i: usize) -> bool {
        let w = self.inteira.as_str();
        if FECHADAS.contains(&w) {
            return false;
        }
        if ABERTAS.contains(&w) {
            return true;
        }
        let resto: String = self.letras[i + 1..].iter().collect();
        let e = self.letras[i] == 'e';
        if resto.starts_with('l') && (resto == "l" || !vogal(self.em(i + 2))) {
            return true;
        }
        if resto == "r" || resto.starts_with("res") || resto == "z" || resto == "s" || resto.is_empty() {
            return resto == "z" && e;
        }
        let sem_s = resto.strip_suffix('s').unwrap_or(&resto);
        if e && ["za", "zas", "ço", "do", "sa", "ja", "lho", "lha", "cha", "iro", "ira"].contains(&sem_s) {
            return false;
        }
        if !e && ["so", "ro", "do", "lho", "ço", "to", "rro", "sto", "a", "o"].contains(&sem_s) {
            return false;
        }
        if e && self.em(i + 1) == 'r' && !vogal(self.em(i + 2)) {
            return true;
        }
        sem_s.ends_with('a') || sem_s.ends_with('e') || (sem_s.ends_with("am") || sem_s.ends_with("em"))
    }

    fn soar(&self) -> String {
        let mut s = String::new();
        let l = &self.letras;
        let fim = l.len();
        let mut i = 0;
        while i < fim {
            if let Some(k) = self.nucleos.iter().position(|n| *n == i) {
                i = self.vogal(&mut s, i, k);
                continue;
            }
            let (c, d) = (l[i], self.em(i + 1));
            let antes = self.antes(i);
            let entre = vogal(antes) && vogal(d);
            let agudo = "eiéíêy".contains(d);
            let mut anda = 1;
            match (c, d) {
                ('c', 'h') | ('s', 'h') => (s.push('ʃ'), anda = 2).0,
                ('l', 'h') => (s += "lj", anda = 2).0,
                ('n', 'h') => (s.push('ɲ'), anda = 2).0,
                ('p', 'h') => (s.push('f'), anda = 2).0,
                ('t', 'h') => (s.push('t'), anda = 2).0,
                ('r', 'r') => (s.push('x'), anda = 2).0,
                ('s', 's') | ('s', 'ç') => (s.push('s'), anda = 2).0,
                ('s', 'c') | ('x', 'c') if "eiéíê".contains(self.em(i + 2)) => (s.push('s'), anda = 2).0,
                ('q' | 'g', 'u') if self.semivogal_antes(i + 1) => {
                    s.push(if c == 'q' { 'k' } else { 'ɡ' });
                    if !"eiéíê".contains(self.em(i + 2)) {
                        s.push('w');
                    }
                    anda = 2;
                }
                ('q' | 'k', _) => s.push('k'),
                ('c', 'k') => (s.push('k'), anda = 2).0,
                ('c' | 'ç', _) if c == 'ç' || agudo => s.push('s'),
                ('c', _) => s.push('k'),
                ('g', _) if agudo => s.push('ʒ'),
                ('g', _) => s.push('ɡ'),
                ('j', _) => s.push('ʒ'),
                ('h', _) => {}
                ('l', _) if vogal(d) => s.push('l'),
                ('l', 'l') => {}
                ('l', _) => s.push('ʊ'),
                ('r', _) if i == 0 || "nls".contains(antes) => s.push('x'),
                ('r', _) if vogal(d) && vogal(antes) => s.push('ɾ'),
                ('r', _) if vogal(d) => s.push('r'),
                ('r', '\0') => s.push('r'),
                ('r', _) => s += "ɾə",
                ('s', _) if entre => s.push('z'),
                ('s', _) if "bdgvmnlr".contains(d) && d != '\0' => s.push('z'),
                ('s', _) => s.push('s'),
                ('z', '\0') => s.push('s'),
                ('z', _) => s.push('z'),
                ('x', _) if i == 1 && antes == 'e' && vogal(d) => s.push('z'),
                ('x', '\0') => s += "ks",
                ('x', _) if antes == 'e' && !vogal(d) => s.push('s'),
                ('x', _) => s.push('ʃ'),
                ('t', _) if self.chia(i) => s += "tʃ",
                ('d', _) if self.chia(i) => s += "dʒ",
                ('m' | 'n', _) if vogal(d) => s.push(c),
                ('m' | 'n', _) if vogal(antes) => {}
                ('w', _) => s.push('w'),
                ('y', _) => s.push('j'),
                (c, _) if c.is_alphabetic() => s.push(c),
                _ => {}
            }
            // Consoante que termina a palavra ganha um `i` curto: `bug`, `rock`.
            if i + anda == fim && "bcdfgkptv".contains(l[fim - 1]) {
                s.push('y');
            }
            i += anda;
        }
        s
    }

    /// `tia`, `dia` e o `te` do fim.
    fn chia(&self, i: usize) -> bool {
        let d = self.em(i + 1);
        let fraca = d == 'e' && !self.nucleos.get(self.forte).is_some_and(|n| *n == i + 1);
        let no_fim = i + 2 == self.letras.len() || (i + 3 == self.letras.len() && self.em(i + 2) == 's');
        "iíy".contains(d) || (fraca && no_fim)
    }

    fn vogal(&self, s: &mut String, i: usize, k: usize) -> usize {
        let (c, d) = (self.letras[i], self.em(i + 1));
        let fim = self.letras.len();
        let forte = k == self.forte;
        let ditongo = self.ditongo(i);
        let segue = i + if ditongo { 2 } else { 1 };
        if forte {
            s.push('ˈ');
        } else if k + 2 == self.forte || (k == 0 && self.forte == 1 && "aáio".contains(c)) {
            s.push('ˌ');
        }
        if ditongo {
            let par = match (c, d) {
                ('ã', 'o') => "ɐ̃ʊ̃",
                ('ã', 'e') => "ɐ̃y",
                ('õ', 'e') => "õy",
                ('a' | 'á' | 'â', 'u' | 'o') => "aʊ",
                ('a' | 'á' | 'â', _) => "aɪ",
                ('é', 'u') => "ɛʊ",
                ('é', _) => "ɛɪ",
                ('e' | 'ê', 'u') => "eʊ",
                ('e' | 'ê', _) => "eɪ",
                ('ó', 'u') => "ɔʊ",
                ('ó', _) => "ɔɪ",
                ('o' | 'ô', 'u') => "ow",
                ('o' | 'ô', _) => "oɪ",
                ('i' | 'í', _) => "iʊ",
                _ => "uɪ",
            };
            *s += par;
            return segue;
        }
        let depois = self.em(i + 2);
        // Nasal: `m` ou `n` que fecha a sílaba.
        let nasal = "mn".contains(d) && d != '\0' && !vogal(depois) && depois != 'h';
        let acaba = i + 2 == fim || (i + 3 == fim && depois == 's');
        if nasal {
            let som = match c {
                'a' | 'â' | 'á' if acaba && d == 'm' => "ɐ̃ʊ̃",
                'a' | 'â' | 'á' | 'ã' => "ɐ̃ŋ",
                'e' | 'ê' | 'é' => "eɪŋ",
                'i' | 'í' | 'y' => "iŋ",
                'o' | 'ô' | 'ó' | 'õ' => "oŋ",
                _ => "ũŋ",
            };
            *s += som;
            return i + 2;
        }
        let ultima = k + 1 == self.nucleos.len() && (i + 1 == fim || (i + 2 == fim && d == 's'));
        let antes_de_nasal = "mn".contains(d) && d != '\0';
        let som = match c {
            'a' | 'à' if ultima && !forte => "æ",
            'a' | 'à' | 'á' | 'â' if antes_de_nasal && (forte || depois == 'h') => "ɐ̃",
            'ã' => "ɐ̃",
            'õ' => "õ",
            'a' | 'à' | 'á' | 'â' => "a",
            'e' if ultima && !forte => "y",
            'é' => "ɛ",
            'e' if forte && !antes_de_nasal && self.aberta(i) => "ɛ",
            'e' | 'ê' => "e",
            'o' if ultima && !forte => "ʊ",
            'ó' => "ɔ",
            'o' if forte && !antes_de_nasal && self.aberta(i) => "ɔ",
            'o' | 'ô' => "o",
            'i' | 'í' | 'y' => "i",
            _ => "u",
        };
        *s += som;
        segue
    }
}

// ---- números ----

const ATE_VINTE: [&str; 20] = [
    "zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
    "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const DEZENAS: [&str; 10] = [
    "", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa",
];
const CENTENAS: [&str; 10] = [
    "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos",
    "novecentos",
];

fn extenso(n: u64) -> String {
    let junta = |a: String, resto: u64| match resto {
        0 => a,
        _ => format!("{a} e {}", extenso(resto)),
    };
    match n {
        0..=19 => ATE_VINTE[n as usize].into(),
        20..=99 => junta(DEZENAS[n as usize / 10].into(), n % 10),
        100 => "cem".into(),
        101..=999 => junta(CENTENAS[n as usize / 100].into(), n % 100),
        1_000..=999_999 => {
            let (milhares, resto) = (n / 1_000, n % 1_000);
            let mil = if milhares == 1 { "mil".into() } else { format!("{} mil", extenso(milhares)) };
            match resto {
                0 => mil,
                r if r < 100 || r % 100 == 0 => format!("{mil} e {}", extenso(r)),
                r => format!("{mil} {}", extenso(r)),
            }
        }
        1_000_000..=999_999_999 => {
            let (m, resto) = (n / 1_000_000, n % 1_000_000);
            let nome = if m == 1 { "milhão" } else { "milhões" };
            let base = format!("{} {nome}", extenso(m));
            if resto == 0 { base } else { format!("{base} {}", extenso(resto)) }
        }
        _ => n.to_string().chars().filter_map(|c| c.to_digit(10)).map(|d| ATE_VINTE[d as usize]).collect::<Vec<_>>().join(" "),
    }
}

/// Números, `10%`, `R$ 5`, `1.500` e `2,50` por extenso.
fn com_numeros(texto: &str) -> String {
    let t: Vec<char> = texto.chars().collect();
    let digito = |i: usize| t.get(i).is_some_and(char::is_ascii_digit);
    let mut s = String::new();
    let (mut i, mut reais) = (0, false);
    while i < t.len() {
        if t[i] == 'r' && t.get(i + 1) == Some(&'$') {
            reais = true;
            i += 2;
            continue;
        }
        if !digito(i) {
            match t[i] {
                ' ' if reais => {}
                '%' => s += " por cento ",
                '&' | '+' => s += if t[i] == '+' { " mais " } else { " e " },
                '@' | '#' | '_' | '$' => s.push(' '),
                c => {
                    reais = false;
                    s.push(c);
                }
            }
            i += 1;
            continue;
        }
        if s.chars().last().is_some_and(char::is_alphabetic) {
            s.push(' ');
        }
        let mut n = 0_u64;
        while digito(i) || (t[i..].first() == Some(&'.') && (i + 1..i + 4).all(digito) && !digito(i + 4)) {
            if let Some(d) = t[i].to_digit(10) {
                n = n.saturating_mul(10).saturating_add(d.into());
            }
            i += 1;
        }
        s += &extenso(n);
        if t.get(i) == Some(&',') && digito(i + 1) {
            i += 1;
            let mut parte = 0_u64;
            while digito(i) {
                parte = parte.saturating_mul(10).saturating_add(t[i].to_digit(10).unwrap_or(0).into());
                i += 1;
            }
            s += if reais { " e " } else { " vírgula " };
            s += &extenso(parte);
        }
        if std::mem::take(&mut reais) {
            s += if n == 1 { " real" } else { " reais" };
        }
        if t.get(i).is_some_and(|c| c.is_alphabetic()) {
            s.push(' ');
        }
    }
    s
}

#[cfg(test)]
mod testes {
    use super::*;

    fn uma(texto: &str) -> String {
        frases(texto).join(" ")
    }

    #[test]
    fn sons_como_as_vozes_aprenderam() {
        assert_eq!(uma("Obrigado Rafael pelo Pix!"), "ˌobriɡˈadʊ xˌafaˈɛʊ pˈelʊ pˈiks!");
        assert_eq!(uma("o time jogou bem"), "ʊ tʃˈimy ʒˌoɡˈow bˈeɪŋ.");
        assert_eq!(uma("os homens trabalham juntos"), "ʊz ˈomeɪŋs trˌabˈaljɐ̃ʊ̃ ʒˈũŋtʊs.");
        assert_eq!(frases("Oi! Tudo bem?").len(), 2);
    }

    #[test]
    fn numeros_por_extenso() {
        assert_eq!(com_numeros("24530"), "vinte e quatro mil quinhentos e trinta");
        assert_eq!(com_numeros("1.500 moedas"), "mil e quinhentos moedas");
        assert_eq!(com_numeros("r$ 2,50"), "dois e cinquenta reais");
        assert_eq!(com_numeros("100%").trim(), "cem por cento");
        assert_eq!(com_numeros("3x"), "três x");
    }

    #[test]
    fn nada_do_chat_derruba() {
        for estranho in ["", "...", "🔥🔥", "kkkkkk", "hhhh", "ñandú", "ãõ", "q", "qu", "gu", "1.", "r$", "99999999999999999999999", "日本語", "-a-", "ÀÈ", "xXx_2009_xXx"] {
            let _ = frases(estranho);
        }
        assert_eq!(uma("gooool"), uma("gool"));
    }
}
