//! A página Ações: quando algo acontece, uma lista de coisas a fazer, na hora
//! ou daqui a pouco, e o que se desfaz sozinho.

use std::collections::{HashMap, HashSet};

use serde_json::{Value, json};

use super::{Motor, Parte, Saida, combina};
use crate::alertas::{Alerta, nivel};
use crate::config::{
    Acao, Como, Fazer, FimDeJogo, Gatilho, Modo, NoCombo, NoSalvar, Overlay, Passo, Primeira, Regra,
};
use crate::config::{CenaDoApp, Metodo};
use crate::correio::{Carta, De};
use crate::evento::{Evento, MetaBatida, Resultado, Tipo};
use crate::falas::{limpar_nome, sem_acento};
use crate::obs;

/// Ações esperando a hora; passou disso, as novas se perdem.
const MAX_AGENDA: usize = 300;
/// De quantos presentes de uma vez uma regra "a cada presente" dá conta.
const MAX_DE_UMA_VEZ: u32 = 50;
/// Pessoas lembradas numa live, para "a primeira vez".
const MAX_LEMBRADAS: usize = 20_000;
const HORA_MS: u64 = 3_600_000;

#[derive(Default)]
pub struct Acoes {
    agenda: Vec<Agendada>,
    voltas: Vec<Volta>,
    /// Overlay que uma ação escondeu (`true`) ou mostrou.
    pub ocultos: HashMap<String, bool>,
    /// Links separados abertos: contam como na tela mesmo fora do link único.
    pub abertos: Vec<String>,
    /// A regra e a posição da ação que está rodando.
    pub(super) fazendo: De,
    /// Por que a última ação não deu certo, para o botão Testar dizer.
    problema: Option<String>,
    feitas: u64,
}

struct Agendada {
    quando: u64,
    regra: String,
    passo: usize,
    acao: Acao,
    evento: Evento,
}

/// O que estava antes de uma ação com `volta`.
struct Volta {
    quando: u64,
    chave: String,
    era: Era,
}

pub(super) enum Era {
    Overlay(String, Option<bool>),
    /// A cena de antes e a que a ação pôs: se a pessoa trocou no meio, fica.
    Cena {
        era: String,
        posta: String,
    },
    CenaDoApp {
        era: String,
        posta: String,
    },
    Fonte {
        cena: String,
        fonte: String,
        visivel: bool,
    },
    Pausa,
    Voicemod(super::no_voicemod::Antes),
    SonsDoVoicemod,
}

const PAUSA: &str = "pausa";
const CENA: &str = "cena";
const CENA_DO_APP: &str = "cena do app";

impl Acoes {
    pub fn proximo(&self) -> Option<u64> {
        let agenda = self.agenda.iter().map(|a| a.quando);
        agenda.chain(self.voltas.iter().map(|v| v.quando)).min()
    }

    /// Quem solta ou pausa pelo botão manda mais que a volta marcada.
    pub fn esquecer_pausa(&mut self) {
        self.voltas.retain(|v| v.chave != PAUSA);
    }

    fn espera_volta(&self, chave: &str) -> bool {
        self.voltas.iter().any(|v| v.chave == chave)
    }

    /// Marca a volta. Uma ação repetida estende o tempo e guarda o que havia
    /// antes da primeira; sem tempo, o que ela fez passa a valer.
    pub(super) fn voltar(&mut self, chave: String, segundos: f64, era: Era, agora: u64) {
        let antiga = self.voltas.iter().position(|v| v.chave == chave);
        let antiga = antiga.map(|i| self.voltas.remove(i).era);
        if segundos <= 0.0 {
            return;
        }
        let era = match (antiga, era) {
            (Some(Era::Cena { era, .. }), Era::Cena { posta, .. }) => Era::Cena { era, posta },
            (Some(Era::CenaDoApp { era, .. }), Era::CenaDoApp { posta, .. }) => {
                Era::CenaDoApp { era, posta }
            }
            (Some(Era::Voicemod(antiga)), Era::Voicemod(nova)) => Era::Voicemod(antiga.agora(nova)),
            (Some(antiga), _) => antiga,
            (None, era) => era,
        };
        let quando = agora + ms(segundos);
        self.voltas.push(Volta { quando, chave, era });
    }
}

impl Motor {
    // ---- quando ----

    /// Roda as regras novas que servem.
    pub(super) fn as_que_servem(&mut self, e: &Evento, agora: u64, serve: impl Fn(&Regra) -> bool) {
        for i in 0..self.config.regras.len() {
            let r = &self.config.regras[i];
            if r.nova
                && r.ligada
                && serve(r)
                && self.pode(r.quem, &r.grupos, e)
                && sorte(r.chance)
                && self.pode_disparar(i, e, agora)
            {
                let regra = self.config.regras[i].clone();
                self.rodar(&regra, e, agora);
            }
        }
    }

    pub(super) fn a_live_comecou(&mut self, agora: u64) {
        if std::mem::replace(&mut self.sessao.comecou, true) {
            return;
        }
        self.salvar_sessao = true;
        self.zerar_contadores();
        self.avisar_no_discord(false);
        let e = self.aviso_do_canal("inicio", agora);
        self.as_que_servem(&e, agora, |r| r.gatilho == Gatilho::Inicio);
    }

    /// Acontecimento sem ninguém por trás: tecla, relógio, começo da live.
    fn aviso_do_canal(&mut self, nome: &str, agora: u64) -> Evento {
        Evento {
            id: format!("{nome}-{agora}"),
            tipo: Tipo::Aviso,
            nome: self.config.usuario.clone(),
            quantidade: 1,
            hora: agora,
            ..Default::default()
        }
    }

