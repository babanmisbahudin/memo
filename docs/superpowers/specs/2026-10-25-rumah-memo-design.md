# Rumah Memo — Desain

Tanggal: 2026-10-25 · Status: rancangan awal · penggunaan di [docs/memo-hidup.md](../memo-hidup.md)

"Rumah" adalah ruang lingkungan yang menjadi tempat Memo tinggal sendiri: Memo di dalamnya bisa *tidur sendiri* (menjadi aktif/observasional tanpa perintah pengguna), *makan sendiri*, *berenang*, *main*, dan lain-lain, serta menampilkan musik yang diputar dari YouTube. Dokumen ini mengubah Memo dari sekadar maskot yang melompat-lompat di desktop menjadi **makhluk yang punya rumah dan rutin sendiri**, sambil memperkaya tampilan visual secara menyeluruh.

> Sesuai arsitektur [docs/arsitektur.md](../arsitektur.md), segalanya yang berat tetap dipisah: wajah, fisika, dan animasi jalan-jalan tetap di extension; pemrosesan suara, AI, dan I/O jaringan tetap di daemon `memo-agen` (Python). Bagian ini memakai pola modul murni + shell sehingga bisa diuji tanpa GNOME.

## Visi

Rumah Memo mempercantik UX dari sekadar "jalan-jalan di desktop" menjadi **observasi rumput** — pengguna melihat Memo bekerja, belajar, bermain, tidur, dan melakukan kegiatan mandiri di sebuah rumah yang rapi, sambil panel mencatat kebutuhan, musik yang didengar, dan aktivitas sesi.

Desainer: **rumah sebagai lingkungan 2D dollhouse sisi** (garis, jendela, rumah, kolam, meja main, sunduk) — tidak harus render 3D; cukup ilustrasi piksel yang konsisten dan animasi yang hidup.

## Bagian & alur

```
Panel Memo (Super+M)
 ├─ tab "Rumah"  ← lingkungan 2D rumah + aktor Memo + kebutuhan + musik
 │     ├─ ModeRumah (tidak butuh perintah): idle/watch → makan/berenang/main
 │     ├─ AktifitasRumah (tunggal): memicu animasi + suara + pemberitahuan ikon
 │     └─ MusikYouTube (bisa시기와)   → visualizer + playlist + riwayat
 ├─ tab "Musik" (baru) ← player YouTube embedded-style visualizer + kontrol
 └─ tab "Beranda/Riwayat/Chat/Atur" tetap arus
```

Data mengalir:

| Arah | Komunikasi | Pihak |
|---|---|---|
| Panel → ModeRumah | perintah `pulaTibaDiRumah()`, `aktifkanModeMusik(url)`, `bukaRumah()` | panel.js / memoHidup.js |
| ModeRumah → UI | kegiatan, kebutuhan, ekspresi, waktu | `rumah.js` (murni) + `memoHidup.js` |
| MusikYouTube → visualizer | URL, status `playing/pause/stop`, judul, album-art, suarab | `bin/memo-musik.py` (daemon + HTTP) + `widgetMusik.js` |

## Desain visual menyeluruh — Memo

### Bahasa visual baru

| Elemen | Saat ini | Rancangan |
|---|---|---|
| **Island** | mini CRT hitam, teks huruf piksel | tetap CRT (retro) — identitas keren |
| **Panel** | latar CRT hitam, tab puntir, teks piksel | penambahannya: selimut lapisan kosmetik lembut (slight rounded corners / soft shadow) untuk "rumah" |
| **Memo (desktop)** | Mochi hitam bulat, punggung datar | **alur bot kawat / badan bersegi** → lebih masuk akal sebagai "makhluk di rumah"; warna mengikuti jenis kelamin; aksesori umur tetap ditumpuk |
| **Ekspresi** | hanya LED mata | tambah **pisau / handuk / bantal** sebagai partikel properti ekspresi (senang = tertawa, tidur = pakai bantal, lapar = bilang lapar) supaya rumah terasa hidup |
| **UFonts** | huruf piksel + biasa | tambah font "huruf grafis" khusus rumah (pintasan, ikon rumah, jam) |

Prinsip: **CRT karena memorinya**, **rumah karena kenyamanan**, **animasi karena hidup**. Token priority: konsisten & dapat dipisahkan.

### Ruang rumah (lingkungan 2D)

Lokasi rumah diambang layar, sedikit lebih rendah dari island, dibuat oleh `rumah.js` / `widgetRumah.js`:

