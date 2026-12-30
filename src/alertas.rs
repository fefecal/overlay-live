//! Fila de alertas: lógica pura, com o relógio passado por fora.

use std::collections::VecDeque;

use serde::Serialize;
use serde_json::Value;

use crate::config::{Ordem, Tamanho};
use crate::evento::Tipo;

/// Duração da animação de saída nas páginas.
pub const SAIDA_MS: u64 = 600;
/// Com muita gente na fila, cada alerta fica menos tempo na tela.
const APRESSADO_MS: u64 = 1_800;
const APRESSAR_COM: usize = 4;
const MAX_ESPERA: usize = 40;
/// Presente grande não é apressado: a animação dele precisa do tempo inteiro.
const NIVEL_SEM_PRESSA: u8 = 3;
/// Quanto um combo que cresce ainda fica depois do último presente.
const RESTO_DO_COMBO_MS: u64 = 2_600;
/// A saída da cena do presente, antes de a do combo ou a da faixa maior entrar.
const PASSAGEM_MS: u64 = 750;
/// Por mais longa que seja a cena do presente, o combo não espera mais que isto.
const CENA_INTEIRA_MS: u64 = 15_000;
/// Tirado da tela antes disso, o alerta volta para o começo da fila.
const MAL_APARECEU_MS: u64 = 1_500;

#[derive(Clone, Debug, Default, Serialize)]
pub struct Alerta {
    pub id: String,
    /// Combo a que pertence. O mesmo combo ganha outro `id` quando sobe para
    /// uma animação maior, e a página começa a cena nova.
    #[serde(skip)]
    pub combo: String,
    pub regra: String,
    pub tamanho: Tamanho,
    pub estilo: String,
    /// Força da comemoração, de 1 a 5, pelas moedas do combo.
    pub nivel: u8,
    /// Overlay que mostra; vazio vale para todos.
    pub overlay: String,
    /// Arquivo da pessoa, em `/imagens/`.
    pub imagem_propria: String,
    pub opcoes: Value,
    /// Num marco de follow ou curtida: "live" ou "conta".
    #[serde(skip_serializing_if = "String::is_empty")]
    pub escopo: String,
    pub tipo: Tipo,
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    pub presente: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
    pub quantidade: u32,
    pub moedas: u64,
    pub texto: String,
    pub saindo: bool,
    pub fim: u64,
    /// A cena do presente, sem a do combo. A página conta em segundos.
    #[serde(rename = "dura", serialize_with = "em_segundos")]
    pub duracao: u64,
    /// Quando entrou na tela.
    #[serde(skip)]
    pub inicio: u64,
    /// Quando a cena do combo entra; `protegido` diz quando ela acaba.
    #[serde(skip)]
    pub cena_em: u64,
    /// Continuação do combo que está na tela, numa animação maior: é a próxima.
    #[serde(skip)]
    pub continua: bool,
    /// Tocado quando o alerta aparece, não quando o presente chega. A página
    /// que sincroniza o som com a animação também lê daqui. O volume é o da
    /// regra e o do som, sem o geral.
    pub som: String,
    pub volume: u8,
    #[serde(skip)]
    pub falta_tocar: bool,
    /// Até quando nada entra por cima: a cena de um combo grande está passando.
    #[serde(skip)]
    pub protegido: u64,
    /// Veio de um botão de teste: o próximo teste toma o lugar deste.
    #[serde(skip)]
    pub teste: bool,
}

fn em_segundos<S: serde::Serializer>(ms: &u64, s: S) -> Result<S::Ok, S::Error> {
    s.serialize_f64(*ms as f64 / 1_000.0)
}

impl Alerta {
    /// Quando a cena do presente já passou inteira.
    fn inteira(&self) -> u64 {
        self.inicio + self.duracao.min(CENA_INTEIRA_MS)
    }

    /// Marca a cena de um combo. Uma de cada vez: ela espera a do presente
    /// acabar, ou a do marco menor que já está no ar. `overlays/momento.js` faz
    /// a mesma conta: mudou aqui, muda lá.
    fn marcar_cena(&mut self, dura: u64, agora: u64) {
        if agora >= self.protegido {
            self.cena_em = self.inteira().max(agora + PASSAGEM_MS);
        } else if agora >= self.cena_em {
            self.cena_em = self.protegido;
        }
        self.protegido = self.cena_em + dura;
        self.fim = self.fim.max(self.protegido);
    }
}

