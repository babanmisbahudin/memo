// Rumah Memo: state machine lingkungan 2D + aktivasi mandiri.
// rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md
// Modul murni: tanpa St/Clutter/Meta/Main. Tidak ada UI di sini — ini
// "otomotif" rumah yang dipanggil oleh `memoHidup.js` & dijabarkan ke
// widget/chat.

export const MODE = {
    RM1: 'RM-1-tidurSendiri',   // "tidur sendiri" — observasional, tanpa perintah
    RM2: 'RM-2-aktif',           // bermain / makan / berenang / main
    RM3: 'RM-3-pulang',          // balik ke island
};

export const AMBERK = {
    tidurSendiri: 0.6,   // energi < ini → "tidur sendiri"
    aktif: 0.5,          // energi < ini → cenderung tidur
};

// Katalog zona lingkungan rumah. Setiap zona: `jenis` & `peran` yang bisa
// dipakai aktivitas. (Gambar: dinding, jendela, pintu, meja, kasur, kolam,
// pagar.)
export const KATALOG_ZONA = {
    dinding: { jenis: 'dinding', peran: 'dekorasi' },
    jendelaKiri: { jenis: 'jendela', sisi: 'kiri' },
    jendelaKanan: { jenis: 'jendela', sisi: 'kanan' },
    pintu: { jenis: 'pintu', peran: 'masukKeluarkan' },
    mejaMain: { jenis: 'meja', peran: 'main' },
    kasur: { jenis: 'kasur', peran: 'tidur' },
    kolam: { jenis: 'kolam', peran: 'berenang' },
    pagar: { jenis: 'pagar', peran: 'batas' },
};

export const ROLE = {
    dekorasi: 'dekorasi',
    masukKeluarkan: 'masukKeluarkan',
    main: 'main',
    tidur: 'tidur',
    berenang: 'berenang',
    batas: 'batas',
};

// Aktivitas desa yang bisa dimainkan di rumah. Daftar ini dipakai oleh
// aktivasi otomatis & uji.
export const AKTIVITAS = {
    tidurSendiri: 'tidurSendiri',
    makan: 'makan',
    mandi: 'mandi',
    berenang: 'berenang',
    main: 'main',
    nontol: 'nontol',
    jalanJalan: 'jalanJalan',
    cebok: 'cebok',
};

// Ambang aktivasi "tidur sendiri" dari kebutuhan energi.
const LAMA = 1000 * 60 * 60;   // 1 jam
const MALAM = 1000 * 60 * 60;  // (sama) — jam dipaksakan handle

// Skor kebahagiaan (0..1) dari empat bar yang tampil. Hanya energi yang
// makin tinggi makin baik; lapar, kotor, dan bosan kebalikannya.
export function skorKebutuhan(k) {
    return ((1 - k.lapar) + (1 - k.kotor) + k.energi + (1 - k.bosan)) / 4;
}

// "Tidur sendiri / observasional" — aktif tanpa perintah pengguna.
// Kalau malam (20:00–05:00) atau energi rendah (< 0.6), Memo mengalihkan.
export function modeTidurSendiri(state, persepsi) {
    const malam = persepsi.jam >= 20 || persepsi.jam < 5;
    return malam || state.kebutuhan.energi < AMBERK.tidurSendiri;
}

// Skor tiap aktivitas: kebutuhan × sifat × persepsi (+ bonus bertahan saat
// berjalan).
export function skorAktivitas(kebutuhan, sifat, persepsi, berjalan) {
    const base =
        kebutuhan.energi * 0.1 +
        kebutuhan.bosan * (sifat.malas ?? 0) +
        kebutuhan.penasaran * (sifat.penasaran ?? 0) +
        kebutuhan.rindunya * (sifat.manja ?? 0) +
        (persepsi.jendelaBaru ? 0.8 : 0) +
        (persepsi.yangDijalani ? 0.6 : 0);
    return berjalan ? base + 0.3 : base;
}

