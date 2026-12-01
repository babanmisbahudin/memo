import {
    catatHabit, fokuskanJourney, gridHabit, KOIN_HABIT, KOIN_LANGKAH, kosongData, persenJourney,
    persenMingguan, selesaikanLangkah, statusTenggat, streakHabit, tambahHabit, tambahHari,
    tambahJourney, sahData, bacaData, tulisData, habitJatuhTempo, jamSah,
    namaBerkasAman, mdJourney, mdHabits, mdHarian, mdIcs, csvHabit,
    tambahCeklis, selesaikanCeklis, bawaCeklis, ceklisHari,
    terapkanHarianObsidian, terapkanJourneyObsidian, parseHarianObsidian,
} from '../habitPola.js';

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
        return e instanceof TypeError;
    }
};

const HARI = '2026-11-03';

// tanggal aman dari zona waktu dan pergantian bulan
cek('tambahHari maju', tambahHari('2026-10-31', 1) === '2026-11-01');
cek('tambahHari mundur lintas tahun', tambahHari('2026-01-01', -1) === '2025-12-31');

// data kosong valid, habit baru, catat, koin tidak ganda
let d = kosongData();
cek('data kosong lolos validasi', sahData(d) === d);
d = tambahHabit(d, 'olahraga', 'Olahraga 15 menit');
cek('habit tersimpan', d.habits.length === 1 && d.habits[0].nama === 'Olahraga 15 menit');
cek('id habit ganda ditolak', gagalDengan(() => tambahHabit(d, 'olahraga', 'lain')));
d = catatHabit(d, 'olahraga', HARI, true);
cek('koin bertambah saat selesai', d.koin === KOIN_HABIT);
d = catatHabit(d, 'olahraga', HARI, true);
cek('menandai ulang tidak menambah koin', d.koin === KOIN_HABIT);
d = catatHabit(d, 'olahraga', HARI, false);
cek('batal tidak mengurangi koin', d.koin === KOIN_HABIT);
cek('tanggal ganda tidak sah ditolak', gagalDengan(() => catatHabit(d, 'olahraga', '2026-02-30', true)));

// streak: berturut-turut sampai hari ini, hari ini belum ditandai tetap dihitung
let h = { id: 'x', nama: 'x', hari: {} };
for (const t of ['2026-11-01', '2026-11-02', '2026-11-03']) h.hari[t] = true;
cek('streak 3 hari berturut', streakHabit(h, '2026-11-03') === 3);
cek('streak tetap hidup bila hari ini belum ditandai', streakHabit(h, '2026-11-04') === 3);
h.hari['2026-10-30'] = true;
cek('putus sehari berhenti di hari yang bolong', streakHabit(h, '2026-11-03') === 3);
cek('streak nol bila tidak ada catatan', streakHabit({ hari: {} }, HARI) === 0);

// grid 30 hari: panjang tetap, dari tertua ke hariIni
const g = gridHabit(h, '2026-11-03');
cek('grid 30 hari', g.length === 30);
cek('grid berakhir di hariIni', g[29].tanggal === '2026-11-03' && g[29].selesai === true);
cek('grid mencatat hari terpenuhi', g.filter(x => x.selesai).length === 4);

// persen mingguan: 7 hari terakhir
cek('persen mingguan 4 dari 7', persenMingguan(h, '2026-11-03') === Math.round(4 / 7 * 100));

// journey: fokus tunggal, langkah, koin, persen
d = tambahJourney(d, 'onlineshop', 'Rilis onlineshop', 'untuk pelanggan', '2026-11-26', ['Pembayaran', 'Halaman produk']);
d = tambahJourney(d, 'sertifikasi', 'Lulus sertifikasi', '', null, ['Belajar']);
cek('journey tersimpan', d.journeys.length === 2 && d.journeys[0].langkah.length === 2);
cek('persen awal 0', persenJourney(d.journeys[0]) === 0);
d = fokuskanJourney(d, 'onlineshop');
d = fokuskanJourney(d, 'sertifikasi');
cek('hanya satu journey fokus', d.journeys.filter(j => j.fokus).length === 1 && d.journeys[1].fokus === true);
cek('fokus journey tidak ada ditolak', gagalDengan(() => fokuskanJourney(d, 'tidakada')));

d = selesaikanLangkah(d, 'onlineshop', 'onlineshop-1', true);
cek('koin langkah bertambah', d.koin === KOIN_HABIT + KOIN_LANGKAH);
d = selesaikanLangkah(d, 'onlineshop', 'onlineshop-1', true);
cek('langkah yang sama tidak menambah koin lagi', d.koin === KOIN_HABIT + KOIN_LANGKAH);
cek('persen setelah satu dari dua langkah', persenJourney(d.journeys[0]) === 50);

