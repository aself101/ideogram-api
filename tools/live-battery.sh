#!/usr/bin/env bash
# Paid live battery for the 3.0.0 endpoints: one real call per command (sync image,
# --wait for SVG and video). BILLED: ~310 credits (~$3.10) on 2026-12-15. Price it
# first: re-run each line with --dry-run (free, except describe-v4, which bills).
# Usage: IMG=<dir with img.png 512x512, mask.png, wide.png, big.png 1024x1024>
#        OUT=<output dir> LOGS=<log dir> IDEOGRAM_API_KEY=... tools/live-battery.sh
# Results: $LOGS/summary.txt (one "<cmd> exit=N" per line); reconcile with
#   GET /v2/account/usage?start_time=<today> (lags ~4 min; aggregate per product/day).
set -u
: "${IMG:?}" "${OUT:?}" "${LOGS:?}"
mkdir -p "$OUT" "$LOGS"
cd "$(dirname "$0")/.."
r() { name=$1; shift; node dist/cli.js -o $OUT --log-level info "$@" > $LOGS/$name.log 2>&1; echo "$name exit=$?" >> $LOGS/summary.txt; }
# videos in parallel
r kling-4 kling-4 -p "a red fox trots through snow" -d 3 -r 720p --wait &
r kling-3-text-to-video kling-3-text-to-video -p "a red fox trots through snow" -d 3 --wait &
r kling-3-image-to-video kling-3-image-to-video -p "the colors swirl slowly" -i $IMG/img.png -d 3 --wait &
r seedance-2-text-to-video seedance-2-text-to-video -p "a red fox trots through snow" -r 480p -d 4 --wait &
r seedance-2-image-to-video seedance-2-image-to-video -p "the colors swirl slowly" -i $IMG/img.png -r 480p -d 4 --wait &
r seedance-2-reference-to-video seedance-2-reference-to-video -p "@Image1 slowly rotates" --reference-images $IMG/img.png -r 480p -d 4 --wait &
# images sequentially
r edit edit -p "a golden glowing circle" -i $IMG/img.png -m $IMG/mask.png --rendering-speed TURBO --magic-prompt AUTO
r remix-v46 remix-v46 -p "as a watercolor" -i $IMG/img.png --quality low --image-weight 60
r remix-v45 remix-v45 -p "as a watercolor" -i $IMG/img.png --quality low
r remix-v4 remix-v4 -p "as a watercolor" -i $IMG/img.png --rendering-speed turbo
r remix-auto remix-auto -p "as a watercolor" -i $IMG/img.png
r remove-background remove-background -i $IMG/img.png
r remove-object remove-object -i $IMG/img.png -m $IMG/mask.png --wait
r replace-background-v45 replace-background-v45 -i $IMG/img.png --background-reference $IMG/wide.png --wait
r replace-background-gpt-image-2 replace-background-gpt-image-2 -p "a sandy beach" -i $IMG/big.png --quality low --wait
r reframe-nano-banana-2 reframe-nano-banana-2 -i $IMG/img.png -a 16:9 --wait
r upscale-nano-banana-pro upscale-nano-banana-pro -i $IMG/img.png --resolution-tier 1K
r upscale-topaz-bloom-2 upscale-topaz-bloom-2 -i $IMG/img.png
r upscale-topaz-redefine upscale-topaz-redefine -i $IMG/img.png --sharpen 0.4
r upscale-topaz-standard-2 upscale-topaz-standard-2 -i $IMG/img.png
r upscale-topaz-text-refine upscale-topaz-text-refine -i $IMG/img.png
r upscale-topaz-wonder-3-5 upscale-topaz-wonder-3-5 -i $IMG/img.png --enhancement-strength low
r upscale-topaz-wonder-4 upscale-topaz-wonder-4 -i $IMG/img.png
r vectorize vectorize -i $IMG/img.png --mode simple --wait
r generate-svg-gpt-image-2-6-flare generate-svg-gpt-image-2-6-flare -p "a minimal fox logo" --quality low --thinking-level low --wait
r generate-svg-gpt-image-2-6-sunburst generate-svg-gpt-image-2-6-sunburst -p "a minimal sun icon" --quality low --thinking-level low -a 1:1 --wait
r describe-v4 describe-v4 -i $IMG/img.png --tags
wait
echo DONE >> $LOGS/summary.txt
