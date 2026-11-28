// 모든 날짜·문구·음악 큐는 이 파일 한 곳에서만 바꾼다.

export const REPO_NAME = 'titan-dinner';
export const IG_HANDLE = 'pikachani';
export const NOTIFY_ENDPOINT =
  import.meta.env.VITE_NOTIFY_ENDPOINT || 'https://titan-dinner.vercel.app/api/notify';

// Asia/Seoul. cutoff 이후에는 그 날짜를 고를 수 없다.
export const DATES = {
  d1: { md: '11.30', dow: '월', label: '11.30 월 저녁', msg: '11/30(월) 저녁', cutoff: '2026-11-30T21:00:00+09:00' },
  d2: { md: '12.1', dow: '화', label: '12.1 화 저녁', msg: '12/1(화) 저녁', cutoff: '2026-12-01T21:00:00+09:00' },
};
export const DOW_FULL = { 월: '월요일 저녁', 화: '화요일 저녁' };

// 음악. BGM_MODE: 'youtube' | 'synth'
// 큐 포인트는 ?calibrate=1 페이지에서 탭으로 측정해 여기에 적는다.
export const MUSIC = {
  titan: {
    BGM_MODE: 'youtube',
    YOUTUBE_VIDEO_ID: 'JXvRKs2C1B4', // 進撃の巨人 - Attack on Titan Official 「ətˈæk 0N tάɪtn <TFSv>」
    BGM_START_SEC: 0, // 재생 시작 지점
    BUILDUP_SEC: 3, // 첫 '쿵'이 맞을 지점 (재생 시작 기준 절대 초)
    LOOP: [8, 14], // 선택 대기 중 반복할 긴장 구간
    DROP_SEC: 30, // 선택 순간 점프할 클라이맥스
    // 화면에 깔리는 공식 영상(음소거). 음악 영상은 정지 타이틀 카드라 영상은 PV를 쓴다.
    VISUAL_VIDEO_ID: '_svSx15nFJU', // 進撃の巨人 Official — The Final Season ダイジェストPV
    VISUAL_START: 161.3, // 인트로 9.7초(눈 점등)에 눈 클로즈업(≈171s)이 오도록
    VISUAL_LOOP: [165.5, 173], // 선택 대기: 눈 클로즈업 구간만 반복
    VISUAL_DROP: 318.5, // 선택 순간: 폭발 컷
    CREDIT: 'BGM — ətˈæk 0N tάɪtn <TFSv> · 映像 — The Final Season ダイジェストPV · 進撃の巨人 Official',
  },
  neon: {
    BGM_MODE: 'youtube',
    YOUTUBE_VIDEO_ID: 'D968qfUZMUE', // A2O WORLD — A2O LITE 'NEON' Official Video
    // 공식 MV 자막으로 측정: 47.9s "분석 중"(영) + 시리 랩, 58.6s 첫 후렴
    BGM_START_SEC: 45.5, // 인트로 2초 → "분석 중" 직전
    ANALYZE_SEC: 47.5, // "분석 중" 파트 시작
    LOOP: [46.5, 57.6], // 선택 대기 중 반복: 분석 중 → 프리코러스
    DROP_SEC: 58.6, // 후렴 "We are neon and beyond" (선택 순간 점프)
    BPM: 120,
    BEAT0: 0, // 아무 박 하나의 절대 초 (위상 맞춤)
    // 화면용: 같은 MV를 음소거로 한 번 더 띄우고 음악 시계에 맞춰 따라가게 한다 (모바일 일시정지 아이콘 회피)
    VISUAL_VIDEO_ID: 'D968qfUZMUE',
    VISUAL_START: 45.5,
    VISUAL_SYNC: true,
    CREDIT: "BGM — A2O LITE 'NEON' · A2O WORLD Official",
  },
};

export const STRINGS = {
  tap: '무음 모드 해제 · 소리 켜고 탭',
  swipe: '← 스와이프 →',
  other: '다른 날이 좋아요',
  ig: '인스타로 한마디',
  igTalk: '인스타로 말하기',
  replay: '다시 보기',
  sending: '전송 중…',
  sent: '전달 완료 ✓',
  failed: '전달이 안 됐어요 · 인스타로 알려주세요',
  send: '보내기',
  declineTitle: '편한 날 알려주세요 :)',
  placeholder: '예) 다음 주 목요일 저녁',
  rotate: '세로로 돌려주세요',
  external: '외부 브라우저로 열기',
  externalHelp: '소리가 안 나오면 ··· 메뉴에서 다른 브라우저로 열어주세요',
  titan: { line: '거인보다 배고픔이 먼저 왔습니다.' },
  neon: {
    analyzing: '분석 중…',
    done: '분석 완료',
    line: '그날 저녁, 불 켜두겠습니다.',
    declineTitle: '분석 중… 편한 날 알려주세요 :)',
  },
};
