# Kripto Memo — Desain

Tanggal: 2026-10-25 · Status: rancangan awal

Memo menghargai pengguna yang aktif memakai PC-nya: semakin rajin beraktivitas
dan merawat Memo, semakin banyak token $MEMO yang didapat. Token bisa dipakai
di marketplace (aksesori, skin, telur Memo) atau ditarik ke wallet kripto.

> Prinsip arsitektur tetap: gnome-shell tidak boleh melakukan I/O berat.
> Semua komunikasi blockchain & marketplace lewat daemon terpisah
> (`bin/memo-kripto.py`), extension hanya menampilkan saldo & notifikasi.

## Visi

**"Use-to-earn"** — mirip Brave/BAT, tapi untuk seluruh aktivitas desktop.
User yang produktif, merawat Memo, dan konsisten mendapat reward nyata.
Marketplace membuat ekosistem hidup: user bisa jual-beli aksesori, skin
buatan sendiri, dan telur Memo ke user lain.

## Token $MEMO

| Aspek | Keputusan |
|---|---|
| **Nama** | $MEMO |
| **Blockchain** | Solana (biaya transaksi rendah, cepat, ekosistem besar) — alternatif: Base (L2 Ethereum, murah) |
| **Tipe** | SPL Token (Solana) atau ERC-20 (Base) |
| **Supply** | Terbatas (mis. 1 miliar) — inflasi terkontrol lewat halving mining rate |
| **Desimal** | 9 (standar SPL) |

### Distribusi awal

| Bagian | Persen | Keterangan |
|---|---|---|
| Mining pengguna | 60% | Didapat lewat aktivitas — vesting bertahap |
| Pengembang | 15% | Locked 1 tahun, vesting 2 tahun |
| Marketplace treasury | 15% | Likuiditas marketplace & reward event |
| Komunitas & airdrop | 10% | Early adopter, bug bounty, kontributor |

## Earning — Aktivitas yang Menghasilkan

### Sumber penghasilan

| Aktivitas | Poin/hari (maks) | Keterangan |
|---|---|---|
| **Online aktif** | 10 | Jam online dengan Memo aktif (maks 8 jam/hari dihitung, anti-AFK) |
| **Ceklis selesai** | 5 | Per tugas selesai, maks 5 tugas/hari |
| **Habits terpenuhi** | 8 | Per habit selesai hari ini |
| **Journey milestone** | 15 | Bonus besar saat langkah journey selesai |
| **Merawat Memo** | 6 | Makan, mandi, cebok, main — masing-masing 1,5 poin |
| **Streak** | bonus ×1,5 | Streak 7 hari = ×1,2; 30 hari = ×1,5; 100 hari = ×2,0 |
| **Memo sehat** | bonus ×1,3 | Kebahagiaan > 80% = bonus 30% earning |

**Konversi**: 1 poin = 1 $MEMO (rate bisa turun seiring waktu — halving
tiap 6 bulan supaya supply terkontrol).

### Anti-cheat / Anti-AFK

Supaya user tidak cuma nyalain PC dan ditinggal:

| Mekanisme | Cara kerja |
|---|---|
| **Deteksi idle** | Kalau mouse/keyboard tidak aktif > 5 menit, earning berhenti |
| **Heartbeat aktivitas** | Memo catat jumlah event input per interval — harus di atas ambang |
| **Tantangan acak** | Sesekali Memo muncul minta interaksi kecil ("elus Memo", "jawab pertanyaan") — gagal = earning pause 30 menit |
| **Cap harian** | Maksimal earning per hari dibatasi — tidak bisa farming 24 jam |
| **Reputasi** | Akun baru earning rate rendah, naik seiring waktu & aktivitas nyata |

### Alur teknis earning

```
memoHidup.js (extension)
  → catat aktivitas ke /dev/shm/memo-aktivitas.json (per detik)
  
memo-kripto.py (daemon)
  → baca aktivitas, hitung poin, kirim ke backend/blockchain
  → simpan saldo lokal di ~/.config/memo/kripto.json
  → sinkron ke blockchain periodik (batch, hemat gas fee)

panel.js (extension)
  → tampilkan saldo $MEMO di Beranda / tab baru "Dompet"
```

