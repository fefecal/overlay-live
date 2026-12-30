"""Põe no .exe o manifesto do app (windows/app.manifest).

O GPUI traz outro com o mesmo número e o ligador fica com o dele, que não diz ao
Windows para usar UTF-8. O nosso cabe no mesmo lugar, completado com espaços.
Uso: manifesto.py programa.exe windows/app.manifest   (precisa do pefile)
"""
import sys

import pefile

programa, arquivo = sys.argv[1:]
nosso = open(arquivo, "rb").read().strip()
exe = pefile.PE(programa, fast_load=False)
tipo = next(t for t in exe.DIRECTORY_ENTRY_RESOURCE.entries if t.id == 24)
(unico,) = tipo.directory.entries[0].directory.entries
lugar = unico.data.struct
assert len(nosso) <= lugar.Size, "o manifesto do app não cabe mais no lugar do outro"
posicao = exe.get_offset_from_rva(lugar.OffsetToData)
exe.close()
with open(programa, "r+b") as f:
    f.seek(posicao)
    f.write(nosso.ljust(lugar.Size))
print("manifesto do app no lugar")
