"""Menjalankan aksi dari kendali_pola.py. Tanpa shell: semua perintah berupa daftar argumen.

  kendali_laptop.py "kecilkan volume"     coba dari terminal
"""

import os
import subprocess
import sys

import kendali_pola

SINK = "@DEFAULT_AUDIO_SINK@"
DIR_LAYAR = os.environ.get("MEMO_BACKLIGHT") or "/sys/class/backlight"
CAHAYA_MIN = 5               # persen; 0 bisa membuat layar gelap total

SEBUT_RAWAT = {"makan": "Nyam, makasih!", "mandi": "Segar, sudah mandi.", "cebok": "Sudah bersih.",
               "tidur": "Oke, aku tidur dulu.", "obat": "Obatnya sudah diminum."}
TOLAK_RAWAT = {"makan": "Aku masih kenyang.", "obat": "Aku lagi sehat, tidak perlu obat."}


def _proses(argv, timeout=5):
    return subprocess.run(argv, capture_output=True, text=True, timeout=timeout)


def _volume_kini(proses):
    """(persen, bisu) atau (None, False)."""
    r = proses(["wpctl", "get-volume", SINK])
    try:
        return round(float(r.stdout.split()[1]) * 100), "MUTED" in r.stdout
    except (IndexError, ValueError):
        return None, False


def _volume(aksi, proses):
    kini, _ = _volume_kini(proses)
    if kini is None:
        return False, "Volumenya tidak bisa kubaca."
    n = {"naik": kini + aksi["nilai"], "turun": kini - aksi["nilai"], "jadi": aksi["nilai"]}[aksi["cara"]]
    n = min(100, max(0, n))
    if proses(["wpctl", "set-volume", SINK, f"{n}%"]).returncode != 0:
        return False, "Volumenya gagal diubah."
    if aksi["cara"] != "turun" and n > 0:
        proses(["wpctl", "set-mute", SINK, "0"])
    return True, f"Volume {n} persen."


def _bisu(aksi, proses):
    ok = proses(["wpctl", "set-mute", SINK, "1" if aksi["nyala"] else "0"]).returncode == 0
    return ok, ("Suara dimatikan." if aksi["nyala"] else "Suara dinyalakan.") if ok else "Suaranya gagal diubah."


def _kecerahan(aksi, proses):
    try:
        nama = sorted(os.listdir(DIR_LAYAR))[0]
        with open(f"{DIR_LAYAR}/{nama}/brightness", encoding="ascii") as f:
            kini = int(f.read())
        with open(f"{DIR_LAYAR}/{nama}/max_brightness", encoding="ascii") as f:
            maks = int(f.read())
    except (OSError, IndexError, ValueError):
        return False, "Kecerahan layar ini tidak bisa kuatur."
    persen = round(kini * 100 / maks)
    n = {"naik": persen + aksi["nilai"], "turun": persen - aksi["nilai"], "jadi": aksi["nilai"]}[aksi["cara"]]
    n = min(100, max(CAHAYA_MIN, n))
    # Lewat logind: pemilik sesi boleh mengubah kecerahan tanpa sudo.
    r = proses(["gdbus", "call", "--system", "--dest", "org.freedesktop.login1",
                "--object-path", "/org/freedesktop/login1/session/auto",
                "--method", "org.freedesktop.login1.Session.SetBrightness", "backlight", nama, str(round(n * maks / 100))])
    return (True, f"Kecerahan {n} persen.") if r.returncode == 0 else (False, "Kecerahannya gagal diubah.")


def _musik(aksi, proses):
    perintah, sebut = {"jeda": ("pause", "Dijeda."), "lanjut": ("play", "Lanjut."),
                       "berikutnya": ("next", "Lagu berikutnya."), "sebelumnya": ("previous", "Lagu sebelumnya."),
                       }[aksi["cara"]]
    if proses(["playerctl", perintah]).returncode != 0:
        return False, "Tidak ada musik yang bisa kuatur sekarang."
    return True, sebut


def _kunci(_aksi, proses):
    r = proses(["gdbus", "call", "--session", "--dest", "org.gnome.ScreenSaver",
                "--object-path", "/org/gnome/ScreenSaver", "--method", "org.gnome.ScreenSaver.Lock"])
    return (True, "Layar dikunci.") if r.returncode == 0 else (False, "Layarnya gagal dikunci.")


def _rawat(aksi, proses):
    nama = aksi["nama"]
    r = proses(["gdbus", "call", "--session", "--dest", "org.himisbah.Robot", "--object-path", "/org/himisbah/Robot",
                "--method", "org.himisbah.Robot.Rawat", nama])
    if r.returncode != 0:
        if "UnknownMethod" in r.stderr or "No such method" in r.stderr:
            return False, "Aku perlu dimuat ulang dulu. Coba logout lalu login lagi."
        return False, "Aku tidak bisa dihubungi di panel."
    if "true" in r.stdout:
        return True, SEBUT_RAWAT[nama]
    return False, TOLAK_RAWAT.get(nama, "Belum bisa sekarang.")


PELAKSANA = {"volume": _volume, "bisu": _bisu, "kecerahan": _kecerahan, "musik": _musik, "kunci": _kunci, "rawat": _rawat}


def jalankan(aksi, proses=_proses):
    """(berhasil, kalimat untuk pengguna)."""
    try:
        return PELAKSANA[aksi["jenis"]](aksi, proses)
    except FileNotFoundError as e:
        return False, f"Program {os.path.basename(str(e.filename))} belum terpasang."
    except (OSError, subprocess.TimeoutExpired):
        return False, "Laptopnya tidak menanggapi perintah itu."


if __name__ == "__main__":
    a = kendali_pola.pahami(" ".join(sys.argv[1:]))
    if not a:
        print("bukan perintah kendali")
        sys.exit(2)
    print(a)
    print(jalankan(a))