    /// Regras que rodam a cada presente do combo, e não no fim.
    pub(super) fn a_cada_presente(&mut self, e: &Evento, agora: u64) {
        let um = Evento {
            quantidade: 1,
            soma: 1,
            moedas: e.moedas / u64::from(e.quantidade.max(1)),
            ..e.clone()
        };
        // O preço é o de um; o tamanho do combo é o que já chegou.
        let prova = Evento {
            quantidade: e.quantidade,
            ..um.clone()
        };
        for _ in 0..e.soma.min(MAX_DE_UMA_VEZ) {
            self.as_que_servem(&um, agora, |r| {
                r.combo == NoCombo::Cada && combina(&r.gatilho, &prova)
            });
        }
    }

    pub(super) fn no_fim_do_presente(&mut self, e: &Evento, agora: u64) {
        let primeira = !e.teste && lembrar(&mut self.sessao.presentearam, &e.usuario);
        self.as_que_servem(e, agora, |r| match r.gatilho {
            Gatilho::Primeira { de } => primeira && de == Primeira::Presente,
            _ => r.combo == NoCombo::Fim && combina(&r.gatilho, e),
        });
    }

    /// `true` se o comentário era um comando, que a voz não lê.
    pub(super) fn no_acontecimento(&mut self, e: &Evento, agora: u64) -> bool {
        let comentou = e.tipo == Tipo::Comentario && !e.teste;
        let primeira = comentou && lembrar(&mut self.sessao.comentaram, &e.usuario);
        self.as_que_servem(e, agora, |r| match r.gatilho {
            Gatilho::Primeira { de } => primeira && de == Primeira::Comentario,
            _ => combina(&r.gatilho, e),
        });
        let comando = |r: &Regra| {
            let inteiro =
                matches!(&r.gatilho, Gatilho::Comentario { como, .. } if *como != Como::Contem);
            r.nova && r.ligada && inteiro && combina(&r.gatilho, e)
        };
        self.config.regras.iter().any(comando)
    }

    pub(super) fn pela_tecla(&mut self, id: &str, agora: u64) {
        let e = self.aviso_do_canal("tecla", agora);
        self.as_que_servem(&e, agora, |r| {
            r.id == id && matches!(r.gatilho, Gatilho::Tecla { .. })
        });
    }

    /// Pedida por outro programa, que não precisa de gatilho nenhum.
    pub(super) fn por_fora(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let chave = dados["chave"].as_str().unwrap_or_default();
        if chave.is_empty() || chave != self.config.integra.chave {
            return Err("a chave não confere com a do app".into());
        }
        self.de_outro_programa(dados["id"].as_str().unwrap_or_default(), agora)
    }

    pub(super) fn de_outro_programa(&mut self, id: &str, agora: u64) -> Result<(), String> {
        let mut regras = self.config.regras.iter();
        let regra = regras.find(|r| r.id == id && r.nova);
        let regra = regra.ok_or("essa ação não existe mais")?.clone();
        if !regra.ligada {
            return Err("essa ação está desligada".into());
        }
        let e = self.aviso_do_canal("fora", agora);
        self.tentar(&regra, &e, agora)
    }

    // ---- o quê ----

    /// O botão Testar: sem sorte nem espera, e diz se algo não deu.
    pub(super) fn testar(&mut self, r: &Regra, mut e: Evento, agora: u64) -> Result<(), String> {
        e.teste = true;
        e.hora = agora;
        self.tentar(r, &e, agora)
    }

    /// Roda e diz se alguma ação imediata não deu.
    pub(super) fn tentar(&mut self, r: &Regra, e: &Evento, agora: u64) -> Result<(), String> {
        self.acoes.problema = None;
        self.rodar(r, e, agora);
        self.acoes.problema.take().map_or(Ok(()), Err)
    }

    pub(super) fn rodar(&mut self, regra: &Regra, e: &Evento, agora: u64) {
        let v = json!({"id": regra.id, "nome": regra.nome, "quem": e.nome, "teste": e.teste});
        let aviso = json!({"t": "disparou", "v": v}).to_string();
        self.saidas.push(Saida::Painel(aviso));
        let mut passos: Vec<(usize, &Passo)> = regra.acoes.iter().enumerate().collect();
        if regra.modo == Modo::Sorteia {
            passos = fastrand::choice(passos).into_iter().collect();
        }
        let tem_som = passos
            .iter()
            .any(|(_, p)| matches!(p.acao, Acao::Som { .. }));
        let mut quando = agora;
        for (i, passo) in passos {
            if regra.modo == Modo::Ordem {
                quando += ms(passo.depois).min(HORA_MS);
            }
            let mut acao = passo.acao.clone();
            if let Acao::Alerta { som, .. } = &mut acao
                && tem_som
                && som.is_empty()
            {
                *som = "nenhum".into();
            }
            if quando <= agora {
                self.dar_o_passo(&regra.id, i, &acao, e, agora);
            } else if self.acoes.agenda.len() < MAX_AGENDA {
                self.acoes.agenda.push(Agendada {
                    quando,
                    regra: regra.id.clone(),
                    passo: i,
                    acao,
                    evento: e.clone(),
                });
            }
        }
    }

    pub(super) fn acoes_na_hora(&mut self, agora: u64) {
        // Uma por vez e na ordem do relógio: a ação de uma pode mudar a outra.
        while self.acoes.proximo().is_some_and(|hora| hora <= agora) {
            let volta = primeira(&self.acoes.voltas, |v| v.quando);
            let acao = primeira(&self.acoes.agenda, |a| a.quando);
            match (volta, acao) {
                (Some((i, v)), a) if a.is_none_or(|(_, a)| v <= a) => {
                    let volta = self.acoes.voltas.remove(i);
                    self.desfazer(volta.era);
                }
                (_, Some((i, _))) => {
                    let a = self.acoes.agenda.remove(i);
                    self.dar_o_passo(&a.regra, a.passo, &a.acao, &a.evento, agora);
                }
                _ => break,
            }
        }
    }

    /// Esquece o que falta fazer e devolve tudo ao que era.
    pub(super) fn parar_acoes(&mut self, _agora: u64) {
        self.acoes.agenda.clear();
        for volta in std::mem::take(&mut self.acoes.voltas) {
            self.desfazer(volta.era);
        }
    }

