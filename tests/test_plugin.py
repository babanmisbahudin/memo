"""Uji pemuat plugin, daemon yang menjalankannya, dan alamat pribadi."""
import importlib.util
import os
import pathlib
import sys
import tempfile

BIN = pathlib.Path(__file__).resolve().parent.parent / "bin"
sys.path.insert(0, str(BIN))
os.environ["XDG_CONFIG_HOME"] = tempfile.mkdtemp()
os.environ["XDG_STATE_HOME"] = tempfile.mkdtemp()
import plugin_pola  # noqa: E402

gagal = lolos = 0


def cek(label, syarat):
    global gagal, lolos
    if syarat:
        lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")


cek("tanpa folder plugin: kosong", plugin_pola.muat() == [])
folder = plugin_pola.folder()
folder.mkdir(parents=True)
(folder / "toko.py").write_text(
    'ID = "toko"\nKUNCI = ("toko",)\n'
    'def periksa(k, beri_tahu):\n'
    '    n = k.get("n", 0) + 1\n'
    '    return {"n": n}, {"id": ID, "judul": "Toko", "sub": str(n), "aktif": True}\n')
(folder / "rusak.py").write_text("ini bukan python (")
(folder / "kurang.py").write_text('ID = "kurang"\n')
(folder / "galat.py").write_text('ID = "galat"\ndef periksa(k, b):\n    raise RuntimeError("x")\n')
p = {m.ID: m for m in plugin_pola.muat()}
cek("plugin sah dimuat, yang rusak/kurang dilewati", sorted(p) == ["galat", "toko"])

spec = importlib.util.spec_from_file_location("memo_integrasi", BIN / "memo-integrasi.py")
daemon = importlib.util.module_from_spec(spec)
spec.loader.exec_module(daemon)
cek("pill dari plugin", daemon.periksa_plugin(p["toko"])["sub"] == "1")
cek("keadaan plugin tersimpan antar putaran", daemon.periksa_plugin(p["toko"])["sub"] == "2")
cek("plugin galat tidak mematikan daemon", daemon.periksa_plugin(p["galat"]) is None)
cek("kunci milik plugin boleh disimpan", daemon.main(["--simpan", "toko", "t0k"]) == 0)
cek("kunci asing ditolak", daemon.main(["--simpan", "paypal", "x"]) == 1)

import aksi_pola  # noqa: E402
situs = folder.parent / "situs.json"
situs.write_text('{"Toko Saya": ["https://contoh.test/admin", "Toko"], "jahat": ["file:///etc/passwd", "x"]}')
cek("alamat pribadi dibaca, skema selain http ditolak",
    aksi_pola.situs_pribadi() == {"toko saya": ("https://contoh.test/admin", "Toko")})
situs.write_text("rusak")
cek("situs.json rusak -> kosong", aksi_pola.situs_pribadi() == {})

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
