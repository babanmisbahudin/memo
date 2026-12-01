// Jalankan: gjs -m extension/tests/test-crt.js
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';

import { LATAR, WARNA_KEADAAN, WARNA_LATAR, gambarCrt, jalurBundar, muatkan, normalkan, tulisBercahaya, warnaHue } from '../crt.js';
import { lebarTeks } from '../hurufPiksel.js';

let gagal = 0;
let lolos = 0;
const cek = (label, syarat) => {
    if (syarat) { lolos++; } else { gagal++; console.log(`GAGAL: ${label}`); }
};

function gambar(l, t, fn) {
    const s = new Cairo.ImageSurface(Cairo.Format.ARGB32, l, t);
    const cr = new Cairo.Context(s);
    fn(cr);
    cr.$dispose();
    s.flush();
    const pb = Gdk.pixbuf_get_from_surface(s, 0, 0, l, t);
    const px = pb.get_pixels(), baris = pb.get_rowstride();
    return (x, y) => {
        const i = y * baris + x * 4;
        return [px[i], px[i + 1], px[i + 2], px[i + 3]];
    };
}
const terang = c => c[0] + c[1] + c[2];

// --- jalur bersudut membulat ---
let p = gambar(200, 40, cr => {
    jalurBundar(cr, 200, 40, { atas: 0, bawah: 16 });
    cr.setSourceRGB(1, 1, 1);
    cr.fill();
});
cek('bundar: pojok atas tetap siku (atas = 0)', p(0, 0)[3] === 255 && p(199, 0)[3] === 255);
cek('bundar: pojok bawah kiri membulat (transparan di ujung)', p(0, 39)[3] === 0);
cek('bundar: pojok bawah kanan membulat (transparan di ujung)', p(199, 39)[3] === 0);
cek('bundar: tengah bawah tetap terisi', p(100, 39)[3] === 255);
cek('bundar: tengah lebar tetap terisi', p(100, 20)[3] === 255);
p = gambar(60, 60, cr => {
    jalurBundar(cr, 60, 60, { atas: 20, bawah: 0 });
    cr.setSourceRGB(1, 1, 1);
    cr.fill();
});
cek('bundar: sudut atas bisa membulat juga', p(0, 0)[3] === 0 && p(0, 59)[3] === 255);
cek('bundar: radius dijepit supaya tak melebihi separuh sisi', (() => {
    let ok = true;
    gambar(10, 10, cr => {
        try {
            jalurBundar(cr, 10, 10, { atas: 0, bawah: 1000 });
            cr.setSourceRGB(1, 1, 1);
            cr.fill();
        } catch (e) { ok = false; }
    });
    return ok;
})());

// --- latar island/panel ---
p = gambar(200, 60, cr => gambarCrt(cr, 200, 60, { warna: WARNA_KEADAAN.diam, bawah: 16 }));
cek('latar: tengah hitam pekat', terang(p(100, 30)) < 40 && Math.abs(p(100, 30)[0] - LATAR[0]) < 12);
cek('latar: pojok bawah membulat tetap transparan', p(0, 59)[3] === 0);
cek('latar: atas siku tetap terisi', p(0, 0)[3] === 255);
const pm = gambar(200, 60, cr => gambarCrt(cr, 200, 60, { warna: WARNA_KEADAAN.diam, latar: WARNA_LATAR.marun, bawah: 16 }));
cek('warna island: latar marun dipakai', pm(100, 30)[0] > pm(100, 30)[2] + 10 && pm(100, 30)[0] >= 20);
cek('warna island: latar gelap atau putih', Object.entries(WARNA_LATAR).every(([k, c]) => k === 'putih' ? c[0] + c[1] + c[2] > 700 : c[0] + c[1] + c[2] < 120));
cek('latar: pendar tepi berwarna keadaan (hijau), lebih terang dari tengah',
    p(2, 30)[1] > p(2, 30)[0] + 5 && terang(p(2, 30)) > terang(p(100, 30)));
const biru = gambar(200, 60, cr => gambarCrt(cr, 200, 60, { warna: WARNA_KEADAAN.kerja, bawah: 16 }));
cek('latar: warna keadaan bekerja = biru', biru(2, 30)[2] > biru(2, 30)[0] + 10);
const sapu = gambar(200, 60, cr => gambarCrt(cr, 200, 60, { warna: WARNA_KEADAAN.kerja, sapuan: 0.5, bawah: 16 }));
cek('latar: sapuan menerangi pitanya', terang(sapu(100, 30)) > terang(biru(100, 30)) + 5);

