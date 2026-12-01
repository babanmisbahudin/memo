# Musik Memo — Panduan Pengguna

**Musik** adalah penampil + pendengar musik rumah untuk Memo. Memo tidak
memutar file sendiri; pengguna memasukkan URL (YouTube/Spotify/tulisan), Memo
menampilkan judul & poster, dan menggambar **visualizer** real-time di panel —
gelombang + not — yang merespons tempo & volume.

> Rujukan spesifikasi: `docs/superpowers/specs/2026-10-25-rumah-memo-design.md`
> (bagian MusikYouTube).

## Cara kerja

```
1. Buka tab "Musik" di panel Memo.
2. Ketik URL / paste, atau klik "+" lalu pilih dari playlist.
3. Memo menyimpan metadata (judul, penyanyi, poster, durasi) & menghitung
   visualizer dari metadata itu (placeholder) atau adapter MLA nyata.
4. Tombol play/pause/next/seek mengontrol. Visualizer bergerak sejalan.
5. Riwayat otomatis dicatat ke `~/.cache/memo/riwayat.json` (maks 200),
   ditampilkan di tab Riwayat kategori "Musik".
```

## Tab panel

| Tab | Isi |
|---|---|
| **Beranda** | Memo besar (rumah), kartu kebutuhan, tombol musikal, praktis |
| **Rumah** | Lingkungan 2D, aktor Memo, aktivitas, kebutuhan |
| **Musik** | Player + visualizer + playlist + riwayat |
| Beranda/Riwayat/Chat/Atur | tetap ada dari island-crt |

## Fitur

- **Input URL**: paste URL YouTube/Spotify, atau ketik judul. Memo mencarinya
  (placeholder saat dev; seterusnya MLA Data API) & mengambil judul/poster/durasi.
- **Playlist**: tambah dari URL, hapus, next/prev, loop.
- **Visualizer**: dua kanal — (a) gelombang 2D yang berjalan, (b) partikel not
  meluncur. Warna dipilih dari key: mayor = hangat, minor = dingin.
- **Kontrol**: play/pause/next/previous, seek bar, volume.
- **Now-playing otomatis** saat browser YouTube terbuka (judul/poster muncul di
  tab Musik, tombol kontrol mengarah ke player di panel).
- **Di rumah**: Memo "nonton" di jendela browser YouTube; mata menatap, panah
  muncul di panel Musik.

## Pengaturan

Tab **Atur → Musik**:

| Pengaturan | Default | Keterangan |
|---|---|---|
| Sumber metadata | placeholder | gantiMLA nanti |
| Palet warna visualizer | hangat | mayor/minor/neutral |
| Kecepatan animasi | 1× | memperlambat/cepat |
| Riwayat | 200 | batas yang disimpan |

## Kebutuhan sistem

- Python 3 + `http.server` (bawaan) & `json`.
- Untuk MLA nyata: API key Google Data API v3 + OAuth (jika diaktifkan).
- Tanpa jaringan: placeholder tetap berfungsi (metadata dari demo list).

## Troubleshooting

- **Daemon mati**: `MEMO_MUSIC_PORT` tidak dibuka; pastikan `memo-musik.py`
  berjalan. Cek error di journal.
- **Placeholder tidak responsif**: hapus cache `~/.cache/memo/`.
- **Visualizer kosong**: pastikan ada lagunya (aplikasi musik yang diputar).

## Catatan privasi

Metadata (judul/poster) disimpan dalam `~/.cache/memo/`; streaming berjalan di
daemon, bukan di extension. Tidak ada akses jendela aktif yang berat.
