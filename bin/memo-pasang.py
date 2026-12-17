#!/usr/bin/env python3
"""Pasang / lepas sambungan Memo ke agen coding dan ke systemd.

  memo-pasang.py claude          hook Claude Code di ~/.claude/settings.json
  memo-pasang.py opencode        plugin di ~/.config/opencode/plugins/memo.js
  memo-pasang.py extension       symlink extension/ ke GNOME Shell (dynamic-island@local)
  memo-pasang.py layanan         service memo-agen, memo-integrasi, memo-dengar (systemd --user)
  memo-pasang.py sambutan        sambutan Memo saat login + menu daya (ganti hallo-baban)
  memo-pasang.py kunci           layar kunci ala Memo (extension memo-kunci@local dari login/)
  memo-pasang.py status          apa saja yang sudah terpasang
  tambah --lepas untuk melepas, --ya untuk tidak bertanya.

Aturan Coucou untuk settings.json: tidak pernah ditimpa begitu saja —
cadangan bertanggal, digabung (hook lain tetap utuh), diff ditampilkan,
baru ditulis setelah dikonfirmasi.
"""

import argparse
import ast
import datetime
import difflib
import json
import os
import pathlib
import shutil
import subprocess
import sys

AKAR = pathlib.Path(__file__).resolve().parent
HOOK = str(AKAR / "memo-hook.py")
PENANDA = "memo-hook.py"


def bahasa():
    """Deteksi bahasa shell/lingkungan, dengan Indonesia sebagai bawaan."""
    pilihan = os.environ.get("MEMO_LANG", "")
    if pilihan.lower().split("_")[0].split("-")[0] in ("id", "en"):
        return pilihan.lower().split("_")[0].split("-")[0]
    for variabel in ("LANGUAGE", "LC_ALL", "LC_MESSAGES", "LANG"):
        for locale_sistem in os.environ.get(variabel, "").split(":"):
            kode = locale_sistem.lower().split("_")[0].split("-")[0].split(".")[0]
            if kode in ("id", "en"):
                return kode
    return "id"


def terjemah(indonesia, inggris=None):
    if inggris is None:
        if indonesia.startswith("Tulis perubahan ke ") and indonesia.endswith("?"):
            return f"Write changes to {indonesia[len('Tulis perubahan ke '):-1]}?"
        if indonesia.startswith("Hapus ") and indonesia.endswith("?"):
            return f"Remove {indonesia[len('Hapus '):-1]}?"
        if indonesia.startswith("Nonaktifkan extension "):
            return indonesia.replace("Nonaktifkan extension ", "Disable extension ", 1)
        return indonesia
    return inggris if bahasa() == "en" else indonesia


SETTINGS_CLAUDE = pathlib.Path.home() / ".claude" / "settings.json"
PLUGIN_OPENCODE = pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "opencode" / "plugins" / "memo.js"
EXT_UUID = "dynamic-island@local"
SUMBER_EXT = AKAR.parent / "extension"
DIR_EXT = pathlib.Path(os.environ.get("XDG_DATA_HOME") or pathlib.Path.home() / ".local" / "share") / "gnome-shell" / "extensions" / EXT_UUID
KUNCI_UUID = "memo-kunci@local"
SUMBER_KUNCI = AKAR.parent / "login"
DIR_KUNCI = DIR_EXT.parent / KUNCI_UUID
DIR_SYSTEMD = pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "systemd" / "user"
DIR_AUTOSTART = pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "autostart"
# Penanda yang dibaca extension tiap tombol daya diklik: ada = menu daya bawaan.
TANPA_SAMBUTAN = pathlib.Path(os.environ.get("XDG_CONFIG_HOME") or pathlib.Path.home() / ".config") / "memo" / "tanpa-sambutan"
SAMBUTAN = AKAR.parent / "sambutan" / "sambutan.js"
# Sambutan lama yang digantikan: autostart login + extension menu daya.
AUTOSTART_LAMA = "hallo-baban.desktop"
EXT_LAMA = "baban-power-greeting@local"

