#!/bin/zsh
cd "$(dirname "$0")" || exit 1
( sleep 1; open "http://127.0.0.1:8765/" ) &
echo "奶龙圣诞许愿树：http://127.0.0.1:8765/"
echo "关闭这个窗口即可停止本地预览。"
python3 -m http.server 8765 --bind 0.0.0.0
