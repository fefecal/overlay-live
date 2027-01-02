//! Pontos, níveis, comandos do chat, chuva de pontos e pedidos de música.

use std::collections::{HashMap, VecDeque};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::pedidos::Toca;
use super::{Motor, Parte, Saida};
use crate::config::{ComandoDoChat, Faz, Pontos, Regra, Responde, Titulo};
use crate::evento::{Evento, Tipo};
use crate::falas::sem_acento;

const MAX_PESSOAS: usize = 20_000;
const POR_PAGINA: usize = 50;
const MAX_EXTRATO: usize = 2_000;
const NO_TOP: usize = 23;
/// Quem fica mais que isto sem comentar saiu da conversa.
const CONVERSA_MS: u64 = 300_000;
const ENTRE_COMENTARIOS_MS: u64 = 10_000;
const MAX_NIVEL: u32 = 999;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Espectador {
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    pub pontos: i64,
    /// Tudo que já ganhou: é o que dá o nível, para gastar não fazer descer.
    pub ganhos: i64,
    pub visto: u64,
    /// Sala da última live em que apareceu, quantas foram e quantas seguidas.
    pub sala: String,
    pub lives: u32,
    pub seguidas: u32,
    /// Curtidas e tempo que ainda não completaram um ponto.
    #[serde(skip)]
    sobra_curtidas: u64,
    #[serde(skip)]
    conversa: u64,
    #[serde(skip)]
    sobra_conversa: u64,
    #[serde(skip)]
    comentou: u64,
}

struct Movimento {
    hora: u64,
    usuario: String,
    quanto: i64,
    motivo: &'static str,
}

#[derive(Default)]
struct Chuva {
    ativa: bool,
    inicio: u64,
    fim: u64,
    pontos: i64,
    vagas: usize,
    pegaram: Vec<(String, Value)>,
}

#[derive(Default)]
pub struct Comunidade {
    extrato: VecDeque<Movimento>,
    subiu: Value,
    chuva: Chuva,
    pub(super) toca: Toca,
}

/// O nível, quanto falta para o próximo e quanto do caminho até ele já foi, de 0 a 1.
/// A mesma conta de `pontos.js`.
pub fn nivel(config: &Pontos, ganhos: i64) -> (u32, i64, f64) {
    let mut passo = f64::from(config.nivel_1.max(1));
    let cresce = config.cresce.clamp(1.0, 10.0);
    let ganhos = ganhos as f64;
    let (mut de, mut nivel) = (0.0, 1);
    while ganhos >= de + passo.round() && nivel < MAX_NIVEL {
        nivel += 1;
        de += passo.round();
        passo = (passo * cresce).min(1e15);
    }
    let custo = passo.round();
    let falta = (de + custo - ganhos).max(0.0) as i64;
    (nivel, falta, ((ganhos - de) / custo).clamp(0.0, 1.0))
}

/// 12345 vira 12.345
fn com_pontos(n: i64) -> String {
    let digitos = n.unsigned_abs().to_string();
    let mut texto = String::from(if n < 0 { "-" } else { "" });
    for (i, c) in digitos.chars().enumerate() {
        if i > 0 && (digitos.len() - i).is_multiple_of(3) {
            texto.push('.');
        }
        texto.push(c);
    }
    texto
}

/// Como o chat vê um comando que ficou sem nome.
fn nome_para_o_chat(faz: Faz) -> &'static str {
    match faz {
        Faz::Pontos => "Ver seus pontos",
        Faz::Nivel => "Ver seu nível",
        Faz::Ranking => "Ver seu lugar no ranking",
        Faz::Ajuda => "Ver os comandos",
        Faz::Presenca => "Marcar presença",
        Faz::Dar => "Dar pontos a alguém",
        Faz::Girar => "Girar a roleta",
        Faz::Pegar => "Pegar pontos da chuva",
        Faz::Pedir => "Pedir uma música",
        Faz::Tirar => "Tirar seu pedido",
        Faz::Pular => "Pular a música",
        Faz::Tocando => "Saber que música toca",
        Faz::Resposta => "Ver a resposta",
        Faz::Acao => "Mexer na live",
    }
}

/// Vazio se a pessoa ainda não alcançou nenhum.
fn titulo(config: &Pontos, nivel: u32) -> Titulo {
    let alcancados = config.titulos.iter().filter(|t| t.nivel <= nivel);
    let maior = alcancados.max_by_key(|t| t.nivel);
    maior.cloned().unwrap_or_default()
}

