# Pantau Memo — Desain

Tanggal: 2026-12-14 · Status: rancangan untuk ditinjau (revisi: tanpa OpenJarvis)

Sub-proyek 1 dari 4 untuk membuat Memo punya kemampuan agen ala OpenJarvis, dibangun langsung di Memo
dengan konsep Memo. Urutan sub-proyek: (1) **Pantau terjadwal**, (2) laporan pagi bersuara,
(3) skill yang bisa dipasang, (4) riset mendalam. Dokumen ini hanya mencakup (1), ditambah event
suara `tepuk` yang dipakai juga oleh (2).

OpenJarvis sempat dipasang dan dicoba pada 2026-12-14, lalu dihapus. Hasil tesnya tetap berguna:
model sekelas `qwen3:8b` di CPU laptop ini menjawab satu diagnosis pendek dalam ±46 detik (termasuk
memuat model), dan jawabannya tepat untuk skenario Docker/mount.

## Tujuan

Memo memeriksa situs dan server milik Baban secara berkala. Bila sesuatu turun, Memo langsung memberi
kabar, lalu AI lokal menjelaskan kemungkinan penyebabnya. AI tidak menjalankan apa pun.

Contoh nyata yang melatarbelakangi: Docker gagal start saat boot karena drive `/mnt/midasforce`
belum ter-mount, dan itu baru ketahuan setelah `docker compose up` gagal.

## Di luar cakupan

- Perbaikan otomatis atau usulan perintah yang bisa dijalankan dari island.
- Agen LLM terjadwal, memori agen, skill, dan riset (sub-proyek 2–4).
- Memantau kabar atau topik web, repo GitHub, dan notifikasi proyek.
- Menyalakan atau mematikan `ai-lokal.service` otomatis oleh pantau.
- Antarmuka (panel Atur) untuk memilih penyedia AI; sementara cukup lewat `pantau.json`.
- Warna status khusus pada pill di extension GNOME (lihat bagian Pill).

## Keputusan yang sudah diambil