/// Combos que ganham uma cena só deles, e quanto ela dura na página.
const COMBOS_GRANDES: [(u32, u64); 4] = [
    (100_000, 21_500),
    (10_000, 11_000),
    (1_000, 7_000),
    (100, 4_000),
];

/// Quanto dura a cena de um marco de follow ou curtida. Não é a do combo.
const CENAS_DOS_MARCOS: [(u32, u64); 4] = [
    (100_000, 13_400),
    (10_000, 9_400),
    (1_000, 6_900),
    (100, 5_400),
];

fn cena_do_marco(marco: u32, tipo: Tipo) -> u64 {
    // A maior não dura igual nos dois.
    if marco == 1_000_000 {
        return if tipo == Tipo::Seguir { 17_400 } else { 16_900 };
    }
    let achou = CENAS_DOS_MARCOS.iter().find(|(m, _)| *m == marco);
    achou.map_or(0, |(_, ms)| *ms)
}

/// Duração da cena do combo grande que a contagem acabou de atravessar, se a
/// pessoa deixou esse marco ligado.
fn cena_do_combo(antes: u32, agora: u32, opcoes: &Value) -> u64 {
    let ligado = |m: u32| {
        let marcos = opcoes["marcos"].as_array().into_iter().flatten();
        marcos.filter_map(Value::as_f64).any(|x| x == f64::from(m))
    };
    let passou = |(m, _): &&(u32, u64)| antes < *m && agora >= *m && ligado(*m);
    COMBOS_GRANDES.iter().find(passou).map_or(0, |(_, ms)| *ms)
}

/// Do agrado ao presente que para a live.
pub fn nivel(moedas: u64) -> u8 {
    match moedas {
        0..20 => 1,
        20..100 => 2,
        100..1_000 => 3,
        1_000..10_000 => 4,
        _ => 5,
    }
}

pub struct Fila {
    pub atual: Option<Alerta>,
    pub espera: VecDeque<Alerta>,
    pub ultimo: Option<Alerta>,
    pub pausada: bool,
    pub ordem: Ordem,
    pub max: usize,
    /// Moedas que passam na frente de tudo; zero desliga.
    pub fura: u64,
    /// Vazio entre dois alertas.
    pub pausa: u64,
    /// Hora em que o próximo pode entrar.
    livre: u64,
}

impl Default for Fila {
    fn default() -> Self {
        Self {
            atual: None,
            espera: VecDeque::new(),
            ultimo: None,
            pausada: false,
            ordem: Ordem::Chegada,
            max: MAX_ESPERA,
            fura: 0,
            pausa: 0,
            livre: 0,
        }
    }
}

impl Fila {
    /// Coloca ou atualiza. Um combo em andamento muda o alerta que já existe.
    pub fn por(&mut self, novo: Alerta, agora: u64) {
        if self.atual.as_ref().is_some_and(|a| a.combo == novo.combo) {
            self.continuar(novo, agora);
            return;
        }
        if let Some(parado) = self.espera.iter_mut().find(|a| a.combo == novo.combo) {
            *parado = novo;
            self.furar(agora);
            return;
        }
        // Apertar testar de novo recomeça na hora, em vez de esperar a vez.
        if novo.teste && !self.pausada {
            self.espera.retain(|a| !a.teste);
            if self.atual.as_ref().is_some_and(|a| a.teste) {
                self.atual = Some(novo);
                self.entrar(agora);
                return;
            }
        }
        self.espera.push_back(novo);
        self.avancar(agora);
        self.furar(agora);
        // Com a tela vazia, no respiro, quem acabou de chegar não se perde.
        let cabem = self.max.max(usize::from(self.atual.is_none()));
        while self.espera.len() > cabem {
            // Entre iguais, sai quem chegou por último.
            let barato = (0..self.espera.len()).rev().filter(|&i| !self.espera[i].continua);
            let barato = barato.min_by_key(|&i| self.espera[i].moedas);
            let Some(i) = barato else { break };
            self.espera.remove(i);
        }
    }

