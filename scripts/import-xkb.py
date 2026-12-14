#!/usr/bin/env python3
"""
Import Linux (XKB) layouts using libxkbcommon and the system xkeyboard-config data.

Requirements (Debian/Ubuntu): xkb-data, libxkbcommon0 (>= 1.6 for compose iteration),
libx11-data (Compose tables), iso-codes.

    npm run data:linux

Every layout and variant listed in rules/evdev.xml is compiled through libxkbcommon,
so includes, key types and level switches resolve exactly as they do on a desktop.
Dead keys are resolved through the en_US.UTF-8 Compose table.

Output: src/data/linux.json
"""
import ctypes
import ctypes.util
import json
import os
import sys
import xml.etree.ElementTree as ET

XKB_ROOT = os.environ.get("XKB_CONFIG_ROOT", "/usr/share/X11/xkb")
ISO_CODES = "/usr/share/iso-codes/json/iso_639-3.json"
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "data", "linux.json")

# XKB key names → W3C KeyboardEvent.code
XKB_TO_CODE = {
    "TLDE": "Backquote", "AE01": "Digit1", "AE02": "Digit2", "AE03": "Digit3", "AE04": "Digit4",
    "AE05": "Digit5", "AE06": "Digit6", "AE07": "Digit7", "AE08": "Digit8", "AE09": "Digit9",
    "AE10": "Digit0", "AE11": "Minus", "AE12": "Equal", "AE13": "IntlYen",
    "AD01": "KeyQ", "AD02": "KeyW", "AD03": "KeyE", "AD04": "KeyR", "AD05": "KeyT", "AD06": "KeyY",
    "AD07": "KeyU", "AD08": "KeyI", "AD09": "KeyO", "AD10": "KeyP", "AD11": "BracketLeft",
    "AD12": "BracketRight", "BKSL": "Backslash",
    "AC01": "KeyA", "AC02": "KeyS", "AC03": "KeyD", "AC04": "KeyF", "AC05": "KeyG", "AC06": "KeyH",
    "AC07": "KeyJ", "AC08": "KeyK", "AC09": "KeyL", "AC10": "Semicolon", "AC11": "Quote",
    "LSGT": "IntlBackslash", "AB01": "KeyZ", "AB02": "KeyX", "AB03": "KeyC", "AB04": "KeyV",
    "AB05": "KeyB", "AB06": "KeyN", "AB07": "KeyM", "AB08": "Comma", "AB09": "Period",
    "AB10": "Slash", "AB11": "IntlRo", "SPCE": "Space",
}

ISO_LEVEL3_SHIFT = 0xFE03
ISO_LEVEL3_LATCH = 0xFE04
ISO_LEVEL3_LOCK = 0xFE05
LEVEL3_KEYSYMS = {ISO_LEVEL3_SHIFT, ISO_LEVEL3_LATCH}
XK_SPACE = 0x20

lib = ctypes.CDLL(ctypes.util.find_library("xkbcommon") or "libxkbcommon.so.0")


class RuleNames(ctypes.Structure):
    _fields_ = [(n, ctypes.c_char_p) for n in ("rules", "model", "layout", "variant", "options")]


