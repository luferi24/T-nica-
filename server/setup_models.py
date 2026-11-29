"""Descarga los modelos durante la construcción para que el servidor arranque rápido."""
import sys

from demucs.pretrained import get_model

for name in ("htdemucs", "htdemucs_6s"):
    print("Descargando modelo de separación", name, flush=True)
    get_model(name)

pairs = (sys.argv[1] if len(sys.argv) > 1 else "en:es es:en").split()
try:
    import argostranslate.package as pkg
    pkg.update_package_index()
    available = pkg.get_available_packages()
    for pair in pairs:
        src, tgt = pair.split(":")
        p = next((x for x in available if x.from_code == src and x.to_code == tgt), None)
        if p:
            print("Instalando traducción", src, "→", tgt, flush=True)
            pkg.install_from_path(p.download())
        else:
            print("No existe el paquete", pair, flush=True)
except Exception as e:  # noqa: BLE001
    print("Aviso: no se pudieron instalar los idiomas:", e, flush=True)
