// Adegan layar penuh sambutan Memo, digambar seperti game piksel — versi
// sederhana & lembut (tanpa kota, bintang, confetti, glitch): langit
// gradasi lembut menurut jam, pendar lembut di sekeliling Memo, Memo besar
// di tengah, dan teks huruf piksel yang diketik.
//
// Island hitam di tepi atas layar membesar sampai memenuhi layar (Memo ikut
// membesar di dalamnya). Tiap jenis punya penutup sendiri:
//
//   island  mengecil kembali jadi island (login, dan semua yang dibatalkan)
//   iris    lingkaran menutup ke arah Memo, Memo berkedip (logout)
//   crt     layar TV tabung padam: pepat jadi garis, jadi titik (restart &
//           shutdown)
//   larut   melarut ke gelap petak demi petak, mata Memo terakhir (suspend)
//
// Judul & anak judul tiap jenis (sapaan, bisa agak agamis: "Bismillah",
// "Alhamdulillah", ...) bisa dikustom lewat berkas
// ~/.config/memo/sambutan-pesan.json, bentuknya:
//   { "masuk": { "judul": "...", "sub": "..." }, "keluar": {...}, ... }
// Kunci yang tidak ditulis memakai bawaan di bawah.
//
// Gaya piksel (lihat extension/gerakPola.js): semua melangkah 12 kali per
// detik, posisi dikunci ke petak, putaran per 10 derajat, gradasi memakai
// dither Bayer, bukan transparansi halus.
//
// Murni Cairo + GdkPixbuf, tanpa Gtk: sambutan.js menggambarnya ke
// Gtk.DrawingArea, tes merekamnya bingkai demi bingkai di luar GNOME.

import Cairo from 'cairo';
import GLib from 'gi://GLib';
import Gdk from 'gi://Gdk?version=4.0';
import GdkPixbuf from 'gi://GdkPixbuf';

import { drawFace, lerpParams, resolveExpression } from '../extension/face.js';
import { DASAR, EASE, FPS_PIKSEL, POSE_TIDUR, SPRITE, durasi, poseEmote } from '../extension/gerakPola.js';
import { HURUF, TINGGI_BARIS, lebarTeks, tulisTeks } from '../extension/hurufPiksel.js';
import { bagianHari } from '../extension/waktuPola.js';

export const NAMA_JENIS = ['masuk', 'keluar', 'restart', 'matikan', 'tidur'];
export const MS_LANGKAH = 1000 / FPS_PIKSEL;
const langkahDari = t => Math.floor(t / MS_LANGKAH);

// Lama island membesar memenuhi layar, dalam langkah.
export const PEMBUKA = 8;
const LANGKAH_TUTUP = { island: 8, batal: 6, iris: 12, crt: 11, larut: 10 };
const PENUTUP_GELAP = ['iris', 'crt', 'larut'];

// Ukuran island Memo di tepi atas (piksel layar), titik awal & akhir animasi.
const ISLAND = { lebar: 200, tinggi: 32, sudut: 14 };

const WAJAH_L = 44;
const WAJAH_T = 26;
// Wajah dirender sekian kali lebih halus, lalu dicuplik di tengah tiap petak:
// LED mata jadi kotak tajam, bukan abu-abu belang hasil antialias.
const HALUS = 4;

const HITAM = [0, 0, 0];
const PUTIH = [255, 255, 255];
const TEKS_SUB = [176, 179, 192];

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus',
    'September', 'Oktober', 'November', 'Desember'];

// Langit menurut jam: gradasi dasar (atas, bawah) dan kegelapan bayangan judul.
const LANGIT = {
    pagi: { dasar: [[14, 20, 52], [72, 52, 94]], bayangan: 0.35 },
    siang: { dasar: [[10, 36, 84], [36, 92, 160]], bayangan: 0.3 },
    sore: { dasar: [[22, 14, 48], [110, 44, 86]], bayangan: 0.4 },
    malam: { dasar: [[0, 0, 0], [8, 8, 26]], bayangan: 0.55 },
};

export { bagianHari };

export function waktuSekarang() {
    const d = GLib.DateTime.new_now_local();
    return { jam: d.get_hour(), menit: d.get_minute(), hari: d.get_day_of_week() % 7,
        tanggal: d.get_day_of_month(), bulan: d.get_month() };
}

