// Latar piksel layar login & layar kunci, satu per bagian hari.
//
//   gjs -m gambar-latar.js <pagi|siang|sore|malam> <keluaran.png> [lebar tinggi]
//
// Adegan "masuk" mesin sambutan (langit gradasi lembut + Memo, tanpa kota/
// bintang/awan) dibekukan tanpa teks. Memo ditaruh di seperempat atas layar:
// jam layar kunci dan kartu sandi GDM mulai di sepertiga tinggi, tepat di
// bawahnya. Malam hari Memo tidur. Bawaan 1920x1080 = layar fisik laptop ini
// (skala 1,25): ditampilkan 1:1 sehingga pecah pikselnya tidak kabur.

import Cairo from 'cairo';
import system from 'system';

import { Layar, MS_LANGKAH } from '../sambutan/layar.js';

// Jam wakil tiap bagian: langitnya sama dengan sambutan pada jam itu.
const JAM = { pagi: 7, siang: 12, sore: 16, malam: 21 };

const [bagian, keluaran, l = '1920', t = '1080'] = ARGV;
if (!(bagian in JAM) || !keluaran) {
    printerr('pakai: gjs -m gambar-latar.js <pagi|siang|sore|malam> <keluaran.png> [lebar tinggi]');
    system.exit(2);
}
const lebar = Number(l), tinggi = Number(t);
const malam = bagian === 'malam';
const T = 3000; // ms sejak tampil: adegan sudah menyala penuh
const layar = new Layar('masuk', {
    lebar, tinggi, tinggiMemo: 0.22,
    waktu: { jam: JAM[bagian], menit: 0, hari: 0, tanggal: 19, bulan: 10 },
});
layar.J = {
    ...layar.J, judul: ' ', sub: ' ', petunjuk: ' ', info: ' ', lama: 1e9,
    // Malam: satu z kecil baru keluar (z besar akan terpotong tepi atas).
    ekspresi: [[0, malam ? 'tidur' : 'netral']], gerak: [], efek: malam ? [['z', T - 6 * MS_LANGKAH]] : [],
};

const s = new Cairo.ImageSurface(Cairo.Format.ARGB32, lebar, tinggi);
const cr = new Cairo.Context(s);
layar.gambar(cr, T);
cr.$dispose();
s.writeToPNG(keluaran);
