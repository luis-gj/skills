#!/bin/sh
# Empaqueta una skill como archivo .skill (un zip con la carpeta de la skill) en dist/.
# Uso: ./empaquetar.sh <carpeta-de-la-skill>
set -e
cd "$(dirname "$0")"
nombre=$(basename "${1:-}")
if [ -z "$nombre" ] || [ ! -f "$nombre/SKILL.md" ]; then
  echo "Uso: ./empaquetar.sh <carpeta-de-la-skill>   (la carpeta tiene que tener un SKILL.md)" >&2
  exit 1
fi
mkdir -p dist
rm -f "dist/$nombre.skill"
zip -qr "dist/$nombre.skill" "$nombre" -x '*/__pycache__/*' '*.pyc' '*/.DS_Store'
echo "Creado dist/$nombre.skill"
