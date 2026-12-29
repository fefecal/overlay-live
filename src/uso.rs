//! RAM e CPU do próprio processo, para comparar com os outros apps.

use std::time::{Duration, Instant};

#[derive(Clone, Copy, Default, serde::Serialize)]
pub struct Uso {
    pub ram_mb: f32,
    /// Percentual do processador inteiro, como no Gerenciador de Tarefas.
    pub cpu: f32,
}

pub struct Medidor {
    last: Instant,
    last_cpu: Duration,
    cores: f32,
}

impl Medidor {
    pub fn novo() -> Self {
        Self {
            last: Instant::now(),
            last_cpu: ler().map_or(Duration::ZERO, |(_, cpu)| cpu),
            cores: std::thread::available_parallelism().map_or(1, |n| n.get()) as f32,
        }
    }

    pub fn medir(&mut self) -> Option<Uso> {
        let (ram, cpu) = ler()?;
        let now = Instant::now();
        let wall = (now - self.last).as_secs_f32();
        let busy = cpu.saturating_sub(self.last_cpu).as_secs_f32();
        (self.last, self.last_cpu) = (now, cpu);
        Some(Uso {
            ram_mb: ram as f32 / (1024.0 * 1024.0),
            cpu: busy / wall.max(0.001) / self.cores * 100.0,
        })
    }
}

#[cfg(windows)]
fn ler() -> Option<(u64, Duration)> {
    use windows::Win32::Foundation::FILETIME;
    use windows::Win32::System::ProcessStatus::{
        GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS, PROCESS_MEMORY_COUNTERS_EX,
        PROCESS_MEMORY_COUNTERS_EX2,
    };
    use windows::Win32::System::Threading::{GetCurrentProcess, GetProcessTimes};

    let mut memory = PROCESS_MEMORY_COUNTERS_EX2::default();
    let mut antiga = PROCESS_MEMORY_COUNTERS_EX::default();
    let [mut created, mut exited, mut kernel, mut user] = [FILETIME::default(); 4];
    // SAFETY: os ponteiros são de variáveis locais vivas e cada tamanho é o da
    // estrutura passada; a API aceita as estendidas no lugar da básica.
    let ram = unsafe {
        let process = GetCurrentProcess();
        GetProcessTimes(process, &mut created, &mut exited, &mut kernel, &mut user).ok()?;
        let basica = (&raw mut memory).cast::<PROCESS_MEMORY_COUNTERS>();
        let tamanho = size_of::<PROCESS_MEMORY_COUNTERS_EX2>() as u32;
        // O "conjunto de trabalho privado" é a memória que o Gerenciador de
        // Tarefas mostra. Só o Windows 10 recente e o 11 informam.
        if GetProcessMemoryInfo(process, basica, tamanho).is_ok()
            && memory.PrivateWorkingSetSize > 0
        {
            memory.PrivateWorkingSetSize
        } else {
            let basica = (&raw mut antiga).cast::<PROCESS_MEMORY_COUNTERS>();
            let tamanho = size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;
            GetProcessMemoryInfo(process, basica, tamanho).ok()?;
            antiga.PrivateUsage
        }
    };
    let ticks = |t: FILETIME| u64::from(t.dwHighDateTime) << 32 | u64::from(t.dwLowDateTime);
    let cpu = Duration::from_nanos((ticks(kernel) + ticks(user)) * 100);
    Some((ram as u64, cpu))
}

#[cfg(target_os = "linux")]
fn ler() -> Option<(u64, Duration)> {
    let status = std::fs::read_to_string("/proc/self/status").ok()?;
    let rss = status.lines().find_map(|l| l.strip_prefix("RssAnon:"))?;
    let kb: u64 = rss.trim().trim_end_matches(" kB").parse().ok()?;
    let stat = std::fs::read_to_string("/proc/self/stat").ok()?;
    let mut fields = stat.rsplit_once(')')?.1.split_whitespace().skip(11);
    let user: u64 = fields.next()?.parse().ok()?;
    let kernel: u64 = fields.next()?.parse().ok()?;
    Some((kb * 1024, Duration::from_millis((user + kernel) * 10)))
}

#[cfg(not(any(windows, target_os = "linux")))]
fn ler() -> Option<(u64, Duration)> {
    None
}

/// Quanto o relógio da pessoa está à frente do UTC, em milissegundos. Muda
/// com o horário de verão.
#[cfg(windows)]
pub fn fuso() -> i64 {
    use windows::Win32::Foundation::SYSTEMTIME;
    use windows::Win32::System::SystemInformation::{GetLocalTime, GetSystemTime};
    // SAFETY: as duas só preenchem a estrutura que devolvem.
    let (daqui, utc) = unsafe { (GetLocalTime(), GetSystemTime()) };
    let minutos = |t: &SYSTEMTIME| i64::from(t.wHour) * 60 + i64::from(t.wMinute);
    let mut frente = minutos(&daqui) - minutos(&utc);
    // Os dois relógios podem estar em dias diferentes.
    if daqui.wDayOfWeek != utc.wDayOfWeek {
        let amanha = (utc.wDayOfWeek + 1) % 7 == daqui.wDayOfWeek;
        frente += if amanha { 1_440 } else { -1_440 };
    }
    // Um minuto pode virar entre as duas leituras; fusos andam de 15 em 15.
    (frente as f64 / 15.0).round() as i64 * 15 * 60_000
}

/// Fora do Windows só os testes usam.
#[cfg(not(windows))]
pub fn fuso() -> i64 {
    0
}
