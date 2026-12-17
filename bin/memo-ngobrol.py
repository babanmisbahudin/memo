#!/usr/bin/env python3
"""Pelaksana giliran Memo, untuk ketikan di panel dan perintah lisan.

Protokol berkas (/dev/shm, sama dengan yang dibaca panel):
  memo-ngobrol.teks           pertanyaan dari panel; dihapus begitu dibaca
  memo-ngobrol.suara          perintah lisan dari memo-dengar; jawabannya diucapkan
  memo-ngobrol.status         "pikir" selama menjawab; dihapus setelah selesai
  memo-ngobrol.bicara         ada selama Memo bersuara (memo-dengar menutup telinga)
  memo-ngobrol.riwayat.json   daftar {peran, teks}; peran: kamu | memo | galat | info
  memo-ngobrol.backend        backend yang dipakai jawaban terakhir

Urutan memahami kalimat: kendali laptop, lalu "buka ...", lalu AI. Dua yang
pertama langsung jalan karena kalimatnya dikenali persis. Apa pun yang
DIUSULKAN AI (aksi atau perintah shell) baru jalan setelah diklik Izinkan di
kartu izin; suara tidak pernah bisa menyetujuinya.
"""
import json
import os
import pathlib
import subprocess
import time

import aksi_laptop
import aksi_pola
import izin_klien
import kendali_laptop
import kendali_pola
import otak

SHM = os.environ.get("MEMO_SHM") or "/dev/shm"
BERKAS_TEKS = f"{SHM}/memo-ngobrol.teks"
BERKAS_SUARA = f"{SHM}/memo-ngobrol.suara"
BERKAS_STATUS = f"{SHM}/memo-ngobrol.status"
BERKAS_BICARA = f"{SHM}/memo-ngobrol.bicara"
BERKAS_RIWAYAT = f"{SHM}/memo-ngobrol.riwayat.json"
BERKAS_BACKEND = f"{SHM}/memo-ngobrol.backend"
MEMO = str(pathlib.Path(__file__).resolve().parent / "memo")
MAKS_RIWAYAT = 60
JEDA_DETIK = 0.3


def tulis_atomik(path, isi):
    with open(f"{path}.tmp", "w", encoding="utf-8") as f:
        f.write(isi)
    os.replace(f"{path}.tmp", path)


def hapus(path):
    try:
        os.unlink(path)
    except FileNotFoundError:
        pass


def ambil(path):
    """Isi berkas permintaan, sekaligus menghapusnya. "" bila tidak ada."""
    try:
        with open(path, encoding="utf-8") as f:
            isi = f.read().strip()
        os.unlink(path)
        return isi
    except FileNotFoundError:
        return ""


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


def ekspresi(nama, durasi_ms=0):
    try:
        subprocess.run(["gdbus", "call", "--session", "--dest", "org.himisbah.Robot", "--object-path",
                        "/org/himisbah/Robot", "--method", "org.himisbah.Robot.SetExpression", nama, str(durasi_ms)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
    except (OSError, subprocess.TimeoutExpired):
        pass


def ucapkan(teks):
    tulis_atomik(BERKAS_BICARA, "1")
    try:
        subprocess.run([MEMO, teks], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)
    except (OSError, subprocess.TimeoutExpired) as e:
        print(f"gagal bersuara: {e}", flush=True)
    finally:
        hapus(BERKAS_BICARA)


def jalankan_shell(perintah):
    """Hanya dipanggil setelah pengguna mengklik Izinkan untuk perintah ini."""
    try:
        r = subprocess.run(perintah, shell=True, capture_output=True, text=True, timeout=60,
                           cwd=os.path.expanduser("~"))
    except subprocess.TimeoutExpired:
        return False, "lewat 60 detik, dihentikan"
    return r.returncode == 0, (r.stdout if r.returncode == 0 else r.stderr or r.stdout).strip()[-800:]


def langsung(kalimat):
    """(berhasil, pesan) bila kalimatnya perintah yang dikenali persis, atau None."""
    aksi = kendali_pola.pahami(kalimat)
    if aksi:
        return kendali_laptop.jalankan(aksi)
    aksi = aksi_pola.pahami(kalimat)
    if not aksi:
        return None
    hasil = aksi_laptop.jalankan(aksi)
    tebakan = aksi["jenis"] == "aplikasi" and all(k.startswith("?") for k in aksi["target"])
    return None if tebakan and not hasil[0] else hasil


def usulan_ai(aksi_mentah, perintah, kabari):
    """Jalankan usulan AI yang diizinkan pengguna satu per satu lewat kartu izin."""
    aksi = aksi_pola.dari_ai(aksi_mentah) if aksi_mentah else None
    if aksi:
        if izin_klien.minta_izin(aksi_pola.uraian(aksi)):
            kabari("memo", aksi_laptop.jalankan(aksi)[1])
        else:
            kabari("info", f"Tidak dibuka: {aksi_pola.uraian(aksi)}")
    if perintah:
        if izin_klien.minta_izin(perintah):
            ok, keluaran = jalankan_shell(perintah)
            kabari("memo" if ok else "galat", "Perintahnya selesai." if ok else "Perintahnya gagal.")
            if keluaran:
                tambah_riwayat("info", keluaran)
        else:
            kabari("info", f"Tidak dijalankan: {perintah}")


def jawab(kalimat, suara=False):
    def kabari(peran, teks):
        tambah_riwayat(peran, teks)
        if suara and peran != "info":
            hapus(BERKAS_STATUS)
            ucapkan(teks)

    tambah_riwayat("kamu", kalimat)
    tulis_atomik(BERKAS_STATUS, "pikir")
    lancar = False
    try:
        hasil = langsung(kalimat)
        if hasil:
            ekspresi("senang" if hasil[0] else "bingung", 1500)
            kabari("memo", hasil[1])
            lancar = True
            return
        ekspresi("berpikir")
        izin_klien.mulai(kalimat)
        say, perintah, backend, galat, aksi = otak.tanya(kalimat)
        if backend:
            tulis_atomik(BERKAS_BACKEND, backend)
        if galat:
            tambah_riwayat("galat", galat)
            if suara:
                ucapkan("Maaf, aku belum bisa menjawab sekarang.")
        else:
            kabari("memo", say or "(kosong)")
            usulan_ai(aksi, perintah, kabari)
            lancar = True
        izin_klien.selesai(lancar)
        ekspresi("netral" if lancar else "error", 0 if lancar else 2500)
    except Exception as e:                                   # noqa: BLE001
        tambah_riwayat("galat", f"gagal menjawab: {e}")
        izin_klien.selesai(False)
        ekspresi("error", 2500)
    finally:
        hapus(BERKAS_STATUS)


def main():
    hapus(BERKAS_BICARA)
    hapus(BERKAS_STATUS)
    print("memo-ngobrol: menunggu pertanyaan", flush=True)
    while True:
        for berkas, suara in ((BERKAS_TEKS, False), (BERKAS_SUARA, True)):
            kalimat = ambil(berkas)
            if kalimat:
                jawab(kalimat, suara=suara)
        time.sleep(JEDA_DETIK)


if __name__ == "__main__":
    main()
