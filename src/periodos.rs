//! O que se soma por dia, semana, mês e desde sempre, e a conta das metas. Lógica pura: a
//! hora vem de fora, já no relógio da pessoa.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::config::{Conta, MetaDaTela, ModoDeMeta, Periodo};
use crate::sessao::{Colocado, Live, Numeros, Ranking};

const DIA_MS: u64 = 86_400_000;
/// O dia vira às 5 da manhã, para não zerar no meio da live da noite.
const VIRADA_MS: u64 = 5 * 3_600_000;
const SEMPRE: &str = "sempre";

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Contas {
    /// Qual dia, semana ou mês é este; em `sempre`, nunca muda.
    pub chave: String,
    pub numeros: Numeros,
    /// Quantos de cada presente, pelo nome que o TikTok manda.
    pub presentes: HashMap<String, u64>,
    pub moedas: Ranking,
    pub curtidas: Ranking,
    pub comentarios: Ranking,
}

/// Onde uma meta estava da última vez, para avisar só o que mudou.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Andamento {
    pub chave: String,
    pub vezes: u64,
    /// Quanto já tinha quando a pessoa zerou só esta meta.
    pub desconto: u64,
    /// Prêmios do trecho atual que já saíram.
    pub premios: Vec<usize>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Periodos {
    pub dia: Contas,
    pub semana: Contas,
    pub mes: Contas,
    pub sempre: Contas,
    /// Quando `sempre` começou a contar; zero antes da primeira vez.
    pub desde: u64,
    pub metas: HashMap<String, Andamento>,
}

impl Periodos {
    pub fn todos(&mut self) -> [&mut Contas; 4] {
        [
            &mut self.dia,
            &mut self.semana,
            &mut self.mes,
            &mut self.sempre,
        ]
    }

    /// Até a 3.0 não havia `sempre`: ele começa pelo que as lives guardadas e o
    /// mês já sabem, para não nascer vazio. `true` se começou agora.
    pub fn comecar_sempre(&mut self, lives: &[Live], agora: u64) -> bool {
        if self.desde != 0 {
            return false;
        }
        let inicio = lives.iter().map(|l| l.inicio).filter(|i| *i > 0).min();
        self.desde = inicio.unwrap_or(agora).max(1);
        let mes = &self.mes;
        let mut numeros = mes.numeros.clone();
        let soma = |de: fn(&Numeros) -> u64| lives.iter().map(|l| de(&l.numeros)).sum::<u64>();
        numeros.moedas = numeros.moedas.max(soma(|n| n.moedas));
        numeros.curtidas = numeros.curtidas.max(soma(|n| n.curtidas));
        numeros.seguidores = numeros.seguidores.max(soma(|n| n.seguidores));
        numeros.compartilhamentos = numeros.compartilhamentos.max(soma(|n| n.compartilhamentos));
        numeros.presentes = numeros.presentes.max(soma(|n| n.presentes));
        numeros.assinantes = numeros.assinantes.max(soma(|n| n.assinantes));
        numeros.comentarios = numeros.comentarios.max(soma(|n| n.comentarios));
        numeros.pix = numeros.pix.max(soma(|n| n.pix));
        let juntar = |mes: &Ranking, top: fn(&Live) -> &[Colocado]| {
            let mut velho = Ranking::default();
            for c in lives.iter().flat_map(top) {
                velho.somar(&c.usuario, &c.nome, c.foto.as_ref(), c.valor);
            }
            mes.o_maior(&velho)
        };
        self.sempre = Contas {
            chave: SEMPRE.into(),
            numeros,
            presentes: mes.presentes.clone(),
            moedas: juntar(&mes.moedas, |l| &l.top_moedas),
            curtidas: juntar(&mes.curtidas, |l| &l.top_curtidas),
            comentarios: juntar(&mes.comentarios, |l| &l.top_comentarios),
        };
        true
    }

    /// `None` para a live, que tem as contas dela.
    pub fn de(&self, periodo: Periodo) -> Option<&Contas> {
        match periodo {
            Periodo::Live => None,
            Periodo::Dia => Some(&self.dia),
            Periodo::Semana => Some(&self.semana),
            Periodo::Mes => Some(&self.mes),
            Periodo::Sempre => Some(&self.sempre),
        }
    }

    /// Começa do zero o que já passou; `true` se algum virou.
    pub fn virar(&mut self, hora_local: u64) -> bool {
        let dias = hora_local.saturating_sub(VIRADA_MS) / DIA_MS;
        let (ano, mes) = ano_e_mes(dias);
        // O dia zero da conta foi uma quinta; a semana começa na segunda.
        let chaves = [
            format!("dia {dias}"),
            format!("semana {}", (dias + 3) / 7),
            format!("mes {ano}-{mes}"),
        ];
        let mut virou = false;
        let contas = [&mut self.dia, &mut self.semana, &mut self.mes];
        for (contas, chave) in contas.into_iter().zip(chaves) {
            if contas.chave != chave {
                *contas = Contas {
                    chave,
                    ..Default::default()
                };
                virou = true;
            }
        }
        virou
    }
}

