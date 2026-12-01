// Uji Petualangan Memo (modul murni). Run: gjs -m extension/tests/test-petualangan.js
import {
    BIOMA, BIOMA_URUT, MUSUH, ITEM_DROP, RINTANGAN,
    biomaPada, pilihMusuh, musuhDiBioma, dropItem,
    petualanganBaru, langkahPetualangan, naikLevel, xpUntukLevel,
    hadiahPetualangan, pulangPetualangan,
} from '../hidup/petualanganPola.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat) { lolos++; } else { gagal++; console.log(`GAGAL: ${label}`); }
};

let benih = 77;
const acak = () => ((benih = (benih * 16807) % 2147483647) - 1) / 2147483646;

// --- Bioma -------------------------------------------------------------------
cek('6 bioma', BIOMA_URUT.length === 6);
cek('bioma jarak 0 = hutan', biomaPada(0) === 'hutan');
cek('bioma jarak 100 = gua', biomaPada(100) === 'gua');
cek('bioma jarak 500 = laut', biomaPada(500) === 'laut');
cek('bioma jarak 1000 = void', biomaPada(1000) === 'void');

// --- Musuh -------------------------------------------------------------------
cek('12 musuh', Object.keys(MUSUH).length === 12);
cek('setiap musuh punya hp, serang, drop, xp', Object.values(MUSUH).every(m =>
    m.hp > 0 && m.serang > 0 && m.xp > 0 && typeof m.drop === 'string'));
const musuhHutan = musuhDiBioma('hutan');
cek('hutan punya musuh', musuhHutan.length >= 2);
const musuhVoid = musuhDiBioma('void');
cek('void punya musuh', musuhVoid.length >= 2);
const m = pilihMusuh('hutan', acak);
cek('pilihMusuh: ada hasil', m !== null && typeof m.nama === 'string');

// --- Item drop ---------------------------------------------------------------
cek('ada item', Object.keys(ITEM_DROP).length > 10);
cek('setiap rarity punya item', ['common', 'uncommon', 'rare', 'epic', 'legendary'].every(r =>
    Object.values(ITEM_DROP).some(i => i.rarity === r)));
// Drop dari musuh common.
let dropCount = 0;
for (let i = 0; i < 100; i++) { if (dropItem('common', acak)) dropCount++; }
cek('dropItem: tidak selalu drop (ada chance)', dropCount > 0 && dropCount < 100);
// Drop dengan bonusLuck tinggi = lebih sering.
let dropLuck = 0;
for (let i = 0; i < 100; i++) { if (dropItem('common', acak, 1.0)) dropLuck++; }
cek('dropItem: bonus luck lebih sering drop', dropLuck >= dropCount);

// --- Petualangan baru --------------------------------------------------------
const stat = { serangan: 20, pertahanan: 10, kecepatan: 15, spesial: 12, hp: 120 };
const pet = petualanganBaru('Budi', stat);
cek('petualangan baru: hp penuh', pet.hpSisa === 120 && pet.hpMaks === 120);
cek('petualangan baru: jarak 0', pet.jarak === 0);
cek('petualangan baru: level 1', pet.level === 1);
cek('petualangan baru: inventaris kosong', pet.inventaris.length === 0);
cek('petualangan baru: belum selesai', !pet.selesai && !pet.mati);

// --- Langkah petualangan -----------------------------------------------------
let state = pet;
for (let i = 0; i < 10; i++) state = langkahPetualangan(state, acak);
cek('10 langkah: jarak naik', state.jarak > 0);
cek('10 langkah: langkah = 10', state.langkah === 10);
cek('10 langkah: ada log', state.log.length === 10);
cek('10 langkah: log punya tipe', state.log.every(l => ['tempur', 'rintangan', 'jalan'].includes(l.tipe)));

// Simulasi lebih panjang.
let panjang = petualanganBaru('Ani', { ...stat, hp: 500, serangan: 50, pertahanan: 30, kecepatan: 30, spesial: 25 });
for (let i = 0; i < 100 && !panjang.selesai; i++) panjang = langkahPetualangan(panjang, acak, 0.3);
cek('100 langkah: jarak jauh', panjang.jarak > 50);
const adaTempur = panjang.log.some(l => l.tipe === 'tempur');
cek('ada encounter tempur', adaTempur);

// --- Level up ----------------------------------------------------------------
cek('xpUntukLevel: naik tiap level', xpUntukLevel(2) > xpUntukLevel(1));
let levelTest = { ...pet, xp: xpUntukLevel(1) + 1 };
levelTest = naikLevel(levelTest);
cek('naikLevel: level naik', levelTest.level === 2);
cek('naikLevel: stat naik', levelTest.stat.hp > stat.hp);

// --- Pulang & hadiah ---------------------------------------------------------
const pulang = pulangPetualangan(panjang);
cek('pulang: selesai', pulang.selesai);
const hadiah = hadiahPetualangan(pulang);
cek('hadiah: ada $MEMO', hadiah.memo > 0);
cek('hadiah: ada jarak', hadiah.jarak > 0);

// Item dari inventaris bisa dijual (punya rarity & nilai).
if (pulang.inventaris.length > 0) {
    const item = pulang.inventaris[0];
    cek('item inventaris: punya rarity', typeof item.rarity === 'string');
    cek('item inventaris: punya nilai jual', item.nilai > 0);
}

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal) throw new Error(`${gagal} gagal`);
