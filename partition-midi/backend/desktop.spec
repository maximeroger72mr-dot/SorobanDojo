# pyinstaller desktop.spec  (après « npm run build » dans ../frontend et le téléchargement des modèles)
import os
import sys

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

datas = [("../frontend/dist", "frontend")]
datas += collect_data_files("oemer")
# Le corpus de partitions de music21 est volumineux et inutile ici.
datas += collect_data_files("music21", excludes=["corpus/**"])

# Classes retrouvées par leur nom à la lecture des classifieurs d'oemer.
hidden = [m for m in collect_submodules("sklearn") if ".tests" not in m]
hidden += collect_submodules("uvicorn") + ["app.main", "app.services.omr_worker", "oemer.ete"]

# Bibliothèques Microsoft récentes de la machine de construction : tous les PC ne les ont pas.
binaries = []
if sys.platform == "win32":
    system = os.path.join(os.environ["SystemRoot"], "System32")
    names = ("msvcp140.dll", "msvcp140_1.dll", "vcruntime140.dll", "vcruntime140_1.dll")
    binaries = [(os.path.join(system, name), ".") for name in names]

a = Analysis(
    ["desktop.py"],
    pathex=["."],
    binaries=binaries,
    datas=datas,
    hiddenimports=hidden,
    excludes=["tensorflow", "tkinter", "pytest", "IPython", "PyQt5", "PySide6"],
)
exe = EXE(
    PYZ(a.pure),
    a.scripts,
    a.binaries,
    a.datas,
    name="Partition-MIDI",
    console=True,
    upx=False,
)
