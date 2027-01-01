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
/// Antes disso, o alerta que saiu da tela não chegou a ser visto.
const MAL_VISTO_MS: u64 = 100;
/// Com muitos presentes esperando, o pequeno já entra com a animação mais curta.
/// Ela tem começo, meio e fim: nada é cortado depois que entrou.
const PRESENTE_RAPIDO_MS: u64 = 2_600;
/// Uma cena grande escolhida para um presente barato não cabe no tempo curto:
/// sairia pela metade.
const CABE_NO_RAPIDO_MS: u64 = 5_000;
/// Quanto um combo que cresce ainda fica depois do último presente.
const RESTO_DO_COMBO_MS: u64 = 2_600;
/// Tirado da tela antes disso, o alerta volta para o começo da fila.
const MAL_APARECEU_MS: u64 = 1_500;

#[derive(Clone, Debug, Default, Serialize)]
pub struct Alerta {
    pub id: String,
    /// Combo a que pertence. O mesmo combo ganha outro `id` quando sobe para
    /// uma animação maior, e a página começa a cena nova.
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
    /// Num marco de follow ou curtida: "live" ou "conta". Na Meta da live: "meta".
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
    /// O valor de um Pix, como a pessoa quer que apareça.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub valor: String,
    /// O que a pessoa escreveu junto do Pix, já filtrado.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub mensagem: String,
    pub texto: String,
    pub saindo: bool,
    /// A pessoa tirou os alertas de presente: a página só faz o som.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub so_som: bool,
    /// A pessoa tirou da tela. Sem isto, a página deixa o presente terminar.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub pulado: bool,
    pub fim: u64,
    #[serde(skip)]
    pub duracao: u64,
    /// Quando apareceu na tela.
    #[serde(skip)]
    pub entrou: u64,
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
    /// Quem está fazendo a live apertou agora: entra sem esperar o da tela acabar.
    #[serde(skip)]
    pub na_hora: bool,
}

/// O alcance do alerta da Meta da live, a soma dos presentes de todo mundo.
pub const META: &str = "meta";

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
/// O número que dispara a cena: o de fábrica ou o que a pessoa escolheu.
pub fn alvo(marco: u32, numeros: &Value) -> u32 {
    let escolhido = numeros[marco.to_string()].as_f64();
    escolhido.filter(|n| *n >= 1.0).map_or(marco, |n| n as u32)
}