    /// Faz e conta ao painel o que fez, ou por que não deu.
    fn dar_o_passo(&mut self, regra: &str, passo: usize, acao: &Acao, e: &Evento, agora: u64) {
        let antes = self.acoes.problema.take();
        self.acoes.fazendo = Some((regra.to_owned(), passo));
        self.fazer(acao, e, agora);
        self.acoes.fazendo = None;
        let deu = self.acoes.problema.clone();
        let fez = deu.unwrap_or_else(|| self.relatar(acao, e));
        let v = json!({"id": regra, "passo": passo, "fez": fez});
        let aviso = json!({"t": "fez", "v": v}).to_string();
        self.saidas.push(Saida::Painel(aviso));
        self.acoes.problema = antes.or(self.acoes.problema.take());
    }

    fn relatar(&self, acao: &Acao, e: &Evento) -> String {
        let verbo = |fazer: &Fazer| match fazer {
            Fazer::Esconde => "Escondeu",
            Fazer::Alterna => "Alternou",
            _ => "Mostrou",
        };
        let volta = |s: &f64| match *s {
            s if s > 0.0 => format!(", volta em {s} s"),
            _ => String::new(),
        };
        match acao {
            Acao::Alerta { .. } if self.fila.pausada => "Guardou um alerta na fila".into(),
            Acao::Alerta { .. } => "Mostrou um alerta".into(),
            Acao::Som { .. } => "Tocou um som".into(),
            Acao::Voz { .. } if !self.config.voz.ligada || self.muda => {
                "A voz está calada, nada foi falado".into()
            }
            Acao::Voz { texto } => format!("Falou: {}", self.preencher(texto, e)),
            Acao::Tecla {
                tecla, vezes: 1, ..
            } => format!("Apertou {tecla}"),
            Acao::Tecla { tecla, vezes, .. } => format!("Apertou {tecla} {vezes} vezes"),
            Acao::Tempo { segundos: s } if *s < 0 => format!("Tirou {} s da maratona", -s),
            Acao::Tempo { segundos } => format!("Somou {segundos} s na maratona"),
            Acao::Chuva { pontos, vagas, .. } => {
                format!("Chuva: {pontos} pontos para {vagas} pessoas")
            }
            Acao::Cena { cena, volta: v } => {
                let mut cenas = self.config.cenas.iter();
                let nome = cenas.find(|c| c.id == *cena).map(|c| &c.nome);
                format!("Mudou para a cena {}{}", nome.unwrap_or(cena), volta(v))
            }
            Acao::Pedido { .. } => "Mandou o pedido ao outro programa".into(),
            Acao::Livepix { .. } => super::pix::relatar(acao).unwrap_or_default(),
            Acao::MusicaPausar => "Pausou ou voltou a música".into(),
            Acao::MusicaProxima => "Pulou a música".into(),
            Acao::Jogo { .. } => "Abriu o jogo".into(),
            Acao::Minecraft { .. } => "Mandou para o Minecraft".into(),
            Acao::Voicemod {
                fazer,
                qual,
                volta: v,
            } => {
                format!("{}{}", self.relatar_voicemod(*fazer, qual), volta(v))
            }
            Acao::Roleta { .. } => "Girou a roleta".into(),
            Acao::RoletaZerar { .. } => "A roleta voltou ao começo".into(),
            Acao::Batalha => "Começou a batalha".into(),
            Acao::BatalhaFim => "Encerrou a batalha".into(),
            Acao::BatalhaSomar { quanto, .. } => format!("{quanto:+} pontos na batalha"),
            Acao::BatalhaTempo { segundos } => format!("{segundos:+} s na batalha"),
            Acao::MaratonaDobro { segundos } => format!("Tempo em dobro por {segundos} s"),
            Acao::Enquete { .. } => "Abriu a enquete".into(),
            Acao::EnqueteFim => "Encerrou a enquete".into(),
            Acao::Leilao { .. } => "Abriu o leilão".into(),
            Acao::LeilaoFim => "Encerrou o leilão".into(),
            Acao::LeilaoTempo { segundos } => format!("{segundos:+} s no leilão"),
            Acao::Pontos { .. } if e.teste => "No teste, ninguém ganha pontos".into(),
            Acao::Pontos { quantos } => format!("Deu {quantos} pontos para {}", e.nome),
            Acao::Overlay {
                overlay,
                fazer,
                volta: v,
            } => {
                let o = self.config.overlays.iter().find(|o| o.id == *overlay);
                let nome = o.map_or("o overlay", |o| &o.nome);
                format!("{} {nome}{}", verbo(fazer), volta(v))
            }
            Acao::Obs {
                fazer: Fazer::Cena,
                cena,
                volta: v,
                ..
            } => format!("OBS foi para {cena}{}", volta(v)),
            Acao::Obs {
                fazer: Fazer::Replay,
                ..
            } => "Pediu ao OBS para salvar o replay".into(),
            Acao::Obs {
                fazer: Fazer::Gravar,
                ..
            } => "Começou ou parou a gravação do OBS".into(),
            Acao::Obs {
                fazer: Fazer::Mudo,
                fonte,
                ..
            } => format!("Ligou ou desligou o som de {fonte} no OBS"),
            Acao::Obs {
                fazer,
                fonte,
                volta: v,
                ..
            } => format!("{} {fonte} no OBS{}", verbo(fazer), volta(v)),
            Acao::Placar { quanto, .. } => format!("Placar {quanto:+}"),
            Acao::Zerar { overlay } => {
                let mut overlays = self.config.overlays.iter();
                let nome = overlays.find(|o| o.id == *overlay).map(|o| &o.nome);
                format!("Zerou {}", nome.unwrap_or(overlay))
            }
            Acao::Contador { contador, .. } => {
                let mut contadores = self.config.contadores.iter();
                match contadores.find(|c| c.id == *contador) {
                    Some(c) => format!("{} foi para {}", c.nome, c.valor),
                    None => String::new(),
                }
            }
            Acao::Pausar { segundos } if *segundos > 0.0 => {
                format!("Segurou os alertas por {segundos} s")
            }
            Acao::Pausar { .. } => "Segurou os alertas".into(),
        }
    }

