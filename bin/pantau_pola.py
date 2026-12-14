"""Mesin status pantau Memo — murni: tanpa jaringan, berkas, maupun jam sendiri.

Dua hal di sini:
  - sahkan(): memeriksa isi pantau.json dan membuang entri yang tidak sah,
  - Pemantau: menghitung kapan sesuatu dianggap turun atau pulih, supaya kabar
    hanya dikirim saat status berubah, bukan tiap pemeriksaan.

Waktu selalu disuntikkan lewat argumen `sekarang`, jadi mudah diuji.
"""

import re

JENIS = ("http", "tcp", "mount", "docker", "disk")
PENYEDIA_SAH = ("lokal", "google", "anthropic", "kompatibel")

GAGAL_UNTUK_TURUN = 2        # gagal berturut-turut sebelum dianggap turun
JEDA_DIAGNOSIS = 600.0       # detik; paling cepat satu diagnosis per pemeriksaan
TIAP_MIN, TIAP_MAKS, TIAP_BAWAAN = 10, 86400, 60
BATAS_DISK_BAWAAN = 90
NAMA_MAKS = 40

NAMA_DOCKER = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")

ISI_AWAL = {
    "cek": [
        {"nama": "Dify web", "jenis": "http", "target": "http://localhost", "tiap": 60},
        {"nama": "Ollama", "jenis": "http", "target": "http://127.0.0.1:11434/api/version", "tiap": 60},
        {"nama": "Drive SSD", "jenis": "mount", "target": "/mnt/midasforce", "tiap": 60},
        {"nama": "Docker Dify", "jenis": "docker", "target": "docker-api-1", "tiap": 120},
        {"nama": "Disk utama", "jenis": "disk", "target": "/", "batas": 90, "tiap": 600},
    ],
    "ai": {"urut": ["lokal"]},
}


def _angka_bulat(x):
    return isinstance(x, int) and not isinstance(x, bool)


def _target_sah(jenis, target):
    if jenis == "http":
        return target.startswith(("http://", "https://")) and len(target) > 8
    if jenis == "tcp":
        host, _, port = target.rpartition(":")
        return bool(host) and port.isdigit() and 1 <= int(port) <= 65535
    if jenis == "docker":
        return NAMA_DOCKER.fullmatch(target) is not None
    return target.startswith("/")           # mount, disk


def _sahkan_urut(ai, peringatan):
    urut = ["lokal"]
    if ai is None:
        return urut
    mentah = ai.get("urut") if isinstance(ai, dict) else None
    if mentah is None:
        return urut
    if not isinstance(mentah, list):
        peringatan.append('ai.urut: harus berupa daftar, memakai ["lokal"]')
        return urut
    hasil = []
    for nama in mentah:
        if nama not in PENYEDIA_SAH:
            peringatan.append(f"ai.urut: penyedia tak dikenal dilewati: {nama!r}")
        elif nama not in hasil:
            hasil.append(nama)
    return hasil or urut


def sahkan(data):
    """-> (daftar_cek, urut_ai, peringatan). Entri tak sah dilewati, tidak melempar galat."""
    peringatan = []
    if not isinstance(data, dict) or not isinstance(data.get("cek"), list):
        return [], ["lokal"], ['pantau.json: butuh objek dengan daftar "cek"']
    hasil, dipakai = [], set()
    for i, e in enumerate(data["cek"]):
        label = f"cek[{i}]"
        if not isinstance(e, dict):
            peringatan.append(f"{label}: bukan objek, dilewati")
            continue
        nama, jenis, target = e.get("nama"), e.get("jenis"), e.get("target")
        if not isinstance(nama, str) or not nama.strip() or len(nama) > NAMA_MAKS:
            peringatan.append(f"{label}: nama harus teks 1-{NAMA_MAKS} karakter, dilewati")
            continue
        if nama in dipakai:
            peringatan.append(f"{label}: nama ganda {nama!r}, dilewati")
            continue
        if jenis not in JENIS:
            peringatan.append(f"{label} ({nama}): jenis tak dikenal {jenis!r}, dilewati")
            continue
        if not isinstance(target, str) or not _target_sah(jenis, target):
            peringatan.append(f"{label} ({nama}): target tidak sah untuk jenis {jenis}, dilewati")
            continue
        tiap = e.get("tiap")
        tiap = TIAP_BAWAAN if not _angka_bulat(tiap) else max(TIAP_MIN, min(TIAP_MAKS, tiap))
        item = {"nama": nama, "jenis": jenis, "target": target, "tiap": tiap}
        if jenis == "disk":
            batas = e.get("batas")
            item["batas"] = batas if _angka_bulat(batas) and 1 <= batas <= 100 else BATAS_DISK_BAWAAN
        dipakai.add(nama)
        hasil.append(item)
    return hasil, _sahkan_urut(data.get("ai"), peringatan), peringatan


class Pemantau:
    """Status tiap pemeriksaan. Tidak tahu cara memeriksa, hanya menghitung perubahan status."""

    def __init__(self):
        self._s = {}

    def _st(self, nama):
        return self._s.setdefault(nama, {"gagal": 0, "turun": False, "sejak": None,
                                         "sudah_didiagnosis": False, "diagnosis_pada": None})

    def catat(self, nama, ok, alasan, sekarang):
        """Catat satu hasil. Mengembalikan peristiwa {"jenis": "turun"|"pulih", ...} atau None."""
        s = self._st(nama)
        if ok:
            s["gagal"] = 0
            if s["turun"]:
                lama = sekarang - s["sejak"]
                s.update(turun=False, sejak=None, sudah_didiagnosis=False)
                return {"jenis": "pulih", "nama": nama, "lama": lama}
            return None
        s["gagal"] += 1
        if s["gagal"] >= GAGAL_UNTUK_TURUN and not s["turun"]:
            s.update(turun=True, sejak=sekarang)
            return {"jenis": "turun", "nama": nama, "alasan": alasan, "sejak": sekarang}
        return None

    def turun_sekarang(self):
        return [n for n, s in self._s.items() if s["turun"]]

    def boleh_diagnosis(self, nama, sekarang):
        s = self._s.get(nama)
        if not s or not s["turun"] or s["sudah_didiagnosis"]:
            return False
        return s["diagnosis_pada"] is None or sekarang - s["diagnosis_pada"] >= JEDA_DIAGNOSIS

    def tandai_diagnosis(self, nama, sekarang):
        s = self._st(nama)
        s["sudah_didiagnosis"] = True
        s["diagnosis_pada"] = sekarang