// status tenggat: di depan / terlewat / tanpa tenggat
const j = d.journeys[0];
const sk = statusTenggat(j, '2026-11-03');
cek('sisa hari ke tenggat', sk.sisaHari === 23 && sk.terlewat === false);
cek('tenggat terlewat terdeteksi', statusTenggat(j, '2026-11-30').terlewat === true);
cek('tanpa tenggat tidak dinilai', statusTenggat(d.journeys[1], HARI) === null);

// validasi: data rusak ditolak
cek('data bukan objek ditolak', gagalDengan(() => sahData(null)));
cek('dua journey fokus ditolak', gagalDengan(() => sahData({ ...d, journeys: [{ ...d.journeys[0], fokus: true }, { ...d.journeys[1], fokus: true }] })));

// serialisasi: pulang-pergi lewat teks, teks kosong = data kosong, teks rusak ditolak
const teks = tulisData(d);
cek('pulang-pergi serialisasi utuh', JSON.stringify(bacaData(teks)) === JSON.stringify(d));
cek('teks kosong jadi data kosong', JSON.stringify(bacaData('')) === JSON.stringify(kosongData()));
cek('teks rusak ditolak', (() => { try { bacaData('{bukan json'); return false; } catch { return true; } })());

// pengingat: jam lewat, belum selesai hari ini, belum pernah diingatkan
let pg = tambahHabit(kosongData(), 'olahraga', 'Olahraga', '07:00');
pg = tambahHabit(pg, 'baca', 'Baca', '20:00');
cek('jam sah', jamSah('07:00') && !jamSah('7:00') && !jamSah('25:00'));
cek('belum waktunya tidak diingatkan', habitJatuhTempo(pg, '2026-11-03', '06:59').length === 0);
cek('jam lewat diingatkan', habitJatuhTempo(pg, '2026-11-03', '07:00').map(h => h.id).join() === 'olahraga');
const sudahPg = new Set(['olahraga|2026-11-03']);
cek('sudah diingatkan tidak diulang', habitJatuhTempo(pg, '2026-11-03', '07:30', sudahPg).length === 0);
cek('sudah selesai hari ini tidak diingatkan', habitJatuhTempo(catatHabit(pg, 'olahraga', '2026-11-03', true), '2026-11-03', '07:30').length === 0);
cek('jam tidak sah ditolak', gagalDengan(() => habitJatuhTempo(pg, '2026-11-03', 'malam')));

// penyambung Obsidian: nama berkas aman, dan markdown yang benar
cek('nama berkas buang karakter terlarang', namaBerkasAman('Rilis: onlineshop/v2?') === 'Rilis onlineshop v2');
cek('nama berkas tidak mulai dengan titik', namaBerkasAman('..rahasia') === 'rahasia');
cek('nama berkas kosong jadi cadangan', namaBerkasAman('   ') === 'tanpa-judul');
const jMd = mdJourney(tambahJourney(kosongData(), 'o', 'Rilis onlineshop', 'untuk pelanggan', '2026-11-26', ['Pembayaran'])
    .journeys[0], '2026-11-03');
cek('md journey punya judul dan langkah', jMd.startsWith('# Rilis onlineshop') && jMd.includes('- [ ] Pembayaran'));
cek('md journey punya status tenggat', jMd.includes('Status: 23 hari lagi'));
const mdH = mdHabits(pg, '2026-11-03');
cek('md habits berupa tabel', mdH.includes('| Olahraga | 07:00 |') && mdH.includes('| --- |'));
cek('md harian memakai checkbox', mdHarian(catatHabit(pg, 'olahraga', '2026-11-03', true), '2026-11-03').includes('- [x] Olahraga'));

// ekspor .ics: journey bertenggat jadi acara seharian, habit berjam jadi acara harian
let ek = tambahJourney(kosongData(), 'o', 'Rilis, onlineshop', '', '2026-11-26', []);
ek = tambahHabit(ek, 'h', 'Olahraga', '07:00');
const ics = mdIcs(ek, '2026-11-03', '20261103T000000Z');
cek('ics berbentuk kalender', ics.startsWith('BEGIN:VCALENDAR') && ics.trimEnd().endsWith('END:VCALENDAR'));
cek('ics tenggat seharian', ics.includes('DTSTART;VALUE=DATE:20261126'));
cek('ics koma diloloskan', ics.includes('SUMMARY:Tenggat: Rilis\\, onlineshop'));
cek('ics habit berulang harian jam tepat', ics.includes('DTSTART:20261103T070000') && ics.includes('RRULE:FREQ=DAILY'));
cek('ics pakai CRLF', ics.includes('\r\n'));

