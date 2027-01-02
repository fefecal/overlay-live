//! Coração do app: recebe o que aconteceu e decide o que mostrar, tocar e
//! falar. Não faz rede nem disco, e a hora sempre vem de fora.

use std::collections::{BTreeMap, HashMap, HashSet, VecDeque};

use serde::Serialize;
use serde_json::{Value, json};

use self::acoes::{Acoes, intervalo, sorte};
use self::contas::{Clube, Membro, publico};
use crate::acervo::{CLIENTE_DO_APP, Encomenda, Servico};
use crate::alertas::{Alerta, Fila, META, alvo, nivel};
use crate::config::{
    Acao, AoBater, Assunto, BotaoDeSom, Config, Conta, FimDeJogo, Gatilho, Grupos, MetaDaTela,
    NoVoicemod, Quem,
    Regra, Tela, TipoDeBotao, TipoMeta, VozDePessoa,
};
use crate::correio::{Carta, De};
use crate::eleven;
use crate::evento::{Evento, Tipo, nome_do_presente};
use crate::falas::{DoBotao, Fala, Falas, Jeito, improprio, limpar_nome, limpar_texto};
use crate::musica;
use crate::obs;
use crate::periodos::{Periodos, por_extenso};
use crate::sessao::{Contado, Live, Sessao};
use crate::conexao;
use crate::voicemod;
use crate::vozia;

/// Começo de `Alerta::regra` quando quem escolheu foi a página Alertas.
const TELA: &str = "tela-";
/// Quem segue e deixa de seguir não enche a tela.
const REPETIR_EVENTO_MS: u64 = 300_000;
/// Combo sem notícia por este tempo é dado como terminado.
const COMBO_MS: u64 = 8_000;
/// Por quanto tempo e quantos combos terminados ficam na memória, para o aviso atrasado.
const LEMBRAR_COMBO_MS: u64 = 120_000;
const COMBOS_LEMBRADOS: usize = 400;
/// Curtidas da mesma pessoa neste intervalo ficam numa linha só.
const CURTIDAS_MS: u64 = 5_000;
/// Quantos alertas à espera vão nos dados do painel, que mostra só o começo.
const FILA_A_MOSTRA: usize = 20;
const HISTORICO: usize = 60;
const MAX_VISTOS: usize = 4_000;
/// Letras da frase de um botão da mesa de sons.
const MAX_FRASE: usize = 300;

/// Pedidos do motor para quem fala com o mundo.
#[derive(Debug, PartialEq)]
pub enum Saida {
    /// Um pedido aos alertas do LivePix.
    Livepix(crate::livepix::Pedido),
    /// Vai só para as páginas que pediram este assunto.
    Todos(u64, String),
    /// Som e voz: só uma página do OBS recebe, para não tocar em dobro.
    Audio(String),
    /// Som de um alerta: se um overlay de alerta está aberto, é ele que toca.
    SomDoAlerta(String),
    Falar(Fala),
    /// Só para as janelas do painel.
    Painel(String),
    /// Só para as páginas do OBS: um botão de teste do painel.
    Prova(String),
    /// Corta só a fala; os sons continuam.
    CalarFala,
    Tecla {
        tecla: String,
        ms: u32,
        vezes: u32,
    },
    Obs(obs::Pedido),
    Musica(musica::Pedido),
    Carta(Carta),
    /// Procurar ou pôr na fila uma música, com a conta da pessoa.
    Encomenda(Encomenda, Servico),
    /// A conta saiu: a chave que está na memória não vale mais.
    EsquecerSpotify,
    /// Comandos para o servidor de Minecraft; sem nenhum, só confere a conexão.
    Minecraft(Vec<String>, De),
    VozIa(vozia::Parte, vozia::Pedido),
    Voicemod(voicemod::Pedido),
    /// Um endereço, no programa padrão do computador.
    Abrir(String),
    /// Os overlays de cada link podem ter mudado.
    Listar,
    Calar,
}

/// Partes do estado enviadas às páginas só quando mudam.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum Parte {
    Conexao,
    Numeros,
    Meta,
    Top,
    Ultimo,
    Fila,
    Roleta,
    Batalha,
    Maratona,
    Enquete,
    Agradecer,
    PorPresente,
    Sequencia,
    Falas,
    /// O que a voz está dizendo agora, para os overlays.
    Fala,
    Atalhos,
    Obs,
    /// Overlays que uma ação escondeu ou mostrou.
    Ocultos,
    Metas,
    Contadores,
    /// Rankings do dia, da semana e do mês.
    Tops,
    Clube,
    Roletas,
    Leilao,
    Pontos,
    Comandos,
    Chuva,
    Musica,
    Cena,
    Jogo,
    Minecraft,
    VozIa,
    Voicemod,
    Mimos,
    Tikfinity,
    Eleven,
    Amazon,
    Conta,
    Livepix,
    /// Todos da rodada e a tabela de vitórias: só o painel usa.
    BatalhaGente,
    Salvar,
    /// Overlays zerados no meio da live, com o que já tinham contado.
    Zerados,
    /// Quem subiu no clube e como doador, e os presentes grandes, para os murais.
    Mural,
    /// O que a voz já leu.
    FalasLidas,
}

pub const PARTES: [(Parte, &str); 44] = [
    (Parte::Conexao, "conexao"),
    (Parte::Numeros, "numeros"),
    (Parte::Meta, "meta"),
    (Parte::Top, "top"),
    (Parte::Ultimo, "ultimo"),
    (Parte::Fila, "fila"),
    (Parte::Roleta, "roleta"),
    (Parte::Batalha, "batalha"),
    (Parte::Maratona, "maratona"),
    (Parte::Enquete, "enquete"),
    (Parte::Agradecer, "agradecer"),
    (Parte::PorPresente, "por_presente"),
    (Parte::Sequencia, "sequencia"),
    (Parte::Falas, "falas"),
    (Parte::Fala, "fala"),
    (Parte::Atalhos, "atalhos"),
    (Parte::Obs, "obs"),
    (Parte::Ocultos, "ocultos"),
    (Parte::Metas, "metas"),
    (Parte::Contadores, "contadores"),
    (Parte::Tops, "tops"),
    (Parte::Clube, "clube"),
    (Parte::Roletas, "roletas"),
    (Parte::Leilao, "leilao"),
    (Parte::Pontos, "pontos"),
    (Parte::Comandos, "comandos"),
    (Parte::Chuva, "chuva"),
    (Parte::Musica, "musica"),
    (Parte::Cena, "cena"),
    (Parte::Jogo, "jogo"),
    (Parte::Minecraft, "minecraft"),
    (Parte::VozIa, "voz_ia"),
    (Parte::Voicemod, "voicemod"),
    (Parte::Mimos, "mimos"),
    (Parte::Tikfinity, "tikfinity"),
    (Parte::Eleven, "elevenlabs"),
    (Parte::Amazon, "amazon"),
    (Parte::Conta, "conta"),
    (Parte::Livepix, "livepix"),
    (Parte::BatalhaGente, "batalha_gente"),
    (Parte::Salvar, "salvar"),
    (Parte::Zerados, "zerados"),
    (Parte::Mural, "mural"),
    (Parte::FalasLidas, "falas_lidas"),
];

/// Assuntos que não são partes do estado. Os bits de baixo são das partes.
pub const CONFIG: u64 = 1 << 56;
pub const ALERTA: u64 = 1 << 57;
pub const CHAT: u64 = 1 << 58;
pub const CURTIDAS: u64 = 1 << 59;
pub const EVENTO: u64 = 1 << 60;
pub const AUDIO: u64 = 1 << 61;

