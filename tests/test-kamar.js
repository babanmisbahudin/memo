// Uji kegiatan Memo di kamar (modul murni). Run: gjs -m tests/test-kamar.js
import { LAMA_ADEGAN, RUTE_RAWAT, TEMPAT, adeganKamar, jalan } from '../extension/hidup/diKamar.js';

let gagal = 0, lolos = 0;
const cek = (label, syarat) => {
    if (syarat) lolos++;
    else { gagal++; print(`GAGAL | ${label}`); }
};
const L = 780;
const sehat = { lapar: 0.1, kotor: 0.1, kotoran: 0, tidur: false, sakit: false };
const urut = Array.from({ length: 12 }, (_, i) => adeganKamar(i * LAMA_ADEGAN + 6, L, sehat));

cek('kegiatan berganti-ganti', new Set(urut.map(a => a.nama)).size >= 5);
cek('tidak ada kegiatan sama berurutan', urut.every((a, i) => !i || a.nama !== urut[i - 1].nama));
cek('selalu di dalam kamar', Array.from({ length: 600 }, (_, i) => adeganKamar(i / 4, L, sehat))
    .every(a => a.x > 0 && a.x < L && a.naik >= 0));
let x = 100, langkah = 0, aman = true;
while (x !== 600 && langkah++ < 100) {
    const r = jalan(x, 600, 1 / 12);
    aman &&= r.x > x && r.x - x < 40;
    x = r.x;
}
cek('berjalan pelan sampai tujuan (tanpa lompat posisi)', aman && x === 600 && jalan(600, 600, 0.1).sampai);
cek('jalan ke kiri juga', jalan(600, 100, 0.1).x < 600);
cek('makan: ambil di kulkas lalu ke meja', RUTE_RAWAT.makan.join() === 'kulkas,meja');
cek('mandi ke bak, cebok ke wc, tidur ke kasur', RUTE_RAWAT.mandi[0] === 'bak' && RUTE_RAWAT.cebok[0] === 'wc' && RUTE_RAWAT.tidur[0] === 'kasur');
cek('semua tujuan rute ada di kamar', Object.values(RUTE_RAWAT).flat().every(n => TEMPAT[n] > 0 && TEMPAT[n] < 1));
cek('Memo memang berpindah', Math.max(...urut.map(a => a.x)) - Math.min(...urut.map(a => a.x)) > L * 0.3);
const tidur = adeganKamar(100, L, { ...sehat, tidur: true });
cek('tidur di kasur', tidur.nama === 'tidur' && tidur.naik > 0 && tidur.ekspresi === 'tidur' && tidur.x === L * TEMPAT.kasur);
cek('sakit berbaring', adeganKamar(100, L, { ...sehat, sakit: true }).nama === 'sakit');
const lapar = Array.from({ length: 6 }, (_, i) => adeganKamar(i * LAMA_ADEGAN + 6, L, { ...sehat, lapar: 0.8 }));
cek('lapar sering ditunjukkan', lapar.filter(a => a.nama === 'lapar').length >= 3);
cek('ada kotoran: Memo mengeluh', Array.from({ length: 6 }, (_, i) => adeganKamar(i * LAMA_ADEGAN + 6, L, { ...sehat, kotoran: 2 }))
    .some(a => a.nama === 'jijik'));
cek('tiap adegan punya kalimat', [...urut, tidur, ...lapar].every(a => a.teks.length > 0));

print(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) imports.system.exit(1);
