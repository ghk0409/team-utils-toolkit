#!/bin/sh
# 서버를 켜기 전에 yt-dlp를 최신으로 올려 봐요. 실패해도 쓰던 판(또는 이미지에 든 판)으로 켜져요.
cd "$(dirname "$0")"
D="${YTDLP_DIR:-/app/ytdlp}"
python3 ytdlp_update.py || true
# 켤 때 고른 판의 실제 폴더를 써요. 돌고 있는 동안 current가 바뀌어도 섞이지 않게요.
if [ -d "$D/current" ]; then
  YTDLP_IN_USE="$(readlink -f "$D/current")"
  export YTDLP_IN_USE
  export PYTHONPATH="$YTDLP_IN_USE${PYTHONPATH:+:$PYTHONPATH}"
fi
exec python3 -m uvicorn app:app --host 0.0.0.0 --port "${PORT:-8787}" --no-access-log
