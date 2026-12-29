//! Conexão com a live. Traduz as mensagens do TikTok e tenta de novo sozinha.

use std::time::Duration;

use piratetok_live_rs::TikTokLive;
use piratetok_live_rs::errors::TikTokLiveError;
use piratetok_live_rs::structs::TikTokLiveEvent;
use piratetok_live_rs::structs::proto::{
    CommonMessageData, Image, UserIdentity, WebcastGiftMessage,
};
use tokio::sync::mpsc::Sender;
use tokio::time::sleep;

use crate::evento::{Evento, Origem, Tipo};
use crate::motor::Estado;
use crate::nucleo::Comando;

const ESPERA_MIN: Duration = Duration::from_secs(15);
const ESPERA_MAX: Duration = Duration::from_secs(60);

pub enum Noticia {
    Estado(Estado, String),
    Sala(String),
    Publico(u64),
    /// O segundo campo identifica a mensagem, para descartar repetições.
    Evento(Box<Evento>, i64),
    Acabou,
}

/// Acompanha o canal até ser cancelada ou até um erro que não adianta repetir.
pub async fn acompanhar(usuario: String, saida: Sender<Comando>) {
    let enviar = async |n: Noticia| {
        // Se o núcleo fechou, o app está saindo.
        let _ = saida.send(Comando::Tiktok(n)).await;
    };
    let mut espera = ESPERA_MIN;
    // Só dá para "voltar" a uma live em que já se entrou.
    let mut ja_entrou = false;
    loop {
        enviar(Noticia::Estado(Estado::Conectando, String::new())).await;
        let (estado, motivo) = match TikTokLive::builder(&usuario).connect().await {
            Ok(mut canal) => {
                espera = ESPERA_MIN;
                let mut ao_vivo = false;
                let mut acabou = false;
                while let Ok(aviso) = canal.next_event().await {
                    match aviso {
                        TikTokLiveEvent::Connected { room_id } => {
                            enviar(Noticia::Sala(room_id)).await;
                            continue;
                        }
                        TikTokLiveEvent::Reconnecting { .. } => {
                            ao_vivo = false;
                            let texto = "A conexão caiu, voltando".to_owned();
                            enviar(Noticia::Estado(Estado::Reconectando, texto)).await;
                            continue;
                        }
                        TikTokLiveEvent::LiveEnded(_) => {
                            acabou = true;
                            break;
                        }
                        TikTokLiveEvent::Disconnected => break,
                        outro => {
                            // Só uma mensagem de verdade prova que a conexão abriu.
                            if !ao_vivo {
                                ao_vivo = true;
                                ja_entrou = true;
                                enviar(Noticia::Estado(Estado::AoVivo, String::new())).await;
                            }
                            if let Some(noticia) = traduzir(outro) {
                                enviar(noticia).await;
                            }
                        }
                    }
                }
                if acabou {
                    enviar(Noticia::Acabou).await;
                    (Estado::ForaDoAr, "A live terminou".to_owned())
                } else {
                    (Estado::Reconectando, "A conexão caiu, voltando".to_owned())
                }
            }
            Err(TikTokLiveError::HostNotOnline(_)) => (
                Estado::ForaDoAr,
                "Entro sozinho quando a live começar".to_owned(),
            ),
            Err(TikTokLiveError::UserNotFound(_)) => {
                let texto = format!("Não encontrei o canal @{usuario}");
                enviar(Noticia::Estado(Estado::Erro, texto)).await;
                return;
            }
            Err(erro) => {
                eprintln!("conexão com o TikTok: {erro}");
                let texto = match erro {
                    TikTokLiveError::TikTokBlocked(_) => "O TikTok recusou a conexão",
                    TikTokLiveError::Http(_) => "O TikTok não respondeu",
                    TikTokLiveError::AgeRestricted(_) => "Live com restrição de idade",
                    _ => "Não consegui entrar na live",
                };
                if ja_entrou {
                    (Estado::Reconectando, texto.to_owned())
                } else {
                    let texto = format!("{texto}. Vou tentar de novo sozinho.");
                    (Estado::Erro, texto)
                }
            }
        };
        enviar(Noticia::Estado(estado, motivo)).await;
        sleep(espera).await;
        espera = (espera * 2).min(ESPERA_MAX);
    }
}

fn traduzir(aviso: TikTokLiveEvent) -> Option<Noticia> {
    let (tipo, comum, usuario) = match &aviso {
        TikTokLiveEvent::RoomUserSeq(m) => {
            return Some(Noticia::Publico(m.viewer_count.max(0) as u64));
        }
        TikTokLiveEvent::Gift(m) => (Tipo::Presente, &m.common, &m.user),
        TikTokLiveEvent::Like(m) => (Tipo::Curtidas, &m.common, &m.user),
        TikTokLiveEvent::Chat(m) => (Tipo::Comentario, &m.common, &m.user),
        TikTokLiveEvent::Follow(m) => (Tipo::Seguir, &m.common, &m.user),
        TikTokLiveEvent::Share(m) => (Tipo::Compartilhar, &m.common, &m.user),
        TikTokLiveEvent::Join(m) => (Tipo::Entrar, &m.common, &m.user),
        TikTokLiveEvent::SubNotify(m) => {
            let quem = if m.user.is_some() { &m.user } else { &m.sender };
            (Tipo::Assinar, &m.common, quem)
        }
        _ => return None,
    };
    let mensagem = comum.as_ref().map_or(0, |c: &CommonMessageData| c.msg_id);
    let mut e = pessoa(usuario.as_ref());
    e.tipo = tipo;
    e.id = format!("m{mensagem}");
    e.quantidade = 1;
    match &aviso {
        TikTokLiveEvent::Gift(m) => preencher_presente(&mut e, m),
        TikTokLiveEvent::Like(m) => {
            e.quantidade = m.like_count.max(1) as u32;
            e.origem.curtidas_da_sala = m.total_like_count.max(0) as u64;
        }
        TikTokLiveEvent::Follow(m) => e.origem.seguidores_da_conta = m.follow_count.max(0) as u64,
        TikTokLiveEvent::Chat(m) => e.texto = m.comment.chars().take(300).collect(),
        _ => {}
    }
    Some(Noticia::Evento(Box::new(e), mensagem))
}

