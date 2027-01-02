//! Roletas, batalha, maratona, enquete, leilão e o Reset ou Salvar.

use std::collections::{HashMap, VecDeque};

use serde_json::{Value, json};

use super::salvar::{Disputa, Fato, Quem, Regras};
use super::{Motor, Parte, Saida, mesmo_presente};
use crate::config::{ContaDaBatalha, ContaDoLeilao, Enquete, Leilao, ModoBatalha, Roleta, Time, Voto};
use crate::evento::{Evento, Resultado, Tipo};
use crate::sessao::{Colocado, Ranking};

const MOSTRAR_RESULTADO_MS: u64 = 6_000;
/// O anúncio aparece um pouco depois de a roleta parar, e sai com calma.
const ENTRADA_DO_ANUNCIO_MS: u64 = 1_300;
/// Vale também para um presente em combo não travar a roleta por minutos.
const MAX_GIROS: usize = 50;
const MAX_SAIU: usize = 10;
const ENTRE_RODADAS_MS: u64 = 6_000;
const EMPATE: i32 = -1;
/// A rodada sem tempo marcado: só acaba quando a pessoa manda.
const SEM_FIM: u64 = u64::MAX;
/// Quanta gente cabe na tabela de vitórias, e quantas vitórias dá para desfazer.
const MAX_TABELA: usize = 500;
const MAX_DADAS: usize = 100;

/// Quem pediu o giro ou ganhou a disputa.
#[derive(Clone, Default)]
struct Autor {
    usuario: String,
    nome: String,
    foto: Option<String>,
    teste: bool,
}

impl From<&Evento> for Autor {
    fn from(e: &Evento) -> Self {
        Self {
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            teste: e.teste,
        }
    }
}

impl From<&Colocado> for Autor {
    fn from(c: &Colocado) -> Self {
        Self {
            usuario: c.usuario.clone(),
            nome: c.nome.clone(),
            foto: c.foto.clone(),
            teste: de_teste(&c.usuario),
        }
    }
}

fn de_teste(usuario: &str) -> bool {
    usuario.starts_with("teste-")
}

#[derive(Default)]
struct Girando {
    /// Número do giro; muda a cada um para a página saber que é outro.
    giro: u64,
    indice: usize,
    quem: Autor,
    inicio: u64,
    fim: u64,
    /// Quanto o resultado fica na tela antes do próximo da fila.
    mostrar: u64,
    /// Falta contar o resultado.
    avisar: bool,
    fila: VecDeque<Autor>,
    /// Fatias que já saíram, quando a roleta tira cada uma.
    fora: Vec<usize>,
    saiu: VecDeque<Value>,
}

impl Girando {
    fn livre(&self) -> u64 {
        match self.fim {
            0 => 0,
            fim => fim + self.mostrar,
        }
    }
}

#[derive(Default)]
pub(super) struct Batalha {
    ativa: bool,
    inicio: u64,
    pub(super) fim: u64,
    /// Lados na tela: os times, ou os dois maiores apoiadores da rodada.
    pub(super) lados: Vec<Colocado>,
    /// Todos que apoiaram nesta rodada e na batalha inteira.
    rodada_atual: Ranking,
    geral: Ranking,
    /// Como `geral` estava quando a rodada começou, para dar para anular.
    geral_antes: Ranking,
    /// Número desta batalha, para saber de qual é cada vitória dada.
    numero: u64,
    rodada: u32,
    /// Hora da próxima rodada, durante a pausa.
    pub(super) proxima: Option<u64>,
    /// Hora em que a pessoa pausou: o tempo não anda e os presentes não contam.
    pausou: Option<u64>,
    desempatando: bool,
    /// O tempo em dobro já foi anunciado às páginas.
    dobrou: bool,
    pub(super) vencedor: Option<i32>,
    campeao: Option<i32>,
    vitorias: HashMap<String, (Colocado, u32)>,
    /// Por curtidas, o time que cada pessoa escolheu no chat.
    escolheram: HashMap<String, usize>,
}

impl Batalha {
    /// Lado sem usuário é time, e vale a posição.
    fn chave(&self, lado: usize) -> String {
        match self.lados.get(lado) {
            Some(p) if !p.usuario.is_empty() => p.usuario.clone(),
            _ => lado.to_string(),
        }
    }

    /// Pontos de quem luta por si. `false` se a pessoa não está lutando.
    fn somar_da_pessoa(&mut self, modo: ModoBatalha, e: &Evento, pontos: u64) -> bool {
        if modo != ModoBatalha::Fila {
            self.apoiar(e, pontos);
            return true;
        }
        let lado = self.lados.iter_mut().find(|l| l.usuario == e.usuario);
        lado.is_some_and(|l| {
            l.valor += pontos;
            true
        })
    }

    /// Quem mais apoia fica na tela, em dois lados.
    fn apoiar(&mut self, e: &Evento, pontos: u64) {
        self.rodada_atual.somar(&e.usuario, &e.nome, e.foto.as_ref(), pontos);
        let antes = std::mem::take(&mut self.lados);
        self.lados = self.rodada_atual.top.iter().take(2).cloned().collect();
        // Na rodada nova, quem já estava fica na tela até outro passar.
        for p in &antes {
            if self.lados.len() < 2 && self.lados.iter().all(|l| l.usuario != p.usuario) {
                self.lados.push(p.clone());
            }
        }
        // Quem já está na tela não troca de lado.
        let estava = |novo: usize, lado: usize| {
            let pessoa = self.lados.get(novo).map(|p| &p.usuario);
            pessoa.is_some() && pessoa == antes.get(lado).map(|p| &p.usuario)
        };
        if self.lados.len() == 2 && (estava(0, 1) || estava(1, 0)) {
            self.lados.swap(0, 1);
        }
    }

    fn vitorias(&self, lado: usize) -> u32 {
        self.vitorias.get(&self.chave(lado)).map_or(0, |v| v.1)
    }

    fn no_ar(&self) -> bool {
        self.ativa || self.proxima.is_some()
    }

    /// A hora que vale para o tempo da rodada: pausada, a da pausa.
    fn relogio(&self, agora: u64) -> u64 {
        self.pausou.map_or(agora, |p| p.min(agora))
    }

    /// Volta da pausa com o mesmo tempo que faltava.
    fn soltar(&mut self, agora: u64) {
        let Some(hora) = self.pausou.take() else {
            return;
        };
        let parada = agora.saturating_sub(hora);
        self.inicio += parada;
        self.fim = self.fim.saturating_add(parada);
        self.proxima = self.proxima.map(|p| p + parada);
    }
}

/// Como uma rodada termina.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Fecho {
    /// O tempo acabou.
    Tempo,
    /// A pessoa encerrou, e a próxima vem em seguida.
    Seguir,
    /// A pessoa encerrou a batalha inteira.
    Acabar,
}

/// Uma vitória que dá para desfazer.
struct Dada {
    batalha: u64,
    chave: String,
    /// Quem ganhou uma na tabela com ela.
    na_tabela: Option<String>,
}

/// Quanta gente cabe na fila da batalha.
const FILA_DA_BATALHA: usize = 50;

/// Quem somou tempo na maratona por último.
struct Somou {
    id: String,
    hora: u64,
    segundos: i64,
    nome: String,
    foto: Option<String>,
    presente: String,
    imagem: Option<String>,
}

impl Dinamicas {
    /// O que não passa de uma live para outra.
    pub(super) fn outra_live(&mut self) {
        self.fila_da_batalha.clear();
        self.dadas.clear();
        self.salvar.limpar();
    }
}

#[derive(Default)]
struct EnqueteAberta {
    ativa: bool,
    config: Enquete,
    votos: Vec<u64>,
    /// Em que cada pessoa votou no chat.
    votaram: HashMap<String, usize>,
    inicio: u64,
    fim: u64,
    vencedora: Option<i32>,
    /// Tirada da tela antes de sumir sozinha.
    fora: bool,
}

#[derive(Default)]
struct LeilaoAberto {
    ativo: bool,
    config: Leilao,
    inicio: u64,
    fim: u64,
    esticou: u32,
    lances: Ranking,
    vencedor: Option<Colocado>,
}

#[derive(Default)]
pub struct Dinamicas {
    roletas: HashMap<String, Girando>,
    contador: u64,
    pub(super) batalha: Batalha,
    /// Quem espera a vez de lutar.
    pub(super) fila_da_batalha: VecDeque<Colocado>,
    batalhas: u64,
    dadas: Vec<Dada>,
    pub(super) salvar: Disputa,
    enquete: EnqueteAberta,
    leilao: LeilaoAberto,
    dobro_ate: u64,
    /// Fração de segundo que os presentes pequenos ainda não completaram.
    sobra: f64,
    ultimo: Option<Somou>,
}

