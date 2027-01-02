//! Marcos de follow e curtida nesta live, e os do total de seguidores da conta.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::{Motor, Parte, com_milhar};
use crate::alertas::{META, alvo};
use crate::config::Tela;
use crate::evento::{Evento, Tipo};

pub const MARCOS: [u32; 5] = [100, 1_000, 10_000, 100_000, 1_000_000];

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Conta {
    /// O último total que o TikTok informou; zero enquanto não se sabe.
    pub seguidores: u64,
    pub tocados: Tocados,
}

/// Marcos da conta que já apareceram.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Tocados {
    pub seguidores: BTreeSet<u32>,
}

/// Um marco batido: o número que a contagem alcançou, que pode ter sido trocado
/// pela pessoa, e o degrau, que diz qual animação toca.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Marco {
    numero: u32,
    degrau: u32,
}

/// O maior marco ligado que a contagem acabou de atravessar.
fn cruzou(antes: u64, depois: u64, ligados: &[u32], numeros: &Value) -> Option<Marco> {
    MARCOS
        .iter()
        .filter(|m| ligados.contains(m))
        .map(|&degrau| Marco { numero: alvo(degrau, numeros), degrau })
        .filter(|m| antes < u64::from(m.numero) && depois >= u64::from(m.numero))
        .max()
}

impl Motor {
    fn marco_da_conta(&mut self, antes: u64, depois: u64) -> Option<Marco> {
        let marcos = &self.config.alertas.marcos.seguidores;
        let marco = cruzou(antes, depois, &marcos.conta, &json!(marcos.numeros))?;
        // Sem onde aparecer, o marco não se gasta.
        if !self.config.alertas.ativo || !self.aviso_ligado(Tipo::Seguir) {
            return None;
        }
        self.conta.tocados.seguidores.insert(marco.numero).then_some(marco)
    }

    fn contou(&mut self) {
        self.salvar_conta = true;
        self.sujar(Parte::Conta);
    }

    /// O total que a pessoa digitou, para não esperar o primeiro seguidor. O
    /// próximo que o TikTok mandar vale por cima.
    pub(super) fn anotar_seguidores(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let total = dados["total"].as_u64().filter(|t| *t <= 1_000_000_000);
        self.conta.seguidores = total.ok_or("escreva quantos seguidores a conta tem")?;
        self.contou();
        self.sujar(Parte::Numeros);
        self.conferir_metas(None, agora);
        Ok(())
    }

    /// Verdadeiro quando um marco tomou o lugar do aviso comum.
    pub(super) fn marco_das_curtidas(
        &mut self,
        e: &Evento,
        antes: u64,
        depois: u64,
        agora: u64,
    ) -> bool {
        let marcos = &self.config.alertas.marcos.curtidas;
        let live = cruzou(antes, depois, &marcos.live, &json!(marcos.numeros));
        live.is_some_and(|m| self.por_marco(e, m, "live", agora))
    }

    pub(super) fn marco_do_seguidor(&mut self, e: &Evento, agora: u64) -> bool {
        // O teste do Simulador não soma, então não atravessa marco nenhum.
        if e.teste {
            return false;
        }
        let n = self.sessao.numeros.seguidores;
        let marcos = &self.config.alertas.marcos.seguidores;
        let live = cruzou(n.saturating_sub(1), n, &marcos.live, &json!(marcos.numeros));
        let total = e.origem.seguidores_da_conta;
        let era = self.conta.seguidores;
        if total == 0 && era == 0 {
            return live.is_some_and(|m| self.por_marco(e, m, "live", agora));
        }
        let depois = if total > 0 { total } else { era + 1 };
        // Na primeira notícia não dá para saber de onde a conta vinha.
        let antes = if era == 0 { depois - 1 } else { era };
        self.conta.seguidores = depois;
        self.contou();
        let conta = self.marco_da_conta(antes, depois);
        self.um_so(e, live, conta, agora)
    }

    /// Se os dois batem juntos, aparece um: o maior, e no empate o da conta.
    fn um_so(&mut self, e: &Evento, live: Option<Marco>, conta: Option<Marco>, agora: u64) -> bool {
        match (live, conta) {
            (Some(l), Some(c)) if l.numero > c.numero => self.por_marco(e, l, "live", agora),
            (_, Some(c)) => self.por_marco(e, c, "conta", agora),
            (Some(l), None) => self.por_marco(e, l, "live", agora),
            (None, None) => false,
        }
    }

