//! As regras do Reset ou Salvar: um presente manda zerar e começa uma contagem,
//! o outro salva. Só a conta, sem saber de tela nem de ação.

/// Quanto o desfecho fica na tela antes de ela descansar.
pub const DESFECHO_MS: u64 = 6_000;
/// Um combo enorme não enche a conta para sempre.
const MAX: u32 = 9_999;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Fase {
    #[default]
    Parado,
    Contando,
    Salvo,
    Zerou,
}

impl Fase {
    pub fn nome(self) -> &'static str {
        match self {
            Self::Parado => "parado",
            Self::Contando => "contando",
            Self::Salvo => "salvo",
            Self::Zerou => "zerou",
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Quem {
    pub usuario: String,
    pub nome: String,
    pub foto: Option<String>,
}

/// O que aconteceu e pode disparar uma ação.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fato {
    /// Começou uma contagem.
    Pediu,
    Salvou,
    Zerou,
    /// O que estava guardado segurou o pedido inteiro.
    Defendeu,
}

/// O que a pessoa escolheu no painel.
#[derive(Clone, Copy, Debug)]
pub struct Regras {
    pub segundos: u32,
    /// Salvar sem contagem guarda para a próxima.
    pub guarda: bool,
    /// Quantos dá para guardar; zero não limita.
    pub max_guardados: u32,
    /// Cada pedido novo recomeça o tempo.
    pub recomeca: bool,
    /// Quantos presentes salvam cada pedido.
    pub por_reset: u32,
    /// Um pedido durante a contagem aumenta o que falta.
    pub soma: bool,
}

#[derive(Clone, Debug, Default)]
pub struct Disputa {
    pub fase: Fase,
    /// Quantos ainda faltam salvar.
    pub faltam: u32,
    /// Quantos pedidos e quantos salvos nesta contagem.
    pub pedidos: u32,
    pub salvos: u32,
    pub guardados: u32,
    pub inicio: u64,
    pub fim: u64,
    /// Hora em que a pessoa pausou.
    pub pausou: Option<u64>,
    pub pediu: Quem,
    pub salvou: Quem,
}

impl Disputa {
    fn relogio(&self, agora: u64) -> u64 {
        self.pausou.map_or(agora, |p| p.min(agora))
    }

    fn recomecar(&mut self, prazo: u64, agora: u64) {
        let hora = self.relogio(agora);
        self.inicio = hora;
        self.fim = hora + prazo;
    }

    pub fn pedir(&mut self, quem: Quem, quantos: u32, regras: Regras, agora: u64) -> Option<Fato> {
        if quantos == 0 {
            return None;
        }
        let prazo = u64::from(regras.segundos.clamp(3, 3_600)) * 1_000;
        if self.fase == Fase::Contando && !regras.soma {
            if regras.recomeca {
                self.recomecar(prazo, agora);
            }
            return None;
        }
        self.pediu = quem;
        let precisa = quantos.saturating_mul(regras.por_reset.max(1)).min(MAX);
        let segurou = self.guardados.min(precisa);
        self.guardados -= segurou;
        let resto = precisa - segurou;
        if resto == 0 {
            return Some(Fato::Defendeu);
        }
        if self.fase == Fase::Contando {
            self.faltam = self.faltam.saturating_add(resto).min(MAX);
            self.pedidos = self.pedidos.saturating_add(quantos).min(MAX);
            self.salvos = self.salvos.saturating_add(segurou).min(MAX);
            if regras.recomeca {
                self.recomecar(prazo, agora);
            }
            return None;
        }
        self.fase = Fase::Contando;
        self.faltam = resto.min(MAX);
        self.pedidos = quantos.min(MAX);
        self.salvos = segurou.min(MAX);
        self.inicio = agora;
        self.fim = agora + prazo;
        self.pausou = None;
        self.salvou = Quem::default();
        Some(Fato::Pediu)
    }

    pub fn salvar(&mut self, quem: Quem, quantos: u32, regras: Regras, agora: u64) -> Option<Fato> {
        if quantos == 0 {
            return None;
        }
        let usa = match self.fase {
            Fase::Contando => self.faltam.min(quantos),
            _ => 0,
        };
        let sobra = quantos - usa;
        if usa == 0 && !regras.guarda {
            return None;
        }
        self.salvou = quem;
        if regras.guarda {
            let teto = match regras.max_guardados {
                0 => MAX,
                m => m.min(MAX),
            };
            // Um teto que diminuiu não tira o que já estava guardado.
            let teto = teto.max(self.guardados);
            self.guardados = self.guardados.saturating_add(sobra).min(teto);
        }
        if usa == 0 {
            return None;
        }
        self.faltam -= usa;
        self.salvos = self.salvos.saturating_add(usa).min(MAX);
        if self.faltam > 0 {
            return None;
        }
        self.acabar(Fase::Salvo, agora);
        Some(Fato::Salvou)
    }