fn cena_do_combo(antes: u32, agora: u32, opcoes: &Value) -> u64 {
    let ligado = |m: u32| {
        let marcos = opcoes["marcos"].as_array().into_iter().flatten();
        marcos.filter_map(Value::as_f64).any(|x| x == f64::from(m))
    };
    let passou = |(m, _): &&(u32, u64)| {
        let alvo = alvo(*m, &opcoes["numeros"]);
        antes < alvo && agora >= alvo && ligado(*m)
    };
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
    /// Entra por cima do presente que está na tela, sem tirá-lo de lá.
    pub cima: Option<Alerta>,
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
            cima: None,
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
        if let Some(atual) = self.atual.as_mut().filter(|a| a.combo == novo.combo) {
            // O som da regra nova só se ela for outra (subiu para presente grande).
            let falta_tocar = novo.falta_tocar && atual.regra != novo.regra;
            let mut opcoes = novo.opcoes;
            // O marco grande que já passou não se repete na animação maior.
            let numeros = opcoes["numeros"].clone();
            if let Some(marcos) = opcoes["marcos"].as_array_mut() {
                let passou = |x: f64| {
                    let grande = |&(m, _): &(u32, u64)| {
                        f64::from(m) == x && atual.quantidade >= alvo(m, &numeros)
                    };
                    COMBOS_GRANDES.iter().any(grande)
                };
                marcos.retain(|m| !m.as_f64().is_some_and(passou));
            }
            let cena = cena_do_combo(1, novo.quantidade, &opcoes);
            let fim = agora + novo.duracao + cena;
            *atual = Alerta {
                fim,
                protegido: if cena > 0 { fim } else { 0 },
                falta_tocar,
                opcoes,
                ..novo
            };
            return;
        }
        if marco_de_curtidas(&novo) {
            // O marco fala pelas mesmas curtidas: o aviso comum sai de cena.
            self.espera.retain(|a| !aviso_de_curtidas(a));
            if !self.pausada && self.atual.as_ref().is_some_and(aviso_de_curtidas) {
                self.atual = Some(novo);
                self.entrar(agora);
                return;
            }
        } else if aviso_de_curtidas(&novo)
            && !novo.teste
            && self.atual.iter().chain(&self.espera).any(marco_de_curtidas)
        {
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
        if novo.escopo == META && (self.pausada || self.protegido(agora)) {
            // Outra cena grande está passando: a Meta da live é a próxima.
            self.espera.push_front(novo);
            return;
        }
        // O presente que acabou de entrar ainda não foi visto: volta inteiro depois.
        let visto = |a: &Alerta| agora > a.entrou + MAL_VISTO_MS;
        let visto = self.atual.as_ref().is_some_and(visto);
        if novo.na_hora && !self.pausada && self.presente_na_tela() && visto {
            if self.cima.as_ref().is_some_and(|a| a.escopo == META) {
                self.espera.push_front(novo);
                return;
            }
            let mut novo = novo;
            iniciar(&mut novo, agora);
            self.cima = Some(novo);
            return;
        }
        if novo.na_hora && !self.pausada {
            self.guardar_quem_mal_apareceu(agora);
            self.atual = Some(novo);
            self.entrar(agora);
            return;
        }
        self.espera.push_back(novo);
        self.avancar(agora);
        self.furar(agora);
        // Com a tela vazia, no respiro, quem acabou de chegar não se perde.
        let cabem = self.max.max(usize::from(self.atual.is_none()));
        while self.espera.len() > cabem {
            // Entre iguais, sai quem chegou por último.
            let barato = (0..self.espera.len()).rev();
            let barato = barato.min_by_key(|&i| peso(&self.espera[i]));
            barato.map(|i| self.espera.remove(i));
        }
    }

    /// A Meta da live está por cima: o próximo da fila espera ela acabar.
    fn meta_passando(&self) -> bool {
        self.cima.as_ref().is_some_and(|a| a.escopo == META)
    }

    /// O presente que está na tela nunca é tirado por outro alerta.
    fn presente_na_tela(&self) -> bool {
        let atual = self.atual.as_ref();
        atual.is_some_and(|a| nao_corta(a) && !a.teste && !a.saindo && a.escopo != META)
    }

    /// O presente grande não espera a vez: troca o aviso que está na tela.
    /// Se for outro presente, ele termina e o grande é o próximo.
    fn furar(&mut self, agora: u64) {
        let grande = |a: &Alerta| self.fura > 0 && a.moedas >= self.fura;
        if self.pausada || self.atual.as_ref().is_none_or(grande) {
            return;
        }
        let Some(i) = self.espera.iter().position(grande) else {
            return;
        };
        let grande = self.espera.remove(i);
        if self.protegido(agora) || self.presente_na_tela() {
            // Espera a cena do combo ou o outro presente, mas é o próximo.
            self.espera.extend(grande);
            self.espera.rotate_right(1);
            return;
        }
        self.guardar_quem_mal_apareceu(agora);
        self.atual = grande;
        self.entrar(agora);
    }

    fn guardar_quem_mal_apareceu(&mut self, agora: u64) {
        if let Some(mut menor) = self.atual.take()
            && !menor.saindo
            && agora + menor.duracao < menor.fim + MAL_APARECEU_MS
        {
            menor.falta_tocar = !menor.som.is_empty();
            self.espera.push_front(menor);
        }
    }

    pub fn protegido(&self, agora: u64) -> bool {
        self.atual.as_ref().is_some_and(|a| agora < a.protegido)
    }

    fn entrar(&mut self, agora: u64) {
        let presentes = self.espera.iter().filter(|a| a.tipo == Tipo::Presente);
        let muitos = presentes.count() >= APRESSAR_COM;
        if let Some(atual) = &mut self.atual {
            let pequeno = atual.nivel < NIVEL_SEM_PRESSA && atual.duracao <= CABE_NO_RAPIDO_MS;
            if muitos && atual.tipo == Tipo::Presente && pequeno {
                atual.duracao = atual.duracao.min(PRESENTE_RAPIDO_MS);
            }
            iniciar(atual, agora);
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
        if let Some(atual) = self.atual.as_mut().filter(|a| a.combo == id) {
            let resto = agora + atual.duracao.min(RESTO_DO_COMBO_MS);
            atual.fim = if atual.saindo {
                resto
            } else {
                atual.fim.max(resto)
            };
            let cena = cena_do_combo(atual.quantidade, quantidade, &atual.opcoes);
            if cena > 0 {
                atual.protegido = atual.protegido.max(agora + cena);
                atual.fim = atual.fim.max(atual.protegido);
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
        self.atual
            .iter()
            .chain(&self.espera)
            .find(|a| a.combo == id)
    }

    pub fn pular(&mut self, agora: u64) {
        for atual in self.cima.iter_mut().chain(&mut self.atual) {
            if atual.saindo {
                continue;
            }
            atual.saindo = true;
            atual.pulado = true;
            atual.fim = agora + SAIDA_MS;
        }
    }

    pub fn repetir(&mut self, agora: u64) {
        if let Some(mut ultimo) = self.ultimo.clone() {
            ultimo.id = format!("{}-r{agora}", ultimo.id);
            ultimo.combo.clone_from(&ultimo.id);
            (ultimo.saindo, ultimo.pulado) = (false, false);
            self.espera.push_front(ultimo);
            self.avancar(agora);
        }
    }

    /// O que entrou por cima termina sozinho. `true` se mudou.
    fn avancar_cima(&mut self, agora: u64) -> bool {
        let Some(cima) = self.cima.as_mut().filter(|a| agora >= a.fim) else {
            return false;
        };
        if cima.saindo {
            self.cima = None;
        } else {
            cima.saindo = true;
            cima.fim = agora + SAIDA_MS;
        }
        true
    }

    /// Tira o alerta que terminou e mostra o próximo. `true` se algo mudou.
    pub fn avancar(&mut self, agora: u64) -> bool {
        let mut mudou = self.avancar_cima(agora);
        if let Some(atual) = &mut self.atual {
            let mut fim = atual.fim;
            if apressar(atual, &self.espera, self.pausada) {
                let inicio = atual.fim - atual.duracao;
                fim = fim.min(inicio + APRESSADO_MS).max(atual.protegido);
            }
            if agora < fim {
                return mudou;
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
        if !self.pausada && !self.meta_passando() && agora >= self.livre && !self.espera.is_empty()
        {
            let vez = match self.ordem {
                Ordem::Chegada => 0,
                // Entre iguais, quem chegou antes.
                Ordem::Maior => {
                    let todos = (0..self.espera.len()).rev();
                    todos
                        .max_by_key(|&i| peso(&self.espera[i]))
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
        let cima = self.cima.as_ref().map(|a| a.fim);
        self.proximo_da_fila().into_iter().chain(cima).min()
    }

    fn proximo_da_fila(&self) -> Option<u64> {
        let Some(atual) = &self.atual else {
            let vai = !self.pausada && !self.meta_passando() && !self.espera.is_empty();
            return vai.then_some(self.livre);
        };
        if apressar(atual, &self.espera, self.pausada) {
            let apressado = atual.fim.min(atual.fim - atual.duracao + APRESSADO_MS);
            return Some(apressado.max(atual.protegido));
        }
        Some(atual.fim)
    }
}

/// Marca até quando o alerta que acabou de entrar fica.
fn iniciar(atual: &mut Alerta, agora: u64) {
    let cena = if atual.escopo.is_empty() || atual.escopo == META {
        cena_do_combo(1, atual.quantidade, &atual.opcoes)
    } else {
        // O número pode ser outro: quem diz a animação é o degrau.
        let degrau = atual.opcoes["degrau"].as_u64().map(|m| m as u32);
        cena_do_marco(degrau.unwrap_or(atual.quantidade), atual.tipo)
    };
    // A cena de um marco já é o alerta inteiro.
    let base = if atual.escopo.is_empty() {
        atual.duracao
    } else {
        0
    };
    atual.entrou = agora;
    atual.fim = agora + base + cena;
    atual.protegido = if cena > 0 { atual.fim } else { 0 };
}

fn marco_de_curtidas(a: &Alerta) -> bool {
    a.tipo == Tipo::Curtidas && !a.escopo.is_empty()
}

/// O "Aviso de curtidas" da página Alertas, não o alerta de uma ação da pessoa.
fn aviso_de_curtidas(a: &Alerta) -> bool {
    a.tipo == Tipo::Curtidas && a.escopo.is_empty() && a.regra.starts_with("tela-")
}

/// Presente e Pix ficam até o fim: outro alerta espera a vez.
fn nao_corta(a: &Alerta) -> bool {
    matches!(a.tipo, Tipo::Presente | Tipo::Pix)
}

/// A Meta da live só acontece uma vez, então ninguém passa na frente dela.
fn peso(a: &Alerta) -> u64 {
    match a.tipo {
        _ if a.escopo == META => u64::MAX,
        // Quem mandou dinheiro não some porque a fila encheu.
        Tipo::Pix => u64::MAX - 1,
        _ => a.moedas,
    }
}

fn apressar(atual: &Alerta, espera: &VecDeque<Alerta>, pausada: bool) -> bool {
    // Presente não é encurtado depois que entrou.
    let sobra_tempo = atual.duracao > APRESSADO_MS
        && atual.nivel < NIVEL_SEM_PRESSA
        && !nao_corta(atual);
    !atual.saindo && !pausada && sobra_tempo && espera.len() >= APRESSAR_COM
}

#[cfg(test)]
mod testes {
    use super::*;

    fn alerta(id: &str, moedas: u64) -> Alerta {
        Alerta {
            tipo: Tipo::Seguir,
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

    fn de_presente(id: &str, moedas: u64) -> Alerta {
        Alerta {
            tipo: Tipo::Presente,
            nivel: nivel(moedas),
            ..alerta(id, moedas)
        }
    }

    #[test]
    fn nada_tira_o_presente_da_tela() {
        let mut f = Fila {
            fura: 1_000,
            ..Default::default()
        };
        f.por(de_presente("rosa", 1), 0);
        // Seguidores, curtidas e um presente grande esperam a vez.
        for i in 0..8 {
            f.por(alerta(&format!("s{i}"), 0), 100);
        }
        f.por(de_presente("leao", 29_999), 2_000);
        // Tecla e Meta da live entram por cima; o presente continua até o fim dele.
        let por_cima = |id: &str, escopo: &str| Alerta {
            na_hora: true,
            escopo: escopo.into(),
            ..alerta(id, 0)
        };
        f.por(por_cima("tecla", ""), 2_100);
        assert_eq!(f.cima.as_ref().unwrap().id, "tecla");
        f.por(por_cima("meta", META), 2_200);
        assert_eq!(f.cima.as_ref().unwrap().id, "meta");
        assert_eq!((ids(&f)[0], ids(&f)[1]), ("rosa", "leao"));
        assert_eq!(f.atual.as_ref().unwrap().fim, 4_000);
        f.cima.as_mut().unwrap().fim = 9_000;
        assert_eq!(f.proximo(), Some(4_000));
        f.avancar(4_000);
        f.avancar(4_600);
        // O próximo espera a Meta da live acabar, sem ficar acordando à toa.
        assert!(f.atual.is_none());
        assert_eq!(f.proximo(), Some(9_000));
        f.avancar(9_000);
        f.avancar(9_600);
        assert!(f.cima.is_none());
        assert_eq!(f.atual.as_ref().unwrap().id, "leao");
        assert!(!f.atual.as_ref().unwrap().pulado);
        f.pular(9_700);
        assert!(f.atual.as_ref().unwrap().pulado);
    }

    #[test]
    fn muitos_presentes_entram_mais_curtos_e_nao_sao_cortados_depois() {
        let mut f = Fila::default();
        f.por(de_presente("a", 1), 0);
        for i in 0..6 {
            f.por(de_presente(&format!("p{i}"), 1), 100);
        }
        assert_eq!(f.proximo(), Some(4_000), "quem já entrou fica inteiro");
        f.avancar(4_000);
        f.avancar(4_600);
        assert_eq!(f.proximo(), Some(4_600 + PRESENTE_RAPIDO_MS));
    }

    #[test]
    fn o_que_a_pessoa_aperta_entra_na_hora() {
        let apertado = |id: &str| Alerta {
            na_hora: true,
            ..alerta(id, 0)
        };
        let mut f = Fila::default();
        f.por(alerta("leao", 29_999), 0);
        f.por(alerta("b", 1), 100);
        f.por(apertado("tecla"), 3_000);
        assert_eq!(ids(&f), ["tecla", "b"]);
        // Quem tinha acabado de entrar não se perde: volta em seguida.
        let mut f = Fila::default();
        f.por(alerta("leao", 29_999), 0);
        f.por(apertado("tecla"), 300);
        assert_eq!(ids(&f), ["tecla", "leao"]);
        // Com a fila pausada, espera como os outros.
        let mut f = Fila {
            pausada: true,
            ..Default::default()
        };
        f.por(apertado("tecla"), 0);
        assert!(f.atual.is_none());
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
        assert_eq!(f.atual.as_ref().unwrap().fim, 7_000);
        f.por(alerta("b", 1), 3_050);
        f.por(alerta("leao", 29_999), 3_100);
        assert_eq!(ids(&f), ["a", "leao", "b"]);
        // Com a fila cheia também não é apressado.
        for i in 0..5 {
            f.por(alerta(&format!("g{i}"), 1), 3_200);
        }
        assert_eq!(f.proximo(), Some(7_000));
        // A animação maior não repete o 100, mas chega ao 1.000.
        let maior = |quantidade| Alerta {
            id: "a-x".into(),
            quantidade,
            opcoes: opcoes.clone(),
            ..alerta("a", 500)
        };
        f.por(maior(200), 7_000);
        assert!(!f.protegido(7_000));
        f.por(maior(1_000), 7_100);
        assert_eq!(f.atual.as_ref().unwrap().fim, 7_100 + 4_000 + 7_000);
    }

    #[test]
    fn marco_de_dez_mil_tem_a_sua_cena_e_nao_repete_os_menores() {
        let opcoes = serde_json::json!({"marcos": [100.0, 1000.0, 10000.0]});
        let de = |quantidade| Alerta {
            quantidade,
            opcoes: opcoes.clone(),
            ..alerta("a", 1)
        };
        let mut f = Fila::default();
        f.por(de(1_000), 1_000);
        f.por(de(10_000), 2_000);
        let atual = f.atual.as_ref().unwrap();
        assert_eq!(atual.fim, 2_000 + 4_000 + 11_000);
        assert_eq!(atual.opcoes["marcos"], serde_json::json!([10000.0]));
        assert!(f.protegido(12_000));
    }

    #[test]
    fn marco_de_cem_mil_segura_a_fila_pela_cena_inteira() {
        let opcoes = serde_json::json!({"marcos": [10000.0, 100000.0]});
        let de = |quantidade| Alerta {
            quantidade,
            opcoes: opcoes.clone(),
            ..alerta("a", 1)
        };
        let mut f = Fila::default();
        f.por(de(10_000), 1_000);
        f.por(de(100_000), 2_000);
        let atual = f.atual.as_ref().unwrap();
        assert_eq!(atual.fim, 2_000 + 4_000 + 21_500);
        assert_eq!(atual.opcoes["marcos"], serde_json::json!([100000.0]));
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
