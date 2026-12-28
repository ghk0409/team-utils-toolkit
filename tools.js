/* 도구 목록. 새 도구는 여기에 한 줄 넣고, index.html에 view 하나를 더하면 돼요.
   첫 화면(책상)은 도구를 늘어놓지 않아요. 올린 것의 종류(takes)에 맞는 일만 보여 줘서, 도구가 늘어도 화면이 길어지지 않아요.
   '모든 도구' 창과 찾기도 이 목록에서 만들어져요.
   - INPUTS: 올릴 수 있는 것의 종류. '모든 도구' 창이 이 순서로 묶어요.
   - takes: 이 도구가 받는 것. INPUTS의 id예요. 세부 기능마다 다르면 subs에 적어요.
   - where: 'browser'(브라우저 안에서 처리) | 'server'(사내 서버 필요)
   - status: 'ready'(사용 가능) | 'soon'(준비 중, 흐리게만 보여요)
   - subs: 도구 안에서 바꾸는 세부 기능 [id, 탭 이름, 한 줄 설명, 책상에 보일 이름, 받는 것]. 주소는 #도구id-세부id 예: #pdf-merge
   - keys: 찾기에 걸릴 다른 이름 */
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