/// Como se compara o que o chat escreve: um caractere para cada um do texto.
pub(super) fn simples(texto: &str) -> String {
    let um = |c: char| match c {
        '！' => '!',
        c => sem_acento(c.to_lowercase().next().unwrap_or(c)),
    };
    texto.trim().chars().map(um).collect()
}

/// O que vem depois da palavra, se o comentário começa com ela.
fn depois_da_palavra(texto: &str, palavra: &str) -> Option<String> {
    let mut texto = texto.trim();
    // Responder ao canal põe a menção na frente.
    if texto.starts_with('@') {
        texto = texto.split_once(' ')?.1.trim_start();
    }
    let palavra = simples(palavra);
    if palavra.is_empty() || !simples(texto).starts_with(&palavra) {
        return None;
    }
    let resto: String = texto.chars().skip(palavra.chars().count()).collect();
    if resto.starts_with(char::is_alphanumeric) {
        return None;
    }
    let pontas = |c: char| c.is_whitespace() || ".,!?;:".contains(c);
    Some(resto.trim_start_matches(pontas).trim_end().to_owned())
}

/// Dois comandos ligados com a mesma palavra fariam um deles nunca rodar.
pub fn conferir_comandos(comandos: &[ComandoDoChat]) -> Result<(), String> {
    let mut vistas = HashMap::new();
    for c in comandos.iter().filter(|c| c.ligado) {
        for palavra in c.palavras() {
            let outro = vistas.insert(simples(palavra), &c.id);
            if outro.is_some_and(|id| *id != c.id) {
                return Err(format!("dois comandos usam a palavra {palavra}"));
            }
        }
    }
    Ok(())
}

/// Os comandos com o mesmo sinal no começo de todas as palavras, ou sem nenhum.
fn com_o_sinal(comandos: &[ComandoDoChat], sinal: &str) -> Result<Vec<ComandoDoChat>, String> {
    const SINAIS: [char; 4] = ['!', '/', '.', '#'];
    if !sinal.is_empty() && !SINAIS.iter().any(|s| sinal.chars().eq([*s])) {
        return Err("escolha !, /, ponto, # ou nenhum".into());
    }
    let mut novos = comandos.to_vec();
    for c in &mut novos {
        for palavra in std::iter::once(&mut c.palavra).chain(&mut c.outras) {
            let limpa = palavra.trim().trim_start_matches(SINAIS);
            if !limpa.is_empty() {
                *palavra = format!("{sinal}{limpa}");
            }
        }
    }
    conferir_comandos(&novos)?;
    Ok(novos)
}

/// Protege um texto para ir dentro de um endereço.
pub fn no_endereco(texto: &str) -> String {
    let mut protegido = String::with_capacity(texto.len());
    for b in texto.bytes() {
        match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' => protegido.push(b.into()),
            b => protegido.push_str(&format!("%{b:02X}")),
        }
    }
    protegido
}

/// Por que o comando não rodou.
enum Recusa {
    /// Sem resposta: a pessoa não pode, ou ainda está na espera.
    Quieta,
    Diz(String),
}

impl Motor {
    // ---- pontos ----

    pub(super) fn ganhar(&mut self, e: &Evento, quantos: i64, motivo: &'static str, agora: u64) {
        let dobro = self.config.pontos.dobro_assinante && e.origem.assinante;
        let quantos = if dobro { quantos * 2 } else { quantos };
        if !self.config.pontos.ligado || e.usuario.is_empty() || e.teste || quantos == 0 {
            return;
        }
        let pessoa = self.espectadores.entry(e.usuario.clone()).or_default();
        e.nome.clone_into(&mut pessoa.nome);
        if e.foto.is_some() {
            pessoa.foto.clone_from(&e.foto);
        }
        pessoa.visto = agora;
        let antes = pessoa.ganhos;
        pessoa.ganhos += quantos.max(0);
        let depois = pessoa.ganhos;
        self.mexer_nos_pontos(&e.usuario, quantos, motivo, agora);
        let config = &self.config.pontos;
        let agora_tem = nivel(config, depois).0;
        if agora_tem > nivel(config, antes).0 {
            let titulo = titulo(config, agora_tem);
            self.comunidade.subiu = json!({
                "nome": e.nome, "foto": e.foto, "nivel": agora_tem, "hora": agora,
                "titulo": titulo.nome, "cor_titulo": titulo.cor,
            });
            let subiu = Evento {
                id: format!("nivel-{}-{agora_tem}", e.usuario),
                tipo: Tipo::Nivel,
                nome: e.nome.clone(),
                usuario: e.usuario.clone(),
                foto: e.foto.clone(),
                clube: e.clube,
                nivel: agora_tem,
                titulo: titulo.nome,
                cor_titulo: titulo.cor,
                quantidade: 1,
                origem: e.origem.clone(),
                ..Default::default()
            };
            self.anunciar(subiu, agora);
        }
    }

