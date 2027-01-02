use super::*;
use crate::config::{ContaDaBatalha, ModoBatalha, Tamanho};

/// Regras pensadas para os testes, com uma reserva e uma de presente grande.
fn motor() -> Motor {
    let regras = json!([
        {"id": "outros", "ligada": true, "reserva": true, "gatilho": {"tipo": "presente"},
         "acoes": [{"tipo": "alerta"}, {"tipo": "som", "som": "sino"}]},
        {"id": "grande", "ligada": true, "gatilho": {"tipo": "presente", "min_moedas": 1000},
         "acoes": [{"tipo": "alerta", "tamanho": "grande"}, {"tipo": "som", "som": "premio"},
                   {"tipo": "voz", "texto": "Obrigado {nome} por {quantidade} {presente}"}]},
        {"id": "seguir", "ligada": true, "espera_pessoa": 600, "gatilho": {"tipo": "seguir"},
         "acoes": [{"tipo": "alerta"}]},
        {"id": "curtidas", "ligada": true, "gatilho": {"tipo": "curtidas", "cada": 1000},
         "acoes": [{"tipo": "alerta", "texto": "{curtidas} curtidas!"}]},
    ]);
    let mut m = Motor::novo(Config::default());
    m.config.trocar("regras", regras).unwrap();
    m
}

fn presente(id: &str, nome: &str, quantidade: u32, cada: u64, r#final: bool) -> Evento {
    Evento {
        id: id.into(),
        nome: "Ana".into(),
        usuario: "ana".into(),
        presente: nome.into(),
        quantidade,
        moedas: cada * u64::from(quantidade),
        r#final,
        ..Default::default()
    }
}

fn de(tipo: Tipo, usuario: &str, texto: &str) -> Evento {
    Evento {
        id: format!("{usuario}-{texto}"),
        tipo,
        nome: usuario.into(),
        usuario: usuario.into(),
        texto: texto.into(),
        quantidade: 1,
        ..Default::default()
    }
}

fn falas(m: &mut Motor) -> Vec<String> {
    let mut falas = Vec::new();
    for s in m.saidas() {
        if let Saida::Falar(t) = s {
            falas.push(t.texto);
        }
    }
    falas
}

fn sons(m: &mut Motor) -> usize {
    let saidas = m.saidas();
    saidas
        .iter()
        .filter(|s| matches!(s, Saida::Audio(_) | Saida::SomDoAlerta(_)))
        .count()
}

#[test]
fn combo_conta_uma_vez_mesmo_com_total_repetido() {
    let mut m = motor();
    for (n, fim) in [(2, false), (4, false), (7, false), (7, true)] {
        m.evento(presente("c", "Rose", n, 1, fim), 1_000);
    }
    assert_eq!(m.sessao.numeros.moedas, 7);
    assert_eq!(m.sessao.numeros.presentes, 7);
    assert_eq!(m.sessao.agradecer.len(), 1);
    assert_eq!(m.historico.len(), 1);
    assert_eq!(m.fila.atual.as_ref().unwrap().quantidade, 7);
    assert!(m.fila.espera.is_empty());
}

#[test]
fn combo_que_passa_do_minimo_vira_alerta_grande_no_lugar() {
    let mut m = motor();
    m.evento(presente("c", "Hat", 1, 99, false), 0);
    assert_eq!(m.fila.atual.as_ref().unwrap().tamanho, Tamanho::Normal);
    assert_eq!(sons(&mut m), 1);
    m.evento(presente("c", "Hat", 12, 99, false), 500);
    let atual = m.fila.atual.as_ref().unwrap();
    assert_eq!((atual.tamanho, atual.quantidade), (Tamanho::Grande, 12));
    assert!(m.fila.espera.is_empty());
    assert_eq!(sons(&mut m), 1);
    // A voz espera o fim do combo e fala o total.
    m.evento(presente("c", "Hat", 15, 99, true), 900);
    assert_eq!(falas(&mut m), ["Obrigado Ana por 15 Hat"]);
}

#[test]
fn combo_terminado_nao_conta_de_novo_quando_a_mensagem_atrasa() {
    let mut m = motor();
    m.evento(presente("c", "Rose", 20, 1, false), 0);
    m.tique(COMBO_MS);
    m.evento(presente("c", "Rose", 21, 1, true), COMBO_MS + 1_000);
    m.evento(presente("c", "Rose", 21, 1, true), COMBO_MS + 1_100);
    m.evento(presente("c", "Rose", 5, 1, false), COMBO_MS + 1_200);
    assert_eq!(m.sessao.numeros.presentes, 21);
    assert_eq!(m.sessao.numeros.moedas, 21);
    assert_eq!(m.sessao.por_presente["Rose"].quantidade, 21);
    assert!(m.combos.is_empty());
}

#[test]
fn combo_sem_numero_de_grupo_recomeca_depois_do_fim() {
    let mut m = motor();
    for (n, fim) in [(1, false), (2, false), (3, true), (1, false), (2, true)] {
        m.evento(presente("ana:1:0", "Rose", n, 1, fim), 0);
    }
    assert_eq!(m.sessao.numeros.presentes, 5);
}

#[test]
fn combos_terminados_nao_enchem_a_memoria() {
    let mut m = motor();
    for i in 0..COMBOS_LEMBRADOS as u64 + 50 {
        m.evento(presente(&format!("c{i}"), "Rose", 1, 1, true), i);
    }
    assert_eq!(m.encerrados.len(), COMBOS_LEMBRADOS);
}

#[test]
fn combo_abandonado_termina_sozinho() {
    let mut m = motor();
    m.evento(presente("c", "Lion", 1, 29_999, false), 0);
    m.saidas();
    assert!(m.proximo().unwrap() <= COMBO_MS);
    m.tique(COMBO_MS);
    assert_eq!(falas(&mut m).len(), 1);
    assert_eq!(m.sessao.agradecer.len(), 1);
}

#[test]
fn melhores_momentos_juntam_o_mesmo_presente_da_mesma_pessoa() {
    let mut m = Motor::default();
    let de = |id, quem: &str, qual, n| Evento { nome: quem.into(), ..presente(id, qual, n, 1, true) };
    m.evento(de("a", "Bia", "Rose", 5), 1_000);
    m.evento(de("b", "Bia", "Rose", 10), 60_000);
    m.evento(de("c", "Leo", "Rose", 1), 61_000);
    m.evento(de("d", "Bia", "GG", 2), 62_000);
    let l = m.sessao.resumo().momentos;
    let vistos: Vec<_> =
        l.iter().map(|x| (x.nome.as_str(), x.presente.as_str(), x.quantidade, x.moedas)).collect();
    assert_eq!(vistos, [("Bia", "Rose", 15, 15), ("Leo", "Rose", 1, 1), ("Bia", "GG", 2, 2)]);
}

#[test]
fn presente_de_teste_nao_mexe_nos_numeros() {
    let mut m = motor();
    let mut e = presente("t", "Lion", 1, 29_999, true);
    e.teste = true;
    m.evento(e, 0);
    assert!(m.fila.atual.is_some());
    assert_eq!(m.sessao.numeros.moedas, 0);
    assert!(m.sessao.agradecer.is_empty());
}

#[test]
fn curtidas_disparam_no_marco_e_nao_ao_entrar_no_meio() {
    let mut m = motor();
    let curtir = |total: u64| Evento {
        id: format!("l{total}"),
        tipo: Tipo::Curtidas,
        usuario: "bia".into(),
        nome: "Bia".into(),
        quantidade: 10,
        origem: crate::evento::Origem {
            curtidas_da_sala: total,
            ..Default::default()
        },
        ..Default::default()
    };
    m.evento(curtir(50_500), 0);
    assert!(m.fila.atual.is_none());
    // Outro servidor do TikTok manda um total atrasado.
    m.evento(curtir(50_400), 10);
    assert_eq!(m.sessao.numeros.curtidas, 50_500);
    m.evento(curtir(51_010), 20);
    assert_eq!(m.fila.atual.as_ref().unwrap().texto, "51.000 curtidas!");
    assert_eq!(m.historico.len(), 1);
    assert_eq!(m.historico[0].quantidade, 30);
}

#[test]
fn espera_por_pessoa_vale_so_para_ela() {
    let mut m = motor();
    m.evento(de(Tipo::Seguir, "ana", "1"), 0);
    m.evento(de(Tipo::Seguir, "ana", "2"), 1_000);
    m.evento(de(Tipo::Seguir, "bia", "3"), 1_000);
    assert_eq!(m.fila.espera.len(), 1);
    assert_eq!(m.fila.espera[0].nome, "bia");
}

#[test]
fn mesma_sala_continua_e_outra_sala_guarda_a_live() {
    let mut m = motor();
    m.sala("1", 10);
    m.evento(presente("a", "Rose", 5, 1, true), 20);
    m.sala("1", 900);
    assert_eq!((m.sessao.numeros.moedas, m.sessao.inicio), (5, 10));
    m.live_acabou(1_000);
    m.sala("2", 2_000);
    assert_eq!(m.sessao.numeros.moedas, 0);
    assert_eq!(m.lives.len(), 1);
    assert_eq!((m.lives[0].numeros.moedas, m.lives[0].fim), (5, 1_000));
}

#[test]
fn maratona_soma_respeita_teto_e_sobrevive_a_pausa() {
    let mut m = motor();
    m.config.cena["pecas"]["maratona"]["ligada"] = json!(true);
    m.config.maratona.inicial = 60;
    m.config.maratona.maximo = 100;
    m.evento(presente("x", "Rose", 5, 1, true), 0);
    assert_eq!(m.resta_da_maratona(0), 60_000);
    m.acao("maratona_iniciar", &Value::Null, 0).unwrap();
    m.evento(presente("a", "Rose", 5, 1, true), 10_000);
    assert_eq!(m.resta_da_maratona(10_000), 55_000);
    m.evento(presente("b", "Lion", 1, 29_999, true), 10_000);
    assert_eq!(m.resta_da_maratona(10_000), 100_000);
    m.acao("maratona_pausar", &Value::Null, 20_000).unwrap();
    assert_eq!(m.resta_da_maratona(999_000), 90_000);
    m.acao("maratona_iniciar", &Value::Null, 0).unwrap();
    m.tique(90_000);
    assert_eq!(m.sessao.maratona_resta, Some(0));
    assert!(m.sessao.maratona_fim.is_none());
}

#[test]
fn batalha_soma_so_o_que_entrou_e_trata_empate() {
    let mut m = motor();
    m.config.batalha.modo = ModoBatalha::Times;
    m.acao("batalha", &Value::Null, 0).unwrap();
    m.evento(presente("a", "Rose", 3, 1, false), 1);
    m.evento(presente("a", "rose", 5, 1, true), 2);
    m.evento(presente("b", "Finger Heart", 1, 5, true), 3);
    m.tique(180_000);
    let pontos: Vec<_> = m.dinamicas.batalha.lados.iter().map(|p| p.valor).collect();
    assert_eq!(pontos, [5, 5]);
    assert_eq!(m.dinamicas.batalha.vencedor, Some(-1));
}

#[test]
fn batalha_por_curtidas_conta_so_curtidas() {
    let curtiu = |quem: &str, quantas| Evento { quantidade: quantas, ..de(Tipo::Curtidas, quem, "") };
    let mut m = motor();
    m.config.batalha.conta = ContaDaBatalha::Curtidas;
    m.acao("batalha", &Value::Null, 0).unwrap();
    m.evento(presente("a", "Rose", 5, 100, true), 1);
    for (quem, quantas) in [("a", 15), ("b", 40), ("c", 20), ("a", 15)] {
        m.evento(curtiu(quem, quantas), 2);
    }
    let v = m.parte_batalha(3);
    assert_eq!((v["conta"].clone(), v["times"][0]["pontos"].clone()), (json!("curtidas"), json!(30)));
    assert_eq!(v["times"][1]["pontos"], 40);
    assert_eq!(v["destaque"]["pontos"], 40);
    m.acao("batalha_fim", &Value::Null, 4).unwrap();

    let config = &mut m.config.batalha;
    (config.modo, config.rodadas, config.dobro) = (ModoBatalha::Times, 3, 0);
    config.times[1].palavra = "Fogo".into();
    let nome = config.times[0].nome.clone();
    m.acao("batalha", &Value::Null, 10_000).unwrap();
    m.evento(curtiu("a", 15), 10_001);
    for (quem, texto) in [("a", nome.as_str()), ("b", "fogo"), ("c", "2"), ("d", "3")] {
        m.evento(de(Tipo::Comentario, quem, texto), 10_002);
    }
    for quem in ["a", "b", "c", "d"] {
        m.evento(curtiu(quem, 10), 10_003);
    }
    let pontos = |m: &Motor| -> Vec<_> { m.dinamicas.batalha.lados.iter().map(|p| p.valor).collect() };
    assert_eq!(pontos(&m), [10, 20]);
    let v = m.parte_batalha(10_003);
    assert_eq!((v["times"][1]["palavra"].clone(), v["times"][1]["presentes"].clone()), (json!("Fogo"), Value::Null));
    // Na rodada seguinte ninguém precisa escolher de novo.
    let fim = v["fim"].as_u64().unwrap();
    m.tique(fim);
    let volta = m.parte_batalha(fim)["proxima"].as_u64().unwrap();
    m.tique(volta);
    m.evento(curtiu("b", 7), volta + 1);
    assert_eq!(pontos(&m), [0, 7]);
}

#[test]
fn batalha_por_fila_quem_ganha_fica_e_o_proximo_desafia() {
    let mut m = motor();
    m.config.batalha.modo = ModoBatalha::Fila;
    m.config.batalha.desempate = 0;
    let quer = |m: &mut Motor, quem: &str| m.evento(de(Tipo::Comentario, quem, "!Lutar"), 1);
    quer(&mut m, "a");
    quer(&mut m, "a");
    assert!(m.acao("batalha", &Value::Null, 1).is_err());
    for quem in ["b", "c", "d"] {
        quer(&mut m, quem);
    }
    let nomes = |v: &Value| -> Vec<String> {
        v.as_array().unwrap().iter().map(|p| p["id"].as_str().unwrap().to_owned()).collect()
    };
    m.acao("batalha", &Value::Null, 10).unwrap();
    let mandou = |quem: &str, id: &str, moedas| Evento { usuario: quem.into(), nome: quem.into(), ..presente(id, "Hat", 1, moedas, true) };
    m.evento(mandou("c", "1", 900), 20);
    m.evento(mandou("b", "2", 50), 20);
    let v = m.parte_batalha(20);
    assert_eq!((nomes(&v["times"]), nomes(&v["fila"])), (vec!["a".into(), "b".into()], vec!["c".into(), "d".into()]));
    assert_eq!((v["times"][0]["pontos"].clone(), v["times"][1]["pontos"].clone()), (json!(0), json!(50)));
    let vira = |m: &mut Motor| {
        let fim = m.dinamicas.batalha.fim;
        m.tique(fim);
        if let Some(volta) = m.dinamicas.batalha.proxima {
            m.tique(volta);
        }
        nomes(&m.parte_batalha(fim)["times"])
    };
    // "b" ganhou e ficou no lado dele; quem perdeu pode voltar para o fim da fila.
    assert_eq!(vira(&mut m), ["c", "b"]);
    quer(&mut m, "a");
    quer(&mut m, "b");
    // No empate fica quem já vinha ganhando.
    assert_eq!(vira(&mut m), ["d", "b"]);
    let agora = m.dinamicas.batalha.fim - 1;
    m.evento(mandou("d", "3", 10), agora);
    assert_eq!(vira(&mut m), ["d", "a"]);
    vira(&mut m);
    let v = m.parte_batalha(agora);
    assert_eq!((v["ativa"].clone(), v["campeao"].clone()), (json!(false), json!(0)));
    assert_eq!(nomes(&v["fila"]), ["d"]);

    // O desafiante aparece já na pausa. Encerrando ali, ele não perde a vez.
    quer(&mut m, "e");
    quer(&mut m, "f");
    m.acao("batalha", &Value::Null, agora + 10).unwrap();
    m.evento(mandou("d", "4", 10), agora + 11);
    let fim = m.dinamicas.batalha.fim;
    m.tique(fim);
    let v = m.parte_batalha(fim);
    assert_eq!((nomes(&v["times"]), v["vencedor"].clone()), (vec!["d".into(), "f".into()], json!(0)));
    assert_eq!((v["times"][1]["pontos"].clone(), v["ativa"].clone()), (json!(0), json!(false)));
    quer(&mut m, "f");
    quer(&mut m, "e");
    m.acao("batalha_fim", &Value::Null, fim + 1).unwrap();
    let v = m.parte_batalha(fim + 1);
    assert_eq!((nomes(&v["fila"]), v["campeao"].clone()), (vec!["d".into(), "f".into(), "e".into()], json!(0)));
}

#[test]
fn maratona_finalizada_sai_da_tela_e_da_para_voltar() {
    let mut m = motor();
    m.config.cena["pecas"]["maratona"]["ligada"] = json!(true);
    m.config.maratona.inicial = 60;
    m.acao("maratona_iniciar", &Value::Null, 0).unwrap();
    m.acao("maratona_finalizar", &Value::Null, 10_000).unwrap();
    m.evento(presente("a", "Rose", 5, 100, true), 11_000);
    let v = m.parte_maratona(12_000);
    assert_eq!((v["fora"].clone(), v["rodando"].clone()), (json!(true), json!(false)));
    assert_eq!(m.resta_da_maratona(12_000), 50_000);
    m.acao("maratona_mostrar", &Value::Null, 12_000).unwrap();
    assert_eq!(m.parte_maratona(12_000)["fora"], false);
    m.acao("maratona_finalizar", &Value::Null, 13_000).unwrap();
    m.acao("maratona_iniciar", &Value::Null, 20_000).unwrap();
    assert_eq!(m.resta_da_maratona(20_000), 60_000);
    assert_eq!(m.parte_maratona(20_000)["fora"], false);
}

#[test]
fn overlay_de_musica_obedece_ao_botao() {
    let mut m = motor();
    assert_eq!(m.parte_musica()["tela"], "sozinha");
    for como in ["esconder", "mostrar", "sozinha"] {
        m.acao("musica_tela", &json!({"como": como}), 0).unwrap();
        assert_eq!(m.parte_musica()["tela"], como);
    }
}

#[test]
fn enquete_aceita_numero_ou_texto_e_um_voto_por_pessoa() {
    let mut m = motor();
    let dados = json!({"pergunta": "?", "opcoes": ["Sim", "Não"], "segundos": 30});
    m.acao("enquete", &dados, 0).unwrap();
    for (quem, texto) in [
        ("a", "1"),
        ("a", "2"),
        ("b", "não"),
        ("c", "oi"),
        ("d", "9"),
    ] {
        m.evento(de(Tipo::Comentario, quem, texto), 1);
    }
    let votos = |m: &Motor| m.parte_enquete()["opcoes"][0]["votos"].clone();
    assert_eq!(
        (votos(&m), m.parte_enquete()["total"].clone()),
        (json!(1), json!(2))
    );
    m.tique(30_000);
    assert_eq!(m.parte_enquete()["vencedora"], -1);
    assert_eq!(m.parte_enquete()["fora"], false);
    m.acao("enquete_tirar", &Value::Null, 31_000).unwrap();
    assert_eq!(m.parte_enquete()["fora"], true);
    m.acao("enquete", &dados, 32_000).unwrap();
    assert_eq!(m.parte_enquete()["fora"], false);
}

#[test]
fn roletas_tem_pesos_fila_propria_e_tiram_fatias() {
    let mut m = motor();
    let roletas = json!([
        {"id": "a", "tira": true, "presente": "Rose",
         "fatias": [{"texto": "x", "peso": 0}, {"texto": "y", "peso": 3}, {"texto": "z", "peso": 1}]},
        {"id": "b", "min_moedas": 100, "fatias": [{"texto": "só", "peso": 1}]},
        {"id": "c", "fatias": []},
    ]);
    m.trocar_config("roletas", roletas, 0).unwrap();
    m.config.cena["pecas"]["roleta"]["ligada"] = json!(true);
    m.acao("roleta", &json!({"quem": "Bia"}), 1).unwrap();
    m.evento(presente("1", "Rose", 1, 100, true), 2);
    let v = m.parte_roletas();
    assert_eq!(
        (v["a"]["espera"].clone(), v["b"]["quem"].clone()),
        (json!(1), json!("Ana"))
    );
    let mut agora = 2;
    let mut saiu = Vec::new();
    for _ in 0..12 {
        agora = m.proximo_das_dinamicas().unwrap_or(agora);
        m.tique(agora);
        saiu.extend(avisos(&mut m, "roleta"));
        if saiu.len() == 3 {
            break;
        }
    }
    let da_a: HashSet<_> = saiu
        .iter()
        .filter(|e| e["resultado"]["id"] == "a")
        .map(|e| e["texto"].as_str().unwrap())
        .collect();
    assert_eq!(da_a, HashSet::from(["y", "z"]));
    assert_eq!(m.parte_roletas()["a"]["saiu"].as_array().unwrap().len(), 2);
    assert!(m.acao("roleta", &json!({"roleta": "c"}), agora).is_err());
}

#[test]
fn anuncio_da_roleta_nao_e_cortado_pelo_proximo_giro() {
    let espera = |opcoes: Value| {
        let mut m = motor();
        let roletas = json!([{"id": "a", "segundos": 5, "fatias": [{"texto": "x", "peso": 1}]}]);
        m.trocar_config("roletas", roletas, 0).unwrap();
        let telas = json!([{"id": "t", "tipo": "roleta", "nome": "r", "opcoes": opcoes}]);
        m.trocar_config("overlays", telas, 0).unwrap();
        for _ in 0..2 {
            m.acao("roleta", &json!({"quem": "Bia"}), 0).unwrap();
        }
        m.tique(5_000);
        m.proximo_das_dinamicas().unwrap() - 5_000
    };
    assert_eq!(espera(json!({})), 6_000);
    assert_eq!(espera(json!({"anuncio_tempo": 12, "roleta": "a"})), 13_300);
    assert_eq!(
        espera(json!({"anuncio_tempo": 12, "anuncio": false})),
        6_000
    );
    assert_eq!(espera(json!({"anuncio_tempo": 12, "roleta": "b"})), 6_000);
}

#[test]
fn batalha_com_rodadas_dobro_e_desempate() {
    let mut m = com_regras(json!([
        {"id": "g", "gatilho": {"tipo": "batalha", "lado": 1},
         "acoes": [{"tipo": "tecla", "tecla": "b"}]},
    ]));
    let config = json!({"modo": "times", "segundos": 60, "rodadas": 3, "desempate": 10,
        "dobro": 20, "times": [{"nome": "A", "presentes": ["Rose", "TikTok"]},
                               {"nome": "B", "presente": "Lion"}]});
    m.trocar_config("batalha", config, 0).unwrap();
    m.acao("batalha", &Value::Null, 0).unwrap();
    m.evento(presente("1", "TikTok", 1, 10, true), 1_000);
    m.evento(presente("2", "Lion", 1, 5, true), 45_000);
    m.tique(60_000);
    // 10 a 10 com o dobro: mais dez segundos.
    let v = m.parte_batalha(60_000);
    assert_eq!(
        (v["desempatando"].clone(), v["fim"].clone()),
        (json!(true), json!(70_000))
    );
    m.evento(presente("3", "Lion", 1, 5, true), 61_000);
    m.tique(70_000);
    let v = m.parte_batalha(70_000);
    assert_eq!(
        (v["vencedor"].clone(), v["campeao"].clone()),
        (json!(1), Value::Null)
    );
    assert_eq!(v["proxima"], 76_000);
    m.tique(76_000);
    m.evento(presente("4", "Lion", 1, 5, true), 77_000);
    assert_eq!(teclas(&mut m).len(), 0);
    m.tique(136_000);
    // Duas de três já decidem.
    let v = m.parte_batalha(136_000);
    assert_eq!(
        (
            v["campeao"].clone(),
            v["times"][1]["vitorias_agora"].clone()
        ),
        (json!(1), json!(2))
    );
    assert_eq!(v["destaque"]["nome"], "Ana");
    assert_eq!(teclas(&mut m).len(), 1);
    assert!(m.dinamicas.batalha.proxima.is_none());
}

