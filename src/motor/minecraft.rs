//! O que as regras mandam para o servidor de Minecraft da pessoa.

use serde::Serialize;
use serde_json::json;

use super::{CONFIG, Motor, Parte, Saida};
use crate::correio::De;
use crate::evento::Evento;
use crate::minecraft::limpar;

const MAX_LINHAS: usize = 10;
/// O RCON não aceita comandos muito compridos.
const MAX_LETRAS: usize = 1_000;
/// Um combo grande não pode encher o mundo de bichos.
const MAX_QUANTIDADE: u32 = 50;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
enum Estado {
    #[default]
    Desligado,
    Conectando,
    Ligado,
    Erro,
}

#[derive(Default, Serialize)]
pub(super) struct Situacao {
    estado: Estado,
    mensagem: String,
}

impl Motor {
    pub(super) fn ligar_minecraft(&mut self, ligado: bool) {
        self.config.minecraft.ligado = ligado;
        self.salvar_config = true;
        let config = self.mensagem_config();
        self.saidas.push(Saida::Todos(CONFIG, config));
        self.conferir_minecraft();
    }

    pub fn conferir_minecraft(&mut self) {
        let ligado = self.config.minecraft.ligado;
        self.minecraft = Situacao::default();
        if ligado {
            self.minecraft.estado = Estado::Conectando;
            self.saidas.push(Saida::Minecraft(Vec::new(), None));
        }
        self.sujar(Parte::Minecraft);
    }

    pub(super) fn testar_minecraft(&mut self) -> Result<(), String> {
        if !self.config.minecraft.ligado {
            return Err("conecte primeiro o servidor do Minecraft".into());
        }
        let oi = vec!["say O Overlay Live está conectado".to_owned()];
        self.saidas.push(Saida::Minecraft(oi, None));
        Ok(())
    }

    pub(super) fn mandar_no_minecraft(&mut self, comando: &str, e: &Evento) {
        if !self.config.minecraft.ligado {
            return self.nao_deu("O Minecraft não está conectado ao app.");
        }
        let linhas = self.linhas_do_minecraft(comando, e);
        if linhas.is_empty() {
            return self.nao_deu("Escreva um comando do Minecraft.");
        }
        let de = self.acoes.fazendo.clone();
        self.saidas.push(Saida::Minecraft(linhas, de));
    }

    fn linhas_do_minecraft(&self, comando: &str, e: &Evento) -> Vec<String> {
        let e = Evento {
            quantidade: e.quantidade.min(MAX_QUANTIDADE),
            ..e.clone()
        };
        let jogador = match self.config.minecraft.jogador.trim() {
            "" => "@p",
            nome => nome,
        };
        // As linhas são as que a pessoa escreveu: o que vem do chat não abre outra.
        let linhas = comando.lines().map(|l| l.trim().trim_start_matches('/'));
        linhas
            .filter(|l| !l.is_empty())
            .take(MAX_LINHAS)
            .map(|l| self.preencher_com(&l.replace("{jogador}", jogador), &e, limpar))
            .map(|l| l.chars().take(MAX_LETRAS).collect())
            .collect()
    }

    /// O servidor atendeu ou não, um pouco depois do comando.
    pub fn minecraft_voltou(&mut self, de: De, feito: Result<(), String>) {
        if !self.config.minecraft.ligado {
            return;
        }
        let (estado, mensagem) = match &feito {
            Ok(()) => (Estado::Ligado, String::new()),
            Err(erro) => (Estado::Erro, erro.clone()),
        };
        self.minecraft = Situacao { estado, mensagem };
        self.sujar(Parte::Minecraft);
        if let (Some((regra, passo)), Err(erro)) = (de, feito) {
            let fez = format!("Não foi ao Minecraft: {erro}");
            let v = json!({"id": regra, "passo": passo, "fez": fez});
            self.saidas
                .push(Saida::Painel(json!({"t": "fez", "v": v}).to_string()));
        }
    }
}