# Event Claude Code yang dikirim ke Memo, dan batas waktunya (detik). Hanya
# PermissionRequest yang lama: relay menunggu klik maks 110 detik.
EVENT_CLAUDE = {
    "SessionStart": 5, "UserPromptSubmit": 5, "PreToolUse": 5, "PostToolUse": 5,
    "PostToolUseFailure": 5, "PermissionRequest": 120, "Notification": 5,
    "Stop": 5, "StopFailure": 5, "SessionEnd": 5,
}
EVENT_BERMATCHER = ("PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest")


def _milik_memo(h):
    return isinstance(h, dict) and PENANDA in str(h.get("command", ""))


def lepas_hook(settings):
    """Salinan settings tanpa hook Memo; grup dan event yang kosong ikut hilang."""
    hasil = json.loads(json.dumps(settings))
    hooks = hasil.get("hooks")
    if not isinstance(hooks, dict):
        return hasil
    for event in list(hooks):
        grup_baru = []
        for grup in hooks[event] if isinstance(hooks[event], list) else []:
            if not isinstance(grup, dict):
                grup_baru.append(grup)
                continue
            sisa = [h for h in grup.get("hooks", []) if not _milik_memo(h)]
            if sisa:
                grup_baru.append({**grup, "hooks": sisa})
        if grup_baru:
            hooks[event] = grup_baru
        else:
            del hooks[event]
    if not hooks:
        del hasil["hooks"]
    return hasil


def pasang_hook(settings, perintah=HOOK):
    """Salinan settings dengan hook Memo terpasang tepat sekali per event."""
    hasil = lepas_hook(settings)
    hooks = hasil.setdefault("hooks", {})
    for event, batas in EVENT_CLAUDE.items():
        grup = {"hooks": [{"type": "command", "command": perintah, "timeout": batas}]}
        if event in EVENT_BERMATCHER:
            grup = {"matcher": "*", **grup}
        hooks.setdefault(event, []).append(grup)
    return hasil


def _json(d):
    return json.dumps(d, indent=2, ensure_ascii=False) + "\n"


def _konfirmasi(teks, ya):
    if ya:
        return True
    if not sys.stdin.isatty():
        print(terjemah("Tidak ada terminal untuk bertanya; ulangi dengan --ya untuk menulis.",
                       "No terminal available for confirmation; rerun with --ya to write."))
        return False
    return input(f"{terjemah(teks)} [y/N] ").strip().lower() in ("y", "ya", "yes")


def tulis_dengan_diff(path, lama, baru, ya):
    if lama == baru:
        print(f"{path}: {terjemah('tidak ada yang berubah.', 'nothing changed.')}")
        return True
    sys.stdout.writelines(difflib.unified_diff(
        lama.splitlines(True), baru.splitlines(True), f"{path} (sekarang)", f"{path} (baru)"))
    if not _konfirmasi(f"\nTulis perubahan ke {path}?", ya):
        print(terjemah("Dibatalkan, tidak ada yang ditulis.", "Cancelled; nothing was written."))
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        cap = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        cadangan = path.with_name(f"{path.name}.memo-{cap}.bak")
        shutil.copy2(path, cadangan)
        print(f"{terjemah('Cadangan', 'Backup')}: {cadangan}")
    tmp = path.with_name(path.name + ".memo-tmp")
    tmp.write_text(baru, encoding="utf-8")
    os.replace(tmp, path)
    print(f"{terjemah('Tertulis', 'Written')}: {path}")
    return True


def cmd_claude(lepas, ya, path=SETTINGS_CLAUDE):
    lama = path.read_text(encoding="utf-8") if path.exists() else "{}\n"
    try:
        settings = json.loads(lama)
    except ValueError:
        print(f"{path} {terjemah('bukan JSON yang sah — tidak disentuh.', 'is not valid JSON — left untouched.')}", file=sys.stderr)
        return 1
    baru = lepas_hook(settings) if lepas else pasang_hook(settings)
    teks_lama = lama if path.exists() else ""
    return 0 if tulis_dengan_diff(path, teks_lama, _json(baru), ya) else 1


