#!/usr/bin/env bash
# Pack rasterized 12 fps standalone SVG PNG frames (frame_0000.png .. frame_NNNN.png)
# into a crisp 30 fps-held H.264 intermediate MP4 for Remotion's <Video muted />.
#
# Usage:
#   bash pack-12fps-svg.sh <png_dir> <output_mp4>
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <png_dir> <output_mp4>" >&2
  exit 1
fi

PNG_DIR="$1"
OUT_MP4="$2"

if [[ ! -d "$PNG_DIR" ]]; then
  echo "Error: PNG directory not found: $PNG_DIR" >&2
  exit 1
fi

COUNT=$(find "$PNG_DIR" -maxdepth 1 -name 'frame_*.png' | wc -l)
if [[ "$COUNT" -eq 0 ]]; then
  echo "Error: No frame_*.png files found in $PNG_DIR" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT_MP4")"

echo "Packing $COUNT frames (12 fps -> 30 fps held) into $OUT_MP4 ..."
ffmpeg -y -v warning -stats \
  -framerate 12 -i "${PNG_DIR}/frame_%04d.png" \
  -vf "fps=30" \
  -c:v libx264 -preset medium -crf 15 -pix_fmt yuv420p -g 12 \
  -movflags +faststart \
  "$OUT_MP4"

ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,pix_fmt,bit_rate \
  -of default=noprint_wrappers=1 "$OUT_MP4"
