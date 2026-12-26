#!/usr/bin/env bash
# Builds dist/repo-html-<version>.zip from extension/ and runs all tests on the
# packed files, then makes dist/store-form.html. Works on macOS and Linux.
# Needs zip and unzip.
set -euo pipefail
cd "$(dirname "$0")/.."

for tool in node zip unzip; do
  command -v "$tool" >/dev/null || { printf 'Missing tool: %s\n' "$tool" >&2; exit 1; }
done

version=$(node -p "JSON.parse(require('fs').readFileSync('extension/manifest.json', 'utf8')).version")
[ "$version" = "$(node -p "JSON.parse(require('fs').readFileSync('package.json', 'utf8')).version")" ] || {
  printf 'manifest.json and package.json have different versions\n' >&2; exit 1; }

npx eslint .

mkdir -p dist
zip_file="$PWD/dist/repo-html-$version.zip"
unpacked="$PWD/dist/unpacked"
rm -f "$zip_file"
rm -rf "$unpacked"
(cd extension && find . -type f ! -name '.*' | LC_ALL=C sort | zip -q -X "$zip_file" -@)
unzip -q "$zip_file" -d "$unpacked"

if ! EXTENSION_DIR="$unpacked" npm test; then
  rm -f "$zip_file"
  printf 'Tests failed, so the package was removed.\n' >&2
  exit 1
fi
rm -rf "$unpacked"
node scripts/form.js
printf 'Ready: %s\n' "$zip_file"
