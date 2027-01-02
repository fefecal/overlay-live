//! Metas, contadores, rankings por período e clube de fãs.

use std::collections::{HashMap, HashSet, hash_map::Entry};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::{Motor, Parte, combina};
use crate::config::{Assunto, Conta, Contador, MetaDaTela, ModoDeMeta, Periodo};
use crate::evento::{Evento, MetaBatida, Quando, Tipo, TipoDeSelo};
use crate::periodos::{Andamento, Contas, Ponto, ponto, proxima_virada, quanto};
use crate::sessao::Ranking;

const MAX_MEMBROS: usize = 5_000;
const MEMBROS_NA_TELA: usize = 50;
const MAX_DOADORES: usize = 20_000;
const MAX_DESENHOS: usize = 400;
/// Quem fica guardado em cada ranking do dia, da semana e do mês.
const MAX_POR_RANKING: usize = 2_000;

/// Alguém do clube de fãs que já apareceu numa live com o app aberto.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Membro {
    pub nome: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub foto: Option<String>,
    pub nivel: u32,
    /// Sala da última live em que apareceu.
    pub sala: String,
}

/// O que só vale enquanto o app está aberto.
#[derive(Default)]
pub struct Clube {
    /// Comentaram sem clube: se voltarem com ele, acabaram de entrar.
    pub sem: HashSet<String>,
    subiu: Value,
    /// O nível de doador de quem apareceu nesta live. Ele vale no TikTok
    /// inteiro: quem volta noutro dia maior pode ter subido longe daqui.
    pub doadores: HashMap<String, u32>,
    /// O desenho que o TikTok mandou em cada nível, para mostrar o de antes.
    desenhos: HashMap<(TipoDeSelo, u32), String>,
}

pub fn publico(r: &Ranking) -> Vec<Value> {
    // O @ não vai para a tela de quem assiste.
    let pessoa =
        |c: &crate::sessao::Colocado| json!({"nome": c.nome, "foto": c.foto, "valor": c.valor});
    r.top.iter().map(pessoa).collect()
}

impl Motor {
    // ---- períodos ----

    pub(super) fn hora_local(&self, agora: u64) -> u64 {
        agora.saturating_add_signed(self.fuso)
    }

    /// Chamado uma vez, com tudo já lido do disco.
    pub fn abriu(&mut self, agora: u64) {
        self.ultima_hora = agora;
        self.virar_periodos(agora);
        self.salvar_periodos |= self.periodos.comecar_sempre(&self.lives, agora);
        self.conferir_metas(None, agora);
    }

    pub(super) fn virar_periodos(&mut self, agora: u64) {
        if self.periodos.virar(self.hora_local(agora)) {
            self.salvar_periodos = true;
            self.sujar(Parte::Tops);
            self.sujar(Parte::Metas);
        }
    }

    pub(super) fn proxima_virada(&self, agora: u64) -> u64 {
        proxima_virada(self.hora_local(agora)).saturating_add_signed(-self.fuso)
    }

    /// Soma o mesmo no dia, na semana, no mês e no de sempre. `soma` diz se um top mudou.
    pub(super) fn somar_nos_periodos(&mut self, mut soma: impl FnMut(&mut Contas) -> bool) {
        let mut mudou = false;
        for contas in self.periodos.todos() {
            mudou |= soma(contas);
            for r in [
                &mut contas.moedas,
                &mut contas.curtidas,
                &mut contas.comentarios,
            ] {
                r.podar(MAX_POR_RANKING);
            }
        }
        if mudou {
            self.sujar(Parte::Tops);
        }
        self.salvar_periodos = true;
        self.sujar(Parte::Metas);
    }

    pub(super) fn tops(&self) -> Value {
        let p = &self.periodos;
        let um = |c: &Contas| {
            json!({
                "moedas": publico(&c.moedas), "curtidas": publico(&c.curtidas),
                "comentarios": publico(&c.comentarios),
            })
        };
        json!({
            "dia": um(&p.dia), "semana": um(&p.semana), "mes": um(&p.mes),
            "sempre": um(&p.sempre), "desde": {"sempre": p.desde},
        })
    }

