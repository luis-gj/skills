#!/bin/sh
# Packages a skill as a .skill file (a zip of the skill's folder) in dist/.
# Usage: ./package.sh <skill-folder>
set -e
cd "$(dirname "$0")"
name=$(basename "${1:-}")
if [ -z "$name" ] || [ ! -f "$name/SKILL.md" ]; then
  echo "Usage: ./package.sh <skill-folder>   (the folder must contain a SKILL.md)" >&2
  exit 1
fi
mkdir -p dist
rm -f "dist/$name.skill"
zip -qr "dist/$name.skill" "$name" -x '*/__pycache__/*' '*.pyc' '*/.DS_Store'
echo "Created dist/$name.skill"
