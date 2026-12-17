"""Uji pengenal panggilan Memo: teks, pemotong ucapan, dan mesin siaga."""
import array
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import dengar_pola as d  # noqa: E402

gagal = lolos = 0


def cek(label, dapat, harap):
    global gagal, lolos
    if dapat == harap:
        lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}: {dapat!r} != {harap!r}")


for teks, harap in [
    ("Memo buka youtube dong", "buka youtube dong"), ("Memo, buka youtubenya dong", "buka youtubenya dong"),
    ("Halo Memo", ""), ("Memo", ""), ("Memo.", ""), ("Hei, Memo! Kunci layar.", "Kunci layar."),
    ("Memo, Memo, kunci layar", "kunci layar"), ("Memo, buka yuto", "buka youtube"),
    ("Memo kecilkan voluma", "kecilkan volume"),
    ("Halo", None), ("Besok kita makan dimana?", None), ("Memori laptop penuh", None),
    ("Tadi Memo lucu", None), ("Terima kasih.", None), ("", None), (None, None),
]:
    cek(f"panggilan {teks!r}", d.pisah_panggilan(teks), harap)

# Skor dan kalimat dari uji mikrofon sungguhan.
for lp, teks, harap in [(-0.22, "Halo Memo", True), (-0.68, "Memo, buka youtubenya dong", True),
                        (-1.32, "Yang pangsa tiga nama", False), (-0.45, "Terima kasih.", False),
                        (-0.3, "Mampus, mampus, mampus", False), (-0.3, " ", False),
                        (-0.1, "Memo YouTube volume", False)]:
    cek(f"layak {teks!r}", d.layak(lp, teks), harap)


def blok(nilai):
    return array.array("h", [nilai, -nilai] * (d.BLOK // 2)).tobytes()


SEPI, BICARA = blok(200), blok(1500)
p = d.Pemotong()
hasil = [p.masuk(b) for b in [SEPI] * 20 + [BICARA] * 10 + [SEPI] * 12]
ucapan = [h for h in hasil if h]
cek("satu ucapan terpotong", len(ucapan), 1)
cek("awalan + ucapan + penutup", len(ucapan[0]) // d.BYTE_BLOK, 3 + 10 + p.HENING)
cek("jeda 0,5 dtk tidak memutus", len([h for h in [p.masuk(b) for b in [BICARA] * 5 + [SEPI] * 5 + [BICARA] * 5 + [SEPI] * 12] if h]), 1)
cek("klik singkat dibuang", [h for h in [p.masuk(b) for b in [BICARA] + [SEPI] * 12] if h], [])
panjang = [h for h in [d.Pemotong.masuk(p, b) for b in [BICARA] * 160] if h]
cek("ucapan tanpa henti dibatasi 15 dtk", len(panjang[0]) // d.BYTE_BLOK, p.MAKS)
p = d.Pemotong()
for _ in range(3000):
    p.masuk(blok(900))
p.ulang()
cek("derau tetap (kipas) lama-lama dianggap latar", any(p.masuk(blok(900)) for _ in range(200)), False)

s = d.Siaga()
cek("bukan panggilan", s.terima("buka youtube", 0, 1), ("abaikan", None))
cek("sekaligus", s.terima("Memo buka youtube", 2, 3), ("perintah", "buka youtube"))
cek("sesudah perintah kembali siaga", s.terima("buka google", 4, 5), ("abaikan", None))
cek("dipanggil saja", s.terima("Memo", 10, 11), ("panggil", None))
cek("sedang menunggu", s.menunggu(18.9), True)
cek("perintah menyusul", s.terima("buka yuto", 18.9, 20), ("perintah", "buka youtube"))
s.terima("Memo", 30, 31)
cek("lewat 8 dtk diabaikan", s.terima("buka google", 39.1, 40), ("abaikan", None))
s.terima("Memo", 50, 51)
cek("dipanggil ulang memperpanjang", (s.terima("Memo", 58, 59), s.menunggu(66)), (("panggil", None), True))

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
