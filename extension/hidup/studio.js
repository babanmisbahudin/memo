// Studio Memo: katalog rupa yang bisa dipilih saat Memo lahir
// (docs/superpowers/specs/2026-10-20-studio-memo-design.md). Murni.
//
// Rupa = { bentuk, warna, pola, mata, warnaMata, mulut, pipi, kepala, ekstra }.
// Item ber-`koin` adalah item istimewa: tampil terkunci di Studio sampai
// dibuka dengan koin; yang sudah terbuka (`terbuka`, daftar "kategori:id")
// diwariskan ke Memo berikutnya.
//
// Rarity: tiap item punya tier kelangkaan. Format katalog [id, koin, rarity].
// Item lama tanpa rarity dianggap 'common'. Tier menentukan drop rate di
// gacha/reward dan warna border di UI.

export const WARNA = {
    hitam: { badan: '#000000', mata: [0.95, 0.97, 1] },
    putih: { badan: '#e9edf2', mata: [0.12, 0.13, 0.17] },
    abu: { badan: '#6b7280', mata: [0.95, 0.97, 1] },
    merah: { badan: '#d9434b', mata: [0.98, 0.95, 0.95] },
    oranye: { badan: '#f08a3c', mata: [0.2, 0.1, 0.05] },
    kuning: { badan: '#f2c94c', mata: [0.18, 0.14, 0.05] },
    hijau: { badan: '#3fae6a', mata: [0.95, 0.97, 1] },
    toska: { badan: '#2bb3a8', mata: [0.95, 0.97, 1] },
    biru: { badan: '#3d7bd9', mata: [0.95, 0.97, 1] },
    ungu: { badan: '#8b5cf6', mata: [0.97, 0.95, 1] },
    pink: { badan: '#ff8fb8', mata: [0.2, 0.08, 0.14] },
    coklat: { badan: '#8b5a3c', mata: [0.98, 0.95, 0.9] },
};

export const WARNA_MATA = {
    otomatis: null,
    putih: [0.95, 0.97, 1],
    biru: [0.55, 0.82, 1],
    hijau: [0.5, 0.92, 0.55],
    kuning: [1, 0.85, 0.3],
    pink: [1, 0.55, 0.75],
};

// Tier kelangkaan: drop rate & warna border UI.
export const RARITY = {
    common:    { label: 'Common',    warna: '#9aa4b2', bobot: 50 },
    uncommon:  { label: 'Uncommon',  warna: '#3fb950', bobot: 25 },
    rare:      { label: 'Rare',      warna: '#58a6ff', bobot: 15 },
    epic:      { label: 'Epic',      warna: '#d2a8ff', bobot: 8 },
    legendary: { label: 'Legendary', warna: '#f0b429', bobot: 2 },
};
const R = RARITY;

// [id, koin (0 = dasar), rarity] per kategori; urutan = urutan di Studio.
// Item tanpa rarity ketiga dianggap 'common'.
export const KATALOG = {
    bentuk: [['pil', 0, 'common'], ['bulat', 0, 'common'], ['kotak', 0, 'common'],
             ['tetes', 30, 'uncommon'], ['awan', 40, 'rare'], ['kucing', 50, 'rare']],
    warna: Object.keys(WARNA).map(id => [id, 0, 'common']),
    pola: [['polos', 0, 'common'], ['belang', 0, 'common'], ['totol', 0, 'common'],
           ['gradasi', 20, 'uncommon'], ['bintang', 30, 'rare']],
    mata: [['kotak', 0, 'common'], ['bulat', 0, 'common'], ['sipit', 0, 'common'],
           ['besar', 25, 'uncommon'], ['kucing', 30, 'rare'], ['hati', 40, 'epic']],
    warnaMata: Object.keys(WARNA_MATA).map(id => [id, 0, 'common']),
    mulut: [['tanpa', 0, 'common'], ['senyum', 0, 'common'], ['w', 0, 'common'],
            ['taring', 15, 'uncommon'], ['o', 15, 'uncommon']],
    pipi: [['tanpa', 0, 'common'], ['merona', 0, 'common'], ['bintik', 10, 'uncommon']],
    kepala: [['bawaan', 0, 'common'], ['tanpa', 0, 'common'], ['antena', 0, 'common'],
             ['mahkota', 60, 'epic'], ['tanduk', 30, 'rare'], ['daun', 20, 'uncommon'], ['bandoKucing', 30, 'rare']],
    ekstra: [['tanpa', 0, 'common'], ['syal', 0, 'common'], ['dasi', 20, 'uncommon'],
             ['kalung', 20, 'uncommon'], ['sayap', 60, 'epic'], ['ekor', 30, 'rare']],
};

export const KATEGORI = Object.keys(KATALOG);

export const RUPA_BAWAAN = {
    bentuk: 'pil', warna: 'hitam', pola: 'polos', mata: 'kotak', warnaMata: 'otomatis', mulut: 'tanpa', pipi: 'tanpa',
    kepala: 'bawaan', ekstra: 'tanpa',
};

const ada = (kategori, id) => KATALOG[kategori]?.some(([x]) => x === id);

export function harga(kategori, id) {
    return KATALOG[kategori]?.find(([x]) => x === id)?.[1] ?? 0;
}

