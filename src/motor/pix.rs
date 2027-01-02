//! O que chega do LivePix: Pix, assinatura e recompensa.

use serde_json::{Value, json};

use super::{Motor, Parte, Saida, Tipo};
use crate::config::{Acao, DePix, Gatilho, NoLivepix, Tela, TipoMeta};
use crate::evento::Evento;
use crate::falas::{improprio, limpar_texto};
use crate::livepix::{De, Estado, Pedido, Situacao};

const IMAGEM: &str = "/pix.svg";
const MAX_RECADO: usize = 240;
/// Um Pix de valor absurdo não estoura as contas nem para a fila.
const MAX_PONTOS: f64 = 100_000_000.0;

/// "10", "10,50" ou "1.250", do jeito que se escreve aqui.
fn escrito(centavos: u64) -> String {
    let inteiro = (centavos / 100).to_string();
    let mut texto = String::new();
    for (i, c) in inteiro.chars().enumerate() {
        if i > 0 && (inteiro.len() - i).is_multiple_of(3) {
            texto.push('.');
        }
        texto.push(c);
    }
    match centavos % 100 {
        0 => texto,
        resto => format!("{texto},{resto:02}"),
    }
}

/// O contrário, para o teste do painel: "10,50" são 1050 centavos.
fn centavos_de(texto: &str) -> u64 {
    let numeros: String = texto
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == ',')
        .collect();
    let valor: f64 = numeros.replacen(',', ".", 1).parse().unwrap_or_default();
    (valor * 100.0).round().clamp(0.0, 1e12) as u64
}

