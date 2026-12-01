// Jalankan: gjs -m extension/tests/test-studio.js
import {
    KATALOG, KATEGORI, RUPA_BAWAAN, WARNA, RARITY, acakRupa, bolehDipilih, geser, harga, rapikanRupa, warnaMataDipakai,
    rarity, warnaRarity, pilihTier, gacha, bonusTelur, rarityRupa,
} from '../hidup/studio.js';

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

cek('semua kategori ada di rupa bawaan', KATEGORI.every(k => k in RUPA_BAWAAN) && Object.keys(RUPA_BAWAAN).length === KATEGORI.length);
for (const k of KATEGORI) {
    const ids = KATALOG[k].map(([id]) => id);
    cek(`${k}: tanpa id ganda`, new Set(ids).size === ids.length);
    cek(`${k}: bawaan gratis`, harga(k, RUPA_BAWAAN[k]) === 0 && ids.includes(RUPA_BAWAAN[k]));
    cek(`${k}: ada pilihan dasar ≥ 2`, KATALOG[k].filter(([, c]) => c === 0).length >= 2);
}
cek('12 warna badan, tiap warna punya warna mata', Object.keys(WARNA).length === 12 &&
    Object.values(WARNA).every(w => /^#[0-9a-f]{6}$/.test(w.badan) && w.mata.length === 3));
cek('item istimewa terkunci tanpa koin', !bolehDipilih('bentuk', 'kucing') && bolehDipilih('bentuk', 'kucing', ['bentuk:kucing']));
cek('item dasar selalu boleh', bolehDipilih('mata', 'bulat') && !bolehDipilih('mata', 'ngawur'));

const lama = rapikanRupa({ warna: 'pink', mata: 'bulat' });
cek('simpanan lama {warna, mata} terbaca, sisanya bawaan', lama.warna === 'pink' && lama.mata === 'bulat' && lama.bentuk === 'pil' &&
    lama.mulut === 'tanpa');
const rusak = rapikanRupa({ bentuk: 'segitiga', warna: 7, pola: 'belang' });
cek('nilai asing -> bawaan', rusak.bentuk === 'pil' && rusak.warna === 'hitam' && rusak.pola === 'belang');

let benih = 9;
const acak = () => ((benih = (benih * 16807) % 2147483647) - 1) / 2147483646;
const banyak = Array.from({ length: 200 }, () => acakRupa(acak));
cek('acak hanya memilih item dasar bila belum ada yang dibuka', banyak.every(r => KATEGORI.every(k => harga(k, r[k]) === 0)));
cek('acak bervariasi', new Set(banyak.map(r => JSON.stringify(r))).size > 100);
cek('acak bisa memilih item yang sudah dibuka', Array.from({ length: 200 }, () => acakRupa(acak, ['bentuk:awan'])).some(r => r.bentuk === 'awan'));
cek('◀ ▶ berputar', geser('bentuk', 'pil', -1) === 'kucing' && geser('bentuk', 'kucing', 1) === 'pil' && geser('mulut', 'tanpa', 1) === 'senyum');
cek('warna mata otomatis ikut badan, pilihan menang', warnaMataDipakai({ warna: 'putih', warnaMata: 'otomatis' })[0] < 0.2 &&
    warnaMataDipakai({ warna: 'putih', warnaMata: 'pink' })[0] === 1);

// --- Rarity -----------------------------------------------------------------
cek('5 tier rarity', Object.keys(RARITY).length === 5);
cek('total bobot = 100', Object.values(RARITY).reduce((s, r) => s + r.bobot, 0) === 100);
cek('rarity: pil = common', rarity('bentuk', 'pil') === 'common');
cek('rarity: awan = rare', rarity('bentuk', 'awan') === 'rare');
cek('rarity: hati = epic', rarity('mata', 'hati') === 'epic');
cek('rarity: tidak ada = common', rarity('bentuk', 'ngawur') === 'common');
cek('warnaRarity: common abu', warnaRarity('common') === '#9aa4b2');
cek('warnaRarity: legendary emas', warnaRarity('legendary') === '#f0b429');
cek('semua item punya rarity valid', KATEGORI.every(k => KATALOG[k].every(([id, , r]) => r in RARITY)));

// pilihTier: distribusi masuk akal (1000 sampel).
const tally = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
for (let i = 0; i < 1000; i++) tally[pilihTier(acak)]++;
cek('pilihTier: common paling banyak', tally.common > tally.uncommon && tally.uncommon > tally.rare);
cek('pilihTier: legendary paling sedikit', tally.legendary <= tally.epic);

// pilihTier bonus: legendary naik dengan bonusLangka.
const tallyBonus = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
for (let i = 0; i < 1000; i++) tallyBonus[pilihTier(acak, 1.0)]++;
cek('pilihTier bonus: rare+ lebih banyak', (tallyBonus.rare + tallyBonus.epic + tallyBonus.legendary) >
    (tally.rare + tally.epic + tally.legendary));

// gacha: menghasilkan item valid.
const g = gacha('bentuk', acak);
cek('gacha: ada hasil', g !== null && typeof g.id === 'string' && typeof g.rarity === 'string');
const banyakGacha = Array.from({ length: 500 }, () => gacha('mata', acak));
cek('gacha: ada variasi tier', new Set(banyakGacha.map(x => x.rarity)).size >= 2);

// bonusTelur: dua induk common = 0, induk langka > 0.
const rupaCommon = { bentuk: 'pil', warna: 'hitam', pola: 'polos', mata: 'kotak', warnaMata: 'otomatis', mulut: 'tanpa', pipi: 'tanpa', kepala: 'bawaan', ekstra: 'tanpa' };
const rupaLangka = { bentuk: 'awan', warna: 'hitam', pola: 'bintang', mata: 'hati', warnaMata: 'otomatis', mulut: 'tanpa', pipi: 'tanpa', kepala: 'mahkota', ekstra: 'sayap' };
cek('bonusTelur: common+common = 0', bonusTelur(rupaCommon, rupaCommon) === 0);
cek('bonusTelur: langka > 0', bonusTelur(rupaLangka, rupaCommon) > 0);
cek('bonusTelur: dua langka > satu langka', bonusTelur(rupaLangka, rupaLangka) > bonusTelur(rupaLangka, rupaCommon));

// rarityRupa: tier tertinggi.
cek('rarityRupa: common semua = common', rarityRupa(rupaCommon) === 'common');
cek('rarityRupa: ada epic = epic', rarityRupa(rupaLangka) === 'epic');

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal)
    throw new Error(`${gagal} gagal`);