    /// O combo da tela ganhou outra animação. A que está passando termina, sai, e
    /// só então a maior entra, com a conta que estiver valendo.
    fn continuar(&mut self, mut novo: Alerta, agora: u64) {
        let Some(atual) = self.atual.as_mut() else {
            return;
        };
        let antes = self.espera.iter().position(|a| a.continua);
        let antes = antes.and_then(|i| self.espera.remove(i));
        // O marco grande que já passou não se repete na animação maior.
        if let Some(marcos) = novo.opcoes["marcos"].as_array_mut() {
            let tinha = antes.as_ref().map(|a| a.opcoes["marcos"].clone());
            let passou = |x: f64| {
                let grande = |&(m, _): &(u32, u64)| f64::from(m) == x && atual.quantidade >= m;
                COMBOS_GRANDES.iter().any(grande)
            };
            marcos.retain(|m| match &tinha {
                Some(tinha) => tinha.as_array().is_some_and(|t| t.contains(m)),
                None => !m.as_f64().is_some_and(passou),
            });
        }
        // Daqui em diante os marcos são da próxima.
        if atual.opcoes["marcos"].is_array() {
            atual.opcoes["marcos"] = Value::Array(Vec::new());
        }
        (atual.quantidade, atual.moedas) = (novo.quantidade, novo.moedas);
        // O som da regra nova só se ela for outra (subiu para presente grande).
        novo.falta_tocar &= atual.regra != novo.regra;
        novo.continua = true;
        let pronta = atual.inteira().max(atual.protegido);
        if atual.saindo {
            atual.fim = atual.fim.min(agora + PASSAGEM_MS);
        } else if agora + PASSAGEM_MS < pronta {
            atual.fim = pronta;
        } else {
            atual.saindo = true;
            atual.fim = agora + PASSAGEM_MS;
        }
        self.espera.push_front(novo);
    }

    /// O presente grande não espera a vez: troca o alerta que está na tela.
    fn furar(&mut self, agora: u64) {
        let grande = |a: &Alerta| self.fura > 0 && a.moedas >= self.fura;
        if self.pausada || self.atual.as_ref().is_none_or(grande) {
            return;
        }
        let Some(i) = self.espera.iter().position(|a| !a.continua && grande(a)) else {
            return;
        };
        let grande = self.espera.remove(i);
        if self.protegido(agora) {
            // Espera a cena do combo, mas é o próximo.
            self.espera.extend(grande);
            self.espera.rotate_right(1);
            return;
        }
        if let Some(mut menor) = self.atual.take()
            && !menor.saindo
            && !self.espera.iter().any(|a| a.continua)
            && agora + menor.duracao < menor.fim + MAL_APARECEU_MS
        {
            menor.falta_tocar = !menor.som.is_empty();
            self.espera.push_front(menor);
        }
        self.atual = grande;
        self.entrar(agora);
    }

    pub fn protegido(&self, agora: u64) -> bool {
        self.atual.as_ref().is_some_and(|a| agora < a.protegido)
    }

    fn entrar(&mut self, agora: u64) {
        if let Some(atual) = &mut self.atual {
            atual.continua = false;
            atual.inicio = agora;
            atual.protegido = 0;
            atual.fim = agora + atual.duracao;
            if atual.escopo.is_empty() {
                let cena = cena_do_combo(1, atual.quantidade, &atual.opcoes);
                if cena > 0 {
                    atual.marcar_cena(cena, agora);
                }
            } else {
                // A cena de um marco já é o alerta inteiro.
                atual.fim = agora + cena_do_marco(atual.quantidade, atual.tipo);
                atual.protegido = atual.fim;
            }
            self.ultimo = Some(atual.clone());
        }
    }

    /// Esvazia a espera e tira o que está na tela.
    pub fn limpar(&mut self, agora: u64) {
        self.espera.clear();
        self.pular(agora);
    }

