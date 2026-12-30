//! A memória desta janela, como o Gerenciador de Tarefas mostra.

#[cfg(windows)]
pub fn memoria_mb() -> f32 {
    use windows::Win32::System::ProcessStatus::{
        GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS, PROCESS_MEMORY_COUNTERS_EX2,
    };
    use windows::Win32::System::Threading::GetCurrentProcess;

    let mut memoria = PROCESS_MEMORY_COUNTERS_EX2::default();
    let basica = (&raw mut memoria).cast::<PROCESS_MEMORY_COUNTERS>();
    let tamanho = size_of::<PROCESS_MEMORY_COUNTERS_EX2>() as u32;
    // SAFETY: o ponteiro é de uma variável viva, com o tamanho da estrutura.
    let lida = unsafe { GetProcessMemoryInfo(GetCurrentProcess(), basica, tamanho) };
    match (lida, memoria.PrivateWorkingSetSize) {
        (Ok(()), 0) => memoria.PrivateUsage as f32 / 1_048_576.0,
        (Ok(()), so_dela) => so_dela as f32 / 1_048_576.0,
        (Err(_), _) => 0.0,
    }
}

#[cfg(not(windows))]
pub fn memoria_mb() -> f32 {
    let texto = std::fs::read_to_string("/proc/self/status").unwrap_or_default();
    let linha = texto.lines().find_map(|l| l.strip_prefix("RssAnon:"));
    let kb = linha.and_then(|l| l.trim().split(' ').next()?.parse::<f32>().ok());
    kb.unwrap_or(0.0) / 1024.0
}