#[test]
fn maratona_em_dobro_soma_fracao_e_lembra_de_quem() {
    let mut m = motor();
    m.config.cena["pecas"]["maratona"]["ligada"] = json!(true);
    m.config.maratona.inicial = 60;
    m.config.maratona.por_moeda = 0.1;
    m.acao("maratona_iniciar", &Value::Null, 0).unwrap();
    for id in 0..15 {
        m.evento(presente(&id.to_string(), "Rose", 1, 1, true), 0);
    }
    assert_eq!(m.resta_da_maratona(0), 61_000);
    m.acao("maratona_dobro", &json!({"segundos": 5}), 0)
        .unwrap();
    m.evento(presente("x", "Hat", 1, 100, true), 1);
    let v = m.parte_maratona(1);
    assert_eq!(
        (v["somado"].clone(), v["quem"][0]["segundos"].clone()),
        (json!(21), json!(21))
    );
    m.tique(5_000);
    assert_eq!(m.parte_maratona(5_000)["dobro_ate"], 0);
    m.tique(81_000);
    assert_eq!(avisos(&mut m, "maratona").len(), 1);
}

#[test]
fn enquete_por_presente_e_troca_de_voto() {
    let mut m = motor();
    let enquetes = json!([{"id": "e", "pergunta": "?", "voto": "ambos", "troca": true,
        "opcoes": [{"texto": "Sim", "presente": "Rose"}, {"texto": "Não"}]}]);
    m.trocar_config("enquetes", enquetes, 0).unwrap();
    m.acao("enquete", &json!({"id": "e"}), 0).unwrap();
    m.evento(de(Tipo::Comentario, "a", "1"), 1);
    m.evento(de(Tipo::Comentario, "a", "2"), 1);
    m.evento(presente("1", "Rose", 3, 1, false), 1);
    m.evento(presente("1", "Rose", 5, 1, true), 1);
    m.acao("enquete_fim", &Value::Null, 2).unwrap();
    let v = m.parte_enquete();
    assert_eq!(
        (v["opcoes"][0]["votos"].clone(), v["total"].clone()),
        (json!(5), json!(6))
    );
    let fim = avisos(&mut m, "enquete");
    assert_eq!(
        (fim[0]["texto"].clone(), v["vencedora"].clone()),
        (json!("Sim"), json!(0))
    );
    assert!(m.acao("enquete", &json!({"id": "x"}), 3).is_err());
}

#[test]
fn leilao_estica_no_fim_e_so_vende_pelo_minimo() {
    let mut m = motor();
    let quem = |usuario: &str, id: &str, moedas| Evento {
        usuario: usuario.into(),
        nome: usuario.into(),
        ..presente(id, "Hat", 1, moedas, true)
    };
    let config = json!({"segundos": 30, "minimo": 50, "estica": 10, "conta": "maior"});
    m.trocar_config("leilao", config, 0).unwrap();
    m.acao("leilao", &json!({"item": "Boné"}), 0).unwrap();
    m.evento(quem("a", "1", 40), 1);
    m.evento(quem("a", "2", 30), 2);
    m.evento(quem("b", "3", 60), 25_000);
    m.tique(30_000);
    let v = m.parte_leilao();
    assert_eq!(
        (v["fim"].clone(), v["lances"][1]["valor"].clone()),
        (json!(35_000), json!(40))
    );
    m.tique(35_000);
    let fim = avisos(&mut m, "leilao");
    assert_eq!(
        (fim[0]["nome"].clone(), fim[0]["texto"].clone()),
        (json!("b"), json!("Boné"))
    );
    m.acao("leilao", &Value::Null, 40_000).unwrap();
    m.evento(quem("a", "4", 40), 41_000);
    m.acao("leilao_fim", &Value::Null, 42_000).unwrap();
    assert!(m.parte_leilao()["vencedor"].is_null());
}

#[test]
fn roleta_da_versao_anterior_vira_a_primeira() {
    let antiga = json!({"roleta": {"presente": "Lion", "fatias": [{"texto": "Oi", "peso": 2}]},
        "batalha": {"modo": "presentes", "times": [{"nome": "A", "presente": "Rose"}]}});
    let c: Config = serde_json::from_value(antiga).unwrap();
    let c = c.atualizar();
    assert_eq!(
        (c.roletas.len(), c.roletas[0].presente.as_str()),
        (1, "Lion")
    );
    assert_eq!(c.roletas[0].fatias[0].texto, "Oi");
    assert_eq!(c.batalha.modo, ModoBatalha::Times);
    assert_eq!(c.batalha.times[0].presentes, ["Rose"]);
    assert!(json!(c).get("roleta").is_none());
}

#[test]
fn comando_precisa_ser_a_palavra_inteira() {
    let gatilho = Gatilho::Comentario {
        como: Default::default(),
        texto: "!oi".into(),
    };
    assert!(combina(&gatilho, &de(Tipo::Comentario, "a", "!OI gente")));
    assert!(!combina(&gatilho, &de(Tipo::Comentario, "a", "!oito")));
}

#[test]
fn nome_com_chaves_nao_vira_modelo() {
    let m = motor();
    let mut e = presente("a", "Rose", 1, 1, true);
    e.nome = "{presente}".into();
    assert_eq!(m.preencher("{nome} {x} {", &e), "{presente} {x} {");
}

#[test]
fn girar_custa_pontos() {
    let mut m = motor();
    m.config.pontos.ligado = true;
    m.evento(presente("a", "Rose", 120, 1, true), 0);
    m.evento(de(Tipo::Comentario, "ana", "!girar"), 1);
    assert_eq!(m.espectadores["ana"].pontos, 20);
    m.evento(de(Tipo::Comentario, "ana", "!GIRAR"), 2);
    assert_eq!(m.espectadores["ana"].pontos, 20);
    let v = m.parte_roletas();
    assert_eq!(
        (v["r1"]["quem"].clone(), v["r1"]["espera"].clone()),
        (json!("ana"), json!(0))
    );
}

#[test]
fn voz_do_chat_filtra_links_repetidos_e_comandos() {
    let mut m = motor();
    m.config.voz.chat = Quem::Todos;
    for texto in ["oi", "oi", "!pular", "veja http://x", "😀"] {
        m.evento(de(Tipo::Comentario, "ana", texto), 0);
    }
    assert_eq!(falas(&mut m), ["ana disse: oi"]);
    let falas = serde_json::to_value(&m.falas).unwrap();
    assert_eq!(falas["recusadas"].as_array().unwrap().len(), 4);
}

#[test]
fn voz_so_le_quem_pode_e_uma_fala_por_vez() {
    let mut m = motor();
    let voz = json!({"chat": "apoiadores", "prefixo": "!falar", "modelo": "{texto}",
        "espera_pessoa": 10, "pessoas": [{"usuario": "leo", "calada": true},
                                         {"usuario": "bia", "voz": "Maria", "tom": 1.5}]});
    m.config.trocar("voz", voz).unwrap();
    let diz = |m: &mut Motor, quem: &str, texto: &str, hora| {
        m.evento(de(Tipo::Comentario, quem, texto), hora);
        falas(m)
    };
    assert!(diz(&mut m, "ana", "!falar oi", 0).is_empty());
    m.evento(presente("r", "Rose", 1, 1, true), 0);
    assert!(diz(&mut m, "ana", "sem pedir", 0).is_empty());
    assert!(diz(&mut m, "ana", "!falarei", 0).is_empty());
    assert_eq!(diz(&mut m, "ana", "!FALAR oi", 0), ["oi"]);
    assert!(diz(&mut m, "ana", "!falar mais", 5_000).is_empty());
    let mut leo = de(Tipo::Comentario, "leo", "!falar eu");
    leo.origem.moderador = true;
    m.evento(leo.clone(), 0);
    leo.usuario = "bia".into();
    m.evento(leo, 0);
    // A da Bia espera a da Ana terminar, e usa a voz dela.
    assert!(falas(&mut m).is_empty());
    assert_eq!(m.fala_pronta(1, 2_000, 1_000), Some((String::new(), None)));
    assert_eq!(m.proximo(), Some(3_250));
    m.tique(3_250);
    let bia = m.saidas().into_iter().find_map(|s| match s {
        Saida::Falar(f) => Some(f.jeito),
        _ => None,
    });
    let bia = bia.unwrap();
    assert_eq!(
        (bia.voz.as_str(), bia.tom, bia.velocidade),
        ("Maria", 1.5, 1.0)
    );
}

#[test]
fn pagina_voz_agradece_no_lugar_das_regras() {
    let mut m = motor();
    let voz = json!({"ativo": true, "agradecer": {
        "presentes": {"ligado": true, "min_moedas": 100, "frases": ["Valeu {nome}, {quantidade} {presente}"],
                      "proprias": {"Rose": "Rosa de {nome}"}},
        "seguir": {"ligado": true, "frases": ["{nome} chegou"]}}});
    m.config.trocar("voz", voz).unwrap();
    let solta = |m: &mut Motor| {
        m.acao("fala_limpar", &Value::Null, 0).unwrap();
        falas(m)
    };
    m.evento(presente("a", "Hat", 20, 99, true), 0);
    assert_eq!(solta(&mut m), ["Valeu Ana, 20 Hat"]);
    m.evento(presente("b", "Hat", 1, 99, true), 0);
    assert!(solta(&mut m).is_empty());
    m.evento(presente("c", "Rose", 1, 1, true), 0);
    assert_eq!(solta(&mut m), ["Rosa de Ana"]);
    m.evento(de(Tipo::Seguir, "🔥leo", ""), 0);
    assert_eq!(solta(&mut m), ["leo chegou"]);
}

