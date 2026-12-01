#!/usr/bin/env python3
"""memo-musik — daemon & CLI untuk pendengar musik rumahan Memo.

Rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md (bagian MusikYouTube).

Terdiri dari dua mode:
  * stdio      — perintah JSON ke stdin, JSON ke stdout (untuk uji/headless).
  * http       — server kecil di host:port; baca `GET /nowplaying` atau
                 `POST /play` dengan body {action, url?/...}. Biasanya
                 dihubungkan oleh `widgetMusik.js`.

Metadata: placeholder-only. Pencarian benda (`search`) mengembalikan daftar
lagu palsu dari daftar `DEMO_LAGU`. Untuk MLA nyata, set env `MEMO_MUSIC_API`
hingga adapter tersendiri dipasang di `src/metadata.py`. Ini tetap berjalan
tanpa jaringan & tanpa API key.

Status: draft (2026-10-25). Untuk tahap terpisah: menghubungkan ke YouTube
Data API v3 + OAuth. Saat ini berfungsi sebagai `memo-musik` tunggal &
tes.
"""

import json
import os
import sys
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

# Demo lagu (placeholder). Ganti dengan adapter MLA nyata.
DEMO_LAGU = [
    {"id": "l1", "judul": "Kangen", "penyanyi": "Gigi", "durasiDetik": 203},
    {"id": "l2", "judul": "Bukan untuk Kita", "penyanyi": "Harbor", "durasiDetik": 187},
    {"id": "l3", "judul": "Rindu", "penyanyi": "Nadi", "durasiDetik": 221},
    {"id": "l4", "judul": "Dengar", "penyanyi": "Safil", "durasiDetik": 179},
]

# Agar canggih: `lalu` dalam RTM (real-time) mengomunikasikan state ke
# extension melalui D-Bus. (Sudah ada `org.himisbah.RobotDaemon`.)
DEMO_PORT = int(os.environ.get("MEMO_MUSIC_PORT", "8766"))
DEMO_HOST = os.environ.get("MEMO_MUSIC_HOST", "127.0.0.1")


def demo_search(q):
    """Placeholder: jika `q` cocok dengan demo lagu, berarti search OK."""
    q = (q or "").lower()
    hasil = []
    for i, l in enumerate(DEMO_LAGU):
        if q and q not in (l["judul"] + " " + l["penyanyi"]).lower():
            continue
        hasil.append({**l, "index": i, "matches": 1})
    return hasil or [{"judul": "Tidak ada hasil", "penyanyi": "", "url": ""}]


def demo_play(url):
    """Placeholder: buat lagu dari URL. Jika known, pakai yang ada; lain
    kali, buat lagu sementara."""
    u = (url or "").strip()
    if not u:
        return {"error": "URL kosong"}
    if "youtu" in u and "v=" in u:
        token = urllib.parse.parse_qs(urllib.parse.urlparse(u).query).get("v", [""])[0]
        if token in ("dQw4w9WgXcQ", "9bZkp7q19f0"):
            judul, penyanyi = {"dQw4w9WgXcQ": ("Rick Astley", "Never Gonna Give You Up"),
                               "9bZkp7q19f0": ("PSY", "Gangnam Style")}[token]
            return {"ok": True, "id": f"yt_{token}", "judul": judul, "penyanyi": penyanyi,
                    "durasiDetik": 200, "url": u, "thumb": None, "suarab": "c"}
    # Placeholder lain: hapus sisa query, pakai judul yang diberikan.
    judul = u.rsplit("/", 1)[-1].split("?")[0].strip() or "Lagu"
    return {"ok": True, "id": uid(), "judul": judul, "penyanyi": "Unknow",
            "durasiDetik": 180, "url": u, "thumb": None, "suarab": "c"}


def uid():
    import secrets
    return "l" + secrets.token_hex(8)


class Jukebox:
    def __init__(self):
        self.playlist = []
        self.index = -1
        self.seek_detik = 0
        self.riwayat = []
        self._bersihkan()

    def _bersihkan(self):
        self.playlist = []
        self.index = -1

    def tambah_lagu(self, data):
        l = demo_play(data.get("url") or data.get("judul"))
        if "error" in l:
            return l
        if l["id"] in [x["id"] for x in self.playlist]:
            return {"error": "lagu sudah ada"}
        self.playlist.append(l)
        return {"ok": True, "lagu": l}

    def hapus_lagu(self, id):
        if not any(x["id"] == id for x in self.playlist):
            return {"error": "tidak ditemukan"}
        self.playlist = [x for x in self.playlist if x["id"] != id]
        return {"ok": True}

    def putar(self, index):
        if 0 <= index < len(self.playlist):
            self.index = index
        else:
            self.index = -1
        return self.now_playing()

    def prev(self):
        if not self.playlist:
            return self.now_playing()
        self.index = self.index - 1 if self.index > 0 else len(self.playlist) - 1
        return self.now_playing()

    def next(self):
        if not self.playlist:
            return self.now_playing()
        self.index = self.index + 1 if self.index < len(self.playlist) - 1 else 0
        return self.now_playing()

    def seek(self, detik):
        l = self.now_playing()
        if not l:
            return {"ok": True, "seekDetik": 0}
        self.seek_detik = max(0, min(l.get("durasiDetik") or 99999, detik))
        return {"ok": True, "seekDetik": self.seek_detik}

    def now_playing(self):
        if self.index < 0 or self.index >= len(self.playlist):
            return {"ada": False, "lagu": None}
        l = self.playlist[self.index]
        return {"ada": True, "lagu": {**l, "index": self.index}, "seekDetik": self.seek_detik}


