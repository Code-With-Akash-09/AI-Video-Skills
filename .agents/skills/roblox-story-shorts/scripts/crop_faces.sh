#!/usr/bin/env bash
# Cut a ForgeGUI face sheet (3 columns x 2 rows of expressions, transparent background)
# into six 512x512 face decals with padding.
# Usage: crop_faces.sh sheet.png outdir [name1 name2 name3 name4 name5 name6]
# Default names follow the usual prompt order: laugh scared determined smile sad shocked
set -euo pipefail
SHEET="$1"; OUT="$2"; shift 2
NAMES=("${@:-}")
[ -z "${NAMES[0]}" ] && NAMES=(laugh scared determined smile sad shocked)
mkdir -p "$OUT"
for i in 0 1 2 3 4 5; do
  c=$((i % 3)); r=$((i / 3))
  ffmpeg -loglevel error -y -i "$SHEET" \
    -vf "crop=iw/3:ih/2:iw/3*$c:ih/2*$r,pad=iw*1.3:ih*1.3:(ow-iw)/2:(oh-ih)/2:color=0x00000000,scale=512:512" \
    "$OUT/face_${NAMES[$i]}.png"
done
# preview on a skin-tone strip so you can check each expression
ffmpeg -loglevel error -y $(for n in "${NAMES[@]}"; do printf -- "-i %s " "$OUT/face_$n.png"; done) \
  -filter_complex "color=c=0xEAB892:s=1536x256[bg];[0][1][2][3][4][5]hstack=6,scale=1536:256[f];[bg][f]overlay=shortest=1" \
  -frames:v 1 "$OUT/faces_check.png"
echo "wrote ${#NAMES[@]} faces + faces_check.png to $OUT"
