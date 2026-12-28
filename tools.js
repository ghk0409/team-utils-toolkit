/* 도구 목록. 새 도구는 여기에 한 줄 넣고, index.html에 view 하나를 더하면 돼요.
   첫 화면은 '색으로 넘기는 장면'이에요. 할 일의 묶음마다 화면 한 장(장면)을 쓰고, 내리면 바탕이 그 일의 색으로 바뀌어요.
   장면은 SCENES에서 만들어져요. 도구가 늘어도 장면은 일의 묶음 단위로만 늘려서, 첫 화면이 끝없이 길어지지 않게 해요.
   '모든 도구' 창과 찾기는 TOOLS 목록에서 만들어져요.
   - INPUTS: 올릴 수 있는 것의 종류. '모든 도구' 창이 이 순서로 묶어요.
   - takes: 이 도구가 받는 것. INPUTS의 id예요. 세부 기능마다 다르면 subs에 적어요.
   - where: 'browser'(브라우저 안에서 처리) | 'server'(사내 서버 필요)
   - status: 'ready'(사용 가능) | 'soon'(준비 중, 흐리게만 보여요)
   - subs: 도구 안에서 바꾸는 세부 기능 [id, 탭 이름, 한 줄 설명, 할 일 이름, 받는 것]. 주소는 #도구id-세부id 예: #pdf-merge
   - keys: 찾기에 걸릴 다른 이름
   SCENES (첫 화면의 장면):
   - color: 장면 바탕색. 그 도구 화면의 강조색도 이 색이 돼요. ink: 장면 위 글자색.
   - lines: 큰 제목 줄들. lead: 한두 문장 설명. tags: 작은 알약들.
   - stage: 오른쪽 그림 종류(merge, split, pages, crop, yt, soon). 스크롤하는 만큼 그 일이 일어나는 모습을 보여 줘요.
   - acts: 장면의 버튼 [{ href, label, idle, takes: [받는 것], min: 최소 개수 }]. 들고 있는 파일이 맞으면 label로, 아니면 idle로 보여요.
   - steps: 한 장면 안에서 스크롤로 넘기는 걸음들(소리 받기 → 영상 받기). 장면이 화면에 붙은 채 내용만 바뀌어요.
     걸음마다 lines, lead, tags와 버튼(act: acts의 번호)이 있어요. 걸음이 있으면 바로 가기 알약과 오른쪽 점도 걸음마다 생겨요.
   - views: 이 색을 쓸 도구 화면 주소들. */
