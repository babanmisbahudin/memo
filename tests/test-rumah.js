// Uji Rumah Memo (modul murni, tanpa GNOME). Run: gjs -m tests/test-rumah.js
// Rujukan: docs/superpowers/specs/2026-10-25-rumah-memo-design.md.

import {
    MODE,
    skorKebutuhan,
    modeTidurSendiri,
    langkahRumah,
    bangunRumah,
    majukanRumah,
    AKTIVITAS,
} from '../extension/hidup/rumah.js';
import { deskripsiAktivitas } from '../extension/hidup/rumah-aktivitas.js';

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

const K = { energi: 0.5, bosan: 0.2, penasaran: 0.5, rindunya: 0.3, lapar: 0, kotoran: 0, pupDalam: 0 };
const S = { sifat: { penasaran: 0.7, malas: 0.5, iseng: 0.4, manja: 0.6 }, umurTahp: 12 };

cek('skorKebutuhan: seluruhnya penuh', skorKebutuhan({ energi: 1, bosan: 1, penasaran: 1, rindunya: 1 }) === 1);
cek('skorKebutuhan: seluruhnya kosong', skorKebutuhan({ energi: 0, bosan: 0, penasaran: 0, rindunya: 0 }) === 0);
cek('skorKebutuhan: setengah', skorKebutuhan({ energi: 0.5, bosan: 0, penasaran: 0.5, rindunya: 0 }) === 0.25);

// stateRM1 = mode RM1 (tidur sendiri aktif), stateRM3 = RM3 (pulang)
const stateRM1 = { mode: MODE.RM1, kebutuhan: { ...K }, sifat: S.sifat, umurTahp: 12 };
const stateRM3 = { mode: MODE.RM3, kebutuhan: { ...K }, sifat: S.sifat, umurTahp: 12 };

// modeTidurSendiri membaca persepsi.jam + state.kebutuhan.energi
cek('modeTidurSendiri: malam (23) → aktif tanpa perintah', modeTidurSendiri(stateRM1, { jam: 23 }));
stateRM1.kebutuhan.energi = 0.7;
cek('modeTidurSendiri: siang energi tinggi (10) → tidak', !modeTidurSendiri(stateRM1, { jam: 10 }));
stateRM1.kebutuhan.energi = 0.3;
cek('modeTidurSendiri: energi rendah (0,3) → aktif', modeTidurSendiri(stateRM1, { jam: 10 }));

// langkahRumah: kalau tidur sendiri → tidurSendiri
cek('langkahRumah: malam → tidurSendiri', langkahRumah(stateRM1, { jam: 23, jendelaBaru: false, jendelaVideo: false, bosan: false, yangDijalani: false }).aktivitas === AKTIVITAS.tidurSendiri);
stateRM1.kebutuhan.energi = 0.8;
stateRM1.kebutuhan.laparnya = 1;
cek('langkahRumah: lapar → makan', langkahRumah(stateRM1, { jam: 10 }).aktivitas === AKTIVITAS.makan);
stateRM1.kebutuhan.laparnya = 0;
stateRM1.kebutuhan.kotoran = 2;
cek('langkahRumah: kotoran ≥ 2 → mandi', langkahRumah(stateRM1, { jam: 10 }).aktivitas === AKTIVITAS.mandi);
stateRM1.kebutuhan.kotoran = 0;
stateRM1.kebutuhan.pupDalam = 1;
cek('langkahRumah: pupDalam → cebok', langkahRumah(stateRM1, { jam: 10 }).aktivitas === AKTIVITAS.cebok);

// bangunRumah: RM1 yang memasuki dari luar / alasan tertentu bisa bangun
cek('bangunRumah: panelBuka dari RM1 → true', bangunRumah(stateRM1, 'panelBuka'));
cek('bangunRumah: kursorDekat dari RM1 → true', bangunRumah(stateRM1, 'kursorDekat'));
cek('bangunRumah: panelBuka dari RM3 → false', !bangunRumah(stateRM3, 'panelBuka'));

// majukanRumah berlanjut saat login, tidak menyentuh RM3
const n = majukanRumah(stateRM1, { dtMs: 3600000, jam: 10 });
cek('majukanRumah: energi turun 1 jam login', n.kebutuhan.energi < stateRM1.kebutuhan.energi);
cek('majukanRumah: RM3 tidak maju', majukanRumah(n, { dtMs: 3600000, jam: 23 }).mode === MODE.RM1);

// deskripsi aktivitas rapi
cek('deskripsiAktivitas(makan) ada teks', deskripsiAktivitas(AKTIVITAS.makan).length > 0);
console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) {
    process.exitCode = 1;
}
