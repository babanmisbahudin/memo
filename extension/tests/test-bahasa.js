import { pilihBahasa, t } from '../bahasa.js';

let gagal = 0;
let lolos = 0;

function cek(label, syarat) {
    if (syarat)
        lolos++;
    else {
        gagal++;
        print(`GAGAL | ${label}`);
    }
}

cek('locale Inggris dikenali', pilihBahasa(['en_US.UTF-8', 'id_ID'], null) === 'en');
cek('locale Inggris bentuk kode pendek dikenali', pilihBahasa(['en'], null) === 'en');
cek('bahasa Indonesia dikenali', pilihBahasa(['id_ID.UTF-8'], null) === 'id');
cek('locale tak dikenal memakai Indonesia', pilihBahasa(['C', 'fr_FR'], null) === 'id');
cek('paksa Inggris mengalahkan locale PC', pilihBahasa(['id_ID'], 'en') === 'en');
cek('paksa Indonesia mengalahkan locale PC', pilihBahasa(['en_US'], 'id') === 'id');
cek('kode paksa tak dikenal diabaikan', pilihBahasa(['en_US'], 'fr') === 'en');
cek('terjemahan Inggris tersedia', t('Tolak', ['en_US'], null) === 'Deny');
cek('teks khusus tetap sama', t('Teks khusus', ['en_US'], null) === 'Teks khusus');

print(`\n${lolos} lolos, ${gagal} gagal`);