    /// Soma ou tira sem contar para o nível.
    fn mexer_nos_pontos(&mut self, usuario: &str, quanto: i64, motivo: &'static str, agora: u64) {
        let Some(pessoa) = self.espectadores.get_mut(usuario) else {
            return;
        };
        pessoa.pontos = pessoa.pontos.saturating_add(quanto).max(0);
        self.comunidade.extrato.push_back(Movimento {
            hora: agora,
            usuario: usuario.to_owned(),
            quanto,
            motivo,
        });
        if self.comunidade.extrato.len() > MAX_EXTRATO {
            self.comunidade.extrato.pop_front();
        }
        self.salvar_espectadores = true;
        self.sujar(Parte::Pontos);
    }

    pub(super) fn pontos_das_curtidas(&mut self, e: &Evento, agora: u64) {
        let por = u64::from(self.config.pontos.por_10_curtidas);
        if !self.config.pontos.ligado || por == 0 || e.usuario.is_empty() {
            return;
        }
        let pessoa = self.espectadores.entry(e.usuario.clone()).or_default();
        let total = pessoa.sobra_curtidas + por * u64::from(e.soma);
        pessoa.sobra_curtidas = total % 10;
        self.ganhar(e, (total / 10) as i64, "Curtidas", agora);
    }

    /// Presença na live e conversa, vistas em tudo que a pessoa faz.
    pub(super) fn pontos_de_presenca(&mut self, e: &Evento, agora: u64) {
        let config = &self.config.pontos;
        if !config.ligado || e.teste || e.usuario.is_empty() || e.tipo == Tipo::Entrar {
            return;
        }
        let (por_minuto, comentar) = (config.por_minuto, config.comentar);
        let presenca = i64::from(config.presenca);
        let comentario = e.tipo == Tipo::Comentario;
        let sala = &self.sessao.sala;
        let outras = self.lives.iter().rev().map(|l| &l.sala);
        let anterior = outras.into_iter().find(|s| *s != sala);
        let pessoa = self.espectadores.entry(e.usuario.clone()).or_default();
        let mut veio = 0;
        if !sala.is_empty() && pessoa.sala != *sala {
            let seguida = anterior.is_some_and(|s| *s == pessoa.sala);
            pessoa.seguidas = if seguida { pessoa.seguidas + 1 } else { 1 };
            pessoa.lives += 1;
            pessoa.sala.clone_from(sala);
            veio = presenca * i64::from(pessoa.seguidas.min(7));
        }
        let (mut conversou, mut falou) = (0, 0);
        if comentario {
            let passou = agora.saturating_sub(pessoa.conversa);
            if passou <= CONVERSA_MS {
                pessoa.sobra_conversa += passou;
                conversou = pessoa.sobra_conversa / 60_000 * u64::from(por_minuto);
                pessoa.sobra_conversa %= 60_000;
            }
            pessoa.conversa = agora;
            if comentar > 0 && agora >= pessoa.comentou + ENTRE_COMENTARIOS_MS {
                pessoa.comentou = agora;
                falou = comentar;
            }
        }
        // Quem não ganha nada também entra na lista.
        pessoa.visto = agora;
        e.nome.clone_into(&mut pessoa.nome);
        self.salvar_espectadores = true;
        self.ganhar(e, veio, "Presença", agora);
        self.ganhar(e, conversou as i64, "Tempo na live", agora);
        self.ganhar(e, falou.into(), "Comentário", agora);
    }

    pub(super) fn podar_pessoas(&mut self) {
        if self.espectadores.len() <= MAX_PESSOAS {
            return;
        }
        let mut vistos: Vec<u64> = self.espectadores.values().map(|p| p.visto).collect();
        let sobram = vistos.len() - MAX_PESSOAS;
        let (_, corte, _) = vistos.select_nth_unstable(sobram);
        let corte = *corte;
        self.espectadores.retain(|_, p| p.visto >= corte);
        self.salvar_espectadores = true;
    }