    fn acabar(&mut self, fase: Fase, agora: u64) {
        self.fase = fase;
        self.pausou = None;
        self.inicio = agora;
        self.fim = agora + DESFECHO_MS;
    }

    /// `true` se ficou pausada.
    pub fn pausar(&mut self, agora: u64) -> Option<bool> {
        if self.fase != Fase::Contando {
            return None;
        }
        Some(match self.pausou.take() {
            Some(hora) => {
                let parada = agora.saturating_sub(hora);
                self.inicio += parada;
                self.fim += parada;
                false
            }
            None => {
                self.pausou = Some(agora);
                true
            }
        })
    }

    /// Soma ou tira tempo da contagem.
    pub fn esticar(&mut self, segundos: i64, agora: u64) -> bool {
        if self.fase != Fase::Contando {
            return false;
        }
        let hora = self.relogio(agora);
        self.fim = self.fim.saturating_add_signed(segundos.saturating_mul(1_000)).max(hora + 1_000);
        true
    }

    /// Para tudo sem zerar nem salvar. O que estava guardado também sai.
    pub fn limpar(&mut self) {
        *self = Self::default();
    }

    pub fn proximo(&self) -> Option<u64> {
        (self.fase != Fase::Parado && self.pausou.is_none()).then_some(self.fim)
    }

