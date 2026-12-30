//! O que a janela do modo leve mostra, tirado do motor.

use serde_json::{Value, json};

use super::{Estado, Motor, com_milhar};
use crate::evento::{Evento, Tipo, nome_do_presente};
use crate::falas::improprio;
use crate::config::Faz;
use crate::leve::{Escolha, Linha, NoObs, Pedido, Resumo, Solta, Tocando};
use crate::obs;

const NA_LISTA: usize = 40;

fn texto(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_owned()
}

fn presente(nome: &str, quantidade: u32) -> String {
    match quantidade {
        0 | 1 => nome_do_presente(nome).to_owned(),
        n => format!("{}× {}", com_milhar(n), nome_do_presente(nome)),
    }
}

/// Quanto falta até `fim`, como `1:05`.
fn falta(fim: &Value, agora: u64) -> String {
    let s = fim.as_u64().unwrap_or(0).saturating_sub(agora).div_ceil(1_000);
    match s {
        0 => String::new(),
        3_600.. => format!("{}:{:02}:{:02}", s / 3_600, s / 60 % 60, s % 60),
        _ => format!("{}:{:02}", s / 60, s % 60),
    }
}

impl Motor {
    pub fn resumo_leve(&self, agora: u64) -> Resumo {
        let numeros = self.sessao.numeros_vistos();
        let voz = &self.config.voz;
        // Os mais novos de um tipo, já no formato das listas.
        let ultimos = |tipos: &[Tipo], linha: &dyn Fn(&Evento) -> (String, String)| -> Vec<Linha> {
            let historico = self.historico.iter().rev();
            let destes = historico.filter(|e| tipos.contains(&e.tipo));
            let decentes = destes.filter(|e| {
                e.tipo != Tipo::Comentario || !improprio(&format!("{} {}", e.nome, e.texto), voz)
            });
            decentes
                .take(NA_LISTA)
                .map(|e| {
                    let (que, lado) = linha(e);
                    Linha { id: e.id.clone(), nome: e.nome.clone(), que, lado }
                })
                .collect()
        };
        let agradecer = self.sessao.agradecer.iter().take(20).map(|m| {
            let s = agora.saturating_sub(m.hora) / 1_000;
            Linha {
                id: m.id.clone(),
                nome: m.nome.clone(),
                que: presente(&m.presente, m.quantidade),
                lado: match s {
                    0..60 => "agora".to_owned(),
                    60..3_600 => format!("{} min", s / 60),
                    _ => format!("{} h", s / 3_600),
                },
            }
        });
        let alerta = |a: &crate::alertas::Alerta| {
            let que = match a.presente.as_str() {
                "" => a.texto.clone(),
                p => presente(p, a.quantidade),
            };
            Linha { id: a.id.clone(), nome: a.nome.clone(), que, lado: String::new() }
        };
        let atual = self.fila.atual.as_ref().filter(|a| !a.saindo);
        let musica = self.parte_musica();
        let tocando = musica["agora"].is_object().then(|| Tocando {
            titulo: texto(&musica["agora"]["titulo"]),
            artista: texto(&musica["agora"]["artista"]),
            tocando: musica["agora"]["tocando"] == true,
            pausa: musica["pode"]["pausar"] == true,
            proxima: musica["pode"]["proxima"] == true,
        });
        let fila_da_musica = musica["fila"].as_array().into_iter().flatten();
        let pedidos = fila_da_musica.filter(|p| p["aprovado"] == false).take(3).map(|p| {
            let achada = &p["achada"]["titulo"];
            Pedido {
                id: texto(&p["id"]),
                titulo: texto(if achada.is_string() { achada } else { &p["texto"] }),
                quem: texto(&p["nome"]),
                ruim: matches!(p["estado"].as_str(), Some("nao_achei" | "erro")),
            }
        });
        let no_ar = self.cena_agora().map(|c| c.id.clone());
        let cenas = self.config.cenas.iter().map(|c| {
            let nome = if c.nome.is_empty() { "Sem nome" } else { &c.nome };
            (c.id.clone(), nome.to_owned(), no_ar.as_ref() == Some(&c.id))
        });
        let contadores = self.config.contadores.iter().take(6);
        let contadores = contadores.map(|c| {
            let passo = c.passo.max(1);
            (c.id.clone(), c.nome.clone(), c.valor, passo, c.oculto)
        });
        let mesa = self.config.biblioteca.mesa.iter().take(12);
        let mesa = mesa.map(|b| (b.id.clone(), b.nome.clone(), b.cor.clone()));

        Resumo {
            escuro: self.config.local.escuro,
            cor: self.config.local.cor.clone(),
            ao_vivo: self.estado == Estado::AoVivo,
            estado: match self.estado {
                Estado::Desligado => "Desconectado",
                Estado::Conectando => "Conectando",
                Estado::AoVivo => "Ao vivo",
                Estado::ForaDoAr => "Fora do ar",
                Estado::Reconectando => "Reconectando",
                Estado::Erro => "Erro na conexão",
            },
            usuario: self.config.usuario.clone(),
            assistindo: numeros.assistindo,
            moedas: numeros.moedas,
            curtidas: numeros.curtidas,
            seguidores: numeros.seguidores,
            pausada: self.fila.pausada,
            muda: self.muda,
            limpa: self.limpa,
            agora: atual.map(alerta).map(|l| (l.nome, l.que)),
            na_fila: self.fila.espera.len(),
            fila: self.fila.espera.iter().take(4).map(alerta).collect(),
            chat: ultimos(&[Tipo::Comentario], &|e| (e.texto.clone(), String::new())),
            agradecer: agradecer.collect(),
            presentes: ultimos(&[Tipo::Presente], &|e| {
                (presente(&e.presente, e.quantidade), e.moedas.to_string())
            }),
            chegaram: ultimos(&[Tipo::Seguir, Tipo::Compartilhar, Tipo::Assinar], &|e| {
                let que = match e.tipo {
                    Tipo::Seguir => "seguiu",
                    Tipo::Compartilhar => "compartilhou",
                    _ => "assinou o canal",
                };
                (que.to_owned(), String::new())
            }),
            tocando,
            pedidos: pedidos.collect(),
            cenas: cenas.collect(),
            soltas: self.soltas(agora),
            contadores: contadores.collect(),
            mesa: mesa.collect(),
            obs: self.obs_leve(),
            overlays: self
                .config
                .overlays
                .iter()
                .filter(|o| !o.solto)
                .map(|o| (o.id.clone(), o.nome.clone(), o.na_tela))
                .collect(),
            tipos: self
                .config
                .overlays
                .iter()
                .filter(|o| !o.solto)
                .map(|o| o.tipo.clone())
                .collect(),
        }
    }

