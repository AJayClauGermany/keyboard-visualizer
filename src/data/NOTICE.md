# Layout data notices

The JSON files in this directory are **generated**; do not edit them by hand.
Regenerate with `npm run data` (see the main README).

## `windows.json`, `macos.json`

Derived from the Unicode CLDR keyboard data (release 43, `keyboards/windows`,
`keyboards/osx`, `keyboards/und`), © Unicode, Inc., distributed under the
Unicode License (see `UNICODE-LICENSE.txt`).

## `linux.json`

Compiled from xkeyboard-config (the XKB layout database shipped with
Linux desktops) through libxkbcommon, with dead keys resolved through the
libX11 `en_US.UTF-8` Compose table. xkeyboard-config and libX11 are
distributed under permissive X11/MIT-style licenses; see
https://gitlab.freedesktop.org/xkeyboard-config/xkeyboard-config/-/blob/master/COPYING
