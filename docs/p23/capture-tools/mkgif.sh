#!/bin/sh
# usage: mkgif.sh in.mp4 out.gif start dur width fps
in=$1; out=$2; ss=$3; d=$4; w=${5:-1440}; fps=${6:-24}
vf="fps=$fps,scale=$w:-1:flags=lanczos"
ffmpeg -v error -y -ss $ss -t $d -i "$in" -vf "$vf,palettegen=stats_mode=diff:max_colors=256" /tmp/pal_$$.png
ffmpeg -v error -y -ss $ss -t $d -i "$in" -i /tmp/pal_$$.png -lavfi "$vf[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle" "$out"
rm -f /tmp/pal_$$.png; ls -la "$out" | awk '{print $5, $9}'