## Wallet

### Wallet terintegrasi

Memo punya wallet built-in (keypair disimpan lokal, dienkripsi):

```
~/.config/memo/wallet.json  (encrypted with user password)
├── publicKey
├── encryptedPrivateKey
└── network: "solana-mainnet" | "solana-devnet"
```

### Wallet eksternal

Bisa juga sambung ke wallet yang sudah ada:

| Wallet | Cara sambung |
|---|---|
| **Phantom** | WalletConnect / deep link |
| **Solflare** | WalletConnect |
| **MetaMask** | Kalau pakai Base/ERC-20 |

### Operasi wallet

| Operasi | Keterangan |
|---|---|
| Lihat saldo | $MEMO + SOL (untuk gas) |
| Kirim $MEMO | Ke alamat wallet lain |
| Terima $MEMO | QR code / alamat publik |
| Tarik ke exchange | Kirim ke alamat exchange (Binance, dll) |
| Top up SOL | Untuk biaya transaksi |

## Marketplace

### Barang yang bisa dijual-beli

| Kategori | Contoh | Penjual |
|---|---|---|
| **Aksesori** | Topi, kacamata, syal, sayap, mahkota | Sistem + user |
| **Skin / rupa** | Warna badan, bentuk mata, tema CRT | Sistem + user |
| **Rumah** | Dekorasi rumah, furniture, kolam mewah | Sistem |
| **Telur Memo** | Telur dari Memo yang sudah menikah — sifat & warna unik | User |
| **Makanan spesial** | Makanan langka yang kasih buff (energi ×2, dll) | Sistem |
| **Lencana & titel** | "Early Adopter", "Streak Master 100", "Peternak" | Sistem (achievement) |

### Telur Memo sebagai aset

Telur dari pernikahan Memo punya genetik unik (campuran sifat + warna
kedua induk). Telur ini bisa:

- **Ditetaskan sendiri** — jadi Memo baru di PC pemilik
- **Dijual di marketplace** — user lain beli, tetaskan di PC mereka
- **Dilelang** — telur dari Memo langka (streak tinggi, umur tua) lebih mahal

Metadata telur (on-chain sebagai NFT atau off-chain di database):
```json
{
  "id": "telur-xxxx",
  "induk1": { "nama": "Budi", "sifat": {...}, "warna": "#3fb950" },
  "induk2": { "nama": "Ani", "sifat": {...}, "warna": "#d2a8ff" },
  "genetik": { "penasaran": 0.65, "iseng": 0.45, "manja": 0.7 },
  "warnaAcak": "#7bc88a",
  "lahirTimestamp": null,
  "pemilik": "wallet-address"
}
```

### Alur marketplace

```
User A (penjual)                    User B (pembeli)
  │                                    │
  ├─ Buat listing ──────────────────►  │
  │   (aksesori/telur/skin)            ├─ Lihat marketplace
  │                                    ├─ Beli dengan $MEMO
  │  ◄──────────────── $MEMO masuk ◄───┤
  │                    (- fee 5%)       ├─ Barang masuk inventory
  │                                    │
```

### Marketplace teknis

| Komponen | Implementasi |
|---|---|
| **Backend** | Server marketplace (API REST) — daftar barang, transaksi |
| **Pembayaran** | On-chain: $MEMO transfer + escrow smart contract |
| **Inventory** | Lokal di `~/.config/memo/inventory.json` + sinkron server |
| **Fee** | 5% per transaksi — masuk treasury untuk maintenance |
| **UI** | Tab baru "Market" di panel Memo, atau buka browser |

## UI di Panel Memo

### Tab baru: Dompet