    pub(super) fn nao_deu(&mut self, motivo: impl Into<String>) {
        self.acoes.problema.get_or_insert(motivo.into());
    }

    pub(super) fn fazer(&mut self, acao: &Acao, e: &Evento, agora: u64) {
        match acao {
            Acao::Alerta { .. } if self.sem_alerta(e.tipo) => {}
            Acao::Som { .. } if self.sem_som(e.tipo) => {}
            Acao::Alerta { .. } => self.alertar(acao, e, agora),
            Acao::Som { som, volume } => {
                self.tocar(som, self.volume_do_som(som, *volume), None);
            }
            Acao::Voz { texto } => {
                let limpo = Evento {
                    nome: limpar_nome(&e.nome, &self.config.voz),
                    ..e.clone()
                };
                self.falar(self.preencher(texto, &limpo), e, agora);
            }
            Acao::Tecla { tecla, ms, vezes } => {
                if !self.config.teclas.ligadas {
                    self.nao_deu(
                        "Nada foi apertado: ligue \"Deixar o app apertar teclas\" nesta ação.",
                    );
                } else if self.chama_regra(tecla) {
                    self.nao_deu(format!(
                        "{tecla} também dispara uma regra, e as duas ficariam se chamando."
                    ));
                } else {
                    self.saidas.push(Saida::Tecla {
                        tecla: tecla.clone(),
                        ms: (*ms).clamp(20, 10_000),
                        vezes: (*vezes).clamp(1, 50),
                    });
                }
            }
            Acao::Tempo { segundos } => self.somar_tempo(e, *segundos, true, agora),
            Acao::Chuva { .. }
            | Acao::MusicaPausar
            | Acao::MusicaProxima
            | Acao::Jogo { .. }
            | Acao::Roleta { .. }
            | Acao::RoletaZerar { .. }
            | Acao::Batalha
            | Acao::BatalhaFim
            | Acao::BatalhaSomar { .. }
            | Acao::BatalhaTempo { .. }
            | Acao::MaratonaDobro { .. }
            | Acao::Enquete { .. }
            | Acao::EnqueteFim
            | Acao::Leilao { .. }
            | Acao::LeilaoFim
            | Acao::LeilaoTempo { .. } => {
                // Na regra e no painel, a mesma ação com os mesmos campos.
                let mut dados = json!(acao);
                let nome = dados["tipo"].as_str().unwrap_or_default().to_owned();
                dados["quem"] = json!(e.nome);
                dados["usuario"] = json!(e.usuario);
                dados["foto"] = json!(e.foto);
                dados["teste"] = json!(e.teste);
                if let Err(erro) = self.acao(&nome, &dados, agora) {
                    self.nao_deu(erro);
                }
            }
            Acao::Pontos { quantos } => {
                if !e.teste {
                    self.ganhar(e, *quantos, "ação", agora);
                }
            }
            Acao::Overlay {
                overlay,
                fazer,
                volta,
            } => self.mexer_no_overlay(overlay, *fazer, *volta, agora),
            Acao::Obs {
                fazer: Fazer::Cena,
                cena,
                volta,
                ..
            } => self.trocar_cena(cena, *volta, agora),
            Acao::Obs {
                fazer: fazer @ (Fazer::Replay | Fazer::Gravar | Fazer::Mudo),
                fonte,
                ..
            } => {
                if !self.sem_obs() {
                    let pedido = match fazer {
                        Fazer::Replay => obs::Pedido::Replay,
                        Fazer::Gravar => obs::Pedido::Gravar,
                        _ => obs::Pedido::Mudo(fonte.clone()),
                    };
                    self.saidas.push(Saida::Obs(pedido));
                }
            }
            Acao::Voicemod { fazer, qual, volta } => {
                if let Err(erro) = self.no_voicemod(*fazer, qual, *volta, agora) {
                    self.nao_deu(format!("Não foi ao Voicemod: {erro}"));
                }
            }
            Acao::Livepix { fazer } => {
                if let Err(erro) = self.no_livepix(*fazer) {
                    self.nao_deu(format!("Não foi ao LivePix: {erro}"));
                }
            }
            Acao::Minecraft { comando } => self.mandar_no_minecraft(comando, e),
            Acao::Cena { cena, volta } => self.visitar_cena(cena, *volta, agora),
            Acao::Pedido {
                metodo,
                endereco,
                corpo,
            } => self.mandar_carta(*metodo, endereco, corpo, e),
            Acao::Obs {
                fazer,
                cena,
                fonte,
                volta,
            } => self.mexer_na_fonte(cena, fonte, *fazer, *volta, agora),
            Acao::Placar { quanto, overlay } => {
                let dados = json!({"quanto": quanto, "id": overlay});
                if let Err(erro) = self.acao("placar", &dados, agora) {
                    self.nao_deu(erro);
                }
            }
            Acao::Zerar { overlay } => {
                if let Err(erro) = self.zerar_overlay(overlay, agora) {
                    self.nao_deu(erro);
                }
            }
            Acao::Contador { contador, quanto } => {
                let dados = json!({"id": contador, "quanto": quanto});
                if let Err(erro) = self.contador(&dados) {
                    self.nao_deu(erro);
                }
            }
            Acao::Pausar { segundos } => {
                if !self.fila.pausada || self.acoes.espera_volta(PAUSA) {
                    self.fila.pausada = true;
                    self.acoes
                        .voltar(PAUSA.into(), *segundos, Era::Pausa, agora);
                    self.sujar(Parte::Fila);
                }
            }
        }
    }