| Keputusan | Pilihan |
|---|---|
| Yang dipantau | Situs atau server |
| Reaksi saat turun | Kabar + diagnosis AI, tanpa mengubah apa pun |
| Pendekatan | Pemeriksaan deterministik di Memo, AI hanya untuk diagnosis |
| AI untuk diagnosis | **Bawaan hanya AI lokal** (`llama-server` di `127.0.0.1:8080`). API cloud (Gemini, Claude, atau API kompatibel OpenAI) adalah **pilihan yang harus dinyalakan sendiri** lewat `pantau.json`, lihat [Penyedia AI](#penyedia-ai) |

## Arsitektur

Pemeriksaan jalan di daemon `memo-integrasi.py` yang sudah ada, bukan proses baru. Notifikasi dan bunyi
memakai `kabarkan()` di `plugin_pola.py`, pill memakai `integrasi.pill()` dan `integrasi.tulis()`.
Mengikuti [arsitektur.md](../../arsitektur.md): extension hanya menggambar, hal berat dan I/O ada di daemon.

```
pantau.json ──> pantau_cek ──> Pantau (pantau_jalan) ──> kabarkan() ──> island
                                   │   ▲
              pantau_pola <────────┤   └── pantau_simpan (SQLite)
              (mesin status)       │
                                   └──> pantau_diagnosis ──> lokal: llama-server 127.0.0.1:8080
                                                         └─> opsional: Gemini / Claude / API kompatibel OpenAI
```

### Berkas

Semua di `bin/`, memakai pola `*_pola.py` (logika murni, bisa diuji tanpa D-Bus atau speaker).

| Berkas | Isi | Bergantung pada |
|---|---|---|
| `pantau_pola.py` | Validasi konfigurasi, isi awal, mesin status (turun, pulih, anti-spam, batas diagnosis). Waktu disuntikkan. | stdlib |
| `pantau_cek.py` | Pemeriksaan `http`, `tcp`, `mount`, `docker`, `disk`. Hanya-baca. | stdlib, `docker inspect` |
| `pantau_simpan.py` | Riwayat di `~/.local/state/memo/pantau.db`: waktu, nama, status, alasan, diagnosis, dan `penyedia` (AI yang menjawab). | `sqlite3` |
| `pantau_diagnosis.py` | Mengambil log, menyamarkan, merakit pesan, memanggil penyedia AI sesuai `ai.urut` (`lokal`, `google`, `anthropic`, `kompatibel`). | `urllib`, `otak.ALAMAT_SERVER`, `otak.server_hidup`, `otak.KUNCI_GOOGLE`, `otak.MODEL_GOOGLE` |
| `pantau_jalan.py` | Kelas `Pantau`: memuat konfigurasi, menjadwalkan, menyambung semua modul. Semua ketergantungan bisa disuntikkan. | modul di atas, `integrasi`, `plugin_pola` |
| `memo-integrasi.py` (ubah) | Membuat `Pantau` dan memanggil `putaran()` di loop yang ada. | `pantau_jalan` |
| `bunyi_pola.py` (ubah) | Event baru `tepuk`. | — |
| `docs/pantau.md` (baru) | Panduan pemakaian dan format konfigurasi. | — |

## Konfigurasi

`~/.config/memo/pantau.json`:

```json
{ "cek": [
  {"nama": "Dify web",    "jenis": "http",   "target": "http://localhost", "tiap": 60},
  {"nama": "Ollama",      "jenis": "http",   "target": "http://127.0.0.1:11434/api/version", "tiap": 60},
  {"nama": "Drive SSD",   "jenis": "mount",  "target": "/mnt/midasforce", "tiap": 60},
  {"nama": "Docker Dify", "jenis": "docker", "target": "docker-api-1", "tiap": 120},
  {"nama": "Disk utama",  "jenis": "disk",   "target": "/", "batas": 90, "tiap": 600}
],
  "ai": {"urut": ["lokal"]} }
```

Bagian `"ai"` boleh dihilangkan; bawaannya `{"urut": ["lokal"]}`.

| Jenis | Sukses bila |
|---|---|
| `http` | Status akhir 2xx atau 3xx dalam batas waktu |
| `tcp` | Port terbuka. `target` berbentuk `host:port` |
| `mount` | Path adalah mount point, bisa di-`stat`, dan bisa dibaca (menangkap kasus autofs yang belum siap) |
| `docker` | Container berstatus `running`, dan `healthy` bila punya healthcheck |
| `disk` | Pemakaian di bawah `batas` persen (bawaan 90) |

Batas: `tiap` 10–86400 detik (bawaan 60). `nama` unik, 1–40 karakter.

Aturan keamanan: semua pemeriksaan hanya membaca (HTTP GET, cek port, `docker inspect`, `statvfs`).
Tidak ada nilai dari `pantau.json` yang dieksekusi sebagai perintah shell. `target` docker divalidasi
sebagai nama container (huruf, angka, `_`, `.`, `-`) sebelum dipakai. Alamat `http` hanya boleh
`http://` atau `https://`.

## Alur

1. **Deteksi.** Pemeriksaan jalan sesuai `tiap`. Dua kali gagal berturut-turut berarti **turun**.
   Hasil dicatat di SQLite: waktu, nama, status, alasan singkat.
2. **Kabar langsung.** Notifikasi mendesak dengan bunyi `error` lewat `kabarkan()`, tanpa menunggu AI.
   Kabar hanya dikirim saat status berubah (naik ke turun, turun ke naik), bukan tiap pemeriksaan.
3. **Diagnosis AI.** Berjalan di thread terpisah supaya loop tidak macet. Konteks hanya-baca:
   hasil pemeriksaan, hingga 30 baris log terakhir (`docker logs` untuk container, `journalctl -u docker`
   untuk jenis `docker` dan `mount`), dan 5 riwayat terakhir dari SQLite. Dikirim ke penyedia pertama yang
   tersedia dari `ai.urut` (bawaan: `llama-server` lokal) dengan prompt sistem khusus diagnosis (bukan
   persona Memo, bukan mode JSON, tanpa konteks vault atau claude-mem). Hasilnya 1–2 kalimat teks, dikirim
   sebagai notifikasi lanjutan dan disimpan di riwayat.
4. **Tanpa eksekusi.** Diagnosis hanya teks. Perintah yang disebut AI hanya tampil sebagai saran.
5. **Log adalah data, bukan instruksi.** Log dibungkus penanda `<data>…</data>`, dan prompt sistem
   menyuruh model mengabaikan perintah apa pun di dalamnya. Balasan dibersihkan (blok `<think>`
   dibuang, spasi dirapikan, maksimal 300 karakter).
6. **AI tidak tersedia.** Penyedia di `ai.urut` dicoba berurutan; yang tidak tersedia dilewati (lokal:
   `otak.server_hidup()` salah; cloud: berkas kunci tidak ada atau permintaan gagal). Bila semuanya
   gagal, diagnosis dilewati dan kabar langsung tetap tampil. Pantau tidak menyalakan `ai-lokal.service`
   sendiri, karena RAM 14 GB sempit.
7. **Pulih.** Notifikasi "pulih setelah X menit" dengan bunyi `tepuk`.
8. **Batas.** Satu diagnosis per kejadian turun, paling cepat satu per 10 menit per pemeriksaan.

## Penyedia AI

`ai.urut` adalah daftar penyedia yang dicoba berurutan. Penyedia pertama yang memberi teks tidak kosong
menang; sisanya tidak dipanggil. Bawaan `["lokal"]`. Penyedia cloud **tidak pernah dipakai kecuali
disebut di `urut`**.

| Nama | Tujuan | Kunci | Model (bawaan, bisa diganti di `ai`) |
|---|---|---|---|
| `lokal` | `llama-server` di `otak.ALAMAT_SERVER` (loopback) | tanpa | model yang dimuat server |
| `google` | Gemini `generateContent` | `~/.config/memo/google.key` (berkas yang sudah dipakai `otak.py`) | `google_model`, bawaan `otak.MODEL_GOOGLE` |
| `anthropic` | Claude Messages API (`https://api.anthropic.com/v1/messages`) | `~/.config/memo/anthropic.key` | `anthropic_model`, bawaan `claude-haiku-5-5` |
| `kompatibel` | API kompatibel OpenAI (OpenRouter, OpenAI, Groq, dan lain-lain) | `~/.config/memo/kompatibel.key` | `kompatibel_model` (wajib), `kompatibel_url` (wajib, harus `https://`, kecuali loopback) |

Contoh: `"ai": {"urut": ["lokal", "anthropic"], "anthropic_model": "claude-haiku-5-5"}` berarti
coba AI lokal dulu, dan hanya bila AI lokal mati atau gagal, pakai Claude.

Aturan privasi dan keamanan:

- **Kunci tidak pernah ada di `pantau.json`, argumen, atau URL.** Hanya dibaca dari berkas kunci
  (disarankan mode 0600) dan dikirim lewat header. Berkas kunci kosong atau tidak ada berarti penyedia
  itu tidak tersedia.
- **Log disamarkan sebelum keluar dari laptop.** Untuk penyedia cloud, teks log dan alasan melewati
  penyamaran: pola kunci API dan token (`sk-…`, `AIza…`, `ghp_…`, `Bearer …`), nilai setelah
  `password=`, `token=`, `secret=`, `key=`, dan alamat email diganti `[disamarkan]`. Untuk `lokal`
  tidak ada penyamaran karena data tidak keluar.
- **Hanya yang perlu dikirim.** Maksimal 30 baris log dan 3000 karakter. Tanpa konteks vault atau
  claude-mem, tanpa isi `pantau.json`.
- **`kompatibel_url` wajib `https://`** kecuali host-nya loopback. URL lain ditolak dan penyedia itu
  dianggap tidak tersedia.
- **Pemakaian dicatat** ke riwayat diagnosis dengan nama penyedia yang dipakai, supaya terlihat kapan
  data pernah dikirim ke cloud.
- **Biaya.** Setiap diagnosis hanya satu panggilan pendek (maks 200 token keluaran), dibatasi satu per
  10 menit per pemeriksaan. API Claude berbayar per token; tier gratis Gemini punya batas dan
  ketentuan sendiri yang perlu dibaca pengguna.
- **Galat penyedia** (timeout 60 detik untuk cloud, 240 detik untuk lokal, HTTP 4xx/5xx, JSON rusak)
  tidak melempar galat: penyedia itu dilewati dan penyedia berikutnya dicoba.

## Pill

Satu pill `pantau` memakai bentuk pill yang ada (`integrasi.pill(id, judul, sub, aktif, angka)`).
`sub` berisi ringkasan ("5 pemeriksaan normal", atau "turun: Dify web" dan, bila ada, diagnosis untuk
satu-satunya yang turun). `angka` adalah jumlah yang sedang turun. Pewarnaan merah/hijau mengikuti apa
yang sudah didukung extension. Warna status khusus di extension adalah pekerjaan terpisah.

## Penanganan galat

| Kasus | Perilaku |
|---|---|
| `pantau.json` tidak ada | Memakai isi awal dan menuliskannya sekali |
| `pantau.json` rusak | Memo tetap hidup, melapor sekali di stderr dan satu notifikasi, memakai isi awal tanpa menimpa berkas |
| Satu entri tidak sah | Entri itu dilewati dengan peringatan di stderr, entri lain tetap jalan |
| Pemeriksaan melebihi batas waktu | Dihitung gagal. Setiap pemeriksaan punya timeout 5 detik |
| `docker` tidak ada atau daemon mati | Pemeriksaan `docker` gagal dengan alasan jelas, bukan crash |
| SQLite tidak bisa ditulis | Pantau jalan tanpa riwayat |
| Thread diagnosis galat | Galat dicetak ke stderr, loop utama tidak terganggu |
| `ai.urut` berisi nama tak dikenal atau bukan daftar | Nama itu dilewati dengan peringatan; bila tidak ada yang sah, memakai `["lokal"]` |
| Penyedia cloud tanpa berkas kunci | Dilewati tanpa galat |

## Pengujian

Gaya `tests/test_*.py` yang sudah ada: skrip Python biasa dengan fungsi `cek(label, syarat)`, keluar
dengan kode 1 bila ada yang gagal, dijalankan oleh `tests/semua.sh`. Satu berkas uji per modul.

- Mesin status dengan jam palsu: tepat dua gagal berturut-turut baru turun, tidak spam, pulih memberi
  peristiwa sekali, batas diagnosis 10 menit dan sekali per kejadian.
- Validasi konfigurasi: entri sah, entri tidak sah dilewati, batas `tiap`, nama ganda, nama container
  berbahaya ditolak.
- Tiap pemeriksaan pada kasus berhasil dan gagal, memakai server HTTP lokal sementara, path sementara,
  `docker` dan `statvfs` palsu. Tidak ada koneksi ke luar.
- Diagnosis: server palsu yang menjawab, tidak menjawab, dan menjawab sampah. Pembersihan balasan.
- Penyedia: urutan `ai.urut` dihormati; penyedia gagal dilewati ke berikutnya; cloud tanpa kunci
  dilewati; `lokal` tidak pernah memanggil jaringan selain loopback; `kompatibel_url` non-`https` dan
  non-loopback ditolak; bentuk permintaan Gemini, Claude, dan kompatibel-OpenAI benar (kunci di header,
  bukan di URL atau badan).
- Penyamaran: kunci API, token, `password=…`, dan email diganti `[disamarkan]` untuk cloud, dan
  tidak ada penyamaran untuk `lokal`.
- Orkestrasi `Pantau` dengan semua ketergantungan palsu: kabar dikirim sekali saat turun, diagnosis
  dijalankan sekali, pulih mengirim `tepuk`, konfigurasi rusak tidak membuat crash.

## Event suara `tepuk`

Event baru di `bunyi_pola.py`: `EVENT` ditambah `tepuk`. `~/.config/memo/suara/tepuk.{wav,mp3,ogg}`
menimpa bawaan. Tanpa berkas kustom, jatuh ke bunyi tema sistem `complete`. Rekaman tepuk tangan
disediakan pengguna atau dicarikan sumber berlisensi bebas kemudian. Tidak ada rekaman yang dibuat
atau diunduh oleh pekerjaan ini. Sub-proyek 2 akan memakai event ini juga.

## AI lokal dan RAM

Diagnosis memakai `ai-lokal.service` yang sudah ada (tombol `ai: on/off` di panel). Laptop 14 GB tanpa
GPU: model itu butuh beberapa GB saat hidup, jadi sebaiknya tidak dinyalakan bersamaan dengan seluruh
stack Dify saat main game. Itu pilihan pengguna, bukan urusan pantau.

## Urutan implementasi

1. `pantau_pola.py` dan tesnya.
2. `pantau_cek.py` dan tesnya.
3. `pantau_simpan.py` dan tesnya.
4. `pantau_diagnosis.py` dan tesnya.
5. `pantau_jalan.py` dan tesnya.
6. Sambungan ke `memo-integrasi.py`.
7. Event `tepuk`.
8. `docs/pantau.md` dan uji manual.