/// Assuntos de uma lista como `meta,chat`, do jeito que a página pede.
pub fn assuntos(lista: &str) -> u64 {
    let um = |nome: &str| match nome {
        "alerta" => ALERTA,
        "chat" => CHAT,
        "coracoes" => CURTIDAS,
        "evento" => EVENTO,
        "audio" | "toca" => AUDIO,
        _ => PARTES
            .iter()
            .find(|(_, n)| *n == nome)
            .map_or(0, |(parte, _)| 1 << *parte as u8),
    };
    lista.split(',').map(um).fold(0, |a, b| a | b)
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Estado {
    #[default]
    Desligado,
    Conectando,
    AoVivo,
    ForaDoAr,
    Reconectando,
    Erro,
}

/// Quem fez algo por último, com o que um overlay mostra.
#[derive(Clone, Serialize)]
struct Pessoa {
    nome: String,
    foto: Option<String>,
    presente: String,
    imagem: Option<String>,
    quantidade: u32,
    moedas: u64,
}

impl From<&Evento> for Pessoa {
    fn from(e: &Evento) -> Self {
        Self {
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            presente: e.presente.clone(),
            imagem: e.imagem.clone(),
            quantidade: e.quantidade,
            moedas: e.moedas,
        }
    }
}

struct Combo {
    evento: Evento,
    visto: u64,
    /// Regras que já mostraram o alerta deste presente.
    disparadas: Vec<String>,
}

/// Os mesmos nomes de `paginas/marcos.js`.
const CENAS_QUE_VARIAM: [(u32, [&str; 3]); 4] = [
    (100, ["orbita", "velocimetro", "chamas"]),
    (1_000, ["coracao", "enxame", "cofre"]),
    (10_000, ["eclipse", "subida", "guardiao"]),
    (100_000, ["galaxia", "drones", "vulcao"]),
];

#[derive(Default)]
pub struct Motor {
    /// (combo, marco, cena) dos últimos "variar", e a vez de cada marco.
    sorteadas: VecDeque<(String, u32, &'static str)>,
    vez_da_cena: HashMap<u32, usize>,
    /// O último contador apagado e onde ele estava, para desfazer.
    contador_apagado: Option<(usize, crate::config::Contador)>,
    pub config: Config,
    pub sessao: Sessao,
    pub lives: Vec<Live>,
    pub espectadores: HashMap<String, comunidade::Espectador>,
    pub historico: VecDeque<Evento>,
    pub fila: Fila,
    /// Fim do alerta por cima que as páginas já conhecem.
    cima_mostrado: u64,
    pub falas: Falas,
    acoes: Acoes,
    /// Diferença do relógio da pessoa para o UTC, em milissegundos.
    pub fuso: i64,
    pub periodos: Periodos,
    pub clube: HashMap<String, Membro>,
    do_clube: Clube,
    /// Hora do último acontecimento ou tique, para saber quando o dia vira.
    ultima_hora: u64,
    /// O que o OBS está mostrando, como ele contou.
    obs: obs::Situacao,
    /// Teclas de atalho que o Windows não deixou usar.
    atalhos_falharam: Vec<String>,
    pub muda: bool,
    pub limpa: bool,
    estado: Estado,
    mensagem: String,
    combos: HashMap<String, Combo>,
    /// Combos que já acabaram: a mesma mensagem atrasada ou repetida não conta de novo.
    encerrados: HashMap<String, Combo>,
    /// Mensagens já tratadas; ao reconectar, o TikTok repete as últimas.
    vistos: HashSet<String>,
    vistos_ordem: VecDeque<String>,
    esperas: HashMap<String, u64>,
    relogios: HashMap<String, u64>,
    ultimo_seguidor: Option<Pessoa>,
    ultimo_presente: Option<Pessoa>,
    ultimo_compartilhou: Option<Pessoa>,
    /// Último comentário lido de cada pessoa e quando.
    ultima_fala: HashMap<String, (String, u64)>,
    /// Quem seguiu com o app aberto: o comentário seguinte pode chegar sem isso.
    seguiram: HashSet<String>,
    dinamicas: dinamicas::Dinamicas,
    comunidade: comunidade::Comunidade,
    jogos: jogos::Jogos,
    minecraft: minecraft::Situacao,
    voz_ia: vozia::Situacoes,
    voicemod: voicemod::Situacao,
    /// O último som pedido ao Voicemod, e se ainda toca.
    som_no_ar: Option<(String, bool)>,
    tikfinity: conexao::Situacao,
    eleven: eleven::Situacao,
    amazon: crate::amazon::Situacao,
    livepix: crate::livepix::Situacao,
    sujas: u64,
    saidas: Vec<Saida>,
    /// O que precisa ir para o disco.
    pub salvar_sessao: bool,
    pub salvar_espectadores: bool,
    pub salvar_lives: bool,
    pub salvar_config: bool,
    pub salvar_periodos: bool,
    pub salvar_clube: bool,
    /// Totais da conta e os marcos que já tocaram.
    pub conta: marcos::Conta,
    pub salvar_conta: bool,
}

fn vestir(a: &mut Alerta, local: &crate::config::Local) {
    if a.tipo == Tipo::Presente {
        a.so_som = local.sem_presentes;
        if local.sem_som_presentes {
            a.som = "nenhum".into();
        }
    }
}

impl Motor {
    pub fn novo(config: Config) -> Self {
        let mut motor = Self {
            config,
            ..Default::default()
        };
        motor.ajustar_fila();
        motor
    }

    pub fn saidas(&mut self) -> Vec<Saida> {
        std::mem::take(&mut self.saidas)
    }

    fn sujar(&mut self, parte: Parte) {
        self.sujas |= 1 << parte as u8;
        // A lista da rodada muda junto com o placar.
        if matches!(parte, Parte::Batalha) {
            self.sujas |= 1 << Parte::BatalhaGente as u8;
        }
    }

    pub fn tem_mudanca(&self) -> bool {
        self.sujas != 0
    }

    /// Mensagens das partes que mudaram desde a última chamada.
    pub fn mudancas(&mut self, agora: u64) -> Vec<(u64, String)> {
        let sujas = std::mem::take(&mut self.sujas);
        PARTES
            .iter()
            .map(|(parte, nome)| (1 << *parte as u8, parte, nome))
            .filter(|(bit, ..)| sujas & bit != 0)
            .map(|(bit, parte, nome)| (bit, self.mensagem_da_parte(*parte, nome, agora)))
            .collect()
    }

    /// Tudo o que uma página precisa ao abrir, só dos assuntos que ela pediu.
    pub fn retrato(&self, quer: u64, agora: u64) -> Vec<String> {
        let mut tudo = Vec::new();
        if quer & CONFIG != 0 {
            tudo.push(self.mensagem_config());
        }
        tudo.extend(
            PARTES
                .iter()
                .filter(|(parte, _)| quer & (1 << *parte as u8) != 0)
                .map(|(parte, nome)| self.mensagem_da_parte(*parte, nome, agora)),
        );
        if quer & ALERTA != 0 {
            tudo.push(self.mensagem_alerta());
        }
        // Sempre por último: é o sinal de que a página já tem tudo.
        let serve = |e: &&Evento| quer & assunto_do_evento(e.tipo) != 0;
        let historico = self.historico.iter().filter(serve);
        let historico: Vec<_> = historico.map(|e| self.para_pagina(e)).collect();
        tudo.push(json!({"t": "historico", "v": historico}).to_string());
        tudo
    }

    pub fn mensagem_config(&self) -> String {
        let mut config = json!(self.config);
        // Os outros perfis são grandes e a página só precisa dos nomes.
        config["perfis"] = self.config.perfis.iter().map(|p| json!(p.nome)).collect();
        let obs = &self.config.obs;
        config["obs"] = json!({
            "ligado": obs.ligado, "endereco": obs.endereco, "tem_senha": !obs.senha.is_empty(),
        });
        let minecraft = &self.config.minecraft;
        config["minecraft"] = json!({
            "ligado": minecraft.ligado, "endereco": minecraft.endereco, "porta": minecraft.porta,
            "jogador": minecraft.jogador, "tem_senha": !minecraft.senha.is_empty(),
        });
        let voicemod = &self.config.voicemod;
        config["voicemod"] = json!({
            "ligado": voicemod.ligado, "tem_chave": !voicemod.chave.is_empty(),
        });
        let eleven = &self.config.elevenlabs;
        config["elevenlabs"] = json!({
            "ligado": eleven.ligado, "tem_chave": !eleven.chave.is_empty(),
            "economico": eleven.economico, "modelo": eleven.modelo,
            "estabilidade": eleven.estabilidade, "semelhanca": eleven.semelhanca,
            "favoritas": eleven.favoritas, "recentes": eleven.recentes,
        });
        let contas = &self.config.contas;
        config["contas"] = json!({
            "spotify": {
                "cliente": contas.spotify.cliente,
                "conectado": !contas.spotify.renova.is_empty(),
                "pronto": !(contas.spotify.cliente.is_empty() && CLIENTE_DO_APP.is_empty()),
            },
            "youtube": {"tem_chave": !contas.youtube.chave.is_empty()},
        });
        let discord = &self.config.discord;
        config["discord"] = json!({
            "ligado": discord.ligado, "texto": discord.texto,
            "tem_endereco": !discord.endereco.is_empty(),
        });
        json!({"t": "config", "v": config}).to_string()
    }

    fn mensagem_alerta(&self) -> String {
        json!({"t": "alerta", "v": self.fila.atual}).to_string()
    }

    fn mensagem_da_parte(&self, parte: Parte, nome: &str, agora: u64) -> String {
        json!({"t": "parte", "n": nome, "v": self.parte(parte, agora)}).to_string()
    }

    fn parte(&self, parte: Parte, agora: u64) -> Value {
        match parte {
            Parte::Conexao => json!({
                "estado": self.estado, "usuario": self.config.usuario,
                "mensagem": self.mensagem, "inicio": self.sessao.inicio,
            }),
            Parte::Numeros => {
                let mut v = json!(self.sessao.numeros_vistos());
                v["seguidores_total"] = json!(self.conta.seguidores);
                v
            }
            Parte::Meta => json!({
                "titulo": self.config.meta.titulo, "tipo": self.config.meta.tipo,
                "valor": self.valor_da_meta(), "alvo": self.alvo_da_meta(),
                "batida": self.sessao.batida,
            }),
            Parte::Top => json!({
                "moedas": publico(&self.sessao.moedas_vistas()),
                "curtidas": publico(&self.sessao.curtidas_vistas()),
                "comentarios": publico(&self.sessao.comentarios_vistos()),
            }),
            Parte::Ultimo => json!({
                "seguidor": self.ultimo_seguidor,
                "compartilhou": self.ultimo_compartilhou,
                "presente": self.ultimo_presente,
                "maior": self.sessao.maior_visto(),
            }),
            Parte::Fila => {
                let resumo = |a: &Alerta| {
                    json!({
                        "id": a.id, "nome": a.nome, "foto": a.foto, "presente": a.presente,
                        "imagem": a.imagem, "quantidade": a.quantidade, "tipo": a.tipo,
                    })
                };
                let atual = self.fila.atual.as_ref().filter(|a| !a.saindo);
                // A fila pode ter milhares: vai o começo dela e o total.
                let espera: Vec<Value> =
                    self.fila.espera.iter().take(FILA_A_MOSTRA).map(resumo).collect();
                json!({
                    "pausada": self.fila.pausada, "muda": self.muda,
                    "limpa": self.limpa, "sem_presentes": self.config.local.sem_presentes,
                    "sem_som_presentes": self.config.local.sem_som_presentes,
                    "atual": atual.map(resumo), "espera": espera,
                    "total": self.fila.espera.len(),
                })
            }
            Parte::Roleta => self.parte_roleta_antiga(),
            Parte::Roletas => self.parte_roletas(),
            Parte::Batalha => self.parte_batalha(agora),
            Parte::BatalhaGente => self.parte_batalha_gente(),
            Parte::Salvar => self.parte_salvar(),
            Parte::Zerados => json!(self.sessao.zerados),
            Parte::Mural => self.sessao.mural(),
            Parte::FalasLidas => self.falas.lidas(),
            Parte::Maratona => self.parte_maratona(agora),
            Parte::Enquete => self.parte_enquete(),
            Parte::Leilao => self.parte_leilao(),
            Parte::Pontos => self.parte_pontos(),
            Parte::Comandos => self.parte_comandos(),
            Parte::Chuva => self.parte_chuva(),
            Parte::Musica => self.parte_musica(),
            Parte::Cena => json!({"ativa": self.cena_agora().map(|c| &c.id)}),
            Parte::Jogo => self.parte_jogo(),
            Parte::Minecraft => json!(self.minecraft),
            Parte::VozIa => json!(self.voz_ia),
            Parte::Voicemod => json!(self.voicemod),
            Parte::Mimos => json!(self.config.mimos),
            Parte::Tikfinity => json!(self.tikfinity),
            Parte::Eleven => json!(self.eleven),
            Parte::Amazon => json!(self.amazon),
            Parte::Livepix => json!(self.livepix),
            Parte::Agradecer => json!(self.sessao.agradecer),
            Parte::PorPresente => json!(self.sessao.presentes_vistos()),
            Parte::Sequencia => json!(self.sessao.sequencia_vista()),
            Parte::Falas => {
                let mut falas = json!(self.falas);
                falas["muda"] = json!(self.muda);
                falas
            }
            Parte::Fala => self.falas.no_ar(),
            Parte::Atalhos => json!({"falharam": self.atalhos_falharam}),
            Parte::Obs => json!(self.obs),
            Parte::Ocultos => json!(self.acoes.ocultos),
            Parte::Metas => json!(self.metas()),
            Parte::Contadores => json!(self.config.contadores),
            Parte::Conta => json!(self.conta),
            Parte::Tops => self.tops(),
            Parte::Clube => self.parte_clube(),
        }
    }

    /// A peça está ligada no overlay? Sem a informação, vale que sim.
    fn peca(&self, nome: &str) -> bool {
        self.config.cena["pecas"][nome]["ligada"]
            .as_bool()
            .unwrap_or(true)
            || self.config.overlays.iter().any(|o| o.tipo == nome)
    }

    /// Quem joga algo que já mostra os presentes desliga os daqui, com o som.
    /// Metas, rankings e maratona continuam contando.
    pub(super) fn sem_alerta(&self, tipo: Tipo) -> bool {
        let local = &self.config.local;
        tipo == Tipo::Presente && local.sem_presentes && local.sem_som_presentes
    }

    pub(super) fn sem_som(&self, tipo: Tipo) -> bool {
        tipo == Tipo::Presente && self.config.local.sem_som_presentes
    }

    /// A imagem e o som dos presentes saem cada um pelo seu botão.
    pub(super) fn por_na_fila(&mut self, mut alerta: Alerta, agora: u64) {
        vestir(&mut alerta, &self.config.local);
        self.fila.por(alerta, agora);
        self.mostrar_alerta();
    }

    /// Avisos desligados não aparecem, não tocam e não falam.
    fn aviso_ligado(&self, tipo: Tipo) -> bool {
        match tipo {
            _ if self
                .config
                .overlays
                .iter()
                .any(|o| matches!(&*o.tipo, "alerta" | "momento")) =>
            {
                true
            }
            Tipo::Presente => self.peca("presente"),
            Tipo::Seguir => self.peca("seguidor"),
            _ => true,
        }
    }

    // ---- conexão ----

    pub fn conexao(&mut self, estado: Estado, mensagem: &str, agora: u64) {
        if estado == self.estado && mensagem == self.mensagem {
            return;
        }
        if estado == Estado::AoVivo {
            self.armar_relogios(agora);
        }
        self.estado = estado;
        mensagem.clone_into(&mut self.mensagem);
        self.sujar(Parte::Conexao);
        if estado == Estado::AoVivo {
            self.a_live_comecou(agora);
        }
    }

    fn armar_relogios(&mut self, agora: u64) {
        for regra in self.config.todas_as_regras() {
            if let Gatilho::Relogio { minutos, ate } = regra.gatilho {
                let proxima = agora + intervalo(minutos, ate);
                self.relogios.entry(regra.id.clone()).or_insert(proxima);
            }
        }
    }

    /// Entrou numa sala. Outra sala é outra live; a mesma continua de onde parou.
    pub fn sala(&mut self, sala: &str, agora: u64) {
        if self.sessao.sala != sala {
            self.guardar_live();
            let (resta, fora) = (self.sessao.maratona_resta, self.sessao.maratona_fora);
            let cena = std::mem::take(&mut self.sessao.cena);
            let zera = self.config.local.zerar_a_cada_live;
            let seguir = (!zera).then(|| {
                let s = &self.sessao;
                (s.para_a_proxima(), s.alvo, s.batida)
            });
            if zera {
                self.ultimo_seguidor = None;
                self.ultimo_presente = None;
                self.ultimo_compartilhou = None;
            }
            let seguem = &self.config.local.seguem;
            let metas = zera && seguem.contains(&Assunto::Metas);
            let antes_da_meta = metas.then(|| self.sessao.das_metas());
            let (antes, alvo, batida) = seguir.unwrap_or_else(|| {
                let s = &self.sessao;
                let (alvo, batida) = if metas { (s.alvo, s.batida) } else { Default::default() };
                (s.so_o_que_segue(seguem), alvo, batida)
            });
            // As vitórias seguem de uma live para outra, a menos que a pessoa peça.
            let tabela = match self.config.batalha.zera {
                true => Vec::new(),
                false => std::mem::take(&mut self.sessao.tabela),
            };
            // A live que cai e volta é outra sala, e quem subiu hoje continua no mural.
            let (subiram, grandes) = self.sessao.de_hoje(agora);
            self.sessao = Sessao {
                subiram,
                grandes,
                tabela,
                antes,
                antes_da_meta,
                alvo,
                batida,
                sala: sala.to_owned(),
                inicio: agora,
                maratona_resta: resta,
                maratona_fora: fora,
                cena,
                ..Default::default()
            };
            self.relogios.clear();
            self.esperas.clear();
            self.do_clube.sem.clear();
            self.do_clube.doadores.clear();
            self.dinamicas.outra_live();
            self.comunidade_de_outra_live();
        }
        self.sessao.ultima_vez = agora;
        self.salvar_sessao = true;
        self.sujar_tudo();
    }

    pub fn live_acabou(&mut self, agora: u64) {
        self.sessao.ultima_vez = agora;
        self.terminar_combos(u64::MAX, agora);
        self.pausar_maratona(agora);
        self.guardar_live();
        self.relogios.clear();
        self.conexao(Estado::ForaDoAr, "A live terminou", agora);
    }

    /// Guarda ou atualiza o resumo desta sala.
    fn guardar_live(&mut self) {
        if self.sessao.sala.is_empty() {
            return;
        }
        let resumo = self.sessao.resumo();
        self.lives.retain(|l| l.sala != resumo.sala);
        self.lives.push(resumo);
        if self.lives.len() > 50 {
            self.lives.remove(0);
        }
        self.salvar_lives = true;
    }

    /// Resumos guardados, com a live em andamento por último.
    pub fn todas_as_lives(&self) -> Vec<Live> {
        let mut lives = self.lives.clone();
        if !self.sessao.sala.is_empty() {
            lives.retain(|l| l.sala != self.sessao.sala);
            let mut desta = self.sessao.resumo();
            desta.agora = true;
            lives.push(desta);
        }
        lives
    }

    /// Ponto e vírgula e a marca no começo: é como o Excel em português abre.
    /// Um arquivo de dados importado serve para o que ele guarda?
    pub fn le_o_arquivo(nome: &str, dados: &[u8]) -> bool {
        fn le<T: serde::de::DeserializeOwned>(_: fn(Motor) -> T, dados: &[u8]) -> bool {
            serde_json::from_slice::<T>(dados).is_ok()
        }
        match nome {
            "sessao.json" => le(|m| m.sessao, dados),
            "lives.json" => le(|m| m.lives, dados),
            "periodos.json" => le(|m| m.periodos, dados),
            "clube.json" => le(|m| m.clube, dados),
            "conta.json" => le(|m| m.conta, dados),
            "pontos.json" => le(|m| m.espectadores, dados),
            _ => false,
        }
    }

    pub fn planilha(&self) -> String {
        let mut texto = String::from(
            "\u{feff}Começo;Fim;Minutos;Moedas;Presentes;Pico de público;Curtidas;Seguidores;\
             Compartilhamentos;Assinantes;Comentários;Pessoas;Pessoas novas;Quem mais apoiou\r\n",
        );
        for l in self.todas_as_lives() {
            let n = &l.numeros;
            let hora = |t| por_extenso(self.hora_local(t));
            let minutos = l.fim.saturating_sub(l.inicio) / 60_000;
            let numeros = [
                minutos,
                n.moedas,
                n.presentes,
                n.pico,
                n.curtidas,
                n.seguidores,
                n.compartilhamentos,
                n.assinantes,
                n.comentarios,
                n.pessoas,
                l.novos,
            ];
            let numeros: Vec<String> = numeros.iter().map(u64::to_string).collect();
            let apoiou = l.top_moedas.first().map_or("", |c| c.nome.as_str());
            // Aspas em dobro ficam dentro da célula; o apóstrofo impede uma fórmula.
            let perigo = apoiou.starts_with(['=', '+', '-', '@']);
            let apoiou = apoiou.replace('"', "\"\"");
            let apoiou = format!("{}{apoiou}", if perigo { "'" } else { "" });
            texto += &format!(
                "{};{};{};\"{apoiou}\"\r\n",
                hora(l.inicio),
                hora(l.fim),
                numeros.join(";"),
            );
        }
        texto
    }

    fn apagar_live(&mut self, sala: &str) -> Result<(), String> {
        if self.sessao.sala == sala {
            return Err("esta é a live de agora".into());
        }
        self.lives.retain(|l| l.sala != sala);
        self.salvar_lives = true;
        Ok(())
    }

    pub fn voz_ia_estado(&mut self, parte: vozia::Parte) -> vozia::Estado {
        self.voz_ia.de(parte).estado
    }

    pub fn voz_ia_mudou(&mut self, parte: vozia::Parte, situacao: vozia::Situacao) {
        *self.voz_ia.de(parte) = situacao;
        self.sujar(Parte::VozIa);
    }

    pub fn amazon_mudou(&mut self, situacao: crate::amazon::Situacao) {
        self.amazon = situacao;
        self.sujar(Parte::Amazon);
    }

    pub fn eleven_mudou(&mut self, situacao: eleven::Situacao) {
        self.eleven = situacao;
        self.sujar(Parte::Eleven);
    }

    pub fn publico(&mut self, quantos: u64, agora: u64) {
        let numeros = &mut self.sessao.numeros;
        if numeros.assistindo != quantos {
            numeros.assistindo = quantos;
            numeros.pico = numeros.pico.max(quantos);
            self.sujar(Parte::Numeros);
        }
        self.sessao.marcar_publico(agora);
        self.sessao.ultima_vez = agora;
        self.salvar_sessao = true;
    }

    // ---- eventos ----

    /// `true` se a mensagem ainda não tinha chegado.
    pub fn nova(&mut self, mensagem: &str) -> bool {
        if !self.vistos.insert(mensagem.to_owned()) {
            return false;
        }
        self.vistos_ordem.push_back(mensagem.to_owned());
        if self.vistos_ordem.len() > MAX_VISTOS
            && let Some(velha) = self.vistos_ordem.pop_front()
        {
            self.vistos.remove(&velha);
        }
        true
    }

    pub fn evento(&mut self, mut e: Evento, agora: u64) {
        e.hora = agora;
        if e.nome.trim().is_empty() {
            e.nome = "Alguém".into();
        }
        if !e.teste {
            self.sessao.ultima_vez = agora;
            self.salvar_sessao = true;
        }
        if e.tipo == Tipo::Seguir && !e.teste && self.seguiram.len() < 20_000 {
            self.seguiram.insert(e.usuario.clone());
        }
        e.origem.seguidor |= self.seguiram.contains(&e.usuario);
        self.ultima_hora = agora;
        self.virar_periodos(agora);
        if e.tipo == Tipo::Pix {
            // Vem de outro site: não é presença, clube nem ponto do TikTok.
            return self.pix(e, agora);
        }
        self.ver_clube(&e, agora);
        self.ver_doador(&e, agora);
        // Antes dos pontos, que já guardam a pessoa.
        if !e.teste && e.tipo != Tipo::Entrar && self.sessao.participou(&e.usuario) {
            let nova = !self.espectadores.contains_key(&e.usuario);
            self.sessao.novos += u64::from(nova);
        }
        self.pontos_de_presenca(&e, agora);
        let conta = !e.teste && e.tipo != Tipo::Entrar && !self.config.metas.is_empty();
        let quem = conta.then(|| e.clone());
        match e.tipo {
            Tipo::Presente => self.presente(e, agora),
            Tipo::Curtidas => self.curtidas(e, agora),
            _ => self.simples(e, agora),
        }
        if quem.is_some() {
            self.conferir_metas(quem.as_ref(), agora);
        }
    }

    fn presente(&mut self, mut e: Evento, agora: u64) {
        e.quantidade = e.quantidade.max(1);
        let mut anterior = self.combos.remove(&e.id);
        if anterior.is_none() {
            // O combo que voltou segue de onde parou; o que não cresceu já foi contado.
            if let Some(c) = self.encerrados.get(&e.id) {
                if e.quantidade <= c.evento.quantidade {
                    return;
                }
                anterior = self.encerrados.remove(&e.id);
            }
        }
        let ja = anterior.as_ref().map_or(0, |c| c.evento.quantidade);
        // O TikTok manda o total do combo e às vezes repete ou atrasa.
        if e.quantidade < ja {
            let cada = e.moedas / u64::from(e.quantidade);
            e.quantidade = ja;
            e.moedas = cada * u64::from(ja);
        }
        e.soma = e.quantidade - ja;
        let mut disparadas = anterior.map_or_else(Vec::new, |c| c.disparadas);
        if e.soma > 0 {
            self.contar_presente(&e, agora);
        }
        if e.soma > 0 {
            self.tela_do_presente(&e, agora);
            self.meta_da_live(&e, agora);
            self.regras_do_presente(&e, &mut disparadas, agora);
            self.a_cada_presente(&e, agora);
        }
        if e.r#final {
            self.fim_do_presente(&e, &disparadas, agora);
        }
        self.publicar(&e);
        let id = e.id.clone();
        let acabou = e.r#final;
        let combo = Combo {
            evento: e,
            visto: agora,
            disparadas,
        };
        if acabou {
            self.encerrar_combo(id, combo, agora);
        } else {
            self.combos.insert(id, combo);
        }
    }

    fn encerrar_combo(&mut self, id: String, combo: Combo, agora: u64) {
        // Sem o número do grupo, o próximo combo da pessoa vem com o mesmo nome.
        if id.is_empty() || id.ends_with(":0") {
            return;
        }
        if self.encerrados.len() >= COMBOS_LEMBRADOS {
            self.encerrados
                .retain(|_, c| c.visto.saturating_add(LEMBRAR_COMBO_MS) > agora);
        }
        if self.encerrados.len() >= COMBOS_LEMBRADOS {
            let velho = self.encerrados.iter().min_by_key(|(_, c)| c.visto);
            if let Some(velho) = velho.map(|(id, _)| id.clone()) {
                self.encerrados.remove(&velho);
            }
        }
        self.encerrados.insert(id, combo);
    }

    fn contar_presente(&mut self, e: &Evento, agora: u64) {
        let moedas = e.moedas / u64::from(e.quantidade) * u64::from(e.soma);
        // Disputa, votação, leilão e maratona não têm como desfazer: teste não entra.
        if !e.teste {
            self.dinamicas_presente(e, moedas, agora);
        }
        self.jogo_presente(e, moedas, agora);
        let este = Pessoa::from(e);
        if !e.teste {
            self.sessao.conferir_maior(e);
            if self.sessao.guardar_grande(e) {
                self.sujar(Parte::Mural);
            }
        }
        // O teste passa pela tela sozinho e não vira "último presente" da live.
        if e.teste {
            return;
        }
        self.ultimo_presente = Some(este);
        self.sujar(Parte::Ultimo);
        self.sessao.numeros.moedas += moedas;
        self.sessao.numeros.presentes += u64::from(e.soma);
        let deste = self.sessao.por_presente.entry(e.presente.clone());
        let deste = deste.or_default();
        deste.quantidade += u64::from(e.soma);
        if e.imagem.is_some() {
            deste.imagem.clone_from(&e.imagem);
        }
        self.sujar(Parte::PorPresente);
        self.somar_nos_periodos(|c| {
            c.numeros.moedas += moedas;
            c.numeros.presentes += u64::from(e.soma);
            *c.presentes.entry(e.presente.clone()).or_default() += u64::from(e.soma);
            c.moedas.somar(&e.usuario, &e.nome, e.foto.as_ref(), moedas)
        });
        if self.sessao.conferir_sequencia(e) {
            self.sujar(Parte::Sequencia);
        }
        if self.sessao.somar(Contado::Moedas, e, moedas) {
            self.sujar(Parte::Top);
        }
        self.sujar(Parte::Numeros);
        self.conferir_meta(TipoMeta::Moedas);
        let pontos = (moedas as f64 * self.config.pontos.por_moeda.max(0.0)).round() as i64;
        self.ganhar(e, pontos, "Presente", agora);
        self.musica_presente(e);
    }

    /// O alerta da página Alertas: o do presente ou o da faixa de moedas.
    fn tela_do_presente(&mut self, e: &Evento, agora: u64) {
        if !self.config.alertas.ativo {
            return;
        }
        if !self.config.alertas.fila.junta {
            // Cada parte do combo é um presente só dela.
            let cada = e.moedas / u64::from(e.quantidade);
            let parte = Evento {
                id: format!("{}-{}", e.id, e.quantidade),
                quantidade: e.soma,
                moedas: cada * u64::from(e.soma),
                ..e.clone()
            };
            if let Some((_, tela)) = self.tela(&parte) {
                self.por_tela(&tela, &parte, &parte.id, "", agora);
            }
            return;
        }
        let antes = self.fila.contem(&e.id);
        let antes = antes.map(|a| (a.regra.clone(), a.estilo.clone()));
        let Some((chave, tela)) = self.tela(e) else {
            return;
        };
        let regra = format!("{TELA}{chave}");
        match antes {
            // A cena do combo de 100 termina antes de a animação trocar.
            Some((antes, estilo))
                if antes == regra
                    || estilo == tela.cena
                    || (self.fila.protegido(agora) && e.quantidade < self.alvo_do_combo(1_000)) =>
            {
                let texto = self.preencher(&tela.texto, e);
                self.fila
                    .contar(&e.id, e.quantidade, e.moedas, texto, agora);
                self.mostrar_alerta();
            }
            // Subiu de faixa: a animação maior começa com a conta de agora.
            Some(_) => self.por_tela(&tela, e, &format!("{}-{chave}", e.id), &chave, agora),
            None => self.por_tela(&tela, e, &e.id, &chave, agora),
        }
    }

    fn alvo_do_combo(&self, marco: u32) -> u32 {
        alvo(marco, &json!(self.config.alertas.combo.numeros))
    }

    /// Qual tela o acontecimento ganha, com um nome que a identifica.
    fn tela(&self, e: &Evento) -> Option<(String, Tela)> {
        let alertas = &self.config.alertas;
        let evento = |nome: &str, tela: &Tela| tela.ligado.then(|| (nome.into(), tela.clone()));
        let (chave, tela) = match e.tipo {
            Tipo::Presente => match alertas
                .presentes
                .get_key_value(&e.presente)
                .or_else(|| alertas.presentes.get_key_value(do_catalogo(&e.presente)?))
            {
                Some((nome, tela)) => (nome.clone(), tela.clone()),
                None => {
                    let moedas = e.moedas.max(1) as f64;
                    let cabem = alertas.faixas.iter().filter(|f| f.de <= moedas);
                    let faixa = cabem.max_by(|a, b| a.de.total_cmp(&b.de))?;
                    (faixa.de.to_string(), faixa.clone())
                }
            },
            Tipo::Seguir => evento("seguir", &alertas.eventos.seguir)?,
            Tipo::Compartilhar => evento("compartilhar", &alertas.eventos.compartilhar)?,
            Tipo::Assinar => evento("assinar", &alertas.eventos.assinar)?,
            Tipo::Curtidas => evento("curtidas", &alertas.eventos.curtidas)?,
            Tipo::Pix => self.tela_do_pix(e)?,
            _ => return None,
        };
        (!tela.desligado && tela.cena != "nada").then_some((chave, tela))
    }

    /// Seguidor, compartilhamento e assinatura.
    fn tela_do_evento(&mut self, e: &Evento, agora: u64) {
        if !self.config.alertas.ativo {
            return;
        }
        let Some((chave, tela)) = self.tela(e) else {
            return;
        };
        let quem = format!("{TELA}{chave}\n{}", e.usuario);
        if !e.teste {
            if self.esperas.get(&quem).is_some_and(|&ate| agora < ate) {
                return;
            }
            if self.esperas.len() > 5_000 {
                self.esperas.retain(|_, ate| *ate > agora);
            }
            self.esperas.insert(quem, agora + REPETIR_EVENTO_MS);
        }
        self.por_tela(&tela, e, &e.id, &chave, agora);
    }

    fn tela_das_curtidas(&mut self, e: &Evento, antes: u64, depois: u64, agora: u64) {
        if !self.config.alertas.ativo {
            return;
        }
        let Some((chave, tela)) = self.tela(e) else {
            return;
        };
        let cada = (tela.cada as u64).max(1);
        let (antes, depois) = if e.teste {
            (0, e.soma.into())
        } else {
            (antes, depois)
        };
        let multiplo = (depois / cada > antes / cada).then(|| depois / cada * cada);
        if let Some(valor) = multiplo {
            let marco = Evento {
                id: format!("marco-{valor}-{agora}"),
                quantidade: valor.try_into().unwrap_or(u32::MAX),
                ..e.clone()
            };
            self.por_tela(&tela, &marco, &marco.id, &chave, agora);
        }
    }

    fn por_tela(&mut self, tela: &Tela, e: &Evento, id: &str, chave: &str, agora: u64) {
        self.por_tela_com(tela, e, id, chave, None, agora);
    }

    /// `marco` é o alcance ("live", "conta" ou "meta") do alerta de um marco e o
    /// degrau dele, que diz qual animação toca.
    fn por_tela_com(
        &mut self,
        tela: &Tela,
        e: &Evento,
        id: &str,
        chave: &str,
        marco: Option<(&str, u32)>,
        agora: u64,
    ) {
        if !self.aviso_ligado(e.tipo) || self.sem_alerta(e.tipo) {
            return;
        }
        let combo = &self.config.alertas.combo;
        // Só presente faz combo. A lista vazia também vai: sem ela, a página usa
        // a de fábrica e follow ou curtida ganharia a cena do combo.
        let presente = e.tipo == Tipo::Presente;
        let quantidade = e.quantidade;
        let escopo = marco.map_or("", |(e, _)| e);
        let meta = escopo == META;
        // Na Meta da live a chave diz qual das cenas foi alcançada.
        let alcancada: Vec<f64> = chave.parse().into_iter().collect();
        let marcos: &[f64] = if meta {
            &alcancada
        } else if presente && combo.presentes && combo.ligado {
            &combo.marcos
        } else {
            &[]
        };
        let mut opcoes = json!({"marcos": marcos, "sobe": combo.sobe});
        let (numeros, cenas) = if meta {
            (&combo.meta.numeros, Some(&combo.meta.cenas))
        } else {
            (&combo.numeros, combo.cenas.as_ref())
        };
        let numeros = json!(numeros);
        if numeros != json!({}) {
            opcoes["numeros"] = numeros.clone();
        }
        let mut cenas = cenas.filter(|_| presente).cloned().unwrap_or_default();
        if !marcos.is_empty() {
            self.sortear_cenas(&mut cenas, &e.id, quantidade, &numeros);
        }
        // O teste do Simulador já vem com a escolha que a prévia mostrou.
        if let Some(escolhidas) = e.cenas.as_ref().filter(|_| e.teste && presente) {
            cenas.extend(escolhidas.clone());
        }
        if !cenas.is_empty() {
            opcoes["cenas"] = json!(cenas);
        }
        if let Some((_, degrau)) = marco.filter(|_| !meta) {
            opcoes["degrau"] = json!(degrau);
        }
        if presente && !meta && self.dragao_perto() {
            opcoes["aquece"] = json!("dragao");
        }
        let (mensagem, leitura) = self.recado_do_pix(e, &tela.texto);
        if e.tipo == Tipo::Pix && self.config.livepix.visual == "mensagem" {
            opcoes["visual"] = json!("mensagem");
            opcoes["cor"] = json!(self.config.livepix.cor);
        }
        let alerta = Alerta {
            id: id.to_owned(),
            combo: e.id.clone(),
            regra: format!("{TELA}{chave}"),
            estilo: tela.cena.clone(),
            nivel: match e.tipo {
                Tipo::Presente => nivel(e.moedas),
                Tipo::Assinar => 3,
                Tipo::Pix => nivel(e.origem.centavos / 10).max(3),
                _ => 2,
            },
            imagem_propria: tela.imagem.clone(),
            opcoes,
            escopo: escopo.to_owned(),
            tipo: e.tipo,
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            presente: e.presente.clone(),
            imagem: e.imagem.clone(),
            quantidade,
            moedas: e.moedas,
            // Quem escreveu o valor no texto não o quer duas vezes.
            valor: match tela.texto.contains("{valor}") {
                true => String::new(),
                false => e.valor.clone(),
            },
            texto: self.preencher(&tela.texto, e),
            duracao: (tela.dura.clamp(1.0, 60.0).max(leitura) * 1_000.0) as u64,
            mensagem,
            volume: self.volume_do_som(&tela.som, tela.volume.clamp(0.0, 100.0) as u8),
            // Vazio diz à página para fazer o som da própria animação.
            som: if e.mudo {
                "nenhum".into()
            } else if tela.som == "cena" {
                String::new()
            } else {
                tela.som.clone()
            },
            falta_tocar: true,
            teste: e.teste,
            na_hora: meta,
            ..Default::default()
        };
        self.por_na_fila(alerta, agora);
    }

    /// A Meta da live de 10.000 está da metade em diante e pode tocar o dragão:
    /// a página do OBS já o deixa pronto, porque essa cena entra na hora.
    fn dragao_perto(&self) -> bool {
        let meta = &self.config.alertas.combo.meta;
        let cena = meta.cenas.get("10000").map(String::as_str);
        let alvo = u64::from(alvo(10_000, &json!(meta.numeros)));
        let soma = self.sessao.numeros.presentes;
        meta.marcos.contains(&10_000.0)
            && matches!(cena, Some("guardiao" | "variar"))
            && (alvo / 2..alvo).contains(&soma)
    }

    /// "variar" é decidido aqui, uma vez por combo, para todas as fontes do OBS
    /// tocarem a mesma cena. Em rodízio, então nunca repete a anterior.
    fn sortear_cenas(
        &mut self,
        cenas: &mut BTreeMap<String, String>,
        combo: &str,
        quantidade: u32,
        numeros: &Value,
    ) {
        for (marco, ids) in CENAS_QUE_VARIAM {
            let chave = marco.to_string();
            if quantidade < alvo(marco, numeros)
                || cenas.get(&chave).map(String::as_str) != Some("variar")
            {
                continue;
            }
            let ja = self.sorteadas.iter().find(|(c, m, _)| c == combo && *m == marco);
            let escolhida = if let Some((.., id)) = ja {
                *id
            } else {
                let vez = self.vez_da_cena.entry(marco).or_insert_with(|| fastrand::usize(..ids.len()));
                *vez = (*vez + 1) % ids.len();
                let id = ids[*vez];
                self.sorteadas.push_back((combo.to_owned(), marco, id));
                if self.sorteadas.len() > 40 {
                    self.sorteadas.pop_front();
                }
                id
            };
            cenas.insert(chave, escolhida.to_owned());
        }
    }

    /// O alerta sai no começo do combo e a contagem sobe nele.
    fn regras_do_presente(&mut self, e: &Evento, disparadas: &mut Vec<String>, agora: u64) {
        if let Some(alerta) = self
            .fila
            .contem(&e.id)
            .filter(|a| !a.regra.starts_with(TELA))
        {
            let texto = self
                .config
                .regras
                .iter()
                .find(|r| r.id == alerta.regra)
                .and_then(|r| {
                    r.acoes.iter().find_map(|a| match &a.acao {
                        Acao::Alerta { texto, .. } => Some(self.preencher(texto, e)),
                        _ => None,
                    })
                })
                .unwrap_or_default();
            self.fila
                .contar(&e.id, e.quantidade, e.moedas, texto, agora);
            self.mostrar_alerta();
        }
        // Da mais exigente para a menos: só a primeira com alerta aparece e
        // toca. As outras ainda fazem o resto (voz, tecla, pontos).
        let mut apareceu = false;
        for i in self.regras_que_servem(e).into_iter().rev() {
            let regra = &self.config.regras[i];
            let tem_alerta = regra
                .acoes
                .iter()
                .any(|a| matches!(a.acao, Acao::Alerta { .. }));
            if disparadas.contains(&regra.id) {
                apareceu |= tem_alerta;
                continue;
            }
            if !self.pode_disparar(i, e, agora) {
                continue;
            }
            let regra = self.config.regras[i].clone();
            if !tem_alerta || !apareceu {
                self.mostrar(&regra, e, agora);
            }
            apareceu |= tem_alerta;
            disparadas.push(regra.id);
        }
    }

    fn fim_do_presente(&mut self, e: &Evento, disparadas: &[String], agora: u64) {
        let minhas = |reserva| {
            self.config
                .regras
                .iter()
                .filter(move |r| r.reserva == reserva && disparadas.contains(&r.id))
                .cloned()
                .collect::<Vec<_>>()
        };
        let mut regras = minhas(false);
        if regras.is_empty() {
            regras = minhas(true);
        }
        regras.sort_by_key(minimo);
        self.executar(&regras, e, agora);
        self.agradecer(e, agora);
        self.no_fim_do_presente(e, agora);
        self.roletas_presente(e, agora);
        if !e.teste {
            self.sessao.guardar_presente(e);
            self.sujar(Parte::Agradecer);
        }
    }

    fn terminar_combos(&mut self, parados_desde: u64, agora: u64) {
        let velhos: Vec<String> = self
            .combos
            .iter()
            .filter(|(_, c)| c.visto.saturating_add(COMBO_MS) <= parados_desde)
            .map(|(id, _)| id.clone())
            .collect();
        for id in velhos {
            if let Some(mut combo) = self.combos.remove(&id) {
                combo.evento.r#final = true;
                combo.evento.soma = 0;
                self.fim_do_presente(&combo.evento, &combo.disparadas, agora);
                self.publicar(&combo.evento);
                combo.visto = agora;
                self.encerrar_combo(id, combo, agora);
            }
        }
    }

    fn curtidas(&mut self, mut e: Evento, agora: u64) {
        e.soma = e.quantidade.max(1);
        let numeros = &mut self.sessao.numeros;
        // Sem o total da sala, a primeira notícia não pode parecer um salto.
        let primeira = self.sessao.curtidas_da_sala == 0;
        let mut depois = numeros.curtidas + u64::from(e.soma);
        let mut antes = numeros.curtidas;
        if e.origem.curtidas_da_sala > 0 && !e.teste {
            depois = numeros.curtidas.max(e.origem.curtidas_da_sala);
            if primeira {
                antes = antes.max(depois.saturating_sub(u64::from(e.soma)));
            }
            self.sessao.curtidas_da_sala = depois;
        }
        if !e.teste {
            numeros.curtidas = depois;
            if self.sessao.somar(Contado::Curtidas, &e, e.soma.into()) {
                self.sujar(Parte::Top);
            }
            let novas = depois - antes;
            self.somar_nos_periodos(|c| {
                c.numeros.curtidas += novas;
                c.curtidas
                    .somar(&e.usuario, &e.nome, e.foto.as_ref(), e.soma.into())
            });
            self.sujar(Parte::Numeros);
            self.conferir_meta(TipoMeta::Curtidas);
            self.pontos_das_curtidas(&e, agora);
        }
        self.jogo_curtidas(&e, agora);
        if !e.teste {
            self.batalha_curtidas(&e, agora);
        }
        // No teste, a quantidade escolhida vale como o total da live.
        let (de, ate) = if e.teste {
            (0, e.soma.into())
        } else {
            (antes, depois)
        };
        if !self.marco_das_curtidas(&e, de, ate, agora) {
            self.tela_das_curtidas(&e, antes, depois, agora);
        }
        for i in self.config.regras_valendo() {
            let regra = self.config.regra(i);
            let Gatilho::Curtidas { cada } = regra.gatilho else {
                continue;
            };
            let cada = cada.max(1);
            if (depois / cada > antes / cada || e.teste)
                && regra.ligada
                && sorte(regra.chance)
                && self.pode(regra.quem, &regra.grupos, &e)
                && self.pode_disparar(i, &e, agora)
            {
                let regra = self.config.regra(i).clone();
                let marco = Evento {
                    id: format!("marco-{}-{}", regra.id, depois / cada),
                    quantidade: (depois / cada * cada) as u32,
                    ..e.clone()
                };
                if regra.nova {
                    self.rodar(&regra, &marco, agora);
                    continue;
                }
                self.mostrar(&regra, &marco, agora);
                self.executar(&[regra], &marco, agora);
            }
        }
        // Curtidas em sequência atualizam a mesma linha em vez de encher o fluxo.
        let recente = self.historico.iter().rev().take(20).find(|h| {
            h.tipo == Tipo::Curtidas && h.usuario == e.usuario && agora < h.hora + CURTIDAS_MS
        });
        if let Some(h) = recente {
            e.id.clone_from(&h.id);
            e.quantidade = h.quantidade + e.soma;
        }
        self.publicar(&e);
    }

    fn simples(&mut self, e: Evento, agora: u64) {
        let maratona = &self.config.maratona;
        let pontos = &self.config.pontos;
        let (tempo, ganho) = match e.tipo {
            Tipo::Seguir => (maratona.por_seguir, pontos.seguir),
            Tipo::Compartilhar => (maratona.por_compartilhar, pontos.compartilhar),
            Tipo::Assinar => (0, pontos.assinar),
            _ => (0, 0),
        };
        self.somar_tempo(&e, tempo.into(), false, agora);
        match e.tipo {
            _ if e.teste => {}
            Tipo::Seguir => self.ultimo_seguidor = Some((&e).into()),
            Tipo::Compartilhar => self.ultimo_compartilhou = Some((&e).into()),
            _ => {}
        }
        if tempo > 0 || ganho > 0 {
            self.sujar(Parte::Ultimo);
        }
        if !e.teste {
            let motivo = match e.tipo {
                Tipo::Seguir => "Seguiu",
                Tipo::Compartilhar => "Compartilhou",
                _ => "Assinou",
            };
            self.ganhar(&e, ganho.into(), motivo, agora);
            match e.tipo {
                Tipo::Seguir => {
                    self.sessao.numeros.seguidores += 1;
                    self.sujar(Parte::Numeros);
                    self.conferir_meta(TipoMeta::Seguidores);
                }
                Tipo::Compartilhar => {
                    self.sessao.numeros.compartilhamentos += 1;
                    self.sujar(Parte::Numeros);
                }
                Tipo::Assinar => {
                    self.sessao.numeros.assinantes += 1;
                    self.sujar(Parte::Numeros);
                }
                Tipo::Comentario => {
                    self.sessao.numeros.comentarios += 1;
                    if self.sessao.somar(Contado::Comentarios, &e, 1) {
                        self.sujar(Parte::Top);
                    }
                }
                _ => {}
            }
            if !matches!(e.tipo, Tipo::Entrar | Tipo::Aviso) {
                self.somar_nos_periodos(|c| {
                    let n = &mut c.numeros;
                    match e.tipo {
                        Tipo::Seguir => n.seguidores += 1,
                        Tipo::Compartilhar => n.compartilhamentos += 1,
                        Tipo::Assinar => n.assinantes += 1,
                        _ => {
                            n.comentarios += 1;
                            let foto = e.foto.as_ref();
                            return c.comentarios.somar(&e.usuario, &e.nome, foto, 1);
                        }
                    }
                    false
                });
            }
        }
        if matches!(e.tipo, Tipo::Seguir | Tipo::Compartilhar) {
            self.sujar(Parte::Ultimo);
        }

        if !(e.tipo == Tipo::Seguir && self.marco_do_seguidor(&e, agora)) {
            self.tela_do_evento(&e, agora);
        }
        // O total da conta só fica certo depois dos marcos.
        let da_conta = |m: &MetaDaTela| m.conta == Conta::SeguidoresTotal;
        if e.tipo == Tipo::Seguir && !e.teste && self.config.metas.iter().any(da_conta) {
            self.conferir_metas(Some(&e), agora);
        }
        let mut regras = Vec::new();
        for i in self.regras_que_servem(&e) {
            if self.pode_disparar(i, &e, agora) {
                regras.push(self.config.regras[i].clone());
            }
        }
        for regra in &regras {
            self.mostrar(regra, &e, agora);
        }
        self.executar(&regras, &e, agora);
        self.agradecer(&e, agora);
        let comando = self.no_acontecimento(&e, agora);
        self.publicar(&e);
        if e.tipo == Tipo::Comentario {
            self.comentario(&e, regras.is_empty() && !comando, agora);
        }
    }

    fn comentario(&mut self, e: &Evento, livre: bool, agora: u64) {
        let texto = e.texto.trim();
        let baixo = texto.to_lowercase();
        if self.jogo_comentario(e, agora)
            || self.votar(&e.usuario, &baixo)
            || self.escolher_time(&e.usuario, &baixo)
            || self.entrar_na_fila(e, &baixo)
        {
            return;
        }
        if self.comando_do_chat(e, agora) {
            return;
        }
        if livre && self.pode(self.config.voz.chat, &self.config.voz.grupos, e) {
            self.ler_comentario(e, texto, agora);
        }
    }

    fn ler_comentario(&mut self, e: &Evento, texto: &str, agora: u64) {
        let voz = &self.config.voz;
        let Some(resto) = depois_do_prefixo(texto, voz.prefixo.trim()) else {
            return;
        };
        if !voz.ligada || self.muda {
            return;
        }
        let pessoa = voz.pessoas.iter().find(|p| p.usuario == e.usuario);
        let espera = u64::from(voz.espera_pessoa) * 1_000;
        let ultima = self.ultima_fala.get(&e.usuario);
        let pronto = if pessoa.is_some_and(|p| p.calada) {
            Err("você calou esta pessoa")
        } else if voz.filtros.repetidos && ultima.is_some_and(|(t, _)| t == resto) {
            Err("repetiu o último comentário")
        } else if !e.teste && ultima.is_some_and(|(_, hora)| agora < hora + espera) {
            Err("comentou de novo muito rápido")
        } else {
            limpar_texto(resto, voz)
        };
        let limpo = match pronto {
            Ok(limpo) => limpo,
            Err(motivo) => {
                self.falas.recusar(e, motivo);
                return self.sujar_falas();
            }
        };
        let limpo = Evento {
            nome: limpar_nome(&e.nome, voz),
            texto: limpo,
            ..e.clone()
        };
        let fala = self.preencher(&voz.modelo, &limpo);
        if self.ultima_fala.len() > 2_000 {
            self.ultima_fala.clear();
        }
        let ultima = (resto.to_owned(), agora);
        self.ultima_fala.insert(e.usuario.clone(), ultima);
        self.falar(fala, e, agora);
    }

    /// A frase de agradecimento da página Voz.
    fn agradecer(&mut self, e: &Evento, agora: u64) {
        let voz = &self.config.voz;
        if !voz.ativo || self.fila.pausada {
            return;
        }
        let agradecer = &voz.agradecer;
        let este = match e.tipo {
            Tipo::Presente => &agradecer.presentes,
            Tipo::Seguir => &agradecer.seguir,
            Tipo::Compartilhar => &agradecer.compartilhar,
            Tipo::Assinar => &agradecer.assinar,
            Tipo::Pix => &agradecer.pix,
            _ => return,
        };
        // Quem escreveu uma frase só para o presente quer ouvi-la sempre.
        let propria = este.proprias.get(&e.presente).filter(|f| !f.is_empty());
        if !este.ligado || (propria.is_none() && e.moedas < este.min_moedas) {
            return;
        }
        let Some(frase) = propria.or_else(|| fastrand::choice(&este.frases)) else {
            return;
        };
        let limpo = Evento {
            nome: limpar_nome(&e.nome, voz),
            ..e.clone()
        };
        let fala = if e.tipo == Tipo::Pix {
            self.fala_do_pix(frase, limpo)
        } else {
            self.preencher(frase, &limpo)
        };
        self.falar(fala, e, agora);
    }

    /// Manda o evento às páginas e guarda no histórico do painel.
    /// O painel mostra tudo; os overlays pulam o que vem marcado.
    fn para_pagina(&self, e: &Evento) -> serde_json::Value {
        let mut v = serde_json::to_value(e).unwrap_or_default();
        let voz = &self.config.voz;
        if e.tipo == Tipo::Comentario && improprio(&format!("{} {}", e.nome, e.texto), voz) {
            v["oculto"] = true.into();
        }
        v
    }

    fn publicar(&mut self, e: &Evento) {
        // Entradas são muitas e nenhuma página mostra: só servem às regras.
        if e.tipo == Tipo::Entrar {
            return;
        }
        let mensagem = json!({"t": "evento", "v": self.para_pagina(e)}).to_string();
        let assunto = assunto_do_evento(e.tipo);
        self.saidas.push(Saida::Todos(assunto, mensagem));
        if e.teste {
            return;
        }
        if let Some(h) = self.historico.iter_mut().rev().find(|h| h.id == e.id) {
            h.clone_from(e);
            return;
        }
        self.historico.push_back(e.clone());
        if self.historico.len() > HISTORICO {
            self.historico.pop_front();
        }
    }

    // ---- regras ----

    /// Índices das regras do evento, da menos para a mais exigente.
    fn regras_que_servem(&self, e: &Evento) -> Vec<usize> {
        let regras = &self.config.regras;
        let serve = |i: &usize| {
            let r = &regras[*i];
            r.ligada && !r.nova && combina(&r.gatilho, e) && self.pode(r.quem, &r.grupos, e)
        };
        let mut boas: Vec<usize> = (0..regras.len())
            .filter(|&i| !regras[i].reserva)
            .filter(serve)
            .collect();
        if boas.is_empty() {
            // Entre as reservas, só a mais exigente.
            boas.extend(
                (0..regras.len())
                    .filter(|&i| regras[i].reserva)
                    .filter(serve)
                    .max_by_key(|&i| minimo(&regras[i])),
            );
        }
        boas.sort_by_key(|&i| minimo(&regras[i]));
        boas
    }

    fn serve_para(&self, quem: Quem, e: &Evento) -> bool {
        let o = &e.origem;
        match quem {
            Quem::Ninguem => false,
            Quem::Todos => true,
            _ if e.teste => true,
            Quem::Seguidores => o.seguidor || o.assinante || o.moderador,
            Quem::Apoiadores => o.moderador || self.sessao.moedas.tem(&e.usuario),
            Quem::Assinantes => o.assinante || o.moderador,
            Quem::Moderadores => o.moderador,
            // Precisa dos grupos: ver `pode`.
            Quem::Escolhidos => false,
        }
    }

    pub(super) fn pode(&self, quem: Quem, grupos: &Grupos, e: &Evento) -> bool {
        if e.tipo == Tipo::Pix {
            // O LivePix não diz quem a pessoa é no TikTok.
            return true;
        }
        if quem != Quem::Escolhidos || e.teste {
            return self.serve_para(quem, e);
        }
        let o = &e.origem;
        let arroba = |a: &str| a.trim().trim_start_matches('@').to_lowercase();
        let dela = arroba(&o.arroba);
        (grupos.moderadores && o.moderador)
            || (grupos.seguidores && o.seguidor)
            || (grupos.assinantes && o.assinante)
            || (grupos.apoiadores && self.sessao.moedas.tem(&e.usuario))
            || (grupos.clube && e.clube >= grupos.nivel.max(1))
            || (!dela.is_empty() && grupos.pessoas.iter().any(|p| arroba(p) == dela))
    }

    /// Confere as esperas e, se puder, já marca o disparo.
    fn pode_disparar(&mut self, i: usize, e: &Evento, agora: u64) -> bool {
        let regra = self.config.regra(i);
        if e.teste || (regra.espera == 0 && regra.espera_pessoa == 0) {
            return true;
        }
        let geral = regra.id.clone();
        let pessoal = format!("{}\n{}", regra.id, e.usuario);
        let livre = |chave: &String| self.esperas.get(chave).is_none_or(|&ate| agora >= ate);
        if !livre(&geral) || !livre(&pessoal) {
            return false;
        }
        let ate = |segundos: u32| agora + u64::from(segundos) * 1_000;
        let (fim_geral, fim_pessoal) = (ate(regra.espera), ate(regra.espera_pessoa));
        if self.esperas.len() > 5_000 {
            self.esperas.retain(|_, ate| *ate > agora);
        }
        self.esperas.insert(geral, fim_geral);
        self.esperas.insert(pessoal, fim_pessoal);
        true
    }

    /// Alerta e som: a parte da regra que aparece na hora.
    fn mostrar(&mut self, regra: &Regra, e: &Evento, agora: u64) {
        if !self.aviso_ligado(e.tipo) || self.sem_alerta(e.tipo) {
            return;
        }
        let som = regra.acoes.iter().find_map(|a| match &a.acao {
            Acao::Som { som, volume } => Some((som.clone(), *volume)),
            _ => None,
        });
        let alerta = regra.acoes.iter().find_map(|a| match &a.acao {
            Acao::Alerta {
                tamanho,
                estilo,
                texto,
                segundos,
                overlay,
                imagem,
                opcoes,
                ..
            } => Some((*tamanho, estilo, texto, *segundos, overlay, imagem, opcoes)),
            _ => None,
        });
        let recompensa = e.origem.pix == crate::livepix::De::Recompensa;
        if alerta.is_some() && self.config.alertas.ativo && da_pagina_alertas(e.tipo) && !recompensa {
            return;
        }
        let Some((tamanho, estilo, texto, segundos, overlay, imagem, opcoes)) = alerta else {
            if let Some((som, volume)) = som.filter(|_| !self.sem_som(e.tipo)) {
                self.tocar(&som, self.volume_do_som(&som, volume), None);
            }
            return;
        };
        let alerta = Alerta {
            id: e.id.clone(),
            combo: e.id.clone(),
            regra: regra.id.clone(),
            tamanho,
            estilo: estilo.clone(),
            nivel: nivel(e.moedas),
            overlay: overlay.clone(),
            imagem_propria: imagem.clone(),
            opcoes: {
                let mut opcoes = opcoes.clone();
                if e.tipo != Tipo::Presente {
                    // Sem isto a página usa os marcos de presente.
                    if !opcoes.is_object() {
                        opcoes = json!({});
                    }
                    opcoes["marcos"] = json!([]);
                }
                opcoes
            },
            tipo: e.tipo,
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            presente: e.presente.clone(),
            imagem: e.imagem.clone(),
            quantidade: e.quantidade,
            moedas: e.moedas,
            texto: self.preencher(texto, e),
            duracao: u64::from(segundos.clamp(1, 60)) * 1_000,
            falta_tocar: som.is_some(),
            teste: e.teste,
            volume: som
                .as_ref()
                .map_or(0, |(som, v)| self.volume_do_som(som, *v)),
            som: match som {
                _ if e.mudo => "nenhum".into(),
                som => som.map(|(som, _)| som).unwrap_or_default(),
            },
            ..Default::default()
        };
        self.por_na_fila(alerta, agora);
    }

    /// Manda o alerta atual e toca o som dele uma vez.
    fn mostrar_alerta(&mut self) {
        if let Some(a) = self.fila.atual.as_mut().filter(|a| a.falta_tocar) {
            a.falta_tocar = false;
            let (som, volume, id) = (a.som.clone(), a.volume, a.id.clone());
            self.tocar(&som, volume, Some(&id));
        }
        let mut novo = false;
        if let Some(a) = self.fila.cima.as_mut().filter(|a| a.falta_tocar) {
            a.falta_tocar = false;
            novo = true;
            let (som, volume, id) = (a.som.clone(), a.volume, a.id.clone());
            self.tocar(&som, volume, Some(&id));
        }
        let cima = self.fila.cima.as_ref().map_or(0, |a| a.fim);
        if novo || cima != self.cima_mostrado {
            self.cima_mostrado = cima;
            let mensagem = json!({"t": "por_cima", "v": self.fila.cima}).to_string();
            self.saidas.push(Saida::Todos(ALERTA, mensagem));
        }
        self.saidas
            .push(Saida::Todos(ALERTA, self.mensagem_alerta()));
        self.sujar(Parte::Fila);
    }

    /// Junta o volume da regra e o deste som. O geral entra só ao tocar.
    fn volume_do_som(&self, som: &str, volume: u8) -> u8 {
        let deste = self.config.biblioteca.volumes.get(som).copied();
        porcento(volume.min(100), deste.unwrap_or(100))
    }

    pub fn volume_geral(&self) -> u8 {
        let local = &self.config.local;
        if local.sons { local.volume } else { 0 }
    }

    /// "cena" é o som feito pela própria animação.
    /// `alerta` diz de qual alerta é o som: a página que toca junto com a
    /// própria animação ignora este aviso.
    fn tocar(&mut self, som: &str, volume: u8, alerta: Option<&str>) {
        let volume = porcento(volume, self.volume_geral());
        // "vm:id" é um som que está no Voicemod: quem toca é ele, com o volume de lá.
        if let Some(id) = som.strip_prefix("vm:") {
            if !self.limpa && volume > 0 {
                self.tocar_no_voicemod(id);
            }
            return;
        }
        if !self.limpa && volume > 0 && !som.is_empty() && !matches!(som, "nenhum" | "cena") {
            let mut som = json!({"som": som, "volume": volume, "alerta": alerta});
            if alerta.is_none() {
                som["modo"] = json!(self.config.local.modo_sons);
                som["max"] = json!(self.config.local.max_sons.clamp(1, 100));
                som["corta"] = json!(self.config.local.corta);
            }
            let mensagem = json!({"t": "som", "v": som}).to_string();
            self.saidas.push(match alerta {
                Some(_) => Saida::SomDoAlerta(mensagem),
                None => Saida::Audio(mensagem),
            });
        }
    }

    /// O resto das ações. Várias regras no mesmo evento falam uma vez só.
    fn executar(&mut self, regras: &[Regra], e: &Evento, agora: u64) {
        let mut fala = None;
        for passo in regras.iter().flat_map(|r| &r.acoes) {
            match &passo.acao {
                Acao::Alerta { .. } | Acao::Som { .. } => {}
                Acao::Voz { .. } if self.config.voz.ativo && da_pagina_voz(e.tipo) => {}
                Acao::Voz { texto } => fala = Some(self.preencher(texto, e)),
                acao => self.fazer(acao, e, agora),
            }
        }
        if let Some(fala) = fala
            && !self.fila.pausada
            && self.aviso_ligado(e.tipo)
        {
            self.falar(fala, e, agora);
        }
    }

    fn falar(&mut self, texto: String, e: &Evento, agora: u64) {
        let voz = &self.config.voz;
        if !voz.ligada || self.muda || texto.trim().is_empty() {
            return;
        }
        let pessoa = voz.pessoas.iter().find(|p| p.usuario == e.usuario);
        let pessoa = pessoa.filter(|_| e.tipo == Tipo::Comentario);
        let do_pix = &self.config.livepix;
        let do_pix = VozDePessoa {
            voz: do_pix.voz.clone(),
            velocidade: do_pix.velocidade,
            tom: do_pix.tom,
            efeito: do_pix.efeito.clone(),
            ..Default::default()
        };
        let pessoa = pessoa.or((e.tipo == Tipo::Pix).then_some(&do_pix));
        let numero = |f: fn(&VozDePessoa) -> f64, geral: f64| {
            let dela = pessoa.map(f).filter(|n| *n > 0.0);
            dela.unwrap_or(geral)
        };
        let nome = |f: fn(&VozDePessoa) -> &String, geral: &String| {
            let dela = pessoa.map(f).filter(|n| !n.is_empty());
            dela.unwrap_or(geral).clone()
        };
        let propria = pessoa.is_some_and(|p| !p.voz.is_empty());
        let sortear = voz.sortear && !propria && e.tipo == Tipo::Comentario;
        let jeito = Jeito {
            voz: nome(|p| &p.voz, &voz.voz),
            velocidade: numero(|p| p.velocidade, voz.velocidade),
            tom: numero(|p| p.tom, voz.tom),
            efeito: nome(|p| &p.efeito, &voz.efeito),
            sorteio: sortear.then(|| numero_de(&e.usuario)),
        };
        let fala = Fala {
            id: 0,
            tipo: e.tipo,
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            selos: e.selos.clone(),
            foto: e.foto.clone(),
            imagem: e.imagem.clone(),
            texto,
            jeito,
            do_botao: None,
        };
        self.falas.por(fala, voz.max_fila.clamp(1, 30));
        self.proxima_fala(agora);
    }

    /// O painel mostra que o botão da mesa de sons tocou.
    /// Botão apertado sem sair som nenhum parece defeito: a pessoa vê o motivo.
    fn da_para_ouvir(&self) -> Result<(), String> {
        if self.limpa {
            return Err("a tela está limpa, e isso também corta os sons. Mostre a tela de novo no Ao vivo".into());
        }
        if self.volume_geral() == 0 {
            return Err("os sons do app estão desligados ou com o volume em zero".into());
        }
        Ok(())
    }

    fn acender(&mut self, botao: &str) {
        let aviso = json!({"t": "mesa", "v": botao});
        self.saidas.push(Saida::Painel(aviso.to_string()));
    }

    /// A frase de um botão da mesa de sons.
    fn falar_o_botao(&mut self, botao: BotaoDeSom, agora: u64) -> Result<(), String> {
        let voz = &self.config.voz;
        let texto: String = botao.texto.chars().take(MAX_FRASE).collect();
        if texto.trim().is_empty() {
            return Err("escreva a frase deste botão".into());
        }
        if !voz.ligada {
            return Err("a voz está desligada em Voz do chat".into());
        }
        if self.muda {
            return Err("o som está calado: tire o Calar tudo".into());
        }
        let fala = Fala {
            id: 0,
            tipo: Tipo::Aviso,
            usuario: String::new(),
            nome: String::new(),
            selos: Vec::new(),
            foto: None,
            imagem: None,
            texto,
            jeito: Jeito {
                voz: [botao.voz, voz.voz.clone()]
                    .into_iter()
                    .find(|v| !v.is_empty())
                    .unwrap_or_default(),
                velocidade: voz.velocidade,
                tom: voz.tom,
                efeito: voz.efeito.clone(),
                sorteio: None,
            },
            do_botao: Some(DoBotao {
                id: botao.id,
                volume: botao.volume,
            }),
        };
        self.falas.por(fala, voz.max_fila.clamp(1, 30));
        self.proxima_fala(agora);
        Ok(())
    }

    fn proxima_fala(&mut self, agora: u64) {
        let fala = self.falas.avancar(self.config.voz.acelera, agora);
        self.saidas.extend(fala.map(Saida::Falar));
        self.sujar_falas();
    }

    /// O áudio ficou pronto; devolve o efeito e o volume se ainda é para tocar.
    pub fn fala_pronta(&mut self, id: u64, ms: u64, agora: u64) -> Option<(String, Option<u8>)> {
        self.sujar_falas();
        let (efeito, botao) = self.falas.pronta(id, ms, agora)?;
        self.sujar(Parte::FalasLidas);
        if let Some(botao) = &botao {
            self.acender(&botao.id);
        }
        Some((efeito, botao.map(|b| b.volume)))
    }

    pub fn fala_falhou(&mut self, id: u64, erro: String, agora: u64) {
        self.falas.falhou(id, erro);
        self.proxima_fala(agora);
    }

    pub fn atalhos_falharam(&mut self, teclas: Vec<String>) {
        self.atalhos_falharam = teclas;
        self.sujar(Parte::Atalhos);
    }

    fn sujar_falas(&mut self) {
        self.sujar(Parte::Falas);
        self.sujar(Parte::Fala);
    }

    fn calar(&mut self) {
        self.falas.limpar();
        self.sujar_falas();
        self.saidas.push(Saida::Calar);
    }

    fn preencher(&self, modelo: &str, e: &Evento) -> String {
        // Na tela e na voz o número vai com ponto de milhar; em comandos, não.
        let numero = com_milhar(e.quantidade);
        let modelo = modelo
            .replace("{quantidade}", &numero)
            .replace("{curtidas}", &numero);
        self.preencher_com(&modelo, e, |v| v)
    }

    /// `protege` arruma cada valor para o lugar em que ele vai.
    fn preencher_com(&self, modelo: &str, e: &Evento, protege: fn(String) -> String) -> String {
        trocar_campos(modelo, |campo| {
            Some(protege(match campo {
                "nome" => e.nome.clone(),
                "arroba" if e.origem.arroba.is_empty() => e.usuario.clone(),
                "arroba" => e.origem.arroba.clone(),
                "presente_id" => e.origem.presente_id.to_string(),
                "usuario" => e.usuario.clone(),
                "presente_ingles" => e.presente.clone(),
                "presente" => nome_do_presente(&e.presente).to_owned(),
                "quantidade" | "curtidas" => e.quantidade.to_string(),
                "moedas" => e.moedas.to_string(),
                "valor" => e.valor.clone(),
                "pix" => self.nome_do_pix(),
                "meta" => e.meta.as_ref().map_or(String::new(), |m| m.nome.clone()),
                "alvo" => e
                    .meta
                    .as_ref()
                    .map_or(String::new(), |m| m.alvo.to_string()),
                // Na festa do clube, o nível é o de lá.
                "nivel" if e.tipo == Tipo::Clube => e.clube.to_string(),
                "nivel" if e.tipo == Tipo::Doador => e.doador.to_string(),
                "nivel" | "pontos" | "titulo" => self.valor_da_pessoa(campo, e),
                "comentario" | "texto" => e.texto.clone(),
                _ => return None,
            }))
        })
    }

    // ---- meta, pontos e brincadeiras ----

    fn valor_da_meta(&self) -> u64 {
        let n = self.sessao.numeros_da_meta();
        match self.config.meta.tipo {
            TipoMeta::Moedas => n.moedas,
            TipoMeta::Curtidas => n.curtidas,
            TipoMeta::Seguidores => n.seguidores,
        }
    }

    fn alvo_da_meta(&self) -> u64 {
        self.sessao.alvo.unwrap_or(self.config.meta.alvo).max(1)
    }

    fn conferir_meta(&mut self, tipo: TipoMeta) {
        if self.config.meta.tipo != tipo {
            return;
        }
        self.sujar(Parte::Meta);
        let (valor, mut alvo) = (self.valor_da_meta(), self.alvo_da_meta());
        if valor < alvo {
            return;
        }
        match self.config.meta.ao_bater {
            AoBater::Parar => {}
            AoBater::Somar => {
                let passo = self.config.meta.passo.max(1);
                alvo += ((valor - alvo) / passo + 1) * passo;
            }
            AoBater::Dobrar => {
                while alvo <= valor {
                    alvo = alvo.saturating_mul(2);
                }
            }
        }
        self.sessao.alvo = Some(alvo);
        self.sessao.batida = true;
    }

    // ---- comandos do painel ----

    pub fn trocar_config(&mut self, secao: &str, valor: Value, agora: u64) -> Result<(), String> {
        let antes = match secao {
            "overlays" => self.config.overlays.clone(),
            _ => Vec::new(),
        };
        let contadores = self.config.contadores.clone();
        let abre = self.config.musica.abre;
        let zerava = self.config.local.zerar_a_cada_live;
        self.config.trocar(secao, valor)?;
        // Ao voltar a zerar, o que veio das lives anteriores sai da tela na hora.
        if !zerava && self.config.local.zerar_a_cada_live {
            self.sessao.antes = Default::default();
            self.sessao.antes_da_meta = None;
            self.salvar_sessao = true;
            self.sujar_tudo();
            self.conferir_metas(None, agora);
        }
        self.musica_trocou_de_lugar(abre);
        if secao == "contadores" {
            self.manter_valores(&contadores);
        }
        self.soltar_overlays(&antes);
        self.config_mudou(secao, agora);
        // O R$ das metas de Pix segue a escolha feita na página do LivePix.
        if secao == "livepix" {
            self.sujar(Parte::Metas);
        }
        Ok(())
    }

    pub fn perfil(
        &mut self,
        acao: &str,
        indice: Option<usize>,
        nome: &str,
        agora: u64,
    ) -> Result<(), String> {
        self.config.mexer_perfil(acao, indice, nome)?;
        if acao == "renomear" {
            self.saidas
                .push(Saida::Todos(CONFIG, self.mensagem_config()));
            return Ok(());
        }
        for secao in ["regras", "meta", "alertas", "metas"] {
            self.config_mudou(secao, agora);
        }
        Ok(())
    }

    fn config_mudou(&mut self, secao: &str, agora: u64) {
        match secao {
            "meta" => {
                self.sessao.alvo = None;
                self.sessao.batida = self.valor_da_meta() >= self.alvo_da_meta();
            }
            "regras" | "geral" => {
                // Trocar de perfil não recomeça o relógio das ações gerais.
                let gerais = &self.config.geral.regras;
                let fica = |id: &String| secao == "regras" && gerais.iter().any(|r| r.id == *id);
                self.relogios.retain(|id, _| fica(id));
                self.armar_relogios(agora);
            }
            "alertas" => self.ajustar_fila(),
            "metas" => self.conferir_metas(None, agora),
            "mimos" => self.sujar(Parte::Mimos),
            "minecraft" => self.conferir_minecraft(),
            _ => {}
        }
        self.saidas
            .push(Saida::Todos(CONFIG, self.mensagem_config()));
        for parte in [Parte::Conexao, Parte::Meta, Parte::Metas, Parte::Contadores] {
            self.sujar(parte);
        }
        self.dinamicas_mudaram_no_painel();
        for parte in [
            Parte::Pontos,
            Parte::Comandos,
            Parte::Chuva,
            Parte::Musica,
            Parte::Cena,
            Parte::Jogo,
        ] {
            self.sujar(parte);
        }
    }

    fn ajustar_fila(&mut self) {
        let fila = &self.config.alertas.fila;
        self.fila.ordem = fila.ordem;
        self.fila.max = fila.max.clamp(0.0, 5_000.0) as usize;
        self.fila.fura = fila.fura.max(0.0) as u64;
        self.fila.pausa = (fila.pausa.clamp(0.0, 30.0) * 1_000.0) as u64;
    }

    pub fn acao(&mut self, nome: &str, dados: &Value, agora: u64) -> Result<(), String> {
        match nome {
            "pular" => {
                self.fila.pular(agora);
                self.mostrar_alerta();
            }
            "limpar_fila" => {
                self.fila.limpar(agora);
                self.mostrar_alerta();
            }
            "repetir" => {
                self.fila.repetir(agora);
                self.mostrar_alerta();
            }
            "regra" => self.pela_tecla(dados["id"].as_str().unwrap_or_default(), agora),
            "testar_regra" => {
                let regra = serde_json::from_value(dados["regra"].clone());
                let regra: Regra = regra.map_err(|e| e.to_string())?;
                let e = serde_json::from_value(dados["evento"].clone());
                return self.testar(&regra, e.map_err(|e| e.to_string())?, agora);
            }
            "parar_acoes" => self.parar_acoes(agora),
            "contador" => self.contador(dados)?,
            "contador_ocultar" => self.contador_ocultar(dados)?,
            "contador_apagar" => self.contador_apagar(dados),
            "contador_voltar" => self.contador_voltar(),
            "testar_meta" => self.testar_meta(dados, agora)?,
            // As páginas só desenham o teste: nada passa pelos números da live.
            "prova" => {
                let prova = json!({"t": "prova", "v": dados["prova"]});
                self.saidas.push(Saida::Prova(prova.to_string()));
            }
            "zerar_periodo" => self.zerar_periodo(dados, agora)?,
            "zerar_meta" => self.zerar_meta(dados)?,
            "pausar" => {
                self.acoes.esquecer_pausa();
                self.fila.pausada = !self.fila.pausada;
                self.sujar(Parte::Fila);
            }
            "sem_presentes" | "sem_som_presentes" => {
                let mut local = self.config.local.clone();
                let qual = match nome {
                    "sem_presentes" => &mut local.sem_presentes,
                    _ => &mut local.sem_som_presentes,
                };
                *qual = !*qual;
                self.trocar_config("local", json!(local), agora)?;
                self.salvar_config = true;
                let fila = &mut self.fila;
                let atuais = fila.atual.iter_mut().chain(&mut fila.cima);
                for a in atuais.chain(&mut fila.espera) {
                    vestir(a, &local);
                }
                if !self.sem_alerta(Tipo::Presente) {
                    self.mostrar_alerta();
                } else {
                    self.fila.espera.retain(|a| a.tipo != Tipo::Presente);
                    let de_presente = |a: &Alerta| a.tipo == Tipo::Presente;
                    if self.fila.atual.iter().chain(&self.fila.cima).any(de_presente) {
                        self.fila.pular(agora);
                        self.mostrar_alerta();
                    }
                }
                self.sujar(Parte::Fila);
            }
            // Mostra ou esconde no link único, como o olho do painel.
            "overlay_tela" => {
                let mut overlays = self.config.overlays.clone();
                let o = overlays.iter_mut().find(|o| dados["id"] == o.id.as_str());
                let o = o.ok_or("esse overlay não existe mais")?;
                o.na_tela = !o.na_tela;
                self.trocar_config("overlays", json!(overlays), agora)?;
                self.salvar_config = true;
            }
            "calar" => {
                self.muda = !self.muda;
                if self.muda {
                    self.calar();
                }
                self.sujar(Parte::Fila);
                self.sujar_falas();
            }
            "limpar" => {
                self.limpa = !self.limpa;
                if self.limpa {
                    self.calar();
                }
                self.sujar(Parte::Fila);
            }
            "agradecer" => {
                let id = dados["id"].as_str().unwrap_or_default();
                self.sessao.agradecer.retain(|m| m.id != id);
                self.salvar_sessao = true;
                self.sujar(Parte::Agradecer);
            }
            "seguidores_da_conta" => self.anotar_seguidores(dados, agora)?,
            "mudar_de_perfil" => {
                let texto = |campo: &str| dados[campo].as_str().unwrap_or_default();
                let geral = dados["geral"].as_bool().unwrap_or(true);
                self.config.mudar_de_perfil(texto("campo"), texto("id"), geral)?;
                self.salvar_config = true;
                self.config_mudou("geral", agora);
            }
            "overlay_zerar" => {
                self.zerar_overlay(dados["id"].as_str().unwrap_or_default(), agora)?;
            }
            "placar" => {
                let id = dados["id"].as_str().filter(|id| !id.is_empty());
                let mut overlays = self.config.overlays.iter_mut();
                // Sem dizer qual, vale o primeiro: é o que os atalhos mexem.
                let placar = overlays
                    .find(|o| o.tipo == "placar" && id.is_none_or(|id| o.id == id))
                    .ok_or("não há placar na galeria")?;
                let rival = dados["rival"].as_bool().unwrap_or(false);
                let campo = if rival { "pontosRival" } else { "valor" };
                if !placar.opcoes.is_object() {
                    placar.opcoes = json!({});
                }
                let antes = placar.opcoes[campo].as_i64().unwrap_or(0);
                let agora = antes.saturating_add(dados["quanto"].as_i64().unwrap_or(1));
                placar.opcoes[campo] = json!(agora.max(0));
                self.salvar_config = true;
                self.saidas
                    .push(Saida::Todos(CONFIG, self.mensagem_config()));
            }
            "falar" => {
                let texto = dados["texto"].as_str().unwrap_or_default();
                let texto = texto.chars().take(400).collect();
                let e = Evento {
                    tipo: Tipo::Aviso,
                    ..Default::default()
                };
                self.falar(texto, &e, agora);
            }
            "falas_lidas_limpar" => {
                self.falas.esquecer_lidas();
                self.sujar(Parte::FalasLidas);
            }
            "fala_pular" => {
                if self.falas.pular(dados["id"].as_u64()) {
                    self.saidas.push(Saida::CalarFala);
                }
                self.proxima_fala(agora);
            }
            "fala_limpar" => {
                self.falas.limpar();
                self.saidas.push(Saida::CalarFala);
                self.sujar_falas();
            }
            "mesa" => {
                let mesa = &self.config.biblioteca.mesa;
                let botao = mesa.iter().find(|b| dados["id"] == b.id.as_str());
                let botao = botao.ok_or("esse botão não existe mais")?;
                let botao = botao.clone();
                match botao.tipo {
                    TipoDeBotao::Som => {
                        if !botao.som.starts_with("vm:") {
                            self.da_para_ouvir()?;
                        }
                        self.acender(&botao.id);
                        let volume = self.volume_do_som(&botao.som, botao.volume);
                        self.tocar(&botao.som, volume, None);
                    }
                    TipoDeBotao::Voicemod => {
                        self.no_voicemod(NoVoicemod::Som, &botao.qual, 0.0, agora)?;
                        self.acender(&botao.id);
                    }
                    // Este acende quando o áudio fica pronto.
                    TipoDeBotao::Fala => self.falar_o_botao(botao, agora)?,
                }
            }
            "som" => {
                let som = dados["som"].as_str().unwrap_or_default();
                let volume = dados["volume"].as_u64().unwrap_or(80).min(100) as u8;
                self.tocar(som, self.volume_do_som(som, volume), None);
            }
            "parar_sons" => {
                let parar = r#"{"t":"parar_sons"}"#.to_owned();
                self.saidas.push(Saida::Todos(AUDIO, parar));
                self.parar_o_voicemod();
                if self.falas.parar_botoes() {
                    self.saidas.push(Saida::CalarFala);
                }
                self.proxima_fala(agora);
            }
            "zerar_sessao" => {
                self.guardar_live();
                self.sessao = Sessao {
                    tabela: std::mem::take(&mut self.sessao.tabela),
                    guardados: self.sessao.guardados,
                    sala: self.sessao.sala.clone(),
                    cena: self.sessao.cena.clone(),
                    inicio: agora,
                    ..Default::default()
                };
                self.historico.clear();
                self.salvar_sessao = true;
                self.sujar_tudo();
            }
            "cena" => return self.mudar_cena(dados["cena"].as_str().unwrap_or_default()),
            "chave_nova" => {
                self.config.integra.trocar_chave();
                self.salvar_config = true;
                let config = self.mensagem_config();
                self.saidas.push(Saida::Todos(CONFIG, config));
            }
            "minecraft_ligar" => self.ligar_minecraft(dados["ligado"] == true),
            "minecraft_testar" => self.testar_minecraft()?,
            nome if nome.starts_with("voz_ia_") => {
                let (parte, oque) = vozia::Parte::da_acao(&nome["voz_ia_".len()..]);
                let pedido = match oque {
                    "baixar" => vozia::Pedido::Baixar,
                    "cancelar" => vozia::Pedido::Cancelar,
                    "apagar" => vozia::Pedido::Apagar,
                    _ => return Err("não conheço essa ação".into()),
                };
                self.saidas.push(Saida::VozIa(parte, pedido));
            }
            "discord_testar" => {
                if !self.avisar_no_discord(true) {
                    return Err("cole primeiro o endereço do webhook do Discord".into());
                }
            }
            "live_apagar" => return self.apagar_live(dados["sala"].as_str().unwrap_or_default()),
            "obs_recarregar" => {
                if !self.obs_ligado() {
                    return Err("o OBS não está ligado ao app".into());
                }
                self.saidas.push(Saida::Obs(obs::Pedido::Recarregar));
            }
            "disparar" => return self.por_fora(dados, agora),
            "obs_fazer" => return self.fazer_no_obs(dados, agora),
            "livepix_fazer" => return self.livepix_fazer(dados),
            "voicemod_fazer" => return self.testar_no_voicemod(dados, agora),
            "marcos_repetir" => self.repetir_marcos(),
            "marcos_testar" => self.testar_marco(dados, agora)?,
            "obs_criar" => return self.criar_no_obs(dados),
            _ => {
                let feito = self.acao_da_comunidade(nome, dados, agora);
                return feito.unwrap_or_else(|| self.dinamica(nome, dados, agora));
            }
        }
        Ok(())
    }

    fn sujar_tudo(&mut self) {
        self.sujas = (1 << PARTES.len()) - 1;
    }

    // ---- tempo ----

    /// Quando `tique` precisa rodar de novo; `None` se nada está correndo.
    pub fn proximo(&self) -> Option<u64> {
        let combos = self.combos.values().map(|c| c.visto + COMBO_MS).min();
        let relogio = (self.estado == Estado::AoVivo)
            .then(|| self.relogios.values().copied().min())
            .flatten();
        [
            self.fila.proximo(),
            self.acoes.proximo(),
            Some(self.proxima_virada(self.ultima_hora)),
            self.falas.proximo(),
            combos,
            self.proximo_das_dinamicas(),
            self.proximo_da_comunidade(),
            self.proximo_dos_jogos(),
            relogio,
        ]
        .into_iter()
        .flatten()
        .min()
    }

    pub fn tique(&mut self, agora: u64) {
        self.ultima_hora = agora;
        self.virar_periodos(agora);
        self.acoes_na_hora(agora);
        if self.fila.avancar(agora) {
            self.mostrar_alerta();
        }
        if self.falas.proximo().is_some_and(|fim| agora >= fim) {
            self.proxima_fala(agora);
        }
        if !self.combos.is_empty() {
            self.terminar_combos(agora, agora);
        }
        self.dinamicas_na_hora(agora);
        self.comunidade_na_hora(agora);
        self.jogos_na_hora(agora);
        if self.estado == Estado::AoVivo {
            self.tocar_relogios(agora);
        }
    }

    fn tocar_relogios(&mut self, agora: u64) {
        for i in self.config.regras_valendo() {
            let regra = self.config.regra(i);
            let Gatilho::Relogio { minutos, ate } = regra.gatilho else {
                continue;
            };
            let Some(hora) = self.relogios.get_mut(&regra.id) else {
                continue;
            };
            if agora < *hora {
                continue;
            }
            *hora = agora + intervalo(minutos, ate);
            if regra.ligada && sorte(regra.chance) {
                let regra = regra.clone();
                let e = Evento {
                    id: format!("relogio-{}-{agora}", regra.id),
                    tipo: Tipo::Aviso,
                    nome: self.config.usuario.clone(),
                    ..Default::default()
                };
                if regra.nova {
                    self.rodar(&regra, &e, agora);
                } else {
                    self.mostrar(&regra, &e, agora);
                    self.executar(&[regra], &e, agora);
                }
            }
        }
    }
}

fn assunto_do_evento(tipo: Tipo) -> u64 {
    match tipo {
        Tipo::Comentario => CHAT,
        Tipo::Curtidas => CURTIDAS,
        _ => EVENTO,
    }
}

/// O quanto a regra exige: um presente escolhido pelo nome vale mais que uma
/// faixa de preço, e a faixa mais que o tamanho do combo.
fn minimo(regra: &Regra) -> (bool, u64, u32) {
    match &regra.gatilho {
        Gatilho::Presente {
            presente,
            min_moedas,
            min_quantidade,
            ..
        } => (!presente.trim().is_empty(), *min_moedas, *min_quantidade),
        _ => Default::default(),
    }
}

fn porcento(valor: u8, quanto: u8) -> u8 {
    (u32::from(valor) * u32::from(quanto.min(100)) / 100) as u8
}

/// O TikTok às vezes manda o nome da tela em vez do nome do catálogo. A página
/// tem a mesma lista em regras.js.
fn do_catalogo(presente: &str) -> Option<&'static str> {
    match presente.to_lowercase().as_str() {
        "mini dino" => Some("Tiny Diny"),
        "mini lion" | "mini leão" => Some("Leon the Kitten"),
        _ => None,
    }
}

