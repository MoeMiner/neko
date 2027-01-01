#!/usr/bin/env bash
set -euo pipefail

if (( $# < 1 || $# > 2 )); then
  echo "用法: ./pack.sh 输入.mp4 [新输出目录]" >&2
  exit 2
fi
if ! command -v go >/dev/null || ! command -v ffmpeg >/dev/null; then
  echo '请安装 Go 1.26.4+ 和带 libx264 的 FFmpeg。' >&2
  exit 1
fi
if [[ -z ${VIDEO_KEY:-} ]]; then
  read -rs -p '请输入网站 VIDEO_KEY（输入隐藏）: ' VIDEO_KEY
  echo
fi
export VIDEO_KEY
input=$1
output=${2:-${input%.*}.neko}
[[ $input = /* ]] || input="$PWD/$input"
[[ $output = /* ]] || output="$PWD/$output"
cd "$(dirname "$0")"
exec go run ./cmd/pack "$input" "$output"