// Sapaan tiap jenis bisa dikustom lewat berkas konfigurasi; lihat komentar
// berkas di atas. Gagal baca/format salah -> dianggap tidak ada kustomisasi.
function pesanKustom() {
    try {
        const path = `${GLib.get_user_config_dir()}/memo/sambutan-pesan.json`;
        if (!GLib.file_test(path, GLib.FileTest.EXISTS))
            return {};
        const [ok, isi] = GLib.file_get_contents(path);
        if (!ok)
            return {};
        const d = JSON.parse(new TextDecoder().decode(isi));
        return d && typeof d === 'object' ? d : {};
    } catch (_e) {
        return {};
    }
}

// Tiap jenis: teks, langit, warna cahaya, ekspresi & gerak Memo sepanjang
// waktu (ms sejak tampil), efek kecil, lama tampil sebelum aksi berjalan
// sendiri, dan penutupnya.
function buatJenis(jenis, waktu) {
    const bagian = bagianHari(waktu.jam);
    const langit = LANGIT[bagian];
    const dua = n => String(n).padStart(2, '0');
    const daftar = {
        masuk: {
            ...langit, warna: [150, 210, 255],
            judul: 'Bismillahirrahmanirrahim', sub: `Selamat ${bagian}, Baban. Semoga harimu berkah.`,
            info: `${dua(waktu.jam)}:${dua(waktu.menit)} · ${HARI[waktu.hari]}, ${waktu.tanggal} ${BULAN[waktu.bulan - 1]}`,
            ekspresi: [[0, 'tidur'], [800, 'senang']],
            gerak: [[700, 'bangun'], [1500, 'sapa'], [2400, 'kedip']],
            efek: [], lama: 3200, penutup: 'island',
        },
        keluar: {
            ...langit, warna: [88, 166, 255],
            judul: 'Alhamdulillah', sub: 'Sampai jumpa, Baban. Jangan lupa sholatnya ya.',
            ekspresi: [[0, 'logout'], [1000, 'senang']],
            gerak: [[700, 'kaget'], [1100, 'sapa'], [2000, 'angguk']],
            efek: [], lama: 2800, penutup: 'iris',
        },
        restart: {
            ...langit, warna: [240, 180, 41],
            judul: 'Bismillah', sub: 'Memo restart sebentar, Baban.',
            ekspresi: [[0, 'restart'], [1100, 'berpikir']],
            gerak: [[700, 'kaget'], [1300, 'angguk']],
            efek: [], lama: 2400, penutup: 'crt',
        },
        matikan: {
            ...LANGIT.malam, warna: [160, 120, 255],
            judul: 'Alhamdulillah', sub: 'Memo matikan laptopnya. Selamat istirahat, Baban.',
            ekspresi: [[0, 'shutdown'], [1100, 'netral'], [2000, 'tidur']],
            gerak: [[700, 'kaget'], [1300, 'angguk']],
            efek: [['z', 2100]], lama: 3000, penutup: 'crt',
        },
        tidur: {
            ...LANGIT.malam, warna: [100, 130, 255],
            judul: 'Bismillah', sub: 'Memo ikut istirahat sebentar, Baban.',
            ekspresi: [[0, 'netral'], [900, 'tidur']],
            gerak: [[700, 'kaget'], [1000, 'angguk']],
            efek: [['z', 1200]], lama: 2400, penutup: 'larut',
        },
    };
    const J = daftar[jenis];
    if (J) {
        const kustom = pesanKustom()[jenis];
        if (kustom && typeof kustom === 'object') {
            if (typeof kustom.judul === 'string' && kustom.judul)
                J.judul = kustom.judul;
            if (typeof kustom.sub === 'string' && kustom.sub)
                J.sub = kustom.sub;
        }
        J.petunjuk ??= 'Esc batal · klik untuk lanjut';
    }
    return J;
}

// Satu petak adegan = S piksel layar; ±108 petak setinggi layar.
export function ukuranPetak(lebar, tinggi) {
    return Math.max(3, Math.round(Math.min(tinggi, lebar * 0.5625) / 108));
}

const batas = (v, a, b) => Math.min(b, Math.max(a, v));
const redup = (w, k) => w.map(v => Math.round(v * k));
const campur = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const hexKeRgb = h => {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
};