    fn pontos_de(&self, usuario: &str) -> (i64, u32, i64) {
        let pessoa = self.espectadores.get(usuario);
        let (pontos, ganhos) = pessoa.map_or((0, 0), |p| (p.pontos, p.ganhos));
        let (nivel, falta, _) = nivel(&self.config.pontos, ganhos);
        (pontos, nivel, falta)
    }

    fn seguidas(&self, usuario: &str) -> u32 {
        self.espectadores.get(usuario).map_or(0, |p| p.seguidas)
    }

    /// Para os textos de qualquer regra.
    pub(super) fn valor_da_pessoa(&self, campo: &str, e: &Evento) -> String {
        let (pontos, nivel, _) = self.pontos_de(&e.usuario);
        match campo {
            "pontos" => pontos.to_string(),
            "titulo" => titulo(&self.config.pontos, e.nivel.max(nivel)).nome,
            _ if e.nivel > 0 => e.nivel.to_string(),
            _ => nivel.to_string(),
        }
    }

    pub(super) fn parte_pontos(&self) -> Value {
        let mut pessoas: Vec<&Espectador> = self.espectadores.values().collect();
        let total = pessoas.len();
        let ordem = |p: &&Espectador| (std::cmp::Reverse(p.pontos), p.visto);
        if total > NO_TOP {
            pessoas.select_nth_unstable_by_key(NO_TOP, ordem);
            pessoas.truncate(NO_TOP);
        }
        pessoas.sort_by_key(ordem);
        let config = &self.config.pontos;
        let top = pessoas.iter().filter(|p| p.pontos > 0).map(|p| {
            let nivel = nivel(config, p.ganhos).0;
            let titulo = titulo(config, nivel);
            json!({
                "nome": p.nome, "foto": p.foto, "pontos": p.pontos, "nivel": nivel,
                "titulo": titulo.nome, "cor_titulo": titulo.cor,
            })
        });
        json!({
            "ligado": config.ligado, "nome": config.nome, "pessoas": total,
            "top": top.collect::<Vec<_>>(), "subiu": self.comunidade.subiu,
        })
    }

    pub fn pessoas(&self, busca: &str, ordem: &str, pagina: usize) -> Value {
        let busca = simples(busca);
        let busca = busca.trim_start_matches('@');
        let tem = |(usuario, p): &(&String, &Espectador)| {
            busca.is_empty() || simples(&p.nome).contains(busca) || simples(usuario).contains(busca)
        };
        let mut achadas: Vec<_> = self.espectadores.iter().filter(tem).collect();
        match ordem {
            "nivel" => achadas.sort_by_key(|(_, p)| std::cmp::Reverse(p.ganhos)),
            "recente" => achadas.sort_by_key(|(_, p)| std::cmp::Reverse(p.visto)),
            "nome" => achadas.sort_by_cached_key(|(_, p)| simples(&p.nome)),
            _ => achadas.sort_by_key(|(_, p)| std::cmp::Reverse(p.pontos)),
        }
        let total = achadas.len();
        let inicio = pagina.saturating_mul(POR_PAGINA);
        let pessoas = achadas.into_iter().skip(inicio).take(POR_PAGINA);
        let pessoas = pessoas.map(|(usuario, p)| {
            let (nivel, falta, _) = nivel(&self.config.pontos, p.ganhos);
            let titulo = titulo(&self.config.pontos, nivel);
            json!({
                "titulo": titulo.nome, "cor_titulo": titulo.cor,
                "usuario": usuario, "nome": p.nome, "foto": p.foto, "pontos": p.pontos,
                "ganhos": p.ganhos, "nivel": nivel, "falta": falta, "lives": p.lives,
                "seguidas": p.seguidas, "visto": p.visto,
            })
        });
        json!({"total": total, "pessoas": pessoas.collect::<Vec<_>>()})
    }

    pub fn extrato(&self, usuario: &str) -> Value {
        let dela = |m: &&Movimento| m.usuario == usuario;
        let movimentos = self.comunidade.extrato.iter().rev().filter(dela).take(100);
        let um = |m: &Movimento| json!({"hora": m.hora, "quanto": m.quanto, "motivo": m.motivo});
        movimentos.map(um).collect()
    }

    // ---- ações do painel e das regras ----

    /// `None` se a ação não é desta página.
    pub(super) fn acao_da_comunidade(
        &mut self,
        nome: &str,
        dados: &Value,
        agora: u64,
    ) -> Option<Result<(), String>> {
        self.fazer_na_comunidade(nome, dados, agora).transpose()
    }