/// O que a página Alertas decide; o resto continua nas regras.
fn da_pagina_alertas(tipo: Tipo) -> bool {
    matches!(
        tipo,
        Tipo::Presente | Tipo::Seguir | Tipo::Compartilhar | Tipo::Assinar | Tipo::Curtidas | Tipo::Pix
    )
}

/// O que a página Voz agradece; o resto continua nas regras.
fn da_pagina_voz(tipo: Tipo) -> bool {
    da_pagina_alertas(tipo) && tipo != Tipo::Curtidas
}

/// Sempre o mesmo número para a mesma pessoa.
fn com_milhar(numero: u32) -> String {
    let mut texto = numero.to_string();
    let mut fim = texto.len();
    while fim > 3 {
        fim -= 3;
        texto.insert(fim, '.');
    }
    texto
}

fn numero_de(usuario: &str) -> u64 {
    let mistura = |n: u64, b: u8| (n ^ u64::from(b)).wrapping_mul(0x100_0000_01b3);
    usuario.bytes().fold(0xcbf2_9ce4_8422_2325, mistura)
}

fn mesmo_presente(pedido: &str, e: &Evento) -> bool {
    let pedido = pedido.trim();
    pedido.is_empty()
        || pedido.to_lowercase() == e.presente.trim().to_lowercase()
        || (e.origem.presente_id > 0 && pedido == e.origem.presente_id.to_string())
}

