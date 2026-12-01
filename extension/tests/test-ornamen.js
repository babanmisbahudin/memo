import { sudutJam, kisiKalender, papanKebiasaan } from '../hidup/ornamenRumah.js';
import { tambahHabit, catatHabit, kosongData } from '../habitPola.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat)
        lolos++;
    else {
        gagal++;
        console.log(`GAGAL: ${label}`);
    }
};
const gagalDengan = (fn) => {
    try {
        fn();
        return false;
    } catch (e) {
        return e instanceof RangeError;
    }
};

// sudut jarum: 16:24 -> jam 132°, menit 144°
const s = sudutJam(16, 24);
cek('jam 16:24 -> sudut jam 132 derajat', Math.abs(s.jam - 132) < 1e-9);
cek('menit 24 -> sudut menit 144 derajat', Math.abs(s.menit - 144) < 1e-9);
cek('jam 12:00 -> 0 derajat', sudutJam(12, 0).jam === 0);
cek('jam 00:00 -> 0 derajat', sudutJam(0, 0).jam === 0);
cek('jam tidak sah ditolak', gagalDengan(() => sudutJam(24, 0)));
cek('menit tidak sah ditolak', gagalDengan(() => sudutJam(10, 60)));

// kalender November 2026: 1 Nov adalah Minggu -> di kolom ke-7 (Minggu)
const kisi = kisiKalender(2026, 11, '2026-11-03');
const datar = kisi.flat();
cek('kisi 6 baris x 7 kolom', kisi.length === 6 && kisi.every(b => b.length === 7));
cek('1 Nov di kolom Minggu (indeks 6)', kisi[0][6]?.hari === 1);
cek('sel sebelum tanggal 1 kosong', kisi[0][0] === null && kisi[0][5] === null);
cek('30 hari terisi', datar.filter(x => x).length === 30);
cek('hari ini ditandai', datar.find(x => x && x.ini)?.hari === 3);
cek('hanya satu hari ditandai hari ini', datar.filter(x => x && x.ini).length === 1);
// Februari 2026 (tidak kabisat): 28 hari; dimulai Minggu 1 Feb 2026
cek('Februari 2026 punya 28 hari', kisiKalender(2026, 2).flat().filter(x => x).length === 28);
cek('bulan tidak sah ditolak', gagalDengan(() => kisiKalender(2026, 13)));

// papan kebiasaan: titik sesuai catatan
let d = tambahHabit(kosongData(), 'o', 'Olahraga', '07:00');
d = catatHabit(d, 'o', '2026-11-03', true);
const papan = papanKebiasaan(d.habits, '2026-11-03', 7);
cek('papan satu baris per kebiasaan', papan.length === 1 && papan[0].nama === 'Olahraga');
cek('papan 7 titik, hari ini selesai', papan[0].titik.length === 7 && papan[0].titik[6] === true);

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal)
    process.exit(1);