export function rarity(kategori, id) {
    return KATALOG[kategori]?.find(([x]) => x === id)?.[2] ?? 'common';
}

export function warnaRarity(tier) {
    return RARITY[tier]?.warna ?? RARITY.common.warna;
}

// Boleh dipilih di Studio: item dasar, atau item istimewa yang sudah dibuka.
export function bolehDipilih(kategori, id, terbuka = []) {
    return ada(kategori, id) && (harga(kategori, id) === 0 || terbuka.includes(`${kategori}:${id}`));
}

// Rupa sah dari data apa pun (simpanan lama {warna, mata} ikut terbaca).
export function rapikanRupa(r) {
    const hasil = {};
    for (const k of KATEGORI)
        hasil[k] = ada(k, r?.[k]) ? r[k] : RUPA_BAWAAN[k];
    return hasil;
}

// Rupa acak dari item yang boleh dipilih.
export function acakRupa(acak = Math.random, terbuka = []) {
    const hasil = {};
    for (const k of KATEGORI) {
        const boleh = KATALOG[k].filter(([id]) => bolehDipilih(k, id, terbuka));
        hasil[k] = boleh[Math.floor(acak() * boleh.length)][0];
    }
    // Mulut & ekstra sering kosong supaya Memo acak tetap rapi.
    if (acak() < 0.5)
        hasil.mulut = 'tanpa';
    if (acak() < 0.5)
        hasil.ekstra = 'tanpa';
    return hasil;
}

// Warna mata yang dipakai: pilihan, atau otomatis menurut warna badan.
export function warnaMataDipakai(r) {
    return WARNA_MATA[r.warnaMata] ?? WARNA[r.warna]?.mata ?? WARNA.hitam.mata;
}

// Opsi berikut/sebelum untuk tombol ◀ ▶ (berputar).
export function geser(kategori, id, arah) {
    const daftar = KATALOG[kategori].map(([x]) => x);
    const i = Math.max(0, daftar.indexOf(id));
    return daftar[(i + arah + daftar.length) % daftar.length];
}

// --- Gacha & drop rate -------------------------------------------------------

const TIER_URUT = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

// Pilih tier berdasarkan bobot (drop rate). bonusLangka menaikkan chance
// tier tinggi (0 = normal, 0.5 = induk langka, 1.0 = double chance).
export function pilihTier(acak = Math.random, bonusLangka = 0) {
    const total = TIER_URUT.reduce((s, t) => {
        const base = RARITY[t].bobot;
        const boost = t === 'common' ? -bonusLangka * 15 : bonusLangka * (TIER_URUT.indexOf(t) * 2);
        return s + Math.max(1, base + boost);
    }, 0);
    let r = acak() * total;
    for (const t of TIER_URUT) {
        const base = RARITY[t].bobot;
        const boost = t === 'common' ? -bonusLangka * 15 : bonusLangka * (TIER_URUT.indexOf(t) * 2);
        r -= Math.max(1, base + boost);
        if (r <= 0) return t;
    }
    return 'common';
}

// Gacha: pilih 1 item acak dari kategori, berdasarkan drop rate tier.
// Mengembalikan { id, koin, rarity } atau null kalau kategori kosong.
export function gacha(kategori, acak = Math.random, bonusLangka = 0) {
    const daftar = KATALOG[kategori];
    if (!daftar?.length) return null;
    const tier = pilihTier(acak, bonusLangka);
    const cocok = daftar.filter(([, , r]) => (r ?? 'common') === tier);
    if (cocok.length) {
        const item = cocok[Math.floor(acak() * cocok.length)];
        return { id: item[0], koin: item[1], rarity: item[2] ?? 'common' };
    }
    // Fallback: tier tidak ada di kategori ini — turunkan sampai ketemu.
    for (let i = TIER_URUT.indexOf(tier); i >= 0; i--) {
        const alt = daftar.filter(([, , r]) => (r ?? 'common') === TIER_URUT[i]);
        if (alt.length) {
            const item = alt[Math.floor(acak() * alt.length)];
            return { id: item[0], koin: item[1], rarity: item[2] ?? 'common' };
        }
    }
    const item = daftar[Math.floor(acak() * daftar.length)];
    return { id: item[0], koin: item[1], rarity: item[2] ?? 'common' };
}

// Hitung bonus langka telur dari rarity gabungan kedua induk.
// Makin langka induk, makin tinggi chance anak dapat item langka.
export function bonusTelur(rupaInduk1, rupaInduk2) {
    let skor = 0;
    for (const k of KATEGORI) {
        const r1 = rarity(k, rupaInduk1?.[k]);
        const r2 = rarity(k, rupaInduk2?.[k]);
        skor += TIER_URUT.indexOf(r1) + TIER_URUT.indexOf(r2);
    }
    // Normalisasi: 0 (semua common) → 0, maks teoritis → 1.
    const maks = KATEGORI.length * 2 * (TIER_URUT.length - 1);
    return Math.min(1, skor / maks);
}

// Rarity keseluruhan sebuah rupa: tier tertinggi dari semua item-nya.
export function rarityRupa(rupa) {
    let tertinggi = 0;
    for (const k of KATEGORI) {
        const r = rarity(k, rupa?.[k]);
        tertinggi = Math.max(tertinggi, TIER_URUT.indexOf(r));
    }
    return TIER_URUT[tertinggi];
}
