#!/usr/bin/env bash
# Replaces skills/mattpocock with the skills that https://github.com/mattpocock/skills publishes at COMMIT.
# To update: set COMMIT, run this script, and review the diff. Never edit the copied files by hand.
set -euo pipefail

COMMIT=688f28b1fffc493a91d0d92f4a41ec1a8a853194

target="$(cd "$(dirname "$0")/.." && pwd)/skills/mattpocock"
source="$(mktemp -d)"
trap 'rm -rf "$source"' EXIT

curl -fsSL "https://codeload.github.com/mattpocock/skills/tar.gz/$COMMIT" | tar -xz -C "$source" --strip-components=1
# Read before the old copy is removed, so a bad download changes nothing.
paths="$(jq -er '.skills[]' "$source/.claude-plugin/plugin.json")"

rm -rf "$target"
mkdir -p "$target"
cp "$source/LICENSE" "$target/"
while IFS= read -r path; do
  cp -R "$source/$path" "$target/"
done <<< "$paths"
# Metadata for Codex, which dsh does not read.
rm -rf "$target"/*/agents
