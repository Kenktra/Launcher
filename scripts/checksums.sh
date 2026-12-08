#!/usr/bin/env bash
# Génère un SHA256SUMS.txt pour les installateurs.
# Usage : bash scripts/checksums.sh [dossier] [fichier-de-sortie]
set -euo pipefail

TARGET_DIR="${1:-target/release/bundle}"
OUTPUT="${2:-SHA256SUMS.txt}"

if [ ! -d "$TARGET_DIR" ]; then
  echo "Dossier introuvable : $TARGET_DIR" >&2
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  HASH=(sha256sum)
elif command -v shasum >/dev/null 2>&1; then
  HASH=(shasum -a 256)
else
  echo "sha256sum ou shasum est requis." >&2
  exit 1
fi

FILES="$(find "$TARGET_DIR" -type f \
  \( -name '*.exe' -o -name '*.msi' -o -name '*.AppImage' \
     -o -name '*.deb' -o -name '*.rpm' -o -name '*.dmg' \
     -o -name '*.apk' -o -name '*.zip' \) | sort)"

if [ -z "$FILES" ]; then
  echo "Aucun installateur trouvé dans $TARGET_DIR" >&2
  exit 1
fi

: > "$OUTPUT"
COUNT=0
while IFS= read -r file; do
  [ -z "$file" ] && continue
  relative="${file#"$TARGET_DIR"/}"
  digest="$("${HASH[@]}" "$file" | awk '{print $1}')"
  printf '%s  %s\n' "$digest" "$relative" >> "$OUTPUT"
  COUNT=$((COUNT + 1))
done <<< "$FILES"

echo "Écrit $OUTPUT ($COUNT fichier(s))."
