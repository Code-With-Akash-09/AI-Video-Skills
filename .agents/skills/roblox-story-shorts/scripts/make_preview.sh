#!/usr/bin/env bash
# Turn Roblox Studio MCP video_capture takes into a synced 9:16 preview.
# Each take must start with the cinematic's black countdown slate; t = CineStartAt is the first non-black frame.
#
# Usage:
#   make_preview.sh OUT.mp4 VO.mp3 MUSIC.mp3|- "TAKE1.mp4:0" "TAKE2.mp4:25.4" [-- "sfx.mp3@13.1@0.6" ...]
#   takes are "file:startAt" in timeline order; each is used until the next take's startAt.
#   optional SFX after "--" as "file@seconds@volume".
# Writes OUT.mp4 (1080x1920, 30 fps, VO + music at 20% + SFX) and OUT_sheet.png (contact sheet).
set -euo pipefail
OUT="$1"; VO="$2"; MUSIC="$3"; shift 3
TAKES=(); SFX=()
while [ $# -gt 0 ]; do
  if [ "$1" = "--" ]; then shift; SFX=("$@"); break; fi
  TAKES+=("$1"); shift
done
TMP="$(mktemp -d)"
VOLEN=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$VO")
: > "$TMP/list.txt"
for idx in "${!TAKES[@]}"; do
  f="${TAKES[$idx]%%:*}"; s="${TAKES[$idx]##*:}"
  if [ $((idx + 1)) -lt ${#TAKES[@]} ]; then nxt="${TAKES[$((idx + 1))]##*:}"; else nxt="$VOLEN"; fi
  len=$(python -c "print(max(0.1, $nxt - $s))")
  black=$(ffmpeg -i "$f" -vf "blackdetect=d=0.2:pix_th=0.05" -an -f null - 2>&1 | grep -o "black_end:[0-9.]*" | head -1 | cut -d: -f2)
  echo "take $f: slate ends at ${black:-0}s, using ${len}s from t=$s"
  ffmpeg -loglevel error -y -ss "${black:-0}" -t "$len" -i "$f" \
    -vf "crop=ih*9/16:ih,scale=1080:1920,fps=30,setsar=1" -an -c:v libx264 -crf 20 -preset fast "$TMP/part$idx.mp4"
  echo "file 'part$idx.mp4'" >> "$TMP/list.txt"
done
ffmpeg -loglevel error -y -f concat -safe 0 -i "$TMP/list.txt" -c copy "$TMP/video.mp4"

# audio: VO + music (+ sfx). Pass "-" as MUSIC for no music.
if [ "$MUSIC" = "-" ]; then
  inputs=(-i "$TMP/video.mp4" -i "$VO"); fc=""; mix="[1:a]"; n=1; base=2
else
  inputs=(-i "$TMP/video.mp4" -i "$VO" -i "$MUSIC"); fc="[2:a]volume=0.2,afade=t=out:st=$(python -c "print(max(0,$VOLEN-1.5))"):d=1.5[m];"; mix="[1:a][m]"; n=2; base=3
fi
for i in "${!SFX[@]}"; do
  IFS=@ read -r sf st sv <<< "${SFX[$i]}"; inputs+=(-i "$sf"); k=$((i + base)); ms=$(python -c "print(int($st*1000))")
  fc+="[$k:a]adelay=$ms|$ms,volume=${sv:-0.6}[s$i];"; mix+="[s$i]"; n=$((n + 1))
done
fc+="${mix}amix=inputs=$n:duration=first:normalize=0,alimiter=limit=0.95[a]"
ffmpeg -loglevel error -y "${inputs[@]}" -filter_complex "$fc" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest "$OUT"

# contact sheet: 27 frames across the video
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
for i in $(seq 0 26); do
  t=$(python -c "print(round(($dur-0.2)*($i+0.5)/27,2))")
  ffmpeg -loglevel error -y -ss "$t" -i "$OUT" -frames:v 1 -vf "scale=270:480" "$TMP/f_$(printf %02d $i).png"
done
ffmpeg -loglevel error -y -i "$TMP/f_%02d.png" -vf "tile=9x3" -frames:v 1 "${OUT%.*}_sheet.png"
rm -rf "$TMP"
echo "wrote $OUT and ${OUT%.*}_sheet.png"