    fn obs_leve(&self) -> Option<NoObs> {
        let o = &self.obs;
        (o.estado == obs::Estado::Ligado).then(|| NoObs {
            cenas: o.cenas.iter().take(6).map(|c| (c.nome.clone(), c.nome == o.cena)).collect(),
            sons: o.sons.iter().take(4).map(|s| (s.nome.clone(), s.mudo)).collect(),
            gravando: o.gravando,
            replay: o.replay,
        })
    }

    /// O que dá para soltar na live, com as escolhas de cada um. O que já está
    /// no ar traz os controles no lugar das escolhas.
    fn soltas(&self, agora: u64) -> Vec<Solta> {
        let escolha = |nome: &str, acao: &'static str, dados: Value| -> Escolha {
            (nome.to_owned(), acao, dados)
        };
        let so = |nome: &str, acao: &'static str| escolha(nome, acao, Value::Null);
        // O jogo é visto pelo overlay do próprio jogo.
        let na_tela = |tipo: &str| {
            let mut overlays = self.config.overlays.iter();
            overlays.any(|o| o.tipo == tipo && !o.solto)
        };
        let solta = |id: &'static str, nome: &str, no_ar: Option<String>, escolhas, falta: &'static str| {
            Solta { id, nome: nome.to_owned(), no_ar, escolhas, falta, visto: na_tela(id) }
        };
        let relogio = |ativo: bool, fim: &Value| {
            ativo.then(|| match falta(fim, agora) {
                t if t.is_empty() => "No ar".to_owned(),
                t => t,
            })
        };
        let mut lista = Vec::new();

