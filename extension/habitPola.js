// Habits dan Journey Memo: modul murni (tanpa St/Clutter/Gio), bisa diuji dengan node.
// Data disimpan di ~/.config/memo/target.json oleh pemanggilnya. Fungsi di sini
// tidak mengubah argumen: setiap perubahan mengembalikan salinan baru.
// rujukan: docs/superpowers/specs/2026-10-19-siklus-hidup-design.md

export const KOIN_HABIT = 10;      // per kebiasaan yang ditandai selesai
export const KOIN_LANGKAH = 5;     // per langkah journey yang selesai
export const KOIN_TUGAS = 5;       // per tugas "hari ini" yang selesai
// Upah merawat Memo. Pemanggil hanya membayar bila perawatannya memang dibutuhkan.
export const KOIN_RAWAT = { kotoran: 2, cebok: 3, mandi: 5, makan: 2, obat: 5 };
export const HARI_GRID = 30;

const RE_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

function sahTanggal(t) {
    if (typeof t !== 'string' || !RE_TANGGAL.test(t))
        return false;
    const [y, m, d] = t.split('-').map(Number);
    const u = new Date(Date.UTC(y, m - 1, d));
    return u.getUTCFullYear() === y && u.getUTCMonth() === m - 1 && u.getUTCDate() === d;
}

function pastikanTanggal(t) {
    if (!sahTanggal(t))
        throw new TypeError(`tanggal tidak sah: ${t}`);
}

// Tanggal + n hari, dalam format YYYY-MM-DD (aman dari zona waktu: pakai UTC).
export function tambahHari(tanggal, n) {
    pastikanTanggal(tanggal);
    const [y, m, d] = tanggal.split('-').map(Number);
    const u = new Date(Date.UTC(y, m - 1, d + n));
    return u.toISOString().slice(0, 10);
}

export function kosongData() {
    return { versi: 1, koin: 0, habits: [], journeys: [], ceklis: [] };
}

export function sahData(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d))
        throw new TypeError('data harus objek');
    if (d.versi !== 1 || !Number.isInteger(d.koin) || d.koin < 0)
        throw new TypeError('versi atau koin tidak sah');
    if (!Array.isArray(d.habits) || !Array.isArray(d.journeys))
        throw new TypeError('habits/journeys harus daftar');
    const idHabit = new Set();
    for (const h of d.habits) {
        if (!h || typeof h.id !== 'string' || !h.id || idHabit.has(h.id)
            || typeof h.nama !== 'string' || !h.nama.trim()
            || !h.hari || typeof h.hari !== 'object' || Array.isArray(h.hari))
            throw new TypeError('entri habit tidak sah');
        for (const k of Object.keys(h.hari)) {
            if (!sahTanggal(k) || typeof h.hari[k] !== 'boolean')
                throw new TypeError('catatan hari habit tidak sah');
        }
        idHabit.add(h.id);
    }
    const idJourney = new Set();
    let fokus = 0;
    for (const j of d.journeys) {
        if (!j || typeof j.id !== 'string' || !j.id || idJourney.has(j.id)
            || typeof j.judul !== 'string' || !j.judul.trim()
            || typeof j.fokus !== 'boolean' || !Array.isArray(j.langkah)
            || (j.tenggat !== null && !sahTanggal(j.tenggat)))
            throw new TypeError('entri journey tidak sah');
        if (j.fokus) fokus++;
        idJourney.add(j.id);
        for (const l of j.langkah) {
            if (!l || typeof l.id !== 'string' || !l.id || typeof l.teks !== 'string'
                || typeof l.selesai !== 'boolean')
                throw new TypeError('langkah journey tidak sah');
        }
    }
    if (fokus > 1)
        throw new TypeError('hanya satu journey yang boleh fokus');
    if (d.ceklis !== undefined) {
        if (!Array.isArray(d.ceklis))
            throw new TypeError('ceklis harus daftar');
        for (const c of d.ceklis) {
            if (!c || typeof c.id !== 'string' || !c.id || typeof c.teks !== 'string'
                || !sahTanggal(c.tanggal) || typeof c.selesai !== 'boolean')
                throw new TypeError('entri ceklis tidak sah');
        }
    }
    return d;
}

