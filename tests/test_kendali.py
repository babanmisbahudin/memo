"""Uji perintah kendali laptop. Semua proses dipalsukan: volume, layar, dan musik asli tidak disentuh."""
import os
import pathlib
import subprocess
import sys
import tempfile

d = tempfile.mkdtemp()
os.environ["MEMO_BACKLIGHT"] = d
os.makedirs(f"{d}/layar")
pathlib.Path(f"{d}/layar/brightness").write_text("500\n")
pathlib.Path(f"{d}/layar/max_brightness").write_text("1000\n")
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import kendali_laptop as kl  # noqa: E402
import kendali_pola as kp  # noqa: E402

gagal = lolos = 0


def cek(label, dapat, harap):
    global gagal, lolos
    if dapat == harap:
        lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}: {dapat!r} != {harap!r}")


def v(cara, n, jenis="volume"):
    return {"jenis": jenis, "cara": cara, "nilai": n}


def m(cara):
    return {"jenis": "musik", "cara": cara}


def r(nama):
    return {"jenis": "rawat", "nama": nama}


for teks, harap in [
    ("kecilkan volume", v("turun", 10)), ("Kecilkan volumenya dong.", v("turun", 10)), ("besarin suara", v("naik", 10)),
    ("naikkan volume 20", v("naik", 20)), ("naikkan volume ke 80 persen", v("jadi", 80)), ("volume 50%", v("jadi", 50)),
    ("volume lima puluh persen", v("jadi", 50)), ("volume dua puluh lima", v("jadi", 25)), ("volume maksimal", v("jadi", 100)),
    ("volume 900", v("jadi", 100)), ("tolong kecilin suara laptop sedikit", v("turun", 10)), ("kerasin musiknya", v("naik", 10)),
    ("terangkan layar", v("naik", 10, "kecerahan")), ("redupkan layar", v("turun", 10, "kecerahan")),
    ("kecerahan 40 persen", v("jadi", 40, "kecerahan")), ("turunkan kecerahan layar", v("turun", 10, "kecerahan")),
    ("bisukan", {"jenis": "bisu", "nyala": True}), ("matikan suara", {"jenis": "bisu", "nyala": True}),
    ("nyalakan suara", {"jenis": "bisu", "nyala": False}),
    ("jeda musik", m("jeda")), ("stop", m("jeda")), ("matikan musik", m("jeda")), ("lanjutkan lagunya", m("lanjut")),
    ("putar lagu berikutnya", m("berikutnya")), ("ganti lagu", m("berikutnya")), ("lagu sebelumnya", m("sebelumnya")),
    ("kunci layar", {"jenis": "kunci"}), ("Kunci layarnya dong", {"jenis": "kunci"}),
    ("makan", r("makan")), ("makan dulu ya", r("makan")), ("mandi", r("mandi")), ("cebok", r("cebok")),
    ("tidur sana", None), ("tidur", r("tidur")), ("minum obat", r("obat")),
    # Bukan perintah: harus sampai ke AI atau ke pengenal "buka".
    ("kenapa volumenya kecil", None), ("aku mau makan", None), ("makan apa yang enak", None), ("matikan laptop", None),
    ("hapus semua file", None), ("buka youtube", None), ("putar lofi di youtube", None), ("jam berapa sekarang", None),
    ("volume kubus itu apa", None), ("matikan", None), ("", None), (None, None),
]:
    cek(f"pahami {teks!r}", kp.pahami(teks), harap)

catatan = []


def palsu(keluaran="", kode=0, galat=""):
    def proses(argv, timeout=5):
        catatan.append(argv)
        isi = "Volume: 0.95\n" if argv[:2] == ["wpctl", "get-volume"] else keluaran
        return subprocess.CompletedProcess(argv, kode, isi, galat)
    return proses


def jalan(aksi, **k):
    catatan.clear()
    return kl.jalankan(aksi, palsu(**k))


cek("volume mentok 100", jalan(v("naik", 10)), (True, "Volume 100 persen."))
cek("volume: perintah wpctl", catatan[1], ["wpctl", "set-volume", kl.SINK, "100%"])
cek("volume naik menyalakan suara yang bisu", catatan[2], ["wpctl", "set-mute", kl.SINK, "0"])
cek("volume turun", jalan(v("turun", 10)), (True, "Volume 85 persen."))
cek("kecerahan turun", (jalan(v("turun", 10, "kecerahan")), catatan[0][-2:]), ((True, "Kecerahan 40 persen."), ["layar", "400"]))
cek("kecerahan tidak pernah gelap total", (jalan(v("jadi", 0, "kecerahan")), catatan[0][-1]), ((True, "Kecerahan 5 persen."), "50"))
cek("musik tanpa pemutar", jalan(m("jeda"), kode=1), (False, "Tidak ada musik yang bisa kuatur sekarang."))
cek("rawat diterima", jalan(r("makan"), keluaran="(true,)\n"), (True, "Nyam, makasih!"))
cek("rawat ditolak", jalan(r("obat"), keluaran="(false,)\n"), (False, "Aku lagi sehat, tidak perlu obat."))
cek("extension lama", "logout" in jalan(r("mandi"), kode=1, galat="GDBus.Error:org.freedesktop.DBus.Error.UnknownMethod")[1], True)


def hilang(argv, timeout=5):
    raise FileNotFoundError(2, "tidak ada", argv[0])


cek("program tidak terpasang", kl.jalankan(m("jeda"), hilang), (False, "Program playerctl belum terpasang."))

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
