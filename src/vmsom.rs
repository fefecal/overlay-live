//! Quando um som do Voicemod acaba. Ele não avisa nem diz a duração, então o app
//! mede o que o programa dele está tocando, como as barrinhas do misturador de
//! volume do Windows. Só olha enquanto há um som no ar.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering::SeqCst};
use std::time::{Duration, Instant};

use tokio::sync::mpsc::Sender;

use crate::nucleo::Comando;

const ARQUIVO: &str = "voicemod-duracoes.json";
const PASSO: Duration = Duration::from_millis(40);
/// Do mais baixo que ainda é som, perto de -60 dB.
const SOM: f32 = 0.001;
/// Na saída em que também passa a voz, o chiado do microfone não conta.
const SOM_COM_VOZ: f32 = 0.01;
/// Silêncio que já é o fim, para um som ainda não medido.
const SILENCIO: u32 = 600;
/// E para um que chegou à duração de antes.
const SILENCIO_SABIDO: u32 = 120;
/// Depois disto sem som, acabou mesmo: uma pausa no meio é mais curta.
const PAUSA: u32 = 3_000;
/// Nada se ouviu: o som falhou, ou não dá para medir neste computador.
const NADA: u32 = 2_500;

/// Cada som que começa, ou parar, vale mais que o anterior.
static VEZ: AtomicU64 = AtomicU64::new(0);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Aviso {
    Acabou,
    /// Era só uma pausa.
    Voltou,
}

/// O andamento de um som, em milissegundos desde o pedido.
#[derive(Default)]
struct Medida {
    sabida: Option<u32>,
    comecou: bool,
    ultimo: u32,
    acabou: bool,
    fim: bool,
}

impl Medida {
    fn passo(&mut self, t: u32, com_som: bool) -> Option<Aviso> {
        if com_som {
            self.comecou = true;
            self.ultimo = t;
            return std::mem::take(&mut self.acabou).then_some(Aviso::Voltou);
        }
        let quieto = t - self.ultimo;
        if self.acabou {
            self.fim = quieto >= PAUSA;
            return None;
        }
        self.acabou = if self.comecou {
            quieto
                >= match self.sabida {
                    Some(d) if self.ultimo + 250 >= d => SILENCIO_SABIDO,
                    Some(_) => PAUSA,
                    None => SILENCIO,
                }
        } else {
            t >= NADA
        };
        self.acabou.then_some(Aviso::Acabou)
    }
}

/// O mais alto que o Voicemod toca agora, em cada tipo de saída.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
struct Nivel {
    /// Fone ou caixa: só os sons, a não ser que a pessoa esteja se ouvindo.
    fone: f32,
    /// O microfone virtual, onde a voz vai junto.
    virtual_: f32,
}

pub fn parar() {
    VEZ.fetch_add(1, SeqCst);
}

pub fn atual(vez: u64) -> bool {
    VEZ.load(SeqCst) == vez
}

/// `limpo` é falso quando outro som já tocava ou a pessoa está se ouvindo: a
/// medida serve para o botão, mas não para guardar.
pub fn acompanhar(id: String, limpo: bool, se_ouvindo: bool, pasta: PathBuf, c: Sender<Comando>) {
    let vez = VEZ.fetch_add(1, SeqCst) + 1;
    let feito = std::thread::Builder::new().name("som do voicemod".into());
    let feito = feito.spawn(move || olhar(vez, &id, limpo, se_ouvindo, &pasta, &c));
    if let Err(erro) = feito {
        eprintln!("som do voicemod: {erro}");
    }
}

