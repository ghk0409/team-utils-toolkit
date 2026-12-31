/* 도구 목록. 새 도구는 여기에 한 줄 넣고, index.html에 view 하나를 더하면 돼요.
   첫 화면은 '색으로 넘기는 장면'이에요. 할 일의 묶음마다 화면 한 장(장면)을 쓰고, 내리면 바탕이 그 일의 색으로 바뀌어요.
   장면은 SCENES에서 만들어져요. 도구가 늘어도 장면은 일의 묶음 단위로만 늘려서, 첫 화면이 끝없이 길어지지 않게 해요.
   '모든 도구' 창과 찾기는 TOOLS 목록에서 만들어져요.
   - INPUTS: 올릴 수 있는 것의 종류. '모든 도구' 창이 이 순서로 묶어요.
   - takes: 이 도구가 받는 것. INPUTS의 id예요. 세부 기능마다 다르면 subs에 적어요. 두 가지를 받으면 나머지는 also에 적어요(모든 도구에서 두 묶음에 다 보여요).
   - where: 'browser'(브라우저 안에서 처리) | 'server'(사내 서버 필요)
   - status: 'ready'(사용 가능) | 'soon'(준비 중, 흐리게만 보여요. 준비 중 도구가 있을 때만 '곧 생길 일' 장면이 나와요)
   - subs: 도구 안에서 바꾸는 세부 기능 [id, 탭 이름, 한 줄 설명, 할 일 이름, 받는 것]. 주소는 #도구id-세부id 예: #pdf-merge
   - keys: 찾기에 걸릴 다른 이름
   SCENES (첫 화면의 장면):
   - color: 장면 바탕색. 그 도구 화면의 강조색도 이 색이 돼요. ink: 장면 위 글자색.
   - lines: 큰 제목 줄들. lead: 한두 문장 설명. tags: 작은 알약들.
   - stage: 오른쪽 그림 종류(merge, split, pages, convert, tidy, image, mark, yt, soon). 스크롤하는 만큼 그 일이 일어나는 모습을 보여 줘요.
   - acts: 장면의 버튼 [{ href, label, idle, takes: [받는 것], min: 최소 개수 }]. 올린 파일이 맞으면 label로, 아니면 idle로 보여요.
   - steps: 한 장면 안에서 스크롤로 넘기는 걸음들(소리 받기 → 영상 받기). 장면이 화면에 붙은 채 내용만 바뀌어요.
     걸음마다 lines, lead, tags와 버튼(act: acts의 번호)이 있어요. 걸음이 있으면 바로 가기 알약과 오른쪽 점도 걸음마다 생겨요.
   - views: 이 색을 쓸 도구 화면 주소들. */
