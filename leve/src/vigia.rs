//! Cuida da memória desta janela. Horas aberta, a placa de vídeo pode guardar
//! mais do que devolve; quando passa do normal, a janela pede para ser trocada
//! por uma nova, num momento em que ninguém está mexendo nela.

use std::io::Write;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::tela::arquivo;

/// Abaixo disto não vale a troca.
const MINIMO_MB: f32 = 45.;
/// Quantas vezes o tanto do começo ainda é normal.
const VEZES: f32 = 2.5;
const IDADE: Duration = Duration::from_secs(600);
const DEMOROU: Duration = Duration::from_secs(3 * 3_600);
const PARADA: Duration = Duration::from_secs(60);
/// O começo, com fotos chegando, ainda está assentando.
const ASSENTAR: Duration = Duration::from_secs(90);

/// Como a janela estava, para a nova abrir igual.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Jeito {
    pub x: f32,
    pub y: f32,
    pub l: f32,
    pub a: f32,
    pub aba: usize,
    pub grupo: usize,
    pub chegaram: bool,
    pub por_cima: bool,
    /// Trocas em pouco tempo: cada uma faz a próxima demorar mais.
    pub seguidas: u32,
}

pub fn jeito_de_antes() -> Option<Jeito> {
    let texto = std::env::var("OVERLAY_LIVE_LEVE_JEITO").ok()?;
    serde_json::from_str(&texto).ok()
}

pub struct Vigia {
    aberta: Instant,
    mexida: Instant,
    comeco: Option<f32>,
    pediu: bool,
    seguidas: u32,
    anotada: f32,
    pub quadros: u64,
}

impl Vigia {
    pub fn nova(seguidas: u32) -> Self {
        let agora = Instant::now();
        Self { aberta: agora, mexida: agora, comeco: None, pediu: false, seguidas, anotada: 0., quadros: 0 }
    }

    /// Quem volta a crescer logo precisa mesmo da memória; quem demorou horas,
    /// começa a conta de novo.
    pub fn proximas(&self) -> u32 {
        if self.aberta.elapsed() < DEMOROU { self.seguidas + 1 } else { 0 }
    }

    pub fn mexeu(&mut self) {
        self.mexida = Instant::now();
    }

    /// A cada medida. Diz se está na hora de trocar a janela.
    pub fn olhar(&mut self, mb: f32, livre: bool, agora: Instant) -> bool {
        let idade = agora.saturating_duration_since(self.aberta);
        if mb > self.anotada + 15. {
            self.anotada = mb;
            self.anotar(mb, idade);
        }
        if idade < ASSENTAR || mb <= 0. {
            return false;
        }
        let comeco = *self.comeco.get_or_insert(mb);
        let demais = mb > (comeco * VEZES).max(MINIMO_MB);
        let parada = agora.saturating_duration_since(self.mexida) >= PARADA;
        let troca = demais && livre && parada && idade >= IDADE * (1 << self.seguidas.min(5)) && !self.pediu;
        self.pediu |= troca;
        troca
    }

    /// Deixa escrito quando e de onde cresceu, para achar a causa depois.
    fn anotar(&self, mb: f32, idade: Duration) {
        let Some(pasta) = arquivo().and_then(|a| Some(a.parent()?.to_owned())) else {
            return;
        };
        let onde = pasta.join("janela-leve-memoria.txt");
        let cresceu = std::fs::metadata(&onde).is_ok_and(|m| m.len() > 32 * 1024);
        let nota = std::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(!cresceu)
            .truncate(cresceu)
            .open(onde);
        if let Ok(mut nota) = nota {
            let minutos = idade.as_secs() / 60;
            let partes = crate::uso::partes();
            // Sem a nota, só se perde a pista.
            let _ = writeln!(nota, "{mb:.0} MB aos {minutos} min, {} desenhos, {partes}", self.quadros);
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_troca_a_janela_gorda_velha_e_parada() {
        let s = Duration::from_secs;
        let mut v = Vigia::nova(0);
        let t = v.aberta;
        assert!(!v.olhar(18., true, t + s(100)), "a medida do começo");
        assert!(!v.olhar(140., true, t + s(300)), "ainda nova");
        assert!(!v.olhar(42., true, t + s(700)), "dentro do normal");
        v.mexida = t + s(790);
        assert!(!v.olhar(140., true, t + s(800)), "acabaram de mexer");
        assert!(!v.olhar(140., false, t + s(900)), "com um menu aberto");
        assert!(v.olhar(140., true, t + s(900)));
        assert!(!v.olhar(140., true, t + s(910)), "uma vez só");
    }

    #[test]
    fn placa_que_gasta_mais_tem_outro_normal() {
        let s = Duration::from_secs;
        let mut v = Vigia::nova(0);
        let t = v.aberta;
        v.olhar(100., true, t + s(100));
        assert!(!v.olhar(200., true, t + s(900)));
        assert!(v.olhar(260., true, t + s(900)));
    }

    #[test]
    fn trocas_seguidas_vao_ficando_raras() {
        let s = Duration::from_secs;
        let mut v = Vigia::nova(2);
        let t = v.aberta;
        v.olhar(18., true, t + s(100));
        assert!(!v.olhar(80., true, t + s(2_300)));
        assert!(v.olhar(80., true, t + s(2_400)));
        assert_eq!(v.proximas(), 3);
    }
}
