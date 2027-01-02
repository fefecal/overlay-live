//! O que as regras e o painel mandam ao Voicemod.

use serde_json::{Value, json};

use super::acoes::Era;
use super::{Motor, Parte, Saida};
use crate::config::{Acao, NoVoicemod};
use crate::voicemod::{Estado, Item, Pedido, SEM_EFEITO, Situacao};

/// Uma volta marcada por vez para a voz, e outra para os sons.
const VOZ: &str = "voz do voicemod";
const SONS: &str = "sons do voicemod";

/// Como o Voicemod estava antes de uma ação trocar a voz.
pub(super) struct Antes {
    voz: String,
    posta: String,
}

impl Antes {
    /// Outra ação trocou a voz antes da volta: o que havia no começo continua
    /// sendo o destino.
    pub(super) fn agora(self, nova: Self) -> Self {
        Self {
            posta: nova.posta,
            ..self
        }
    }
}

impl Motor {
    pub fn voicemod_mudou(&mut self, situacao: Situacao) {
        self.voicemod = situacao;
        if !self.voicemod_ligado() && self.som_no_ar.is_some() {
            self.dizer_som(None);
        }
        self.sujar(Parte::Voicemod);
    }

    pub fn voicemod_ligado(&self) -> bool {
        self.voicemod.estado == Estado::Ligado
    }

    /// Um botão do painel, que diz na hora se não deu.
    pub(super) fn testar_no_voicemod(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let mut acao = dados.clone();
        acao["tipo"] = json!("voicemod");
        let acao: Acao = serde_json::from_value(acao).map_err(|e| e.to_string())?;
        let Acao::Voicemod { fazer, qual, volta } = acao else {
            return Err("isso não é do Voicemod".into());
        };
        // No painel, clicar de novo na voz em uso tira o efeito. Regra e ação repetidas não tiram.
        let em_uso = qual != SEM_EFEITO && self.voz_em_uso() == qual;
        if self.voicemod_ligado() && matches!(fazer, NoVoicemod::Voz) && em_uso {
            self.usar_voz(SEM_EFEITO);
            return Ok(());
        }
        self.no_voicemod(fazer, &qual, volta, agora)
    }

    pub(super) fn no_voicemod(
        &mut self,
        fazer: NoVoicemod,
        qual: &str,
        volta: f64,
        agora: u64,
    ) -> Result<(), String> {
        if !self.voicemod_ligado() {
            return Err("o Voicemod não está ligado ao app".into());
        }
        match fazer {
            NoVoicemod::Som => {
                conferir(&self.voicemod.sons, qual, "esse som")?;
                self.som_no_voicemod(qual);
                self.acoes
                    .voltar(SONS.into(), volta, Era::SonsDoVoicemod, agora);
            }
            NoVoicemod::Parar => self.parar_o_voicemod(),
            NoVoicemod::Voz => {
                if qual != SEM_EFEITO {
                    conferir(&self.voicemod.vozes, qual, "essa voz")?;
                }
                let antes = Antes {
                    voz: self.voz_em_uso().to_owned(),
                    posta: qual.into(),
                };
                self.acoes
                    .voltar(VOZ.into(), volta, Era::Voicemod(antes), agora);
                self.usar_voz(qual);
            }
            NoVoicemod::Sorteia => {
                self.pedir_ao_voicemod(Pedido::Sortear);
                self.efeito_de_voz(true);
            }
            NoVoicemod::Liga => self.efeito_de_voz(true),
            NoVoicemod::Desliga => self.efeito_de_voz(false),
            NoVoicemod::Fone => self.pedir_ao_voicemod(Pedido::Fone),
        }
        Ok(())
    }

    /// Som de alerta ou regra. Com o Voicemod fechado, ou sem esse som, fica só em silêncio.
    pub(super) fn tocar_no_voicemod(&mut self, id: &str) {
        if self.voicemod_ligado() && conferir(&self.voicemod.sons, id, "esse som").is_ok() {
            self.som_no_voicemod(id);
        }
    }

