//! Configuração do usuário. Todo campo tem padrão: arquivos antigos continuam abrindo.

use std::collections::{BTreeMap, HashMap, HashSet};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::evento::Quando;

/// Aparência de quem abre o app pela primeira vez.
const CENA: &str = include_str!("cena-inicial.json");

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Config {
    pub usuario: String,
    /// Aparência e posições: pertence às páginas, o motor só guarda.
    pub cena: Value,
    pub regras: Vec<Regra>,
    pub alertas: Alertas,
    pub perfis: Vec<Perfil>,
    /// Posição do perfil em uso.
    pub perfil: usize,
    /// O que vale junto com qualquer perfil.
    pub geral: Geral,
    pub local: Local,
    pub voz: Voz,
    pub meta: Meta,
    pub roletas: Vec<Roleta>,
    /// A roleta única das versões até a 2.5; vira a primeira da lista.
    #[serde(skip_serializing)]
    pub roleta: Option<Value>,
    pub batalha: Batalha,
    pub salvar: Salvar,
    pub maratona: Maratona,
    pub pontos: Pontos,
    /// Galeria: valem em qualquer perfil, para o link de cada um nunca sumir.
    pub overlays: Vec<Overlay>,
    pub biblioteca: Biblioteca,
    /// Animação guardada em cada presente, pelo endereço da imagem. Quem conhece
    /// os campos são as páginas.
    pub mimos: BTreeMap<String, Value>,
    /// Nomes dos presentes marcados com estrela na tela Presentes.
    pub presentes_favoritos: Vec<String>,
    /// Presentes que a pessoa cadastrou porque a lista ainda não os tem.
    pub presentes_meus: Vec<PresenteMeu>,
    pub teclas: Teclas,
    pub obs: Obs,
    pub metas: Vec<MetaDaTela>,
    pub contadores: Vec<Contador>,
    pub enquetes: Vec<Enquete>,
    pub leilao: Leilao,
    pub comandos: Vec<ComandoDoChat>,
    pub musica: Musica,
    pub contas: Contas,
    pub cenas: Vec<CenaDoApp>,
    pub discord: Discord,
    pub integra: Integra,
    pub jogos: Jogos,
    pub minecraft: Minecraft,
    pub voicemod: Voicemod,
    pub elevenlabs: Elevenlabs,
    pub tikfinity: Tikfinity,
    pub livepix: Livepix,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            usuario: String::new(),
            cena: serde_json::from_str(CENA).expect("cena inicial"),
            regras: regras_iniciais(),
            alertas: Alertas::default(),
            perfis: vec![Perfil {
                nome: "Principal".into(),
                config: Value::Null,
            }],
            perfil: 0,
            geral: Geral::default(),
            local: Local::default(),
            voz: Voz::default(),
            meta: Meta::default(),
            roletas: vec![Roleta::primeira()],
            roleta: None,
            batalha: Batalha::default(),
            salvar: Salvar::default(),
            maratona: Maratona::default(),
            pontos: Pontos::default(),
            overlays: Vec::new(),
            biblioteca: Biblioteca::default(),
            mimos: BTreeMap::new(),
            presentes_favoritos: Vec::new(),
            presentes_meus: Vec::new(),
            teclas: Teclas::default(),
            obs: Obs::default(),
            metas: Vec::new(),
            contadores: Vec::new(),
            enquetes: Vec::new(),
            leilao: Leilao::default(),
            comandos: ComandoDoChat::de_fabrica(),
            musica: Musica::default(),
            contas: Contas::default(),
            cenas: Vec::new(),
            discord: Discord::default(),
            integra: Integra::default(),
            jogos: Jogos::default(),
            minecraft: Minecraft::default(),
            voicemod: Voicemod::default(),
            elevenlabs: Elevenlabs::default(),
            tikfinity: Tikfinity::default(),
            livepix: Livepix::default(),
        }
    }
}

fn antiga_na_nova(nova: &Roleta, antiga: &Value) -> Value {
    let mut v = json!(nova);
    for campo in ["presente", "fatias"] {
        if let Some(valor) = antiga.get(campo) {
            v[campo] = valor.clone();
        }
    }
    v
}

impl Config {
    /// Traz para o formato de hoje o que uma versão anterior guardou.
    pub fn atualizar(mut self) -> Self {
        self.textos_do_pix();
        if self.livepix.versao == 0 {
            self.livepix.versao = 1;
            self.livepix.mostra_mensagem = true;
        }
        if let Some(antiga) = self.roleta.take() {
            // Uma roleta que não dá para ler deixa a de fábrica no lugar.
            let _ = self.trocar("roleta", antiga);
        }
        if let Some(custo) = self.pontos.custo_roleta.take() {
            for c in self.comandos.iter_mut().filter(|c| c.faz == Faz::Girar) {
                c.custo = custo;
            }
        }
        if self.integra.chave.is_empty() {
            self.integra.trocar_chave();
        }
        self.alertas.estrear_o_milhao();
        // Só ao abrir: com o painel aberto, um Desfazer ainda pode querer o overlay.
        let cenas = &self.cenas;
        let usado = |id: &str| {
            let mut camadas = cenas.iter().flat_map(|c| &c.camadas);
            camadas.any(|x| x.overlay == id)
        };
        self.overlays.retain(|o| !o.solto || usado(&o.id));
        self
    }

    /// Os textos de fábrica da 4.64 diziam o nome do site, que o TikTok não
    /// aceita. Quem escreveu o próprio texto fica com ele.
    fn textos_do_pix(&mut self) {
        let t = &mut self.alertas.eventos;
        for tela in [&mut t.pix, &mut t.pix_maior] {
            if tela.texto == "mandou um Pix" {
                tela.texto = "mandou um {pix}".into();
            }
        }
        if t.pix_assinatura.texto == "assinou pelo LivePix" {
            t.pix_assinatura.texto = "virou assinante".into();
        }
        for frase in &mut self.voz.agradecer.pix.frases {
            if frase == "Obrigado {nome} pelo Pix" {
                *frase = "Obrigado {nome} pelo {pix}".into();
            }
        }
    }

    /// Troca uma seção inteira; recusa o que não couber no formato.
    pub fn trocar(&mut self, secao: &str, valor: Value) -> Result<(), String> {
        fn ler<T: DeserializeOwned>(destino: &mut T, valor: Value) -> Result<(), String> {
            *destino = serde_json::from_value(valor).map_err(|e| e.to_string())?;
            Ok(())
        }
        fn lista<T: DeserializeOwned>(
            destino: &mut Vec<T>,
            valor: Value,
            id: impl Fn(&T) -> &String,
        ) -> Result<(), String> {
            let mut nova: Vec<T> = Vec::new();
            ler(&mut nova, valor)?;
            let mut vistos = HashSet::new();
            if nova.len() > MAX_LISTA || !nova.iter().all(|x| vistos.insert(id(x))) {
                return Err(format!("cabem até {MAX_LISTA}, cada um com o seu nome"));
            }
            *destino = nova;
            Ok(())
        }
        match secao {
            "usuario" => ler(&mut self.usuario, valor),
            "cena" => ler(&mut self.cena, valor),
            "regras" => ler(&mut self.regras, valor),
            "alertas" => {
                ler(&mut self.alertas, valor)?;
                self.textos_do_pix();
                Ok(())
            }
            "local" => ler(&mut self.local, valor),
            "voz" => {
                ler(&mut self.voz, valor)?;
                self.textos_do_pix();
                Ok(())
            }
            "meta" => ler(&mut self.meta, valor),
            "roleta" => {
                let mut antiga = Roleta::primeira();
                antiga.fatias.clear();
                let campos = antiga_na_nova(&antiga, &valor);
                ler(&mut antiga, campos)?;
                self.roletas = vec![antiga];
                Ok(())
            }
            "roletas" => lista(&mut self.roletas, valor, |r: &Roleta| &r.id),
            "enquetes" => lista(&mut self.enquetes, valor, |e: &Enquete| &e.id),
            "leilao" => ler(&mut self.leilao, valor),
            "musica" => ler(&mut self.musica, valor),
            "jogos" => {
                let mut novos = Jogos::default();
                ler(&mut novos, valor)?;
                if novos.palavra.lista.len().max(novos.quiz.lista.len()) > MAX_LISTA {
                    return Err(format!(
                        "cabem até {MAX_LISTA} palavras e {MAX_LISTA} perguntas"
                    ));
                }
                self.jogos = novos;
                Ok(())
            }
            "minecraft" => {
                // Como a senha do OBS: sem ela no pedido, fica a de antes.
                let antes = self.minecraft.senha.clone();
                let mudou = valor.get("senha").is_some();
                let mut novo = Minecraft::default();
                ler(&mut novo, valor)?;
                if !mudou {
                    novo.senha = antes;
                }
                novo.endereco = novo.endereco.trim().to_owned();
                self.minecraft = novo;
                Ok(())
            }
            "cenas" => {
                let mut novas: Vec<CenaDoApp> = Vec::new();
                ler(&mut novas, valor)?;
                conferir_cenas(&novas)?;
                self.cenas = novas;
                Ok(())
            }
            "discord" => {
                // Como a senha do OBS: sem ele no pedido, fica o de antes.
                let antes = self.discord.endereco.clone();
                let mudou = valor.get("endereco").is_some();
                let mut novo = self.discord.clone();
                ler(&mut novo, valor)?;
                if !mudou {
                    novo.endereco = antes;
                }
                novo.endereco = novo.endereco.trim().to_owned();
                if !novo.endereco.is_empty() && !do_discord(&novo.endereco) {
                    return Err("esse não é um endereço de webhook do Discord".into());
                }
                self.discord = novo;
                Ok(())
            }
            "comandos" => {
                let mut novos: Vec<ComandoDoChat> = Vec::new();
                ler(&mut novos, valor)?;
                if novos.len() > MAX_COMANDOS {
                    return Err(format!("cabem até {MAX_COMANDOS} comandos"));
                }
                crate::motor::comunidade::conferir_comandos(&novos)?;
                self.comandos = novos;
                Ok(())
            }
            "geral" => {
                let mut novo = Geral::default();
                ler(&mut novo, valor)?;
                novo.conferir()?;
                self.geral = novo;
                Ok(())
            }
            "batalha" => ler(&mut self.batalha, valor),
            "salvar" => ler(&mut self.salvar, valor),
            "maratona" => ler(&mut self.maratona, valor),
            "pontos" => ler(&mut self.pontos, valor),
            "overlays" => {
                let mut novos: Vec<Overlay> = Vec::new();
                ler(&mut novos, valor)?;
                conferir_overlays(&novos)?;
                self.overlays = novos;
                Ok(())
            }
            "biblioteca" => {
                let mut nova = Biblioteca::default();
                ler(&mut nova, valor)?;
                if nova.mesa.len() > MAX_MESA {
                    return Err(format!("a mesa de sons tem lugar para {MAX_MESA} botões"));
                }
                self.biblioteca = nova;
                Ok(())
            }
            "presentes_favoritos" => {
                let mut novos: Vec<String> = Vec::new();
                ler(&mut novos, valor)?;
                if novos.len() > 3000 || novos.iter().any(|n| n.len() > 200) {
                    return Err("favoritos demais".into());
                }
                self.presentes_favoritos = novos;
                Ok(())
            }
            "presentes_meus" => {
                let mut novos: Vec<PresenteMeu> = Vec::new();
                ler(&mut novos, valor)?;
                let mut nomes = HashSet::new();
                for p in &mut novos {
                    p.nome = p.nome.trim().chars().take(80).collect();
                    if p.nome.is_empty() {
                        return Err("escreva o nome do presente".into());
                    }
                    if !nomes.insert(p.nome.to_lowercase()) {
                        return Err(format!("o presente {} já está na lista", p.nome));
                    }
                }
                if novos.len() > MAX_PRESENTES_MEUS {
                    return Err(format!("cabem até {MAX_PRESENTES_MEUS} presentes seus"));
                }
                self.presentes_meus = novos;
                Ok(())
            }
            "mimos" => {
                let mut novos: BTreeMap<String, Value> = BTreeMap::new();
                ler(&mut novos, valor)?;
                let grande = |(k, v): (&String, &Value)| k.len() > 600 || v.to_string().len() > 300;
                if novos.len() > 3000 || novos.iter().any(grande) {
                    return Err("animações demais nos presentes".into());
                }
                self.mimos = novos;
                Ok(())
            }
            "teclas" => ler(&mut self.teclas, valor),
            "metas" => lista(&mut self.metas, valor, |m: &MetaDaTela| &m.id),
            "contadores" => lista(&mut self.contadores, valor, |c: &Contador| &c.id),
            "tikfinity" => {
                let mut novo = Tikfinity::default();
                ler(&mut novo, valor)?;
                let antes = &mut self.tikfinity;
                (antes.ligado, antes.automatico) = (novo.ligado, novo.automatico);
                Ok(())
            }
            "livepix" => ler(&mut self.livepix, valor),
            "voicemod" => {
                let antes = self.voicemod.chave.clone();
                let mudou = valor.get("chave").is_some();
                let mut novo = Voicemod::default();
                ler(&mut novo, valor)?;
                novo.chave = if mudou {
                    novo.chave.trim().to_owned()
                } else {
                    antes
                };
                self.voicemod = novo;
                Ok(())
            }
            "elevenlabs" => {
                let guardada = valor.get("chave").is_none();
                let guardada = guardada.then(|| self.elevenlabs.chave.clone());
                let mut novo = Elevenlabs::default();
                ler(&mut novo, valor)?;
                novo.chave = guardada.unwrap_or_else(|| novo.chave.trim().to_owned());
                novo.favoritas.truncate(200);
                novo.recentes.truncate(12);
                self.elevenlabs = novo;
                Ok(())
            }
            "obs" => {
                // O painel nunca recebe a senha; sem ela no pedido, fica a de antes.
                let guardada = valor.get("senha").is_none().then(|| self.obs.senha.clone());
                ler(&mut self.obs, valor)?;
                if let Some(senha) = guardada {
                    self.obs.senha = senha;
                }
                Ok(())
            }
            _ => Err(format!("seção desconhecida: {secao}")),
        }
    }

