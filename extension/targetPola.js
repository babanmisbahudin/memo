export const MAKS_PANJANG_TUGAS = 160;

function sahTanggal(tanggal) {
    if (typeof tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal))
        return false;
    const [tahun, bulan, hari] = tanggal.split('-').map(Number);
    const tanggalUtc = new Date(Date.UTC(tahun, bulan - 1, hari));
    return tanggalUtc.getUTCFullYear() === tahun
        && tanggalUtc.getUTCMonth() === bulan - 1
        && tanggalUtc.getUTCDate() === hari;
}

function pastikanTanggal(tanggal) {
    if (!sahTanggal(tanggal))
        throw new TypeError(`tanggal tidak sah: ${tanggal}`);
}

function validasi(target) {
    if (!target || typeof target !== 'object' || Array.isArray(target))
        throw new TypeError('data ceklis harus berupa objek');
    pastikanTanggal(target.tanggal);
    if (!Array.isArray(target.tugas))
        throw new TypeError('daftar tugas tidak sah');
    const id = new Set();
    for (const tugas of target.tugas) {
        if (!tugas || typeof tugas.id !== 'string' || !tugas.id
            || id.has(tugas.id) || typeof tugas.teks !== 'string'
            || !tugas.teks.trim() || tugas.teks.length > MAKS_PANJANG_TUGAS
            || typeof tugas.selesai !== 'boolean')
            throw new TypeError('entri tugas tidak sah');
        id.add(tugas.id);
    }
    return target;
}

export function targetKosong(tanggal) {
    pastikanTanggal(tanggal);
    return { tanggal, tugas: [] };
}

export function bacaTarget(teks, hariIni) {
    pastikanTanggal(hariIni);
    if (teks === null || teks === undefined || teks === '')
        return targetKosong(hariIni);
    const target = validasi(JSON.parse(teks));
    return gantiHari(target, hariIni);
}

export function gantiHari(target, hariIni) {
    validasi(target);
    pastikanTanggal(hariIni);
    if (target.tanggal >= hariIni)
        return { tanggal: target.tanggal, tugas: target.tugas.map(t => ({ ...t })) };
    return {
        tanggal: hariIni,
        tugas: target.tugas.filter(t => !t.selesai).map(t => ({ ...t, selesai: false })),
    };
}

export function tambahTugas(target, teks, id) {
    validasi(target);
    const isi = typeof teks === 'string' ? teks.trim() : '';
    if (!isi)
        throw new TypeError('tugas tidak boleh kosong');
    if (isi.length > MAKS_PANJANG_TUGAS)
        throw new RangeError(`tugas maksimal ${MAKS_PANJANG_TUGAS} karakter`);
    if (typeof id !== 'string' || !id || target.tugas.some(t => t.id === id))
        throw new TypeError('id tugas tidak sah atau sudah digunakan');
    return { ...target, tugas: [...target.tugas, { id, teks: isi, selesai: false }] };
}

export function tandaiTugas(target, id, selesai) {
    validasi(target);
    if (typeof selesai !== 'boolean')
        throw new TypeError('status tugas harus boolean');
    if (!target.tugas.some(t => t.id === id))
        throw new RangeError(`tugas tidak ditemukan: ${id}`);
    return { ...target, tugas: target.tugas.map(t => t.id === id ? { ...t, selesai } : { ...t }) };
}

export function hapusTugas(target, id) {
    validasi(target);
    if (!target.tugas.some(t => t.id === id))
        throw new RangeError(`tugas tidak ditemukan: ${id}`);
    return { ...target, tugas: target.tugas.filter(t => t.id !== id).map(t => ({ ...t })) };
}

