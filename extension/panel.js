// Panel Memo gaya layar mini CRT: island yang membesar jadi layar retro
// (latar LatarCrt) berisi tab huruf piksel. Beranda: Memo hidup (sedang
// apa, kebutuhan, tombol), kartu yang butuh perhatian (izin/sesi/selesai/
// layanan + kisi pill), dan pintasan cepat. Riwayat: kabar & agen hari
// ini. Chat: obrolan bergulir, lampiran, tindakan cepat. Wajah tetap
// face.js/RobotFace.

import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Pango from 'gi://Pango';
import GObject from 'gi://GObject';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { Slider } from 'resource:///org/gnome/shell/ui/slider.js';

import { RobotFace } from './robotFace.js';
import { gambarJamDinding, gambarKalenderDinding, gambarPapanKebiasaan, kisiKalender, papanKebiasaan } from './hidup/ornamenRumah.js';
import { Gerak } from './gerak.js';
import { tickerSesi } from './agenStore.js';
import { buka as bukaLaptop } from './bukaLaptop.js';
import { BatangPiksel, LabelPiksel, LatarCrt } from './widgetCrt.js';
import { tahapPada } from './hidup/hayat.js';
import { P as P_ATRAKSI, bingkai as bingkaiAtraksi, lamaAtraksi, rencanaPerawatan } from './hidup/atraksi.js';
import { gambarKotoran, gambarMakanan, gambarMemo, gambarPiksel, gambarTelur } from './hidup/gambarMemo.js';
import { PINTASAN_BAWAAN, bacaPintasan, jalurPenuh } from './pintasanPola.js';
import { t } from './bahasa.js';
import { SPRITE } from './gerakPola.js';
import { RUTE_RAWAT, TEMPAT, adeganKamar, jalan } from './hidup/diKamar.js';
import { PemakaianTab } from './pemakaianTab.js';
import { teksTanggal } from './indikatorSistem.js';
import { bacaData, tulisData, kosongData, tambahHabit, catatHabit, streakHabit, gridHabit, tambahJourney, fokuskanJourney, selesaikanLangkah, persenJourney, statusTenggat, habitJatuhTempo, jamSah, namaBerkasAman, mdJourney, mdHabits, mdHarian, mdIcs, csvHabit, tambahCeklis, selesaikanCeklis, bawaCeklis, ceklisHari, terapkanHarianObsidian, terapkanJourneyObsidian } from './habitPola.js';
import { skorKebutuhan, AKTIVITAS, } from './hidup/rumah.js';

const SHM = GLib.getenv('MEMO_SHM') || '/dev/shm';
const KONFIG_DENGAR = `${GLib.get_user_config_dir()}/memo/dengar.json`;
const KONFIG = () => `${GLib.get_user_config_dir()}/memo`;
// Slider sifat Memo hidup: [nama, ujung kiri (0), ujung kanan (1)].
const SIFAT_MEMO = [['penasaran', 'cuek', 'penasaran'], ['aktif', 'malas', 'aktif'],
    ['iseng', 'kalem', 'iseng'], ['manja', 'pemalu', 'manja']];

// Warna aksen per agen/layanan (cermin pill_katalog.py, disesuaikan supaya
// terbaca di atas hitam).
const WARNA = {
    claude: '#D97757', 'claude-desktop': '#D97757', opencode: '#cfd6dd', gemini: '#4285F4',
    codex: '#10A37F', copilot: '#8b6cf0', amp: '#FFAA00', cursor: '#9b7cf6', memo: '#3fb950',
    github: '#a5b1c2', vercel: '#e6edf3', notion: '#d4d4d4', lainnya: '#9aa4b2',
};
const NAMA_AGEN = {
    claude: 'Claude Code', 'claude-desktop': 'Claude Desktop', opencode: 'OpenCode', gemini: 'Gemini CLI',
    codex: 'Codex', copilot: 'Copilot CLI', amp: 'Amp', cursor: 'Cursor', memo: 'Memo', lainnya: 'Agen',
};
const WARNA_STATUS = {
    kerja: '#58a6ff', berpikir: '#58a6ff', tanya: '#f0b429', butuh_izin: '#f0b429',
    selesai: '#3fb950', galat: '#f85149', idle: '#6e7681',
};
const KATA_STATUS = {
    kerja: 'bekerja', berpikir: 'berpikir', tanya: 'bertanya', butuh_izin: 'minta izin',
    selesai: 'selesai', galat: 'gagal', idle: 'diam',
};

// Satu-satunya otak: AI lokal (llama-server). Bisa dimatikan agar RAM bebas (mis. saat main game).
// Berkas penanda ditulis/dihapus oleh ai-lokal.service sendiri.
const aiHidup = () => bacaTeks(`${SHM}/ai-lokal.hidup`) !== null;

// Kegiatan Memo hidup (hidup/pikiran.js) dalam kata yang tampil di Beranda.
const KATA_KEGIATAN = {
    jelajah: 'jalan-jalan', ngintip: 'mengintip', nonton: 'nonton', temani: 'menemanimu', joget: 'joget',
    iseng: 'iseng', tidur: 'tidur', sambut: 'menyambutmu', melamun: 'melamun', sembunyi: 'sembunyi',
};
const BATANG = [['lapar', [255, 179, 71]], ['kotor', [170, 120, 75]], ['energi', [126, 231, 135]],
    ['bosan', [210, 153, 34]]];
const MAKANAN_URUT = ['nasi', 'kue', 'buah'];
const WARNA_PINTAS = { url: '#ff6b6b', aplikasi: '#d2a8ff', folder: '#58a6ff', terminal: '#cfd6dd' };
const WARNA_JENIS = { agen: '#58a6ff', kabar: '#3fd9b8', notifikasi: '#d2a8ff' };

const TINDAKAN = [
    ['Deploy ke Vercel', 'Tolong deploy proyek ini ke vercel'],
    ['Cek GitHub PR', 'Cek status PR di GitHub'],
    ['Status Render', 'Bagaimana status server di Render?'],
    ['Rekap mingguan', 'Tulis rekap mingguan: sesi, berkas, perintah tersering, hari tersibuk'],
];

// Avatar pill: gumpalan pixel-art dengan dua mata, seperti Mochi mini.
const BLOB = ['..########..', '.##########.', '############', '###.####.###',
    '############', '############', '.##########.', '..########..'];

export function bacaTeks(path) {
    try {
        const [ok, isi] = GLib.file_get_contents(path);
        return ok ? new TextDecoder().decode(isi) : null;
    } catch (e) {
        return null;
    }
}

export function bacaJson(path) {
    const t = bacaTeks(path);
    if (!t)
        return null;
    try {
        return JSON.parse(t);
    } catch (e) {
        return null;
    }
}

function tulis(path, isi) {
    try {
        GLib.file_set_contents(path, isi);
        return true;
    } catch (e) {
        console.error(`[dynamic-island] gagal menulis ${path}: ${e}`);
        return false;
    }
}

function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
}

function label(teks, kelas, opsi = {}) {
    const l = new St.Label({ text: t(teks ?? ''), style_class: kelas, y_align: Clutter.ActorAlign.CENTER, ...opsi });
    l.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return l;
}

function labelBungkus(teks, kelas) {
    const l = new St.Label({ text: t(teks ?? ''), style_class: kelas, x_expand: true });
    l.clutter_text.line_wrap = true;
    l.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
    l.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    return l;
}

// Meter kebutuhan (lapar/kotor/energi/bosan): isian halus memakai CSS, bukan
// blok piksel — selaras dengan permintaan tampilan penuh yang tidak piksel.
class BarRapi {
    // peka: warna isi mengikuti tingkat (hijau -> kuning -> merah). `kebalikan`
    // untuk bar yang makin tinggi makin baik (energi).
    constructor({ warna = [126, 231, 135], lebar = 144, tinggi = 8, peka = false, kebalikan = false } = {}) {
        this._peka = peka;
        this._kebalikan = kebalikan;
        this._lebar = lebar;
        this._nilai = 0;
        this.actor = new St.Widget({ width: lebar, height: tinggi, style_class: 'memo-bar-trek',
            layout_manager: new Clutter.BinLayout(), y_align: Clutter.ActorAlign.CENTER });
        // x_expand wajib: tanpanya BinLayout mengabaikan x_align dan isi di tengah.
        this._isi = new St.Widget({ style_class: 'memo-bar-isi', height: tinggi, width: 0,
            x_expand: true, x_align: Clutter.ActorAlign.START });
        this._isi.set_style(`background-color: rgb(${warna.join(',')});`);
        this.actor.add_child(this._isi);
    }

    get nilai() {
        return this._nilai;
    }

    set nilai(v) {
        const n = Math.max(0, Math.min(1, Number(v) || 0));
        if (n === this._nilai)
            return;
        this._nilai = n;
        if (this._peka) {
            const parah = this._kebalikan ? 1 - n : n;
            const [r, g, b] = parah > 0.7 ? [255, 107, 107] : parah > 0.4 ? [255, 180, 84] : [63, 214, 138];
            this._isi.set_style(`background-color: rgb(${r},${g},${b});`);
        }
        this._isi.ease({ width: Math.round(this._lebar * n), duration: 250,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD });
    }
}

function tombol(teks, kelas, aksi, { petunjuk = null, ikon = null } = {}) {
    const isi = new St.BoxLayout({ style_class: 'memo-tombol-isi', y_align: Clutter.ActorAlign.CENTER });
    if (ikon)
        isi.add_child(new St.Icon({ icon_name: ikon, icon_size: 14, y_align: Clutter.ActorAlign.CENTER }));
    for (const [t, k] of [[teks, 'memo-tombol-teks'], [petunjuk, 'memo-kunci']]) {
        if (!t)
            continue;
        const l = label(t, k);
        l.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        isi.add_child(l);
    }
    const b = new St.Button({ child: isi, style_class: `memo-btn ${kelas}`, can_focus: true, reactive: true });
    // Setiap tombol memberi sedikit "tekan" sebelum melenting balik — efek
    // kecil ini konsisten di semua tombol karena ditaruh di helper, bukan
    // di tiap pemanggil. Kurva pegas meniru referensi desain yang dipakai
    // untuk tampilan ini (lihat catatan pelajaran AI lokal soal Nusa).
    b.set_pivot_point(0.5, 0.5);
    b.connect('clicked', () => {
        b.ease({ scale_x: 0.93, scale_y: 0.93, duration: 70, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onComplete: () => b.ease({ scale_x: 1, scale_y: 1, duration: 150, mode: Clutter.AnimationMode.EASE_OUT_BACK }) });
        aksi();
    });
    return b;
}

const PANAH = ['...##...', '..####..', '.######.', '########', '...##...', '...##...', '...##...'];