window.TOOLKIT = {
  INPUTS: [
    { id: 'pdf', name: 'PDF를 올리면' },
    { id: 'img', name: '사진을 올리면' },
    { id: 'yt', name: '유튜브 주소를 넣으면' },
    { id: 'office', name: 'Word, PowerPoint, Excel을 올리면' },
    { id: 'hwpx', name: '한글 문서를 올리면' },
    { id: 'media', name: '녹음이나 영상을 올리면' },
    { id: 'link', name: '링크를 넣으면' }
  ],
  CATS: [
    { id: 'doc', name: '문서', icon: 'doc', lead: 'PDF를 합치고 나누고, 쪽을 정리해요.', note: '문서 도구는 이 브라우저 안에서 처리해요. 내부 자료도 밖으로 나가지 않아요.' },
    { id: 'media', name: '미디어', icon: 'video', lead: '연구용 영상과 음성을 받고 다듬어요.', note: '미디어 도구는 사내 서버가 처리해요. 연구·분석용으로만 써 주세요.' },
    { id: 'image', name: '이미지', icon: 'img', lead: '사진과 그림의 크기와 형식을 바꿔요.', note: '이미지 도구는 이 브라우저 안에서 처리해요.' },
    { id: 'text', name: '텍스트·데이터', icon: 'qr', lead: 'QR 코드처럼 자잘한 변환 도구를 모아요.', note: '텍스트·데이터 도구는 이 브라우저 안에서 처리해요.' }
  ],
  SCENES: [
    { id: 'merge', name: '합치기', color: '#007aff', ink: '#ffffff', lines: ['두 파일을', '하나로'], stage: 'merge',
      lead: '순서를 정해 PDF와 사진을 한 파일로 묶어요. 내려 보면 종이가 겹쳐져요.', tags: ['PDF', '사진', '브라우저 안'],
      acts: [{ href: '#pdf-merge', label: '이 파일들로 합치기', idle: '합치기 열기', takes: ['pdf', 'img'], min: 2 }], views: ['pdf-merge'] },
    { id: 'split', name: '나누기', color: '#ff375f', ink: '#ffffff', lines: ['필요한 곳에서', '둘로'], stage: 'split',
      lead: '범위대로, 몇 쪽씩, 한 쪽씩 나눠요. 내려 보면 종이가 갈라져요.', tags: ['PDF', 'ZIP으로 받기', '브라우저 안'],
      acts: [{ href: '#pdf-split', label: '이 파일 나누기', idle: '나누기 열기', takes: ['pdf'] }], views: ['pdf-split'] },
    { id: 'pages', name: '쪽 정리', color: '#5e5ce6', ink: '#ffffff', lines: ['누운 쪽은', '바로 세우고'], stage: 'pages',
      lead: '쪽 순서를 바꾸고, 돌리고, 빼고, 여백을 잘라요. 둘 다 PDF 편집기에서 해요.', tags: ['PDF', '브라우저 안'],
      acts: [{ href: '#pdf-pages', label: '이 파일 쪽 정리하기', idle: '쪽 정리 열기', takes: ['pdf'] }, { href: '#pdf-crop', label: '이 파일 여백 자르기', idle: '여백 자르기 열기', takes: ['pdf'] }],
      steps: [
        { name: '페이지 편집', lines: ['누운 쪽은', '바로 세우고'], lead: '쪽 순서를 바꾸고, 돌리고, 빼요. 쪽을 크게 보며 고를 수 있어요.', tags: ['끌어서 순서', '돌리기·빼기', '되돌리기'], act: 0 },
        { name: '여백 자르기', lines: ['여백은', '깔끔하게'], lead: '스캔본의 머리말과 가장자리를 mm 단위로 잘라요. 잘라 낸 부분은 파일에서도 지워요.', tags: ['쪽마다 다르게', '잘라 낸 곳 지우기'], act: 1 }
      ], views: ['pdf-pages', 'pdf-crop'] },
    { id: 'convert', name: 'PDF로 바꾸기', color: '#af52de', ink: '#ffffff', lines: ['어떤 문서든', 'PDF 한 장으로'], stage: 'convert',
      lead: 'Word, PowerPoint, Excel 문서를 PDF로 바꿔요. 내려 보면 문서들이 PDF로 바뀌어요.', tags: ['DOCX, PPTX, XLSX', '팀 서버에서', '바꾸면 바로 지워요'],
      note: '이 도구만 파일이 팀 서버로 올라가요. 인터넷과 끊긴 변환기에서 바꾸고 바로 지워요.',
      acts: [{ href: '#convert', label: '이 문서를 PDF로', idle: '문서를 PDF로 열기', takes: ['office'] }], views: ['convert'] },
    { id: 'tidy', name: '다듬기', color: '#0f9bb8', ink: '#ffffff', lines: ['무거운 PDF는', '가볍게'], stage: 'tidy',
      lead: '무거운 PDF는 가볍게 줄이고, 스캔본은 글자를 읽어 검색되게 하고, 보내기 전에 암호를 걸어요.', tags: ['PDF', '브라우저 안'],
      acts: [{ href: '#compress', label: '이 파일 용량 줄이기', idle: 'PDF 용량 줄이기 열기', takes: ['pdf'] }, { href: '#ocr', label: '이 파일 글자 읽기', idle: '글자 인식 열기', takes: ['pdf', 'img'] }, { href: '#lock', label: '이 파일에 암호 걸기', idle: 'PDF 암호 걸기 열기', takes: ['pdf'] }],
      steps: [
        { name: '용량 줄이기', lines: ['무거운 PDF는', '가볍게'], lead: '사진이 많은 PDF를 메일로 보낼 만한 크기로 줄여요. 글자, 책갈피, 입력 칸은 그대로예요.', tags: ['조금·보통·많이', '글자 그대로', '브라우저 안'], act: 0 },
        { name: '글자 인식', lines: ['스캔본도', '검색되게'], lead: '스캔한 PDF나 사진에서 한국어와 영어를 읽어요. 겉모습은 그대로 두고 검색과 복사만 되게 해요.', tags: ['한국어·영어', 'TXT로도', '브라우저 안'], act: 1 },
        { name: '암호 걸기', lines: ['보내기 전에는', '암호를 걸고'], lead: '개인정보가 든 PDF에 열기 암호를 걸어요. 암호는 이 브라우저 밖으로 나가지 않고 어디에도 남지 않아요.', tags: ['AES-256', '여러 파일 한 번에', '브라우저 안'], act: 2 }
      ], views: ['compress', 'ocr', 'lock'] },
    { id: 'review', name: '살펴보기', color: '#2f9e44', ink: '#ffffff', lines: ['두 판에서', '바뀐 곳만'], stage: 'review',
      lead: '두 판에서 바뀐 곳을 찾고, PDF 속 표를 엑셀로 꺼내요.', tags: ['PDF, Word, 한글', '브라우저 안'],
      acts: [{ href: '#compare', label: '이 두 파일 비교하기', idle: '문서 비교 열기', takes: ['pdf', 'office', 'hwpx'], only: /\.(pdf|docx|hwpx)$/i, min: 2 }, { href: '#table', label: '이 PDF의 표를 엑셀로', idle: '표를 엑셀로 열기', takes: ['pdf'] }],
      steps: [
        { name: '문서 비교', lines: ['두 판에서', '바뀐 곳만'], lead: '계약서나 보고서의 옛 판과 새 판을 넣으면 바뀐 글자만 표시해요. 줄바꿈과 쪽 나눔이 달라진 것은 바뀐 곳으로 치지 않아요.', tags: ['PDF, Word, 한글', '바뀐 곳 목록', '브라우저 안'], act: 0 },
        { name: '표를 엑셀로', lines: ['PDF 속 표는', '엑셀로'], lead: 'PDF 안의 표를 찾아 칸마다 꺼내요. 미리보기에서 확인하고 고친 뒤 엑셀로 받아요. 숫자는 숫자로, 0으로 시작하는 코드는 글로 들어가요.', tags: ['XLSX, CSV', '합친 칸', '여러 쪽 표'], act: 1 }
      ], views: ['compare', 'table'] },
    { id: 'image', name: '그림으로', color: '#ffcc00', ink: '#1d1d1f', lines: ['쪽은 그림으로', '빼내고'], stage: 'image',
      lead: 'PDF를 그림으로 빼고, 사진 크기와 형식을 바꾸고, QR 코드를 만들어요.', tags: ['PNG, JPG, WebP', '브라우저 안'],
      acts: [{ href: '#pdf2img', label: '이 파일을 그림으로', idle: 'PDF를 그림으로 열기', takes: ['pdf'] }, { href: '#imgconv', label: '이 사진 바꾸기', idle: '사진 바꾸기 열기', takes: ['img'] }, { href: '#qr', label: 'QR 코드 만들기', idle: 'QR 코드 만들기 열기', takes: ['link'] }],
      steps: [
        { name: 'PDF를 그림으로', lines: ['쪽은 그림으로', '빼내고'], lead: '쪽마다 PNG나 JPG로 내보내요. 발표 자료나 메신저에 붙일 때 좋아요.', tags: ['PNG, JPG', '해상도 선택', '브라우저 안'], act: 0 },
        { name: '사진 바꾸기', lines: ['사진은 가볍게', '바꾸고'], lead: '여러 장을 한 번에 줄이고 JPG, PNG, WebP로 바꿔요. 위치 같은 사진 정보는 빠져요.', tags: ['크기 줄이기', 'WebP', '여러 장 한 번에'], act: 1 },
        { name: 'QR 코드', lines: ['링크는', 'QR 코드로'], lead: '설문이나 행사 링크를 QR 코드로 만들어요. 넣은 링크는 이 브라우저 밖으로 나가지 않아요.', tags: ['PNG, SVG', '한글도 돼요'], act: 2 }
      ], views: ['pdf2img', 'imgconv', 'qr'] },
    { id: 'mark', name: '표시하기', color: '#8a6a43', ink: '#ffffff', lines: ['쪽마다 번호를', '찍고'], stage: 'mark',
      lead: '쪽 번호와 워터마크, 도장과 서명을 넣고, 개인정보는 가리고, 한글 문서의 낱말은 골라서 바꿔요.', tags: ['PDF, HWPX', '브라우저 안'],
      acts: [{ href: '#stamp', label: '이 파일에 표시하기', idle: '쪽 번호·워터마크 열기', takes: ['pdf'] }, { href: '#redact', label: '이 파일에서 가리기', idle: '개인정보 가리기 열기', takes: ['pdf', 'hwpx', 'office'], only: /\.(pdf|hwpx?|docx?)$/i }, { href: '#hwpx', label: '이 한글 문서 낱말 바꾸기', idle: '한글 낱말 바꾸기 열기', takes: ['hwpx'] }, { href: '#sign', label: '이 파일에 도장 넣기', idle: '도장·서명 넣기 열기', takes: ['pdf'] }],
      steps: [
        { name: '쪽 번호·워터마크', lines: ['쪽마다 번호를', '찍고'], lead: '쪽 번호와 "대외비", "초안" 같은 워터마크를 한 번에 넣어요. 한글도 깨지지 않아요.', tags: ['쪽 번호', '워터마크', '누운 쪽도 바르게'], act: 0 },
        { name: '개인정보 가리기', lines: ['보이면 안 될 곳은', '까맣게'], lead: 'PDF, 한글(HWPX), Word(DOCX) 문서에서 이름, 연락처, 주민번호, 계좌·카드번호를 가리고, 가린 글자는 파일에서 지워요. 나머지 글자는 그대로 검색돼요.', tags: ['PDF, HWPX, DOCX', '찾아서 가리기', '원문 안 남김'], act: 1 },
        { name: '한글 낱말 바꾸기', lines: ['한글 문서 속 낱말은', '골라서 바꾸고'], lead: '한글 문서(hwpx)에서 낱말이 나온 곳을 앞뒤 글과 함께 모두 보여 줘요. 바꿀 곳만 골라 새 파일로 받고, 원본은 그대로 둬요.', tags: ['HWPX', '표·머리말·각주까지', '남은 곳 확인'], act: 2 },
        { name: '도장·서명', lines: ['도장과 서명은', '그 자리에'], lead: '가진 도장이나 서명 그림을 PDF의 원하는 자리에 끌어다 놓고 크기를 맞춰요. 흰 바탕은 지울 수 있어요.', tags: ['PNG, JPG', '끌어서 놓기', '브라우저 안'], act: 3 }
      ], views: ['stamp', 'redact', 'hwpx', 'sign'] },
    { id: 'yt', name: '소리·영상 받기', color: '#ff9500', ink: '#1d1d1f', lines: ['영상에서', '소리만 쏙'], stage: 'yt',
      lead: '유튜브 주소로 MP3나 MP4, 자막을 받고, 받은 파일에서 필요한 장면만 잘라요.', tags: ['유튜브', '자르기·GIF'], note: '연구·분석용 사내 전용이에요. 받은 파일은 밖에 다시 올리지 말아 주세요.',
      acts: [{ href: '#youtube-audio', label: '이 영상에서 소리 받기', idle: '소리 받기 열기', takes: ['yt'] }, { href: '#youtube-video', label: '이 영상 그대로 받기', idle: '영상 받기 열기', takes: ['yt'] }, { href: '#youtube-subs', label: '이 영상 자막 받기', idle: '자막 받기 열기', takes: ['yt'] }, { href: '#clip', label: '이 파일 자르기', idle: '자르기·GIF 열기', takes: ['media'] }],
      steps: [
        { name: '소리 받기', lines: ['영상에서', '소리만 쏙'], lead: '강연, 인터뷰, 회의 녹화를 MP3, M4A, WAV로 받아요. 음질과 필요한 구간만 골라 받을 수 있어요.', tags: ['MP3, M4A, WAV', '음질 선택', '구간 선택'], act: 0 },
        { name: '영상 받기', lines: ['영상은', '화질 그대로'], lead: '연구 자료로 쓸 영상을 MP4로 받아요. 4K부터 360p까지 화질과 필요한 구간을 골라요.', tags: ['MP4', '화질 선택', '구간 선택'], act: 1 },
        { name: '자막 받기', lines: ['말은', '글로 읽고'], lead: '강연과 인터뷰의 자막을 글로 읽고 검색해요. 올린 사람이 단 자막인지 자동 자막인지 구분해서 보여 주고, TXT나 SRT로 받아요.', tags: ['TXT, SRT', '언어 선택', '자막 있는 영상만'], act: 2 },
        { name: '자르기·GIF', lines: ['필요한 장면만', '잘라 내고'], lead: '받은 영상이나 녹음에서 필요한 부분만 잘라요. 짧은 장면은 GIF로 만들어 문서나 메신저에 붙여요.', tags: ['다시 변환 없이 빠르게', 'GIF', '브라우저 안'], act: 3 }
      ], views: ['youtube', 'clip'] },
    { id: 'soon', name: '곧 생길 일', color: '#34c759', ink: '#08210f', lines: ['곧 생길', '도구들'], stage: 'soon',
      lead: '사내 서버로 처리할 도구들이에요. 생기면 맞는 장면에 걸음으로 더해져요.', tags: ['준비 중'], acts: [], views: [] }
  ],
  TOOLS: [
    { id: 'pdf', cat: 'doc', icon: 'doc', name: 'PDF 편집기', where: 'browser', status: 'ready',
      desc: '여러 PDF와 이미지를 합치고, 범위로 나누고, 쪽 순서·회전을 정리하고, 여백을 잘라요.',
      subs: [['merge', '합치기', '순서를 정해 한 파일로', '하나로 합치기', 'pdf'], ['split', '나누기', '범위나 쪽수로 여러 파일로', '나누기', 'pdf'], ['pages', '페이지 편집', '쪽 순서 바꾸기, 돌리기, 빼기', '쪽 정리하기', 'pdf'], ['crop', '자르기', '여백과 머리말 잘라 내기', '여백 자르기', 'pdf'], ['merge', '합치기', '사진을 한 장씩 쪽으로', 'PDF로 만들기', 'img']],
      keys: 'pdf merge split crop rotate 합치기 병합 나누기 분할 추출 회전 삭제 순서 자르기 여백' },
    { id: 'youtube', cat: 'media', icon: 'video', name: '유튜브 추출', where: 'server', status: 'ready',
      desc: '연구용 영상을 MP4로, 강연·인터뷰를 MP3·M4A·WAV로 받아요. 자막은 글로 읽고 TXT·SRT로 받아요.',
      subs: [['video', '영상 받기', 'MP4, 화질과 구간 선택', '영상으로 받기', 'yt'], ['audio', '오디오 받기', 'MP3, M4A, WAV', '소리만 받기', 'yt'], ['subs', '자막 받기', '글로 읽기, TXT, SRT', '자막 받기', 'yt']],
      keys: 'youtube 유튜브 영상 오디오 mp4 mp3 m4a wav 다운로드 추출 음성 자막 subtitle caption srt 대본 스크립트 받아쓰기 텍스트' },
    { id: 'pdf2img', cat: 'doc', icon: 'img', name: 'PDF를 그림으로', takes: 'pdf', where: 'browser', status: 'ready',
      desc: '쪽마다 PNG·JPG로 내보내요. 발표 자료나 메신저에 붙일 때 좋아요.', keys: 'pdf image png jpg 이미지 그림 변환 캡처' },
    { id: 'stamp', cat: 'doc', icon: 'stamp', name: '쪽 번호, 워터마크 넣기', where: 'browser', status: 'ready',
      desc: '"대외비", "초안" 같은 워터마크와 쪽 번호를 한 번에 넣어요.',
      subs: [['num', '쪽 번호', '아래나 위에 1, 2, 3', '쪽 번호 넣기', 'pdf'], ['mark', '워터마크', '대외비, 초안 같은 글자', '워터마크 넣기', 'pdf']],
      keys: 'pdf watermark page number stamp 워터마크 쪽번호 페이지번호 대외비 초안 도장' },
    { id: 'sign', cat: 'doc', icon: 'stamp', name: '도장·서명 넣기', takes: 'pdf', where: 'browser', status: 'ready',
      desc: '도장이나 서명 그림(PNG, JPG)을 PDF의 원하는 자리에 끌어다 놓아요. 그림을 얹는 것이라 인증된 전자서명은 아니에요.', keys: 'sign signature seal stamp 도장 서명 사인 인감 직인 날인 이미지 그림 넣기' },
    { id: 'redact', cat: 'doc', icon: 'shield', name: '개인정보 가리기', takes: 'pdf', also: ['hwpx', 'office'], where: 'browser', status: 'ready',
      desc: 'PDF, 한글(HWPX), Word(DOCX)에서 이름·연락처·주민번호·계좌·카드번호를 가리고, 가린 글자를 파일에서 지워 원문이 남지 않게 해요.', keys: 'pdf hwpx hwp 한글 한컴 word docx 워드 redact 마스킹 가리기 지우기 개인정보 주민번호 전화번호 계좌번호 카드번호 사업자등록번호 검은 칠 비식별' },
    { id: 'compare', cat: 'doc', icon: 'doc', name: '문서 비교', takes: 'pdf', also: ['office', 'hwpx'], where: 'browser', status: 'ready',
      desc: '옛 판과 새 판에서 바뀐 글자만 표시해요. PDF, Word(.docx), 한글(.hwpx)을 받아요.',
      keys: 'compare diff 비교 대조 차이 바뀐 곳 변경 계약서 보고서 공고문 버전 판 redline 수정 사항 hwpx 한글 한컴' },
    { id: 'table', cat: 'doc', icon: 'doc', name: 'PDF 표를 엑셀로', takes: 'pdf', where: 'browser', status: 'ready',
      desc: 'PDF 안의 표를 찾아 엑셀(XLSX)이나 CSV로 받아요. 받기 전에 미리보기에서 고칠 수 있어요.',
      keys: 'table excel xlsx csv 표 엑셀 스프레드시트 시트 추출 꺼내기 변환 tabula' },
    { id: 'hwpx', cat: 'doc', icon: 'text', name: '한글 낱말 바꾸기', takes: 'hwpx', where: 'browser', status: 'ready',
      desc: '한글 문서(hwpx)에서 고른 낱말만 바꾸거나 지워요. 원본은 그대로 두고 새 파일로 받아요.',
      keys: 'hwp hwpx 한글 한컴 아래아 낱말 단어 바꾸기 찾아 바꾸기 치환 지우기 삭제 이름 수정' },
    { id: 'ocr', cat: 'doc', icon: 'text', name: '글자 인식 (OCR)', takes: 'pdf', where: 'browser', status: 'ready',
      desc: '스캔 PDF나 사진에서 글자를 읽어 검색·복사가 되게 해요. 한국어와 영어를 읽어요.', keys: 'ocr 스캔 글자 인식 검색 텍스트 추출 복사 사진 글자' },
    { id: 'compress', cat: 'doc', icon: 'doc', name: 'PDF 용량 줄이기', takes: 'pdf', where: 'browser', status: 'ready',
      desc: '사진이 많은 PDF를 메일로 보낼 만한 크기로 줄여요. 글자, 책갈피, 입력 칸은 그대로예요.', keys: 'pdf compress 압축 용량 줄이기 크기 가볍게 메일' },
    { id: 'lock', cat: 'doc', icon: 'lock', name: 'PDF 암호 걸기', takes: 'pdf', where: 'browser', status: 'ready',
      desc: 'PDF에 열기 암호를 걸어요. 여러 파일에 같은 암호를 한 번에 걸 수 있고, 암호는 어디에도 남지 않아요.', keys: 'pdf password encrypt lock protect 암호 비밀번호 비번 잠금 보호 암호화 aes' },
    { id: 'convert', cat: 'doc', icon: 'doc', name: '문서를 PDF로', takes: 'office', where: 'server', status: 'ready',
      desc: 'Word, PowerPoint, Excel 문서를 PDF로 바꿔요. 이 도구만 파일이 팀 서버로 올라가고, 바꾸면 바로 지워요.', keys: 'word ppt powerpoint excel docx doc pptx xlsx xls odt rtf 워드 엑셀 파워포인트 피피티 문서 변환 pdf로' },
    { id: 'clip', cat: 'media', icon: 'video', name: '영상 자르기, GIF 만들기', takes: 'media', where: 'browser', status: 'ready',
      desc: '영상이나 녹음에서 필요한 부분만 잘라요. 짧은 장면은 GIF로 만들어요.', subs: [['cut', '자르기', '다시 변환 없이 빠르게', '자르기', 'media'], ['gif', 'GIF', '짧은 장면을 움직이는 그림으로', 'GIF 만들기', 'media']],
      keys: 'gif clip trim cut video audio mp4 mp3 영상 동영상 녹음 자르기 잘라내기 구간 움짤' },
    { id: 'imgconv', cat: 'image', icon: 'img', name: '사진 크기, 형식 바꾸기', takes: 'img', where: 'browser', status: 'ready',
      desc: '여러 장을 한 번에 줄이고 JPG·PNG·WebP로 바꿔요.', keys: 'image photo resize webp jpg jpeg png 사진 이미지 리사이즈 줄이기 용량 변환' },
    { id: 'qr', cat: 'text', icon: 'qr', name: 'QR 코드 만들기', takes: 'link', where: 'browser', status: 'ready',
      desc: '설문·행사 링크를 QR 코드로 만들어요. PNG와 SVG로 받아요.', keys: 'qr qrcode 큐알 코드 링크 주소 설문' }
  ]
};