    /// Alerta de uma ação: um só dele, que não se junta ao combo.
    fn alertar(&mut self, acao: &Acao, e: &Evento, agora: u64) {
        let Acao::Alerta {
            tamanho,
            estilo,
            texto,
            segundos,
            overlay,
            imagem,
            opcoes,
            som,
        } = acao
        else {
            return;
        };
        self.acoes.feitas += 1;
        let id = format!("acao-{}-{}", self.acoes.feitas, e.id);
        // Tecla de atalho ou outro programa: foi a pessoa que mandou, e não a live.
        let na_hora =
            e.tipo == Tipo::Aviso && ["tecla-", "fora-"].iter().any(|p| e.id.starts_with(p));
        let alerta = Alerta {
            combo: id.clone(),
            regra: id.clone(),
            id,
            tamanho: *tamanho,
            estilo: estilo.clone(),
            nivel: nivel(e.moedas),
            overlay: overlay.clone(),
            imagem_propria: imagem.clone(),
            opcoes: opcoes.clone(),
            tipo: e.tipo,
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            presente: e.presente.clone(),
            imagem: e.imagem.clone(),
            quantidade: e.quantidade,
            moedas: e.moedas,
            texto: self.preencher(texto, e),
            duracao: u64::from((*segundos).clamp(1, 60)) * 1_000,
            volume: self.volume_do_som(som, 80),
            som: if som == "cena" {
                String::new()
            } else {
                som.clone()
            },
            falta_tocar: true,
            na_hora,
            teste: e.teste,
            ..Default::default()
        };
        self.por_na_fila(alerta, agora);
    }

    /// Apertar a tecla de atalho de uma regra dispararia essa regra.
    fn chama_regra(&self, tecla: &str) -> bool {
        let igual = |a: &str| {
            let partes = |t: &str| -> HashSet<String> {
                t.split('+').map(|p| p.trim().to_lowercase()).collect()
            };
            partes(a) == partes(tecla)
        };
        self.config.regras.iter().any(|r| {
            matches!(&r.gatilho, Gatilho::Tecla { tecla } if r.nova && r.ligada && igual(tecla))
        })
    }

    // ---- overlays ----

    /// Aparece no link único: o que a pessoa escolheu ou o que uma ação mudou.
    pub fn no_link_unico(&self, o: &Overlay) -> bool {
        o.na_tela || (self.mexido(&o.id) && !self.revezando(&o.id))
    }

    /// Uma ação mostrou ou escondeu.
    pub fn mexido(&self, id: &str) -> bool {
        self.acoes.ocultos.contains_key(id)
    }

    /// Está dentro de um que reveza, e esse está à vista em algum link.
    fn revezando(&self, id: &str) -> bool {
        let quem = self.config.overlays.iter().filter(|r| r.leva(id));
        quem.filter(|r| !self.escondido(&r.id)).any(|r| {
            let aberto = self.acoes.abertos.contains(&r.id);
            r.na_tela || aberto || self.nas_cenas_abertas(&r.id)
        })
    }

    pub fn escondido(&self, id: &str) -> bool {
        self.acoes.ocultos.get(id) == Some(&true)
    }

    pub fn links_abertos(&mut self, abertos: Vec<String>) {
        self.acoes.abertos = abertos;
    }

    /// Ligar ou desligar no painel vale mais que a última ação.
    pub(super) fn soltar_overlays(&mut self, antes: &[Overlay]) {
        let mudou = |id: &String| {
            let de = |l: &[Overlay]| l.iter().find(|o| o.id == *id).map(|o| o.na_tela);
            !antes.is_empty() && de(antes) != de(&self.config.overlays)
        };
        let quantos = self.acoes.ocultos.len();
        self.acoes.ocultos.retain(|id, _| !mudou(id));
        if self.acoes.ocultos.len() != quantos {
            self.sujar(Parte::Ocultos);
        }
    }

    fn mexer_no_overlay(&mut self, id: &str, fazer: Fazer, volta: f64, agora: u64) {
        let Some(o) = self.config.overlays.iter().find(|o| o.id == id) else {
            return self.nao_deu("Esse overlay não existe mais.");
        };
        let era = self.acoes.ocultos.get(id).copied();
        let visivel = match era {
            Some(oculto) => !oculto,
            None => {
                let aberto = self.acoes.abertos.iter().any(|a| a == id);
                o.na_tela || aberto || self.nas_cenas_abertas(id) || self.revezando(id)
            }
        };
        let mostrar = match fazer {
            Fazer::Esconde => false,
            Fazer::Alterna => !visivel,
            _ => true,
        };
        let chave = format!("overlay {id}");
        if mostrar == visivel && !self.acoes.espera_volta(&chave) {
            return;
        }
        self.acoes
            .voltar(chave, volta, Era::Overlay(id.into(), era), agora);
        self.acoes.ocultos.insert(id.into(), !mostrar);
        self.overlays_mudaram();
    }

    /// O link único pode passar a desenhar um overlay que não desenhava, e o
    /// aviso da configuração é quem refaz as listas.
    fn overlays_mudaram(&mut self) {
        self.sujar(Parte::Ocultos);
        self.saidas.push(Saida::Listar);
    }

    // ---- OBS ----

    pub fn obs_mudou(&mut self, mut situacao: obs::Situacao) {
        // Com o OBS ligado, a mensagem é sobre um pedido só: vira um aviso.
        if situacao.estado == obs::Estado::Ligado && !situacao.mensagem.is_empty() {
            let v = std::mem::take(&mut situacao.mensagem);
            let aviso = json!({"t": "aviso", "v": v}).to_string();
            self.saidas.push(Saida::Painel(aviso));
        }
        if self.obs.cena != situacao.cena {
            self.seguir_o_obs(&situacao.cena);
        }
        self.obs = situacao;
        self.sujar(Parte::Obs);
    }

    /// Um botão da página Integrações, que diz na hora se não deu.
    pub(super) fn fazer_no_obs(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let mut acao = dados.clone();
        acao["tipo"] = json!("obs");
        let acao: Acao = serde_json::from_value(acao).map_err(|e| e.to_string())?;
        self.acoes.problema = None;
        self.fazer(&acao, &pessoa_de_teste(agora), agora);
        self.acoes.problema.take().map_or(Ok(()), Err)
    }