#[test]
fn mesa_de_sons_toca_e_avisa_o_painel() {
    let mut m = motor();
    let mesa = json!({"volumes": {"x.mp3": 50},
        "mesa": [{"id": "m1", "som": "x.mp3", "volume": 80, "tecla": "ctrl+1"}]});
    m.config.trocar("biblioteca", mesa).unwrap();
    m.config.local.volume = 50;
    m.acao("mesa", &json!({"id": "m1"}), 0).unwrap();
    let saidas = m.saidas();
    assert_eq!(saidas[0], Saida::Painel(r#"{"t":"mesa","v":"m1"}"#.into()));
    let Saida::Audio(som) = &saidas[1] else {
        panic!("{saidas:?}")
    };
    let som: Value = serde_json::from_str(som).unwrap();
    assert_eq!(som["v"]["volume"], 20);
    assert_eq!(som["v"]["modo"], "junto");
    assert!(m.acao("mesa", &json!({"id": "outro"}), 0).is_err());
}

#[test]
fn botao_da_mesa_fala_e_toca_no_voicemod() {
    use crate::voicemod::{Estado, Item, Pedido, Situacao};
    let mut m = motor();
    let mesa = json!({"mesa": [
        {"id": "f", "tipo": "fala", "texto": "Bora", "voz": "IA Clara", "volume": 40},
        {"id": "v", "tipo": "voicemod", "qual": "buzina"},
        {"id": "vazio", "tipo": "fala"}]});
    m.config.trocar("biblioteca", mesa).unwrap();
    m.acao("mesa", &json!({"id": "f"}), 0).unwrap();
    let saidas = m.saidas();
    let acendeu = Saida::Painel(r#"{"t":"mesa","v":"f"}"#.into());
    assert!(!saidas.contains(&acendeu));
    let Some(Saida::Falar(fala)) = saidas.iter().find(|s| matches!(s, Saida::Falar(_))) else {
        panic!("{saidas:?}")
    };
    assert_eq!(
        (fala.texto.as_str(), fala.jeito.voz.as_str()),
        ("Bora", "IA Clara")
    );
    let (_, volume) = m.fala_pronta(fala.id, 900, 10).unwrap();
    assert_eq!(volume, Some(40));
    assert!(m.saidas().contains(&acendeu));
    m.acao("parar_sons", &Value::Null, 20).unwrap();
    assert!(m.saidas().contains(&Saida::CalarFala));
    assert!(m.acao("mesa", &json!({"id": "vazio"}), 30).is_err());

    // Sem o Voicemod, o botão diz por quê e não acende.
    assert!(m.acao("mesa", &json!({"id": "v"}), 40).is_err());
    assert!(!m.saidas().iter().any(|s| matches!(s, Saida::Painel(_))));
    m.voicemod_mudou(Situacao {
        estado: Estado::Ligado,
        sons: vec![Item {
            id: "buzina".into(),
            pode: true,
            ..Default::default()
        }],
        ..Default::default()
    });
    m.acao("mesa", &json!({"id": "v"}), 50).unwrap();
    assert!(
        m.saidas()
            .contains(&Saida::Voicemod(Pedido::Som("buzina".into(), true)))
    );
    m.config.voz.ligada = false;
    assert!(m.acao("mesa", &json!({"id": "f"}), 60).is_err());
}

#[test]
fn meta_batida_soma_passos_ate_passar_do_valor() {
    let mut m = motor();
    m.evento(presente("a", "X", 1, 3_500, true), 0);
    assert_eq!(m.alvo_da_meta(), 4_000);
    assert!(m.sessao.batida);
}

#[test]
fn batalha_de_apoiadores_mostra_os_dois_maiores_da_rodada() {
    let mut m = motor();
    let de_quem = |usuario: &str, id: &str, moedas| Evento {
        usuario: usuario.into(),
        nome: usuario.into(),
        ..presente(id, "Hat", 1, moedas, true)
    };
    m.evento(de_quem("antes", "0", 9_000), 0);
    m.acao("batalha", &Value::Null, 0).unwrap();
    for (quem, moedas) in [("a", 5), ("b", 50), ("c", 20)] {
        m.evento(de_quem(quem, quem, moedas), 1);
    }
    let lados: Vec<_> = m
        .dinamicas
        .batalha
        .lados
        .iter()
        .map(|p| p.usuario.clone())
        .collect();
    assert_eq!(lados, ["c", "b"]);
    // Passar na frente não troca os lados na tela.
    m.evento(de_quem("b", "b2", 90), 2);
    let valores: Vec<_> = m.dinamicas.batalha.lados.iter().map(|p| p.valor).collect();
    assert_eq!(valores, [20, 140]);
    // Quem está atrás espera na fila e, passando do segundo, entra no lugar dele com os pontos que já tinha.
    assert_eq!(m.parte_batalha(2)["fila"][0]["id"], "a");
    m.evento(de_quem("a", "a2", 30), 2);
    let v = m.parte_batalha(2);
    assert_eq!((v["times"][0]["id"].clone(), v["times"][0]["pontos"].clone()), (json!("a"), json!(35)));
    assert_eq!((v["times"][1]["id"].clone(), v["fila"][0]["id"].clone()), (json!("b"), json!("c")));
    m.acao("batalha_fim", &Value::Null, 3).unwrap();
    // Encerrada antes da hora, o fim passa a ser agora.
    assert_eq!(m.dinamicas.batalha.fim, 3);
    m.acao("batalha_fim", &Value::Null, 4).unwrap();
    assert_eq!(m.sessao.vitorias.get("b"), Some(&1));
    assert_eq!(m.historico.back().unwrap().texto, "b venceu");
}

#[test]
fn perfis_trocam_tudo_e_guardam_o_que_ficou() {
    let mut m = motor();
    m.config.meta.alvo = 77;
    m.perfil("duplicar", Some(0), "", 0).unwrap();
    m.config.meta.alvo = 99;
    m.perfil("usar", Some(0), "", 0).unwrap();
    assert_eq!(m.config.meta.alvo, 77);
    m.perfil("usar", Some(1), "", 0).unwrap();
    assert_eq!(m.config.meta.alvo, 99);
    assert!(m.perfil("usar", Some(9), "", 0).is_err());
    m.perfil("apagar", None, "", 0).unwrap();
    assert_eq!((m.config.perfis.len(), m.config.meta.alvo), (1, 77));
    assert!(m.perfil("apagar", Some(0), "", 0).is_err());
}

#[test]
fn aviso_desligado_nao_toca_nem_fala_mas_conta() {
    let mut m = motor();
    m.config.cena["pecas"]["presente"]["ligada"] = json!(false);
    m.evento(presente("a", "Lion", 1, 29_999, true), 0);
    assert!(m.fila.atual.is_none());
    let barulho =
        |s: &Saida| matches!(s, Saida::SomDoAlerta(_) | Saida::Audio(_) | Saida::Falar(_));
    assert!(!m.saidas().iter().any(barulho));
    assert_eq!(m.sessao.numeros.moedas, 29_999);
}

#[test]
fn presente_da_roleta_gira_e_o_resultado_entra_no_fluxo() {
    let mut m = motor();
    // Sem roleta na tela, o presente não gira nada.
    m.config.cena["pecas"]["roleta"]["ligada"] = json!(false);
    m.evento(presente("0", "Galaxy", 1, 1_000, true), 0);
    assert_eq!(m.parte_roletas()["r1"]["giro"], 0);
    m.config.cena["pecas"]["roleta"]["ligada"] = json!(true);
    m.evento(presente("a", "Galaxy", 1, 1_000, true), 0);
    m.tique(5_000);
    let saiu = m.historico.back().unwrap();
    assert_eq!((saiu.tipo, saiu.nome.as_str()), (Tipo::Roleta, "Ana"));
}

#[test]
fn cada_pagina_recebe_so_o_que_pediu() {
    let mut m = motor();
    m.evento(de(Tipo::Comentario, "ana", "oi"), 0);
    m.evento(presente("a", "Rose", 1, 1, true), 0);
    let mensagens = m.retrato(assuntos("meta,chat,nada"), 0);
    assert_eq!(mensagens.len(), 2);
    assert!(mensagens[0].contains(r#""n":"meta""#));
    assert!(mensagens[1].contains("oi") && !mensagens[1].contains("Rose"));
    // Página comum recebe tudo.
    assert_eq!(m.retrato(u64::MAX, 0).len(), PARTES.len() + 3);
}

#[test]
fn galeria_recusa_link_repetido_ou_estranho() {
    let mut m = motor();
    let um = |id: &str| json!({"id": id, "tipo": "meta"});
    assert!(
        m.trocar_config("overlays", json!([um("a"), um("b-2")]), 0)
            .is_ok()
    );
    for ruim in [
        json!([um("a"), um("a")]),
        json!([um("../x")]),
        json!([um("tela")]),
    ] {
        assert!(m.trocar_config("overlays", ruim, 0).is_err());
    }
    assert_eq!(m.config.overlays.len(), 2);
}

#[test]
fn conta_cada_presente_sem_repetir_o_combo() {
    let mut m = motor();
    for (n, fim) in [(2, false), (5, false), (5, true)] {
        m.evento(presente("a", "Rose", n, 1, fim), 0);
    }
    m.evento(presente("b", "Rose", 1, 1, true), 1);
    m.evento(presente("c", "Lion", 1, 29_999, true), 2);
    let contagem = |nome: &str| m.sessao.por_presente[nome].quantidade;
    assert_eq!((contagem("Rose"), contagem("Lion")), (6, 1));
}

#[test]
fn placar_soma_tira_e_nao_fica_negativo() {
    let mut m = motor();
    assert!(m.acao("placar", &json!({}), 0).is_err());
    let lista = json!([{"id": "a", "tipo": "placar"}, {"id": "b", "tipo": "placar", "opcoes": {"valor": 3}}]);
    m.trocar_config("overlays", lista, 0).unwrap();
    m.acao("placar", &json!({}), 0).unwrap();
    m.acao("placar", &json!({"id": "b", "quanto": -5}), 0)
        .unwrap();
    m.acao("placar", &json!({"id": "b", "rival": true, "quanto": 2}), 0)
        .unwrap();
    assert!(m.salvar_config);
    assert_eq!(m.config.overlays[0].opcoes, json!({"valor": 1}));
    assert_eq!(
        m.config.overlays[1].opcoes,
        json!({"valor": 0, "pontosRival": 2})
    );
}

/// Uma regra só com alerta, som e a faixa pedida.
fn faixa(id: &str, gatilho: Value) -> Value {
    let mut g = json!({"tipo": "presente"});
    g.as_object_mut()
        .unwrap()
        .extend(gatilho.as_object().unwrap().clone());
    json!({"id": id, "ligada": true, "gatilho": g,
        "acoes": [{"tipo": "alerta", "segundos": 5}, {"tipo": "som", "som": id}]})
}

fn regra_atual(m: &Motor) -> &str {
    m.fila.atual.as_ref().map_or("", |a| &a.regra)
}

#[test]
fn so_a_regra_mais_exigente_aparece_e_o_combo_sobe_de_faixa() {
    let regras = json!([
        faixa("leao", json!({"presente": "Lion"})),
        faixa("ate99", json!({"max_moedas": 99})),
        faixa("de100", json!({"min_moedas": 100})),
        faixa("combo", json!({"min_quantidade": 10, "max_moedas": 99})),
    ]);
    let mut m = motor();
    m.config.trocar("regras", regras.clone()).unwrap();
    m.evento(presente("a", "Lion", 1, 29_999, true), 0);
    assert_eq!(regra_atual(&m), "leao");
    assert_eq!(sons(&mut m), 1);
    assert_eq!(m.fila.atual.as_ref().unwrap().nivel, 5);

    let mut m = motor();
    m.config.trocar("regras", regras).unwrap();
    for (n, regra) in [(1, "ate99"), (9, "ate99"), (10, "combo"), (150, "de100")] {
        m.evento(presente("b", "Rose", n, 1, false), u64::from(n));
        assert_eq!(regra_atual(&m), regra, "com {n}");
    }
    assert_eq!(m.fila.atual.as_ref().unwrap().nivel, 3);
    assert_eq!(sons(&mut m), 3);
}

/// O que a página Alertas grava, em miniatura.
fn com_telas() -> Motor {
    let mut m = motor();
    m.saidas();
    let tela = |cena: &str, extra: Value| {
        let mut t = json!({"cena": cena, "som": "cena", "volume": 60, "dura": 2.6, "texto": "mandou {quantidade} {presente}"});
        t.as_object_mut()
            .unwrap()
            .extend(extra.as_object().unwrap().clone());
        t
    };
    let telas = json!({
        "ativo": true,
        "faixas": [
            tela("toque", json!({"de": 1})), tela("bau", json!({"de": 100, "som": "palmas"})),
            tela("nada", json!({"de": 5000})),
        ],
        "presentes": {"Lion": tela("coroa", json!({})), "Corgi": tela("bau", json!({"desligado": true}))},
        "eventos": {
            "seguir": tela("toque", json!({"texto": "agora segue você"})),
            "compartilhar": tela("toque", json!({"ligado": false})),
            "curtidas": tela("palco", json!({"cada": 100, "texto": "{curtidas} curtidas"})),
        },
        "combo": {"ligado": true, "marcos": [10], "sobe": true},
        "fila": {"ordem": "maior", "max": 8, "fura": 1000, "junta": true, "pausa": 0.3},
    });
    m.trocar_config("alertas", telas, 0).unwrap();
    m.saidas();
    m
}

#[test]
fn presente_com_o_nome_da_tela_usa_a_regra_do_catalogo() {
    let mut m = com_telas();
    let mut a = m.config.alertas.clone();
    let coroa = a.presentes["Lion"].clone();
    a.presentes.insert("Tiny Diny".into(), coroa);
    m.trocar_config("alertas", serde_json::to_value(a).unwrap(), 0)
        .unwrap();
    m.evento(presente("m", "Mini Dino", 1, 10, true), 0);
    let a = m.fila.atual.as_ref().unwrap();
    assert_eq!((&*a.estilo, &*a.presente), ("coroa", "Mini Dino"));
}

#[test]
fn combo_sobe_de_faixa_e_comeca_a_animacao_maior() {
    let mut m = com_telas();
    m.evento(presente("c", "Rose", 5, 1, false), 0);
    let a = m.fila.atual.clone().unwrap();
    assert_eq!((&*a.id, &*a.estilo, a.duracao), ("c", "toque", 2_600));
    assert_eq!((&*a.som, a.volume, &*a.texto), ("", 60, "mandou 5 Rosa"));
    assert_eq!(sons(&mut m), 0);
    m.evento(presente("c", "Rose", 50, 1, false), 300);
    assert_eq!(m.fila.atual.as_ref().unwrap().id, "c");
    m.evento(presente("c", "Rose", 120, 1, false), 600);
    let a = m.fila.atual.clone().unwrap();
    assert_eq!((&*a.id, &*a.estilo, a.quantidade), ("c-100", "bau", 120));
    assert_eq!(sons(&mut m), 1);
    m.evento(presente("c", "Rose", 130, 1, true), 900);
    let a = m.fila.atual.as_ref().unwrap();
    assert_eq!((&*a.id, a.quantidade), ("c-100", 130));
    assert!(m.fila.espera.is_empty());
    assert_eq!(m.sessao.sequencia.as_ref().unwrap().quantidade, 130);
}

#[test]
fn presente_com_tela_propria_vence_e_desligado_nao_aparece() {
    let mut m = com_telas();
    m.evento(presente("a", "Corgi", 1, 299, true), 0);
    m.evento(presente("b", "Swan", 1, 6_000, true), 0);
    assert!(m.fila.atual.is_none());
    m.evento(presente("c", "Lion", 1, 29_999, true), 0);
    assert_eq!(m.fila.atual.as_ref().unwrap().estilo, "coroa");
    // As falas das regras continuam.
    assert!(!falas(&mut m).is_empty());
}

#[test]
fn sem_juntar_cada_parte_do_combo_e_um_alerta() {
    let mut m = com_telas();
    m.config.alertas.fila.junta = false;
    m.evento(presente("c", "Rose", 2, 1, false), 0);
    m.evento(presente("c", "Rose", 5, 1, true), 100);
    assert_eq!(m.fila.atual.as_ref().unwrap().quantidade, 2);
    assert_eq!(m.fila.espera[0].quantidade, 3);
}

#[test]
fn acontecimentos_usam_a_pagina_alertas() {
    let mut m = com_telas();
    let e = |tipo, quantidade| Evento {
        id: format!("{tipo:?}{quantidade}"),
        tipo,
        usuario: "bia".into(),
        nome: "Bia".into(),
        quantidade,
        ..Default::default()
    };
    m.evento(e(Tipo::Compartilhar, 1), 0);
    m.evento(e(Tipo::Curtidas, 60), 0);
    assert!(m.fila.atual.is_none());
    m.evento(e(Tipo::Curtidas, 61), 0);
    assert_eq!(m.fila.atual.as_ref().unwrap().texto, "100 curtidas");
    m.evento(e(Tipo::Seguir, 1), 0);
    m.evento(e(Tipo::Seguir, 2), 1_000);
    assert_eq!(m.fila.espera.len(), 1);
}

// ---- página Ações ----

fn com_regras(regras: Value) -> Motor {
    let mut m = Motor::novo(Config::default());
    let mut regras = regras;
    for r in regras.as_array_mut().unwrap() {
        r["nova"] = json!(true);
        r["ligada"] = json!(true);
    }
    m.config.trocar("regras", regras).unwrap();
    m.config.trocar("teclas", json!({"ligadas": true})).unwrap();
    let overlays = json!([{"id": "chat-1", "tipo": "chat"}, {"id": "p1", "tipo": "placar"}]);
    m.config.trocar("overlays", overlays).unwrap();
    m
}

fn teclas(m: &mut Motor) -> Vec<(String, u32)> {
    let saidas = m.saidas().into_iter();
    saidas
        .filter_map(|s| match s {
            Saida::Tecla { tecla, vezes, .. } => Some((tecla, vezes)),
            _ => None,
        })
        .collect()
}

#[test]
fn acoes_no_fim_do_combo_ou_a_cada_presente() {
    let mut m = com_regras(json!([
        {"id": "fim", "gatilho": {"tipo": "presente", "presente": "Rose", "min_quantidade": 3},
         "acoes": [{"tipo": "tecla", "tecla": "f"}]},
        {"id": "cada", "combo": "cada", "gatilho": {"tipo": "presente", "presente": "Rose"},
         "acoes": [{"tipo": "tecla", "tecla": "c", "vezes": 2}]},
    ]));
    m.evento(presente("a", "Rose", 2, 1, false), 0);
    assert_eq!(teclas(&mut m), [("c".into(), 2), ("c".into(), 2)]);
    m.evento(presente("a", "Rose", 4, 1, true), 1);
    let mut depois = teclas(&mut m);
    assert_eq!(depois.pop(), Some(("f".into(), 1)));
    assert_eq!(depois.len(), 2);
    m.evento(presente("b", "Rose", 2, 1, true), 2);
    assert!(teclas(&mut m).iter().all(|(t, _)| t == "c"));
}

#[test]
fn acoes_esperam_em_ordem_e_sorteiam_uma() {
    let acoes = json!([{"tipo": "tecla", "tecla": "a", "depois": 1},
                       {"tipo": "tecla", "tecla": "b", "depois": 1.5}]);
    let mut m = com_regras(json!([
        {"id": "r", "gatilho": {"tipo": "seguir"}, "acoes": acoes},
        {"id": "s", "modo": "sorteia", "gatilho": {"tipo": "assinar"}, "acoes": acoes},
        {"id": "nunca", "chance": 0, "gatilho": {"tipo": "assinar"}, "acoes": acoes},
    ]));
    m.evento(de(Tipo::Seguir, "ana", ""), 0);
    assert!(teclas(&mut m).is_empty());
    assert_eq!(m.proximo(), Some(1_000));
    m.tique(1_000);
    assert_eq!(teclas(&mut m), [("a".into(), 1)]);
    assert_eq!(m.proximo(), Some(2_500));
    m.tique(2_500);
    assert_eq!(teclas(&mut m), [("b".into(), 1)]);
    m.evento(de(Tipo::Assinar, "ana", ""), 3_000);
    assert_eq!(teclas(&mut m).len(), 1);
}

#[test]
fn comentario_compara_palavras_inteiras() {
    use crate::config::Como::{Comeca, Contem, Igual};
    let diz = super::acoes::diz;
    assert!(diz("Solta a BUZINÁ aí!", Contem, "buzina"));
    assert!(!diz("buzinando", Contem, "buzina"));
    assert!(diz("!pula agora", Comeca, "!pula"));
    assert!(!diz("!pular", Comeca, "!pula"));
    assert!(diz(" Olá ", Igual, "ola"));
    assert!(!diz("oi", Contem, " "));
}

#[test]
fn primeira_vez_inicio_e_tecla() {
    let faz = |t: &str| json!([{"tipo": "tecla", "tecla": t}]);
    let mut m = com_regras(json!([
        {"id": "c", "gatilho": {"tipo": "primeira", "de": "comentario"}, "acoes": faz("c")},
        {"id": "p", "gatilho": {"tipo": "primeira", "de": "presente"}, "acoes": faz("p")},
        {"id": "i", "gatilho": {"tipo": "inicio"}, "acoes": faz("i")},
        {"id": "t", "gatilho": {"tipo": "tecla", "tecla": "f6"}, "acoes": faz("t")},
        {"id": "laco", "gatilho": {"tipo": "tecla", "tecla": "f7"}, "acoes": faz("F6")},
    ]));
    m.sala("1", 0);
    m.conexao(Estado::AoVivo, "", 0);
    m.conexao(Estado::Reconectando, "", 1);
    m.conexao(Estado::AoVivo, "", 2);
    assert_eq!(teclas(&mut m), [("i".into(), 1)]);
    m.evento(de(Tipo::Comentario, "ana", "oi"), 3);
    m.evento(de(Tipo::Comentario, "ana", "oi de novo"), 4);
    assert_eq!(teclas(&mut m), [("c".into(), 1)]);
    m.evento(presente("x", "Rose", 1, 1, true), 5);
    m.evento(presente("y", "Rose", 1, 1, true), 6);
    assert_eq!(teclas(&mut m), [("p".into(), 1)]);
    m.acao("regra", &json!({"id": "t"}), 7).unwrap();
    assert_eq!(teclas(&mut m), [("t".into(), 1)]);
    // A tecla de uma regra não chama outra, para não girar sem fim.
    m.acao("regra", &json!({"id": "laco"}), 8).unwrap();
    assert!(teclas(&mut m).is_empty());
}

#[test]
fn overlay_volta_ao_que_era_mesmo_repetindo() {
    let esconde = json!([{"tipo": "overlay", "overlay": "chat-1", "fazer": "esconde", "volta": 5}]);
    let mut m = com_regras(json!([
        {"id": "e", "gatilho": {"tipo": "seguir"}, "acoes": esconde},
    ]));
    m.evento(de(Tipo::Seguir, "ana", ""), 0);
    assert!(m.escondido("chat-1"));
    m.evento(de(Tipo::Seguir, "bia", ""), 3_000);
    m.tique(5_000);
    assert!(m.escondido("chat-1"));
    m.tique(8_000);
    assert!(!m.escondido("chat-1"));
    assert!(m.no_link_unico(&m.config.overlays[0]));
    // Mexer na chave do painel vale mais que a ação.
    m.evento(de(Tipo::Seguir, "caio", ""), 9_000);
    let l = json!([{"id": "chat-1", "tipo": "chat", "na_tela": false}]);
    m.trocar_config("overlays", l, 9_500).unwrap();
    assert!(!m.escondido("chat-1"));
}

#[test]
fn obs_troca_de_cena_volta_e_respeita_a_pessoa() {
    use crate::obs::{Cena, Fonte, Pedido, Situacao};
    let mut m = com_regras(json!([
        {"id": "o", "gatilho": {"tipo": "seguir"},
         "acoes": [{"tipo": "obs", "cena": "Câmera", "volta": 10},
                   {"tipo": "obs", "fazer": "alterna", "fonte": "Moldura", "volta": 2}]},
    ]));
    let regra = json!({"regra": m.config.regras[0]});
    let testar = |m: &mut Motor| {
        let mut dados = regra.clone();
        dados["evento"] = json!(Evento::default());
        m.acao("testar_regra", &dados, 0)
    };
    assert!(testar(&mut m).unwrap_err().contains("OBS"));
    m.saidas();
    let cena = |nome: &str, id| Cena {
        nome: nome.into(),
        fontes: vec![Fonte {
            id,
            nome: "Moldura".into(),
            visivel: true,
        }],
    };
    m.obs_mudou(Situacao {
        estado: obs::Estado::Ligado,
        cena: "Jogo".into(),
        cenas: vec![cena("Jogo", 1), cena("Câmera", 2)],
        ..Default::default()
    });
    let pedidos = |m: &mut Motor| -> Vec<Pedido> {
        let saidas = m.saidas().into_iter();
        saidas
            .filter_map(|s| match s {
                Saida::Obs(p) => Some(p),
                _ => None,
            })
            .collect()
    };
    let fonte = |cena: &str, id, visivel| Pedido::Fonte {
        cena: cena.into(),
        id,
        visivel,
    };
    m.evento(de(Tipo::Seguir, "ana", ""), 0);
    let foi = [
        Pedido::Cena("Câmera".into()),
        fonte("Jogo", 1, false),
        fonte("Câmera", 2, false),
    ];
    assert_eq!(pedidos(&mut m), foi);
    m.tique(2_000);
    assert_eq!(pedidos(&mut m).len(), 2);
    m.tique(10_000);
    assert_eq!(pedidos(&mut m), [Pedido::Cena("Jogo".into())]);
    // A pessoa trocou de cena no meio: a volta não mexe.
    m.evento(de(Tipo::Seguir, "bia", ""), 20_000);
    m.obs.cena = "Já volto".into();
    m.tique(40_000);
    let trocou = |p: &Pedido| *p == Pedido::Cena("Jogo".into());
    assert!(!pedidos(&mut m).iter().any(trocou));
}

#[test]
fn pausa_volta_sozinha_e_o_botao_manda_mais() {
    let mut m = com_regras(json!([
        {"id": "p", "gatilho": {"tipo": "seguir"}, "acoes": [{"tipo": "pausar", "segundos": 5}]},
    ]));
    m.evento(de(Tipo::Seguir, "ana", ""), 0);
    assert!(m.fila.pausada);
    m.tique(5_000);
    assert!(!m.fila.pausada);
    m.evento(de(Tipo::Seguir, "bia", ""), 6_000);
    m.acao("pausar", &Value::Null, 7_000).unwrap();
    m.acao("pausar", &Value::Null, 7_500).unwrap();
    m.tique(20_000);
    assert!(m.fila.pausada);
}

#[test]
fn senha_do_obs_nao_sai_do_motor() {
    let mut m = Motor::novo(Config::default());
    m.trocar_config("obs", json!({"ligado": true, "senha": "segredo"}), 0)
        .unwrap();
    m.trocar_config("obs", json!({"ligado": true}), 0).unwrap();
    assert_eq!(m.config.obs.senha, "segredo");
    let tudo = m.retrato(u64::MAX, 0).join("");
    assert!(!tudo.contains("segredo") && tudo.contains("tem_senha"));
    assert!(!m.config.retrato().to_string().contains("segredo"));
}

#[test]
fn perfil_novo_mantem_a_voz_e_nao_leva_acoes() {
    let mut m = com_regras(json!([{"id": "a", "gatilho": {"tipo": "seguir"}, "acoes": []}]));
    m.config.voz.volume = 33;
    m.perfil("novo", None, "Corrida", 0).unwrap();
    assert_eq!(m.config.voz.volume, 33);
    assert!(m.config.regras.is_empty());
    m.perfil("renomear", Some(0), "Jogo", 0).unwrap();
    assert_eq!(m.config.perfis[0].nome, "Jogo");
    m.perfil("apagar", Some(0), "", 0).unwrap();
    assert_eq!((m.config.perfil, m.config.perfis.len()), (0, 1));
    assert_eq!(m.config.perfis[0].nome, "Corrida");
}

// ---- metas, contadores e clube ----

fn avisos(m: &mut Motor, tipo: &str) -> Vec<Value> {
    let saidas = m.saidas().into_iter();
    saidas
        .filter_map(|s| match s {
            Saida::Todos(_, t) => serde_json::from_str::<Value>(&t).ok(),
            _ => None,
        })
        .filter(|v| v["t"] == "evento" && v["v"]["tipo"] == tipo)
        .map(|mut v| v["v"].take())
        .collect()
}

#[test]
fn metas_avisam_premio_e_batida_uma_vez() {
    let mut m = com_regras(json!([
        {"id": "festa", "gatilho": {"tipo": "meta", "meta": "a"},
         "acoes": [{"tipo": "tecla", "tecla": "f"}]},
    ]));
    let metas = json!([
        {"id": "a", "nome": "Moedas", "alvo": 100, "passo": 100,
         "premios": [{"em": 50, "texto": "canto"}]},
        {"id": "b", "nome": "Rosas", "conta": "presente", "presente": "Rose", "alvo": 3,
         "modo": "parar", "periodo": "dia"},
    ]);
    m.trocar_config("metas", metas, 0).unwrap();
    m.evento(presente("1", "Rose", 40, 1, true), 1);
    let nomes = |v: &[Value]| -> Vec<String> {
        let texto = |v: &Value| format!("{}:{}", v["meta"]["id"], v["texto"]).replace('"', "");
        v.iter().map(texto).collect()
    };
    let vieram = avisos(&mut m, "meta");
    assert_eq!(nomes(&vieram), ["b:Meta batida!"]);
    assert_eq!(vieram[0]["nome"], "Ana");
    // Pula o prêmio dos 50 e bate duas vezes de uma vez só.
    m.evento(presente("2", "Lion", 1, 170, true), 2);
    let vieram = m.saidas();
    let teclas = vieram
        .iter()
        .filter(|s| matches!(s, Saida::Tecla { .. }))
        .count();
    assert_eq!(teclas, 1);
    let v = m.metas();
    assert_eq!(
        (v[0]["vezes"].as_u64(), v[0]["alvo_agora"].as_u64()),
        (Some(2), Some(300))
    );
    m.acao("zerar_meta", &json!({"id": "a"}), 2).unwrap();
    let v = m.metas();
    assert_eq!(
        (v[0]["valor"].as_u64(), v[1]["valor"].as_u64()),
        (Some(0), Some(40))
    );
    // Presente de teste não conta; mudar o alvo não faz festa.
    let mut teste = presente("3", "Lion", 1, 9_000, true);
    teste.teste = true;
    m.evento(teste, 3);
    let menor = json!([{"id": "a", "nome": "Moedas", "alvo": 10, "passo": 10}]);
    m.trocar_config("metas", menor, 4).unwrap();
    assert!(avisos(&mut m, "meta").is_empty());
    m.evento(presente("4", "Rose", 10, 1, true), 5);
    assert_eq!(avisos(&mut m, "meta").len(), 1);
}

#[test]
fn premios_saem_quando_o_presente_pula_por_cima() {
    let mut m = Motor::novo(Config::default());
    let metas = json!([{"id": "a", "alvo": 100, "modo": "recomecar",
                        "premios": [{"em": 50, "texto": "p"}]}]);
    m.trocar_config("metas", metas, 0).unwrap();
    m.evento(presente("1", "Rose", 160, 1, true), 1);
    let quais: Vec<_> = avisos(&mut m, "meta")
        .iter()
        .map(|v| v["meta"]["quando"].as_str().unwrap().to_owned())
        .collect();
    // O do primeiro trecho, a batida e o do trecho novo, que já passou dos 50.
    assert_eq!(quais, ["premio", "premio", "bater"]);
    assert_eq!(m.metas()[0]["valor"], 60);
}

#[test]
fn rankings_do_dia_zeram_na_virada() {
    const HORA: u64 = 3_600_000;
    let mut m = Motor::novo(Config::default());
    m.fuso = -3 * HORA as i64;
    m.abriu(100 * HORA);
    m.evento(presente("1", "Rose", 7, 1, true), 100 * HORA);
    m.evento(de(Tipo::Comentario, "bia", "oi"), 100 * HORA);
    assert_eq!(m.tops()["dia"]["moedas"][0]["valor"], 7);
    assert_eq!(m.tops()["mes"]["comentarios"][0]["nome"], "bia");
    let virada = m.proxima_virada(100 * HORA);
    // 5 h da manhã em UTC-3.
    assert_eq!(virada % (24 * HORA), 8 * HORA);
    m.tique(virada);
    assert!(m.tops()["dia"]["moedas"].as_array().unwrap().is_empty());
    assert_eq!(m.tops()["mes"]["moedas"][0]["valor"], 7);
}

#[test]
fn contador_soma_zera_e_nao_volta_ao_valor_velho() {
    let mut m = Motor::novo(Config::default());
    let lista = json!([{"id": "m", "nome": "Mortes", "zera": true}, {"id": "v", "valor": 4}]);
    m.trocar_config("contadores", lista.clone(), 0).unwrap();
    for quanto in [1, 1, -1, 5] {
        let dados = json!({"id": "m", "quanto": quanto});
        m.acao("contador", &dados, 0).unwrap();
    }
    m.trocar_config("contadores", lista, 0).unwrap();
    assert_eq!(m.config.contadores[0].valor, 6);
    m.sala("1", 0);
    m.conexao(Estado::AoVivo, "", 0);
    let valores: Vec<_> = m.config.contadores.iter().map(|c| c.valor).collect();
    assert_eq!(valores, [0, 4]);
    assert!(m.acao("contador", &json!({"id": "x"}), 0).is_err());
}

#[test]
fn clube_avisa_quem_entra_e_quem_sobe() {
    let mut m = com_regras(json!([
        {"id": "c", "gatilho": {"tipo": "clube", "nivel": 5},
         "acoes": [{"tipo": "tecla", "tecla": "c"}]},
    ]));
    let comenta = |m: &mut Motor, quem: &str, nivel| {
        let mut e = de(Tipo::Comentario, quem, "oi");
        e.clube = nivel;
        m.evento(e, 1);
    };
    // Quem já era membro quando o app conheceu não acabou de entrar.
    comenta(&mut m, "velho", 4);
    assert!(avisos(&mut m, "clube").is_empty());
    comenta(&mut m, "novo", 0);
    comenta(&mut m, "novo", 1);
    let veio = avisos(&mut m, "clube");
    assert_eq!((veio.len(), &veio[0]["entrou"]), (1, &json!(true)));
    comenta(&mut m, "velho", 4);
    comenta(&mut m, "velho", 7);
    assert_eq!(teclas(&mut m).len(), 1);
    let p = m.parte_clube();
    assert_eq!(
        (p["total"].as_u64(), p["membros"][0]["nivel"].as_u64()),
        (Some(2), Some(7))
    );
    assert!(!p.to_string().contains("usuario"));
}

#[test]
fn doador_so_sobe_para_quem_ja_apareceu_nesta_live() {
    use crate::evento::{Selo, TipoDeSelo};
    let mut m = com_regras(json!([]));
    let aparece = |m: &mut Motor, quem: &str, nivel: u32| {
        let mut e = de(Tipo::Comentario, quem, &format!("oi {nivel}"));
        if nivel > 0 {
            let imagem = Some(format!("https://x/{nivel}.png"));
            e.selos = vec![Selo { tipo: TipoDeSelo::Nivel, nivel, imagem, ..Default::default() }];
        }
        m.evento(e, 1);
        avisos(m, "doador")
    };
    m.conexao(Estado::AoVivo, "", 0);
    // A primeira vez só ensina; a mensagem sem selo não apaga o que se sabe.
    assert!(aparece(&mut m, "ana", 19).is_empty());
    assert!(aparece(&mut m, "ana", 0).is_empty());
    let veio = aparece(&mut m, "ana", 20);
    assert_eq!((veio.len(), &veio[0]["doador"], &veio[0]["antes"]), (1, &json!(20), &json!(19)));
    assert_eq!(veio[0]["selo_antes"], "https://x/19.png");
    // Uma mensagem atrasada não faz a mesma festa duas vezes.
    assert!(aparece(&mut m, "ana", 19).is_empty());
    assert!(aparece(&mut m, "ana", 20).is_empty());
    // Noutra live, subir longe daqui não conta.
    m.do_clube.doadores.clear();
    assert!(aparece(&mut m, "ana", 25).is_empty());
    assert_eq!(aparece(&mut m, "ana", 27).len(), 1);
}

/// Pontos e música ligados; um ponto por moeda e nada mais.
fn comunidade() -> Motor {
    let mut m = motor();
    let pontos = json!({
        "ligado": true, "por_moeda": 1, "por_10_curtidas": 1, "presenca": 0, "por_minuto": 0,
        "nivel_1": 100, "cresce": 2, "titulos": [{"nivel": 2, "nome": "Cavaleiro", "cor": "#fff"}],
    });
    m.config.trocar("pontos", pontos).unwrap();
    let musica = json!({"ligado": true, "max_pessoa": 1});
    m.config.trocar("musica", musica).unwrap();
    m
}

fn respostas(m: &mut Motor) -> Vec<String> {
    let mut lista = Vec::new();
    for s in m.saidas() {
        if let Saida::Todos(_, mensagem) = s {
            let v: Value = serde_json::from_str(&mensagem).unwrap();
            if v["t"] == "resposta" {
                lista.push(v["v"]["texto"].as_str().unwrap().to_owned());
            }
        }
    }
    lista
}

/// Longe o bastante para nenhuma espera valer.
fn diz(m: &mut Motor, quem: &str, texto: &str, hora: u64) -> Vec<String> {
    m.saidas();
    m.evento(de(Tipo::Comentario, quem, texto), hora * 100_000);
    respostas(m)
}

/// A página aceita meio ponto por moeda, e o resto de Pontos continua gravando com ele.
#[test]
fn meio_ponto_por_moeda() {
    let mut m = comunidade();
    let pontos = json!({"ligado": true, "por_moeda": 0.5, "seguir": 21, "presenca": 0, "por_minuto": 0});
    m.config.trocar("pontos", pontos).unwrap();
    assert_eq!(m.config.pontos.seguir, 21);
    m.evento(presente("a", "Rose", 30, 1, true), 1_000);
    assert!(diz(&mut m, "ana", "!pontos", 1).iter().any(|t| t.contains("15")));
}

#[test]
fn pontos_sobem_de_nivel_e_gastar_nao_desce() {
    let mut m = comunidade();
    let nivel = json!([{"id": "n", "ligada": true, "nova": true, "gatilho": {"tipo": "nivel"},
        "acoes": [{"tipo": "voz", "texto": "{nome} {nivel} {titulo} {pontos}"}]}]);
    m.config.trocar("regras", nivel).unwrap();
    m.evento(presente("a", "Rose", 120, 1, true), 1_000);
    assert_eq!(falas(&mut m), ["Ana 2 Cavaleiro 120"]);
    m.acao(
        "pontos_dar",
        &json!({"usuario": "ana", "quanto": -100}),
        2_000,
    )
    .unwrap();
    let ana = &m.pessoas("aná", "pontos", 0)["pessoas"][0];
    assert_eq!((&ana["pontos"], &ana["nivel"]), (&json!(20), &json!(2)));
    assert_eq!(ana["titulo"], "Cavaleiro");
    assert_eq!(m.extrato("ana")[0]["quanto"], -100);
}

#[test]
fn curtidas_soltas_juntam_ate_dar_um_ponto() {
    let mut m = comunidade();
    for n in 0..5 {
        let mut e = de(Tipo::Curtidas, "bia", &n.to_string());
        e.quantidade = 3;
        m.evento(e, 1_000 + n);
    }
    assert_eq!(m.espectadores["bia"].pontos, 1);
}

#[test]
fn comando_so_cobra_quando_da_certo() {
    let mut m = comunidade();
    let roletas = json!([{"id": "r", "segundos": 2, "fatias": [
        {"texto": "A", "peso": 1}, {"texto": "B", "peso": 1}]}]);
    assert_eq!(diz(&mut m, "ana", "!girar", 1), ["faltam 100 pontos"]);
    m.evento(presente("a", "Rose", 150, 1, true), 200_000);
    m.config.trocar("roletas", json!([])).unwrap();
    assert_eq!(
        diz(&mut m, "ana", "!girar", 3),
        ["a roleta não pode girar agora"]
    );
    m.config.trocar("roletas", roletas).unwrap();
    assert_eq!(
        diz(&mut m, "ana", "@canal !Girar!", 4),
        ["ana girou a roleta"]
    );
    assert_eq!(diz(&mut m, "ana", "!pontos", 5), ["ana tem 50 pontos"]);
    // Na espera, fica quieto.
    m.evento(de(Tipo::Comentario, "ana", "!pontos"), 500_001);
    assert!(respostas(&mut m).is_empty());
}

#[test]
fn da_pontos_a_outra_pessoa() {
    let mut m = comunidade();
    m.evento(presente("a", "Rose", 30, 1, true), 1_000);
    m.evento(de(Tipo::Comentario, "José Lima", "oi"), 1_000);
    assert_eq!(
        diz(&mut m, "ana", "!dar @jose lima 10", 2),
        ["deu 10 pontos para José Lima"]
    );
    assert_eq!(
        diz(&mut m, "ana", "!dar jose lima 21", 3),
        ["faltam 1 pontos"]
    );
    assert_eq!(
        diz(&mut m, "ana", "!dar ana 5", 4),
        ["não dá para mandar para você"]
    );
    assert_eq!(
        diz(&mut m, "ana", "!dar jose lima -5", 5),
        ["escreva o nome e quantos dar"]
    );
    assert_eq!(m.espectadores["José Lima"].pontos, 10);
}

#[test]
fn chuva_tem_vagas_e_cada_um_pega_uma_vez() {
    let mut m = comunidade();
    m.acao("chuva", &json!({"pontos": 7, "vagas": 2}), 1_000)
        .unwrap();
    for (quem, hora) in [
        ("ana", 2_000),
        ("ana", 3_000),
        ("bia", 4_000),
        ("caio", 5_000),
    ] {
        m.evento(de(Tipo::Comentario, quem, "!pegar"), hora);
    }
    let tem = |q: &str| m.espectadores.get(q).map_or(0, |p| p.pontos);
    assert_eq!((tem("ana"), tem("bia"), tem("caio")), (7, 7, 0));
    assert_eq!(m.parte_chuva()["ativa"], false);
}

#[test]
fn pedido_de_musica_entra_e_sai_quando_toca() {
    let mut m = comunidade();
    assert_eq!(
        diz(&mut m, "ana", "!pedir Evidencias", 1),
        ["ana pediu Evidencias"]
    );
    assert_eq!(
        diz(&mut m, "ana", "!pedir Outra", 2),
        ["você já tem 1 na fila"]
    );
    assert_eq!(
        diz(&mut m, "bia", "!pedir evidências", 3),
        ["essa já está na fila"]
    );
    let id = m.parte_musica()["fila"][0]["id"].clone();
    m.acao("musica_abrir", &json!({"id": id}), 400_000).unwrap();
    let abriu = m.saidas().into_iter().find_map(|s| match s {
        Saida::Abrir(endereco) => Some(endereco),
        _ => None,
    });
    assert_eq!(abriu.unwrap(), "spotify:search:Evidencias");
    m.musica_mudou(Some(crate::musica::Situacao {
        titulo: "Evidências - Ao Vivo".into(),
        artista: "Chitãozinho & Xororó".into(),
        ..Default::default()
    }));
    let musica = m.parte_musica();
    assert_eq!(musica["agora"]["quem"], "ana");
    assert_eq!(musica["fila"], json!([]));
    let toca = diz(&mut m, "bia", "!tocando", 5);
    assert_eq!(
        toca,
        ["Tocando: Evidências - Ao Vivo, de Chitãozinho & Xororó"]
    );
}

#[test]
fn video_do_navegador_so_conta_se_foi_pedido() {
    let mut m = comunidade();
    let video = |titulo: &str| {
        Some(crate::musica::Situacao {
            titulo: titulo.into(),
            artista: "Canal".into(),
            video: true,
            ..Default::default()
        })
    };
    m.musica_mudou(video("Gameplay de hoje"));
    assert!(m.parte_musica()["agora"].is_null());
    let d = json!({"texto": "Evidências Canal", "quem": "ana"});
    m.acao("musica_pedir", &d, 0).unwrap();
    let id = m.parte_musica()["fila"][0]["id"].clone();
    let _ = m.acao("musica_aprovar", &json!({"id": id}), 1);
    for _ in 0..2 {
        m.musica_mudou(video("Evidências"));
        assert_eq!(m.parte_musica()["agora"]["titulo"], "Evidências");
    }
    m.musica_mudou(video("Gameplay de hoje"));
    assert!(m.parte_musica()["agora"].is_null());
}

#[test]
fn pedido_com_presente_vale_um_por_presente() {
    let mut m = comunidade();
    m.config
        .trocar(
            "musica",
            json!({"ligado": true, "presente": "Rose", "max_pessoa": 0}),
        )
        .unwrap();
    assert_eq!(
        diz(&mut m, "ana", "!pedir Um", 1),
        ["para pedir, mande Rosa"]
    );
    m.evento(presente("a", "Rose", 1, 1, true), 200_000);
    assert_eq!(diz(&mut m, "ana", "!pedir Um", 3).len(), 1);
    assert_eq!(
        diz(&mut m, "ana", "!pedir Dois", 4),
        ["para pedir, mande Rosa"]
    );
}

#[test]
fn comando_da_pessoa_roda_acoes_e_palavra_repetida_e_recusada() {
    let mut m = comunidade();
    let som = json!([{"tipo": "voz", "texto": "{nome} pagou por {texto}"}]);
    let buzina = json!({"id": "b", "palavra": "!buzina", "faz": "acao", "custo": 40,
        "resposta": "sobrou {pontos}", "acoes": som});
    m.config.trocar("comandos", json!([buzina])).unwrap();
    m.evento(presente("a", "Rose", 50, 1, true), 1_000);
    m.saidas();
    m.evento(de(Tipo::Comentario, "ana", "!buzina oi"), 2_000);
    assert_eq!(m.espectadores["ana"].pontos, 10);
    assert_eq!(falas(&mut m), ["ana pagou por oi"]);
    let igual = json!([buzina, {"id": "c", "palavra": "!BUZINA"}]);
    assert!(m.config.trocar("comandos", igual).is_err());
}

#[test]
fn presenca_conta_lives_seguidas() {
    let mut m = comunidade();
    m.config.pontos.presenca = 10;
    m.sessao.sala = "1".into();
    m.evento(de(Tipo::Comentario, "ana", "oi"), 1_000);
    m.evento(de(Tipo::Comentario, "ana", "oi de novo"), 2_000);
    assert_eq!(m.espectadores["ana"].pontos, 10);
    m.lives.push(crate::sessao::Live {
        sala: "1".into(),
        ..Default::default()
    });
    m.sessao.sala = "2".into();
    m.evento(de(Tipo::Comentario, "ana", "voltei"), 3_000);
    let ana = &m.espectadores["ana"];
    assert_eq!((ana.pontos, ana.seguidas, ana.lives), (30, 2, 2));
}

#[test]
fn custo_antigo_da_roleta_vai_para_o_comando() {
    let c: Config = serde_json::from_value(json!({"pontos": {"custo_roleta": 35}})).unwrap();
    let c = c.atualizar();
    let girar = c.comandos.iter().find(|c| c.id == "girar").unwrap();
    assert_eq!(girar.custo, 35);
}

// ---- cenas, outros programas e resumo ----

fn com_cenas() -> Motor {
    let mut m = Motor::novo(Config::default());
    let overlays = json!([
        {"id": "meta-1", "tipo": "meta", "na_tela": true},
        {"id": "texto-1", "tipo": "texto", "na_tela": false, "solto": true},
    ]);
    m.trocar_config("overlays", overlays, 0).unwrap();
    let cenas = json!([
        {"id": "jogo", "nome": "Jogo", "obs": "Jogando", "camadas": [
            {"overlay": "texto-1", "v": [10, 20], "giro": 15}, {"overlay": "meta-1"}]},
        {"id": "papo", "nome": "Papo", "obs": "Papo", "entra": "cortina", "camadas": [
            {"overlay": "meta-1", "mostra": false}]},
    ]);
    m.trocar_config("cenas", cenas, 0).unwrap();
    m.saidas();
    m
}

fn regra_de_seguir(acoes: Value) -> Value {
    json!([{"id": "r", "ligada": true, "nova": true, "gatilho": {"tipo": "seguir"}, "acoes": acoes}])
}

fn cartas(m: &mut Motor) -> Vec<Carta> {
    let saidas = m.saidas().into_iter();
    let cartas = saidas.filter_map(|s| match s {
        Saida::Carta(c) => Some(c),
        _ => None,
    });
    cartas.collect()
}

#[test]
fn cena_muda_por_acao_e_volta() {
    let mut m = com_cenas();
    let agora = |m: &Motor| m.cena_agora().unwrap().id.clone();
    assert_eq!(agora(&m), "jogo");
    let regras = regra_de_seguir(json!([{"tipo": "cena", "cena": "papo", "volta": 5}]));
    m.trocar_config("regras", regras, 0).unwrap();
    m.evento(de(Tipo::Seguir, "ana", ""), 1_000);
    assert_eq!(agora(&m), "papo");
    // De novo antes de voltar: só estende.
    m.evento(de(Tipo::Seguir, "bia", ""), 4_000);
    m.tique(7_000);
    assert_eq!(agora(&m), "papo");
    m.tique(9_000);
    assert_eq!(agora(&m), "jogo");
    assert!(m.acao("cena", &json!({"cena": "sumiu"}), 0).is_err());
    // A pessoa apagou a cena que estava valendo.
    m.acao("cena", &json!({"cena": "papo"}), 0).unwrap();
    m.config.cenas.pop();
    assert_eq!(agora(&m), "jogo");
}

#[test]
fn cena_segue_a_do_obs() {
    let mut m = com_cenas();
    let no_ar = |cena: &str| obs::Situacao {
        estado: obs::Estado::Ligado,
        cena: cena.into(),
        ..Default::default()
    };
    m.obs_mudou(no_ar("Papo"));
    assert_eq!(m.cena_agora().unwrap().id, "papo");
    // Uma cena do OBS que nenhuma segue não mexe, e a escolha da pessoa fica.
    m.obs_mudou(no_ar("Intervalo"));
    assert_eq!(m.cena_agora().unwrap().id, "papo");
    m.acao("cena", &json!({"cena": "jogo"}), 0).unwrap();
    m.obs_mudou(no_ar("Intervalo"));
    assert_eq!(m.cena_agora().unwrap().id, "jogo");
}

#[test]
fn cenas_ruins_nao_entram() {
    let mut c = Config::default();
    let cena = |id: &str, camadas: Value| json!([{"id": id, "camadas": camadas}]);
    let mut troca = |v| c.trocar("cenas", v).is_ok();
    assert!(troca(cena("a-1", json!([{"overlay": "x"}]))));
    assert!(!troca(cena("agora", json!([]))));
    assert!(!troca(cena("a/b", json!([]))));
    assert!(!troca(cena(
        "a",
        json!([{"overlay": "x"}, {"overlay": "x"}])
    )));
    assert!(!troca(json!([{"id": "a"}, {"id": "a"}])));
}

#[test]
fn overlay_solto_sem_cena_some_ao_abrir() {
    let mut m = com_cenas();
    let ficam = |c: &Config| c.clone().atualizar().overlays.len();
    assert_eq!(ficam(&m.config), 2);
    m.config.cenas.remove(0);
    assert_eq!(ficam(&m.config), 1);
}

#[test]
fn pedido_a_outro_programa_protege_o_texto() {
    let mut m = com_cenas();
    let acoes = json!([
        {"tipo": "pedido", "endereco": "http://127.0.0.1:7474/DoAction",
         "corpo": "{\"action\": {\"name\": \"{nome}\"}, \"args\": {}}"},
        {"tipo": "pedido", "metodo": "GET", "endereco": "https://a.com/?q={nome}", "corpo": "x"},
        {"tipo": "pedido", "endereco": "file:///etc/passwd"},
    ]);
    m.trocar_config("regras", regra_de_seguir(acoes), 0)
        .unwrap();
    m.evento(de(Tipo::Seguir, "a\"b &", ""), 1_000);
    let foram = cartas(&mut m);
    assert_eq!(foram.len(), 2);
    let corpo: Value = serde_json::from_str(&foram[0].corpo).unwrap();
    assert_eq!(corpo["action"]["name"], "a\"b &");
    assert_eq!(foram[0].de, Some(("r".into(), 0)));
    assert_eq!(foram[1].endereco, "https://a.com/?q=a%22b%20%26");
    assert_eq!(foram[1].corpo, "");
}

#[test]
fn discord_avisa_uma_vez_por_live_e_guarda_o_segredo() {
    let mut m = com_cenas();
    m.config.usuario = "ana".into();
    let endereco = "https://discord.com/api/webhooks/1/segredo";
    assert!(m.acao("discord_testar", &Value::Null, 0).is_err());
    let ruim = json!({"endereco": "https://exemplo.com/api/"});
    assert!(m.trocar_config("discord", ruim, 0).is_err());
    let bom = json!({"ligado": true, "endereco": endereco, "texto": "Oi {link}"});
    m.trocar_config("discord", bom, 0).unwrap();
    // Sem o endereço no pedido, fica o de antes.
    m.trocar_config("discord", json!({"ligado": true, "texto": "Vem {link}"}), 0)
        .unwrap();
    m.saidas();
    for _ in 0..2 {
        m.sala("s1", 1_000);
        m.conexao(Estado::AoVivo, "", 1_000);
    }
    let foram = cartas(&mut m);
    assert_eq!((foram.len(), foram[0].endereco.as_str()), (1, endereco));
    assert!(
        foram[0]
            .corpo
            .contains("Vem https://www.tiktok.com/@ana/live")
    );
    let config = m.mensagem_config();
    assert!(!config.contains("segredo") && config.contains("\"tem_endereco\":true"));
    assert!(!m.config.retrato().to_string().contains("segredo"));
}

#[test]
fn outro_programa_dispara_so_com_a_chave() {
    let mut m = com_cenas();
    let regras = regra_de_seguir(json!([{"tipo": "cena", "cena": "papo"}]));
    m.trocar_config("regras", regras, 0).unwrap();
    // Sem chave guardada, nem a vazia serve.
    let vazia = json!({"id": "r", "chave": ""});
    assert!(m.acao("disparar", &vazia, 0).is_err());
    m.config.integra.trocar_chave();
    let chave = m.config.integra.chave.clone();
    assert_eq!(chave.len(), 32);
    assert!(m.acao("disparar", &vazia, 0).is_err());
    m.acao("disparar", &json!({"id": "r", "chave": chave}), 0)
        .unwrap();
    assert_eq!(m.cena_agora().unwrap().id, "papo");
    m.acao("chave_nova", &Value::Null, 0).unwrap();
    assert_ne!(m.config.integra.chave, chave);
}

#[test]
fn alerta_pela_tecla_nao_espera_o_presente() {
    let mut m = motor();
    let regras = json!([
        faixa("leao", json!({"presente": "Lion"})),
        {"id": "k", "ligada": true, "nova": true, "gatilho": {"tipo": "tecla", "tecla": "f8"},
         "acoes": [{"tipo": "alerta", "segundos": 5, "texto": "oi"}]},
    ]);
    m.config.trocar("regras", regras).unwrap();
    m.evento(presente("a", "Lion", 1, 29_999, true), 0);
    assert_eq!(regra_atual(&m), "leao");
    m.pela_tecla("k", 3_000);
    assert_eq!(regra_atual(&m), "leao", "o presente continua por baixo");
    let cima = m.fila.cima.as_ref().unwrap();
    assert!(cima.regra.starts_with("acao-"));
    assert_eq!(cima.fim, 8_000);
}

#[test]
fn obs_cria_so_links_do_app() {
    let mut m = com_cenas();
    let dados = json!({"link": "cena/agora", "nome": "Overlay Live", "altura": 1920});
    assert!(m.acao("obs_criar", &dados, 0).is_err());
    m.obs.estado = obs::Estado::Ligado;
    m.acao("obs_criar", &dados, 0).unwrap();
    let fonte = obs::Navegador {
        nome: "Overlay Live".into(),
        endereco: "http://127.0.0.1:7788/cena/agora".into(),
        largura: 1_080,
        altura: 1_920,
    };
    assert!(m.saidas().contains(&Saida::Obs(obs::Pedido::Criar(fonte))));
    for link in ["", "o/", "o/../x", "http://x.com"] {
        let dados = json!({"link": link, "nome": "x"});
        assert!(m.acao("obs_criar", &dados, 0).is_err(), "{link}");
    }
}

#[test]
fn resumo_conta_pessoas_presentes_e_metas() {
    let mut m = com_cenas();
    let metas = json!([{"id": "m", "nome": "Meta; \"boa\"", "conta": "moedas", "alvo": 100}]);
    m.trocar_config("metas", metas, 0).unwrap();
    m.espectadores.insert("bia".into(), Default::default());
    m.sala("s1", 1_000);
    m.evento(de(Tipo::Entrar, "caio", ""), 1_000);
    m.evento(de(Tipo::Comentario, "bia", "oi"), 1_000);
    m.evento(presente("a", "Rose", 150, 1, true), 2_000);
    m.evento(presente("b", "Rose", 5, 1, true), 3_000);
    let lives = m.todas_as_lives();
    let l = &lives[0];
    assert_eq!((l.numeros.pessoas, l.novos, l.agora), (2, 1, true));
    assert_eq!((l.presentes[0].quantidade, l.metas.len()), (155, 1));
    assert_eq!(l.top_comentarios[0].nome, "bia");
    assert!(m.acao("live_apagar", &json!({"sala": "s1"}), 0).is_err());
    m.sala("s2", 5_000);
    let tabela = m.planilha();
    let linhas: Vec<&str> = tabela.lines().collect();
    assert_eq!(linhas.len(), 3);
    assert!(linhas[1].starts_with("1970-01-01 00:00;1970-01-01 00:00;0;155;"));
    assert!(linhas[1].ends_with(";\"Ana\""), "{}", linhas[1]);
    m.acao("live_apagar", &json!({"sala": "s1"}), 0).unwrap();
    assert_eq!(m.todas_as_lives().len(), 1);
}

fn achada(titulo: &str, duracao: u32) -> crate::acervo::Achada {
    crate::acervo::Achada {
        titulo: titulo.into(),
        artista: "Banda".into(),
        endereco: format!("ende:{titulo}"),
        duracao,
        ..Default::default()
    }
}

fn encomendas(m: &mut Motor) -> Vec<crate::acervo::Encomenda> {
    let saidas = m.saidas().into_iter();
    saidas
        .filter_map(|s| match s {
            Saida::Encomenda(e, _) => Some(e),
            _ => None,
        })
        .collect()
}

#[test]
fn pedido_aprovado_entra_na_fila_do_spotify() {
    use crate::acervo::{Encomenda, Volta};
    let mut m = comunidade();
    m.config.musica.aprovar = true;
    assert!(
        m.acao("spotify_conectar", &json!({"cliente": "curto"}), 0)
            .is_err()
    );
    let cliente = "0123456789abcdef0123456789abcdef";
    m.acao("spotify_conectar", &json!({"cliente": cliente}), 0)
        .unwrap();
    assert_eq!(m.parte_musica()["spotify"]["estado"], "conectando");
    assert!(m.entrada_do_spotify("de outro").is_none());
    let pagina = m.saidas().into_iter().find_map(|s| match s {
        Saida::Abrir(e) => Some(e),
        _ => None,
    });
    let pagina = pagina.unwrap();
    let estado = pagina.split("state=").nth(1).unwrap().split('&').next();
    assert!(m.entrada_do_spotify(estado.unwrap()).is_some());
    m.entrou_no_spotify(cliente.into(), Ok("segredo".into()));
    let config = m.mensagem_config();
    assert!(!config.contains("segredo") && config.contains("\"conectado\":true"));

    diz(&mut m, "ana", "!pedir evidencias", 1);
    let id = m.parte_musica()["fila"][0]["id"]
        .as_str()
        .unwrap()
        .to_owned();
    m.encomenda_voltou(
        Volta::Achou(id.clone(), Ok(Some(achada("Evidências", 280)))),
        0,
    );
    assert_eq!(m.parte_musica()["fila"][0]["estado"], "achada");
    assert!(encomendas(&mut m).is_empty(), "ainda não aprovou");
    m.acao("musica_aprovar", &json!({"id": id}), 0).unwrap();
    let endereco = "ende:Evidências".to_owned();
    let por = Encomenda::PorNaFila {
        id: id.clone(),
        endereco,
    };
    assert_eq!(encomendas(&mut m), [por.clone()]);
    m.encomenda_voltou(Volta::NaFila(id.clone(), Err("abra o Spotify".into())), 0);
    assert_eq!(m.parte_musica()["fila"][0]["motivo"], "abra o Spotify");
    m.acao("musica_tentar", &json!({"id": id}), 0).unwrap();
    assert_eq!(encomendas(&mut m), [por]);
    m.encomenda_voltou(Volta::NaFila(id, Ok(())), 0);
    assert_eq!(m.parte_musica()["fila"][0]["estado"], "na_fila");
    // Reconectar não põe a mesma música duas vezes.
    m.entrou_no_spotify(cliente.into(), Ok("outro".into()));
    assert!(encomendas(&mut m).is_empty());
    m.musica_mudou(Some(crate::musica::Situacao {
        titulo: "Evidências - Ao Vivo".into(),
        artista: "Banda".into(),
        ..Default::default()
    }));
    assert_eq!(m.parte_musica()["agora"]["quem"], "ana");
    assert_eq!(m.parte_musica()["fila"], json!([]));
}

#[test]
fn youtube_toca_a_fila_em_ordem() {
    use crate::acervo::Volta;
    let mut m = comunidade();
    let musica = json!({"ligado": true, "abre": "youtube", "max_minutos": 10});
    m.trocar_config("musica", musica, 0).unwrap();
    diz(&mut m, "ana", "!pedir sem chave", 1);
    assert_eq!(m.parte_musica()["fila"][0]["estado"], "");
    m.acao("youtube_chave", &json!({"chave": "abc"}), 0)
        .unwrap();
    diz(&mut m, "bia", "!pedir segunda", 2);
    diz(&mut m, "caio", "!pedir longa", 3);
    let fila = m.parte_musica()["fila"].clone();
    for (i, (nome, s)) in [("Um", 200), ("Dois", 0), ("Longa", 900)]
        .iter()
        .enumerate()
    {
        let id = fila[i]["id"].as_str().unwrap().to_owned();
        m.encomenda_voltou(Volta::Achou(id, Ok(Some(achada(nome, *s)))), 0);
    }
    assert_eq!(
        m.parte_musica()["agora"],
        Value::Null,
        "ninguém abriu o tocador"
    );
    m.tocador_aberto(true, 1_000);
    let p = m.parte_musica();
    assert_eq!(
        (&p["agora"]["titulo"], &p["agora"]["quem"]),
        (&json!("Um"), &json!("ana"))
    );
    assert_eq!(p["fila"][1]["motivo"], "passa de 10 minutos");
    let vez = p["youtube"]["vez"].clone();
    m.acao("musica_pausar", &Value::Null, 11_000).unwrap();
    assert_eq!(m.parte_musica()["youtube"]["tocando"], false);
    assert_eq!(m.parte_musica()["agora"]["posicao"], 10);
    m.acao("tocador_diz", &json!({"vez": 99, "estado": "acabou"}), 0)
        .unwrap();
    assert_eq!(m.parte_musica()["agora"]["titulo"], "Um");
    m.acao("tocador_diz", &json!({"vez": vez, "estado": "acabou"}), 0)
        .unwrap();
    assert_eq!(m.parte_musica()["agora"]["titulo"], "Dois");
    // Sem chave não se sabe a duração antes: descobre quando toca.
    let vez = m.parte_musica()["youtube"]["vez"].clone();
    let toca = json!({"vez": vez, "estado": "tocando", "duracao": 4_000, "posicao": 0});
    m.acao("tocador_diz", &toca, 0).unwrap();
    assert_eq!(m.parte_musica()["agora"], Value::Null);
}

// ---- jogos ----

/// Regra que marca no contador `c` quando um jogo termina.
fn com_jogos(resultado: &str) -> Motor {
    let mut m = com_regras(json!([
        {"id": "fim", "nova": true, "ligada": true,
         "gatilho": {"tipo": "jogo", "resultado": resultado},
         "acoes": [{"tipo": "contador", "contador": "c", "quanto": 1}]},
    ]));
    m.config
        .trocar("contadores", json!([{"id": "c", "nome": "C"}]))
        .unwrap();
    m
}

fn abrir(m: &mut Motor, qual: &str, agora: u64) {
    m.acao("jogo_abrir", &json!({"qual": qual}), agora).unwrap();
}

/// Anda no relógio como o núcleo: só quando o motor pede.
fn correr_ate(m: &mut Motor, fim: u64) {
    while let Some(hora) = m.proximo_dos_jogos().filter(|h| *h <= fim) {
        m.tique(hora);
    }
}

fn golpes(m: &mut Motor) -> Vec<Value> {
    let saidas = m.saidas().into_iter();
    let textos = saidas.filter_map(|s| match s {
        Saida::Todos(EVENTO, t) => serde_json::from_str::<Value>(&t).ok(),
        _ => None,
    });
    let eventos = textos.map(|v| v["v"].clone());
    eventos.filter(|v| v["tipo"] == "golpe").collect()
}

#[test]
fn chefao_perde_vida_com_presente_curtida_e_comentario() {
    let mut m = com_jogos("venceu");
    m.config.jogos.chefe.critico = 0;
    m.config.jogos.chefe.vida = 100;
    m.config.pontos.ligado = true;
    abrir(&mut m, "chefe", 1_000);
    // O combo manda o total: só o que entrou machuca.
    m.evento(presente("a", "Rose", 10, 1, false), 1_100);
    m.evento(presente("a", "Rose", 25, 1, true), 1_200);
    assert_eq!(m.parte_jogo()["vida"], 75);
    let mut curtiu = de(Tipo::Curtidas, "bia", "");
    curtiu.quantidade = 25;
    m.evento(curtiu, 1_300);
    m.evento(de(Tipo::Comentario, "caio", "vai"), 1_300);
    m.evento(de(Tipo::Comentario, "caio", "vai vai"), 1_400);
    assert_eq!(m.parte_jogo()["vida"], 75);
    golpes(&mut m);
    correr_ate(&mut m, 2_000);
    assert_eq!(m.parte_jogo()["vida"], 72);
    let vistos = golpes(&mut m);
    assert_eq!(vistos.len(), 2);
    assert_eq!(
        (&vistos[0]["por"], &vistos[0]["quantidade"]),
        (&json!("curtidas"), &json!(20))
    );
    let furia = |m: &Motor| m.parte_jogo()["furia"] == true;
    assert!(!furia(&m));
    m.evento(presente("b", "Rose", 50, 1, true), 3_000);
    assert!(furia(&m));
    m.evento(presente("c", "Lion", 1, 29_999, true), 4_000);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["fase"], &p["venceu"], &p["vida"]),
        (&json!("fim"), &json!(true), &json!(0))
    );
    assert_eq!(
        (&p["podio"][0]["nome"], &p["podio"][0]["valor"]),
        (&json!("Ana"), &json!(97))
    );
    assert_eq!(m.config.contadores[0].valor, 1);
    // Ganhar abre um nível mais difícil.
    m.acao("jogo_proximo", &Value::Null, 5_000).unwrap();
    let p = m.parte_jogo();
    assert_eq!((&p["nivel"], &p["vida_max"]), (&json!(2), &json!(130)));
}

#[test]
fn chefao_vence_no_tempo_e_a_regra_recebe_o_castigo() {
    let mut m = com_jogos("perdeu");
    abrir(&mut m, "chefe", 0);
    correr_ate(&mut m, 400_000);
    let p = m.parte_jogo();
    assert_eq!((&p["fase"], &p["venceu"]), (&json!("fim"), &json!(false)));
    assert_eq!(p["vencedor"], Value::Null);
    assert_eq!(m.config.contadores[0].valor, 1);
    assert_eq!(m.historico.back().unwrap().texto, "10 flexões");
    // Perdeu: tenta o mesmo nível.
    m.acao("jogo_proximo", &Value::Null, 500_000).unwrap();
    assert_eq!(m.parte_jogo()["nivel"], 1);
}

#[test]
fn corrida_abre_vagas_corre_e_fecha_o_podio() {
    let mut m = com_jogos("venceu");
    m.config.jogos.corrida.vagas = 4;
    abrir(&mut m, "corrida", 0);
    for quem in ["ana", "bia", "ana", "caio", "duda", "eva"] {
        m.evento(de(Tipo::Comentario, quem, " !CORRER "), 1_000);
    }
    let p = m.parte_jogo();
    assert_eq!(
        (&p["fase"], p["corredores"].as_array().unwrap().len()),
        (&json!("entrada"), 4)
    );
    // Lotou: a largada não espera o tempo da entrada.
    correr_ate(&mut m, 3_000);
    let p = m.parte_jogo();
    assert_eq!((&p["fase"], &p["inicio"]), (&json!("vale"), &json!(4_000)));
    m.evento(de(Tipo::Comentario, "bia", "vai"), 3_500);
    assert_eq!(m.parte_jogo()["corredores"][1]["x"], 0.0);
    // 1 s de turbo custa 5 moedas, e só começa a contar na largada.
    m.evento(presente("t", "Rose", 10, 1, true), 3_500);
    assert_eq!(m.parte_jogo()["corredores"][0]["turbo"], 6_000);
    correr_ate(&mut m, 200_000);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["fase"], p["podio"].as_array().unwrap().len()),
        (&json!("fim"), 3)
    );
    let mut lugares: Vec<u64> = p["corredores"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| c["lugar"].as_u64().unwrap())
        .collect();
    lugares.sort_unstable();
    assert_eq!(lugares, [1, 2, 3, 4]);
    assert_eq!(m.config.contadores[0].valor, 1);
}

#[test]
fn sem_gente_a_entrada_fecha_e_avisa() {
    let mut m = com_jogos("venceu");
    abrir(&mut m, "arena", 0);
    m.evento(de(Tipo::Comentario, "ana", "!lutar"), 1_000);
    assert!(m.acao("jogo_comecar", &Value::Null, 2_000).is_err());
    correr_ate(&mut m, 60_000);
    assert_eq!(m.parte_jogo()["fase"], "parado");
    let avisou = |s: &Saida| matches!(s, Saida::Painel(t) if t.contains("duas pessoas"));
    assert!(m.saidas().iter().any(avisou));
}

#[test]
fn arena_luta_ate_sobrar_um_e_presente_cura() {
    let mut m = com_jogos("venceu");
    abrir(&mut m, "arena", 0);
    for quem in ["bia", "caio", "duda", "eva"] {
        m.evento(de(Tipo::Comentario, quem, "!lutar"), 1_000);
    }
    // Presente também põe na luta.
    m.evento(presente("p", "Rose", 1, 1, true), 1_500);
    assert_eq!(m.parte_jogo()["lutadores"].as_array().unwrap().len(), 5);
    m.acao("jogo_comecar", &Value::Null, 2_000).unwrap();
    correr_ate(&mut m, 6_000);
    golpes(&mut m);
    m.evento(presente("q", "Doughnut", 1, 30, true), 6_050);
    let cura = &golpes(&mut m)[0];
    assert_eq!(
        (&cura["cura"], &cura["alvo"], &cura["dano"]),
        (&json!(true), &json!("ana"), &json!(30))
    );
    correr_ate(&mut m, 400_000);
    let p = m.parte_jogo();
    assert_eq!((&p["fase"], &p["vivos"]), (&json!("fim"), &json!(1)));
    let campeao = p["lutadores"].as_array().unwrap().iter();
    let campeao = campeao.filter(|l| l["lugar"] == 1).next().unwrap();
    assert_eq!(
        (&campeao["vivo"], &campeao["nome"]),
        (&json!(true), &p["vencedor"]["nome"])
    );
}

#[test]
fn palavra_escondida_nao_sai_do_motor_antes_do_fim() {
    let mut m = com_jogos("venceu");
    m.config.jogos.palavra.lista = vec![crate::config::PalavraSecreta {
        palavra: "Pão de mel".into(),
        dica: "Doce".into(),
    }];
    abrir(&mut m, "palavra", 0);
    let escondidas = |m: &Motor| {
        let p = m.parte_jogo();
        let letras = p["letras"].as_array().unwrap().clone();
        letras.iter().filter(|l| l.is_null()).count()
    };
    assert_eq!(escondidas(&m), 8);
    assert!(!m.parte_jogo().to_string().to_lowercase().contains("mel"));
    m.evento(de(Tipo::Comentario, "bia", "pao de mal"), 1_000);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["tentativas"], &p["ultimas"][0]["perto"]),
        (&json!(1), &json!(true))
    );
    correr_ate(&mut m, 89_000);
    assert_eq!(escondidas(&m), 1);
    m.evento(de(Tipo::Comentario, "caio", "PAO DE MEL"), 89_500);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["fase"], &p["vencedor"]["nome"]),
        (&json!("fim"), &json!("caio"))
    );
    assert_eq!((escondidas(&m), &p["texto"]), (0, &json!("Pão de mel")));
    assert_eq!(m.config.contadores[0].valor, 1);
}

