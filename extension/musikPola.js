// Musik Memo: playlist & riwayat. rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md
// Modul murni untuk dipanggil oleh `extension/musikPola.js` (extension) atau
// diuji headless. Mengelola daftar lagu, pemutar, dan riwayat pendengaran.

export const JUDUL_MAX = 120;
export const PENYANYI_MAX = 60;
export const PLAYLIST_MAX = 50;
export const RIWAYAT_MAX = 200;

// Meta lagu: minimal judul & penyanyi; URL opsional. `durasiDetik` opsional
// digunakan visualizer; `thumb` opsional (poster album).
export function buatLagu(data) {
    const j = typeof data.judul === 'string' ? data.judul.trim().slice(0, JUDUL_MAX) : '';
    const p = typeof data.penyanyi === 'string' ? data.penyanyi.trim().slice(0, PENYANYI_MAX) : '';
    if (!j) throw new TypeError('judul lagu wajib');
    return {
        id: data.id || uid(),
        judul: j,
        penyanyi: p,
        url: typeof data.url === 'string' ? data.url : null,
        durasiDetik: Number.isFinite(data.durasiDetik) ? Math.max(0, Math.floor(data.durasiDetik)) : null,
        thumb: typeof data.thumb === 'string' ? data.thumb : null,
        suarab: data.suarab || null,
    };
}

function uid() {
    return 'l' + '0000000000000000'.replace(/0/g, () => ((Math.random() * 16) | 0).toString(16));
}

export function playlistKosong() {
    return { daftar: [], index: -1 };
}

// Simpan salinan agar pemanggil tidak merusak state di luar.
export function salinPlaylist(p) {
    return { daftar: p.daftar.map(l => ({ ...l })), index: p.index };
}

export function tambahLagu(p, data) {
    const lagu = buatLagu(data);
    if (p.daftar.some(l => l.id === lagu.id))
        throw new Error(`lagu sudah ada: ${lagu.id}`);
    if (p.daftar.length >= PLAYLIST_MAX)
        throw new RangeError(`playlist penuh (${PLAYLIST_MAX})`);
    return { ...p, daftar: [...p.daftar, lagu] };
}

export function hapusLagu(p, id) {
    if (!p.daftar.some(l => l.id === id))
        throw new RangeError(`lagu tidak ditemukan: ${id}`);
    const { daftar, ...sisa } = p;
    return { ...sisa, daftar: p.daftar.filter(l => l.id !== id) };
}

// Tukar index aktiv standar: -1 = kosong / tidak ada lagu.
export function laguSaatIni(p) {
    if (p.index < 0 || p.index >= p.daftar.length) return null;
    return p.daftar[p.index];
}

export function putar(p, index) {
    if (index >= 0 && index < p.daftar.length) {
        return { ...p, index };
    }
    return { ...p, index: -1 };
}

export function prev(p) {
    if (p.daftar.length === 0) return { ...p, index: -1 };
    const idx = p.index <= 0 ? p.daftar.length - 1 : p.index - 1;
    return putar(p, idx);
}

export function next(p) {
    if (p.daftar.length === 0) return { ...p, index: -1 };
    const idx = p.index >= p.daftar.length - 1 ? 0 : p.index + 1;
    return putar(p, idx);
}

// Rewind/skip dengan seek (detik) untuk visualizer & progress.
export function seek(p, detik) {
    const l = laguSaatIni(p);
    if (!l || !Number.isFinite(detik)) return { ...p };
    return { ...p, seekDetik: Math.max(0, Math.min(l.durasiDetik || Infinity, detik)) };
}

// Lagunya berubah; riwayat tidak otomatis. Dipanggil oleh pemutar saat lagu
// dimulai.
export function riweg(p, lagu) {
    return { ...p, riwayat: [...p.riwayat, { id: lagu.id, masaMula: 0, waktuDetik: 0, buruk: 0 }] };
}

// Batasi riwayat & klaim "sudah didengar" untuk visualizer.
export function batasiRiwayat(p) {
    const r = p.riwayat.slice(-RIWAYAT_MAX);
    return { ...p, riwayat: r };
}

// Ringkasan hari ini: lagu & jumlah putaran hari ini.
export function ringkasanHari(p, sekarangDetik) {
    const hari = Math.floor(sekarangDetik / 86400);
    const minggu = Math.floor(hari / 7);
    return { hari, minggu, totalLagu: p.daftar.length, totalDetik: p.daftar.reduce((n, l) => n + (l.durasiDetik || 0), 0) };
}
