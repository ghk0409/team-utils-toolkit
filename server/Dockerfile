FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
# yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기 (2025년 11월부터 필요)
COPY --from=denoland/deno:bin-2.9.8 /deno /usr/local/bin/deno
WORKDIR /app
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server/app.py server/ytdlp_update.py server/start.sh ./
# 툴킷 페이지도 같은 주소에서 내려줘요 (저장소 루트의 정적 파일)
COPY index.html styles.css app.js pdfops.js tools.js more.js clip.js ocr.js convert.js pdfwork.js pdfmu.js favicon.svg favicon-32.png apple-touch-icon.png ./web/
COPY vendor ./web/vendor
ENV WEB_DIR=/app/web
# yt-dlp는 켜질 때와 12시간마다 스스로 최신으로 올려요(ytdlp_update.py). 실패하면 쓰던 판 그대로예요.
ENV YTDLP_AUTO_UPDATE=1 YTDLP_DIR=/app/ytdlp
RUN mkdir -p /app/ytdlp
EXPOSE 8787
# start.sh: yt-dlp를 올려 본 뒤 서버를 켜요. 접속 기록은 app.py가 남겨서 uvicorn 기본 기록은 꺼요.
CMD ["sh", "/app/start.sh"]