    /// Atualiza só os números de um combo, se o alerta dele ainda existir.
    pub fn contar(&mut self, id: &str, quantidade: u32, moedas: u64, texto: String, agora: u64) {
        if let Some(proxima) = self.espera.iter_mut().find(|a| a.continua && a.combo == id) {
            proxima.texto.clone_from(&texto);
            (proxima.quantidade, proxima.moedas) = (quantidade, moedas);
            proxima.nivel = nivel(moedas);
            if let Some(atual) = self.atual.as_mut().filter(|a| a.combo == id) {
                (atual.quantidade, atual.moedas) = (quantidade, moedas);
            }
            return;
        }
        if let Some(atual) = self.atual.as_mut().filter(|a| a.combo == id) {
            let resto = agora + atual.duracao.min(RESTO_DO_COMBO_MS);
            atual.fim = if atual.saindo {
                resto
            } else {
                atual.fim.max(resto)
            };
            let cena = cena_do_combo(atual.quantidade, quantidade, &atual.opcoes);
            if cena > 0 {
                atual.marcar_cena(cena, agora);
            }
            // Um combo que volta a subir durante a saída permanece na tela.
            atual.saindo = false;
            (atual.quantidade, atual.moedas, atual.texto) = (quantidade, moedas, texto);
            atual.nivel = nivel(moedas);
            self.furar(agora);
        } else if let Some(parado) = self.espera.iter_mut().find(|a| a.combo == id) {
            (parado.quantidade, parado.moedas, parado.texto) = (quantidade, moedas, texto);
            parado.nivel = nivel(moedas);
            self.furar(agora);
        }
    }

    pub fn contem(&self, id: &str) -> Option<&Alerta> {
        let proxima = self.espera.iter().find(|a| a.continua && a.combo == id);
        let todos = || self.atual.iter().chain(&self.espera);
        proxima.or_else(|| todos().find(|a| a.combo == id))
    }

    pub fn pular(&mut self, agora: u64) {
        // Pular vale também para a animação maior do mesmo combo.
        self.espera.retain(|a| !a.continua);
        if let Some(atual) = &mut self.atual
            && !atual.saindo
        {
            atual.saindo = true;
            atual.fim = agora + SAIDA_MS;
        }
    }

    pub fn repetir(&mut self, agora: u64) {
        if let Some(mut ultimo) = self.ultimo.clone() {
            ultimo.id = format!("{}-r{agora}", ultimo.id);
            ultimo.combo.clone_from(&ultimo.id);
            self.espera.push_front(ultimo);
            self.avancar(agora);
        }
    }

    /// Tira o alerta que terminou e mostra o próximo. `true` se algo mudou.
    pub fn avancar(&mut self, agora: u64) -> bool {
        let mut mudou = false;
        if let Some(atual) = &mut self.atual {
            let mut fim = atual.fim;
            if apressar(atual, &self.espera, self.pausada) {
                let inicio = atual.fim - atual.duracao;
                fim = fim.min(inicio + APRESSADO_MS).max(atual.protegido);
            }
            if agora < fim {
                return false;
            }
            // Com continuação, a página já fez a saída até aqui.
            if self.espera.front().is_some_and(|a| a.continua) {
                self.atual = self.espera.pop_front();
                self.entrar(agora);
                return true;
            }
            if !atual.saindo {
                atual.saindo = true;
                atual.fim = agora + SAIDA_MS;
                return true;
            }
            self.atual = None;
            self.livre = agora + self.pausa;
            mudou = true;
        }
        if !self.pausada && agora >= self.livre && !self.espera.is_empty() {
            let vez = match self.ordem {
                Ordem::Chegada => 0,
                // Entre iguais, quem chegou antes.
                Ordem::Maior => {
                    let todos = (0..self.espera.len()).rev();
                    todos
                        .max_by_key(|&i| self.espera[i].moedas)
                        .unwrap_or_default()
                }
            };
            self.atual = self.espera.remove(vez);
            self.entrar(agora);
            mudou = true;
        }
        mudou
    }

    pub fn proximo(&self) -> Option<u64> {
        let Some(atual) = &self.atual else {
            return (!self.pausada && !self.espera.is_empty()).then_some(self.livre);
        };
        if apressar(atual, &self.espera, self.pausada) {
            let apressado = atual.fim.min(atual.fim - atual.duracao + APRESSADO_MS);
            return Some(apressado.max(atual.protegido));
        }
        Some(atual.fim)
    }
}

fn apressar(atual: &Alerta, espera: &VecDeque<Alerta>, pausada: bool) -> bool {
    let sobra_tempo = atual.duracao > APRESSADO_MS && atual.nivel < NIVEL_SEM_PRESSA;
    !atual.saindo && !pausada && sobra_tempo && espera.len() >= APRESSAR_COM
}