fn olhar(vez: u64, id: &str, limpo: bool, se_ouvindo: bool, pasta: &Path, c: &Sender<Comando>) {
    let mut guardadas = ler(pasta);
    let mut m = Medida {
        sabida: guardadas.get(id).copied().filter(|_| limpo && !se_ouvindo),
        ..Default::default()
    };
    let mut medidor = sistema::Medidor::novo();
    let (mut no_fone, mut na_virtual) = (false, false);
    let mut maior = Nivel::default();
    let inicio = Instant::now();
    while !m.fim {
        std::thread::sleep(PASSO);
        if !atual(vez) {
            return;
        }
        let t = u32::try_from(inicio.elapsed().as_millis()).unwrap_or(u32::MAX);
        let n = medidor.nivel();
        maior.fone = maior.fone.max(n.fone);
        maior.virtual_ = maior.virtual_.max(n.virtual_);
        let limite = if se_ouvindo { SOM_COM_VOZ } else { SOM };
        // Com os sons calados no fone, resta a saída que tem a voz junto.
        no_fone |= n.fone > limite && !na_virtual;
        na_virtual |= !no_fone && t > 400 && n.virtual_ > SOM_COM_VOZ;
        let com_som = if na_virtual {
            n.virtual_ > SOM_COM_VOZ
        } else {
            n.fone > limite
        };
        if let Some(aviso) = m.passo(t, com_som) {
            let _ = c.blocking_send(Comando::SomDoVoicemod(vez, aviso));
        }
    }
    if m.comecou && limpo && no_fone && !se_ouvindo {
        guardadas.insert(id.to_owned(), m.ultimo);
        let _ = std::fs::write(pasta.join(ARQUIVO), serde_json::json!(guardadas).to_string());
    }
    // Para entender, no computador da pessoa, um botão que não voltou na hora.
    let linha = format!(
        "{id}: {} ms, fone {:.3}, virtual {:.3}, se ouvindo {se_ouvindo}, saídas {}",
        m.ultimo,
        maior.fone,
        maior.virtual_,
        medidor.saidas()
    );
    let _ = std::fs::write(pasta.join("voicemod-som.txt"), linha);
}

fn ler(pasta: &Path) -> HashMap<String, u32> {
    let texto = std::fs::read(pasta.join(ARQUIVO)).unwrap_or_default();
    serde_json::from_slice(&texto).unwrap_or_default()
}

#[cfg(windows)]
mod sistema {
    use std::time::{Duration, Instant};

    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
    use windows::Win32::Media::Audio::{
        DEVICE_STATE_ACTIVE, IAudioSessionControl2, IAudioSessionManager2, IMMDevice,
        IMMDeviceEnumerator, MMDeviceEnumerator, eRender,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree,
        CoUninitialize, STGM_READ,
    };
    use windows::core::{Interface, Result};

    use super::Nivel;

    /// O Voicemod pode abrir a saída só na hora de tocar.
    const PROCURAR: Duration = Duration::from_millis(400);

    pub struct Medidor {
        ligado: bool,
        achados: Vec<(IAudioMeterInformation, bool)>,
        procurou: Option<Instant>,
    }

    impl Medidor {
        pub fn novo() -> Self {
            Self {
                ligado: unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.is_ok(),
                achados: Vec::new(),
                procurou: None,
            }
        }

        pub fn nivel(&mut self) -> Nivel {
            if self.procurou.is_none_or(|p| p.elapsed() >= PROCURAR) {
                self.procurou = Some(Instant::now());
                if let Ok(achados) = procurar() {
                    self.achados = achados;
                }
            }
            let mut n = Nivel::default();
            for (medidor, virtual_) in &self.achados {
                let pico = unsafe { medidor.GetPeakValue() }.unwrap_or(0.0);
                let onde = if *virtual_ { &mut n.virtual_ } else { &mut n.fone };
                *onde = onde.max(pico);
            }
            n
        }

        pub fn saidas(&self) -> String {
            let virtuais = self.achados.iter().filter(|a| a.1).count();
            format!("{} no fone e {virtuais} virtuais", self.achados.len() - virtuais)
        }
    }

    impl Drop for Medidor {
        fn drop(&mut self) {
            self.achados.clear();
            if self.ligado {
                unsafe { CoUninitialize() };
            }
        }
    }

    /// As saídas que o Voicemod tem abertas em cada aparelho de som.
    fn procurar() -> Result<Vec<(IAudioMeterInformation, bool)>> {
        let mut achados = Vec::new();
        unsafe {
            let todos: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let aparelhos = todos.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
            for i in 0..aparelhos.GetCount()? {
                // Um aparelho com defeito não esconde os outros.
                let Ok(aparelho) = aparelhos.Item(i) else {
                    continue;
                };
                let virtual_ = nome(&aparelho).is_ok_and(|n| n.contains("voicemod"));
                let _ = do_aparelho(&aparelho, virtual_, &mut achados);
            }
        }
        Ok(achados)
    }