/// O símbolo escrito à mão no texto da pessoa também sai quando ele está desligado.
fn sem_simbolo(texto: &str) -> String {
    let mut limpo = texto.to_owned();
    for simbolo in ["R$", "r$", "R $", "r $"] {
        limpo = limpo.replace(simbolo, " ");
    }
    limpo.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// O nome do site no texto de quem doa, mesmo com espaço ou ponto no meio.
fn cita_o_site(texto: &str) -> bool {
    let letras = texto.chars().filter(|c| c.is_alphanumeric());
    let junto: String = letras.flat_map(char::to_lowercase).collect();
    junto.contains("livepix")
}

fn tem_link(texto: &str) -> bool {
    let texto = texto.to_lowercase();
    texto.contains("http") || texto.contains("www.")
}

fn sem_a_mensagem(texto: &str) -> String {
    let texto = texto.replace(": {comentario}", "").replace(". {comentario}", "");
    texto.replace("{comentario}", "").trim().to_owned()
}

impl Motor {
    pub(super) fn nome_do_pix(&self) -> String {
        match self.config.livepix.nome.trim() {
            "" => "Pix".into(),
            nome => nome.to_owned(),
        }
    }

    pub fn livepix_mudou(&mut self, situacao: Situacao) {
        self.livepix = situacao;
        self.sujar(Parte::Livepix);
    }

    pub fn livepix_recusou(&mut self, erro: &str) {
        let aviso = json!({"t": "aviso", "v": format!("LivePix: {erro}")});
        self.saidas.push(Saida::Painel(aviso.to_string()));
    }

    /// O que as regras e os alertas da pessoa precisam que o app leia de lá.
    pub fn livepix_vigia(&self) -> (bool, bool) {
        let regra = |quais: &[DePix]| {
            let mut ligadas = self.config.todas_as_regras().filter(|r| r.ligada);
            ligadas.any(|r| matches!(&r.gatilho, Gatilho::Pix { de, .. } if quais.contains(de)))
        };
        let alertas = &self.config.alertas;
        let tela = alertas.ativo && alertas.eventos.pix_assinatura.ligado;
        (
            tela || regra(&[DePix::Assinatura, DePix::Tudo]),
            regra(&[DePix::Recompensa]),
        )
    }

    /// O dinheiro como aparece na tela; vazio com o valor desligado.
    fn valor_na_tela(&self, e: &Evento) -> String {
        let c = &self.config.livepix;
        if !c.mostra_valor || e.origem.centavos == 0 {
            return String::new();
        }
        let valor = escrito(e.origem.centavos);
        match e.origem.dinheiro.as_str() {
            _ if !c.mostra_simbolo => valor,
            "" | "BRL" => format!("R$ {valor}"),
            outro => format!("{outro} {valor}"),
        }
    }

    /// O dinheiro como a voz diz. Sem o símbolo na tela, ela também não diz "reais".
    pub(super) fn valor_falado(&self, e: &Evento) -> String {
        let c = &self.config.livepix;
        if !c.fala_valor || e.origem.centavos == 0 {
            return String::new();
        }
        let (inteiro, resto) = (e.origem.centavos / 100, e.origem.centavos % 100);
        if !c.mostra_simbolo || !matches!(e.origem.dinheiro.as_str(), "" | "BRL") {
            return match resto {
                0 => inteiro.to_string(),
                _ => format!("{inteiro} e {resto:02}"),
            };
        }
        let reais = if inteiro == 1 { "real" } else { "reais" };
        let centavos = if resto == 1 { "centavo" } else { "centavos" };
        match (inteiro, resto) {
            (_, 0) => format!("{inteiro} {reais}"),
            (0, _) => format!("{resto} {centavos}"),
            _ => format!("{inteiro} {reais} e {resto} {centavos}"),
        }
    }

    /// A mensagem que vai à tela, e quantos segundos ela pede para ser lida.
    pub(super) fn recado_do_pix(&self, e: &Evento, texto: &str) -> (String, f64) {
        let mostra = e.tipo == Tipo::Pix && self.config.livepix.mostra_mensagem;
        if !mostra || e.texto.is_empty() {
            return (String::new(), 0.0);
        }
        let recado: String = e.texto.chars().take(MAX_RECADO).collect();
        let leitura = (3.0 + recado.chars().count() as f64 / 15.0).min(15.0);
        // Quem pôs a mensagem no meio do texto não a quer duas vezes.
        match texto.contains("{comentario}") {
            true => (String::new(), leitura),
            false => (recado, leitura),
        }
    }

    pub(super) fn fala_do_pix(&self, frase: &str, mut e: Evento) -> String {
        e.valor = self.valor_falado(&e);
        e.texto = limpar_texto(&e.texto, &self.config.voz).unwrap_or_default();
        let assinatura = self.config.livepix.fala_assinatura.trim();
        let mut frase = match e.origem.pix {
            De::Assinou | De::Renovou if !assinatura.is_empty() => assinatura.to_owned(),
            _ => frase.to_owned(),
        };
        if !self.config.livepix.fala_nome {
            frase = sem_o_nome(&frase);
        }
        if e.valor.is_empty() {
            // A frase da pessoa pode citar o valor: some junto com o "de".
            frase = frase.replace(" de {valor}", "").replace("{valor}", "");
        } else if !frase.contains("{valor}") {
            encaixar(&mut frase, " de {valor}");
        }
        let taxa = self.config.livepix.taxa.trim();
        if e.origem.cobriu_taxa && self.config.livepix.fala_taxa && !taxa.is_empty() {
            encaixar(&mut frase, &format!(", {taxa}"));
        }
        if !self.config.livepix.fala_mensagem || e.texto.is_empty() {
            frase = sem_a_mensagem(&frase);
        } else if !frase.contains("{comentario}") {
            frase.push_str(". {comentario}");
        }
        self.preencher(&frase, &e)
    }

    /// O Pix conta como moedas do TikTok: quantas, é a pessoa que escolhe.
    fn moedas_do_pix(&self, e: &Evento) -> u64 {
        let reais = e.origem.centavos as f64 / 100.0;
        (reais * self.config.livepix.por_real.max(0.0)).clamp(0.0, MAX_PONTOS) as u64
    }

    pub(super) fn tela_do_pix(&self, e: &Evento) -> Option<(String, Tela)> {
        let t = &self.config.alertas.eventos;
        let reais = e.origem.centavos as f64 / 100.0;
        let (nome, tela) = match e.origem.pix {
            De::Assinou | De::Renovou => ("pix_assinatura", &t.pix_assinatura),
            De::Pix if t.pix_maior.ligado && t.pix_maior.de > 0.0 && reais >= t.pix_maior.de => {
                ("pix_maior", &t.pix_maior)
            }
            De::Pix if reais >= t.pix.de => ("pix", &t.pix),
            _ => return None,
        };
        let mut tela = tela.clone();
        if e.origem.pix == De::Renovou {
            tela.texto.clone_from(&self.config.livepix.renovou);
        }
        tela.texto = tela.texto.replace("{meses}", &e.quantidade.to_string());
        if e.valor.is_empty() {
            tela.texto = tela.texto.replace(" de {valor}", "").replace("{valor}", "");
        }
        if !self.config.livepix.mostra_mensagem || e.texto.is_empty() {
            tela.texto = sem_a_mensagem(&tela.texto);
        }
        tela.ligado.then_some((nome.to_owned(), tela))
    }

    pub(super) fn arrumar_pix(&self, e: &mut Evento) {
        let c = &self.config.livepix;
        // O teste do painel manda o valor escrito; o de verdade vem em centavos.
        if e.teste && e.origem.centavos == 0 {
            e.origem.centavos = centavos_de(&e.valor);
            e.origem.pix = match e.presente.as_str() {
                "Assinatura" => De::Assinou,
                _ => e.origem.pix,
            };
        }
        // No LivePix qualquer um escreve o nome que quiser.
        if improprio(&e.nome, &self.config.voz) || cita_o_site(&e.nome) {
            e.nome = "Alguém".into();
        }
        if e.origem.pix != De::Recompensa {
            if improprio(&e.texto, &self.config.voz) || cita_o_site(&e.texto) || tem_link(&e.texto)
            {
                e.texto.clear();
            }
            if !c.mostra_simbolo {
                e.nome = sem_simbolo(&e.nome);
                e.texto = sem_simbolo(&e.texto);
            }
        }
        if e.nome.is_empty() {
            e.nome = "Alguém".into();
        }
        e.valor = self.valor_na_tela(e);
        e.moedas = 0;
        e.presente = match e.origem.pix {
            De::Pix => self.nome_do_pix(),
            De::Assinou | De::Renovou => "Assinatura".into(),
            De::Recompensa => "Recompensa".into(),
        };
        e.imagem = Some(IMAGEM.into());
    }

    pub(super) fn pix(&mut self, mut e: Evento, agora: u64) {
        self.arrumar_pix(&mut e);
        let aparece = e.origem.pix != De::Recompensa;
        let conta = !e.teste && aparece;
        if conta {
            self.contar_pix(&e, agora);
            self.sessao.guardar_presente(&e);
            self.sujar(Parte::Agradecer);
        }
        if aparece {
            self.tela_do_pix_na_fila(&e, agora);
        }
        let mut regras = Vec::new();
        for i in self.regras_que_servem(&e) {
            if self.pode_disparar(i, &e, agora) {
                regras.push(self.config.regras[i].clone());
            }
        }
        for regra in &regras {
            self.mostrar(regra, &e, agora);
        }
        self.executar(&regras, &e, agora);
        self.no_acontecimento(&e, agora);
        if aparece {
            self.agradecer(&e, agora);
            self.publicar(&e);
        }
        if conta && !self.config.metas.is_empty() {
            self.conferir_metas(Some(&e), agora);
        }
    }

    fn tela_do_pix_na_fila(&mut self, e: &Evento, agora: u64) {
        if !self.config.alertas.ativo {
            return;
        }
        if let Some((chave, tela)) = self.tela(e) {
            self.por_tela(&tela, e, &e.id, &chave, agora);
        }
    }

    fn contar_pix(&mut self, e: &Evento, agora: u64) {
        let c = self.config.livepix.clone();
        let (moedas, centavos) = (self.moedas_do_pix(e), e.origem.centavos);
        let nas_metas = if c.nas_metas { moedas } else { 0 };
        let no_ranking = if c.nos_rankings { moedas } else { 0 };
        self.sessao.numeros.pix += centavos;
        self.sessao.numeros.moedas += nas_metas;
        self.somar_nos_periodos(|c| {
            c.numeros.pix += centavos;
            c.numeros.moedas += nas_metas;
            no_ranking > 0 && c.moedas.somar(&e.usuario, &e.nome, None, no_ranking)
        });
        if no_ranking > 0
            && self
                .sessao
                .moedas
                .somar(&e.usuario, &e.nome, None, no_ranking)
        {
            self.sujar(Parte::Top);
        }
        self.sujar(Parte::Numeros);
        self.conferir_meta(TipoMeta::Moedas);
        if c.na_maratona {
            self.tempo_das_moedas(e, moedas, agora);
        }
    }

    pub(super) fn no_livepix(&mut self, fazer: NoLivepix) -> Result<(), String> {
        if self.livepix.estado != Estado::Ligado {
            return Err("o LivePix não está conectado".into());
        }
        if !self.livepix.completo {
            return Err("a sua aplicação no LivePix não deixa mexer nos alertas de lá".into());
        }
        self.saidas.push(Saida::Livepix(match fazer {
            NoLivepix::Pular => Pedido::Pular,
            NoLivepix::Repetir => Pedido::Repetir,
            NoLivepix::Pausar => Pedido::Automatico(false),
            NoLivepix::Voltar => Pedido::Automatico(true),
            NoLivepix::Alternar => Pedido::Alternar,
        }));
        Ok(())
    }

    pub(super) fn livepix_fazer(&mut self, dados: &Value) -> Result<(), String> {
        let fazer = serde_json::from_value(dados["fazer"].clone());
        self.no_livepix(fazer.map_err(|_| "não sei fazer isso no LivePix")?)
    }

    pub(super) fn relatar_livepix(fazer: NoLivepix) -> &'static str {
        match fazer {
            NoLivepix::Pular => "Pulou o alerta do LivePix",
            NoLivepix::Repetir => "Repetiu o alerta do LivePix",
            NoLivepix::Pausar => "Pausou os alertas do LivePix",
            NoLivepix::Voltar => "Voltou os alertas do LivePix",
            NoLivepix::Alternar => "Pausou ou voltou os alertas do LivePix",
        }
    }
}

