#!/usr/bin/env python3
"""Telinga Memo: siaga mendengar namanya, lalu menyerahkan perintah ke memo-ngobrol.

  mikrofon (pw-record) -> Pemotong -> VAD -> whisper lokal -> Siaga -> memo-ngobrol.suara

Suara tidak pernah ditulis ke disk atau dikirim keluar. Ucapan yang bukan untuk
Memo langsung dibuang; log hanya mencatat bahwa Memo dipanggil, bukan isinya.

Sakelar: ~/.config/memo/dengar.json {"aktif": true}. Saat mati, pw-record
dihentikan, jadi mikrofon benar-benar lepas.
Status untuk panel: /dev/shm/memo-dengar.status = siaga | mendengar | mati | galat: ...

  memo-dengar.py --berkas x.wav     putar WAV 16 kHz mono sebagai pengganti mikrofon, cetak hasilnya
"""

import argparse
import json
import os
import queue
import subprocess
import sys
import threading
import time

import dengar_pola as pola

SHM = os.environ.get("MEMO_SHM") or "/dev/shm"
BERKAS_STATUS = f"{SHM}/memo-dengar.status"
BERKAS_SUARA = f"{SHM}/memo-ngobrol.suara"
# Selagi salah satu ada, Memo sedang memproses atau bersuara: telinga ditutup.
SIBUK = (BERKAS_SUARA, f"{SHM}/memo-ngobrol.status", f"{SHM}/memo-ngobrol.bicara")
KONFIG = os.path.join(os.environ.get("XDG_CONFIG_HOME") or os.path.expanduser("~/.config"), "memo", "dengar.json")
MODEL = os.environ.get("MEMO_WHISPER") or "base"
JEDA_ULANG = (2, 5, 15)
MAKS_ANTRE = 3               # lebih dari ini = tertinggal (mis. video diputar keras); yang lama dibuang


def aktif():
    try:
        with open(KONFIG, encoding="utf-8") as f:
            return json.load(f).get("aktif") is not False
    except (OSError, ValueError, AttributeError):
        return True


def tulis(path, isi):
    with open(f"{path}.tmp", "w", encoding="utf-8") as f:
        f.write(isi)
    os.replace(f"{path}.tmp", path)


class Status:
    def __init__(self):
        self._kini = None

    def __call__(self, isi):
        if isi != self._kini:
            self._kini = isi
            tulis(BERKAS_STATUS, isi)


class Pengenal:
    def __init__(self):
        import numpy
        from faster_whisper import WhisperModel
        from faster_whisper.vad import VadOptions, get_speech_timestamps
        self._np = numpy
        self._vad = lambda a: get_speech_timestamps(a, VadOptions(min_silence_duration_ms=500))
        try:
            self._model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=2, local_files_only=True)
        except Exception:                                    # noqa: BLE001 — belum pernah diunduh
            self._model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=2)

    def __call__(self, ucapan):
        """Teks ucapan, atau "" bila bukan suara orang."""
        a = self._np.frombuffer(ucapan, dtype=self._np.int16).astype(self._np.float32) / 32768.0
        if not self._vad(a):
            return ""
        segmen, _ = self._model.transcribe(a, language="id", beam_size=1, hotwords=pola.PETUNJUK, temperature=0,
                                           without_timestamps=True, condition_on_previous_text=False,
                                           max_new_tokens=40)
        segmen = list(segmen)
        teks = " ".join(s.text.strip() for s in segmen).strip()
        return teks if segmen and pola.layak(min(s.avg_logprob for s in segmen), teks) else ""