    fn fazer_na_comunidade(
        &mut self,
        nome: &str,
        dados: &Value,
        agora: u64,
    ) -> Result<Option<()>, String> {
        let texto = |campo: &str| dados[campo].as_str().unwrap_or_default();
        let numero = |campo: &str| dados[campo].as_i64().unwrap_or(0);
        match nome {
            "comandos_sinal" => {
                let novos = com_o_sinal(&self.config.comandos, texto("sinal"))?;
                let gerais = com_o_sinal(&self.config.geral.comandos, texto("sinal"))?;
                self.config.comandos = novos;
                self.config.geral.comandos = gerais;
                self.salvar_config = true;
                let config = self.mensagem_config();
                self.saidas.push(Saida::Todos(super::CONFIG, config));
                self.sujar(Parte::Comandos);
            }
            "pontos_dar" | "pontos_por" => {
                let usuario = texto("usuario");
                let pessoa = self.espectadores.get(usuario);
                let tem = pessoa.ok_or("essa pessoa não está na lista")?.pontos;
                let quanto = match nome {
                    "pontos_dar" => numero("quanto"),
                    _ => numero("valor").max(0) - tem,
                };
                self.mexer_nos_pontos(usuario, quanto, "Mudou no painel", agora);
            }
            "pontos_todos" => {
                let fica = dados["porcento"]
                    .as_f64()
                    .unwrap_or(100.0)
                    .clamp(0.0, 100.0);
                for p in self.espectadores.values_mut() {
                    p.pontos = (p.pontos as f64 * fica / 100.0) as i64;
                }
                self.pontos_mudaram();
            }
            "pontos_zerar" => {
                for p in self.espectadores.values_mut() {
                    p.pontos = 0;
                    if dados["nivel"] == true {
                        p.ganhos = 0;
                    }
                }
                self.pontos_mudaram();
            }
            "pessoa_apagar" => {
                self.espectadores.remove(texto("usuario"));
                self.pontos_mudaram();
            }
            "chuva" => {
                if !self.config.pontos.ligado {
                    return Err("ligue os pontos para fazer uma chuva".into());
                }
                let padrao = &self.config.pontos.chuva;
                let ou = |campo: &str, padrao: i64| match numero(campo) {
                    0 => padrao,
                    n => n,
                };
                let segundos = ou("segundos", padrao.segundos).clamp(5, 3_600) as u64;
                self.comunidade.chuva = Chuva {
                    ativa: true,
                    inicio: agora,
                    fim: agora + segundos * 1_000,
                    pontos: ou("pontos", padrao.pontos).clamp(1, 1_000_000),
                    vagas: ou("vagas", padrao.vagas).clamp(1, 500) as usize,
                    pegaram: Vec::new(),
                };
                self.sujar(Parte::Chuva);
            }
            _ => return self.acao_de_musica(nome, dados, agora),
        }
        Ok(Some(()))
    }

    fn pontos_mudaram(&mut self) {
        self.salvar_espectadores = true;
        self.sujar(Parte::Pontos);
    }

    // ---- comandos ----

    /// `true` se o comentário era um comando, mesmo que não tenha rodado.
    pub(super) fn comando_do_chat(&mut self, e: &Evento, agora: u64) -> bool {
        let achados = self.config.todos_os_comandos().filter(|c| self.comando_vale(c));
        let achados = achados.flat_map(|c| {
            let texto =
                move |p: &String| Some((p.chars().count(), c, depois_da_palavra(&e.texto, p)?));
            c.palavras().filter_map(texto)
        });
        // "!musica fila" ganha de "!musica".
        let Some((_, c, texto)) = achados.max_by_key(|a| a.0) else {
            return false;
        };
        let c = c.clone();
        match self.rodar_comando(&c, e, &texto, agora) {
            Ok(resposta) => self.responder(&c, e, &resposta, agora),
            Err(Recusa::Diz(motivo)) => self.responder(&c, e, &motivo, agora),
            Err(Recusa::Quieta) => {}
        }
        true
    }