    // ---- perfil geral ----

    /// A ação na posição `i`: primeiro as do perfil em uso, depois as gerais.
    pub fn regra(&self, i: usize) -> &Regra {
        let daqui = self.regras.len();
        self.regras.get(i).unwrap_or_else(|| &self.geral.regras[i - daqui])
    }

    /// As posições das ações que valem agora. Uma que o perfil também tem, com o
    /// mesmo nome interno, vale como está no perfil.
    pub fn regras_valendo(&self) -> Vec<usize> {
        let daqui = self.regras.len();
        let gerais = self.geral.regras.iter().enumerate();
        let gerais = gerais
            .filter(|(_, r)| self.geral.ligado && !self.regras.iter().any(|d| d.id == r.id))
            .map(|(i, _)| daqui + i);
        (0..daqui).chain(gerais).collect()
    }

    pub fn todas_as_regras(&self) -> impl Iterator<Item = &Regra> {
        self.regras_valendo().into_iter().map(|i| self.regra(i))
    }

    /// Os comandos gerais e os do perfil. Com a mesma palavra, vale o do perfil.
    pub fn todos_os_comandos(&self) -> impl Iterator<Item = &ComandoDoChat> {
        let do_perfil = |g: &ComandoDoChat| {
            let igual = |p: &String| {
                let p = p.trim().to_lowercase();
                move |q: &String| q.trim().to_lowercase() == p
            };
            self.comandos.iter().any(|c| {
                let repete = |p: &String| c.palavras().any(igual(p));
                c.id == g.id || (c.ligado && g.palavras().any(repete))
            })
        };
        let gerais = self.geral.comandos.iter();
        gerais
            .filter(move |g| self.geral.ligado && !do_perfil(g))
            .chain(&self.comandos)
    }

    /// Passa uma ação ou um comando do perfil em uso para o geral, ou de volta.
    /// Nos outros perfis, sai a cópia que for igual.
    pub fn mudar_de_perfil(&mut self, campo: &str, id: &str, geral: bool) -> Result<(), String> {
        fn passar<T: Clone>(
            de: &mut Vec<T>,
            para: &mut Vec<T>,
            e: impl Fn(&T) -> bool,
        ) -> Option<T> {
            let i = de.iter().position(&e)?;
            let um = de.remove(i);
            para.retain(|x| !e(x));
            para.push(um.clone());
            Some(um)
        }
        let passou = if campo == "regras" {
            let (mut daqui, mut dela) = (self.regras.clone(), self.geral.regras.clone());
            let e = |r: &Regra| r.id == id && r.nova;
            let (de, para) = if geral { (&mut daqui, &mut dela) } else { (&mut dela, &mut daqui) };
            let um = passar(de, para, e).map(|r| json!(r));
            (self.regras, self.geral.regras) = (daqui, dela);
            um
        } else {
            let (mut daqui, mut dela) = (self.comandos.clone(), self.geral.comandos.clone());
            let e = |c: &ComandoDoChat| c.id == id;
            let (de, para) = if geral { (&mut daqui, &mut dela) } else { (&mut dela, &mut daqui) };
            let um = passar(de, para, e).map(|c| json!(c));
            crate::motor::comunidade::conferir_comandos(&daqui)?;
            crate::motor::comunidade::conferir_comandos(&dela)?;
            (self.comandos, self.geral.comandos) = (daqui, dela);
            um
        };
        let passou = passou.ok_or("isso não existe mais")?;
        if geral {
            for p in &mut self.perfis {
                if let Some(lista) = p.config[campo].as_array_mut() {
                    lista.retain(|x| *x != passou);
                }
            }
        }
        Ok(())
    }

    /// Tudo o que muda junto quando a pessoa troca de perfil.
    pub fn retrato(&self) -> Value {
        json!({
            "cena": self.cena, "regras": self.regras, "voz": self.voz, "meta": self.meta,
            "roletas": self.roletas, "enquetes": self.enquetes, "leilao": self.leilao, "comandos": self.comandos, "musica": self.musica, "batalha": self.batalha, "salvar": self.salvar, "maratona": self.maratona,
            "pontos": self.pontos, "alertas": self.alertas, "metas": self.metas,
            "contadores": self.contadores,
        })
    }

    pub fn vestir(&mut self, retrato: &Value) -> Result<(), String> {
        for (secao, valor) in retrato.as_object().into_iter().flatten() {
            self.trocar(secao, valor.clone())?;
        }
        // Um perfil guardado por uma versão antiga.
        self.alertas.estrear_o_milhao();
        Ok(())
    }

    /// O perfil novo mantém a cara e a voz da live e começa sem ações.
    fn retrato_novo(&self) -> Value {
        let antigas = self.regras.iter().filter(|r| !r.nova).cloned().collect();
        Self {
            cena: self.cena.clone(),
            alertas: self.alertas.clone(),
            voz: self.voz.clone(),
            regras: antigas,
            ..Self::default()
        }
        .retrato()
    }

    /// Guarda o perfil em uso antes de sair dele.
    fn guardar_perfil(&mut self) {
        let retrato = self.retrato();
        if let Some(p) = self.perfis.get_mut(self.perfil) {
            p.config = retrato;
        }
    }

    /// Sem a posição, vale o perfil em uso.
    pub fn mexer_perfil(
        &mut self,
        acao: &str,
        indice: Option<usize>,
        nome: &str,
    ) -> Result<(), String> {
        self.guardar_perfil();
        let qual = indice.unwrap_or(self.perfil);
        let nome = nome.trim();
        let deste = self.perfis.get(qual).ok_or("perfil não existe")?.clone();
        let ou = |outro: String| match nome {
            "" => outro,
            nome => nome.to_owned(),
        };
        let alvo = match acao {
            "usar" => qual,
            "renomear" => {
                self.perfis[qual].nome = ou(deste.nome);
                return Ok(());
            }
            "novo" => {
                let (nome, config) = (ou("Novo perfil".into()), self.retrato_novo());
                self.perfis.push(Perfil { nome, config });
                self.perfis.len() - 1
            }
            "duplicar" => {
                let nome = ou(format!("{} 2", deste.nome));
                self.perfis.push(Perfil { nome, ..deste });
                self.perfis.len() - 1
            }
            "apagar" if self.perfis.len() > 1 => {
                self.perfis.remove(qual);
                if qual != self.perfil {
                    self.perfil -= usize::from(qual < self.perfil);
                    return Ok(());
                }
                0
            }
            _ => return Err("não dá para fazer isso com o perfil".into()),
        };
        let retrato = self.perfis[alvo].config.clone();
        self.perfil = alvo;
        self.vestir(&retrato)
    }
}

/// Ações e comandos que valem junto com o perfil em uso, seja qual for. O que é
/// igual em toda live se monta uma vez só.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Geral {
    pub ligado: bool,
    pub regras: Vec<Regra>,
    pub comandos: Vec<ComandoDoChat>,
}

impl Default for Geral {
    fn default() -> Self {
        Self { ligado: true, regras: Vec::new(), comandos: Vec::new() }
    }
}

impl Geral {
    fn conferir(&mut self) -> Result<(), String> {
        // Só as da página Ações; as da versão 1.0 são de cada perfil.
        for r in &mut self.regras {
            r.nova = true;
        }
        if self.comandos.len() > MAX_COMANDOS {
            return Err(format!("cabem até {MAX_COMANDOS} comandos"));
        }
        crate::motor::comunidade::conferir_comandos(&self.comandos)
    }
}

/// Um conjunto completo de aparência e regras, por exemplo um por jogo.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Perfil {
    pub nome: String,
    pub config: Value,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Regra {
    pub id: String,
    pub nome: String,
    pub ligada: bool,
    /// Feita na página Ações: todas as ações valem, por cima do que as páginas
    /// Alertas e Voz fazem. As outras vêm da versão 1.0.
    pub nova: bool,
    /// Só organiza a lista do painel.
    pub pasta: String,
    pub modo: Modo,
    pub combo: NoCombo,
    /// Em cem vezes, quantas dispara.
    pub chance: u8,
    /// Só dispara quando nenhuma regra comum serve para o mesmo evento.
    pub reserva: bool,
    pub quem: Quem,
    pub grupos: Grupos,
    /// Segundos entre dois disparos, no geral e por pessoa.
    pub espera: u32,
    pub espera_pessoa: u32,
    pub gatilho: Gatilho,
    pub acoes: Vec<Passo>,
}

impl Default for Regra {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            ligada: false,
            nova: false,
            pasta: String::new(),
            modo: Modo::Ordem,
            combo: NoCombo::Fim,
            chance: 100,
            reserva: false,
            quem: Quem::Todos,
            grupos: Grupos::default(),
            espera: 0,
            espera_pessoa: 0,
            gatilho: Gatilho::default(),
            acoes: Vec::new(),
        }
    }
}

