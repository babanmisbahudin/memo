// MusikVis — visualizer musik untuk panel Memo (gaya CRT).
// Di-satukan membaca state music dari daemon `memo-musik.py` (bin/) & menggambar
// latar CRT (gambarCrt), gelombang 2D yang berjalan, dan partikel not.
//
// `gambarVisualizer(cr, l, t, buf, opsi)` adalah fungsi murni Canvas/Cairo yang
// bisa diuji headless melalui gjs. `buf` = Float32Array amplifikasi (0..1),
// panjang = sampel terbatas (2px/sampel). Opsi: { hue (0-360), tempo (bpm),
//   tanda (suarab: 'm' = minor dingin, kosong = hangat). }

import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import { gambarCrt, WARNA_KEADAAN } from './crt.js';
import { warnaKey, tambahHeight } from './musikVisPola.js';

// Widget St: LatarCrt (gambar berjalan + repaint). Bukan headless-safe
// (perlu gi://St), tetapi logika pita murni ada di musikVisPola.js.
export class MusikVis {
    constructor({ atas = 0, bawah = 4, s = 2, pendar = 0.22, hue = 45 } = {}) {
        this._opsi = { atas, bawah, s, pendar, hue };
        this._buf = new Float32Array(0);
        this._langkah = 0;
        this._id = 0;
        this._terakhir = null;
        this.actor = new St.DrawingArea({ x_expand: true, y_expand: true, reactive: false });
        this.actor.connect('repaint', () => this._gambar());
        this.actor.connect('destroy', () => this._henti());
    }

    setBuf(buf) {
        this._buf = buf;
        this.actor.queue_repaint();
    }

    setTempo(tempo) {
        this._opsi.tempo = tempo;
        this.actor.queue_repaint();
    }

    _gambar() {
        const cr = this.actor.get_context();
        try {
            const [l, t] = this.actor.get_surface_size();
            gambarVisualizer(cr, l, t, this._buf, this._opsi);
        } catch (e) {
            // Margin error ringan: jangan hentikan panel karena galat render.
            this._henti();
        }
    }

    _henti() {
        if (this._id) {
            GLib.source_remove(this._id);
            this._id = 0;
        }
    }
}

// Gambar visualizer di dalam frame `l×t`. `buf` = Float32Array amplifikasi.
// Opsi: { hue (0-360), tempo (bpm), tanda (suarab), s (px/sampel) }.
export function gambarVisualizer(cr, l, t, buf, { hue = 45, tempo = 120, tanda = 0, s = 2 } = {}) {
    const key = tanda === 'm' || tanda === 'M' ? 'minor' : 'major';
    const warna = warnaKey(key);
    cr.save();
    gambarCrt(cr, l, t, { warna: WARNA_KEADAAN.diam, s, atas: 0, bawah: 2, pendar: 0.1, latar: [3, 4, 6] });
    cr.restore();

    // Pita visualizer: ±55% tinggi, mulai 32% dari atas; pita berwarna sesuai key.
    const p = Math.round(t * 0.55);
    const y = Math.round(t * 0.32);
    const pita = tambahHeight(buf, 0.3);
    cr.save();
    cr.translate(0, y);

    const n = Math.min(buf.length, Math.floor((l - 2) / s));
    if (n < 2) {
        cr.restore();
        return;
    }
    let maks = 0;
    for (let i = 0; i < n; i++) {
        const v = typeof buf[i] === 'number' ? buf[i] : 0;
        if (Math.abs(v) > maks) maks = Math.abs(v);
    }
    maks = maks || 1;

    const w = Math.floor(l / s) - 1;
    const step = Math.max(1, Math.ceil(n / w));
    const start = Math.floor((n - w * step) / 2);
    const gap = Math.ceil(2 / s);

    for (let i = 0; i < w; i++) {
        const idx = (start + i * step + (i * gap)) % n;
        const v = buf[idx] ?? 0;
        const h = Math.abs(v / maks);
        const bar = Math.round(p * h);
        const x = 1 + i * s;
        const base = Math.round(p);
        const atas = Math.max(0, base - bar);
        if (atas < base) {
            cr.setSourceRGB(warna[0] / 255, warna[1] / 255, warna[2] / 255);
            cr.rectangle(x, atas, s, base - atas);
            cr.fill();
        }
    }
    cr.restore();
}
