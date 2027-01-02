//! O que os programas feitos para o TikFinity perguntam e pedem ao app.

use serde_json::{Value, json};

use super::{Estado, Motor, Parte};
use crate::config::Conhecido;
use crate::conexao::Situacao;

/// O que esses programas mostram ligado ou desligado.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Chaves {
    acoes: bool,
    sons: bool,
    voz: bool,
}

impl Chaves {
    pub fn mensagem(self) -> String {
        let estado = json!({
            "actions_toggle_state": u8::from(self.acoes),
            "sounds_toggle_state": u8::from(self.sons),
            "tts_toggle_state": u8::from(self.voz),
            "chatbot_toggle_state": 0,
        });
        json!({"event": "state_update", "state": estado}).to_string()
    }
}

impl Motor {
    pub fn tikfinity_mudou(&mut self, situacao: Situacao) {
        if self.tikfinity != situacao {
            self.tikfinity = situacao;
            self.sujar(Parte::Tikfinity);
        }
    }

    /// A escolha da pessoa sobre um programa, guardada para as próximas vezes.
    pub fn decidir_programa(&mut self, quem: Conhecido, aprova: Option<bool>, agora: u64) {
        self.config.tikfinity.decidir(quem, aprova);
        self.salvar_config = true;
        self.config_mudou("tikfinity", agora);
    }

    pub fn apelidar_programa(&mut self, chave: &str, apelido: &str, agora: u64) -> Result<(), String> {
        if !self.config.tikfinity.apelidar(chave, apelido) {
            return Err("esse programa ainda não está guardado: aprove ele primeiro".into());
        }
        self.salvar_config = true;
        self.config_mudou("tikfinity", agora);
        Ok(())
    }

    pub fn chaves(&self) -> Chaves {
        Chaves {
            acoes: !self.fila.pausada,
            sons: !self.muda,
            voz: self.config.voz.ligada,
        }
    }

    /// `None` no meio de uma troca: a conexão caiu e o app tenta voltar.
    pub fn ao_vivo(&self) -> Option<bool> {
        match self.estado {
            Estado::AoVivo => Some(true),
            Estado::Conectando | Estado::Reconectando => None,
            Estado::Desligado | Estado::ForaDoAr | Estado::Erro => Some(false),
        }
    }

    /// Atende um pedido, e devolve o que responder a quem pediu.
    pub fn pedido_do_tikfinity(
        &mut self,
        pedido: &Value,
        agora: u64,
    ) -> Result<Option<String>, String> {
        if pedido["event"] == "ping" {
            return Ok(Some(json!({"event": "pong"}).to_string()));
        }
        if pedido["event"] != "cmd" {
            return Ok(None);
        }
        let nada = Value::Null;
        match pedido["command"].as_str().unwrap_or_default() {
            "get_actions" => {
                let regras = self.config.todas_as_regras().filter(|r| r.nova && r.ligada);
                let itens: Vec<Value> = regras
                    .map(|r| json!({"id": r.id, "name": r.nome}))
                    .collect();
                return Ok(Some(lista("action_list", &itens)));
            }
            "get_sounds" => {
                let botoes = self.config.biblioteca.mesa.iter();
                let itens: Vec<Value> = botoes
                    .map(|b| json!({"id": b.id, "name": b.nome}))
                    .collect();
                return Ok(Some(lista("sound_list", &itens)));
            }
            "execute_action" => {
                let id = pedido["actionId"].as_str().unwrap_or_default();
                self.de_outro_programa(id, agora)?;
            }
            "play_sound" => self.acao("mesa", &json!({"id": pedido["soundId"]}), agora)?,
            "songrequests_skip" => self.acao("musica_proxima", &nada, agora)?,
            "timer_start" => self.acao("maratona_iniciar", &nada, agora)?,
            "timer_pause" => self.acao("maratona_pausar", &nada, agora)?,
            "timer_reset" => self.acao("maratona_zerar", &nada, agora)?,
            "coinmatch_start" => self.acao("leilao", &nada, agora)?,
            "coinmatch_end" => self.acao("leilao_fim", &nada, agora)?,
            "actions_toggle" => self.acao("pausar", &nada, agora)?,
            "sounds_toggle" => self.acao("calar", &nada, agora)?,
            "tts_toggle" => {
                let mut voz = json!(self.config.voz);
                voz["ligada"] = json!(!self.config.voz.ligada);
                self.trocar_config("voz", voz, agora)?;
                self.salvar_config = true;
            }
            _ => return Err("o Overlay Live não tem o que esse botão do Stream Deck pede".into()),
        }
        Ok(None)
    }
}

fn lista(nome: &str, itens: &[Value]) -> String {
    json!({"event": nome, "data": itens}).to_string()
}
