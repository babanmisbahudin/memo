// Petualangan Memo: adventure mode ala Task Bar Hero.
// Memo keluar bertualang, ketemu musuh/rintangan, dapat item drop.
// Modul murni: tanpa St/Clutter/Meta/Main.
//
// Konsep: Memo jalan di dunia side-scrolling mini (di panel/island),
// ketemu musuh acak, kalahkan → dapat item (rarity berdasarkan drop rate).
// Semakin jauh, musuh makin kuat, item makin langka.

// --- Bioma / dunia -----------------------------------------------------------

export const BIOMA = {
    hutan:   { nama: 'Hutan Piksel',    kesulitan: 1, latar: 'hijau',  jarak: 0 },
    gua:     { nama: 'Gua Kristal',     kesulitan: 2, latar: 'biru',   jarak: 100 },
    gunung:  { nama: 'Gunung Api',      kesulitan: 3, latar: 'merah',  jarak: 250 },
    laut:    { nama: 'Dasar Laut',      kesulitan: 4, latar: 'toska',  jarak: 450 },
    langit:  { nama: 'Kastil Langit',   kesulitan: 5, latar: 'ungu',   jarak: 700 },
    void:    { nama: 'Void',            kesulitan: 7, latar: 'hitam',  jarak: 1000 },
};

export const BIOMA_URUT = Object.keys(BIOMA);

export function biomaPada(jarak) {
    let hasil = 'hutan';
    for (const [id, b] of Object.entries(BIOMA)) {
        if (jarak >= b.jarak) hasil = id;
    }
    return hasil;
}

// --- Musuh -------------------------------------------------------------------

export const MUSUH = {
    slime:      { nama: 'Slime',        hp: 20,  serang: 5,  drop: 'common',    xp: 5,   bioma: 'hutan' },
    kelelawar:  { nama: 'Kelelawar',    hp: 25,  serang: 8,  drop: 'common',    xp: 8,   bioma: 'hutan' },
    serigala:   { nama: 'Serigala',      hp: 40,  serang: 12, drop: 'uncommon',  xp: 15,  bioma: 'hutan' },
    golem:      { nama: 'Golem Batu',   hp: 60,  serang: 15, drop: 'uncommon',  xp: 20,  bioma: 'gua' },
    kristal:    { nama: 'Kristal Hidup', hp: 50,  serang: 18, drop: 'rare',      xp: 30,  bioma: 'gua' },
    nagaApi:    { nama: 'Naga Api',      hp: 100, serang: 25, drop: 'rare',      xp: 50,  bioma: 'gunung' },
    gurita:     { nama: 'Gurita Raksasa', hp: 80, serang: 20, drop: 'rare',      xp: 40,  bioma: 'laut' },
    leviathan:  { nama: 'Leviathan',    hp: 120, serang: 30, drop: 'epic',      xp: 70,  bioma: 'laut' },
    garuda:     { nama: 'Garuda Emas',  hp: 90,  serang: 28, drop: 'epic',      xp: 60,  bioma: 'langit' },
    rajaNaga:   { nama: 'Raja Naga',    hp: 150, serang: 35, drop: 'epic',      xp: 100, bioma: 'langit' },
    voidWalker: { nama: 'Void Walker',  hp: 200, serang: 40, drop: 'legendary', xp: 150, bioma: 'void' },
    shadow:     { nama: 'Shadow Memo',  hp: 250, serang: 45, drop: 'legendary', xp: 200, bioma: 'void' },
};

// Musuh yang muncul di bioma tertentu + musuh dari bioma sebelumnya (jarang).
export function musuhDiBioma(biomaId) {
    const utama = Object.entries(MUSUH).filter(([, m]) => m.bioma === biomaId);
    const idx = BIOMA_URUT.indexOf(biomaId);
    const sebelum = idx > 0
        ? Object.entries(MUSUH).filter(([, m]) => m.bioma === BIOMA_URUT[idx - 1])
        : [];
    return [...utama, ...sebelum];
}

export function pilihMusuh(biomaId, acak = Math.random) {
    const daftar = musuhDiBioma(biomaId);
    if (!daftar.length) return null;
    const [id, data] = daftar[Math.floor(acak() * daftar.length)];
    return { id, ...data };
}

// --- Rintangan (non-combat events) ------------------------------------------

export const RINTANGAN = {
    jebakan:  { nama: 'Jebakan Lantai',   damage: 10, bisa_hindari: true },
    teka:     { nama: 'Teka-teki Penjaga', damage: 0,  bisa_hindari: false, reward: 'xp' },
    peti:     { nama: 'Peti Harta',        damage: 0,  bisa_hindari: false, reward: 'item' },
    pedagang: { nama: 'Pedagang Keliling', damage: 0,  bisa_hindari: false, reward: 'beli' },
    kuil:     { nama: 'Kuil Pemulihan',    damage: 0,  bisa_hindari: false, reward: 'heal' },
};

// --- Item drop ---------------------------------------------------------------

