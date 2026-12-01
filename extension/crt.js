// Gaya "Dynamic Island" lembut Memo: pil/panel bersudut membulat, bayang
// & pendar warna keadaan lembut di tepi — murni Cairo (tanpa St/Clutter/
// Meta): dipakai island & panel lewat widgetCrt.js, dan diuji di luar GNOME.

import { HURUF, lebarTeks, tulisTeks } from './hurufPiksel.js';

// Hitam pekat, sedikit kebiruan supaya tidak pudar di layar gelap.
export const LATAR = [6, 6, 8];

// Warna latar island & panel (ikut tema desktop; lihat extension.js
// latarAktif()). Nama lain tersisa untuk kompatibilitas pratinjau/tes.
export const WARNA_LATAR = {
    putih: [248, 248, 250],
    hitam: LATAR,
    biruMalam: [8, 14, 34],
    unguTua: [22, 10, 34],
    hijauTua: [6, 24, 14],
    marun: [34, 8, 12],
    coklat: [30, 20, 12],
    abu: [26, 28, 32],
};

// Warna keadaan lembut, gaya indikator sistem modern.
export const WARNA_KEADAAN = {
    diam: [48, 209, 88],
    kerja: [10, 132, 255],
    izin: [255, 159, 10],
    galat: [255, 69, 58],
};

// Warna dari rona (0-360), dipakai saat Memo berganti suasana.
export function warnaHue(h) {
    const s = 0.7, l = 0.65;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
        : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [r, g, b].map(v => Math.round((v + m) * 255));
}

// Jalur persegi panjang l×t bersudut membulat; radius independen di atas
// & bawah (0 = siku, dipakai di sisi yang menempel tepi layar/panel lain).
export function jalurBundar(cr, l, t, { atas = 0, bawah = 24 } = {}) {
    const ra = Math.max(0, Math.min(atas, l / 2, t / 2));
    const rb = Math.max(0, Math.min(bawah, l / 2, t / 2));
    cr.newPath();
    cr.newSubPath();
    cr.arc(ra, ra, ra, Math.PI, 1.5 * Math.PI);
    cr.arc(l - ra, ra, ra, 1.5 * Math.PI, 2 * Math.PI);
    cr.arc(l - rb, t - rb, rb, 0, 0.5 * Math.PI);
    cr.arc(rb, t - rb, rb, 0.5 * Math.PI, Math.PI);
    cr.closePath();
}

// Latar island/panel selebar l×t, sudut membulat lembut. `sapuan` (0..1
// atau null): posisi pita cahaya lembut yang menyapu turun saat agen
// bekerja. `denyut` (0..1) menebalkan pendar (izin). `kilap` menyalakan
// bevel lembut: kilau kaca di atas, vinyet di bawah. `napas` (0..1) &
// `nyala` (0..1) menebalkan pendar saat bernapas / peralihan keadaan.
export function gambarCrt(cr, l, t, { warna = WARNA_KEADAAN.diam, s = 2, atas = 0, bawah = 24,
    pendar = 0.22, sapuan = null, denyut = 0, latar = LATAR, kilap = false, napas = 0, nyala = 0 } = {}) {
    cr.save();
    jalurBundar(cr, l, t, { atas, bawah });
    cr.clip();
    cr.setSourceRGB(...latar.map(v => v / 255));
    cr.paint();

    const terangLatar = latar[0] + latar[1] + latar[2] > 384;
    const [r, g, b] = warna.map(v => terangLatar ? (v / 255) * 0.5 : v / 255);
    // Pendar dalam lembut: beberapa jalur bundar yang diperkecil bertahap
    // ke dalam, digaris tipis dengan alpha menurun — jadi cincin cahaya
    // yang pudar ke tengah, bukan bingkai tajam.
    const lapis = 5, kuat = pendar * (1 + denyut) * (terangLatar ? 1.5 : 1);
    for (let k = 0; k < lapis; k++) {
        const d = k * s * 1.4;
        cr.save();
        cr.translate(d, d);
        jalurBundar(cr, l - 2 * d, t - 2 * d, { atas: Math.max(0, atas - d), bawah: Math.max(0, bawah - d) });
        cr.restore();
        cr.setSourceRGBA(r, g, b, kuat * (1 - k / lapis) * 0.55);
        cr.setLineWidth(1.4);
        cr.stroke();
    }
    if (sapuan !== null) {
        // Sapuan lembut: pita horizontal dengan beberapa lapis memudar ke
        // tepi, bukan garis tajam.
        const yc = sapuan * t;
        for (const [dy, a] of [[0, 0.16], [6, 0.08], [-6, 0.08], [12, 0.03], [-12, 0.03]]) {
            cr.setSourceRGBA(r, g, b, a * (terangLatar ? 1.3 : 1));
            cr.rectangle(0, yc + dy - 3, l, 6);
            cr.fill();
        }
    }
    if (kilap)
        bevel(cr, l, t, { r, g, b, bawah, terangLatar, napas, nyala });
    cr.restore();
}