window.TOOLKIT = {
  INPUTS: [
    { id: 'pdf', name: 'PDF를 올리면' },
    { id: 'img', name: '사진을 올리면' },
    { id: 'yt', name: '유튜브 주소를 넣으면' },
    { id: 'office', name: 'Word, PowerPoint, Excel을 올리면' },
    { id: 'media', name: '녹음이나 영상을 올리면' },
    { id: 'link', name: '링크를 넣으면' }
  ],
  CATS: [
    { id: 'doc', name: '문서', icon: 'doc', lead: 'PDF를 합치고 나누고, 쪽을 정리해요.', note: '문서 도구는 이 브라우저 안에서 처리해요. 내부 자료도 밖으로 나가지 않아요.' },
    { id: 'media', name: '미디어', icon: 'video', lead: '연구용 영상과 음성을 받고 다듬어요.', note: '미디어 도구는 사내 서버가 처리해요. 연구·분석용으로만 써 주세요.' },
    { id: 'image', name: '이미지', icon: 'img', lead: '사진과 그림의 크기와 형식을 바꿔요.', note: '이미지 도구는 이 브라우저 안에서 처리할 예정이에요.' },
    { id: 'text', name: '텍스트·데이터', icon: 'qr', lead: 'QR 코드처럼 자잘한 변환 도구를 모아요.', note: '텍스트·데이터 도구는 이 브라우저 안에서 처리할 예정이에요.' }
  ],
  SCENES: [
    { id: 'merge', name: '합치기', color: '#007aff', ink: '#ffffff', lines: ['두 파일을', '하나로'], stage: 'merge',
      lead: '순서를 정해 PDF와 사진을 한 파일로 묶어요. 내려 보면 종이가 겹쳐져요.', tags: ['PDF', '사진', '브라우저 안'],
      acts: [{ href: '#pdf-merge', label: '이 파일들로 합치기', idle: '합치기 열기', takes: ['pdf', 'img'], min: 2 }], views: ['pdf-merge'] },
    { id: 'split', name: '나누기', color: '#ff375f', ink: '#ffffff', lines: ['필요한 곳에서', '둘로'], stage: 'split',
      lead: '범위대로, 몇 쪽씩, 한 쪽씩 나눠요. 내려 보면 종이가 갈라져요.', tags: ['PDF', 'ZIP으로 받기', '브라우저 안'],
      acts: [{ href: '#pdf-split', label: '이 파일 나누기', idle: '나누기 열기', takes: ['pdf'] }], views: ['pdf-split'] },
    { id: 'pages', name: '쪽 정리', color: '#5e5ce6', ink: '#ffffff', lines: ['누운 쪽은', '바로 세우고'], stage: 'pages',
      lead: '쪽 순서를 바꾸고, 돌리고, 빼요. 내려 보면 쪽이 바로 서요.', tags: ['PDF', '되돌리기', '브라우저 안'],
      acts: [{ href: '#pdf-pages', label: '이 파일 쪽 정리하기', idle: '쪽 정리 열기', takes: ['pdf'] }], views: ['pdf-pages'] },
    { id: 'crop', name: '여백 자르기', color: '#0f9bb8', ink: '#ffffff', lines: ['여백은', '깔끔하게'], stage: 'crop',
      lead: '스캔본의 머리말과 가장자리를 mm 단위로 잘라요.', tags: ['PDF', '쪽마다 다르게', '브라우저 안'],
      acts: [{ href: '#pdf-crop', label: '이 파일 여백 자르기', idle: '여백 자르기 열기', takes: ['pdf'] }], views: ['pdf-crop'] },
    { id: 'yt', name: '소리·영상 받기', color: '#ff9500', ink: '#1d1d1f', lines: ['영상에서', '소리만 쏙'], stage: 'yt',
      lead: '유튜브 주소로 MP3나 MP4를 받아요.', tags: ['유튜브', '사내 서버'], note: '연구·분석용 사내 전용이에요. 받은 파일은 밖에 다시 올리지 말아 주세요.',
      acts: [{ href: '#youtube-audio', label: '이 영상에서 소리 받기', idle: '소리 받기 열기', takes: ['yt'] }, { href: '#youtube-video', label: '이 영상 그대로 받기', idle: '영상 받기 열기', takes: ['yt'] }],
      steps: [
        { name: '소리 받기', lines: ['영상에서', '소리만 쏙'], lead: '강연, 인터뷰, 회의 녹화를 MP3, M4A, WAV로 받아요. 음질과 필요한 구간만 골라 받을 수 있어요.', tags: ['MP3, M4A, WAV', '음질 선택', '구간 선택'], act: 0 },
        { name: '영상 받기', lines: ['영상은', '화질 그대로'], lead: '연구 자료로 쓸 영상을 MP4로 받아요. 4K부터 360p까지 화질과 필요한 구간을 골라요.', tags: ['MP4', '화질 선택', '구간 선택'], act: 1 }
      ], views: ['youtube'] },
    { id: 'soon', name: '곧 생길 일', color: '#34c759', ink: '#08210f', lines: ['곧 생길', '장면들'], stage: 'soon',
      lead: '준비 중인 도구예요. 생기면 여기에 장면이 하나씩 늘어나요.', tags: ['준비 중'], acts: [], views: [] }
  ],
  TOOLS: [
    { id: 'pdf', cat: 'doc', icon: 'doc', name: 'PDF 편집기', where: 'browser', status: 'ready',
      desc: '여러 PDF와 이미지를 합치고, 범위로 나누고, 쪽 순서·회전을 정리하고, 여백을 잘라요.',
      subs: [['merge', '합치기', '순서를 정해 한 파일로', '하나로 합치기', 'pdf'], ['split', '나누기', '범위나 쪽수로 여러 파일로', '나누기', 'pdf'], ['pages', '페이지 편집', '쪽 순서 바꾸기, 돌리기, 빼기', '쪽 정리하기', 'pdf'], ['crop', '자르기', '여백과 머리말 잘라 내기', '여백 자르기', 'pdf'], ['merge', '합치기', '사진을 한 장씩 쪽으로', 'PDF로 만들기', 'img']],
      keys: 'pdf merge split crop rotate 합치기 병합 나누기 분할 추출 회전 삭제 순서 자르기 여백' },
    { id: 'youtube', cat: 'media', icon: 'video', name: '유튜브 추출', where: 'server', status: 'ready',
      desc: '연구용 영상을 MP4로, 강연·인터뷰를 MP3·M4A·WAV로 받아요. 화질과 구간을 고를 수 있어요.',
      subs: [['video', '영상 받기', 'MP4, 화질과 구간 선택', '영상으로 받기', 'yt'], ['audio', '오디오 받기', 'MP3, M4A, WAV', '소리만 받기', 'yt']],
      keys: 'youtube 유튜브 영상 오디오 mp4 mp3 m4a wav 다운로드 추출 음성' },
    { id: 'pdf2img', cat: 'doc', icon: 'img', name: 'PDF를 이미지로', takes: 'pdf', where: 'browser', status: 'soon',
      desc: '쪽마다 PNG·JPG로 내보내요. 발표 자료나 메신저에 붙일 때 좋아요.', keys: 'pdf image png jpg 이미지 변환' },
    { id: 'stamp', cat: 'doc', icon: 'doc', name: '쪽 번호, 워터마크 넣기', takes: 'pdf', where: 'browser', status: 'soon',
      desc: '"대외비", "초안" 같은 워터마크와 쪽 번호를 한 번에 넣어요.', keys: 'pdf watermark page number 워터마크 쪽번호 대외비' },
    { id: 'redact', cat: 'doc', icon: 'shield', name: '개인정보 가리기', takes: 'pdf', where: 'browser', status: 'soon',
      desc: '주민번호·연락처를 가리고, 가린 쪽을 이미지로 굳혀 원문이 남지 않게 해요.', keys: 'pdf redact 마스킹 가리기 개인정보' },
    { id: 'ocr', cat: 'doc', icon: 'text', name: '글자 인식 (OCR)', takes: 'pdf', where: 'server', status: 'soon',
      desc: '스캔 PDF에 글자 층을 넣어 검색·복사가 되게 해요. 한국어도 돼요.', keys: 'ocr 스캔 글자 인식 검색' },
    { id: 'compress', cat: 'doc', icon: 'doc', name: 'PDF 용량 줄이기', takes: 'pdf', where: 'server', status: 'soon',
      desc: '스캔본처럼 무거운 PDF를 메일로 보낼 만한 크기로 줄여요.', keys: 'pdf compress 압축 용량' },
    { id: 'convert', cat: 'doc', icon: 'doc', name: '문서를 PDF로', takes: 'office', where: 'server', status: 'soon',
      desc: 'Word·PowerPoint·Excel을 PDF로 바꿔요. HWP는 따로 확인이 필요해요.', keys: 'word ppt excel docx pptx xlsx hwp 변환' },
    { id: 'transcribe', cat: 'media', icon: 'audio', name: '받아쓰기', takes: 'media', where: 'server', status: 'soon',
      desc: '회의 녹음이나 추출한 오디오를 SRT 자막·텍스트로 바꿔요.', keys: 'whisper 자막 srt 받아쓰기 녹음 transcribe' },
    { id: 'clip', cat: 'media', icon: 'video', name: '영상 자르기, GIF 만들기', takes: 'media', where: 'server', status: 'soon',
      desc: '받은 영상에서 장면만 잘라 MP4나 GIF로 만들어요.', keys: 'gif clip 영상 자르기 ffmpeg' },
    { id: 'imgconv', cat: 'image', icon: 'img', name: '사진 크기, 형식 바꾸기', takes: 'img', where: 'browser', status: 'soon',
      desc: '여러 장을 한 번에 줄이고 WebP·JPG로 바꿔요.', keys: 'image resize webp jpg png 리사이즈 변환' },
    { id: 'qr', cat: 'text', icon: 'qr', name: 'QR 코드 만들기', takes: 'link', where: 'browser', status: 'soon',
      desc: '설문·행사 링크를 QR로 만들어요.', keys: 'qr 코드 링크' }
  ]
};