export const ITEM_DROP = {
    // Common
    ramuan_kecil:   { nama: 'Ramuan Kecil',      rarity: 'common',    efek: 'heal',    nilai: 15 },
    batu_biasa:     { nama: 'Batu Biasa',         rarity: 'common',    efek: 'jual',    nilai: 2 },
    roti:           { nama: 'Roti Perjalanan',     rarity: 'common',    efek: 'energi',  nilai: 10 },
    // Uncommon
    ramuan_sedang:  { nama: 'Ramuan Sedang',      rarity: 'uncommon',  efek: 'heal',    nilai: 30 },
    perisai_kayu:   { nama: 'Perisai Kayu',       rarity: 'uncommon',  efek: 'def',     nilai: 5 },
    pedang_besi:    { nama: 'Pedang Besi',         rarity: 'uncommon',  efek: 'atk',     nilai: 8 },
    bulu_ajaib:     { nama: 'Bulu Ajaib',         rarity: 'uncommon',  efek: 'spd',     nilai: 5 },
    // Rare
    ramuan_besar:   { nama: 'Ramuan Besar',       rarity: 'rare',      efek: 'heal',    nilai: 60 },
    helm_kristal:   { nama: 'Helm Kristal',       rarity: 'rare',      efek: 'def',     nilai: 12 },
    tongkat_api:    { nama: 'Tongkat Api',         rarity: 'rare',      efek: 'atk',     nilai: 15 },
    sepatu_angin:   { nama: 'Sepatu Angin',       rarity: 'rare',      efek: 'spd',     nilai: 12 },
    // Epic
    zirah_naga:     { nama: 'Zirah Naga',         rarity: 'epic',      efek: 'def',     nilai: 25 },
    pedang_petir:   { nama: 'Pedang Petir',       rarity: 'epic',      efek: 'atk',     nilai: 25 },
    jubah_bayangan: { nama: 'Jubah Bayangan',     rarity: 'epic',      efek: 'spd',     nilai: 20 },
    elixir:         { nama: 'Elixir Kehidupan',   rarity: 'epic',      efek: 'heal',    nilai: 100 },
    // Legendary
    mahkota_void:   { nama: 'Mahkota Void',       rarity: 'legendary', efek: 'semua',   nilai: 50 },
    sayap_garuda:   { nama: 'Sayap Garuda Emas',  rarity: 'legendary', efek: 'terbang', nilai: 40 },
    mata_naga:      { nama: 'Mata Naga',          rarity: 'legendary', efek: 'atk',     nilai: 40 },
};

// Drop item dari musuh berdasarkan tier musuh + bonus luck.
// bonusLuck: 0..1 (dari rarity rupa Memo, streak, dll).
export function dropItem(musuhDrop, acak = Math.random, bonusLuck = 0) {
    const TIER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    const tierIdx = TIER.indexOf(musuhDrop);
    // Chance dapat item: 60% base.
    if (acak() > 0.6 + bonusLuck * 0.2) return null;
    // Tier item: bisa sama, satu di bawah, atau (jarang) satu di atas.
    const r = acak();
    let dropTier;
    if (r < 0.15 + bonusLuck * 0.1 && tierIdx < TIER.length - 1)
        dropTier = TIER[tierIdx + 1]; // upgrade!
    else if (r < 0.5 && tierIdx > 0)
        dropTier = TIER[tierIdx - 1]; // downgrade
    else
        dropTier = TIER[tierIdx];     // sama
    const cocok = Object.entries(ITEM_DROP).filter(([, i]) => i.rarity === dropTier);
    if (!cocok.length) return null;
    const [id, data] = cocok[Math.floor(acak() * cocok.length)];
    return { id, ...data };
}

// --- State petualangan -------------------------------------------------------

export function petualanganBaru(namaMemo, stat) {
    return {
        nama: namaMemo,
        stat: { ...stat },
        hpMaks: stat.hp,
        hpSisa: stat.hp,
        jarak: 0,
        xp: 0,
        level: 1,
        inventaris: [],
        langkah: 0,
        selesai: false,
        mati: false,
        log: [],
    };
}

// XP yang dibutuhkan untuk naik level.
export function xpUntukLevel(level) {
    return Math.round(50 * Math.pow(1.4, level - 1));
}

// Naik level: +10 HP, +2 serangan, +1 pertahanan, +1 kecepatan.
export function naikLevel(state) {
    if (state.xp < xpUntukLevel(state.level)) return state;
    const sisa = state.xp - xpUntukLevel(state.level);
    const stat = {
        ...state.stat,
        hp: state.stat.hp + 10,
        serangan: state.stat.serangan + 2,
        pertahanan: state.stat.pertahanan + 1,
        kecepatan: state.stat.kecepatan + 1,
    };
    return {
        ...state,
        level: state.level + 1,
        xp: sisa,
        stat,
        hpMaks: stat.hp,
        hpSisa: Math.min(state.hpSisa + 20, stat.hp),
    };
}

