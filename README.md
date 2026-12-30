# Overlay Live

App para fazer live no TikTok: alertas, metas, rankings, sons, voz do chat, ações, dinâmicas, pontos, pedidos de música, cenas e jogos. O motor é em Rust, e o painel e os overlays são HTML, CSS e JavaScript puros.

- **Um link com tudo ou um link por overlay**, para pôr no OBS como fonte de navegador.
- **Leve:** o app fica na bandeja do Windows. O painel é outro processo (WebView2), e fechar o painel devolve a memória sem parar os overlays.
- **Tudo no seu computador:** as páginas saem de `http://127.0.0.1:7788`, e o app não pede a senha do TikTok.

## Usar

Baixe o zip em [Releases](../../releases), extraia a pasta e abra `Overlay Live.exe`. O passo a passo está no `LEIA-ME.txt` do zip.

## Código

| Lugar | O que faz |
|---|---|
| `src/motor.rs`, `src/motor/` | Regras, metas, dinâmicas, comunidade, jogos e Minecraft. Sem rede nem disco, com testes |
| `src/nucleo.rs` | Laço único que junta motor, páginas, TikTok, voz, OBS e disco |
| `src/servidor.rs` | Páginas, WebSocket e comandos. Recusa pedidos de outros sites |
| `src/tiktok.rs`, `src/obs.rs`, `src/musica.rs`, `src/minecraft.rs`, `src/voicemod.rs`, `src/tikfinity.rs`, `src/mods.rs`, `src/correio.rs` | Conversa com os outros programas |
| `src/voz.rs`, `src/vozia.rs` | Voz do Windows e vozes de IA, que o app baixa e roda num programa à parte |
| `src/teclado.rs`, `src/janela.rs`, `src/webview2.rs` | Partes do Windows |
| `paginas/` | Painel, overlays, sons e letras. `fonte.js` liga o painel ao motor |
| `ferramentas/` | `levar.py` traz as telas da pasta de design para `paginas/` |

## Compilar

- Windows: `cargo build --release`
- Linux, com `mingw-w64`, `clang`, `lld` e `llvm`: `cargo build --release --target x86_64-pc-windows-gnu`, e depois `python3 ferramentas/manifesto.py <programa.exe> windows/app.manifest` (precisa do `pefile`)
- Testes: `cargo test`

`OVERLAY_LIVE_PASTA` muda a pasta de dados, e `OVERLAY_LIVE_SEM_TIKTOK=1` não conecta ao abrir.

## Limites

A conexão usa uma rota não oficial do TikTok e pode parar se ele mudar. O TikTok não participa deste projeto.
Créditos e licenças de terceiros em [TERCEIROS.md](TERCEIROS.md).
