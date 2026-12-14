"""Pemeriksaan pantau Memo — semuanya hanya-baca.

Tiap fungsi mengembalikan (ok: bool, alasan: str) dan tidak melempar galat.
Tidak ada nilai dari konfigurasi yang dijalankan sebagai perintah shell:
docker dipanggil dengan daftar argumen (tanpa shell) dan namanya divalidasi.
"""

import os
import socket
import subprocess
import urllib.error
import urllib.request

from pantau_pola import NAMA_DOCKER

TIMEOUT_BAWAAN = 5.0


def _ringkas(e):
    teks = str(e).strip().splitlines()
    return (teks[0] if teks else type(e).__name__)[:120]


def cek_http(target, timeout=TIMEOUT_BAWAAN):
    if not isinstance(target, str) or not target.startswith(("http://", "https://")):
        return False, "alamat harus http:// atau https://"
    try:
        req = urllib.request.Request(target, method="GET", headers={"User-Agent": "memo-pantau"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            kode = resp.status
    except urllib.error.HTTPError as e:
        return False, f"HTTP {e.code}"
    except Exception as e:  # noqa: BLE001
        return False, _ringkas(e)
    return (200 <= kode < 400), f"HTTP {kode}"


def cek_tcp(target, timeout=TIMEOUT_BAWAAN):
    host, _, port = str(target).rpartition(":")
    if not host or not port.isdigit():
        return False, "target harus host:port"
    try:
        with socket.create_connection((host, int(port)), timeout=timeout):
            pass
    except Exception as e:  # noqa: BLE001
        return False, _ringkas(e)
    return True, "port terbuka"


def cek_mount(path):
    """Mount point yang benar-benar siap. ismount() saja tidak cukup untuk autofs:
    titik autofs yang belum bisa dilayani tetap terlihat sebagai mount point, jadi
    path juga harus bisa di-stat dan dibaca."""
    try:
        if not os.path.ismount(path):
            return False, "tidak ter-mount"
        os.stat(path)
        if not os.access(path, os.R_OK | os.X_OK):
            return False, "tidak bisa dibaca"
    except OSError as e:
        return False, _ringkas(e)
    return True, "ter-mount"


def cek_docker(nama, timeout=TIMEOUT_BAWAAN, runner=subprocess.run):
    if not isinstance(nama, str) or NAMA_DOCKER.fullmatch(nama) is None:
        return False, "nama container tidak sah"
    perintah = ["docker", "inspect", "--format",
                "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}", nama]
    try:
        hasil = runner(perintah, capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError:
        return False, "docker tidak ditemukan"
    except subprocess.TimeoutExpired:
        return False, "docker tidak menjawab"
    except Exception as e:  # noqa: BLE001
        return False, _ringkas(e)
    if hasil.returncode != 0:
        return False, _ringkas(hasil.stderr or "docker inspect gagal")
    status, _, sehat = (hasil.stdout or "").strip().partition("|")
    if status != "running":
        return False, f"status {status or 'tak diketahui'}"
    if sehat not in ("", "healthy"):
        return False, f"running tapi {sehat}"
    return True, f"running{' (healthy)' if sehat else ''}"


def cek_disk(path, batas, statvfs=os.statvfs):
    try:
        s = statvfs(path)
    except OSError as e:
        return False, _ringkas(e)
    terpakai = s.f_blocks - s.f_bfree
    total = terpakai + s.f_bavail            # cara df menghitung Use%
    if total <= 0:
        return False, "ukuran disk tidak terbaca"
    persen = 100.0 * terpakai / total
    return persen < batas, f"terpakai {persen:.0f}% (batas {batas}%)"


def jalankan(cek, timeout=TIMEOUT_BAWAAN, runner=subprocess.run, statvfs=os.statvfs):
    """Jalankan satu pemeriksaan hasil pantau_pola.sahkan(). Tidak pernah melempar galat."""
    try:
        jenis, target = cek["jenis"], cek["target"]
        if jenis == "http":
            return cek_http(target, timeout)
        if jenis == "tcp":
            return cek_tcp(target, timeout)
        if jenis == "mount":
            return cek_mount(target)
        if jenis == "docker":
            return cek_docker(target, timeout, runner)
        if jenis == "disk":
            return cek_disk(target, cek.get("batas", 90), statvfs)
        return False, f"jenis tak dikenal: {jenis}"
    except Exception as e:  # noqa: BLE001
        return False, _ringkas(e)
