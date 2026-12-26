//! Carregador do WebView2, a `WebView2Loader.dll` da Microsoft que vem no zip.
//!
//! Estas funções têm os mesmos nomes das dela e só a carregam quando o painel
//! abre, da pasta do programa. O app não grava programa nenhum no disco para
//! isso: antes a DLL ia dentro do `.exe`, o que parece coisa de vírus.

use std::ffi::c_void;
use std::path::PathBuf;
use std::sync::OnceLock;

use windows::Win32::Foundation::HMODULE;
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows::core::{HRESULT, HSTRING, PCSTR, PCWSTR, s};

const ARQUIVO: &str = "WebView2Loader.dll";
const NAO_ENCONTRADO: HRESULT = HRESULT(0x8007_0002_u32 as i32);

fn caminho() -> Option<PathBuf> {
    Some(std::env::current_exe().ok()?.with_file_name(ARQUIVO))
}

/// Quem abre o app de dentro do zip, sem extrair, fica sem ela.
pub fn veio_junto() -> bool {
    caminho().is_some_and(|arquivo| arquivo.is_file())
}

fn funcao(nome: PCSTR) -> Option<unsafe extern "system" fn() -> isize> {
    static MODULO: OnceLock<Option<usize>> = OnceLock::new();
    let modulo = MODULO.get_or_init(|| {
        let arquivo = caminho()?;
        // SAFETY: caminho completo, na pasta do próprio programa.
        let modulo = unsafe { LoadLibraryW(&HSTRING::from(arquivo.as_path())) }.ok()?;
        Some(modulo.0 as usize)
    });
    // SAFETY: o módulo fica carregado até o processo terminar.
    unsafe { GetProcAddress(HMODULE((*modulo)? as *mut c_void), nome) }
}

#[unsafe(no_mangle)]
pub extern "system" fn CreateCoreWebView2EnvironmentWithOptions(
    pasta_do_navegador: PCWSTR,
    pasta_de_dados: PCWSTR,
    opcoes: *mut c_void,
    pronto: *mut c_void,
) -> HRESULT {
    type Funcao = unsafe extern "system" fn(PCWSTR, PCWSTR, *mut c_void, *mut c_void) -> HRESULT;
    let Some(f) = funcao(s!("CreateCoreWebView2EnvironmentWithOptions")) else {
        return NAO_ENCONTRADO;
    };
    // SAFETY: assinatura publicada pela Microsoft em WebView2.h; os ponteiros
    // são repassados sem mudança.
    unsafe {
        std::mem::transmute::<_, Funcao>(f)(pasta_do_navegador, pasta_de_dados, opcoes, pronto)
    }
}

#[unsafe(no_mangle)]
pub extern "system" fn GetAvailableCoreWebView2BrowserVersionString(
    pasta_do_navegador: PCWSTR,
    versao: *mut *mut u16,
) -> HRESULT {
    type Funcao = unsafe extern "system" fn(PCWSTR, *mut *mut u16) -> HRESULT;
    let Some(f) = funcao(s!("GetAvailableCoreWebView2BrowserVersionString")) else {
        return NAO_ENCONTRADO;
    };
    // SAFETY: como acima.
    unsafe { std::mem::transmute::<_, Funcao>(f)(pasta_do_navegador, versao) }
}