function matriksBayer(n) {
    if (n === 1)
        return [[0]];
    const h = n / 2;
    const kecil = matriksBayer(h);
    const kuadran = [[0, 2], [3, 1]];
    return Array.from({ length: n }, (_, y) => Array.from({ length: n },
        (__, x) => 4 * kecil[y % h][x % h] + kuadran[Math.floor(y / h)][Math.floor(x / h)]));
}
const BAYER4 = matriksBayer(4).flat();
const BAYER8 = matriksBayer(8).flat();
const ambang = (x, y) => (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

// Papan piksel: satu sel = satu petak adegan, RGBA, ditempel ke Cairo lewat
// GdkPixbuf lalu diperbesar dengan filter nearest.
class Papan {
    constructor(l, t) {
        this.l = l;
        this.t = t;
        this.data = new Uint8Array(l * t * 4);
    }

    isi([r, g, b], a = 255) {
        const d = this.data;
        for (let i = 0; i < d.length; i += 4) {
            d[i] = r;
            d[i + 1] = g;
            d[i + 2] = b;
            d[i + 3] = a;
        }
    }

    titik(x, y, [r, g, b], a = 255) {
        x = Math.round(x);
        y = Math.round(y);
        if (x < 0 || y < 0 || x >= this.l || y >= this.t)
            return;
        const i = (y * this.l + x) * 4;
        this.data[i] = r;
        this.data[i + 1] = g;
        this.data[i + 2] = b;
        this.data[i + 3] = a;
    }

    kotak(x, y, l, t, w, a = 255) {
        for (let j = 0; j < t; j++)
            for (let i = 0; i < l; i++)
                this.titik(x + i, y + j, w, a);
    }

    bulat(cx, cy, r, w) {
        for (let dy = -r; dy <= r; dy++) {
            const dx = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy));
            this.kotak(cx - dx, cy + dy, 2 * dx + 1, 1, w);
        }
    }

    sprite(baris, x, y, w, s = 1) {
        baris.forEach((isi, j) => [...isi].forEach((c, i) => {
            if (c === '#')
                this.kotak(x + i * s, y + j * s, s, s, w);
        }));
    }

    keSurface() {
        const pb = GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(this.data), GdkPixbuf.Colorspace.RGB,
            true, 8, this.l, this.t, this.l * 4);
        const s = new Cairo.ImageSurface(Cairo.Format.ARGB32, this.l, this.t);
        const cr = new Cairo.Context(s);
        Gdk.cairo_set_source_pixbuf(cr, pb, 0, 0);
        cr.setOperator(Cairo.Operator.SOURCE);
        cr.paint();
        cr.$dispose();
        return s;
    }
}

function tempelPetak(cr, surface, S, dx = 0, dy = 0) {
    cr.save();
    cr.scale(S, S);
    cr.setSourceSurface(surface, dx, dy);
    cr.getSource().setFilter(Cairo.Filter.NEAREST);
    cr.paint();
    cr.restore();
}

export class Layar {
    // `dari`: Layar lama (ukuran jendela berubah) — keadaan penutupnya dibawa.
    // `tinggiMemo`: pusat wajah Memo sebagai bagian tinggi layar (latar
    // layar login menaruhnya lebih tinggi, di atas kartu sandi & jam).
    constructor(jenis, { lebar, tinggi, waktu = waktuSekarang(), dari = null, tinggiMemo = 0.4 }) {
        this.jenis = jenis;
        this.J = buatJenis(jenis, waktu);
        if (!this.J)
            throw new Error(`jenis sambutan tidak dikenal: ${jenis}`);
        this.lebar = lebar;
        this.tinggi = tinggi;
        const S = this.S = ukuranPetak(lebar, tinggi);
        this.kol = Math.ceil(lebar / S);
        this.bar = Math.ceil(tinggi / S);
        this.papan = new Papan(this.kol, this.bar);
        this.lapis = new Papan(this.kol, this.bar);
        this.bingkai = new Cairo.ImageSurface(Cairo.Format.ARGB32, lebar, tinggi);

        // Memo: pusat wajah (petak) dan ukuran satu piksel wajah (petak).
        this.mx = Math.round(this.kol / 2);
        this.my = Math.round(this.bar * tinggiMemo);
        const M = this.M = 3;
        // Setengah lebar & tinggi sepasang mata Memo (petak), patokan efek di sekitarnya.
        this.mataL = Math.round(10.7 * M);
        this.mataT = Math.round(3.2 * M);
        this.uJudul = Math.max(2, Math.round(S * 0.6));
        this.uSub = Math.max(2, Math.round(S * 0.375));
        this.uKecil = Math.max(1, Math.round(S * 0.25));
        this.yBatang = Math.round(this.bar * 0.745);

        const w = this.J.warna;
        this.cahaya = [0.08, 0.15, 0.24, 0.36].map(k => redup(w, k));
        const [atas, bawah] = this.J.dasar;
        this.warnaDasar = [0, 1, 2, 3, 4].map(i => campur(atas, bawah, i / 4));

        this.tutupPada = dari?.tutupPada ?? null;
        this.cara = dari?.cara ?? null;
        this._ekspresiTutup = dari?._ekspresiTutup ?? [];
        this._gerakTutup = dari?._gerakTutup ?? [];
    }

