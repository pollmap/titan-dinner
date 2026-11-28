# titan-dinner

재연 님께 저녁(11/30 월 · 12/1 화)을 제안하는 모바일 인터랙션 두 가지.

| 버전 | URL | 컨셉 |
|---|---|---|
| TITAN | https://pollmap.github.io/titan-dinner/ | 황혼의 성벽 → 쿵×3 → 성벽 너머 거인 → 지붕 위 갈림길 → 입체기동 → 식당 불빛 |
| NEON | https://pollmap.github.io/titan-dinner/neon/ | 무채색 캡처룸에 색이 돌아옴 → "분석 중" (안정형 vs 불안형) → 고른 사인 점등 + 후렴 드롭 |

- 그래픽은 전부 Canvas/SVG로 직접 그림. 원작 캐릭터·로고, 아이돌 멤버 초상·로고 미사용. 문장은 오리지널 '식사병단'.
- 음악·영상은 공식 채널 YouTube 임베드만 사용 (다운로드 없음).
  - TITAN: 음악 `JXvRKs2C1B4`(TFSv, 정지 타이틀 카드라 숨김) + 화면 `_svSx15nFJU`(The Final Season ダイジェストPV, 음소거). 인트로 9.7초에 PV의 눈 클로즈업이 오도록 맞춤, 선택 순간 폭발 컷으로 점프.
  - NEON: `D968qfUZMUE`(A2O WORLD 공식 MV)를 음악용(숨김)과 화면용(음소거, 음악 시계 동기)으로 2개 띄움. 47.9s "분석 중" 구간에서 선택 대기, 선택 순간 58.6s 첫 후렴으로 점프.
  - 영상은 화면 위쪽 띠로 크롭되어 아래의 그려진 세계(성벽/네온 룸)로 페이드. 4초 안에 음악이 재생 안 되면(인앱 등) synth로 전환, 화면용 영상은 음소거라 대개 계속 보임.
- 선택 순간 음악을 클라이맥스로 점프시켜 드롭이 항상 탭에 맞는다.

## 개발
```
npm i
npm run dev            # http://localhost:5173/titan-dinner/
npm run build
npx vite preview --port 4173
npm test               # tests/run.mjs — 3기기 × 2테마 × 좌/우/거절/날짜경과/전체흐름 + API
npm run shots titan    # 씬별 스크린샷 → tests/screens/
```
URL 파라미터: `?debug=S0~S7, S7d` 씬 점프 · `&t=초` · `?bgm=synth` · `?test=1`(알림에 TEST 표시, 중복방지 무시) · `?calibrate=1`(큐 측정) · `?now=ISO`(날짜 테스트)

## 큐 포인트 맞추기 (1분)
1. `https://pollmap.github.io/titan-dinner/?calibrate=1` (NEON은 `/neon/?calibrate=1`)
2. ▶ 재생 → 원하는 순간마다 **지금!** 탭 → 결과 복사
3. `src/config.js`의 `MUSIC.titan` / `MUSIC.neon`에 입력
   - TITAN: `BUILDUP_SEC`(첫 쿵을 맞출 묵직한 박), `LOOP`(선택 대기 중 반복할 긴장 구간), `DROP_SEC`(클라이맥스)
   - NEON: `ANALYZE_SEC`("분석 중" 시작), `LOOP`("분석 중" 마디), `DROP_SEC`(후렴 시작), `BPM`, `BEAT0`
4. push → 자동 재배포

## 텔레그램 알림 설정
1. 텔레그램에서 **@BotFather** → `/newbot` → 이름 정하기 → **토큰** 받기 (채팅·저장소에 붙이지 말 것)
2. 만든 봇에게 아무 메시지나 보내기
3. 브라우저에서 `https://api.telegram.org/bot<토큰>/getUpdates` → `"chat":{"id": 숫자}` 확인
4. Vercel → 이 repo import → **Settings → Environment Variables**
   - `TELEGRAM_BOT_TOKEN` = 토큰
   - `TELEGRAM_CHAT_ID` = 숫자
   - `ALLOWED_ORIGIN` = `https://pollmap.github.io`
   - (선택) `NTFY_TOPIC` = 추측하기 어려운 이름 (ntfy 앱 푸시)
5. **Settings → Deployment Protection → Vercel Authentication 끄기** (안 끄면 401)
6. Redeploy
7. GitHub repo → Settings → Secrets and variables → Actions → **Variables** → `NOTIFY_ENDPOINT` = `https://<vercel-project>.vercel.app/api/notify` → Actions에서 Pages 재실행
8. `https://pollmap.github.io/titan-dinner/?test=1` 에서 날짜 하나 골라 텔레그램 수신 확인

## 실기기 체크리스트
| | 소리 | 흔들림/진동 | 스와이프 | 알림 |
|---|---|---|---|---|
| iPhone Safari | ☐ | ☐ (진동 없음 정상) | ☐ | ☐ |
| 카톡 인앱 (iPhone) | ☐ | ☐ | ☐ | ☐ |
| 인스타 인앱 | ☐ | ☐ | ☐ | ☐ |
| Android Chrome | ☐ | ☐ (진동 있음) | ☐ | ☐ |

무음 스위치가 켜져 있으면 iPhone은 YouTube 소리가 안 날 수 있음 → 탭 화면 문구가 안내함.
