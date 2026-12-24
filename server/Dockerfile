FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server/app.py .
# 툴킷 페이지도 같은 주소에서 내려줘요 (저장소 루트의 정적 파일)
COPY index.html styles.css app.js pdfops.js tools.js ./web/
ENV WEB_DIR=/app/web
EXPOSE 8787
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8787"]