    // Mulai penutup pada waktu t. lanjut=false (Esc) memakai penutup
    // 'batal', dan boleh menyela penutup lain yang belum selesai.
    tutup(t, lanjut) {
        if (this.tutupPada !== null && (lanjut || this.cara === 'batal' || this.selesai(t)))
            return false;
        this.tutupPada = t;
        this.cara = lanjut ? this.J.penutup : 'batal';
        const k = n => t + n * MS_LANGKAH;
        if (this.cara === 'batal') {
            this._ekspresiTutup = [[t, 'senang']];
            this._gerakTutup = [[t, 'lompat']];
        } else if (this.cara === 'iris') {
            this._gerakTutup = [[k(5), 'kedip']];
        } else if (this.cara === 'island') {
            this._gerakTutup = [[t, 'sapa']];
        }
        return true;
    }

    get langkahTutup() {
        if (this.cara === null)
            return Infinity;
        return LANGKAH_TUTUP[this.cara];
    }

    // Penutup selesai: sesudah ini layar hitam (gelapAkhir) atau kosong.
    selesai(t) {
        return this.tutupPada !== null && langkahDari(t) - langkahDari(this.tutupPada) >= this.langkahTutup;
    }

    get gelapAkhir() {
        return PENUTUP_GELAP.includes(this.cara);
    }

    gambar(cr, t) {
        const f = langkahDari(t);
        const tq = f * MS_LANGKAH;
        const kT = this.tutupPada === null ? -1 : f - langkahDari(this.tutupPada);
        if (kT >= this.langkahTutup) {
            if (this.gelapAkhir) {
                cr.setSourceRGB(0, 0, 0);
                cr.paint();
            }
            return;
        }
        // Ukuran island (0 = island, 1 = layar penuh): membesar di awal, dan
        // mengecil lagi pada penutup island/batal, dari ukuran saat itu.
        let pulau = Math.min(1, f / PEMBUKA);
        if (kT >= 0 && (this.cara === 'island' || this.cara === 'batal')) {
            pulau = Math.min(1, langkahDari(this.tutupPada) / PEMBUKA) *
                (1 - (kT + 1) / LANGKAH_TUTUP[this.cara]);
        }
        this._susunBingkai(tq, f, pulau);
        if (pulau < 1) {
            this._island(cr, pulau);
            return;
        }
        if (kT < 0) {
            this._tempel(cr);
            return;
        }
        switch (this.cara) {
        case 'iris':
            this._iris(cr, kT);
            break;
        case 'crt':
            this._crt(cr, kT);
            break;
        case 'larut':
            this._larut(cr, kT);
            break;
        }
    }

    // --- Penyusunan satu bingkai --------------------------------------------

    _susunBingkai(t, f, pulau) {
        const P = this.papan;
        const J = this.J;
        P.isi(HITAM);
        // Adegan menyala pelan-pelan sesudah island penuh, dan padam lagi
        // saat island mengecil.
        const nyala = batas((f - PEMBUKA + 1) / 6, 0, 1) * batas((pulau - 0.35) / 0.5, 0, 1);
        if (nyala > 0) {
            this._langit(P, f, nyala);
            for (const [nama, t0] of J.efek) {
                if (nama === 'z')
                    this._z(P, t, t0);
            }
            // Login tidak menjalankan aksi apa pun: jam & tanggal di tempat batang.
            if (!J.info)
                this._batang(P, t, f);
        }
        this._memo(P, t, f, pulau);
        const papan = P.keSurface();

        const bc = new Cairo.Context(this.bingkai);
        bc.save();
        bc.setOperator(Cairo.Operator.SOURCE);
        tempelPetak(bc, papan, this.S);
        bc.restore();
        if (pulau > 0.9)
            this._teks(bc, t, f);
        bc.$dispose();
    }

