# titan-dinner — 작업 규칙

이재연 님께 저녁(11/30 월 or 12/1 화)을 제안하는 모바일 인터랙션 2종.
- `/` TITAN: 진격의 거인 *분위기* (오리지널 실루엣·성벽·입체기동)
- `/neon/` NEON: A2O LITE 〈NEON〉 "분석 중" 밈 오마주 (오리지널 네온 라인 피규어)

## 절대 제약
1. 화면 텍스트는 `src/config.js`의 STRINGS에 있는 것만. 내레이션 금지.
2. 음악은 공식 채널 YouTube 임베드(IFrame API)만. 오디오 파일 다운로드/커밋 금지. 효과음은 Web Audio 합성.
3. 그래픽은 직접 만든 Canvas/SVG만. 원작 캐릭터·작화·로고·대사, 아이돌 멤버 초상·그룹 로고 금지.
4. 모바일 우선. ≥600px에서는 430px 폰 프레임.
5. iOS Safari / 카톡 인앱 / 인스타 인앱 / Android Chrome 대응.
6. 비밀값(봇 토큰 등)은 Vercel 환경변수만. 클라이언트·저장소 금지.
7. Vite + 바닐라 ES 모듈 + GSAP 코어 + Canvas 2D + SVG + Web Audio. React/Three/Lottie 금지.
8. 페이지당 전송량 < 300KB (YouTube 제외).

## 검증
- **스크린샷 없이 "동작한다/완료" 주장 금지.** `npm run shots`로 tests/screens/ 갱신 후 직접 보고 판단.
- `?debug=S4` 등으로 씬 점프, `?test=1`은 알림에 test 표시, `?calibrate=1`은 큐 포인트 측정.
- 날짜는 config 한 곳에서만.