/// Como as ações de uma regra se sucedem.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Modo {
    /// Cada espera conta a partir da ação anterior.
    #[default]
    Ordem,
    /// Cada espera conta do começo.
    Juntas,
    /// Uma só, na sorte.
    Sorteia,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoCombo {
    /// Uma vez, com o total.
    #[default]
    Fim,
    Cada,
}

/// Uma ação e quantos segundos esperar antes dela.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Passo {
    #[serde(flatten)]
    pub acao: Acao,
    #[serde(default, skip_serializing_if = "sem_espera")]
    pub depois: f64,
}

impl From<Acao> for Passo {
    fn from(acao: Acao) -> Self {
        Self { acao, depois: 0.0 }
    }
}

fn sem_espera(depois: &f64) -> bool {
    *depois == 0.0
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Quem {
    #[default]
    Todos,
    Seguidores,
    /// Mandou presente nesta live.
    Apoiadores,
    Assinantes,
    Moderadores,
    Ninguem,
    /// Quem for de algum dos grupos marcados.
    Escolhidos,
}

/// Os grupos marcados em "Escolhidos": basta ser de um.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Grupos {
    pub seguidores: bool,
    pub apoiadores: bool,
    pub assinantes: bool,
    pub moderadores: bool,
    /// Membros do clube de fãs, a partir de um nível.
    pub clube: bool,
    pub nivel: u32,
    /// O @ de quem entra sempre.
    pub pessoas: Vec<String>,
}

