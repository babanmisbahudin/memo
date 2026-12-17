# Memo Dengar — Desain

Tanggal: 2026-12-17 · Status: dibuat; uji mikrofon dengan suara pengguna baru 4 panggilan (target 10), dilanjutkan saat dipakai

Memo dipanggil dengan namanya, lalu langsung menjalankan perintah lisan atau menjawab pertanyaan.

## Keputusan

| Hal | Keputusan |
|---|---|
| Lingkup | Buka-buka, tanya jawab, dan kendali laptop. Menyuruh Claude Code lewat suara TIDAK termasuk |
| Deteksi panggilan | Deteksi ucapan (VAD) → faster-whisper lokal → teks harus diawali "memo" |
| Audio | Diolah di laptop; tidak ditulis ke disk dan tidak dikirim ke internet |
| Perintah berisiko | Selalu lewat kartu izin (klik), tidak bisa disetujui dengan suara |

Keputusan lama di `docs/arsitektur.md` ("push-to-talk, bukan wake word") diganti oleh dokumen ini atas
permintaan pengguna. Keberatannya dijawab dengan VAD (whisper hanya bekerja saat ada ucapan) dan
sakelar mikrofon.

## Alur

1. `pw-record` 16 kHz mono mengalir ke pemotong berdasar kekerasan suara, lalu VAD memastikan itu suara orang. Ucapan dipotong setelah hening ±0,8 detik, maksimum 15 detik.
2. Potongan ditranskrip. Tanpa "memo" di awal: dibuang, isinya tidak dicatat di log.
3. "Memo" + perintah: perintahnya langsung diproses.
4. "Memo" saja: ekspresi `mendengar`, lalu ucapan berikutnya dalam 8 detik dianggap perintah.
   Lewat dari itu Memo kembali siaga.
5. Selama Memo memproses dan bersuara, masukan mikrofon dibuang agar ia tidak menyahut dirinya sendiri.

Salah dengar yang lazim untuk "memo" (mis. "memoh", "mimo") dikumpulkan dari uji mikrofon. Hanya ejaan
yang benar-benar muncul di uji yang diterima.

## Komponen

| Berkas | Tugas | Bergantung pada |
|---|---|---|
| `bin/dengar_pola.py` | Murni: kenali panggilan, pisahkan perintah, mesin status siaga/menunggu/sibuk | — |
| `bin/memo-dengar.py` | Mikrofon, VAD, whisper, ekspresi, menyerahkan perintah | `dengar_pola`, `memo-ngobrol` |
| `bin/kendali_pola.py` | Murni: kalimat → aksi kendali | — |
| `bin/kendali_laptop.py` | Menjalankan aksi kendali | `wpctl`, `playerctl`, `loginctl`, D-Bus |
| `bin/memo-ngobrol.py` | Satu-satunya pelaksana: kendali → buka → AI, untuk ketikan dan suara | semua di atas |
| `extension/` | Metode D-Bus `Rawat`, tombol mikrofon, tanda siaga | — |

Suara dikirim ke `memo-ngobrol` dengan penanda asal `suara`, sehingga jawabannya diucapkan lewat `bin/memo`.
Pertanyaan ketikan tetap dijawab tanpa suara.

## Perintah

Langsung jalan:

- Buka situs, aplikasi, folder, terminal, dan putar di YouTube (`aksi_pola.pahami`, sudah ada).
- Volume naik/turun/angka/bisu, dibatasi 0–100%.
- Kecerahan naik/turun/angka, minimum 5% supaya layar tidak gelap total.
- Musik jeda/lanjut/berikutnya/sebelumnya.
- Kunci layar.
- Rawat Memo: makan, mandi, cebok, tidur, obat.

Lewat kartu izin: aksi buka dan perintah shell usulan AI. Tanpa klik berarti tidak dijalankan.

Selain itu: pertanyaan untuk `otak.tanya`.

## Privasi dan kendali

- Sakelar mikrofon disimpan di `~/.config/memo/dengar.json`. Saat mati, proses `pw-record` dihentikan,
  bukan sekadar diabaikan.
- Island menampilkan tanda selama mikrofon siaga.
- Teks pertanyaan tetap dikirim ke Google dan teks jawaban ke Microsoft (edge-tts), sama seperti sekarang.

## Galat

| Keadaan | Perilaku |
|---|---|
| Mikrofon hilang atau `pw-record` mati | Coba lagi dengan jeda 2, 5, lalu 15 detik; status tampak di panel |
| Model gagal dimuat | Layanan berhenti dengan pesan jelas; chat tetap jalan |
| Extension belum dimuat ulang | Perintah rawat menjawab bahwa perlu logout/login |
| AI tidak bisa dihubungi | Memo mengatakannya; perintah kendali tetap jalan |

## Pengujian

1. **Uji mikrofon lebih dulu** dengan suara pengguna: 10 ucapan diawali "Memo" dan 5 ucapan biasa.
   Lanjut bila minimal 8 dari 10 panggilan dikenali dan tidak ada ucapan biasa yang memicu. Kalau tidak,
   benahi tingkat mikrofon atau coba headset dan model lain. Rekaman dihapus setelah selesai.
2. Unit: `dengar_pola` dan `kendali_pola` (kalimat nyata, salah dengar, batas angka).
3. Jalur penuh: berkas WAV menggantikan mikrofon, dengan pelaksana palsu.
4. GNOME headless: metode `Rawat`, tombol mikrofon, dan tanda siaga.
