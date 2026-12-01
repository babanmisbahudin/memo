// Logika murni tab "pakai" (analitik AI lokal): tanpa St/Clutter, bisa dites di node.
// Data datang dari bin/pemakaian_pola.py lewat $MEMO_SHM/ai-lokal.pemakaian.json.

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** 1234 -> "1,2 rb", 2500000 -> "2,5 jt", 42 -> "42". */
export function formatAngka(n) {
    n = Math.round(Number(n) || 0);
    if (n >= 1e6)
        return `${(n / 1e6).toFixed(1).replace('.', ',')} jt`;
    if (n >= 1e3)
        return `${(n / 1e3).toFixed(1).replace('.', ',')} rb`;
    return String(n);
}

/** Tinggi batang dalam px, dibulatkan ke kelipatan `blok` (gaya piksel). Nilai > 0 minimal satu blok. */
export function tinggiBatang(nilai, maks, tinggiPx, blok = 4) {
    if (!(maks > 0) || !(nilai > 0))
        return 0;
    const mentah = (nilai / maks) * tinggiPx;
    return Math.min(tinggiPx, Math.max(blok, Math.round(mentah / blok) * blok));
}

/** "2026-10-28" -> "Rab". Dihitung dari komponen tanggal, bukan zona waktu. */
export function namaHari(tanggal) {
    const [y, m, d] = String(tanggal).split('-').map(Number);
    if (!y || !m || !d)
        return '?';
    return HARI[new Date(y, m - 1, d).getDay()];
}

/** Uraikan JSON ringkasan; null bila rusak atau bentuknya tidak dikenal. */
export function urai(teks) {
    if (!teks)
        return null;
    try {
        const r = JSON.parse(teks);
        if (!r?.hari_ini || !Array.isArray(r.tujuh_hari) || !r.total)
            return null;
        return r;
    } catch (e) {
        return null;
    }
}

/** Puncak total token (masuk+keluar) di antara hari-hari; dasar skala grafik. */
export function puncakToken(hari) {
    return Math.max(0, ...hari.map(h => (h.token_masuk || 0) + (h.token_keluar || 0)));
}
