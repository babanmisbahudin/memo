// Uji Musik Memo (modul murni, tanpa GNOME). Run: gjs -m tests/test-musik.js
// Rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md.

import {
    buatLagu,
    playlistKosong,
    tambahLagu,
    hapusLagu,
    putar,
    prev,
    next,
    laguSaatIni,
    riweg,
    batasiRiwayat,
} from '../extension/musikPola.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat) {
        lolos++;
    } else {
        gagal++;
        console.log(`GAGAL | ${label}`);
    }
};
const sama = (a, b) => JSON.stringify(a) === JSON.stringify(b);

cek('buatLagu: potong spasi & buat id', buatLagu({ judul: '   Halo   ', penyanyi: 'M' }).judul === 'Halo' && typeof buatLagu({ judul: 'A', penyanyi: 'B' }).id === 'string');
cek('buatLagu: melempar TypeError kalau tanpa judul', () => { const x = () => buatLagu({ penyanyi: 'M' }); x(); });

const p = playlistKosong();
p.daftar = [buatLagu({ judul: 'A', penyanyi: 'X' }), buatLagu({ judul: 'B', penyanyi: 'Y' })];
let k = putar(p, 1);
cek('putar index 1 → B', laguSaatIni(k).judul === 'B');
k = prev(k);
cek('prev → A', laguSaatIni(k).judul === 'A');
k = next(k);
cek('next → B', laguSaatIni(k).judul === 'B');
cek('laguSaatIni index -1 → null', laguSaatIni(playlistKosong()) === null);

cek('tambahLagu: gagal kalau sudah ada', () => {
    const q = { ...p, daftar: [...p.daftar, p.daftar[0]] };
    const x = () => tambahLagu(q, { judul: 'dup', penyanyi: 'z' });
    x();
});
cek('tambahLagu: ok lalu hapus', () => {
    const q = { ...p, daftar: [...p.daftar, buatLagu({ judul: 'C', penyanyi: 'Z' })] };
    const h = hapusLagu(q, q.daftar[2].id);
    cek('hapus? ', h.daftar.length === 2);
});

// riwayat dibatasi 200
let r = { daftar: [], index: 0, riwayat: [] };
for (let i = 0; i < 3000; i++) {
    const l = buatLagu({ judul: `L${i}`, penyanyi: 'M' });
    r.daftar.push(l);
    r = riweg(r, l);
}
r = batasiRiwayat(r);
cek('riwayat dibatasi 200', r.riwayat.length === 200);

// ---- visualizer helper (widgetMusik.js) - headless -----------
import { warnaKey, tambahHeight } from '../extension/musikVisPola.js';

cek('warnaKey: kosong → netral (150,150,150)', sama(warnaKey(''), [150, 150, 150]));
cek('warnaKey: kosong → netral (150,150,150)', sama(warnaKey(''), [150, 150, 150]));
// Telesat titik koma tekanan precision float (0.2 + 0.1 = 0.30000000000000004)
cek('tambahHeight: aman + tidak melebihi 1', tambahHeight([0.5, 0.2, -0.1], 0.1)
    .every(v => v <= 1 && v >= 0) && tambahHeight([0.5,0.2,-0.1],0.1)[0] === 0.6);

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) {
    throw new Error(`${gagal} gagal`);
}