function ikonPanah(blok = 2) {
    const a = new St.DrawingArea({ width: 8 * blok, height: PANAH.length * blok,
        x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
    a.connect('repaint', () => {
        const cr = a.get_context();
        try {
            cr.setSourceRGBA(0.07, 0.07, 0.07, 1);
            PANAH.forEach((baris, j) => [...baris].forEach((c, i) => {
                if (c === '#')
                    cr.rectangle(i * blok, j * blok, blok, blok);
            }));
            cr.fill();
        } finally {
            cr.$dispose();
        }
    });
    return a;
}

export function avatarPiksel(warna, statusWarna = null, blok = 2) {
    const lebar = BLOB[0].length * blok;
    const tinggi = BLOB.length * blok;
    const a = new St.DrawingArea({ width: lebar + 4, height: tinggi + 2, y_align: Clutter.ActorAlign.CENTER });
    const [r, g, b] = rgb(warna).map(v => v / 255);
    a.connect('repaint', () => {
        const cr = a.get_context();
        try {
            BLOB.forEach((baris, j) => [...baris].forEach((c, i) => {
                if (c === '.')
                    return;
                if (c === '#')
                    cr.setSourceRGBA(r, g, b, 1);
                else
                    cr.setSourceRGBA(0.1, 0.1, 0.12, 1);
                cr.rectangle(4 + i * blok, 2 + j * blok, blok, blok);
                cr.fill();
            }));
            // Mata: dua piksel gelap.
            cr.setSourceRGBA(0.1, 0.1, 0.12, 1);
            cr.rectangle(4 + 3 * blok, 2 + 3 * blok, blok, blok * 2);
            cr.rectangle(4 + 8 * blok, 2 + 3 * blok, blok, blok * 2);
            cr.fill();
            if (statusWarna) {
                const [sr, sg, sb] = rgb(statusWarna).map(v => v / 255);
                cr.setSourceRGBA(0, 0, 0, 1);
                cr.rectangle(0, 0, blok * 3, blok * 3);
                cr.fill();
                cr.setSourceRGBA(sr, sg, sb, 1);
                cr.rectangle(blok * 0.5, blok * 0.5, blok * 2, blok * 2);
                cr.fill();
            }
        } finally {
            cr.$dispose();
        }
    });
    return a;
}

export class PanelMemo {
    constructor(island) {
        this._island = island;
        this._tab = 'beranda';
        this._chatTertunda = null;       // pesan terkirim yang belum dicatat memo-suara
        this._pilihan = null;            // {jenis: 'sesi'|'layanan', id}
        this._selesai = new Map();       // id sesi -> ringkasan, sampai diklik OK
        this._statusLalu = new Map();
        this._store = null;
        this._tanda = '';
        this._target = null;
        this._targetDimuat = false;
        this._targetGagal = false;
        this._targetKotor = false;
        this.kartuIzin = null;
        this.tombolIzin = {};

        // Latar seluruh panel = layar CRT yang sama dengan island.
        this.actor = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_expand: true });
        this._latar = new LatarCrt({ bawah: 28, pendar: 0.16 });
        this.actor.add_child(this._latar.actor);
        this._panelIsi = new St.BoxLayout({ vertical: true, style_class: 'memo-panel', x_expand: true });
        this.actor.add_child(this._panelIsi);
        this._panelIsi.add_child(this._bangunAtas());

        this._isi = new St.Widget({ layout_manager: new Clutter.BinLayout(), x_expand: true });
        this._panelIsi.add_child(this._isi);
        this._panelIsi.add_child(this._bangunMenu());

        // Beranda: kiri Memo hidup, kanan yang butuh perhatian, bawah pintasan.
        this._beranda = new St.BoxLayout({ vertical: true, style_class: 'memo-beranda', x_expand: true });
        this._wajah = this._bangunAvatar();
        this._memo = this._bangunKotakMemo();
        // Satu kolom: agen (bila ada), kebutuhan, kamar, tombol rawat.
        const kanan = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-kolom-kanan' });
        // Status agen ("2 berjalan", "memo-agen mati") di atas kartunya; baris
        // atas panel terlalu sempit untuk tab huruf piksel + jam + status.
        this._statusAtas = label('', 'memo-panel-status');
        kanan.add_child(this._statusAtas);
        this._kartuUtama = new St.BoxLayout({ style_class: 'memo-kartu', x_expand: true });
        this._info = new St.BoxLayout({ vertical: true, style_class: 'memo-info', x_expand: true,
            y_align: Clutter.ActorAlign.CENTER });
        this._kartuUtama.add_child(this._info);
        this._kartuPill = new St.BoxLayout({ style_class: 'memo-kartu memo-kartu-pill' });
        this._kisi = new St.Widget({
            layout_manager: new Clutter.GridLayout({ column_spacing: 8, row_spacing: 8 }),
            y_align: Clutter.ActorAlign.CENTER, x_align: Clutter.ActorAlign.CENTER,
        });
        this._kartuPill.add_child(this._kisi);
        kanan.add_child(this._kartuUtama);
        kanan.add_child(this._kartuPill);
        kanan.add_child(this._memo.kebutuhan);
        kanan.add_child(this._memo.kotak);
        kanan.add_child(this._memo.aksi);
        this._beranda.add_child(kanan);
        this._pintasan = new St.BoxLayout({ style_class: 'memo-pintasan', x_expand: true });
        this.segarkanPintasan();

        this._riwayatTab = this._bangunRiwayat();
        this._chat = this._bangunChat();
        this._atur = this._bangunAtur();
        // Isi Atur berjajar; pintasan di bawahnya.
        const aturKolom = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-kolom-kanan' });
        aturKolom.add_child(this._atur.akar);
        aturKolom.add_child(this._pintasan);
        this._atur.akar = aturKolom;
        this._targetTab = this._bangunTarget();
        this._agenda = this._bangunAgenda();
        this._pengingatDiingat = new Set();
        this._timerJam = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, () => {
            this._jam.text = teksTanggal(GLib.DateTime.new_now_local());
            this._panggung?.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        });
        this._timerPengingat = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
            this.cekPengingat();
            this._dataOrnamen = this.bacaTargetData();
            this._panggung?.queue_repaint();
            if (this.obsidianHidup) {
                const d0 = this.bacaTargetData();
                const d1 = this.tarikDariObsidian(d0);
                if (JSON.stringify(d1) !== JSON.stringify(d0))
                    this.simpanTargetData(d1);
            }
            return GLib.SOURCE_CONTINUE;
        });
        const segarkanPakai = tombol('segarkan', 'memo-btn-gelap', () => this._pakai.segarkan());
        this._pakai = new PemakaianTab({ baca: bacaTeks, tombolSegarkan: segarkanPakai });
        for (const v of [this._beranda, this._riwayatTab.akar, this._chat.akar, this._targetTab.akar, this._pakai.akar, this._atur.akar, this._agenda.akar]) {
            this._isi.add_child(v);
        }
        this.pilihTab('beranda');
    }

    // --- Baris atas: tab kiri, status + suara + pengaturan kanan ---------
    // Jam + titik notifikasi bawaan Ubuntu, dicerminkan dari dateMenu di top
    // bar supaya formatnya selalu sama dengan pengaturan sistem. Diklik:
    // membuka kalender & notifikasi bawaan.
    _bangunJam() {
        const isi = new St.BoxLayout({ style_class: 'memo-jam-isi', y_align: Clutter.ActorAlign.CENTER });
        this._jam = new St.Label({ style_class: 'memo-jam-teks', y_align: Clutter.ActorAlign.CENTER });
        this._titikNotif = new St.Widget({ style_class: 'memo-jam-titik', visible: false,
            y_align: Clutter.ActorAlign.CENTER });
        isi.add_child(this._jam);
        isi.add_child(this._titikNotif);
        this._tombolJam = new St.Button({ style_class: 'memo-jam', can_focus: true, child: isi,
            y_align: Clutter.ActorAlign.CENTER });
        this._tombolJam.connect('clicked', () => this.pilihTab('agenda'));
        this._ikatan = [];
        const dm = Main.panel.statusArea.dateMenu;
        try {
            if (dm?._indicator)
                this._ikatan.push(dm._indicator.bind_property('visible', this._titikNotif, 'visible', GObject.BindingFlags.SYNC_CREATE));
        } catch (e) {
            console.error(`[dynamic-island] jam panel: ${e}`);
        }
        this._jam.text = teksTanggal(GLib.DateTime.new_now_local());
        return this._tombolJam;
    }

    // Ikon sistem bilah atas (Wi-Fi, suara, daya, baterai, ...) sebagai salinan
    // langsung, jadi selalu sama dengan aslinya. Diklik: Pengaturan Cepat
    // bawaan (restart/matikan, kunci layar, Wi-Fi, Bluetooth, ...).
    _bangunIkonSistem() {
        const qs = Main.panel.statusArea.quickSettings;
        const isi = qs?._indicators
            ? new Clutter.Clone({ source: qs._indicators, y_align: Clutter.ActorAlign.CENTER })
            : new St.Icon({ icon_name: 'system-shutdown-symbolic', icon_size: 16 });
        this._tombolSistem = new St.Button({ style_class: 'memo-sistem', can_focus: true, child: isi,
            y_align: Clutter.ActorAlign.CENTER });
        this._tombolSistem.connect('clicked', () => this.pilihTab('agenda'));
        return this._tombolSistem;
    }

    // Sakelar telinga Memo (bin/memo-dengar.py). Mati = mikrofon dilepas.
    _bangunMik() {
        this._ikonMik = new St.Icon({ icon_size: 16, icon_name: 'microphone-disabled-symbolic' });
        this._tombolMik = new St.Button({ style_class: 'memo-sistem memo-mik', can_focus: true, child: this._ikonMik,
            visible: false, y_align: Clutter.ActorAlign.CENTER });
        this._tombolMik.connect('clicked', () => {
            const nyala = bacaJson(KONFIG_DENGAR)?.aktif !== false;
            if (tulis(KONFIG_DENGAR, JSON.stringify({ aktif: !nyala })))
                this._gambarMik(!nyala);
        });
        return this._tombolMik;
    }

    _gambarMik(nyala) {
        this._ikonMik.icon_name = nyala ? 'audio-input-microphone-symbolic' : 'microphone-disabled-symbolic';
        this._tombolMik.accessible_name = t(nyala ? 'Memo mendengarkan; klik untuk mematikan mikrofon' : 'Mikrofon Memo mati; klik untuk menyalakan');
        if (nyala)
            this._tombolMik.add_style_class_name('memo-mik-nyala');
        else
            this._tombolMik.remove_style_class_name('memo-mik-nyala');
    }

    // Tombol hanya tampil bila layanan memo-dengar ada.
    segarkanMik(status) {
        this._tombolMik.visible = !!status;
        this._gambarMik(status === 'siaga' || status === 'mendengar');
    }

    // Tab teks biasa di kiri; jam, ikon sistem, dan suara di kanan. Warna
    // aktif/nonaktif diatur CSS lewat :checked (lihat .memo-tab-teks).
    _bangunAtas() {
        const atas = new St.BoxLayout({ style_class: 'memo-panel-atas', x_expand: true });
        this._tombolTab = {};
        // Chip sub-halaman: dua halaman yang berbagi satu menu bawah.
        this._chip = [];
        for (const grup of [['target', 'riwayat'], ['agenda', 'pakai']]) {
            const baris = new St.BoxLayout({ style_class: 'memo-chip-baris', visible: false });
            for (const id of grup) {
                const c = new St.Button({ style_class: 'memo-tab-crt', can_focus: true,
                    child: label({ target: 'target', riwayat: 'riwayat', agenda: 'sistem', pakai: 'pakai' }[id], 'memo-tab-teks') });
                c.connect('clicked', () => this.pilihTab(id));
                this._tombolTab[id] = c;
                baris.add_child(c);
            }
            this._chip.push([grup, baris]);
            atas.add_child(baris);
        }
        atas.add_child(new St.Widget({ x_expand: true }));
        atas.add_child(this._bangunMik());
        atas.add_child(this._bangunJam());
        atas.add_child(this._bangunIkonSistem());
        return atas;
    }

    // Menu di "lantai kamar": lima tempat.
    _bangunMenu() {
        const menu = new St.BoxLayout({ style_class: 'memo-lantai', x_expand: true });
        menu.layout_manager.homogeneous = true;
        this._menuBawah = [];
        for (const [grup, nama, ikon] of [[['beranda'], 'kamar', 'go-home-symbolic'], [['chat'], 'chat', 'user-available-symbolic'],
            [['target', 'riwayat'], 'agenda', 'x-office-calendar-symbolic'], [['agenda', 'pakai'], 'laptop', 'computer-symbolic'],
            [['atur'], 'atur', 'emblem-system-symbolic']]) {
            const isi = new St.BoxLayout({ vertical: true, x_align: Clutter.ActorAlign.CENTER });
            isi.add_child(new St.Icon({ icon_name: ikon, icon_size: 18, x_align: Clutter.ActorAlign.CENTER }));
            isi.add_child(label(nama, 'memo-lantai-teks', { x_align: Clutter.ActorAlign.CENTER }));
            const b = new St.Button({ style_class: 'memo-lantai-btn', can_focus: true, child: isi, x_expand: true });
            b.connect('clicked', () => this.pilihTab(grup[0]));
            if (grup.length === 1)
                this._tombolTab[grup[0]] = b;
            this._menuBawah.push([grup, b]);
            menu.add_child(b);
        }
        return menu;
    }

    _bangunAvatar() {
        const bingkai = new St.Widget({ layout_manager: new Clutter.BinLayout(), style_class: 'memo-avatar',
            width: 100, height: 80, y_align: Clutter.ActorAlign.CENTER,
            // Diset eksplisit: x_expand milik lencana tidak boleh merambat ke
            // bingkai, kalau tidak wajah melebar ke tengah kartu.
            x_expand: false, y_expand: false });
        const wajah = new RobotFace();
        wajah.actor.x_align = Clutter.ActorAlign.CENTER;
        wajah.actor.y_align = Clutter.ActorAlign.CENTER;
        wajah.setBlinkingEnabled(true);
        bingkai.add_child(wajah.actor);
        const gerak = new Gerak(wajah.actor, { skalaDasar: 2.2, amplitudo: 0.8, pivotY: 0.5, arahPartikel: -1, blokPartikel: 3 });
        const lencana = new St.Label({ style_class: 'memo-lencana', visible: false, x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.START });
        bingkai.add_child(lencana);
        return { bingkai, wajah, gerak, lencana };
    }

    pilihTab(id) {
        this._tab = id;
        if (id === 'beranda')
            this._mulaiKamar();
        if (id === 'beranda' && this._store)
            GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                this.segarkan();
                return GLib.SOURCE_REMOVE;
            });
        const view = { beranda: this._beranda, riwayat: this._riwayatTab.akar, chat: this._chat.akar,
            target: this._targetTab.akar, pakai: this._pakai.akar, atur: this._atur.akar, agenda: this._agenda.akar };
        for (const [k, v] of Object.entries(view))
            v.visible = k === id;
        // Isi tab yang baru dibuka memudar masuk, bukan muncul mendadak.
        const tampil = view[id];
        if (tampil) {
            tampil.opacity = 0;
            tampil.ease({ opacity: 255, duration: 180, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
        }
        for (const [k, b] of Object.entries(this._tombolTab)) {
            if (k === id)
                b.add_style_pseudo_class('checked');
            else
                b.remove_style_pseudo_class('checked');
        }
        for (const [grup, b] of this._menuBawah) {
            if (grup.includes(id))
                b.add_style_pseudo_class('checked');
            else
                b.remove_style_pseudo_class('checked');
        }
        for (const [grup, baris] of this._chip)
            baris.visible = grup.includes(id);
        // Wajah besar ikut pindah ke kartu yang sedang tampil.
        this._wajah.bingkai.get_parent()?.remove_child(this._wajah.bingkai);
        // Beranda kini memakai panggung Memo; wajah besar tidak dipasang.
        const rumah = null;
        if (rumah)
            rumah.insert_child_at_index(this._wajah.bingkai, 0);
        if (id !== 'beranda') {
            this._wajah.lencana.visible = false;
        } else {
            this._tanda = '';
            this.segarkanMemo();
            this.segarkanPintasan();
        }
        if (id === 'chat') {
            this._tandaChat = null;
            this.segarkanChat();
            this.segarkanLampiran();
            global.stage.set_key_focus(this._chat.entri.clutter_text);
        } else if (id === 'riwayat') {
            this.segarkanRiwayat();
        } else if (id === 'target') {
            this.segarkanTarget();
        } else if (id === 'pakai') {
            this._pakai.segarkan();
        } else if (id === 'atur') {
            this.segarkanAtur();
        } else if (id === 'agenda') {
            this._tandaNotif = null;
            this.segarkanAgenda();
            this._mulaiTimerAgenda();
        }
    }

    // --- Beranda: Memo hidup ----------------------------------------------
    // Beranda bento: tiga kartu. Kiri = panggung Memo (kotak); kanan, di bawah
    // kartu agen = kebutuhan + cincin kebahagiaan, lalu aksi (rawat, kontrol).
    _bangunKotakMemo() {
        const kotak = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kotak-memo' });
        const wadahWajah = new St.BoxLayout({ style_class: 'memo-wadah-wajah', x_expand: true, y_expand: true });
        kotak.add_child(wadahWajah);
        // Panggung: badan Memo utuh (warna, aksesori, noda, telur) dan
        // animasi rawat. Panel terbuka = Memo di island, jadi rawat dimainkan
        // di sini, bukan di desktop.
        const panggung = new St.DrawingArea({ x_expand: true, y_expand: true, height: 200, reactive: true });
        // Kotoran di kamar dibersihkan dengan diklik.
        panggung.connect('button-press-event', (_a, ev) => {
            const [ok, x, y] = panggung.transform_stage_point(...ev.get_coords());
            const n = Math.min(3, this._island.hidup?.hayat.kotoran ?? 0);
            const kena = ok && y > panggung.height - 70 &&
                [...Array(n).keys()].some(i => Math.abs(x - this._xKotoran(panggung.width, i) - 12) <= 18);
            if (!kena)
                return Clutter.EVENT_PROPAGATE;
            this._bersihkanKotoran();
            return Clutter.EVENT_STOP;
        });
        panggung.connect('repaint', () => this._gambarPanggung(panggung));
        panggung.connect('destroy', () => {
            this._hentiPanggung();
            if (this._kamarId)
                GLib.source_remove(this._kamarId);
            this._kamarId = 0;
        });
        wadahWajah.add_child(panggung);
        this._panggung = panggung;
        // Saldo koin; diklik membuka Studio (tempat belanjanya).
        const koin = new St.Button({ style_class: 'memo-koin', can_focus: true, x_align: Clutter.ActorAlign.END });
        const isiKoin = new St.BoxLayout({ style_class: 'memo-koin-isi' });
        const ikonKoin = new St.DrawingArea({ width: 15, height: 15, y_align: Clutter.ActorAlign.CENTER });
        ikonKoin.connect('repaint', () => {
            const cr = ikonKoin.get_context();
            try {
                const { warna, baris } = SPRITE.koin;
                const n = parseInt(warna.slice(1), 16);
                cr.setSourceRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
                baris.forEach((b, y) => [...b].forEach((c, x) => {
                    if (c === '#')
                        cr.rectangle(x * 3, y * 3, 3, 3);
                }));
                cr.fill();
            } finally {
                cr.$dispose();
            }
        });
        isiKoin.add_child(ikonKoin);
        const angkaKoin = new St.Label({ text: '', y_align: Clutter.ActorAlign.CENTER });
        isiKoin.add_child(angkaKoin);
        koin.set_child(isiKoin);
        koin.connect('clicked', () => this._island.bukaStudio());
        kotak.add_child(koin);
        const status = labelBungkus('', 'memo-judul-nama');
        kotak.add_child(status);
        // Aktivitas rumah di bawah nama.
        const aktivitas = labelBungkus('', 'memo-langkah');
        kotak.add_child(aktivitas);
        // Wizard Memo baru (pemasangan baru / sesudah Memo meninggal).
        const wizard = new St.BoxLayout({ vertical: true, style_class: 'memo-wizard', visible: false });
        const judulWizard = label('Memo baru! beri nama & pilih rupanya', 'memo-langkah');
        wizard.add_child(judulWizard);
        // Rupa dipilih di Studio Memo (popup layar karakter).
        const tombolStudio = tombol('buka studio', 'memo-btn-terang', () => this._island.bukaStudio());
        wizard.add_child(tombolStudio);
        kotak.add_child(wizard);

        // Kartu kebutuhan: empat bar di kiri, cincin kebahagiaan di kanan.
        const kebutuhan = new St.BoxLayout({ style_class: 'memo-kartu memo-kartu-kebutuhan', x_expand: true });
        const duaKolom = [0, 1].map(() => new St.BoxLayout({ vertical: true, x_expand: true,
            style_class: 'memo-kolom-batang', y_align: Clutter.ActorAlign.CENTER }));
        duaKolom.forEach(k => kebutuhan.add_child(k));
        const batang = {};
        for (const [i, [nama, warna]] of BATANG.entries()) {
            const baris = new St.BoxLayout({ style_class: 'memo-baris-batang' });
            const teks = new St.Label({ text: t(nama), style_class: 'memo-label-kecil', y_align: Clutter.ActorAlign.CENTER });
            const kolom = new St.Bin({ child: teks, width: 52, x_align: Clutter.ActorAlign.START });
            baris.add_child(kolom);
            batang[nama] = new BarRapi({ warna, lebar: 90, tinggi: 8, peka: true, kebalikan: nama === 'energi' });
            baris.add_child(batang[nama].actor);
            duaKolom[Math.floor(i / 2)].add_child(baris);
        }
        const kolomCincin = new St.BoxLayout({ vertical: true, style_class: 'memo-kolom-cincin',
            y_align: Clutter.ActorAlign.CENTER, x_align: Clutter.ActorAlign.CENTER });
        this._skor = 0;
        const cincin = new St.DrawingArea({ width: 58, height: 58, reactive: false,
            x_align: Clutter.ActorAlign.CENTER });
        cincin.connect('repaint', () => this._gambarCincin(cincin));
        kolomCincin.add_child(cincin);
        const kebahagiaan = new St.Label({ text: '', style_class: 'memo-label-kecil', x_align: Clutter.ActorAlign.CENTER });
        kebahagiaan.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        kolomCincin.add_child(kebahagiaan);
        kebutuhan.add_child(kolomCincin);
        this._cincin = cincin;

        // Kartu aksi: "rawat" soal kebutuhan Memo, "kontrol" mengatur Memo/AI.
        const aksi = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-aksi', x_expand: true });
        const rawatAtas = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
        for (const nama of ['makan', 'tidur', 'mandi', 'cebok', 'obat'])
            rawatAtas.add_child(tombol(nama, 'memo-btn-gelap', () => this.rawat(nama)));
        aksi.add_child(rawatAtas);
        // Hanya tampil selagi ada kotoran.
        const bersih = tombol('bersihkan tai', 'memo-btn-terang', () => this._bersihkanKotoran());
        bersih.visible = false;
        aksi.add_child(bersih);
        rawatAtas.layout_manager.homogeneous = true;
        for (const b of rawatAtas.get_children())
            b.x_expand = true;
        const kontrol = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
        kontrol.add_child(tombol('panggil', 'memo-btn-gelap', () => {
            this._island.menu.close();
            this._island.hidup?.panggilKeSini();
        }, { ikon: 'call-start-symbolic' }));
        // Satu tombol: mengajak Memo jalan-jalan (juga selagi panel terbuka),
        // atau menyuruhnya pulang.
        const jalan = tombol('ajak jalan', 'memo-btn-gelap', () => {
            const h = this._island.hidup;
            h?.setAktif(!h.aktif);
            this._hentiPanggung();
            this.segarkanMemo();
        });
        kontrol.add_child(jalan);
        aksi.add_child(kontrol);
        kontrol.layout_manager.homogeneous = true;
        for (const b of kontrol.get_children())
            b.x_expand = true;

        const normal = [...kotak.get_children().filter(c => c !== wizard), kebutuhan, aksi];
        return { kotak, wadahWajah, angkaKoin, bersih, status, batang, jalan, wizard, judulWizard, tombolStudio, normal, aktivitas, kebahagiaan, kebutuhan, aksi };
    }

    // Cincin kebahagiaan (0..1): hijau, kuning, atau merah menurut nilainya.
    _gambarCincin(area) {
        const cr = area.get_context();
        try {
            const l = area.width, h = area.height, r = Math.min(l, h) / 2 - 5, cx = l / 2, cy = h / 2;
            const v = Math.max(0, Math.min(1, this._skor ?? 0));
            cr.setLineWidth(6);
            cr.setLineCap(1);
            cr.setSourceRGBA(0.133, 0.157, 0.224, 1);
            cr.arc(cx, cy, r, 0, 2 * Math.PI);
            cr.stroke();
            if (v > 0.01) {
                if (v > 0.6)
                    cr.setSourceRGBA(0.247, 0.839, 0.541, 1);
                else if (v > 0.35)
                    cr.setSourceRGBA(1, 0.706, 0.329, 1);
                else
                    cr.setSourceRGBA(1, 0.42, 0.42, 1);
                cr.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * v);
                cr.stroke();
            }
            cr.setSourceRGBA(0.918, 0.933, 0.973, 1);
            cr.selectFontFace('monospace', 0, 1);
            cr.setFontSize(13);
            const teks = `${Math.round(v * 100)}%`;
            const e = cr.textExtents(teks);
            cr.moveTo(cx - e.width / 2 - e.xBearing, cy - e.height / 2 - e.yBearing);
            cr.showText(teks);
        } finally {
            cr.$dispose();
        }
    }

    // --- Panggung Memo di Beranda ----------------------------------------

    // Kamar digerakkan hanya selama terlihat; timernya berhenti sendiri.
    _mulaiKamar() {
        if (this._kamarId)
            return;
        this._kamarId = GLib.timeout_add(GLib.PRIORITY_LOW, 125, () => {
            if (this._tab !== 'beranda' || !this._island.menu.isOpen) {
                this._kamarId = 0;
                return GLib.SOURCE_REMOVE;
            }
            if (!this._animPanggung && this._island.hidup?.hayat) {
                this._langkahMemo(this._adegan(this._panggung.width).x, 1 / 8);
                this._panggung.queue_repaint();
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    // Geser Memo satu langkah ke `tujuan` (px); true bila sudah sampai.
    _langkahMemo(tujuan, dt) {
        const r = jalan(this._xMemo ?? tujuan, tujuan, dt);
        this._arah = r.sampai ? 0 : Math.sign(tujuan - r.x);
        this._xMemo = r.x;
        return r.sampai;
    }

    _adegan(l) {
        const h = this._island.hidup;
        const hy = h.hayat;
        return adeganKamar(GLib.get_monotonic_time() / 1e6, l, { lapar: hy.lapar, kotor: hy.kotor,
            kotoran: hy.kotoran, sakit: hy.sakit, tidur: h.kegiatan === 'tidur' });
    }

    // Pelengkap adegan, kotak piksel seperti perabotnya.
    _gambarBenda(cr, a, x, lantai) {
        const kotak = (dx, dy, w, h, r, g, b) => {
            cr.setSourceRGB(r / 255, g / 255, b / 255);
            cr.rectangle(Math.round(x + dx), Math.round(lantai + dy), w, h);
            cr.fill();
        };
        const f = Math.floor(GLib.get_monotonic_time() / 250000);
        if (a.nama === 'tidur') {
            for (let i = 0; i < 1 + f % 3; i++) {
                const dx = 46 + i * 16, dy = -150 - i * 18;
                kotak(dx, dy, 12, 3, 236, 239, 247);
                kotak(dx + 4, dy + 3, 4, 3, 236, 239, 247);
                kotak(dx, dy + 6, 12, 3, 236, 239, 247);
            }
        } else if (a.nama === 'bola') {
            const naik = [0, 22, 36, 22][f % 4];
            kotak(62, -16 - naik, 16, 16, 255, 123, 115);
            kotak(66, -12 - naik, 5, 5, 255, 230, 225);
        } else if (a.nama === 'siram') {
            kotak(44, -52, 22, 16, 140, 160, 190);
            kotak(66, -48, 10, 5, 140, 160, 190);
            for (let i = 0; i < 3; i++)
                kotak(76 + i * 5, -40 + ((f + i) % 4) * 8, 4, 6, 100, 170, 255);
        } else if (a.nama === 'lapar') {
            kotak(44, -158, 52, 40, 236, 239, 247);
            kotak(40, -112, 8, 8, 236, 239, 247);
            kotak(58, -142, 24, 14, 255, 179, 71);
            kotak(62, -148, 16, 6, 210, 140, 60);
        }
    }

    // Satu pintu merawat Memo: tombol di kamar dan perintah lisan/chat.
    rawat(nama) {
        const h = this._island.hidup;
        const opsi = {};
        let diterima = false;
        if (nama === 'makan') {
            this._makanKe ??= 0;
            opsi.jenis = MAKANAN_URUT[this._makanKe++ % MAKANAN_URUT.length];
            diterima = h?.beriMakan(opsi.jenis);
        } else {
            const aksi = { tidur: 'suruhTidur', mandi: 'mandikan', cebok: 'cebok', obat: 'obati' }[nama];
            diterima = aksi ? h?.[aksi]() : false;
        }
        // Animasi kamar hanya berguna selagi panel terlihat.
        if (diterima && this._island.menu?.isOpen)
            this._mainPanggung(nama, opsi);
        this.segarkanMemo();
        return !!diterima;
    }

    _mainPanggung(nama, opsi = {}) {
        this._hentiPanggung();
        // Memo sedang di desktop: perawatannya dimainkan di sana.
        if (this._island.hidup?.diLuar)
            return;
        const lama = { makan: 24, obat: 20 }[nama];
        const rencana = lama ? null : rencanaPerawatan(nama, { x: 0, y: 0 }, { lamaTidur: 48 });
        this._animPanggung = { nama, f: 0, n: lama ?? lamaAtraksi(rencana), rencana, ekspresi: null,
            rute: [...RUTE_RAWAT[nama] ?? []], ...opsi };
        this._animId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1000 / 12), () => {
            const a = this._animPanggung;
            if (!a)
                return GLib.SOURCE_REMOVE;
            if (a.rute.length) {
                if (this._langkahMemo(TEMPAT[a.rute[0]] * this._panggung.width, 1 / 12))
                    a.rute.shift();
            } else {
                a.f++;
            }
            this._panggung.queue_repaint();
            if (a.f < a.n)
                return GLib.SOURCE_CONTINUE;
            this._animId = 0;
            this._animPanggung = null;
            this._panggung.queue_repaint();
            return GLib.SOURCE_REMOVE;
        });
        this._panggung.queue_repaint();
    }

    _hentiPanggung() {
        if (this._animId)
            GLib.source_remove(this._animId);
        this._animId = 0;
        this._animPanggung = null;
    }

    // Ornamen dinding: jam (sinkron jam sistem), kalender bulan ini, dan papan kebiasaan.
    // Data kebiasaan dibaca sekali per menit (cache), tidak setiap frame.
    _gambarOrnamen(cr, W, H) {
        const now = GLib.DateTime.new_now_local();
        const hari = this._hariIni();
        const habits = this._dataOrnamen?.habits ?? [];
        gambarJamDinding(cr, W * 0.12, H * 0.4, 16, now.get_hour(), now.get_minute());
        gambarPapanKebiasaan(cr, W - 220, 10, 72, 48, papanKebiasaan(habits, hari, 7));
        gambarKalenderDinding(cr, W - 130, 10, 66, 64, kisiKalender(now.get_year(), now.get_month(), hari));
    }

    // Dinding biru malam, jendela, lantai kayu, kasur, dan pot — kotak
    // piksel saja, digambar di belakang Memo.
    _gambarKamar(cr, l, t) {
        const kotak = (x, y, w, h, [r, g, b]) => {
            cr.setSourceRGB(r / 255, g / 255, b / 255);
            cr.rectangle(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
            cr.fill();
        };
        const lantai = t - 26;
        kotak(0, 0, l, lantai, [34, 38, 70]);
        kotak(0, lantai, l, 6, [107, 74, 54]);
        kotak(0, lantai + 6, l, t - lantai - 6, [74, 52, 40]);
        const jx = l * TEMPAT.jendela - 78, jy = 30;
        kotak(jx, jy, 70, 62, [107, 74, 54]);
        kotak(jx + 6, jy + 6, 58, 50, [12, 18, 48]);
        kotak(jx + 40, jy + 14, 12, 12, [236, 239, 247]);
        // WC: tangki, dudukan, kaki.
        const wx = l * TEMPAT.wc;
        kotak(wx - 28, lantai - 62, 18, 40, [214, 220, 232]);
        kotak(wx - 14, lantai - 26, 38, 8, [236, 239, 247]);
        kotak(wx - 6, lantai - 18, 22, 18, [214, 220, 232]);
        // Kulkas dua pintu.
        const fx = l * TEMPAT.kulkas;
        kotak(fx - 26, lantai - 104, 52, 104, [170, 190, 205]);
        kotak(fx - 22, lantai - 100, 44, 32, [205, 220, 232]);
        kotak(fx - 22, lantai - 64, 44, 60, [205, 220, 232]);
        kotak(fx + 12, lantai - 92, 5, 16, [90, 105, 125]);
        kotak(fx + 12, lantai - 56, 5, 24, [90, 105, 125]);
        // Kasur.
        const bx = l * TEMPAT.kasur - 74;
        kotak(bx, lantai - 34, 148, 34, [123, 107, 208]);
        kotak(bx, lantai - 44, 148, 10, [236, 239, 247]);
        kotak(bx + 142, lantai - 62, 10, 62, [107, 74, 54]);
        const px = l * TEMPAT.pot - 14;
        kotak(px, lantai - 20, 28, 20, [184, 98, 70]);
        kotak(px + 10, lantai - 44, 8, 24, [47, 150, 92]);
        kotak(px, lantai - 38, 10, 8, [63, 190, 118]);
        kotak(px + 18, lantai - 52, 10, 8, [63, 190, 118]);
    }

    // Perabot di depan Memo: dinding bak mandi dan meja makan.
    _gambarDepan(cr, l, t) {
        const kotak = (x, y, w, h, [r, g, b]) => {
            cr.setSourceRGB(r / 255, g / 255, b / 255);
            cr.rectangle(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
            cr.fill();
        };
        const lantai = t - 26;
        const bx = l * TEMPAT.bak;
        kotak(bx - 70, lantai - 32, 140, 8, [236, 239, 247]);
        kotak(bx - 64, lantai - 24, 128, 18, [150, 200, 225]);
        kotak(bx - 56, lantai - 6, 10, 6, [214, 220, 232]);
        kotak(bx + 46, lantai - 6, 10, 6, [214, 220, 232]);
        const mx = l * TEMPAT.meja;
        kotak(mx - 60, lantai - 26, 120, 8, [150, 104, 70]);
        kotak(mx - 50, lantai - 18, 8, 18, [107, 74, 54]);
        kotak(mx + 42, lantai - 18, 8, 18, [107, 74, 54]);
    }

    _gambarPanggung(area) {
        const cr = area.get_context();
        try {
            const l = area.width, t = area.height;
            const h = this._island.hidup;
            const hy = h?.hayat;
            if (!hy)
                return;
            this._gambarKamar(cr, l, t);
            const s = 0.9;
            cr.scale(s, s);
            const cx = Math.round(l / 2 / s), lantai = Math.round((t - 26) / s);
            this._gambarOrnamen(cr, l / s, t / s);
            for (let i = 0; i < Math.min(3, hy.kotoran ?? 0); i++)
                gambarKotoran(cr, Math.round(this._xKotoran(l, i) / s), lantai);
            if (hy.tahap === 'telur') {
                gambarTelur(cr, cx, lantai, hy.avatar.warna);
                return;
            }
            // Memo sedang jalan-jalan: kamarnya kosong.
            if (h.diLuar) {
                cr.scale(1 / s, 1 / s);
                this._gambarDepan(cr, l, t);
                return;
            }
            const rupa = { ...hy.avatar, kelamin: hy.kelamin, tahap: hy.tahap,
                ukuran: tahapPada(hy, Date.now()).ukuran, kotor: hy.kotor, t: GLib.get_monotonic_time() / 1e6,
                ekspresi: hy.sakit ? 'sakit' : h.kegiatan === 'tidur' ? 'tidur' : 'netral' };
            const a = this._animPanggung;
            const d = this._adegan(l);
            this._xMemo ??= d.x;
            const x = Math.round(this._xMemo / s);
            const jalanKe = a ? (a.rute.length ? this._arah : 0)
                : Math.abs(d.x - this._xMemo) > 1 ? Math.sign(d.x - this._xMemo) : 0;
            const tempat = a ? RUTE_RAWAT[a.nama]?.at(-1) : null;
            // Tinggi dudukan/kasur di tempat tujuan rawat.
            const naik = { kasur: 40, bak: 12, wc: 24, meja: 16 }[tempat] ?? 0;
            const y = Math.round(lantai - (a ? naik : d.naik) / s);
            if (jalanKe) {
                const loncat = Math.abs(Math.sin(rupa.t * 10)) * 8;
                gambarMemo(cr, x, Math.round(lantai - loncat), { ...rupa, gaze: [jalanKe * 0.8, 0] });
                // Dari kulkas ke meja, makanannya dibawa.
                if (a?.nama === 'makan' && a.rute.length === 1)
                    gambarMakanan(cr, x + jalanKe * 66, lantai - 34, a.jenis);
            } else if (!a) {
                gambarMemo(cr, x, y, { ...rupa, ekspresi: d.ekspresi, gaze: d.gaze, sy: d.sy, rz: d.rz });
                this._gambarBenda(cr, d, x, y);
            } else if (a.rencana) {
                const b = bingkaiAtraksi(a.rencana, Math.min(a.f, a.n - 1));
                if (b.ekspresi)
                    a.ekspresi = b.ekspresi;
                const badan = b.badan ?? { x: 0, y: 0, rz: 0, sy: 1 };
                cr.save();
                cr.translate(x, y);
                gambarMemo(cr, badan.x, badan.y, { ...rupa, ekspresi: a.ekspresi ?? rupa.ekspresi, rz: badan.rz, sy: badan.sy,
                    gaze: b.mata ?? [0, 0], kotor: a.nama === 'mandi' ? 0 : rupa.kotor });
                // Properti atraksi berkisi P dengan poros di kaki (0, 0).
                gambarPiksel(cr, b.piksel);
                cr.restore();
            } else if (a.nama === 'makan') {
                const k = a.f;
                gambarMemo(cr, x, y, { ...rupa, ekspresi: k > 8 ? 'senang' : 'mendengar', sy: k > 8 && k % 2 ? 0.92 : 1, gaze: [0.6, 0.5] });
            } else if (a.nama === 'obat') {
                const k = a.f;
                gambarMemo(cr, x, y, { ...rupa, ekspresi: k > 8 ? 'senang' : 'sakit', sy: k === 9 ? 1.1 : 1 });
                cr.setSourceRGB(1, 0.48, 0.45);
                const py = Math.round(y - 130 + Math.min(1, a.f / 8) * 70);
                cr.rectangle(x - 6, py, 12, 6);
                cr.fill();
            }
            cr.scale(1 / s, 1 / s);
            this._gambarDepan(cr, l, t);
            // Makanan di atas meja, makin lama makin habis lalu hilang.
            if (a?.nama === 'makan' && !a.rute.length && a.f < a.n - 6) {
                cr.scale(s, s);
                gambarMakanan(cr, x + 56, Math.round((t - 26 - 26) / s) - 4 * P_ATRAKSI, a.jenis);
            }
        } finally {
            cr.$dispose();
        }
    }

    // Dipanggil saat tab Beranda dibuka dan tiap detik selama panel terbuka.
    _xKotoran(lebar, i) {
        return lebar * 0.64 + i * 30;
    }

    _bersihkanKotoran() {
        this._island.hidup?.bersihkanKotoran();
        this.segarkanMemo();
    }

    _segarkanKoin(d = this.bacaTargetData()) {
        if (this._memo?.angkaKoin)
            this._memo.angkaKoin.text = `${d.koin} ${t('koin')}`;
    }

    segarkanMemo() {
        const h = this._island.hidup;
        const m = this._memo;
        const hy = h?.hayat;
        const nama = hy?.nama ?? 'memo';
        if (!this._animPanggung)
            this._panggung.queue_repaint();
        const baru = !!hy?.perluNama;
        for (const c of m.normal)
            c.visible = !baru;
        m.wizard.visible = baru;
        if (baru) {
            // Memo lama tidak menetas lagi, cukup berkenalan.
            m.judulWizard.text = t(hy.tahap === 'telur' ? 'Memo baru! beri nama & pilih rupanya di Studio'
                : 'Kenalan dulu: nama, jenis kelamin, rupa Memo di Studio');
        }
        this._segarkanKoin();
        m.bersih.visible = (hy?.kotoran ?? 0) > 0;
        m.status.text = !h ? t('memo: -') : hy?.tahap === 'telur' ? `${nama}: ${t('telur')}, ${t('klik untuk menetas')}`
            : hy?.sakit ? `${nama}: ${t('sakit!')}`
            : `${nama} · ${t(hy?.tahap ?? '')} · ${!h.diLuar ? t('di rumah') : t(KATA_KEGIATAN[h.kegiatan] ?? h.kegiatan)}`;
        const k = h?.kebutuhan ?? {};
        for (const [nama, b] of Object.entries(m.batang))
            b.nilai = k[nama] ?? 0;
        m.jalan.get_child().get_children().at(-1).text = t(h?.aktif ? 'suruh pulang' : 'ajak jalan');
        if (h?.aktif)
            m.jalan.add_style_class_name('memo-btn-aktif');
        else
            m.jalan.remove_style_class_name('memo-btn-aktif');
        // Aktivitas rumah + kebahagiaan.
        if (m.aktivitas && h) {
            m.aktivitas.text = hy.tahap === 'telur' ? '' : h.diLuar ? t('Memo sedang jalan-jalan di desktop')
                : t(this._adegan(this._panggung.width).teks);
            const skor = skorKebutuhan({ lapar: k.lapar ?? 0, kotor: k.kotor ?? 0, energi: k.energi ?? 0, bosan: k.bosan ?? 0 });
            m.kebahagiaan.text = t('kebahagiaan');
            this._skor = skor;
            this._cincin?.queue_repaint();
        } else if (m.aktivitas) {
            m.aktivitas.text = '';
            m.kebahagiaan.text = '';
            this._skor = 0;
            this._cincin?.queue_repaint();
        }
    }

    // --- Beranda: pintasan cepat --------------------------------------------
    segarkanPintasan() {
        this._pintasan.destroy_all_children();
        const daftar = bacaPintasan(bacaTeks(`${KONFIG()}/pintasan.json`));
        for (const p of daftar)
            this._pintasan.add_child(this._tombolPintas(p.nama, WARNA_PINTAS[p.jenis], () => this._bukaPintasan(p)));
        this._pintasan.add_child(this._tombolPintas('+ tambah', '#44624a', () => this._suntingPintasan()));
    }

    _tombolPintas(nama, warna, aksi) {
        const isi = new St.BoxLayout({ vertical: true, style_class: 'memo-pintas-isi', x_align: Clutter.ActorAlign.CENTER });
        const ikon = avatarPiksel(warna, null, 2);
        ikon.x_align = Clutter.ActorAlign.CENTER;
        isi.add_child(ikon);
        isi.add_child(label(nama, 'memo-pintas-nama', { x_align: Clutter.ActorAlign.CENTER }));
        const b = new St.Button({ child: isi, style_class: 'memo-pintas', can_focus: true, x_expand: true });
        b.connect('clicked', aksi);
        b._memoNama = nama;
        return b;
    }

    _bukaPintasan(p) {
        const target = p.jenis === 'folder' || p.jenis === 'terminal' ? jalurPenuh(p.target, GLib.get_home_dir()) : p.target;
        let ok = false;
        try {
            [ok] = bukaLaptop(p.jenis, target);
        } catch (e) {
            console.error(`[dynamic-island] pintasan ${p.nama}: ${e}`);
        }
        this._island.menu.close();
        if (!ok)
            this._island.trigger('dialog-warning-symbolic', `Pintasan gagal: ${p.nama}`, 2500);
    }

    // Membuka pintasan.json di penyunting bawaan (dibuat dari bawaan bila belum ada).
    _suntingPintasan() {
        const path = `${KONFIG()}/pintasan.json`;
        try {
            if (!GLib.file_test(path, GLib.FileTest.EXISTS)) {
                GLib.mkdir_with_parents(KONFIG(), 0o700);
                tulis(path, `${JSON.stringify(PINTASAN_BAWAAN, null, 2)}\n`);
            }
            Gio.AppInfo.launch_default_for_uri(Gio.File.new_for_path(path).get_uri(), null);
        } catch (e) {
            console.error(`[dynamic-island] sunting pintasan: ${e}`);
        }
        this._island.menu.close();
    }

    setWarnaLatar(warna) {
        this._latar.setWarna(warna);
    }

    setLatar(latar) {
        this._latar.setLatar(latar);
        const terang = latar && (latar[0] + latar[1] + latar[2] > 384);
        this._wajah?.wajah?.setLightMode(terang);
        if (terang)
            this.actor.add_style_class_name('memo-panel-terang');
        else
            this.actor.remove_style_class_name('memo-panel-terang');
    }

    // --- Ekspresi/gerak cermin island ------------------------------------
    sync(ekspresi) {
        this._wajah.wajah.setExpression(ekspresi);
    }

    setTint(hue, glow) {
        this._wajah.wajah.setTint(hue, glow);
    }

    gerak(nama, opsi = {}) {
        if (!this.actor.mapped)
            return;
        if (nama)
            this._wajah.gerak.main(nama, opsi);
        if (opsi.partikel)
            this._wajah.gerak.partikel(opsi.partikel, opsi.jumlah ?? 1);
    }

    // --- Beranda ---------------------------------------------------------
    segarkan(store) {
        if (store)
            this._store = store;
        store = this._store;
        if (!store)
            return;
        for (const s of store.sesi) {
            const lama = this._statusLalu.get(s.id);
            if (s.status === 'selesai' && lama && lama !== 'selesai')
                this._selesai.set(s.id, { ...s, waktu: Date.now() });
            if (['kerja', 'berpikir', 'tanya', 'butuh_izin'].includes(s.status))
                this._selesai.delete(s.id);
        }
        this._statusLalu = new Map(store.sesi.map(s => [s.id, s.status]));
        for (const [id, info] of this._selesai) {
            if (Date.now() - info.waktu > 10 * 60 * 1000)
                this._selesai.delete(id);
        }
        const jalan = store.sesi.filter(s => ['kerja', 'berpikir', 'tanya', 'butuh_izin'].includes(s.status)).length;
        this._statusAtas.text = !store.hidup ? t('memo-agen mati') : jalan ? `${jalan} ${t('berjalan')}` : '';
        this._statusAtas.visible = !!this._statusAtas.text;

        const tanda = JSON.stringify([store.hidup, store.izin, store.sesi, store.pills, this._pilihan,
            [...this._selesai.keys()], store.demo]);
        if (tanda === this._tanda)
            return;
        this._tanda = tanda;
        this._isiKartuUtama(store);
        this._isiPill(store);
        const u = this._utama(store);
        this._kartuUtama.visible = u.jenis !== 'kosong' || !store.hidup;
        if (u.jenis === 'izin' || u.jenis === 'selesai')
            this._kartuPill.visible = false;
    }

    _utama(store) {
        if (store.izin.length)
            return { jenis: 'izin', izin: store.izin[0] };
        const p = this._pilihan;
        if (p?.jenis === 'layanan') {
            const pill = store.pills.find(x => x.id === p.id);
            if (pill)
                return { jenis: 'layanan', pill };
        }
        if (p?.jenis === 'sesi') {
            const s = store.sesi.find(x => x.id === p.id);
            if (s)
                return this._selesai.has(s.id) ? { jenis: 'selesai', sesi: this._selesai.get(s.id) } : { jenis: 'sesi', sesi: s };
        }
        const [idSelesai, infoSelesai] = [...this._selesai.entries()].pop() ?? [];
        if (idSelesai)
            return { jenis: 'selesai', sesi: infoSelesai };
        const aktif = store.sesi.find(s => ['kerja', 'berpikir', 'tanya'].includes(s.status)) ?? store.sesi[0];
        return aktif ? { jenis: 'sesi', sesi: aktif } : { jenis: 'kosong' };
    }

    _judul(dot, nama, sekunder) {
        const baris = new St.BoxLayout({ style_class: 'memo-judul-baris' });
        baris.add_child(new St.Widget({ style_class: 'memo-titik', style: `background-color: ${dot};`,
            y_align: Clutter.ActorAlign.CENTER }));
        baris.add_child(label(nama, 'memo-judul-nama'));
        if (sekunder)
            baris.add_child(label(sekunder, 'memo-judul-sekunder'));
        return baris;
    }

    _lencana(teks, kelas) {
        const l = this._wajah.lencana;
        l.visible = !!teks;
        l.text = teks ?? '';
        l.style_class = `memo-lencana ${kelas ?? ''}`;
    }

    _isiKartuUtama(store) {
        this._info.destroy_all_children();
        this.kartuIzin = null;
        this.izinPerintah = null;
        this.tombolIzin = {};
        const u = this._utama(store);
        this._kartuUtama.style_class = `memo-kartu memo-kartu-${u.jenis}`;
        this._lencana(null);

        if (!store.hidup) {
            this._info.add_child(this._judul(WARNA_STATUS.galat, 'memo-agen tidak jalan'));
            this._info.add_child(label('systemctl --user start memo-agen', 'memo-langkah memo-langkah-kini'));
            return;
        }
        if (u.jenis === 'kosong') {
            this._info.add_child(this._judul(WARNA_STATUS.idle, 'Belum ada agen bekerja'));
            this._info.add_child(labelBungkus('Sesi Claude Code dan OpenCode muncul di sini, lengkap dengan kartu izinnya.',
                'memo-langkah'));
            return;
        }
        if (u.jenis === 'izin') {
            const iz = u.izin;
            this._lencana('!', 'memo-lencana-izin');
            this._info.add_child(this._judul(WARNA[iz.agen] ?? WARNA.lainnya, iz.proyek || iz.agen,
                `${t(NAMA_AGEN[iz.agen] ?? iz.agen)} ${t('minta izin')}`));
            this.izinPerintah = labelBungkus(iz.perintah || iz.aksi, 'memo-perintah');
            this._info.add_child(this.izinPerintah);
            const baris = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
            for (const [teks, k, kelas, kunci] of [['Tolak', 'deny', 'memo-btn-gelap', '⇧Y'],
                ['Izinkan', 'allow', 'memo-btn-terang', 'Y'], ['Selalu', 'always', 'memo-btn-gelap', null]]) {
                const b = tombol(teks, kelas, () => this._island.jawabIzin(k), { petunjuk: kunci ? `Super+${kunci}` : null });
                this.tombolIzin[k] = b;
                baris.add_child(b);
            }
            this._info.add_child(baris);
            if (store.izin.length > 1)
                this._info.add_child(label(`+${store.izin.length - 1} ${t('izin lain menunggu')}`, 'memo-langkah'));
            this.kartuIzin = this._kartuUtama;
            return;
        }
        if (u.jenis === 'selesai') {
            const s = u.sesi;
            this._lencana('✓', 'memo-lencana-selesai');
            this._info.add_child(this._judul(WARNA[s.agen] ?? WARNA.lainnya, s.proyek || s.agen,
                `${t(NAMA_AGEN[s.agen] ?? s.agen)} ${t('selesai')}`));
            const berkas = (s.file_diubah ?? []).length;
            const kalimat = berkas
                ? `+${s.tambah ?? 0} −${s.kurang ?? 0} · ${berkas} ${t('berkas')}`
                : (s.langkah ?? []).filter(l => l.jenis !== 'info').slice(-1)[0]?.ringkasan ?? 'Tugas selesai.';
            this._info.add_child(labelBungkus(kalimat, 'memo-kalimat-besar'));
            const baris = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
            baris.add_child(tombol('OK', 'memo-btn-gelap', () => {
                this._selesai.delete(s.id);
                this._pilihan = null;
                this.segarkan();
            }));
            this._info.add_child(baris);
            return;
        }
        if (u.jenis === 'layanan') {
            const p = u.pill;
            this._info.add_child(this._judul(WARNA[p.id] ?? p.warna ?? WARNA.lainnya, p.judul, p.aktif ? 'tersambung' : 'belum aktif'));
            this._info.add_child(labelBungkus(p.sub, 'memo-langkah'));
            for (const k of (p.kabar ?? []).slice(0, 3)) {
                const sah = typeof k.url === 'string' && /^https?:\/\//.test(k.url);
                const isi = label(`${sah ? '↗ ' : ''}${k.judul} — ${k.pesan ?? ''}`, 'memo-kabar');
                if (sah) {
                    const b = new St.Button({ child: isi, style_class: 'memo-baris-tautan', x_expand: true, can_focus: true });
                    b.connect('clicked', () => {
                        try {
                            Gio.AppInfo.launch_default_for_uri(k.url, null);
                        } catch (e) {
                            console.error(`[dynamic-island] buka kabar: ${e}`);
                        }
                    });
                    this._info.add_child(b);
                } else {
                    this._info.add_child(isi);
                }
            }
            return;
        }
        // Sesi berjalan: judul + tiga langkah terakhir.
        const s = u.sesi;
        if (['kerja', 'berpikir', 'tanya'].includes(s.status))
            this._lencana('•••', 'memo-lencana-kerja');
        this._info.add_child(this._judul(WARNA_STATUS[s.status] ?? WARNA_STATUS.idle, s.proyek || s.agen,
            `${NAMA_AGEN[s.agen] ?? s.agen} · ${KATA_STATUS[s.status] ?? s.status}`));
        const langkah = (s.langkah ?? []).slice(-3);
        if (!langkah.length)
            this._info.add_child(label(s.prompt || tickerSesi(s), 'memo-langkah'));
        langkah.forEach((l, i) => {
            const kini = i === langkah.length - 1 && ['kerja', 'tanya'].includes(s.status);
            const ikon = kini ? { jalan: 'utilities-terminal-symbolic', edit: 'document-edit-symbolic', baca: 'system-search-symbolic' }[l.jenis] ?? 'utilities-terminal-symbolic' : 'object-select-symbolic';
            const baris = new St.BoxLayout({ style_class: `memo-baris-langkah${kini ? ' memo-langkah-kini' : ''}` });
            baris.add_child(new St.Icon({ icon_name: ikon, icon_size: 14, style_class: 'memo-ikon-langkah' }));
            baris.add_child(label(l.ringkasan, `memo-langkah${kini ? ' memo-langkah-kini' : ''}`, { x_expand: true }));
            this._info.add_child(baris);
        });
        if (s.tambah || s.kurang) {
            const diff = new St.BoxLayout({ style_class: 'memo-baris-diff' });
            diff.add_child(label(`+${s.tambah}`, 'memo-tambah'));
            diff.add_child(label(`−${s.kurang}`, 'memo-kurang'));
            diff.add_child(label(`${(s.file_diubah ?? []).length} berkas`, 'memo-langkah'));
            this._info.add_child(diff);
        }
        if (store.demo)
            this._info.add_child(label('mode demo — data contoh', 'memo-langkah'));
    }

    _pill(id, judul, warna, statusWarna, aksi, terpilih) {
        const [r, g, b] = rgb(warna);
        const isi = new St.BoxLayout({ style_class: 'memo-pill-isi' });
        isi.add_child(avatarPiksel(warna, statusWarna));
        isi.add_child(label(judul, 'memo-pill-teks', { style: `color: rgb(${Math.round(r * 0.6 + 102)},${Math.round(g * 0.6 + 102)},${Math.round(b * 0.6 + 102)});` }));
        const btn = new St.Button({
            child: isi, can_focus: true, style_class: `memo-pill${terpilih ? ' memo-pill-terpilih' : ''}`,
            style: `background-color: rgba(${r},${g},${b},0.14); border-color: rgba(${r},${g},${b},${terpilih ? 0.9 : 0.42});`,
        });
        btn.connect('clicked', aksi);
        btn._memoId = id;
        return btn;
    }

    _isiPill(store) {
        this._kisi.destroy_all_children();
        const grid = this._kisi.layout_manager;
        const daftar = [];
        for (const s of store.sesi.slice(0, 6)) {
            daftar.push(this._pill(s.id, s.proyek || NAMA_AGEN[s.agen] || s.agen, WARNA[s.agen] ?? WARNA.lainnya,
                WARNA_STATUS[s.status], () => {
                    this._pilihan = { jenis: 'sesi', id: s.id };
                    this.segarkan();
                }, this._pilihan?.id === s.id));
        }
        // Layanan yang tidak jalan (mis. GitHub/Vercel/Notion belum
        // tersambung) tidak ditampilkan.
        for (const p of store.pills.filter(x => x.aktif)) {
            daftar.push(this._pill(p.id, p.judul, WARNA[p.id] ?? p.warna ?? WARNA.lainnya, p.aktif ? null : '#6e7681', () => {
                this._pilihan = this._pilihan?.id === p.id ? null : { jenis: 'layanan', id: p.id };
                this.segarkan();
            }, this._pilihan?.id === p.id));
        }
        daftar.slice(0, 8).forEach((b, i) => grid.attach(b, i % 2, Math.floor(i / 2), 1, 1));
        this._kartuPill.visible = daftar.length > 1;
    }

    // Untuk uji: teks yang sedang tampil.
    get teksKartu() {
        const teks = [];
        const jelajah = a => {
            if (a instanceof St.Label && a.visible)
                teks.push(a.text);
            for (const c of a.get_children())
                jelajah(c);
        };
        jelajah(this._info);
        return teks;
    }

    get teksPill() {
        return this._kisi.get_children().map(b => b.get_child().get_children()[1].text);
    }

    // --- Riwayat -----------------------------------------------------------
    _bangunRiwayat() {
        const akar = new St.BoxLayout({ vertical: true, style_class: 'memo-tab-isi', x_expand: true });
        // Kartu angka: berapa kabar per jenis hari ini.
        const statistik = new St.BoxLayout({ style_class: 'memo-baris-kartu', x_expand: true });
        const angka = {};
        for (const id of ['agen', 'kabar', 'notifikasi']) {
            const kartuStat = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-stat', x_expand: true });
            kartuStat.add_child(label(t(id), 'memo-label-kecil'));
            angka[id] = label('0', 'memo-stat-angka');
            angka[id].set_style(`color: ${WARNA_JENIS[id]};`);
            kartuStat.add_child(angka[id]);
            statistik.add_child(kartuStat);
        }
        akar.add_child(statistik);
        const saring = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
        const chip = {};
        for (const id of ['semua', 'agen', 'kabar', 'notifikasi']) {
            chip[id] = tombol(id, 'memo-btn-gelap memo-chip', () => {
                this._saringRiwayat = id;
                this.segarkanRiwayat();
            });
            saring.add_child(chip[id]);
        }
        akar.add_child(saring);
        const daftar = new St.BoxLayout({ vertical: true, style_class: 'memo-daftar-riwayat', x_expand: true });
        const gulir = new St.ScrollView({ style_class: 'memo-gulir memo-gulir-riwayat', x_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, child: daftar });
        akar.add_child(gulir);
        this._saringRiwayat = 'semua';
        return { akar, daftar, chip, angka };
    }

    // Dipanggil saat tab Riwayat dibuka dan tiap ada catatan baru.
    segarkanRiwayat() {
        const r = this._riwayatTab;
        if (!r || this._tab !== 'riwayat')
            return;
        for (const [id, b] of Object.entries(r.chip)) {
            if (id === this._saringRiwayat)
                b.add_style_pseudo_class('checked');
            else
                b.remove_style_pseudo_class('checked');
        }
        const semua = this._island.riwayat?.hariIni('semua') ?? [];
        for (const [id, el] of Object.entries(r.angka))
            el.text = String(semua.filter(e => e.jenis === id).length);
        r.daftar.destroy_all_children();
        const entri = this._island.riwayat?.hariIni(this._saringRiwayat) ?? [];
        if (!entri.length)
            r.daftar.add_child(labelBungkus('Belum ada kabar hari ini.', 'memo-langkah'));
        for (const e of entri)
            r.daftar.add_child(this._barisRiwayat(e));
    }

    _barisRiwayat(e) {
        const baris = new St.BoxLayout({ style_class: 'memo-baris-riwayat', x_expand: true });
        const jam = GLib.DateTime.new_from_unix_local(Math.floor(e.waktu / 1000)).format('%H:%M');
        baris.add_child(label(jam, 'memo-riwayat-jam'));
        baris.add_child(new St.Widget({ style_class: 'memo-riwayat-titik', y_align: Clutter.ActorAlign.CENTER,
            style: `background-color: ${e.warna ?? WARNA_JENIS[e.jenis]};` }));
        baris.add_child(label(e.isi ? `${e.judul} — ${e.isi}` : e.judul, 'memo-riwayat-teks', { x_expand: true }));
        if (e.buka) {
            baris.add_child(tombol(e.buka.jenis === 'url' ? 'buka' : 'folder', 'memo-btn-gelap memo-chip', () => {
                try {
                    bukaLaptop(e.buka.jenis, e.buka.target);
                } catch (err) {
                    console.error(`[dynamic-island] buka riwayat: ${err}`);
                }
                this._island.menu.close();
            }));
        }
        baris._memoJudul = e.isi ? `${e.judul} — ${e.isi}` : e.judul;
        return baris;
    }

    // --- Agenda: notifikasi laptop + kalender --------------------------------
    // Menggantikan popup tanggal bawaan GNOME: daftar notifikasi sistem (bisa
    // dibuka, ditutup, dibersihkan) di kiri, kalender bulanan di kanan. Datanya
    // dibaca langsung dari Main.messageTray, sama seperti yang dipantau island.
    _bangunAgenda() {
        const akar = new St.BoxLayout({ style_class: 'memo-baris-kartu', x_expand: true });
        // Kiri: kontrol sistem buatan Memo (volume, kecerahan, Wi-Fi, Bluetooth, restart, daya).
        this._kartuSistem = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-sistem' });
        this._bangunKontrol(this._kartuSistem);
        akar.add_child(this._kartuSistem);
        // Kanan: kalender di atas, notifikasi laptop di bawah.
        const kanan = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-kolom-kanan' });
        kanan.add_child(this._bangunKalender());
        const kiri = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-notif', x_expand: true });
        const kepala = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        this._judulNotif = label('NOTIFIKASI', 'memo-label-kelompok', { x_expand: true });
        kepala.add_child(this._judulNotif);
        kepala.add_child(tombol('bersihkan', 'memo-btn-gelap memo-chip', () => this._bersihkanNotif()));
        kiri.add_child(kepala);
        this._daftarNotif = new St.BoxLayout({ vertical: true, style_class: 'memo-daftar-notif', x_expand: true });
        const gulir = new St.ScrollView({ style_class: 'memo-gulir memo-gulir-notif', x_expand: true, y_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, child: this._daftarNotif });
        kiri.add_child(gulir);
        kanan.add_child(kiri);
        akar.add_child(kanan);
        this._tandaNotif = null;
        return { akar };
    }

    _aksiDaya(jenis) {
        this._island.menu.close();
        const sesi = (metode, param = null) => Gio.DBus.session.call('org.gnome.SessionManager',
            '/org/gnome/SessionManager', 'org.gnome.SessionManager', metode, param, null,
            Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
                try {
                    c.call_finish(r);
                } catch (e) {
                    console.error(`[dynamic-island] daya ${jenis}: ${e}`);
                }
            });
        if (jenis === 'restart') {
            sesi('Reboot');
        } else if (jenis === 'matikan') {
            sesi('Shutdown');
        } else if (jenis === 'keluar') {
            sesi('Logout', new GLib.Variant('(u)', [0]));
        } else if (jenis === 'suspend') {
            Gio.DBus.system.call('org.freedesktop.login1', '/org/freedesktop/login1',
                'org.freedesktop.login1.Manager', 'Suspend', new GLib.Variant('(b)', [true]), null,
                Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
                    try {
                        c.call_finish(r);
                    } catch (e) {
                        console.error(`[dynamic-island] suspend: ${e}`);
                    }
                });
        }
    }

    // --- Kontrol sistem buatan Memo -------------------------------------------
    // Menggantikan kisi Pengaturan Cepat bawaan GNOME (yang tingginya tidak bisa
    // diatur dan terpotong di layar). Semuanya memakai alat standar sistem:
    // nmcli, rfkill, bluetoothctl, wpctl, powerprofilesctl, gsettings, dan D-Bus.
    _jalankan(perintah, selesai = null) {
        try {
            const p = Gio.Subprocess.new(['bash', '-c', perintah],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            p.communicate_utf8_async(null, null, (proc, res) => {
                try {
                    const [, keluar] = proc.communicate_utf8_finish(res);
                    selesai?.(keluar ?? '');
                } catch (e) {
                    console.error(`[dynamic-island] perintah gagal: ${e}`);
                }
            });
        } catch (e) {
            console.error(`[dynamic-island] tidak bisa menjalankan perintah: ${e}`);
        }
    }

    _bangunKontrol(kartu) {
        // Judul kelompok dengan garis tipis di kanan, supaya bagian terpisah jelas.
        const kepalaBagian = teks => {
            const baris = new St.BoxLayout({ style_class: 'memo-kepala-bagian', x_expand: true });
            const judul = label(teks, 'memo-label-kelompok');
            judul.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
            baris.add_child(judul);
            baris.add_child(new St.Widget({ style_class: 'memo-garis', x_expand: true, y_align: Clutter.ActorAlign.CENTER }));
            kartu.add_child(baris);
        };
        // Tombol selebar sisa baris, isinya di tengah.
        const lebar = (b, tambahan = '') => {
            b.x_expand = true;
            b.child.x_align = Clutter.ActorAlign.CENTER;
            if (tambahan)
                b.add_style_class_name(tambahan);
            return b;
        };
        const kon = this._kon = { ubin: {}, wifi: '', bt: '', pp: '', kbd: 0, sibuk: false, terakhirGeser: 0,
            setel: false, vol: null, ter: null, mute: false, bl: null, ikonVol: null, tungguVol: 0, tungguTer: 0,
            persenVol: null, persenTer: null };
        kepalaBagian('PENGATURAN CEPAT');

        // Aksi cepat.
        const aksi = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        aksi.layout_manager.homogeneous = true;
        aksi.add_child(lebar(tombol('tangkap layar', 'memo-btn-gelap', () => {
            this._island.menu.close();
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, 350, () => {
                try {
                    Main.screenshotUI.open();
                } catch (e) {
                    console.error(`[dynamic-island] tangkap layar: ${e}`);
                }
                return GLib.SOURCE_REMOVE;
            });
        }, { ikon: 'camera-photo-symbolic' })));
        aksi.add_child(lebar(tombol('pengaturan', 'memo-btn-gelap', () => {
            this._island.menu.close();
            this._jalankan('gnome-control-center');
        }, { ikon: 'preferences-system-symbolic' })));
        aksi.add_child(lebar(tombol('kunci', 'memo-btn-gelap', () => {
            this._island.menu.close();
            Gio.DBus.session.call('org.gnome.ScreenSaver', '/org/gnome/ScreenSaver', 'org.gnome.ScreenSaver',
                'Lock', null, null, Gio.DBusCallFlags.NONE, -1, null, null);
        }, { ikon: 'system-lock-screen-symbolic' })));
        kartu.add_child(aksi);

        // Slider volume dan kecerahan.
        const barisSlider = (ikonNama, ikonKlik) => {
            const baris = new St.BoxLayout({ style_class: 'memo-sifat-baris', x_expand: true });
            const ikon = new St.Icon({ icon_name: ikonNama, icon_size: 18, y_align: Clutter.ActorAlign.CENTER });
            const b = new St.Button({ style_class: 'memo-bulat', can_focus: true, child: ikon, y_align: Clutter.ActorAlign.CENTER });
            if (ikonKlik)
                b.connect('clicked', ikonKlik);
            const slider = new Slider(0.5);
            slider.add_style_class_name('memo-slider');
            slider.x_expand = true;
            slider.y_align = Clutter.ActorAlign.CENTER;
            const persen = new St.Label({ text: '', style_class: 'memo-slider-persen', y_align: Clutter.ActorAlign.CENTER });
            slider.connect('notify::value', () => {
                persen.text = `${Math.round(slider.value * 100)}%`;
            });
            baris.add_child(b);
            baris.add_child(slider);
            baris.add_child(persen);
            kartu.add_child(baris);
            return { slider, ikon, persen };
        };
        const v = barisSlider('audio-volume-high-symbolic', () => this._jalankan('wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle', () => this._segarkanKontrol(true)));
        kon.vol = v.slider;
        kon.ikonVol = v.ikon;
        kon.vol.connect('notify::value', () => {
            if (kon.setel)
                return;
            kon.terakhirGeser = Date.now();
            if (kon.tungguVol)
                GLib.source_remove(kon.tungguVol);
            kon.tungguVol = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
                kon.tungguVol = 0;
                this._jalankan(`wpctl set-volume @DEFAULT_AUDIO_SINK@ ${kon.vol.value.toFixed(2)}`);
                return GLib.SOURCE_REMOVE;
            });
        });
        const c = barisSlider('display-brightness-symbolic', null);
        kon.ter = c.slider;
        kon.ter.connect('notify::value', () => {
            if (kon.setel || !kon.bl)
                return;
            kon.terakhirGeser = Date.now();
            if (kon.tungguTer)
                GLib.source_remove(kon.tungguTer);
            kon.tungguTer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 120, () => {
                kon.tungguTer = 0;
                const nilai = Math.max(Math.round(kon.bl.maks * 0.05), Math.round(kon.bl.maks * kon.ter.value));
                Gio.DBus.system.call('org.freedesktop.login1', '/org/freedesktop/login1/session/auto',
                    'org.freedesktop.login1.Session', 'SetBrightness', new GLib.Variant('(ssu)', ['backlight', kon.bl.nama, nilai]),
                    null, Gio.DBusCallFlags.NONE, -1, null, null);
                return GLib.SOURCE_REMOVE;
            });
        });

        // Ubin sakelar, dua kolom.
        const ubin = (id, judul, ikon, klik) => {
            const isi = new St.BoxLayout({ style_class: 'memo-ubin-isi', y_align: Clutter.ActorAlign.CENTER,
                x_align: Clutter.ActorAlign.START });
            const lencana = new St.Bin({ style_class: 'memo-ubin-lencana', y_align: Clutter.ActorAlign.CENTER,
                child: new St.Icon({ icon_name: ikon, icon_size: 16 }) });
            isi.add_child(lencana);
            const kolom = new St.BoxLayout({ vertical: true, x_expand: true, y_align: Clutter.ActorAlign.CENTER });
            kolom.add_child(new St.Label({ text: t(judul), style_class: 'memo-ubin-judul' }));
            const sub = new St.Label({ text: '', style_class: 'memo-ubin-sub' });
            sub.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            kolom.add_child(sub);
            isi.add_child(kolom);
            const b = new St.Button({ style_class: 'memo-ubin', can_focus: true, x_expand: true, child: isi });
            b.connect('clicked', klik);
            kon.ubin[id] = { b, sub };
            return b;
        };
        const warna = new Gio.Settings({ schema_id: 'org.gnome.settings-daemon.plugins.color' });
        const tampil = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
        const notif = new Gio.Settings({ schema_id: 'org.gnome.desktop.notifications' });
        const segar = () => this._segarkanKontrol(true);
        const daftar = [
            ['wifi', 'Wi-Fi', 'network-wireless-symbolic', () =>
                this._jalankan(`nmcli radio wifi ${kon.wifi === 'enabled' ? 'off' : 'on'}`, segar)],
            ['bt', 'Bluetooth', 'bluetooth-active-symbolic', () =>
                this._jalankan(kon.bt === 'yes' ? 'rfkill unblock bluetooth; sleep 1; bluetoothctl power on' : 'rfkill block bluetooth', segar)],
            ['malam', 'Cahaya malam', 'night-light-symbolic', () => {
                warna.set_boolean('night-light-enabled', !warna.get_boolean('night-light-enabled'));
                segar();
            }],
            ['gelap', 'Mode gelap', 'weather-clear-night-symbolic', () => {
                tampil.set_string('color-scheme', tampil.get_string('color-scheme') === 'prefer-dark' ? 'default' : 'prefer-dark');
                segar();
            }],
            ['dnd', 'Jangan ganggu', 'notifications-disabled-symbolic', () => {
                notif.set_boolean('show-banners', !notif.get_boolean('show-banners'));
                segar();
            }],
            ['pesawat', 'Mode pesawat', 'airplane-mode-symbolic', () =>
                this._jalankan(kon.wifi === 'disabled' && kon.bt === 'yes' ? 'rfkill unblock all' : 'rfkill block all', segar)],
            ['daya', 'Mode daya', 'power-profile-balanced-symbolic', () => {
                const urut = ['balanced', 'performance', 'power-saver'];
                const berikut = urut[(urut.indexOf(kon.pp) + 1) % urut.length];
                this._jalankan(`powerprofilesctl set ${berikut}`, segar);
            }],
            ['kbd', 'Lampu keyboard', 'keyboard-brightness-symbolic', () =>
                this._jalankan(`gdbus call --session --dest org.gnome.SettingsDaemon.Power --object-path /org/gnome/SettingsDaemon/Power --method org.freedesktop.DBus.Properties.Set org.gnome.SettingsDaemon.Power.Keyboard Brightness "<int32 ${kon.kbd > 0 ? 0 : 100}>"`, segar)],
        ];
        const kisi = new St.Widget({ x_expand: true,
            layout_manager: new Clutter.GridLayout({ column_homogeneous: true, column_spacing: 8, row_spacing: 8 }) });
        daftar.forEach(([id, judul, ikon, klik], i) =>
            kisi.layout_manager.attach(ubin(id, judul, ikon, klik), i % 2, Math.floor(i / 2), 1, 1));
        kartu.add_child(kisi);
        this._kon.settings = { warna, tampil, notif };

        // Restart layanan: dua baris, supaya muat di kartu.
        kepalaBagian('RESTART');
        const rs = (nama, skrip) => lebar(tombol(nama, 'memo-btn-gelap', () => this._jalankan(skrip, segar), { ikon: 'view-refresh-symbolic' }));
        const rs1 = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        rs1.layout_manager.homogeneous = true;
        rs1.add_child(rs('wifi', 'nmcli radio wifi off; sleep 2; nmcli radio wifi on'));
        rs1.add_child(rs('bluetooth', 'rfkill block bluetooth; sleep 1; rfkill unblock bluetooth; sleep 2; bluetoothctl power on'));
        kartu.add_child(rs1);
        const rs2 = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        rs2.layout_manager.homogeneous = true;
        rs2.add_child(rs('jaringan', 'nmcli networking off; sleep 2; nmcli networking on'));
        rs2.add_child(rs('audio', 'systemctl --user restart wireplumber pipewire pipewire-pulse'));
        kartu.add_child(rs2);

        // Daya sistem: dialog konfirmasi GNOME yang muncul, bukan langsung dijalankan.
        kepalaBagian('DAYA');
        const daya = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        daya.layout_manager.homogeneous = true;
        for (const [nama, ikon, jenis] of [['suspend', 'weather-clear-night-symbolic', 'suspend'],
            ['restart', 'system-reboot-symbolic', 'restart'], ['matikan', 'system-shutdown-symbolic', 'matikan'],
            ['keluar', 'system-log-out-symbolic', 'keluar']])
            daya.add_child(lebar(tombol(nama, 'memo-btn-gelap', () => this._aksiDaya(jenis), { ikon }), jenis === 'matikan' ? 'memo-btn-bahaya' : ''));
        kartu.add_child(daya);
    }

    // Baca keadaan sistem lewat satu perintah, lalu perbarui ubin dan slider.
    _segarkanKontrol(paksa = false) {
        const kon = this._kon;
        if (!kon || kon.sibuk || this._tab !== 'agenda')
            return;
        kon.sibuk = true;
        const skrip = [
            'echo "wifi=$(nmcli radio wifi 2>/dev/null)"',
            'echo "ssid=$(nmcli -t -f ACTIVE,SSID dev wifi list --rescan no 2>/dev/null | grep \'^yes\' | head -1 | cut -d: -f2-)"',
            'echo "bt=$(rfkill list bluetooth 2>/dev/null | grep -m1 \'Soft blocked\' | awk \'{print $3}\')"',
            'echo "pp=$(powerprofilesctl get 2>/dev/null)"',
            'echo "vol=$(wpctl get-volume @DEFAULT_AUDIO_SINK@ 2>/dev/null)"',
            'echo "kbd=$(gdbus call --session --dest org.gnome.SettingsDaemon.Power --object-path /org/gnome/SettingsDaemon/Power --method org.freedesktop.DBus.Properties.Get org.gnome.SettingsDaemon.Power.Keyboard Brightness 2>/dev/null)"',
            'echo "bl=$(ls /sys/class/backlight 2>/dev/null | head -1)"',
            'echo "bri=$(cat /sys/class/backlight/*/brightness 2>/dev/null | head -1)"',
            'echo "bmax=$(cat /sys/class/backlight/*/max_brightness 2>/dev/null | head -1)"',
        ].join('; ');
        this._jalankan(skrip, keluar => {
            kon.sibuk = false;
            if (!this._kon)
                return;
            const d = {};
            for (const baris of keluar.split('\n')) {
                const m = baris.match(/^(\w+)=(.*)$/);
                if (m)
                    d[m[1]] = m[2].trim();
            }
            kon.wifi = d.wifi ?? '';
            kon.bt = d.bt ?? '';
            kon.pp = d.pp ?? '';
            kon.kbd = parseInt((d.kbd ?? '').match(/-?\d+/)?.[0] ?? '0', 10) || 0;
            const aktif = (id, nyala, sub) => {
                const u = kon.ubin[id];
                if (!u)
                    return;
                if (nyala)
                    u.b.add_style_pseudo_class('checked');
                else
                    u.b.remove_style_pseudo_class('checked');
                if (sub !== undefined)
                    u.sub.text = sub;
            };
            aktif('wifi', kon.wifi === 'enabled', kon.wifi === 'enabled' ? (d.ssid || t('mati')) : t('mati'));
            aktif('bt', kon.bt === 'no', kon.bt === 'no' ? t('nyala') : t('mati'));
            aktif('pesawat', kon.wifi === 'disabled' && kon.bt === 'yes', kon.wifi === 'disabled' && kon.bt === 'yes' ? t('nyala') : t('mati'));
            aktif('daya', kon.pp !== 'balanced' && kon.pp !== '', kon.pp);
            aktif('kbd', kon.kbd > 0, kon.kbd > 0 ? t('nyala') : t('mati'));
            const s = kon.settings;
            if (s) {
                aktif('malam', s.warna.get_boolean('night-light-enabled'), s.warna.get_boolean('night-light-enabled') ? t('nyala') : t('mati'));
                aktif('gelap', s.tampil.get_string('color-scheme') === 'prefer-dark', s.tampil.get_string('color-scheme') === 'prefer-dark' ? t('nyala') : t('mati'));
                aktif('dnd', !s.notif.get_boolean('show-banners'), !s.notif.get_boolean('show-banners') ? t('nyala') : t('mati'));
            }
            // Slider: jangan menimpa nilai saat pengguna sedang menggeser.
            if (Date.now() - kon.terakhirGeser > 1500) {
                kon.setel = true;
                const vol = parseFloat((d.vol ?? '').match(/[\d.]+/)?.[0] ?? '');
                kon.mute = /MUTED/.test(d.vol ?? '');
                if (Number.isFinite(vol))
                    kon.vol.value = Math.max(0, Math.min(1, vol));
                kon.ikonVol.icon_name = kon.mute ? 'audio-volume-muted-symbolic' : 'audio-volume-high-symbolic';
                const bri = parseInt(d.bri, 10), maks = parseInt(d.bmax, 10);
                if (d.bl && bri >= 0 && maks > 0) {
                    kon.bl = { nama: d.bl, maks };
                    kon.ter.value = Math.max(0, Math.min(1, bri / maks));
                }
                kon.setel = false;
            }
        });
    }

    _notifikasiSistem() {
        const hasil = [];
        try {
            for (const src of Main.messageTray.getSources()) {
                for (const n of (src.notifications ?? []))
                    hasil.push({ src, n });
            }
        } catch (e) {
            console.error(`[dynamic-island] baca notifikasi: ${e}`);
        }
        hasil.sort((a, b) => (b.n.datetime?.to_unix?.() ?? 0) - (a.n.datetime?.to_unix?.() ?? 0));
        return hasil;
    }

    // Isi notifikasi kadang berisi markup Pango; tampilkan sebagai teks biasa.
    _teksBersih(s, maks = 160) {
        const bersih = String(s ?? '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
        return bersih.length > maks ? `${bersih.slice(0, maks - 1)}…` : bersih;
    }

    segarkanAgenda() {
        if (!this._daftarNotif || this._tab !== 'agenda')
            return;
        this._segarkanKontrol();
        const daftar = this._notifikasiSistem();
        const tanda = daftar.map(({ n }) => `${n.title}|${n.body}|${n.datetime?.to_unix?.()}`).join('\n');
        this._judulNotif.text = `${t('NOTIFIKASI')} · ${daftar.length}`;
        if (tanda === this._tandaNotif)
            return;
        this._tandaNotif = tanda;
        this._daftarNotif.destroy_all_children();
        if (!daftar.length) {
            this._daftarNotif.add_child(labelBungkus('Tidak ada notifikasi.', 'memo-langkah'));
            return;
        }
        for (const x of daftar)
            this._daftarNotif.add_child(this._barisNotif(x));
    }

    _barisNotif({ src, n }) {
        const baris = new St.BoxLayout({ style_class: 'memo-notif', x_expand: true });
        let ikon;
        try {
            const gi = n.gicon ?? src.icon ?? null;
            ikon = gi ? new St.Icon({ gicon: gi, icon_size: 28, y_align: Clutter.ActorAlign.START })
                : new St.Icon({ icon_name: 'preferences-system-notifications-symbolic', icon_size: 24, y_align: Clutter.ActorAlign.START });
        } catch (e) {
            ikon = new St.Icon({ icon_name: 'preferences-system-notifications-symbolic', icon_size: 24, y_align: Clutter.ActorAlign.START });
        }
        baris.add_child(ikon);
        const kolom = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-notif-teks' });
        const judul = new St.Label({ text: this._teksBersih(n.title || src.title || 'Notifikasi', 80), style_class: 'memo-notif-judul' });
        judul.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        kolom.add_child(judul);
        const isi = this._teksBersih(n.body);
        if (isi) {
            const l = new St.Label({ text: isi, style_class: 'memo-notif-isi', x_expand: true });
            l.clutter_text.line_wrap = true;
            l.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            l.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            kolom.add_child(l);
        }
        const jam = n.datetime?.to_local?.().format('%H:%M') ?? '';
        const asal = this._teksBersih(src.title ?? '', 40);
        kolom.add_child(new St.Label({ text: [asal, jam].filter(Boolean).join(' · '), style_class: 'memo-notif-meta' }));
        const buka = new St.Button({ style_class: 'memo-notif-buka', can_focus: true, x_expand: true, child: kolom });
        buka.connect('clicked', () => {
            try {
                n.activate();
            } catch (e) {
                console.error(`[dynamic-island] buka notifikasi: ${e}`);
            }
            this._island.menu.close();
        });
        baris.add_child(buka);
        baris.add_child(tombol('✕', 'memo-btn-gelap memo-chip', () => {
            try {
                n.destroy();
            } catch (e) {
                console.error(`[dynamic-island] tutup notifikasi: ${e}`);
            }
            this._tandaNotif = null;
            this.segarkanAgenda();
        }));
        return baris;
    }

    _bersihkanNotif() {
        for (const { n } of this._notifikasiSistem()) {
            try {
                n.destroy();
            } catch (e) {
                console.error(`[dynamic-island] bersihkan notifikasi: ${e}`);
            }
        }
        this._tandaNotif = null;
        this.segarkanAgenda();
    }

    _mulaiTimerAgenda() {
        if (this._timerAgenda)
            return;
        this._timerAgenda = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2, () => {
            if (this._tab !== 'agenda') {
                this._timerAgenda = null;
                return GLib.SOURCE_REMOVE;
            }
            this.segarkanAgenda();
            return GLib.SOURCE_CONTINUE;
        });
    }

    // Kalender bulanan: minggu mulai Minggu seperti kalender bawaan.
    _bangunKalender() {
        const kartu = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-kalender' });
        const kini = GLib.DateTime.new_now_local();
        this._kalBulan = GLib.DateTime.new_local(kini.get_year(), kini.get_month(), 1, 0, 0, 0);
        const kepala = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        kepala.add_child(tombol('‹', 'memo-btn-gelap memo-chip', () => this._geserBulan(-1)));
        this._labelBulan = new St.Label({ style_class: 'memo-kal-bulan', x_expand: true, x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER });
        kepala.add_child(this._labelBulan);
        kepala.add_child(tombol('›', 'memo-btn-gelap memo-chip', () => this._geserBulan(1)));
        kartu.add_child(kepala);
        this._gridKal = new St.Widget({ style_class: 'memo-kal-grid', x_expand: true,
            layout_manager: new Clutter.GridLayout({ column_homogeneous: true, row_homogeneous: true, column_spacing: 4, row_spacing: 4 }) });
        kartu.add_child(this._gridKal);
        this._labelHariIni = new St.Label({ style_class: 'memo-langkah' });
        kartu.add_child(this._labelHariIni);
        kartu.add_child(tombol('hari ini', 'memo-btn-gelap memo-chip', () => {
            const n = GLib.DateTime.new_now_local();
            this._kalBulan = GLib.DateTime.new_local(n.get_year(), n.get_month(), 1, 0, 0, 0);
            this._isiKalender();
        }));
        this._isiKalender();
        return kartu;
    }

    _geserBulan(d) {
        this._kalBulan = this._kalBulan.add_months(d);
        this._isiKalender();
    }

    _isiKalender() {
        const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const th = this._kalBulan.get_year(), bl = this._kalBulan.get_month();
        this._labelBulan.text = `${BULAN[bl - 1]} ${th}`;
        this._gridKal.destroy_all_children();
        const grid = this._gridKal.layout_manager;
        HARI.forEach((h, c) => grid.attach(new St.Label({ text: h, style_class: 'memo-kal-judul-hari',
            x_align: Clutter.ActorAlign.CENTER }), c, 0, 1, 1));
        const awal = this._kalBulan.get_day_of_week() % 7;          // Minggu = 0
        const jumlah = GLib.Date.get_days_in_month(bl, th);
        const sebelum = GLib.Date.get_days_in_month(bl === 1 ? 12 : bl - 1, bl === 1 ? th - 1 : th);
        const n = GLib.DateTime.new_now_local();
        for (let i = 0; i < 42; i++) {
            const hari = i - awal + 1;
            let teks, kelas = 'memo-kal-hari';
            if (hari < 1) {
                teks = String(sebelum + hari);
                kelas += ' memo-kal-hari-lain';
            } else if (hari > jumlah) {
                teks = String(hari - jumlah);
                kelas += ' memo-kal-hari-lain';
            } else {
                teks = String(hari);
                if (hari === n.get_day_of_month() && bl === n.get_month() && th === n.get_year())
                    kelas += ' memo-kal-hari-ini';
            }
            grid.attach(new St.Label({ text: teks, style_class: kelas, x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER }), i % 7, 1 + Math.floor(i / 7), 1, 1);
        }
        this._labelHariIni.text = `${NAMA_HARI[n.get_day_of_week() % 7]}, ${n.get_day_of_month()} ${BULAN[n.get_month() - 1]} ${n.get_year()}`;
    }

    // --- Chat ------------------------------------------------------------
    // Obrolan bergulir (50 terakhir), status, tindakan cepat, lampiran, masukan.
    _bangunChat() {
        const akar = new St.BoxLayout({ vertical: true, style_class: 'memo-tab-isi', x_expand: true });
        const riwayat = new St.BoxLayout({ vertical: true, style_class: 'memo-riwayat', x_expand: true });
        // Spacer elastis di atas pesan: saat obrolan masih pendek, ia yang
        // menyerap ruang kosong, jadi pesan menempel ke bawah dekat kotak
        // ketik, bukan mengambang di puncak kotak yang tinggi tetap. Begitu
        // pesan sudah memenuhi/melebihi tinggi kotak, spacer otomatis gepeng
        // dan perilaku gulirnya sama seperti biasa (pola yang sama dipakai
        // mendatar di baris tab, lihat `_bangunAtas`).
        const bungkus = new St.BoxLayout({ vertical: true, x_expand: true });
        bungkus.add_child(new St.Widget({ y_expand: true }));
        bungkus.add_child(riwayat);
        const gulir = new St.ScrollView({ style_class: 'memo-gulir memo-gulir-chat', x_expand: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, child: bungkus });
        // Header: judul, bersihkan, dan layar penuh. Tinggi area chat ikut berubah
        // saat layar penuh (lihat _segarkanPenuh).
        const header = new St.BoxLayout({ style_class: 'memo-chat-header', x_expand: true });
        header.add_child(label('Chat Memo', 'memo-chat-judul', { x_expand: true }));
        header.add_child(tombol('bersihkan', 'memo-btn-gelap memo-chip', () => {
            tulis(`${SHM}/memo-ngobrol.riwayat.json`, '[]');
            this._chatTertunda = null;
            this._tandaChat = null;
            this.segarkanChat();
        }));
        this._btnPenuh = tombol('layar penuh', 'memo-btn-gelap memo-chip', () => this._togelPenuh());
        header.add_child(this._btnPenuh);
        akar.add_child(header);
        akar.add_child(gulir);
        // Isi bertambah (pesan baru) -> gulir ke pesan terbaru. Menunggu
        // ukuran isi berubah, bukan idle: saat idle tata letak belum selesai.
        gulir.vadjustment.connect('notify::upper', adj => {
            adj.value = adj.upper - adj.page_size;
        });
        const status = label('', 'memo-langkah');
        akar.add_child(status);
        const tindakan = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
        for (const [teks, perintah] of TINDAKAN) {
            tindakan.add_child(tombol(teks, 'memo-btn-gelap memo-chip', () => {
                tulis(`${SHM}/memo-ngobrol.teks`, perintah);
                this.segarkanChat({ kamu: perintah });
            }));
        }
        akar.add_child(tindakan);
        const lamp = new St.BoxLayout({ style_class: 'memo-baris-tombol' });
        const teksLamp = label('', 'memo-kabar', { x_expand: true });
        const lepas = tombol('lepas', 'memo-btn-gelap memo-chip', () => {
            try {
                GLib.unlink(`${SHM}/memo-lampiran.json`);
            } catch (e) { /* tidak ada lampiran */ }
            this.segarkanLampiran();
        });
        lamp.add_child(teksLamp);
        lamp.add_child(lepas);
        akar.add_child(lamp);
        const barisMasuk = new St.BoxLayout({ style_class: 'memo-chat-masuk', x_expand: true });
        const entri = new St.Entry({ style_class: 'memo-chat-entri', can_focus: true, x_expand: true,
            hint_text: t('Tanya Memo…') });
        const kirim = () => {
            const teks = entri.get_text().trim();
            if (!teks)
                return;
            tulis(`${SHM}/memo-ngobrol.teks`, teks);
            entri.set_text('');
            this.segarkanChat({ kamu: teks });
        };
        entri.clutter_text.connect('activate', kirim);
        const btnKirim = new St.Button({ style_class: 'memo-bulat memo-bulat-terang', can_focus: true,
            child: ikonPanah() });
        btnKirim.connect('clicked', kirim);
        barisMasuk.add_child(entri);
        barisMasuk.add_child(tombol('lampir', 'memo-btn-gelap', () => this._pilihBerkas(), { ikon: 'mail-attachment-symbolic' }));
        barisMasuk.add_child(btnKirim);
        akar.add_child(barisMasuk);
        return { akar, riwayat, gulir, status, entri, teksLamp, lepas };
    }

    _togelPenuh() {
        this._penuh = !this._penuh;
        this._segarkanPenuh();
    }

    // Layar penuh: area chat memanjang mengikuti tinggi monitor utama. Kecil = 240 px
    // seperti biasa. Kelas `memo-chat-penuh` melebarkan gelembung di CSS.
    _segarkanPenuh() {
        const c = this._chat;
        if (!c)
            return;
        const penuh = !!this._penuh;
        const monitor = Main.layoutManager.primaryMonitor;
        if (penuh)
            c.akar.add_style_class_name('memo-chat-penuh');
        else
            c.akar.remove_style_class_name('memo-chat-penuh');
        c.gulir.set_height(penuh && monitor ? Math.max(240, monitor.height - 320) : 240);
        try {
            const lbl = this._btnPenuh?.child?.get_children()?.[0];
            lbl?.set_text(penuh ? 'kecil' : 'layar penuh');
        } catch (e) {
            console.error(`[dynamic-island] label layar penuh: ${e}`);
        }
    }

    segarkanChat({ kamu = null } = {}) {
        const c = this._chat;
        let riwayat = bacaJson(`${SHM}/memo-ngobrol.riwayat.json`);
        riwayat = Array.isArray(riwayat) ? riwayat : [];
        if (kamu)
            this._chatTertunda = { teks: kamu, waktu: Date.now() };
        const tertunda = this._chatTertunda;
        if (tertunda) {
            const sudah = riwayat.some(g => g.peran === 'kamu' && g.teks === tertunda.teks);
            if (sudah || Date.now() - tertunda.waktu > 120000)
                this._chatTertunda = null;
            else
                riwayat = [...riwayat, { peran: 'kamu', teks: tertunda.teks }];
        }
        const st = (bacaTeks(`${SHM}/memo-ngobrol.status`) ?? '').trim();
        // Hasil menjawab terakhir (dari otak.py): Google berhasil, atau alasan gagalnya.
        const info = bacaJson(`${SHM}/memo-ngobrol.otak`);
        const otak = !info ? 'belum dicoba' : info.ok ? 'google' : (info.pesan ?? 'gagal').slice(0, 48);
        c.status.text = st && !st.startsWith('jawab:') ? `${t('Memo')} ${t(st.split(':')[0])}… · ${t('Otak')}: ${t(otak)}` : `${t('Otak')}: ${t(otak)}`;
        // Dipanggil tiap detik selama tab terbuka: bangun ulang hanya bila berubah.
        const tanda = JSON.stringify(riwayat.slice(-50));
        if (tanda === this._tandaChat)
            return;
        this._tandaChat = tanda;
        c.riwayat.destroy_all_children();
        if (!riwayat.length)
            c.riwayat.add_child(labelBungkus('Halo! Ketik pertanyaan untuk mulai ngobrol.', 'memo-langkah'));
        for (const g of riwayat.slice(-50)) {
            const kamuBicara = g.peran === 'kamu';
            const gel = new St.BoxLayout({ vertical: true, style_class: `memo-gelembung memo-gelembung-${g.peran}`,
                x_align: kamuBicara ? Clutter.ActorAlign.END : Clutter.ActorAlign.START });
            const siapa = new St.Label({ text: t({ kamu: 'kamu', memo: 'memo', galat: 'galat', info: 'info' }[g.peran] ?? String(g.peran)),
                style_class: 'memo-label-kecil memo-label-siapa' });
            gel.add_child(siapa);
            const teks = new St.Label({ text: g.teks ?? '', style_class: 'memo-gelembung-teks' });
            teks.clutter_text.line_wrap = true;
            teks.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            teks.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
            gel.add_child(teks);
            c.riwayat.add_child(gel);
        }
    }

    segarkanLampiran() {
        const l = bacaJson(`${SHM}/memo-lampiran.json`);
        this._chat.teksLamp.text = l ? `📎 ${l.nama ?? l.path} — ${t('ikut ditanya')}` : '';
        this._chat.teksLamp.get_parent().visible = !!l;
    }

    _pilihBerkas() {
        const skrip = this._island.jalurBin?.('memo-lampirkan.py');
        if (!skrip)
            return;
        try {
            const p = Gio.Subprocess.new(['zenity', '--file-selection', '--title=Lampirkan berkas ke Memo'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
            p.communicate_utf8_async(null, null, (proc, res) => {
                try {
                    const [, keluar] = proc.communicate_utf8_finish(res);
                    const path = (keluar ?? '').trim();
                    if (path && proc.get_successful()) {
                        const l = Gio.Subprocess.new(['python3', skrip, path], Gio.SubprocessFlags.NONE);
                        l.wait_async(null, () => this.segarkanLampiran());
                    }
                } catch (e) {
                    console.error(`[dynamic-island] lampirkan: ${e}`);
                }
            });
            this._island.menu.close();
        } catch (e) {
            console.error(`[dynamic-island] zenity: ${e}`);
        }
    }

    // --- Target: Habits, Journey (habitPola.js) --------------------------
    // Data: ~/.config/memo/target.json. Berkas rusak dipindah ke .rusak, tidak ditimpa.
    _pathTarget() {
        return `${KONFIG()}/target.json`;
    }

    _hariIni() {
        return GLib.DateTime.new_now_local().format('%Y-%m-%d');
    }

    bacaTargetData() {
        const path = this._pathTarget();
        const teks = bacaTeks(path);
        try {
            return bawaCeklis(bacaData(teks), this._hariIni());
        } catch (e) {
            console.error(`[dynamic-island] target.json rusak: ${e}`);
            try {
                GLib.rename(path, `${path}.rusak`);
            } catch (e2) { /* biarkan */ }
            return kosongData();
        }
    }

    simpanTargetData(d) {
        if (this.obsidianHidup)
            d = this.tarikDariObsidian(d);
        try {
            GLib.mkdir_with_parents(KONFIG(), 0o700);
            tulis(this._pathTarget(), tulisData(d));
        } catch (e) {
            console.error(`[dynamic-island] simpan target: ${e}`);
        }
        if (this.obsidianHidup)
            this.syncObsidian(d);
        this.eksporKalenderCsv(d);
        this._dataOrnamen = d;
        this._panggung?.queue_repaint();
        this._segarkanKoin(d);
        this.segarkanTarget();
    }

    // Ekspor satu arah: kalender .ics (tenggat + jam kebiasaan) dan CSV riwayat.
    // Berkas di ~/.local/share/memo/, bisa dilanggan dari aplikasi kalender apa pun.
    eksporKalenderCsv(d) {
        try {
            const dir = GLib.build_filenamev([GLib.get_user_data_dir(), 'memo']);
            GLib.mkdir_with_parents(dir, 0o755);
            const hari = this._hariIni();
            tulis(`${dir}/target.ics`, mdIcs(d, hari, `${hari.replace(/-/g, '')}T000000Z`));
            tulis(`${dir}/habit.csv`, csvHabit(d));
        } catch (e) {
            console.error(`[dynamic-island] ekspor kalender: ${e}`);
        }
    }

    // Penyambung Obsidian (satu arah): hanya menulis di <vault>/Memo/. Catatan lain
    // di vault tidak disentuh. Dinyalakan dari atur -> Penyambung.
    get obsidianHidup() {
        return GLib.file_test(`${KONFIG()}/penyambung-obsidian`, GLib.FileTest.EXISTS);
    }

    syncObsidian(d) {
        const vault = GLib.build_filenamev([GLib.get_home_dir(), 'Documents', 'himisbah']);
        if (!GLib.file_test(vault, GLib.FileTest.IS_DIR)) {
            console.error(`[dynamic-island] vault Obsidian tidak ada: ${vault}`);
            return;
        }
        const akar = `${vault}/Memo`;
        const hari = this._hariIni();
        try {
            GLib.mkdir_with_parents(`${akar}/Journey`, 0o755);
            GLib.mkdir_with_parents(`${akar}/Harian`, 0o755);
            tulis(`${akar}/Habits.md`, mdHabits(d, hari));
            for (const j of d.journeys)
                tulis(`${akar}/Journey/${namaBerkasAman(j.judul)}.md`, mdJourney(j, hari));
            tulis(`${akar}/Harian/${hari}.md`, mdHarian(d, hari));
        } catch (e) {
            console.error(`[dynamic-island] sinkron Obsidian: ${e}`);
        }
    }

    // Dua arah: centang di catatan Memo (Harian dan Journey) diterapkan ke data dulu.
    // Catatan yang tidak ada atau rusak dilewati; data tidak pernah dihapus karenanya.
    tarikDariObsidian(d) {
        const vault = GLib.build_filenamev([GLib.get_home_dir(), 'Documents', 'himisbah']);
        const akar = `${vault}/Memo`;
        const hari = this._hariIni();
        let hasil = d;
        try {
            const harian = bacaTeks(`${akar}/Harian/${hari}.md`);
            if (harian)
                hasil = terapkanHarianObsidian(hasil, hari, harian);
            for (const j of hasil.journeys) {
                const teks = bacaTeks(`${akar}/Journey/${namaBerkasAman(j.judul)}.md`);
                if (teks)
                    hasil = terapkanJourneyObsidian(hasil, j.id, teks);
            }
        } catch (e) {
            console.error(`[dynamic-island] tarik Obsidian: ${e}`);
        }
        return hasil;
    }

    _togelObsidian() {
        try {
            GLib.mkdir_with_parents(KONFIG(), 0o700);
            const path = `${KONFIG()}/penyambung-obsidian`;
            if (this.obsidianHidup)
                GLib.unlink(path);
            else
                tulis(path, '1');
        } catch (e) {
            console.error(`[dynamic-island] penyambung: ${e}`);
        }
        this._segarkanPenyambung();
        if (this.obsidianHidup)
            this.syncObsidian(this.bacaTargetData());
    }

    _bangunPenyambung() {
        const box = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-sifat' });
        this._teksObsidian = labelBungkus('', 'memo-langkah');
        box.add_child(this._teksObsidian);
        this._btnObsidian = tombol('Obsidian: off', 'memo-btn-gelap', () => this._togelObsidian());
        box.add_child(this._btnObsidian);
        this._segarkanPenyambung();
        return box;
    }

    _segarkanPenyambung() {
        const hidup = this.obsidianHidup;
        this._teksObsidian.text = hidup
            ? 'Obsidian: menulis ke vault/Memo/ setiap data berubah (satu arah)'
            : 'Obsidian: mati';
        try {
            this._btnObsidian?.child?.get_children()?.[0]?.set_text(hidup ? 'Obsidian: on' : 'Obsidian: off');
        } catch (e) { /* label tombol tidak tersedia */ }
    }

    // Tugas baru. Dengan `kefokus`, tugas ditautkan ke langkah pertama yang belum
    // selesai dari journey yang sedang fokus (kalau ada).
    _tambahCeklis(kefokus) {
        const teks = this._entriCeklis.clutter_text.text.trim();
        if (!teks)
            return;
        try {
            const d = this.bacaTargetData();
            let ref = null;
            if (kefokus) {
                const j = d.journeys.find(x => x.fokus);
                const l = j?.langkah.find(x => !x.selesai);
                if (j && l)
                    ref = { journeyId: j.id, langkahId: l.id };
            }
            const hasil = tambahCeklis(d, `c-${Date.now()}`, teks, this._hariIni(), ref);
            this._entriCeklis.clutter_text.text = '';
            this.simpanTargetData(hasil);
        } catch (e) {
            this._targetInfo.text = `gagal: ${e.message}`;
        }
    }

    _bangunTarget() {
        const akar = new St.BoxLayout({ vertical: true, style_class: 'memo-tab-isi', x_expand: true });
        this._targetHabit = new St.BoxLayout({ vertical: true, style_class: 'memo-target-daftar', x_expand: true });
        this._targetJourney = new St.BoxLayout({ vertical: true, style_class: 'memo-target-daftar', x_expand: true });
        this._targetInfo = label('', 'memo-langkah');

        const tambahHabitBaris = new St.BoxLayout({ vertical: true, style_class: 'memo-baris-tombol', x_expand: true });
        this._entriHabit = new St.Entry({ style_class: 'memo-chat-entri', can_focus: true, x_expand: true,
            hint_text: 'kebiasaan | jam, mis. olahraga | 07:00' });
        tambahHabitBaris.add_child(this._entriHabit);
        tambahHabitBaris.add_child(tombol('tambah', 'memo-btn-gelap', () => {
            const [nama, jam = ''] = this._entriHabit.clutter_text.text.split('|').map(x => x.trim());
            if (!nama)
                return;
            if (jam && !jamSah(jam)) {
                this._targetInfo.text = 'jam harus HH:MM, mis. 07:00';
                return;
            }
            try {
                const d = tambahHabit(this.bacaTargetData(), `h-${Date.now()}`, nama, jam || null);
                this._entriHabit.clutter_text.text = '';
                this.simpanTargetData(d);
            } catch (e) {
                this._targetInfo.text = `gagal: ${e.message}`;
            }
        }));

        const tambahJourneyBaris = new St.BoxLayout({ vertical: true, style_class: 'memo-baris-tombol', x_expand: true });
        this._entriJourney = new St.Entry({ style_class: 'memo-chat-entri', can_focus: true, x_expand: true,
            hint_text: 'judul journey | langkah1; langkah2' });
        tambahJourneyBaris.add_child(this._entriJourney);
        tambahJourneyBaris.add_child(tombol('tambah', 'memo-btn-gelap', () => {
            const [judul, langkah = ''] = this._entriJourney.clutter_text.text.split('|').map(x => x.trim());
            if (!judul)
                return;
            const daftar = langkah.split(';').map(x => x.trim()).filter(Boolean);
            try {
                const d = tambahJourney(this.bacaTargetData(), `j-${Date.now()}`, judul, '', null, daftar);
                this._entriJourney.clutter_text.text = '';
                this.simpanTargetData(d);
            } catch (e) {
                this._targetInfo.text = `gagal: ${e.message}`;
            }
        }));

        const tambahCeklisBaris = new St.BoxLayout({ vertical: true, style_class: 'memo-baris-tombol', x_expand: true });
        this._entriCeklis = new St.Entry({ style_class: 'memo-chat-entri', can_focus: true, x_expand: true,
            hint_text: 'tugas hari ini' });
        tambahCeklisBaris.add_child(this._entriCeklis);
        const tombolCeklis = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        tombolCeklis.add_child(tombol('tambah', 'memo-btn-gelap', () => this._tambahCeklis(false)));
        tombolCeklis.add_child(tombol('+ fokus', 'memo-btn-gelap', () => this._tambahCeklis(true)));
        tambahCeklisBaris.add_child(tombolCeklis);
        this._targetCeklis = new St.BoxLayout({ vertical: true, style_class: 'memo-target-daftar', x_expand: true });

        // Tiap kelompok = satu kartu, ditumpuk ke bawah.
        const kartuKelompok = (judul, daftar, tambah) => {
            const k = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu memo-kartu-kolom', x_expand: true });
            k.add_child(label(judul, 'memo-label-kelompok'));
            k.add_child(daftar);
            k.add_child(tambah);
            return k;
        };
        akar.add_child(kartuKelompok('CEKLIS HARI INI', this._targetCeklis, tambahCeklisBaris));
        akar.add_child(kartuKelompok('KEBIASAAN', this._targetHabit, tambahHabitBaris));
        akar.add_child(kartuKelompok('JOURNEY', this._targetJourney, tambahJourneyBaris));
        akar.add_child(this._targetInfo);
        return { akar };
    }

    segarkanTarget() {
        if (!this._targetHabit)
            return;
        const d = this.bacaTargetData();
        const hari = this._hariIni();
        this._targetHabit.destroy_all_children();
        if (!d.habits.length)
            this._targetHabit.add_child(labelBungkus('Belum ada kebiasaan. Tulis di bawah, lalu tandai tiap hari.', 'memo-langkah'));
        for (const h of d.habits) {
            const baris = new St.BoxLayout({ style_class: 'memo-target-baris', x_expand: true });
            baris.add_child(label(h.jam ? `${h.nama}  ${h.jam}` : h.nama, 'memo-target-nama', { x_expand: true }));
            const titik = gridHabit(h, hari, 7).map(x => (x.selesai ? '●' : '○')).join('');
            baris.add_child(label(titik, 'memo-target-titik'));
            baris.add_child(label(`${streakHabit(h, hari)}×`, 'memo-target-streak'));
            const sudah = h.hari[hari] === true;
            baris.add_child(tombol(sudah ? 'selesai' : 'tandai', sudah ? 'memo-btn-aktif memo-chip' : 'memo-btn-gelap memo-chip', () => {
                this.simpanTargetData(catatHabit(this.bacaTargetData(), h.id, hari, !sudah));
            }));
            this._targetHabit.add_child(baris);
        }

        this._targetCeklis.destroy_all_children();
        const daftarCeklis = ceklisHari(d, hari);
        if (!daftarCeklis.length)
            this._targetCeklis.add_child(labelBungkus('Belum ada tugas hari ini.', 'memo-langkah'));
        for (const c of daftarCeklis) {
            const baris = new St.BoxLayout({ style_class: 'memo-target-baris', x_expand: true });
            const tertaut = c.langkahRef ? ' · tertaut journey' : '';
            baris.add_child(label(`${c.selesai ? '☑' : '☐'}  ${c.teks}${tertaut}`, 'memo-langkah', { x_expand: true }));
            baris.add_child(tombol(c.selesai ? 'batal' : 'selesai', 'memo-btn-gelap memo-chip', () => {
                this.simpanTargetData(selesaikanCeklis(this.bacaTargetData(), c.id, !c.selesai));
            }));
            this._targetCeklis.add_child(baris);
        }

        this._targetJourney.destroy_all_children();
        if (!d.journeys.length)
            this._targetJourney.add_child(labelBungkus('Belum ada journey. Isi judul dan langkahnya di bawah.', 'memo-langkah'));
        for (const j of d.journeys) {
            const kartu = new St.BoxLayout({ vertical: true, style_class: j.fokus ? 'memo-target-kartu memo-target-fokus' : 'memo-target-kartu', x_expand: true });
            const kepala = new St.BoxLayout({ style_class: 'memo-target-baris', x_expand: true });
            kepala.add_child(label(j.judul, 'memo-target-nama', { x_expand: true }));
            const st = statusTenggat(j, hari);
            if (st)
                kepala.add_child(label(st.terlewat ? 'lewat' : `${st.sisaHari} hari`, 'memo-target-streak'));
            kepala.add_child(label(`${persenJourney(j)}%`, 'memo-target-streak'));
            if (!j.fokus)
                kepala.add_child(tombol('fokus', 'memo-btn-gelap memo-chip', () => this.simpanTargetData(fokuskanJourney(this.bacaTargetData(), j.id))));
            kartu.add_child(kepala);
            for (const l of j.langkah) {
                const lb = new St.BoxLayout({ style_class: 'memo-target-baris', x_expand: true });
                lb.add_child(label(`${l.selesai ? '☑' : '☐'}  ${l.teks}`, 'memo-langkah', { x_expand: true }));
                lb.add_child(tombol(l.selesai ? 'batal' : 'selesai', 'memo-btn-gelap memo-chip', () => {
                    this.simpanTargetData(selesaikanLangkah(this.bacaTargetData(), j.id, l.id, !l.selesai));
                }));
                kartu.add_child(lb);
            }
            this._targetJourney.add_child(kartu);
        }
        this._targetInfo.text = `koin ${d.koin} · tugas & langkah +5, kebiasaan +10 · merawat Memo +2–5 · belanja di Studio Memo`;
    }

    // Pengingat kebiasaan: island menampilkan kabar saat jam kebiasaan lewat dan belum
    // ditandai hari ini. Tiap kebiasaan hanya diingatkan sekali per hari (per sesi).
    cekPengingat() {
        try {
            if (global.display.focus_window?.is_fullscreen())
                return;     // ditunda: tidak ditandai, muncul lagi setelah layar penuh selesai
            const hari = this._hariIni();
            const jam = GLib.DateTime.new_now_local().format('%H:%M');
            const jatuh = habitJatuhTempo(this.bacaTargetData(), hari, jam, this._pengingatDiingat);
            for (const h of jatuh) {
                this._pengingatDiingat.add(`${h.id}|${hari}`);
                this._island.trigger('preferences-system-time-symbolic', `Waktunya: ${h.nama}`, 4000);
            }
        } catch (e) {
            console.error(`[dynamic-island] pengingat: ${e}`);
        }
    }

    // --- Pengaturan ------------------------------------------------------
    _bangunAtur() {
        const akar = new St.BoxLayout({ style_class: 'memo-baris-kartu', x_expand: true });
        const kartu = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu', x_expand: true });
        const kartuKanan = new St.BoxLayout({ vertical: true, style_class: 'memo-kartu', x_expand: true });
        const bagian = (judul, isi, tujuan = kartu) => {
            const b = new St.BoxLayout({ vertical: true, style_class: 'memo-bagian' });
            b.add_child(label(judul, 'memo-bagian-judul'));
            b.add_child(isi);
            tujuan.add_child(b);
        };
        const kolomSifat = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-sifat' });
        this._sliderSifat = SIFAT_MEMO.map(([nama, kiri, kanan]) => {
            const baris = new St.BoxLayout({ style_class: 'memo-sifat-baris' });
            const slider = new Slider(0.5);
            slider.add_style_class_name('memo-slider');
            slider._memoSifat = nama;
            slider.connect('notify::value', () => this._island.hidup?.setSifat(nama, slider.value));
            baris.add_child(label(kiri, 'memo-sifat-ujung'));
            baris.add_child(slider);
            baris.add_child(label(kanan, 'memo-sifat-ujung'));
            kolomSifat.add_child(baris);
            return slider;
        });
        bagian('Sifat Memo', kolomSifat);
        const barisMemo = new St.BoxLayout({ style_class: 'memo-segmen' });
        barisMemo.add_child(tombol('Demo 60 dtk', 'memo-btn-gelap', () => {
            this._island.mulaiDemo();
            this.pilihTab('beranda');
        }));
        bagian('Memo', barisMemo);
        bagian('AI Google', this._bangunAiGoogle(), kartuKanan);
        bagian('Penyambung', this._bangunPenyambung(), kartuKanan);
        akar.add_child(kartu);
        akar.add_child(kartuKanan);
        return { akar, kartu: null };
    }

    // Kunci disimpan ke ~/.config/memo/google.key (izin 600), bukan ke pengaturan
    // extension. Mode dan model ke ~/.config/memo/ai.json, dibaca otak.py tiap menjawab.
    _bangunAiGoogle() {
        const box = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-sifat' });
        this._statusAi = labelBungkus('', 'memo-langkah');
        box.add_child(this._statusAi);

        const baris = new St.BoxLayout({ style_class: 'memo-baris-tombol', x_expand: true });
        this._entriKunci = new St.Entry({ style_class: 'memo-chat-entri', can_focus: true, x_expand: true,
            hint_text: 'tempel API key Google di sini' });
        this._entriKunci.clutter_text.set_password_char('•');
        baris.add_child(this._entriKunci);
        baris.add_child(tombol('Simpan', 'memo-btn-gelap', () => this._simpanKunci()));
        box.add_child(baris);

        const mode = new St.BoxLayout({ style_class: 'memo-segmen' });
        this._tombolMode = {};
        for (const [id, judul] of [['hemat', 'Hemat'], ['seimbang', 'Seimbang']]) {
            this._tombolMode[id] = tombol(judul, 'memo-btn-gelap', () => this._pilihMode(id));
            mode.add_child(this._tombolMode[id]);
        }
        box.add_child(mode);
        this._segarkanAiGoogle();
        return box;
    }

    _bacaAiConfig() {
        return bacaJson(`${KONFIG()}/ai.json`) ?? {};
    }

    _segarkanAiGoogle() {
        const ada = GLib.file_test(`${KONFIG()}/google.key`, GLib.FileTest.EXISTS);
        const mode = this._bacaAiConfig().mode === 'hemat' ? 'hemat' : 'seimbang';
        this._statusAi.text = `${ada ? 'kunci tersimpan' : 'kunci belum ada'} · mode: ${mode}`;
    }

    _simpanKunci() {
        const kunci = this._entriKunci.clutter_text.text.trim();
        if (!kunci)
            return;
        try {
            GLib.mkdir_with_parents(KONFIG(), 0o700);
            const path = `${KONFIG()}/google.key`;
            tulis(path, kunci);
            GLib.chmod(path, 0o600);
            this._entriKunci.clutter_text.text = '';
        } catch (e) {
            console.error(`[dynamic-island] simpan kunci: ${e}`);
        }
        this._segarkanAiGoogle();
    }

    _pilihMode(mode) {
        try {
            GLib.mkdir_with_parents(KONFIG(), 0o700);
            const model = mode === 'hemat' ? 'gemini-flash-lite-latest' : 'gemini-flash-latest';
            tulis(`${KONFIG()}/ai.json`, `${JSON.stringify({ mode, model }, null, 2)}\n`);
        } catch (e) {
            console.error(`[dynamic-island] pilih mode: ${e}`);
        }
        this._segarkanAiGoogle();
    }

    segarkanAtur() {
        const h = this._island.hidup;
        const sifat = h?.sifat ?? {};
        for (const s of this._sliderSifat) {
            if (typeof sifat[s._memoSifat] === 'number')
                s.value = sifat[s._memoSifat];
        }
    }



    destroy() {
        if (this._timerPengingat) {
            GLib.source_remove(this._timerPengingat);
            this._timerPengingat = null;
        }
        if (this._timerAgenda) {
            GLib.source_remove(this._timerAgenda);
            this._timerAgenda = null;
        }
        if (this._timerJam) {
            GLib.source_remove(this._timerJam);
            this._timerJam = null;
        }
        this._hentiPanggung();
        for (const b of this._ikatan ?? [])
            b.unbind();
        this._ikatan = [];
        this._wajah.gerak.destroy();
        this._wajah.wajah.destroy();
        this.actor.destroy();
    }
}
