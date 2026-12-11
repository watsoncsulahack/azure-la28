#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  printf 'Usage: bash %s /path/to/rapidway\n' "$0" >&2
  exit 2
fi
kit_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
rapidway=$(cd -- "$1" && pwd)
model_repo=${AZURE_LA28_REPO:-$(git -C "$kit_dir" rev-parse --show-toplevel)}
fixture_source="$kit_dir/fixtures/rapidway-preview-hall.json"
fixture_path="$rapidway/tool/fixtures/rapidway-preview-hall.json"
if [[ -e "$fixture_path" ]] && ! cmp -s "$fixture_source" "$fixture_path"; then
  printf 'Refusing to replace a modified fixture: %s\n' "$fixture_path" >&2
  exit 1
fi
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
# Read only the pinned inputs. git archive can hydrate unrelated blobs in a
# partial clone (including research data). Keep generated files out of Azure LA28.
for path in "${paths[@]}"; do
  mkdir -p "$model_tmp/$(dirname "$path")"
  git -C "$model_repo" cat-file blob "$commit:$path" > "$model_tmp/$path"
done
git -C "$model_tmp" apply "$kit_dir/reference-0.4.7.patch"
mkdir -p "$model_tmp/$app/scripts"
cp "$kit_dir/export-seating-rows.mjs" "$model_tmp/$app/scripts/"
node "$model_tmp/$app/scripts/export-seating-rows.mjs"

patch="$kit_dir/rapidway-a4a041c5.patch"
pilot_patch="$kit_dir/reusable-venue-pilot.patch"
navigation_patch="$kit_dir/navigation-demo.patch"
# Higher layers edit files added or modified by earlier layers.
if ! git -C "$rapidway" apply --reverse --check "$navigation_patch" 2>/dev/null; then
  if ! git -C "$rapidway" apply --reverse --check "$pilot_patch" 2>/dev/null; then
    if ! git -C "$rapidway" apply --unidiff-zero --reverse --check "$patch" 2>/dev/null; then
      if ! git -C "$rapidway" apply --unidiff-zero "$patch"; then
        printf 'The RapidWay patch needs the a4a041c5 capstone source snapshot.\n' >&2
        exit 1
      fi
    fi
    if ! git -C "$rapidway" apply "$pilot_patch"; then
      printf 'The reusable venue pilot patch conflicts with the RapidWay checkout.\n' >&2
      exit 1
    fi
  fi
  if ! git -C "$rapidway" apply "$navigation_patch"; then
    printf 'The navigation/demo patch conflicts with the RapidWay checkout.\n' >&2
    exit 1
  fi
fi

COLISEUM_DIST="$model_tmp/$app/dist" node "$rapidway/tool/build_coliseum.mjs" --write
COLISEUM_DIST="$model_tmp/$app/dist" node "$rapidway/tool/build_coliseum.mjs"
mkdir -p "$(dirname "$fixture_path")"
cp "$fixture_source" "$fixture_path"
node "$kit_dir/export-street-preview.mjs" \
  "$rapidway/assets/coliseum-route-data.json" \
  "$rapidway/tool/fixtures/coliseum-east-approach-preview.json"