/// O maior e único da lista; `EMPATE` se dois têm o mesmo ou ninguém tem nada.
fn maior(valores: impl Iterator<Item = u64>) -> i32 {
    let (mut quem, mut topo) = (EMPATE, 0);
    for (i, v) in valores.enumerate() {
        if v > topo {
            (quem, topo) = (i as i32, v);
        } else if v == topo {
            quem = EMPATE;
        }
    }
    quem
}

fn segundos(dados: &Value) -> i64 {
    dados["segundos"]
        .as_i64()
        .unwrap_or(0)
        .clamp(-86_400, 86_400)
}

/// Muda a hora do fim sem deixar no passado.
fn esticar(fim: u64, segundos: i64, agora: u64) -> u64 {
    fim.saturating_add_signed(segundos * 1_000)
        .max(agora + 1_000)
}

impl Motor {
    /// As ações desta página, as mesmas no painel, nas regras e nas teclas.
    pub(super) fn dinamica(&mut self, nome: &str, dados: &Value, agora: u64) -> Result<(), String> {
        let texto = |campo: &str| dados[campo].as_str().unwrap_or_default();
        match nome {
            "roleta" => {
                let quem = Autor {
                    usuario: texto("usuario").into(),
                    nome: texto("quem").into(),
                    foto: dados["foto"].as_str().map(Into::into),
                    teste: dados["teste"] == true,
                };
                return self.girar(texto("roleta"), quem, agora);
            }
            "roleta_zerar" => {
                if let Some(r) = self.dinamicas.roletas.get_mut(texto("roleta")) {
                    r.fila.clear();
                    r.fora.clear();
                    r.saiu.clear();
                }
                self.sujar(Parte::Roletas);
            }
            "batalha" => return self.comecar_batalha(agora),
            "batalha_fim" => {
                if self.dinamicas.batalha.ativa {
                    self.terminar_rodada(Fecho::Acabar, agora);
                } else if self.sem_parar() {
                    // A última rodada já deu a vitória dela: só não vem outra.
                    let b = &mut self.dinamicas.batalha;
                    b.pausou = None;
                    if b.proxima.take().is_some() {
                        self.sujar(Parte::Batalha);
                    }
                } else if self.dinamicas.batalha.proxima.take().is_some() {
                    // Quem ia desafiar não lutou e volta para a frente da fila.
                    let b = &self.dinamicas.batalha;
                    let espera = b.lados.get(usize::from(b.vencedor != Some(1))).cloned();
                    if let (ModoBatalha::Fila, Some(p)) = (self.config.batalha.modo, espera) {
                        self.dinamicas.fila_da_batalha.push_front(p);
                    }
                    self.terminar_batalha(agora);
                }
            }
            "batalha_seguir" => {
                let b = &mut self.dinamicas.batalha;
                if b.ativa {
                    self.terminar_rodada(Fecho::Seguir, agora);
                } else if b.proxima.is_some() {
                    self.comecar_rodada(agora);
                } else {
                    return Err("não há batalha agora".into());
                }
            }
            "batalha_pausar" => {
                let b = &mut self.dinamicas.batalha;
                if !b.no_ar() {
                    return Err("não há batalha agora".into());
                }
                match b.pausou {
                    Some(_) => b.soltar(agora),
                    None => b.pausou = Some(agora),
                }
                self.sujar(Parte::Batalha);
            }
            "batalha_anular" => {
                let b = &mut self.dinamicas.batalha;
                if !b.ativa {
                    return Err("não há rodada para anular".into());
                }
                b.geral = std::mem::take(&mut b.geral_antes);
                b.rodada -= 1;
                self.comecar_rodada(agora);
            }
            "batalha_desfazer" => {
                let dada = self.dinamicas.dadas.pop().ok_or("não há vitória para desfazer")?;
                let b = &mut self.dinamicas.batalha;
                if b.numero == dada.batalha
                    && let Some(v) = b.vitorias.get_mut(&dada.chave)
                {
                    v.1 = v.1.saturating_sub(1);
                }
                if let Some(usuario) = dada.na_tabela {
                    let tabela = &mut self.sessao.tabela;
                    if let Some(c) = tabela.iter_mut().find(|c| c.usuario == usuario) {
                        c.valor = c.valor.saturating_sub(1);
                    }
                    if let Some(v) = self.sessao.vitorias.get_mut(&usuario) {
                        *v = v.saturating_sub(1);
                    }
                }
                self.tabela_mudou();
            }
            "batalha_vitoria" => {
                let usuario = texto("usuario").trim();
                let vitorias = dados["vitorias"].as_u64().ok_or("faltou dizer quantas vitórias")?;
                let tabela = &mut self.sessao.tabela;
                match tabela.iter().position(|c| c.usuario == usuario) {
                    Some(i) => tabela[i].valor = vitorias,
                    None if usuario.trim_start_matches('@').is_empty() => {
                        return Err("faltou dizer quem é".into());
                    }
                    None if tabela.len() >= MAX_TABELA => {
                        return Err(format!("a tabela já tem {MAX_TABELA} pessoas"));
                    }
                    None => tabela.push(Colocado {
                        usuario: usuario.to_owned(),
                        nome: match texto("nome").trim() {
                            "" => usuario.trim_start_matches('@').to_owned(),
                            nome => nome.to_owned(),
                        },
                        foto: dados["foto"].as_str().filter(|f| !f.is_empty()).map(Into::into),
                        valor: vitorias,
                    }),
                }
                self.tabela_mudou();
            }
            "batalha_vitoria_tirar" => {
                self.sessao.tabela.retain(|c| c.usuario != texto("usuario"));
                self.tabela_mudou();
            }
            // Troca a tabela inteira: é como o painel desfaz um "zerar".
            "batalha_vitorias" => {
                let mut nova: Vec<Colocado> =
                    serde_json::from_value(dados["lista"].clone()).map_err(|e| e.to_string())?;
                nova.retain(|c| !c.usuario.is_empty());
                nova.truncate(MAX_TABELA);
                self.sessao.tabela = nova;
                self.tabela_mudou();
            }
            "batalha_zerar" => {
                self.sessao.tabela.clear();
                self.sessao.vitorias.clear();
                self.dinamicas.dadas.clear();
                let b = &mut self.dinamicas.batalha;
                b.vitorias.clear();
                if b.no_ar() {
                    b.rodada = 0;
                    b.geral = Ranking::default();
                    self.comecar_rodada(agora);
                }
                self.tabela_mudou();
            }
            nome if nome.starts_with("salvar_") => return self.mexer_no_salvar(&nome[7..], dados, agora),
            "batalha_somar" => {
                let lado = dados["lado"].as_u64().unwrap_or(0) as usize;
                let b = &mut self.dinamicas.batalha;
                if !b.ativa {
                    return Err("não há batalha agora".into());
                }
                let lado = b.lados.get_mut(lado).ok_or("esse lado não existe")?;
                let quanto = dados["quanto"].as_i64().unwrap_or(0);
                lado.valor = lado.valor.saturating_add_signed(quanto);
                self.sujar(Parte::Batalha);
            }
            "batalha_fila_tirar" => {
                self.dinamicas.fila_da_batalha.retain(|p| p.usuario != texto("id"));
                self.sujar(Parte::Batalha);
            }
            "batalha_fila_limpar" => {
                self.dinamicas.fila_da_batalha.clear();
                self.sujar(Parte::Batalha);
            }
            "batalha_tempo" => {
                let b = &mut self.dinamicas.batalha;
                if !b.ativa {
                    return Err("não há batalha agora".into());
                }
                if b.fim == SEM_FIM {
                    return Err("esta rodada não tem tempo marcado".into());
                }
                b.fim = esticar(b.fim, segundos(dados), b.relogio(agora));
                self.dinamicas.batalha.dobrou = self.em_dobro(agora);
                self.sujar(Parte::Batalha);
            }
            "maratona_iniciar" => {
                if !self.peca("maratona") {
                    return Err("ponha o overlay da maratona na tela primeiro".into());
                }
                let de_novo = self.sessao.maratona_fora && dados["continua"] != true;
                if de_novo || self.resta_da_maratona(agora) == 0 {
                    self.zerar_maratona();
                }
                self.sessao.maratona_fora = false;
                self.por_na_tela("maratona", agora);
                let resta = self.resta_da_maratona(agora);
                if self.sessao.maratona_fim.is_none() && resta > 0 {
                    self.sessao.maratona_fim = Some(agora + resta);
                }
                self.maratona_mudou();
            }
            "maratona_pausar" => self.pausar_maratona(agora),
            "maratona_somar" => {
                self.somar_tempo(&Evento::default(), segundos(dados), true, agora);
            }
            "maratona_dobro" => {
                self.dinamicas.dobro_ate = match segundos(dados) {
                    ..=0 => 0,
                    s => agora + s as u64 * 1_000,
                };
                self.sujar(Parte::Maratona);
            }
            // A mesma tecla para e continua.
            "maratona_alternar" => {
                if self.sessao.maratona_fim.is_some() {
                    self.pausar_maratona(agora);
                } else {
                    return self.dinamica("maratona_iniciar", &json!({"continua": true}), agora);
                }
            }
            "maratona_zerar" => self.zerar_maratona(),
            // O tempo e quem somou ficam guardados, para dar para desfazer.
            "maratona_finalizar" => {
                self.pausar_maratona(agora);
                self.dinamicas.dobro_ate = 0;
                self.sessao.maratona_fora = true;
                self.maratona_mudou();
            }
            "maratona_mostrar" => {
                self.sessao.maratona_fora = false;
                self.maratona_mudou();
            }
            "enquete" => {
                let salva = self.config.enquetes.iter().find(|e| e.id == texto("id"));
                let enquete = match salva {
                    Some(e) => e.clone(),
                    None if dados["opcoes"].is_array() => {
                        serde_json::from_value(dados.clone()).map_err(|e| e.to_string())?
                    }
                    None => return Err("essa enquete não existe mais".into()),
                };
                return self.abrir_enquete(enquete, agora);
            }
            "enquete_fim" => {
                if self.dinamicas.enquete.ativa {
                    self.terminar_enquete(agora);
                }
            }
            "enquete_tirar" => {
                if self.dinamicas.enquete.ativa {
                    self.terminar_enquete(agora);
                }
                self.dinamicas.enquete.fora = true;
                self.sujar(Parte::Enquete);
            }
            "leilao" => {
                let mut config = self.config.leilao.clone();
                if !texto("item").trim().is_empty() {
                    config.item = texto("item").trim().into();
                }
                self.dinamicas.leilao = LeilaoAberto {
                    ativo: true,
                    inicio: agora,
                    fim: agora + u64::from(config.segundos.clamp(5, 86_400)) * 1_000,
                    config,
                    ..Default::default()
                };
                self.sujar(Parte::Leilao);
            }
            "leilao_fim" => {
                if self.dinamicas.leilao.ativo {
                    self.terminar_leilao(agora);
                }
            }
            "leilao_tempo" => {
                let l = &mut self.dinamicas.leilao;
                if !l.ativo {
                    return Err("não há leilão agora".into());
                }
                l.fim = esticar(l.fim, segundos(dados), agora);
                self.sujar(Parte::Leilao);
            }
            _ => return Err(format!("ação desconhecida: {nome}")),
        }
        Ok(())
    }

