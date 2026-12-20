#!/bin/sh
# Run in the capture directory with ffmpeg on PATH.
set -eu
for clip in idle run swing; do
  ffmpeg -y -loglevel error -framerate 30 -i "$clip/%03d.png" -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart "$clip-before-after.mp4"
  ffmpeg -y -loglevel error -framerate 30 -i "$clip/%03d.png" -vf 'fps=20,scale=980:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4' -loop 0 "$clip-before-after.gif"
  case "$clip" in
    idle) keys="0 16 24 41 54 72" ;;
    run) keys="0 2 4 5 7 11" ;;
    swing) keys="9 13 16 18 21 29" ;;
  esac
  set --
  for key in $keys; do set -- "$@" -i "$(printf '%s/%03d.png' "$clip" "$key")"; done
  ffmpeg -y -loglevel error "$@" -filter_complex ' [0][1]hstack[a];[2][3]hstack[b];[4][5]hstack[c];[a][b][c]vstack=3' -frames:v 1 -update 1 "$clip-poses.png"
done
