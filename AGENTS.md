# Multi-Agent Handover & Failover Guide (`AGENTS.md` / `HANDOVER.md`)

이 프로젝트는 **기존 비즈니스 플랜(Codex / OpenAI Sites) 종료 전후로 Google Antigravity가 중단 없이 수집·운영·개발을 이어받도록** 설계되었습니다.

---

## 1. 운영 및 수집 이어받기 아키텍처 (Zero-Token + Failover)

1. **평상시 무토큰 자동 수집 (0 LLM Token)**
   - `.github/workflows/collect.yml` (GitHub Actions)이 매일 **08:30 / 14:30 / 20:30 KST**에 `node scripts/sync.js --out src/initial.json`을 실행해 API 키나 AI 에이전트 토큰 소모 없이 경품 목록을 갱신하고 GitHub Pages(`dist/pages/`) 및 원격 서버(`LUCKYPICK_URL`)에 반영합니다.
   - 웹앱 내 상단 **[새로고침]** 버튼(`POST /api/refresh`)도 이미 등록된 ID(`GET /api/known`)를 제외한 신규 경품만 즉시 증분 수집합니다 (0 토큰).
2. **Codex 장애·만료 시 Antigravity 즉시 이어받기**
   - `GET /api/report`는 `{ lastAgent, stale, failedSources, youtubeCount, total }` 헬스체크 지표를 반환합니다 (`stale`: 14시간 이상 미갱신).
   - Antigravity에서 점검 또는 백업 스케줄(`/schedule`) 실행 시 아래 **단일 명령 1회**만 호출합니다:
     ```bash
     node --use-env-proxy scripts/sync.js --if-stale --agent antigravity
     ```
   - `events.json` 본문을 절대 읽지 마세요(컨텍스트 토큰 절약). `scripts/sync.js`가 출력하는 1줄 JSON(`~35 토큰`)만으로 상태를 판단합니다.
3. **개인 응모 기록 무손실 이전**
   - 웹앱 우측 상단 톱니바퀴(**수집 상태 및 데이터 백업**) → **[응모 기록 백업 다운로드]** 로 기존 환경의 북마크·응모 상태·초안 메모·닉네임을 JSON으로 내려받은 뒤, 새 환경(로컬 `npm start`, GitHub Pages, Cloudflare Workers 등)에서 **[백업 파일 복원]** 으로 즉시 이전합니다.

---

## 2. 개발 작업 체크포인트 (Current Handover Status)

- **완료된 업그레이드 (v4 · Antigravity)**:
  - [x] **API 키 없는 4단계 유튜브 다각화 탐색** (`src/discover.js`):
    1. 유튜브 직접 웹 검색(`youtube.com/results`, 이번 주·이번 달 필터, `ytInitialData`에서 `UC` 채널 ID 추출)
    2. YouTube 공식 RSS `UC` 접두사 불일치 버그 수정 (성공률 0% → 100% 복구, 회차당 최대 48채널 6,000자 전문 스캔)
    3. RSS 최신 15개 밖 영상의 `attributedDescription` 직접 추출 폴백 (네이버 단건 재조회 `403` 차단 및 100자 잘림 해소)
    4. 구글폼 + 네이버폼(`naver.me`, `form.naver.com`) 활성 검증 및 본문 마감일 스마트 병합
  - [x] **한국어 유튜브 공고 파서 고도화** (`src/extra.js`, `src/rules.js`): 다줄 마감일 헤더 결합, 2자리 연도(`26.`, `27.`), `~까지 진행`, `쿠폰` 오차단 해제, 뷰티·식품·생활 나눔 포용
  - [x] **8개 세분화 카테고리 탭 & 맞춤 일러스트** (`src/rules.js`, `src/client.js`, `src/art.js`): `전체`, `PC·그래픽카드`, `게이밍기어·의자`, `모바일·가전`, `상품권·기프티콘`, `뷰티·패션·식품`, `AI 구독권`, `생활·기타`
  - [x] **앱 내 무키 유튜브 실시간 검색 & 링크 자동 등록** (`POST /api/videos`, `POST /api/video`)
  - [x] **무토큰 증분 수집(`GET /api/known`, `scripts/sync.js`), 이중 인증(`LUCKYPICK_SYNC_TOKEN`), 정적 GitHub Pages 번들(`dist/pages/`), 응모 기록 JSON 백업·복원**

- **실행 명령 요약**:
  - 로컬 서버 실행: `npm start` (기본 포트 `3000`)
  - 빌드 및 전체 회귀 테스트: `npm test`
  - 라이브 증분 수집 갱신: `npm run sync`
