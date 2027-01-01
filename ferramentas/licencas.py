#!/usr/bin/env python3
"""Junta em LICENCAS-BIBLIOTECAS.txt o texto da licença de cada biblioteca que
vai dentro do Overlay Live.exe. Rodar de novo quando o Cargo.lock mudar."""
import html, json, os, re, subprocess, sys
from pathlib import Path

R = Path(__file__).resolve().parent.parent
EXTRA = R / 'ferramentas/licencas'  # o que o pacote publicado não traz
NOME = re.compile(r'(?i)(licen[sc]es?|copying|notice|unlicense|copyright)([-._].*)?$')


def rodar(*a):
    return subprocess.run(a, cwd=R, capture_output=True, text=True, check=True).stdout


def pacotes():
    j = json.loads(rodar('cargo', 'metadata', '--format-version', '1', '--filter-platform', 'x86_64-pc-windows-gnu'))
    P, N = {p['id']: p for p in j['packages']}, {n['id']: n for n in j['resolve']['nodes']}
    vistos, fila = set(), [j['resolve']['root']]
    while fila:
        i = fila.pop()
        if i not in vistos:
            vistos.add(i)
            fila += [d['pkg'] for d in N[i]['deps'] if any(k['kind'] is None for k in d['dep_kinds'])]
    return sorted((P[i] for i in vistos if P[i]['source']), key=lambda p: (p['name'], p['version']))


def textos(p):
    raiz = Path(p['manifest_path']).parent
    fs = []
    for f in sorted(raiz.iterdir()):
        if NOME.match(f.name) and f.suffix not in ('.rs', '.toml'):
            fs += sorted(x for x in f.rglob('*') if x.is_file()) if f.is_dir() else [f]
    if p['license_file'] and (raiz / p['license_file']).resolve() not in [f.resolve() for f in fs]:
        fs.append(raiz / p['license_file'])
    extra = EXTRA / (p['name'] + '.txt')
    return [f.read_text('utf-8', 'replace') for f in fs or ([extra] if extra.exists() else [])]


def main():
    grupos, sem, ps = {}, [], pacotes()
    for p in ps:
        ts = textos(p)
        if not ts:
            sem.append(p['name'])
        for t in ts:
            g = grupos.setdefault(re.sub(r'\W+', ' ', t).strip().lower(), (t.replace('\r', '').strip('\n'), []))
            n = f"{p['name']} {p['version']}"
            if n not in g[1]:
                g[1].append(n)
    if sem:
        sys.exit('sem texto de licença: ' + ', '.join(sem))
    barra = '=' * 78
    s = ['LICENÇAS DAS BIBLIOTECAS DO OVERLAY LIVE', '',
         'Cada biblioteca abaixo vai dentro do Overlay Live.exe. Primeiro a lista, depois',
         'o texto de cada licença, com as bibliotecas que o usam. Gerado por',
         'ferramentas/licencas.py.', '', barra, '']
    s += [f"{p['name']} {p['version']}  ({p['license'] or 'ver texto'})  {p['repository'] or ''}".rstrip() for p in ps]
    for t, ns in sorted(grupos.values(), key=lambda g: (-len(g[1]), g[1])):
        s += ['', barra, ', '.join(ns), barra, '', t]

    doc = Path(rodar('rustc', '--print', 'sysroot').strip()) / 'share/doc/rust/COPYRIGHT-library.html'
    h = re.sub(r'(?s)<(style|script|head).*?</\1>', '', doc.read_text())
    h = html.unescape(re.sub(r'<[^>]+>', '', h))
    s += ['', barra, 'Biblioteca padrão do Rust', barra, re.sub(r'\n\s*\n+', '\n\n', h).strip('\n')]
    s += ['', barra, 'mingw-w64 (partida do programa no Windows)', barra,
          Path('/usr/share/doc/mingw-w64-x86-64-dev/copyright').read_text().strip()]
    s += ['', barra, 'Ícones Lucide', barra, (EXTRA / '_lucide.txt').read_text().strip()]
    from fontTools.ttLib import TTFont
    c = sorted({TTFont(f)['name'].getDebugName(0) for f in [*(R / 'paginas/fontes').glob('*.woff2'), *(R / 'leve/letras').glob('*.ttf')]})
    s += ['', barra, 'Letras (fontes)', barra, *c, '', (EXTRA / '_ofl.txt').read_text().strip(), '']
    (R / 'LICENCAS-BIBLIOTECAS.txt').write_text('\n'.join(x.rstrip() for x in '\n'.join(s).split('\n')) + '\n')
    print(len(ps), 'bibliotecas,', len(grupos), 'textos')


main()
