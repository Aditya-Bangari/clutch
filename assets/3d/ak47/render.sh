#!/usr/bin/env bash
# Usage: ./render.sh [preview|final]  — builds, renders, and composites view.png for review
set -e
cd "$(dirname "$0")"
MODE=${1:-preview}
"/c/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe" -b --factory-startup -P build_ak47.py -- "$(cygpath -m "$PWD")/renders" "$MODE" 2>&1 | grep -E "Error|Traceback|line [0-9]+,|WROTE"
cd renders
sed "s/ak47_[a-z]*\.png/ak47_${MODE}.png/" view.html > view_${MODE}.html
"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless=new --disable-gpu --screenshot="$(cygpath -w "$PWD")\view.png" --window-size=1600,800 "file:///$(cygpath -m "$PWD")/view_${MODE}.html" 2>/dev/null
