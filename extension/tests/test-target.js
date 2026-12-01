import { bacaTarget, gantiHari, hapusTugas, MAKS_PANJANG_TUGAS, tandaiTugas, tambahTugas, targetKosong } from '../targetPola.js';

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
const melempar = fn => {
    try {
        fn();
        return false;
    } catch {
        return true;
    }
};

const hari = '2026-10-23';
let data = targetKosong(hari);
cek('target baru kosong pada hari ini', data.tanggal === hari && data.tugas.length === 0);
data = tambahTugas(data, '  Belajar GJS  ', 'a');
cek('tugas dipangkas spasi dan belum selesai', data.tugas[0].teks === 'Belajar GJS' && !data.tugas[0].selesai);
const selesai = tandaiTugas(data, 'a', true);
cek('menandai selesai tidak mengubah data lama', selesai.tugas[0].selesai && !data.tugas[0].selesai);
const belum = tandaiTugas(selesai, 'a', false);
cek('tugas bisa ditandai belum selesai lagi', !belum.tugas[0].selesai);
cek('tugas bisa dihapus', hapusTugas(data, 'a').tugas.length === 0);
cek('baca JSON null membuat daftar kosong', bacaTarget(null, hari).tanggal === hari);
cek('JSON cacat melempar error', melempar(() => bacaTarget('{cacat', hari)));
cek('tanggal invalid ditolak', melempar(() => targetKosong('2026-02-30')));
cek('format tanggal invalid ditolak', melempar(() => targetKosong('23-10-2026')));
cek('tugas kosong ditolak', melempar(() => tambahTugas(data, '  ', 'b')));
cek('tugas terlalu panjang ditolak', melempar(() => tambahTugas(data, 'x'.repeat(MAKS_PANJANG_TUGAS + 1), 'b')));
cek('id ganda ditolak', melempar(() => tambahTugas(data, 'Tugas lain', 'a')));
cek('perubahan id yang tidak ada ditolak', melempar(() => tandaiTugas(data, 'x', true)));
cek('data JSON schema cacat ditolak', melempar(() => bacaTarget('{"tanggal":"2026-10-23","tugas":[{}]}', hari)));
cek('hari yang sama tidak mengubah daftar', JSON.stringify(gantiHari(data, hari)) === JSON.stringify(data));
const hariBaru = gantiHari(tambahTugas(selesai, 'Belum selesai', 'b'), '2026-10-24');
cek('hari baru mempertahankan tugas terbuka saja', hariBaru.tanggal === '2026-10-24'
    && hariBaru.tugas.length === 1 && hariBaru.tugas[0].id === 'b' && !hariBaru.tugas[0].selesai);
cek('hari baru lewat beberapa hari tetap membawa tugas', bacaTarget(JSON.stringify(data), '2026-10-27').tugas.length === 1);
cek('jam sistem mundur tidak menghapus tugas', gantiHari(data, '2026-10-22').tanggal === hari);
cek('hapus id yang tidak ada ditolak', melempar(() => hapusTugas(data, 'x')));

print(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal)
    throw new Error(`${gagal} tes target gagal`);
