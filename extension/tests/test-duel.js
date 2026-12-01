// Uji Duel Memo (modul murni). Run: gjs -m extension/tests/test-duel.js
import {
    AKSI, EFEK, EQUIP_DATA, SLOT_EQUIP,
    hitungStat, hitungBuffEquip, duelBaru, jalankanRonde, hadiahDuel, pilihAksiAI,
} from '../hidup/duelPola.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat) { lolos++; } else { gagal++; console.log(`GAGAL: ${label}`); }
};

// --- hitungStat --------------------------------------------------------------
const sifat1 = { penasaran: 0.7, malas: 0.3, iseng: 0.8, manja: 0.5 };
const kebutuhan1 = { energi: 0.9, bosan: 0.1, penasaran: 0.5, rindu: 0.2 };
const stat1 = hitungStat(sifat1, kebutuhan1, 0);
cek('stat: serangan > 0', stat1.serangan > 0);
cek('stat: pertahanan > 0', stat1.pertahanan > 0);
cek('stat: kecepatan > 0', stat1.kecepatan > 0);
cek('stat: spesial > 0', stat1.spesial > 0);
cek('stat: hp >= 100', stat1.hp >= 100);

const statBonus = hitungStat(sifat1, kebutuhan1, 1.0);
cek('rarity bonus naikkan stat', statBonus.serangan > stat1.serangan && statBonus.hp > stat1.hp);

const statLemah = hitungStat({ penasaran: 0.1, malas: 0.9, iseng: 0.1, manja: 0.1 }, { energi: 0.1, bosan: 0.9 }, 0);
cek('sifat lemah = stat rendah', statLemah.serangan < stat1.serangan && statLemah.kecepatan < stat1.kecepatan);

// --- duelBaru ----------------------------------------------------------------
const m1 = { nama: 'Budi', stat: stat1 };
const m2 = { nama: 'Ani', stat: hitungStat({ penasaran: 0.5, malas: 0.5, iseng: 0.5, manja: 0.6 }, { energi: 0.7, bosan: 0.3 }, 0) };
const duel = duelBaru(m1, m2);
cek('duel baru: ronde 0', duel.ronde === 0);
cek('duel baru: belum selesai', !duel.selesai);
cek('duel baru: hp penuh', duel.memo1.hpSisa === stat1.hp);
cek('duel baru: log kosong', duel.log.length === 0);

// --- jalankanRonde -----------------------------------------------------------
let benih = 42;
const acak = () => ((benih = (benih * 16807) % 2147483647) - 1) / 2147483646;

const r1 = jalankanRonde(duel, AKSI.serang, AKSI.bertahan, acak);
cek('ronde 1: ronde naik', r1.ronde === 1);
cek('ronde 1: log bertambah', r1.log.length === 1);
cek('ronde 1: hp berubah', r1.memo1.hpSisa <= duel.memo1.hpSisa || r1.memo2.hpSisa <= duel.memo2.hpSisa);
cek('ronde 1: damage > 0', r1.log[0].damage1 > 0 || r1.log[0].damage2 > 0);

const r2 = jalankanRonde(r1, AKSI.spesial, AKSI.serang, acak);
cek('ronde 2: ronde naik', r2.ronde === 2);

const r3 = jalankanRonde(r2, AKSI.bertahan, AKSI.spesial, acak);
cek('ronde 3: selesai', r3.selesai);
cek('ronde 3: pemenang ada', r3.pemenang !== null);

// Duel selesai tidak bisa dilanjutkan.
const r4 = jalankanRonde(r3, AKSI.serang, AKSI.serang, acak);
cek('setelah selesai: tidak berubah', r4.ronde === r3.ronde);

// --- Suit: serang > spesial -------------------------------------------------
// Jalankan banyak duel dengan serang vs spesial, serang harus sering menang damage.
let serangMenang = 0;
for (let i = 0; i < 100; i++) {
    const d = duelBaru(m1, m2);
    const hasil = jalankanRonde(d, AKSI.serang, AKSI.spesial, acak);
    if (hasil.log[0].damage1 > hasil.log[0].damage2) serangMenang++;
}
cek('suit: serang > spesial lebih sering menang damage', serangMenang > 40);