    /// Ligado, e com o que ele usa ligado também.
    fn comando_vale(&self, c: &ComandoDoChat) -> bool {
        c.ligado
            && match c.faz {
                Faz::Pontos
                | Faz::Nivel
                | Faz::Ranking
                | Faz::Presenca
                | Faz::Dar
                | Faz::Girar
                | Faz::Pegar => self.config.pontos.ligado,
                Faz::Pedir | Faz::Tirar | Faz::Pular | Faz::Tocando => self.config.musica.ligado,
                // Sozinha, a ajuda só falaria dela mesma.
                Faz::Ajuda => {
                    let outros = self.config.todos_os_comandos().filter(|o| o.faz != Faz::Ajuda);
                    outros.into_iter().any(|o| self.comando_vale(o))
                }
                Faz::Resposta | Faz::Acao => true,
            }
    }

    fn rodar_comando(
        &mut self,
        c: &ComandoDoChat,
        e: &Evento,
        texto: &str,
        agora: u64,
    ) -> Result<String, Recusa> {
        // Quem pediu a música manda nela, quando a pessoa deixa.
        let a_dela = c.faz == Faz::Pular
            && self.config.musica.pular_a_sua
            && self.tocando_a_de(&e.usuario);
        if !a_dela && !self.pode(c.quem, &c.grupos, e) {
            return Err(Recusa::Quieta);
        }
        let (geral, pessoal) = (format!("!{}", c.id), format!("!{}\n{}", c.id, e.usuario));
        let livre = |chave: &String| self.esperas.get(chave).is_none_or(|ate| agora >= *ate);
        if !e.teste && !(livre(&geral) && livre(&pessoal)) {
            return Err(Recusa::Quieta);
        }
        let cobra = self.config.pontos.ligado && c.custo > 0 && !e.teste;
        let custo = i64::from(c.custo);
        let tem = self.pontos_de(&e.usuario).0;
        if cobra && tem < custo {
            let falta = format!("faltam {} {}", custo - tem, self.config.pontos.nome);
            return Err(Recusa::Diz(falta));
        }
        let resposta = self.fazer_comando(c, e, texto, agora)?;
        if cobra {
            self.mexer_nos_pontos(&e.usuario, -custo, "Comando", agora);
        }
        if !e.teste {
            for (chave, segundos) in [(geral, c.espera), (pessoal, c.espera_pessoa)] {
                if segundos > 0 {
                    self.esperas
                        .insert(chave, agora + u64::from(segundos) * 1_000);
                }
            }
        }
        // Montada depois da cobrança, para dizer o que sobrou.
        let modelo = match c.resposta.trim() {
            "" => &resposta,
            minha => minha,
        };
        Ok(self.preencher_resposta(modelo, c, e, texto))
    }

    /// Devolve a resposta de fábrica.
    fn fazer_comando(
        &mut self,
        c: &ComandoDoChat,
        e: &Evento,
        texto: &str,
        agora: u64,
    ) -> Result<String, Recusa> {
        let resposta = match c.faz {
            Faz::Pontos => "{nome} tem {pontos} {unidade}",
            Faz::Nivel => "{nome} está no nível {nivel}. Faltam {faltam} para o próximo",
            Faz::Ranking => "{nome} está em {posicao}º lugar",
            Faz::Ajuda => "{comandos}",
            Faz::Presenca if self.seguidas(&e.usuario) < 2 => "{nome} marcou presença",
            Faz::Presenca => "{nome} já veio em {seguidas} lives seguidas",
            Faz::Resposta => "",
            Faz::Dar => {
                let deu = self.dar_a_outro(e, texto, agora).map_err(Recusa::Diz)?;
                return Ok(deu);
            }
            Faz::Girar => match self.girar_por(e, agora) {
                true => "{nome} girou a roleta",
                false => return Err(Recusa::Diz("a roleta não pode girar agora".into())),
            },
            Faz::Pegar => {
                self.pegar_da_chuva(e, agora)?;
                "{nome} pegou"
            }
            Faz::Pedir => {
                self.pedir_no_chat(&c.palavra, e, texto, agora)
                    .map_err(Recusa::Diz)?;
                "{nome} pediu {musica}"
            }
            Faz::Tirar => {
                self.tirar_o_ultimo_pedido(&e.usuario)
                    .map_err(Recusa::Diz)?;
                "{nome} tirou o pedido"
            }
            Faz::Pular => {
                let musica = &self.config.musica;
                let a_dela = musica.pular_a_sua && self.tocando_a_de(&e.usuario);
                if !a_dela && !musica.pular_pedidas && self.tocando_pedida() {
                    return Err(Recusa::Diz("música pedida não se pula".into()));
                }
                self.mandar_na_musica(crate::musica::Pedido::Proxima, agora)
                    .map_err(Recusa::Diz)?;
                "Música pulada"
            }
            Faz::Tocando if self.tocando().is_none() => {
                return Err(Recusa::Diz("não tem música tocando".into()));
            }
            Faz::Tocando => "Tocando: {musica}, de {artista}",
            Faz::Acao => {
                let regra = Regra {
                    id: format!("comando-{}", c.id),
                    nome: c.nome.clone(),
                    ligada: true,
                    nova: true,
                    acoes: c.acoes.clone(),
                    ..Default::default()
                };
                let e = Evento {
                    texto: texto.to_owned(),
                    ..e.clone()
                };
                // Se não deu para fazer, não cobra.
                self.tentar(&regra, &e, agora)
                    .map_err(|_| Recusa::Diz("não deu certo agora".into()))?;
                ""
            }
        };
        Ok(resposta.to_owned())
    }