export function tambahHabit(d, id, nama, jam = null) {
    sahData(d);
    if (d.habits.some(h => h.id === id))
        throw new TypeError(`id habit sudah ada: ${id}`);
    return { ...d, habits: [...d.habits, { id, nama: nama.trim(), jam, hari: {} }] };
}

// Menandai habit pada tanggal tertentu. Koin hanya bertambah saat pertama kali
// ditandai selesai untuk hari itu (tidak bisa dicurangi dengan menandai ulang).
export function catatHabit(d, id, tanggal, selesai = true) {
    sahData(d);
    pastikanTanggal(tanggal);
    const h = d.habits.find(x => x.id === id);
    if (!h)
        throw new TypeError(`habit tidak ditemukan: ${id}`);
    // Tanggal yang pernah dicatat (selesai atau dibatalkan) sudah pernah dibayar.
    const pernah = h.hari[tanggal] !== undefined;
    const hariBaru = { ...h.hari, [tanggal]: selesai };
    const koin = d.koin + (selesai && !pernah ? KOIN_HABIT : 0);
    return {
        ...d, koin,
        habits: d.habits.map(x => (x.id === id ? { ...x, hari: hariBaru } : x)),
    };
}

// Streak: hari berturut-turut selesai sampai hariIni. Kalau hariIni belum ditandai,
// streak tetap dihitung dari kemarin (belum hangus sampai hari berakhir).
export function streakHabit(habit, hariIni) {
    pastikanTanggal(hariIni);
    let n = 0;
    let t = hariIni;
    for (;;) {
        if (habit.hari[t] === true) {
            n++;
        } else if (t !== hariIni) {
            break;
        }
        t = tambahHari(t, -1);
    }
    return n;
}

// Grid untuk kalender titik: HARI_GRID hari terakhir, dari yang tertua ke hariIni.
export function gridHabit(habit, hariIni, n = HARI_GRID) {
    pastikanTanggal(hariIni);
    const hasil = [];
    for (let i = n - 1; i >= 0; i--) {
        const t = tambahHari(hariIni, -i);
        hasil.push({ tanggal: t, selesai: habit.hari[t] === true });
    }
    return hasil;
}

// Persentase habit terpenuhi dalam n hari terakhir (0..100).
export function persenMingguan(habit, hariIni, n = 7) {
    const g = gridHabit(habit, hariIni, n);
    return Math.round(g.filter(x => x.selesai).length / n * 100);
}

export function tambahJourney(d, id, judul, alasan = '', tenggat = null, langkahTeks = []) {
    sahData(d);
    if (d.journeys.some(j => j.id === id))
        throw new TypeError(`id journey sudah ada: ${id}`);
    const langkah = langkahTeks.map((teks, i) => ({ id: `${id}-${i + 1}`, teks: teks.trim(), selesai: false }));
    return {
        ...d,
        journeys: [...d.journeys, { id, judul: judul.trim(), alasan: alasan.trim(), tenggat, fokus: false, langkah }],
    };
}

// Hanya satu journey yang boleh fokus. Memfokuskan satu berarti melepas yang lain.
export function fokuskanJourney(d, id) {
    sahData(d);
    if (!d.journeys.some(j => j.id === id))
        throw new TypeError(`journey tidak ditemukan: ${id}`);
    return { ...d, journeys: d.journeys.map(j => ({ ...j, fokus: j.id === id })) };
}

export function selesaikanLangkah(d, journeyId, langkahId, selesai = true) {
    sahData(d);
    const j = d.journeys.find(x => x.id === journeyId);
    const l = j?.langkah.find(x => x.id === langkahId);
    if (!l)
        throw new TypeError(`langkah tidak ditemukan: ${journeyId}/${langkahId}`);
    const baru = !l.selesai && selesai && !l.dibayar;
    const koin = d.koin + (baru ? KOIN_LANGKAH : 0);
    return {
        ...d, koin,
        journeys: d.journeys.map(x => (x.id !== journeyId ? x : {
            ...x,
            langkah: x.langkah.map(y => (y.id === langkahId ? { ...y, selesai, dibayar: y.dibayar || selesai } : y)),
        })),
    };
}

