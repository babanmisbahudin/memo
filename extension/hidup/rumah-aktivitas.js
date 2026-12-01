// Aktivitas Rumah Memo. rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md
// Modul murni: tanpa St/Clutter/Meta/Main. Setiap aktivitas adalah fungsi
// `ketik(aktivitas, keadaan, acak)` → { ekspresi, emote, partikel, bunyi }.

export const AKTIVITAS = {
    tidurSendiri: 'tidurSendiri',
    makan: 'makan',
    mandi: 'mandi',
    berenang: 'berenang',
    main: 'main',
    nonton: 'nontol',
    jalanJalan: 'jalanJalan',
    cebok: 'cebok',
};

// Gejala kebutuhan → aktivitas yang memenuhinya (sesuai "docs/rumah-memo").
export const KUNCI = {
    lapar: AKTIVITAS.makan,
    kotoran: AKTIVITAS.mandi,
    pupDalam: AKTIVITAS.cebok,
    penasaran: AKTIVITAS.main,
    rindunya: AKTIVITAS.temani,
};

// Setiap aktivitas minta batas area tempat dapat dimainkan (dari persepsi &
// zona larangan). Bersihkan & cacah (0..1) dipakai untuk skala piksel.
export function batasAktivitas(jenis) {
    const T = {
        tidurSendiri: { min: 0.4, max: 0.7 },   // kasur: dekat tengah, rendah
        makan: { min: 0.3, max: 0.8 },           // meja: tiga-tujuh dari lantai
        mandi: { min: 0.5, max: 0.9 },           // kamar mandi: dekat pagar
        berenang: { min: 0.6, max: 1.0 },        // kolam: dari atas ke bawah
        main: { min: 0.3, max: 0.9 },            // meja: kiri-kanan lantai
        nonton: { min: 0.7, max: 1.0 },          // jendela: atas layar
        jalanJalan: { min: 0.2, max: 0.8 },      // seluruh lantai
        cebok: { min: 0.1, max: 0.3 },           // kecil di dekat kotoran
    };
    return T[jenis] || T.jalanJalan;
}

// Lingkup aktivitas: apa yang kelihatan pengguna, apa yang tidak.
export const VISIBEL = {
    [AKTIVITAS.tidurSendiri]: true,   // kasur & z
    [AKTIVITAS.makan]: true,
    [AKTIVITAS.mandi]: true,
    [AKTIVITAS.berenang]: true,
    [AKTIVITAS.main]: true,
    [AKTIVITAS.nontol]: true,
    [AKTIVITAS.jalanJalan]: true,
    [AKTIVITAS.cebok]: true,
};

// Pilih aktivitas baru dari daftar yang tersedia & memungkinkan (dari persepsi
// peta). Tidak mengulang yang terakhir kalau ada pilihan lain.
export function pilihAktivitasLain(daftar, terakhir, tersedia) {
    if (!tersedia.size) return terakhir;
    const pilihan = [...tersedia].filter(a => a !== terakhir);
    return pilihan.length ? pilihan[Math.floor(Math.random() * pilihan.length)] : daftar[0];
}

// Buat deskripsi aktivitas untuk panel/chat (bisa dibacakan).
export function deskripsiAktivitas(aktivitas, keadaan) {
    const K = {
        [AKTIVITAS.tidurSendiri]: 'Memo tidur sendiri, melihat keliling rumah.',
        [AKTIVITAS.makan]: 'Memo makan pagi.',
        [AKTIVITAS.mandi]: 'Memo mandi, udara segar.',
        [AKTIVITAS.berenang]: 'Memo berenang di kolam.',
        [AKTIVITAS.main]: 'Memo main bersama kamu.',
        [AKTIVITAS.nontol]: 'Memo nonton di jendela.',
        [AKTIVITAS.jalanJalan]: 'Memo jalan-jalan di rumah.',
        [AKTIVITAS.cebok]: 'Memo ingin dicebok.',
    };
    return K[aktivitas] || K.jalanJalan;
}

// --- Bunyi & partikel (properti aktivitas) -----------------------------------
// Informasi yang dibawa ke tree_view untuk digambar di layar.
export function bunyiAktivitas(aktivitas) {
    const B = {
        [AKTIVITAS.tidurSendiri]: 'suasana',
        [AKTIVITAS.makan]: 'kenyungan',
        [AKTIVITAS.mandi]: 'kloset',
        [AKTIVITAS.berenang]: 'genangan',
        [AKTIVITAS.main]: 'cerita',
        [AKTIVITAS.nontol]: 'tidur',
        [AKTIVITAS.jalanJalan]: 'jalan',
        [AKTIVITAS.cebok]: 'cuy',
    };
    return B[aktivitas] || B.jalanJalan;
}

export function partikelAktivitas(aktivitas) {
    const P = {
        [AKTIVITAS.tidurSendiri]: 'z',
        [AKTIVITAS.makan]: 'makan',
        [AKTIVITAS.mandi]: 'busa',
        [AKTIVITAS.berenang]: 'air',
        [AKTIVITAS.main]: 'dedak',
        [AKTIVITAS.nontol]: 'q',
        [AKTIVITAS.jalanJalan]: 'jalan',
        [AKTIVITAS.cebok]: 'cebok',
    };
    return P[aktivitas] || P.jalanJalan;
}
