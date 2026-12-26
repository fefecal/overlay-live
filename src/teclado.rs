//! Aperta teclas no jogo. Usa códigos de varredura, que os jogos entendem.

use std::collections::HashMap;
use std::sync::{Arc, LazyLock, Mutex, PoisonError};
use std::time::Duration;

/// O jogo precisa ver a tecla solta para contar outra vez.
const ENTRE_VEZES: Duration = Duration::from_millis(60);
/// Apertos da mesma tecla esperando; um combo enorme não aperta por minutos.
const MAX_ESPERA: usize = 200;
/// De `num0` a `num9`.
const NUMERICO: [u16; 10] = [0x52, 0x4F, 0x50, 0x51, 0x4B, 0x4C, 0x4D, 0x47, 0x48, 0x49];

/// Códigos de varredura do teclado; `true` marca os estendidos.
fn codigo(tecla: &str) -> Option<(u16, bool)> {
    const LINHAS: [(&str, u16); 4] = [
        ("1234567890", 0x02),
        ("qwertyuiop", 0x10),
        ("asdfghjkl", 0x1E),
        ("zxcvbnm", 0x2C),
    ];
    let tecla = tecla.trim().to_lowercase();
    let mut letras = tecla.chars();
    if let (Some(letra), None) = (letras.next(), letras.next()) {
        return LINHAS.iter().find_map(|(linha, base)| {
            let posicao = linha.chars().position(|c| c == letra)?;
            Some((base + posicao as u16, false))
        });
    }
    Some(match tecla.as_str() {
        "espaco" | "espaço" | "space" => (0x39, false),
        "enter" => (0x1C, false),
        "esc" => (0x01, false),
        "tab" => (0x0F, false),
        "shift" => (0x2A, false),
        "ctrl" => (0x1D, false),
        "alt" => (0x38, false),
        "cima" | "up" => (0x48, true),
        "baixo" | "down" => (0x50, true),
        "esquerda" | "left" => (0x4B, true),
        "direita" | "right" => (0x4D, true),
        n if n.starts_with("num") => {
            let digito = n[3..].parse::<usize>().ok()?;
            (*NUMERICO.get(digito)?, false)
        }
        f => match f.strip_prefix('f')?.parse::<u16>().ok()? {
            n @ 1..=10 => (0x3A + n, false),
            11 => (0x57, false),
            12 => (0x58, false),
            _ => return None,
        },
    })
}

/// Combinação como `ctrl+f5`; `None` se alguma parte não existir.
fn combinacao(texto: &str) -> Option<Vec<(u16, bool)>> {
    texto.split('+').map(codigo).collect()
}

type Fila = Arc<tokio::sync::Mutex<()>>;

/// Apertos da mesma tecla saem um de cada vez, senão o jogo vê um só. Teclas
/// diferentes não esperam uma pela outra.
fn entrar_na_fila(codigos: &[(u16, bool)]) -> Option<Fila> {
    static FILAS: LazyLock<Mutex<HashMap<Vec<(u16, bool)>, Fila>>> = LazyLock::new(Mutex::default);
    let mut filas = FILAS.lock().unwrap_or_else(PoisonError::into_inner);
    let fila = filas.entry(codigos.to_vec()).or_default();
    (Arc::strong_count(fila) <= MAX_ESPERA).then(|| fila.clone())
}

pub fn apertar(tecla: String, ms: u32, vezes: u32) {
    let Some(codigos) = combinacao(&tecla) else {
        eprintln!("tecla desconhecida: {tecla}");
        return;
    };
    let Some(vez) = entrar_na_fila(&codigos) else {
        return;
    };
    tokio::spawn(async move {
        let _minha = vez.lock().await;
        for _ in 0..vezes {
            for &c in &codigos {
                enviar(c, false);
            }
            tokio::time::sleep(Duration::from_millis(ms.into())).await;
            for &c in codigos.iter().rev() {
                enviar(c, true);
            }
            tokio::time::sleep(ENTRE_VEZES).await;
        }
    });
}

#[cfg(windows)]
fn enviar((codigo, estendida): (u16, bool), soltar: bool) {
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP,
        KEYEVENTF_SCANCODE, SendInput,
    };
    let mut sinais = KEYEVENTF_SCANCODE;
    if estendida {
        sinais |= KEYEVENTF_EXTENDEDKEY;
    }
    if soltar {
        sinais |= KEYEVENTF_KEYUP;
    }
    let entrada = INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wScan: codigo,
                dwFlags: sinais,
                ..Default::default()
            },
        },
    };
    // SAFETY: a estrutura está completa e o tamanho informado é o dela.
    unsafe {
        SendInput(&[entrada], size_of::<INPUT>() as i32);
    }
}

#[cfg(not(windows))]
fn enviar(_: (u16, bool), _: bool) {}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn combinacoes() {
        assert_eq!(
            combinacao("Ctrl + F5"),
            Some(vec![(0x1D, false), (0x3F, false)])
        );
        assert_eq!(combinacao("m"), Some(vec![(0x32, false)]));
        assert_eq!(combinacao("cima"), Some(vec![(0x48, true)]));
        assert_eq!(combinacao("num5"), Some(vec![(0x4C, false)]));
        assert_eq!(combinacao("num12"), None);
        assert_eq!(combinacao("xyz"), None);
        assert_eq!(combinacao("f13"), None);
    }
}