PLUGIN_JS = """// Plugin Memo untuk OpenCode — dibuat oleh memo-pasang.py.
// Meneruskan event OpenCode ke relay Memo, fire-and-forget: OpenCode tidak
// pernah menunggu, dan tidak terjadi apa-apa bila Memo mati.
import { spawn } from 'node:child_process';

const HOOK = %s;
const PETA = {
  'session.created': 'SessionStart',
  'session.idle': 'Stop',
  'session.error': 'StopFailure',
  'session.deleted': 'SessionEnd',
};

function teruskan(hook_event_name, payload) {
  try {
    const p = spawn(HOOK, ['--agent', 'opencode'], { stdio: ['pipe', 'ignore', 'ignore'], detached: true });
    p.on('error', () => {});
    p.stdin.on('error', () => {});
    p.stdin.end(JSON.stringify({ hook_event_name, ...payload }) + '\\n');
    p.unref();
  } catch {}
}

// OpenCode 1.x membaca `server`.
const server = async ({ directory } = {}) => ({
  event: async ({ event }) => {
    const nama = PETA[event?.type];
    if (!nama) return;
    const props = event.properties || {};
    teruskan(nama, { session_id: props.sessionID || props.info?.id || '', cwd: directory || '' });
  },
  'chat.message': async (input, output) => {
    const teks = (output?.parts || []).filter(p => p?.type === 'text').map(p => p.text).join(' ');
    teruskan('UserPromptSubmit', { session_id: input?.sessionID || '', cwd: directory || '', prompt: teks.slice(0, 500) });
  },
  'tool.execute.before': async (input, output) => {
    teruskan('PreToolUse', { session_id: input?.sessionID || '', cwd: directory || '',
      tool_name: typeof input?.tool === 'string' ? input.tool : '', tool_input: output?.args ?? null });
  },
  'tool.execute.after': async (input) => {
    teruskan('PostToolUse', { session_id: input?.sessionID || '', cwd: directory || '',
      tool_name: typeof input?.tool === 'string' ? input.tool : '', tool_input: input?.args ?? null });
  },
});

// OpenCode 2.x membaca `setup`: hook dan nama event-nya berbeda dari 1.x.
const PETA_V2 = {
  'session.created': 'SessionStart',
  'session.execution.succeeded': 'Stop',
  'session.execution.interrupted': 'Stop',
  'session.execution.failed': 'StopFailure',
  'session.deleted': 'SessionEnd',
};

async function setup(ctx) {
  const cwd = ctx.location?.directory ?? ctx.directory ?? '';
  const sesi = new Set(); // sesi yang pernah lewat hook instance ini
  const alat = (nama) => (e) => {
    sesi.add(e?.sessionID);
    teruskan(nama, { session_id: e?.sessionID || '', cwd, tool_name: e?.tool || '', tool_input: e?.input ?? null });
  };
  const daftar = [
    await ctx.tool?.hook?.('execute.before', alat('PreToolUse')),
    await ctx.tool?.hook?.('execute.after', alat('PostToolUse')),
    await ctx.session?.hook?.('prompt', (e) => {
      sesi.add(e?.sessionID);
      teruskan('UserPromptSubmit', { session_id: e?.sessionID || '', cwd, prompt: (e?.prompt?.text || '').slice(0, 500) });
    }),
  ];
  const henti = new AbortController();
  // Sengaja tidak di-await: aliran event hidup selama plugin hidup.
  (async () => {
    try {
      for await (const e of ctx.event?.subscribe?.({ signal: henti.signal }) ?? []) {
        const nama = PETA_V2[e?.type];
        const asal = e?.location?.directory ?? e?.data?.location?.directory;
        // Tiap folder proyek memuat plugin sendiri; abaikan event milik folder lain.
        // Event tanpa folder hanya diteruskan oleh instance yang mengenal sesinya.
        if (!nama || (asal ? asal !== cwd : !sesi.has(e.data?.sessionID))) continue;
        teruskan(nama, { session_id: e.data?.sessionID || '', cwd });
      }
    } catch {}
  })();
  return async () => {
    henti.abort();
    await Promise.allSettled(daftar.map((d) => d?.dispose?.()));
  };
}

export default { id: 'memo', setup, server };
"""


