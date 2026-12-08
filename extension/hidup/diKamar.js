// Kegiatan Memo selama di rumah (kamar di panel). Murni: hanya fungsi waktu
// dan kondisi badan, tanpa St/Clutter, supaya bisa diuji.

export const LAMA_ADEGAN = 12;     // detik per kegiatan
const KECEPATAN = 240;             // px per detik

// Tempat perabot, bagian dari lebar kamar (dipakai juga oleh panel).
export const TEMPAT = { wc: 0.07, bak: 0.2, jendela: 0.31, kulkas: 0.39, meja: 0.55, kasur: 0.8, pot: 0.95 };
// Ke mana Memo berjalan dulu sebelum dirawat.
export const RUTE_RAWAT = { makan: ['kulkas', 'meja'], mandi: ['bak'], cebok: ['wc'], tidur: ['kasur'], obat: ['kasur'] };

export function jalan(x, tujuan, dt) {
    const maks = KECEPATAN * dt;
    if (Math.abs(tujuan - x) <= maks)
        return { x: tujuan, sampai: true };
    return { x: x + Math.sign(tujuan - x) * maks, sampai: false };
}

const SANTAI = [
    { nama: 'jendela', tempat: TEMPAT.jendela, teks: 'Memo melihat ke luar jendela', ekspresi: 'netral', gaze: [-0.5, -0.6] },
    { nama: 'siram', tempat: 0.88, teks: 'Memo menyiram tanaman', ekspresi: 'senang', gaze: [0.8, 0.4] },
    { nama: 'bola', tempat: 0.66, teks: 'Memo main bola', ekspresi: 'senang', gaze: [0.6, 0.4] },
    { nama: 'lamun', tempat: TEMPAT.jendela, teks: 'Memo melamun', ekspresi: 'netral', gaze: [0, -0.8] },
    { nama: 'joget', tempat: 0.68, teks: 'Memo joget sendiri', ekspresi: 'senang', gaze: [0, 0] },
    { nama: 'duduk', tempat: TEMPAT.meja, teks: 'Memo duduk di meja makan', ekspresi: 'netral', gaze: [0.5, 0] },
];
const LAPAR = { nama: 'lapar', tempat: TEMPAT.kulkas, teks: 'Memo lapar, minta makan', ekspresi: 'mendengar', gaze: [0, 0.5] };
const JIJIK = { nama: 'jijik', tempat: 0.66, teks: 'Ada pup di kamar, bersihkan dong', ekspresi: 'mendengar', gaze: [0.9, 0.4] };
const MANDI = { nama: 'gatal', tempat: TEMPAT.bak, teks: 'Memo gatal, ingin mandi', ekspresi: 'netral', gaze: [0, 0] };

// Kegiatan pada giliran ke-n. Keluhan menyelang tiap giliran genap.
function pada(n, { lapar = 0, kotor = 0, kotoran = 0 }) {
    const keluhan = [kotoran > 0 && JIJIK, lapar >= 0.7 && LAPAR, kotor >= 0.7 && MANDI].filter(Boolean);
    if (keluhan.length && n % 2 === 0)
        return keluhan[(n / 2) % keluhan.length];
    return SANTAI[n % SANTAI.length];
}

// detik: waktu berjalan; l: lebar kamar (px). `x` = tempat yang dituju (jalan()
// yang membawa Memo ke sana), `naik` = tinggi di atas lantai.
export function adeganKamar(detik, l, kondisi) {
    const diKasur = { x: l * TEMPAT.kasur, naik: 40, sy: 1, rz: 0, gaze: [0, 0] };
    if (kondisi.sakit)
        return { ...diKasur, nama: 'sakit', teks: 'Memo sakit, berbaring di kasur', ekspresi: 'sakit' };
    if (kondisi.tidur) {
        return { ...diKasur, nama: 'tidur', teks: 'Memo tidur di kasur', ekspresi: 'tidur',
            sy: Math.floor(detik) % 2 ? 0.97 : 1 };
    }
    const n = Math.floor(detik / LAMA_ADEGAN);
    const s = detik - n * LAMA_ADEGAN;
    const kini = pada(n, kondisi);
    const hasil = { nama: kini.nama, teks: kini.teks, ekspresi: kini.ekspresi, gaze: kini.gaze,
        x: kini.tempat * l, naik: 0, sy: 1, rz: 0 };
    if (kini.nama === 'joget') {
        hasil.rz = Math.sin(s * Math.PI * 2) * 10;
        hasil.naik = Math.abs(Math.sin(s * Math.PI * 2)) * 6;
    } else if (kini.nama === 'gatal') {
        hasil.rz = Math.sin(s * Math.PI * 8) * 4;
    } else {
        hasil.sy = Math.floor(s) % 2 ? 0.97 : 1;
        if (kini.nama === 'duduk')
            hasil.naik = 16;
    }
    return hasil;
}
