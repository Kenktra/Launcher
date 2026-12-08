#!/usr/bin/env bash
# Build local du client Tauri 2.
# Usage : bash scripts/build-local.sh [options Tauri]
#   --debug       build de développement
#   --no-bundle   compile sans créer d'installeur
#
# Ce script ne tente pas d'installer les dépendances système : sans sudo,
# utilisez la CI ou installez les paquets listés dans docs/BUILD.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v bun >/dev/null 2>&1; then
  echo "Bun est requis : https://bun.sh" >&2
  exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "Rust/cargo est requis : https://rustup.rs" >&2
  exit 1
fi

if [ "$(uname -s)" = "Linux" ] && command -v pkg-config >/dev/null 2>&1; then
  if ! pkg-config --exists webkit2gtk-4.1; then
    echo "Attention : webkit2gtk-4.1 est absent. Le build Tauri Linux échouera." >&2
    echo "Installez les paquets listés dans docs/BUILD.md (sudo requis)." >&2
  fi
fi

echo "== Installation des dépendances frontend =="
bun install --frozen-lockfile

echo "== Build du frontend =="
bun run build

echo "== Build Tauri =="
cd apps/desktop
bunx @tauri-apps/cli build "$@"

echo
echo "Artefacts possibles :"
echo "  $ROOT/target/release/bundle/"
echo "  $ROOT/apps/desktop/src-tauri/target/release/bundle/"
echo
echo "Rappel : un hôte Linux ne compile pas Windows/macOS/iOS."
echo "Ces cibles passent par .github/workflows/release.yml."