    pub(super) fn zerar_periodo(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let periodo = serde_json::from_value(dados["periodo"].clone()).unwrap_or_default();
        let p = &mut self.periodos;
        let contas = match periodo {
            Periodo::Dia => &mut p.dia,
            Periodo::Semana => &mut p.semana,
            Periodo::Mes => &mut p.mes,
            Periodo::Sempre => &mut p.sempre,
            Periodo::Live => return Err("escolha o dia, a semana, o mês ou sempre".into()),
        };
        *contas = Contas {
            chave: contas.chave.clone(),
            ..Default::default()
        };
        if periodo == Periodo::Sempre {
            p.desde = agora.max(1);
        }
        self.salvar_periodos = true;
        self.conferir_metas(None, 0);
        self.sujar(Parte::Tops);
        Ok(())
    }

    // ---- metas ----

    fn ponto_da_meta(&self, m: &MetaDaTela) -> Ponto {
        if m.conta == Conta::SeguidoresTotal {
            return ponto(m, self.conta.seguidores);
        }
        let valor = match self.periodos.de(m.periodo) {
            Some(c) => {
                let deste = c.presentes.get(&m.presente).copied();
                quanto(m.conta, &c.numeros, deste.unwrap_or(0))
            }
            None => {
                let deste = self.sessao.presentes_da_meta(&m.presente);
                quanto(m.conta, &self.sessao.numeros_da_meta(), deste)
            }
        };
        let antes = self.periodos.metas.get(&m.id);
        let antes = antes.filter(|a| a.chave == self.chave_da_meta(m));
        ponto(m, valor.saturating_sub(antes.map_or(0, |a| a.desconto)))
    }

    fn chave_da_meta(&self, m: &MetaDaTela) -> String {
        // O total da conta não começa de novo a cada live nem a cada dia.
        if m.conta == Conta::SeguidoresTotal {
            return format!("conta {:?}", m.modo);
        }
        let quando = match self.periodos.de(m.periodo) {
            Some(contas) => contas.chave.clone(),
            // Sem zerar, a meta é a mesma de uma live para a outra.
            None if self.metas_seguem() => "lives seguidas".into(),
            None => format!("live {} {}", self.sessao.sala, self.sessao.inicio),
        };
        // Contar outra coisa é começar outra meta.
        format!("{quando} {:?} {}", m.conta, m.presente)
    }

    fn metas_seguem(&self) -> bool {
        let local = &self.config.local;
        !local.zerar_a_cada_live || local.seguem.contains(&Assunto::Metas)
    }

    /// Zera uma meta sem mexer no que as outras contam.
    pub(super) fn zerar_meta(&mut self, dados: &Value) -> Result<(), String> {
        let mut metas = self.config.metas.iter();
        let m = metas.find(|m| dados["id"] == m.id.as_str());
        let m = m.ok_or("essa meta não existe mais")?.clone();
        if m.conta == Conta::SeguidoresTotal {
            return Err("o total de seguidores da conta não dá para zerar".into());
        }
        let chave = self.chave_da_meta(&m);
        let zerada = Andamento {
            chave,
            ..Default::default()
        };
        self.periodos.metas.insert(m.id.clone(), zerada);
        // Sem desconto e sem voltas, a conta devolve tudo que já somou.
        let parar = MetaDaTela {
            modo: ModoDeMeta::Parar,
            ..m
        };
        let ja_tinha = self.ponto_da_meta(&parar).valor;
        if let Some(a) = self.periodos.metas.get_mut(&parar.id) {
            a.desconto = ja_tinha;
        }
        self.salvar_periodos = true;
        self.sujar(Parte::Metas);
        Ok(())
    }

    pub(super) fn metas(&self) -> Vec<Value> {
        let uma = |m: &MetaDaTela| {
            let p = self.ponto_da_meta(m);
            let mut v = json!(m);
            v["valor"] = json!(p.valor);
            v["alvo_agora"] = json!(p.alvo);
            v["de"] = json!(p.de);
            v["vezes"] = json!(p.vezes);
            v["batida"] = json!(p.vezes > 0);
            // O TikTok só diz o total quando alguém segue.
            if m.conta == Conta::SeguidoresTotal {
                v["sem_total"] = json!(p.valor == 0);
            }
            if m.conta == Conta::Pix && self.config.livepix.mostra_simbolo {
                v["antes"] = json!("R$ ");
            }
            v
        };
        self.config.metas.iter().map(uma).collect()
    }