def handle_stdin(jb):
    """Firefox:jalan perintah dari stdin, tulis ke stdout. Dibaca kembali
    oleh uji atau direct CLI."""
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            cmd = json.loads(line)
        except json.JSONDecodeError:
            continue
        action = cmd.get("action")
        if action == "search":
            res = demo_search(cmd.get("q"))
            jb.riwayat = (jb.riwayat + [{"id": "dummy", "waktuDetik": 0}])[-200:]
            print(json.dumps({"ok": True, "result": res}))
        elif action == "play":
            res = jb.tambah_lagu({"url": cmd.get("url")})
            if "error" in res:
                print(json.dumps({"ok": False, "error": res["error"]}))
            else:
                jb.index = len(jb.playlist) - 1
                print(json.dumps({"ok": True, "lagu": res["lagu"]}))
        elif action == "prev":
            print(json.dumps({"ok": True, "state": jb.prev()}))
        elif action == "next":
            print(json.dumps({"ok": True, "state": jb.next()}))
        elif action == "seek":
            print(json.dumps({"ok": True, "state": jb.seek(cmd.get("detik"))}))
        elif action == "state":
            print(json.dumps({"ok": True, "state": jb.now_playing()}))
        elif action == "playlist":
            print(json.dumps({"ok": True, "playlist": jb.playlist}))
        elif action == "reset":
            jb._bersihkan()
            print(json.dumps({"ok": True}))
        else:
            print(json.dumps({"error": "tidak diketahui aksi: " + str(action)}))


class Handler(BaseHTTPRequestHandler):
    def __init__(self, jb, *args, **kwargs):
        self.jb = jb
        super().__init__(*args, **kwargs)

    def _send(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path in ("/", "/nowplaying"):
            self._send(200, {"ok": True, "state": self.jb.now_playing()})
        elif self.path == "/playlist":
            self._send(200, {"ok": True, "playlist": self.jb.playlist})
        else:
            self._send(404, {"error": "tidak dikenal"})

    def do_POST(self):
        if self.path in ("/", "/play"):
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length) if length else b"{}"
            try:
                cmd = json.loads(raw.decode("utf-8"))
            except json.JSONDecodeError:
                self._send(400, {"error": "bad JSON"})
                return
            action = cmd.get("action")
            if action == "play":
                l = self.jb.tambah_lagu(cmd)
                if "error" in l:
                    self._send(400, l)
                else:
                    self.jb.index = len(self.jb.playlist) - 1
                    self._send(200, {"ok": True, "lagu": l})
            elif action == "prev":
                self.jb.prev()
                self._send(200, {"ok": True, "state": self.jb.now_playing()})
            elif action == "next":
                self.jb.next()
                self._send(200, {"ok": True, "state": self.jb.now_playing()})
            elif action == "seek":
                self.jb.seek(cmd.get("detik"))
                self._send(200, {"ok": True, "state": self.jb.now_playing()})
            else:
                self._send(400, {"error": "tidak diketahui aksi"})
        else:
            self._send(404, {"error": "tidak dikenal"})

    def log_message(self, fmt, *args):
        # Hindari output berlebihan ke konsol UX.
        pass


def main():
    import argparse
    ap = argparse.ArgumentParser(description="Daemon musik rumahan Memo")
    ap.add_argument("--host", default=DEMO_HOST)
    ap.add_argument("--port", type=int, default=DEMO_PORT)
    ap.add_argument("--stdio", action="store_true", help="baca stdin/stdout (gragakan uji)")
    args = ap.parse_args()

    jb = Jukebox()
    if args.stdio:
        handle_stdin(jb)
        return

    server = ThreadingHTTPServer((args.host, args.port), lambda *a, **k: Handler(jb, *a, **k))
    print(f"[memo-musik] listen {args.host}:{args.port} (stdio off)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[memo-musik] stop", flush=True)


if __name__ == "__main__":
    main()
