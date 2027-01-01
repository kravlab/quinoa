#!/bin/bash
# THROWAWAY PROTOTYPE. Writes a clip with made-up content in the shape of a PAL
# DVD. Needs ffmpeg with drawtext and a monospace font. The clip stays out of the
# repository, so name a file outside it.
#
# - 720x576, 16:9, 25 pictures a second, interlaced: a 50 fps source whose two
#   frames become the two fields of a picture, so that motion shows combing.
# - The number of the picture as text, and as ten squares at the lower left: the
#   square k is white when bit k of the number is set, for a script to read.
# - AC-3 5.1; the pitch of the front channels is 300 Hz in the first second and
#   40 Hz higher in each later one, so that a position can be told by ear.
set -euo pipefail

# Usage: make-clip.sh <file> [seconds]
OUT=${1:?name the file to write}
SECONDS_LONG=${2:-24}
FONT=monospace

boxes="drawbox=x=30:y=490:w=420:h=52:color=gray:t=fill"
for bit in 0 1 2 3 4 5 6 7 8 9; do
  x=$((40 + bit * 40))
  boxes+=",drawbox=x=$x:y=496:w=40:h=40:color=black:t=fill"
  boxes+=",drawbox=x=$x:y=496:w=40:h=40:color=white:t=fill"
  boxes+=":enable='mod(floor(floor(n/2)/pow(2,$bit)),2)'"
done

clock="drawtext=font=$FONT:fontsize=46:fontcolor=white:box=1:boxcolor=black:x=40:y=40"
clock+=":text='%{pts\:hms} #%{eif\:floor(n/2)\:d\:4}'"

# A slowly zooming fractal under moving bars, with film-like grain on top.
picture="[0:v]scale=720:576,setsar=1[deep];"
picture+="[1:v]format=yuva420p,colorchannelmixer=aa=0.45[bars];"
picture+="[deep][bars]overlay=x='-360+360*sin(t*1.3)':y='-140+140*cos(t*0.9)',"
picture+="noise=alls=7:allf=t,$boxes,$clock,"
picture+="interlace=scan=tff:lowpass=0,setsar=64/45,format=yuv420p[v]"

pitch="2*PI*t*(300+40*floor(t))"
tone="0.25*sin($pitch)|0.25*sin($pitch)|0.2*sin($pitch)|0.1*sin(2*PI*50*t)"
tone+="|0.05*sin(2*PI*3000*t)|0.05*sin(2*PI*3300*t)"

ffmpeg -hide_banner -loglevel warning -y \
  -f lavfi -i "mandelbrot=size=720x576:rate=50:end_scale=0.02:end_pts=1200" \
  -f lavfi -i "testsrc2=size=1440x856:rate=50" \
  -f lavfi -i "aevalsrc='$tone':channel_layout=5.1:sample_rate=48000" \
  -filter_complex "$picture" -map "[v]" -map 2:a -t "$SECONDS_LONG" \
  -c:v mpeg2video -b:v 5500k -maxrate 6000k -bufsize 1835k \
  -g 12 -bf 2 -flags +ildct+ilme -top 1 \
  -c:a ac3 -b:a 448k -f vob "$OUT"