#[cfg(test)]
mod testes {
    use super::*;

    fn alerta(id: &str, moedas: u64) -> Alerta {
        Alerta {
            id: id.into(),
            combo: id.into(),
            moedas,
            duracao: 4_000,
            quantidade: 1,
            ..Default::default()
        }
    }

    #[test]
    fn combo_estende_e_ressuscita_o_alerta() {
        let mut f = Fila::default();
        f.por(alerta("a", 1), 1_000);
        assert!(f.avancar(5_000));
        assert!(f.atual.as_ref().unwrap().saindo);
        f.contar("a", 9, 9, String::new(), 5_100);
        f.avancar(5_300);
        let atual = f.atual.unwrap();
        assert_eq!(
            (atual.quantidade, atual.saindo, atual.fim),
            (9, false, 7_700)
        );
    }

    #[test]
    fn pausar_segura_a_fila_e_soltar_continua() {
        let mut f = Fila {
            pausada: true,
            ..Default::default()
        };
        f.por(alerta("a", 1), 0);
        assert!(f.atual.is_none());
        assert_eq!(f.proximo(), None);
        f.pausada = false;
        assert!(f.avancar(10));
        assert!(f.atual.is_some());
    }

    #[test]
    fn fila_cheia_descarta_o_mais_barato_e_anda_mais_rapido() {
        let mut f = Fila::default();
        f.por(alerta("primeiro", 1), 0);
        f.por(alerta("barato", 1), 0);
        for i in 0..MAX_ESPERA {
            f.por(alerta(&format!("g{i}"), 500), 0);
        }
        assert_eq!(f.espera.len(), MAX_ESPERA);
        assert!(f.contem("barato").is_none());
        assert_eq!(f.proximo(), Some(APRESSADO_MS));
    }

    fn ids(f: &Fila) -> Vec<&str> {
        let todos = f.atual.iter().chain(&f.espera);
        todos.map(|a| a.id.as_str()).collect()
    }

    #[test]
    fn grande_passa_na_frente_e_quem_mal_apareceu_volta() {
        let mut f = Fila {
            fura: 1_000,
            ..Default::default()
        };
        f.por(alerta("a", 1), 0);
        f.por(alerta("b", 1), 0);
        f.por(alerta("leao", 29_999), 500);
        assert_eq!(ids(&f), ["leao", "a", "b"]);
        // Um grande não tira outro.
        f.por(alerta("galaxia", 1_000), 600);
        assert_eq!(ids(&f), ["leao", "a", "b", "galaxia"]);
        // Um combo na espera que cresce também passa.
        let mut f = Fila { fura: 100, ..f };
        f.atual = Some(alerta("x", 1));
        f.atual.as_mut().unwrap().fim = 4_000;
        f.contar("b", 100, 100, String::new(), 3_000);
        assert_eq!(ids(&f)[0], "b");
        assert!(f.contem("x").is_none());
    }

    #[test]
    fn combo_de_cem_passa_inteiro_e_so_uma_vez() {
        let opcoes = serde_json::json!({"marcos": [10.0, 100.0, 1000.0]});
        let mut f = Fila {
            fura: 1_000,
            ..Default::default()
        };
        f.por(
            Alerta {
                opcoes: opcoes.clone(),
                ..alerta("a", 1)
            },
            0,
        );
        f.contar("a", 100, 100, String::new(), 3_000);
        // A do presente acaba nos 4 s, e a do combo dura mais 4.
        assert_eq!(f.atual.as_ref().unwrap().fim, 8_000);
        f.por(alerta("b", 1), 3_050);
        f.por(alerta("leao", 29_999), 3_100);
        assert_eq!(ids(&f), ["a", "leao", "b"]);
        // Com a fila cheia também não é apressado.
        for i in 0..5 {
            f.por(alerta(&format!("g{i}"), 1), 3_200);
        }
        assert_eq!(f.proximo(), Some(8_000));
        // A animação maior não repete o 100, mas chega ao 1.000.
        let maior = |quantidade| Alerta {
            id: "a-x".into(),
            quantidade,
            opcoes: opcoes.clone(),
            ..alerta("a", 500)
        };
        f.por(maior(200), 7_000);
        assert_eq!(f.contem("a").unwrap().opcoes["marcos"], serde_json::json!([10.0, 1000.0]));
        f.por(maior(1_000), 7_100);
        // Passa na frente até do leão, sem o vazio entre alertas.
        assert_eq!(ids(&f)[..3], ["a", "a-x", "leao"]);
        assert!(f.avancar(8_000));
        assert_eq!(ids(&f)[..2], ["a-x", "leao"]);
        assert_eq!(f.atual.as_ref().unwrap().fim, 8_000 + 4_000 + 7_000);
    }

