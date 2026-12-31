# 팀 유틸 툴킷

광고 없이 쓰는 사내용 파일 작업대예요. 팀 AI 툴킷의 형제 프로젝트예요.

첫 화면은 할 일마다 한 장면씩 넘어가요. 내리면 화면이 그 일의 색으로 바뀌고, 그림이 그 일을 보여 줘요. PDF나 사진을 올리거나 유튜브 주소를 붙여 넣으면 맞는 장면으로 바로 가고, 버튼을 누르면 그 파일이 들어간 채로 도구가 열려요. 만든 파일은 "이어서 작업하기"로 다음 일에 바로 써요. 파일을 올린 뒤에는 그 파일로 못 하는 일의 바로 가기 알약이 흐려지고 눌리지 않아요(마우스를 올리면 이유가 나와요). 위쪽 "모든 도구"(단축키 `/`)에서는 올리는 것별로 묶인 전체 목록을 보고, "합치기", "mp3"처럼 할 일로 찾을 수 있어요.

| 도구 | 세부 기능 | 어디서 처리 |
| --- | --- | --- |
| PDF 편집기 | 합치기 (PDF·JPG·PNG, 파일마다 쪽 범위), 나누기 (범위·몇 쪽씩·한 쪽씩, ZIP), 페이지 편집 (순서·회전·빼기·되돌리기), 자르기 (mm·%, 잘라 낸 부분 파일에서 지우기) | 브라우저 |
| PDF 용량 줄이기 | 조금·보통·많이, 사진만 줄이고 글자·책갈피·입력 칸은 그대로 | 브라우저 |
| PDF를 그림으로 | 쪽마다 PNG·JPG, 해상도 96·150·300dpi, 여러 쪽은 ZIP | 브라우저 |
| 사진 바꾸기 | JPG·PNG·WebP 바꾸기, 크기 줄이기, 품질, 사진 방향(EXIF) 바로잡기, 위치 정보 빼기 | 브라우저 |
| 쪽 번호·워터마크 | 쪽 번호 (자리·모양·시작 번호), 글자 워터마크 (한글, 각도, 투명도), 누운 쪽도 보이는 방향대로 | 브라우저 |
| QR 코드 | 링크나 글을 QR로, PNG·SVG | 브라우저 |
| 개인정보 가리기 | PDF: 직접 칠하기, 전화번호·이메일·주민등록번호·낱말 찾기, 가린 곳의 글자·그림·도형을 파일에서 지우기. 한글 문서(HWPX): 같은 찾기와 직접 고르기, 고른 글자를 ■로 바꾸기 | 브라우저 |
| 글자 인식 (OCR) | 스캔 PDF·사진에서 한국어·영어 읽기, 보이지 않는 글자 층을 얹은 검색되는 PDF, TXT | 브라우저 |
| 문서 비교 | 옛 판과 새 판(PDF, Word .docx, 한글 .hwpx, 서로 섞어도 됨)에서 바뀐 글자만 표시. 한글·Word는 본문, 표, 글상자, 각주·미주(맨 뒤에 모아)를 비교하고 머리말·꼬리말은 따로 알려 줌. 메모, 지운 글(변경 기록), 문서 정보는 비교하지 않음, 줄바꿈·쪽 나눔·머리말·쪽 번호는 바뀐 곳으로 치지 않음, 바뀐 곳 목록과 TXT, 스캔본은 글자 인식으로 안내 | 브라우저 |
| PDF 암호 걸기 | 열기 암호를 AES-256으로 걸기, 두 번 적어 확인, 여러 파일에 같은 암호를 걸어 ZIP, 만든 파일을 PDF 엔진과 pdf.js로 다시 열어 암호 없이는 안 열리고 넣은 암호로는 열리는지 확인. 암호는 브라우저 안에서만 쓰고 저장·전송하지 않음. 쉼표(,)와 이모지는 쓸 수 없음 | 브라우저 |
| 도장·서명 넣기 | 이름으로 빨간 도장 만들기(끝에 '인' 붙이기, 모양 5가지와 글씨 4가지를 지금 이름으로 그려 보고 고르기, 12자까지, 글꼴에 없는 글자는 알려 줌), 서명은 이름을 적어 손글씨체 4가지 중 고르거나 마우스·손가락으로 그리기, 만든 그림은 투명 PNG로 받거나 바로 넣기(PDF 없이도 됨). 도장·서명 그림(PNG, JPG)을 미리보기에서 끌어 놓고 손잡이로 크기 조절(키보드: 화살표, +/-), 흰 바탕 지우기(투명 PNG는 그대로), 지금 쪽·마지막 쪽·모든 쪽·고른 쪽, 누운 쪽도 보이는 자리 그대로. 그림을 얹는 것이라 인증된 전자서명은 아님 | 브라우저 |
| PDF 표를 엑셀로 | PDF 속 표 찾기(칸 선이 있는 표, 선 없는 표, 합친 칸, 여러 쪽 표), 미리보기에서 칸 고치기, XLSX(표마다 시트, 숫자는 숫자로, 0으로 시작하는 값은 글로)와 CSV | 브라우저 |
| 한글 낱말 바꾸기 | 한글 문서(.hwpx)에서 낱말이 나온 곳을 앞뒤 글과 함께 보여 주고 고른 곳만 바꾸거나 지우기(본문, 표, 머리말·꼬리말, 각주, 메모, 글상자, 문서 정보). 원본은 그대로 두고 새 파일로, 저장 뒤 다시 열어 남은 곳 확인. 예전 .hwp, 암호·배포용·서명 문서는 받지 않아요 | 브라우저 |
| 영상 자르기, GIF | 영상·녹음 자르기 (다시 변환 없이 빠르게, 또는 정확하게), 소리 빼기, GIF (폭·초당 장면, 20초까지) | 브라우저 |
| 유튜브 추출 | 영상 MP4, 오디오 MP3·M4A·WAV, 화질·음질·구간 선택, 자막(올린 사람·자동·자동 번역) 글로 읽기와 TXT·SRT | 사내 서버 |
| 문서를 PDF로 | Word·PowerPoint·Excel(DOCX, PPTX, XLSX, DOC, PPT, XLS, ODT, RTF, CSV)을 PDF로, 여러 개 한 번에, 50MB까지 | 사내 서버 (변환기 컨테이너) |

