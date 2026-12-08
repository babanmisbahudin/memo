"""Uji otak lokal — tanpa model sungguhan: server palsu kecil di port acak."""
import http.server, json, pathlib, sys, threading
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import os, tempfile
_tmp = tempfile.mkdtemp()
os.environ["XDG_STATE_HOME"] = _tmp
os.environ["XDG_CONFIG_HOME"] = _tmp   # tanpa ini kunci Google asli terbaca dan Gemini sungguhan dipanggil
os.environ["MEMO_SHM"] = _tmp
os.environ["AI_PENGETAHUAN_DB"] = os.path.join(_tmp, "tidak-ada.db")   # jangan sentuh basis pengetahuan asli
import otak
import pemakaian_pola

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")

# --- server mati: tidak boleh mencoba apa pun, harus melapor jelas
otak.ALAMAT_SERVER = "http://127.0.0.1:1"       # port tertutup
cek("server mati terdeteksi", otak.server_hidup() is False)
cek("tidak ada backend saat mati", otak.backend_tersedia() == [])
say, cmd, pakai, galat, aksi = otak.tanya("halo")
cek("saat mati: tidak ada jawaban", say == "" and cmd is None and pakai is None)
cek("saat mati: pesan galat menyebut mati", galat is not None and "mati" in galat)

# --- server palsu
BALASAN = {"isi": ""}
class Palsu(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(b'{"status":"ok"}')
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); self.rfile.read(n)
        corpus = json.dumps({"choices": [{"message": {"content": BALASAN["isi"]}}], "usage": {"prompt_tokens": 120, "completion_tokens": 30}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.end_headers(); self.wfile.write(corpus)

srv = http.server.HTTPServer(("127.0.0.1", 0), Palsu)
threading.Thread(target=srv.serve_forever, daemon=True).start()
otak.ALAMAT_SERVER = f"http://127.0.0.1:{srv.server_port}"

cek("server hidup terdeteksi", otak.server_hidup() is True)
cek("backend tersedia = lokal", otak.backend_tersedia() == ["lokal"])
cek("pilih_backend memberi lokal", otak.pilih_backend("claude") == "lokal")

BALASAN["isi"] = '{"say": "Halo Baban.", "command": null, "aksi": null}'
say, cmd, pakai, galat, aksi = otak.tanya("halo")
cek("JSON bersih terbaca", say == "Halo Baban." and cmd is None and galat is None and pakai == "lokal")

BALASAN["isi"] = 'Tentu!\n{"say": "Dibuka.", "command": null, "aksi": {"jenis": "url", "target": "https://a.id"}}\nsemoga membantu'
say, cmd, pakai, galat, aksi = otak.tanya("buka a.id")
cek("JSON di tengah teks tetap terambil", say == "Dibuka." and aksi == {"jenis": "url", "target": "https://a.id"})

BALASAN["isi"] = "bukan json sama sekali"
say, cmd, pakai, galat, aksi = otak.tanya("halo")
cek("bukan JSON: dibacakan apa adanya", say == "bukan json sama sekali" and galat is None)

BALASAN["isi"] = ""
say, cmd, pakai, galat, aksi = otak.tanya("halo")
cek("jawaban kosong dilaporkan", galat is not None and "kosong" in galat)

# --- pemakaian tercatat (angka saja, tanpa isi percakapan)
r = pemakaian_pola.ringkasan()
cek("panggilan sukses tercatat", r["total"]["panggilan"] >= 4)
cek("token masuk/keluar dijumlah", r["total"]["token_masuk"] >= 480 and r["total"]["token_keluar"] >= 120)
cek("panggilan kosong dihitung galat", r["total"]["galat"] >= 1)
cek("tujuh hari tersedia", len(r["tujuh_hari"]) == 7 and r["tujuh_hari"][-1]["panggilan"] == r["hari_ini"]["panggilan"])
cek("ringkasan shm ditulis", os.path.exists(os.path.join(_tmp, "ai-lokal.pemakaian.json")))
import sqlite3
isi = " ".join(str(c) for row in sqlite3.connect(pemakaian_pola.DB).execute("select * from panggilan") for c in row)
cek("isi percakapan tidak tersimpan", "Halo Baban" not in isi and "buka a.id" not in isi)

# --- pembersih teks polos (model kecil kadang tetap mengeluarkan markdown/LaTeX)
b = otak.bersihkan_say
cek("LaTeX \\text dibuka", b(r"$3 \text{ kg} \times Rp 28.000 = Rp 84.000$") == "3 kg x Rp 28.000 = Rp 84.000")
cek("markdown tebal dibuang", b("Jawabannya **Rp 46.000** ya") == "Jawabannya Rp 46.000 ya")
cek("backtick dibuang", b("Jalankan `git status` dulu") == "Jalankan git status dulu")
cek("judul markdown dibuang", b("## Hasil\nSelesai") == "Hasil\nSelesai")
cek("butir daftar dibuang", b("- satu\n- dua") == "satu\ndua")
cek("teks polos tidak berubah", b("Saya buka YouTube sekarang.") == "Saya buka YouTube sekarang.")
cek("kosong/None aman", b("") == "" and b(None) is None)
cek("angka dengan tanda kali biasa utuh", b("2 * 3 = 6") == "2 * 3 = 6")
BALASAN["isi"] = '{"say": "Kembalian **Rp 46.000**", "command": null, "aksi": null}'
say, *_ = otak.tanya("hitung")
cek("tanya() membersihkan say", say == "Kembalian Rp 46.000")
cek("prompt melarang klaim berhasil", "JANGAN bilang sudah berhasil" in otak.PROMPT)

print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