    /// Cada pedaço de um combo, assim que chega.
    pub(super) fn dinamicas_presente(&mut self, e: &Evento, moedas: u64, agora: u64) {
        self.batalha_presente(e, moedas, agora);
        self.salvar_presente(e, agora);
        self.enquete_presente(e);
        self.lance(e, moedas, agora);
        self.tempo_das_moedas(e, moedas, agora);
    }

    pub(super) fn tempo_das_moedas(&mut self, e: &Evento, moedas: u64, agora: u64) {
        if self.sessao.maratona_fim.is_some() {
            let total = moedas as f64 * self.config.maratona.por_moeda.max(0.0);
            let total = total + self.dinamicas.sobra;
            self.dinamicas.sobra = total.fract();
            self.somar_tempo(e, total.min(86_400.0) as i64, false, agora);
        }
    }

    pub(super) fn dinamicas_mudaram_no_painel(&mut self) {
        let config = &self.config.roletas;
        self.dinamicas.roletas.retain(|id, r| {
            let desta = config.iter().find(|c| c.id == *id);
            r.fora
                .retain(|&i| desta.is_some_and(|c| i < c.fatias.len()));
            desta.is_some()
        });
        for parte in [
            Parte::Roleta,
            Parte::Roletas,
            Parte::Batalha,
            Parte::Salvar,
            Parte::Maratona,
        ] {
            self.sujar(parte);
        }
    }

    pub(super) fn proximo_das_dinamicas(&self) -> Option<u64> {
        let d = &self.dinamicas;
        let giros = d.roletas.values().flat_map(|r| {
            let proximo = (!r.fila.is_empty()).then(|| r.livre());
            [r.avisar.then_some(r.fim), proximo]
        });
        let b = &d.batalha;
        let dobro = u64::from(self.config.batalha.dobro) * 1_000;
        let anda = b.pausou.is_none();
        let corre = anda && b.ativa && b.fim != SEM_FIM;
        let outros = [
            corre.then_some(b.fim),
            (corre && dobro > 0 && !b.dobrou).then(|| b.fim.saturating_sub(dobro)),
            b.proxima.filter(|_| anda),
            d.salvar.proximo(),
            self.sessao.maratona_fim,
            (d.dobro_ate > 0).then_some(d.dobro_ate),
            d.enquete.ativa.then_some(d.enquete.fim),
            d.leilao.ativo.then_some(d.leilao.fim),
        ];
        giros.chain(outros).flatten().min()
    }

    pub(super) fn dinamicas_na_hora(&mut self, agora: u64) {
        self.girar_as_que_podem(agora);
        self.salvar_na_hora(agora);
        let b = &self.dinamicas.batalha;
        if b.pausou.is_some() {
            // Parada, a batalha espera a pessoa voltar.
        } else if b.ativa && agora >= b.fim {
            self.terminar_rodada(Fecho::Tempo, agora);
        } else if b.proxima.is_some_and(|hora| agora >= hora) {
            self.comecar_rodada(agora);
        } else if b.ativa && !b.dobrou && self.em_dobro(agora) {
            self.dinamicas.batalha.dobrou = true;
            self.sujar(Parte::Batalha);
        }
        if self.dinamicas.enquete.ativa && agora >= self.dinamicas.enquete.fim {
            self.terminar_enquete(agora);
        }
        if self.dinamicas.leilao.ativo && agora >= self.dinamicas.leilao.fim {
            self.terminar_leilao(agora);
        }
        if self.dinamicas.dobro_ate > 0 && agora >= self.dinamicas.dobro_ate {
            self.dinamicas.dobro_ate = 0;
            self.sujar(Parte::Maratona);
        }
        if self.sessao.maratona_fim.is_some_and(|fim| agora >= fim) {
            self.sessao.maratona_fim = None;
            self.sessao.maratona_resta = Some(0);
            self.maratona_mudou();
            let canal = Autor {
                nome: self.config.usuario.clone(),
                ..Default::default()
            };
            let acabou = "O tempo acabou".into();
            self.resultado(Tipo::Maratona, &canal, acabou, "", 0, agora);
        }
    }

    fn resultado(
        &mut self,
        tipo: Tipo,
        quem: &Autor,
        texto: String,
        id: &str,
        indice: i32,
        agora: u64,
    ) {
        self.dinamicas.contador += 1;
        let e = Evento {
            id: format!("dinamica-{agora}-{}", self.dinamicas.contador),
            tipo,
            nome: quem.nome.clone(),
            usuario: quem.usuario.clone(),
            foto: quem.foto.clone(),
            teste: quem.teste,
            texto,
            quantidade: 1,
            resultado: Some(Resultado {
                id: id.to_owned(),
                indice,
            }),
            ..Default::default()
        };
        self.anunciar(e, agora);
    }

    // ---- roletas ----

    fn girar(&mut self, id: &str, quem: Autor, agora: u64) -> Result<(), String> {
        let roletas = &self.config.roletas;
        let r = match id {
            "" => roletas.iter().find(|r| r.ligada).or(roletas.first()),
            id => roletas.iter().find(|r| r.id == id),
        };
        let r = r.ok_or("essa roleta não existe mais")?;
        if r.fatias.iter().all(|f| f.peso == 0) {
            return Err("essa roleta não tem fatias".into());
        }
        let estado = self.dinamicas.roletas.entry(r.id.clone()).or_default();
        if estado.fila.len() >= MAX_GIROS {
            return Err("a fila da roleta está cheia".into());
        }
        estado.fila.push_back(quem);
        self.sujar(Parte::Roletas);
        self.girar_as_que_podem(agora);
        Ok(())
    }