export function upahRawat(d, jenis) {
    sahData(d);
    return { ...d, koin: d.koin + (KOIN_RAWAT[jenis] ?? 0) };
}

// Memotong koin untuk membuka item Studio; null bila koinnya kurang.
export function belanja(d, harga) {
    sahData(d);
    return harga > 0 && d.koin >= harga ? { ...d, koin: d.koin - harga } : null;
}

export function persenJourney(j) {
    if (!j.langkah.length)
        return 0;
    return Math.round(j.langkah.filter(l => l.selesai).length / j.langkah.length * 100);
}

// Kemajuan terhadap tenggat: 'di depan' bila persen >= persen waktu yang sudah lewat.
// Tanpa tenggat, tidak ada penilaian (null). Target yang terlewat tidak membuat
// Memo sakit atau mati (lihat spesifikasi), jadi hanya dilaporkan.
export function statusTenggat(j, hariIni) {
    if (!j.tenggat)
        return null;
    pastikanTanggal(hariIni);
    const sisa = Math.round((Date.parse(j.tenggat) - Date.parse(hariIni)) / 86400000);
    return { sisaHari: sisa, terlewat: sisa < 0, persen: persenJourney(j) };
}

// Serialisasi untuk ~/.config/memo/target.json. Teks kosong = data kosong; teks rusak
// melempar error (pemanggil memutuskan apakah membuang berkas itu).
export function bacaData(teks) {
    if (teks === null || teks === undefined || teks === '')
        return kosongData();
    const d = sahData(JSON.parse(teks));
    return d.ceklis === undefined ? { ...d, ceklis: [] } : d;
}

export function tulisData(d) {
    return `${JSON.stringify(sahData(d), null, 2)}\n`;
}

export function jamSah(j) {
    return typeof j === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(j);
}

// Kebiasaan yang jamnya sudah lewat, belum ditandai untuk hariIni, dan belum
// diingatkan (ditandai lewat `sudah`, berisi "id|tanggal"). Jam dibandingkan sebagai
// teks HH:MM, aman karena formatnya tetap.
export function habitJatuhTempo(d, hariIni, jamSekarang, sudah = new Set()) {
    pastikanTanggal(hariIni);
    if (!jamSah(jamSekarang))
        throw new TypeError(`jam tidak sah: ${jamSekarang}`);
    return d.habits.filter(h => jamSah(h.jam)
        && h.jam <= jamSekarang
        && h.hari[hariIni] !== true
        && !sudah.has(`${h.id}|${hariIni}`));
}

// ---- Penyambung Obsidian (satu arah: Memo -> folder Memo/ di vault) ----------
// Hanya membuat teks markdown; penulisan berkas dilakukan pemanggil di folder Memo/.

