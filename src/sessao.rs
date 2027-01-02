//! Tudo o que se acumula durante uma live. É salvo em disco, para a maratona
//! e os rankings sobreviverem a fechar o app no meio.

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::Assunto;
use crate::evento::{Evento, Tipo, TipoDeSelo};

pub const TOP: usize = 23;
const MAX_MOMENTOS: usize = 30;
const MAX_CURVA: usize = 720;
const MAX_AGRADECER: usize = 100;
const MAX_PARTICIPARAM: usize = 50_000;
const PRESENTES_NO_RESUMO: usize = 20;
const MAX_METAS: usize = 50;
/// Moedas de um presente que pode entrar nos destaques. Cada overlay escolhe o
/// seu mínimo, que não desce daqui.
const GRANDE: u64 = 99;
const MAX_GRANDES: usize = 30;
const MAX_SUBIRAM: usize = 200;
/// Quanto tempo um presente ou uma subida ainda é "de hoje".
const HOJE_MS: u64 = 12 * 3_600_000;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Numeros {
    pub assistindo: u64,
    pub pico: u64,
    pub moedas: u64,
    pub curtidas: u64,
    pub seguidores: u64,
    pub compartilhamentos: u64,
    pub presentes: u64,
    pub assinantes: u64,
    pub comentarios: u64,
    /// Centavos que chegaram pelo LivePix.
    pub pix: u64,
    /// Quantas pessoas diferentes participaram.
    pub pessoas: u64,
}

impl Numeros {
    /// Estes números junto com os que vieram de antes.
    fn mais(&self, a: &Self) -> Self {
        let n = self;
        Self {
            assistindo: n.assistindo,
            pico: n.pico.max(a.pico),
            moedas: n.moedas + a.moedas,
            curtidas: n.curtidas + a.curtidas,
            seguidores: n.seguidores + a.seguidores,
            compartilhamentos: n.compartilhamentos + a.compartilhamentos,
            presentes: n.presentes + a.presentes,
            assinantes: n.assinantes + a.assinantes,
            comentarios: n.comentarios + a.comentarios,
            pix: n.pix + a.pix,
            pessoas: n.pessoas + a.pessoas,
        }
    }