def cmd_opencode(lepas, ya, path=PLUGIN_OPENCODE):
    if lepas:
        if path.exists() and _konfirmasi(f"Hapus {path}?", ya):
            path.unlink()
            print(f"Dihapus: {path}")
        return 0
    lama = path.read_text(encoding="utf-8") if path.exists() else ""
    return 0 if tulis_dengan_diff(path, lama, PLUGIN_JS % json.dumps(HOOK), ya) else 1


def unit(nama, deskripsi, perintah):
    return f"""[Unit]
Description={deskripsi}
PartOf=graphical-session.target
After=graphical-session.target

[Service]
Type=simple
ExecStart={perintah}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=graphical-session.target
"""


LAYANAN = {
    "memo-agen.service": ("Memo — sesi agen coding & kartu izin (ala Coucou)",
                          f"/usr/bin/python3 {AKAR / 'memo-agen.py'}"),
    "memo-integrasi.service": ("Memo — pill integrasi + plugin",
                               f"/usr/bin/python3 {AKAR / 'memo-integrasi.py'}"),
    # faster-whisper hanya ada di .venv repo, bukan di python3 sistem.
    "memo-dengar.service": ("Memo — mendengar panggilan \"Memo\" (whisper lokal)",
                            f"/usr/bin/nice -n 5 {AKAR.parent / '.venv/bin/python'} {AKAR / 'memo-dengar.py'}"),
}


def _systemctl(*arg):
    return subprocess.run(["systemctl", "--user", *arg], capture_output=True, text=True)


def cmd_layanan(lepas, ya):
    if lepas:
        for nama in LAYANAN:
            _systemctl("disable", "--now", nama)
            (DIR_SYSTEMD / nama).unlink(missing_ok=True)
            print(f"Dilepas: {nama}")
        _systemctl("daemon-reload")
        return 0
    DIR_SYSTEMD.mkdir(parents=True, exist_ok=True)
    for nama, (desk, perintah) in LAYANAN.items():
        (DIR_SYSTEMD / nama).write_text(unit(nama, desk, perintah), encoding="utf-8")
    _systemctl("daemon-reload")
    for nama in LAYANAN:
        r = _systemctl("enable", "--now", nama)
        _systemctl("restart", nama)
        print(f"{nama}: {'aktif' if r.returncode == 0 else r.stderr.strip()}")
    return 0


def _taut_extension(lepas, uuid, sumber, tujuan):
    if lepas:
        _gnome_extensions("disable", uuid)
        if tujuan.is_symlink():
            tujuan.unlink()
            print(f"{terjemah('Dilepas', 'Removed')}: {tujuan}")
        return 0
    if tujuan.is_symlink() and tujuan.resolve() == sumber.resolve():
        print(terjemah(f"{tujuan} sudah menunjuk {sumber}", f"{tujuan} already points to {sumber}"))
    elif tujuan.exists() or tujuan.is_symlink():
        print(terjemah(f"{tujuan} sudah ada dan bukan symlink ke repo ini — pindahkan dulu.",
                        f"{tujuan} already exists and is not a symlink to this repo — move it first."), file=sys.stderr)
        return 1
    else:
        tujuan.parent.mkdir(parents=True, exist_ok=True)
        tujuan.symlink_to(sumber)
        print(f"{terjemah('Tertaut', 'Linked')}: {tujuan} -> {sumber}")
    if not aktifkan_extension(uuid):
        print(terjemah(f"{uuid} gagal diaktifkan; aktifkan lewat aplikasi Extensions setelah login ulang.",
                       f"{uuid} could not be enabled; enable it in Extensions after logging in again."), file=sys.stderr)
    print(terjemah("Versi terbaru termuat setelah logout/login (Wayland tidak bisa memuat ulang extension).",
                   "The latest version loads after logging out and back in (Wayland cannot reload extensions)."))
    return 0


