// Indikator sistem buatan Memo untuk island: tanggal/jam berbahasa Indonesia
// dan meter baterai yang digambar sendiri (hijau, kuning, merah; petir saat
// mengisi). Widget bawaan GNOME (dateMenu, quickSettings) tetap dipakai
// sebagai jangkar menu, jadi cara membuka menu sistem TIDAK berubah; yang
// diganti hanya isi tampilannya. Semua langkah dibungkus try/catch: bila
// gagal, widget bawaan tetap tampil apa adanya. `lepas()` mengembalikan semuanya.

import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Warna meter menurut sisa daya: >40% hijau, >20% kuning, selebihnya merah.
export function warnaBaterai(persen) {
    if (persen > 40)
        return [0.247, 0.839, 0.541];
    if (persen > 20)
        return [1, 0.706, 0.329];
    return [1, 0.42, 0.42];
}

export function teksTanggal(n) {
    const h = n.get_day_of_week() % 7;     // Minggu = 0
    return `${HARI[h]}, ${n.get_day_of_month()} ${BULAN[n.get_month() - 1]}  ${n.format('%H:%M')}`;
}

class MeterBaterai {
    constructor() {
        this._persen = null;
        this._mengisi = false;
        this.actor = new St.DrawingArea({ style_class: 'memo-indikator-baterai', width: 58, height: 16,
            y_align: Clutter.ActorAlign.CENTER, reactive: false });
        this.actor.connect('repaint', () => this._gambar());
    }

    set(persen, mengisi) {
        this._persen = persen;
        this._mengisi = mengisi;
        this.actor.queue_repaint();
    }

    _gambar() {
        const cr = this.actor.get_context();
        try {
            const p = this._persen;
            const sisi = (x, y, w, h, r) => {
                cr.newSubPath();
                cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
                cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
                cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
                cr.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
                cr.closePath();
            };
            // Badan baterai + kepala kecil di kanan.
            cr.setLineWidth(1.4);
            cr.setSourceRGBA(0.918, 0.933, 0.973, 0.85);
            sisi(1, 2, 26, 12, 3.5);
            cr.stroke();
            cr.rectangle(27.6, 5.5, 2, 5);
            cr.fill();
            if (p === null)
                return;
            const [r, g, b] = warnaBaterai(p);
            cr.setSourceRGBA(r, g, b, 1);
            const lebar = Math.max(2, (26 - 4.4) * Math.max(0, Math.min(100, p)) / 100);
            sisi(2.7, 3.7, lebar, 8.6, 2);
            cr.fill();
            if (this._mengisi) {
                cr.setSourceRGBA(0.04, 0.07, 0.09, 0.92);
                cr.moveTo(15, 3.6);
                cr.lineTo(10.5, 9);
                cr.lineTo(13.6, 9);
                cr.lineTo(12, 12.6);
                cr.lineTo(17.2, 7);
                cr.lineTo(14, 7);
                cr.closePath();
                cr.fill();
            }
            // Angka persen di kanan meter.
            cr.setSourceRGBA(0.918, 0.933, 0.973, 1);
            cr.selectFontFace('sans-serif', 0, 1);
            cr.setFontSize(11);
            cr.moveTo(33, 12);
            cr.showText(`${Math.round(p)}`);
        } finally {
            cr.$dispose();
        }
    }
}

export class IndikatorSistem {
    constructor(island = null) {
        this._island = island;
        this._alih = [];          // menu bawaan yang open()-nya dialihkan ke panel Memo
        this._aktif = false;
        this._sembunyi = [];      // [actor, idNotifyVisible]
        this._tambahan = [];      // widget yang kita sisipkan
        this._timerJam = null;
        this._proxy = null;
        this._idProxy = null;
        this._meter = null;
    }

    pasang() {
        this._aktif = true;
        try {
            this._alihkanMenu();
        } catch (e) {
            console.error(`[dynamic-island] alihkan menu: ${e}`);
        }
        try {
            this._pasangJam();
        } catch (e) {
            console.error(`[dynamic-island] indikator jam: ${e}`);
        }
        try {
            this._pasangBaterai();
        } catch (e) {
            console.error(`[dynamic-island] indikator baterai: ${e}`);
        }
    }

    // Klik tanggal/jam atau ikon sistem di island membuka tab sistem di panel
    // Memo, bukan popup bawaan. open() milik instance menu ditimpa; `lepas()`
    // menghapusnya sehingga open() asli (dari prototipe) berlaku lagi.
    _alihkanMenu() {
        if (!this._island?.bukaTab)
            return;
        for (const nama of ['dateMenu', 'quickSettings']) {
            const menu = Main.panel.statusArea[nama]?.menu;
            if (!menu)
                continue;
            // Pengaturan Cepat hanya dialihkan bila kisinya bisa dipindahkan;
            // kalau tidak, popup bawaan tetap dipakai supaya tidak hilang.
            if (nama === 'quickSettings' && !(menu._grid ?? menu.box?.get_children?.().find(c => (c.style_class ?? '').includes('quick-settings-grid'))))
                continue;
            const asli = menu.open;
            menu.open = (...args) => {
                try {
                    this._island.bukaTab('agenda');
                } catch (e) {
                    console.error(`[dynamic-island] buka tab sistem gagal, pakai menu bawaan: ${e}`);
                    asli.apply(menu, args);
                }
            };
            this._alih.push(menu);
        }
    }

