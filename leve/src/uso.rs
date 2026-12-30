//! A memória desta janela, como o Gerenciador de Tarefas mostra.

#[cfg(windows)]
fn contas() -> windows::Win32::System::ProcessStatus::PROCESS_MEMORY_COUNTERS_EX2 {
    use windows::Win32::System::ProcessStatus::{
        GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS, PROCESS_MEMORY_COUNTERS_EX,
        PROCESS_MEMORY_COUNTERS_EX2,
    };
    use windows::Win32::System::Threading::GetCurrentProcess;

    let mut memoria = PROCESS_MEMORY_COUNTERS_EX2::default();
    let basica = (&raw mut memoria).cast::<PROCESS_MEMORY_COUNTERS>();
    // O Windows 10 mais antigo só conhece o tamanho de antes, que é o começo deste.
    for tamanho in [size_of::<PROCESS_MEMORY_COUNTERS_EX2>(), size_of::<PROCESS_MEMORY_COUNTERS_EX>()] {
        // SAFETY: o ponteiro é de uma variável viva, com pelo menos esse tamanho.
        if unsafe { GetProcessMemoryInfo(GetCurrentProcess(), basica, tamanho as u32) }.is_ok() {
            break;
        }
    }
    memoria
}

#[cfg(windows)]
pub fn memoria_mb() -> f32 {
    let memoria = contas();
    let bytes = match memoria.PrivateWorkingSetSize {
        0 => memoria.PrivateUsage,
        so_dela => so_dela,
    };
    bytes as f32 / 1_048_576.0
}

#[cfg(not(windows))]
pub fn memoria_mb() -> f32 {
    let texto = std::fs::read_to_string("/proc/self/status").unwrap_or_default();
    let linha = texto.lines().find_map(|l| l.strip_prefix("RssAnon:"));
    let kb = linha.and_then(|l| l.trim().split(' ').next()?.parse::<f32>().ok());
    kb.unwrap_or(0.0) / 1024.0
}

/// As outras contas da memória, para a nota do vigia.
#[cfg(windows)]
pub fn partes() -> String {
    let memoria = contas();
    let mb = |b: usize| b / 1_048_576;
    format!("pedida {} MB, residente {} MB", mb(memoria.PrivateUsage), mb(memoria.WorkingSetSize))
}

#[cfg(not(windows))]
pub fn partes() -> String {
    String::new()
}
