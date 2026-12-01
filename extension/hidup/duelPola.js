// Duel Memo: pertarungan antar-Memo (lokal atau via Wi-Fi teman).
// Modul murni: tanpa St/Clutter/Meta/Main. Logika duel saja, UI di panel.js.
//
// Mekanik: tiap Memo punya stat dari sifat + kebutuhan + rarity rupa.
// Duel = 3 ronde, tiap ronde pilih aksi (serang/bertahan/spesial).
// Hasil ditentukan stat + aksi + item equipment + efek spesial + sedikit acak.
// Item dari adventure bisa di-equip untuk buff stat & efek ala MOBA.

export const AKSI = {
    serang: 'serang',
    bertahan: 'bertahan',
    spesial: 'spesial',
};

// --- Efek spesial dari equipment --------------------------------------------

export const EFEK = {
    stun:      { nama: 'Stun',       deskripsi: 'Lawan tidak bisa menyerang 1 ronde', chance: 0.2 },
    burn:      { nama: 'Bakar',      deskripsi: 'Damage api tambahan tiap ronde', dmgPerRonde: 5, durasi: 2 },
    poison:    { nama: 'Racun',      deskripsi: 'Damage racun tiap ronde', dmgPerRonde: 3, durasi: 3 },
    freeze:    { nama: 'Beku',       deskripsi: 'Kecepatan lawan turun 50%', durasi: 2 },
    shield:    { nama: 'Perisai',    deskripsi: 'Blok damage berikutnya', blok: 15 },
    lifesteal: { nama: 'Hisap Nyawa', deskripsi: 'Dapat HP dari damage yang diberikan', persen: 0.25 },
    critical:  { nama: 'Kritikal',   deskripsi: 'Chance damage 2x lipat', chance: 0.25 },
    dodge:     { nama: 'Menghindar', deskripsi: 'Chance hindari serangan', chance: 0.2 },
    reflect:   { nama: 'Pantul',     deskripsi: 'Pantulkan sebagian damage ke lawan', persen: 0.15 },
};

// Equipment: item dari adventure yang bisa dipasang untuk duel.
// Tiap Memo bisa equip maks 3 item (senjata, armor, aksesoris).
export const SLOT_EQUIP = ['senjata', 'armor', 'aksesoris'];

// Peta item adventure → buff duel + efek spesial.
export const EQUIP_DATA = {
    // Uncommon
    pedang_besi:    { slot: 'senjata',   buff: { serangan: 5 },     efek: null },
    perisai_kayu:   { slot: 'armor',     buff: { pertahanan: 5 },   efek: null },
    bulu_ajaib:     { slot: 'aksesoris', buff: { kecepatan: 5 },    efek: null },
    // Rare
    tongkat_api:    { slot: 'senjata',   buff: { serangan: 10 },    efek: 'burn' },
    helm_kristal:   { slot: 'armor',     buff: { pertahanan: 8 },   efek: 'shield' },
    sepatu_angin:   { slot: 'aksesoris', buff: { kecepatan: 10 },   efek: 'dodge' },
    // Epic
    pedang_petir:   { slot: 'senjata',   buff: { serangan: 18 },    efek: 'stun' },
    zirah_naga:     { slot: 'armor',     buff: { pertahanan: 18 },  efek: 'reflect' },
    jubah_bayangan: { slot: 'aksesoris', buff: { kecepatan: 15 },   efek: 'dodge' },
    elixir:         { slot: 'aksesoris', buff: { hp: 30 },          efek: 'lifesteal' },
    // Legendary
    mahkota_void:   { slot: 'aksesoris', buff: { serangan: 15, pertahanan: 15, kecepatan: 10 }, efek: 'critical' },
    sayap_garuda:   { slot: 'aksesoris', buff: { kecepatan: 25 },   efek: 'dodge' },
    mata_naga:      { slot: 'senjata',   buff: { serangan: 25 },    efek: 'burn' },
};