    fn preencher_resposta(
        &self,
        modelo: &str,
        c: &ComandoDoChat,
        e: &Evento,
        texto: &str,
    ) -> String {
        let (pontos, nivel, faltam) = self.pontos_de(&e.usuario);
        let tocando = self.tocando();
        super::trocar_campos(modelo, |campo| {
            Some(match campo {
                "nome" => e.nome.clone(),
                "pontos" => com_pontos(pontos),
                "unidade" => self.config.pontos.nome.clone(),
                "nivel" => nivel.to_string(),
                "titulo" => titulo(&self.config.pontos, nivel).nome,
                "faltam" => com_pontos(faltam),
                "custo" => com_pontos(c.custo.into()),
                "texto" => texto.to_owned(),
                "seguidas" => self.seguidas(&e.usuario).to_string(),
                "posicao" => {
                    let frente = self.espectadores.values().filter(|p| p.pontos > pontos);
                    (frente.count() + 1).to_string()
                }
                "musica" if c.faz == Faz::Pedir => texto.to_owned(),
                "musica" => tocando.map_or_else(String::new, |t| t.0.to_owned()),
                "artista" => tocando.map_or_else(String::new, |t| t.1.to_owned()),
                "comandos" => {
                    let comandos = self.config.todos_os_comandos();
                    let valem = comandos.filter(|o| o.faz != Faz::Ajuda && self.comando_vale(o));
                    let palavras: Vec<&str> = valem.map(|o| o.palavra.as_str()).collect();
                    palavras.join(" ")
                }
                _ => return None,
            })
        })
    }

    fn responder(&mut self, c: &ComandoDoChat, e: &Evento, texto: &str, agora: u64) {
        let texto = texto.trim();
        if texto.is_empty() || c.responde == Responde::Nada {
            return;
        }
        if c.responde != Responde::Voz {
            let pessoa = self.espectadores.get(&e.usuario);
            let (pontos, ganhos) = pessoa.map_or((0, 0), |p| (p.pontos, p.ganhos));
            let (nivel, _, trecho) = nivel(&self.config.pontos, ganhos);
            let titulo = titulo(&self.config.pontos, nivel);
            let v = json!({
                "titulo": titulo.nome, "cor_titulo": titulo.cor,
                "id": e.id, "nome": e.nome, "foto": e.foto, "texto": texto,
                "faz": c.faz, "pontos": pontos, "nivel": nivel,
                "trecho": trecho,
            });
            let mensagem = json!({"t": "resposta", "v": v}).to_string();
            self.saidas
                .push(Saida::Todos(super::CHAT | super::EVENTO, mensagem));
        }
        if c.responde != Responde::Tela {
            let fala = match texto.starts_with(&e.nome) {
                true => texto.to_owned(),
                false => format!("{}, {texto}", e.nome),
            };
            self.falar(fala, e, agora);
        }
    }

