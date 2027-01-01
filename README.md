# Overlay Live

App de Windows para fazer live no TikTok: alertas de presente, metas, rankings, sons, voz do chat, batalhas, jogos e mais, tudo num painel em português. Os overlays entram no OBS por link, como fonte de navegador.

- **Leve:** o motor é em Rust e fica na bandeja do Windows. O painel roda num processo à parte, e fechar o painel devolve a memória sem parar os overlays.
- **No seu computador:** as páginas saem de `http://127.0.0.1:7788`. O app não pede a senha do TikTok, só o seu @.
- **Um link com tudo ou um link por overlay:** monte a tela no app, ou ponha cada overlay numa fonte do OBS.

## O que tem

| Área | O que faz |
|---|---|
| **Na tela** | Galeria de overlays, editor de posição e tamanho, cenas para cada momento da live e temas |
| **Alertas** | Animação por valor ou por presente, cenas em 3D, combos e marcos de seguidores e curtidas |
| **Sons e voz** | Mesa de som, biblioteca de sons, os seus arquivos e leitura do chat com a voz do Windows, vozes de IA no próprio PC ou a sua conta da ElevenLabs ou da Amazon Polly |
| **Metas e rankings** | Metas de moedas, curtidas, seguidores e presentes, rankings por período e clube de fãs |
| **Dinâmicas** | Roleta, batalhas, enquetes, maratona, leilão, pote de presentes e outras |
| **Jogos** | Chefão, corrida, arena, palavra secreta, quiz e ações no Minecraft Java |
| **Chat** | Comandos, pontos, níveis, loja e pedidos de música pelo Spotify ou YouTube |
| **Automação** | Ações disparadas por presente, comando ou atalho: tocar som, trocar a cena do OBS, apertar tecla, mudar a voz |
| **Ao vivo** | Uma tela só para comandar a live, com um Modo leve em janela própria |

### Conexões

- **OBS:** cria as fontes com o tamanho certo e troca de cena junto com o app.
- **Voicemod:** toca os seus sons e troca a sua voz. Precisa da chave gratuita do Voicemod.
- **Pix:** mostra e lê as doações, com a conta de cada pessoa.
- **Jogos, mods e Stream Deck:** atende os programas que procuram os eventos da live em `ws://127.0.0.1:21213`. Só um programa pode usar esse endereço por vez.
- **Discord e Streamer.bot:** aviso de live e ações.

Nenhuma chave ou conta vem no app. Cada pessoa põe as suas, e elas ficam só no computador dela, fora do backup.

## Instalar

1. Baixe o zip em [Releases](../../releases) e extraia a pasta inteira.
2. Abra `Overlay Live.exe`. O Windows pode avisar que não conhece o app, porque ele não tem assinatura digital.
3. Toque em **Conectar ao TikTok** e escreva o seu @.
4. Copie o link de tudo junto, ou o de um overlay em **Meus overlays**.
5. No OBS, crie uma fonte **Navegador** com esse link. No link de tudo junto, use 1080 x 1920, ou 1920 x 1080 para live deitada.

O passo a passo completo e as novidades de cada versão estão no `LEIA-ME.txt` do zip. O painel usa o WebView2, da Microsoft.

## Código

| Lugar | O que faz |
|---|---|
| `src/motor.rs`, `src/motor/` | As regras do app: metas, dinâmicas, pontos, jogos e ações. Sem rede nem disco |
| `src/nucleo.rs` | O laço que junta motor, páginas, TikTok, voz e disco |
| `src/servidor.rs` | Páginas, WebSocket e comandos. Recusa pedidos de outros sites |
| `src/tiktok.rs` | A conexão com a live |
| `src/conexao.rs`, `src/motor/na_conexao.rs`, `src/mods.rs` | Conexão com jogos, mods e Stream Deck |
| `src/obs.rs`, `src/musica.rs`, `src/minecraft.rs`, `src/voicemod.rs`, `src/vmsom.rs` | Conversa com os outros programas |
| `src/voz.rs`, `src/vozia.rs`, `src/vozmotor.rs`, `src/fonemas.rs` | Voz do Windows e vozes de IA |
| `src/janela.rs`, `src/webview2.rs`, `src/teclado.rs` | Janela do painel, bandeja e atalhos |
| `leve/` | Janela do Modo leve, em GPUI |
| `paginas/` | Painel, overlays, sons e letras, em HTML, CSS e JavaScript puros. `fonte.js` liga o painel ao motor |
| `ferramentas/` | `levar.py` traz as telas da pasta de design, e `manifesto.py` põe o manifesto no `.exe` |

### Compilar

No Windows:

```
cargo build --release
```

No Linux, com `mingw-w64`, `clang`, `lld`, `llvm` e o `pefile` do Python:

```
cargo build --release --target x86_64-pc-windows-gnu
python3 ferramentas/manifesto.py <programa.exe> windows/app.manifest
```

Para testar:

```
cargo test
```

`OVERLAY_LIVE_PASTA` muda a pasta de dados, e `OVERLAY_LIVE_SEM_TIKTOK=1` abre sem conectar à live.

## Limites

- A conexão com a live usa uma rota não oficial e pode parar se o TikTok mudar. O TikTok não participa deste projeto.
- O app não escreve no chat. A resposta de um comando aparece num overlay ou sai na voz.
- O nível do clube de fãs só chega de quem comenta ou manda presente.

## Créditos

Bibliotecas, sons, letras e vozes de terceiros, com as licenças, estão em [TERCEIROS.md](TERCEIROS.md).
