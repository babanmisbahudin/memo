// Tab "pakai": analitik pemakaian AI lokal — kartu angka + grafik batang piksel 7 hari.
// Hanya menggambar. Datanya ditulis daemon (bin/otak.py -> pemakaian_pola.py).
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';

import { formatAngka, tinggiBatang, namaHari, urai, puncakToken } from './pemakaianPola.js';

const BERKAS = () => `${GLib.getenv('MEMO_SHM') || '/dev/shm'}/ai-lokal.pemakaian.json`;
const MASUK = [88, 166, 255];     // biru: token yang dibaca model
const KELUAR = [126, 231, 135];   // hijau: token yang ditulis model
const LATAR = [255, 255, 255, 0.10];
const BLOK = 4;
const TINGGI_GRAFIK = 96;

function teks(isi, kelas) {
    return new St.Label({ text: isi, style_class: kelas, y_align: Clutter.ActorAlign.CENTER });
}

export class PemakaianTab {
    /** @param {{baca: (path: string) => (string|null), tombolSegarkan?: St.Actor}} opsi */
    constructor({ baca, tombolSegarkan = null }) {
        this._baca = baca;
        this._data = null;
        this._progreso = 1;      // 0..1: animasi batang tumbuh saat tab dibuka/disegarkan
        this._animId = null;
        this.akar = new St.BoxLayout({ vertical: true, x_expand: true, style_class: 'memo-kartu' });

        this._kosong = new St.Label({ style_class: 'memo-langkah', x_expand: true,
            text: 'Belum ada pemakaian. Ngobrol dengan Memo untuk mulai mencatat.' });
        this._kosong.clutter_text.line_wrap = true;
        this.akar.add_child(this._kosong);

        this._isi = new St.BoxLayout({ vertical: true, x_expand: true });
        this.akar.add_child(this._isi);

        // Kartu angka hari ini.
        this._kartu = new St.BoxLayout({ x_expand: true, style_class: 'memo-baris-tombol' });
        this._nilai = {};
        for (const [id, judul] of [['tanya', 'tanya'], ['token', 'token'], ['kecepatan', 'tok/dtk'], ['galat', 'galat']]) {
            const k = new St.BoxLayout({ vertical: true, x_expand: true });
            this._nilai[id] = teks('0', 'memo-tombol-teks');
            k.add_child(this._nilai[id]);
            k.add_child(teks(judul, 'memo-langkah'));
            this._kartu.add_child(k);
        }
        this._isi.add_child(teks('hari ini', 'memo-langkah'));
        this._isi.add_child(this._kartu);

        // Grafik.
        this._isi.add_child(teks('token 7 hari terakhir', 'memo-langkah'));
        this._grafik = new St.DrawingArea({ x_expand: true, height: TINGGI_GRAFIK + 18 });
        this._grafik.connect('repaint', () => this._gambar());
        this._grafik.connect('destroy', () => {
            if (this._animId)
                GLib.source_remove(this._animId);
            this._animId = null;
        });
        this._isi.add_child(this._grafik);

        // Nama hari di bawah tiap batang (tujuh lajur sama lebar dengan grafik).
        this._namaHari = [];
        const barisHari = new St.BoxLayout({ x_expand: true });
        for (let i = 0; i < 7; i++) {
            const l = teks('', 'memo-langkah');
            l.x_expand = true;
            l.x_align = Clutter.ActorAlign.CENTER;
            this._namaHari.push(l);
            barisHari.add_child(l);
        }
        this._isi.add_child(barisHari);

        const legenda = new St.BoxLayout({ x_expand: true });
        legenda.add_child(teks('■ dibaca', 'memo-langkah'));
        legenda.add_child(teks('   ■ ditulis', 'memo-langkah'));
        this._isi.add_child(legenda);

        this._total = teks('', 'memo-langkah');
        this._isi.add_child(this._total);
        if (tombolSegarkan)
            this.akar.add_child(tombolSegarkan);
        this.segarkan();
    }

    segarkan() {
        this._data = urai(this._baca(BERKAS()));
        const ada = !!this._data && this._data.total.panggilan > 0;
        this._kosong.visible = !ada;
        this._isi.visible = ada;
        if (!ada)
            return;
        const h = this._data.hari_ini;
        this._nilai.tanya.text = formatAngka(h.panggilan);
        this._nilai.token.text = formatAngka(h.token_masuk + h.token_keluar);
        this._nilai.kecepatan.text = h.tok_per_detik ? String(h.tok_per_detik).replace('.', ',') : '-';
        this._nilai.galat.text = formatAngka(h.galat);
        const tot = this._data.total;
        this._total.text = `total: ${formatAngka(tot.panggilan)} tanya · ${formatAngka(tot.token_masuk + tot.token_keluar)} token`
            + ` · rata-rata ${String(tot.tok_per_detik).replace('.', ',')} tok/dtk`;
        this._data.tujuh_hari.forEach((d, i) => {
            if (this._namaHari[i])
                this._namaHari[i].text = namaHari(d.tanggal);
        });
        this._mulaiAnimasiBatang();
    }

    // Batang grafik tumbuh dari 0 ke tinggi aslinya tiap kali tab dibuka atau
    // disegarkan — bukan sekadar muncul langsung. ~260ms, melambat di akhir.
    _mulaiAnimasiBatang() {
        if (this._animId)
            GLib.source_remove(this._animId);
        this._progreso = 0;
        this._animId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
            this._progreso = Math.min(1, this._progreso + 16 / 260);
            this._grafik.queue_repaint();
            if (this._progreso < 1)
                return GLib.SOURCE_CONTINUE;
            this._animId = null;
            return GLib.SOURCE_REMOVE;
        });
    }

    _gambar() {
        const cr = this._grafik.get_context();
        try {
            const [w] = this._grafik.get_surface_size();
            const hari = this._data?.tujuh_hari ?? [];
            if (!hari.length)
                return;
            const maks = puncakToken(hari);
            const lajur = w / hari.length;
            const lebar = Math.max(BLOK * 2, Math.floor(lajur * 0.55 / BLOK) * BLOK);
            // Melambat di akhir (ease-out), bukan tumbuh rata — terasa lebih halus.
            const p = 1 - (1 - this._progreso) ** 2;
            hari.forEach((d, i) => {
                const x = Math.round(i * lajur + (lajur - lebar) / 2);
                // Alas redup supaya hari kosong tetap terlihat.
                cr.setSourceRGBA(...LATAR.slice(0, 3).map(v => v / 255), LATAR[3]);
                cr.rectangle(x, TINGGI_GRAFIK - BLOK, lebar, BLOK);
                cr.fill();
                // Halus (bukan blok piksel): blok=1 di sini, berbeda dari meter kebutuhan Beranda.
                const hKeluar = Math.round(tinggiBatang(d.token_keluar, maks, TINGGI_GRAFIK, 1) * p);
                const hMasuk = Math.round(tinggiBatang(d.token_masuk, maks, TINGGI_GRAFIK, 1) * p);
                const total = Math.min(TINGGI_GRAFIK, hKeluar + hMasuk);
                cr.setSourceRGBA(...KELUAR.map(v => v / 255), 1);
                cr.rectangle(x, TINGGI_GRAFIK - hKeluar, lebar, hKeluar);
                cr.fill();
                cr.setSourceRGBA(...MASUK.map(v => v / 255), 1);
                cr.rectangle(x, TINGGI_GRAFIK - total, lebar, total - hKeluar);
                cr.fill();
            });
        } finally {
            cr.$dispose();
        }
    }
}
