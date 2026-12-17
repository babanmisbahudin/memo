"""Memahami perintah kendali laptop: volume, kecerahan, musik, kunci layar, rawat Memo.

Murni. Seluruh kalimat harus cocok, bukan sebagian, supaya pertanyaan seperti
"kenapa volumenya kecil" tetap sampai ke AI.

Aksi:
  {"jenis": "volume" | "kecerahan", "cara": "naik" | "turun" | "jadi", "nilai": 0..100}
  {"jenis": "bisu", "nyala": bool}
  {"jenis": "musik", "cara": "jeda" | "lanjut" | "berikutnya" | "sebelumnya"}
  {"jenis": "kunci"}
  {"jenis": "rawat", "nama": "makan" | "mandi" | "cebok" | "tidur" | "obat"}
"""

import re

LANGKAH = 10

AWAL = {"memo", "tolong", "coba", "please", "plis", "hai", "hei", "halo", "eh", "ayo", "yuk", "bisa", "bantu"}
AKHIR = {"dong", "donk", "ya", "yah", "yuk", "sih", "deh", "please", "plis", "sekarang", "aja", "saja", "memo",
         "nggak", "gak", "ga", "enggak", "dulu", "sedikit", "dikit", "lagi"}

SATUAN = {"nol": 0, "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5, "enam": 6, "tujuh": 7,
          "delapan": 8, "sembilan": 9}
KHUSUS = {"sepuluh": 10, "sebelas": 11, "seratus": 100, "setengah": 50, "separuh": 50,
          "penuh": 100, "maksimal": 100, "maksimum": 100, "full": 100, "minimal": 0}

NAIK = r"(?:naikkan|naikan|naikin|tambah(?:kan|in)?|besarkan|besarin|gedein|tinggikan|keraskan|kerasin|kencangkan|kencengin)"
TURUN = r"(?:turunkan|turunin|kurangi|kurangin|kecilkan|kecilin|rendahkan|pelankan|pelanin)"
SUARA = r"(?:volume|suara|audio|musik|lagu)(?:nya)?(?: (?:laptop|speaker|musik|lagu))?"
TERANG = r"(?:terangkan|terangin|cerahkan|cerahin)"
REDUP = r"(?:redupkan|redupin|gelapkan|gelapin)"
CAHAYA = r"(?:kecerahan|brightness|cahaya)(?:nya)?(?: (?:layar|laptop|monitor))?"
LAYAR = r"(?:layar|monitor)(?:nya)?"
LAGU = r"(?:musik|lagu|video|media)(?:nya)?"
KE = r"(?:(?P<ke>ke|jadi|menjadi|sampai|di)? ?(?P<n>\S+(?: puluh(?: (?!persen)\S+)?| belas)?)(?: persen)?)"


def angka(teks):
    """"50", "lima puluh", "maksimal" -> 0..100, atau None."""
    t = str(teks or "").strip().rstrip("%").strip()
    if t.isdigit():
        return min(100, int(t))
    if t in KHUSUS:
        return KHUSUS[t]
    if t in SATUAN:
        return SATUAN[t]
    m = re.fullmatch(r"(\w+) belas", t)
    if m and m.group(1) in SATUAN:
        return 10 + SATUAN[m.group(1)]
    m = re.fullmatch(r"(\w+) puluh(?: (\w+))?", t)
    if m and m.group(1) in SATUAN and (m.group(2) is None or m.group(2) in SATUAN):
        return SATUAN[m.group(1)] * 10 + SATUAN.get(m.group(2), 0)
    return None


def _rapikan(teks):
    kata = re.sub(r"[^\w\s%]", " ", str(teks or "").lower()).replace("%", " persen").split()
    while kata and kata[0] in AWAL:
        kata.pop(0)
    while len(kata) > 1 and kata[-1] in AKHIR:
        kata.pop()
    return " ".join(kata)


