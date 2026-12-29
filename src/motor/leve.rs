//! O que a janela do modo leve mostra, tirado do motor.

use serde_json::{Value, json};

use super::{Estado, Motor, com_milhar};
use crate::evento::{Evento, Tipo, nome_do_presente};
use crate::falas::improprio;
use crate::leve::{Linha, Pedido, Resumo, Rodando, Tocando};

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
            rodando: self.rodando(agora),
            contadores: contadores.collect(),
            mesa: mesa.collect(),
        }
    }

    /// Jogo, maratona, batalha, enquete, leilão e roletas, com os botões de cada.
    fn rodando(&self, agora: u64) -> Vec<Rodando> {
        let botao = |nome: &str, acao: &'static str| (nome.to_owned(), acao, Value::Null);
        let item = |nome: &str, valor: String, botoes| Rodando { nome: nome.to_owned(), valor, botoes };
        let mut lista = Vec::new();
        let jogo = self.parte_jogo();
        if matches!(jogo["fase"].as_str(), Some("entrada" | "vale")) {
            let nome = match jogo["qual"].as_str().unwrap_or_default() {
                "chefe" => "Chefão",
                "corrida" => "Corrida",
                "arena" => "Arena",
                "palavra" => "Palavra secreta",
                "quiz" => "Quiz",
                _ => "Jogo",
            };
            let valor = falta(&jogo["fim"], agora);
            lista.push(item(nome, valor, vec![botao("Parar o jogo", "jogo_parar")]));
        }
        let maratona = self.parte_maratona(agora);
        if maratona["rodando"] == true {
            let somar = |nome: &str, segundos: i32| {
                (nome.to_owned(), "maratona_somar", json!({"segundos": segundos}))
            };
            let botoes = vec![somar("−5 min", -300), somar("+5 min", 300)];
            lista.push(item("Maratona", falta(&maratona["fim"], agora), botoes));
        }
        // O que dá para começar ou girar fica junto, sem título.
        let mut soltos = Vec::new();
        let batalha = self.parte_batalha(agora);
        if batalha["ativa"] == true {
            let fim = falta(&batalha["fim"], agora);
            lista.push(item("Batalha", fim, vec![botao("Encerrar", "batalha_fim")]));
        } else {
            soltos.push(botao("Batalha", "batalha"));
        }
        let enquete = self.parte_enquete();
        if enquete["ativa"] == true {
            let nome = format!("Enquete: {}", texto(&enquete["pergunta"]));
            let fim = falta(&enquete["fim"], agora);
            lista.push(item(&nome, fim, vec![botao("Encerrar", "enquete_fim")]));
        }
        let leilao = self.parte_leilao();
        if leilao["ativo"] == true {
            let fim = falta(&leilao["fim"], agora);
            lista.push(item("Leilão", fim, vec![botao("Bater o martelo", "leilao_fim")]));
        }
        for r in self.config.roletas.iter().filter(|r| r.ligada).take(3) {
            soltos.push((format!("Girar {}", r.nome), "roleta", json!({"roleta": r.id})));
        }
        lista.push(item("", String::new(), soltos));
        lista
    }
}