```
┌─────────────────────────────┐
│  💰 Saldo: 1.247 $MEMO      │
│  ◎ Hari ini: +23 $MEMO      │
│  🔥 Streak: 14 hari (×1,2)  │
│                              │
│  ┌──────────┐ ┌──────────┐  │
│  │  Kirim   │ │  Terima  │  │
│  └──────────┘ └──────────┘  │
│  ┌──────────┐ ┌──────────┐  │
│  │  Market  │ │  Riwayat │  │
│  └──────────┘ └──────────┘  │
└─────────────────────────────┘
```

### Notifikasi earning

Memo menampilkan earning secara halus:
- Island menampilkan "+5 $MEMO" saat menyelesaikan tugas
- Memo desktop bereaksi senang saat dapat bonus streak
- Ringkasan harian saat malam: "Hari ini kamu dapat 34 $MEMO!"

## Keamanan

| Risiko | Mitigasi |
|---|---|
| Private key dicuri | Enkripsi dengan password user, keyring OS |
| Bot farming | Anti-AFK + cap harian + tantangan acak |
| Fake activity | Hitung event nyata (keystroke interval, mouse pattern) |
| Marketplace scam | Escrow smart contract, review system |
| Supply inflation | Halving tiap 6 bulan, burn dari fee marketplace |

## Monetisasi Developer

Sebagai pembuat Memo, pendapatan datang dari beberapa jalur:

### Passive income otomatis

| Sumber | Mekanisme | Potensi |
|---|---|---|
| **Alokasi token 15%** | 150 juta $MEMO, locked 1 tahun, vesting linear 2 tahun | Tergantung harga token — kalau $0,01/MEMO = $1,5 juta |
| **Fee marketplace 5%** | Setiap transaksi jual-beli otomatis potong 5% ke treasury | Passive income — makin ramai user makin besar |
| **Treasury 15%** | 150 juta $MEMO untuk likuiditas, listing exchange, operasional | Kamu kelola untuk pertumbuhan ekosistem |

### Revenue tambahan (opsional)

| Sumber | Cara kerja |
|---|---|
| **Item premium** | Aksesori/skin/rumah eksklusif yang hanya bisa dibeli (bukan di-mining) — limited edition |
| **Memo Pass** | Langganan bulanan opsional: earning rate ×2, akses item eksklusif, badge khusus, slot telur lebih banyak |
| **Listing fee** | User yang jual item custom di marketplace bayar fee listing kecil (mis. 10 $MEMO) |
| **Kolaborasi brand** | Brand bisa bikin aksesori kolaborasi (topi Nike, skin Spotify, dll) — revenue share |
| **Telur genesis** | Batch pertama telur langka yang kamu rilis sendiri — dijual/dilelang sebagai koleksi awal |

### Alur uang masuk

```
User aktif di PC
  → Mining $MEMO (60% supply, bertahap)
  → Beli item di marketplace
     → 5% fee → Developer treasury
  → Beli item premium
     → 100% → Developer
  → Langganan Memo Pass
     → Recurring revenue → Developer

Token listing di exchange
  → Developer jual sebagian alokasi 15% (setelah vesting)
  → Treasury 15% untuk likuiditas pool
```

### Proyeksi sederhana

| User aktif | Transaksi/hari (rata-rata) | Volume/hari | Fee 5%/hari | Fee/bulan |
|---|---|---|---|---|
| 1.000 | 200 | 20.000 $MEMO | 1.000 $MEMO | 30.000 $MEMO |
| 10.000 | 2.000 | 200.000 $MEMO | 10.000 $MEMO | 300.000 $MEMO |
| 100.000 | 20.000 | 2.000.000 $MEMO | 100.000 $MEMO | 3.000.000 $MEMO |

Nilai fiat tergantung harga $MEMO di market. Semakin banyak user dan
utilitas token, semakin tinggi demand, semakin naik harga.

## Duel Memo

Memo bisa bertarung melawan Memo milik user lain (via Wi-Fi lokal atau
matchmaking online nanti). Duel menghasilkan $MEMO untuk kedua pemain.

### Mekanik duel