    pub(super) fn criar_no_obs(&mut self, dados: &Value) -> Result<(), String> {
        if !self.obs_ligado() {
            return Err("o OBS não está ligado ao app".into());
        }
        let texto = |campo: &str| dados[campo].as_str().unwrap_or_default().trim();
        let (link, nome) = (texto("link"), texto("nome"));
        let conhecido = |inicio: &str| link.strip_prefix(inicio).is_some_and(so_id);
        if link != "tela" && !conhecido("o/") && !conhecido("cena/") {
            return Err("esse link não é do app".into());
        }
        if nome.is_empty() {
            return Err("falta o nome da fonte".into());
        }
        let medida = |campo: &str, padrao| {
            let v = dados[campo].as_u64().unwrap_or(padrao);
            v.clamp(16, 8_192) as u32
        };
        self.saidas
            .push(Saida::Obs(obs::Pedido::Criar(obs::Navegador {
                nome: nome.chars().take(80).collect(),
                endereco: format!("http://127.0.0.1:{}/{link}", crate::servidor::PORTA),
                largura: medida("largura", 1_080),
                altura: medida("altura", 1_920),
            })));
        Ok(())
    }

    fn seguir_o_obs(&mut self, no_ar: &str) {
        let mut cenas = self.config.cenas.iter();
        if let Some(c) = cenas.find(|c| !no_ar.is_empty() && c.obs == no_ar) {
            let id = c.id.clone();
            let _ = self.mudar_cena(&id);
        }
    }

    // ---- cenas do app ----

    pub(super) fn mudar_cena(&mut self, id: &str) -> Result<(), String> {
        if !self.config.cenas.iter().any(|c| c.id == id) {
            return Err("essa cena não existe mais".into());
        }
        if self.sessao.cena != id {
            id.clone_into(&mut self.sessao.cena);
            self.salvar_sessao = true;
            self.sujar(Parte::Cena);
            self.saidas.push(Saida::Listar);
        }
        Ok(())
    }

    /// Muda de cena por uma ação, que pode marcar a volta.
    fn visitar_cena(&mut self, id: &str, volta: f64, agora: u64) {
        let era = self.cena_agora().map(|c| c.id.clone()).unwrap_or_default();
        if era == id && !self.acoes.espera_volta(CENA_DO_APP) {
            return;
        }
        match self.mudar_cena(id) {
            Ok(()) => {
                let posta = id.into();
                let era = Era::CenaDoApp { era, posta };
                self.acoes.voltar(CENA_DO_APP.into(), volta, era, agora);
            }
            Err(erro) => self.nao_deu(erro),
        }
    }

    /// Um overlay solto só existe nas cenas, e o link delas também o mostra.
    fn nas_cenas_abertas(&self, id: &str) -> bool {
        let abertas = self.acoes.abertos.iter();
        let mut cenas = abertas.filter_map(|link| self.cena_do_link(link));
        cenas.any(|c| c.camadas.iter().any(|x| x.mostra && x.overlay == id))
    }

    /// A que está valendo; sem escolha, ou se foi apagada, a primeira.
    pub fn cena_agora(&self) -> Option<&CenaDoApp> {
        let cenas = &self.config.cenas;
        let escolhida = cenas.iter().find(|c| c.id == self.sessao.cena);
        escolhida.or(cenas.first())
    }

    /// Cena de um link como `cena/{id}` ou `cena/agora`.
    pub fn cena_do_link(&self, link: &str) -> Option<&CenaDoApp> {
        match link.strip_prefix("cena/")? {
            "agora" => self.cena_agora(),
            id => self.config.cenas.iter().find(|c| c.id == id),
        }
    }

    // ---- outros programas ----

    pub(super) fn avisar_no_discord(&mut self, teste: bool) -> bool {
        let d = &self.config.discord;
        if d.endereco.is_empty() || !(d.ligado || teste) {
            return false;
        }
        let texto = super::trocar_campos(&d.texto, |campo| match campo {
            "usuario" => Some(format!("@{}", self.config.usuario)),
            "link" => Some(format!(
                "https://www.tiktok.com/@{}/live",
                self.config.usuario
            )),
            _ => None,
        });
        self.saidas.push(Saida::Carta(Carta {
            metodo: Metodo::Post,
            endereco: d.endereco.clone(),
            corpo: json!({"content": texto}).to_string(),
            de: None,
        }));
        true
    }

    /// O outro programa não atendeu, minutos ou segundos depois da ação.
    pub fn carta_voltou(&mut self, de: De, erro: &str) {
        let v = match de {
            Some((regra, passo)) => {
                json!({"t": "fez", "v": {"id": regra, "passo": passo, "fez": format!("Pedido não foi: {erro}")}})
            }
            None => json!({"t": "aviso", "v": format!("O aviso do Discord não foi: {erro}")}),
        };
        self.saidas.push(Saida::Painel(v.to_string()));
    }

    fn mandar_carta(&mut self, metodo: Metodo, endereco: &str, corpo: &str, e: &Evento) {
        let no_endereco = |v: String| super::comunidade::no_endereco(&v);
        // O texto entra no meio das aspas que a pessoa já escreveu.
        let no_json = |v: String| {
            let v = Value::from(v).to_string();
            v[1..v.len() - 1].to_owned()
        };
        let endereco = self.preencher_com(endereco.trim(), e, no_endereco);
        if !endereco.starts_with("http://") && !endereco.starts_with("https://") {
            return self.nao_deu("O endereço precisa começar com http:// ou https://");
        }
        let corpo = match metodo {
            Metodo::Get => String::new(),
            Metodo::Post => self.preencher_com(corpo, e, no_json),
        };
        let de = self.acoes.fazendo.clone();
        self.saidas.push(Saida::Carta(Carta {
            metodo,
            endereco,
            corpo,
            de,
        }));
    }

