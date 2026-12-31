#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
    echo "Usage: sh $0 NEW_OUTPUT_DIRECTORY" >&2
    exit 2
fi

case "$1" in
    /*) output=$1 ;;
    *) output=$PWD/$1 ;;
esac

CDPATH= cd "$(dirname "$0")/.."
mkdir "$output"

for file in \
    index.html dynamic.html universal-qr.html qr-scanner.html offline.html privacy.html \
    qr-art.js art-check.js vendor/jsqr/jsQR.js vendor/jsqr/LICENSE \
    link-presets.js qr-encoder.js qr-generator.js universal-qr.js qr-camera.js qr-scanner.js \
    styles.css manifest.webmanifest sw.js version.js pwa.js studio.js i18n.js \
    assets/icons/apple-touch-icon.png assets/icons/icon-192.png \
    assets/icons/icon-512.png assets/icons/icon-maskable-512.png assets/sample-logo.svg \
    rust-demo/engine-loader.js rust-demo/payload-request.js rust-demo/dot-plan.js \
    rust-demo/worker.js rust-demo/qr_engine.wasm
do
    mkdir -p "$output/$(dirname "$file")"
    cp "$file" "$output/$file"
done

mkdir -p "$output/vendor/unicode"
cp rust-demo/vendor/unicode/LICENSE "$output/vendor/unicode/LICENSE"