/// Troca cada `{campo}` conhecido. Num passo só: um nome com "{presente}"
/// dentro não é trocado de novo.
fn trocar_campos(modelo: &str, valor: impl Fn(&str) -> Option<String>) -> String {
    let mut texto = String::with_capacity(modelo.len() + 24);
    let mut resto = modelo;
    while let Some(abre) = resto.find('{') {
        texto.push_str(&resto[..abre]);
        resto = &resto[abre..];
        let Some(fecha) = resto.find('}') else { break };
        // Uma chave solta é do texto, como as de um JSON.
        let campo = valor(&resto[1..fecha]);
        resto = &resto[if campo.is_some() { fecha + 1 } else { 1 }..];
        texto.push_str(campo.as_deref().unwrap_or("{"));
    }
    texto.push_str(resto);
    texto
}

/// Um resultado deste tipo; sem `id`, de qualquer uma.
fn foi(e: &Evento, tipo: Tipo, id: &str) -> bool {
    let desta = e.resultado.as_ref().is_some_and(|r| r.id == id);
    e.tipo == tipo && (id.is_empty() || desta)
}

fn combina(gatilho: &Gatilho, e: &Evento) -> bool {
    match gatilho {
        Gatilho::Presente {
            presente,
            min_moedas,
            max_moedas,
            min_quantidade,
        } => {
            e.tipo == Tipo::Presente
                && e.moedas >= *min_moedas
                && (*max_moedas == 0 || e.moedas <= *max_moedas)
                && e.quantidade >= *min_quantidade
                && mesmo_presente(presente, e)
        }
        Gatilho::Seguir => e.tipo == Tipo::Seguir,
        Gatilho::Compartilhar => e.tipo == Tipo::Compartilhar,
        Gatilho::Entrar => e.tipo == Tipo::Entrar,
        Gatilho::Assinar => e.tipo == Tipo::Assinar,
        Gatilho::Pix { de, min } => pix::serve(*de, *min, e),
        Gatilho::Comentario { como, texto } => {
            e.tipo == Tipo::Comentario && acoes::diz(&e.texto, *como, texto)
        }
        Gatilho::Meta { meta, quando } => e
            .meta
            .as_ref()
            .is_some_and(|m| m.quando == *quando && (meta.is_empty() || *meta == m.id)),
        Gatilho::Clube { nivel } => {
            let alcancou = e.origem.clube_antes < *nivel && e.clube >= *nivel;
            e.tipo == Tipo::Clube && (*nivel == 0 || alcancou)
        }
        Gatilho::Doador { nivel } => {
            let alcancou = e.antes < *nivel && e.doador >= *nivel;
            e.tipo == Tipo::Doador && (*nivel == 0 || alcancou)
        }
        Gatilho::Roleta { roleta, fatia } => {
            foi(e, Tipo::Roleta, roleta) && (fatia.is_empty() || *fatia == e.texto)
        }
        Gatilho::Enquete { enquete, opcao } => {
            foi(e, Tipo::Enquete, enquete) && (opcao.is_empty() || *opcao == e.texto)
        }
        Gatilho::Batalha { lado } => {
            let ganhou = e.resultado.as_ref().map(|r| r.indice);
            foi(e, Tipo::Batalha, "") && (lado.is_none() || *lado == ganhou)
        }
        Gatilho::Nivel { nivel } => e.tipo == Tipo::Nivel && (*nivel == 0 || *nivel == e.nivel),
        Gatilho::Leilao => foi(e, Tipo::Leilao, ""),
        Gatilho::Maratona => foi(e, Tipo::Maratona, ""),
        Gatilho::Salvar { quando } => {
            let foi_este = e.resultado.as_ref().is_some_and(|r| r.indice == *quando as i32);
            foi(e, Tipo::Salvar, "") && foi_este
        }
        Gatilho::Jogo { qual, resultado } => {
            let ganhou = e.resultado.as_ref().is_some_and(|r| r.indice >= 0);
            foi(e, Tipo::Jogo, qual) && ganhou == (*resultado == FimDeJogo::Venceu)
        }
        // Estes têm contagem própria.
        Gatilho::Curtidas { .. }
        | Gatilho::Relogio { .. }
        | Gatilho::Tecla { .. }
        | Gatilho::Inicio
        | Gatilho::Primeira { .. } => false,
    }
}

/// O texto depois da palavra que pede a leitura; `None` se ela não está lá.
fn depois_do_prefixo<'a>(texto: &'a str, prefixo: &str) -> Option<&'a str> {
    let comeco = texto.get(..prefixo.len())?;
    let resto = &texto[prefixo.len()..];
    let inteiro =
        !prefixo.ends_with(char::is_alphanumeric) || !resto.starts_with(char::is_alphanumeric);
    (comeco.to_lowercase() == prefixo.to_lowercase() && inteiro).then(|| resto.trim())
}

pub mod acoes;
pub mod comunidade;
pub mod contas;
mod pix;
pub mod dinamicas;
mod jogos;
mod leve;
pub mod marcos;
mod minecraft;
pub mod na_conexao;
mod no_voicemod;
mod pedidos;
mod salvar;
mod zerar;
#[cfg(test)]
mod testes;