// Bevel lembut (di dalam klip bundar): kilau kaca di atas, vinyet lembut
// di bawah untuk kedalaman, dan kilat halus saat keadaan berganti.
function bevel(cr, l, t, { r, g, b, bawah, terangLatar, napas, nyala }) {
    if (!terangLatar) {
        // Kilau atas: pita-pita putih memudar, seperti pantulan kaca.
        const tinggi = Math.min(t * 0.45, 20);
        const lapis = 6;
        for (let k = 0; k < lapis; k++) {
            cr.setSourceRGBA(1, 1, 1, 0.065 * (1 - k / lapis));
            cr.rectangle(0, (k / lapis) * tinggi, l, tinggi / lapis + 1);
            cr.fill();
        }
        // Vinyet bawah: sedikit gelap menekan dasar, memberi kedalaman.
        const tinggiB = Math.min(t * 0.4, bawah + 10);
        for (let k = 0; k < lapis; k++) {
            cr.setSourceRGBA(0, 0, 0, 0.09 * (k / lapis));
            cr.rectangle(0, t - tinggiB + (k / lapis) * tinggiB, l, tinggiB / lapis + 1);
            cr.fill();
        }
    }
    if (nyala > 0) {
        cr.setSourceRGBA(r, g, b, Math.min(0.26, nyala * 0.2));
        cr.paint();
    }
    // Napas: pendar lembut tambahan mengikuti seluruh tepi.
    const kuat = 0.12 * napas + 0.18 * nyala;
    if (kuat > 0.005) {
        jalurBundar(cr, l, t, { atas: 0, bawah });
        cr.setSourceRGBA(r, g, b, kuat);
        cr.setLineWidth(2.2);
        cr.stroke();
    }
}

// Teks huruf piksel bercahaya: salinan tembus pandang bergeser satu satuan
// ke empat arah (pendar fosfor), lalu teksnya sendiri. Warna 0-255.
export function tulisBercahaya(cr, teks, x, y, u, warna, { cahaya = 0.35 } = {}) {
    const [r, g, b] = warna;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]])
        tulisTeks(cr, teks, x + dx * u, y + dy * u, u, [r, g, b, cahaya * 0.35]);
    tulisTeks(cr, teks, x, y, u, [r, g, b, 1]);
}

const GANTI = {
    '—': '-', '–': '-', '−': '-', '…': '...', '“': '"', '”': '"', '„': '"', '‘': "'", '’': "'",
    '×': 'x', '•': '·', ' ': ' ', '\t': ' ',
    // Jam GNOME: rasio U+2236 sebagai titik dua, spasi tipis sebelum AM/PM.
    '∶': ':', '\u2009': ' ', '\u202f': ' ',
};

// Teks siap ditulis huruf piksel (aksen dibuang, tanda baca tipografis
// disederhanakan), atau null bila ada huruf yang tidak dikenal — pemanggil
// lalu memakai huruf biasa, bukan tanda tanya.
export function normalkan(teks) {
    let hasil = '';
    for (const c of String(teks ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')) {
        const g = GANTI[c] ?? c;
        for (const h of g) {
            if (!HURUF[h])
                return null;
        }
        hasil += g;
    }
    return hasil;
}

// Potong supaya muat `lebarMaks` piksel, diakhiri '...'.
export function muatkan(teks, u, lebarMaks) {
    if (lebarTeks(teks, u) <= lebarMaks)
        return teks;
    const huruf = [...teks];
    while (huruf.length && lebarTeks(`${huruf.join('')}...`, u) > lebarMaks)
        huruf.pop();
    return `${huruf.join('').trimEnd()}...`;
}