    _tempel(cr) {
        cr.setSourceSurface(this.bingkai, 0, 0);
        cr.getSource().setFilter(Cairo.Filter.NEAREST);
        cr.paint();
    }

    // --- Langit: gradasi lembut + pendar lembut di sekeliling Memo ---------

    _langit(P, f, nyala) {
        const { kol, bar, mx, my } = this;
        const pal = this.cahaya, dasar = this.warnaDasar;
        const d = P.data;
        // Gradasi dasar ber-dither + pendar lembut di sekeliling Memo saja
        // (bukan kubah sebesar layar), bernapas pelan. Saat menyala/padam,
        // petak muncul berurutan menurut matriks Bayer.
        const napas = 0.94 + 0.06 * Math.sin(f * 2 * Math.PI / 36);
        const hrx = this.mataL * 2.2, hry = this.mataT * 4.2;
        for (let y = 0; y < bar; y++) {
            for (let x = 0; x < kol; x++) {
                if (nyala < 1 && BAYER8[((y & 7) << 3) | (x & 7)] / 64 >= nyala)
                    continue;
                const hx = (x - mx) / hrx, hy = (y - my) / hry;
                const g = Math.max(0, 1 - Math.sqrt(hx * hx + hy * hy)) * nyala * napas * 0.6;
                const w = dasar[Math.min(4, Math.floor(y / bar * 4 + ambang(x, y)))];
                const lv = g > 0 ? Math.min(4, Math.floor(g * 4 + ambang(x, y))) : 0;
                const c = lv > 0 ? pal[lv - 1] : HITAM;
                const i = (y * kol + x) * 4;
                d[i] = Math.min(255, w[0] + c[0]);
                d[i + 1] = Math.min(255, w[1] + c[1]);
                d[i + 2] = Math.min(255, w[2] + c[2]);
            }
        }
    }

    // --- Efek kecil -----------------------------------------------------------

    // Huruf Z naik dari atas mata kanan Memo, membesar di tengah jalan.
    _z(P, t, t0) {
        const k0 = langkahDari(t - t0);
        if (k0 < 0)
            return;
        const warna = hexKeRgb(SPRITE.z.warna);
        for (let n = Math.max(0, Math.floor((k0 - 20) / 8)); n <= Math.floor(k0 / 8); n++) {
            const k = k0 - n * 8;
            if (k > 19 || k === 16 || k === 18)
                continue;
            // Kecil dulu (sprite island), lalu Z besar dari huruf piksel.
            const besar = k >= 8;
            P.sprite(besar ? HURUF.Z : SPRITE.z.baris, this.mx + this.mataL - 2 + Math.floor(k / 2) + (Math.floor(k / 4) % 2),
                this.my - this.mataT - 3 - k - (besar ? 3 : 0), warna);
        }
    }

    // Batang hitung mundur sampai aksi berjalan sendiri.
    _batang(P, t, f) {
        const muncul = 900;
        if (t < muncul)
            return;
        const J = this.J;
        const lb = Math.min(this.kol - 8, Math.max(24, Math.round(this.kol * 0.2)));
        const x0 = Math.round((this.kol - lb) / 2), y0 = this.yBatang;
        const sampai = this.tutupPada ?? t;
        const maju = batas((Math.min(t, sampai) - muncul) / (J.lama - muncul), 0, 1);
        const tepi = redup(J.warna, 0.45);
        P.kotak(x0, y0 - 1, lb, 1, tepi);
        P.kotak(x0, y0 + 1, lb, 1, tepi);
        P.titik(x0 - 1, y0, tepi);
        P.titik(x0 + lb, y0, tepi);
        const n = Math.round(lb * maju);
        for (let x = 0; x < n; x++) {
            if (x % 3 !== 2)
                P.titik(x0 + x, y0, x === n - 1 && f % 2 ? PUTIH : J.warna);
        }
    }

    // --- Memo ---------------------------------------------------------------

