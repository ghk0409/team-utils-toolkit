# 팀 유틸 툴킷

광고 없이 쓰는 사내용 파일 작업대예요. 팀 AI 툴킷의 형제 프로젝트예요.

왼쪽 사이드바에서 분류(문서·미디어·이미지·텍스트·데이터)를 열어 도구를 고르고, 도구 안에서 세부 기능을 밑줄 탭으로 바꿔요. "합치기", "mp3"처럼 할 일로 찾을 수도 있어요.

| 도구 | 세부 기능 | 어디서 처리 |
| --- | --- | --- |
| PDF 편집기 | 합치기 (PDF·JPG·PNG, 파일마다 쪽 범위), 나누기 (범위·몇 쪽씩·한 쪽씩, ZIP), 페이지 편집 (순서·회전·빼기·되돌리기), 자르기 (mm·%) | 브라우저 |
| 유튜브 추출 | 영상 MP4, 오디오 MP3·M4A·WAV, 화질·음질·구간 선택 | 사내 서버 |

준비 중인 도구(PDF를 이미지로, 워터마크, 개인정보 가리기, OCR, 받아쓰기 등)는 각 분류 화면의 "준비 중" 목록에 있어요.

PDF 도구는 파일을 서버로 보내지 않아요. 브라우저 안에서 [pdf-lib](https://github.com/Hopding/pdf-lib)과 [PDF.js](https://github.com/mozilla/pdf.js)로 처리해요.

## 파일 구성

```
index.html     화면
styles.css     디자인 (기준은 DESIGN.md)
app.js         화면 동작
pdfops.js      PDF 처리 함수 (합치기·나누기·회전·자르기·ZIP)
server/        유튜브 추출 서버 (FastAPI + yt-dlp + ffmpeg)
tools.js       도구 목록 (분류, 도구, 세부 기능, 상태)
tools/         서버 코드를 페이지에 다시 넣는 스크립트
DESIGN.md      디자인 기준 (Notion DESIGN.md 기반 작업공간형)
```

## 로컬에서 열기

```bash
python3 -m http.server 8000
```

http://localhost:8000 을 열면 PDF 도구를 바로 쓸 수 있어요.

## 새 도구 더하기

`tools.js`에 한 줄 넣고 `index.html`에 화면 하나를 더하면 돼요. 순서는 DESIGN.md의 "새 도구 더하기"에 있어요.

## 유튜브 추출 서버

연구·분석용 사내 전용이에요. 유튜브 약관은 허가 없는 다운로드를 막고 있으니, 사내망이나 VPN 안에서만 띄우고 받은 파일을 다시 배포하지 말아 주세요.

### Docker로 띄우기 (권장)

서버 컴퓨터에 Docker만 있으면 돼요. ffmpeg와 deno가 이미지 안에 들어 있어요.

```bash
git clone https://github.com/ghk0409/team-utils-toolkit.git
cd team-utils-toolkit
TOOLKIT_TOKEN=팀에서-정한-값 docker compose -f server/docker-compose.yml up -d --build
curl http://localhost:8787/api/health   # "ok": true, "ffmpeg": true, "deno": true 이면 준비 끝
```

다 뜨면 `http://서버주소:8787` 하나로 PDF 도구와 유튜브 추출을 모두 써요. 서버가 이 페이지도 같이 내려줘요.

### Docker 없이 파이썬으로

파이썬 3.10 이상, ffmpeg, deno가 있어야 해요. deno는 yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기예요. 2025년 11월부터 없으면 유튜브 받기가 일부 막혀요.

```bash
# 맥: brew install ffmpeg deno
# 우분투: sudo apt install ffmpeg unzip && curl -fsSL https://deno.land/install.sh | sh
git clone https://github.com/ghk0409/team-utils-toolkit.git
cd team-utils-toolkit/server
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
TOOLKIT_TOKEN=팀에서-정한-값 WEB_DIR=.. uvicorn app:app --host 0.0.0.0 --port 8787
```

### 환경 변수

| 이름 | 기본 | 하는 일 |
| --- | --- | --- |
| `TOOLKIT_TOKEN` | 비어 있음 | 값을 넣으면 페이지의 서버 연결 화면에 같은 토큰을 넣어야 써요 |
| `ALLOWED_ORIGINS` | 비어 있음 | 다른 주소(예: GitHub Pages)에 둔 페이지에서 부를 때 그 주소 |
| `MAX_DURATION_MIN` | 180 | 이보다 긴 영상은 거절 |
| `MAX_JOBS` | 2 | 동시에 처리할 작업 수 |
| `WEB_DIR` | Docker에서는 자동 | 툴킷 페이지 파일이 있는 폴더 |

### 알아 둘 점

- https인 GitHub Pages에서 http 서버를 부를 수는 없어요. 서버 주소(`http://서버주소:8787`)에서 페이지를 열거나, 서버에 https를 붙여 주세요.
- 유튜브가 바뀌면 받기가 막혀요. `pip install -U "yt-dlp[default]"`나 `docker compose -f server/docker-compose.yml build --no-cache`로 yt-dlp를 자주 올려 주세요.
- 받기가 안 되면 `/api/health`에서 `ffmpeg`와 `deno`가 `true`인지 먼저 봐 주세요.

## 서버 코드를 고쳤다면

페이지의 "서버 코드 전체 보기"에 `server/app.py`가 들어 있어요. 고친 뒤 한 번 실행해 주세요.

```bash
python3 tools/sync_server_code.py
```

## 라이선스

pdf-lib (MIT), PDF.js (Apache-2.0), yt-dlp (Unlicense), FFmpeg (LGPL/GPL), FastAPI (MIT), Pretendard (OFL).