    /// Não depende do aviso comum de follow ou curtida estar ligado.
    fn por_marco(&mut self, e: &Evento, marco: Marco, escopo: &str, agora: u64) -> bool {
        if !self.config.alertas.ativo {
            return false;
        }
        let (chave, que) = match e.tipo {
            Tipo::Seguir => ("seguir", "seguidores"),
            _ => ("curtidas", "curtidas"),
        };
        let onde = if escopo == "conta" { "conta" } else { "live" };
        // A cena e o som são da página; o texto serve aos overlays simples.
        let tela = Tela {
            cena: "toque".into(),
            som: "cena".into(),
            volume: self.config.alertas.marcos.volume,
            texto: format!("a {onde} chegou a {} {que}", com_milhar(marco.numero.into())),
            ..Default::default()
        };
        let marcado = Evento {
            id: format!("marco-{chave}-{escopo}-{}-{agora}", marco.numero),
            quantidade: marco.numero,
            ..e.clone()
        };
        self.por_tela_com(&tela, &marcado, &marcado.id, chave, Some((escopo, marco.degrau)), agora);
        true
    }

    /// A soma dos presentes da live inteira chegou a um número escolhido. Aparece
    /// quem mandou o presente que completou, por cima do alerta dele, que volta.
    pub(super) fn meta_da_live(&mut self, e: &Evento, agora: u64) {
        let alertas = &self.config.alertas;
        if e.teste || !alertas.ativo {
            return;
        }
        let depois = self.sessao.numeros.presentes;
        let antes = depois.saturating_sub(e.soma.into());
        let numeros = json!(alertas.combo.meta.numeros);
        let ligadas = alertas.combo.meta.marcos.iter().map(|m| *m as u32);
        let alvos = ligadas.map(|m| (alvo(m, &numeros), m));
        let cruzou = alvos.filter(|(n, _)| antes < u64::from(*n) && depois >= u64::from(*n));
        let Some((quantos, marco)) = cruzou.max() else {
            return;
        };
        let tela = Tela {
            cena: "toque".into(),
            som: "cena".into(),
            volume: alertas.marcos.volume,
            texto: format!("completou {} presentes na live", com_milhar(quantos.into())),
            ..Default::default()
        };
        let marcado = Evento {
            id: format!("meta-{marco}-{agora}"),
            quantidade: quantos,
            moedas: 0,
            ..e.clone()
        };
        let chave = marco.to_string();
        self.por_tela_com(&tela, &marcado, &marcado.id, &chave, Some((META, marco)), agora);
    }

    pub(super) fn repetir_marcos(&mut self) {
        self.conta.tocados = Tocados::default();
        self.contou();
    }

    /// `{tipo: "seguir"|"curtidas", marco, escopo}`: mostra sem contar nada.
    pub(super) fn testar_marco(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let marco = dados["marco"].as_u64().and_then(|m| u32::try_from(m).ok());
        let marco = marco.filter(|m| MARCOS.contains(m)).ok_or("marco desconhecido")?;
        let e = Evento {
            tipo: match dados["tipo"].as_str() {
                Some("seguir") => Tipo::Seguir,
                Some("curtidas") => Tipo::Curtidas,
                _ => return Err("tipo desconhecido".into()),
            },
            nome: "Pessoa de teste".into(),
            usuario: "teste".into(),
            teste: true,
            ..Default::default()
        };
        let escopo = match dados["escopo"].as_str() {
            Some("conta") if e.tipo == Tipo::Seguir => "conta",
            _ => "live",
        };
        let marcos = &self.config.alertas.marcos;
        let numeros = if e.tipo == Tipo::Seguir {
            json!(marcos.seguidores.numeros)
        } else {
            json!(marcos.curtidas.numeros)
        };
        let marco = Marco { numero: alvo(marco, &numeros), degrau: marco };
        if !self.por_marco(&e, marco, escopo, agora) {
            return Err("os alertas estão desligados".into());
        }
        Ok(())
    }
}
