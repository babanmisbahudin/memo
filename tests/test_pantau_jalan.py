"""Uji pantau_jalan — semua ketergantungan palsu: tanpa jaringan, docker, thread, atau notifikasi sungguhan."""
import json, os, pathlib, sys, tempfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import pantau_jalan as pj
import pantau_pola as pola

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")


class Dunia:
    """Jam, hasil pemeriksaan, notifikasi, dan diagnosis palsu."""
    def __init__(self, hasil=None, diag=("Penyebab: drive belum siap.", "lokal"), diag_galat=None):
        self.t = 0.0
        self.hasil = hasil if hasil is not None else {}
        self.kabar, self.dijalankan, self.diag_panggilan, self.cetakan = [], [], [], []
        self.diag, self.diag_galat = diag, diag_galat
    def jam(self): return self.t
    def waktu(self): return 1_000_000.0 + self.t
    def jalankan(self, c):
        self.dijalankan.append((self.t, c["nama"]))
        return self.hasil.get(c["nama"], (True, "ok"))
    def kabarkan(self, aplikasi, judul, pesan="", **kw):
        self.kabar.append({"aplikasi": aplikasi, "judul": judul, "pesan": pesan, **kw})
    def diagnosis(self, c, alasan, riwayat, urut, opsi=None):
        self.diag_panggilan.append({"cek": c, "alasan": alasan, "riwayat": riwayat, "urut": urut, "opsi": opsi})
        if self.diag_galat:
            raise self.diag_galat
        return self.diag
    def cetak(self, teks): self.cetakan.append(teks)


def buat(dunia, dir_, data="__awal__", db=None):
    jalur = os.path.join(dir_, "pantau.json")
    if data != "__awal__":
        pathlib.Path(jalur).write_text(data if isinstance(data, str) else json.dumps(data))
    return pj.Pantau(jalur, db or os.path.join(dir_, "pantau.db"), dunia.kabarkan, jam=dunia.jam,
                     waktu=dunia.waktu, jalankan=dunia.jalankan, diagnosis=dunia.diagnosis,
                     mulai=lambda f: f(), cetak=dunia.cetak)

DUA = {"cek": [{"nama": "web", "jenis": "http", "target": "http://localhost", "tiap": 10},
               {"nama": "ssd", "jenis": "mount", "target": "/mnt/x", "tiap": 30}]}

with tempfile.TemporaryDirectory() as d:
    # ---- konfigurasi tidak ada: dibuat dari isi awal ----
    w = Dunia(); p = buat(w, d)
    cek("tanpa berkas: 5 pemeriksaan awal", len(p.cek) == 5)
    cek("tanpa berkas: berkas ditulis", json.loads(pathlib.Path(d, "pantau.json").read_text()) == pola.ISI_AWAL)

with tempfile.TemporaryDirectory() as d:
    # ---- konfigurasi rusak: dipakai isi awal, berkas tidak ditimpa, satu kabar ----
    w = Dunia(); p = buat(w, d, data="{ ini bukan json")
    cek("rusak: memakai isi awal", len(p.cek) == 5)
    cek("rusak: berkas tidak ditimpa", pathlib.Path(d, "pantau.json").read_text() == "{ ini bukan json")
    cek("rusak: satu notifikasi", len([k for k in w.kabar if "onfigurasi" in k["judul"]]) == 1)
    cek("rusak: tercetak", any("pantau.json" in c for c in w.cetakan))

with tempfile.TemporaryDirectory() as d:
    # ---- entri tidak sah dilewati, peringatan tercetak ----
    w = Dunia(); p = buat(w, d, data={"cek": [DUA["cek"][0], {"nama": "rusak", "jenis": "x", "target": "y"}]})
    cek("entri rusak dilewati", [c["nama"] for c in p.cek] == ["web"])
    cek("peringatan tercetak", any("rusak" in c for c in w.cetakan))

with tempfile.TemporaryDirectory() as d:
    # ---- penjadwalan ----
    w = Dunia(); p = buat(w, d, data=DUA)
    p.putaran()
    cek("putaran pertama: semua jalan", sorted(n for _, n in w.dijalankan) == ["ssd", "web"])
    w.t = 5; p.putaran()
    cek("belum waktunya: tidak jalan", len(w.dijalankan) == 2)
    w.t = 10; p.putaran()
    cek("web jalan lagi di t=10, ssd belum", [n for t, n in w.dijalankan if t == 10] == ["web"])
    w.t = 5; p.putaran(paksa=True)
    cek("paksa: semua jalan", sorted(n for t, n in w.dijalankan if t == 5) == ["ssd", "web"])