// Hitung buff total dari equipment (maks 3, satu per slot).
export function hitungBuffEquip(equipment = []) {
    const buff = { serangan: 0, pertahanan: 0, kecepatan: 0, spesial: 0, hp: 0 };
    const efekAktif = [];
    const slotTerisi = new Set();
    for (const itemId of equipment) {
        const eq = EQUIP_DATA[itemId];
        if (!eq || slotTerisi.has(eq.slot)) continue;
        slotTerisi.add(eq.slot);
        for (const [k, v] of Object.entries(eq.buff))
            buff[k] = (buff[k] ?? 0) + v;
        if (eq.efek) efekAktif.push(eq.efek);
    }
    return { buff, efekAktif };
}

// Hitung stat tempur dari keadaan Memo.
// sifat: { penasaran, malas, iseng, manja }
// kebutuhan: { energi, bosan, penasaran, rindu, ... }
// rarityBonus: 0..1 dari rarityRupa()
// equipment: array item id dari adventure yang di-equip
export function hitungStat(sifat, kebutuhan, rarityBonus = 0, equipment = []) {
    const s = sifat ?? {};
    const k = kebutuhan ?? {};
    const { buff, efekAktif } = hitungBuffEquip(equipment);
    return {
        serangan: Math.round(((s.iseng ?? 0.4) * 30 + (k.energi ?? 0.5) * 20 + rarityBonus * 15 + buff.serangan) * 10) / 10,
        pertahanan: Math.round(((1 - (s.malas ?? 0.5)) * 25 + (s.manja ?? 0.5) * 15 + rarityBonus * 10 + buff.pertahanan) * 10) / 10,
        kecepatan: Math.round(((s.penasaran ?? 0.5) * 30 + (k.energi ?? 0.5) * 15 + (1 - (k.bosan ?? 0)) * 10 + buff.kecepatan) * 10) / 10,
        spesial: Math.round(((s.penasaran ?? 0.5) * 20 + (s.iseng ?? 0.4) * 20 + rarityBonus * 20 + buff.spesial) * 10) / 10,
        hp: Math.round(100 + (k.energi ?? 0.5) * 30 + rarityBonus * 20 + buff.hp),
        efekAktif,
    };
}

// Buat state duel baru dari dua petarung.
export function duelBaru(memo1, memo2) {
    return {
        ronde: 0,
        maks: 3,
        memo1: { ...memo1, hpSisa: memo1.stat.hp, aksi: null, status: [] },
        memo2: { ...memo2, hpSisa: memo2.stat.hp, aksi: null, status: [] },
        log: [],
        selesai: false,
        pemenang: null,
    };
}

// Matriks keuntungan aksi (gunting-batu-kertas).
// serang > spesial, spesial > bertahan, bertahan > serang.
const KUAT = { serang: 'spesial', spesial: 'bertahan', bertahan: 'serang' };

// Cek apakah fighter punya efek tertentu aktif.
function punyaEfek(efekList, nama) { return efekList.some(e => e.nama === nama); }
function punyaEfekStat(stat, nama) { return (stat.efekAktif ?? []).includes(nama); }

// Proses status efek: kurangi durasi, hitung damage-over-time.
function prosesStatus(status) {
    let dot = 0;
    const sisa = [];
    for (const s of status) {
        const efek = EFEK[s.nama];
        if (efek?.dmgPerRonde) dot += efek.dmgPerRonde;
        const durasi = (s.durasi ?? 1) - 1;
        if (durasi > 0) sisa.push({ ...s, durasi });
    }
    return { sisa, dot };
}