    _ekspresi(t) {
        const daftar = [...this.J.ekspresi, ...this._ekspresiTutup];
        let i = 0;
        while (i + 1 < daftar.length && daftar[i + 1][0] <= t)
            i++;
        const [tk, nama] = daftar[i];
        const kini = resolveExpression(nama);
        const lalu = i > 0 ? resolveExpression(daftar[i - 1][1]) : kini;
        // face.js tidak bisa memudarkan ikon ke mata (selama transisi hanya
        // ikon yang digambar, padahal ikonnya sudah 'none'): potong langsung,
        // dengan satu langkah mata terpejam seperti berkedip.
        if (lalu.iconAlpha !== kini.iconAlpha) {
            const params = t - tk < MS_LANGKAH ? { ...kini, iconAlpha: 0, open: 0.06 } : kini;
            return { params, nama, sejak: t - tk };
        }
        return { params: lerpParams(lalu, kini, (t - tk) / 450), nama, sejak: t - tk };
    }

    _wajah(params) {
        const l = WAJAH_L * HALUS, t = WAJAH_T * HALUS;
        const s = new Cairo.ImageSurface(Cairo.Format.ARGB32, l, t);
        const c = new Cairo.Context(s);
        c.scale(HALUS, HALUS);
        drawFace(c, WAJAH_L, WAJAH_T, params);
        c.$dispose();
        s.flush();
        const pb = Gdk.pixbuf_get_from_surface(s, 0, 0, l, t);
        return { px: pb.get_pixels(), baris: pb.get_rowstride() };
    }

    _memo(P, t, f, pulau) {
        const { params, nama, sejak } = this._ekspresi(t);
        const tidur = nama === 'tidur' && sejak > 450;
        const diam = tidur ? POSE_TIDUR : DASAR;
        let aktif = null;
        for (const g of [...this.J.gerak, ...this._gerakTutup]) {
            if (g[0] <= t && t - g[0] < durasi(g[1]))
                aktif = g;
        }
        const p = aktif ? poseEmote(aktif[1], t - aktif[0], diam) : { ...diam };

        let skala = this.M, x = this.mx, y = this.my;
        if (pulau < 1) {
            // Memo ikut membesar/mengecil bersama island, tetap di tengahnya;
            // tidak digambar selagi island terlalu pendek untuk matanya.
            const tinggiIsland = this._bentukIsland(pulau).t;
            if (tinggiIsland < 9)
                return;
            skala = 1 + (this.M - 1) * EASE.out(pulau);
            y = Math.min(this.my, Math.round(tinggiIsland * 0.45));
        } else if (!aktif) {
            // Mengambang naik-turun satu petak; saat tidur lebih pelan.
            y += tidur ? Math.floor(f / 12) % 2 : -(Math.floor(f / 8) % 2);
        }

        // Tiap petak di sekitar Memo dipetakan balik (putar, skala) ke wajah,
        // seperti sprite diputar di konsol lama.
        const { px, baris } = this._wajah(params);
        // Geser diredam (seperti amplitudo island): Memo sebesar ini yang
        // melambung penuh saat berguling akan keluar dari tepi atas layar.
        const amp = 0.6;
        const cx = Math.round(x + p.ox * WAJAH_L * skala * amp), cy = Math.round(y + p.oy * WAJAH_T * skala * amp);
        const a = Math.round(p.rz / 10) * 10 * Math.PI / 180;
        const cos = Math.cos(a), sin = Math.sin(a);
        const kx = Math.max(1, Math.round(p.sx * WAJAH_L * skala)) / WAJAH_L;
        const ky = Math.max(1, Math.round(p.sy * WAJAH_T * skala)) / WAJAH_T;
        const R = Math.ceil(Math.hypot(WAJAH_L * kx, WAJAH_T * ky) / 2) + 1;
        // Kecerahan LED seragam (rumus alpha face.js), supaya tepi LED yang
        // kebetulan tercuplik di piksel antialias tidak lebih gelap.
        const terang = 0.72 + 0.28 * params.glow;
        const d = P.data;
        for (let dy = -R; dy < R; dy++) {
            for (let dx = -R; dx < R; dx++) {
                const X = cx + dx, Y = cy + dy;
                if (X < 0 || Y < 0 || X >= P.l || Y >= P.t)
                    continue;
                const rx = dx + 0.5, ry = dy + 0.5;
                const u = (rx * cos + ry * sin) / kx + WAJAH_L / 2;
                const v = (-rx * sin + ry * cos) / ky + WAJAH_T / 2;
                if (u < 0 || v < 0 || u >= WAJAH_L || v >= WAJAH_T)
                    continue;
                const j = Math.floor(v * HALUS) * baris + Math.floor(u * HALUS) * 4;
                if (px[j + 3] < 128)
                    continue;
                const i = (Y * P.l + X) * 4;
                for (let c = 0; c < 3; c++)
                    d[i + c] = Math.round(px[j + c] * terang + d[i + c] * (1 - terang));
            }
        }
    }

