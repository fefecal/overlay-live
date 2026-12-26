//! Carregador do WebView2 embutido, para o app ser um `.exe` só.
//!
//! Compilado com o mingw, o `wry` pediria a `WebView2Loader.dll` ao lado do
//! programa. Estas funções têm os mesmos nomes e tomam o lugar dela: gravam a
//! DLL na pasta do usuário e chamam a função de verdade, só quando o painel abre.

use std::ffi::c_void;
use std::sync::OnceLock;

use windows::Win32::Foundation::HMODULE;
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
use windows::core::{HRESULT, HSTRING, PCSTR, PCWSTR, s};

const DLL: &[u8] = include_bytes!("../windows/WebView2Loader.dll");
const NAO_ENCONTRADO: HRESULT = HRESULT(0x8007_0002_u32 as i32);

fn funcao(nome: PCSTR) -> Option<unsafe extern "system" fn() -> isize> {
    static MODULO: OnceLock<Option<usize>> = OnceLock::new();
    let modulo = MODULO.get_or_init(|| {
        let arquivo = crate::janela::pasta_local().join("WebView2Loader.dll");
        if std::fs::read(&arquivo).ok().as_deref() != Some(DLL) {
            std::fs::create_dir_all(arquivo.parent()?).ok()?;
            std::fs::write(&arquivo, DLL).ok()?;
        }
        // SAFETY: caminho completo para um arquivo que acabamos de conferir.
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