// CSV: escape koma dan kutip, urut tanggal
let ck = tambahHabit(kosongData(), 'a', 'Baca, 10 hal "buku"', '20:00');
ck = catatHabit(ck, 'a', '2026-11-02', true);
ck = catatHabit(ck, 'a', '2026-11-03', false);
const csv = csvHabit(ck).split('\n');
cek('csv header', csv[0] === 'tanggal,kebiasaan,jam,selesai');
cek('csv escape koma dan kutip', csv[1] === '2026-11-02,"Baca, 10 hal ""buku""",20:00,ya');
cek('csv urut tanggal', csv[2].startsWith('2026-11-03') && csv[2].endsWith(',tidak'));

// ceklis: tautan ke langkah journey, bawa tugas belum selesai ke hari berikutnya
let cl = tambahJourney(kosongData(), 'o', 'Rilis onlineshop', '', null, ['Pembayaran']);
cl = tambahCeklis(cl, 'c1', 'Kerjakan pembayaran', '2026-11-03', { journeyId: 'o', langkahId: 'o-1' });
cl = tambahCeklis(cl, 'c2', 'Balas email', '2026-11-03', null);
cek('ceklis hari ini terdaftar', ceklisHari(cl, '2026-11-03').length === 2);
cl = selesaikanCeklis(cl, 'c1', true);
cek('menyelesaikan ceklis tertaut menandai langkah', cl.journeys[0].langkah[0].selesai === true);
cek('koin langkah dari ceklis tertaut', cl.koin === KOIN_LANGKAH);
cl = selesaikanCeklis(cl, 'c1', true);
cek('ceklis tertaut tidak menambah koin dua kali', cl.koin === KOIN_LANGKAH);
const besok = bawaCeklis(cl, '2026-11-04');
cek('tugas belum selesai dibawa ke hari berikutnya', ceklisHari(besok, '2026-11-04').map(c => c.id).join() === 'c2');
cek('tugas selesai tidak dibawa', ceklisHari(besok, '2026-11-03').length === 1);
cek('tambah ceklis dengan id ganda ditolak', gagalDengan(() => tambahCeklis(cl, 'c2', 'x', '2026-11-03')));
cek('ceklis kosong ditolak', gagalDengan(() => tambahCeklis(cl, 'c9', '  ', '2026-11-03')));
cek('data lama tanpa ceklis dinormalkan', bacaData(JSON.stringify({ versi: 1, koin: 0, habits: [], journeys: [] })).ceklis.length === 0);
cek('ceklis rusak ditolak', gagalDengan(() => sahData({ ...cl, ceklis: [{ id: 'x' }] })));

// sinkron Obsidian dua arah: centang dari catatan diterapkan ke data
let so = tambahHabit(kosongData(), 'o', 'Olahraga', '07:00');
so = tambahJourney(so, 'j', 'Rilis', '', null, ['Pembayaran', 'Halaman produk']);
const teksHarian = '# 2026-11-03\n\n## Kebiasaan hari ini\n- [x] Olahraga\n\n## Catatan saya\n- [x] ini bukan kebiasaan\n';
const harianBaru = terapkanHarianObsidian(so, '2026-11-03', teksHarian);
cek('centang di Obsidian menandai kebiasaan', harianBaru.habits[0].hari['2026-11-03'] === true);
cek('centang di luar bagian kebiasaan diabaikan', Object.keys(parseHarianObsidian(teksHarian)).join() === 'Olahraga');
cek('koin dari centang Obsidian dihitung sekali', harianBaru.koin === KOIN_HABIT);
const teksJourney = '# Rilis\n\n- [x] Pembayaran\n- [ ] Halaman produk\n';
const jBaru = terapkanJourneyObsidian(so, 'j', teksJourney);
cek('centang langkah di Obsidian diterapkan', jBaru.journeys[0].langkah[0].selesai === true && jBaru.journeys[0].langkah[1].selesai === false);
cek('langkah yang tidak dikenal diabaikan', terapkanJourneyObsidian(so, 'j', '- [x] tidak ada').journeys[0].langkah.every(l => !l.selesai));
cek('centang hilang dari Obsidian membatalkan', terapkanHarianObsidian(harianBaru, '2026-11-03', '## Kebiasaan hari ini\n- [ ] Olahraga\n').habits[0].hari['2026-11-03'] === false);

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal)
    process.exit(1);