        let u = self.parte_chuva();
        let pegar = self.config.comandos.iter().any(|c| c.ligado && c.faz == Faz::Pegar);
        let no_ar = relogio(u["ativa"] == true, &u["fim"]).map(|t| {
            let pegaram = u["pegaram"].as_array().map_or(0, Vec::len);
            format!("{t}, {pegaram}/{}", u["vagas"])
        });
        let (escolhas, porque) = match (no_ar.is_some(), self.config.pontos.ligado, pegar) {
            (true, ..) => (vec![], ""),
            (_, false, _) => (vec![], "Os pontos estão desligados"),
            (_, _, false) => (vec![], "Ligue o comando de pegar"),
            _ => (vec![so("Soltar", "chuva")], ""),
        };
        lista.push(solta("chuva", "Chuva", no_ar, escolhas, porque));

        let roletas = self.config.roletas.iter().filter(|r| r.ligada);
        let roletas = roletas.map(|r| escolha(&r.nome, "roleta", json!({"roleta": r.id})));
        lista.push(solta("roleta", "Roleta", None, roletas.collect(), "Crie uma roleta primeiro"));

        let q = self.parte_enquete();
        let no_ar = relogio(q["ativa"] == true, &q["fim"]);
        let escolhas = match no_ar {
            Some(_) => vec![so("Encerrar", "enquete_fim")],
            None => {
                let salvas = self.config.enquetes.iter();
                salvas.map(|q| escolha(&q.pergunta, "enquete", json!({"id": q.id}))).collect()
            }
        };
        lista.push(solta("enquete", "Enquete", no_ar, escolhas, "Crie uma enquete primeiro"));

        let b = self.parte_batalha(agora);
        let no_ar = relogio(b["ativa"] == true, &b["fim"]);
        let escolhas = match no_ar {
            Some(_) => vec![so("Encerrar", "batalha_fim")],
            None => vec![so("Começar", "batalha")],
        };
        lista.push(solta("batalha", "Batalha", no_ar, escolhas, ""));

        let l = self.parte_leilao();
        let no_ar = relogio(l["ativo"] == true, &l["fim"]);
        let escolhas = match no_ar {
            Some(_) => vec![so("Bater o martelo", "leilao_fim")],
            None => vec![so("Abrir", "leilao")],
        };
        lista.push(solta("leilao", "Leilão", no_ar, escolhas, ""));

        const JOGOS: [(&str, &str); 5] = [
            ("chefe", "Chefão"),
            ("corrida", "Corrida"),
            ("arena", "Arena"),
            ("palavra", "Palavra secreta"),
            ("quiz", "Quiz"),
        ];
        let j = self.parte_jogo();
        let vivo = matches!(j["fase"].as_str(), Some("entrada" | "vale"));
        let qual = JOGOS.iter().find(|(id, _)| j["qual"] == *id).map_or("Jogo", |(_, nome)| nome);
        let no_ar = vivo.then(|| format!("{qual} {}", falta(&j["fim"], agora)).trim_end().to_owned());
        let escolhas = if vivo {
            let largada = (j["fase"] == "entrada").then(|| so("Dar a largada", "jogo_comecar"));
            largada.into_iter().chain([so("Parar o jogo", "jogo_parar")]).collect()
        } else {
            let jogos = JOGOS.iter();
            jogos.map(|(id, nome)| escolha(nome, "jogo_abrir", json!({"qual": id}))).collect()
        };
        let mut jogo = solta("jogo", "Jogo", no_ar, escolhas, "");
        // Vale o overlay do jogo escolhido, conferido ao tocar.
        jogo.visto = true;
        lista.push(jogo);

        let m = self.parte_maratona(agora);
        let no_ar = relogio(m["rodando"] == true, &m["fim"]);
        let escolhas = if no_ar.is_some() {
            let somar = |nome: &str, s: i32| escolha(nome, "maratona_somar", json!({"segundos": s}));
            let dobro = match m["dobro_ate"].as_u64().unwrap_or(0) > agora {
                true => escolha("Tirar o dobro", "maratona_dobro", json!({"segundos": 0})),
                false => escolha("Dobro por 5 min", "maratona_dobro", json!({"segundos": 300})),
            };
            vec![somar("−5 min", -300), somar("+5 min", 300), dobro, so("Pausar", "maratona_pausar")]
        } else {
            vec![so("Começar o relógio", "maratona_iniciar")]
        };
        lista.push(solta("maratona", "Maratona", no_ar, escolhas, ""));
        lista
    }
}
