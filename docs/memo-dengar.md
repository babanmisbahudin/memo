# Memo mendengar namanya

Sebut **"Memo"** (atau "Halo Memo"), lalu perintahnya: sekaligus ("Memo, buka YouTube") atau
menyusul dalam 8 detik setelah matanya membesar.

| Contoh | Yang terjadi |
|---|---|
| "Memo, buka YouTube / terminal / folder download" | langsung dibuka |
| "Memo, kecilkan volume", "volume 50 persen", "bisukan" | volume |
| "Memo, terangkan layar", "kecerahan 40 persen" | kecerahan (paling gelap 5%) |
| "Memo, jeda musik", "lanjutkan", "lagu berikutnya" | pemutar musik |
| "Memo, kunci layar" | layar dikunci |
| "Memo, makan / mandi / cebok / tidur / minum obat" | merawat Memo |
| Kalimat lain | dijawab AI dengan suara, tercatat di tab Chat |

Kalimat yang sama bisa diketik di tab Chat; jawabannya tanpa suara.

Aksi dan perintah shell yang **diusulkan AI** selalu menunggu klik **Izinkan**. Suara tidak bisa menyetujuinya.

## Mikrofon dan privasi

- Mikrofon siaga terus, tetapi suaranya diolah di laptop (whisper `base`), tidak disimpan, dan tidak dikirim.
  Ucapan tanpa "Memo" di awal dibuang; log hanya mencatat bahwa Memo dipanggil.
- Teks pertanyaan dikirim ke AI yang dipilih di panel, dan teks jawaban ke Microsoft (edge-tts).
- Mematikan: tombol mikrofon di baris atas panel, atau `{"aktif": false}` di `~/.config/memo/dengar.json`.
  Saat mati, `pw-record` dihentikan.
- Ikon mikrofon kecil di island berarti Memo sedang siaga.

## Susunan

`memo-dengar.py` (mikrofon → pemotong → VAD → whisper → siaga) menulis perintah ke
`/dev/shm/memo-ngobrol.suara`; `memo-ngobrol.py` menjalankannya. Bagian murninya di `dengar_pola.py` dan
`kendali_pola.py`. Salah dengar yang berulang ditambahkan ke `SALAH_DENGAR` di `dengar_pola.py`.

```
bin/memo-pasang.py layanan                          pasang layanan
journalctl --user -u memo-dengar -f                 lihat kapan Memo dipanggil
.venv/bin/python bin/memo-dengar.py --berkas x.wav  uji dengan rekaman WAV 16 kHz mono
```

Batasan: video atau musik keras dari speaker ikut terdengar dan bisa memicu bila ada yang mengucapkan "Memo".