    unsafe fn do_aparelho(
        aparelho: &IMMDevice,
        virtual_: bool,
        achados: &mut Vec<(IAudioMeterInformation, bool)>,
    ) -> Result<()> {
        unsafe {
            let gerente: IAudioSessionManager2 = aparelho.Activate(CLSCTX_ALL, None)?;
            let sessoes = gerente.GetSessionEnumerator()?;
            for i in 0..sessoes.GetCount()? {
                let sessao: IAudioSessionControl2 = sessoes.GetSession(i)?.cast()?;
                // Traz o caminho do programa, mesmo aberto como administrador.
                let Ok(dono) = sessao.GetSessionIdentifier() else {
                    continue;
                };
                let texto = dono.to_string().unwrap_or_default().to_lowercase();
                CoTaskMemFree(Some(dono.0.cast()));
                if texto.contains("voicemod") {
                    achados.push((sessao.cast()?, virtual_));
                }
            }
        }
        Ok(())
    }

    unsafe fn nome(aparelho: &IMMDevice) -> Result<String> {
        unsafe {
            let dados = aparelho.OpenPropertyStore(STGM_READ)?;
            let nome = dados.GetValue(&PKEY_Device_FriendlyName)?;
            Ok(nome.to_string().to_lowercase())
        }
    }
}

/// Fora do Windows só os testes usam: o arquivo em `OVERLAY_LIVE_VOICEMOD_NIVEL`
/// tem o nível do fone.
#[cfg(not(windows))]
mod sistema {
    use super::Nivel;

    pub struct Medidor;

    impl Medidor {
        pub fn novo() -> Self {
            Self
        }

        pub fn nivel(&mut self) -> Nivel {
            let arquivo = std::env::var_os("OVERLAY_LIVE_VOICEMOD_NIVEL");
            let texto = arquivo.and_then(|a| std::fs::read_to_string(a).ok());
            let fone = texto.and_then(|t| t.trim().parse().ok()).unwrap_or(0.0);
            Nivel {
                fone,
                virtual_: 0.0,
            }
        }

        pub fn saidas(&self) -> String {
            "de teste".into()
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Os avisos de um som que se ouve nestes trechos, e a hora de cada um.
    fn avisos(sabida: Option<u32>, trechos: &[(u32, u32)]) -> (Vec<(u32, Aviso)>, u32) {
        let mut m = Medida {
            sabida,
            ..Default::default()
        };
        let mut feitos = Vec::new();
        for t in (0..60_000).step_by(20) {
            let som = trechos.iter().any(|(de, ate)| (*de..=*ate).contains(&t));
            feitos.extend(m.passo(t, som).map(|a| (t, a)));
            if m.fim {
                break;
            }
        }
        assert!(m.fim);
        (feitos, m.ultimo)
    }

    #[test]
    fn o_botao_volta_quando_o_som_acaba() {
        use Aviso::{Acabou, Voltou};
        assert_eq!(avisos(None, &[(100, 900)]), (vec![(1_500, Acabou)], 900));
        // Um som longo segura o botão até o fim.
        assert_eq!(avisos(None, &[(100, 20_000)]).0, [(20_600, Acabou)]);
        // Da segunda vez volta quase na hora, e a pausa do meio não conta.
        assert_eq!(avisos(Some(900), &[(100, 900)]).0, [(1_020, Acabou)]);
        let com_pausa = [(100, 1_000), (2_000, 4_000)];
        let primeira = [(1_600, Acabou), (2_000, Voltou), (4_600, Acabou)];
        assert_eq!(avisos(None, &com_pausa), (primeira.into(), 4_000));
        assert_eq!(avisos(Some(4_000), &com_pausa).0, [(4_120, Acabou)]);
        // O som ficou mais curto lá no Voicemod: aprende de novo.
        assert_eq!(avisos(Some(9_000), &[(100, 900)]), (vec![(3_900, Acabou)], 900));
        // Nada se ouviu.
        assert_eq!(avisos(None, &[]).0, [(NADA, Acabou)]);
    }
}