P = ctypes.c_void_p
U32 = ctypes.c_uint32
lib.xkb_context_new.restype = P
lib.xkb_context_new.argtypes = [ctypes.c_int]
lib.xkb_context_include_path_append.argtypes = [P, ctypes.c_char_p]
lib.xkb_keymap_new_from_names.restype = P
lib.xkb_keymap_new_from_names.argtypes = [P, ctypes.POINTER(RuleNames), ctypes.c_int]
lib.xkb_keymap_unref.argtypes = [P]
lib.xkb_keymap_key_by_name.restype = U32
lib.xkb_keymap_key_by_name.argtypes = [P, ctypes.c_char_p]
lib.xkb_keymap_mod_get_index.restype = U32
lib.xkb_keymap_mod_get_index.argtypes = [P, ctypes.c_char_p]
lib.xkb_keymap_min_keycode.restype = U32
lib.xkb_keymap_min_keycode.argtypes = [P]
lib.xkb_keymap_max_keycode.restype = U32
lib.xkb_keymap_max_keycode.argtypes = [P]
lib.xkb_keymap_num_levels_for_key.restype = U32
lib.xkb_keymap_num_levels_for_key.argtypes = [P, U32, U32]
lib.xkb_keymap_key_get_syms_by_level.restype = ctypes.c_int
lib.xkb_keymap_key_get_syms_by_level.argtypes = [P, U32, U32, U32, ctypes.POINTER(ctypes.POINTER(U32))]
lib.xkb_state_new.restype = P
lib.xkb_state_new.argtypes = [P]
lib.xkb_state_unref.argtypes = [P]
lib.xkb_state_update_mask.argtypes = [P, U32, U32, U32, U32, U32, U32]
lib.xkb_state_key_get_one_sym.restype = U32
lib.xkb_state_key_get_one_sym.argtypes = [P, U32]
lib.xkb_keysym_to_utf32.restype = U32
lib.xkb_keysym_to_utf32.argtypes = [U32]
lib.xkb_keysym_get_name.restype = ctypes.c_int
lib.xkb_keysym_get_name.argtypes = [U32, ctypes.c_char_p, ctypes.c_size_t]
lib.xkb_compose_table_new_from_locale.restype = P
lib.xkb_compose_table_new_from_locale.argtypes = [P, ctypes.c_char_p, ctypes.c_int]
lib.xkb_compose_table_iterator_new.restype = P
lib.xkb_compose_table_iterator_new.argtypes = [P]
lib.xkb_compose_table_iterator_next.restype = P
lib.xkb_compose_table_iterator_next.argtypes = [P]
lib.xkb_compose_table_iterator_free.argtypes = [P]
lib.xkb_compose_table_entry_sequence.restype = ctypes.POINTER(U32)
lib.xkb_compose_table_entry_sequence.argtypes = [P, ctypes.POINTER(ctypes.c_size_t)]
lib.xkb_compose_table_entry_utf8.restype = ctypes.c_char_p
lib.xkb_compose_table_entry_utf8.argtypes = [P]

XKB_KEYCODE_INVALID = 0xFFFFFFFF
XKB_MOD_INVALID = 0xFFFFFFFF


def keysym_name(ks):
    buf = ctypes.create_string_buffer(64)
    lib.xkb_keysym_get_name(ks, buf, 64)
    return buf.value.decode()


def keysym_text(ks):
    cp = lib.xkb_keysym_to_utf32(ks)
    if cp == 0 or cp < 0x20 or 0x7F <= cp < 0xA0:
        return None
    return chr(cp)


def is_dead(ks):
    return keysym_name(ks).startswith("dead_")


def load_iso639():
    """ISO 639-3/639-2 alpha-3 → BCP 47 preferred (alpha-2 where one exists)."""
    table = {}
    try:
        with open(ISO_CODES, encoding="utf-8") as f:
            for e in json.load(f)["639-3"]:
                table[e["alpha_3"]] = e.get("alpha_2", e["alpha_3"])
    except FileNotFoundError:
        print(f"warning: {ISO_CODES} missing; languages stay as ISO 639-3 codes", file=sys.stderr)
    # Bibliographic codes used by some xkb entries.
    for b, t in {"ger": "deu", "fre": "fra", "dut": "nld", "gre": "ell", "chi": "zho", "cze": "ces",
                 "slo": "slk", "rum": "ron", "per": "fas", "arm": "hye", "geo": "kat", "alb": "sqi",
                 "baq": "eus", "bur": "mya", "ice": "isl", "mac": "mkd", "mao": "mri", "may": "msa",
                 "tib": "bod", "wel": "cym"}.items():
        if t in table:
            table[b] = table[t]
    return table


