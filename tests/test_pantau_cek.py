"""Uji pantau_cek — hanya loopback, path sementara, docker dan statvfs palsu."""
import http.server, pathlib, socket, subprocess, sys, tempfile, threading, time, types
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "bin"))
import pantau_cek as c

gagal = lolos = 0
def cek(label, syarat):
    global gagal, lolos
    if syarat: lolos += 1
    else:
        gagal += 1
        print(f"GAGAL | {label}")


class Penangan(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/gone":
            self.send_response(404)
        elif self.path == "/err":
            self.send_response(500)
        elif self.path == "/lambat":
            time.sleep(1.5)
            self.send_response(200)
        elif self.path == "/pindah":
            self.send_response(302)
            self.send_header("Location", "/")
        else:
            self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Penangan)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
dasar = f"http://127.0.0.1:{port}"

# --- http ---
ok, alasan = c.cek_http(dasar + "/")
cek("http 200 sukses", ok and "200" in alasan)
cek("http redirect diikuti lalu sukses", c.cek_http(dasar + "/pindah")[0])
ok, alasan = c.cek_http(dasar + "/gone")
cek("http 404 gagal", not ok and "404" in alasan)
ok, alasan = c.cek_http(dasar + "/err")
cek("http 500 gagal", not ok and "500" in alasan)
t0 = time.monotonic()
ok, alasan = c.cek_http(dasar + "/lambat", timeout=0.4)
cek("http lambat gagal cepat (timeout)", not ok and time.monotonic() - t0 < 1.2)
s = socket.socket(); s.bind(("127.0.0.1", 0)); mati = s.getsockname()[1]; s.close()
cek("http port tertutup gagal", not c.cek_http(f"http://127.0.0.1:{mati}/", timeout=1)[0])
cek("http skema ftp ditolak", not c.cek_http("ftp://127.0.0.1/")[0])
cek("http skema file ditolak", not c.cek_http("file:///etc/passwd")[0])

# --- tcp ---
cek("tcp port terbuka sukses", c.cek_tcp(f"127.0.0.1:{port}")[0])
cek("tcp port tertutup gagal", not c.cek_tcp(f"127.0.0.1:{mati}", timeout=1)[0])
cek("tcp target rusak gagal", not c.cek_tcp("tanpa-port")[0])

# --- mount ---
cek("mount '/' sukses", c.cek_mount("/")[0])
with tempfile.TemporaryDirectory() as d:
    ok, alasan = c.cek_mount(d)
    cek("mount: direktori biasa gagal", not ok and "ter-mount" in alasan)
cek("mount: path tidak ada gagal", not c.cek_mount("/tidak/ada/sama/sekali")[0])

# --- docker (runner palsu) ---
def runner(returncode=0, stdout="", stderr="", galat=None, catat=None):
    def f(perintah, **kw):
        if catat is not None:
            catat.append((perintah, kw))
        if galat:
            raise galat
        return types.SimpleNamespace(returncode=returncode, stdout=stdout, stderr=stderr)
    return f

cek("docker running tanpa healthcheck sukses", c.cek_docker("api", runner=runner(stdout="running|\n"))[0])
cek("docker running healthy sukses", c.cek_docker("api", runner=runner(stdout="running|healthy\n"))[0])
ok, alasan = c.cek_docker("api", runner=runner(stdout="running|unhealthy\n"))
cek("docker unhealthy gagal", not ok and "unhealthy" in alasan)
ok, alasan = c.cek_docker("api", runner=runner(stdout="exited|\n"))
cek("docker exited gagal", not ok and "exited" in alasan)
ok, alasan = c.cek_docker("api", runner=runner(returncode=1, stderr="Error: No such object: api\n"))
cek("docker tak ada gagal dengan alasan", not ok and "No such object" in alasan)
ok, alasan = c.cek_docker("api", runner=runner(galat=FileNotFoundError()))
cek("docker tidak terpasang", not ok and "tidak ditemukan" in alasan)
ok, alasan = c.cek_docker("api", runner=runner(galat=subprocess.TimeoutExpired("docker", 5)))
cek("docker timeout gagal", not ok and "tidak menjawab" in alasan)
dicatat = []
ok, _ = c.cek_docker("a; rm -rf /", runner=runner(catat=dicatat))
cek("docker nama berbahaya ditolak tanpa memanggil docker", not ok and dicatat == [])
dicatat = []
c.cek_docker("api", runner=runner(stdout="running|", catat=dicatat))
perintah = dicatat[0][0]
cek("docker memakai daftar argumen, bukan shell", isinstance(perintah, list) and "shell" not in dicatat[0][1]
    and perintah[:2] == ["docker", "inspect"] and perintah[-1] == "api")

# --- disk (statvfs palsu) ---
def vfs(bfree, bavail=None, blocks=1000):
    return lambda path: types.SimpleNamespace(f_blocks=blocks, f_bfree=bfree,
                                              f_bavail=bfree if bavail is None else bavail, f_frsize=4096)

ok, alasan = c.cek_disk("/", 90, statvfs=vfs(500))
cek("disk 50% di bawah batas 90 sukses", ok and "50%" in alasan)
ok, alasan = c.cek_disk("/", 90, statvfs=vfs(100))
cek("disk 90% sama dengan batas gagal", not ok and "90%" in alasan)
cek("disk 93% gagal", not c.cek_disk("/", 90, statvfs=vfs(70))[0])
cek("disk 0 blok: gagal tanpa crash", not c.cek_disk("/", 90, statvfs=vfs(0, blocks=0))[0])
def rusak(path): raise OSError("tidak ada")
cek("disk OSError gagal", not c.cek_disk("/x", 90, statvfs=rusak)[0])

# --- jalankan: dispatch ---
cek("jalankan http", c.jalankan({"jenis": "http", "target": dasar + "/", "nama": "w"})[0])
cek("jalankan tcp", c.jalankan({"jenis": "tcp", "target": f"127.0.0.1:{port}", "nama": "t"})[0])
cek("jalankan mount", c.jalankan({"jenis": "mount", "target": "/", "nama": "m"})[0])
cek("jalankan docker", c.jalankan({"jenis": "docker", "target": "api", "nama": "d"},
                                   runner=runner(stdout="running|"))[0])
cek("jalankan disk memakai batas", not c.jalankan({"jenis": "disk", "target": "/", "batas": 40, "nama": "k"},
                                                   statvfs=vfs(500))[0])
ok, alasan = c.jalankan({"jenis": "aneh", "target": "x", "nama": "z"})
cek("jalankan jenis aneh gagal", not ok and "aneh" in alasan)
ok, alasan = c.jalankan({"jenis": "disk", "target": "/", "nama": "k"}, statvfs=rusak)
cek("jalankan: galat tak terduga jadi gagal", not ok)

server.shutdown()
print(f"\n{lolos} lolos, {gagal} gagal")
sys.exit(1 if gagal else 0)
