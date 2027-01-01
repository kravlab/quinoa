#!/bin/bash
# THROWAWAY PROTOTYPE. Builds libav-6.11.9.0.2-oldvideo.* of this prototype from
# the sources beside this script, which are all unmodified.
#
# Usage: build.sh <work-dir> <out-dir>
# Needs: emsdk 6.0.5 active in the shell (emcc on PATH), pnpm, make, m4, xz.
set -euo pipefail

SOURCES=$(cd "$(dirname "$0")" && pwd)
WORK=$1
OUT=$2
VERSION=6.11.9.0.2
VARIANT=oldvideo

mkdir -p "$WORK" "$OUT"
WORK=$(cd "$WORK" && pwd)
OUT=$(cd "$OUT" && pwd)

tar -xf "$SOURCES/libav.js-$VERSION.tar.xz" -C "$WORK"
cd "$WORK/libav.js-$VERSION"

# The makefiles of libav.js take these from build/ instead of downloading them,
# and apply patches/ffmpeg of libav.js to FFmpeg.
mkdir -p build
cp "$SOURCES/ffmpeg-9.0.2.tar.xz" "$SOURCES/emfiberthreads-1.3.tar.gz" build/

# The tools that write the JavaScript side.
pnpm import
pnpm install --frozen-lockfile

(cd configs && node mkconfig.js "$VARIANT" "$(cat "$SOURCES/fragments.json")")
make -j"$(nproc)" OPTFLAGS="-O3" \
  "dist/libav-$VERSION-$VARIANT.mjs" "dist/libav-$VERSION-$VARIANT.wasm.mjs"
cp "dist/libav-$VERSION-$VARIANT.mjs" "dist/libav-$VERSION-$VARIANT.wasm.mjs" \
  "dist/libav-$VERSION-$VARIANT.wasm.wasm" "$OUT/"
