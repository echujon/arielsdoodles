#!/usr/bin/env bash
# Install an exact Hugo "extended" version on this Mac, into ~/bin.
#
#   scripts/install-hugo.sh            # the version in netlify.toml
#   scripts/install-hugo.sh 0.169.0    # a specific version
#
# Extended builds include the Sass compiler the theme needs. Hugo stopped
# publishing them after 0.169.0; newer versions also need Dart Sass 1.x.
set -euo pipefail

cd "$(dirname "$0")/.."

V="${1:-$(grep -o 'HUGO_VERSION="[^"]*"' netlify.toml | cut -d'"' -f2)}"
V="${V#v}"
if [[ -z "$V" ]]; then
  echo "No version given and none found in netlify.toml." >&2
  exit 1
fi

FILE="hugo_extended_${V}_darwin-universal.pkg"
BASE="https://github.com/gohugoio/hugo/releases/download/v${V}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Downloading Hugo ${V} extended..."
if ! curl -fsSL -o "$TMP/$FILE" "$BASE/$FILE"; then
  echo "No extended Mac download for Hugo ${V}." >&2
  echo "(The last version with one is 0.169.0.)" >&2
  exit 1
fi

# Check the download against Hugo's published checksums.
curl -fsSL -o "$TMP/checksums.txt" "$BASE/hugo_${V}_checksums.txt"
EXPECTED="$(grep " ${FILE}\$" "$TMP/checksums.txt" | cut -d' ' -f1)"
ACTUAL="$(shasum -a 256 "$TMP/$FILE" | cut -d' ' -f1)"
if [[ -z "$EXPECTED" || "$EXPECTED" != "$ACTUAL" ]]; then
  echo "Checksum doesn't match; not installing." >&2
  exit 1
fi

# Unpack the installer and take just the hugo program out of it (no admin
# password needed, nothing else on the Mac is changed).
pkgutil --expand-full "$TMP/$FILE" "$TMP/pkg"
BIN="$(find "$TMP/pkg" -type f -name hugo -perm -u+x | head -1)"
if [[ -z "$BIN" ]]; then
  echo "Couldn't find the hugo program inside $FILE." >&2
  exit 1
fi
mkdir -p "$HOME/bin"
mv "$BIN" "$HOME/bin/hugo"
chmod +x "$HOME/bin/hugo"
echo "Installed: $("$HOME/bin/hugo" version)"

# Put ~/bin first on the PATH (once) so this copy wins over Homebrew's.
if ! grep -qs 'export PATH="$HOME/bin:$PATH"' "$HOME/.zshrc"; then
  echo 'export PATH="$HOME/bin:$PATH"' >> "$HOME/.zshrc"
  echo "Added ~/bin to your PATH in ~/.zshrc."
fi

if [[ "$(command -v hugo)" != "$HOME/bin/hugo" ]]; then
  echo
  echo "Open a new terminal (or run: source ~/.zshrc) so 'hugo' uses this copy."
fi
if [[ -x /opt/homebrew/bin/hugo ]]; then
  echo "Homebrew's Hugo is still installed. To avoid mixing them up, run:"
  echo "  brew uninstall hugo"
fi