def cmd_extension(lepas, ya):
    if not lepas:
        subprocess.run(["glib-compile-schemas", str(SUMBER_EXT / "schemas")], check=False)
    return _taut_extension(lepas, EXT_UUID, SUMBER_EXT, DIR_EXT)


def cmd_kunci(lepas, ya):
    return _taut_extension(lepas, KUNCI_UUID, SUMBER_KUNCI, DIR_KUNCI)


DESKTOP_SAMBUTAN = """[Desktop Entry]
Type=Application
Name=Sambutan Memo
Comment=Memo menyapa setelah login
Exec=gjs -m "%s" masuk
X-GNOME-Autostart-Delay=2
NoDisplay=true
"""
TANDA_SEMBUNYI = "# Disembunyikan memo-pasang.py sambutan: sambutan Memo menggantikannya.\nHidden=true\n"


def sembunyikan_entri(isi):
    """Tambah Hidden=true tepat di bawah [Desktop Entry] (bukan di grup lain)."""
    if TANDA_SEMBUNYI in isi:
        return isi
    kepala = "[Desktop Entry]\n"
    if kepala in isi:
        return isi.replace(kepala, kepala + TANDA_SEMBUNYI, 1)
    return isi.rstrip("\n") + "\n" + TANDA_SEMBUNYI


def _gnome_extensions(*arg):
    return subprocess.run(["gnome-extensions", *arg], capture_output=True, text=True)


def _gsettings(*arg):
    return subprocess.run(["gsettings", *arg], capture_output=True, text=True)


def aktifkan_extension(uuid):
    """Aktifkan extension. Shell yang sedang jalan belum mengenal extension
    yang baru ditautkan (dipindai saat login), jadi `gnome-extensions enable`
    gagal; uuid lalu ditambahkan langsung ke enabled-extensions."""
    if _gnome_extensions("enable", uuid).returncode == 0:
        return True
    r = _gsettings("get", "org.gnome.shell", "enabled-extensions")
    if r.returncode != 0:
        return False
    teks = r.stdout.strip().removeprefix("@as ")
    try:
        daftar = ast.literal_eval(teks)
    except (ValueError, SyntaxError):
        return False
    if uuid not in daftar:
        daftar.append(uuid)
        if _gsettings("set", "org.gnome.shell", "enabled-extensions", str(daftar)).returncode != 0:
            return False
    return True


def cmd_sambutan(lepas, ya, dir_autostart=None, penanda=None):
    dir_autostart = dir_autostart or DIR_AUTOSTART
    penanda = penanda or TANPA_SAMBUTAN
    memo = dir_autostart / "memo-sambutan.desktop"
    lama = dir_autostart / AUTOSTART_LAMA
    if lepas:
        if memo.exists():
            memo.unlink()
            print(f"Dihapus: {memo}")
        if lama.exists() and TANDA_SEMBUNYI in (isi := lama.read_text(encoding="utf-8")):
            tulis_dengan_diff(lama, isi, isi.replace(TANDA_SEMBUNYI, ""), ya)
        penanda.parent.mkdir(parents=True, exist_ok=True)
        penanda.touch()
        print("Menu daya kembali ke bawaan GNOME (berlaku langsung).")
        if _gnome_extensions("info", EXT_LAMA).returncode == 0:
            print(f"Sambutan lama: gnome-extensions enable {EXT_LAMA}")
        return 0
    isi_memo = memo.read_text(encoding="utf-8") if memo.exists() else ""
    if not tulis_dengan_diff(memo, isi_memo, DESKTOP_SAMBUTAN % SAMBUTAN, ya):
        return 1
    if lama.exists():
        isi = lama.read_text(encoding="utf-8")
        if not tulis_dengan_diff(lama, isi, sembunyikan_entri(isi), ya):
            return 1
    penanda.unlink(missing_ok=True)
    if EXT_LAMA in _gnome_extensions("list", "--enabled").stdout.split():
        if _konfirmasi(f"Nonaktifkan extension {EXT_LAMA} (menu dayanya digantikan Memo)?", ya):
            r = _gnome_extensions("disable", EXT_LAMA)
            print(f"{EXT_LAMA}: {'dinonaktifkan' if r.returncode == 0 else r.stderr.strip()}")
    print("Menu daya memakai sambutan Memo setelah logout/login (extension Memo dimuat ulang).")
    return 0