    /// Avisa as metas e os prêmios alcançados. Sem `quem`, só anota onde cada
    /// uma está: mudar o alvo no painel não faz festa.
    pub(super) fn conferir_metas(&mut self, quem: Option<&Evento>, agora: u64) {
        let mut avisos = Vec::new();
        for i in 0..self.config.metas.len() {
            let m = &self.config.metas[i];
            let (ponto, chave) = (self.ponto_da_meta(m), self.chave_da_meta(m));
            let da_conta = m.conta == Conta::SeguidoresTotal;
            if da_conta && ponto.valor == 0 {
                continue;
            }
            let mut antes = self.periodos.metas.remove(&m.id).unwrap_or_default();
            // Na primeira vez que o total aparece, ele já vinha de antes.
            let estreia = da_conta && antes.chave != chave;
            if antes.chave != chave {
                antes = Andamento {
                    chave,
                    ..Default::default()
                };
            }
            let subiu = ponto.vezes > antes.vezes;
            // Um presente grande pode passar por cima de prêmios: saem também.
            let mut dar = |premios: &mut Vec<usize>, ate: f64| {
                for (n, p) in m.premios.iter().enumerate() {
                    if p.em <= ate && !premios.contains(&n) {
                        premios.push(n);
                        avisos.push((i, Quando::Premio, p.texto.clone(), ponto));
                    }
                }
            };
            if subiu {
                dar(&mut antes.premios, 100.0);
            }
            // Outro trecho, outros prêmios; a meta que para não tem outro.
            if ponto.vezes != antes.vezes && ponto.valor < ponto.alvo {
                antes.premios.clear();
            }
            dar(&mut antes.premios, ponto.porcento());
            if subiu {
                avisos.push((i, Quando::Bater, m.festa.clone(), ponto));
            }
            if estreia {
                avisos.retain(|a| a.0 != i);
            }
            // Quem deixa de seguir e volta não faz a mesma festa duas vezes.
            let guarda = da_conta && quem.is_some();
            antes.vezes = ponto.vezes.max(if guarda { antes.vezes } else { 0 });
            self.periodos.metas.insert(m.id.clone(), antes);
        }
        self.sujar(Parte::Metas);
        let Some(quem) = quem else { return };
        for (i, quando, texto, ponto) in avisos {
            let m = &self.config.metas[i];
            if m.ligada {
                if quando == Quando::Bater && !quem.teste {
                    let nome = m.nome.clone();
                    self.sessao.meta_batida(&nome, agora);
                }
                let m = &self.config.metas[i];
                let e = aviso_de_meta(m, quando, texto, ponto, quem);
                self.anunciar(e, agora);
            }
        }
    }

    pub(super) fn testar_meta(&mut self, dados: &Value, agora: u64) -> Result<(), String> {
        let quando = serde_json::from_value(dados["quando"].clone()).unwrap_or_default();
        let mut metas = self.config.metas.iter();
        let m = metas.find(|m| dados["id"] == m.id.as_str());
        let m = m.ok_or("essa meta não existe mais")?;
        let texto = match quando {
            Quando::Bater => m.festa.clone(),
            Quando::Premio => m.premios.first().map_or("", |p| &p.texto).to_owned(),
        };
        let mut quem = super::acoes::pessoa_de_teste(agora);
        quem.teste = true;
        let e = aviso_de_meta(m, quando, texto, self.ponto_da_meta(m), &quem);
        self.anunciar(e, agora);
        Ok(())
    }

    /// Acontecimento que nasceu aqui: passa pelas regras e vai às páginas.
    pub(super) fn anunciar(&mut self, mut e: Evento, agora: u64) {
        e.hora = agora;
        self.as_que_servem(&e, agora, |r| combina(&r.gatilho, &e));
        self.publicar(&e);
    }

    // ---- contadores ----

    pub(super) fn contador(&mut self, dados: &Value) -> Result<(), String> {
        let mut contadores = self.config.contadores.iter_mut();
        let c = contadores.find(|c| dados["id"] == c.id.as_str());
        let c = c.ok_or("esse contador não existe mais")?;
        c.valor = match (dados["valor"].as_i64(), dados["quanto"].as_i64()) {
            (Some(valor), _) => valor,
            (None, Some(0)) => 0,
            (None, quanto) => c.valor.saturating_add(quanto.unwrap_or(1)).max(0),
        };
        self.contadores_mudaram();
        Ok(())
    }