// --- bevel (kilap) ---
const dasar = o => gambar(200, 60, cr => gambarCrt(cr, 200, 60, { warna: WARNA_KEADAAN.kerja, bawah: 16, ...o }));
const polos = dasar({}), poles = dasar({ kilap: true });
cek('kilap: mati secara bawaan (panel tak berubah)', terang(polos(100, 2)) === terang(dasar({ kilap: false })(100, 2)));
cek('kilap: kilau atas lebih terang', terang(poles(100, 1)) > terang(polos(100, 1)));
cek('kilap: vinyet dasar lebih gelap', terang(poles(100, 58)) < terang(polos(100, 58)));
cek('kilap: tengah tetap gelap (teks terbaca)', terang(poles(100, 30)) < 60);
cek('kilap: pojok bawah tetap transparan', poles(0, 59)[3] === 0 && poles(199, 59)[3] === 0);
cek('kilap: kilat peralihan menerangi', terang(dasar({ kilap: true, nyala: 1 })(100, 30)) > terang(poles(100, 30)));
cek('kilap: napas menebalkan pendar tepi', terang(dasar({ kilap: true, napas: 1 })(2, 30)) >= terang(poles(2, 30)));
const putihP = gambar(200, 60, cr => gambarCrt(cr, 200, 60, { latar: WARNA_LATAR.putih, kilap: true, bawah: 16 }));
cek('kilap: latar putih tetap terang', terang(putihP(100, 30)) > 600);

// --- teks bercahaya ---
p = gambar(40, 30, cr => {
    cr.setSourceRGB(0, 0, 0);
    cr.paint();
    tulisBercahaya(cr, 'A', 10, 10, 2, [126, 231, 135]);
});
cek('teks: piksel huruf menyala penuh', p(12, 10)[1] > 200);
cek('teks: pendar di sekeliling huruf', p(12, 8)[1] > 20 && p(12, 8)[1] < 150);
cek('teks: jauh dari huruf tetap gelap', terang(p(35, 25)) === 0);

// --- normalkan & muatkan ---
cek('normalkan: tanda pisah & elipsis', normalkan('Kopi — 3 cangkir…') === 'Kopi - 3 cangkir...');
cek('normalkan: jam GNOME (rasio U+2236, spasi tipis)', normalkan('08\u{2236}23') === '08:23' && normalkan('8\u{2236}23\u{202f}AM') === '8:23 AM');
cek('normalkan: minus & tanda kutip', normalkan('+2 −1 “ok” ‘ya’') === '+2 -1 "ok" \'ya\'');
cek('normalkan: huruf beraksen jadi dasar', normalkan('café Ñandú') === 'cafe Nandu');
cek('normalkan: tanda baca umum dikenal', normalkan('50% @memo #1 [a] {b} a=b <> | * & ; ~ $ ^ _ \\') !== null);
cek('normalkan: emoji -> null (pakai huruf biasa)', normalkan('Hallo 👋') === null);
cek('normalkan: kosong', normalkan('') === '' && normalkan(null) === '');
const panjang = 'claude · toko — checkout.js +2 -1 dan masih banyak lagi';
const m = muatkan(panjang, 2, 200);
cek('muatkan: muat di lebar & diakhiri ...', lebarTeks(m, 2) <= 200 && m.endsWith('...'));
cek('muatkan: teks pendek tidak diubah', muatkan('halo', 2, 200) === 'halo');

const hijau = warnaHue(120), merahMuda = warnaHue(330);
cek('warnaHue 120 = hijau', hijau[1] > 200 && hijau[0] < 150 && hijau[2] < 150);
cek('warnaHue 330 = merah muda', merahMuda[0] > 200 && merahMuda[2] > merahMuda[1]);
cek('warnaHue selalu 0..255', [0, 45, 205, 280, 359].every(h => warnaHue(h).every(v => v >= 0 && v <= 255)));

console.log(`\n${lolos} lolos, ${gagal} gagal`);
if (gagal)
    throw new Error(`${gagal} gagal`);