// Nama berkas aman dari karakter terlarang dan titik di awal.
export function namaBerkasAman(judul) {
    const bersih = judul.replace(/[\\/:*?"<>|#^[\]]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
    return (bersih || 'tanpa-judul').slice(0, 80);
}

export function mdJourney(j, hari) {
    const baris = [`# ${j.judul}`, ''];
    if (j.alasan)
        baris.push(`Tujuan: ${j.alasan}`);
    if (j.tenggat)
        baris.push(`Tenggat: ${j.tenggat}`);
    const st = statusTenggat(j, hari);
    if (st)
        baris.push(st.terlewat ? 'Status: terlewat' : `Status: ${st.sisaHari} hari lagi`);
    baris.push(`Kemajuan: ${persenJourney(j)}%`, '');
    for (const l of j.langkah)
        baris.push(`- [${l.selesai ? 'x' : ' '}] ${l.teks}`);
    return `${baris.join('\n')}\n`;
}

export function mdHabits(d, hari) {
    const baris = ['# Kebiasaan', '', '| Kebiasaan | Jam | Streak | Hari ini |', '| --- | --- | --- | --- |'];
    for (const h of d.habits)
        baris.push(`| ${h.nama} | ${h.jam ?? '-'} | ${streakHabit(h, hari)} | ${h.hari[hari] === true ? 'selesai' : 'belum'} |`);
    return `${baris.join('\n')}\n`;
}

// Ceklis kebiasaan untuk catatan harian: `- [ ]` / `- [x]`.
export function mdHarian(d, hari) {
    const baris = [`# ${hari}`, '', '## Kebiasaan hari ini'];
    if (!d.habits.length)
        baris.push('- (belum ada kebiasaan)');
    for (const h of d.habits)
        baris.push(`- [${h.hari[hari] === true ? 'x' : ' '}] ${h.nama}`);
    return `${baris.join('\n')}\n`;
}

// ---- Ekspor: kalender .ics (satu arah) dan CSV riwayat kebiasaan ---------------

function escIcs(teks) {
    return String(teks).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

const tanpaStrip = t => t.replace(/-/g, '');

// Journey dengan tenggat -> acara seharian di tanggal tenggat. Habit dengan jam ->
// acara harian berulang mulai hariIni pada jam itu (waktu lokal, tanpa zona).
export function mdIcs(d, hariIni, stempel = '20261103T000000Z') {
    pastikanTanggal(hariIni);
    const baris = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Memo//Target//ID', 'CALSCALE:GREGORIAN'];
    for (const j of d.journeys) {
        if (!j.tenggat)
            continue;
        baris.push('BEGIN:VEVENT', `UID:journey-${j.id}@memo`, `DTSTAMP:${stempel}`,
            `DTSTART;VALUE=DATE:${tanpaStrip(j.tenggat)}`, `SUMMARY:${escIcs(`Tenggat: ${j.judul}`)}`,
            'END:VEVENT');
    }
    for (const h of d.habits) {
        if (!jamSah(h.jam))
            continue;
        const [jj, mm] = h.jam.split(':');
        baris.push('BEGIN:VEVENT', `UID:habit-${h.id}@memo`, `DTSTAMP:${stempel}`,
            `DTSTART:${tanpaStrip(hariIni)}T${jj}${mm}00`, 'RRULE:FREQ=DAILY',
            `SUMMARY:${escIcs(`Kebiasaan: ${h.nama}`)}`, 'END:VEVENT');
    }
    baris.push('END:VCALENDAR');
    return `${baris.join('\r\n')}\r\n`;
}

function escCsv(nilai) {
    const s = String(nilai);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Riwayat satu baris per (kebiasaan, tanggal yang tercatat), urut tanggal lalu nama.
export function csvHabit(d) {
    const baris = ['tanggal,kebiasaan,jam,selesai'];
    const isi = [];
    for (const h of d.habits)
        for (const [tgl, selesai] of Object.entries(h.hari))
            isi.push([tgl, h.nama, h.jam ?? '', selesai ? 'ya' : 'tidak']);
    isi.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0] < b[0] ? -1 : 1));
    for (const r of isi)
        baris.push(r.map(escCsv).join(','));
    return `${baris.join('\n')}\n`;
}

// ---- Ceklis harian (tugas hari ini), bisa ditautkan ke langkah journey ----------
// Tugas yang belum selesai pindah ke hari berikutnya (sesuai spesifikasi). Tugas
// yang ditautkan ke langkah journey: menyelesaikannya ikut menandai langkah itu.

export function tambahCeklis(d, id, teks, tanggal, langkahRef = null) {
    sahData(d);
    pastikanTanggal(tanggal);
    if (!teks || !teks.trim())
        throw new TypeError('teks ceklis kosong');
    if ((d.ceklis ?? []).some(c => c.id === id))
        throw new TypeError(`id ceklis sudah ada: ${id}`);
    return { ...d, ceklis: [...(d.ceklis ?? []), { id, teks: teks.trim(), tanggal, selesai: false, langkahRef }] };
}

// langkahRef: { journeyId, langkahId } atau null.
export function selesaikanCeklis(d, id, selesai = true) {
    sahData(d);
    const c = (d.ceklis ?? []).find(x => x.id === id);
    if (!c)
        throw new TypeError(`ceklis tidak ditemukan: ${id}`);
    let hasil = d;
    if (c.langkahRef && selesai) {
        const { journeyId, langkahId } = c.langkahRef;
        const j = d.journeys.find(x => x.id === journeyId);
        if (j?.langkah.some(l => l.id === langkahId && !l.selesai))
            hasil = selesaikanLangkah(d, journeyId, langkahId, true);
    }
    // Tugas yang tertaut journey sudah dibayar lewat langkahnya.
    const baru = selesai && !c.selesai && !c.dibayar && !c.langkahRef;
    return { ...hasil, koin: hasil.koin + (baru ? KOIN_TUGAS : 0),
        ceklis: hasil.ceklis.map(x => (x.id === id ? { ...x, selesai, dibayar: x.dibayar || selesai } : x)) };
}

// Ganti hari: tugas belum selesai dari hari sebelumnya dibawa ke hariIni.
export function bawaCeklis(d, hariIni) {
    sahData(d);
    pastikanTanggal(hariIni);
    return {
        ...d,
        ceklis: (d.ceklis ?? []).map(c => (c.tanggal < hariIni && !c.selesai ? { ...c, tanggal: hariIni } : c)),
    };
}

export function ceklisHari(d, hariIni) {
    return (d.ceklis ?? []).filter(c => c.tanggal === hariIni);
}

// ---- Sinkron Obsidian dua arah: membaca centang dari catatan yang ditulis Memo ----
// Aturan: perubahan di Obsidian diterapkan dulu, baru berkas ditulis ulang dari data.
// Catatan yang hilang atau tidak bisa dibaca dilewati, tidak menghapus data.

const RE_CENTANG = /^\s*-\s*\[( |x|X)\]\s*(.+?)\s*$/;

// Centang pada catatan harian (bagian "## Kebiasaan hari ini") -> { nama: boolean }.
export function parseHarianObsidian(teks) {
    const hasil = {};
    let dalam = false;
    for (const baris of teks.split('\n')) {
        if (/^##\s/.test(baris)) {
            dalam = /kebiasaan hari ini/i.test(baris);
            continue;
        }
        if (!dalam)
            continue;
        const m = baris.match(RE_CENTANG);
        if (m)
            hasil[m[2]] = m[1].toLowerCase() === 'x';
    }
    return hasil;
}

// Centang langkah pada catatan journey -> { teks: boolean }.
export function parseJourneyObsidian(teks) {
    const hasil = {};
    for (const baris of teks.split('\n')) {
        const m = baris.match(RE_CENTANG);
        if (m)
            hasil[m[2]] = m[1].toLowerCase() === 'x';
    }
    return hasil;
}

export function terapkanHarianObsidian(d, hari, teks) {
    sahData(d);
    pastikanTanggal(hari);
    const centang = parseHarianObsidian(teks);
    let hasil = d;
    for (const h of d.habits) {
        if (!(h.nama in centang))
            continue;
        const dari = hasil.habits.find(x => x.id === h.id);
        if ((dari.hari[hari] === true) !== centang[h.nama])
            hasil = catatHabit(hasil, h.id, hari, centang[h.nama]);
    }
    return hasil;
}

export function terapkanJourneyObsidian(d, journeyId, teks) {
    sahData(d);
    const centang = parseJourneyObsidian(teks);
    let hasil = d;
    const j = d.journeys.find(x => x.id === journeyId);
    if (!j)
        return hasil;
    for (const l of j.langkah) {
        if (!(l.teks in centang))
            continue;
        const sekarang = hasil.journeys.find(x => x.id === journeyId).langkah.find(x => x.id === l.id);
        if (sekarang.selesai !== centang[l.teks])
            hasil = selesaikanLangkah(hasil, journeyId, l.id, centang[l.teks]);
    }
    return hasil;
}
