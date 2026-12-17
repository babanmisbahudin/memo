"""Mengenali panggilan "Memo" dari hasil transkrip, tanpa mikrofon dan tanpa model.

Murni pustaka bawaan supaya bisa diuji dengan python3 sistem; mikrofon, VAD,
dan whisper ada di memo-dengar.py.
"""

import array
import collections
import math
import re

LAJU = 16000
BLOK = 1600                  # 100 ms, dalam sampel
BYTE_BLOK = BLOK * 2         # s16le
DETIK_BLOK = BLOK / LAJU

TUNGGU_PERINTAH = 8.0        # "Memo" saja -> perintah boleh menyusul selama ini

SAPAAN = r"(?:halo|hallo|hai|hei|hey|eh|oi|oke|ok|woi)"
POLA_PANGGIL = re.compile(rf"^\W*(?:{SAPAAN}\W+)*memo\b\W*(.*)$", re.IGNORECASE | re.DOTALL)

# Salah dengar yang benar-benar muncul saat uji 2026-12-17, bukan tebakan.
SALAH_DENGAR = {"yuto": "youtube", "voluma": "volume"}

# Petunjuk kata untuk whisper. Sengaja pendek: daftar yang lebih panjang membuat
# model mengarang isinya sendiri ("Memo, kecilkan, volume, layar, lagu, ...").
PETUNJUK = "Memo YouTube volume"

# Karangan whisper saat yang terdengar hanya derau. Tidak berbahaya saat siaga
# (tidak diawali "memo"), tetapi bisa dikira perintah sesudah "Memo" saja.
KARANGAN = {"terima kasih", "terima kasih telah menonton", "selamat tinggal", "sampai jumpa",
            PETUNJUK.lower()}
# Ucapan asli di uji itu -0,22..-0,68; derau -0,95..-1,94.
LOGPROB_MIN = -0.9


def _polos(teks):
    return re.sub(r"[^\w\s]", " ", str(teks or "").lower()).split()


def layak(logprob, teks):
    """False untuk derau yang dikarang menjadi kata-kata."""
    kata = _polos(teks)
    if not kata or logprob < LOGPROB_MIN or " ".join(kata) in KARANGAN:
        return False
    # "mampus, mampus, mampus": kata yang sama diulang-ulang.
    return not (len(kata) >= 3 and len(set(kata)) == 1)


def rapikan_dengar(teks):
    return re.sub(r"\w+", lambda m: SALAH_DENGAR.get(m.group(0).lower(), m.group(0)), str(teks or "")).strip()


def pisah_panggilan(teks):
    """Perintah sesudah "Memo" ("" bila hanya dipanggil), atau None bila bukan panggilan."""
    m = POLA_PANGGIL.match(str(teks or ""))
    if not m:
        return None
    sisa = m.group(1).strip()
    lagi = POLA_PANGGIL.match(sisa)          # "Memo, Memo, buka ..."
    if lagi:
        sisa = lagi.group(1).strip()
    return rapikan_dengar(sisa) if _polos(sisa) else ""


def rms(blok):
    """Kekerasan 0..1 dari satu blok s16le."""
    a = array.array("h", blok)
    return math.sqrt(sum(x * x for x in a) / len(a)) / 32768.0 if a else 0.0


class Pemotong:
    """Memotong aliran mikrofon menjadi ucapan berdasarkan kekerasan suara.

    Saringan murah agar VAD dan whisper tidak bekerja saat ruangan sepi.
    Ambang mengikuti derau latar: naik pelan, turun cepat.
    """

    AMBANG_MIN = 0.012
    KALI_LATAR = 2.0
    HENING = 8               # blok hening penutup ucapan (0,8 dtk)
    MAKS = 150               # 15 dtk
    MIN_BERSUARA = 3         # bunyi lebih pendek dari 0,3 dtk = ketukan, klik
    AWALAN = 4               # blok sebelum ucapan terdeteksi ikut disimpan

    def __init__(self):
        self.latar = 0.006
        self.ulang()

    def ulang(self):
        self._awal = collections.deque(maxlen=self.AWALAN)
        self._isi = None
        self._hening = self._bersuara = 0

    @property
    def merekam(self):
        return self._isi is not None

    def masuk(self, blok):
        r = rms(blok)
        keras = r > max(self.AMBANG_MIN, self.latar * self.KALI_LATAR)
        self.latar += (r - self.latar) * (0.2 if r < self.latar else 0.003)
        if self._isi is None:
            self._awal.append(blok)
            if not keras:
                return None
            self._isi = list(self._awal)
            self._hening, self._bersuara = 0, 1
            return None
        self._isi.append(blok)
        if keras:
            self._hening = 0
            self._bersuara += 1
        else:
            self._hening += 1
        if self._hening < self.HENING and len(self._isi) < self.MAKS:
            return None
        ucapan = b"".join(self._isi) if self._bersuara >= self.MIN_BERSUARA else None
        self.ulang()
        return ucapan


class Siaga:
    """Siaga -> (dipanggil) -> menunggu perintah -> siaga."""

    def __init__(self, tunggu=TUNGGU_PERINTAH):
        self._tunggu = tunggu
        self._batas = None

    def menunggu(self, waktu):
        return self._batas is not None and waktu <= self._batas

    def terima(self, teks, mulai, selesai):
        """("abaikan", None) | ("panggil", None) | ("perintah", teks).

        `mulai`/`selesai` = waktu ucapannya, bukan waktu selesai diolah, jadi
        lambatnya whisper tidak memakan jatah menunggu pengguna.
        """
        perintah = pisah_panggilan(teks)
        if perintah is None:
            if not self.menunggu(mulai):
                self._batas = None
                return "abaikan", None
            perintah = rapikan_dengar(teks)
            if not _polos(perintah):
                return "abaikan", None
        if perintah:
            self._batas = None
            return "perintah", perintah
        self._batas = selesai + self._tunggu
        return "panggil", None