    /// Só os que crescem com a live: quem assiste e o pico não se descontam.
    pub fn que_somam(&self) -> Self {
        Self {
            assistindo: 0,
            pico: 0,
            ..self.clone()
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Colocado {
    #[serde(skip_serializing_if = "String::is_empty")]
    pub usuario: String,
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    pub valor: u64,
}

/// Ranking de valores que só crescem. O top fica pronto a cada soma, sem
/// percorrer todo mundo.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Ranking {
    valores: HashMap<String, u64>,
    pub top: Vec<Colocado>,
}

impl Ranking {
    pub fn valor(&self, usuario: &str) -> u64 {
        self.valores.get(usuario).copied().unwrap_or(0)
    }

    pub fn tem(&self, usuario: &str) -> bool {
        self.valores.contains_key(usuario)
    }

    /// Os dois somados, pessoa por pessoa.
    fn junto_de<'a>(&'a self, antes: &'a Self) -> Cow<'a, Self> {
        if antes.valores.is_empty() {
            return Cow::Borrowed(self);
        }
        let mut junto = antes.clone();
        for (usuario, valor) in &self.valores {
            *junto.valores.entry(usuario.clone()).or_default() += valor;
        }
        // Nome e foto de agora valem mais que os de antes.
        for c in &self.top {
            junto.top.retain(|x| x.usuario != c.usuario);
            junto.top.push(c.clone());
        }
        for c in &mut junto.top {
            c.valor = junto.valores.get(&c.usuario).copied().unwrap_or(c.valor);
        }
        junto.top.sort_by_key(|c| std::cmp::Reverse(c.valor));
        junto.top.truncate(TOP);
        Cow::Owned(junto)
    }

    /// Dois rankings da mesma gente, com o maior valor de cada pessoa.
    pub fn o_maior(&self, outro: &Self) -> Self {
        let mut junto = self.clone();
        for (usuario, valor) in &outro.valores {
            let meu = junto.valores.entry(usuario.clone()).or_default();
            *meu = (*meu).max(*valor);
        }
        for c in &outro.top {
            if !junto.top.iter().any(|x| x.usuario == c.usuario) {
                junto.top.push(c.clone());
            }
        }
        for c in &mut junto.top {
            c.valor = junto.valores.get(&c.usuario).copied().unwrap_or(c.valor);
        }
        junto.top.sort_by_key(|c| std::cmp::Reverse(c.valor));
        junto.top.truncate(TOP);
        junto
    }

    /// Esquece quem está mais longe do topo, para a lista do mês não crescer
    /// sem fim. Espera passar da conta para não ordenar a cada soma.
    pub fn podar(&mut self, max: usize) {
        if self.valores.len() < max * 2 {
            return;
        }
        let mut valores: Vec<u64> = self.valores.values().copied().collect();
        let (_, corte, _) = valores.select_nth_unstable_by(max, |a, b| b.cmp(a));
        let corte = *corte;
        self.valores.retain(|_, v| *v > corte);
    }

    /// `true` se o top mudou e as páginas precisam saber.
    pub fn somar(&mut self, usuario: &str, nome: &str, foto: Option<&String>, quanto: u64) -> bool {
        if usuario.is_empty() || quanto == 0 {
            return false;
        }
        let valor = self.valores.entry(usuario.to_owned()).or_default();
        *valor += quanto;
        let valor = *valor;
        match self.top.iter().position(|c| c.usuario == usuario) {
            Some(i) => {
                let colocado = &mut self.top[i];
                colocado.valor = valor;
                nome.clone_into(&mut colocado.nome);
                if foto.is_some() {
                    colocado.foto = foto.cloned();
                }
            }
            None if self.top.len() < TOP || self.top.last().is_some_and(|c| c.valor < valor) => {
                self.top.push(Colocado {
                    usuario: usuario.to_owned(),
                    nome: nome.to_owned(),
                    foto: foto.cloned(),
                    valor,
                });
            }
            None => return false,
        }
        self.top.sort_by_key(|c| std::cmp::Reverse(c.valor));
        self.top.truncate(TOP);
        true
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Momento {
    pub id: String,
    pub hora: u64,
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
    pub presente: String,
    pub quantidade: u32,
    pub moedas: u64,
}

impl From<&Evento> for Momento {
    fn from(e: &Evento) -> Self {
        Self {
            id: e.id.clone(),
            hora: e.hora,
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            imagem: e.imagem.clone(),
            presente: e.presente.clone(),
            quantidade: e.quantidade,
            moedas: e.moedas,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Sessao {
    pub sala: String,
    pub inicio: u64,
    pub ultima_vez: u64,
    pub numeros: Numeros,
    pub moedas: Ranking,
    pub curtidas: Ranking,
    pub comentarios: Ranking,
    /// Alvo atual da meta, quando ela já foi batida e aumentou.
    pub alvo: Option<u64>,
    pub batida: bool,
    /// Maratona parada guarda o que resta; rodando, a hora do fim.
    pub maratona_fim: Option<u64>,
    pub maratona_resta: Option<u64>,
    /// Finalizada pela pessoa: o overlay continua no OBS, mas sai da tela.
    pub maratona_fora: bool,
    /// O overlay de música na mão da pessoa: `true` mostra sempre e `false`
    /// esconde. Sem escolha, ele aparece e some sozinho.
    pub musica_na_mao: Option<bool>,
    /// Segundos que as pessoas somaram, e quem mais somou.
    pub maratona_somado: i64,
    pub maratona_quem: Ranking,
    /// Batalhas ganhas por pessoa.
    pub vitorias: HashMap<String, u32>,
    /// A tabela de vitórias, que segue de uma live para outra. Quem a pessoa pôs
    /// na mão fica com o @ no lugar do usuário até aparecer.
    pub tabela: Vec<Colocado>,
    /// Quantos já foram salvos antes da hora no Reset ou Salvar.
    pub guardados: u32,
    pub momentos: Vec<Momento>,
    pub agradecer: Vec<Momento>,
    /// Pares de hora e público, para o gráfico de depois.
    pub curva: Vec<(u64, u64)>,
    pub curtidas_da_sala: u64,
    /// Quantos de cada presente chegaram, pelo nome que o TikTok manda.
    pub por_presente: HashMap<String, Contagem>,
    /// O aviso de que a live começou já saiu.
    pub comecou: bool,
    /// Quem já comentou e quem já mandou presente nesta live.
    pub comentaram: HashSet<String>,
    pub presentearam: HashSet<String>,
    /// O maior combo de um presente só.
    pub sequencia: Option<Momento>,
    /// Quem fez alguma coisa além de entrar, e quantos nunca tinham aparecido.
    pub participaram: HashSet<String>,
    pub novos: u64,
    pub metas: Vec<MetaDaLive>,
    /// A cena do app que a pessoa ou uma ação escolheu.
    pub cena: String,
    /// O presente mais caro desta live.
    pub maior: Option<Momento>,
    /// O que veio das lives anteriores, quando a pessoa pediu para não zerar.
    /// Aparece nos overlays e nas metas, e fica fora do resumo de cada live.
    pub antes: Antes,
    /// O que só as metas trazem das lives anteriores, quando a pessoa pediu para
    /// elas seguirem e o resto zerar.
    pub antes_da_meta: Option<Antes>,
    /// O que recomeçou no meio da live. O resumo dela continua inteiro.
    pub recomeco: Recomeco,
    /// Overlays zerados no meio da live, pelo nome do link.
    pub zerados: HashMap<String, Zerado>,
    /// Quem subiu de nível hoje, no clube de fãs e como doador.
    pub subiram: Vec<Subida>,
    /// Os últimos presentes grandes de hoje.
    pub grandes: Vec<Momento>,
}

/// Alguém que subiu de nível, para os murais.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Subida {
    pub usuario: String,
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    /// `Nivel` é o de doador.
    pub tipo: TipoDeSelo,
    pub nivel: u32,
    /// O nível que a pessoa tinha antes da primeira subida de hoje.
    pub antes: u32,
    pub entrou: bool,
    pub hora: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selo: Option<String>,
}

/// O que cada overlay já tinha contado quando foi zerado: a página desconta.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Zerado {
    pub hora: u64,
    pub numeros: Numeros,
    pub presentes: HashMap<String, u64>,
}

/// Contas que começaram de novo. Vazia é a que nunca recomeçou.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Recomeco {
    pub moedas: Option<Ranking>,
    pub curtidas: Option<Ranking>,
    pub comentarios: Option<Ranking>,
    pub maior: Option<Desde>,
    pub sequencia: Option<Desde>,
}

/// O recorde desde que a conta recomeçou.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Desde {
    pub melhor: Option<Momento>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Contado {
    Moedas,
    Curtidas,
    Comentarios,
    Maior,
    Sequencia,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Antes {
    pub numeros: Numeros,
    pub moedas: Ranking,
    pub curtidas: Ranking,
    pub comentarios: Ranking,
    pub por_presente: HashMap<String, Contagem>,
    pub sequencia: Option<Momento>,
    pub maior: Option<Momento>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct MetaDaLive {
    pub nome: String,
    pub hora: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct PresenteDaLive {
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub imagem: Option<String>,
    pub quantidade: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Contagem {
    pub quantidade: u64,
    pub imagem: Option<String>,
}

impl Sessao {
    pub fn numeros_vistos(&self) -> Numeros {
        self.numeros.mais(&self.antes.numeros)
    }

    /// Os números que as metas desta live contam.
    pub fn numeros_da_meta(&self) -> Numeros {
        match &self.antes_da_meta {
            Some(antes) => self.numeros.mais(&antes.numeros),
            None => self.numeros_vistos(),
        }
    }

    pub fn presentes_da_meta(&self, presente: &str) -> u64 {
        let de = |l: &HashMap<String, Contagem>| l.get(presente).map_or(0, |c| c.quantidade);
        match &self.antes_da_meta {
            Some(antes) => de(&self.por_presente) + de(&antes.por_presente),
            None => de(&self.por_presente) + de(&self.antes.por_presente),
        }
    }

    /// Quantos de cada presente já apareceram.
    pub fn quantos_de_cada(&self) -> HashMap<String, u64> {
        let presentes = self.presentes_vistos();
        let um = |(nome, c): (&String, &Contagem)| (nome.clone(), c.quantidade);
        presentes.iter().map(um).collect()
    }

    /// A conta volta a zero na tela, e a da live continua por baixo.
    pub fn recomecar(&mut self, conta: Contado) {
        let r = &mut self.recomeco;
        match conta {
            Contado::Moedas => r.moedas = Some(Ranking::default()),
            Contado::Curtidas => r.curtidas = Some(Ranking::default()),
            Contado::Comentarios => r.comentarios = Some(Ranking::default()),
            Contado::Maior => r.maior = Some(Desde::default()),
            Contado::Sequencia => r.sequencia = Some(Desde::default()),
        }
    }

    /// Soma no ranking da live e no que recomeçou. `true` se algum top mudou.
    pub fn somar(&mut self, conta: Contado, e: &Evento, quanto: u64) -> bool {
        let (da_live, de_novo) = match conta {
            Contado::Moedas => (&mut self.moedas, &mut self.recomeco.moedas),
            Contado::Curtidas => (&mut self.curtidas, &mut self.recomeco.curtidas),
            Contado::Comentarios => (&mut self.comentarios, &mut self.recomeco.comentarios),
            Contado::Maior | Contado::Sequencia => return false,
        };
        let soma = |r: &mut Ranking| r.somar(&e.usuario, &e.nome, e.foto.as_ref(), quanto);
        let mudou = soma(da_live);
        de_novo.as_mut().is_some_and(soma) || mudou
    }

    /// Põe no mural quem subiu. Quem sobe de novo fica numa linha só.
    pub fn subiu(&mut self, e: &Evento, agora: u64) {
        let (tipo, nivel) = match e.tipo {
            Tipo::Clube => (TipoDeSelo::Clube, e.clube),
            Tipo::Doador => (TipoDeSelo::Nivel, e.doador),
            _ => return,
        };
        let selo = e.selos.iter().find(|s| s.tipo == tipo);
        let mut nova = Subida {
            usuario: e.usuario.clone(),
            nome: e.nome.clone(),
            foto: e.foto.clone(),
            tipo,
            nivel,
            antes: e.antes,
            entrou: e.entrou,
            hora: agora,
            selo: selo.and_then(|s| s.imagem.clone()),
        };
        let mesma = |s: &Subida| s.tipo == tipo && s.usuario == e.usuario;
        if let Some(i) = self.subiram.iter().position(mesma) {
            let velha = self.subiram.remove(i);
            nova.antes = velha.antes;
            nova.entrou |= velha.entrou;
            nova.foto = nova.foto.or(velha.foto);
        }
        self.subiram.push(nova);
        if self.subiram.len() > MAX_SUBIRAM {
            self.subiram.remove(0);
        }
    }

    /// `true` se o presente é grande e entrou, ou cresceu, na lista do mural.
    pub fn guardar_grande(&mut self, e: &Evento) -> bool {
        if e.moedas < GRANDE {
            return false;
        }
        self.grandes.retain(|m| m.id != e.id);
        self.grandes.push(e.into());
        if self.grandes.len() > MAX_GRANDES {
            self.grandes.remove(0);
        }
        true
    }

    /// O que do mural ainda é de hoje, para a sala nova. Conta doze horas, e não
    /// o dia do calendário, porque muita live atravessa a meia-noite.
    pub fn de_hoje(&mut self, agora: u64) -> (Vec<Subida>, Vec<Momento>) {
        let hoje = |hora: u64| agora.saturating_sub(hora) < HOJE_MS;
        let mut subiram = std::mem::take(&mut self.subiram);
        let mut grandes = std::mem::take(&mut self.grandes);
        subiram.retain(|s| hoje(s.hora));
        grandes.retain(|m| hoje(m.hora));
        (subiram, grandes)
    }

    /// O mural do jeito que as páginas leem. O @ não vai para a tela de quem assiste.
    pub fn mural(&self) -> Value {
        let de = |tipo: TipoDeSelo| -> Vec<Value> {
            let mut dele: Vec<&Subida> = self.subiram.iter().filter(|s| s.tipo == tipo).collect();
            dele.sort_by(|a, b| b.nivel.cmp(&a.nivel).then(b.hora.cmp(&a.hora)));
            let linha = |s: &Subida| {
                json!({
                    "nome": s.nome, "foto": s.foto, "nivel": s.nivel, "antes": s.antes,
                    "entrou": s.entrou, "hora": s.hora, "selo": s.selo,
                })
            };
            dele.into_iter().map(linha).collect()
        };
        json!({
            "clube": de(TipoDeSelo::Clube), "doador": de(TipoDeSelo::Nivel),
            "grandes": self.grandes,
        })
    }

    /// Guarda o presente se ele é o maior da live, ou desde o recomeço.
    pub fn conferir_maior(&mut self, e: &Evento) {
        let bate = |antes: &Option<Momento>| antes.as_ref().is_none_or(|m| e.moedas >= m.moedas);
        if bate(&self.maior) {
            self.maior = Some(e.into());
        }
        if let Some(d) = self.recomeco.maior.as_mut().filter(|d| bate(&d.melhor)) {
            d.melhor = Some(e.into());
        }
    }

    /// `true` se este combo é a maior sequência da live, ou desde o recomeço.
    pub fn conferir_sequencia(&mut self, e: &Evento) -> bool {
        let bate = |antes: &Option<Momento>| {
            e.quantidade > antes.as_ref().map_or(1, |m| m.quantidade)
        };
        let mut mudou = bate(&self.sequencia);
        if mudou {
            self.sequencia = Some(e.into());
        }
        if let Some(d) = self.recomeco.sequencia.as_mut().filter(|d| bate(&d.melhor)) {
            d.melhor = Some(e.into());
            mudou = true;
        }
        mudou
    }

    pub fn moedas_vistas(&self) -> Cow<'_, Ranking> {
        match &self.recomeco.moedas {
            Some(r) => Cow::Borrowed(r),
            None => self.moedas.junto_de(&self.antes.moedas),
        }
    }

    pub fn curtidas_vistas(&self) -> Cow<'_, Ranking> {
        match &self.recomeco.curtidas {
            Some(r) => Cow::Borrowed(r),
            None => self.curtidas.junto_de(&self.antes.curtidas),
        }
    }

    pub fn comentarios_vistos(&self) -> Cow<'_, Ranking> {
        match &self.recomeco.comentarios {
            Some(r) => Cow::Borrowed(r),
            None => self.comentarios.junto_de(&self.antes.comentarios),
        }
    }

    pub fn presentes_vistos(&self) -> Cow<'_, HashMap<String, Contagem>> {
        if self.antes.por_presente.is_empty() {
            return Cow::Borrowed(&self.por_presente);
        }
        let mut junto = self.antes.por_presente.clone();
        for (nome, c) in &self.por_presente {
            let um = junto.entry(nome.clone()).or_default();
            um.quantidade += c.quantidade;
            if c.imagem.is_some() {
                um.imagem.clone_from(&c.imagem);
            }
        }
        Cow::Owned(junto)
    }

    pub fn sequencia_vista(&self) -> Option<&Momento> {
        if let Some(d) = &self.recomeco.sequencia {
            return d.melhor.as_ref();
        }
        let (a, n) = (self.antes.sequencia.as_ref(), self.sequencia.as_ref());
        a.into_iter().chain(n).max_by_key(|m| m.quantidade)
    }

    pub fn maior_visto(&self) -> Option<&Momento> {
        if let Some(d) = &self.recomeco.maior {
            return d.melhor.as_ref();
        }
        let (a, n) = (self.antes.maior.as_ref(), self.maior.as_ref());
        a.into_iter().chain(n).max_by_key(|m| m.moedas)
    }

    /// Tudo o que os overlays mostram agora, para levar à próxima live.
    pub fn para_a_proxima(&self) -> Antes {
        Antes {
            numeros: Numeros {
                assistindo: 0,
                ..self.numeros_vistos()
            },
            moedas: self.moedas_vistas().into_owned(),
            curtidas: self.curtidas_vistas().into_owned(),
            comentarios: self.comentarios_vistos().into_owned(),
            por_presente: self.presentes_vistos().into_owned(),
            sequencia: self.sequencia_vista().cloned(),
            maior: self.maior_visto().cloned(),
        }
    }

    /// O que entra na live nova quando a pessoa zera quase tudo.
    pub fn so_o_que_segue(&self, seguem: &[Assunto]) -> Antes {
        let tudo = self.para_a_proxima();
        let mut fica = Antes::default();
        let (n, de) = (&mut fica.numeros, &tudo.numeros);
        for assunto in seguem {
            match assunto {
                Assunto::Presentes => {
                    (n.moedas, n.presentes, n.pix) = (de.moedas, de.presentes, de.pix);
                    fica.moedas = tudo.moedas.clone();
                    fica.por_presente = tudo.por_presente.clone();
                    fica.sequencia = tudo.sequencia.clone();
                    fica.maior = tudo.maior.clone();
                }
                Assunto::Curtidas => {
                    n.curtidas = de.curtidas;
                    fica.curtidas = tudo.curtidas.clone();
                }
                Assunto::Comentarios => {
                    n.comentarios = de.comentarios;
                    fica.comentarios = tudo.comentarios.clone();
                }
                Assunto::Seguidores => {
                    (n.seguidores, n.assinantes) = (de.seguidores, de.assinantes);
                }
                Assunto::Compartilhamentos => n.compartilhamentos = de.compartilhamentos,
                Assunto::Metas => {}
            }
        }
        fica
    }

    /// O que as metas já tinham contado, para elas seguirem sozinhas.
    pub fn das_metas(&self) -> Antes {
        let mut por_presente = self.por_presente.clone();
        let antes = self.antes_da_meta.as_ref().unwrap_or(&self.antes);
        for (nome, c) in &antes.por_presente {
            por_presente.entry(nome.clone()).or_default().quantidade += c.quantidade;
        }
        Antes {
            numeros: self.numeros_da_meta(),
            por_presente,
            ..Default::default()
        }
    }

    pub fn guardar_presente(&mut self, e: &Evento) {
        if self.agradecer.len() == MAX_AGRADECER {
            self.agradecer.remove(0);
        }
        self.agradecer.push(e.into());
        // O mesmo presente da mesma pessoa é um momento só, com tudo somado.
        let mut ja = self.momentos.iter_mut();
        if let Some(m) = ja.find(|m| m.nome == e.nome && m.presente == e.presente) {
            m.quantidade = m.quantidade.saturating_add(e.quantidade);
            m.moedas = m.moedas.saturating_add(e.moedas);
            return;
        }
        self.momentos.push(e.into());
        if self.momentos.len() > MAX_MOMENTOS {
            let menor = (0..self.momentos.len()).min_by_key(|&i| self.momentos[i].moedas);
            menor.map(|i| self.momentos.remove(i));
        }
    }

    /// `true` na primeira vez da pessoa nesta live.
    pub fn participou(&mut self, usuario: &str) -> bool {
        if usuario.is_empty()
            || self.participaram.len() >= MAX_PARTICIPARAM
            || self.participaram.contains(usuario)
        {
            return false;
        }
        self.participaram.insert(usuario.to_owned());
        self.numeros.pessoas += 1;
        true
    }

    pub fn meta_batida(&mut self, nome: &str, hora: u64) {
        if self.metas.len() < MAX_METAS {
            let nome = nome.to_owned();
            self.metas.push(MetaDaLive { nome, hora });
        }
    }

    fn presentes(&self) -> Vec<PresenteDaLive> {
        let um = |(nome, c): (&String, &Contagem)| PresenteDaLive {
            nome: nome.clone(),
            imagem: c.imagem.clone(),
            quantidade: c.quantidade,
        };
        let mut lista: Vec<_> = self.por_presente.iter().map(um).collect();
        lista.sort_by(|a, b| b.quantidade.cmp(&a.quantidade).then(a.nome.cmp(&b.nome)));
        lista.truncate(PRESENTES_NO_RESUMO);
        lista
    }

    pub fn marcar_publico(&mut self, agora: u64) {
        if self
            .curva
            .last()
            .is_some_and(|(hora, _)| agora < hora + 60_000)
        {
            return;
        }
        self.curva.push((agora, self.numeros.assistindo));
        if self.curva.len() > MAX_CURVA {
            let mut i = 0;
            self.curva.retain(|_| {
                i += 1;
                i % 2 == 1
            });
        }
    }

    pub fn resumo(&self) -> Live {
        let mut momentos = self.momentos.clone();
        momentos.sort_by_key(|m| m.hora);
        Live {
            sala: self.sala.clone(),
            inicio: self.inicio,
            fim: self.ultima_vez,
            numeros: self.numeros.clone(),
            top_moedas: self.moedas.top.clone(),
            top_curtidas: self.curtidas.top.clone(),
            top_comentarios: self.comentarios.top.clone(),
            presentes: self.presentes(),
            metas: self.metas.clone(),
            novos: self.novos,
            agora: false,
            momentos,
            agradecer: self.agradecer.clone(),
            curva: self.curva.clone(),
        }
    }
}

/// Resumo guardado depois que a live acaba.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Live {
    pub sala: String,
    pub inicio: u64,
    pub fim: u64,
    pub numeros: Numeros,
    pub top_moedas: Vec<Colocado>,
    pub top_curtidas: Vec<Colocado>,
    pub top_comentarios: Vec<Colocado>,
    pub presentes: Vec<PresenteDaLive>,
    pub metas: Vec<MetaDaLive>,
    /// Pessoas que apareceram pela primeira vez.
    pub novos: u64,
    /// Ainda está acontecendo.
    pub agora: bool,
    pub momentos: Vec<Momento>,
    pub agradecer: Vec<Momento>,
    pub curva: Vec<(u64, u64)>,
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn ranking_troca_posicoes_e_guarda_quem_ficou_de_fora() {
        let mut r = Ranking::default();
        for i in 0..TOP {
            r.somar(&format!("u{i}"), "x", None, 10 + i as u64);
        }
        r.somar("fora", "Fora", None, 5);
        assert!(!r.top.iter().any(|c| c.usuario == "fora"));
        // Soma aos 5 que ele já tinha.
        r.somar("fora", "Fora", None, 20 + TOP as u64);
        assert_eq!((r.top[0].usuario.as_str(), r.top[0].valor), ("fora", 25 + TOP as u64));
        assert_eq!(r.top.len(), TOP);
    }
}
