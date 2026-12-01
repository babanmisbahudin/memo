// Jalankan: gjs -m extension/tests/test-pemakaian.js   (atau: node extension/tests/test-pemakaian.js)
import { formatAngka, tinggiBatang, namaHari, urai, puncakToken } from '../pemakaianPola.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat) {
        lolos++;
    } else {
        gagal++;
        console.log(`GAGAL: ${label}`);
    }
};

cek('angka kecil apa adanya', formatAngka(42) === '42');
cek('ribuan memakai koma desimal', formatAngka(1234) === '1,2 rb');
cek('jutaan', formatAngka(2500000) === '2,5 jt');
cek('bukan angka jadi 0', formatAngka(undefined) === '0' && formatAngka('x') === '0');

cek('batang nol bila tak ada data', tinggiBatang(0, 100, 96) === 0 && tinggiBatang(5, 0, 96) === 0);
cek('batang penuh = tinggi grafik', tinggiBatang(100, 100, 96) === 96);
cek('nilai kecil tetap satu blok', tinggiBatang(1, 1000, 96) === 4);
cek('tinggi kelipatan blok', tinggiBatang(37, 100, 96) % 4 === 0);
cek('tidak melewati tinggi grafik', tinggiBatang(500, 100, 96) === 96);

cek('nama hari 2026-10-28 = Rab', namaHari('2026-10-28') === 'Rab');
cek('nama hari 2026-10-25 = Min', namaHari('2026-10-25') === 'Min');
cek('tanggal rusak jadi ?', namaHari('bukan-tanggal') === '?' && namaHari('') === '?');

const sah = JSON.stringify({ hari_ini: { panggilan: 1 }, tujuh_hari: [{}], total: { panggilan: 1 } });
cek('JSON sah terbaca', urai(sah)?.hari_ini.panggilan === 1);
cek('null/kosong/rusak -> null', urai(null) === null && urai('') === null && urai('{bukan json') === null);
cek('bentuk tak dikenal -> null', urai('{"a":1}') === null);

cek('puncak = total token terbesar', puncakToken([{ token_masuk: 10, token_keluar: 5 }, { token_masuk: 3, token_keluar: 20 }]) === 23);
cek('puncak kosong = 0', puncakToken([]) === 0 && puncakToken([{}]) === 0);

console.log(`${lolos} lolos, ${gagal} gagal`);
if (gagal) throw new Error('ada tes gagal');