/// Quando o dia vira de novo, na mesma hora local.
pub fn proxima_virada(hora_local: u64) -> u64 {
    let dias = hora_local.saturating_sub(VIRADA_MS) / DIA_MS;
    (dias + 1) * DIA_MS + VIRADA_MS
}

/// `2026-12-26 21:04`, da hora local em milissegundos.
pub fn por_extenso(hora_local: u64) -> String {
    let dias = hora_local / DIA_MS;
    let (ano, mes) = ano_e_mes(dias);
    let do_mes = (0..31).take_while(|n| *n <= dias && ano_e_mes(dias - n) == (ano, mes));
    let minutos = hora_local % DIA_MS / 60_000;
    let (hora, minuto) = (minutos / 60, minutos % 60);
    format!("{ano}-{mes:02}-{:02} {hora:02}:{minuto:02}", do_mes.count())
}

/// Ano e mês do dia contado desde 1970, pela conta de Howard Hinnant.
fn ano_e_mes(dias: u64) -> (u64, u64) {
    let z = dias + 719_468;
    let era = z / 146_097;
    let do_ciclo = z % 146_097;
    let ano = (do_ciclo - do_ciclo / 1_460 + do_ciclo / 36_524 - do_ciclo / 146_096) / 365;
    let do_ano = do_ciclo - (365 * ano + ano / 4 - ano / 100);
    let m = (5 * do_ano + 2) / 153;
    let mes = if m < 10 { m + 3 } else { m - 9 };
    (ano + era * 400 + u64::from(mes <= 2), mes)
}

/// Quanto uma meta conta nestes números.
pub fn quanto(conta: Conta, n: &Numeros, deste_presente: u64) -> u64 {
    match conta {
        Conta::Moedas => n.moedas,
        Conta::Curtidas => n.curtidas,
        Conta::Seguidores => n.seguidores,
        // Não é da live nem de um período: quem chama usa o da conta.
        Conta::SeguidoresTotal => 0,
        Conta::Compartilhamentos => n.compartilhamentos,
        Conta::Presentes => n.presentes,
        Conta::Assinantes => n.assinantes,
        Conta::Comentarios => n.comentarios,
        Conta::Pix => n.pix / 100,
        Conta::Presente => deste_presente,
    }
}

/// Em que ponto a meta está.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Ponto {
    pub valor: u64,
    pub vezes: u64,
    /// Onde o trecho atual começa e termina.
    pub de: u64,
    pub alvo: u64,
}

impl Ponto {
    pub fn porcento(&self) -> f64 {
        let andou = self.valor.saturating_sub(self.de) as f64;
        andou / (self.alvo - self.de).max(1) as f64 * 100.0
    }
}

/// O trecho entre o número redondo que já passou e o próximo. Até 100, de 10 em
/// 10; até mil, de 50 em 50; daí em diante, 10 mil vai para 11 mil e 20 mil para
/// 25 mil. `vezes` conta quantos redondos já ficaram para trás.
fn redondo(valor: u64, passo: u64) -> Ponto {
    let (passo, de_onde, antes) = match valor {
        _ if passo > 0 => (passo, 0, 0),
        0..100 => (10, 0, 0),
        100..1_000 => (50, 100, 10),
        _ => {
            let casa = 10_u64.pow(valor.ilog10());
            let antes = 28 + 26 * (u64::from(valor.ilog10()) - 3);
            if valor < 2 * casa {
                (casa / 10, casa, antes)
            } else {
                (casa / 2, 2 * casa, antes + 10)
            }
        }
    };
    let de = valor / passo * passo;
    Ponto { valor, vezes: antes + (de - de_onde) / passo, de, alvo: de.saturating_add(passo) }
}

