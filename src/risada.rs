//! Quem escreve "(risada)" ouve uma gargalhada de verdade no lugar. São
//! gravações de licença livre, que servem para qualquer voz do app.

/// Como a risada fica no texto, da limpeza do comentário até a voz.
pub const MARCA: &str = "(risada)";
const NOMES: [&str; 12] = [
    "risada",
    "risadas",
    "risadinha",
    "gargalhada",
    "risos",
    "riso",
    "rindo",
    "ri",
    "laugh",
    "laughs",
    "laughing",
    "haha",
];
/// Mais do que isto numa fala só cansa quem ouve.
const MAX_RISADAS: usize = 3;
/// Respiro antes e depois da risada.
const RESPIRO_MS: usize = 90;

const MULHER: [&[u8]; 3] = [
    include_bytes!("risadas/f1.wav"),
    include_bytes!("risadas/f2.wav"),
    include_bytes!("risadas/f3.wav"),
];
const HOMEM: [&[u8]; 3] = [
    include_bytes!("risadas/m1.wav"),
    include_bytes!("risadas/m2.wav"),
    include_bytes!("risadas/m3.wav"),
];

#[derive(Debug, PartialEq)]
pub enum Trecho {
    Fala(String),
    Risada,
}

/// Separa o que é fala do que é risada. Aceita parênteses, colchetes e
/// asteriscos, e várias seguidas valem uma.
pub fn separar(texto: &str) -> Vec<Trecho> {
    let mut trechos = Vec::new();
    let (mut fala, mut resto, mut risadas) = (String::new(), texto, 0);
    while let Some(inicio) = resto.find(['(', '[', '*']) {
        let (antes, daqui) = resto.split_at(inicio);
        fala.push_str(antes);
        let fecha = match daqui.as_bytes()[0] {
            b'(' => ')',
            b'[' => ']',
            _ => '*',
        };
        let dentro = daqui[1..].split_once(fecha);
        let e_risada = dentro.filter(|(d, _)| {
            let d = d.trim().to_lowercase();
            NOMES.contains(&d.as_str())
        });
        let Some((_, depois)) = e_risada else {
            fala.push_str(&daqui[..1]);
            resto = &daqui[1..];
            continue;
        };
        resto = depois;
        guardar(&mut trechos, &mut fala);
        if risadas < MAX_RISADAS && trechos.last() != Some(&Trecho::Risada) {
            trechos.push(Trecho::Risada);
            risadas += 1;
        }
    }
    fala.push_str(resto);
    guardar(&mut trechos, &mut fala);
    trechos
}

fn guardar(trechos: &mut Vec<Trecho>, fala: &mut String) {
    // Um ponto sozinho entre duas risadas não é fala.
    if fala.chars().any(char::is_alphanumeric) {
        trechos.push(Trecho::Fala(fala.trim().to_owned()));
    }
    fala.clear();
}

/// O texto com cada risada escrita de outro jeito, ou sem ela.
pub fn trocar(texto: &str, por: &str) -> String {
    let trechos = separar(texto).into_iter().map(|t| match t {
        Trecho::Fala(fala) => fala,
        Trecho::Risada => por.to_owned(),
    });
    let partes: Vec<_> = trechos.filter(|t| !t.is_empty()).collect();
    partes.join(" ")
}

/// "kkkk", "hahaha" e "rsrs" viram a marca.
pub fn das_letras(texto: &str) -> String {
    let palavras = texto.split_whitespace().map(|p| match e_riso(p) {
        true => MARCA,
        false => p,
    });
    palavras.collect::<Vec<_>>().join(" ")
}

fn e_riso(palavra: &str) -> bool {
    let limpa: String = palavra
        .trim_matches(|c: char| !c.is_alphanumeric())
        .to_lowercase();
    let letras: Vec<char> = limpa.chars().collect();
    let so_k = letras.len() >= 3 && letras.iter().all(|c| *c == 'k');
    let em_pares = |primeira: &str, segunda: &str| {
        letras.len() >= 4
            && letras.chunks(2).all(|par| {
                primeira.contains(par[0]) && par.get(1).is_none_or(|c| segunda.contains(*c))
            })
    };
    so_k || em_pares("h", "aeiu")
        || em_pares("aeiu", "h")
        || em_pares("k", "a")
        || em_pares("r", "s")
}

