"""Pencatat pemakaian AI lokal — versi lite dari analitik ala OmniRoute.

Hanya ANGKA yang disimpan (waktu, token, durasi, status); isi pertanyaan dan
jawaban tidak pernah ditulis. Data tetap di ~/.local/state/memo/pemakaian.db,
ringkasan cepat untuk panel di $MEMO_SHM/ai-lokal.pemakaian.json.
"""
import json
import os
import pathlib
import sqlite3
import time

_STATE = pathlib.Path(os.environ.get("XDG_STATE_HOME") or pathlib.Path.home() / ".local" / "state") / "memo"
DB = _STATE / "pemakaian.db"
RINGKASAN = pathlib.Path(os.environ.get("MEMO_SHM") or "/dev/shm") / "ai-lokal.pemakaian.json"

_SKEMA = """
CREATE TABLE IF NOT EXISTS panggilan(
    waktu        REAL    NOT NULL,   -- epoch detik
    model        TEXT    NOT NULL,
    token_masuk  INTEGER NOT NULL DEFAULT 0,
    token_keluar INTEGER NOT NULL DEFAULT 0,
    durasi_ms    INTEGER NOT NULL DEFAULT 0,
    status       TEXT    NOT NULL,   -- ok | galat | kosong | waktu_habis
    galat        TEXT
);
CREATE INDEX IF NOT EXISTS idx_panggilan_waktu ON panggilan(waktu);
"""


def buka(path=None):
    p = pathlib.Path(path) if path else DB
    p.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(p)
    db.executescript(_SKEMA)
    return db


def catat(token_masuk, token_keluar, durasi_ms, status="ok", model="lokal", galat=None,
          waktu=None, path=None):
    db = buka(path)
    try:
        db.execute("INSERT INTO panggilan VALUES(?,?,?,?,?,?,?)",
                   (waktu if waktu is not None else time.time(), model, int(token_masuk),
                    int(token_keluar), int(durasi_ms), status, (galat or None) and str(galat)[:200]))
        db.commit()
    finally:
        db.close()


def _awal_hari(ts):
    t = time.localtime(ts)
    return time.mktime((t.tm_year, t.tm_mon, t.tm_mday, 0, 0, 0, 0, 0, -1))


def ringkasan(sekarang=None, path=None):
    """Hari ini + 7 hari terakhir. Kecepatan = token keluar / detik (hanya panggilan ok)."""
    sekarang = sekarang if sekarang is not None else time.time()
    awal = _awal_hari(sekarang)
    db = buka(path)
    try:
        def agregat(dari, sampai):
            r = db.execute(
                "SELECT count(*), coalesce(sum(status!='ok'),0), coalesce(sum(token_masuk),0),"
                " coalesce(sum(token_keluar),0),"
                " coalesce(sum(CASE WHEN status='ok' THEN token_keluar END),0),"
                " coalesce(sum(CASE WHEN status='ok' THEN durasi_ms END),0)"
                " FROM panggilan WHERE waktu>=? AND waktu<?", (dari, sampai)).fetchone()
            n, galat, tm, tk, tk_ok, ms_ok = r
            return {"panggilan": n, "galat": galat, "token_masuk": tm, "token_keluar": tk,
                    "tok_per_detik": round(tk_ok / (ms_ok / 1000), 1) if ms_ok else 0.0}
        hari = []
        for i in range(6, -1, -1):
            d0 = _awal_hari(awal - i * 86400 + 3600)
            a = agregat(d0, _awal_hari(d0 + 86400 + 3600))
            a["tanggal"] = time.strftime("%Y-%m-%d", time.localtime(d0))
            hari.append(a)
        return {"hari_ini": hari[-1], "tujuh_hari": hari,
                "total": agregat(0, sekarang + 1)}
    finally:
        db.close()


def tulis_ringkasan(path_db=None, path_keluar=None):
    """Tulis ringkasan ke /dev/shm supaya panel membacanya murah (tanpa SQLite di gnome-shell)."""
    tujuan = pathlib.Path(path_keluar) if path_keluar else RINGKASAN
    sementara = tujuan.with_suffix(".tmp")
    sementara.write_text(json.dumps(ringkasan(path=path_db), ensure_ascii=False))
    os.replace(sementara, tujuan)