pub fn ponto(meta: &MetaDaTela, valor: u64) -> Ponto {
    let alvo = meta.alvo.max(1);
    let parada = Ponto {
        valor,
        vezes: u64::from(valor >= alvo),
        de: 0,
        alvo,
    };
    match meta.modo {
        ModoDeMeta::Redondo => redondo(valor, meta.passo),
        ModoDeMeta::Parar => parada,
        ModoDeMeta::Somar if meta.passo == 0 => parada,
        _ if valor < alvo => parada,
        ModoDeMeta::Somar => {
            let vezes = (valor - alvo) / meta.passo + 1;
            let fim = alvo + vezes * meta.passo;
            Ponto {
                vezes,
                de: fim - meta.passo,
                alvo: fim,
                ..parada
            }
        }
        ModoDeMeta::Dobrar => {
            let (mut de, mut vezes) = (alvo, 1);
            while de.saturating_mul(2) <= valor {
                de = de.saturating_mul(2);
                vezes += 1;
            }
            Ponto {
                vezes,
                de,
                alvo: de.saturating_mul(2),
                ..parada
            }
        }
        ModoDeMeta::Recomecar => Ponto {
            valor: valor % alvo,
            vezes: valor / alvo,
            ..parada
        },
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_proximo_redondo_sobe_sempre_de_um_em_um() {
        let alvo = |v| redondo(v, 0).alvo;
        assert_eq!([alvo(0), alvo(99), alvo(130), alvo(960)], [10, 100, 150, 1_000]);
        assert_eq!([alvo(1_240), alvo(9_960), alvo(10_000)], [1_300, 10_000, 11_000]);
        assert_eq!([alvo(23_400), alvo(67_000), alvo(1_200_000)], [25_000, 70_000, 1_300_000]);
        assert_eq!((redondo(23_400, 1_000).alvo, redondo(23_400, 1_000).vezes), (24_000, 23));
        let mut antes = redondo(0, 0);
        for v in 1..130_000 {
            let p = redondo(v, 0);
            assert!(p.de <= v && v < p.alvo);
            assert_eq!(p.vezes, antes.vezes + u64::from(p.de != antes.de), "em {v}");
            antes = p;
        }
    }

    #[test]
    fn data_por_extenso() {
        assert_eq!(por_extenso(0), "1970-01-01 00:00");
        assert_eq!(por_extenso(1_709_251_140_000), "2024-02-29 23:59");
    }

    #[test]
    fn dia_semana_e_mes_viram_na_hora_certa() {
        // 26/12/2026, sábado, às 4h59 e às 5h.
        let sabado = 20_813 * DIA_MS;
        let mut p = Periodos::default();
        assert!(p.virar(sabado + VIRADA_MS - 1));
        let antes = p.clone();
        p.dia.numeros.moedas = 5;
        assert!(p.virar(sabado + VIRADA_MS));
        assert_ne!(p.dia.chave, antes.dia.chave);
        assert_eq!(p.dia.numeros.moedas, 0);
        assert_eq!(p.semana.chave, antes.semana.chave);
        assert_eq!(p.mes.chave, "mes 2026-12");
        assert_eq!(proxima_virada(sabado), sabado + VIRADA_MS);
        // Segunda, 28, começa outra semana; dia 1 às 6h, outro mês.
        p.virar(sabado + 2 * DIA_MS + VIRADA_MS);
        assert_ne!(p.semana.chave, antes.semana.chave);
        p.virar(sabado + 6 * DIA_MS + VIRADA_MS);
        assert_eq!(p.mes.chave, "mes 2027-1");
        assert_eq!(ano_e_mes(19_782), (2024, 2));
    }

    #[test]
    fn sempre_comeca_pelo_que_ja_havia() {
        let alguem = |usuario: &str, valor| Colocado {
            usuario: usuario.into(),
            nome: usuario.into(),
            valor,
            ..Default::default()
        };
        let live = |inicio, valor| Live {
            inicio,
            numeros: Numeros {
                moedas: 60,
                ..Default::default()
            },
            top_moedas: vec![alguem("ana", valor)],
            ..Default::default()
        };
        let mut p = Periodos::default();
        p.mes.moedas.somar("ana", "Ana", None, 40);
        p.mes.moedas.somar("bia", "Bia", None, 25);
        p.mes.numeros.moedas = 90;
        assert!(p.comecar_sempre(&[live(700, 30), live(500, 20)], 9_000));
        assert_eq!(p.desde, 500);
        // As lives somam mais que o mês, mas a Bia só está nele.
        assert_eq!(p.sempre.moedas.valor("ana"), 50);
        assert_eq!(p.sempre.moedas.top[1].nome, "Bia");
        assert_eq!(p.sempre.numeros.moedas, 120);
        assert!(!p.comecar_sempre(&[], 9_000));
        let mut nova = Periodos::default();
        nova.comecar_sempre(&[], 9_000);
        assert_eq!(nova.desde, 9_000);
    }

    #[test]
    fn conta_de_cada_modo() {
        let meta = |modo, passo| MetaDaTela {
            alvo: 100,
            passo,
            modo,
            ..Default::default()
        };
        let em = |modo, passo, valor| {
            let p = ponto(&meta(modo, passo), valor);
            (p.valor, p.vezes, p.de, p.alvo)
        };
        assert_eq!(em(ModoDeMeta::Somar, 50, 99), (99, 0, 0, 100));
        assert_eq!(em(ModoDeMeta::Somar, 50, 160), (160, 2, 150, 200));
        assert_eq!(em(ModoDeMeta::Somar, 0, 160), (160, 1, 0, 100));
        assert_eq!(em(ModoDeMeta::Dobrar, 0, 100), (100, 1, 100, 200));
        assert_eq!(em(ModoDeMeta::Dobrar, 0, 450), (450, 3, 400, 800));
        assert_eq!(em(ModoDeMeta::Recomecar, 0, 250), (50, 2, 0, 100));
        assert_eq!(em(ModoDeMeta::Parar, 0, 250), (250, 1, 0, 100));
    }
}
