#!/usr/bin/env bash
# Re-encode a raw Remotion MP4 (whose animated #paperGrain SVG frames produce
# full-range yuvj420p, 8.3s keyframe intervals, and uncapped bitrate bursts that
# stall players every 2-3 seconds) into a universally compatible, stutter-free
# BT.709 TV-range yuv420p H.264/AAC MP4 with 2-second GOPs and VBV cap.
#
# Usage:
#   bash encode-delivery.sh <input_raw_mp4> <output_final_mp4>
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <input_raw_mp4> <output_final_mp4>" >&2
  exit 1
fi

IN_MP4="$1"
OUT_MP4="$2"

if [[ ! -f "$IN_MP4" ]]; then
  echo "Error: Input MP4 not found: $IN_MP4" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT_MP4")"

# Handle in-place encoding safely via a temporary sibling file
TMP_OUT="${OUT_MP4%.mp4}.encoding.tmp.mp4"

# Detect input color range so PC/full-range yuvj420p converts cleanly to TV-range BT.709
IN_RANGE=$(ffprobe -v error -select_streams v:0 -show_entries stream=color_range -of default=nw=1:nk=1 "$IN_MP4" || true)
IN_PIX=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt -of default=nw=1:nk=1 "$IN_MP4" || true)

if [[ "$IN_RANGE" == "pc" || "$IN_PIX" == "yuvj420p" ]]; then
  VF="scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p"
else
  VF="scale=out_range=tv:out_color_matrix=bt709,format=yuv420p"
fi

echo "Encoding universal BT.709 delivery MP4 ($IN_MP4 -> $OUT_MP4)..."
echo "  Detected input: pix_fmt=${IN_PIX:-unknown}, color_range=${IN_RANGE:-unknown}"

ffmpeg -y -v warning -stats -i "$IN_MP4" \
  -vf "$VF" \
  -c:v libx264 -preset medium -crf 20 -profile:v high -level:v 4.0 \
  -g 60 -keyint_min 30 -bf 2 -maxrate 6M -bufsize 10M \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -ar 48000 -ac 2 \
  -movflags +faststart \
  "$TMP_OUT"

mv -f "$TMP_OUT" "$OUT_MP4"

echo "=== Verified Output Stream Metadata ==="
ffprobe -v error \
  -show_entries format=size,duration,bit_rate:stream=codec_type,codec_name,profile,level,width,height,pix_fmt,color_range,color_space,r_frame_rate,sample_rate,channels,bit_rate \
  -of default=noprint_wrappers=1 "$OUT_MP4"
