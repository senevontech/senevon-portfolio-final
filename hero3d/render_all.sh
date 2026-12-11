#!/usr/bin/env bash
# Full hero render: both variants, all passes, then grading. Output in hero3d/out/.
set -e
cd "$(dirname "$0")"
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.0/blender.exe}"
"$B" -b --factory-startup -P build_city.py
for v in desktop mobile; do
  for p in story lit id; do
    "$B" -b city.blend -P render.py -- --variant $v --pass $p --samples 48 --out out | grep "\[hero\]" || true
  done
  for p in story lit; do
    "$B" -b --factory-startup -P post.py -- --variant $v --pass $p --out out | grep -c "\[post\]" || true
  done
done
echo DONE