    // --- Teks ---------------------------------------------------------------

    _teks(cr, t, f) {
        const J = this.J;
        const { lebar, tinggi, S } = this;
        const uJ = this.uJudul, uS = this.uSub, uK = this.uKecil;
        const tengah = (teks, u) => Math.round((lebar - lebarTeks(teks, u)) / 2);

        // Judul: mesin ketik dua huruf per langkah, kursor berkedip di akhir.
        const tJudul = 1000;
        const kJ = langkahDari(t - tJudul);
        if (kJ < 0)
            return;
        const huruf = [...J.judul];
        const jumlah = Math.min(huruf.length, (kJ + 1) * 2);
        const yJ = Math.round(tinggi * 0.6);
        const xJ = tengah(J.judul, uJ);
        tulisTeks(cr, J.judul, xJ + uJ, yJ + uJ, uJ, [...redup(J.warna, J.bayangan), 1], { jumlah });
        tulisTeks(cr, J.judul, xJ, yJ, uJ, [...PUTIH, 1], { jumlah });
        const akhirJ = Math.ceil(huruf.length / 2) - 1;
        if (jumlah < huruf.length || (kJ - akhirJ < 10 && kJ % 4 < 2)) {
            const xk = xJ + lebarTeks(huruf.slice(0, jumlah).join(''), uJ) + uJ;
            cr.setSourceRGB(...J.warna.map(v => v / 255));
            cr.rectangle(xk, yJ, 5 * uJ, 7 * uJ);
            cr.fill();
        }

        // Anak judul & info: tiga huruf per langkah sesudah judul selesai.
        const kS = kJ - akhirJ - 3;
        const yS = yJ + 9 * uJ + 2 * uS;
        if (kS >= 0)
            tulisTeks(cr, J.sub, tengah(J.sub, uS), yS, uS, [...TEKS_SUB, 1], { jumlah: (kS + 1) * 3 });
        if (J.info && kS >= 4)
            tulisTeks(cr, J.info, tengah(J.info, uS), (this.yBatang - 1) * S, uS,
                [...campur(J.warna, PUTIH, 0.25), 1], { jumlah: (kS - 3) * 3 });

        // Petunjuk berkedip dua kali lalu diam.
        const kP = kS - 6;
        if (kP >= 0 && (kP >= 4 || kP % 2 === 0)) {
            const yP = (this.yBatang + 3) * S + (J.info ? TINGGI_BARIS * uS - 2 * S : 0);
            tulisTeks(cr, J.petunjuk, tengah(J.petunjuk, uK), yP, uK, [...campur(J.dasar[1], PUTIH, 0.45), 1]);
        }
    }

    // --- Pembuka & penutup --------------------------------------------------

    // Bentuk island pada kemajuan p (0 = island, 1 = layar penuh), dalam
    // petak: lebar, tinggi, jari-jari sudut bawah. Lebar mendahului tinggi,
    // sudut membulat besar di tengah jalan seperti Dynamic Island.
    _bentukIsland(p) {
        const S = this.S;
        p = batas(p, 0, 1);
        const l0 = Math.round(ISLAND.lebar / S), t0 = Math.max(2, Math.round(ISLAND.tinggi / S));
        const r0 = Math.max(1, Math.round(ISLAND.sudut / S));
        const l = Math.round(l0 + (this.kol - l0) * EASE.out(Math.min(1, p * 1.25)));
        const t = Math.round(t0 + (this.bar - t0) * EASE.inOut(p));
        const r = Math.round((r0 + (Math.min(l, t) * 0.3 - r0) * Math.sin(Math.PI * p)) * (1 - p ** 4));
        return { l, t, r };
    }

    _island(cr, p) {
        const { l, t, r } = this._bentukIsland(p);
        const L = this.lapis;
        L.isi(HITAM, 0);
        const x0 = Math.round((this.kol - l) / 2);
        for (let y = 0; y < t; y++) {
            const dy = y - (t - r) + 0.5;
            const sisip = r > 0 && dy > 0 ? Math.round(r - Math.sqrt(Math.max(0, r * r - dy * dy))) : 0;
            L.kotak(x0 + sisip, y, l - 2 * sisip, 1, HITAM);
        }
        this._tempel(cr);
        cr.save();
        cr.setOperator(Cairo.Operator.DEST_IN);
        tempelPetak(cr, L.keSurface(), this.S);
        cr.restore();
    }