def layout_list():
    """(layout, variant, description, [iso639], shortDescription) from rules/evdev.xml."""
    tree = ET.parse(os.path.join(XKB_ROOT, "rules", "evdev.xml"))
    out = []
    for layout in tree.getroot().iter("layout"):
        ci = layout.find("configItem")
        name = ci.findtext("name")
        desc = ci.findtext("description")
        langs = [e.text for e in ci.findall("languageList/iso639Id")]
        country = [e.text for e in ci.findall("countryList/iso3166Id")]
        out.append((name, "", desc, langs, country))
        for v in layout.findall("variantList/variant"):
            vci = v.find("configItem")
            vlangs = [e.text for e in vci.findall("languageList/iso639Id")] or langs
            vcountry = [e.text for e in vci.findall("countryList/iso3166Id")] or country
            out.append((name, vci.findtext("name"), vci.findtext("description"), vlangs, vcountry))
    return out


def compose_dead_table(ctx):
    """dead keysym name → {base char → result} from the en_US.UTF-8 Compose file."""
    table = lib.xkb_compose_table_new_from_locale(ctx, b"en_US.UTF-8", 0)
    if not table:
        print("warning: no Compose table; dead keys will not resolve", file=sys.stderr)
        return {}
    dead = {}
    it = lib.xkb_compose_table_iterator_new(table)
    while True:
        entry = lib.xkb_compose_table_iterator_next(it)
        if not entry:
            break
        n = ctypes.c_size_t()
        seq = lib.xkb_compose_table_entry_sequence(entry, ctypes.byref(n))
        if n.value != 2:
            continue
        first, second = seq[0], seq[1]
        if not is_dead(first) or is_dead(second):
            continue
        base = keysym_text(second)
        utf8 = lib.xkb_compose_table_entry_utf8(entry)
        if not base or not utf8:
            continue
        result = utf8.decode("utf-8", "replace")
        if not result or any(ord(c) < 0x20 for c in result):
            continue
        dead.setdefault(keysym_name(first), {})[base] = result
    lib.xkb_compose_table_iterator_free(it)
    return dead


# Fallback labels for dead keys whose "dead + space" sequence is not in Compose.
DEAD_LABEL_FALLBACK = {
    "dead_grave": "`", "dead_acute": "´", "dead_circumflex": "^", "dead_tilde": "~",
    "dead_macron": "¯", "dead_breve": "˘", "dead_abovedot": "˙", "dead_diaeresis": "¨",
    "dead_abovering": "˚", "dead_doubleacute": "˝", "dead_caron": "ˇ", "dead_cedilla": "¸",
    "dead_ogonek": "˛", "dead_iota": "ͺ", "dead_belowdot": "̣", "dead_hook": "̉", "dead_horn": "̛",
    "dead_stroke": "/", "dead_greek": "µ", "dead_currency": "¤",
}


def guess_form(lang_tags, country, keys):
    if "IntlRo" in keys or "IntlYen" in keys:
        if "ja" in lang_tags:
            return "jis"
        if "pt" in lang_tags:
            return "abnt"
    if "BR" in country:
        return "abnt"
    if "JP" in country:
        return "jis"
    ib, bs = keys.get("IntlBackslash"), keys.get("Backslash")
    if not ib:
        return "ansi"
    if bs and ib[0] == bs[0]:
        return "ansi"
    if "US" in country:
        return "ansi"
    return "iso"


def xkb_data_version():
    """Best-effort xkeyboard-config version (Debian/Ubuntu), for provenance only."""
    try:
        import subprocess
        out = subprocess.run(["dpkg-query", "-W", "-f=${Version}", "xkb-data"], capture_output=True, text=True)
        return out.stdout.strip() or "unknown"
    except OSError:
        return "unknown"