#[test]
fn quiz_vale_a_primeira_resposta_e_esconde_a_certa() {
    let mut m = com_jogos("venceu");
    let quiz = &mut m.config.jogos.quiz;
    quiz.rodadas = 2;
    quiz.lista = (0..2)
        .map(|n| crate::config::Pergunta {
            pergunta: format!("Pergunta {n}?"),
            opcoes: vec!["não".into(), "".into(), "sim".into(), "talvez".into()],
            certa: 2,
        })
        .collect();
    abrir(&mut m, "quiz", 0);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["opcoes"], &p["certa"]),
        (&json!(["não", "sim", "talvez"]), &Value::Null)
    );
    m.evento(de(Tipo::Comentario, "ana", "b"), 2_000);
    m.evento(de(Tipo::Comentario, "ana", "a"), 2_100);
    m.evento(de(Tipo::Comentario, "bia", "NAO"), 2_200);
    m.evento(de(Tipo::Comentario, "caio", "2)"), 10_000);
    m.evento(de(Tipo::Comentario, "duda", "oi gente"), 10_000);
    assert_eq!(m.parte_jogo()["respostas"], json!([1, 2, 0]));
    correr_ate(&mut m, 20_000);
    let p = m.parte_jogo();
    assert_eq!((&p["mostra"], &p["certa"]), (&json!(true), &json!(1)));
    assert_eq!(
        (&p["top"][0]["nome"], &p["top"][0]["pontos"]),
        (&json!("ana"), &json!(950))
    );
    correr_ate(&mut m, 26_000);
    assert_eq!(m.parte_jogo()["rodada"], 2);
    correr_ate(&mut m, 100_000);
    let p = m.parte_jogo();
    assert_eq!(
        (&p["fase"], &p["vencedor"]["nome"]),
        (&json!("fim"), &json!("ana"))
    );
    assert_eq!(m.config.contadores[0].valor, 1);
}