    pub fn obs_ligado(&self) -> bool {
        self.obs.estado == obs::Estado::Ligado
    }

    fn sem_obs(&mut self) -> bool {
        if !self.obs_ligado() {
            self.nao_deu("O OBS não está ligado ao app.");
        }
        !self.obs_ligado()
    }

    fn trocar_cena(&mut self, cena: &str, volta: f64, agora: u64) {
        if self.sem_obs() {
            return;
        }
        if !self.obs.cenas.iter().any(|c| c.nome == cena) {
            return self.nao_deu(format!("O OBS não tem uma cena chamada \"{cena}\"."));
        }
        if self.obs.cena == cena && !self.acoes.espera_volta(CENA) {
            return;
        }
        let era = Era::Cena {
            era: self.obs.cena.clone(),
            posta: cena.into(),
        };
        self.acoes.voltar(CENA.into(), volta, era, agora);
        self.por_cena(cena.into());
    }

    fn por_cena(&mut self, cena: String) {
        if self.obs.cena != cena {
            self.obs.cena.clone_from(&cena);
            self.seguir_o_obs(&cena);
            self.sujar(Parte::Obs);
            self.saidas.push(Saida::Obs(obs::Pedido::Cena(cena)));
        }
    }

    /// Sem a cena, vale para todas as que têm a fonte.
    fn mexer_na_fonte(&mut self, cena: &str, fonte: &str, fazer: Fazer, volta: f64, agora: u64) {
        if self.sem_obs() {
            return;
        }
        let mut onde: Vec<(String, bool)> = Vec::new();
        for c in &self.obs.cenas {
            let f = c.fontes.iter().find(|f| f.nome == fonte);
            if let Some(f) = f.filter(|_| cena.is_empty() || c.nome == cena) {
                onde.push((c.nome.clone(), f.visivel));
            }
        }
        // Alternar segue a cena no ar, para todas ficarem iguais.
        let no_ar = onde.iter().find(|(c, _)| *c == self.obs.cena);
        let Some(&(_, visivel)) = no_ar.or(onde.first()) else {
            return self.nao_deu(format!("Não achei a fonte \"{fonte}\" no OBS."));
        };
        let mostrar = match fazer {
            Fazer::Esconde => false,
            Fazer::Alterna => !visivel,
            _ => true,
        };
        for (cena, visivel) in onde {
            self.por_na_cena(cena, fonte, visivel, mostrar, volta, agora);
        }
    }

    fn por_na_cena(
        &mut self,
        cena: String,
        fonte: &str,
        visivel: bool,
        mostrar: bool,
        volta: f64,
        agora: u64,
    ) {
        let chave = format!("fonte {cena}\n{fonte}");
        if mostrar == visivel && !self.acoes.espera_volta(&chave) {
            return;
        }
        let era = Era::Fonte {
            cena: cena.clone(),
            fonte: fonte.into(),
            visivel,
        };
        self.acoes.voltar(chave, volta, era, agora);
        self.por_fonte(&cena, fonte, mostrar);
    }

    fn por_fonte(&mut self, cena: &str, fonte: &str, visivel: bool) {
        let Some(f) = self.obs.fonte(cena, fonte) else {
            return;
        };
        if f.visivel != visivel {
            f.visivel = visivel;
            let id = f.id;
            let cena = cena.to_owned();
            let pedido = obs::Pedido::Fonte { cena, id, visivel };
            self.saidas.push(Saida::Obs(pedido));
        }
    }

    fn desfazer(&mut self, era: Era) {
        match era {
            Era::Overlay(id, era) => {
                match era {
                    Some(era) => self.acoes.ocultos.insert(id, era),
                    None => self.acoes.ocultos.remove(&id),
                };
                self.overlays_mudaram();
            }
            Era::Voicemod(antes) => self.voltar_a_voz(&antes),
            Era::SonsDoVoicemod => self.parar_o_voicemod(),
            Era::Cena { era, posta } => {
                if self.obs_ligado() && self.obs.cena == posta {
                    self.por_cena(era);
                }
            }
            Era::CenaDoApp { era, posta } => {
                if self.sessao.cena == posta {
                    let _ = self.mudar_cena(&era);
                }
            }
            Era::Fonte {
                cena,
                fonte,
                visivel,
            } => {
                if self.obs_ligado() {
                    self.por_fonte(&cena, &fonte, visivel);
                }
            }
            Era::Pausa => {
                self.fila.pausada = false;
                self.sujar(Parte::Fila);
            }
        }
    }
}

fn so_id(id: &str) -> bool {
    let certo = |c: char| c.is_ascii_alphanumeric() || c == '-';
    !id.is_empty() && id.chars().all(certo)
}

fn texto_ou(texto: &str, outro: &str) -> String {
    if texto.is_empty() { outro } else { texto }.to_owned()
}

fn resultado(id: &str, indice: i32) -> Resultado {
    Resultado {
        id: id.to_owned(),
        indice,
    }
}

/// Quem aparece nos botões de testar.
pub fn pessoa_de_teste(agora: u64) -> Evento {
    Evento {
        id: format!("teste-{agora}"),
        tipo: Tipo::Aviso,
        nome: "Nina".into(),
        usuario: "teste-nina".into(),
        foto: Some("/avatares/nina.svg".into()),
        quantidade: 1,
        soma: 1,
        teste: true,
        r#final: true,
        ..Default::default()
    }
}