    /// O giro que alguém paga com pontos.
    pub(super) fn girar_por(&mut self, e: &Evento, agora: u64) -> bool {
        self.girar("", e.into(), agora).is_ok()
    }

    /// Um combo que acabou gira as roletas que esperam por ele.
    pub(super) fn roletas_presente(&mut self, e: &Evento, agora: u64) {
        if !self.peca("roleta") {
            return;
        }
        let serve = |r: &&Roleta| match r.presente.trim() {
            _ if !r.ligada => false,
            "" => r.min_moedas > 0 && e.moedas >= r.min_moedas,
            presente => mesmo_presente(presente, e),
        };
        let roletas = self.config.roletas.iter().filter(serve);
        let ids: Vec<String> = roletas.map(|r| r.id.clone()).collect();
        for id in ids {
            // Fila cheia ou roleta vazia: não há a quem avisar.
            let _ = self.girar(&id, e.into(), agora);
        }
    }

    /// O anúncio do sorteado tem o tempo que a pessoa escolheu no overlay, e o
    /// próximo giro não pode cortar.
    fn mostrar_resultado(&self, roleta: &str) -> u64 {
        let anuncios = self.config.overlays.iter().filter_map(|o| {
            let desta = matches!(o.opcoes["roleta"].as_str(), None | Some(""))
                || o.opcoes["roleta"] == roleta;
            let mostra = o.tipo == "roleta" && desta && o.opcoes["anuncio"] != false;
            let segundos = o.opcoes["anuncio_tempo"].as_f64().filter(|_| mostra)?;
            Some((segundos.clamp(0.0, 15.0) * 1_000.0) as u64 + ENTRADA_DO_ANUNCIO_MS)
        });
        anuncios.max().unwrap_or(0).max(MOSTRAR_RESULTADO_MS)
    }

    fn girar_as_que_podem(&mut self, agora: u64) {
        for i in 0..self.config.roletas.len() {
            let mostrar = self.mostrar_resultado(&self.config.roletas[i].id);
            let r = &self.config.roletas[i];
            let Some(estado) = self.dinamicas.roletas.get_mut(&r.id) else {
                continue;
            };
            if estado.avisar && agora >= estado.fim {
                estado.avisar = false;
                let quem = estado.quem.clone();
                let indice = estado.indice;
                // A fatia pode ter sido apagada no meio do giro.
                if let Some(fatia) = r.fatias.get(indice) {
                    let texto = fatia.texto.clone();
                    estado.saiu.push_front(json!({
                        "nome": quem.nome, "foto": quem.foto, "texto": texto, "hora": agora,
                    }));
                    estado.saiu.truncate(MAX_SAIU);
                    if r.tira {
                        estado.fora.push(indice);
                    }
                    let id = r.id.clone();
                    self.sujar(Parte::Roletas);
                    self.resultado(Tipo::Roleta, &quem, texto, &id, indice as i32, agora);
                }
            }
            let r = &self.config.roletas[i];
            let Some(estado) = self.dinamicas.roletas.get_mut(&r.id) else {
                continue;
            };
            if estado.fila.is_empty() || agora < estado.livre() {
                continue;
            }
            let peso = |fora: &[usize], i: usize| match fora.contains(&i) {
                true => 0,
                false => u64::from(r.fatias[i].peso),
            };
            let total = |fora: &[usize]| (0..r.fatias.len()).map(|i| peso(fora, i)).sum::<u64>();
            if !r.tira || total(&estado.fora) == 0 {
                estado.fora.clear();
            }
            let total = total(&estado.fora);
            if total == 0 {
                estado.fila.clear();
                continue;
            }
            let mut sorte = fastrand::u64(0..total);
            let sorteada = (0..r.fatias.len()).find(|&i| {
                let p = peso(&estado.fora, i);
                let aqui = sorte < p;
                sorte = sorte.saturating_sub(p);
                aqui
            });
            self.dinamicas.contador += 1;
            estado.giro = self.dinamicas.contador;
            estado.indice = sorteada.unwrap_or(0);
            estado.quem = estado.fila.pop_front().unwrap_or_default();
            estado.inicio = agora;
            estado.fim = agora + u64::from(r.segundos.clamp(2, 60)) * 1_000;
            estado.mostrar = mostrar;
            estado.avisar = true;
            self.sujar(Parte::Roletas);
            self.sujar(Parte::Roleta);
        }
    }

    pub(super) fn parte_roletas(&self) -> Value {
        let parada = Girando::default();
        let uma = |r: &Roleta| {
            let e = self.dinamicas.roletas.get(&r.id).unwrap_or(&parada);
            let v = json!({
                "nome": r.nome, "fatias": r.fatias, "segundos": r.segundos, "giro": e.giro,
                "indice": e.indice, "quem": e.quem.nome, "foto": e.quem.foto,
                "inicio": e.inicio, "fim": e.fim, "espera": e.fila.len(),
                "fora": e.fora, "saiu": e.saiu,
            });
            (r.id.clone(), v)
        };
        Value::Object(self.config.roletas.iter().map(uma).collect())
    }

    /// A primeira roleta, no formato que o link da versão 1.0 conhece.
    pub(super) fn parte_roleta_antiga(&self) -> Value {
        let Some(r) = self.config.roletas.first() else {
            return json!({"giro": 0, "fatias": [], "fim": 0, "espera": 0});
        };
        let mut v = self.parte_roletas()[&r.id].take();
        v["fatias"] = r.fatias.iter().map(|f| json!(f.texto)).collect();
        v
    }

    // ---- batalha ----

    fn comecar_batalha(&mut self, agora: u64) -> Result<(), String> {
        let config = &self.config.batalha;
        let lados = match config.modo {
            ModoBatalha::Apoiadores => Vec::new(),
            ModoBatalha::Fila if self.dinamicas.fila_da_batalha.len() < 2 => {
                return Err(format!("a fila precisa de duas pessoas; peça para comentarem {}", config.entra));
            }
            ModoBatalha::Fila => self.dinamicas.fila_da_batalha.drain(..2).collect(),
            ModoBatalha::Times if config.times.len() < 2 => {
                return Err("a batalha precisa de dois times".into());
            }
            ModoBatalha::Times => {
                let times = config.times.iter().map(|t| Colocado {
                    nome: t.nome.clone(),
                    ..Default::default()
                });
                times.collect()
            }
        };
        self.dinamicas.batalhas += 1;
        self.dinamicas.batalha = Batalha {
            numero: self.dinamicas.batalhas,
            lados,
            ..Default::default()
        };
        self.comecar_rodada(agora);
        Ok(())
    }

    fn comecar_rodada(&mut self, agora: u64) {
        // Zero é sem tempo marcado.
        let prazo = match self.config.batalha.segundos {
            0 => None,
            s => Some(u64::from(s.clamp(10, 86_400)) * 1_000),
        };
        let b = &mut self.dinamicas.batalha;
        b.proxima = None;
        b.pausou = None;
        b.geral_antes = b.geral.clone();
        for lado in &mut b.lados {
            lado.valor = 0;
        }
        b.ativa = true;
        b.rodada += 1;
        b.inicio = agora;
        b.fim = prazo.map_or(SEM_FIM, |p| agora + p);
        b.rodada_atual = Ranking::default();
        b.desempatando = false;
        b.dobrou = false;
        b.vencedor = None;
        self.sujar(Parte::Batalha);
    }

    fn em_dobro(&self, agora: u64) -> bool {
        let (b, dobro) = (&self.dinamicas.batalha, self.config.batalha.dobro);
        b.ativa && dobro > 0 && b.relogio(agora) + u64::from(dobro) * 1_000 >= b.fim
    }

    /// Uma rodada atrás da outra, até a pessoa encerrar. Na fila de desafiantes
    /// quem decide isso é a fila.
    fn sem_parar(&self) -> bool {
        let config = &self.config.batalha;
        config.rodadas == 0 && config.modo != ModoBatalha::Fila
    }

    fn valendo(&self) -> bool {
        let b = &self.dinamicas.batalha;
        b.ativa && b.pausou.is_none()
    }