class Mikrofon(threading.Thread):
    """Membaca mikrofon terus-menerus di utas sendiri, supaya ucapan yang datang
    selagi whisper bekerja tidak hilang. Hasil: antrean (ucapan, mulai, selesai)."""

    def __init__(self, antrean, status):
        super().__init__(daemon=True)
        self._antrean, self._status = antrean, status

    def run(self):
        gagal = 0
        while True:
            if not aktif():
                self._status("mati")
                time.sleep(1)
                continue
            mulai = time.monotonic()
            self._rekam()
            if not aktif():
                continue
            gagal = 0 if time.monotonic() - mulai > 30 else gagal + 1
            self._status("galat: mikrofon tidak bisa dibaca")
            time.sleep(JEDA_ULANG[min(gagal, len(JEDA_ULANG)) - 1] if gagal else JEDA_ULANG[0])

    def _rekam(self):
        try:
            p = subprocess.Popen(["pw-record", "--rate", str(pola.LAJU), "--channels", "1", "--format", "s16", "-"],
                                 stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        except OSError:
            return
        pemotong, n = pola.Pemotong(), 0
        try:
            while True:
                blok = p.stdout.read(pola.BYTE_BLOK)
                if len(blok) < pola.BYTE_BLOK:
                    return
                n += 1
                if n % 10 == 0 and not aktif():
                    return
                if n == 1:
                    self._status("siaga")
                if any(os.path.exists(s) for s in SIBUK):
                    pemotong.ulang()
                    continue
                ucapan = pemotong.masuk(blok)
                if ucapan:
                    kini = time.monotonic()
                    while self._antrean.qsize() >= MAKS_ANTRE:
                        try:
                            self._antrean.get_nowait()
                        except queue.Empty:
                            break
                    self._antrean.put((ucapan, kini - len(ucapan) / pola.BYTE_BLOK * pola.DETIK_BLOK, kini))
        finally:
            p.terminate()
            try:
                p.wait(timeout=2)
            except subprocess.TimeoutExpired:
                p.kill()


def ekspresi(nama, durasi_ms=0):
    try:
        subprocess.run(["gdbus", "call", "--session", "--dest", "org.himisbah.Robot", "--object-path",
                        "/org/himisbah/Robot", "--method", "org.himisbah.Robot.SetExpression", nama, str(durasi_ms)],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3)
    except (OSError, subprocess.TimeoutExpired):
        pass


def layani(pengenal):
    antrean, status, siaga = queue.Queue(), Status(), pola.Siaga()
    Mikrofon(antrean, status).start()
    menunggu = False
    while True:
        try:
            ucapan, mulai, selesai = antrean.get(timeout=0.5)
        except queue.Empty:
            if menunggu and not siaga.menunggu(time.monotonic()):
                menunggu = False
                if aktif():
                    status("siaga")
            continue
        if not aktif():
            continue
        t = time.monotonic()
        teks = pengenal(ucapan)
        lama = time.monotonic() - t
        if not teks:
            continue
        jenis, perintah = siaga.terima(teks, mulai, selesai)
        if jenis == "panggil":
            print(f"dipanggil ({lama:.1f} dtk)", flush=True)
            menunggu = True
            status("mendengar")
            ekspresi("mendengar", int(pola.TUNGGU_PERINTAH * 1000))
        elif jenis == "perintah":
            print(f"perintah diterima ({lama:.1f} dtk)", flush=True)
            menunggu = False
            tulis(BERKAS_SUARA, perintah)
            status("siaga")


def dari_berkas(path, pengenal):
    import wave
    with wave.open(path) as w:
        if (w.getframerate(), w.getnchannels(), w.getsampwidth()) != (pola.LAJU, 1, 2):
            sys.exit("berkas harus WAV 16 kHz mono 16-bit")
        data = w.readframes(w.getnframes())
    pemotong, siaga, n = pola.Pemotong(), pola.Siaga(), 0
    sunyi = bytes(pola.BYTE_BLOK)
    bloks = [data[i:i + pola.BYTE_BLOK] for i in range(0, len(data) - pola.BYTE_BLOK + 1, pola.BYTE_BLOK)]
    for n, blok in enumerate(bloks + [sunyi] * 10, 1):
        ucapan = pemotong.masuk(blok)
        if ucapan:
            selesai = n * pola.DETIK_BLOK
            t = time.monotonic()
            teks = pengenal(ucapan)
            hasil = siaga.terima(teks, selesai - len(ucapan) / pola.BYTE_BLOK * pola.DETIK_BLOK, selesai) if teks else ("abaikan", None)
            print(f"{selesai:5.1f}s {time.monotonic() - t:.1f}s {teks!r} -> {hasil[0]} {hasil[1] or ''}".rstrip(), flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--berkas")
    arg = p.parse_args()
    try:
        pengenal = Pengenal()
    except Exception as e:                                   # noqa: BLE001
        tulis(BERKAS_STATUS, "galat: model suara gagal dimuat")
        sys.exit(f"model suara gagal dimuat: {e}")
    if arg.berkas:
        dari_berkas(arg.berkas, pengenal)
        return
    print("memo-dengar: siaga", flush=True)
    layani(pengenal)


if __name__ == "__main__":
    main()
