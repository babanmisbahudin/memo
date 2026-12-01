// MusikVis pola — logika visualizer tanpa St/Clutter/Meta (headless-testable).
// rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md (Musik).
// Dibuat dipakai oleh widgetMusik.js (shell Cairo).

// Peta warna pita agar konsisten & terbaca di hitam.
export const WARNA_KEY = {
    major: [255, 190, 90],  // oranye hangat (key mayor)
    minor: [160, 140, 255], // ungu hangat (key minor)
    netral: [150, 150, 150],
};

// Warna pita berdasarkan suarab: 'm' / 'M' → minor (dingin), sisanya → major (hangat).
export function warnaKey(suarab) {
    if (!suarab) return WARNA_KEY.netral;
    return suarab[0] === 'm' || suarab[0] === 'M' ? WARNA_KEY.minor : WARNA_KEY.major;
}

// Tambah 'tinggi' `tk` (0..1) ke buffer: mengisi ruang pita agar terlihat makin
// penuh tanpa melebihi 1. `buf` boleh pendek/bercampur angka; dinilai 0..1.
export function tambahHeight(buf, tk) {
    const n = buf.length;
    const out = [];
    const k = Math.min(1, Math.max(0, tk)) ?? 0;
    for (let i = 0; i < n; i++) {
        const h = typeof buf[i] === 'number' ? buf[i] : 0;
        out.push(Math.min(1, Math.max(0, h + k)));
    }
    return out;
}