    #[test]
    fn marco_maior_espera_a_cena_do_menor_e_troca_o_que_nao_entrou() {
        let opcoes = serde_json::json!({"marcos": [100.0, 1000.0, 10000.0]});
        let nova = || {
            let mut f = Fila::default();
            f.por(Alerta { opcoes: opcoes.clone(), ..alerta("a", 1) }, 0);
            f
        };
        let conta = |f: &mut Fila, n, agora| {
            f.contar("a", n, 1, String::new(), agora);
            let a = f.atual.as_ref().unwrap();
            (a.cena_em, a.protegido)
        };
        // O 100 ainda não entrou: o 1.000 fica com a vez dele.
        let mut f = nova();
        assert_eq!(conta(&mut f, 100, 1_000), (4_000, 8_000));
        assert_eq!(conta(&mut f, 1_000, 2_000), (4_000, 11_000));
        // No meio do 1.000, o 10.000 espera ele acabar.
        assert_eq!(conta(&mut f, 10_000, 6_000), (11_000, 22_000));
        // Com o presente parado na tela há tempo, só a saída dele separa os dois.
        let mut f = nova();
        for agora in [3_000, 5_000, 7_000] {
            conta(&mut f, 9, agora);
        }
        assert_eq!(conta(&mut f, 100, 8_000), (8_750, 12_750));
        // Pular leva junto a animação maior que esperava.
        f.por(Alerta { id: "a-x".into(), ..alerta("a", 900) }, 9_000);
        f.pular(9_100);
        assert_eq!(ids(&f), ["a"]);
    }

    #[test]
    fn faixa_maior_entra_logo_se_a_cena_ja_passou() {
        let mut f = Fila { pausa: 900, ..Default::default() };
        f.por(alerta("a", 1), 0);
        f.contar("a", 9, 9, String::new(), 5_000);
        f.por(Alerta { id: "a-x".into(), quantidade: 100, ..alerta("a", 100) }, 6_000);
        assert!(f.atual.as_ref().unwrap().saindo);
        f.contar("a", 120, 120, String::new(), 6_300);
        assert!(!f.avancar(6_700));
        assert!(f.avancar(6_750));
        let a = f.atual.as_ref().unwrap();
        assert_eq!((&*a.id, a.quantidade, a.saindo, a.fim), ("a-x", 120, false, 10_750));
    }

    #[test]
    fn combo_direto_passa_o_presente_e_so_a_cena_maior() {
        let opcoes = serde_json::json!({"marcos": [10000.0, 100000.0]});
        let mut f = Fila::default();
        f.por(Alerta { quantidade: 100_000, opcoes, ..alerta("a", 1) }, 2_000);
        assert_eq!(f.atual.as_ref().unwrap().fim, 2_000 + 4_000 + 21_500);
        assert!(f.protegido(27_000));
    }

    #[test]
    fn maior_primeiro_com_respiro_e_limite() {
        let mut f = Fila {
            ordem: Ordem::Maior,
            max: 2,
            pausa: 500,
            ..Default::default()
        };
        for (id, moedas) in [("a", 1), ("b", 5), ("c", 9), ("d", 2)] {
            f.por(alerta(id, moedas), 0);
        }
        assert_eq!(ids(&f), ["a", "b", "c"]);
        f.pular(0);
        assert!(f.avancar(SAIDA_MS));
        assert!(f.atual.is_none());
        assert_eq!(f.proximo(), Some(SAIDA_MS + 500));
        assert!(f.avancar(SAIDA_MS + 500));
        assert_eq!(ids(&f), ["c", "b"]);
        f.limpar(2_000);
        assert!(f.espera.is_empty() && f.atual.unwrap().saindo);
    }
}