| Aspek | Detail |
|---|---|
| **Format** | 3 ronde, tiap ronde pilih aksi |
| **Aksi** | Serang, Bertahan, Spesial (gunting-batu-kertas: serang > spesial > bertahan > serang) |
| **Stat tempur** | Dihitung dari sifat Memo + kebutuhan + rarity rupa |
| **HP** | Base 100 + bonus energi + bonus rarity |
| **Damage** | Stat aksi × keuntungan suit × pertahanan lawan × kecepatan × acak ±15% |

### Stat tempur

Stat dihitung otomatis dari keadaan Memo — Memo yang dirawat dengan baik
dan punya item langka lebih kuat:

| Stat | Sumber utama |
|---|---|
| **Serangan** | Sifat iseng + energi + rarity bonus |
| **Pertahanan** | Sifat tidak-malas + manja + rarity bonus |
| **Kecepatan** | Sifat penasaran + energi + tidak-bosan |
| **Spesial** | Sifat penasaran + iseng + rarity bonus |
| **HP** | Base 100 + energi + rarity bonus |

### Hadiah duel

| Hasil | Pemenang | Kalah |
|---|---|---|
| Menang | 15 $MEMO | 3 $MEMO |
| Seri | 5 $MEMO | 5 $MEMO |

Bonus tambahan:
- Win streak 5× = hadiah ×1,5
- Mengalahkan Memo dengan rarity lebih tinggi = bonus 10 $MEMO
- Duel pertama hari ini = bonus 5 $MEMO

### Taruhan (opsional)

Kedua pemain bisa pasang taruhan $MEMO sebelum duel. Pemenang ambil
semua (- 5% fee marketplace). Kalau seri, taruhan dikembalikan.

### Anti-exploit

- Maksimal 10 duel per hari (earning cap)
- Tidak bisa duel dengan Memo sendiri
- Cooldown 30 menit antar duel dengan lawan yang sama
- Memo sakit / energi < 20% tidak bisa duel

### Alur teknis

```
panel.js (tab Duel)
  → Cari lawan: teman Wi-Fi (memo-teman) atau matchmaking
  → Pilih aksi tiap ronde (3 tombol)
  → duelPola.js hitung hasil (murni, deterministik)
  → Animasi duel di panel (ekspresi, partikel, HP bar)
  → Hasil + hadiah $MEMO

memo-teman.py
  → Kirim/terima state duel via UDP LAN
  → Sinkronisasi ronde (kedua pemain kirim aksi, lalu buka bareng)
```

## Petualangan (Adventure Mode)

Mode adventure ala **Task Bar Hero** — Memo keluar bertualang di dunia
side-scrolling mini, ketemu musuh, dapat item, naik level. Item yang
didapat bisa dipakai, disimpan, atau **dijual di marketplace**.

### Bioma

Semakin jauh Memo berjalan, bioma semakin sulit, musuh semakin kuat,
tapi item drop semakin langka dan berharga.

| Bioma | Kesulitan | Jarak mulai | Musuh contoh |
|---|---|---|---|
| Hutan Piksel | 1 | 0 | Slime, Kelelawar, Serigala |
| Gua Kristal | 2 | 100 | Golem Batu, Kristal Hidup |
| Gunung Api | 3 | 250 | Naga Api |
| Dasar Laut | 4 | 450 | Gurita Raksasa, Leviathan |
| Kastil Langit | 5 | 700 | Garuda Emas, Raja Naga |
| Void | 7 | 1000 | Void Walker, Shadow Memo |

### Encounter per langkah

| Encounter | Chance | Contoh |
|---|---|---|
| Musuh | 50% | Auto-battle berdasarkan stat |
| Rintangan | 20% | Jebakan, Teka-teki, Peti Harta, Kuil Pemulihan |
| Jalan aman | 30% | Jarak bertambah, tidak terjadi apa-apa |

### Item drop & rarity

Item drop dari musuh mengikuti tier musuh: musuh Void drop legendary,
musuh Hutan drop common. Bonus luck dari rarity rupa Memo menaikkan
chance dapat item dan upgrade tier.