fn pessoa(usuario: Option<&UserIdentity>) -> Evento {
    let Some(u) = usuario else {
        return Evento::default();
    };
    Evento {
        nome: u.nickname.trim().to_owned(),
        // O número não muda quando a pessoa troca de @.
        usuario: match u.user_id {
            0 => u.unique_id.clone(),
            id => id.to_string(),
        },
        foto: endereco(u.avatar_thumb.as_ref()),
        clube: nivel_do_clube(u),
        origem: Origem {
            arroba: u.unique_id.clone(),
            seguidor: u.is_follower || u.follow_info.as_ref().is_some_and(|f| f.follow_status > 0),
            assinante: u.is_subscribe || u.subscribe_info.as_ref().is_some_and(|s| s.is_subscribe),
            moderador: u
                .user_attr
                .as_ref()
                .is_some_and(|a| a.is_admin || a.is_super_admin),
            ..Default::default()
        },
        ..Default::default()
    }
}

/// O TikTok já mandou o nível em três lugares diferentes; vale o maior.
fn nivel_do_clube(u: &UserIdentity) -> u32 {
    /// Insígnia de clube, no meio das outras da pessoa.
    const CLUBE: i32 = 10;
    let do_clube = u.fans_club.as_ref().and_then(|c| c.data.as_ref());
    let do_clube = do_clube.map_or(0, |d| i64::from(d.level));
    let das_informacoes = u.fans_club_info.as_ref().map_or(0, |i| i.fans_level);
    let insignias = u.badge_list.iter().filter(|b| b.badge_scene == CLUBE);
    let da_insignia = insignias.filter_map(|b| b.log_extra.as_ref()?.level.parse::<i64>().ok());
    let maior = da_insignia.fold(do_clube.max(das_informacoes), i64::max);
    maior.clamp(0, 1_000) as u32
}

fn preencher_presente(e: &mut Evento, m: &WebcastGiftMessage) {
    if m.is_combo_gift() && m.group_id != 0 {
        e.id = format!("{}:{}:{}", e.usuario, m.gift_id, m.group_id);
    }
    e.quantidade = m.repeat_count.max(1) as u32;
    e.r#final = m.is_streak_over();
    e.origem.presente_id = m.gift_id as i64;
    e.origem.grupo = m.group_id;
    if let Some(d) = &m.gift_details {
        e.presente.clone_from(&d.gift_name);
        e.origem.tipo_de_presente = d.gift_type;
        e.moedas = d.diamond_count.max(0) as u64 * u64::from(e.quantidade);
        e.imagem = endereco(d.gift_image.as_ref());
    }
}

/// Só `https`: o endereço vai direto para a página do OBS.
fn endereco(imagem: Option<&Image>) -> Option<String> {
    let enderecos = &imagem?.url_list;
    enderecos
        .iter()
        .find(|u| u.starts_with("https://"))
        .cloned()
}

#[cfg(test)]
mod testes {
    use super::*;
    use piratetok_live_rs::structs::proto::GiftDetails;

    fn presente(gift_type: i32, group_id: u64, repeat_count: i32, repeat_end: i32) -> Evento {
        let aviso = TikTokLiveEvent::Gift(WebcastGiftMessage {
            common: Some(CommonMessageData {
                msg_id: 900 + i64::from(repeat_count),
                ..Default::default()
            }),
            gift_id: 5655,
            group_id,
            repeat_count,
            repeat_end,
            user: Some(UserIdentity {
                user_id: 7,
                nickname: " Ana ".into(),
                ..Default::default()
            }),
            gift_details: Some(GiftDetails {
                gift_name: "Rose".into(),
                gift_type,
                diamond_count: 5,
                ..Default::default()
            }),
            ..Default::default()
        });
        match traduzir(aviso) {
            Some(Noticia::Evento(e, _)) => *e,
            _ => panic!("não traduziu"),
        }
    }

    #[test]
    fn nivel_do_clube_vem_da_insignia_certa() {
        use piratetok_live_rs::structs::proto::{BadgeStruct, PrivilegeLogExtra};
        let insignia = |badge_scene, level: &str| BadgeStruct {
            badge_scene,
            log_extra: Some(PrivilegeLogExtra {
                level: level.into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        let quem = UserIdentity {
            badge_list: vec![insignia(8, "33"), insignia(10, "7"), insignia(10, "")],
            ..Default::default()
        };
        assert_eq!(nivel_do_clube(&quem), 7);
        assert_eq!(nivel_do_clube(&UserIdentity::default()), 0);
    }

    #[test]
    fn combo_tem_um_id_so_e_avisa_o_fim() {
        let (a, b) = (presente(1, 42, 1, 0), presente(1, 42, 6, 1));
        assert_eq!(a.id, b.id);
        assert_eq!((a.r#final, b.r#final), (false, true));
        assert_eq!((b.quantidade, b.moedas, b.nome.as_str()), (6, 30, "Ana"));
    }

    #[test]
    fn presente_sem_combo_ja_chega_pronto() {
        let (a, b) = (presente(2, 0, 1, 0), presente(2, 0, 2, 0));
        assert_ne!(a.id, b.id);
        assert!(a.r#final);
    }
}