    /// Os botões do Modo leve: mostrar ou esconder no overlay, e apagar.
    pub(super) fn contador_ocultar(&mut self, dados: &Value) -> Result<(), String> {
        let mut contadores = self.config.contadores.iter_mut();
        let c = contadores.find(|c| dados["id"] == c.id.as_str());
        let c = c.ok_or("esse contador não existe mais")?;
        c.oculto = !c.oculto;
        self.contadores_mudaram();
        Ok(())
    }

    pub(super) fn contador_apagar(&mut self, dados: &Value) {
        let lista = &mut self.config.contadores;
        if let Some(i) = lista.iter().position(|c| dados["id"] == c.id.as_str()) {
            self.contador_apagado = Some((i, lista.remove(i)));
        }
        self.contadores_mudaram();
    }

    /// Desfaz a última vez que um contador foi apagado.
    pub(super) fn contador_voltar(&mut self) {
        let Some((i, contador)) = self.contador_apagado.take() else {
            return;
        };
        let lista = &mut self.config.contadores;
        if lista.iter().all(|c| c.id != contador.id) {
            lista.insert(i.min(lista.len()), contador);
        }
        self.contadores_mudaram();
    }

    fn contadores_mudaram(&mut self) {
        self.salvar_config = true;
        self.sujar(Parte::Contadores);
    }

    pub(super) fn zerar_contadores(&mut self) {
        for c in self.config.contadores.iter_mut().filter(|c| c.zera) {
            c.valor = 0;
        }
        self.contadores_mudaram();
    }

    /// O painel pode ter um valor velho: o de agora continua.
    pub(super) fn manter_valores(&mut self, antes: &[Contador]) {
        for c in &mut self.config.contadores {
            if let Some(a) = antes.iter().find(|a| a.id == c.id) {
                c.valor = a.valor;
            }
        }
    }

    // ---- clube de fãs ----

    /// Aprende o nível de quem apareceu e avisa quem entrou ou subiu.
    pub(super) fn ver_clube(&mut self, e: &Evento, agora: u64) {
        if e.teste || e.usuario.is_empty() {
            return;
        }
        let comentou = e.tipo == Tipo::Comentario;
        if e.clube == 0 {
            if comentou && self.do_clube.sem.len() < 20_000 {
                self.do_clube.sem.insert(e.usuario.clone());
            }
            return;
        }
        let entrou = self.do_clube.sem.remove(&e.usuario);
        let conhecido = self.clube.contains_key(&e.usuario);
        if !conhecido && self.clube.len() >= MAX_MEMBROS {
            return;
        }
        let m = self.clube.entry(e.usuario.clone()).or_default();
        let antes = m.nivel;
        let mudou = m.nivel != e.clube || m.sala != self.sessao.sala || m.nome != e.nome;
        if !mudou {
            return;
        }
        *m = Membro {
            nome: e.nome.clone(),
            foto: e.foto.clone().or(m.foto.take()),
            nivel: e.clube,
            sala: self.sessao.sala.clone(),
        };
        self.salvar_clube = true;
        self.sujar(Parte::Clube);
        let entrou = entrou && !conhecido;
        if entrou || (conhecido && e.clube > antes) {
            self.do_clube.subiu = json!({
                "nome": e.nome, "foto": e.foto, "nivel": e.clube, "entrou": entrou, "hora": agora,
            });
            let mut aviso = Evento {
                id: format!("clube-{}-{}", e.usuario, e.clube),
                tipo: Tipo::Clube,
                nome: e.nome.clone(),
                usuario: e.usuario.clone(),
                foto: e.foto.clone(),
                clube: e.clube,
                selos: e.selos.clone(),
                antes,
                selo_antes: self.desenho_de(TipoDeSelo::Clube, antes),
                entrou,
                quantidade: 1,
                origem: e.origem.clone(),
                ..Default::default()
            };
            aviso.origem.clube_antes = antes;
            self.por_no_mural(&aviso, agora);
            self.anunciar(aviso, agora);
        }
    }

    fn desenho_de(&self, tipo: TipoDeSelo, nivel: u32) -> Option<String> {
        self.do_clube.desenhos.get(&(tipo, nivel)).cloned()
    }