impl Default for Grupos {
    fn default() -> Self {
        Self {
            seguidores: false,
            apoiadores: false,
            assinantes: false,
            moderadores: true,
            clube: false,
            nivel: 1,
            pessoas: Vec::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "tipo", rename_all = "snake_case")]
pub enum Gatilho {
    Presente {
        /// Nome ou número do presente; vazio aceita qualquer um.
        #[serde(default)]
        presente: String,
        /// Moedas do combo inteiro; zero no máximo não limita.
        #[serde(default)]
        min_moedas: u64,
        #[serde(default)]
        max_moedas: u64,
        /// Quantos do mesmo presente, contando o combo.
        #[serde(default)]
        min_quantidade: u32,
    },
    Seguir,
    Compartilhar,
    Entrar,
    Assinar,
    /// Chega um Pix, uma assinatura ou uma recompensa do LivePix.
    Pix {
        #[serde(default)]
        de: DePix,
        /// Em reais; zero vale para qualquer um.
        #[serde(default)]
        min: f64,
    },
    Curtidas {
        cada: u64,
    },
    Comentario {
        #[serde(default)]
        como: Como,
        /// A versão 1.0 só tinha o começo da mensagem, com este outro nome.
        #[serde(default, alias = "comeca")]
        texto: String,
    },
    Relogio {
        minutos: u32,
        /// Maior que `minutos`, sorteia o intervalo entre os dois.
        #[serde(default)]
        ate: u32,
    },
    Tecla {
        #[serde(default)]
        tecla: String,
    },
    /// Uma vez, quando a live entra no ar.
    Inicio,
    /// A primeira vez de cada pessoa na live.
    Primeira {
        #[serde(default)]
        de: Primeira,
    },
    Meta {
        /// Vazia vale para todas.
        #[serde(default)]
        meta: String,
        #[serde(default)]
        quando: Quando,
    },
    /// Alguém subiu no nível de doador do TikTok.
    Doador {
        /// Zero vale para qualquer subida.
        #[serde(default)]
        nivel: u32,
    },
    Roleta {
        #[serde(default)]
        roleta: String,
        /// O texto da fatia; vazio vale para todas.
        #[serde(default)]
        fatia: String,
    },
    Batalha {
        /// Sem lado, vale quando qualquer batalha acaba, até empatada.
        #[serde(default)]
        lado: Option<i32>,
    },
    Enquete {
        #[serde(default)]
        enquete: String,
        #[serde(default)]
        opcao: String,
    },
    Nivel {
        /// Zero vale para qualquer um.
        #[serde(default)]
        nivel: u32,
    },
    Leilao,
    /// O tempo da maratona acabou.
    Maratona,
    /// O Reset ou Salvar começou ou teve um desfecho.
    Salvar {
        #[serde(default)]
        quando: NoSalvar,
    },
    /// Um jogo da tela terminou.
    Jogo {
        /// Vazio vale para todos.
        #[serde(default)]
        qual: String,
        #[serde(default)]
        resultado: FimDeJogo,
    },
    Clube {
        /// Dispara ao alcançar este nível; zero, em qualquer um.
        #[serde(default)]
        nivel: u32,
    },
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FimDeJogo {
    #[default]
    Venceu,
    /// O chefão ganhou, ou o tempo acabou sem ninguém acertar.
    Perdeu,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Como {
    #[default]
    Comeca,
    Contem,
    Igual,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Primeira {
    #[default]
    Presente,
    Comentario,
}

impl Default for Gatilho {
    fn default() -> Self {
        Self::Presente {
            presente: String::new(),
            min_moedas: 0,
            max_moedas: 0,
            min_quantidade: 0,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Tamanho {
    #[default]
    Normal,
    Grande,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "tipo", rename_all = "snake_case")]
pub enum Acao {
    Alerta {
        #[serde(default)]
        tamanho: Tamanho,
        /// Desenho do alerta; quem conhece os nomes é a página.
        #[serde(default)]
        estilo: String,
        #[serde(default)]
        texto: String,
        #[serde(default = "cinco")]
        segundos: u32,
        /// Overlay de alerta que mostra este; vazio vale para todos.
        #[serde(default)]
        overlay: String,
        /// Imagem da pessoa no lugar da do presente.
        #[serde(default)]
        imagem: String,
        /// Ajustes da animação: quem conhece os campos é a página.
        #[serde(default)]
        opcoes: Value,
        /// Vazio toca o som da animação, a menos que a regra tenha um som.
        #[serde(default, skip_serializing_if = "String::is_empty")]
        som: String,
    },
    Som {
        som: String,
        #[serde(default = "cem")]
        volume: u8,
    },
    Voz {
        texto: String,
    },
    Tecla {
        tecla: String,
        #[serde(default = "oitenta_ms")]
        ms: u32,
        #[serde(default = "uma")]
        vezes: u32,
    },
    Tempo {
        segundos: i64,
    },
    Roleta {
        /// Vazia é a primeira ligada.
        #[serde(default)]
        roleta: String,
    },
    RoletaZerar {
        roleta: String,
    },
    Batalha,
    BatalhaFim,
    BatalhaSomar {
        #[serde(default)]
        lado: usize,
        quanto: i64,
    },
    BatalhaTempo {
        segundos: i64,
    },
    MaratonaDobro {
        segundos: i64,
    },
    Enquete {
        id: String,
    },
    EnqueteFim,
    Leilao {
        #[serde(default)]
        item: String,
    },
    LeilaoFim,
    LeilaoTempo {
        segundos: i64,
    },
    Pontos {
        quantos: i64,
    },
    /// Quem digitar primeiro ganha.
    /// Zero usa o padrão da página de pontos.
    Chuva {
        #[serde(default)]
        pontos: i64,
        #[serde(default)]
        vagas: i64,
        #[serde(default)]
        segundos: i64,
    },
    /// Muda a cena do app.
    Cena {
        cena: String,
        #[serde(default)]
        volta: f64,
    },
    /// Um pedido HTTP a outro programa.
    Pedido {
        #[serde(default)]
        metodo: Metodo,
        endereco: String,
        #[serde(default)]
        corpo: String,
    },
    MusicaPausar,
    MusicaProxima,
    /// Abre um jogo da tela no lugar do que estiver aberto.
    Jogo {
        qual: QualJogo,
    },
    /// Um comando do Minecraft por linha.
    Minecraft {
        comando: String,
    },
    /// Os alertas do próprio LivePix, no painel de lá.
    Livepix {
        #[serde(default)]
        fazer: NoLivepix,
    },
    /// Um som ou a voz do Voicemod aberto no computador.
    Voicemod {
        #[serde(default)]
        fazer: NoVoicemod,
        /// O `id` do som ou da voz.
        #[serde(default)]
        qual: String,
        /// Segundos até a voz de antes voltar, ou até parar os sons.
        #[serde(default)]
        volta: f64,
    },
    Overlay {
        overlay: String,
        #[serde(default)]
        fazer: Fazer,
        /// Segundos até desfazer sozinho; zero não volta.
        #[serde(default)]
        volta: f64,
    },
    Obs {
        #[serde(default = "cena")]
        fazer: Fazer,
        /// Numa fonte, vazio é a cena no ar.
        #[serde(default)]
        cena: String,
        #[serde(default)]
        fonte: String,
        #[serde(default)]
        volta: f64,
    },
    Placar {
        quanto: i64,
        #[serde(default)]
        overlay: String,
    },
    /// Zera o que um overlay conta, como a tecla dele.
    Zerar {
        overlay: String,
    },
    Contador {
        contador: String,
        /// Zero volta o contador ao começo.
        #[serde(default = "um_a_mais")]
        quanto: i64,
    },
    /// Segura os alertas; zero espera alguém soltar.
    Pausar {
        #[serde(default)]
        segundos: f64,
    },
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Fazer {
    #[default]
    Mostra,
    Esconde,
    Alterna,
    /// Só no OBS: troca a cena no ar.
    Cena,
    /// Só no OBS: salva o replay, começa ou para de gravar, liga ou desliga o som.
    Replay,
    Gravar,
    Mudo,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoLivepix {
    #[default]
    Pular,
    Repetir,
    Pausar,
    Voltar,
    Alternar,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DePix {
    #[default]
    Pix,
    Assinatura,
    Recompensa,
    /// Pix e assinatura.
    Tudo,
}

/// Pix pelo LivePix. Os códigos da pessoa não ficam aqui: ver `livepix::Conta`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Livepix {
    pub mostra_valor: bool,
    /// O R$ junto do valor, e "reais" na voz.
    pub mostra_simbolo: bool,
    pub fala_nome: bool,
    pub fala_valor: bool,
    /// Diz `taxa` quando quem mandou pagou a taxa do Pix.
    pub fala_taxa: bool,
    pub taxa: String,
    pub mostra_mensagem: bool,
    pub fala_mensagem: bool,
    /// Quantas moedas cada real vale nas metas, nos rankings e na maratona.
    pub por_real: f64,
    pub nas_metas: bool,
    pub nos_rankings: bool,
    pub na_maratona: bool,
    /// "tema" usa a animação e o tema da pessoa; "mensagem" põe a imagem em
    /// cima e a mensagem de quem mandou em destaque.
    pub visual: String,
    /// A cor do bloco, da borda e do valor na faixa com a mensagem.
    pub cor: String,
    /// Zero é a 4.64, que nascia com a mensagem desligada.
    #[serde(default)]
    pub versao: u8,
    /// Como o Pix se chama na live, onde o texto tem `{pix}`. O TikTok não
    /// aceita qualquer palavra.
    pub nome: String,
    /// Texto da tela de quem renova; `{meses}` é há quanto tempo assina.
    pub renovou: String,
    /// A frase da voz para assinatura. A do Pix é `voz.agradecer.pix`.
    pub fala_assinatura: String,
    /// A voz só dos agradecimentos do Pix. Vazio e zero usam a do chat.
    pub voz: String,
    pub velocidade: f64,
    pub tom: f64,
    pub efeito: String,
}

impl Default for Livepix {
    fn default() -> Self {
        Self {
            mostra_valor: true,
            mostra_simbolo: false,
            fala_nome: true,
            fala_valor: false,
            fala_taxa: true,
            taxa: "e ainda cobriu a taxa".into(),
            mostra_mensagem: true,
            fala_mensagem: false,
            por_real: 10.0,
            nas_metas: true,
            nos_rankings: true,
            na_maratona: true,
            visual: "tema".into(),
            cor: "#1b2c56".into(),
            versao: 1,
            nome: "Pix".into(),
            renovou: "completou {meses} meses de assinatura".into(),
            fala_assinatura: "Obrigado {nome} pela assinatura".into(),
            voz: String::new(),
            velocidade: 0.0,
            tom: 0.0,
            efeito: String::new(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoVoicemod {
    #[default]
    Som,
    Parar,
    Voz,
    Sorteia,
    /// O efeito de voz, sem trocar qual.
    Liga,
    Desliga,
    /// Ouvir no fone a própria voz mudada, ou parar.
    Fone,
}

fn um_a_mais() -> i64 {
    1
}
fn cena() -> Fazer {
    Fazer::Cena
}
fn uma() -> u32 {
    1
}
fn cinco() -> u32 {
    5
}
fn cem() -> u8 {
    100
}
fn oitenta_ms() -> u32 {
    80
}

/// A página Alertas: qual animação cada acontecimento ganha.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Alertas {
    /// Ligado quando o painel grava pela primeira vez. Daí em diante quem
    /// escolhe o alerta de presente, seguidor, compartilhamento, assinatura e
    /// curtidas é esta seção; as regras seguem com voz, teclas e o resto.
    pub ativo: bool,
    /// A última faixa que couber nas moedas do combo vale.
    pub faixas: Vec<Tela>,
    /// Presente com alerta só dele, pelo nome que o TikTok manda.
    pub presentes: BTreeMap<String, Tela>,
    pub eventos: TelasDeEvento,
    pub combo: Combo,
    pub marcos: MarcosSociais,
    pub fila: FilaDeAlertas,
    /// Ajustes que só a página conhece.
    pub geral: Value,
}

/// Os marcos ligados (de 100 a 1.000.000) de cada contagem.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct LadosDoMarco {
    /// O que se ganhou nesta live.
    pub live: Vec<u32>,
    /// O total da conta, que dispara uma vez só.
    pub conta: Vec<u32>,
    /// O número que dispara cada animação, quando a pessoa trocou: {"10000": 3000}.
    pub numeros: BTreeMap<String, f64>,
}

impl Default for LadosDoMarco {
    fn default() -> Self {
        Self {
            live: vec![10_000, 100_000, 1_000_000],
            conta: vec![10_000, 100_000, 1_000_000],
            numeros: BTreeMap::new(),
        }
    }
}

/// Curtida só tem marco da live.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct SoDaLive {
    pub live: Vec<u32>,
    pub numeros: BTreeMap<String, f64>,
}

impl Default for SoDaLive {
    fn default() -> Self {
        Self {
            live: LadosDoMarco::default().live,
            numeros: BTreeMap::new(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct MarcosSociais {
    pub seguidores: LadosDoMarco,
    pub curtidas: SoDaLive,
    pub volume: f64,
}

impl Alertas {
    /// Liga o marco de 1.000.000 onde o de 100.000 já estava, uma vez só. A marca
    /// fica em `geral`, que o painel também lê e devolve.
    fn estrear_o_milhao(&mut self) {
        if self.geral["milhao"] == true {
            return;
        }
        if !self.geral.is_object() {
            self.geral = json!({});
        }
        self.geral["milhao"] = json!(true);
        let m = &mut self.marcos;
        let listas = [&mut m.seguidores.live, &mut m.seguidores.conta, &mut m.curtidas.live];
        for l in listas {
            if l.contains(&100_000) && !l.contains(&1_000_000) {
                l.push(1_000_000);
            }
        }
    }
}

impl Default for MarcosSociais {
    fn default() -> Self {
        Self {
            seguidores: LadosDoMarco::default(),
            curtidas: SoDaLive::default(),
            volume: 80.0,
        }
    }
}

/// O que aparece: a animação, o texto, o som e por quanto tempo. Os números
/// vêm de campos livres do painel, por isso aceitam fração.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Tela {
    /// Moedas a partir das quais a faixa vale.
    pub de: f64,
    /// De quantas em quantas curtidas aparece.
    pub cada: f64,
    pub ligado: bool,
    pub desligado: bool,
    /// Nome da animação na página; "nada" não mostra.
    pub cena: String,
    /// "cena" é o som da animação e "nenhum" é mudo; o resto é um arquivo.
    pub som: String,
    pub volume: f64,
    pub dura: f64,
    pub texto: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub imagem: String,
}

impl Default for Tela {
    fn default() -> Self {
        Self {
            de: 0.0,
            cada: 1_000.0,
            ligado: true,
            desligado: false,
            cena: "toque".into(),
            som: "cena".into(),
            volume: 70.0,
            dura: 4.0,
            texto: String::new(),
            imagem: String::new(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct TelasDeEvento {
    pub seguir: Tela,
    pub compartilhar: Tela,
    pub assinar: Tela,
    pub curtidas: Tela,
    /// Do LivePix. O `de` de cada uma é em reais.
    #[serde(default = "tela_do_pix")]
    pub pix: Tela,
    #[serde(default = "tela_do_pix_maior")]
    pub pix_maior: Tela,
    #[serde(default = "tela_da_assinatura")]
    pub pix_assinatura: Tela,
}

fn tela_do_pix() -> Tela {
    Tela {
        cena: "bau".into(),
        dura: 4.8,
        texto: "mandou um {pix}".into(),
        ..Default::default()
    }
}

fn tela_do_pix_maior() -> Tela {
    Tela {
        de: 50.0,
        cena: "cometa".into(),
        volume: 80.0,
        dura: 6.4,
        texto: "mandou um {pix}".into(),
        ..Default::default()
    }
}

fn tela_da_assinatura() -> Tela {
    Tela {
        cena: "palco".into(),
        volume: 75.0,
        dura: 5.5,
        texto: "virou assinante".into(),
        ..Default::default()
    }
}

impl Default for TelasDeEvento {
    fn default() -> Self {
        Self {
            seguir: Tela::default(),
            compartilhar: Tela::default(),
            assinar: Tela::default(),
            curtidas: Tela::default(),
            pix: tela_do_pix(),
            pix_maior: tela_do_pix_maior(),
            pix_assinatura: tela_da_assinatura(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Combo {
    /// O combo de presente ganha as cenas de 100, 1.000, 10.000 e 100.000.
    /// Follow e curtida têm os próprios marcos, em [`MarcosSociais`].
    pub presentes: bool,
    /// Explosão extra em cada marco.
    pub ligado: bool,
    pub marcos: Vec<f64>,
    /// O som sobe um tom a cada presente.
    pub sobe: bool,
    /// Animação escolhida para "100", "1000" e "10000" (ou "variar"). Sem o campo,
    /// o painel entende que a configuração é antiga e a atualiza uma vez.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cenas: Option<BTreeMap<String, String>>,
    /// O número que dispara cada cena, quando a pessoa trocou: {"10000": 3000}.
    /// As chaves são sempre 100, 1000, 10000 e 100000, o lugar de cada cena.
    pub numeros: BTreeMap<String, f64>,
    /// A soma dos presentes da live inteira. Não é combo.
    pub meta: MetaDaLiveInteira,
}

/// Mesmo formato do combo, e as mesmas cenas de 10.000 e 100.000.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct MetaDaLiveInteira {
    /// Quais estão ligadas.
    pub marcos: Vec<f64>,
    pub numeros: BTreeMap<String, f64>,
    pub cenas: BTreeMap<String, String>,
}

impl Default for MetaDaLiveInteira {
    fn default() -> Self {
        let cenas = [("10000", "subida"), ("100000", "drones")];
        Self {
            marcos: vec![10_000.0, 100_000.0],
            numeros: BTreeMap::new(),
            cenas: cenas.map(|(m, c)| (m.into(), c.into())).into(),
        }
    }
}

impl Default for Combo {
    fn default() -> Self {
        Self {
            presentes: true,
            ligado: false,
            marcos: Vec::new(),
            sobe: false,
            cenas: None,
            numeros: BTreeMap::new(),
            meta: MetaDaLiveInteira::default(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct FilaDeAlertas {
    pub ordem: Ordem,
    /// Quantos podem esperar; passou disso, sai o de menor valor.
    pub max: f64,
    /// Moedas a partir das quais o alerta troca o que está na tela; zero desliga.
    pub fura: f64,
    /// O combo cresce num alerta só, em vez de virar um a cada presente.
    pub junta: bool,
    /// Segundos vazios entre dois alertas.
    pub pausa: f64,
}

impl Default for FilaDeAlertas {
    fn default() -> Self {
        Self {
            ordem: Ordem::Chegada,
            max: 40.0,
            fura: 0.0,
            junta: true,
            pausa: 0.0,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Ordem {
    #[default]
    Chegada,
    Maior,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Voz {
    /// Ligado quando a página Voz grava pela primeira vez. Daí em diante os
    /// agradecimentos vêm de `agradecer`, e não da ação de voz das regras.
    pub ativo: bool,
    pub ligada: bool,
    /// Nome da voz do Windows; vazio usa a padrão.
    pub voz: String,
    pub volume: u8,
    pub velocidade: f64,
    pub tom: f64,
    /// Feito pela página que toca, que é quem conhece os nomes.
    pub efeito: String,
    /// Quem tem o comentário lido em voz alta.
    pub chat: Quem,
    pub grupos: Grupos,
    pub prefixo: String,
    pub modelo: String,
    pub max_letras: usize,
    /// Segundos entre dois comentários lidos da mesma pessoa.
    pub espera_pessoa: u32,
    pub max_fila: usize,
    pub acelera: bool,
    /// Cada pessoa com uma das vozes instaladas, sempre a mesma.
    pub sortear: bool,
    pub risada: Risada,
    /// "(sussurro)" e parecidos mudam o jeito, nas vozes que obedecem.
    pub jeitos: bool,
    /// As de IA falam melhor e demoram um pouco mais para começar.
    pub caprichada: bool,
    pub filtros: Filtros,
    pub bloqueio: Bloqueio,
    pub trocas: Vec<Troca>,
    pub pessoas: Vec<VozDePessoa>,
    pub agradecer: Agradecer,
}

impl Default for Voz {
    fn default() -> Self {
        Self {
            ativo: false,
            ligada: true,
            voz: String::new(),
            volume: 80,
            velocidade: 1.0,
            tom: 1.0,
            efeito: String::new(),
            chat: Quem::Ninguem,
            grupos: Grupos::default(),
            prefixo: String::new(),
            modelo: "{nome} disse: {texto}".into(),
            max_letras: 120,
            espera_pessoa: 0,
            max_fila: 6,
            acelera: true,
            sortear: false,
            risada: Risada::default(),
            jeitos: true,
            caprichada: true,
            filtros: Filtros::default(),
            bloqueio: Bloqueio::default(),
            trocas: Vec::new(),
            pessoas: Vec::new(),
            agradecer: Agradecer::default(),
        }
    }
}

/// Quando um comentário faz a voz rir.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Risada {
    Nunca,
    /// Quem escreve "(risada)".
    #[default]
    Pedida,
    /// Também "kkkk", "hahaha" e "rsrs".
    Letras,
}

/// O que sai do comentário antes de ler. Ligado tira.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Filtros {
    pub links: bool,
    pub mencoes: bool,
    pub comandos: bool,
    pub repetidos: bool,
    pub emojis: bool,
    pub esticadas: bool,
}

impl Default for Filtros {
    fn default() -> Self {
        Self {
            links: true,
            mencoes: false,
            comandos: true,
            repetidos: true,
            emojis: true,
            esticadas: true,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Bloqueio {
    /// As do app, somadas às dela.
    pub lista_pronta: bool,
    /// Da lista do app, o que a pessoa deixa passar.
    pub liberadas: Vec<String>,
    pub palavras: Vec<String>,
    pub modo: ModoBloqueio,
}

impl Default for Bloqueio {
    fn default() -> Self {
        Self {
            lista_pronta: true,
            liberadas: Vec::new(),
            palavras: Vec::new(),
            modo: ModoBloqueio::default(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModoBloqueio {
    /// Não lê o comentário.
    #[default]
    Pular,
    /// Lê sem a palavra.
    Trocar,
}

/// Como falar uma palavra.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Troca {
    pub de: String,
    pub para: String,
}

/// Ajuste de voz só de uma pessoa; zero ou vazio usa o geral.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct VozDePessoa {
    pub usuario: String,
    pub nome: String,
    pub calada: bool,
    pub voz: String,
    pub velocidade: f64,
    pub tom: f64,
    pub efeito: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Agradecer {
    pub presentes: Agradecimento,
    pub seguir: Agradecimento,
    pub compartilhar: Agradecimento,
    pub assinar: Agradecimento,
    pub pix: Agradecimento,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Agradecimento {
    pub ligado: bool,
    /// Moedas do combo inteiro.
    pub min_moedas: u64,
    /// Uma é sorteada a cada vez.
    pub frases: Vec<String>,
    /// Frase de um presente, pelo nome que o TikTok manda.
    pub proprias: BTreeMap<String, String>,
}

impl Default for Agradecer {
    fn default() -> Self {
        let com = |ligado, min_moedas, frase: &str| Agradecimento {
            ligado,
            min_moedas,
            frases: vec![frase.into()],
            proprias: BTreeMap::new(),
        };
        Self {
            presentes: com(true, 20, "Obrigado {nome} por {quantidade} {presente}"),
            seguir: com(false, 0, "{nome} agora segue a live"),
            compartilhar: com(false, 0, "{nome} compartilhou a live"),
            assinar: com(true, 0, "{nome} assinou o canal"),
            pix: com(true, 0, "Obrigado {nome} pelo {pix}"),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TipoMeta {
    #[default]
    Moedas,
    Curtidas,
    Seguidores,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AoBater {
    #[default]
    Parar,
    Somar,
    Dobrar,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Meta {
    pub tipo: TipoMeta,
    pub titulo: String,
    pub alvo: u64,
    pub ao_bater: AoBater,
    pub passo: u64,
}

impl Default for Meta {
    fn default() -> Self {
        Self {
            tipo: TipoMeta::Moedas,
            titulo: "Meta de hoje".into(),
            alvo: 1_000,
            ao_bater: AoBater::Somar,
            passo: 1_000,
        }
    }
}

/// Uma das metas que rodam ao mesmo tempo.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct MetaDaTela {
    pub id: String,
    pub nome: String,
    pub ligada: bool,
    pub conta: Conta,
    /// Quando `conta` é um presente só, o nome que o TikTok manda.
    pub presente: String,
    pub periodo: Periodo,
    pub alvo: u64,
    pub modo: ModoDeMeta,
    pub passo: u64,
    pub premios: Vec<Premio>,
    /// Texto de quando bate.
    pub festa: String,
}

impl Default for MetaDaTela {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            ligada: true,
            conta: Conta::Moedas,
            presente: String::new(),
            periodo: Periodo::Live,
            alvo: 1_000,
            modo: ModoDeMeta::Somar,
            passo: 1_000,
            premios: Vec::new(),
            festa: "Meta batida!".into(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Conta {
    #[default]
    Moedas,
    Curtidas,
    Seguidores,
    /// O total da conta, e não só quem seguiu na live.
    SeguidoresTotal,
    Compartilhamentos,
    Presentes,
    Assinantes,
    Comentarios,
    /// Reais que chegaram pelo LivePix.
    Pix,
    Presente,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Periodo {
    #[default]
    Live,
    Dia,
    Semana,
    Mes,
    Sempre,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModoDeMeta {
    #[default]
    Somar,
    Dobrar,
    Recomecar,
    Parar,
    /// O próximo número redondo depois do que já tem. Com `passo`, de tanto em
    /// tanto; com zero, o app escolhe pelo tamanho.
    Redondo,
}

/// O que a pessoa prometeu no meio do caminho.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Premio {
    /// Porcentagem do trecho.
    pub em: f64,
    pub texto: String,
}

/// Número que a pessoa muda na mão: mortes, vitórias, tentativas.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Contador {
    pub id: String,
    pub nome: String,
    pub icone: String,
    pub valor: i64,
    pub alvo: i64,
    pub passo: i64,
    /// Teclas de atalho.
    pub mais: String,
    pub menos: String,
    /// Volta a zero quando a live começa.
    pub zera: bool,
    /// Não aparece no overlay, mas continua contando.
    pub oculto: bool,
}

impl Default for Contador {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            icone: String::new(),
            valor: 0,
            alvo: 0,
            passo: 1,
            mais: String::new(),
            menos: String::new(),
            zera: false,
            oculto: false,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Roleta {
    pub id: String,
    pub nome: String,
    pub ligada: bool,
    /// Presente que faz girar.
    pub presente: String,
    /// Sem presente escolhido, gira com qualquer um deste valor para cima; zero
    /// deixa só o botão.
    pub min_moedas: u64,
    /// Quanto dura o giro.
    pub segundos: u32,
    /// A fatia que saiu não volta até todas saírem.
    pub tira: bool,
    pub fatias: Vec<Fatia>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Fatia {
    pub texto: String,
    pub peso: u32,
    /// Vazia usa as cores do tema.
    pub cor: String,
}

impl Default for Roleta {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            ligada: true,
            presente: String::new(),
            min_moedas: 0,
            segundos: 5,
            tira: false,
            fatias: Vec::new(),
        }
    }
}

impl Roleta {
    /// A que já vem no app.
    fn primeira() -> Self {
        let fatia = |texto: &str| Fatia {
            texto: texto.into(),
            peso: 1,
            ..Default::default()
        };
        let textos = [
            "Dançar",
            "Trocar arma",
            "Cantar",
            "Sem mapa",
            "Escolha sua",
            "Nada",
        ];
        Self {
            id: "r1".into(),
            nome: "Roleta".into(),
            presente: "Galaxy".into(),
            fatias: textos.map(fatia).into(),
            ..Default::default()
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Batalha {
    /// Zero é sem tempo marcado: a rodada só acaba quando a pessoa manda.
    pub segundos: u32,
    pub modo: ModoBatalha,
    /// O que vale ponto.
    pub conta: ContaDaBatalha,
    pub times: Vec<Time>,
    /// O que comentar para entrar na fila de quem luta.
    pub entra: String,
    /// Zero é sem parar: uma atrás da outra, e cada uma vale uma vitória.
    pub rodadas: u32,
    /// Segundos a mais quando a rodada empata; zero aceita o empate.
    pub desempate: u32,
    /// Últimos segundos em que tudo vale o dobro.
    pub dobro: u32,
    /// A tabela de vitórias volta a zero em cada live nova.
    pub zera: bool,
}

/// Um presente manda zerar e começa uma contagem; o outro salva.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Salvar {
    pub ligado: bool,
    /// Os dois presentes, pelo nome que o TikTok manda.
    pub reset: String,
    pub salva: String,
    pub segundos: u32,
    /// Salvar sem contagem guarda para a próxima.
    pub guarda: bool,
    /// Quantos dá para guardar; zero não limita.
    pub max_guardados: u32,
    /// Cada pedido novo recomeça o tempo.
    pub recomeca: bool,
    /// Quantos presentes salvam cada pedido.
    pub por_reset: u32,
    /// Um pedido durante a contagem aumenta o que falta.
    pub soma: bool,
}

impl Default for Salvar {
    fn default() -> Self {
        Self {
            ligado: true,
            reset: "Rose".into(),
            salva: "Finger Heart".into(),
            segundos: 60,
            guarda: true,
            max_guardados: 0,
            recomeca: false,
            por_reset: 1,
            soma: true,
        }
    }
}

/// Os números são a posição do resultado que o motor anuncia.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoSalvar {
    /// O tempo acabou sem ninguém salvar.
    #[default]
    Zerou = 0,
    Salvou = 1,
    /// Alguém mandou zerar e a contagem começou.
    Pediu = 2,
    /// O que estava guardado segurou o pedido.
    Segurou = 3,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ContaDaBatalha {
    #[default]
    Presentes,
    Curtidas,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModoBatalha {
    /// Os dois que mais mandam presentes na rodada.
    #[default]
    Apoiadores,
    /// Presentes escolhidos para cada lado.
    #[serde(alias = "presentes")]
    Times,
    /// Quem comenta entra na fila; quem ganha fica e o próximo desafia.
    Fila,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Time {
    pub nome: String,
    pub cor: String,
    #[serde(alias = "presente", deserialize_with = "um_ou_varios")]
    pub presentes: Vec<String>,
    /// O que comentar para entrar no time, na batalha por curtidas.
    pub palavra: String,
}

impl Time {
    /// Sem palavra própria, vale o nome.
    pub fn chamada(&self) -> &str {
        match self.palavra.trim() {
            "" => self.nome.trim(),
            p => p,
        }
    }
}

/// Até a 2.5 cada time tinha um presente só.
fn um_ou_varios<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<String>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Presentes {
        Um(String),
        Varios(Vec<String>),
    }
    Ok(match Presentes::deserialize(d)? {
        Presentes::Um(p) if p.is_empty() => Vec::new(),
        Presentes::Um(p) => vec![p],
        Presentes::Varios(v) => v,
    })
}

impl Default for Batalha {
    fn default() -> Self {
        let time = |nome: &str, cor: &str, presente: &str| Time {
            nome: nome.into(),
            cor: cor.into(),
            presentes: vec![presente.into()],
            palavra: String::new(),
        };
        Self {
            segundos: 180,
            modo: ModoBatalha::Apoiadores,
            conta: ContaDaBatalha::Presentes,
            times: vec![
                time("Rosa", "#d92c40", "Rose"),
                time("Coração", "#2f80ff", "Finger Heart"),
            ],
            entra: "!lutar".into(),
            rodadas: 1,
            desempate: 0,
            dobro: 0,
            zera: false,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Maratona {
    pub titulo: String,
    /// Todos os tempos em segundos.
    pub inicial: u32,
    /// Aceita fração: 0,1 é um segundo a cada dez moedas.
    pub por_moeda: f64,
    pub por_seguir: u32,
    pub por_compartilhar: u32,
    /// Teto do tempo restante; zero não limita.
    pub maximo: u32,
    /// Quem tira tempo não leva o relógio abaixo disto; zero não limita.
    pub minimo: u32,
}

impl Default for Maratona {
    fn default() -> Self {
        Self {
            titulo: "A live acaba em".into(),
            inicial: 3_600,
            por_moeda: 1.0,
            por_seguir: 30,
            por_compartilhar: 10,
            maximo: 0,
            minimo: 0,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Enquete {
    pub id: String,
    pub pergunta: String,
    pub segundos: u32,
    pub voto: Voto,
    /// Quem votou no chat pode mudar de ideia.
    pub troca: bool,
    pub opcoes: Vec<Opcao>,
}

impl Default for Enquete {
    fn default() -> Self {
        Self {
            id: String::new(),
            pergunta: String::new(),
            segundos: 60,
            voto: Voto::Chat,
            troca: false,
            opcoes: Vec::new(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Voto {
    #[default]
    Chat,
    Presente,
    Ambos,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(from = "OpcaoLida")]
pub struct Opcao {
    pub texto: String,
    pub presente: String,
}

/// O painel 1.0 manda só o texto.
#[derive(Deserialize)]
#[serde(untagged)]
enum OpcaoLida {
    Texto(String),
    Inteira {
        texto: String,
        #[serde(default)]
        presente: String,
    },
}

impl From<OpcaoLida> for Opcao {
    fn from(o: OpcaoLida) -> Self {
        let (texto, presente) = match o {
            OpcaoLida::Texto(texto) => (texto, String::new()),
            OpcaoLida::Inteira { texto, presente } => (texto, presente),
        };
        Self { texto, presente }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Leilao {
    pub item: String,
    pub segundos: u32,
    /// Moedas para poder ganhar.
    pub minimo: u64,
    /// Um lance no fim deixa pelo menos estes segundos para responder.
    pub estica: u32,
    pub conta: ContaDoLeilao,
}

impl Default for Leilao {
    fn default() -> Self {
        Self {
            item: String::new(),
            segundos: 120,
            minimo: 1,
            estica: 10,
            conta: ContaDoLeilao::Soma,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ContaDoLeilao {
    /// Tudo que a pessoa mandou durante o leilão.
    #[default]
    Soma,
    /// Só o maior presente dela.
    Maior,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Pontos {
    pub ligado: bool,
    /// Como a pessoa chama os pontos dela.
    pub nome: String,
    /// A página aceita meio ponto.
    pub por_moeda: f64,
    pub por_10_curtidas: u32,
    pub seguir: u32,
    pub compartilhar: u32,
    pub assinar: u32,
    pub comentar: u32,
    /// Por minuto de conversa.
    pub por_minuto: u32,
    /// Ao aparecer na live, vezes as lives seguidas.
    pub presenca: u32,
    pub dobro_assinante: bool,
    /// Quanto custa sair do nível 1, e quantas vezes mais cada seguinte.
    pub nivel_1: u32,
    pub cresce: f64,
    /// A pessoa leva o do maior nível que alcançou.
    pub titulos: Vec<Titulo>,
    /// O que a ação de chuva usa quando não diz quanto.
    pub chuva: ChuvaPadrao,
    /// Até a 2.6 ficava aqui; hoje é o custo do comando.
    #[serde(skip_serializing)]
    pub custo_roleta: Option<u32>,
}

impl Default for Pontos {
    fn default() -> Self {
        Self {
            ligado: false,
            nome: "pontos".into(),
            por_moeda: 1.0,
            por_10_curtidas: 1,
            seguir: 20,
            compartilhar: 10,
            assinar: 100,
            comentar: 0,
            por_minuto: 2,
            presenca: 10,
            dobro_assinante: false,
            nivel_1: 100,
            cresce: 1.5,
            titulos: Vec::new(),
            chuva: ChuvaPadrao::default(),
            custo_roleta: None,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Titulo {
    pub nivel: u32,
    pub nome: String,
    pub cor: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct ChuvaPadrao {
    pub pontos: i64,
    pub vagas: i64,
    pub segundos: i64,
}

impl Default for ChuvaPadrao {
    fn default() -> Self {
        Self {
            pontos: 50,
            vagas: 10,
            segundos: 30,
        }
    }
}

/// Uma tela para um momento da live. O link dela é `/cena/{id}`.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct CenaDoApp {
    pub id: String,
    pub nome: String,
    /// Cena do OBS que faz esta entrar.
    pub obs: String,
    /// Como ela aparece em `/cena/agora` quando a ativa muda.
    pub entra: Entra,
    /// A última fica por cima.
    pub camadas: Vec<Camada>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Entra {
    #[default]
    Corte,
    Esmaece,
    Sobe,
    Cortina,
    Persiana,
}

/// Um overlay da lista, com o lugar dele nesta cena.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Camada {
    pub overlay: String,
    pub mostra: bool,
    pub v: [i32; 2],
    pub h: [i32; 2],
    pub tam: f32,
    pub giro: f32,
    /// De 0 a 100.
    pub opaco: u8,
    /// Só para o editor.
    pub trava: bool,
    pub grupo: String,
}

impl Default for Camada {
    fn default() -> Self {
        Self {
            overlay: String::new(),
            mostra: true,
            v: [0, 0],
            h: [0, 0],
            tam: 1.0,
            giro: 0.0,
            opaco: 100,
            trava: false,
            grupo: String::new(),
        }
    }
}

fn conferir_cenas(cenas: &[CenaDoApp]) -> Result<(), String> {
    if cenas.len() > MAX_CENAS {
        return Err(format!("cabem até {MAX_CENAS} cenas"));
    }
    let mut ids = std::collections::HashSet::new();
    for c in cenas {
        let simples = |c: char| c.is_ascii_alphanumeric() || c == '-';
        // O id vai no link; `agora` é a cena que está valendo.
        if c.id.is_empty() || c.id == "agora" || !c.id.chars().all(simples) || !ids.insert(&c.id) {
            return Err("cena sem um id próprio".into());
        }
        if c.camadas.len() > MAX_CAMADAS {
            return Err(format!("cabem até {MAX_CAMADAS} camadas numa cena"));
        }
        let mut usados = std::collections::HashSet::new();
        if !c.camadas.iter().all(|x| usados.insert(&x.overlay)) {
            return Err("um overlay entra uma vez só em cada cena".into());
        }
    }
    Ok(())
}

/// Aviso no canal da pessoa quando a live começa.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Discord {
    pub ligado: bool,
    /// Quem tem o endereço escreve no canal: fica só no arquivo da configuração.
    pub endereco: String,
    pub texto: String,
}

impl Default for Discord {
    fn default() -> Self {
        Self {
            ligado: false,
            endereco: String::new(),
            texto: "{usuario} está ao vivo! {link}".into(),
        }
    }
}

fn do_discord(endereco: &str) -> bool {
    let resto = endereco.strip_prefix("https://").unwrap_or_default();
    let resto = resto
        .trim_start_matches("ptb.")
        .trim_start_matches("canary.");
    ["discord.com/api/", "discordapp.com/api/"]
        .iter()
        .any(|s| resto.starts_with(s))
}

/// O que outros programas usam para mandar no app.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Integra {
    pub chave: String,
}

impl Integra {
    pub fn trocar_chave(&mut self) {
        use std::hash::{BuildHasher, RandomState};
        // Cada RandomState parte de números sorteados pelo sistema.
        let parte = || RandomState::new().hash_one(crate::nucleo::agora());
        self.chave = format!("{:016x}{:016x}", parte(), parte());
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Metodo {
    Get,
    #[default]
    Post,
}

/// Uma palavra que o chat digita.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct ComandoDoChat {
    pub id: String,
    pub nome: String,
    pub ligado: bool,
    pub palavra: String,
    /// Outras que fazem o mesmo.
    pub outras: Vec<String>,
    pub faz: Faz,
    pub quem: Quem,
    pub grupos: Grupos,
    /// Em pontos.
    pub custo: u32,
    pub espera: u32,
    pub espera_pessoa: u32,
    pub responde: Responde,
    /// Vazia usa a de fábrica.
    pub resposta: String,
    pub acoes: Vec<Passo>,
}

impl Default for ComandoDoChat {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            ligado: true,
            palavra: String::new(),
            outras: Vec::new(),
            faz: Faz::Resposta,
            quem: Quem::Todos,
            grupos: Grupos::default(),
            custo: 0,
            espera: 0,
            espera_pessoa: 0,
            responde: Responde::Tela,
            resposta: String::new(),
            acoes: Vec::new(),
        }
    }
}

impl ComandoDoChat {
    pub fn palavras(&self) -> impl Iterator<Item = &String> {
        let todas = std::iter::once(&self.palavra).chain(&self.outras);
        todas.filter(|p| !p.trim().is_empty())
    }

    fn de_fabrica() -> Vec<Self> {
        let lista = [
            (Faz::Pontos, "!pontos", "!saldo", 5),
            (Faz::Nivel, "!nivel", "", 5),
            (Faz::Ranking, "!ranking", "!top", 5),
            (Faz::Presenca, "!cheguei", "", 5),
            (Faz::Dar, "!dar", "", 5),
            (Faz::Girar, "!girar", "!roleta", 0),
            (Faz::Pegar, "!pegar", "", 0),
            (Faz::Pedir, "!pedir", "!musica", 5),
            (Faz::Tirar, "!tirar", "", 5),
            (Faz::Pular, "!pular", "", 0),
            (Faz::Tocando, "!tocando", "", 10),
            (Faz::Ajuda, "!ajuda", "!comandos", 10),
        ];
        let um = |(faz, palavra, outra, espera_pessoa): (Faz, &str, &str, u32)| Self {
            id: palavra.trim_start_matches('!').into(),
            palavra: palavra.into(),
            outras: Some(outra)
                .filter(|o| !o.is_empty())
                .map(Into::into)
                .into_iter()
                .collect(),
            faz,
            espera_pessoa,
            custo: if faz == Faz::Girar { 100 } else { 0 },
            responde: match faz {
                Faz::Pegar => Responde::Nada,
                _ => Responde::default(),
            },
            quem: match faz {
                Faz::Pular => Quem::Moderadores,
                _ => Quem::Todos,
            },
            ..Default::default()
        };
        lista.map(um).into()
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Faz {
    Pontos,
    Nivel,
    Ranking,
    Ajuda,
    Presenca,
    /// Passa pontos para outra pessoa.
    Dar,
    Girar,
    /// Pega a chuva de pontos.
    Pegar,
    Pedir,
    Tirar,
    Pular,
    Tocando,
    #[default]
    Resposta,
    /// Roda `acoes`.
    Acao,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Responde {
    #[default]
    Tela,
    Voz,
    Ambos,
    Nada,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Musica {
    pub ligado: bool,
    /// Recusa música marcada como explícita ou com palavra da lista no nome.
    pub sem_explicita: bool,
    /// Pedido espera a pessoa deixar.
    pub aprovar: bool,
    pub quem: Quem,
    pub grupos: Grupos,
    /// Se o chat pode pular uma música que alguém pediu.
    pub pular_pedidas: bool,
    /// Quem pediu a que está tocando pode pular ela, mesmo fora dos grupos.
    pub pular_a_sua: bool,
    pub max_fila: u32,
    /// Zero não limita.
    pub max_pessoa: u32,
    /// Com ele, só pede quem mandou este presente.
    pub presente: String,
    /// Onde toca: decide também com que conta o app procura.
    pub abre: AbreMusica,
    /// Zero não limita.
    pub max_minutos: u32,
    /// Do tocador do YouTube, de 0 a 100.
    pub volume: u32,
}

/// Os jogos da tela. Valem em qualquer perfil, como os overlays.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Jogos {
    /// Pontos do primeiro, do segundo e do terceiro.
    pub premio: u32,
    pub segundo: u32,
    pub terceiro: u32,
    pub chefe: JogoChefe,
    pub corrida: JogoCorrida,
    pub arena: JogoArena,
    pub palavra: JogoPalavra,
    pub quiz: JogoQuiz,
}

impl Default for Jogos {
    fn default() -> Self {
        Self {
            premio: 300,
            segundo: 150,
            terceiro: 80,
            chefe: Default::default(),
            corrida: Default::default(),
            arena: Default::default(),
            palavra: Default::default(),
            quiz: Default::default(),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QualJogo {
    #[default]
    Chefe,
    Corrida,
    Arena,
    Palavra,
    Quiz,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct JogoChefe {
    pub nome: String,
    /// Desenho do chefe; quem conhece os nomes é a página.
    pub cara: String,
    pub vida: u64,
    /// Quantas vezes a vida cresce no nível seguinte.
    pub cresce: f64,
    pub segundos: u32,
    pub por_moeda: f64,
    pub por_10_curtidas: u32,
    pub por_comentario: u32,
    /// Chance de o golpe valer em dobro, em %.
    pub critico: u32,
    pub castigo: String,
}

impl Default for JogoChefe {
    fn default() -> Self {
        Self {
            nome: "Golem de Brasa".into(),
            cara: "golem".into(),
            vida: 3_000,
            cresce: 1.3,
            segundos: 300,
            por_moeda: 1.0,
            por_10_curtidas: 1,
            por_comentario: 1,
            critico: 10,
            castigo: "10 flexões".into(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct JogoCorrida {
    /// O que a pessoa escreve para entrar.
    pub entra: String,
    pub vagas: u32,
    /// Segundos de inscrição.
    pub espera: u32,
    pub segundos: u32,
    pub turbo_moedas: u64,
    /// Curtir ajuda um pouco.
    pub curtida: bool,
}

impl Default for JogoCorrida {
    fn default() -> Self {
        Self {
            entra: "!correr".into(),
            vagas: 8,
            espera: 45,
            segundos: 60,
            turbo_moedas: 5,
            curtida: true,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct JogoArena {
    pub entra: String,
    pub vagas: u32,
    pub espera: u32,
    pub cura_moedas: u64,
    pub presente_entra: bool,
}

impl Default for JogoArena {
    fn default() -> Self {
        Self {
            entra: "!lutar".into(),
            vagas: 20,
            espera: 45,
            cura_moedas: 10,
            presente_entra: true,
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct PalavraSecreta {
    pub palavra: String,
    pub dica: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Pergunta {
    pub pergunta: String,
    pub opcoes: Vec<String>,
    /// Posição da certa em `opcoes`.
    pub certa: usize,
}

impl Pergunta {
    /// As opções escritas; as vazias não aparecem.
    pub fn opcoes(&self) -> impl Iterator<Item = &str> {
        let escritas = self.opcoes.iter().take(4).map(|o| o.trim());
        escritas.filter(|o| !o.is_empty())
    }

    /// A posição da certa entre as que aparecem.
    pub fn certa(&self) -> usize {
        let antes = self.opcoes.iter().take(self.certa.min(4));
        antes.filter(|o| !o.trim().is_empty()).count()
    }

    pub fn serve(&self) -> bool {
        let certa = self.opcoes.iter().take(4).nth(self.certa);
        !self.pergunta.trim().is_empty()
            && certa.is_some_and(|c| !c.trim().is_empty())
            && self.opcoes().count() > 1
    }
}

/// As palavras e perguntas que já vêm com o app.
#[derive(Deserialize)]
struct DeFabrica {
    palavras: Vec<PalavraSecreta>,
    perguntas: Vec<Pergunta>,
}

fn de_fabrica() -> DeFabrica {
    serde_json::from_str(include_str!("jogos.json")).expect("jogos.json")
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct JogoPalavra {
    pub segundos: u32,
    /// De quantos em quantos segundos aparece uma letra.
    pub revela: u32,
    pub lista: Vec<PalavraSecreta>,
}

impl Default for JogoPalavra {
    fn default() -> Self {
        Self {
            segundos: 90,
            revela: 12,
            lista: de_fabrica().palavras,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct JogoQuiz {
    pub segundos: u32,
    pub rodadas: u32,
    /// Quem responde antes ganha mais.
    pub rapido: bool,
    pub lista: Vec<Pergunta>,
}

impl Default for JogoQuiz {
    fn default() -> Self {
        Self {
            segundos: 20,
            rodadas: 5,
            rapido: true,
            lista: de_fabrica().perguntas,
        }
    }
}

/// Um servidor de Minecraft Java com o RCON ligado.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Minecraft {
    pub ligado: bool,
    pub endereco: String,
    pub porta: u16,
    /// Fica só no arquivo da configuração.
    pub senha: String,
    /// Em quem os comandos mexem; vazio é o jogador mais perto.
    pub jogador: String,
}

impl Default for Minecraft {
    fn default() -> Self {
        Self {
            ligado: false,
            endereco: "127.0.0.1".into(),
            porta: 25_575,
            senha: String::new(),
            jogador: String::new(),
        }
    }
}

/// As contas da pessoa para os pedidos de música. Ficam só no arquivo da
/// configuração, e nenhuma página recebe os segredos.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Contas {
    pub spotify: ContaSpotify,
    pub youtube: ContaYoutube,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ContaSpotify {
    /// O Client ID do app que a pessoa criou; não é segredo.
    pub cliente: String,
    /// Vazia sem conta conectada.
    pub renova: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ContaYoutube {
    pub chave: String,
}

impl Default for Musica {
    fn default() -> Self {
        Self {
            ligado: false,
            sem_explicita: true,
            quem: Quem::Todos,
            grupos: Grupos::default(),
            pular_pedidas: true,
            pular_a_sua: false,
            aprovar: false,
            max_fila: 30,
            max_pessoa: 2,
            presente: String::new(),
            abre: AbreMusica::Spotify,
            max_minutos: 10,
            volume: 70,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AbreMusica {
    #[default]
    Spotify,
    Youtube,
    Apple,
    Amazon,
}

/// Som e preferências deste computador; não mudam com o perfil.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Local {
    pub sons: bool,
    pub volume: u8,
    pub modo_sons: ModoDeSom,
    /// Quantos sons podem esperar a vez; cheia, sai o mais antigo.
    pub max_sons: u32,
    /// Segundos até cortar um som solto; zero nunca corta.
    pub corta: f64,
    /// Tocar no painel quando nenhuma fonte do OBS está aberta.
    pub painel: bool,
    /// O jogo já mostra os presentes: a animação deles não sai.
    pub sem_presentes: bool,
    /// Os alertas de presente saem calados.
    pub sem_som_presentes: bool,
    /// Por onde saem a mesa de som e os outros sons soltos.
    pub som_onde: OndeToca,
    pub iniciar: bool,
    /// Lembretes de "pronto para a live".
    pub link: bool,
    pub testado: bool,
    /// Cada live nova começa do zero. Desligado, a contagem segue da anterior.
    pub zerar_a_cada_live: bool,
    /// O que segue de uma live para a outra mesmo zerando o resto.
    pub seguem: Vec<Assunto>,
    /// Aparência escolhida no painel, para a janela do modo leve seguir.
    pub escuro: bool,
    pub cor: String,
}

impl Default for Local {
    fn default() -> Self {
        Self {
            sons: true,
            volume: 60,
            modo_sons: ModoDeSom::Junto,
            max_sons: 20,
            corta: 0.0,
            painel: true,
            sem_presentes: false,
            sem_som_presentes: false,
            som_onde: OndeToca::Auto,
            iniciar: false,
            link: false,
            testado: false,
            zerar_a_cada_live: true,
            seguem: Vec::new(),
            escuro: false,
            cor: "azul".into(),
        }
    }
}

/// O que a pessoa pode manter quando a live nova zera o resto.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Assunto {
    /// Moedas, quem mandou, cada presente, o maior e a maior sequência.
    Presentes,
    Curtidas,
    Comentarios,
    /// Seguidores e assinantes.
    Seguidores,
    Compartilhamentos,
    /// As metas da live, seja qual for a conta delas.
    Metas,
}

const MAX_OVERLAYS: usize = 200;
const MAX_MESA: usize = 60;
/// Metas e contadores.
const MAX_LISTA: usize = 30;
const MAX_COMANDOS: usize = 60;
const MAX_PRESENTES_MEUS: usize = 200;

/// Um presente cadastrado na mão. Quando ele chega numa live, vale o que o
/// TikTok mandar, e daqui fica só o que faltar.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct PresenteMeu {
    pub nome: String,
    pub moedas: u64,
    /// O endereço que a página abre, como `/imagens/rosa.png`.
    pub imagem: String,
}
const MAX_CENAS: usize = 20;
const MAX_CAMADAS: usize = 60;

/// Um overlay que a pessoa montou a partir da galeria.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Overlay {
    /// Faz parte do link próprio (`/o/{id}`), então não muda.
    pub id: String,
    /// Módulo de `paginas/overlays` que o desenha.
    pub tipo: String,
    pub nome: String,
    pub estilo: String,
    /// Aparece no link único. O link próprio funciona de qualquer jeito.
    pub na_tela: bool,
    /// Posição no link único em pé (1080x1920) e deitado (1920x1080).
    pub v: [i32; 2],
    pub h: [i32; 2],
    pub tam: f32,
    /// Os mesmos ajustes de uma camada de cena, para o editor da Minha tela.
    pub giro: f32,
    pub opaco: u8,
    pub trava: bool,
    pub grupo: String,
    /// Feito dentro de uma cena: o painel não lista, e some com a última camada.
    pub solto: bool,
    /// Escolhas da pessoa: quem conhece os campos é o módulo.
    pub opcoes: Value,
    /// Teclas só deste overlay. Sem nenhuma, nem vai para o arquivo.
    #[serde(skip_serializing_if = "TeclasDoOverlay::vazia")]
    pub teclas: TeclasDoOverlay,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct TeclasDoOverlay {
    pub zerar: String,
    /// Só no placar: o seu lado e o do rival.
    pub mais: String,
    pub menos: String,
    pub rival_mais: String,
    pub rival_menos: String,
}

impl TeclasDoOverlay {
    fn vazia(&self) -> bool {
        *self == Self::default()
    }
}

impl Default for Overlay {
    fn default() -> Self {
        Self {
            id: String::new(),
            tipo: String::new(),
            nome: String::new(),
            estilo: String::new(),
            na_tela: true,
            v: [60, 300],
            h: [60, 60],
            tam: 1.0,
            giro: 0.0,
            opaco: 100,
            trava: false,
            grupo: String::new(),
            solto: false,
            opcoes: json!({}),
            teclas: TeclasDoOverlay::default(),
        }
    }
}

/// Overlays que um só leva dentro, um por vez no mesmo lugar.
const MAX_DENTRO: usize = 8;

impl Overlay {
    /// Mostra outros overlays, um por vez.
    pub fn reveza(&self) -> bool {
        self.tipo == "revezar"
    }

    /// Leva este outro dentro.
    pub fn leva(&self, id: &str) -> bool {
        let quais = self.opcoes["quais"].as_array();
        self.reveza() && quais.is_some_and(|l| l.iter().any(|x| x.as_str() == Some(id)))
    }

    /// Os que este leva dentro, na ordem escolhida. Um que já foi apagado some, e
    /// um que reveza não entra em outro.
    pub fn dentro<'a>(&self, todos: &'a [Overlay]) -> Vec<&'a Overlay> {
        let quais = self.opcoes["quais"].as_array().filter(|_| self.reveza());
        let mut dentro: Vec<&Overlay> = Vec::new();
        for id in quais.into_iter().flatten().filter_map(Value::as_str) {
            let achado = todos.iter().find(|o| o.id == id && !o.reveza());
            let novo = achado.filter(|o| !dentro.iter().any(|d| d.id == o.id));
            dentro.extend(novo);
        }
        dentro.truncate(MAX_DENTRO);
        dentro
    }

    /// O overlay do jeito que a página dele lê: com os que ele leva dentro.
    pub fn para_a_pagina(&self, todos: &[Overlay]) -> Value {
        let mut v = json!(self);
        if self.reveza() {
            v["dentro"] = json!(self.dentro(todos));
        }
        v
    }
}

fn conferir_overlays(overlays: &[Overlay]) -> Result<(), String> {
    if overlays.len() > MAX_OVERLAYS {
        return Err(format!("o limite é de {MAX_OVERLAYS} overlays"));
    }
    let certo = |texto: &str| {
        let letra = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
        !texto.is_empty() && texto.len() <= 40 && texto.chars().all(letra)
    };
    let mut vistos = HashSet::new();
    for o in overlays {
        // "tela" é o nome do link único.
        if !certo(&o.id) || !certo(&o.tipo) || o.id == "tela" || !vistos.insert(&o.id) {
            return Err(format!("overlay com nome inválido ou repetido: {}", o.id));
        }
    }
    Ok(())
}

/// O que a pessoa ajustou nos sons, pelo nome do som.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Biblioteca {
    pub volumes: HashMap<String, u8>,
    pub favoritos: Vec<String>,
    /// Nome que a pessoa deu ao arquivo dela.
    pub nomes: HashMap<String, String>,
    pub mesa: Vec<BotaoDeSom>,
}

/// O que o botão da mesa faz.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TipoDeBotao {
    #[default]
    Som,
    /// Um som do Voicemod aberto no computador.
    Voicemod,
    /// Uma frase para a voz falar.
    Fala,
}

/// Botão da mesa de sons, com ou sem tecla de atalho.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct BotaoDeSom {
    pub id: String,
    pub nome: String,
    pub tipo: TipoDeBotao,
    pub som: String,
    /// O `id` do som no Voicemod, que decide o volume dele.
    pub qual: String,
    pub texto: String,
    /// Voz da frase; vazia usa a de "Voz do chat".
    pub voz: String,
    pub volume: u8,
    pub cor: String,
    /// Vazio usa a imagem do Voicemod, `nao` fica sem, e o resto é um arquivo de `imagens`.
    pub icone: String,
    /// Como `ctrl+1`; vazio fica sem.
    pub tecla: String,
}

impl Default for BotaoDeSom {
    fn default() -> Self {
        Self {
            id: String::new(),
            nome: String::new(),
            tipo: TipoDeBotao::default(),
            som: String::new(),
            qual: String::new(),
            texto: String::new(),
            voz: String::new(),
            volume: 80,
            cor: String::new(),
            icone: String::new(),
            tecla: String::new(),
        }
    }
}

/// Auto: no painel fora da live, e na página do OBS com a live no ar.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OndeToca {
    #[default]
    Auto,
    Painel,
    Obs,
}

/// O que acontece quando um som solto chega e outro está tocando.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ModoDeSom {
    #[default]
    Junto,
    Fila,
    Troca,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Teclas {
    /// Desligado de início: presente nenhum aperta tecla sem o dono pedir.
    pub ligadas: bool,
    pub mapa: Mapa,
}

/// Teclas de atalho do app; vazio fica sem.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Mapa {
    pub pausar: String,
    pub calar: String,
    pub limpar: String,
    pub placar_mais: String,
    pub placar_menos: String,
    pub pular: String,
    pub repetir: String,
    pub parar_sons: String,
    pub sem_presentes: String,
    pub sem_som_presentes: String,
    pub batalha_seguir: String,
    pub batalha_fim: String,
    pub batalha_pausar: String,
    pub batalha_anular: String,
    pub batalha_desfazer: String,
    pub batalha_zerar: String,
    pub salvar_reset: String,
    pub salvar_salva: String,
    pub salvar_pausar: String,
    pub salvar_limpar: String,
    pub maratona_pausar: String,
    pub maratona_zerar: String,
    pub placar_rival_mais: String,
    pub placar_rival_menos: String,
}

impl Default for Mapa {
    fn default() -> Self {
        Self {
            pausar: "ctrl+f9".into(),
            calar: "ctrl+f10".into(),
            limpar: "ctrl+f11".into(),
            placar_mais: "ctrl+f8".into(),
            placar_menos: "ctrl+f7".into(),
            pular: String::new(),
            repetir: String::new(),
            parar_sons: String::new(),
            sem_presentes: String::new(),
            sem_som_presentes: String::new(),
            batalha_seguir: String::new(),
            batalha_fim: String::new(),
            batalha_pausar: String::new(),
            batalha_anular: String::new(),
            batalha_desfazer: String::new(),
            batalha_zerar: String::new(),
            salvar_reset: String::new(),
            salvar_salva: String::new(),
            salvar_pausar: String::new(),
            salvar_limpar: String::new(),
            maratona_pausar: String::new(),
            maratona_zerar: String::new(),
            placar_rival_mais: String::new(),
            placar_rival_menos: String::new(),
        }
    }
}

/// A chave que o Voicemod dá a quem pede. Não muda com o perfil.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Voicemod {
    pub ligado: bool,
    /// Fica só no arquivo da configuração.
    pub chave: String,
}

/// A conta da pessoa na ElevenLabs. Não muda com o perfil.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Elevenlabs {
    pub ligado: bool,
    /// Fica só no arquivo da configuração.
    pub chave: String,
    /// Usa o modelo que gasta menos, em vez do que mais se expressa.
    pub economico: bool,
    /// O modelo escolhido; vazio deixa o app escolher.
    pub modelo: String,
    /// Como a voz se comporta: 0 solta, 1 sempre igual.
    pub estabilidade: f32,
    pub semelhanca: f32,
    /// Fichas do catálogo que o painel guarda.
    pub favoritas: Vec<serde_json::Value>,
    pub recentes: Vec<serde_json::Value>,
}

impl Default for Elevenlabs {
    fn default() -> Self {
        Self {
            ligado: false,
            chave: String::new(),
            economico: false,
            modelo: String::new(),
            estabilidade: 0.5,
            semelhanca: 0.75,
            favoritas: Vec::new(),
            recentes: Vec::new(),
        }
    }
}

/// Atender os programas feitos para o TikFinity. Não muda com o perfil, e começa
/// desligado para não tirar o lugar de um TikFinity em uso.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Tikfinity {
    pub ligado: bool,
    /// Programa novo entra sem perguntar. Os bloqueados seguem de fora.
    pub automatico: bool,
    /// Mudam um a um, por `decidir`, e nunca pela configuração inteira.
    pub aprovados: Vec<Conhecido>,
    pub bloqueados: Vec<Conhecido>,
}

/// Um programa que a pessoa já aprovou ou bloqueou: ver `vizinho::Vizinho`.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Conhecido {
    pub chave: String,
    pub nome: String,
    pub arquivo: String,
    /// O nome que a pessoa deu.
    pub apelido: String,
}

impl Default for Tikfinity {
    fn default() -> Self {
        Self {
            ligado: false,
            automatico: true,
            aprovados: Vec::new(),
            bloqueados: Vec::new(),
        }
    }
}

/// `node.exe#a1~b2|site` vira `node.exe#a1|site`.
fn sem_o_script(chave: &str) -> String {
    match chave.split_once('~') {
        Some((antes, resto)) => {
            let depois = resto.find('|').map_or("", |i| &resto[i..]);
            format!("{antes}{depois}")
        }
        None => chave.to_owned(),
    }
}

impl Tikfinity {
    /// `None`: falta a pessoa dizer.
    pub fn aprova(&self, chave: &str) -> Option<bool> {
        // Até a 4.70 o Node inteiro era um programa só: a resposta dada a ele
        // vale para cada script, até a pessoa dizer outra coisa do script.
        for chave in [chave, &sem_o_script(chave)] {
            let tem = |l: &[Conhecido]| !chave.is_empty() && l.iter().any(|c| c.chave == chave);
            if tem(&self.bloqueados) {
                return Some(false);
            }
            if tem(&self.aprovados) {
                return Some(true);
            }
        }
        self.automatico.then_some(true)
    }

    /// Vazio volta ao nome do próprio programa. `false`: ele não está guardado.
    pub fn apelidar(&mut self, chave: &str, apelido: &str) -> bool {
        let mut todos = self.aprovados.iter_mut().chain(&mut self.bloqueados);
        let achou = todos.find(|c| !chave.is_empty() && c.chave == chave);
        achou.map(|c| c.apelido = apelido.trim().chars().take(40).collect()).is_some()
    }

    /// Guarda a escolha, ou esquece o programa com `None`.
    pub fn decidir(&mut self, quem: Conhecido, aprova: Option<bool>) {
        const MAIS: usize = 200;
        for lista in [&mut self.aprovados, &mut self.bloqueados] {
            lista.retain(|c| c.chave != quem.chave);
        }
        // O script entrou com o nome dele: o Node sem nome sai da lista.
        let geral = sem_o_script(&quem.chave);
        if aprova == Some(true) && geral != quem.chave {
            self.aprovados.retain(|c| c.chave != geral || !c.apelido.is_empty());
        }
        let lista = match aprova {
            Some(true) => &mut self.aprovados,
            Some(false) => &mut self.bloqueados,
            None => return,
        };
        if !quem.chave.is_empty() {
            lista.truncate(MAIS - 1);
            lista.insert(0, quem);
        }
    }
}

/// Ligação com o obs-websocket. Não muda com o perfil.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Obs {
    pub ligado: bool,
    pub endereco: String,
    /// Fica só no arquivo da configuração.
    pub senha: String,
}

impl Default for Obs {
    fn default() -> Self {
        Self {
            ligado: false,
            endereco: "127.0.0.1:4455".into(),
            senha: String::new(),
        }
    }
}

fn regras_iniciais() -> Vec<Regra> {
    let regra =
        |id: &str, nome: &str, gatilho, estilo: &str, segundos, som: &str, voz: &str| Regra {
            id: id.into(),
            nome: nome.into(),
            ligada: true,
            gatilho,
            acoes: vec![
                Acao::Alerta {
                    tamanho: if segundos > 4 {
                        Tamanho::Grande
                    } else {
                        Tamanho::Normal
                    },
                    estilo: estilo.into(),
                    texto: "{nome} mandou {presente}".into(),
                    segundos,
                    overlay: String::new(),
                    imagem: String::new(),
                    opcoes: Value::Null,
                    som: String::new(),
                }
                .into(),
                Acao::Som {
                    som: som.into(),
                    volume: 100,
                }
                .into(),
                Acao::Voz { texto: voz.into() }.into(),
            ],
            ..Default::default()
        };
    let presente = |nome: &str| Gatilho::Presente {
        presente: nome.into(),
        min_moedas: 0,
        max_moedas: 0,
        min_quantidade: 0,
    };
    let completo = "Obrigado {nome} por {quantidade} {presente}";
    vec![
        regra(
            "leao",
            "Lion",
            presente("Lion"),
            "retrato",
            7,
            "premio",
            completo,
        ),
        regra(
            "galaxia",
            "Galaxy",
            presente("Galaxy"),
            "faixa",
            7,
            "sino",
            "Obrigado {nome}",
        ),
        Regra {
            reserva: true,
            ..regra(
                "outros",
                "presente",
                presente(""),
                "bilhete",
                4,
                "moeda",
                "",
            )
        },
        Regra {
            espera_pessoa: 600,
            ..regra("seguir", "seguir", Gatilho::Seguir, "faixa", 4, "gota", "")
        },
    ]
}
