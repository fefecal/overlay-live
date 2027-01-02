//! Tudo o que se acumula durante uma live. É salvo em disco, para a maratona
//! e os rankings sobreviverem a fechar o app no meio.

use std::borrow::Cow;
use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::evento::Evento;

pub const TOP: usize = 23;
const MAX_MOMENTOS: usize = 30;
const MAX_CURVA: usize = 720;
const MAX_AGRADECER: usize = 100;
const MAX_PARTICIPARAM: usize = 50_000;
const PRESENTES_NO_RESUMO: usize = 20;
const MAX_METAS: usize = 50;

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
        let (a, n) = (&self.antes.numeros, &self.numeros);
        Numeros {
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

    pub fn moedas_vistas(&self) -> Cow<'_, Ranking> {
        self.moedas.junto_de(&self.antes.moedas)
    }

    pub fn curtidas_vistas(&self) -> Cow<'_, Ranking> {
        self.curtidas.junto_de(&self.antes.curtidas)
    }

    pub fn comentarios_vistos(&self) -> Cow<'_, Ranking> {
        self.comentarios.junto_de(&self.antes.comentarios)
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
        let (a, n) = (self.antes.sequencia.as_ref(), self.sequencia.as_ref());
        a.into_iter().chain(n).max_by_key(|m| m.quantidade)
    }

    pub fn maior_visto(&self) -> Option<&Momento> {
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