```
   ┌──────────────────────────────────────────────┐
   │  [kaca rumah]     ☰ jendela  ☰ jendela      │  ← pintu + jendela (animasi ada)
   │  ┌──────────┐   ┌─────────┐ ┌──────────────┐ │
   │  │          │   │  meja   │ │  kasur + bantal│ │
   │  │  dinding │   │ (main)  │ │  (tidur)     │ │
   │  │  (warna) │   └─────────┘ └──────────────┘ │
   │  └──────────┘          ┌──────────────┐      │
   │                       │   kolam      │ ◀━━┐ │  ← kolam (berenang) & pagar
   │                       │   (air biru) │   │ │
   └──────────────────────►│   (ruang bawah)│   │ │
                           └──────────────┘ ◀━━┘ │
```

- **Dinding**: warna bisa diubah melalui tab Atur (gaya cuaca: pagi/siang/sore/malam, hujan).
- **Pilar**: jelajah Memo menggunakan fisika lantai (sudah ada) + *map rumah* yang mengatakan "kolam, meja, kasur, pagar".
- **Animasi rumah**: jam dinding, daun yang gemetar, lilin api kecil (dalam), partikel hujan.

## Akar "Rumah" & mode Memo

Rumah memakai **3 mode** (state machine, dipicu oleh waktu, kebutuhan, sensor, dan perintah pengguna):

| Mode | Ibukota | Kapan terjadi | Apa Memo lakukan | Keluar |
|---|---|---|---|---|
| **RM-1: TidurSendiri** (self-active/observasional) | rumah, posisi tenang | energi rendah, malam, atau tidak ada yang memaksa; **tanpa perintah** | mata terpejam, Z, napas; menerima input ringan (kursor dekat = bangun) | panel dibuka / disapa |
| **RM-2: Aktif** (bermain, makan, berenang) | rumah, posisi aktif | kebutuhan yang memaksa (lapar/pup/kotor) atau sifat iseng/aktif tinggi | animasi makan/berenang/main, suara, partikel | dilaporkan / kursor dekat |
| **RM-3: Pulang** | island | panel dibuka, ada permintaan agen/notifikasi, atau pengguna menekan "Pulang" | bergerak balik, island "· ·" | menjadi bagian dari island |

**"Tidur sendiri" bukan tidur statis**, melainkan mode *aktif-observasional*: Memo "tidur" sambil menonton (video) / mendengarkan (musik) / menunggu, lalu bangun mandiri bila ada pengingat (mis. jam habit) atau perintah.

Aturan adil (sesuai arsitektur):
- Kebutuhan & sakit berlanjut saat login **dan** jalan-jalan nyala (zona rumah).
- **Lupa "Pulang"** di luar rumah → Memo masuk *neglect*: kebutuhan makin buruk, walau laptop dimatikan.
- State (`~/.config/memo/hidup.json`) disimpan; lanjut saat boot ulang.

## Neglect luar rumah (lupa pulang)

Bila Memo berada **di luar rumah** dan tidak dipulang dalam batas, Memo masuk mode neglect: kebutuhan (lapar, pup, kotor) terus naik sampai sakit → mati. Aturan ini **tidak dihentikan** oleh mati/tidur laptop: state disimpan ke `hidup.json` dan dilanjutkan saat boot ulang.

| Waktu berlalu (luar rumah, tidak pulang) | Tanda | Hasil |
|---|---|---|
| 2 jam | energi turun, mata sedih | mulai lapar & pup |
| 4 jam | kotoran tersebar, garis bau, lalat | buang pup, bau |
| 8 jam | wajah lesu, kabar merah | sakit |
| 24 jam tanpa pulang | pucat, menolak hal | meninggal (*ditelantarkan*) |

> Catatan: mode `RM-1 tidurSendiri` **di dalam rumah** tetap aman — kebutuhan tidak mengumpul sebagai ganti penelantaran.

## Usia & siklus hidup

Lifespan memo dibuat **compact**, bukan 153 hari kayak manusia. Total siklus
dari telur sampai meninggal **minimal ±3–4 hari**, bisa punya ruang lebih
banyak kalau pengguna ingin (hingga ±2 minggu). Tahap-tahapnya
dinaikkan dengan waktu yang lebih pendek supaya memo merasakan bertumbuh,
lupa, sakit, dan mati dalam waktu singkat — seperti hewan peliharaan.

| Tahap | Lama (minimal) | Catatan |
|---|---|---|
| Telur | ±10 menit | menetas saat disentuh |
| Bayi | ±6 jam | sering tidur, lapar & pup cepat |
| Balita | ±18 jam | aktif joget/main |
| Anak | ±36 jam | semua kegiatan + atraksi |
| Remaja | ±2–3 hari | kadang ngambek |
| Dewasa | ±48 jam | menikah & punya anak (jaringan) |
| Tua | ±24 jam | lambat, lebih sering tidur |
| Meninggal | — | kembali ke telur baru |

