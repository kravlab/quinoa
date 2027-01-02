#!/bin/bash
# Builds the "quinoa" variant of libav.js (FFmpeg as WASM) from the sources
# beside this script, which are all unmodified.
#
# Usage: build.sh <out-dir> [work-dir]
#   out-dir   receives the three files of the decoder
#   work-dir  a missing or empty directory that keeps the build tree; without it
#             a temporary one is used and removed after a successful build
#
# Also rewrites changes.diff beside this script.
# Needs: Emscripten (see EMSCRIPTEN below) active in the shell, Node.js, pnpm,
# make, m4, patch, diff, xz, and network access for the packages of libav.js.
set -euo pipefail

EMSCRIPTEN=6.0.5
FFMPEG=9.0.2
LIBAVJS=6.11.9.0.2
EMFT=1.3
VARIANT=quinoa
# LGPL 2.1 section 2b: each modified file of the library says that it was
# changed, and when.
NOTICE="Changed for Quinoa's build by the FFmpeg patches of libav.js. Date of change: 2027-01-01."

# The same bytes whatever the locale, the time zone and the day of the build.
export LC_ALL=C TZ=UTC SOURCE_DATE_EPOCH=1798761600

# Prints a message and stops the build.
fail() {
  echo "build.sh: $*" >&2
  exit 1
}

# Puts NOTICE at the top of one file, as a comment of that file's language.
add_notice() {
  case $1 in
    *.c | *.h) sed -i "1i /* $NOTICE */" "$1" ;;
    # The first line of a shell script names its interpreter.
    */configure) sed -i "1a # $NOTICE" "$1" ;;
    # Makefiles and the Doxyfile.
    *) sed -i "1i # $NOTICE" "$1" ;;
  esac
}

[ $# -ge 1 ] || fail "usage: build.sh <out-dir> [work-dir]"
case $(emcc --version) in
  *" $EMSCRIPTEN ("*) ;;
  *) fail "Emscripten $EMSCRIPTEN is required" ;;
esac

SOURCES=$(cd "$(dirname "$0")" && pwd -P)
mkdir -p "$1"
OUT=$(cd "$1" && pwd -P)
WORK=${2:-$(mktemp -d)}
mkdir -p "$WORK"
WORK=$(cd "$WORK" && pwd -P)
[ -z "$(ls -A "$WORK")" ] || fail "the work directory is not empty: $WORK"
echo "Build tree: $WORK"
# The makefiles ask git for a version: never answer from a repository above.
export GIT_CEILING_DIRECTORIES="$WORK"

(cd "$SOURCES" && sha256sum --check --strict -) <<'SUMS'
0fe933d7742de3b3213608e0fb087a1ae0d060604d5835f7c9cdfcee0fc8cbcb  emfiberthreads-1.3.tar.gz
8c3850283eb25fa026482078a04051e0be17347b09ef81a0849bec15a96e002e  ffmpeg-9.0.2.tar.xz
f076c27e12b879fe3b87e60350f90c9233217bdc34362a0992b38115da966615  libav.js-6.11.9.0.2.tar.xz
SUMS

tar -xf "$SOURCES/libav.js-$LIBAVJS.tar.xz" -C "$WORK"
cd "$WORK/libav.js-$LIBAVJS"

# The makefiles of libav.js take these from build/ instead of downloading them,
# and apply patches/ffmpeg of libav.js to FFmpeg.
mkdir -p build
cp "$SOURCES/ffmpeg-$FFMPEG.tar.xz" "$SOURCES/emfiberthreads-$EMFT.tar.gz" build/

# The tools that write the JavaScript side, at the versions libav.js locks.
pnpm --ignore-workspace import
pnpm --ignore-workspace install --frozen-lockfile

(cd configs && node mkconfig.js "$VARIANT" "$(cat "$SOURCES/fragments.json")")

# Only FFmpeg: "make extract" would download every library libav.js knows.
tree="build/ffmpeg-$FFMPEG"
make "$tree/PATCHED"
series="series${FFMPEG%%.*}"
# Every file that the patch series writes.
(cd patches/ffmpeg && xargs cat <"$series") |
  sed -n 's|^+++ [^/]*/\([^[:space:]]*\).*|\1|p' | sort -u >"$WORK/patched"
while read -r file; do
  add_notice "$tree/$file"
done <"$WORK/patched"
# The notice made configure newer than the mark: make would patch a second time.
touch "$tree/PATCHED"

make -j"$(nproc)" OPTFLAGS="-O3" \
  "dist/libav-$LIBAVJS-$VARIANT.mjs" "dist/libav-$LIBAVJS-$VARIANT.wasm.mjs"
cp "dist/libav-$LIBAVJS-$VARIANT.mjs" "dist/libav-$LIBAVJS-$VARIANT.wasm.mjs" \
  "dist/libav-$LIBAVJS-$VARIANT.wasm.wasm" "$OUT/"

# Quinoa names the file that the frontend imports, so Vite has nothing to find there
# and need not warn of it.
frontend="$OUT/libav-$LIBAVJS-$VARIANT.mjs"
sed -i 's|import(toImport)|import(/* @vite-ignore */ toImport)|' "$frontend"
grep -q '@vite-ignore' "$frontend" || fail "the frontend has no import to mark"

# The tree that was compiled against the tarball, without the build directories
# and without the time stamps that diff writes.
mkdir -p "$WORK/changes/pristine"
tar -xf "$SOURCES/ffmpeg-$FFMPEG.tar.xz" -C "$WORK/changes/pristine"
ln -s "pristine/ffmpeg-$FFMPEG" "$WORK/changes/a"
ln -s "$WORK/libav.js-$LIBAVJS/$tree" "$WORK/changes/b"
# diff ends with 1 when the trees differ, which they must.
status=0
(cd "$WORK/changes" && diff -urN -x 'build-*' -x PATCHED -x '*.orig' a b) \
  >"$WORK/changes.diff" || status=$?
[ "$status" -eq 1 ] || fail "diff of the FFmpeg tree ended with $status"
sed 's/^\(\(---\|+++\) [^\t]*\)\t.*/\1/' "$WORK/changes.diff" \
  >"$SOURCES/changes.diff"

if [ $# -lt 2 ]; then
  rm -rf "$WORK"
fi
echo "Built $OUT"