    fn tabela_mudou(&mut self) {
        self.salvar_sessao = true;
        self.sujar(Parte::Batalha);
    }

    /// Quem a pessoa pôs na tabela pelo @ vira a pessoa de verdade quando aparece.
    fn casar_arroba(&mut self, e: &Evento) {
        let dela = e.origem.arroba.trim().trim_start_matches('@').to_lowercase();
        let tabela = &mut self.sessao.tabela;
        let igual = |c: &Colocado| c.usuario.strip_prefix('@').is_some_and(|a| a.to_lowercase() == dela);
        let Some(i) = tabela.iter().position(igual).filter(|_| !dela.is_empty()) else {
            return;
        };
        let posta = tabela.remove(i);
        match tabela.iter_mut().find(|c| c.usuario == e.usuario) {
            Some(c) => c.valor += posta.valor,
            None => tabela.insert(
                i,
                Colocado {
                    usuario: e.usuario.clone(),
                    nome: e.nome.clone(),
                    foto: e.foto.clone(),
                    valor: posta.valor,
                },
            ),
        }
        self.tabela_mudou();
    }

    /// Uma vitória para a pessoa, na live e na tabela. Time e teste ficam de fora.
    fn dar_vitoria(&mut self, c: &Colocado) -> Option<String> {
        if c.usuario.is_empty() || de_teste(&c.usuario) {
            return None;
        }
        *self.sessao.vitorias.entry(c.usuario.clone()).or_default() += 1;
        let tabela = &mut self.sessao.tabela;
        match tabela.iter_mut().find(|t| t.usuario == c.usuario) {
            Some(t) => {
                t.valor += 1;
                t.nome.clone_from(&c.nome);
                if c.foto.is_some() {
                    t.foto.clone_from(&c.foto);
                }
            }
            None => {
                if tabela.len() >= MAX_TABELA {
                    let menor = (0..tabela.len()).min_by_key(|&i| tabela[i].valor);
                    menor.map(|i| tabela.remove(i));
                }
                tabela.push(Colocado { valor: 1, ..c.clone() });
            }
        }
        self.salvar_sessao = true;
        Some(c.usuario.clone())
    }

    fn batalha_presente(&mut self, e: &Evento, moedas: u64, agora: u64) {
        if !self.valendo() || self.config.batalha.conta != ContaDaBatalha::Presentes {
            return;
        }
        self.casar_arroba(e);
        let pontos = moedas * if self.em_dobro(agora) { 2 } else { 1 };
        let config = &self.config.batalha;
        let b = &mut self.dinamicas.batalha;
        if config.modo == ModoBatalha::Times {
            let deste = |p: &String| !p.trim().is_empty() && mesmo_presente(p, e);
            let lado = config
                .times
                .iter()
                .position(|t| t.presentes.iter().any(deste));
            // Os times podem ter mudado no painel depois do começo.
            let Some(lado) = lado.and_then(|i| b.lados.get_mut(i)) else {
                return;
            };
            lado.valor += pontos;
        } else if !b.somar_da_pessoa(config.modo, e, pontos) {
            return;
        }
        b.geral.somar(&e.usuario, &e.nome, e.foto.as_ref(), pontos);
        self.sujar(Parte::Batalha);
    }

    /// Na batalha por curtidas cada curtida vale um ponto.
    pub(super) fn batalha_curtidas(&mut self, e: &Evento, agora: u64) {
        if !self.valendo() || self.config.batalha.conta != ContaDaBatalha::Curtidas {
            return;
        }
        self.casar_arroba(e);
        let config = &self.config.batalha;
        let pontos = u64::from(e.soma) * if self.em_dobro(agora) { 2 } else { 1 };
        let b = &mut self.dinamicas.batalha;
        if config.modo == ModoBatalha::Times {
            let lado = b.escolheram.get(&e.usuario).copied();
            let Some(lado) = lado.and_then(|i| b.lados.get_mut(i)) else {
                return;
            };
            lado.valor += pontos;
        } else if !b.somar_da_pessoa(config.modo, e, pontos) {
            return;
        }
        b.geral.somar(&e.usuario, &e.nome, e.foto.as_ref(), pontos);
        self.sujar(Parte::Batalha);
    }

    /// `true` se o comentário escolhia um time da batalha por curtidas. Vale o
    /// nome, a palavra ou o número do time, e dá para mudar de lado.
    pub(super) fn escolher_time(&mut self, usuario: &str, texto: &str) -> bool {
        let config = &self.config.batalha;
        let b = &mut self.dinamicas.batalha;
        let vale = b.ativa || b.proxima.is_some();
        if !vale || config.conta != ContaDaBatalha::Curtidas || config.modo != ModoBatalha::Times {
            return false;
        }
        let times = &config.times[..config.times.len().min(b.lados.len())];
        let numero = texto.parse::<usize>().ok().and_then(|n| n.checked_sub(1));
        let numero = numero.filter(|&i| i < times.len());
        let igual = |t: &Time| [&t.palavra, &t.nome].iter().any(|p| p.trim().to_lowercase() == texto);
        let Some(i) = numero.or_else(|| times.iter().position(igual)) else {
            return false;
        };
        b.escolheram.insert(usuario.to_owned(), i);
        true
    }

    /// `true` se o comentário pedia para entrar na fila de quem luta.
    pub(super) fn entrar_na_fila(&mut self, e: &Evento, texto: &str) -> bool {
        let config = &self.config.batalha;
        let entra = config.entra.trim().to_lowercase();
        if config.modo != ModoBatalha::Fila || entra.is_empty() || texto != entra {
            return false;
        }
        let d = &mut self.dinamicas;
        let lutando = d.batalha.ativa || d.batalha.proxima.is_some();
        let ja = d.fila_da_batalha.iter().any(|p| p.usuario == e.usuario)
            || lutando && d.batalha.lados.iter().any(|l| l.usuario == e.usuario);
        if !ja && d.fila_da_batalha.len() < FILA_DA_BATALHA {
            d.fila_da_batalha.push_back(Colocado {
                usuario: e.usuario.clone(),
                nome: e.nome.clone(),
                foto: e.foto.clone(),
                valor: 0,
            });
            self.sujar(Parte::Batalha);
        }
        true
    }

    fn terminar_rodada(&mut self, como: Fecho, agora: u64) {
        let sem_parar = self.sem_parar();
        let config = &self.config.batalha;
        let (rodadas, desempate) = (config.rodadas.max(1), config.desempate);
        let b = &mut self.dinamicas.batalha;
        self.sujas |= 1 << Parte::Batalha as u8 | 1 << Parte::BatalhaGente as u8;
        let vencedor = maior(b.lados.iter().map(|l| l.valor));
        let tem_pontos = b.lados.iter().any(|l| l.valor > 0);
        if vencedor == EMPATE && tem_pontos && desempate > 0 && !b.desempatando && como == Fecho::Tempo {
            b.desempatando = true;
            b.fim = agora + u64::from(desempate) * 1_000;
            return;
        }
        // Na fila sempre há quem fique: no empate, quem já vinha ganhando.
        let fila = config.modo == ModoBatalha::Fila;
        let vencedor = match vencedor {
            EMPATE if fila => i32::from(b.vitorias(1) > b.vitorias(0)),
            v => v,
        };
        b.vencedor = Some(vencedor);
        b.ativa = false;
        // Encerrada antes da hora, a tela conta o tempo de sumir a partir daqui.
        b.fim = b.fim.min(agora);
        b.desempatando = false;
        b.pausou = None;
        let numero = b.numero;
        let mut dada = None;
        let mut tem_maioria = false;
        if let Ok(lado) = usize::try_from(vencedor) {
            let ganhou = b.lados[lado].clone();
            let chave = b.chave(lado);
            dada = Some((chave.clone(), ganhou.clone()));
            let v = b.vitorias.entry(chave).or_insert((ganhou, 0));
            v.1 += 1;
            tem_maioria = v.1 > rodadas / 2;
        }
        let ganhou = dada.as_ref().map(|(_, quem)| quem.clone());
        if let Some((chave, quem)) = dada {
            // Sem parar, cada rodada já vale uma vitória. Nas outras, só a batalha.
            let na_tabela = if sem_parar { self.dar_vitoria(&quem) } else { None };
            let dadas = &mut self.dinamicas.dadas;
            if dadas.len() >= MAX_DADAS {
                dadas.remove(0);
            }
            dadas.push(Dada { batalha: numero, chave, na_tabela });
        }
        if sem_parar {
            if como != Fecho::Acabar {
                self.dinamicas.batalha.proxima = Some(agora + ENTRE_RODADAS_MS);
            }
            // Rodada em que ninguém mandou nada passa calada.
            if tem_pontos {
                self.avisar_vencedor(ganhou.as_ref(), vencedor, agora);
            }
            return;
        }
        let b = &mut self.dinamicas.batalha;
        let acabou = match fila {
            true => self.dinamicas.fila_da_batalha.is_empty(),
            false => tem_maioria || b.rodada >= rodadas,
        };
        if como == Fecho::Acabar || acabou {
            self.terminar_batalha(agora);
        } else {
            b.proxima = Some(agora + ENTRE_RODADAS_MS);
            // Quem ganhou fica no lado dele. O próximo entra no outro já na pausa,
            // para a tela ter tempo de mostrar a chegada.
            let sai = usize::from(vencedor != 1);
            if let (true, Some(lado)) = (fila, b.lados.get_mut(sai))
                && let Some(p) = self.dinamicas.fila_da_batalha.pop_front()
            {
                *lado = p;
            }
        }
    }