with tempfile.TemporaryDirectory() as d:
    # ---- alur turun -> diagnosis -> pulih ----
    w = Dunia(hasil={"ssd": (False, "tidak ter-mount")})
    data = {**DUA, "ai": {"urut": ["lokal", "anthropic"], "anthropic_model": "claude-haiku-5-5"}}
    p = buat(w, d, data=data)
    p.putaran()
    cek("gagal pertama: belum ada kabar", w.kabar == [])
    w.t = 30; p.putaran()
    judul = [k["judul"] for k in w.kabar]
    cek("gagal kedua: kabar turun + diagnosis", judul == ["ssd turun", "ssd: kemungkinan penyebab"])
    turun = w.kabar[0]
    cek("kabar turun mendesak dengan bunyi error", turun["mendesak"] is True and turun["bunyi"] == "error"
        and turun["pesan"] == "tidak ter-mount" and turun["aplikasi"] == "Pantau")
    cek("kabar diagnosis berisi teks AI", w.kabar[1]["pesan"] == "Penyebab: drive belum siap.")
    dp = w.diag_panggilan[0]
    cek("diagnosis menerima cek, alasan, urut, dan opsi ai",
        dp["cek"]["nama"] == "ssd" and dp["alasan"] == "tidak ter-mount" and dp["urut"] == ["lokal", "anthropic"]
        and dp["opsi"]["anthropic_model"] == "claude-haiku-5-5")
    cek("diagnosis menerima riwayat", dp["riwayat"] and dp["riwayat"][0]["status"] == "turun")
    r = p.riwayat.terakhir("ssd")
    cek("riwayat: turun beserta diagnosis dan penyedia",
        r[0]["status"] == "turun" and r[0]["diagnosis"] == "Penyebab: drive belum siap." and r[0]["penyedia"] == "lokal")
    pill = p.putaran()
    cek("pill: satu turun, sub memuat diagnosis", pill["angka"] == 1 and "drive belum siap" in pill["sub"])
    cek("pill: id dan judul", pill["id"] == "pantau" and pill["judul"] == "Pantau" and pill["aktif"] is True)
    w.t = 60; p.putaran(); w.t = 90; p.putaran()
    cek("tetap turun: tidak spam", len(w.kabar) == 2 and len(w.diag_panggilan) == 1)
    w.hasil["ssd"] = (True, "ter-mount"); w.t = 150; pill = p.putaran()
    pulih = w.kabar[-1]
    cek("pulih: kabar dengan bunyi tepuk", pulih["judul"] == "ssd pulih" and pulih["bunyi"] == "tepuk"
        and "2 menit" in pulih["pesan"])
    cek("pulih: pill normal tanpa angka", "angka" not in pill and "normal" in pill["sub"])
    cek("pulih: riwayat tercatat", p.riwayat.terakhir("ssd")[0]["status"] == "pulih")

with tempfile.TemporaryDirectory() as d:
    # ---- beri_tahu=False: tanpa kabar dan tanpa diagnosis ----
    w = Dunia(hasil={"web": (False, "x")}); p = buat(w, d, data=DUA)
    p.putaran(beri_tahu=False); w.t = 10; p.putaran(beri_tahu=False)
    cek("beri_tahu=False: tidak ada kabar dan diagnosis", w.kabar == [] and w.diag_panggilan == [])
    cek("hasil terakhir tersedia untuk --status", p.hasil["web"] == (False, "x") and p.hasil["ssd"][0] is True)

with tempfile.TemporaryDirectory() as d:
    # ---- diagnosis kosong atau galat ----
    w = Dunia(hasil={"web": (False, "x")}, diag=(None, None)); p = buat(w, d, data=DUA)
    p.putaran(); w.t = 10; p.putaran()
    cek("diagnosis kosong: hanya kabar turun", [k["judul"] for k in w.kabar] == ["web turun"])
    w = Dunia(hasil={"web": (False, "x")}, diag_galat=RuntimeError("meledak")); p = buat(w, d, data=DUA)
    p.putaran(); w.t = 10; p.putaran()
    cek("diagnosis galat: tidak crash, kabar turun tetap ada", [k["judul"] for k in w.kabar] == ["web turun"]
        and any("meledak" in c for c in w.cetakan))

with tempfile.TemporaryDirectory() as d:
    # ---- batas diagnosis saat naik-turun cepat ----
    w = Dunia(hasil={"web": (False, "x")}); p = buat(w, d, data=DUA)
    p.putaran(); w.t = 10; p.putaran()                       # turun, diagnosis #1
    w.hasil["web"] = (True, "ok"); w.t = 20; p.putaran()     # pulih
    w.hasil["web"] = (False, "x"); w.t = 30; p.putaran(); w.t = 40; p.putaran()   # turun lagi
    cek("turun lagi <10 menit: tanpa diagnosis kedua", len(w.diag_panggilan) == 1)
    w.hasil["web"] = (True, "ok"); w.t = 50; p.putaran()
    w.hasil["web"] = (False, "x"); w.t = 700; p.putaran(); w.t = 710; p.putaran()
    cek("turun lagi >=10 menit: diagnosis lagi", len(w.diag_panggilan) == 2)

with tempfile.TemporaryDirectory() as d:
    # ---- daftar kosong ----
    w = Dunia(); p = buat(w, d, data={"cek": []})
    pill = p.putaran()
    cek("daftar kosong: tidak crash, pill menjelaskan", "tidak ada" in pill["sub"] and w.dijalankan == [])

with tempfile.TemporaryDirectory() as d:
    # ---- riwayat tidak bisa ditulis: pantau tetap jalan ----
    w = Dunia(hasil={"web": (False, "x")}); p = buat(w, d, data=DUA, db="/proc/mustahil/pantau.db")
    p.putaran(); w.t = 10; p.putaran()
    cek("db mustahil: tetap memberi kabar", [k["judul"] for k in w.kabar][:1] == ["web turun"])

with tempfile.TemporaryDirectory() as d:
    # ---- pill saat dua turun ----
    w = Dunia(hasil={"web": (False, "x"), "ssd": (False, "y")}, diag=(None, None)); p = buat(w, d, data=DUA)
    p.putaran(); w.t = 30; pill = p.putaran()
    cek("pill: dua turun", pill["angka"] == 2 and "web" in pill["sub"] and "ssd" in pill["sub"])

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