지금은 준비 중인 도구가 없어요. 새 도구를 `tools.js`에 `status: 'soon'`으로 넣으면 "곧 생길 도구들" 장면과 "모든 도구" 창에 흐리게 보여요.

PDF와 사진 도구는 파일을 서버로 보내지 않아요. 파일이 서버로 올라가는 건 "문서를 PDF로" 하나뿐이고, 화면에서도 그렇게 알려 줘요. 브라우저 안에서 [pdf-lib](https://github.com/Hopding/pdf-lib), [PDF.js](https://github.com/mozilla/pdf.js), [MuPDF](https://mupdf.com) (WebAssembly)로 처리해요.

### 암호가 걸린 PDF

암호를 아는 사람은 모든 PDF 도구에서 암호 PDF를 쓸 수 있어요. 파일을 넣으면 암호를 묻고, 맞으면 이 브라우저 안에서 MuPDF로 암호를 푼 사본을 만들어 그 사본으로 일해요.

- 암호는 그 파일을 여는 데만 쓰고 저장하거나 서버로 보내지 않아요. 같은 파일을 다른 도구로 옮길 때는 다시 묻지 않아요.
- **만든 결과 파일에는 암호가 없어요.** 암호 창과 연 뒤 알림에서도 그렇게 알려 줘요. 필요하면 받은 뒤 다시 걸어 주세요.
- 틀리면 창이 닫히지 않고 "암호가 맞지 않아요"라고 알려 줘요. "열지 않기"를 누르면 그 파일은 열지 않아요.
- 만든 사람이 편집을 막아 둔 파일은 열기 암호만으로는 풀지 않고, 편집 암호(소유자 암호)를 물어요. 열기 암호 없이 열리고 막힌 것도 없는 파일은 묻지 않고 열어요.

### 잘라 내기와 가리기는 어떻게 지우나요

- **자르기 "잘라 낸 부분 파일에서 지우기" (기본으로 켜짐):** MuPDF로 보이는 칸 바깥의 글자, 그림, 도형을 파일에서 지워요. 남은 글자는 그대로 검색되고, 책갈피와 입력 칸, 문서 정보도 남아요. 끄면 보이는 칸만 바꾸고 내용은 파일에 남아요.
- **개인정보 가리기:** 칠한 곳의 글자, 그림의 해당 부분, 도형을 MuPDF로 지우고 까맣게 칠해요. 칠한 곳에 걸친 메모와 입력 칸, 그리고 문서 전체의 첨부, 문서 정보, 책갈피, 스크립트를 빼요. 받기 전에 PDF.js로 결과 파일을 다시 열어 칠한 곳에 글자가 남았는지 한 번 더 봐요. 남은 쪽이 있으면 그 쪽만 그림으로 굳혀요. "모든 쪽을 그림으로 굳히기"를 켜면 처음부터 모든 쪽을 그림으로 만들어요.
- **한글 문서(HWPX) 가리기:** 고른 글자를 ■로 바꿔요. 기본은 늘 ■ 세 개라 원래 글자 수가 드러나지 않고, 글자 수만큼으로 고를 수도 있어요. 표, 머리말, 각주, 메모, 지운 글(변경 기록), 문서 정보까지 찾고, 링크 주소나 책갈피 이름처럼 보이지 않는 곳에 같은 글자가 있으면 그것도 바꿔요. 저장한 파일을 다시 열어 같은 규칙으로 찾아서, 가리기로 한 글이 남아 있으면 받지 않아요. 그림 속 글자와 문서에 넣은 다른 파일은 찾지 못해요.
- **Word 문서(DOCX) 가리기:** 한글 문서와 같은 방식이에요. 본문, 표, 글상자, 머리말·꼬리말, 각주·미주, 메모, 지운 글(변경 기록), 문서 정보(docProps)를 찾고, 링크 주소(관계 파일), 필드 코드, 그림 설명 같은 보이지 않는 곳도 바꿔요. "작성자 이름도 지우기"를 켜면 메모와 변경 기록에 붙은 이름은 "익명"으로 바꿔요. 미리보기 그림(docProps/thumbnail)은 빈 그림으로 바꿔요. 예전 .doc와 암호 걸린 문서, 전자 서명된 문서는 받지 않아요.
- **찾기 규칙(pii.js):** 카드번호는 카드 검증 숫자(Luhn), 사업자등록번호는 국세청 검증 숫자가 맞을 때만 찾아요. 계좌번호는 은행에서 흔히 쓰는 모양(예: 123456-12-123456, 110-123-456789)이거나 바로 앞에 계좌·입금·은행 이름 같은 말이 있을 때만 찾아요. 붙여 쓴 계좌번호와 낯선 모양은 놓칠 수 있다고 화면에 적어 뒀어요.
- **여러 파일 한 번에:** 쪽 번호·워터마크, 용량 줄이기, 개인정보 가리기는 파일을 여러 개(한 번에 50개까지) 넣을 수 있어요. 쪽 번호·워터마크와 용량 줄이기는 첫 파일로 미리 보고 같은 설정을 모든 파일에 써서 ZIP 하나로 받아요. 쪽이 모자라거나 열 수 없는 파일, 줄일 게 거의 없는 파일은 빼고 목록에 이유를 적어요. 가리기는 파일마다 열어 "직접 확인했어요"를 표시하고 가려야 모아지고, 확인하지 않은 파일은 ZIP에 넣지 않아요. PDF와 한글·Word 문서를 섞어 넣어도 되고, 낱말과 찾을 번호 종류는 같은 값을 써요.
- **의견 보내기:** 위쪽 막대의 "의견"이나 맨 아래 링크로 팀원이 짧은 의견(1000자까지)을 남겨요. 의견은 팀 서버의 `server/logs/feedback.jsonl`에만 쌓이고, 읽는 화면이나 API는 없어요. **누가 보냈는지는 남기지 않아요.** 글, 날짜(시각 없이), 화면 이름(`#pdf-merge` 같은 것)만 남고, 이메일·IP·브라우저 정보는 남지 않아요. 의견 보내기 요청은 접속 기록(access.log)에도 쓰지 않고, 같은 날 의견은 섞인 순서로 넣고, 파일 수정 시각은 그날 0시로 맞춰요. 너무 자주 보내는 것(한 사람이 한 시간에 10개)만 막으려고 이메일이나 IP를 메모리에서 한 시간 동안만 세요. 답을 받고 싶은 사람은 의견에 이름을 적으면 돼요. 남는 한계: 파일 시스템의 변경 시각(ctime)은 바꿀 수 없어서 마지막 의견이 들어온 시각은 서버에서 알 수 있어요. Cloudflare Access는 로그인한 사람과 시각을 남기지만, 요청 하나하나를 사람별로 남기는 것은 Enterprise 요금제의 요청 기록을 켰을 때예요.
- MuPDF(약 10MB)는 자르기에서 지우기를 하거나 가리기를 받을 때만 받아요. Web Worker에서 돌아서 화면이 멈추지 않고, "멈추기"로 바로 끊을 수 있어요.

## 파일 구성

```
index.html     화면
styles.css     디자인 (기준은 DESIGN.md)
app.js         화면 동작
pdfops.js      PDF 처리 함수 (합치기·나누기·회전·자르기·ZIP)
more.js        새 도구 화면 (그림으로, 사진 바꾸기, 쪽 번호·워터마크, QR, 가리기, 용량 줄이기)
pii.js         개인정보 찾기 규칙 (전화번호, 이메일, 주민·사업자등록번호, 카드·계좌번호). PDF와 한글·Word 가리기가 같이 써요
hwpx.js        한글(HWPX)·Word(DOCX) 문서 읽기와 고치기 (낱말 바꾸기, 가리기)
tests/         화면·엔진 점검 (PR마다 GitHub에서 돌아요)
clip.js        영상·녹음 자르기와 GIF (Mediabunny, gifenc)
ocr.js         글자 인식 (Tesseract.js, 한국어·영어 모델)
convert.js     문서를 PDF로 (팀 서버의 변환기로 보내요)
pdfmu.js       MuPDF로 하는 일 (가리기, 잘라 낸 부분 지우기, 책갈피 살려 합치기·나누기, 용량 줄이기)
pdfwork.js     pdfmu.js를 돌리는 Web Worker
vendor/        MuPDF 1.28.6 (AGPL-3.0), Mediabunny 1.66.8 (MPL-2.0), gifenc 1.0.3 (MIT), Tesseract.js 7.0.0와 tesseract.js-core (Apache-2.0), 한국어·영어 모델 tessdata_best (Apache-2.0). 모두 npm 패키지를 바꾸지 않고 그대로 넣었어요
server/        사내 서버 (FastAPI + yt-dlp + ffmpeg)
server/converter/  문서를 PDF로 바꾸는 LibreOffice 컨테이너 (인터넷과 끊긴 네트워크)
tools.js       도구 목록과 장면 (받는 것, 도구, 세부 기능, 상태, 장면 색)
DESIGN.md      디자인 기준 (색으로 넘기는 장면)
```

## 로컬에서 열기

```bash
python3 -m http.server 8000
```

http://localhost:8000 을 열면 PDF 도구를 바로 쓸 수 있어요.

## 새 도구 더하기

`tools.js`에 한 줄 넣고 `index.html`에 화면 하나를 더하면 돼요. 장면에 버튼을 더하거나 새 장면을 만드는 순서는 DESIGN.md의 "장면과 도구를 더할 때"에 있어요.

새 파일을 더했다면 `python3 tools/check_files.py`로 확인해 주세요. 페이지와 스크립트가 부르는 파일이 `server/app.py`의 목록(WEB_FILES, VENDOR)과 `server/Dockerfile`이 이미지에 넣는 파일에 모두 있는지 봐요. GitHub에서도 PR마다 자동으로 돌아요.

## 사내 서버 (유튜브 추출, 문서를 PDF로)

연구·분석용이에요. 유튜브 약관은 허가 없는 다운로드를 막고 있으니, 허용한 사람만 쓰게 하고 받은 파일을 다시 배포하지 말아 주세요.

### 내 컴퓨터에서 띄우기 (Docker)

서버 컴퓨터에 Docker만 있으면 돼요. ffmpeg와 deno가 이미지 안에 들어 있어요. 문서 변환기(LibreOffice)는 `converter`라는 따로 된 컨테이너로 같이 떠요. 처음 지을 때 LibreOffice와 한글 글꼴을 받느라 몇 분 걸리고, 이미지가 1GB 안팎 늘어요. Apple silicon(arm64)과 인텔 모두 Debian 공식 패키지로 지어요.

```bash
git clone https://github.com/ghk0409/team-utils-toolkit.git
cd team-utils-toolkit
cp server/.env.example server/.env      # TOOLKIT_TOKEN 등을 채워요
docker compose -f server/docker-compose.yml up -d --build
curl http://localhost:8787/api/health   # "ok", "ffmpeg", "deno", "convert"가 true 이면 준비 끝
```

기본은 그 컴퓨터(`127.0.0.1`)에서만 열려요. 사내망(Tailscale 등)의 다른 컴퓨터에서도 `http://서버주소:8787`로 열려면 `server/.env`에 `BIND_ADDR=0.0.0.0`을 넣어요.

### 도메인으로 배포하기 (Cloudflare Tunnel + Access)

예시 주소는 `utils.weissflow.dev`예요. 다른 이름을 쓰려면 아래에서 그 이름만 바꾸면 돼요. 공유기나 방화벽에 포트를 열 필요가 없고, https도 Cloudflare가 붙여 줘요.

순서가 중요해요. **Access(허용한 사람만 들어오게 하는 설정)를 먼저 만들고, 주소를 마지막에 연결해요.** 주소를 먼저 연결하면 그 사이에 누구나 들어올 수 있어요.

1. **도메인 확인.** Cloudflare 대시보드의 도메인 목록에서 `weissflow.dev`가 '활성'인지 봐요.
   - 이미 활성이면 그대로 다음 단계로 가요. `toolkit.weissflow.dev` 같은 기존 기록은 건드리지 않아요.
   - 다른 곳에서 산 도메인을 처음 Cloudflare로 옮긴다면, 도메인을 추가할 때 Cloudflare가 기존 DNS 기록을 읽어 와요. 네임서버를 바꾸기 전에 기존 사이트(예: `toolkit.weissflow.dev`)와 메일(MX, TXT) 기록이 모두 옮겨졌는지 확인해 주세요. GitHub Pages로 가는 기록은 '프록시됨'이 아닌 'DNS 전용'으로 두는 게 안전해요.
2. **Access 애플리케이션 만들기.** Zero Trust > Access controls > Applications > Create new application > Self-hosted and private.
   - Add public hostname: 하위 도메인 `utils`, 도메인 `weissflow.dev`
   - Access policies: 새 정책을 만들고 Action은 `Allow`, Include에 `Emails`를 골라 허용할 사람의 이메일을 하나씩 넣어요. 회사 사람 전체라면 `Emails ending in`에 `@회사도메인`을 넣어요.
   - 로그인 방법: 따로 연결한 로그인이 없으면 이메일로 받는 일회용 코드(One-time PIN)로 들어와요.
   - 만든 뒤 앱을 Edit > Additional settings에서 **Application Audience (AUD) Tag**를 복사해요.
   - 팀 도메인(`https://팀이름.cloudflareaccess.com`)은 Zero Trust 설정(Settings)에서 볼 수 있어요.
3. **터널 만들기.** Zero Trust > Networks > Tunnels > Create a tunnel > Cloudflared. 이름은 예를 들어 `utils-macmini`.
   - 설치 화면에서 Docker를 고르면 나오는 명령 끝의 긴 값이 터널 토큰이에요. 그 명령은 실행하지 말고 토큰만 복사해요. 이 저장소의 compose가 대신 띄워요.
4. **맥미니에 값 넣기.** `server/.env`에 아래를 채워요. 이 파일은 git에 올라가지 않아요. 토큰은 채팅이나 메일로 옮기지 말고 직접 붙여 넣어 주세요.
   ```
   TOOLKIT_TOKEN=팀에서-정한-긴-값
   TUNNEL_TOKEN=3단계에서-복사한-값
   CF_ACCESS_TEAM_DOMAIN=https://팀이름.cloudflareaccess.com
   CF_ACCESS_AUD=2단계에서-복사한-AUD-태그
   ```
5. **터널과 함께 띄우기.**
   ```bash
   docker compose -f server/docker-compose.yml --profile tunnel up -d --build
   docker compose -f server/docker-compose.yml --profile tunnel logs cloudflared | tail   # "Registered tunnel connection"이 보이면 연결됨
   ```
   Cloudflare의 Tunnels 화면에서 터널이 `Healthy`로 바뀌어요.
6. **주소 연결하기.** 터널을 열고 Routes > Add route > Published application.
   - Hostname: 하위 도메인 `utils`, 도메인 `weissflow.dev`
   - Service URL: `http://util-toolkit:8787` (compose 안의 서버 이름이에요. `localhost`가 아니에요)
   - 저장하면 `utils.weissflow.dev` DNS 기록이 자동으로 생겨요.
7. **확인하기.** 시크릿 창에서 `https://utils.weissflow.dev`를 열면 Cloudflare 로그인 화면이 먼저 나와야 해요. 허용한 이메일로 들어온 뒤 툴킷이 열리고, 서버 연결 화면에 TOOLKIT_TOKEN을 넣으면 유튜브 추출을 쓸 수 있어요. `server/logs/access.log`에 방금 들어온 IP와 이메일이 남았는지도 봐요.

맥미니가 잠들거나 꺼지면 접속도 끊겨요. 시스템 설정에서 잠자기를 꺼 두는 게 좋아요. 사내망에 있는 컴퓨터를 외부에 여는 일이라, 열기 전에 사내 보안 담당자에게 확인받는 걸 권해요.

### 서버가 스스로 지키는 것

- **허용한 사람만:** 터널로 들어온 요청은 Cloudflare Access 토큰(서명, 발급처, AUD, 만료)이 맞아야 통과해요. 서버에 Access 설정이 비어 있으면 터널로 온 요청을 모두 막아요.
- **긴 영상:** 받기는 작업으로 나눠서 해요(시작 → 진행 확인 → 받기). Cloudflare는 응답 없이 125초가 지나면 연결을 끊는데, 이 방식에서는 요청 하나하나가 금방 끝나서 긴 영상도 끊기지 않아요.
- **내 작업은 나만:** 작업 번호는 추측할 수 없는 값이고, 작업 목록을 보는 길은 없어요. Access로 로그인한 사람이 만든 작업은 그 사람만 진행 상황을 보고 파일을 받을 수 있어요.
- **파일 정리:** 받은 파일은 5분 뒤, 아무도 받지 않은 파일은 30분(`JOB_TTL_MIN`) 뒤 서버에서 지워요. 서버를 다시 켤 때도 남은 파일을 지워요.
- **배포해도 화면이 섞이지 않게:** 서버는 페이지(HTML)를 내줄 때 css·js 주소에 파일 내용으로 만든 판 번호(`styles.css?v=…`)를 붙여요. 판 번호가 맞는 파일만 브라우저와 Cloudflare에 오래 보관하고, HTML은 매번 서버에 확인하게 해서(`Cache-Control: no-cache`) 새로 배포하면 일반 새로 고침만으로 새 판이 한꺼번에 들어와요.
- **문서 변환기 가두기:** 남이 보낸 문서를 여는 곳이라 따로 된 `converter` 컨테이너에서 돌려요.
  - 바깥 인터넷과 끊긴 네트워크(`convert`, internal)에만 있어서 툴킷 서버만 닿을 수 있어요. 포트도 열지 않아요.
  - 권한 없는 사용자(65534), 읽기 전용 디스크, 리눅스 권한 모두 뺌(`cap_drop: ALL`), `no-new-privileges`. 쓰기는 메모리 디스크(`/tmp`, 768MB)만 돼요.
  - 메모리 1.5GB, CPU 2개, 프로세스 200개로 제한해요. 한 문서가 90초(`CONVERT_TIMEOUT`)를 넘으면 LibreOffice를 통째로 끝내요.
  - 문서마다 새 임시 폴더와 새 LibreOffice 설정으로 열고, 끝나면 폴더째 지워요. 설정에서 매크로 실행을 끄고(보안 수준 '아주 높음'), 문서 속 바깥 링크는 불러오지 않아요.
  - 받기 전에 확장자와 파일 앞부분이 맞는지 봐요. 50MB(`CONVERT_MAX_MB`)보다 크면 받지 않아요. 툴킷 서버도 문서를 디스크에 두지 않고, 파일 이름은 접속 기록에 남기지 않아요.
- **접속 기록:** `server/logs/access.log`에 한 줄씩 남아요(10MB씩 10개까지). 예: `2026-12-24T13:05:00+09:00 | 203.0.113.7 | kim@example.com | tunnel | POST /api/jobs | 202 | 11ms`. 실제 접속한 사람의 IP(`CF-Connecting-IP`)는 cloudflared에서 온 요청일 때만 믿어요. 직접 들어온 요청은 그 연결의 IP를 남겨요.

### Docker 없이 파이썬으로

파이썬 3.10 이상, ffmpeg, deno가 있어야 해요. deno는 yt-dlp가 유튜브를 받을 때 쓰는 자바스크립트 실행기예요. 2025년 11월부터 없으면 유튜브 받기가 일부 막혀요.

```bash
# 맥: brew install ffmpeg deno
# 우분투: sudo apt install ffmpeg unzip && curl -fsSL https://deno.land/install.sh | sh
git clone https://github.com/ghk0409/team-utils-toolkit.git
cd team-utils-toolkit/server
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
TOOLKIT_TOKEN=팀에서-정한-값 WEB_DIR=.. LOG_DIR=logs uvicorn app:app --host 127.0.0.1 --port 8787 --no-access-log
```

### 환경 변수

| 이름 | 기본 | 하는 일 |
| --- | --- | --- |
| `TOOLKIT_TOKEN` | 비어 있음 | 값을 넣으면 쓰는 사람이 서버 연결 화면의 "접속 코드" 칸에 같은 값을 넣어야 유튜브 추출을 써요 |
| `TUNNEL_TOKEN` | 비어 있음 | Cloudflare Tunnel 토큰 (`--profile tunnel`일 때) |
| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` | 비어 있음 | Access 토큰 확인용. 터널로 열 때 꼭 필요해요 |
| `BIND_ADDR` | `127.0.0.1` | 8787 포트를 열 주소. 사내망에서도 쓰려면 `0.0.0.0` |
| `MAX_DURATION_MIN` | 180 | 이보다 긴 영상은 거절 |
| `MAX_JOBS` | 2 | 동시에 처리할 작업 수 |
| `YTDLP_UPDATE_HOURS` | 12 | yt-dlp 새 판을 확인하는 간격(시간) |
| `RETRY_403` | 1 | 유튜브가 403으로 거절하면 새 주소로 다시 받을 횟수 |
| `RETRY_WAIT_SEC` | 3 | 다시 받기 전에 쉬는 시간(초) |
| `JOB_TTL_MIN` | 30 | 아무도 받지 않은 파일을 지우기까지 |
| `CONVERT_MAX_MB` | 50 | 문서를 PDF로에서 받을 최대 크기 |
| `CONVERT_TIMEOUT` | 90 | 한 문서를 바꾸는 데 쓸 수 있는 시간(초) |
| `CONVERT_JOBS` | 1 | 동시에 바꾸는 문서 수 |
| `ALLOWED_ORIGINS` | 비어 있음 | 다른 주소(예: GitHub Pages)에 둔 페이지에서 부를 때 그 주소 |

### 알아 둘 점

- https인 GitHub Pages에서 http 서버를 부를 수는 없어요. 서버 주소에서 페이지를 열어 주세요. 도메인으로 배포하면 `https://utils.weissflow.dev` 하나로 다 돼요.
- **yt-dlp는 스스로 최신이 돼요.** 이미지를 다시 지어도 Docker 빌드 캐시 때문에 yt-dlp가 옛 판에 머물 수 있어서, 서버가 켜질 때와 12시간마다(`YTDLP_UPDATE_HOURS`) PyPI에 새 판이 있는지 봐요. 새 판은 `/app/ytdlp`에 따로 받아, 제대로 불러와지는지 확인한 뒤에만 바꿔 써요. 받거나 확인하다 실패하면 쓰던 판(또는 이미지에 든 판) 그대로예요. 켜져 있는 동안 새 판을 받아 두면, 받기 작업과 문서 변환이 하나도 없을 때 서버가 스스로 다시 켜져 새 판으로 바뀌어요(몇 초). 지금 쓰는 판은 `/api/health`의 `yt_dlp`, 다시 켜지기를 기다리는 판은 `yt_dlp_next`에 나와요.
- 받기가 안 되면 `/api/health`에서 `ffmpeg`와 `deno`가 `true`인지 먼저 봐 주세요. 파이썬으로 띄웠다면 `pip install -U "yt-dlp[default]"`로 yt-dlp를 올려요.
- 쓰는 사람 화면에는 쉬운 말로 된 오류만 나와요("관리자에게 알려 주세요"). yt-dlp의 원래 오류 문장은 서버 기록(`docker compose -f server/docker-compose.yml logs app`)에 남아요.
- 페이지의 서버 연결 화면은 일반 사용자용이라 연결 확인과 접속 코드 칸만 있어요. 띄우는 방법과 API는 이 README에만 있어요.
- 유튜브는 가끔 파일 주소를 바로 403으로 거절해요. 서버가 3초 쉬었다가 새 주소로 한 번 더 받고, 그래도 거절되면 오류를 보여 줘요. 자주 거절되면 여러 번 누르기보다 잠시 쉬었다 받아 주세요.

- 문서를 PDF로는 나눔 글꼴로 바꿔 그려요. 맑은 고딕, 굴림, 바탕 같은 글꼴은 나눔고딕·나눔명조로 대신해서 줄바꿈이 원본과 조금 다를 수 있어요.
- 한글(HWP, HWPX)은 아직 받지 않아요. 기본 LibreOffice는 예전 HWP만 읽고 새 형식은 깨질 수 있어요. H2Orestart 확장(GPL, Java 필요)을 넣으면 읽을 수 있다고 하지만, 실제 파일로 확인한 뒤에 열 생각이에요.
- 변환기가 꺼져 있으면 화면에 "관리자에게 알려 주세요"가 나와요. `docker compose -f server/docker-compose.yml ps`에서 `converter`가 떠 있는지 봐 주세요.

### API

`TOOLKIT_TOKEN`을 정했다면 모든 요청에 `X-Toolkit-Token` 헤더를 붙여요.

| 요청 | 하는 일 |
| --- | --- |
| `GET /api/health` | 서버 상태, yt-dlp 버전, ffmpeg·deno 여부 |
| `GET /api/info?url=` | 제목·채널·길이·받을 수 있는 화질·고를 수 있는 자막 (`manual` 올린 사람이 단 자막, `auto` 자동 자막, `translated` 자동 번역) |
| `POST /api/subs` | 자막 글 가져오기. `url` `track`(예: `m:ko`, `a:en-orig`)을 받고 `[시작초, 끝초, 글]` 목록을 돌려줘요. 영상은 받지 않아요 |
| `POST /api/jobs` | 받기 작업 시작. `url` `kind` `height` `audio_format` `bitrate` `start` `end`를 받고 작업 번호를 돌려줘요 |
| `GET /api/jobs/{id}` | 진행 상황 (기다림, 받는 중, 다시 받는 중, 바꾸는 중, 끝남) |
| `GET /api/jobs/{id}/file` | 다 된 파일 받기 |
| `DELETE /api/jobs/{id}` | 취소하고 파일 지우기 |
| `POST /api/convert?name=` | 본문에 문서를 그대로 보내면 PDF를 돌려줘요. `name`은 원래 파일 이름(확장자로 형식을 봐요) |

## 라이선스

이 저장소의 코드는 [GNU AGPL-3.0](LICENSE)으로 공개해요. 툴킷을 고쳐서 다른 사람에게 서비스하면, 그 사람들이 고친 소스 코드를 받을 수 있어야 해요.

함께 쓰는 라이브러리와 글꼴은 각자의 라이선스를 따라요.

pdf-lib (MIT), PDF.js (Apache-2.0)와 PDF.js의 Adobe CMap (BSD-3-Clause)·Foxit 글꼴 (BSD)·Liberation 글꼴 (OFL-1.1), qrcode-generator (MIT), Pretendard 글꼴 (OFL-1.1), MuPDF (AGPL-3.0), Mediabunny (MPL-2.0), gifenc (MIT), Tesseract.js (Apache-2.0), tessdata_best (Apache-2.0), yt-dlp (Unlicense), FFmpeg (LGPL/GPL), FastAPI (MIT), Pretendard (OFL).

MuPDF는 [Artifex](https://artifex.com)의 AGPL-3.0 소프트웨어예요. `vendor/mupdf-1.28.6/`에 바꾸지 않은 그대로 들어 있고, 라이선스 전문은 같은 폴더의 `LICENSE`, 소스 코드는 <https://mupdf.com/releases>와 npm 패키지 `mupdf@1.28.6`에 있어요. MuPDF가 툴킷 페이지와 함께 사용자 브라우저로 내려가므로, 툴킷 화면의 오픈소스 고지에 이 저장소 주소를 적어 두었어요. 저장소를 비공개로 바꾸면 소스를 받을 다른 방법을 고지에 적어 주세요.

## 의견 읽기

맥미니(서버 컴퓨터)의 툴킷 폴더에서 이렇게 읽어요. 다른 팀원은 읽을 수 없어요.

```
python3 server/read_feedback.py            # 최근 30개
python3 server/read_feedback.py --all      # 전부
python3 server/read_feedback.py --since 2026-12-31
```

## 점검

PR마다 GitHub에서 두 가지 점검이 돌아요(`.github/workflows/check.yml`).

- **배포 파일 점검:** 페이지와 스크립트가 부르는 파일이 서버 목록과 Docker 이미지에 모두 있는지 봐요.
- **화면·엔진 점검:** 실제 서버를 보안 정책을 켠 채로 띄우고, 브라우저로 화면을 눌러 봐요. 쪽 그림, QR, 워터마크 미리보기와 받은 파일, PDF와 한글 문서 가리기, 휴대폰 폭, 그리고 바깥 주소로 나간 요청이 없는지 확인해요. 점검용 파일은 `tests/fixtures.mjs`가 지어낸 내용으로 만들어요.

내 컴퓨터에서 돌리려면:

```bash
cd tests && npm install && cd ..
(cd server && WEB_DIR=.. uvicorn app:app --port 8787 &)
node tests/fixtures.mjs && node tests/engine.test.mjs && BASE=http://127.0.0.1:8787/ node tests/ui.test.mjs
```

## 보안 정책과 라이브러리

PDF.js, pdf-lib, QR 코드, MuPDF, 글자 인식, Pretendard 글꼴은 모두 `vendor/`에 함께 둬서 바깥 사이트가 막혀도 툴킷이 그대로 돌아요. 서버가 내려주는 페이지에는 보안 정책(Content-Security-Policy)이 붙어서, 페이지는 이 서버에서 받은 스크립트만 실행하고 이 서버에만 데이터를 보낼 수 있어요. 그래서 배포한 페이지의 설정에서 다른 서버 주소를 넣으면 막혀요(같은 서버로 쓰는 게 기본이에요). 꼭 필요하면 `TOOLKIT_CSP=off`로 끌 수 있어요.