    fn terminar_batalha(&mut self, agora: u64) {
        let b = &mut self.dinamicas.batalha;
        let vitorias: Vec<_> = b.vitorias.values().cloned().collect();
        let campeao = usize::try_from(maior(vitorias.iter().map(|v| v.1.into())));
        let mut campeao = campeao.ok().map(|i| vitorias[i].0.clone());
        if self.config.batalha.modo == ModoBatalha::Fila {
            // Vale quem ficou de pé, que espera na frente da fila a próxima batalha.
            campeao = b.vencedor.and_then(|v| b.lados.get(v as usize)).cloned();
            if let Some(c) = &campeao {
                let fila = &mut self.dinamicas.fila_da_batalha;
                fila.retain(|p| p.usuario != c.usuario);
                fila.push_front(Colocado { valor: 0, ..c.clone() });
            }
        }
        let mut indice = EMPATE;
        if let Some(c) = &campeao {
            let mesmo = |l: &Colocado| match c.usuario.is_empty() {
                true => l.nome == c.nome,
                false => l.usuario == c.usuario,
            };
            let lado = b.lados.iter().position(mesmo).unwrap_or_else(|| {
                // Ganhou as rodadas de antes e saiu da tela na última.
                b.lados.truncate(1);
                b.lados.push(c.clone());
                b.lados.len() - 1
            });
            indice = lado as i32;
        }
        b.campeao = Some(indice);
        b.vencedor.get_or_insert(EMPATE);
        let numero = b.numero;
        self.sujar(Parte::Batalha);
        if let Some(c) = &campeao
            && let Some(usuario) = self.dar_vitoria(c)
        {
            // A vitória da batalha sai junto com a da rodada que a decidiu.
            let dadas = &mut self.dinamicas.dadas;
            match dadas.last_mut() {
                Some(d) if d.batalha == numero && d.chave == usuario => d.na_tabela = Some(usuario),
                _ => dadas.push(Dada {
                    batalha: numero,
                    chave: String::new(),
                    na_tabela: Some(usuario),
                }),
            }
        }
        self.avisar_vencedor(campeao.as_ref(), indice, agora);
    }

    fn avisar_vencedor(&mut self, quem: Option<&Colocado>, indice: i32, agora: u64) {
        let (quem, texto) = match quem {
            Some(c) => (Autor::from(c), format!("{} venceu", c.nome)),
            None => {
                let batalha = Autor {
                    nome: "Batalha".into(),
                    ..Default::default()
                };
                (batalha, "terminou empatada".into())
            }
        };
        self.resultado(Tipo::Batalha, &quem, texto, "", indice, agora);
    }

    pub(super) fn parte_batalha(&self, agora: u64) -> Value {
        let (config, b) = (&self.config.batalha, &self.dinamicas.batalha);
        let times = config.modo == ModoBatalha::Times;
        let sem_parar = self.sem_parar();
        let na_tabela = |usuario: &str| {
            let mut tabela = self.sessao.tabela.iter();
            tabela.find(|c| c.usuario == usuario).map_or(0, |c| c.valor)
        };
        let lado = |i: usize| {
            let p = b.lados.get(i);
            let mut v = json!({
                "id": b.chave(i), "nome": p.map_or("", |p| &p.nome), "foto": p.and_then(|p| p.foto.as_ref()),
                "pontos": p.map_or(0, |p| p.valor), "vitorias_agora": b.vitorias(i),
                "vitorias": p.and_then(|p| self.sessao.vitorias.get(&p.usuario)),
                // Time não entra na tabela: valem as rodadas desta batalha.
                "total": match times {
                    true => u64::from(b.vitorias(i)),
                    false => p.map_or(0, |p| na_tabela(&p.usuario)),
                },
            });
            if let Some(t) = config.times.get(i).filter(|_| times) {
                v["nome"] = json!(t.nome);
                if config.conta == ContaDaBatalha::Presentes {
                    v["presente"] = json!(t.presentes.first());
                    v["presentes"] = json!(t.presentes);
                } else {
                    v["palavra"] = json!(t.chamada());
                }
            }
            v["cor"] = json!(config.times.get(i).map(|t| &t.cor));
            v
        };
        let quantos = if times { config.times.len() } else { 2 };
        // Quem está logo atrás dos dois na tela, e pode tomar o lugar de um deles.
        let espera = |c: &&Colocado| !times && b.lados.iter().all(|l| l.usuario != c.usuario);
        let da_fila = config.modo == ModoBatalha::Fila;
        let atras = b.rodada_atual.top.iter().filter(espera).take(2);
        let fila: Vec<_> = match da_fila {
            true => self.dinamicas.fila_da_batalha.iter().collect(),
            false => atras.collect(),
        };
        let fila = fila.into_iter().map(|c| {
            json!({"id": c.usuario, "nome": c.nome, "foto": c.foto, "pontos": c.valor})
        });
        let destaque = b.geral.top.first();
        let mut maiores: Vec<&Colocado> = self.sessao.tabela.iter().collect();
        maiores.sort_by_key(|c| std::cmp::Reverse(c.valor));
        let maiores = maiores.into_iter().take(3).filter(|_| sem_parar);
        let maiores = maiores.map(|c| json!({"nome": c.nome, "foto": c.foto, "vitorias": c.valor}));
        json!({
            "modo": config.modo, "conta": config.conta, "segundos": config.segundos, "ativa": b.ativa,
            "inicio": b.inicio, "fim": if b.fim == SEM_FIM { 0 } else { b.fim },
            "vencedor": b.vencedor, "campeao": b.campeao, "rodada": b.rodada,
            "rodadas": if da_fila { 1 } else { config.rodadas.max(1) },
            "sem_parar": sem_parar, "sem_tempo": b.ativa && b.fim == SEM_FIM, "pausada": b.pausou,
            "da_para_desfazer": !self.dinamicas.dadas.is_empty(),
            "entra": da_fila.then_some(&config.entra), "proxima": b.proxima,
            "em_dobro": self.em_dobro(agora), "desempatando": b.desempatando,
            "times": (0..quantos).map(lado).collect::<Vec<_>>(),
            "fila": fila.collect::<Vec<_>>(),
            "maiores": maiores.collect::<Vec<_>>(),
            "destaque": destaque.map(|d| json!({
                "nome": d.nome, "foto": d.foto, "pontos": d.valor,
            })),
        })
    }

    /// Todos da rodada e a tabela de vitórias. Só o painel pede.
    pub(super) fn parte_batalha_gente(&self) -> Value {
        let b = &self.dinamicas.batalha;
        let mut tabela: Vec<&Colocado> = self.sessao.tabela.iter().collect();
        tabela.sort_by_key(|c| std::cmp::Reverse(c.valor));
        let na_tabela = |usuario: &str| {
            let mut tabela = self.sessao.tabela.iter();
            tabela.find(|c| c.usuario == usuario).map_or(0, |c| c.valor)
        };
        let da_rodada = b.rodada_atual.top.iter().map(|c| {
            json!({
                "id": c.usuario, "nome": c.nome, "foto": c.foto, "pontos": c.valor,
                "vitorias": na_tabela(&c.usuario),
                "na_tela": b.lados.iter().any(|l| l.usuario == c.usuario),
            })
        });
        let tabela = tabela.iter().map(|c| {
            json!({"id": c.usuario, "nome": c.nome, "foto": c.foto, "vitorias": c.valor})
        });
        json!({"rodada": da_rodada.collect::<Vec<_>>(), "vitorias": tabela.collect::<Vec<_>>()})
    }