    /// `!dar ana 50`
    fn dar_a_outro(&mut self, e: &Evento, texto: &str, agora: u64) -> Result<String, String> {
        let como = "escreva o nome e quantos dar";
        let (quem, quanto) = texto.rsplit_once(' ').ok_or(como)?;
        let quanto: i64 = quanto.parse().map_err(|_| como)?;
        let quem = simples(quem.trim().trim_start_matches('@'));
        let igual = |(usuario, p): &(&String, &Espectador)| {
            simples(usuario) == quem || simples(&p.nome) == quem
        };
        let achada = self.espectadores.iter().filter(igual);
        // Há nomes repetidos: vale quem falou por último.
        let achada = achada.max_by_key(|(_, p)| p.visto);
        let (usuario, nome) = achada
            .map(|(u, p)| (u.clone(), p.nome.clone()))
            .ok_or("não achei essa pessoa")?;
        if usuario == e.usuario {
            return Err("não dá para mandar para você".into());
        }
        if quanto < 1 {
            return Err(como.into());
        }
        let tem = self.pontos_de(&e.usuario).0;
        if tem < quanto {
            return Err(format!(
                "faltam {} {}",
                quanto - tem,
                self.config.pontos.nome
            ));
        }
        if !e.teste {
            self.mexer_nos_pontos(&e.usuario, -quanto, "Deu a alguém", agora);
            self.mexer_nos_pontos(&usuario, quanto, "Recebeu de alguém", agora);
        }
        Ok(format!(
            "deu {quanto} {} para {nome}",
            self.config.pontos.nome
        ))
    }

    // ---- chuva de pontos ----

    fn pegar_da_chuva(&mut self, e: &Evento, agora: u64) -> Result<(), Recusa> {
        let chuva = &mut self.comunidade.chuva;
        let ja = chuva
            .pegaram
            .iter()
            .any(|(usuario, _)| *usuario == e.usuario);
        if !chuva.ativa || ja {
            return Err(Recusa::Quieta);
        }
        let v = json!({"nome": e.nome, "foto": e.foto});
        chuva.pegaram.push((e.usuario.clone(), v));
        if chuva.pegaram.len() >= chuva.vagas {
            chuva.ativa = false;
            chuva.fim = agora;
        }
        let pontos = chuva.pontos;
        self.sujar(Parte::Chuva);
        self.ganhar(e, pontos, "Chuva de pontos", agora);
        Ok(())
    }

    pub(super) fn proximo_da_comunidade(&self) -> Option<u64> {
        let chuva = &self.comunidade.chuva;
        chuva.ativa.then_some(chuva.fim)
    }

    pub(super) fn comunidade_na_hora(&mut self, agora: u64) {
        let chuva = &mut self.comunidade.chuva;
        if chuva.ativa && agora >= chuva.fim {
            chuva.ativa = false;
            self.sujar(Parte::Chuva);
        }
    }

    pub(super) fn parte_chuva(&self) -> Value {
        let c = &self.comunidade.chuva;
        let mut comandos = self.config.todos_os_comandos();
        let palavra = comandos.find(|c| c.ligado && c.faz == Faz::Pegar);
        json!({
            "ativa": c.ativa, "inicio": c.inicio, "fim": c.fim, "pontos": c.pontos,
            "vagas": c.vagas, "palavra": palavra.map(|c| &c.palavra),
            "pegaram": c.pegaram.iter().map(|p| &p.1).collect::<Vec<_>>(),
        })
    }

    pub(super) fn parte_comandos(&self) -> Value {
        let comandos = self.config.todos_os_comandos().filter(|c| self.comando_vale(c));
        let um = |c: &ComandoDoChat| {
            let nome = match c.nome.trim() {
                "" => nome_para_o_chat(c.faz),
                nome => nome,
            };
            json!({"palavra": c.palavra, "nome": nome, "custo": c.custo, "faz": c.faz})
        };
        comandos.map(um).collect()
    }

    pub(super) fn comunidade_de_outra_live(&mut self) {
        self.pedidos_de_outra_live();
        self.podar_pessoas();
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn niveis_crescem_com_o_total_ganho() {
        let c = Pontos {
            nivel_1: 100,
            cresce: 2.0,
            ..Default::default()
        };
        let n = |ganhos| nivel(&c, ganhos);
        assert_eq!((n(0), n(100)), ((1, 100, 0.0), (2, 200, 0.0)));
        assert_eq!((n(99), n(200)), ((1, 1, 0.99), (2, 100, 0.5)));
        assert_eq!(n(300), (3, 400, 0.0));
        assert_eq!(com_pontos(-1_234_567), "-1.234.567");
        assert!(n(i64::MAX).0 <= MAX_NIVEL);
    }

    #[test]
    fn palavra_do_comando_aceita_o_jeito_do_chat() {
        let d = |t: &str| depois_da_palavra(t, "!música");
        assert_eq!(d("!Musica  Evidências").as_deref(), Some("Evidências"));
        assert_eq!(d("@canal ！MÚSICA!").as_deref(), Some(""));
        assert_eq!(d("!musicas"), None);
        assert_eq!(d("oi !musica"), None);
    }
}
