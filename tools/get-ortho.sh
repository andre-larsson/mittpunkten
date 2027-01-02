#!/usr/bin/env bash
# Downloads Lantmäteriet's 1998 aerial photo of Eslöv into data/raw/ortho/.
# Needs a Geotorget account with access to "Ortofoto Nedladdning".
# Run it in a terminal: it asks for the password and does not keep it. The username
# is kept in ~/.config/mittpunkten/geotorget-user, see tools/login.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/raw/ortho
kept=${XDG_CONFIG_HOME:-$HOME/.config}/mittpunkten/geotorget-user
user=$(cat "$kept" 2>/dev/null || true)
if [ -n "$user" ]; then echo "Geotorget username: $user (stored)"; else read -rp 'Geotorget username: ' user; fi
read -rsp 'Password: ' pass; echo
esc() { local s=${1//\\/\\\\}; printf '%s' "${s//\"/\\\"}"; }
base=https://dl1.lantmateriet.se/bild/data/orto/se1g/02c/no
for id in o02c8i_c98 o02c8j_c98 o02c9i_c98 o02c9j_c98; do
  out=data/raw/ortho/$id.tif
  if [ -s "$out" ]; then echo "$id: already here"; continue; fi
  # The login goes to curl on standard input, so it is not in the process list.
  code=$(printf 'user = "%s:%s"\n' "$(esc "$user")" "$(esc "$pass")" | curl -K - -sS -o "$out.part" -w '%{http_code}' "$base/$id.tif") || code=failed
  if [ "$code" = 200 ]; then mv "$out.part" "$out"; echo "$id: $(du -h "$out" | cut -f1)"
  else rm -f "$out.part"; echo "$id: refused ($code). Is the access to Ortofoto Nedladdning active?"; exit 1; fi
done
echo 'Done. The photo is black and white, 1 m per pixel, flown in 1998. Credit: Lantmäteriet, CC BY 4.0.'
