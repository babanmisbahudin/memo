#!/usr/bin/env python3
"""Penjawab chat Memo: pengganti bagian chat dari memo-suara.py.

Protokol berkas (/dev/shm, sama dengan yang dibaca panel):
  memo-ngobrol.teks           pertanyaan dari panel; dihapus begitu dibaca
  memo-ngobrol.status         "pikir" selama menjawab; dihapus setelah selesai
  memo-ngobrol.riwayat.json   daftar {peran, teks}; peran: kamu | memo | galat
  memo-ngobrol.backend        backend yang dipakai jawaban terakhir

Perintah dari jawaban AI TIDAK dijalankan di sini. Itu butuh kartu izin, dan
jalurnya belum disambung ke daemon ini.
"""
import json
import os
import time

import otak

SHM = os.environ.get("MEMO_SHM") or "/dev/shm"
BERKAS_TEKS = f"{SHM}/memo-ngobrol.teks"
BERKAS_STATUS = f"{SHM}/memo-ngobrol.status"
BERKAS_RIWAYAT = f"{SHM}/memo-ngobrol.riwayat.json"
BERKAS_BACKEND = f"{SHM}/memo-ngobrol.backend"
MAKS_RIWAYAT = 60
JEDA_DETIK = 0.3


def tulis_atomik(path, isi):
    with open(f"{path}.tmp", "w", encoding="utf-8") as f:
        f.write(isi)
    os.replace(f"{path}.tmp", path)


def baca_riwayat():
    try:
        with open(BERKAS_RIWAYAT, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def tambah_riwayat(peran, teks):
    riwayat = baca_riwayat()
    riwayat.append({"peran": peran, "teks": teks})
    tulis_atomik(BERKAS_RIWAYAT, json.dumps(riwayat[-MAKS_RIWAYAT:], ensure_ascii=False))


def jawab(pertanyaan):
    tambah_riwayat("kamu", pertanyaan)
    tulis_atomik(BERKAS_STATUS, "pikir")
    try:
        say, _command, backend, galat, _aksi = otak.tanya(pertanyaan)
        if backend:
            tulis_atomik(BERKAS_BACKEND, backend)
        if galat:
            tambah_riwayat("galat", galat)
        else:
            tambah_riwayat("memo", say or "(kosong)")
    except Exception as e:                                   # noqa: BLE001
        tambah_riwayat("galat", f"gagal menjawab: {e}")
    finally:
        try:
            os.unlink(BERKAS_STATUS)
        except FileNotFoundError:
            pass


def main():
    print("memo-ngobrol: menunggu pertanyaan", flush=True)
    while True:
        if os.path.exists(BERKAS_TEKS):
            try:
                with open(BERKAS_TEKS, encoding="utf-8") as f:
                    pertanyaan = f.read().strip()
                os.unlink(BERKAS_TEKS)
            except FileNotFoundError:
                pertanyaan = ""
            if pertanyaan:
                jawab(pertanyaan)
        time.sleep(JEDA_DETIK)


if __name__ == "__main__":
    main()