    // ---- reset ou salvar ----

    fn regras_do_salvar(&self) -> Regras {
        let c = &self.config.salvar;
        Regras {
            segundos: c.segundos,
            guarda: c.guarda,
            max_guardados: c.max_guardados,
            recomeca: c.recomeca,
            por_reset: c.por_reset,
            soma: c.soma,
        }
    }

    /// Sem o overlay em lugar nenhum, os presentes dele não fazem nada.
    fn tem_salvar(&self) -> bool {
        self.config.salvar.ligado && self.config.overlays.iter().any(|o| o.tipo == "salvar")
    }

    fn salvar_presente(&mut self, e: &Evento, agora: u64) {
        if !self.tem_salvar() {
            return;
        }
        let deste = |p: &String| !p.trim().is_empty() && mesmo_presente(p, e);
        let c = &self.config.salvar;
        let quem = Quem {
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
        };
        if deste(&c.reset) {
            self.disputar(true, quem, e.soma, agora);
        } else if deste(&c.salva) {
            self.disputar(false, quem, e.soma, agora);
        }
    }

    fn disputar(&mut self, pedir: bool, quem: Quem, quantos: u32, agora: u64) {
        let regras = self.regras_do_salvar();
        let d = &mut self.dinamicas.salvar;
        let fato = match pedir {
            true => d.pedir(quem, quantos, regras, agora),
            false => d.salvar(quem, quantos, regras, agora),
        };
        self.salvar_mudou();
        if let Some(fato) = fato {
            self.avisar_do_salvar(fato, agora);
        }
    }

    /// Ao abrir o app no meio de uma live, o que estava guardado continua valendo.
    pub fn lembrar_guardados(&mut self) {
        self.dinamicas.salvar.guardados = self.sessao.guardados;
    }

    fn salvar_mudou(&mut self) {
        let guardados = self.dinamicas.salvar.guardados;
        if self.sessao.guardados != guardados {
            self.sessao.guardados = guardados;
            self.salvar_sessao = true;
        }
        self.sujar(Parte::Salvar);
    }

    fn avisar_do_salvar(&mut self, fato: Fato, agora: u64) {
        let d = &self.dinamicas.salvar;
        let (quem, texto, indice) = match fato {
            Fato::Zerou => (&d.pediu, "Ninguém salvou", 0),
            Fato::Salvou => (&d.salvou, "Salvou", 1),
            Fato::Pediu => (&d.pediu, "Mandou zerar", 2),
            Fato::Defendeu => (&d.pediu, "O que estava guardado segurou", 3),
        };
        let quem = Autor {
            usuario: quem.usuario.clone(),
            nome: quem.nome.clone(),
            foto: quem.foto.clone(),
            teste: de_teste(&quem.usuario),
        };
        self.resultado(Tipo::Salvar, &quem, texto.into(), "", indice, agora);
    }

    fn salvar_na_hora(&mut self, agora: u64) {
        let (mudou, fato) = self.dinamicas.salvar.na_hora(agora);
        if mudou {
            self.salvar_mudou();
        }
        if let Some(fato) = fato {
            self.avisar_do_salvar(fato, agora);
        }
    }

    /// Os botões do painel e as teclas.
    fn mexer_no_salvar(&mut self, oque: &str, dados: &Value, agora: u64) -> Result<(), String> {
        const PARADO: &str = "não há contagem agora";
        match oque {
            "reset" | "salva" => {
                let quantos = dados["quantos"].as_u64().unwrap_or(1).clamp(1, 1_000) as u32;
                let quem = Quem {
                    nome: self.config.usuario.clone(),
                    ..Default::default()
                };
                self.disputar(oque == "reset", quem, quantos, agora);
                return Ok(());
            }
            "pausar" => {
                self.dinamicas.salvar.pausar(agora).ok_or(PARADO)?;
            }
            "tempo" => {
                if !self.dinamicas.salvar.esticar(segundos(dados), agora) {
                    return Err(PARADO.into());
                }
            }
            "limpar" => self.dinamicas.salvar.limpar(),
            _ => return Err(format!("ação desconhecida: salvar_{oque}")),
        }
        self.salvar_mudou();
        Ok(())
    }

    pub(super) fn parte_salvar(&self) -> Value {
        let (d, c) = (&self.dinamicas.salvar, &self.config.salvar);
        let quem = |q: &Quem| (!q.nome.is_empty()).then(|| json!({"nome": q.nome, "foto": q.foto}));
        json!({
            "fase": d.fase.nome(), "faltam": d.faltam, "pedidos": d.pedidos, "salvos": d.salvos,
            "guardados": d.guardados, "inicio": d.inicio, "fim": d.fim, "pausada": d.pausou,
            "pediu": quem(&d.pediu), "salvou": quem(&d.salvou), "segundos": c.segundos,
            "reset": c.reset, "salva": c.salva, "guarda": c.guarda, "ligado": c.ligado,
        })
    }

    /// Dar o play mostra o overlay que a pessoa tinha escondido.
    fn por_na_tela(&mut self, tipo: &str, agora: u64) {
        let mut overlays = self.config.overlays.clone();
        if overlays.iter().any(|o| o.tipo == tipo && o.na_tela && !self.escondido(&o.id)) {
            return;
        }
        let Some(o) = overlays.iter_mut().find(|o| o.tipo == tipo) else {
            return;
        };
        o.na_tela = true;
        if self.acoes.ocultos.remove(&o.id).is_some() {
            self.sujar(Parte::Ocultos);
            self.saidas.push(Saida::Listar);
        }
        if self.trocar_config("overlays", json!(overlays), agora).is_ok() {
            self.salvar_config = true;
        }
    }

    // ---- maratona ----

    fn zerar_maratona(&mut self) {
        self.sessao.maratona_fim = None;
        self.sessao.maratona_resta = None;
        self.sessao.maratona_fora = false;
        self.sessao.maratona_somado = 0;
        self.sessao.maratona_quem = Ranking::default();
        self.dinamicas.ultimo = None;
        self.dinamicas.dobro_ate = 0;
        self.dinamicas.sobra = 0.0;
        self.maratona_mudou();
    }

    fn maratona_mudou(&mut self) {
        self.salvar_sessao = true;
        self.sujar(Parte::Maratona);
    }

    /// Milissegundos que restam.
    pub(super) fn resta_da_maratona(&self, agora: u64) -> u64 {
        match self.sessao.maratona_fim {
            Some(fim) => fim.saturating_sub(agora),
            None => self
                .sessao
                .maratona_resta
                .unwrap_or(u64::from(self.config.maratona.inicial) * 1_000),
        }
    }

    /// Presentes só somam com a maratona rodando; o botão soma sempre.
    pub(super) fn somar_tempo(&mut self, e: &Evento, segundos: i64, sempre: bool, agora: u64) {
        let maximo = u64::from(self.config.maratona.maximo) * 1_000;
        let rodando = self.sessao.maratona_fim.is_some();
        if segundos == 0 || !self.peca("maratona") || (!rodando && !sempre) {
            return;
        }
        let em_dobro = !sempre && agora < self.dinamicas.dobro_ate;
        let segundos = if em_dobro { segundos * 2 } else { segundos };
        let antes = self.resta_da_maratona(agora);
        let mut resta = antes.saturating_add_signed(segundos.saturating_mul(1_000));
        if segundos < 0 {
            // O piso não devolve tempo a um relógio que já passou dele.
            let minimo = u64::from(self.config.maratona.minimo) * 1_000;
            resta = resta.max(minimo.min(antes));
        }
        if maximo > 0 {
            resta = resta.min(maximo);
        }
        if rodando {
            self.sessao.maratona_fim = Some(agora.saturating_add(resta));
        } else {
            self.sessao.maratona_resta = Some(resta);
        }
        // O botão do painel soma sem aparecer como se alguém tivesse mandado.
        if !e.id.is_empty() {
            self.dinamicas.ultimo = Some(Somou {
                id: format!("{}-{}", e.id, e.quantidade),
                hora: agora,
                segundos,
                nome: e.nome.clone(),
                foto: e.foto.clone(),
                presente: e.presente.clone(),
                imagem: e.imagem.clone(),
            });
        }
        if !e.teste {
            self.sessao.maratona_somado += segundos;
            let quanto = segundos.max(0) as u64;
            let quem = &mut self.sessao.maratona_quem;
            quem.somar(&e.usuario, &e.nome, e.foto.as_ref(), quanto);
        }
        self.maratona_mudou();
    }