/// Junta as falas prontas e as risadas numa gravação só. `None` no lugar de
/// uma fala é uma risada; `tom` acompanha o ajuste da pessoa.
pub fn juntar(partes: &[Option<Vec<u8>>], mulher: bool, tom: f64) -> Result<Vec<u8>, String> {
    let falhou = || "não consegui juntar a risada com a voz".to_owned();
    let falas: Option<Vec<_>> = partes.iter().flatten().map(|p| ler(p)).collect();
    let falas = falas.ok_or_else(falhou)?;
    let (taxa, canais) = falas.first().map_or((24_000, 1), |f| (f.taxa, f.canais));
    if falas.iter().any(|f| (f.taxa, f.canais) != (taxa, canais)) {
        return Err(falhou());
    }
    let pico = |som: &[i16]| som.iter().map(|a| a.unsigned_abs()).max().unwrap_or(0);
    let alto = falas.iter().map(|f| pico(&f.som)).max().unwrap_or(0);
    // Na altura da voz, sem estourar nem sumir.
    let alto = if alto == 0 {
        22_000
    } else {
        alto.clamp(6_000, 30_000)
    };
    let respiro = taxa as usize * RESPIRO_MS / 1_000 * canais as usize;
    let gravadas = if mulher { MULHER } else { HOMEM };
    let mut qual = fastrand::usize(..gravadas.len());
    let mut som = Vec::new();
    let mut falas = falas.into_iter();
    for (i, parte) in partes.iter().enumerate() {
        if i > 0 {
            som.resize(som.len() + respiro, 0);
        }
        if parte.is_some() {
            som.extend(falas.next().into_iter().flat_map(|f| f.som));
            continue;
        }
        let risada = ler(gravadas[qual % gravadas.len()]).ok_or_else(falhou)?;
        qual += 1;
        let ganho = f64::from(alto) / f64::from(pico(&risada.som).max(1));
        let passo = f64::from(risada.taxa) * tom.clamp(0.5, 2.0) / f64::from(taxa);
        let quantas = ((risada.som.len() - 1) as f64 / passo) as usize;
        for n in 0..quantas {
            let onde = n as f64 * passo;
            let (a, resto) = (onde as usize, onde.fract());
            let (um, outro) = (f64::from(risada.som[a]), f64::from(risada.som[a + 1]));
            let amostra = ((um + (outro - um) * resto) * ganho) as i16;
            som.extend(std::iter::repeat_n(amostra, canais as usize));
        }
    }
    Ok(gravar(&som, taxa, canais))
}

struct Som {
    taxa: u32,
    canais: u16,
    som: Vec<i16>,
}

/// Só o formato que as vozes usam: PCM de 16 bits.
fn ler(wav: &[u8]) -> Option<Som> {
    let dois = |i: usize| Some(u16::from_le_bytes(wav.get(i..i + 2)?.try_into().ok()?));
    let quatro = |i: usize| Some(u32::from_le_bytes(wav.get(i..i + 4)?.try_into().ok()?));
    let (mut i, mut formato) = (12, None);
    loop {
        let tamanho = quatro(i + 4)? as usize;
        match wav.get(i..i + 4)? {
            b"fmt " if dois(i + 22)? == 16 => formato = Some((quatro(i + 12)?, dois(i + 10)?)),
            b"data" => {
                let (taxa, canais) = formato.filter(|f| f.0 > 0 && f.1 > 0)?;
                let fim = (i + 8).saturating_add(tamanho).min(wav.len());
                let pares = wav[i + 8..fim].chunks_exact(2);
                let som = pares.map(|p| i16::from_le_bytes([p[0], p[1]])).collect();
                return Some(Som { taxa, canais, som });
            }
            _ => {}
        }
        i += 8 + tamanho + tamanho % 2;
    }
}

pub fn gravar(som: &[i16], taxa: u32, canais: u16) -> Vec<u8> {
    let bytes = som.len() as u32 * 2;
    let quadro = canais * 2;
    let mut wav = Vec::with_capacity(44 + bytes as usize);
    wav.extend(b"RIFF");
    wav.extend((36 + bytes).to_le_bytes());
    wav.extend(b"WAVEfmt ");
    wav.extend(16_u32.to_le_bytes());
    wav.extend(1_u16.to_le_bytes());
    wav.extend(canais.to_le_bytes());
    wav.extend(taxa.to_le_bytes());
    wav.extend((taxa * u32::from(quadro)).to_le_bytes());
    wav.extend(quadro.to_le_bytes());
    wav.extend(16_u16.to_le_bytes());
    wav.extend(b"data");
    wav.extend(bytes.to_le_bytes());
    wav.extend(som.iter().flat_map(|a| a.to_le_bytes()));
    wav
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn acha_a_risada_e_deixa_o_resto_do_texto() {
        let fala = |t: &str| Trecho::Fala(t.into());
        assert_eq!(
            separar("Nossa (Risada) [risos] que susto (de verdade) *rindo*"),
            [
                fala("Nossa"),
                Trecho::Risada,
                fala("que susto (de verdade)"),
                Trecho::Risada
            ]
        );
        assert_eq!(separar("(risada"), [fala("(risada")]);
        assert_eq!(separar("5 * 3 (ção)"), [fala("5 * 3 (ção)")]);
        assert_eq!(separar("(risada)."), [Trecho::Risada]);
        assert_eq!(trocar("oi (risada) tudo", "[laughs]"), "oi [laughs] tudo");
        assert_eq!(trocar("(risada)", ""), "");
    }

    #[test]
    fn kkk_vira_risada_e_palavra_comum_nao() {
        assert_eq!(
            das_letras("mds KKKKK, hahaha rsrs ahaha"),
            "mds (risada) (risada) (risada) (risada)"
        );
        assert_eq!(
            das_letras("kk haha! hahn asa rs"),
            "kk (risada) hahn asa rs"
        );
    }

    #[test]
    fn risada_entra_no_formato_da_voz() {
        let voz = gravar(&[9_000; 4_410], 44_100, 1);
        let tudo = juntar(&[Some(voz.clone()), None, Some(voz)], true, 1.0).unwrap();
        let s = ler(&tudo).unwrap();
        assert_eq!((s.taxa, s.canais), (44_100, 1));
        let segundos = s.som.len() as f64 / 44_100.0;
        assert!((1.8..2.6).contains(&segundos), "{segundos}");
        assert!(s.som.iter().all(|a| a.unsigned_abs() <= 9_001));
        for (mulher, todas) in [(true, MULHER), (false, HOMEM)] {
            assert!(todas.iter().all(|r| ler(r).is_some()));
            assert!(juntar(&[None], mulher, 1.5).unwrap().len() > 20_000);
        }
    }
}
