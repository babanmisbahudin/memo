"""Uji pantau_pola — murni, tanpa jaringan atau berkas."""
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import pantau_pola as p

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")

# --- sahkan: isi awal sah semua ---
daftar, urut, pering = p.sahkan(p.ISI_AWAL)
cek("isi awal: 5 pemeriksaan", len(daftar) == 5)
cek("isi awal: tanpa peringatan", pering == [])
cek("isi awal: urut bawaan lokal", urut == ["lokal"])

# --- sahkan: entri tidak sah dilewati, yang lain tetap ---
data = {"cek": [
    {"nama": "ok", "jenis": "http", "target": "http://localhost", "tiap": 30},
    {"nama": "tanpa-jenis", "target": "x"},
    {"nama": "ok", "jenis": "tcp", "target": "127.0.0.1:80"},          # nama ganda
    {"nama": "ftp", "jenis": "http", "target": "ftp://x"},             # skema salah
    {"nama": "port", "jenis": "tcp", "target": "host:99999"},          # port di luar batas
    {"nama": "dok", "jenis": "docker", "target": "a; rm -rf /"},       # nama container berbahaya
    {"nama": "mnt", "jenis": "mount", "target": "relatif/path"},       # bukan path absolut
    "bukan-objek",
    {"nama": "x" * 41, "jenis": "mount", "target": "/"},               # nama terlalu panjang
]}
daftar, _, pering = p.sahkan(data)
cek("hanya entri sah lolos", [c["nama"] for c in daftar] == ["ok"])
cek("tiap peringatan per entri tak sah", len(pering) == 8)

# --- sahkan: batas tiap dan batas disk ---
daftar, _, _ = p.sahkan({"cek": [
    {"nama": "a", "jenis": "mount", "target": "/", "tiap": 1},
    {"nama": "b", "jenis": "mount", "target": "/", "tiap": 10**9},
    {"nama": "c", "jenis": "mount", "target": "/", "tiap": "cepat"},
    {"nama": "d", "jenis": "mount", "target": "/", "tiap": True},
    {"nama": "e", "jenis": "disk", "target": "/"},
    {"nama": "f", "jenis": "disk", "target": "/", "batas": 500},
    {"nama": "g", "jenis": "disk", "target": "/", "batas": 75},
]})
t = {c["nama"]: c for c in daftar}
cek("tiap terlalu kecil -> 10", t["a"]["tiap"] == 10)
cek("tiap terlalu besar -> 86400", t["b"]["tiap"] == 86400)
cek("tiap bukan angka -> 60", t["c"]["tiap"] == 60)
cek("tiap bool -> 60", t["d"]["tiap"] == 60)
cek("disk tanpa batas -> 90", t["e"]["batas"] == 90)
cek("disk batas aneh -> 90", t["f"]["batas"] == 90)
cek("disk batas 75", t["g"]["batas"] == 75)
cek("mount tidak punya batas", "batas" not in t["a"])

# --- sahkan: struktur rusak ---
for rusak in (None, [], "x", {}, {"cek": "bukan-daftar"}):
    d, u, pr = p.sahkan(rusak)
    cek(f"rusak {rusak!r}: kosong + peringatan", d == [] and u == ["lokal"] and len(pr) == 1)

# --- sahkan: ai.urut ---
_, urut, pr = p.sahkan({"cek": [], "ai": {"urut": ["lokal", "anthropic", "ngawur", "google"]}})
cek("urut: nama tak dikenal dibuang", urut == ["lokal", "anthropic", "google"])
cek("urut: ada peringatan", len(pr) == 1)
_, urut, _ = p.sahkan({"cek": [], "ai": {"urut": ["ngawur"]}})
cek("urut kosong sah -> lokal", urut == ["lokal"])
_, urut, _ = p.sahkan({"cek": [], "ai": {"urut": "lokal"}})
cek("urut bukan daftar -> lokal", urut == ["lokal"])
_, urut, _ = p.sahkan({"cek": [], "ai": {"urut": ["google", "google", "lokal"]}})
cek("urut: duplikat dibuang", urut == ["google", "lokal"])

# --- Pemantau: satu gagal belum turun ---
m = p.Pemantau()
cek("gagal pertama: belum ada peristiwa", m.catat("web", False, "mati", 100) is None)
cek("belum dianggap turun", m.turun_sekarang() == [])
e = m.catat("web", False, "mati", 160)
cek("gagal kedua: turun", e == {"jenis": "turun", "nama": "web", "alasan": "mati", "sejak": 160})
cek("tercatat turun", m.turun_sekarang() == ["web"])
cek("gagal ketiga: tidak spam", m.catat("web", False, "mati", 220) is None)
cek("gagal keempat: tidak spam", m.catat("web", False, "mati", 280) is None)

# --- pulih ---
e = m.catat("web", True, "HTTP 200", 340)
cek("pulih: peristiwa", e == {"jenis": "pulih", "nama": "web", "lama": 180})
cek("tidak turun lagi", m.turun_sekarang() == [])
cek("sukses berikutnya: tanpa peristiwa", m.catat("web", True, "HTTP 200", 400) is None)

# --- gagal selang-seling tidak pernah turun ---
m = p.Pemantau()
hasil = [m.catat("x", ok, "a", i) for i, ok in enumerate([False, True, False, True, False])]
cek("selang-seling tidak turun", all(h is None for h in hasil))

# --- pemeriksaan saling bebas ---
m = p.Pemantau()
m.catat("a", False, "x", 1); m.catat("a", False, "x", 2)
m.catat("b", True, "ok", 2)
cek("a turun, b tidak", m.turun_sekarang() == ["a"])

# --- batas diagnosis ---
m = p.Pemantau()
cek("belum turun: tak boleh diagnosis", m.boleh_diagnosis("a", 0) is False)
m.catat("a", False, "x", 1); m.catat("a", False, "x", 2)
cek("turun: boleh diagnosis", m.boleh_diagnosis("a", 3) is True)
m.tandai_diagnosis("a", 3)
cek("sudah didiagnosis: tak boleh lagi", m.boleh_diagnosis("a", 4) is False)
m.catat("a", True, "ok", 10)                                   # pulih
m.catat("a", False, "x", 20); m.catat("a", False, "x", 30)     # turun lagi
cek("kejadian baru <10 menit: tertahan", m.boleh_diagnosis("a", 31) is False)
cek("kejadian baru >=10 menit: boleh", m.boleh_diagnosis("a", 3 + p.JEDA_DIAGNOSIS) is True)

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
