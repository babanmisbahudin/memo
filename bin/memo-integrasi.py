#!/usr/bin/env python3
"""Daemon pill integrasi Memo — GitHub, Vercel, Notion, dan plugin.

Pill bawaan diperbarui tiap 5 menit. Plugin di ~/.config/memo/plugin/
punya jedanya sendiri (lihat plugin_pola.py).

  memo-integrasi.py --simpan vercel <token>
  memo-integrasi.py --simpan notion secret_...
  memo-integrasi.py --hapus vercel
  memo-integrasi.py --plugin <id> <perintah>
  memo-integrasi.py --status                cek sekali, cetak pill

Urutan baca kunci: environ MEMO_<LAYANAN>_KEY dulu, lalu
~/.config/memo/integrasi.json (0600). Tanpa kunci tidak ada satu pun
request ke layanan itu.
"""

import argparse
import json
import os
import pathlib
import sys
import time

AKAR = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(AKAR))
import integrasi  # noqa: E402
import pantau_jalan  # noqa: E402
import plugin_pola  # noqa: E402

INTERVAL_PILL = 300.0
JEDA_PANTAU = 10.0      # selang terkecil pemeriksaan pantau (lihat pantau_pola.TIAP_MIN)
FOLDER_KEADAAN = pathlib.Path(os.environ.get("XDG_STATE_HOME") or pathlib.Path.home() / ".local" / "state") / "memo"


def muat_keadaan(id_plugin):
    try:
        d = json.loads((FOLDER_KEADAAN / f"{id_plugin}.json").read_text(encoding="utf-8"))
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def simpan_keadaan(id_plugin, d):
    try:
        FOLDER_KEADAAN.mkdir(parents=True, exist_ok=True)
        tmp = FOLDER_KEADAAN / f"{id_plugin}.tmp"
        tmp.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, FOLDER_KEADAAN / f"{id_plugin}.json")
    except OSError:
        pass


def buat_pantau():
    """Pantau situs/server (lihat docs/pantau.md). Galat di sini tidak boleh mematikan daemon."""
    try:
        dasar = os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config"
        return pantau_jalan.Pantau(pathlib.Path(dasar) / "memo" / "pantau.json",
                                   FOLDER_KEADAAN / "pantau.db", plugin_pola.kabarkan)
    except Exception as e:  # noqa: BLE001
        print(f"pantau tidak aktif: {e}", file=sys.stderr)
        return None


def putaran_pantau(pantau, **kw):
    """Satu putaran pantau, mengembalikan pill-nya atau None bila pantau galat."""
    if pantau is None:
        return None
    try:
        return pantau.putaran(**kw)
    except Exception as e:  # noqa: BLE001
        print(f"pantau: {e}", file=sys.stderr)
        return None


def periksa_plugin(plugin, beri_tahu=True):
    """Satu putaran satu plugin. Mengembalikan pill, atau None bila plugin galat."""
    try:
        keadaan, pill = plugin.periksa(muat_keadaan(plugin.ID), beri_tahu)
        simpan_keadaan(plugin.ID, keadaan)
        return pill
    except Exception as e:  # noqa: BLE001
        print(f"plugin {plugin.ID}: {e}", file=sys.stderr)
        return None


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--sekali", action="store_true")
    ap.add_argument("--simpan", nargs=2, metavar=("LAYANAN", "KUNCI"))
    ap.add_argument("--hapus", metavar="LAYANAN")
    ap.add_argument("--plugin", nargs=2, metavar=("ID", "PERINTAH"))
    ap.add_argument("--status", action="store_true")
    args = ap.parse_args(argv)
    plugins = plugin_pola.muat()

    if args.simpan:
        layanan, kunci_baru = args.simpan
        tambahan = tuple(k for p in plugins for k in getattr(p, "KUNCI", ()))
        sah = integrasi.LAYANAN_BERKUNCI + tambahan
        if layanan not in sah:
            print(f"layanan tak dikenal: {layanan} (pilih: {', '.join(sah)})", file=sys.stderr)
            return 1
        if integrasi.simpan_kunci(layanan, kunci_baru, tambahan=tambahan):
            print(f"{layanan} tersimpan di {integrasi.jalur_config()}")
            return 0
        print(f"gagal menyimpan {layanan}", file=sys.stderr)
        return 1

    if args.hapus:
        integrasi.hapus_kunci(args.hapus)
        print(f"{args.hapus} dihapus")
        return 0

    if args.plugin:
        id_plugin, nama = args.plugin
        for p in plugins:
            if p.ID == id_plugin and hasattr(p, "perintah"):
                return p.perintah(nama)
        print(f"plugin tak ditemukan atau tanpa perintah: {id_plugin}", file=sys.stderr)
        return 1

    pantau = buat_pantau()

    if args.status or args.sekali:
        pill_pantau = putaran_pantau(pantau, paksa=True, beri_tahu=False)
        pills = (integrasi.kumpulkan() + [x for x in (periksa_plugin(p, False) for p in plugins) if x]
                 + ([pill_pantau] if pill_pantau else []))
        integrasi.tulis(pills)
        for x in pills:
            print(f"{'●' if x['aktif'] else '○'} {x['judul']}: {x['sub']}")
        if pantau:
            for nama, (ok, alasan) in pantau.hasil.items():
                print(f"    {'✓' if ok else '✗'} {nama}: {alasan}")
        return 0

    jeda = min([getattr(p, "INTERVAL", INTERVAL_PILL) for p in plugins] + [INTERVAL_PILL])
    if pantau:
        jeda = min(jeda, JEDA_PANTAU)
    bawaan, dari_plugin, berikut = [], {}, {}
    pill_pantau = None
    terakhir_pill = 0.0
    try:
        while True:
            sekarang = time.monotonic()
            if not terakhir_pill or sekarang - terakhir_pill >= INTERVAL_PILL:
                bawaan = integrasi.kumpulkan()
                terakhir_pill = sekarang
            for p in plugins:
                if sekarang >= berikut.get(p.ID, 0):
                    dari_plugin[p.ID] = periksa_plugin(p)
                    berikut[p.ID] = sekarang + getattr(p, "INTERVAL", INTERVAL_PILL)
            pill_pantau = putaran_pantau(pantau) or pill_pantau
            integrasi.tulis(bawaan + [x for x in dari_plugin.values() if x]
                            + ([pill_pantau] if pill_pantau else []))
            time.sleep(jeda)
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
