#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  printf 'Usage: bash %s /path/to/rapidway\n' "$0" >&2
  exit 2
fi
kit_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
rapidway=$(cd -- "$1" && pwd)
model_repo=${AZURE_LA28_REPO:-$(git -C "$kit_dir" rev-parse --show-toplevel)}
commit=4b15fc664bf8547c84d5a7d6bdf44fd78f1f9ec1
app=apps/coliseum-mvp
paths=(package.json dist/model.js dist/navigation.js dist/datum.js dist/entrance.js
  dist/entrance-glyphs.js dist/seating.js dist/hybrid-model.js dist/native-surface.js
  dist/surface-index.js dist/data/venue.json dist/vendor/three.module.js
  dist/vendor/OrbitControls.js dist/vendor/BufferGeometryUtils.js dist/vendor/LICENSE
  dist/vendor/DEJAVU-LICENSE.txt)
for i in "${!paths[@]}"; do
  paths[i]="$app/${paths[i]}"
done

model_tmp=$(mktemp -d)
trap 'rm -rf -- "$model_tmp"' EXIT
git -C "$model_repo" archive "$commit" "${paths[@]}" | tar -x -C "$model_tmp"
git -C "$model_tmp" apply "$kit_dir/reference-0.4.7.patch"
mkdir -p "$model_tmp/$app/scripts"
cp "$kit_dir/export-seating-rows.mjs" "$model_tmp/$app/scripts/"
node "$model_tmp/$app/scripts/export-seating-rows.mjs"

patch="$kit_dir/rapidway-a4a041c5.patch"
if git -C "$rapidway" apply --unidiff-zero --check "$patch"; then
  git -C "$rapidway" apply --unidiff-zero "$patch"
elif ! git -C "$rapidway" apply --unidiff-zero --reverse --check "$patch"; then
  printf 'The RapidWay patch needs the a4a041c5 capstone source snapshot.\n' >&2
  exit 1
fi

COLISEUM_DIST="$model_tmp/$app/dist" node "$rapidway/tool/build_coliseum.mjs" --write