    pub(super) fn pausar_maratona(&mut self, agora: u64) {
        if self.sessao.maratona_fim.is_some() {
            self.sessao.maratona_resta = Some(self.resta_da_maratona(agora));
            self.sessao.maratona_fim = None;
            self.maratona_mudou();
        }
    }

    pub(super) fn parte_maratona(&self, agora: u64) -> Value {
        let (fim, config) = (self.sessao.maratona_fim, &self.config.maratona);
        let quem = self.sessao.maratona_quem.top.iter();
        let quem = quem.map(|c| json!({"nome": c.nome, "foto": c.foto, "segundos": c.valor}));
        json!({
            "ligada": self.peca("maratona"), "titulo": config.titulo,
            "rodando": fim.is_some(), "fim": fim, "fora": self.sessao.maratona_fora,
            "restante": self.resta_da_maratona(agora) / 1_000,
            "dobro_ate": self.dinamicas.dobro_ate, "somado": self.sessao.maratona_somado,
            "quem": quem.collect::<Vec<_>>(),
            "por": {
                "moeda": config.por_moeda, "seguir": config.por_seguir,
                "compartilhar": config.por_compartilhar,
            },
            "ultimo": self.dinamicas.ultimo.as_ref().map(|u| json!({
                "id": u.id, "nome": u.nome, "foto": u.foto, "presente": u.presente,
                "imagem": u.imagem, "segundos": u.segundos,
                // Uma página que abre depois não repete a animação.
                "agora": agora < u.hora + 3_000,
            })),
        })
    }

    // ---- enquete ----

    fn abrir_enquete(&mut self, mut config: Enquete, agora: u64) -> Result<(), String> {
        config.opcoes.retain(|o| !o.texto.trim().is_empty());
        config.opcoes.truncate(6);
        if config.opcoes.len() < 2 {
            return Err("a enquete precisa de duas opções".into());
        }
        self.dinamicas.enquete = EnqueteAberta {
            ativa: true,
            votos: vec![0; config.opcoes.len()],
            inicio: agora,
            fim: agora + u64::from(config.segundos.clamp(10, 3_600)) * 1_000,
            config,
            ..Default::default()
        };
        self.sujar(Parte::Enquete);
        Ok(())
    }

    /// `true` se o comentário era um voto.
    pub(super) fn votar(&mut self, usuario: &str, texto: &str) -> bool {
        let e = &mut self.dinamicas.enquete;
        if !e.ativa || e.config.voto == Voto::Presente {
            return false;
        }
        let opcoes = &e.config.opcoes;
        let numero = texto.parse::<usize>().ok().and_then(|n| n.checked_sub(1));
        let numero = numero.filter(|&i| i < opcoes.len());
        let igual = || {
            let mut opcoes = opcoes.iter();
            opcoes.position(|o| o.texto.trim().to_lowercase() == texto)
        };
        let Some(i) = numero.or_else(igual) else {
            return false;
        };
        match e.votaram.get(usuario).copied() {
            Some(antes) if e.config.troca => {
                e.votos[antes] -= 1;
                e.votos[i] += 1;
                e.votaram.insert(usuario.to_owned(), i);
            }
            Some(_) => {}
            None => {
                e.votos[i] += 1;
                e.votaram.insert(usuario.to_owned(), i);
            }
        }
        self.sujar(Parte::Enquete);
        true
    }

    fn enquete_presente(&mut self, e: &Evento) {
        let aberta = &mut self.dinamicas.enquete;
        if !aberta.ativa || aberta.config.voto == Voto::Chat {
            return;
        }
        let deste = |p: &str| !p.trim().is_empty() && mesmo_presente(p, e);
        let mut opcoes = aberta.config.opcoes.iter();
        if let Some(i) = opcoes.position(|o| deste(&o.presente)) {
            aberta.votos[i] += u64::from(e.soma);
            self.sujar(Parte::Enquete);
        }
    }

    fn terminar_enquete(&mut self, agora: u64) {
        let e = &mut self.dinamicas.enquete;
        e.ativa = false;
        e.fim = e.fim.min(agora);
        let tem_votos = e.votos.iter().any(|v| *v > 0);
        e.vencedora = tem_votos.then(|| maior(e.votos.iter().copied()));
        let texto = match e.vencedora {
            Some(EMPATE) => "Empate".to_owned(),
            Some(i) => e.config.opcoes[i as usize].texto.clone(),
            None => String::new(),
        };
        let (id, vencedora) = (e.config.id.clone(), e.vencedora);
        let enquete = Autor {
            nome: "Enquete".into(),
            ..Default::default()
        };
        self.sujar(Parte::Enquete);
        if let Some(i) = vencedora {
            self.resultado(Tipo::Enquete, &enquete, texto, &id, i, agora);
        }
    }

    /// Encerrada e ainda na tela: o overlay a tira sozinho depois de um tempo.
    pub(super) fn enquete_parada(&self, agora: u64) -> bool {
        let e = &self.dinamicas.enquete;
        let mut overlays = self.config.overlays.iter();
        let dela = overlays.find(|o| o.tipo == "enquete" && !o.solto);
        // Quem não some sozinha fica até a pessoa tirar.
        let fica = dela.map(|o| match o.opcoes.get("some").and_then(Value::as_bool) {
            Some(false) => u64::MAX,
            _ => o.opcoes.get("fica").and_then(Value::as_u64).unwrap_or(20),
        });
        !e.ativa
            && !e.fora
            && !e.votos.is_empty()
            && fica.is_some_and(|s| agora < e.fim.saturating_add(s.saturating_mul(1_000)))
    }

    pub(super) fn parte_enquete(&self) -> Value {
        let e = &self.dinamicas.enquete;
        let opcoes = e.config.opcoes.iter().zip(&e.votos);
        let opcoes = opcoes
            .map(|(o, votos)| json!({"texto": o.texto, "presente": o.presente, "votos": votos}));
        json!({
            "id": e.config.id, "ativa": e.ativa, "pergunta": e.config.pergunta,
            "voto": e.config.voto, "inicio": e.inicio, "fim": e.fim,
            "total": e.votos.iter().sum::<u64>(), "vencedora": e.vencedora, "fora": e.fora,
            "opcoes": opcoes.collect::<Vec<_>>(),
        })
    }

    // ---- leilão ----

    fn lance(&mut self, e: &Evento, moedas: u64, agora: u64) {
        let l = &mut self.dinamicas.leilao;
        if !l.ativo {
            return;
        }
        let quanto = match l.config.conta {
            ContaDoLeilao::Soma => moedas,
            // O combo vale pelo total dele, que cresce a cada pedaço.
            ContaDoLeilao::Maior => e.moedas.saturating_sub(l.lances.valor(&e.usuario)),
        };
        if quanto == 0 {
            return;
        }
        l.lances.somar(&e.usuario, &e.nome, e.foto.as_ref(), quanto);
        let estica = u64::from(l.config.estica) * 1_000;
        if agora + estica > l.fim {
            l.fim = agora + estica;
            l.esticou += 1;
        }
        self.sujar(Parte::Leilao);
    }

    fn terminar_leilao(&mut self, agora: u64) {
        let l = &mut self.dinamicas.leilao;
        l.ativo = false;
        l.fim = l.fim.min(agora);
        let primeiro = l.lances.top.first();
        l.vencedor = primeiro.filter(|c| c.valor >= l.config.minimo).cloned();
        let (vencedor, item) = (l.vencedor.clone(), l.config.item.clone());
        self.sujar(Parte::Leilao);
        if let Some(c) = vencedor {
            self.resultado(Tipo::Leilao, &(&c).into(), item, "", 0, agora);
        }
    }

    pub(super) fn parte_leilao(&self) -> Value {
        let l = &self.dinamicas.leilao;
        let publico = |c: &Colocado| json!({"nome": c.nome, "foto": c.foto, "valor": c.valor});
        let config = if l.inicio > 0 {
            &l.config
        } else {
            &self.config.leilao
        };
        json!({
            "ativo": l.ativo, "item": config.item, "conta": config.conta,
            "minimo": config.minimo, "inicio": l.inicio, "fim": l.fim, "esticou": l.esticou,
            "lances": l.lances.top.iter().map(publico).collect::<Vec<_>>(),
            "vencedor": l.vencedor.as_ref().map(publico),
        })
    }
}