// Satu langkah petualangan: jalan → encounter (musuh atau rintangan atau kosong).
export function langkahPetualangan(state, acak = Math.random, bonusLuck = 0) {
    if (state.selesai || state.mati) return state;
    const jarak = state.jarak + Math.floor(5 + acak() * 10);
    const bioma = biomaPada(jarak);
    const langkah = state.langkah + 1;
    // 50% musuh, 20% rintangan, 30% jalan aman.
    const r = acak();
    let s = { ...state, jarak, langkah };
    if (r < 0.5) {
        // Encounter musuh.
        const musuh = pilihMusuh(bioma, acak);
        if (musuh) {
            const hasil = tempurMusuh(s, musuh, acak, bonusLuck);
            s = hasil.state;
            s.log = [...s.log, { tipe: 'tempur', bioma, musuh: musuh.nama, menang: hasil.menang, drop: hasil.drop }];
        }
    } else if (r < 0.7) {
        // Rintangan.
        const daftarR = Object.entries(RINTANGAN);
        const [rId, rData] = daftarR[Math.floor(acak() * daftarR.length)];
        if (rData.reward === 'heal') {
            const heal = Math.min(30, s.hpMaks - s.hpSisa);
            s = { ...s, hpSisa: s.hpSisa + heal };
            s.log = [...s.log, { tipe: 'rintangan', nama: rData.nama, efek: `+${heal} HP` }];
        } else if (rData.reward === 'item') {
            const item = dropItem('rare', acak, bonusLuck);
            if (item) s = { ...s, inventaris: [...s.inventaris, item] };
            s.log = [...s.log, { tipe: 'rintangan', nama: rData.nama, efek: item ? item.nama : 'kosong' }];
        } else if (rData.reward === 'xp') {
            const xpBonus = 10 + Math.floor(acak() * 20);
            s = { ...s, xp: s.xp + xpBonus };
            s.log = [...s.log, { tipe: 'rintangan', nama: rData.nama, efek: `+${xpBonus} XP` }];
        } else if (rData.damage > 0) {
            const hindari = rData.bisa_hindari && acak() < 0.4 + s.stat.kecepatan * 0.01;
            if (!hindari) s = { ...s, hpSisa: Math.max(0, s.hpSisa - rData.damage) };
            s.log = [...s.log, { tipe: 'rintangan', nama: rData.nama, efek: hindari ? 'menghindar!' : `-${rData.damage} HP` }];
        } else {
            s.log = [...s.log, { tipe: 'rintangan', nama: rData.nama, efek: 'lewat' }];
        }
    } else {
        s.log = [...s.log, { tipe: 'jalan', bioma, jarak }];
    }
    // Cek mati.
    if (s.hpSisa <= 0) s = { ...s, mati: true, selesai: true };
    // Cek level up.
    while (s.xp >= xpUntukLevel(s.level) && s.level < 99) s = naikLevel(s);
    return s;
}

// Tempur sederhana: auto-battle, stat vs stat musuh.
function tempurMusuh(state, musuh, acak, bonusLuck) {
    let hp = state.hpSisa;
    let musuhHp = musuh.hp;
    let ronde = 0;
    while (hp > 0 && musuhHp > 0 && ronde < 20) {
        ronde++;
        // Memo serang dulu kalau lebih cepat.
        const memoDulu = state.stat.kecepatan + acak() * 5 > 10 + acak() * 5;
        if (memoDulu) {
            const dmg = Math.max(1, Math.round(state.stat.serangan * (0.8 + acak() * 0.4)));
            musuhHp -= dmg;
            if (musuhHp <= 0) break;
            const dmgMusuh = Math.max(1, Math.round(musuh.serang * (0.8 + acak() * 0.4) - state.stat.pertahanan * 0.2));
            hp -= dmgMusuh;
        } else {
            const dmgMusuh = Math.max(1, Math.round(musuh.serang * (0.8 + acak() * 0.4) - state.stat.pertahanan * 0.2));
            hp -= dmgMusuh;
            if (hp <= 0) break;
            const dmg = Math.max(1, Math.round(state.stat.serangan * (0.8 + acak() * 0.4)));
            musuhHp -= dmg;
        }
    }
    const menang = musuhHp <= 0;
    let drop = null;
    let xp = 0;
    if (menang) {
        xp = musuh.xp;
        drop = dropItem(musuh.drop, acak, bonusLuck);
    }
    const newState = {
        ...state,
        hpSisa: Math.max(0, hp),
        xp: state.xp + xp,
        inventaris: drop ? [...state.inventaris, drop] : state.inventaris,
    };
    return { state: newState, menang, drop };
}

// Hadiah akhir petualangan (saat Memo pulang atau mati).
export function hadiahPetualangan(state) {
    const memo = Math.round(state.jarak * 0.05 + state.level * 3);
    return {
        memo,           // $MEMO yang didapat
        xp: state.xp,
        item: state.inventaris.length,
        jarak: state.jarak,
        level: state.level,
        mati: state.mati,
    };
}

// Pulang: Memo berhenti bertualang dan bawa semua item + $MEMO.
export function pulangPetualangan(state) {
    return { ...state, selesai: true };
}