    /// O tempo passou: a contagem chegou a zero, ou o desfecho sai da tela.
    /// O `bool` diz se algo mudou.
    pub fn na_hora(&mut self, agora: u64) -> (bool, Option<Fato>) {
        if self.proximo().is_none_or(|hora| agora < hora) {
            return (false, None);
        }
        if self.fase == Fase::Contando {
            self.acabar(Fase::Zerou, agora);
            return (true, Some(Fato::Zerou));
        }
        *self = Self {
            guardados: self.guardados,
            ..Self::default()
        };
        (true, None)
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    const R: Regras = Regras {
        segundos: 60,
        guarda: true,
        max_guardados: 0,
        recomeca: false,
        por_reset: 1,
        soma: true,
    };

    fn q(nome: &str) -> Quem {
        Quem { usuario: nome.into(), nome: nome.into(), foto: None }
    }

    #[test]
    fn sem_ninguem_salvar_zera_na_hora_e_depois_descansa() {
        let mut d = Disputa::default();
        assert_eq!(d.pedir(q("a"), 2, R, 1_000), Some(Fato::Pediu));
        assert_eq!((d.faltam, d.fim), (2, 61_000));
        assert_eq!(d.salvar(q("b"), 1, R, 2_000), None);
        assert_eq!(d.na_hora(60_999), (false, None));
        assert_eq!(d.na_hora(61_000), (true, Some(Fato::Zerou)));
        assert_eq!((d.fase, d.proximo()), (Fase::Zerou, Some(67_000)));
        assert_eq!(d.na_hora(67_000), (true, None));
        assert_eq!((d.fase, d.proximo()), (Fase::Parado, None));
    }

    #[test]
    fn a_mesma_quantidade_salva_e_a_sobra_fica_guardada() {
        let mut d = Disputa::default();
        d.pedir(q("a"), 1, R, 0);
        // Mais um pedido no meio soma, sem mexer no tempo.
        assert_eq!(d.pedir(q("c"), 2, R, 10_000), None);
        assert_eq!((d.faltam, d.pedidos, d.fim), (3, 3, 60_000));
        assert_eq!(d.salvar(q("b"), 5, R, 20_000), Some(Fato::Salvou));
        assert_eq!((d.fase, d.salvos, d.guardados), (Fase::Salvo, 3, 2));
        assert_eq!(d.salvou.nome, "b");
        // O guardado passa pelo descanso e segura o próximo pedido.
        d.na_hora(26_000);
        assert_eq!(d.guardados, 2);
        assert_eq!(d.pedir(q("a"), 2, R, 30_000), Some(Fato::Defendeu));
        assert_eq!((d.fase, d.guardados), (Fase::Parado, 0));
        // Segurar só uma parte deixa o resto para salvar.
        d.salvar(q("b"), 1, R, 31_000);
        assert_eq!(d.pedir(q("a"), 3, R, 32_000), Some(Fato::Pediu));
        assert_eq!((d.faltam, d.pedidos, d.salvos), (2, 3, 1));
    }

    #[test]
    fn cada_reset_pode_pedir_mais_de_um_presente() {
        let r = Regras { por_reset: 3, ..R };
        let mut d = Disputa::default();
        d.pedir(q("a"), 1, r, 0);
        assert_eq!((d.faltam, d.pedidos), (3, 1));
        // Outro reset soma mais três ao que ainda falta.
        d.salvar(q("b"), 1, r, 1_000);
        d.pedir(q("c"), 1, r, 2_000);
        assert_eq!((d.faltam, d.pedidos, d.fim), (5, 2, 60_000));
        assert_eq!(d.salvar(q("b"), 7, r, 3_000), Some(Fato::Salvou));
        assert_eq!(d.guardados, 2);
        // O guardado vale por presente: segura dois dos três.
        assert_eq!(d.pedir(q("a"), 1, r, 4_000), Some(Fato::Pediu));
        assert_eq!((d.faltam, d.salvos, d.guardados), (1, 2, 0));
        // Zero, de um arquivo mexido à mão, vale um.
        let mut d = Disputa::default();
        d.pedir(q("a"), 2, Regras { por_reset: 0, ..R }, 0);
        assert_eq!(d.faltam, 2);
    }

    #[test]
    fn sem_somar_outro_reset_nao_aumenta_a_conta() {
        let r = Regras { soma: false, ..R };
        let mut d = Disputa::default();
        d.pedir(q("a"), 2, r, 0);
        d.guardados = 1;
        assert_eq!(d.pedir(q("c"), 5, r, 10_000), None);
        assert_eq!((d.faltam, d.pedidos, d.guardados, d.fim), (2, 2, 1, 60_000));
        assert_eq!(d.pediu.nome, "a");
        // Recomeçar o tempo continua valendo.
        d.pedir(q("c"), 5, Regras { recomeca: true, ..r }, 20_000);
        assert_eq!((d.faltam, d.fim), (2, 80_000));
    }

    #[test]
    fn sem_guardar_salvar_fora_da_hora_nao_faz_nada() {
        let r = Regras { guarda: false, ..R };
        let mut d = Disputa::default();
        assert_eq!(d.salvar(q("b"), 4, r, 0), None);
        assert_eq!((d.guardados, d.salvou.nome.as_str()), (0, ""));
        d.pedir(q("a"), 1, r, 0);
        assert_eq!(d.salvar(q("b"), 4, r, 1), Some(Fato::Salvou));
        assert_eq!(d.guardados, 0);
        let r = Regras { max_guardados: 3, ..R };
        let mut d = Disputa::default();
        d.salvar(q("b"), 50, r, 0);
        assert_eq!(d.guardados, 3);
    }

    #[test]
    fn pausa_segura_o_tempo_e_conta_o_que_chega() {
        let mut d = Disputa::default();
        assert_eq!(d.pausar(0), None);
        d.pedir(q("a"), 1, R, 0);
        assert_eq!(d.pausar(10_000), Some(true));
        assert_eq!((d.proximo(), d.na_hora(99_000)), (None, (false, None)));
        assert_eq!(d.pausar(100_000), Some(false));
        assert_eq!(d.fim, 150_000);
        d.pausar(110_000);
        assert_eq!(d.salvar(q("b"), 1, R, 120_000), Some(Fato::Salvou));
        assert_eq!((d.pausou, d.fim), (None, 126_000));
    }

    #[test]
    fn recomecar_o_tempo_esticar_e_limpar() {
        let r = Regras { recomeca: true, ..R };
        let mut d = Disputa::default();
        assert!(!d.esticar(30, 0));
        d.pedir(q("a"), 1, r, 0);
        d.pedir(q("a"), 1, r, 50_000);
        assert_eq!(d.fim, 110_000);
        assert!(d.esticar(-900, 60_000));
        assert_eq!(d.fim, 61_000);
        d.guardados = 4;
        d.limpar();
        assert_eq!((d.fase, d.guardados, d.proximo()), (Fase::Parado, 0, None));
        // Um pedido durante o desfecho começa outra contagem.
        d.pedir(q("a"), 1, R, 0);
        d.na_hora(60_000);
        assert_eq!(d.pedir(q("z"), 1, R, 61_000), Some(Fato::Pediu));
        assert_eq!((d.fase, d.faltam, d.fim), (Fase::Contando, 1, 121_000));
    }
}