def main():
    iso = load_iso639()
    ctx = lib.xkb_context_new(0)
    dead_all = compose_dead_table(ctx)
    used_dead = set()
    layouts = []
    seen = set()
    for (name, variant, desc, langs, country) in layout_list():
        lid = f"linux/{name}" + (f"-{variant}" if variant else "")
        if lid in seen or name == "custom":
            continue
        seen.add(lid)
        names = RuleNames(b"evdev", b"pc105", name.encode(), variant.encode(), None)
        km = lib.xkb_keymap_new_from_names(ctx, ctypes.byref(names), 0)
        if not km:
            print(f"warning: could not compile {lid}", file=sys.stderr)
            continue
        state = lib.xkb_state_new(km)
        shift = lib.xkb_keymap_mod_get_index(km, b"Shift")
        # LevelThree is a virtual modifier; it is mapped onto Mod5 by the standard types.
        lv3 = lib.xkb_keymap_mod_get_index(km, b"Mod5")

        # Does the right Alt key switch to level 3 (AltGr)? Layouts without it
        # (e.g. plain "us") cannot reach level-3 symbols without extra options.
        has_lv3 = False
        ralt = lib.xkb_keymap_key_by_name(km, b"RALT")
        if ralt != XKB_KEYCODE_INVALID:
            for lvl in range(lib.xkb_keymap_num_levels_for_key(km, ralt, 0)):
                syms = ctypes.POINTER(U32)()
                n = lib.xkb_keymap_key_get_syms_by_level(km, ralt, 0, lvl, ctypes.byref(syms))
                if any(syms[i] in LEVEL3_KEYSYMS for i in range(n)):
                    has_lv3 = True

        masks = [0, 1 << shift]
        if has_lv3 and lv3 != XKB_MOD_INVALID:
            masks += [1 << lv3, (1 << shift) | (1 << lv3)]
        keys = {}
        for xkb_name, code in XKB_TO_CODE.items():
            kc = lib.xkb_keymap_key_by_name(km, xkb_name.encode())
            if kc == XKB_KEYCODE_INVALID:
                continue
            outs = []
            for mask in masks:
                lib.xkb_state_update_mask(state, mask, 0, 0, 0, 0, 0)
                ks = lib.xkb_state_key_get_one_sym(state, kc)
                if ks == 0:
                    outs.append(None)
                elif is_dead(ks):
                    dn = keysym_name(ks)
                    used_dead.add(dn)
                    outs.append({"d": dn})
                else:
                    outs.append(keysym_text(ks))
            # Level 3/4 falling through to level 1/2 is "no level-3 symbol"; drop the duplicates.
            if len(outs) > 2:
                if outs[2] == outs[0]:
                    outs[2] = None
                if outs[3] == outs[1] or (outs[3] == outs[0]):
                    outs[3] = None
            while outs and outs[-1] is None:
                outs.pop()
            if outs:
                keys[code] = outs
        lib.xkb_state_unref(state)
        lib.xkb_keymap_unref(km)
        if not keys:
            continue
        lang_tags = []
        for l in langs:
            t = iso.get(l, l)
            if t not in lang_tags:
                lang_tags.append(t)
        region = country[0] if country else ""
        locale = (lang_tags[0] if lang_tags else "und") + (f"-{region}" if region else "")
        layout = {
            "id": lid,
            "platform": "linux",
            "name": desc,
            "locale": locale,
            "languages": lang_tags or ["und"],
            "form": guess_form(lang_tags, country, keys),
            "keys": keys,
            "source": f"xkeyboard-config symbols: {name}" + (f"({variant})" if variant else ""),
        }
        if any(isinstance(o, dict) for outs in keys.values() for o in outs):
            layout["deadTable"] = "compose"
        layouts.append(layout)

    dead_table = {}
    for dn in sorted(used_dead):
        m = dead_all.get(dn, {})
        label = DEAD_LABEL_FALLBACK.get(dn) or m.get(" ") or dn.replace("dead_", "")
        dead_table[dn] = {"label": label, "map": dict(sorted(m.items()))}

    layouts.sort(key=lambda l: l["id"])
    dump = lambda v: json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    head = dump({"platform": "linux", "generatedFrom": f"xkeyboard-config {xkb_data_version()} via libxkbcommon",
                 "deadTables": {"compose": dead_table}})
    body = ",\n".join("  " + dump(l) for l in layouts)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(head[:-1] + ',\n"layouts":[\n' + body + "\n]}\n")
    print(f"linux: {len(layouts)} layouts, {len(dead_table)} dead keys")


if __name__ == "__main__":
    main()