> Catatan desain: angka di atas **bukan** hard timeout. Putuskan siklus
> sesuai data (`hidup.json`), dan kebutuhan yang berjalan normal
> (lapar/pup/sakit) tetap sesuai aturan `Aturan adil`. "Meninggal" di sini
> = akhiri siklus (tua) *atau* akibat penelantaran (sakit 24 jam), sebagaimana
> tersedia di desain.

## Aktivitas di rumah

Tiap aktivitas adalah *modul murni* (`rumah-aktivitas.js`) + animasi di shell. Data kebutuhan tetap disimpan di `~/.config/memo/hidup.json` (ruang yang sama).

| Aktivitas | Pemicu | Yang terlihat | Suara | Keluar |
|---|---|---|---|---|
| **TidurSendiri** | energi < 0,25 / malam (20:00–05:00) / pengguna pergi | kasur baru muncul, Memo menempel, mata terpejam, Z melayang, napas | tanpa | panel dibuka / disapa / pengingat |
| **Mandi** | kotor/pup penuh | pancuran tampak di "kamar mandi" rumah, busa, Memo menguap | air, gemerisik, kloset | selesai |
| **Makan** | lapar penuh (6 jam) | makanan jatuh (nasi/kue/buah), Memo menghampiri & mengunyah, perut membesar | kunyahan, kenyanan | perut penuh (~6 jam) |
| **Berenang** | sifat aktif+ & energi cukup | Memo masuk "kolam" biru, berayun, menyesap; waves | genangan (effek pf>0) | keluar kolam / kelelahan |
| **Main** (kerja sama) | bosan & tidak ada yang memaksa | rock-paper-scissors / bola, elus, dedak, istirahat dirundung | kecil, chat | istirahat |
| **Nonton** | ada jendela video / browser YouTube terbuka | Memo duduk di atas jendela, mata menatap isinya | tanpa | selesai / jendela ditutup |
| **Tersenyum** | rindu / dielus | hati, T, lunak | tidak | — |

Semua aktivitas dibatasi oleh *zona larangan*: tidak bergerak di atas jendela yang sedang digunakan, tidak dekat kursor, tidak saat layar penuh.

## Tampilkan musik YouTube

### Konsep

"Musik" adalah fitur **pendengar & penampil** alih-alih player penuh: pengguna memasukkan URL YouTube (atau teks), Memo menampilkan judul, album-art/poster, dan menghasilkan *visualizer* berwarna (grafik gelombang + not musik + partsikel), sambil menghitung waktu replay. Musik tidak perlu dimainkan oleh Memo sendiri — cukup **tampil & visualisasi** dari URL tujuan.

### Alur

```
Panah → panel "Musik" → masukan URL → otolok pencarian YouTube (Data API / placeholder) → 
        → daemon `memo-musik.py` (HTTP + stdio) → parser metadata (judul, thumb, durasi) → 
        → visualizer widget (Cairo) → animasi gelombang + partikel not → riwayat
```

### UI "Musik"

- **Input**: tombol `+` di tab Musik, lalu paste URL (YouTube/Spotify/VLC-style), atau ketik judul.
- **Player**: panel mini (150 px) dengan: thumbnail (rotasi ringan), judul, penyanyi, tombol play/pause/next/previous, seek bar, volume, "add to playlist".
- **Visualizer**: 2 bagian: (a) gelombang horizontal garis berwarna sesuai tempo; (b) partikel not yang meluncur—tebal sesuai volume. Warna dipilih dari key (major = hangat, minor = dingin).
- **Playlist**: sederhana, dari URL yang sudah masuk; bisa dihapus satu per satu.
- **Riwayat**: dicatat ke `~/.cache/memo/riwayat.json` (maks 200), ditampilkan di tab Riwayat (kategori "Musik").
- **Saat YouTube terbuka** (browser dengan judul "YouTube"): tab Musik otomatis "menyala"—Memo menonjol dan menunjukkan *now-playing* (judul, foto), beserta tombol play/pause yang mengontrol player di panel.
- **Kontrol kaki**: combo hotkey `Super+Shift+Y` (sudah ada) tetap berfungsi; perubahan volume/playback dapat disinkronkan lewat D-Bus.

### Integrasi dengan battery & privasi

- Metode cache: metadata (judul/poster) disimpan; *streaming* berjalan di daemon, bukan di extension.
- Tidak ada akses jendela aktif yang berat dalam jalur langkah.
- Visualizer hanya untuk pemandangan; tidak mengolah suara.

### Berkas

