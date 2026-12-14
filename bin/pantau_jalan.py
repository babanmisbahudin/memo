"""Pantau Memo — penyambung semua modul pantau_*.

Kelas Pantau memuat pantau.json, menjalankan pemeriksaan sesuai jadwalnya, memberi kabar
saat status berubah, dan meminta diagnosis AI di thread terpisah supaya loop daemon tidak macet.
Semua ketergantungan bisa disuntik, jadi kelas ini bisa diuji tanpa jaringan atau thread.
"""

import json
import os
import pathlib
import sys
import threading
import time

import integrasi
import pantau_cek
import pantau_diagnosis
import pantau_pola
from pantau_simpan import Riwayat


def _mulai_thread(fungsi):
    threading.Thread(target=fungsi, daemon=True).start()


def _cetak_stderr(teks):
    print(teks, file=sys.stderr, flush=True)


class Pantau:
    def __init__(self, jalur_config, jalur_db, kabarkan, jam=time.monotonic, waktu=time.time,
                 jalankan=pantau_cek.jalankan, diagnosis=pantau_diagnosis.diagnosis,
                 mulai=_mulai_thread, cetak=_cetak_stderr):
        self._jalur = pathlib.Path(jalur_config)
        self._kabarkan, self._jam, self._waktu = kabarkan, jam, waktu
        self._jalankan, self._diag, self._mulai, self._cetak = jalankan, diagnosis, mulai, cetak
        self.pemantau = pantau_pola.Pemantau()
        self.riwayat = Riwayat(jalur_db)
        self.hasil = {}              # nama -> (ok, alasan) terakhir, untuk --status
        self._berikut, self._id_kejadian, self._teks = {}, {}, {}
        self.cek, self.urut, self.opsi_ai = [], ["lokal"], {}
        self._muat()

    # ---------- konfigurasi ----------

    def _muat(self):
        data = None
        try:
            data = json.loads(self._jalur.read_text(encoding="utf-8"))
        except FileNotFoundError:
            self._tulis_awal()
            data = pantau_pola.ISI_AWAL
        except (OSError, ValueError) as e:
            self._cetak(f"pantau.json tidak terbaca ({e}); memakai isi awal")
            self._kabarkan("Pantau", "Konfigurasi pantau rusak",
                           "pantau.json tidak terbaca, memakai isi awal. Periksa berkasnya.",
                           ikon="dialog-warning-symbolic", bunyi="error")
            data = pantau_pola.ISI_AWAL
        self.cek, self.urut, peringatan = pantau_pola.sahkan(data)
        ai = data.get("ai") if isinstance(data, dict) else None
        self.opsi_ai = ai if isinstance(ai, dict) else {}
        for p in peringatan:
            self._cetak(f"pantau.json: {p}")

    def _tulis_awal(self):
        try:
            self._jalur.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._jalur.with_suffix(".tmp")
            tmp.write_text(json.dumps(pantau_pola.ISI_AWAL, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            os.replace(tmp, self._jalur)
        except OSError:
            pass

    # ---------- satu putaran ----------

    def putaran(self, paksa=False, beri_tahu=True):
        """Jalankan pemeriksaan yang sudah jatuh tempo. Mengembalikan pill pantau."""
        sekarang = self._jam()
        for c in self.cek:
            if not paksa and sekarang < self._berikut.get(c["nama"], 0):
                continue
            ok, alasan = self._jalankan(c)
            self.hasil[c["nama"]] = (ok, alasan)
            self._berikut[c["nama"]] = sekarang + c["tiap"]
            self._sikapi(c, ok, alasan, sekarang, beri_tahu)
        return self._pill()

    def _sikapi(self, c, ok, alasan, sekarang, beri_tahu):
        nama = c["nama"]
        peristiwa = self.pemantau.catat(nama, ok, alasan, sekarang)
        if not peristiwa:
            return
        if peristiwa["jenis"] == "turun":
            self._id_kejadian[nama] = self.riwayat.catat(self._waktu(), nama, "turun", alasan)
            if not beri_tahu:
                return
            self._kabarkan("Pantau", f"{nama} turun", alasan,
                           ikon="dialog-warning-symbolic", bunyi="error", mendesak=True)
            if self.pemantau.boleh_diagnosis(nama, sekarang):
                self.pemantau.tandai_diagnosis(nama, sekarang)
                id_kejadian = self._id_kejadian[nama]
                self._mulai(lambda: self._diagnosis(c, alasan, id_kejadian))
        else:
            menit = max(1, round(peristiwa["lama"] / 60))
            self._teks.pop(nama, None)
            self.riwayat.catat(self._waktu(), nama, "pulih", f"setelah {menit} menit")
            if beri_tahu:
                self._kabarkan("Pantau", f"{nama} pulih", f"setelah {menit} menit",
                               ikon="emblem-ok-symbolic", bunyi="tepuk")

    def _diagnosis(self, c, alasan, id_kejadian):
        """Berjalan di thread sendiri. Galat apa pun hanya dicetak."""
        try:
            nama = c["nama"]
            teks, penyedia = self._diag(c, alasan, self.riwayat.terakhir(nama, 5), self.urut, opsi=self.opsi_ai)
            if not teks:
                return
            self.riwayat.isi_diagnosis(id_kejadian, teks, penyedia)
            self._teks[nama] = teks
            self._kabarkan("Pantau", f"{nama}: kemungkinan penyebab", teks, bunyi="sapa")
        except Exception as e:  # noqa: BLE001
            self._cetak(f"diagnosis {c.get('nama')} gagal: {e}")

    # ---------- pill ----------

    def _pill(self):
        if not self.cek:
            return integrasi.pill("pantau", "Pantau", "tidak ada pemeriksaan", aktif=False)
        turun = self.pemantau.turun_sekarang()
        if not turun:
            return integrasi.pill("pantau", "Pantau", f"{len(self.cek)} pemeriksaan normal", aktif=True)
        if len(turun) == 1 and turun[0] in self._teks:
            sub = f"{turun[0]}: {self._teks[turun[0]]}"
        else:
            sub = "turun: " + ", ".join(turun)
        return integrasi.pill("pantau", "Pantau", sub, aktif=True, angka=len(turun))