/// O acontecimento de mentira do botão Testar, do jeito que a regra espera.
pub fn exemplo(regra: &Regra, agora: u64) -> Evento {
    let mut e = pessoa_de_teste(agora);
    let presente = |e: &mut Evento, nome: &str| {
        e.tipo = Tipo::Presente;
        e.presente = if nome.trim().is_empty() { "Rose" } else { nome }.into();
    };
    match &regra.gatilho {
        Gatilho::Presente {
            presente: nome,
            min_quantidade,
            ..
        } => {
            presente(&mut e, nome);
            if regra.combo == NoCombo::Fim {
                e.quantidade = (*min_quantidade).max(1);
            }
        }
        Gatilho::Primeira {
            de: Primeira::Presente,
        } => presente(&mut e, ""),
        Gatilho::Primeira {
            de: Primeira::Comentario,
        } => {
            e.tipo = Tipo::Comentario;
            e.texto = "oi, cheguei agora".into();
        }
        Gatilho::Comentario { texto, .. } => {
            e.tipo = Tipo::Comentario;
            e.texto.clone_from(texto);
        }
        Gatilho::Seguir => e.tipo = Tipo::Seguir,
        Gatilho::Compartilhar => e.tipo = Tipo::Compartilhar,
        Gatilho::Entrar => e.tipo = Tipo::Entrar,
        Gatilho::Assinar => e.tipo = Tipo::Assinar,
        Gatilho::Pix { de, min } => super::pix::exemplo(*de, *min, &mut e),
        Gatilho::Curtidas { cada } => {
            e.tipo = Tipo::Curtidas;
            e.quantidade = (*cada).clamp(1, u64::from(u32::MAX)) as u32;
        }
        Gatilho::Clube { nivel } => {
            e.tipo = Tipo::Clube;
            e.clube = (*nivel).max(1);
        }
        Gatilho::Doador { nivel } => {
            e.tipo = Tipo::Doador;
            e.doador = (*nivel).max(1);
            e.antes = e.doador - 1;
        }
        Gatilho::Meta { meta, quando } => {
            e.tipo = Tipo::Meta;
            e.meta = Some(MetaBatida {
                id: meta.clone(),
                nome: "Meta de teste".into(),
                alvo: 1_000,
                vezes: 1,
                quando: *quando,
            });
        }
        Gatilho::Roleta { roleta, fatia } => {
            e.tipo = Tipo::Roleta;
            e.texto = texto_ou(fatia, "Dançar");
            e.resultado = Some(resultado(roleta, 0));
        }
        Gatilho::Enquete { enquete, opcao } => {
            e.tipo = Tipo::Enquete;
            e.texto = texto_ou(opcao, "Sim");
            e.resultado = Some(resultado(enquete, 0));
        }
        Gatilho::Batalha { lado } => {
            e.tipo = Tipo::Batalha;
            e.texto = format!("{} venceu", e.nome);
            e.resultado = Some(resultado("", lado.unwrap_or(0)));
        }
        Gatilho::Nivel { nivel } => {
            e.tipo = Tipo::Nivel;
            e.nivel = (*nivel).max(2);
        }
        Gatilho::Leilao => {
            e.tipo = Tipo::Leilao;
            e.texto = "Item de teste".into();
        }
        Gatilho::Jogo {
            qual,
            resultado: fim,
        } => {
            e.tipo = Tipo::Jogo;
            let ganhou = *fim == FimDeJogo::Venceu;
            e.texto = if ganhou { "Abacate" } else { "10 flexões" }.into();
            e.resultado = Some(resultado(qual, if ganhou { 0 } else { -1 }));
        }
        Gatilho::Salvar { quando } => {
            e.tipo = Tipo::Salvar;
            e.texto = match quando {
                NoSalvar::Zerou => "Ninguém salvou",
                NoSalvar::Salvou => "Salvou",
                NoSalvar::Pediu => "Mandou zerar",
                NoSalvar::Segurou => "O que estava guardado segurou",
            }
            .into();
            e.resultado = Some(resultado("", *quando as i32));
        }
        Gatilho::Maratona => {
            e.tipo = Tipo::Maratona;
            e.texto = "O tempo acabou".into();
        }
        Gatilho::Relogio { .. } | Gatilho::Tecla { .. } | Gatilho::Inicio => {}
    }
    e
}

/// Índice e hora do primeiro a vencer; no empate, o que entrou antes.
fn primeira<T>(lista: &[T], hora: impl Fn(&T) -> u64) -> Option<(usize, u64)> {
    let horas = lista.iter().map(hora).enumerate();
    horas.min_by_key(|(_, hora)| *hora)
}

fn ms(segundos: f64) -> u64 {
    (segundos.max(0.0) * 1_000.0) as u64
}

pub fn sorte(chance: u8) -> bool {
    chance >= 100 || fastrand::u8(0..100) < chance
}

/// Milissegundos até o relógio tocar de novo.
pub fn intervalo(minutos: u32, ate: u32) -> u64 {
    let menor = u64::from(minutos.max(1)) * 60_000;
    fastrand::u64(menor..=menor.max(u64::from(ate) * 60_000))
}

/// `true` na primeira vez da pessoa.
fn lembrar(lista: &mut HashSet<String>, usuario: &str) -> bool {
    !usuario.is_empty() && lista.len() < MAX_LEMBRADAS && lista.insert(usuario.to_owned())
}

/// Compara sem maiúscula nem acento, e só com palavras inteiras.
pub fn diz(comentario: &str, como: Como, procurado: &str) -> bool {
    let simples = |t: &str| -> String { t.trim().to_lowercase().chars().map(sem_acento).collect() };
    let (texto, procurado) = (simples(comentario), simples(procurado));
    if procurado.is_empty() {
        return false;
    }
    let inteira = |inicio: usize| {
        let fim = inicio + procurado.len();
        let letra = |c: Option<char>| c.is_some_and(char::is_alphanumeric);
        let gruda_antes = letra(procurado.chars().next()) && letra(texto[..inicio].chars().last());
        let gruda_depois = letra(procurado.chars().last()) && letra(texto[fim..].chars().next());
        !gruda_antes && !gruda_depois
    };
    match como {
        Como::Igual => texto == procurado,
        Como::Comeca => texto.starts_with(&procurado) && inteira(0),
        Como::Contem => texto.match_indices(&procurado).any(|(i, _)| inteira(i)),
    }
}