// Nikt per langkah rumah. state.kebutuhan = {
//   energi, bosan, penasaran, rindu, lapar, kotoran, pupDalam  (semua 0..1)
// }.
export function langkahRumah(state, persepsi) {
    const k = state.kebutuhan;
    if (modeTidurSendiri(state, persepsi)) {
        return { aktivitas: AKTIVITAS.tidurSendiri, ekspresi: 'tidur', lamanya: 60000, aktivasi: 'auto' };
    }
    if (k.laparnya >= 1) {
        return { aktivitas: AKTIVITAS.makan, ekspresi: 'lapar', lamanya: 20000, aktivasi: 'need' };
    }
    if (k.kotoran >= 2) {
        return { aktivitas: AKTIVITAS.mandi, ekspresi: 'kotor', lamanya: 15000, aktivasi: 'need' };
    }
    if (k.pupDalam >= 1) {
        return { aktivitas: AKTIVITAS.cebok, ekspresi: 'cuy', lamanya: 5000, aktivasi: 'need' };
    }
    const skor = {
        main: skorAktivitas(k, state.sifat, persepsi, false) + 0.1,
        nontol: persepsi.jendelaVideo ? 0.6 : -0.2,
        jalanJalan: persepsi.bosan && k.energi >= 0.4 ? 0.4 : -0.1,
    };
    let pilih = skor.main;
    let nama = AKTIVITAS.main;
    for (const [kata, sk] of Object.entries(skor)) {
        if (sk > pilih) {
            pilih = sk;
            nama = kata;
        }
    }
    const mapEkspresi = { [AKTIVITAS.main]: 'senang', [AKTIVITAS.nontol]: 'mendengar', [AKTIVITAS.jalanJalan]: 'netral' };
    return { aktivitas: nama, ekspresi: mapEkspresi[nama] ?? 'netral', lamanya: 120000, aktivasi: 'auto' };
}

// "Bangun" dari tidur sendiri. True bila masih mode RM1 & ada alasan.
export function bangunRumah(state, alasan) {
    if (state.mode !== MODE.RM1) return false;
    return alasan === 'panelBuka' || alasan === 'kursorDekat' || alasan === 'pengingat';
}

// Majukan kebutuhan sesuai waktu login. Mengembalikan state baru (immutable).
// Laju: bayi & balita 1,5× lebih cepat; lebih cepat pada malam (22:00–05:00)
// & siang (13:00–14:00). Tidak berlanjut bila mode RM3.
export function majukanRumah(state, { dtMs = 0, jam = 12 } = {}) {
    if (!state || state.mode === MODE.RM3) return state;
    const tahap = (state.umurTahp ?? 12);
    const kali = (tahap <= 6 ? 1.5 : 1) *
                 (jam >= 22 || jam < 5 ? 1.5 : (jam >= 13 && jam < 14 ? 1.3 : 1));
    const k = { ...state.kebutuhan };
    k.energi = Math.max(0, k.energi - dtMs / LAMA * kali);
    k.bosan = Math.min(1, k.bosan + dtMs / (LAMA * 0.5));
    k.penasaran = Math.min(1, k.penasaran + dtMs / (LAMA * 0.33));
    k.rindunya = Math.min(1, k.rindunya + dtMs / (LAMA * 0.4));
    return { ...state, kebutuhan: k };
}

// "Tinggal" — simpan state agar bisa dimuat ulang. (Cepat: posisi, mode,
// kebutuhan, sifat, tahap.)
export function serahkan(state) {
    if (!state) return { mode: MODE.RM1, kebutuhan: { energi: 0.8, bosan: 0, penasaran: 0, rindunya: 0, lapar: 0, kotoran: 0, pupDalam: 0 }, sifat: { penasaran: 0.7, malas: 0.5, iseng: 0.4, manja: 0.6 }, umurTahp: 12 };
    return {
        mode: state.mode ?? MODE.RM1,
        kebutuhan: { ...state.kebutuhan },
        sifat: { ...state.sifat },
        umurTahp: state.umurTahp ?? 12,
    };
}
