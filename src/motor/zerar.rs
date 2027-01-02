//! Zerar um overlay no meio da live, sem mexer no resumo dela nem nos períodos.

use serde_json::{Value, json};

use super::{Motor, Parte};
use crate::sessao::{Contado, Zerado};

impl Motor {
    /// O que cada overlay conta volta a zero. Os rankings, o maior presente e a
    /// maior sequência são um só para todos os overlays que os mostram.
    pub(super) fn zerar_overlay(&mut self, id: &str, agora: u64) -> Result<(), String> {
        let mut overlays = self.config.overlays.iter();
        let o = overlays.find(|o| o.id == id);
        let o = o.ok_or("esse overlay não existe mais")?;
        let (tipo, opcoes) = (o.tipo.clone(), o.opcoes.clone());
        let texto = |campo: &str| opcoes[campo].as_str().unwrap_or_default();
        let liga = |campo: &str, padrao: bool| opcoes[campo].as_bool().unwrap_or(padrao);
        let nada = Value::Null;
        let mut contas = Vec::new();
        match &*tipo {
            "placar" => self.zerar_placar(id),
            "maratona" => self.acao("maratona_zerar", &nada, agora)?,
            "batalha" | "confronto" => self.acao("batalha_zerar", &nada, agora)?,
            "salvar" => self.acao("salvar_limpar", &nada, agora)?,
            "fala" => self.acao("fala_limpar", &nada, agora)?,
            "roleta" => self.acao("roleta_zerar", &json!({"roleta": texto("roleta")}), agora)?,
            "contagem" => self.zerar_contagem(texto("contador")),
            "ranking" | "curtidores" | "mvp" => {
                let qual = match (texto("de"), &*tipo) {
                    ("", "curtidores") => "curtidas",
                    ("", _) => "moedas",
                    (de, _) => de,
                };
                if !matches!(texto("periodo"), "" | "live") {
                    let onde = "esse ranking não é o da live: zere o período na página de rankings";
                    return Err(onde.into());
                }
                contas.push(do_ranking(qual).ok_or("os pontos se zeram na página de pontos")?);
            }
            "tops" => {
                let quais = [
                    ("c_moedas", true, Contado::Moedas),
                    ("c_curtidas", true, Contado::Curtidas),
                    ("c_comentarios", false, Contado::Comentarios),
                ];
                let ligados = quais.into_iter().filter(|(campo, padrao, _)| liga(campo, *padrao));
                contas.extend(ligados.map(|(.., conta)| conta));
            }
            "melhorpresente" => contas.push(Contado::Maior),
            "melhorsequencia" | "sequencia" => contas.push(Contado::Sequencia),
            "presentescombinados" => contas.extend([Contado::Maior, Contado::Sequencia]),
            "destaques" => {
                self.esquecer_ultimo("presente");
                self.esquecer_ultimo("seguidor");
                // O que já passou pelo mural a página desconta pela hora.
                let todas = [Contado::Maior, Contado::Sequencia, Contado::Moedas, Contado::Curtidas];
                contas.extend(todas);
            }
            "ultimo" if texto("que") == "maior" => contas.push(Contado::Maior),
            "ultimo" => self.esquecer_ultimo(texto("que")),
            _ => {}
        }
        for conta in contas {
            self.sessao.recomecar(conta);
        }
        // Uma meta da página Metas se zera lá, e vale em todo lugar onde aparece.
        for campo in ["meta", "meta2", "meta3"] {
            if !texto(campo).is_empty() {
                // Uma meta apagada não impede as outras.
                let _ = self.zerar_meta(&json!({"id": texto(campo)}));
            }
        }
        self.sessao.zerados.insert(id.to_owned(), Zerado {
            hora: agora.max(1),
            numeros: self.sessao.numeros_vistos().que_somam(),
            presentes: self.sessao.quantos_de_cada(),
        });
        self.salvar_sessao = true;
        for parte in [Parte::Top, Parte::Ultimo, Parte::Sequencia, Parte::Zerados] {
            self.sujar(parte);
        }
        Ok(())
    }

    fn zerar_placar(&mut self, id: &str) {
        for (campo, rival) in [("valor", false), ("pontosRival", true)] {
            let mut placares = self.config.overlays.iter();
            let tem = placares.find(|o| o.id == id).and_then(|o| o.opcoes[campo].as_i64());
            let quanto = -tem.unwrap_or(0);
            // Sem nada escrito, o placar mostra os números de exemplo: zero também os troca.
            let dados = json!({"id": id, "quanto": quanto, "rival": rival});
            let _ = self.acao("placar", &dados, 0);
        }
    }

    fn zerar_contagem(&mut self, qual: &str) {
        let todos = self.config.contadores.iter().map(|c| c.id.clone());
        let estes: Vec<String> = todos.filter(|id| qual.is_empty() || id == qual).collect();
        for id in estes {
            let _ = self.contador(&json!({"id": id, "valor": 0}));
        }
    }

    fn esquecer_ultimo(&mut self, que: &str) {
        match que {
            "presente" => self.ultimo_presente = None,
            "compartilhou" => self.ultimo_compartilhou = None,
            _ => self.ultimo_seguidor = None,
        }
    }
}

fn do_ranking(de: &str) -> Option<Contado> {
    match de {
        "moedas" => Some(Contado::Moedas),
        "curtidas" => Some(Contado::Curtidas),
        "comentarios" => Some(Contado::Comentarios),
        _ => None,
    }
}
