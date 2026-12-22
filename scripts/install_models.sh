#!/usr/bin/env bash
# Copy full-size exports into assets/models-src/<id>.glb and write the game-sized
# copy to assets/models/<id>.glb.   usage: scripts/install_models.sh "<src file>=<id>" ...
set -u
cd "$(dirname "$0")/.."
export NODE_OPTIONS=--max-old-space-size=8192
for pair in "$@"; do
  src="${pair%%=*}"; id="${pair##*=}"
  full="assets/models-src/$id.glb"
  if [ -f "$full" ] && ! cmp -s "$src" "$full"; then
    n=1; while [ -f "assets/models-src/${id}_v$n.glb" ]; do n=$((n+1)); done
    mv "$full" "assets/models-src/${id}_v$n.glb"; echo "[$id] previous source kept as ${id}_v$n.glb"
  fi
  [ -f "$full" ] || cp "$src" "$full"
  npx -y @gltf-transform/cli@4 optimize "$full" "assets/models/$id.glb" --compress false \
    --texture-compress webp --texture-size 2048 --simplify-ratio 0.012 --simplify-error 0.002 \
    --flatten true --join true >/dev/null 2>&1 \
    && echo "[$id] ok $(stat -c %s assets/models/$id.glb) bytes" || echo "[$id] FAILED"
done
