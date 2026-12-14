# Pantau

Memo memeriksa situs dan server milikmu secara berkala. Saat sesuatu turun, Memo langsung memberi
kabar (notifikasi + bunyi), lalu AI menjelaskan kemungkinan penyebabnya. AI hanya menghasilkan
teks; tidak ada perintah yang dijalankan. Rancangan lengkap:
[spesifikasi](superpowers/specs/2026-12-14-pantau-design.md).

Pantau berjalan di dalam daemon `memo-integrasi` yang sudah ada, tidak ada service baru.

## Mengaktifkan

Daemon yang sedang berjalan masih memakai kode lama. Muat ulang sekali:

```
systemctl --user restart memo-integrasi
```

Pada jalan pertama Memo menulis `~/.config/memo/pantau.json` dengan isi awal (di bawah). Sunting
berkas itu sesukamu, lalu restart lagi. Perubahan dibaca saat daemon mulai.

## Konfigurasi: `~/.config/memo/pantau.json`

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

| Jenis | Berhasil bila | Catatan |
|---|---|---|
| `http` | status akhir 2xx atau 3xx | hanya `http://` atau `https://`; GET |
| `tcp` | port terbuka | `target` berbentuk `host:port` |
| `mount` | path benar-benar ter-mount, bisa di-`stat` dan dibaca | menangkap kasus drive belum siap saat boot |
| `docker` | container `running` (dan `healthy` bila punya healthcheck) | memakai `docker inspect`, nama divalidasi |
| `disk` | pemakaian di bawah `batas` persen | `batas` bawaan 90 |

- `nama` harus unik (1–40 karakter). `tiap` dalam detik, 10–86400 (bawaan 60).
- Entri yang tidak sah dilewati dengan peringatan di log daemon; entri lain tetap jalan.
- Berkas rusak: Memo memakai isi awal, memberi satu notifikasi, dan tidak menimpa berkasmu.
- Semua pemeriksaan hanya membaca. Tidak ada isi berkas ini yang dijalankan sebagai perintah shell.

## Cara kerja

1. Sebuah pemeriksaan dianggap **turun** setelah gagal **dua kali berturut-turut**.
2. Memo langsung mengirim notifikasi mendesak dengan bunyi `error`. Kabar hanya dikirim saat status
   berubah, bukan tiap pemeriksaan.
3. AI menyusul di latar belakang: ia membaca hasil, hingga 30 baris log, dan riwayat terakhir,
   lalu menjelaskan penyebab dalam 1–2 kalimat (notifikasi kedua). Satu diagnosis per kejadian,
   paling cepat satu per 10 menit per pemeriksaan.
4. Saat pulih: notifikasi "pulih setelah X menit" dengan bunyi `tepuk`.
5. Riwayat (turun, pulih, diagnosis, dan AI yang menjawab) tersimpan di
   `~/.local/state/memo/pantau.db`.

Pill `pantau` menampilkan ringkasan dan jumlah yang turun.

## Penyedia AI

`ai.urut` menentukan AI mana yang dicoba, berurutan. Yang pertama memberi jawaban dipakai.
Bawaannya hanya `["lokal"]`, dan **penyedia cloud tidak pernah dipakai kecuali kamu menyebutnya**.

| Nama | Tujuan | Berkas kunci | Opsi (di bagian `ai`) |
|---|---|---|---|
| `lokal` | `llama-server` di laptop (tombol `ai: on/off` di panel) | tanpa | — |
| `google` | Gemini | `~/.config/memo/google.key` (yang sudah dipakai Memo) | `google_model` |
| `anthropic` | Claude | `~/.config/memo/anthropic.key` | `anthropic_model` (bawaan `claude-haiku-5-5`) |
| `kompatibel` | API ala OpenAI (OpenRouter, OpenAI, Groq, dll.) | `~/.config/memo/kompatibel.key` | `kompatibel_url` (wajib `https://`), `kompatibel_model` (wajib) |

Contoh: coba AI lokal dulu, dan hanya bila ia mati, pakai Claude:

```json
"ai": {"urut": ["lokal", "anthropic"], "anthropic_model": "claude-haiku-5-5"}
```

Menyimpan kunci (jangan tempel kunci di chat atau di `pantau.json`):

```
install -m 600 /dev/null ~/.config/memo/anthropic.key
$EDITOR ~/.config/memo/anthropic.key        # isi satu baris: kuncinya
```

Privasi:
- Kunci hanya dibaca dari berkas, dan dikirim lewat header (tidak pernah di URL atau badan).
- Untuk penyedia cloud, log disamarkan dulu: kunci API, token, nilai `password=`/`token=`/`secret=`/`key=`,
  dan email menjadi `[disamarkan]`. Hanya hingga 30 baris log dan 3000 karakter yang dikirim.
- AI lokal tidak keluar dari laptop, jadi tidak ada penyamaran.
- Riwayat mencatat AI mana yang menjawab tiap diagnosis, jadi terlihat kapan data pernah dikirim ke cloud.
- API Claude berbayar per token (satu panggilan pendek per diagnosis). Tier gratis Gemini punya batas
  dan ketentuan sendiri; bacalah sebelum memakainya untuk data yang sensitif.
- Pantau tidak menyalakan AI lokal sendiri (RAM 14 GB sempit). Bila AI lokal mati dan tidak ada
  penyedia lain, hanya kabar langsung yang tampil.

## Bunyi tepuk

Event `tepuk` dimainkan saat sesuatu pulih. Tanpa berkas kustom ia memakai bunyi tema sistem
`complete`. Untuk bunyi tepuk tanganmu sendiri, taruh `~/.config/memo/suara/tepuk.wav`
(atau `.mp3` / `.ogg`). Coba dengan `bin/memo-bunyi.py tepuk`.

## Mencoba

```
python3 tests/test_pantau_pola.py        # dan test_pantau_cek / simpan / diagnosis / jalan
bash tests/semua.sh                      # seluruh suite
bin/memo-integrasi.py --status           # satu putaran paksa; mencetak hasil tiap pemeriksaan
```

`--status` tidak mengirim notifikasi dan tidak meminta diagnosis, tetapi ia juga menjalankan plugin
dan menulis ulang pill di `/dev/shm`, sama seperti sebelumnya.