#[test]
fn minecraft_so_recebe_o_que_a_pessoa_escreveu() {
    let mut m = com_regras(json!([
        {"id": "mine", "nova": true, "ligada": true, "combo": "fim", "gatilho": {"tipo": "presente"},
         "acoes": [{"tipo": "minecraft",
                    "comando": "/summon zombie\n\nsay {nome} mandou {quantidade}\ngive {jogador} dirt {quantidade}"}]},
    ]));
    let mut e = presente("a", "Rose", 200, 1, true);
    e.nome = "Zé\"}\n/op ze @a {jogador}".into();
    m.evento(e.clone(), 0);
    let linhas = |m: &mut Motor| {
        let saidas = m.saidas().into_iter();
        saidas
            .filter_map(|s| match s {
                Saida::Minecraft(linhas, _) => Some(linhas),
                _ => None,
            })
            .collect::<Vec<_>>()
    };
    assert!(linhas(&mut m).is_empty());
    m.trocar_config("minecraft", json!({"ligado": true, "senha": "segredo"}), 0)
        .unwrap();
    m.trocar_config("minecraft", json!({"ligado": true}), 0)
        .unwrap();
    assert_eq!(m.config.minecraft.senha, "segredo");
    assert!(!m.mensagem_config().contains("segredo"));
    linhas(&mut m);
    e.id = "b".into();
    m.evento(e, 1_000);
    m.tique(2_000);
    let certas = [
        "summon zombie",
        "say Zéop ze a jogador mandou 50",
        "give @p dirt 50",
    ];
    assert_eq!(linhas(&mut m), [certas]);
}

#[test]
fn voicemod_troca_a_voz_e_volta() {
    use crate::voicemod::{Estado, Item, Pedido, Situacao};
    let mut m = Motor::novo(Config::default());
    let voz = |id: &str, pode| Item {
        id: id.into(),
        nome: id.to_uppercase(),
        pode,
        ..Default::default()
    };
    let pedidos = |m: &mut Motor| -> Vec<Pedido> {
        let saidas = m.saidas().into_iter();
        let do_voicemod = |s| match s {
            Saida::Voicemod(p) => Some(p),
            _ => None,
        };
        saidas.filter_map(do_voicemod).collect()
    };
    let robo = json!({"fazer": "voz", "qual": "robo", "volta": 5});
    assert!(m.acao("voicemod_fazer", &robo, 0).is_err());
    m.voicemod_mudou(Situacao {
        estado: Estado::Ligado,
        voz: "nofx".into(),
        vozes: vec![voz("robo", true), voz("bebe", true), voz("pro", false)],
        ..Default::default()
    });
    m.acao("voicemod_fazer", &robo, 1_000).unwrap();
    let bebe = json!({"fazer": "voz", "qual": "bebe", "volta": 5});
    m.acao("voicemod_fazer", &bebe, 2_000).unwrap();
    let ida = [
        Pedido::Voz("robo".into()),
        Pedido::Efeito(true),
        Pedido::Voz("bebe".into()),
        Pedido::Efeito(true),
    ];
    assert_eq!(pedidos(&mut m), ida);
    m.tique(6_500);
    assert!(pedidos(&mut m).is_empty());
    // Antes da primeira não havia efeito: desliga, sem pôr a voz "Clean".
    m.tique(7_000);
    assert_eq!(pedidos(&mut m), [Pedido::Efeito(false)]);
    // Com uma voz já ligada, o presente devolve essa voz.
    let fixa = json!({"fazer": "voz", "qual": "bebe"});
    m.acao("voicemod_fazer", &fixa, 7_100).unwrap();
    m.acao("voicemod_fazer", &robo, 7_200).unwrap();
    pedidos(&mut m);
    m.tique(12_300);
    let volta = [Pedido::Voz("bebe".into()), Pedido::Efeito(true)];
    assert_eq!(pedidos(&mut m), volta);
    let pro = json!({"fazer": "voz", "qual": "pro"});
    let erro = m.acao("voicemod_fazer", &pro, 13_000).unwrap_err();
    assert!(erro.contains("Pro"));
}

#[test]
fn chave_do_voicemod_nao_sai_do_motor() {
    let mut m = Motor::novo(Config::default());
    let chave = json!({"ligado": true, "chave": " segredo-1 "});
    m.trocar_config("voicemod", chave, 0).unwrap();
    m.trocar_config("voicemod", json!({"ligado": false}), 0)
        .unwrap();
    assert_eq!(m.config.voicemod.chave, "segredo-1");
    assert!(!m.mensagem_config().contains("segredo-1"));
    assert!(m.mensagem_config().contains("\"tem_chave\":true"));
}

#[test]
fn zerar_o_de_sempre_guarda_a_data() {
    let mut m = Motor::novo(Config::default());
    m.abriu(5_000);
    m.evento(presente("1", "Rose", 7, 1, true), 6_000);
    assert_eq!(m.tops()["sempre"]["moedas"][0]["valor"], 7);
    assert_eq!(m.tops()["desde"]["sempre"], 5_000);
    m.acao("zerar_periodo", &json!({"periodo": "sempre"}), 9_000)
        .unwrap();
    assert!(m.tops()["sempre"]["moedas"].as_array().unwrap().is_empty());
    assert_eq!(m.tops()["desde"]["sempre"], 9_000);
    assert_eq!(m.tops()["mes"]["moedas"][0]["valor"], 7);
}