    fn som_no_voicemod(&mut self, id: &str) {
        let limpo = self.som_no_ar.as_ref().is_none_or(|s| !s.1);
        self.dizer_som(Some((id.to_owned(), true)));
        self.pedir_ao_voicemod(Pedido::Som(id.into(), limpo));
    }

    /// O botão do painel acompanha o som de verdade.
    fn dizer_som(&mut self, som: Option<(String, bool)>) {
        let id = som.as_ref().filter(|s| s.1).map_or("", |s| &s.0);
        let aviso = json!({"t": "vm_som", "v": id}).to_string();
        self.saidas.push(Saida::Painel(aviso));
        self.som_no_ar = som;
    }

    pub fn som_do_voicemod(&mut self, aviso: crate::vmsom::Aviso) {
        if let Some((id, _)) = self.som_no_ar.take() {
            self.dizer_som(Some((id, aviso == crate::vmsom::Aviso::Voltou)));
        }
    }

    pub fn se_ouvindo(&self) -> bool {
        self.voicemod.se_ouvindo
    }

    fn pedir_ao_voicemod(&mut self, pedido: Pedido) {
        self.saidas.push(Saida::Voicemod(pedido));
    }

    /// A voz que sai no microfone: com o efeito desligado, a da pessoa.
    fn voz_em_uso(&self) -> &str {
        if self.voicemod.voz_ligada {
            &self.voicemod.voz
        } else {
            SEM_EFEITO
        }
    }

    /// Sem efeito é o modificador desligado, e não a voz "Clean" com ele ligado.
    fn usar_voz(&mut self, voz: &str) {
        if voz == SEM_EFEITO {
            return self.efeito_de_voz(false);
        }
        voz.clone_into(&mut self.voicemod.voz);
        self.pedir_ao_voicemod(Pedido::Voz(voz.into()));
        self.efeito_de_voz(true);
    }

    fn efeito_de_voz(&mut self, ligado: bool) {
        self.voicemod.voz_ligada = ligado;
        self.sujar(Parte::Voicemod);
        self.pedir_ao_voicemod(Pedido::Efeito(ligado));
    }

    /// Se a pessoa trocou de voz no meio, fica a dela.
    pub(super) fn voltar_a_voz(&mut self, antes: &Antes) {
        if self.voicemod_ligado() && self.voz_em_uso() == antes.posta {
            self.usar_voz(&antes.voz);
        }
    }

    pub(super) fn parar_o_voicemod(&mut self) {
        if self.voicemod_ligado() {
            self.dizer_som(None);
            self.pedir_ao_voicemod(Pedido::PararSons);
        }
    }

    pub(super) fn relatar_voicemod(&self, fazer: NoVoicemod, qual: &str) -> String {
        let nome = |itens: &[Item]| {
            let item = itens.iter().find(|i| i.id == qual);
            item.map_or_else(|| qual.to_owned(), |i| i.nome.clone())
        };
        match fazer {
            NoVoicemod::Som => format!("Voicemod tocou {}", nome(&self.voicemod.sons)),
            NoVoicemod::Parar => "Parou os sons do Voicemod".into(),
            NoVoicemod::Voz if qual == SEM_EFEITO => "Tirou o efeito da sua voz".into(),
            NoVoicemod::Voz => format!("Sua voz virou {}", nome(&self.voicemod.vozes)),
            NoVoicemod::Sorteia => "Sorteou uma voz no Voicemod".into(),
            NoVoicemod::Liga => "Ligou o efeito de voz".into(),
            NoVoicemod::Desliga => "Desligou o efeito de voz".into(),
            NoVoicemod::Fone => "Mudou a sua voz no fone".into(),
        }
    }
}

fn conferir(itens: &[Item], id: &str, oque: &str) -> Result<(), String> {
    match itens.iter().find(|i| i.id == id) {
        None => Err(format!("o Voicemod não tem mais {oque}")),
        Some(i) if !i.pode => Err(format!("\"{}\" só funciona com o Voicemod Pro", i.nome)),
        Some(_) => Ok(()),
    }
}