def _tingkat(t, jenis, naik, turun, benda):
    """Volume dan kecerahan memakai bentuk kalimat yang sama."""
    for cara, kerja in (("naik", naik), ("turun", turun)):
        m = re.fullmatch(rf"{kerja} {benda}(?: {KE})?", t)
        if not m:
            continue
        if m.group("n") is None:
            return {"jenis": jenis, "cara": cara, "nilai": LANGKAH}
        n = angka(m.group("n"))
        if n is None:
            return None
        return {"jenis": jenis, "cara": "jadi" if m.group("ke") else cara, "nilai": n}
    m = re.fullmatch(rf"(?:(?:atur|set|ubah|bikin|buat) )?{benda} {KE}", t)
    n = angka(m.group("n")) if m else None
    return None if n is None else {"jenis": jenis, "cara": "jadi", "nilai": n}


def pahami(teks):
    t = _rapikan(teks)
    if not t:
        return None

    aksi = (_tingkat(t, "volume", NAIK, TURUN, SUARA)
            or _tingkat(t, "kecerahan", rf"(?:{NAIK}|{TERANG})", rf"(?:{TURUN}|{REDUP})", CAHAYA))
    if aksi:
        return aksi
    for cara, kerja in (("naik", TERANG), ("turun", REDUP)):
        if re.fullmatch(rf"{kerja} {LAYAR}", t):
            return {"jenis": "kecerahan", "cara": cara, "nilai": LANGKAH}

    if re.fullmatch(r"(?:bisukan|mute|matikan|matiin|diamkan|heningkan)(?: (?:suara|volume|audio)(?:nya)?)(?: laptop)?|mute|bisukan", t):
        return {"jenis": "bisu", "nyala": True}
    if re.fullmatch(r"(?:nyalakan|nyalain|hidupkan|hidupin|aktifkan) (?:suara|volume|audio)(?:nya)?(?: laptop)?|unmute", t):
        return {"jenis": "bisu", "nyala": False}

    if re.fullmatch(rf"(?:(?:putar(?:kan)?|mainkan|ganti|setel|ke) )?{LAGU} (?:berikutnya|selanjutnya|berikut|lain)"
                    rf"|(?:ganti|skip|lewati|next|lewatin|gantiin)(?: {LAGU})?|(?:berikutnya|selanjutnya)", t):
        return {"jenis": "musik", "cara": "berikutnya"}
    if re.fullmatch(rf"(?:(?:putar(?:kan)?|mainkan|ke) )?{LAGU} (?:sebelumnya|tadi)|previous", t):
        return {"jenis": "musik", "cara": "sebelumnya"}
    if re.fullmatch(rf"(?:jeda|pause|stop|setop|hentikan|berhentikan|berhentiin)(?: {LAGU})?|(?:matikan|matiin) {LAGU}", t):
        return {"jenis": "musik", "cara": "jeda"}
    if re.fullmatch(rf"(?:lanjut|lanjutkan|lanjutin|play|resume)(?: {LAGU})?|(?:putar|mainkan|nyalakan|setel) {LAGU}", t):
        return {"jenis": "musik", "cara": "lanjut"}

    if re.fullmatch(r"(?:kunci|kunciin|kuncikan|lock) (?:layar|laptop|komputer|monitor|pc)(?:nya)?", t):
        return {"jenis": "kunci"}

    for nama, pola in (("makan", r"(?:kamu |waktunya )?makan|(?:kasih|beri) makan|suapin|suapi"),
                       ("mandi", r"(?:kamu |waktunya )?mandi|mandikan|mandiin"),
                       ("cebok", r"(?:kamu |waktunya )?cebok|cebokin|cebokkan"),
                       ("tidur", r"(?:kamu |waktunya )?(?:tidur|bobo|bobok)|tidurkan|tidurin"),
                       ("obat", r"(?:kamu |waktunya )?minum obat|obati|obatin|(?:kasih|beri) obat")):
        if re.fullmatch(pola, t):
            return {"jenis": "rawat", "nama": nama}
    return None


def uraian(aksi):
    j = aksi["jenis"]
    if j in ("volume", "kecerahan"):
        return f"{j} {aksi['cara']} {aksi['nilai']}%"
    if j == "bisu":
        return "bisukan suara" if aksi["nyala"] else "nyalakan suara"
    return {"musik": f"musik {aksi.get('cara')}", "kunci": "kunci layar", "rawat": f"Memo {aksi.get('nama')}"}[j]