def cmd_status():
    try:
        settings = json.loads(SETTINGS_CLAUDE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        settings = {}
    hooks = settings.get("hooks") or {}
    terpasang = [e for e in EVENT_CLAUDE if any(
        _milik_memo(h) for g in hooks.get(e, []) if isinstance(g, dict) for h in g.get("hooks", []))]
    if bahasa() == "en":
        print(f"Claude Code : {len(terpasang)}/{len(EVENT_CLAUDE)} events"
              + ("" if terpasang else "  (memo-pasang.py claude)"))
        print(f"OpenCode    : {'installed' if PLUGIN_OPENCODE.exists() else 'not installed  (memo-pasang.py opencode)'}")
    else:
        print(f"Claude Code : {len(terpasang)}/{len(EVENT_CLAUDE)} event"
              + ("" if terpasang else "  (memo-pasang.py claude)"))
        print(f"OpenCode    : {'terpasang' if PLUGIN_OPENCODE.exists() else 'belum  (memo-pasang.py opencode)'}")
    tertaut = DIR_EXT.is_symlink() and DIR_EXT.resolve() == SUMBER_EXT.resolve()
    if bahasa() == "en":
        print(f"Extension   : {'linked to ' + str(SUMBER_EXT) if tertaut else 'not installed  (memo-pasang.py extension)'}")
    else:
        print(f"Extension   : {'tertaut ke ' + str(SUMBER_EXT) if tertaut else 'belum  (memo-pasang.py extension)'}")
    kunci = DIR_KUNCI.is_symlink() and DIR_KUNCI.resolve() == SUMBER_KUNCI.resolve()
    if bahasa() == "en":
        print(f"Lock screen : {'linked to ' + str(SUMBER_KUNCI) if kunci else 'not installed  (memo-pasang.py kunci)'}")
    else:
        print(f"Layar kunci : {'tertaut ke ' + str(SUMBER_KUNCI) if kunci else 'belum  (memo-pasang.py kunci)'}")
    for nama in LAYANAN:
        aktif = _systemctl("is-active", nama).stdout.strip()
        print(f"{nama:<22}: {aktif}")
    sambutan = (DIR_AUTOSTART / "memo-sambutan.desktop").exists() and not TANPA_SAMBUTAN.exists()
    if bahasa() == "en":
        print(f"Greeting    : {'installed' if sambutan else 'not installed  (memo-pasang.py sambutan)'}")
    else:
        print(f"Sambutan    : {'terpasang' if sambutan else 'belum  (memo-pasang.py sambutan)'}")
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("sasaran", choices=("claude", "opencode", "extension", "layanan", "sambutan", "kunci", "status"))
    ap.add_argument("--lepas", action="store_true")
    ap.add_argument("--ya", action="store_true", help="tulis tanpa bertanya")
    ap.add_argument("--cetak", action="store_true", help="claude: cetak hook saja, tidak menulis apa pun")
    args = ap.parse_args(argv)
    if args.sasaran == "claude" and args.cetak:
        print(_json(pasang_hook({})), end="")
        return 0
    return {"claude": lambda: cmd_claude(args.lepas, args.ya),
            "opencode": lambda: cmd_opencode(args.lepas, args.ya),
            "extension": lambda: cmd_extension(args.lepas, args.ya),
            "layanan": lambda: cmd_layanan(args.lepas, args.ya),
            "sambutan": lambda: cmd_sambutan(args.lepas, args.ya),
            "kunci": lambda: cmd_kunci(args.lepas, args.ya),
            "status": cmd_status}[args.sasaran]()


if __name__ == "__main__":
    sys.exit(main())
