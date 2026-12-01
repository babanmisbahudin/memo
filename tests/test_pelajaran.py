"""Uji pengambil catatan pelajaran koding: ketat — pertanyaan yang tidak terkait tidak boleh dapat catatan."""
import os, pathlib, sqlite3, sys, tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import pelajaran_pola as pp

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")

db = os.path.join(tempfile.mkdtemp(), "p.db")
d = sqlite3.connect(db)
d.execute("CREATE VIRTUAL TABLE potongan USING fts5(teks, proyek UNINDEXED, jenis UNINDEXED, jalur UNINDEXED, tanggal UNINDEXED)")
SQL = ("## PostgreSQL: index tidak terpakai karena LOWER() di kolom\nQuery WHERE LOWER(email) tidak memakai index biasa pada email. "
       "Buat index fungsional CREATE INDEX ON orders (LOWER(email)); lalu cek dengan EXPLAIN ANALYZE.")
STOK = ("## PostgreSQL: mengurangi stok dengan aman\nUPDATE produk SET stok = stok - 1 WHERE id = $1 AND stok > 0 RETURNING stok; "
        "atomik, aman dari balapan pesanan bersamaan.")
LAIN = "## Catatan proyek lain\nIsi log percakapan biasa tentang postgres index stok lower email."
for teks, proyek in [(SQL, "pelajaran"), (STOK, "pelajaran"), (LAIN, "memo")]:
    d.execute("INSERT INTO potongan(teks,proyek,jenis,jalur,tanggal) VALUES(?,?,?,?,?)", (teks, proyek, "dok", "x", ""))
d.commit(); d.close()

# --- relevan
h = pp.cari("Query PostgreSQL lambat padahal ada index biasa di kolom email, WHERE LOWER(email)", db)
cek("pertanyaan SQL mendapat catatan index", len(h) >= 1 and "index fungsional" in h[0])
h = pp.cari("bagaimana mengurangi stok produk postgres dengan aman untuk pesanan bersamaan", db)
cek("pertanyaan stok mendapat catatan stok", len(h) >= 1 and "stok = stok - 1" in h[0])
cek("maksimal dua potongan", len(pp.cari("postgres index email lower stok produk pesanan aman", db)) <= 2)
cek("catatan dipotong 700 huruf", all(len(x) <= pp.MAKS_HURUF for x in pp.cari("postgres index email lower", db)))

# --- tidak relevan: harus nol catatan
for q in ["Buka folder Documents", "Berapa 17 dikali 23? Jawab singkat.", "halo", "",
          "Tulis fungsi Python yang membaca file CSV dan mengembalikan 5 baris dengan nilai kolom total terbesar",
          "Jelaskan perbedaan async dan await di JavaScript untuk pemula"]:
    cek(f"tanpa catatan: {q[:40]!r}", pp.cari(q, db) == [])
cek("hanya proyek pelajaran (log proyek lain diabaikan)", all("Isi log percakapan" not in x for x in pp.cari("postgres index stok lower email", db)))

# --- sisipkan & ketahanan
q = "Query PostgreSQL lambat padahal ada index biasa di kolom email, WHERE LOWER(email)"
cek("sisipkan menambah CATATAN RELEVAN", pp.sisipkan(q, db).startswith("CATATAN RELEVAN") and pp.sisipkan(q, db).endswith(f"PERTANYAAN: {q}"))
cek("tanpa catatan: pertanyaan apa adanya", pp.sisipkan("halo", db) == "halo")
cek("basis data tidak ada: aman", pp.cari(q, "/tidak/ada.db") == [] and pp.sisipkan(q, "/tidak/ada.db") == q)

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