// Jalankan satu ronde. Kedua pemain sudah memilih aksi.
// Equipment efek diproses otomatis: stun, burn, poison, freeze, shield,
// lifesteal, critical, dodge, reflect.
export function jalankanRonde(duel, aksi1, aksi2, acak = Math.random) {
    if (duel.selesai) return duel;
    const s1 = duel.memo1.stat;
    const s2 = duel.memo2.stat;
    let status1 = [...(duel.memo1.status ?? [])];
    let status2 = [...(duel.memo2.status ?? [])];
    const efekLog = [];

    // Proses status awal ronde (burn, poison damage).
    const proc1 = prosesStatus(status1);
    const proc2 = prosesStatus(status2);
    let dotDmg1 = proc1.dot;
    let dotDmg2 = proc2.dot;
    status1 = proc1.sisa;
    status2 = proc2.sisa;
    if (dotDmg1 > 0) efekLog.push(`${duel.memo1.nama ?? 'P1'} -${dotDmg1} (efek)`);
    if (dotDmg2 > 0) efekLog.push(`${duel.memo2.nama ?? 'P2'} -${dotDmg2} (efek)`);

    // Stun: kalau kena stun, aksi jadi bertahan (tidak bisa menyerang).
    const stunned1 = punyaEfek(duel.memo1.status ?? [], 'stun');
    const stunned2 = punyaEfek(duel.memo2.status ?? [], 'stun');
    const realAksi1 = stunned1 ? AKSI.bertahan : aksi1;
    const realAksi2 = stunned2 ? AKSI.bertahan : aksi2;
    if (stunned1) efekLog.push(`${duel.memo1.nama ?? 'P1'} terkena Stun!`);
    if (stunned2) efekLog.push(`${duel.memo2.nama ?? 'P2'} terkena Stun!`);

    // Freeze: kecepatan turun 50%.
    const spd1 = punyaEfek(status1, 'freeze') ? s1.kecepatan * 0.5 : s1.kecepatan;
    const spd2 = punyaEfek(status2, 'freeze') ? s2.kecepatan * 0.5 : s2.kecepatan;

    const dmg = (penyerang, penerima, aksiP, aksiT, spdP, spdT, efekP) => {
        let base = aksiP === AKSI.serang ? penyerang.serangan
            : aksiP === AKSI.spesial ? penyerang.spesial
            : penyerang.pertahanan * 0.3;
        if (KUAT[aksiP] === aksiT) base *= 1.5;
        if (KUAT[aksiT] === aksiP) base *= 0.6;
        const def = aksiT === AKSI.bertahan ? penerima.pertahanan : penerima.pertahanan * 0.4;
        const bonus = spdP > spdT ? 1.1 : 1;
        const rng = 0.85 + acak() * 0.3;
        // Critical: chance damage 2x.
        const crit = efekP.includes('critical') && acak() < (EFEK.critical.chance) ? 2 : 1;
        return { dmg: Math.max(1, Math.round((base - def * 0.3) * bonus * rng * crit)), crit: crit > 1 };
    };

    const r1 = dmg(s1, s2, realAksi1, realAksi2, spd1, spd2, s1.efekAktif ?? []);
    const r2 = dmg(s2, s1, realAksi2, realAksi1, spd2, spd1, s2.efekAktif ?? []);
    let d1 = r1.dmg;
    let d2 = r2.dmg;
    if (r1.crit) efekLog.push(`${duel.memo1.nama ?? 'P1'} KRITIKAL!`);
    if (r2.crit) efekLog.push(`${duel.memo2.nama ?? 'P2'} KRITIKAL!`);

    // Dodge: chance hindari serangan.
    const dodge1 = punyaEfekStat(s1, 'dodge') && acak() < EFEK.dodge.chance;
    const dodge2 = punyaEfekStat(s2, 'dodge') && acak() < EFEK.dodge.chance;
    if (dodge1) { d2 = 0; efekLog.push(`${duel.memo1.nama ?? 'P1'} menghindar!`); }
    if (dodge2) { d1 = 0; efekLog.push(`${duel.memo2.nama ?? 'P2'} menghindar!`); }

    // Shield: blok sebagian damage.
    const shield1 = punyaEfek(status1, 'shield');
    const shield2 = punyaEfek(status2, 'shield');
    if (shield1 && d2 > 0) { d2 = Math.max(0, d2 - EFEK.shield.blok); efekLog.push('Perisai memblok!'); }
    if (shield2 && d1 > 0) { d1 = Math.max(0, d1 - EFEK.shield.blok); efekLog.push('Perisai memblok!'); }

    // Reflect: pantulkan sebagian damage.
    let reflect1 = 0, reflect2 = 0;
    if (punyaEfekStat(s1, 'reflect') && d2 > 0) { reflect2 = Math.round(d2 * EFEK.reflect.persen); }
    if (punyaEfekStat(s2, 'reflect') && d1 > 0) { reflect1 = Math.round(d1 * EFEK.reflect.persen); }

    // Lifesteal: dapat HP dari damage.
    let heal1 = 0, heal2 = 0;
    if (punyaEfekStat(s1, 'lifesteal') && d1 > 0) heal1 = Math.round(d1 * EFEK.lifesteal.persen);
    if (punyaEfekStat(s2, 'lifesteal') && d2 > 0) heal2 = Math.round(d2 * EFEK.lifesteal.persen);

    let hp1 = Math.max(0, duel.memo1.hpSisa - d2 - dotDmg1 - reflect1 + heal1);
    let hp2 = Math.max(0, duel.memo2.hpSisa - d1 - dotDmg2 - reflect2 + heal2);
    hp1 = Math.min(hp1, s1.hp);
    hp2 = Math.min(hp2, s2.hp);

    // Terapkan efek baru dari equipment ke lawan.
    const newStatus1 = [...status1];
    const newStatus2 = [...status2];
    for (const efekNama of (s1.efekAktif ?? [])) {
        const efek = EFEK[efekNama];
        if (!efek || efekNama === 'critical' || efekNama === 'dodge' || efekNama === 'lifesteal' || efekNama === 'reflect') continue;
        if (efek.chance && acak() >= efek.chance) continue;
        if (!punyaEfek(newStatus2, efekNama)) {
            newStatus2.push({ nama: efekNama, durasi: efek.durasi ?? 1 });
            efekLog.push(`${duel.memo2.nama ?? 'P2'} terkena ${efek.nama}!`);
        }
    }
    for (const efekNama of (s2.efekAktif ?? [])) {
        const efek = EFEK[efekNama];
        if (!efek || efekNama === 'critical' || efekNama === 'dodge' || efekNama === 'lifesteal' || efekNama === 'reflect') continue;
        if (efek.chance && acak() >= efek.chance) continue;
        if (!punyaEfek(newStatus1, efekNama)) {
            newStatus1.push({ nama: efekNama, durasi: efek.durasi ?? 1 });
            efekLog.push(`${duel.memo1.nama ?? 'P1'} terkena ${efek.nama}!`);
        }
    }

    const ronde = duel.ronde + 1;
    const logEntry = {
        ronde,
        aksi1: realAksi1, aksi2: realAksi2,
        damage1: d1, damage2: d2,
        hp1, hp2,
        efek: efekLog,
    };

    const selesai = ronde >= duel.maks || hp1 <= 0 || hp2 <= 0;
    let pemenang = null;
    if (selesai) {
        if (hp1 > hp2) pemenang = 1;
        else if (hp2 > hp1) pemenang = 2;
        else pemenang = 0;
    }

    return {
        ...duel,
        ronde,
        memo1: { ...duel.memo1, hpSisa: hp1, aksi: realAksi1, status: newStatus1 },
        memo2: { ...duel.memo2, hpSisa: hp2, aksi: realAksi2, status: newStatus2 },
        log: [...duel.log, logEntry],
        selesai,
        pemenang,
    };
}

// Hadiah duel: pemenang dapat $MEMO, yang kalah tetap dapat sedikit.
export function hadiahDuel(pemenang, kalah) {
    if (pemenang === 0) return { p1: 5, p2: 5 };
    return pemenang === 1
        ? { p1: 15, p2: 3 }
        : { p1: 3, p2: 15 };
}

// AI: pilih aksi untuk Memo NPC/teman (sederhana tapi tidak bodoh).
export function pilihAksiAI(stat, hpSisa, rondeKe, acak = Math.random) {
    const r = acak();
    if (hpSisa < stat.hp * 0.3) {
        // HP rendah: lebih sering bertahan atau all-in spesial.
        return r < 0.4 ? AKSI.bertahan : r < 0.75 ? AKSI.spesial : AKSI.serang;
    }
    if (stat.spesial > stat.serangan && r < 0.35) return AKSI.spesial;
    if (r < 0.45) return AKSI.serang;
    if (r < 0.7) return AKSI.spesial;
    return AKSI.bertahan;
}