pub(super) fn serve(de: DePix, min: f64, e: &Evento) -> bool {
    e.tipo == Tipo::Pix
        && e.origem.centavos as f64 / 100.0 >= min
        && match de {
            DePix::Pix => e.origem.pix == De::Pix,
            DePix::Assinatura => matches!(e.origem.pix, De::Assinou | De::Renovou),
            DePix::Recompensa => e.origem.pix == De::Recompensa,
            DePix::Tudo => e.origem.pix != De::Recompensa,
        }
}

pub(super) fn exemplo(de: DePix, min: f64, e: &mut Evento) {
    e.tipo = Tipo::Pix;
    e.origem.centavos = (min.max(10.0) * 100.0) as u64;
    e.origem.pix = match de {
        DePix::Assinatura => De::Assinou,
        DePix::Recompensa => De::Recompensa,
        _ => De::Pix,
    };
    if de == DePix::Recompensa {
        e.texto = "Recompensa de teste".into();
    }
}

pub(super) fn relatar(acao: &Acao) -> Option<String> {
    match acao {
        Acao::Livepix { fazer } => Some(Motor::relatar_livepix(*fazer).into()),
        _ => None,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_dinheiro_se_escreve_com_virgula_e_milhar() {
        assert_eq!(escrito(1_000), "10");
        assert_eq!(escrito(1_050), "10,50");
        assert_eq!(escrito(5), "0,05");
        assert_eq!(escrito(123_456_700), "1.234.567");
        assert_eq!(centavos_de("R$ 1.250,50"), 125_050);
        assert_eq!(centavos_de("10"), 1_000);
        assert_eq!(centavos_de(""), 0);
        assert_eq!(sem_simbolo("toma R$ 50 aí"), "toma 50 aí");
    }
}

/// Junta um pedaço ao fim da frase, antes do ponto e da mensagem da pessoa.
fn encaixar(frase: &mut String, pedaco: &str) {
    let ate = frase.find(". {comentario}").unwrap_or(frase.len());
    let onde = frase[..ate].trim_end_matches([' ', '.', '!']).len();
    frase.insert_str(onde, pedaco);
}

/// "Obrigado {nome} pelo {pix}" vira "Obrigado pelo {pix}"; quem abre a frase
/// com o nome ouve "Alguém".
fn sem_o_nome(frase: &str) -> String {
    let frase = frase.trim();
    let frase = match frase.strip_prefix("{nome}") {
        Some(resto) if resto.starts_with(' ') => format!("Alguém{resto}"),
        _ => frase.to_owned(),
    };
    let frase = frase.replace(", {nome}", "").replace(" {nome}", "").replace("{nome}", "");
    let frase = frase.trim_start_matches([',', ' ', '!', '.']);
    frase.to_owned()
}