    // Sembunyikan widget bawaan dan jaga tetap tersembunyi walau GNOME
    // menampilkannya lagi (mis. label persen baterai).
    _sembunyikan(actor) {
        if (!actor)
            return;
        const id = actor.connect('notify::visible', () => {
            if (this._aktif && actor.visible)
                actor.hide();
        });
        this._sembunyi.push([actor, id, actor.visible]);
        actor.hide();
    }

    _pasangJam() {
        const asli = Main.panel.statusArea.dateMenu?._clockDisplay;
        const induk = asli?.get_parent();
        if (!asli || !induk)
            return;
        this._labelJam = new St.Label({ style_class: 'memo-indikator-jam', y_align: Clutter.ActorAlign.CENTER });
        this._labelJam.text = teksTanggal(GLib.DateTime.new_now_local());
        induk.insert_child_above(this._labelJam, asli);
        this._tambahan.push(this._labelJam);
        this._sembunyikan(asli);
        this._timerJam = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            this._labelJam.text = teksTanggal(GLib.DateTime.new_now_local());
            return GLib.SOURCE_CONTINUE;
        });
    }

    // Cari ikon baterai bawaan dan label persennya di dalam pil Pengaturan Cepat.
    _cariBaterai(akar) {
        const hasil = { ikon: null, label: null };
        const jelajah = a => {
            for (const c of (a.get_children?.() ?? [])) {
                const nama = c instanceof St.Icon
                    ? [c.icon_name, c.fallback_icon_name, c.gicon?.get_names?.()?.join(' ')].filter(Boolean).join(' ') : '';
                if (c instanceof St.Icon && nama.includes('battery'))
                    hasil.ikon = hasil.ikon ?? c;
                else if (c instanceof St.Label && /^\s*\d+\s*%\s*$/.test(c.text ?? ''))
                    hasil.label = hasil.label ?? c;
                jelajah(c);
            }
        };
        jelajah(akar);
        return hasil;
    }

    _pasangBaterai() {
        const kotak = Main.panel.statusArea.quickSettings?._indicators;
        if (!kotak)
            return;
        const { ikon, label } = this._cariBaterai(kotak);
        const induk = ikon?.get_parent();
        if (!ikon || !induk) {
            // Tidak ada baterai (PC desktop) atau struktur berbeda: biarkan bawaan.
            const pohon = (a, d = 0) => d > 4 ? '' : (a.get_children?.() ?? []).map(c =>
                `${c.constructor?.name}${c instanceof St.Icon ? `[${c.icon_name ?? c.gicon?.get_names?.()?.[0] ?? ''}]` : ''}(${pohon(c, d + 1)})`).join(',');
            console.log(`[dynamic-island] ikon baterai bawaan tidak ditemukan: ${pohon(kotak)}`);
            return;
        }
        this._meter = new MeterBaterai();
        induk.insert_child_above(this._meter.actor, ikon);
        this._tambahan.push(this._meter.actor);
        this._sembunyikan(ikon);
        if (label)
            this._sembunyikan(label);
        Gio.DBusProxy.new(Gio.DBus.system, Gio.DBusProxyFlags.NONE, null,
            'org.freedesktop.UPower', '/org/freedesktop/UPower/devices/DisplayDevice',
            'org.freedesktop.UPower.Device', null, (_s, res) => {
                try {
                    if (!this._aktif)
                        return;
                    this._proxy = Gio.DBusProxy.new_finish(res);
                    this._idProxy = this._proxy.connect('g-properties-changed', () => this._bacaDaya());
                    this._bacaDaya();
                } catch (e) {
                    console.error(`[dynamic-island] upower indikator: ${e}`);
                }
            });
    }

    _bacaDaya() {
        const p = this._proxy?.get_cached_property('Percentage')?.deep_unpack();
        const s = this._proxy?.get_cached_property('State')?.deep_unpack();
        if (p === undefined || !this._meter)
            return;
        this._meter.set(p, s === 1);      // 1 = sedang mengisi
    }

    lepas() {
        this._aktif = false;
        for (const menu of this._alih) {
            try {
                delete menu.open;
            } catch (e) { /* menu sudah dihancurkan */ }
        }
        this._alih = [];
        if (this._timerJam) {
            GLib.source_remove(this._timerJam);
            this._timerJam = null;
        }
        if (this._proxy && this._idProxy) {
            try {
                this._proxy.disconnect(this._idProxy);
            } catch (e) { /* sudah lepas */ }
        }
        this._proxy = null;
        this._idProxy = null;
        for (const [actor, id, awal] of this._sembunyi) {
            try {
                actor.disconnect(id);
                actor.visible = awal;
            } catch (e) { /* actor sudah dihancurkan */ }
        }
        this._sembunyi = [];
        for (const w of this._tambahan) {
            try {
                w.get_parent()?.remove_child(w);
                w.destroy();
            } catch (e) { /* sudah dihancurkan */ }
        }
        this._tambahan = [];
        this._meter = null;
    }
}
