"""Mengambil catatan relevan (pelajaran koding, vault Obsidian, materi kuliah UT) untuk sebuah pertanyaan.

AI lokal tidak bisa dilatih di laptop ini, jadi "belajar" berarti: catatan terbukti di
~/ai-lokal/pengetahuan (diindeks ke pengetahuan.db oleh ~/ai-lokal/alat/indeks.py)
diselipkan ke pertanyaan yang cocok. Sengaja KETAT: tiap token tambahan memperlambat
jawaban (CPU saja), jadi pertanyaan yang tidak terkait mendapat nol catatan.
"""
import os
import pathlib
import re
import sqlite3

DB = pathlib.Path(os.environ.get("AI_PENGETAHUAN_DB") or pathlib.Path.home() / "ai-lokal" / "pengetahuan.db")
MAKS_POTONGAN = 2
MAKS_HURUF = 900
MIN_KATA_COCOK = 4          # minimal kata isi berbeda dari pertanyaan yang muncul di catatan
MIN_RASIO = 0.5             # dan minimal separuh kata isi pertanyaan (terukur: relevan 0,67-1,00; tidak relevan <=0,23)

_BUANG = set("""yang dan di ke dari untuk dengan pada ini itu atau adalah akan bisa dapat tidak nggak gak
apa apakah bagaimana gimana kenapa mengapa kapan siapa mana saya aku kamu anda kita mereka dia
tolong coba mohon dong ya sih deh juga sudah belum masih lagi saja aja lebih sangat banyak sedikit
jelaskan buatkan berikan tulis tuliskan cara membuat buat jadi agar supaya karena sebab padahal
the and for with from that this what how why can you please write make""".split())


def kata_isi(teks):
    return [k for k in dict.fromkeys(re.findall(r"[a-z0-9_]{3,}", (teks or "").lower())) if k not in _BUANG]


def cari(pertanyaan, db=None):
    """Daftar teks catatan relevan (maks MAKS_POTONGAN, dipotong MAKS_HURUF). Kosong bila tak ada yang cocok."""
    kata = kata_isi(pertanyaan)
    path = pathlib.Path(db) if db else DB
    if len(kata) < MIN_KATA_COCOK or not path.exists():
        return []
    try:
        d = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
        baris = d.execute(
            "SELECT teks FROM potongan WHERE potongan MATCH ? AND proyek IN ('pelajaran', 'obsidian', 'kuliah') "
            "ORDER BY bm25(potongan) LIMIT 6", (" OR ".join(f'"{k}"' for k in kata),)).fetchall()
        d.close()
    except sqlite3.Error:
        return []
    hasil = []
    for (teks,) in baris:
        kecil = teks.lower()
        cocok = sum(1 for k in kata if re.search(rf"\b{re.escape(k)}", kecil))
        # Kata umum ("nilai", "kolom", "file") bisa cocok kebetulan; rasio menahan salah kena.
        if cocok >= MIN_KATA_COCOK and cocok / len(kata) >= MIN_RASIO:
            hasil.append((cocok, teks))
    hasil.sort(key=lambda x: -x[0])
    return [t[:MAKS_HURUF].rstrip() for _, t in hasil[:MAKS_POTONGAN]]


def sisipkan(pertanyaan, db=None):
    """Pertanyaan + catatan relevan (bila ada). Tanpa catatan, pertanyaan dikembalikan apa adanya."""
    catatan = cari(pertanyaan, db)
    if not catatan:
        return pertanyaan
    return "CATATAN RELEVAN (terbukti, utamakan ini):\n" + "\n\n".join(catatan) + f"\n\nPERTANYAAN: {pertanyaan}"
