// Uji koin (modul murni). Run: gjs -m tests/test-koin.js
import { KOIN_HABIT, KOIN_LANGKAH, KOIN_RAWAT, KOIN_TUGAS, belanja, catatHabit, kosongData, selesaikanCeklis, selesaikanLangkah,
    upahRawat, tambahCeklis, tambahHabit, tambahJourney } from '../extension/habitPola.js';

let gagal = 0, lolos = 0;
const cek = (label, syarat) => {
    if (syarat) lolos++;
    else { gagal++; print(`GAGAL | ${label}`); }
};
const H = '2026-12-08';
let d = tambahCeklis(kosongData(), 'c1', 'cuci piring', H);
d = selesaikanCeklis(d, 'c1');
cek('tugas hari ini selesai memberi koin', d.koin === KOIN_TUGAS && KOIN_TUGAS > 0);
d = selesaikanCeklis(selesaikanCeklis(d, 'c1', false), 'c1');
cek('batal lalu selesai lagi tidak dibayar ulang (tugas)', d.koin === KOIN_TUGAS);

let h = catatHabit(tambahHabit(kosongData(), 'h1', 'olahraga'), 'h1', H);
h = catatHabit(catatHabit(h, 'h1', H, false), 'h1', H);
cek('batal lalu selesai lagi tidak dibayar ulang (kebiasaan)', h.koin === KOIN_HABIT);

let j = tambahJourney(kosongData(), 'j1', 'belajar', '', null, ['satu']);
j = selesaikanLangkah(j, 'j1', 'j1-1');
j = selesaikanLangkah(selesaikanLangkah(j, 'j1', 'j1-1', false), 'j1', 'j1-1');
cek('batal lalu selesai lagi tidak dibayar ulang (langkah)', j.koin === KOIN_LANGKAH);

let t = tambahCeklis(tambahJourney(kosongData(), 'j1', 'belajar', '', null, ['satu']), 'c1', 'satu', H,
    { journeyId: 'j1', langkahId: 'j1-1' });
cek('tugas tertaut journey tidak dibayar dobel', selesaikanCeklis(t, 'c1').koin === KOIN_LANGKAH);

for (const jenis of ['kotoran', 'cebok', 'mandi', 'makan', 'obat'])
    cek(`merawat memberi koin (${jenis})`, upahRawat(kosongData(), jenis).koin === KOIN_RAWAT[jenis] && KOIN_RAWAT[jenis] > 0);
cek('jenis rawat tak dikenal tidak dibayar', upahRawat(kosongData(), 'x').koin === 0);

cek('belanja memotong koin', belanja({ ...kosongData(), koin: 50 }, 30).koin === 20);
cek('koin kurang: tidak bisa belanja', belanja({ ...kosongData(), koin: 10 }, 30) === null);

print(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) imports.system.exit(1);
