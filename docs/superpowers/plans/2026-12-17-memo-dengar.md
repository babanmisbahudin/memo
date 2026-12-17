# Memo Dengar — Rencana Pembuatan

**Tujuan:** Memo dipanggil dengan namanya, lalu menjalankan perintah lisan atau menjawab.
**Spec:** `docs/superpowers/specs/2026-12-17-memo-dengar-design.md`
**Dikerjakan:** langsung di satu sesi, tes lebih dulu untuk bagian murni.

Hasil uji mikrofon: model `base`, 2 thread, setelan ringkas (±2,7 dtk per ucapan). Model `small`
±10 dtk per ucapan, tidak dipakai. Panggilan yang diterima: "Memo" dan sapaan + "Memo".

- [x] 1. `bin/dengar_pola.py` + `tests/test_dengar.py`
      `pisah_panggilan(teks) -> str | None`, `rapikan_dengar(teks) -> str`, `layak(logprob, teks) -> bool`,
      `Pemotong.masuk(blok: bytes) -> bytes | None`, `Siaga.terima(teks, mulai, selesai) -> (jenis, perintah)`
- [x] 2. `bin/kendali_pola.py`, `bin/kendali_laptop.py` + `tests/test_kendali.py`
      `pahami(teks) -> dict | None`, `jalankan(aksi, proses) -> (bool, str)`
- [x] 3. `bin/memo-ngobrol.py`: kendali → buka → AI (usulan AI lewat kartu izin), ketikan dan suara
      Suara masuk lewat `/dev/shm/memo-ngobrol.suara`; `/dev/shm/memo-ngobrol.bicara` ada selama Memo bersuara
- [x] 4. `bin/memo-dengar.py` + unit systemd; uji jalur penuh memakai berkas WAV
      Status di `/dev/shm/memo-dengar.status`; sakelar di `~/.config/memo/dengar.json`
- [x] 5. Extension: D-Bus `Rawat`, tombol mikrofon, tanda siaga; uji GNOME headless
- [x] 6. Dokumen `docs/memo-dengar.md`, README, `docs/arsitektur.md`
