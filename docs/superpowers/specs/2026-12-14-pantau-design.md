# Pantau Memo — Desain

Tanggal: 2026-12-14 · Status: rancangan untuk ditinjau

Sub-proyek 1 dari 4 untuk membawa kemampuan ala [OpenJarvis](https://github.com/open-jarvis/OpenJarvis)
ke Memo dengan konsep Memo. Urutan sub-proyek: (1) **Pantau terjadwal**, (2) laporan pagi bersuara,
(3) skill yang bisa dipasang, (4) riset mendalam. Dokumen ini hanya mencakup (1), ditambah event
suara `tepuk` yang dipakai juga oleh (2).

## Tujuan

Memo memeriksa situs dan server milik Baban secara berkala. Bila sesuatu turun, Memo langsung memberi
kabar, lalu AI menjelaskan kemungkinan penyebabnya. AI tidak menjalankan apa pun.

Contoh nyata yang melatarbelakangi: Docker gagal start saat boot karena drive `/mnt/midasforce`
belum ter-mount, dan itu baru ketahuan setelah `docker compose up` gagal.

## Di luar cakupan

- Perbaikan otomatis atau usulan perintah yang bisa dijalankan dari island.
- Agen LLM terjadwal, memori agen, skill, dan riset (sub-proyek 2–4).
- Memantau kabar atau topik web, repo GitHub, dan notifikasi proyek.
- Menyalakan atau mematikan `jarvis serve` otomatis oleh Memo.

## Keputusan yang sudah diambil

| Keputusan | Pilihan |
|---|---|
| Yang dipantau | Situs atau server |
| Reaksi saat turun | Kabar + diagnosis AI, tanpa mengubah apa pun |
| Pendekatan | Hibrida: pemeriksaan deterministik di Memo, OpenJarvis hanya untuk diagnosis |
| Penyimpanan OpenJarvis | SSD `/mnt/midasforce/openjarvis` (drive `/` sisa ±8 GB) |
| Alat OpenJarvis aktif | `web_search`, `file_read`. `shell_exec` dan `code_interpreter` dimatikan |

## Arsitektur

Pemeriksaan jalan di daemon `memo-integrasi.py` yang sudah ada, bukan proses baru. Notifikasi, pill,
dan bunyi memakai jalur yang sudah ada (`kabarkan()` di `plugin_pola.py`). Mengikuti
[arsitektur.md](../../arsitektur.md): extension hanya menggambar, hal berat dan I/O ada di daemon.

```
pantau.json ──> pantau_cek ──> pantau_pola (mesin status) ──> kabarkan() ──> island
                                     │                              ▲
                                     ├──> pantau_simpan (SQLite)    │
                                     └──> pantau_diagnosis ──> jarvis serve (127.0.0.1:8765)
```

### Berkas

Semua di `bin/`, memakai pola `*_pola.py` (logika murni, bisa diuji tanpa D-Bus atau speaker).

| Berkas | Isi | Bergantung pada |
|---|---|---|
| `pantau_pola.py` | Mesin status: gagal berturut-turut, turun, pulih, anti-spam. Waktu disuntikkan. | — |
| `pantau_cek.py` | Pemeriksaan `http`, `tcp`, `mount`, `docker`, `disk`. Hanya-baca. | stdlib, `docker inspect` |
| `pantau_simpan.py` | Riwayat di `~/.local/state/memo/pantau.db`. | `sqlite3` |
| `pantau_diagnosis.py` | Merakit konteks dan memanggil `jarvis serve`. | `urllib` |
| `memo-integrasi.py` (ubah) | Memanggil pantau di loop yang ada. | modul di atas |
| `bunyi_pola.py` (ubah) | Event baru `tepuk`. | — |
| `jarvis-serve.service` (baru) | Unit user systemd sesuai-permintaan. | — |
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
]}
```

| Jenis | Sukses bila |
|---|---|
| `http` | Status 2xx atau 3xx dalam batas waktu |
| `tcp` | Port terbuka |
| `mount` | Path adalah mount point yang benar-benar ter-mount |
| `docker` | Container berstatus `running` (dan `healthy` bila punya healthcheck) |
| `disk` | Pemakaian di bawah `batas` persen |

Aturan keamanan: semua pemeriksaan hanya membaca (HTTP GET, cek port, `docker inspect`, `statvfs`).
Tidak ada nilai dari `pantau.json` yang dieksekusi sebagai perintah shell. `target` docker divalidasi
sebagai nama container (huruf, angka, `_`, `.`, `-`) sebelum dipakai.

## Alur

1. **Deteksi.** Pemeriksaan jalan sesuai `tiap`. Dua kali gagal berturut-turut berarti **turun**.
   Hasil dicatat di SQLite: waktu, nama, status, alasan singkat.
2. **Kabar langsung.** Pill merah dan notifikasi lewat `kabarkan()` dengan bunyi, tanpa menunggu AI.
   Kabar hanya dikirim saat status berubah (naik ke turun, turun ke naik), bukan tiap pemeriksaan.
3. **Diagnosis AI.** Konteks hanya-baca: hasil pemeriksaan, 30 baris log terakhir (`docker logs` atau
   `journalctl` komponen terkait), dan riwayat dari SQLite. Dikirim ke `jarvis serve`
   (`POST /v1/chat/completions`, model `qwen3:8b`). Hasil berupa 1–2 kalimat teks di island dan riwayat.
4. **Tanpa eksekusi.** Diagnosis hanya teks. Perintah yang disebut AI hanya ditampilkan sebagai saran.
5. **AI tidak tersedia.** Bila `jarvis serve` tidak menjawab, diagnosis dilewati dan pill merah tetap
   tampil tanpa penjelasan. Memo tidak menyalakan server atau memuat model sendiri.
6. **Pulih.** Pill hijau, kabar "pulih setelah X menit", dan bunyi `tepuk`.
7. **Batas.** Satu diagnosis per kejadian turun, paling cepat satu per 10 menit per pemeriksaan.

## Penanganan galat

| Kasus | Perilaku |
|---|---|
| `pantau.json` tidak ada | Memakai isi awal di atas dan menuliskannya sekali |
| `pantau.json` rusak | Memo tetap hidup, melapor sekali di log dan satu notifikasi, memakai isi awal |
| Satu entri tidak sah | Entri itu dilewati dengan peringatan, entri lain tetap jalan |
| Pemeriksaan melebihi batas waktu | Dihitung gagal. Setiap pemeriksaan punya timeout (bawaan 5 detik) |
| `docker` tidak ada atau daemon mati | Pemeriksaan `docker` gagal dengan alasan jelas, bukan crash |
| SQLite tidak bisa ditulis | Pemantauan jalan tanpa riwayat, melapor sekali |

## Pengujian

`tests/test_pantau.py`, gaya `tests/test_*.py` yang sudah ada.

- Mesin status dengan jam palsu: tepat dua gagal berturut-turut baru turun, tidak spam, pulih memberi
  kabar sekali.
- Tiap pemeriksaan pada kasus berhasil dan gagal, memakai server HTTP lokal sementara dan path
  sementara. `docker` diganti palsu. Tidak ada koneksi ke luar.
- Diagnosis dengan server palsu yang menjawab, tidak menjawab, dan lambat. Memo tidak macet dan pill
  tetap tampil.
- `pantau.json` rusak, kosong, dan entri tidak sah.
- Validasi nama container menolak masukan berbahaya.

## Layanan `jarvis-serve`

Unit user systemd sesuai-permintaan (tanpa `[Install]`, tidak pernah hidup sendiri), serupa
`ai-lokal.service`. Memakai `OPENJARVIS_HOME=/mnt/midasforce/openjarvis`, bind `127.0.0.1:8765`.
Dinyalakan manual: `systemctl --user start jarvis-serve`. Tombol di panel Memo (seperti `ai: on/off`)
adalah pekerjaan lanjutan, bukan bagian ini.

Catatan RAM: laptop 14 GB tanpa GPU. `jarvis serve` dengan `qwen3:8b` butuh ±6 GB saat diagnosis
berjalan. Sebaiknya tidak dinyalakan bersamaan dengan seluruh stack Dify dan `ai-lokal`.

## Event suara `tepuk`

Event baru di `bunyi_pola.py`: `EVENT` ditambah `tepuk`. `~/.config/memo/suara/tepuk.{wav,mp3,ogg}`
menimpa bawaan. Tanpa berkas kustom, jatuh ke bunyi tema sistem `complete`. Rekaman tepuk tangan
disediakan pengguna atau dicarikan sumber berlisensi bebas kemudian. Tidak ada rekaman yang dibuat
atau diunduh oleh pekerjaan ini. Sub-proyek 2 akan memakai event ini juga.

## Urutan implementasi

1. `pantau_pola.py` dan tesnya.
2. `pantau_cek.py` dan tesnya.
3. `pantau_simpan.py`.
4. Sambungan ke `memo-integrasi.py`.
5. `pantau_diagnosis.py` dan `jarvis-serve.service`.
6. Event `tepuk`.
7. `docs/pantau.md`.

## Keadaan pemasangan OpenJarvis (2026-12-14)

- Terpasang di `/mnt/midasforce/openjarvis`, termasuk paket `[server]`. `OPENJARVIS_HOME` ada di `~/.bashrc`.
- Config: engine `ollama`, model `qwen3:8b`, analitik mati, alat `web_search` dan `file_read`.
- `jarvis serve --host 127.0.0.1 --port 8765` sudah dites naik (`/health` OK, `/v1/models` mencantumkan `qwen3:8b`).
- Bentuk hasil agen untuk `chat/completions` dengan agen belum diuji. Diagnosis memakai panggilan
  `chat/completions` biasa.
