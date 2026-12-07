"""Plugin Memo: sumber kabar tambahan di luar repo.

Setiap berkas ~/.config/memo/plugin/<nama>.py adalah satu plugin, dijalankan
oleh memo-integrasi.py. Plugin adalah kode Python biasa dengan hak penuh,
jadi pasang hanya plugin yang kamu percaya.

Wajib:
    ID = "toko"                     huruf kecil, angka, garis bawah
    def periksa(keadaan, beri_tahu) -> (keadaan_baru, pill)
Pilihan:
    INTERVAL = 30                   detik antar pemeriksaan (bawaan 300)
    KUNCI = ("toko", "toko_url")    nama yang boleh disimpan lewat --simpan
    def perintah(nama) -> int       untuk: memo-integrasi.py --plugin toko <nama>
"""

import importlib.util
import os
import pathlib
import re
import subprocess
import sys
import threading

AKAR = pathlib.Path(__file__).resolve().parent
AKHIRAN_APLIKASI = " · Memo"  # penanda yang dikenali extension sebagai "kabar"


def folder():
    dasar = os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config")
    return pathlib.Path(dasar) / "memo" / "plugin"


def muat():
    """Semua plugin yang sah. Plugin rusak dilewati, tidak mematikan Memo."""
    hasil = []
    for berkas in sorted(folder().glob("*.py")):
        try:
            spec = importlib.util.spec_from_file_location(f"memo_plugin_{berkas.stem}", berkas)
            modul = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(modul)
            if not re.fullmatch(r"[a-z0-9_]+", str(getattr(modul, "ID", ""))) or not callable(getattr(modul, "periksa", None)):
                raise ValueError("butuh ID dan fungsi periksa()")
            hasil.append(modul)
        except Exception as e:  # noqa: BLE001
            print(f"plugin {berkas.name} dilewati: {e}", file=sys.stderr)
    return hasil


def _tunggu_klik(proses, url):
    try:
        keluar, _ = proses.communicate(timeout=3600)
        if keluar.strip() == "buka":
            subprocess.Popen(["xdg-open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:  # noqa: BLE001
        proses.kill()


def kabarkan(aplikasi, judul, pesan="", url="", ikon="preferences-system-notifications-symbolic",
             bunyi="sapa", mendesak=False):
    """Notifikasi desktop (island Memo ikut menampilkannya) + bunyi."""
    url = url if url.startswith(("https://", "http://")) else ""
    perintah = ["notify-send", f"--app-name={aplikasi}{AKHIRAN_APLIKASI}", f"--icon={ikon}", judul, pesan]
    if mendesak:
        perintah.insert(1, "--urgency=critical")
    if url:
        perintah[1:1] = ["--action=buka=Buka", "--wait"]
    try:
        proses = subprocess.Popen(perintah, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        if url:
            threading.Thread(target=_tunggu_klik, args=(proses, url), daemon=True).start()
    except OSError:
        pass
    try:
        subprocess.Popen([sys.executable, str(AKAR / "memo-bunyi.py"), bunyi],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        pass