    /// O TikTok não conta ao app quando alguém sobe de nível de doador: o que dá
    /// para saber é que a mesma pessoa apareceu antes, nesta live, com um menor.
    pub(super) fn ver_doador(&mut self, e: &Evento, agora: u64) {
        if e.teste || e.usuario.is_empty() {
            return;
        }
        let mut novo = false;
        let do_clube = &mut self.do_clube;
        for s in e.selos.iter().filter(|s| s.nivel > 0) {
            let Some(imagem) = &s.imagem else { continue };
            if do_clube.desenhos.len() < MAX_DESENHOS {
                let vaga = do_clube.desenhos.entry((s.tipo, s.nivel));
                // A lista do clube mostra a cor do selo: o primeiro de cada nível muda a lista.
                novo |= s.tipo == TipoDeSelo::Clube && matches!(vaga, Entry::Vacant(_));
                vaga.or_insert_with(|| imagem.clone());
            }
        }
        if novo {
            self.sujar(Parte::Clube);
        }
        let do_clube = &mut self.do_clube;
        let dele = e.selos.iter().find(|s| s.tipo == TipoDeSelo::Nivel);
        let nivel = dele.map_or(0, |s| s.nivel);
        if nivel == 0 {
            return;
        }
        let antes = match do_clube.doadores.get_mut(&e.usuario) {
            // Uma mensagem atrasada pode trazer o nível velho: vale o maior.
            Some(visto) if *visto >= nivel => return,
            Some(visto) => std::mem::replace(visto, nivel),
            None => {
                if do_clube.doadores.len() < MAX_DOADORES {
                    do_clube.doadores.insert(e.usuario.clone(), nivel);
                }
                return;
            }
        };
        let aviso = Evento {
            id: format!("doador-{}-{nivel}", e.usuario),
            tipo: Tipo::Doador,
            nome: e.nome.clone(),
            usuario: e.usuario.clone(),
            foto: e.foto.clone(),
            clube: e.clube,
            selos: e.selos.clone(),
            doador: nivel,
            antes,
            selo_antes: self.desenho_de(TipoDeSelo::Nivel, antes),
            quantidade: 1,
            origem: e.origem.clone(),
            ..Default::default()
        };
        self.por_no_mural(&aviso, agora);
        self.anunciar(aviso, agora);
    }

    fn por_no_mural(&mut self, aviso: &Evento, agora: u64) {
        self.sessao.subiu(aviso, agora);
        self.salvar_sessao = true;
        self.sujar(Parte::Mural);
    }

    pub(super) fn parte_clube(&self) -> Value {
        let mut membros: Vec<&Membro> = self.clube.values().collect();
        membros.sort_by(|a, b| b.nivel.cmp(&a.nivel).then(a.nome.cmp(&b.nome)));
        let sala = &self.sessao.sala;
        let na_tela = membros.iter().take(MEMBROS_NA_TELA).map(|m| {
            let hoje = !sala.is_empty() && m.sala == *sala;
            json!({"nome": m.nome, "foto": m.foto, "nivel": m.nivel, "hoje": hoje, "selo": self.desenho_de(TipoDeSelo::Clube, m.nivel)})
        });
        let na_tela: Vec<Value> = na_tela.collect();
        json!({"total": membros.len(), "membros": na_tela, "subiu": self.do_clube.subiu})
    }
}

fn aviso_de_meta(
    m: &MetaDaTela,
    quando: Quando,
    texto: String,
    ponto: Ponto,
    quem: &Evento,
) -> Evento {
    // Batida, a meta já aponta para o próximo alvo; o aviso fala do que passou.
    let alvo = match quando {
        Quando::Bater if ponto.de > 0 => ponto.de,
        _ => ponto.alvo,
    };
    let tipo = match quando {
        Quando::Bater => "bater",
        Quando::Premio => "premio",
    };
    Evento {
        id: format!("meta-{}-{}-{tipo}-{}", m.id, ponto.vezes, quem.id),
        tipo: Tipo::Meta,
        nome: quem.nome.clone(),
        usuario: quem.usuario.clone(),
        foto: quem.foto.clone(),
        texto,
        quantidade: 1,
        teste: quem.teste,
        origem: quem.origem.clone(),
        meta: Some(MetaBatida {
            id: m.id.clone(),
            nome: m.nome.clone(),
            alvo,
            vezes: ponto.vezes,
            quando,
        }),
        ..Default::default()
    }
}
