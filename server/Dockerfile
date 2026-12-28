FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
# yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기 (2025년 11월부터 필요)
COPY --from=denoland/deno:bin-2.9.8 /deno /usr/local/bin/deno
WORKDIR /app
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server/app.py .
# 툴킷 페이지도 같은 주소에서 내려줘요 (저장소 루트의 정적 파일)
COPY index.html styles.css app.js pdfops.js tools.js more.js clip.js ocr.js convert.js pdfwork.js pdfmu.js favicon.svg favicon-32.png apple-touch-icon.png ./web/
COPY vendor ./web/vendor
ENV WEB_DIR=/app/web
EXPOSE 8787
# 접속 기록은 app.py가 실제 접속한 사람 기준으로 남겨서, uvicorn 기본 기록은 꺼요.
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8787", "--no-access-log"]