    _iris(cr, k) {
        const { mx, my, kol, bar } = this;
        const R0 = Math.hypot(Math.max(mx, kol - mx), Math.max(my, bar - my)) + 1;
        // Cepat menyempit, berhenti sebentar di sekeliling Memo, lalu tutup.
        const m = this.mataL;
        const R = [R0, R0 * 0.72, R0 * 0.48, R0 * 0.32, m * 1.9, m * 1.45, m * 1.28, m * 1.24, m * 1.24,
            m * 1.24, m * 0.57, 0][k] ?? 0;
        const L = this.lapis;
        L.isi(HITAM);
        if (R > 0) {
            for (let dy = -Math.floor(R); dy <= R; dy++) {
                const dx = Math.floor(Math.sqrt(Math.max(0, (R + 0.5) ** 2 - dy * dy)));
                L.kotak(mx - dx, my + dy, 2 * dx + 1, 1, HITAM, 0);
            }
        }
        this._tempel(cr);
        tempelPetak(cr, L.keSurface(), this.S);
    }

    // Layar TV tabung padam: gambar dipepatkan jadi pita makin tipis, lalu
    // garis, lalu titik lembut yang padam. Dipakai restart & shutdown — tenang,
    // tanpa glitch.
    _crt(cr, k) {
        const { S, kol, bar, lebar, tinggi } = this;
        cr.setSourceRGB(0, 0, 0);
        cr.paint();
        const cy = Math.floor(bar / 2);
        const L = this.lapis;
        if (k < 4) {
            // Gambar dipepatkan jadi pita, makin putih.
            const hb = Math.max(2, Math.round(bar * [0.5, 0.22, 0.07, 0.02][k]));
            const y0 = cy - Math.floor(hb / 2);
            cr.save();
            cr.rectangle(0, y0 * S, lebar, hb * S);
            cr.clip();
            cr.translate(0, y0 * S);
            cr.scale(1, hb * S / tinggi);
            this._tempel(cr);
            cr.restore();
            const putih = [0.06, 0.2, 0.45, 0.75][k];
            L.isi(HITAM, 0);
            for (let y = y0; y < y0 + hb; y++) {
                for (let x = 0; x < kol; x++) {
                    if (ambang(x, y) < putih)
                        L.titik(x, y, PUTIH);
                }
            }
            tempelPetak(cr, L.keSurface(), S);
        } else if (k < 8) {
            // Garis putih menyusut ke tengah, berpendar biru tipis.
            const lb = Math.max(2, Math.round(kol * [1, 0.55, 0.25, 0.08][k - 4]));
            const x0 = Math.round((kol - lb) / 2);
            L.isi(HITAM, 0);
            L.kotak(x0 + 1, cy - 1, lb - 2, 3, [64, 92, 190]);
            L.kotak(x0, cy, lb, 1, PUTIH);
            tempelPetak(cr, L.keSurface(), S);
        } else if (k < 11) {
            // Titik lembut terakhir, lalu padam.
            const w = k === 10 ? [0.45, 0.47, 0.6] : [1, 1, 1];
            const r = k === 8 ? 1 : 0;
            cr.setSourceRGB(...w);
            cr.arc((Math.round(kol / 2) + 0.5) * S, (cy + 0.5) * S, (r + 0.6) * S, 0, 2 * Math.PI);
            cr.fill();
        }
    }

    _larut(cr, k) {
        const { kol, bar, mx, my } = this;
        const p = (k + 1) / LANGKAH_TUTUP.larut;
        this._tempel(cr);
        const L = this.lapis;
        L.isi(HITAM, 0);
        for (let y = 0; y < bar; y++) {
            for (let x = 0; x < kol; x++) {
                // Mata Memo yang terakhir padam.
                const mata = Math.abs(x - mx) < this.mataL + 3 && Math.abs(y - my) < this.mataT + 3;
                if ((mata ? p >= 0.9 : true) && BAYER8[((y & 7) << 3) | (x & 7)] / 64 < p)
                    L.titik(x, y, HITAM);
            }
        }
        tempelPetak(cr, L.keSurface(), this.S);
    }
}
