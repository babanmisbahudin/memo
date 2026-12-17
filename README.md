# Memo

**MEMO** adalah singkatan dari **Mini Everyday Mate Online** — teman digital
sehari-hari yang hadir di desktop.

Memo adalah asisten desktop untuk GNOME, tampil sebagai robot piksel yang
menempel di panel atas. Memo bisa menjadi teman di desktop, menampilkan
aktivitas agen coding, meminta konfirmasi izin, dan menyediakan panel untuk
chat, riwayat, pengaturan, serta perawatan Memo.

Memo dikembangkan sebagai extension GNOME Shell dan skrip Python/JavaScript.
Integrasi agen coding, layanan latar, suara, sambutan login, dan layar kunci
adalah fitur tambahan yang bisa dipasang sesuai kebutuhan.

## Bagian

| Bagian | Isi | Dokumen |
|---|---|---|
| Wajah + island | `extension/` (GNOME Shell), wajah Cairo, gerak piksel ala Mochi, D-Bus `org.himisbah.Robot` | [arsitektur.md](docs/arsitektur.md), [fase-1-wajah-ekspresif.md](docs/fase-1-wajah-ekspresif.md) |
| Sesi agen & izin | hook Claude Code/OpenCode → `memo-agen` → island | [integrasi-agen.md](docs/integrasi-agen.md) |
| Plugin | sumber kabar tambahan milikmu → notifikasi laptop | [integrasi-agen.md](docs/integrasi-agen.md#plugin) |
| Ngobrol | `memo-suara` (whisper + otak.py: **AI lokal via llama-server**, dinyalakan/dimatikan dari tombol `ai` di panel; suara lewat `bin/memo`) | [arsitektur.md](docs/arsitektur.md) |
| Suara | `bin/memo` — edge-tts Gadis + efek "tiny robot" (imut, speaker mungil), cache, cadangan espeak | [suara-memo.md](docs/suara-memo.md) |
| Dipanggil suara | Sebut "Memo", lalu perintahnya; whisper lokal, sakelar mikrofon di panel | [memo-dengar.md](docs/memo-dengar.md) |
| Kelola laptop | "buka youtube / terminal / folder memo" dari chat & suara | [kelola-laptop.md](docs/kelola-laptop.md) |
| Sambutan | `sambutan/` — animasi piksel layar penuh saat login, Log Out, Restart, Power Off, Suspend | [sambutan.md](docs/sambutan.md) |
| Memo hidup | `extension/hidup/` — Memo keluar dari island, hidup di desktop ala NPC (lompat, ngintip, sifat; atraksi: ayunan, gelantungan, terjun payung, naik mobil) | [memo-hidup.md](docs/memo-hidup.md) |
| Island & panel CRT | `extension/crt.js`, `widgetCrt.js` — island & panel gaya layar mini CRT: beranda, riwayat, chat, atur, pintasan | [island-crt.md](docs/island-crt.md) |
| Ceklis harian | `extension/targetPola.js` — daftar tugas lokal; tugas belum selesai dibawa ke hari berikutnya | [spesifikasi produktivitas](docs/superpowers/specs/2026-10-19-siklus-hidup-design.md) |
| Pantau | `bin/pantau_*.py` — memeriksa situs/server (http, tcp, mount, docker, disk), memberi kabar saat turun/pulih, AI menjelaskan penyebabnya (lokal atau API cloud opsional); jalan di `memo-integrasi` | [pantau.md](docs/pantau.md) |
| Layar login & kunci | `login/` — pemandangan piksel menurut jam (pagi/siang/sore/malam) + kartu sandi CRT; tema GDM + extension `memo-kunci@local` | [layar-login.md](docs/layar-login.md) |

## Arah pengembangan

Memo juga dirancang untuk membantu mengelola pekerjaan, selain menjadi teman
desktop dan asisten agen coding. Rencana pengembangan jangka panjang tercantum di
[spesifikasi siklus hidup dan produktivitas](docs/superpowers/specs/2026-10-19-siklus-hidup-design.md);
fitur yang belum tersedia:

- **Journey** untuk target besar dan langkah-langkahnya, serta **Habits**
  untuk kebiasaan rutin dengan pengingat dan streak masih direncanakan.
- Pengingat tenggat dan ringkasan harian, kemajuan visual bergaya piksel,
  serta koin sebagai apresiasi.
- Penyambung opsional ke Obsidian, kalender `.ics`, dan ekspor CSV/JSON.
- Tahap berikutnya: Memo berteman melalui jaringan lokal, kemudian menikah
  dan punya anak.

Studio Memo untuk memilih nama, gender, dan rupa avatar dengan pratinjau
seperti layar pemilihan karakter **sudah tersedia** saat Memo baru dibuat.
Avatar juga dapat dipilih ulang kapan saja melalui **Atur → Avatar Memo**,
tanpa menghapus umur, kebutuhan, atau album Memo.
Fitur **Journey, Habits, pengingat, koin, grafik**, dan sambungan Obsidian/
kalender masih direncanakan. **Pomodoro dan pengingat minum** belum tercantum
sebagai fitur yang direncanakan maupun diimplementasikan. Pertemanan melalui
Wi-Fi, pernikahan, dan anak juga masih ada di spesifikasi tahap berikutnya,
belum berjalan di aplikasi.

## Bahasa

Bahasa installer dan UI mengikuti locale sistem. Bahasa Inggris dipakai bila
locale PC berawalan `en`; locale lain menggunakan Bahasa Indonesia sebagai
bawaan. Untuk pengujian atau override, `MEMO_LANG=en` atau `MEMO_LANG=id`
mengganti bahasa pada proses yang mewarisi variabel tersebut. Agar berlaku
di UI, variabel harus tersedia di lingkungan GNOME saat Shell dimulai.

## Persyaratan

- Linux dengan GNOME Shell **50** dan sesi desktop GNOME.
- Python 3.
- Untuk pemasangan extension dari repositori: `gnome-extensions`,
  `gsettings`, dan `glib-compile-schemas` (umumnya tersedia bersama GNOME).
- Beberapa fitur tambahan memiliki persyaratan sendiri; lihat dokumentasi
  fitur terkait sebelum memasangnya.

## Instalasi

1. Unduh atau clone repositori ini, lalu buka terminal di direktori proyek.
2. Pasang dan aktifkan extension Memo untuk pengguna saat ini:

   ```sh
   python3 bin/memo-pasang.py extension
   ```

   Skrip membuat symlink ke folder extension GNOME pengguna dan mencoba
   mengaktifkannya. Jika GNOME meminta sesi dimulai ulang, logout lalu login
   kembali. Ini juga diperlukan agar perubahan extension terbaru dimuat.
3. Buka panel Memo dengan **Super+M**.

Extension berjalan dari folder repositori, jadi jangan pindahkan atau hapus
folder tersebut setelah dipasang. Perintah `status` memeriksa pemasangan:

```sh
python3 bin/memo-pasang.py status
```

### Integrasi opsional

Pilih hanya integrasi yang ingin digunakan:

```sh
python3 bin/memo-pasang.py layanan    # daemon agen dan integrasi
python3 bin/memo-pasang.py claude     # hook Claude Code; perubahan ditinjau dulu
python3 bin/memo-pasang.py opencode   # plugin OpenCode
python3 bin/memo-pasang.py sambutan   # sambutan login dan menu daya Memo
python3 bin/memo-pasang.py kunci      # layar kunci ala Memo
```

Integrasi Claude Code menggabungkan hook ke konfigurasi yang sudah ada,
menampilkan diff, dan meminta konfirmasi sebelum menulis. Panduan fitur:
[integrasi agen](docs/integrasi-agen.md), [Memo hidup](docs/memo-hidup.md),
[suara](docs/suara-memo.md), dan [layar login/kunci](docs/layar-login.md).

## Menggunakan Memo

- **Super+M**: buka/tutup panel Memo.
- **Super+Shift+M**: mulai bicara dengan Memo.
- **Super+Y**: izinkan tindakan agen yang menunggu.
- **Super+Shift+Y**: tolak tindakan agen yang menunggu.
- Panel menyediakan tab **Beranda**, **Riwayat**, **Chat**, dan **Pengaturan**.
- Tab **ceklist** menyimpan tugas hari ini secara lokal; tugas yang belum
  selesai otomatis dibawa saat tanggal berganti. Centang tugas untuk
  menandai selesai atau hapus dengan tombol ×.
- Bahasa panel mengikuti locale sistem; locale yang belum didukung memakai
  Bahasa Indonesia.
- Di Beranda, aktifkan **Jalan-jalan** untuk membuat Memo hidup di desktop.
  Klik Memo untuk mengelus, seret untuk memindahkan, atau gunakan tombol
  **Panggil ke sini** dan **Pulang**.

## Melepas instalasi

Lepas extension dari repositori dengan:

```sh
python3 bin/memo-pasang.py extension --lepas
```

Integrasi tambahan dilepas terpisah dengan sasaran yang sama dan opsi
`--lepas`, misalnya `python3 bin/memo-pasang.py claude --lepas`. Logout lalu
login kembali setelah melepas atau mengubah extension.

## Pengembangan dan dokumentasi

```sh
tests/semua.sh                 # tes tanpa GNOME/kamera/jaringan
tests/gnome/uji-island.sh      # uji extension + sambutan di GNOME Shell headless
tests/gnome/uji-login.sh       # uji layar login dan layar kunci
pratinjau/buat.sh              # galeri desain lokal di http://127.0.0.1:8765
```

Semua komponen ada di repositori ini. Extension GNOME dimuat melalui symlink
`~/.local/share/gnome-shell/extensions/dynamic-island@local` yang dibuat
skrip pemasang.


## Model Context Protocol (MCP) server

Server `memo-mcp` membekali AI/agent dengan akses **token-efficient** ke proyek Memo. Alih-alih copy-paste seluruh file ke chat, AI memanggil tool MCP yang me-load hanya bagian yang dibutuhkan.

### Tools

| Tool | Deskripsi | Batasan |
|---|---|---|
| `list_docs` | Daftar 17 dokumen docs/ + superpowers/specs | - |
| `read_doc` | Baca 1 dokumen; `offset` + `max_lines` slice | default max_lines=120 |
| `search_docs` | Cari di dokumen (regex), hasil baris dengan context 1 | max_results=60 |
| `list_project_files` | Daftar file per folder (extension/, bin/, dll) | max_files=200 |
| `read_project_file` | Baca file proyek (kode/ skrip); `offset` + `max_lines` | default max_lines=150 |
| `search_project` | Cari di file proyek (regex) | max_results=80 |
| `get_project_summary` | Ringkas struktur + struktur docs (tanpa isi) | - |

### Cara memakai

**Via CLI:**
```sh
python3 bin/memo-mcp
# atau setelah instal package:
memo-mcp
```

**Via MCP client (Claude Desktop / MCP client lainnya):**
- Transport: stdio
- Command: `python3 /home/himisbah/Projects/memo/bin/memo-mcp`
- (Atau pasang lewat `pyproject.toml` → `memo-mcp` entrypoint)

### Prinsip token-efficient

1. **Load-on-demand** — file dibaca hanya saat tool dipanggil.
2. **Slice reading** — `read_doc` & `read_project_file` butuh `max_lines`/`offset`.
3. **Cap per call** — maks 12.000 chars per tool call (konteks LLM ~128k tokens).
4. **Search tanpa dump** — `search_docs`/`search_project` kembalikan baris yang cocok + 1 baris context saja.

### Struktur server

- `mcp_server_memo.py` — inti server (tools + handler)
- `bin/memo-mcp` — entrypoint (chmod +x)
- `pyproject.toml` — package config + entrypoint `memo-mcp`
