// Ornamen dinding rumah Memo: jam, kalender, dan papan kebiasaan.
// Bagian murni (sudut jarum dan kisi kalender) diuji di tests/test-ornamen.js.
// Bagian gambar memakai Cairo tanpa teks, jadi tidak bergantung pada font.
// rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md (jam dinding)

import { gridHabit } from '../habitPola.js';

const HARI_PER_MINGGU = 7;

// Sudut jarum jam dan menit dalam derajat, dari arah 12 searah jarum jam.
// Jam bergerak juga menurut menit (30° per jam + 0,5° per menit).
export function sudutJam(jam, menit) {
    if (!Number.isInteger(jam) || jam < 0 || jam > 23 || !Number.isInteger(menit) || menit < 0 || menit > 59)
        throw new RangeError(`jam tidak sah: ${jam}:${menit}`);
    return {
        jam: ((jam % 12) + menit / 60) * 30,
        menit: menit * 6,
    };
}

// Kisi kalender bulan (Senin pertama), 6 baris x 7 kolom. Sel di luar bulan diisi
// null; sel hari ini diberi `ini: true`.
export function kisiKalender(tahun, bulan, hariIni = null) {
    if (!Number.isInteger(tahun) || !Number.isInteger(bulan) || bulan < 1 || bulan > 12)
        throw new RangeError(`bulan tidak sah: ${tahun}-${bulan}`);
    const awal = new Date(Date.UTC(tahun, bulan - 1, 1));
    const offset = (awal.getUTCDay() + 6) % 7;        // 0 = Senin
    const jumlah = new Date(Date.UTC(tahun, bulan, 0)).getUTCDate();
    const sel = [];
    for (let i = 0; i < 42; i++) {
        const hari = i - offset + 1;
        if (hari < 1 || hari > jumlah) {
            sel.push(null);
            continue;
        }
        const tanggal = `${tahun}-${String(bulan).padStart(2, '0')}-${String(hari).padStart(2, '0')}`;
        sel.push({ hari, tanggal, ini: tanggal === hariIni });
    }
    const kisi = [];
    for (let b = 0; b < 6; b++)
        kisi.push(sel.slice(b * 7, b * 7 + 7));
    return kisi;
}

// Titik untuk papan kebiasaan: tiap kebiasaan dengan `n` titik (selesai = true).
export function papanKebiasaan(habits, hariIni, n = HARI_PER_MINGGU) {
    return habits.map(h => ({
        nama: h.nama,
        titik: gridHabit(h, hariIni, n).map(x => x.selesai),
    }));
}

// Gambar jam dinding di (x, y) dengan jari-jari r, pakai Cairo.
export function gambarJamDinding(cr, x, y, r, jam, menit) {
    const { jam: sJam, menit: sMenit } = sudutJam(jam, menit);
    const rad = d => (d - 90) * Math.PI / 180;     // 0° = arah jam 12
    cr.save();
    cr.setSourceRGB(0.04, 0.06, 0.08);
    cr.arc(x, y, r, 0, Math.PI * 2);
    cr.fill();
    cr.setSourceRGB(0.25, 0.73, 0.31);
    cr.setLineWidth(1);
    cr.arc(x, y, r, 0, Math.PI * 2);
    cr.stroke();
    cr.setLineWidth(2);
    cr.moveTo(x, y);
    cr.lineTo(x + Math.cos(rad(sJam)) * r * 0.5, y + Math.sin(rad(sJam)) * r * 0.5);
    cr.stroke();
    cr.setSourceRGB(0.9, 0.93, 0.95);
    cr.moveTo(x, y);
    cr.lineTo(x + Math.cos(rad(sMenit)) * r * 0.8, y + Math.sin(rad(sMenit)) * r * 0.8);
    cr.stroke();
    cr.restore();
}

// Gambar kalender dinding: bingkai, kisi bulan, dan kotak hari ini.
export function gambarKalenderDinding(cr, x, y, lebar, tinggi, kisi) {
    cr.save();
    cr.setSourceRGB(0.9, 0.93, 0.95);
    cr.rectangle(x, y, lebar, tinggi);
    cr.fill();
    const sel = Math.min(lebar / 7, (tinggi - 6) / 6);
    const ox = x + (lebar - sel * 7) / 2;
    const oy = y + 6;
    for (let b = 0; b < kisi.length; b++) {
        for (let k = 0; k < kisi[b].length; k++) {
            const isi = kisi[b][k];
            if (!isi)
                continue;
            const px = ox + k * sel + sel * 0.2;
            const py = oy + b * sel + sel * 0.2;
            if (isi.ini) {
                cr.setSourceRGB(0.25, 0.73, 0.31);
                cr.rectangle(px - 1, py - 1, sel * 0.6 + 2, sel * 0.6 + 2);
                cr.fill();
            } else {
                cr.setSourceRGB(0.5, 0.55, 0.6);
                cr.rectangle(px, py, sel * 0.6, sel * 0.6);
                cr.fill();
            }
        }
    }
    cr.restore();
}

// Gambar papan kebiasaan: tiap baris satu kebiasaan, titik hijau = selesai.
export function gambarPapanKebiasaan(cr, x, y, lebar, tinggi, papan) {
    cr.save();
    cr.setSourceRGB(0.16, 0.14, 0.09);
    cr.rectangle(x, y, lebar, tinggi);
    cr.fill();
    const baris = Math.max(1, papan.length);
    const tinggiBaris = (tinggi - 8) / Math.min(baris, 4);
    papan.slice(0, 4).forEach((b, i) => {
        const cy = y + 6 + i * tinggiBaris + tinggiBaris / 2;
        const sel = Math.min(lebar / (b.titik.length + 1), tinggiBaris - 2);
        b.titik.forEach((selesai, k) => {
            const cx = x + 4 + k * sel + sel / 2;
            if (selesai)
                cr.setSourceRGB(0.25, 0.73, 0.31);
            else
                cr.setSourceRGB(0.3, 0.27, 0.2);
            cr.arc(cx, cy, Math.max(1.5, sel * 0.3), 0, Math.PI * 2);
            cr.fill();
        });
    });
    cr.restore();
}