| Rarity | Item contoh | Efek |
|---|---|---|
| Common | Ramuan Kecil, Roti, Batu Biasa | Heal, energi, jual |
| Uncommon | Pedang Besi, Perisai Kayu, Bulu Ajaib | +ATK, +DEF, +SPD |
| Rare | Tongkat Api, Helm Kristal, Sepatu Angin | +ATK/DEF/SPD besar |
| Epic | Pedang Petir, Zirah Naga, Elixir | Stat besar, full heal |
| Legendary | Mahkota Void, Sayap Garuda, Mata Naga | Stat semua / terbang / ATK max |

### Item di marketplace

Semua item dari adventure bisa dijual di marketplace:

- **Jual langsung** — pasang harga $MEMO, user lain beli
- **Lelang** — item legendary bisa dilelang, penawar tertinggi menang
- **Bundel** — jual beberapa item sekaligus (mis. "Starter Pack Gua")
- **Harga ditentukan pasar** — item yang jarang di-drop = harga naik

Item yang sudah dijual hilang dari inventaris penjual dan masuk ke
inventaris pembeli. Fee marketplace 5% tetap berlaku.

### Level & stat

Memo naik level dari XP musuh. Tiap level: +10 HP, +2 serangan,
+1 pertahanan, +1 kecepatan. Level maks 99.

Memo yang mati di adventure:
- Kehilangan 50% $MEMO yang dikumpulkan selama run itu
- Item yang sudah dapat tetap disimpan (tidak hilang)
- Bisa mulai adventure baru kapan saja

### Koneksi ke fitur lain

| Fitur | Koneksi |
|---|---|
| **Rarity rupa** | Bonus luck saat drop item |
| **Duel** | Item adventure bisa equip untuk buff stat duel |
| **Kebutuhan** | Adventure menurunkan energi Memo — harus dirawat dulu |
| **$MEMO** | Dapat dari jarak + level + jual item |
| **Pertemanan** | Co-op adventure dengan Memo teman (nanti) |

## Bagian & urutan pengerjaan

| Tahap | Isi | Berkas |
|---|---|---|
| K-1 | Sistem poin lokal: catat aktivitas, hitung poin per hari, simpan di config | `extension/kriptoPola.js` (murni), `memo-kripto.py` |
| K-2 | Tab Dompet di panel: saldo, earning hari ini, streak bonus | `panel.js`, `kriptoPola.js` |
| K-3 | Wallet built-in: generate keypair, enkripsi, kirim/terima | `memo-kripto.py`, `wallet.js` (murni) |
| K-4 | Smart contract $MEMO token di Solana (devnet dulu) | `contracts/memo-token/` |
| K-5 | Sinkron poin lokal → blockchain (batch claim) | `memo-kripto.py` |
| K-6 | Marketplace backend: listing, beli, jual, escrow | `server/marketplace/` |
| K-7 | Marketplace UI di panel + telur sebagai aset | `panel.js`, `marketPola.js` |
| K-8 | Sambung wallet eksternal (Phantom, Solflare) | `memo-kripto.py` |
| K-9 | Duel: logika tempur + tab Duel di panel | `duelPola.js` (murni), `panel.js` |
| K-10 | Adventure: petualangan + item drop + level up | `petualanganPola.js` (murni), `panel.js` |
| K-11 | Item di marketplace: jual item adventure + lelang | `marketPola.js`, `server/marketplace/` |
| K-12 | Duel & adventure via Wi-Fi teman (co-op) | `memo-teman.py`, `duelPola.js`, `petualanganPola.js` |
| K-13 | Mainnet launch + audit keamanan | - |

## Catatan

- **Tahap K-1 dan K-2 bisa dibangun sekarang** tanpa blockchain — poin
  lokal dulu, nanti disambungkan ke chain.
- Marketplace bisa dimulai off-chain (database biasa) lalu migrasi ke
  on-chain saat stabil.
- Telur NFT opsional — bisa juga pakai database terpusat dulu.
- Semua fitur kripto **opsional** — Memo tetap berfungsi penuh tanpa
  wallet atau koneksi internet.
