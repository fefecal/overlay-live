# Código de terceiros

- [piratetok-live-rs](https://github.com/PirateTok/live-rs): conexão com o TikTok LIVE (0BSD).
- [wry](https://github.com/tauri-apps/wry), [tao](https://github.com/tauri-apps/tao), [tray-icon](https://github.com/tauri-apps/tray-icon) e [global-hotkey](https://github.com/tauri-apps/global-hotkey): janela, bandeja e atalhos do projeto Tauri (MIT ou Apache-2.0).
- [axum](https://github.com/tokio-rs/axum) e [tokio](https://github.com/tokio-rs/tokio): servidor local (MIT).
- [tokio-tungstenite](https://github.com/snapview/tokio-tungstenite) (MIT), [sha2](https://github.com/RustCrypto/hashes) e [base64](https://github.com/marshallpierce/rust-base64) (MIT ou Apache-2.0): conversa com o OBS.
- Sons em `paginas/sons/`: [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit) 1.0.0 (CC0-1.0), convertidos para Ogg Opus.
- Risadas em `src/risadas/`: trechos de gravações do Freesound em domínio público (CC0), tirados do conjunto [ESC-50](https://github.com/karolpiczak/ESC-50), que diz a licença de cada uma: [73123](https://freesound.org/people/sagetyrtle/sounds/73123/) e [33658](https://freesound.org/people/sagetyrtle/sounds/33658/) de sagetyrtle, [118487](https://freesound.org/people/morningfrost/sounds/118487/) de morningfrost, [119459](https://freesound.org/people/Eneasz/sounds/119459/) de Eneasz e [244526](https://freesound.org/people/smartxxd/sounds/244526/) de smartxxd.
- Letras em `paginas/fontes/`: licença OFL.
- `WebView2Loader.dll`: carregador do WebView2, da Microsoft, sem mudança, ao lado do programa (licença do WebView2 SDK).
- [bzip2](https://github.com/trifectatechfoundation/bzip2-rs), [tar](https://github.com/alexcrichton/tar-rs) e [zip](https://github.com/zip-rs/zip2): abrem os pacotes das vozes de IA (MIT ou Apache-2.0; o zip, MIT).

## Vozes de IA, que não vêm no app
Só descem quando a pessoa toca em Baixar, direto dos endereços dos autores, e rodam como um programa separado:
- Modelo [Supertonic 3](https://github.com/supertone-inc/supertonic), da Supertone: código MIT, modelo OpenRAIL-M, que proíbe usos como enganar, assediar ou se passar por alguém.
- Programa [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache-2.0), que leva junto partes de outros projetos, e [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT).

O funcionamento do [Hype](https://github.com/KelboLive/hype) (MIT) e do [LiveTok](https://github.com/nightkronzz/LiveTok-TikTok-Live) (AGPL-3.0) foi estudado para decidir as funções.
Nenhum código, texto ou arte deles foi copiado.

## Catálogo de presentes
Nomes, ids, preços em moedas e endereços das imagens em `src/presentes.json` vêm do catálogo do Hype (KelboLive/hype, licença MIT, commit 0af6fd2), que cita `antiops/tiktok-trending-data` como origem. As imagens não vão no app: são carregadas do endereço do próprio TikTok.

## Textos das licenças

### Catálogo do Hype

```
MIT License

Copyright (c) 2026 KelboLive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### WebView2Loader.dll

```
Copyright (C) Microsoft Corporation. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * The name of Microsoft Corporation, or the names of its contributors 
may not be used to endorse or promote products derived from this
software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