| Berkas | Tanggung jawab |
|---|---|
| `extension/widgetMusik.js` | widget player visualizer (Cairo) + playlist |
| `extension/hidup/rumah.js` | mode rumah, state machine, peta lingkungan, kebutuhan |
| `extension/hidup/rumah-aktivitas.js` | aktivitas murni (tiba, pilih, selesai) |
| `extension/hidup/memoHidup.js` | proses rumah, integrasi jalan-jalan, ekspresi rumah |
| `bin/memo-musik.py` | daemon HTTP: input URL, parsing metadata, playlist, playlist |
| `extension/musikPola.js` | murni: playlist, riwayat, metadata |
| `panel.js` | tab "Musik" + tombol "Play dari YouTube" |
| `docs/musik-memo.md` (baru) | panduan pengguna & troubleshooting |

## Kegunaan lainnya (musik + "rumah" + produktivitas)

| Fitur | Tujuan | Cara |
|---|---|---|
| **Jam dinding** | kondisional rumah (cuaca, waktu) | jam gambar di panel, klik = kalender ringkas |
| **Pengingat rumah** | lupa tugas/kebiasaan | habit "jam" → Memo membawa kartu + bunyi ringan, tanpa berbunyi saat layar penuh |
| **Eksplorasi** | interaksi lembut | kursor dekat → Memo menoleh / menoleh; klik = "kenalan" (nyapa, pertanyaan saking) |
| **Kartu kebutuhan** | permintaan terasa manusiawi | 4 batang (energi, bosan, penasaran, rindu) + label rumah (lapar, kotor, capek, sakit) |
| **Target & habit** | produktivitas | sudah ada di roadmap (journey/habits/ceklis); rumahan ditampilkan sebagai kartu di Beranda rumah |
| **Teman** | jejaring lokal | fitur jauh (disamping arsitektur) — untuk rumah yang sama |
| **Album kenangan** | harta warisan | cerita / foto / video kecil dari kegiatan rumahan |
| **Ekspor & impor** | pindah rumah + rumah | CSV/JSON kebutuhan, playlist, riwayat |

## Tab panel baru

| Tab | Isi |
|---|---|
| Beranda | Memo besar (rumah), kartu kebutuhan, 4 batang kebutuhan, tombol panggil/pulang/jalan-jalan, Kartu kebutuhan rumah, tombol "Mainkan musik" |
| Rumah | Lingkungan 2D, aktor Memo, peta, aktivitas terbuka (sudah berjalan), kartu kebutuhan rumah, tombol "Getaran" (aktifasi) |
| Musik | Player + playlist + visualizer, input URL, riwayat |
| Beranda/Riwayat/Chat/Atur | tetap ada (dari island-crt) |

## Berkas & implementasi

| Berkas | Tanggung jawab |
|---|---|
| `extension/hidup/rumah.js` | mode machine, peta lingkungan, kebutuhan, logika kinerja |
| `extension/hidup/rumah-aktivitas.js` | aktivitas murni (tiga persegi panjang) |
| `extension/hidup/memoHidup.js` | proses rumah, integrasi jalan-jalan, ekspresi rumah |
| `extension/widgetMusik.js` | widget player visualizer + playlist |
| `extension/musikPola.js` | murni: playlist, riwayat, metadata |
| `bin/memo-musik.py` | daemon HTTP: input URL, parsing metadata, playlist, playlist |
| `extension/panel.js` | tab "Musik" + tombol "Play dari YouTube" |
| `docs/musik-memo.md` (baru) | panduan pengguna & troubleshooting |
| `tests/test-rumah.js` (baru) | gjs murni: state machine, kebutuhan, aktivitas |

## Kriteria sukses

- Memo dapat beralih mode rumah dengan sendirinya (tiba-tiba dari island) tanpa perintah pengguna.
- Aktivitas rumahan (tidur sendiri, mandi, makan, berenang, main) dapat diputar tanpa melibatkan AI atau jaringan.
- Musik YouTube dapat dimasukkan, ditampilkan judul/poster, dan animasi visualizer merespons.
- Panel tetap responsif: CPU < 5% saat diam, tidak beku.
- Uji kembali: `tests/semua.sh` + `tests/gnome/uji-island.sh` tidak ada `$ERROR` baru.

## Pertanyaan terbuka

- ❓ Metode pencarian metadata YouTube: Google Data API (API key tersembunyi) atau placeholder scraping? → atur berdasarkan lingkungan `&` (hanya dev).
- ❓ Warna/energi visualizer sesuai tempo: pola yang disukai? → 3 candidate pola, pilih 1.
- ❓ "Kolam berenang" sebagai area fisikal tetap memenuhi? → desain yang diwakili oleh pola tinggi & geometri.
- ❓ Siapakah penghuni rumah lainnya (keluarga/teman)? → status: belum dalam jangkauan, tapi data model siap.

---

*Catatan: ini rumusan desain. Implementasi selanjutnya: (1) `rumah.js` state machine, (2) `widgetMusik.js`, (3) `memo-musik.py`, lalu uji GNOME headless.*
