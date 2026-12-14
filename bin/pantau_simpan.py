"""Riwayat pantau Memo di SQLite (~/.local/state/memo/pantau.db).

Hanya mencatat perubahan status (turun, pulih) beserta diagnosis AI-nya, bukan tiap
pemeriksaan, jadi ukurannya kecil. Bila berkas tidak bisa dibuka atau ditulis,
Riwayat tetap bisa dipakai tetapi diam (aktif=False): pantau tidak boleh mati karena ini.
Aman dipakai dari beberapa thread (diagnosis berjalan di thread sendiri).
"""

import pathlib
import sqlite3
import threading

ALASAN_MAKS = 500
DIAGNOSIS_MAKS = 1000


class Riwayat:
    def __init__(self, jalur):
        self.aktif = False
        self._db = None
        self._kunci = threading.Lock()
        try:
            pathlib.Path(jalur).parent.mkdir(parents=True, exist_ok=True)
            self._db = sqlite3.connect(str(jalur), check_same_thread=False)
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS kejadian ("
                "id INTEGER PRIMARY KEY AUTOINCREMENT, waktu REAL NOT NULL, nama TEXT NOT NULL, "
                "status TEXT NOT NULL, alasan TEXT NOT NULL DEFAULT '', diagnosis TEXT, penyedia TEXT)")
            self._db.commit()
            self.aktif = True
        except (sqlite3.Error, OSError):
            self._db = None

    def catat(self, waktu, nama, status, alasan):
        """Tambah satu baris. Mengembalikan id baris, atau None bila riwayat tidak aktif."""
        if not self.aktif:
            return None
        try:
            with self._kunci:
                cur = self._db.execute(
                    "INSERT INTO kejadian (waktu, nama, status, alasan) VALUES (?, ?, ?, ?)",
                    (float(waktu), str(nama), str(status), str(alasan)[:ALASAN_MAKS]))
                self._db.commit()
                return cur.lastrowid
        except sqlite3.Error:
            return None

    def isi_diagnosis(self, id_kejadian, teks, penyedia):
        if not self.aktif or id_kejadian is None:
            return None
        try:
            with self._kunci:
                self._db.execute("UPDATE kejadian SET diagnosis = ?, penyedia = ? WHERE id = ?",
                                 (str(teks)[:DIAGNOSIS_MAKS], str(penyedia), id_kejadian))
                self._db.commit()
        except sqlite3.Error:
            pass
        return None

    def terakhir(self, nama, n=5):
        """Baris terbaru untuk satu pemeriksaan, yang terbaru lebih dulu."""
        if not self.aktif:
            return []
        try:
            with self._kunci:
                baris = self._db.execute(
                    "SELECT id, waktu, nama, status, alasan, diagnosis, penyedia FROM kejadian "
                    "WHERE nama = ? ORDER BY id DESC LIMIT ?", (str(nama), int(n))).fetchall()
        except sqlite3.Error:
            return []
        kolom = ("id", "waktu", "nama", "status", "alasan", "diagnosis", "penyedia")
        return [dict(zip(kolom, b)) for b in baris]