// --- hadiahDuel --------------------------------------------------------------
const hadiah1 = hadiahDuel(1);
cek('hadiah: pemenang dapat lebih', hadiah1.p1 > hadiah1.p2);
const hadiahSeri = hadiahDuel(0);
cek('hadiah: seri sama rata', hadiahSeri.p1 === hadiahSeri.p2);

// --- pilihAksiAI -------------------------------------------------------------
const aksiSet = new Set();
for (let i = 0; i < 100; i++) aksiSet.add(pilihAksiAI(stat1, stat1.hp, 1, acak));
cek('AI: pakai semua aksi', aksiSet.size === 3);

// HP rendah → lebih sering bertahan.
let bertahanCount = 0;
for (let i = 0; i < 200; i++) {
    if (pilihAksiAI(stat1, 10, 2, acak) === AKSI.bertahan) bertahanCount++;
}
cek('AI: HP rendah lebih sering bertahan', bertahanCount > 50);

// --- Equipment & efek --------------------------------------------------------
cek('9 efek spesial', Object.keys(EFEK).length === 9);
cek('3 slot equip', SLOT_EQUIP.length === 3);
cek('equip data ada', Object.keys(EQUIP_DATA).length > 5);

// hitungBuffEquip
const { buff, efekAktif } = hitungBuffEquip(['pedang_petir', 'zirah_naga', 'sayap_garuda']);
cek('equip buff: serangan naik', buff.serangan > 0);
cek('equip buff: pertahanan naik', buff.pertahanan > 0);
cek('equip buff: kecepatan naik', buff.kecepatan > 0);
cek('equip efek: stun + reflect + dodge', efekAktif.includes('stun') && efekAktif.includes('reflect') && efekAktif.includes('dodge'));

// Maks 1 per slot: dua senjata → cuma satu yang masuk.
const { buff: buff2 } = hitungBuffEquip(['pedang_petir', 'tongkat_api']);
cek('equip: 1 per slot', buff2.serangan === EQUIP_DATA.pedang_petir.buff.serangan);

// hitungStat dengan equipment.
const statEquip = hitungStat(sifat1, kebutuhan1, 0, ['pedang_petir']);
cek('stat+equip: serangan lebih tinggi', statEquip.serangan > stat1.serangan);
cek('stat+equip: efekAktif ada stun', statEquip.efekAktif.includes('stun'));

// Duel dengan equipment: efek muncul di log.
const mEquip1 = { nama: 'Budi', stat: hitungStat(sifat1, kebutuhan1, 0, ['pedang_petir']) };
const mEquip2 = { nama: 'Ani', stat: hitungStat({ penasaran: 0.5, malas: 0.5, iseng: 0.5, manja: 0.6 }, { energi: 0.7, bosan: 0.3 }, 0) };
const duelEq = duelBaru(mEquip1, mEquip2);
cek('duel equip: status kosong awal', duelEq.memo1.status.length === 0);
// Simulasi 3 ronde.
let de = duelEq;
for (let i = 0; i < 3 && !de.selesai; i++) {
    de = jalankanRonde(de, AKSI.serang, AKSI.serang, acak);
}
cek('duel equip: selesai', de.selesai);
cek('duel equip: log punya efek field', de.log.every(l => Array.isArray(l.efek)));
// Stun punya chance 20%, jadi dalam banyak duel kadang muncul.
let adaStun = false;
for (let i = 0; i < 50; i++) {
    let d = duelBaru(mEquip1, mEquip2);
    for (let r = 0; r < 3 && !d.selesai; r++) d = jalankanRonde(d, AKSI.serang, AKSI.serang, acak);
    if (d.log.some(l => l.efek.some(e => e.includes('Stun')))) { adaStun = true; break; }
}
cek('duel equip: stun bisa muncul', adaStun);

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) throw new Error(`${gagal} gagal`);