#[test]
fn botoes_do_tikfinity_mexem_no_app() {
    let mut m = Motor::novo(Config::default());
    let regras = json!([
        {"id": "a", "nome": "Festa", "nova": true, "ligada": true,
         "gatilho": {"tipo": "seguir"}, "acoes": []},
        {"id": "b", "nome": "Parada", "nova": true, "ligada": false,
         "gatilho": {"tipo": "seguir"}, "acoes": []},
    ]);
    m.trocar_config("regras", regras, 0).unwrap();
    let pedir = |m: &mut Motor, pedido: Value| m.pedido_do_tikfinity(&pedido, 0);
    let cmd = |nome: &str| json!({"event": "cmd", "command": nome});

    let pong = pedir(&mut m, json!({"event": "ping"})).unwrap().unwrap();
    assert_eq!(pong, r#"{"event":"pong"}"#);
    // Só as ações ligadas aparecem para escolher.
    let lista = pedir(&mut m, cmd("get_actions")).unwrap().unwrap();
    let lista: Value = serde_json::from_str(&lista).unwrap();
    let certa = json!({"event": "action_list", "data": [{"id": "a", "name": "Festa"}]});
    assert_eq!(lista, certa);

    let rodar = |id: &str| json!({"event": "cmd", "command": "execute_action", "actionId": id});
    assert!(pedir(&mut m, rodar("a")).is_ok());
    assert!(pedir(&mut m, rodar("b")).is_err());
    assert!(pedir(&mut m, rodar("x")).is_err());

    // Cada chave muda o que o botão mostra, e volta com outro toque.
    for nome in ["actions_toggle", "sounds_toggle", "tts_toggle"] {
        let antes = m.chaves();
        pedir(&mut m, cmd(nome)).unwrap();
        assert_ne!(m.chaves(), antes, "{nome}");
        pedir(&mut m, cmd(nome)).unwrap();
        assert_eq!(m.chaves(), antes, "{nome}");
    }
    assert!(pedir(&mut m, cmd("coinjar_reset")).is_err());
    assert_eq!(pedir(&mut m, json!({"event": "outro"})), Ok(None));
}

#[test]
fn programas_sabem_se_a_live_esta_no_ar() {
    let mut m = Motor::novo(Config::default());
    assert_eq!(m.ao_vivo(), Some(false));
    m.conexao(Estado::AoVivo, "", 0);
    assert_eq!(m.ao_vivo(), Some(true));
    // Uma queda de conexão não é o fim da live.
    m.conexao(Estado::Reconectando, "", 0);
    assert_eq!(m.ao_vivo(), None);
    m.live_acabou(0);
    assert_eq!(m.ao_vivo(), Some(false));
}

#[test]
fn musica_explicita_nao_entra_e_chat_improprio_sai_dos_overlays() {
    use crate::acervo::{Achada, Volta};
    let mut m = comunidade();
    let cliente = "0123456789abcdef0123456789abcdef";
    m.acao("spotify_conectar", &json!({"cliente": cliente}), 0)
        .unwrap();
    m.entrou_no_spotify(cliente.into(), Ok("segredo".into()));
    diz(&mut m, "ana", "!pedir nome normal", 1);
    let id = m.parte_musica()["fila"][0]["id"]
        .as_str()
        .unwrap()
        .to_owned();
    let pesada = Achada {
        explicita: true,
        ..achada("Faixa Pesada", 200)
    };
    m.encomenda_voltou(Volta::Achou(id, Ok(Some(pesada))), 0);
    let parte = m.parte_musica();
    assert_eq!(parte["fila"][0]["motivo"], "música explícita: não entrou");
    assert!(!parte.to_string().contains("Faixa Pesada"));
    assert!(
        m.acao("musica_pedir", &json!({"texto": "porra de musica"}), 0)
            .is_err()
    );

    m.saidas();
    m.evento(de(Tipo::Comentario, "bia", "que p0rra"), 200_000);
    let marcado = m.saidas().into_iter().any(|s| match s {
        Saida::Todos(_, t) => t.contains("\"oculto\":true"),
        _ => false,
    });
    assert!(marcado);
}

/// Alertas ligados, com um overlay onde aparecer e os marcos pedidos.
fn com_marcos(marcos: Value) -> Motor {
    let mut m = comunidade();
    let overlays = json!([{"id": "a", "tipo": "alerta"}]);
    m.config.trocar("overlays", overlays).unwrap();
    let alertas = json!({"ativo": true, "marcos": marcos,
        "eventos": {"curtidas": {"ligado": true, "cena": "x", "cada": 1000, "dura": 5},
                    "seguir": {"ligado": false, "cena": "x", "dura": 5}},
        "combo": {"ligado": true, "marcos": [100, 1000, 10000], "cenas": {"100": "variar", "1000": "cofre"}}});
    m.config.trocar("alertas", alertas).unwrap();
    m
}

fn curtiu(m: &mut Motor, quantas: u32, teste: bool, agora: u64) -> Option<Alerta> {
    let mut e = de(Tipo::Curtidas, "ana", "");
    (e.quantidade, e.teste, e.id) = (quantas, teste, format!("c{agora}"));
    m.fila.atual = None;
    m.evento(e, agora);
    m.fila.atual.clone()
}

fn seguiu(m: &mut Motor, total: u64, agora: u64) -> Option<Alerta> {
    let mut e = de(Tipo::Seguir, &format!("p{agora}"), "");
    e.id = format!("s{agora}");
    e.origem.seguidores_da_conta = total;
    m.fila.atual = None;
    m.evento(e, agora);
    m.fila.atual.clone()
}

#[test]
fn follow_e_curtida_nunca_levam_cena_de_combo() {
    let tudo = json!([100, 1000, 10000, 100_000]);
    let nada = json!({"live": [], "conta": []});
    let lados = json!({"live": tudo, "conta": tudo});
    for (marcos, escopo) in [(&nada, ""), (&lados, "live")] {
        let mut m = com_marcos(json!({"curtidas": marcos, "seguidores": marcos}));
        for (teste, agora) in [(true, 100_000), (false, 200_000)] {
            let a = curtiu(&mut m, 1000, teste, agora).expect("aviso de mil");
            assert_eq!(a.quantidade, 1000);
            assert_eq!(a.opcoes["marcos"], json!([]));
            assert!(a.opcoes.get("cenas").is_none());
            assert_eq!(a.escopo.is_empty(), escopo.is_empty());
        }
    }
    assert_eq!(com_milhar(100_000), "100.000");
    assert_eq!(com_milhar(999), "999");
}

#[test]
fn marco_de_curtidas_toma_o_lugar_do_aviso() {
    let mut m = com_marcos(json!({"curtidas": {"live": [1000]}}));
    m.config.alertas.eventos.curtidas.cada = 100.0;
    let mut curtir = |quantas: u32, teste: bool, agora: u64| {
        let mut e = de(Tipo::Curtidas, "ana", "");
        (e.quantidade, e.teste, e.id) = (quantas, teste, format!("c{agora}"));
        m.evento(e, agora);
        let a = m.fila.atual.as_ref().expect("algo na tela");
        (a.quantidade, a.escopo.clone(), m.fila.espera.len())
    };
    assert_eq!(curtir(800, false, 100_000), (800, String::new(), 0));
    assert_eq!(curtir(100, false, 100_500).2, 1, "o aviso seguinte espera");
    // Tira o aviso da tela e o que esperava, e os próximos não vêm atrás.
    assert_eq!(curtir(100, false, 101_000), (1000, "live".into(), 0));
    assert_eq!(curtir(100, false, 102_000), (1000, "live".into(), 0));
    // Depois da cena, volta ao normal.
    m.tique(120_000);
    m.tique(125_000);
    assert!(m.fila.atual.is_none());
    let a = curtiu(&mut m, 100, false, 130_000).expect("aviso comum");
    assert_eq!((a.quantidade, &*a.escopo), (1200, ""));
    // O teste mostra o mesmo, sem depender de quanto a live já tem.
    let a = curtiu(&mut m, 1000, true, 140_000).expect("marco no teste");
    assert_eq!((a.quantidade, &*a.escopo), (1000, "live"));
}

#[test]
fn de_fabrica_so_tocam_os_marcos_de_dez_e_cem_mil() {
    let mut m = com_marcos(json!({}));
    let a = curtiu(&mut m, 1000, false, 100_000).expect("aviso comum");
    assert_eq!(a.escopo, "");
    let a = curtiu(&mut m, 9000, false, 200_000).expect("dez mil");
    assert_eq!((a.quantidade, &*a.escopo), (10_000, "live"));
    assert_eq!(a.fim, 209_400, "espera a cena acabar");
    assert_eq!(a.texto, "a live chegou a 10.000 curtidas");
    // Outra live conta de novo.
    m.acao("zerar_sessao", &json!({}), 300_000).unwrap();
    let a = curtiu(&mut m, 10_000, false, 400_000).expect("dez mil da live");
    assert_eq!((a.quantidade, &*a.escopo), (10_000, "live"));
}

#[test]
fn seguidor_dez_mil_da_conta_toca_uma_vez_mesmo_com_o_aviso_desligado() {
    let mut m = com_marcos(json!({}));
    assert!(seguiu(&mut m, 9_998, 100_000).is_none());
    assert!(seguiu(&mut m, 9_999, 200_000).is_none());
    let a = seguiu(&mut m, 10_000, 300_000).expect("dez mil");
    assert_eq!((a.quantidade, &*a.escopo, a.tipo), (10_000, "conta", Tipo::Seguir));
    // Alguém deixou de seguir e outro chegou: não repete.
    assert!(seguiu(&mut m, 9_999, 400_000).is_none());
    assert!(seguiu(&mut m, 10_000, 500_000).is_none());
    m.acao("marcos_repetir", &json!({}), 500_000).unwrap();
    assert!(seguiu(&mut m, 9_999, 600_000).is_none());
    assert!(seguiu(&mut m, 10_000, 700_000).is_some());
    // Conta grande vista pela primeira vez não comemora o que já passou.
    let mut m = com_marcos(json!({}));
    assert!(seguiu(&mut m, 50_000, 100_000).is_none());
    // Sem o total do TikTok, segue do número acertado à mão.
    let mut m = com_marcos(json!({}));
    m.conta.seguidores = 9_999;
    assert!(seguiu(&mut m, 0, 100_000).is_some());
}

#[test]
fn marco_da_live_conta_os_da_live_e_o_desligado_nao_toca() {
    let so_live = json!({"seguidores": {"live": [100], "conta": []}});
    let mut m = com_marcos(so_live);
    m.sessao.numeros.seguidores = 98;
    assert!(seguiu(&mut m, 9_999, 100_000).is_none());
    let a = seguiu(&mut m, 10_000, 200_000).expect("cem da live");
    assert_eq!((a.quantidade, &*a.escopo), (100, "live"));
    // Com os alertas desligados, o marco da conta não se gasta.
    let mut m = com_marcos(json!({}));
    m.config.alertas.ativo = false;
    seguiu(&mut m, 9_999, 100_000);
    seguiu(&mut m, 10_000, 200_000);
    assert!(m.conta.tocados.seguidores.is_empty());
}

#[test]
fn marco_toca_no_numero_que_a_pessoa_escolheu() {
    let mut m = com_marcos(json!({
        "seguidores": {"live": [100], "conta": [10000], "numeros": {"100": 5, "10000": 12_000}},
        "curtidas": {"live": [1000, 10000], "numeros": {"1000": 30_000, "10000": 2_500}}}));
    // A animação de 10.000 toca em 2.500 e dura o que ela dura.
    let a = curtiu(&mut m, 2_600, false, 100_000).expect("2.500 curtidas");
    assert_eq!((a.quantidade, &*a.escopo), (2_500, "live"));
    assert_eq!(a.opcoes["degrau"], 10_000);
    assert_eq!(a.fim, 109_400);
    assert_eq!(a.texto, "a live chegou a 2.500 curtidas");
    // O número maior ganha, mesmo com a animação menor.
    m.acao("zerar_sessao", &json!({}), 200_000).unwrap();
    let a = curtiu(&mut m, 30_000, false, 300_000).expect("30.000 curtidas");
    assert_eq!((a.quantidade, &a.opcoes["degrau"]), (30_000, &json!(1_000)));
    // Seguidores: o da conta e o da live têm cada um a sua vez.
    m.sessao.numeros.seguidores = 3;
    assert!(seguiu(&mut m, 9_999, 400_000).is_none());
    let a = seguiu(&mut m, 10_000, 500_000).expect("5 na live");
    assert_eq!((a.quantidade, &*a.escopo), (5, "live"));
    assert!(seguiu(&mut m, 11_999, 600_000).is_none());
    let a = seguiu(&mut m, 12_000, 700_000).expect("12.000 na conta");
    assert_eq!((a.quantidade, &a.opcoes["degrau"], &*a.escopo), (12_000, &json!(10_000), "conta"));
    assert!(m.conta.tocados.seguidores.contains(&12_000));
    m.fila.atual = None;
    let pedido = json!({"tipo": "seguir", "marco": 100, "escopo": "live"});
    m.acao("marcos_testar", &pedido, 800_000).unwrap();
    assert_eq!(m.fila.atual.as_ref().unwrap().quantidade, 5);
}

#[test]
fn testar_marco_mostra_sem_contar() {
    let mut m = com_marcos(json!({}));
    let pedido = json!({"tipo": "seguir", "marco": 100, "escopo": "conta"});
    m.acao("marcos_testar", &pedido, 1_000).unwrap();
    let a = m.fila.atual.clone().expect("teste");
    assert_eq!((a.quantidade, &*a.escopo), (100, "conta"));
    assert_eq!(m.conta.seguidores, 0);
    assert!(m.conta.tocados.seguidores.is_empty());
    let errado = json!({"tipo": "seguir", "marco": 7});
    assert!(m.acao("marcos_testar", &errado, 1_000).is_err());
}

#[test]
fn testar_de_novo_recomeca_sem_fila() {
    let mut m = com_marcos(json!({}));
    let testar = |m: &mut Motor, marco: u32, agora: u64| {
        let pedido = json!({"tipo": "seguir", "marco": marco, "escopo": "live"});
        m.acao("marcos_testar", &pedido, agora).unwrap();
        let a = m.fila.atual.clone().expect("teste");
        (a.id, a.quantidade, a.fim)
    };
    let um = testar(&mut m, 1_000, 1_000);
    let dois = testar(&mut m, 1_000, 2_000);
    assert_ne!(um.0, dois.0);
    assert_eq!(dois.2, um.2 + 1_000);
    assert_eq!(testar(&mut m, 100, 3_000).1, 100);
    assert!(m.fila.espera.is_empty());
}

#[test]
fn variar_sorteia_uma_vez_por_combo_e_o_teste_traz_a_escolha() {
    let mut m = comunidade();
    let alertas = json!({"ativo": true,
        "faixas": [{"de": 1, "ligado": true, "cena": "x", "dura": 5}],
        "combo": {"ligado": true, "marcos": [100], "cenas": {"100": "variar"}}});
    m.config.trocar("alertas", alertas).unwrap();
    let mut cena = |id: &str, escolha: Option<&str>, agora: u64| {
        let mut e = presente(id, "Rose", 100, 1, true);
        e.teste = true;
        e.cenas = escolha.map(|c| [("100".to_owned(), c.to_owned())].into());
        m.fila.atual = None;
        m.evento(e, agora);
        let atual = m.fila.atual.as_ref().expect("alerta");
        atual.opcoes["cenas"]["100"].as_str().unwrap().to_owned()
    };
    let a = cena("um", None, 100_000);
    let b = cena("dois", None, 200_000);
    assert_ne!(a, "variar");
    assert_ne!(a, b);
    assert_eq!(cena("tres", Some("chamas"), 300_000), "chamas");
}

#[test]
fn resumo_do_modo_leve_tem_o_que_a_janela_mostra() {
    let mut m = comunidade();
    m.evento(de(Tipo::Comentario, "ana", "boa noite"), 1_000);
    m.evento(de(Tipo::Comentario, "bia", "que p0rra"), 2_000);
    m.evento(presente("c", "Rose", 3, 1, true), 3_000);
    let r = m.resumo_leve(80_000);
    assert_eq!(r.chat.len(), 1, "o impróprio não aparece");
    assert_eq!(r.presentes[0].que, "3× Rosa");
    assert_eq!(r.agradecer.len(), 1);
    assert!(!r.muda);
    m.acao("calar", &json!({}), 4_000).unwrap();
    assert!(m.resumo_leve(80_000).muda);
    // Música esperando aprovação: aparece, e some quando aprovada.
    let musica = json!({"ligado": true, "aprovar": true, "max_pessoa": 3});
    m.config.trocar("musica", musica).unwrap();
    let pedido = json!({"texto": "tempo perdido"});
    m.acao("musica_pedir", &pedido, 5_000).unwrap();
    if let Some(p) = m.resumo_leve(80_000).pedidos.first().cloned() {
        assert_eq!(p.titulo, "tempo perdido");
        let id = p.id;
        m.acao("musica_aprovar", &json!({"id": id}), 6_000).unwrap();
        assert!(m.resumo_leve(80_000).pedidos.is_empty());
    }
    m.evento(de(Tipo::Comentario, "caio", "!pedir legiao urbana"), 70_000);
    let p = m.resumo_leve(80_000).pedidos.first().cloned().expect("pedido do chat");
    let (id, texto, quem) = (p.id, p.titulo, p.quem);
    assert_eq!((texto.as_str(), quem.as_str()), ("legiao urbana", "caio"));
    m.acao("musica_tirar", &json!({"id": id}), 71_000).unwrap();
    assert!(m.resumo_leve(80_000).pedidos.is_empty());
}

#[test]
fn alerta_com_som_do_voicemod_toca_la_uma_vez() {
    use crate::voicemod::{Estado, Item, Pedido, Situacao};
    let mut m = motor();
    let regras = json!([{"id": "r", "nome": "r", "ligada": true, "gatilho": {"tipo": "presente"},
        "acoes": [{"tipo": "som", "som": "vm:buzina", "volume": 80}]}]);
    m.config.trocar("regras", regras).unwrap();
    let pedido = Saida::Voicemod(Pedido::Som("buzina".into(), true));
    // Fechado: segue sem som e sem erro.
    m.evento(presente("a", "Rose", 1, 1, true), 0);
    assert!(!m.saidas().contains(&pedido));
    m.voicemod_mudou(Situacao {
        estado: Estado::Ligado,
        sons: vec![Item {
            id: "buzina".into(),
            pode: true,
            ..Default::default()
        }],
        ..Default::default()
    });
    m.evento(presente("b", "Rose", 1, 1, true), 10_000);
    let saidas = m.saidas();
    assert_eq!(
        saidas.iter().filter(|s| **s == pedido).count(),
        1,
        "{saidas:?}"
    );
    assert!(!saidas.iter().any(|s| matches!(s, Saida::Audio(_))));
}

#[test]
fn clicar_de_novo_na_voz_tira_o_efeito() {
    use crate::voicemod::{Estado, Item, Pedido, Situacao};
    let mut m = motor();
    m.voicemod_mudou(Situacao {
        estado: Estado::Ligado,
        vozes: vec![Item {
            id: "robo".into(),
            pode: true,
            ..Default::default()
        }],
        voz: "nofx".into(),
        ..Default::default()
    });
    let clique = json!({"fazer": "voz", "qual": "robo"});
    m.acao("voicemod_fazer", &clique, 0).unwrap();
    m.saidas();
    m.acao("voicemod_fazer", &clique, 10).unwrap();
    let saidas = m.saidas();
    assert!(saidas.contains(&Saida::Voicemod(Pedido::Efeito(false))));
    assert!(!saidas.iter().any(|s| matches!(s, Saida::Voicemod(Pedido::Voz(_)))));
    // E dá para pôr de volta.
    m.acao("voicemod_fazer", &clique, 20).unwrap();
    assert!(
        m.saidas()
            .contains(&Saida::Voicemod(Pedido::Voz("robo".into())))
    );
}

#[test]
fn configuracao_antiga_continua_sem_as_cenas_do_combo() {
    let antiga = json!({"presentes": true, "marcos": [100.0]});
    let combo: crate::config::Combo = serde_json::from_value(antiga).unwrap();
    assert!(serde_json::to_value(&combo).unwrap().get("cenas").is_none());
}

#[test]
fn live_nova_zera_a_contagem_por_padrao() {
    let mut m = motor();
    m.sala("um", 1_000);
    m.evento(presente("a", "Rosa", 5, 10, true), 2_000);
    m.sala("um", 3_000);
    assert_eq!(m.sessao.numeros_vistos().moedas, 50, "reconectar não zera");
    m.sala("dois", 4_000);
    assert_eq!(m.sessao.numeros_vistos().moedas, 0);
    assert!(m.sessao.maior_visto().is_none());
    assert!(m.sessao.presentes_vistos().is_empty());
}

#[test]
fn sem_zerar_a_contagem_segue_e_o_resumo_fica_so_com_a_live() {
    let mut m = motor();
    let mut local = serde_json::to_value(&m.config.local).unwrap();
    local["zerar_a_cada_live"] = json!(false);
    m.trocar_config("local", local.clone(), 0).unwrap();
    m.sala("um", 1_000);
    m.evento(presente("a", "Rosa", 5, 10, true), 2_000);
    m.sala("dois", 3_000);
    m.evento(presente("b", "Rosa", 1, 10, true), 4_000);
    assert_eq!(m.sessao.numeros_vistos().moedas, 60);
    assert_eq!(m.sessao.numeros.moedas, 10);
    assert_eq!(m.sessao.moedas_vistas().top[0].valor, 60);
    assert_eq!(m.sessao.presentes_vistos()["Rosa"].quantidade, 6);
    assert_eq!(m.sessao.maior_visto().unwrap().moedas, 50);
    let lives = m.todas_as_lives();
    assert_eq!((lives[0].numeros.moedas, lives[1].numeros.moedas), (50, 10));
    // Voltar a zerar tira da tela o que era das lives anteriores.
    local["zerar_a_cada_live"] = json!(true);
    m.trocar_config("local", local, 5_000).unwrap();
    assert_eq!(m.sessao.numeros_vistos().moedas, 10);
}

#[test]
fn comando_e_acao_so_para_fas_do_nivel_escolhido() {
    let mut m = comunidade();
    let grupos = json!({"clube": true, "nivel": 5, "moderadores": false});
    let comando = json!([{"id": "b", "ligado": true, "palavra": "!buzina", "faz": "resposta",
        "resposta": "fonfon", "quem": "escolhidos", "grupos": grupos}]);
    m.config.trocar("comandos", comando).unwrap();
    let regra = json!([{"id": "n", "ligada": true, "nova": true, "quem": "escolhidos",
        "grupos": grupos, "gatilho": {"tipo": "comentario", "como": "contem", "texto": "festa"},
        "acoes": [{"tipo": "voz", "texto": "viva {nome}"}]}]);
    m.config.trocar("regras", regra).unwrap();
    let escreve = |m: &mut Motor, texto: &str, clube: u32, hora: u64| {
        let mut e = de(Tipo::Comentario, "ana", texto);
        e.clube = clube;
        m.saidas();
        m.evento(e, hora);
    };
    escreve(&mut m, "!buzina", 4, 100_000);
    assert!(respostas(&mut m).is_empty());
    escreve(&mut m, "!buzina", 5, 200_000);
    assert_eq!(respostas(&mut m), ["fonfon"]);
    escreve(&mut m, "festa", 0, 300_000);
    assert!(falas(&mut m).is_empty());
    escreve(&mut m, "festa", 9, 400_000);
    assert_eq!(falas(&mut m), ["viva ana"]);
}

#[test]
fn escolhidos_vale_ser_de_um_grupo() {
    let grupos = crate::config::Grupos {
        moderadores: false,
        clube: true,
        nivel: 5,
        pessoas: vec!["@Leo".into()],
        ..Default::default()
    };
    let m = motor();
    let mut e = crate::evento::Evento::default();
    let pode = |e: &crate::evento::Evento| m.pode(crate::config::Quem::Escolhidos, &grupos, e);
    e.clube = 4;
    e.origem.moderador = true;
    assert!(!pode(&e));
    e.clube = 5;
    assert!(pode(&e));
    (e.clube, e.origem.arroba) = (0, "leo".into());
    assert!(pode(&e));
}

#[test]
fn marco_de_um_milhao_conta_e_entra_ligado_uma_vez() {
    let mut m = motor();
    m.config.trocar("alertas", json!({"ativo": true})).unwrap();
    assert!(seguiu(&mut m, 999_998, 1_000).is_none_or(|a| a.escopo.is_empty()));
    let a = seguiu(&mut m, 1_000_000, 50_000).expect("marco");
    assert_eq!((a.quantidade, a.escopo.as_str()), (1_000_000, "conta"));
    assert!(a.texto.contains("1.000.000"), "{}", a.texto);
    // Quem vem da 4.26 ganha o novo só onde o de 100.000 estava ligado.
    let antiga = json!({"alertas": {"marcos": {
        "seguidores": {"live": [100], "conta": [10_000, 100_000]}, "curtidas": {"live": []},
    }}});
    let c: crate::config::Config = serde_json::from_value(antiga.clone()).unwrap();
    let mut c = c.atualizar();
    let ligados = |c: &crate::config::Config| {
        let m = &c.alertas.marcos;
        (m.seguidores.live.clone(), m.seguidores.conta.clone(), m.curtidas.live.clone())
    };
    assert_eq!(ligados(&c), (vec![100], vec![10_000, 100_000, 1_000_000], vec![]));
    // Desligado no painel, continua desligado ao reabrir.
    let mut nova = json!(c.alertas);
    nova["marcos"]["seguidores"]["conta"] = json!([10_000, 100_000]);
    c.trocar("alertas", nova).unwrap();
    let c: crate::config::Config = serde_json::from_value(json!(c)).unwrap();
    assert_eq!(ligados(&c.atualizar()).1, [10_000, 100_000]);
}

#[test]
fn modo_leve_solta_e_controla_o_que_esta_no_ar() {
    let mut m = comunidade();
    let overlays = json!([{"id": "m1", "tipo": "maratona", "nome": "Maratona"}]);
    m.config.trocar("overlays", overlays).unwrap();
    let de_agora = |m: &Motor, id: &str| {
        m.resumo_leve(5_000).soltas.into_iter().find(|s| s.id == id).expect("está na lista")
    };
    for id in ["batalha", "leilao", "maratona"] {
        let antes = de_agora(&m, id);
        assert!(antes.no_ar.is_none(), "{id}");
        let (_, acao, dados) = &antes.escolhas[0];
        m.acao(acao, dados, 4_000).unwrap();
        let depois = de_agora(&m, id);
        assert!(depois.no_ar.is_some(), "{id}");
        assert!(depois.escolhas.iter().all(|e| e.1 != *acao), "{id} traz os controles");
    }
    let maratona = de_agora(&m, "maratona");
    let (_, acao, dados) = maratona.escolhas.iter().find(|e| e.0.starts_with("Dobro")).unwrap();
    m.acao(acao, dados, 4_000).unwrap();
    assert!(de_agora(&m, "maratona").escolhas.iter().any(|e| e.0 == "Tirar o dobro"));
    for (_, acao, dados) in &de_agora(&m, "jogo").escolhas[1..2] {
        m.acao(acao, dados, 4_000).unwrap();
    }
    assert!(de_agora(&m, "jogo").no_ar.unwrap().starts_with("Corrida"));
    let largada = de_agora(&m, "jogo").escolhas[0].1;
    assert_eq!(largada, "jogo_comecar");
    // O olho de cada overlay.
    let antes = m.resumo_leve(5_000).overlays[0].clone();
    m.acao("overlay_tela", &json!({"id": antes.0}), 4_000).unwrap();
    assert_eq!(m.resumo_leve(5_000).overlays[0].2, !antes.2);
    assert!(m.acao("overlay_tela", &json!({"id": "nada"}), 4_000).is_err());
}

fn rosas(m: &mut Motor, quem: &str, id: &str, quantas: u32, agora: u64) {
    let mut e = de(Tipo::Presente, quem, "");
    (e.id, e.presente, e.quantidade, e.moedas) =
        (id.into(), "Rose".into(), quantas, quantas.into());
    m.evento(e, agora);
}

fn com_combo(combo: Value) -> Motor {
    let mut m = com_marcos(json!({}));
    let alertas = json!({"ativo": true, "combo": combo,
        "faixas": [{"de": 1, "cena": "toque", "dura": 3}]});
    m.config.trocar("alertas", alertas).unwrap();
    m
}

#[test]
fn combo_toca_no_numero_que_a_pessoa_escolheu() {
    let mut m = com_combo(json!({"ligado": true, "marcos": [100, 1000, 10000],
        "numeros": {"10000": 3000}, "cenas": {"10000": "variar"}, "meta": {"marcos": []}}));
    rosas(&mut m, "ana", "c", 2_999, 100_000);
    rosas(&mut m, "ana", "c", 3_000, 200_000);
    let a = m.fila.atual.clone().expect("combo de 3.000");
    assert_eq!(a.opcoes["numeros"], json!({"10000": 3000.0}));
    assert!(a.protegido >= 211_000, "a cena de 10.000 toca em 3.000");
    let mut m = com_combo(json!({"ligado": true, "marcos": [10000],
        "numeros": {"10000": 3000}, "cenas": {"10000": "variar"}, "meta": {"marcos": []}}));
    rosas(&mut m, "ana", "c", 3_000, 100_000);
    let a = m.fila.atual.clone().expect("combo de 3.000");
    assert_ne!(a.opcoes["cenas"]["10000"], "variar");
}

#[test]
fn meta_da_live_soma_todo_mundo_e_mostra_quem_completou() {
    let mut m = com_combo(json!({"ligado": true, "marcos": [],
        "meta": {"marcos": [10000, 100000], "numeros": {"10000": 50},
                 "cenas": {"10000": "eclipse", "100000": "drones"}}}));
    rosas(&mut m, "ana", "a", 30, 100_000);
    assert_eq!(m.fila.atual.as_ref().unwrap().escopo, "");
    rosas(&mut m, "bia", "b", 25, 101_000);
    assert_eq!(m.fila.atual.as_ref().unwrap().combo, "a", "o presente da tela continua");
    let a = m.fila.cima.clone().expect("meta");
    assert_eq!((&*a.escopo, &*a.nome, a.quantidade), ("meta", "bia", 50));
    assert_eq!(a.opcoes["marcos"], json!([10000.0]));
    assert_eq!(a.texto, "completou 50 presentes na live");
    assert_eq!(a.fim, 112_000, "só a cena, sem tempo a mais");
    assert_eq!(m.fila.espera.len(), 1, "o presente dela vem depois");
    // Uma vez por live, mesmo com a contagem seguindo.
    m.fila.limpar(130_000);
    (m.fila.atual, m.fila.cima) = (None, None);
    rosas(&mut m, "ana", "d", 80, 140_000);
    assert_eq!(m.fila.atual.as_ref().unwrap().escopo, "");
    m.acao("zerar_sessao", &json!({}), 300_000).unwrap();
    m.fila.atual = None;
    rosas(&mut m, "ana", "e", 60, 400_000);
    assert_eq!(m.fila.atual.as_ref().unwrap().escopo, "meta");
}

#[test]
fn meta_com_dragao_avisa_a_pagina_quando_esta_perto() {
    for (cena, avisa) in [("guardiao", true), ("eclipse", false)] {
        let mut m = com_combo(json!({"ligado": false, "marcos": [],
            "meta": {"marcos": [10000], "numeros": {"10000": 100}, "cenas": {"10000": cena}}}));
        rosas(&mut m, "ana", "a", 20, 100_000);
        let aquece = |m: &Motor| m.fila.atual.as_ref().unwrap().opcoes["aquece"] == "dragao";
        assert!(!aquece(&m), "ainda longe");
        m.fila.atual = None;
        rosas(&mut m, "bia", "b", 40, 200_000);
        assert_eq!(aquece(&m), avisa);
    }
}

#[test]
fn meta_da_live_espera_a_cena_do_combo_e_teste_nao_soma() {
    let mut m = com_combo(json!({"ligado": true, "marcos": [100],
        "meta": {"marcos": [10000], "numeros": {"10000": 105}}}));
    let mut e = de(Tipo::Presente, "ana", "");
    (e.id, e.presente, e.quantidade, e.moedas, e.teste) = ("t".into(), "Rose".into(), 500, 500, true);
    m.evento(e, 50_000);
    assert_eq!(m.sessao.numeros.presentes, 0);
    m.fila.atual = None;
    m.fila.espera.clear();
    rosas(&mut m, "ana", "c", 100, 100_000);
    rosas(&mut m, "bia", "b", 5, 101_000);
    assert_eq!(m.fila.atual.as_ref().unwrap().combo, "c", "não corta o combo");
    assert_eq!(m.fila.espera[0].escopo, "meta");
}

#[test]
fn fila_de_milhares_guarda_todos_e_mostra_so_o_comeco() {
    let mut m = motor();
    m.config.alertas.fila.max = 3_000.0;
    m.ajustar_fila();
    let mut chegou = std::time::Instant::now();
    for i in 0..3_001 {
        let mut e = presente(&format!("p{i}"), "Rose", 1, 1, true);
        e.usuario = format!("u{i}");
        m.evento(e, 1_000);
        m.saidas();
    }
    assert_eq!(m.fila.espera.len(), 3_000);
    let v = m.parte(Parte::Fila, 1_000);
    assert_eq!(v["total"], 3_000);
    assert_eq!(v["espera"].as_array().unwrap().len(), FILA_A_MOSTRA);
    eprintln!("3001 alertas em {:?}", chegou.elapsed());
    chegou = std::time::Instant::now();
    m.fila.limpar(1_000);
    assert!(m.fila.espera.is_empty(), "{:?}", chegou.elapsed());
}

#[test]
fn janela_do_modo_leve_conta_a_live_inteira() {
    let mut m = motor();
    m.config.usuario = "ana".into();
    let mut contador = crate::config::Contador::default();
    (contador.id, contador.nome, contador.valor) = ("k".into(), "Mortes".into(), 4);
    let outro = crate::config::Contador { id: "o".into(), ..contador.clone() };
    m.config.contadores = vec![contador, outro];
    let e = Evento {
        tipo: Tipo::Presente,
        id: "p1".into(),
        nome: "Bia".into(),
        usuario: "bia".into(),
        presente: "Rose".into(),
        quantidade: 3,
        moedas: 3,
        r#final: true,
        ..Default::default()
    };
    m.evento(e, 1_000);
    let v = m.janela_leve(1_000);
    assert_eq!((&v["conexao"]["usuario"], &v["moedas"]), (&json!("ana"), &json!(3)));
    assert_eq!((&v["presentes"][0]["nome"], &v["presentes"][0]["que"]), (&json!("Bia"), &json!("3× Rosa")));
    assert_eq!(v["agradecer"][0]["que"], "3× Rosa");
    assert_eq!(v["soltas"].as_array().unwrap().len(), 7);
    assert_eq!(v["obs"], Value::Null);

    // Excluir um contador dá para desfazer, no mesmo lugar e com o valor.
    m.acao("contador_apagar", &json!({"id": "k"}), 2_000).unwrap();
    assert_eq!(m.janela_leve(2_000)["contadores"].as_array().unwrap().len(), 1);
    m.acao("contador_voltar", &Value::Null, 3_000).unwrap();
    let v = m.janela_leve(3_000);
    assert_eq!((&v["contadores"][0]["id"], &v["contadores"][0]["valor"]), (&json!("k"), &json!(4)));
    m.acao("contador_voltar", &Value::Null, 4_000).unwrap();
    assert_eq!(m.config.contadores.len(), 2, "só volta uma vez");
}

fn pix(id: &str, nome: &str, centavos: u64, texto: &str) -> Evento {
    let mut e = de(Tipo::Pix, nome, texto);
    e.id = format!("pix-{id}");
    e.origem.centavos = centavos;
    e.origem.dinheiro = "BRL".into();
    e
}

fn com_livepix() -> Motor {
    let mut m = motor();
    let mut alertas = json!(m.config.alertas);
    alertas["ativo"] = json!(true);
    alertas["faixas"] = json!([{"de": 1, "cena": "toque", "dura": 4, "texto": "mandou"}]);
    m.config.trocar("alertas", alertas).unwrap();
    m.livepix.estado = crate::livepix::Estado::Ligado;
    m.livepix.completo = true;
    m
}

#[test]
fn pix_nao_corta_o_presente_da_tela() {
    let mut m = com_livepix();
    m.evento(presente("p", "Rose", 1, 1, true), 1_000);
    m.evento(pix("1", "Bia", 500_000, ""), 1_200);
    m.tique(1_300);
    assert_eq!(m.fila.atual.as_ref().unwrap().nome, "Ana");
    let mut agora = 1_300;
    while m.fila.atual.as_ref().is_none_or(|a| a.nome != "Bia") {
        agora += 100;
        assert!(agora < 12_000, "o Pix não apareceu");
        m.tique(agora);
    }
    assert!(agora > 4_000, "o presente saiu cedo: {agora}");
}

#[test]
fn valor_simbolo_e_voz_do_pix_sao_escolhas_separadas() {
    let mut m = com_livepix();
    let valor = |m: &mut Motor, id: &str| {
        let mut e = pix(id, "Bia R$", 1_050, "toma R$ 10");
        m.arrumar_pix(&mut e);
        (e.nome, e.valor, e.texto)
    };
    let (nome, v, texto) = valor(&mut m, "1");
    assert_eq!((&*nome, &*v), ("Bia", "10,50"));
    assert!(!texto.contains('$'));
    m.config.livepix.mostra_simbolo = true;
    assert_eq!(valor(&mut m, "2").1, "R$ 10,50");
    m.config.livepix.mostra_valor = false;
    assert_eq!(valor(&mut m, "3").1, "");
}

#[test]
fn pix_conta_onde_a_pessoa_deixou_e_o_teste_nao_conta() {
    let mut m = com_livepix();
    m.evento(pix("1", "Bia", 1_000, ""), 1_000);
    assert_eq!((m.sessao.numeros.pix, m.sessao.numeros.moedas), (1_000, 100));
    m.config.livepix.nas_metas = false;
    m.evento(pix("2", "Bia", 1_000, ""), 2_000);
    assert_eq!((m.sessao.numeros.pix, m.sessao.numeros.moedas), (2_000, 100));
    let mut teste = pix("3", "Bia", 1_000, "");
    teste.teste = true;
    m.evento(teste, 3_000);
    assert_eq!(m.sessao.numeros.pix, 2_000);
}

#[test]
fn acao_do_pix_respeita_o_valor_e_o_que_chegou() {
    let mut m = com_livepix();
    let regras = json!([
        {"id": "a", "nova": true, "ligada": true, "gatilho": {"tipo": "pix", "min": 20},
         "acoes": [{"tipo": "livepix", "fazer": "pular"}]},
        {"id": "b", "nova": true, "ligada": true, "gatilho": {"tipo": "pix", "de": "recompensa"},
         "acoes": [{"tipo": "livepix", "fazer": "repetir"}]},
    ]);
    m.config.trocar("regras", regras).unwrap();
    let pedidos = |m: &mut Motor| {
        m.saidas()
            .into_iter()
            .filter_map(|s| match s {
                Saida::Livepix(p) => Some(p),
                _ => None,
            })
            .collect::<Vec<_>>()
    };
    use crate::livepix::Pedido;
    m.evento(pix("1", "Bia", 1_999, ""), 1_000);
    m.tique(1_100);
    assert!(pedidos(&mut m).is_empty());
    m.evento(pix("2", "Bia", 2_000, ""), 2_000);
    m.tique(2_100);
    assert!(pedidos(&mut m) == [Pedido::Pular]);
    let mut r = pix("3", "Leo", 0, "VIP");
    r.origem.pix = crate::livepix::De::Recompensa;
    m.evento(r, 3_000);
    m.tique(3_100);
    assert!(pedidos(&mut m) == [Pedido::Repetir]);
}

#[test]
fn a_tela_e_a_voz_do_pix_dizem_o_que_a_pessoa_escreveu() {
    let mut m = com_livepix();
    let c = json!({"nome": "carinho", "mostra_mensagem": true, "fala_valor": true, "voz": "Voz B",
        "renovou": "faz {meses} meses com {pix}"});
    m.config.trocar("livepix", c).unwrap();
    let mut e = pix("1", "Bia", 1_050, "boa live");
    m.arrumar_pix(&mut e);
    assert_eq!(e.presente, "carinho");
    let (_, tela) = m.tela_do_pix(&e).unwrap();
    assert_eq!(m.preencher(&tela.texto, &e), "mandou um carinho");
    m.config.trocar("alertas", json!({"ativo": true})).unwrap();
    assert_eq!(m.recado_do_pix(&e, &tela.texto).0, "boa live");
    assert_eq!(m.recado_do_pix(&e, "{comentario}").0, "");
    assert_eq!(
        m.fala_do_pix("Obrigado {nome} pelo {pix}", e.clone()),
        "Obrigado Bia pelo carinho de 10 e 50"
    );
    m.config.livepix.fala_nome = false;
    for (frase, fica) in [
        ("Obrigado {nome} pelo Pix", "Obrigado pelo Pix de 10 e 50"),
        ("Valeu, {nome}!", "Valeu de 10 e 50!"),
        ("{nome} mandou um Pix", "Alguém mandou um Pix de 10 e 50"),
        ("{nome}, valeu", "valeu de 10 e 50"),
    ] {
        assert_eq!(m.fala_do_pix(frase, e.clone()), fica);
    }
    m.config.livepix.fala_nome = true;
    let mut com_taxa = e.clone();
    com_taxa.origem.cobriu_taxa = true;
    assert_eq!(
        m.fala_do_pix("Valeu {nome}. {comentario}", com_taxa.clone()),
        "Valeu Bia de 10 e 50, e ainda cobriu a taxa"
    );
    m.config.livepix.fala_mensagem = true;
    assert_eq!(
        m.fala_do_pix("Valeu {nome}", com_taxa.clone()),
        "Valeu Bia de 10 e 50, e ainda cobriu a taxa. boa live"
    );
    (m.config.livepix.fala_mensagem, m.config.livepix.fala_taxa) = (false, false);
    assert_eq!(m.fala_do_pix("Valeu {nome}", com_taxa), "Valeu Bia de 10 e 50");
    e.origem.pix = crate::livepix::De::Renovou;
    e.quantidade = 4;
    e.texto.clear();
    let (_, tela) = m.tela_do_pix(&e).unwrap();
    assert_eq!(m.preencher(&tela.texto, &e), "faz 4 meses com carinho");
    assert!(m.fala_do_pix("x", e).starts_with("Obrigado Bia pela assinatura"));
    // A voz escolhida para o Pix vale só para ele.
    m.config.voz.ativo = true;
    m.evento(pix("2", "Bia", 1_000, ""), 1_000);
    let vozes: Vec<_> = m
        .saidas()
        .into_iter()
        .filter_map(|s| match s {
            Saida::Falar(f) => Some(f.jeito.voz),
            _ => None,
        })
        .collect();
    assert_eq!(vozes, ["Voz B"]);
}

#[test]
fn o_nome_do_site_nao_vai_para_a_live() {
    let mut m = com_livepix();
    let mut e = pix("1", "live.pix da Bia", 1_000, "peguei no Live Pix");
    m.arrumar_pix(&mut e);
    assert_eq!((&*e.nome, &*e.texto), ("Alguém", ""));
    // Quem ficou com os textos de fábrica da 4.64 recebe os novos.
    let mut alertas = json!(m.config.alertas);
    alertas["eventos"]["pix_assinatura"]["texto"] = json!("assinou pelo LivePix");
    alertas["eventos"]["pix"]["texto"] = json!("deu um presente");
    m.config.trocar("alertas", alertas).unwrap();
    let t = &m.config.alertas.eventos;
    assert_eq!((&*t.pix_assinatura.texto, &*t.pix.texto), ("virou assinante", "deu um presente"));
}

#[test]
fn quem_vem_da_4_64_passa_a_ver_a_mensagem_do_pix_uma_vez() {
    let mut c = crate::config::Config::default();
    c.livepix = serde_json::from_value(json!({"mostra_mensagem": false, "por_real": 7.0})).unwrap();
    c.livepix.versao = 0;
    c = c.atualizar();
    assert!(c.livepix.mostra_mensagem);
    assert_eq!(c.livepix.por_real, 7.0);
    c.livepix.mostra_mensagem = false;
    c = c.atualizar();
    assert!(!c.livepix.mostra_mensagem, "a escolha da pessoa fica");
}

#[test]
fn a_meta_de_pix_so_leva_o_simbolo_quando_ele_esta_ligado() {
    let mut m = Motor::novo(Config::default());
    let metas = json!([{"id": "p", "conta": "pix", "alvo": 200}, {"id": "m", "conta": "moedas", "alvo": 200}]);
    m.trocar_config("metas", metas, 0).unwrap();
    assert!(m.metas()[0].get("antes").is_none());
    m.trocar_config("livepix", json!({"mostra_simbolo": true}), 0).unwrap();
    assert_eq!(m.metas()[0]["antes"], "R$ ");
    assert!(m.metas()[1].get("antes").is_none());
}

#[test]
fn programa_novo_espera_e_a_escolha_fica_guardada() {
    let mut m = Motor::novo(Config::default());
    let quem = |chave: &str| crate::config::Conhecido {
        chave: chave.into(),
        ..Default::default()
    };
    let aprova = |m: &Motor, chave: &str| m.config.tikfinity.aprova(chave);
    // Conectou, entrou: perguntar é escolha da pessoa.
    assert_eq!(aprova(&m, "a"), Some(true));
    m.config.tikfinity.automatico = false;
    assert_eq!(aprova(&m, "a"), None);
    m.decidir_programa(quem("a"), Some(true), 0);
    m.decidir_programa(quem("b"), Some(false), 0);
    assert!(m.salvar_config);
    // O painel manda só as chaves de ligar: as listas não se perdem.
    let liga = json!({"ligado": true, "automatico": true, "aprovados": [], "bloqueados": []});
    m.trocar_config("tikfinity", liga, 0).unwrap();
    assert_eq!((aprova(&m, "a"), aprova(&m, "b")), (Some(true), Some(false)));
    // Sozinho entra quem é novo, e até quem o Windows não disse quem é.
    assert_eq!((aprova(&m, "c"), aprova(&m, "")), (Some(true), Some(true)));
    m.decidir_programa(quem("b"), None, 0);
    m.trocar_config("tikfinity", json!({"ligado": true, "automatico": false}), 0).unwrap();
    assert_eq!((aprova(&m, "b"), aprova(&m, "")), (None, None));
}

#[test]
fn programa_guarda_o_nome_da_pessoa_e_cada_script_e_um() {
    let mut m = Motor::novo(Config::default());
    let quem = |chave: &str| crate::config::Conhecido {
        chave: chave.into(),
        ..Default::default()
    };
    m.config.tikfinity.automatico = false;
    m.decidir_programa(quem("node.exe#a"), Some(true), 0);
    let aprova = |m: &Motor, chave: &str| m.config.tikfinity.aprova(chave);
    // A resposta antiga, dada ao Node inteiro, ainda vale.
    assert_eq!(aprova(&m, "node.exe#a~1"), Some(true));
    m.decidir_programa(quem("node.exe#a~1"), Some(true), 0);
    assert_eq!((aprova(&m, "node.exe#a~1"), aprova(&m, "node.exe#a~2")), (Some(true), None));
    m.apelidar_programa("node.exe#a~1", "  BlazeRush ", 0).unwrap();
    assert!(m.apelidar_programa("outro", "x", 0).is_err());
    assert!(m.apelidar_programa("", "x", 0).is_err());
    let guardados = &m.config.tikfinity.aprovados;
    assert_eq!((guardados.len(), guardados[0].apelido.as_str()), (1, "BlazeRush"));
    // Bloquear o Node inteiro bloqueia os scripts, menos o que tem resposta própria.
    m.decidir_programa(quem("node.exe#a"), Some(false), 0);
    assert_eq!((aprova(&m, "node.exe#a~1"), aprova(&m, "node.exe#a~2")), (Some(true), Some(false)));
}

#[test]
fn sem_alertas_de_presente_o_resto_continua() {
    let mut m = motor();
    m.evento(presente("a", "Rose", 5, 1, true), 0);
    assert!(m.fila.atual.is_some());
    // Cada botão tira só a sua parte.
    m.acao("sem_presentes", &Value::Null, 5).unwrap();
    let a = m.fila.atual.clone().unwrap();
    assert!(a.so_som && !a.saindo && a.som != "nenhum");
    m.acao("sem_presentes", &Value::Null, 6).unwrap();
    m.acao("sem_som_presentes", &Value::Null, 7).unwrap();
    let a = m.fila.atual.clone().unwrap();
    assert!(!a.so_som && !a.saindo && a.som == "nenhum");
    m.acao("sem_presentes", &Value::Null, 10).unwrap();
    assert!(m.fila.atual.as_ref().is_none_or(|a| a.saindo));
    m.tique(1_000);
    m.saidas.clear();
    m.evento(presente("b", "Rose", 5, 1, true), 2_000);
    assert!(m.fila.atual.is_none() && m.fila.espera.is_empty());
    assert_eq!(sons(&mut m), 0);
    assert_eq!(m.sessao.numeros.presentes, 10);
    m.acao("sem_presentes", &Value::Null, 3_000).unwrap();
    m.evento(presente("c", "Rose", 5, 1, true), 4_000);
    assert!(m.fila.atual.is_some());
}

#[test]
fn play_da_maratona_traz_o_overlay_escondido_de_volta() {
    let mut m = motor();
    let o = json!([{"id": "m", "tipo": "maratona", "nome": "M", "na_tela": false}]);
    m.trocar_config("overlays", o, 0).unwrap();
    m.config.maratona.inicial = 60;
    m.acao("maratona_iniciar", &Value::Null, 0).unwrap();
    assert!(m.config.overlays[0].na_tela);
    m.acao("maratona_finalizar", &Value::Null, 20_000).unwrap();
    m.acao("maratona_iniciar", &json!({"continua": true}), 50_000).unwrap();
    assert_eq!(m.parte_maratona(50_000)["fora"], false);
    assert_eq!(m.resta_da_maratona(50_000), 40_000);
}

// ---- batalha sem parar, tabela de vitórias e Reset ou Salvar ----

fn mandou(quem: &str, id: &str, moedas: u64) -> Evento {
    Evento {
        usuario: quem.into(),
        nome: quem.into(),
        ..presente(id, "Hat", 1, moedas, true)
    }
}

/// Nome e vitórias da tabela, da maior para a menor.
fn tabela(m: &Motor) -> Vec<(String, u64)> {
    let v = m.parte_batalha_gente();
    let uma = |c: &Value| (c["nome"].as_str().unwrap().to_owned(), c["vitorias"].as_u64().unwrap());
    v["vitorias"].as_array().unwrap().iter().map(uma).collect()
}

#[test]
fn batalha_sem_parar_emenda_as_rodadas_e_cada_uma_vale_uma_vitoria() {
    let mut m = motor();
    m.config.batalha.rodadas = 0;
    m.config.batalha.segundos = 60;
    m.acao("batalha", &Value::Null, 0).unwrap();
    m.evento(mandou("a", "1", 50), 1_000);
    m.evento(mandou("b", "2", 20), 1_000);
    m.tique(60_000);
    let v = m.parte_batalha(60_000);
    assert_eq!((v["ativa"].clone(), v["proxima"].clone()), (json!(false), json!(66_000)));
    assert_eq!((v["vencedor"].clone(), v["campeao"].clone()), (json!(0), Value::Null));
    assert_eq!((v["sem_parar"].clone(), v["times"][0]["total"].clone()), (json!(true), json!(1)));
    assert_eq!(m.historico.back().unwrap().texto, "a venceu");
    // Seis rodadas depois ela continua, sem campeão nem fim.
    let mut agora = 66_000;
    for i in 0..6 {
        m.tique(agora);
        m.evento(mandou("b", &format!("r{i}"), 5), agora + 1);
        agora += 60_000;
        m.tique(agora);
        agora = m.dinamicas.batalha.proxima.unwrap();
    }
    assert_eq!(tabela(&m), [("b".to_owned(), 6), ("a".to_owned(), 1)]);
    // Rodada vazia não avisa ninguém nem dá vitória.
    m.tique(agora);
    let avisos = m.historico.len();
    m.tique(agora + 60_000);
    assert_eq!((m.historico.len(), tabela(&m)[0].1), (avisos, 6));
    // Encerrar na pausa entre duas só cancela a próxima.
    m.acao("batalha_fim", &Value::Null, agora + 60_001).unwrap();
    assert!(m.dinamicas.batalha.proxima.is_none());
    assert_eq!(tabela(&m)[0].1, 6);
    assert!(m.acao("batalha_seguir", &Value::Null, agora + 60_002).is_err());
}

#[test]
fn batalha_sem_tempo_pausa_anula_e_segue_na_mao() {
    let mut m = motor();
    m.config.batalha.rodadas = 0;
    m.config.batalha.segundos = 0;
    m.config.batalha.dobro = 30;
    m.acao("batalha", &Value::Null, 0).unwrap();
    let v = m.parte_batalha(0);
    assert_eq!(
        (v["sem_tempo"].clone(), v["fim"].clone(), v["em_dobro"].clone()),
        (json!(true), json!(0), json!(false))
    );
    assert_eq!(m.proximo_das_dinamicas(), None);
    m.tique(90_000_000);
    assert!(m.acao("batalha_tempo", &json!({"segundos": 30}), 90_000_000).is_err());
    m.evento(mandou("a", "1", 10), 90_000_001);
    // Parada, o que chega não conta.
    m.acao("batalha_pausar", &Value::Null, 90_000_002).unwrap();
    m.evento(mandou("b", "2", 99), 90_000_003);
    m.acao("batalha_pausar", &Value::Null, 90_000_004).unwrap();
    m.evento(mandou("b", "3", 7), 90_000_005);
    let v = m.parte_batalha(90_000_005);
    assert_eq!((v["times"][0]["pontos"].clone(), v["times"][1]["pontos"].clone()), (json!(10), json!(7)));
    assert_eq!(m.parte_batalha_gente()["rodada"][1]["nome"], "b");
    // Anulada, recomeça com o mesmo número e sem o que foi mandado.
    m.acao("batalha_anular", &Value::Null, 90_000_006).unwrap();
    let v = m.parte_batalha(90_000_006);
    assert_eq!((v["rodada"].clone(), v["destaque"].clone()), (json!(1), Value::Null));
    assert_eq!(tabela(&m), []);
    m.evento(mandou("b", "4", 3), 90_000_007);
    m.acao("batalha_seguir", &Value::Null, 90_000_008).unwrap();
    assert_eq!(m.dinamicas.batalha.fim, 90_000_008);
    assert_eq!(m.dinamicas.batalha.proxima, Some(90_006_008));
    assert_eq!(tabela(&m), [("b".to_owned(), 1)]);
    // Chamar de novo na espera começa já.
    m.acao("batalha_seguir", &Value::Null, 90_000_009).unwrap();
    assert_eq!(m.parte_batalha(90_000_009)["rodada"], 2);
}

#[test]
fn batalha_pausada_guarda_o_tempo_que_faltava() {
    let mut m = motor();
    m.config.batalha.segundos = 60;
    m.config.batalha.dobro = 10;
    assert!(m.acao("batalha_pausar", &Value::Null, 0).is_err());
    m.acao("batalha", &Value::Null, 0).unwrap();
    m.acao("batalha_pausar", &Value::Null, 40_000).unwrap();
    m.tique(500_000);
    let v = m.parte_batalha(500_000);
    assert_eq!(
        (v["ativa"].clone(), v["pausada"].clone(), v["em_dobro"].clone()),
        (json!(true), json!(40_000), json!(false))
    );
    m.acao("batalha_pausar", &Value::Null, 500_000).unwrap();
    assert_eq!(m.dinamicas.batalha.fim, 520_000);
    m.tique(520_000);
    assert_eq!(m.parte_batalha(520_000)["ativa"], false);
}

#[test]
fn vitoria_se_desfaz_se_corrige_e_segue_para_a_proxima_live() {
    let mut m = motor();
    m.config.batalha.rodadas = 3;
    m.config.batalha.segundos = 0;
    m.sala("um", 0);
    m.acao("batalha", &Value::Null, 0).unwrap();
    for i in 0..2 {
        m.evento(mandou("a", &i.to_string(), 5), 1);
        m.acao("batalha_seguir", &Value::Null, 2).unwrap();
        m.tique(10_000);
    }
    // Melhor de três: duas rodadas, uma batalha, uma vitória na tabela.
    assert_eq!(m.parte_batalha(10_000)["campeao"], 0);
    assert_eq!((tabela(&m), m.sessao.vitorias.get("a")), (vec![("a".to_owned(), 1)], Some(&1)));
    m.acao("batalha_desfazer", &Value::Null, 10_001).unwrap();
    assert_eq!((tabela(&m)[0].1, m.sessao.vitorias.get("a")), (0, Some(&0)));
    assert_eq!(m.parte_batalha(10_001)["times"][0]["vitorias_agora"], 1);
    m.acao("batalha_desfazer", &Value::Null, 10_002).unwrap();
    assert!(m.acao("batalha_desfazer", &Value::Null, 10_003).is_err());
    // Posta pelo @, a pessoa vira ela mesma quando manda um presente.
    m.acao("batalha_vitoria", &json!({"usuario": "@Bia.Live", "vitorias": 4}), 0).unwrap();
    assert_eq!(tabela(&m)[0], ("Bia.Live".to_owned(), 4));
    assert!(m.acao("batalha_vitoria", &json!({"usuario": "@", "vitorias": 1}), 0).is_err());
    m.acao("batalha", &Value::Null, 20_000).unwrap();
    let mut bia = mandou("77", "b", 5);
    bia.origem.arroba = "bia.live".into();
    m.evento(bia, 20_001);
    assert_eq!(m.parte_batalha(20_001)["times"][0]["total"], 4);
    m.sala("dois", 30_000);
    assert_eq!(tabela(&m)[0], ("77".to_owned(), 4));
    m.acao("batalha_vitoria_tirar", &json!({"usuario": "77"}), 0).unwrap();
    assert_eq!(tabela(&m).len(), 1);
    let antes = json!({"lista": [{"usuario": "x", "nome": "X", "valor": 2}, {"nome": "sem id"}]});
    m.acao("batalha_zerar", &Value::Null, 30_001).unwrap();
    assert_eq!(tabela(&m), []);
    m.acao("batalha_vitorias", &antes, 30_002).unwrap();
    assert_eq!(tabela(&m), [("X".to_owned(), 2)]);
    m.config.batalha.zera = true;
    m.sala("tres", 40_000);
    assert_eq!(tabela(&m), []);
}

#[test]
fn reset_ou_salvar_so_conta_com_o_overlay_e_avisa_o_desfecho() {
    let mut m = motor();
    let quem = |nome: &str, id: &str, qual: &str, quantos| Evento {
        usuario: nome.into(),
        nome: nome.into(),
        ..presente(id, qual, quantos, 1, true)
    };
    m.evento(quem("a", "0", "Rose", 1), 0);
    assert_eq!(m.parte_salvar()["fase"], "parado");
    let overlay = json!([{"id": "s", "tipo": "salvar"}]);
    m.trocar_config("overlays", overlay, 0).unwrap();
    m.evento(quem("a", "1", "Rose", 2), 1_000);
    let v = m.parte_salvar();
    assert_eq!(
        (v["fase"].clone(), v["faltam"].clone(), v["fim"].clone()),
        (json!("contando"), json!(2), json!(61_000))
    );
    assert_eq!(v["pediu"]["nome"], "a");
    m.evento(quem("b", "2", "Finger Heart", 3), 2_000);
    let v = m.parte_salvar();
    assert_eq!((v["fase"].clone(), v["guardados"].clone()), (json!("salvo"), json!(1)));
    let saiu = m.historico.iter().rfind(|e| e.tipo == Tipo::Salvar).unwrap();
    assert_eq!(saiu.nome, "b");
    assert_eq!(saiu.resultado.as_ref().unwrap().indice, 1);
    assert_eq!(m.sessao.guardados, 1);
    // O guardado segura um, e o outro corre até zerar.
    m.evento(quem("c", "3", "Rose", 2), 10_000);
    assert_eq!(m.parte_salvar()["faltam"], 1);
    m.acao("salvar_pausar", &Value::Null, 20_000).unwrap();
    m.tique(200_000);
    m.acao("salvar_pausar", &Value::Null, 200_000).unwrap();
    m.tique(250_000);
    assert_eq!(m.parte_salvar()["fase"], "zerou");
    assert_eq!(m.historico.back().unwrap().resultado.as_ref().unwrap().indice, 0);
    assert!(m.acao("salvar_tempo", &json!({"segundos": 5}), 250_001).is_err());
    m.tique(256_000);
    assert_eq!(m.parte_salvar()["fase"], "parado");
    // As teclas fazem o mesmo que os presentes.
    m.acao("salvar_reset", &Value::Null, 300_000).unwrap();
    m.acao("salvar_salva", &Value::Null, 300_001).unwrap();
    assert_eq!(m.parte_salvar()["fase"], "salvo");
}

// ---- zerar um overlay e o que segue de uma live para outra ----

/// Um presente só, de alguém, que vale tantas moedas.
fn de_alguem(id: &str, quem: &str, moedas: u64) -> Evento {
    Evento {
        nome: quem.into(),
        usuario: quem.to_lowercase(),
        ..presente(id, "Rosa", 1, moedas, true)
    }
}

#[test]
fn zerar_um_overlay_nao_apaga_a_live() {
    let mut m = motor();
    let overlays = json!([
        {"id": "r", "tipo": "ranking"}, {"id": "s", "tipo": "ranking", "opcoes": {"periodo": "semana"}},
        {"id": "p", "tipo": "placar", "opcoes": {"valor": 3, "pontosRival": 5}},
        {"id": "n", "tipo": "numeros"}, {"id": "melhor", "tipo": "melhorpresente"},
    ]);
    m.trocar_config("overlays", overlays, 0).unwrap();
    m.sala("1", 0);
    m.evento(de_alguem("a", "Ana", 50), 1_000);
    let zerar = |m: &mut Motor, id: &str| m.acao("overlay_zerar", &json!({"id": id}), 2_000);
    zerar(&mut m, "r").unwrap();
    assert!(m.sessao.moedas_vistas().top.is_empty(), "o ranking recomeça");
    assert_eq!(m.sessao.numeros_vistos().moedas, 50, "o total da live fica");
    assert_eq!(m.sessao.resumo().top_moedas[0].valor, 50, "e o resumo também");
    assert!(m.sessao.maior_visto().is_some(), "o maior presente é outro overlay");
    m.evento(de_alguem("b", "Bia", 20), 3_000);
    m.evento(de_alguem("c", "Ana", 5), 3_000);
    let top = m.sessao.moedas_vistas().into_owned().top;
    assert_eq!((top[0].valor, top[1].valor), (20, 5));
    assert_eq!(m.sessao.resumo().top_moedas[0].valor, 55);

    zerar(&mut m, "melhor").unwrap();
    assert!(m.sessao.maior_visto().is_none());
    m.evento(de_alguem("d", "Bia", 10), 4_000);
    assert_eq!(m.sessao.maior_visto().unwrap().moedas, 10);

    zerar(&mut m, "n").unwrap();
    assert_eq!(m.sessao.zerados["n"].numeros.moedas, 85, "a página desconta o que já tinha");
    zerar(&mut m, "p").unwrap();
    let placar = m.config.overlays.iter().find(|o| o.id == "p").unwrap();
    assert_eq!((&placar.opcoes["valor"], &placar.opcoes["pontosRival"]), (&json!(0), &json!(0)));
    assert!(zerar(&mut m, "s").is_err(), "a semana não se perde por uma tecla");
    assert!(zerar(&mut m, "nenhum").is_err());
}

#[test]
fn so_o_que_a_pessoa_escolhe_segue_para_a_outra_live() {
    use crate::config::Assunto;
    let mut m = motor();
    m.sala("1", 0);
    m.evento(de_alguem("a", "Ana", 50), 1_000);
    m.sessao.numeros.seguidores = 7;
    let so = m.sessao.so_o_que_segue(&[Assunto::Seguidores]);
    assert_eq!((so.numeros.seguidores, so.numeros.moedas), (7, 0));
    assert!(so.por_presente.is_empty());
    let so = m.sessao.so_o_que_segue(&[Assunto::Presentes]);
    assert_eq!((so.numeros.moedas, so.numeros.seguidores), (50, 0));
    assert_eq!(so.por_presente.len(), 1);
    // Só as metas seguem: elas contam tudo, e os números da tela recomeçam.
    let metas = m.sessao.das_metas();
    m.sessao = Default::default();
    m.sessao.antes_da_meta = Some(metas);
    m.evento(de_alguem("b", "Bia", 10), 2_000);
    assert_eq!(m.sessao.numeros_da_meta().moedas, 60);
    assert_eq!(m.sessao.numeros_vistos().moedas, 10);
}

// ---- murais ----

#[test]
fn mural_guarda_quem_subiu_e_atravessa_a_queda_da_live() {
    let mut m = motor();
    let subiu = |tipo, quem: &str, antes, nivel| Evento {
        tipo,
        nome: quem.into(),
        usuario: quem.to_lowercase(),
        antes,
        clube: if tipo == Tipo::Clube { nivel } else { 0 },
        doador: if tipo == Tipo::Doador { nivel } else { 0 },
        ..Default::default()
    };
    m.sessao.subiu(&subiu(Tipo::Clube, "Ana", 4, 5), 1_000);
    m.sessao.subiu(&subiu(Tipo::Clube, "Bia", 11, 12), 2_000);
    m.sessao.subiu(&subiu(Tipo::Clube, "Ana", 5, 6), 3_000);
    m.sessao.subiu(&subiu(Tipo::Doador, "Ana", 19, 20), 4_000);
    let mural = m.sessao.mural();
    let clube = mural["clube"].as_array().unwrap();
    let nomes: Vec<_> = clube.iter().map(|p| &p["nome"]).collect();
    assert_eq!(nomes, ["Bia", "Ana"], "do maior para o menor, cada um uma vez");
    assert_eq!((&clube[1]["antes"], &clube[1]["nivel"]), (&json!(4), &json!(6)));
    assert_eq!(mural["doador"][0]["nivel"], 20);
    assert!(clube[0].get("usuario").is_none(), "o @ não vai para a tela");

    // Combo que cresce fica numa linha só, e presente pequeno não entra.
    let grande = |id: &str, moedas| Evento { id: id.into(), moedas, hora: 5_000, ..Default::default() };
    assert!(!m.sessao.guardar_grande(&grande("x", 50)));
    assert!(m.sessao.guardar_grande(&grande("x", 150)));
    assert!(m.sessao.guardar_grande(&grande("x", 200)));
    assert_eq!(m.sessao.grandes.len(), 1);
    assert_eq!(m.sessao.grandes[0].moedas, 200);

    let (subiram, grandes) = m.sessao.clone().de_hoje(3_600_000);
    assert_eq!((subiram.len(), grandes.len()), (3, 1), "a live caiu e voltou");
    let (subiram, grandes) = m.sessao.de_hoje(13 * 3_600_000);
    assert_eq!((subiram.len(), grandes.len()), (0, 0), "outro dia");
}

// ---- ajustes pequenos ----

#[test]
fn tirar_tempo_para_no_minimo_da_maratona() {
    let mut m = motor();
    let maratona = json!({"inicial": 600, "por_moeda": 1.0, "minimo": 300});
    m.trocar_config("maratona", maratona, 0).unwrap();
    m.trocar_config("overlays", json!([{"id": "m", "tipo": "maratona"}]), 0).unwrap();
    m.acao("maratona_iniciar", &json!({}), 0).unwrap();
    let e = de(Tipo::Presente, "ana", "");
    m.somar_tempo(&e, -900, false, 0);
    assert_eq!(m.resta_da_maratona(0), 300_000, "não passa do piso");
    // O tempo que corre passa do piso; tirar mais não devolve nada.
    m.somar_tempo(&e, -60, false, 100_000);
    assert_eq!(m.resta_da_maratona(100_000), 200_000);
    m.somar_tempo(&e, 30, false, 100_000);
    assert_eq!(m.resta_da_maratona(100_000), 230_000);
}

#[test]
fn acao_de_quem_sobe_como_doador() {
    let acao = |id: &str, nivel| {
        json!({"id": id, "nome": id, "gatilho": {"tipo": "doador", "nivel": nivel},
               "acoes": [{"tipo": "voz", "texto": "{nome} chegou ao {nivel}"}]})
    };
    let m = com_regras(json!([acao("qualquer", 0), acao("vinte", 20)]));
    let sobe = |antes, doador| Evento { antes, doador, ..de(Tipo::Doador, "ana", "") };
    let servem = |e: &Evento| -> Vec<&str> {
        let regras = m.config.regras.iter().filter(|r| combina(&r.gatilho, e));
        regras.map(|r| r.id.as_str()).collect()
    };
    assert_eq!(servem(&sobe(18, 19)), ["qualquer"]);
    assert_eq!(servem(&sobe(19, 20)), ["qualquer", "vinte"]);
    assert_eq!(servem(&sobe(17, 23)), ["qualquer", "vinte"], "pulou níveis");
    assert_eq!(servem(&sobe(20, 21)), ["qualquer"]);
}

#[test]
fn quem_pediu_pula_a_sua_e_a_anterior_volta() {
    use crate::acervo::Volta;
    let mut m = comunidade();
    m.config.musica.abre = crate::config::AbreMusica::Youtube;
    m.config.musica.pular_pedidas = false;
    for c in m.config.comandos.iter_mut().filter(|c| c.faz == crate::config::Faz::Pular) {
        (c.quem, c.espera, c.espera_pessoa) = (Quem::Moderadores, 0, 0);
    }
    m.acao("youtube_chave", &json!({"chave": "abc"}), 0).unwrap();
    for (i, (quem, titulo)) in [("ana", "Um"), ("bia", "Dois"), ("caio", "Três")].iter().enumerate() {
        diz(&mut m, quem, &format!("!pedir {titulo}"), i as u64 + 1);
        let id = m.parte_musica()["fila"][i]["id"].as_str().unwrap().to_owned();
        m.encomenda_voltou(Volta::Achou(id, Ok(Some(achada(titulo, 200)))), 0);
    }
    m.tocador_aberto(true, 0);
    let agora = |m: &Motor| m.parte_musica()["agora"]["titulo"].as_str().unwrap_or("").to_owned();
    assert_eq!(agora(&m), "Um");
    assert!(m.acao("musica_anterior", &json!({}), 1).is_err(), "é a primeira");
    m.acao("musica_proxima", &json!({}), 1).unwrap();
    assert_eq!(agora(&m), "Dois");
    m.acao("musica_anterior", &json!({}), 2).unwrap();
    assert_eq!(agora(&m), "Um");
    m.acao("musica_proxima", &json!({}), 3).unwrap();
    assert_eq!(agora(&m), "Dois", "segue dali, sem pular a que já tinha saído da fila");
    let vez = m.parte_musica()["youtube"]["vez"].clone();
    m.acao("musica_repetir", &json!({}), 4).unwrap();
    assert_eq!(agora(&m), "Dois");
    assert_ne!(m.parte_musica()["youtube"]["vez"], vez, "a página carrega de novo");

    // O comando é só de moderador, e a que toca é da bia.
    diz(&mut m, "bia", "!pular", 10);
    assert_eq!(agora(&m), "Dois");
    m.config.musica.pular_a_sua = true;
    diz(&mut m, "ana", "!pular", 11);
    assert_eq!(agora(&m), "Dois", "não é dela");
    diz(&mut m, "bia", "!pular", 12);
    assert_eq!(agora(&m), "Três");
}

#[test]
fn o_sinal_dos_comandos_troca_de_uma_vez() {
    let mut m = comunidade();
    let palavras = |m: &Motor| -> Vec<String> {
        m.config.comandos.iter().flat_map(|c| c.palavras().cloned()).collect()
    };
    let antes = palavras(&m);
    assert!(antes.iter().all(|p| p.starts_with('!')));
    m.acao("comandos_sinal", &json!({"sinal": "/"}), 0).unwrap();
    assert!(palavras(&m).iter().all(|p| p.starts_with('/')));
    m.acao("comandos_sinal", &json!({"sinal": ""}), 0).unwrap();
    assert!(palavras(&m).iter().all(|p| !p.starts_with(['/', '!'])));
    assert!(m.acao("comandos_sinal", &json!({"sinal": "abc"}), 0).is_err());
    m.acao("comandos_sinal", &json!({"sinal": "!"}), 0).unwrap();
    assert_eq!(palavras(&m), antes);
}

#[test]
fn o_historico_da_voz_guarda_o_que_foi_lido() {
    let mut m = motor();
    m.config.voz.chat = Quem::Todos;
    m.evento(de(Tipo::Comentario, "ana", "oi gente"), 1_000);
    let fala = m.saidas().into_iter().find_map(|s| match s {
        Saida::Falar(f) => Some(f),
        _ => None,
    });
    assert_eq!(m.falas.lidas(), json!([]), "ainda não tocou");
    m.fala_pronta(fala.unwrap().id, 900, 2_000);
    let lidas = m.falas.lidas();
    assert_eq!((&lidas[0]["nome"], &lidas[0]["hora"]), (&json!("ana"), &json!(2_000)));
    m.acao("falas_lidas_limpar", &json!({}), 3_000).unwrap();
    assert_eq!(m.falas.lidas(), json!([]));
}

#[test]
fn presente_cadastrado_na_mao_nao_repete() {
    let mut c = Config::default();
    let dois = json!([{"nome": " Dragão ", "moedas": 500}, {"nome": "dragão", "moedas": 1}]);
    assert!(c.trocar("presentes_meus", dois).is_err());
    c.trocar("presentes_meus", json!([{"nome": " Dragão ", "moedas": 500}])).unwrap();
    assert_eq!(c.presentes_meus[0].nome, "Dragão");
    assert!(c.trocar("presentes_meus", json!([{"nome": " "}])).is_err());
}

#[test]
fn o_que_reveza_leva_os_outros_dentro() {
    let mut m = motor();
    let overlays = json!([
        {"id": "meta-1", "tipo": "meta", "na_tela": false},
        {"id": "ranking-1", "tipo": "ranking", "na_tela": false},
        {"id": "revezar-2", "tipo": "revezar", "na_tela": false},
        {"id": "revezar-1", "tipo": "revezar",
         "opcoes": {"quais": ["ranking-1", "sumiu", "revezar-2", "meta-1", "ranking-1"]}},
    ]);
    m.trocar_config("overlays", overlays, 0).unwrap();
    let todos = m.config.overlays.clone();
    let nomes: Vec<&str> = todos[3].dentro(&todos).iter().map(|o| o.id.as_str()).collect();
    assert_eq!(nomes, ["ranking-1", "meta-1"]);
    let pagina = todos[3].para_a_pagina(&todos);
    assert_eq!(pagina["dentro"][0]["id"], "ranking-1");
    // Quem não reveza vai como sempre foi.
    assert_eq!(todos[0].para_a_pagina(&todos), json!(todos[0]));

    // Uma ação esconde só o de dentro, e ele não aparece solto no link único.
    let esconder = |fazer: &str| json!({"tipo": "overlay", "overlay": "meta-1", "fazer": fazer});
    let regra = |fazer: &str| {
        json!([{"id": "r", "nova": true, "ligada": true, "gatilho": {"tipo": "seguir"},
                "acoes": [esconder(fazer)]}])
    };
    m.trocar_config("regras", regra("esconde"), 0).unwrap();
    m.evento(de(Tipo::Seguir, "ana", ""), 1_000);
    assert!(m.escondido("meta-1"));
    assert!(!m.no_link_unico(&m.config.overlays[0].clone()));
    m.trocar_config("regras", regra("mostra"), 0).unwrap();
    m.evento(de(Tipo::Seguir, "bia", ""), 2_000);
    assert!(!m.escondido("meta-1"));
    assert!(!m.no_link_unico(&m.config.overlays[0].clone()));
}

#[test]
fn perfil_geral_vale_junto_com_o_do_jogo() {
    let mut m = Motor::novo(Config::default());
    let acao = |id: &str, pontos: i64| {
        json!({"id": id, "nova": true, "ligada": true, "gatilho": {"tipo": "seguir"},
               "acoes": [{"tipo": "contador", "contador": "c", "quanto": pontos}]})
    };
    let conta = json!([{"id": "c", "nome": "Conta"}]);
    m.trocar_config("contadores", conta.clone(), 0).unwrap();
    m.trocar_config("regras", json!([acao("boas", 1), acao("jogo", 10)]), 0).unwrap();
    m.perfil("duplicar", None, "Outro", 0).unwrap();
    m.perfil("usar", Some(0), "", 0).unwrap();
    let geral = json!({"campo": "regras", "id": "boas", "geral": true});
    m.acao("mudar_de_perfil", &geral, 0).unwrap();
    let ids = |l: &[Regra]| l.iter().map(|r| r.id.clone()).collect::<Vec<_>>();
    assert_eq!(ids(&m.config.regras), ["jogo"]);
    assert_eq!(ids(&m.config.geral.regras), ["boas"]);
    // A cópia igual saiu do outro perfil, para não tocar duas vezes nem ficar velha.
    assert_eq!(m.config.perfis[1].config["regras"].as_array().unwrap().len(), 1);
    let valor = |m: &Motor| m.config.contadores[0].valor;
    m.evento(de(Tipo::Seguir, "ana", ""), 1_000);
    assert_eq!(valor(&m), 11);

    // Num perfil novo, sem ação nenhuma, a geral continua.
    m.perfil("novo", None, "Vazio", 0).unwrap();
    m.trocar_config("contadores", conta, 0).unwrap();
    assert!(m.config.regras.iter().all(|r| !r.nova));
    let antes = valor(&m);
    m.evento(de(Tipo::Seguir, "bia", ""), 2_000);
    assert_eq!(valor(&m), antes + 1);
    // Um perfil pode ter a sua versão, que vale no lugar da geral.
    m.trocar_config("regras", json!([acao("boas", 5)]), 0).unwrap();
    m.evento(de(Tipo::Seguir, "caio", ""), 3_000);
    assert_eq!(valor(&m), antes + 6);
    // Desligado, só o perfil vale.
    m.trocar_config("regras", json!([]), 0).unwrap();
    m.trocar_config("geral", json!({"ligado": false, "regras": [acao("boas", 1)]}), 0).unwrap();
    m.evento(de(Tipo::Seguir, "duda", ""), 4_000);
    assert_eq!(valor(&m), antes + 6);
}

#[test]
fn comando_geral_responde_em_qualquer_perfil() {
    let mut m = Motor::novo(Config::default());
    let comando = |id: &str, resposta: &str| {
        json!({"id": id, "palavra": "!discord", "faz": "resposta", "responde": "tela", "resposta": resposta})
    };
    m.trocar_config("comandos", json!([]), 0).unwrap();
    m.trocar_config("geral", json!({"comandos": [comando("g", "geral")]}), 0).unwrap();
    let qual = |m: &Motor| {
        let mut l = m.config.todos_os_comandos();
        l.find(|c| c.palavra == "!discord").map(|c| c.resposta.clone())
    };
    assert_eq!(qual(&m).unwrap(), "geral");
    assert!(m.comando_do_chat(&de(Tipo::Comentario, "ana", "!discord"), 1_000));
    m.trocar_config("comandos", json!([comando("p", "do perfil")]), 0).unwrap();
    assert_eq!(qual(&m).unwrap(), "do perfil");
    m.acao("comandos_sinal", &json!({"sinal": "."}), 0).unwrap();
    assert_eq!(m.config.geral.comandos[0].palavra, ".discord");
    // Quem vem de uma versão antiga começa com o geral vazio e ligado.
    let velha: Config = serde_json::from_value(json!({"usuario": "x"})).unwrap();
    assert!(velha.geral.ligado && velha.geral.regras.is_empty());
}

#[test]
fn meta_pelo_total_da_conta_escolhe_o_proximo_redondo() {
    let mut m = Motor::novo(Config::default());
    let meta = json!([{"id": "t", "nome": "Seguidores", "conta": "seguidores_total",
                       "modo": "redondo", "passo": 0}]);
    m.trocar_config("metas", meta, 0).unwrap();
    assert_eq!(m.metas()[0]["sem_total"], true);
    let segue = |m: &mut Motor, quem: &str, total: u64, hora: u64| {
        let mut e = de(Tipo::Seguir, quem, "");
        e.origem.seguidores_da_conta = total;
        m.evento(e, hora);
    };
    let batidas = |m: &Motor| m.sessao.resumo().metas.len();
    // O primeiro total que chega já vinha de antes: nada de festa.
    segue(&mut m, "ana", 9_998, 1_000);
    let v = m.metas()[0].clone();
    assert_eq!((&v["valor"], &v["alvo_agora"], &v["de"]), (&json!(9_998), &json!(10_000), &json!(9_500)));
    assert_eq!(batidas(&m), 0);
    segue(&mut m, "bia", 10_000, 2_000);
    assert_eq!((m.metas()[0]["alvo_agora"].as_u64(), batidas(&m)), (Some(11_000), 1));
    // Alguém saiu e outro entrou: o mesmo número não comemora de novo.
    segue(&mut m, "caio", 9_999, 3_000);
    segue(&mut m, "duda", 10_001, 4_000);
    assert_eq!(batidas(&m), 1);
    // Outra live: o total continua.
    m.sala("outra", 5_000);
    assert_eq!(m.metas()[0]["valor"], 10_001);
    assert!(m.acao("zerar_meta", &json!({"id": "t"}), 0).is_err());
    m.acao("seguidores_da_conta", &json!({"total": 23_400}), 6_000).unwrap();
    assert_eq!((m.metas()[0]["alvo_agora"].as_u64(), batidas(&m)), (Some(25_000), 0));
}
