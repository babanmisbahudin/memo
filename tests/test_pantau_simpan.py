"""Uji pantau_simpan — SQLite di direktori sementara."""
import os, pathlib, sys, tempfile, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
from pantau_simpan import Riwayat

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")

with tempfile.TemporaryDirectory() as d:
    jalur = os.path.join(d, "sub", "pantau.db")          # folder induk belum ada
    r = Riwayat(jalur)
    cek("aktif, folder induk dibuat", r.aktif and os.path.exists(jalur))

    a = r.catat(100.0, "web", "turun", "connection refused")
    b = r.catat(200.0, "web", "pulih", "setelah 1 menit")
    c = r.catat(150.0, "disk", "turun", "93%")
    cek("catat mengembalikan id berurutan", isinstance(a, int) and b == a + 1 and c == b + 1)

    cek("diagnosis awalnya kosong", r.terakhir("web")[1]["diagnosis"] is None)
    r.isi_diagnosis(a, "Container mati.", "lokal")
    baris = r.terakhir("web")
    cek("terbaru lebih dulu", [x["status"] for x in baris] == ["pulih", "turun"])
    cek("diagnosis dan penyedia tersimpan",
        baris[1]["diagnosis"] == "Container mati." and baris[1]["penyedia"] == "lokal")
    cek("terakhir hanya untuk nama itu", all(x["nama"] == "web" for x in baris))
    cek("batas n", len(r.terakhir("web", n=1)) == 1)
    cek("nama tak ada -> kosong", r.terakhir("tidak-ada") == [])
    cek("isi_diagnosis id tak ada tidak crash", r.isi_diagnosis(99999, "x", "lokal") is None)

    # tersimpan di berkas: buka ulang
    r2 = Riwayat(jalur)
    cek("buka ulang: data bertahan", len(r2.terakhir("web")) == 2)

    # teks dengan tanda kutip dan SQL tidak merusak (parameter, bukan string SQL)
    aneh = r.catat(300.0, "x'); DROP TABLE kejadian;--", "turun", "alasan ' \" ;")
    cek("teks aneh tersimpan aman", aneh is not None and len(r.terakhir("web")) == 2
        and r.terakhir("x'); DROP TABLE kejadian;--")[0]["alasan"] == "alasan ' \" ;")

    # banyak thread menulis bersamaan (diagnosis jalan di thread sendiri)
    def tulis(i):
        for k in range(20):
            r.catat(float(i * 100 + k), f"t{i}", "turun", "x")
    ts = [threading.Thread(target=tulis, args=(i,)) for i in range(4)]
    [t.start() for t in ts]; [t.join() for t in ts]
    cek("tulis bersamaan: semua baris masuk", sum(len(r.terakhir(f"t{i}", n=100)) for i in range(4)) == 80)

    # alasan dan diagnosis dipangkas supaya basis data tidak membengkak
    panjang = r.catat(1.0, "p", "turun", "a" * 5000)
    r.isi_diagnosis(panjang, "b" * 5000, "lokal")
    x = r.terakhir("p")[0]
    cek("alasan dipangkas", len(x["alasan"]) <= 500)
    cek("diagnosis dipangkas", len(x["diagnosis"]) <= 1000)

# jalur tidak bisa dibuat: tidak crash, tidak aktif
r = Riwayat("/proc/tidak-bisa/pantau.db")
cek("jalur mustahil: tidak aktif", r.aktif is False)
cek("tidak aktif: catat -> None", r.catat(1.0, "a", "turun", "x") is None)
cek("tidak aktif: terakhir -> []", r.terakhir("a") == [])
cek("tidak aktif: isi_diagnosis tidak crash", r.isi_diagnosis(1, "x", "lokal") is None)

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
