# 럭키픽 (LuckyPick v4)

한국·제주에서 무료로 참여할 수 있는 유튜브 및 국내외 경품 행사를 자동으로 찾아 8개 카테고리로 정리합니다. 응모와 댓글 작성은 사용자가 원문을 확인한 뒤 직접 진행합니다.

## 실행 및 무토큰 수집

- **로컬 실행**: Node.js 24에서 `npm ci` 후 `npm start` (`npm run dev`, 기본 포트 `3000`)
- **빌드 및 테스트**: `npm test` (`dist/server/index.js` 서버 번들 및 `dist/pages/` GitHub Pages 정적 번들 동시 생성)
- **무토큰 증분 수집**: `npm run sync` (`node --use-env-proxy scripts/sync.js`)
  - 수집기에는 **로그인 정보나 YouTube API 키가 전혀 필요하지 않습니다.**
  - 표준출력에는 에이전트 토큰 절약을 위해 단 1줄 요약 JSON(약 35 토큰)만 반환합니다.
- **GitHub Actions 영구 무토큰 자동화**: `.github/workflows/collect.yml`이 하루 3회(08:30, 14:30, 20:30 KST) 자동으로 증분 수집 후 GitHub Pages 및 원격 서버를 갱신합니다.

## API 키 없는 4단계 유튜브 다각화 탐색과 8대 분류

1. **4단계 무키(No-Key) 유튜브 탐색 (`src/discover.js`)**:
   - **유튜브 직접 웹 검색**: 이번 주·이번 달 최신 필터로 전 분야 경품 영상을 실시간 탐색하고 `UC` 채널 ID를 추출합니다.
   - **YouTube 공식 RSS (최대 48채널)**: 발견된 채널과 단골 경품 채널 풀의 최신 15개 영상(6,000자 원본 설명)을 차단 없이 일괄 수집합니다.
   - **영상 본문 직접 추출**: RSS 최신 15개 밖 영상은 영상 페이지 본문(`attributedDescription`)을 직접 읽어 네이버 단건 재조회의 `403` 차단과 설명 잘림을 방지합니다.
   - **네이버 동영상 교차 검색 및 구글폼·네이버폼 병합**: 공개 구글폼·네이버폼(`forms.gle`, `docs.google.com/forms`, `naver.me`, `form.naver.com`)의 마감 여부와 본문 마감일을 결합 판정합니다.
2. **8개 세분화 카테고리 탭 (`src/rules.js`, `src/client.js`, `src/art.js`)**:
   - `전체` / `PC·그래픽카드` / `게이밍기어·의자` / `모바일·가전` / `상품권·기프티콘` / `뷰티·패션·식품` / `AI 구독권` / `생활·기타`
3. **Codex ↔ Antigravity 자동 이어받기 및 데이터 백업 (`src/worker.js`, `AGENTS.md`)**:
   - `/api/import` 이중 인증(`writer_challenge` + `LUCKYPICK_SYNC_TOKEN`), `/api/known` 증분 캐시, `/api/report` 헬스체크(`stale`, `lastAgent`), `/api/backup`·`/api/restore` 1클릭 응모 기록 JSON 백업·복원을 지원합니다.
