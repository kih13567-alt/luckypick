# 럭키픽 갱신 및 자동 이어받기 (Codex & Antigravity 공용)

정기 수집 시 에이전트 컨텍스트 토큰 낭비를 막기 위해 대용량 `events.json`을 화면이나 표준출력으로 읽지 않고 `scripts/sync.js` 단일 명령(1줄 요약 출력, 약 35 토큰)을 사용합니다.

## 1. 표준 무토큰·초저토큰 갱신 (Antigravity / GitHub Actions / 로컬)
1. 환경변수 `LUCKYPICK_URL`과 `LUCKYPICK_SYNC_TOKEN`(원격 서버 사용 시)을 메모리에만 설정하거나 로컬 스냅샷(`--out src/initial.json`) 모드로 실행합니다.
2. 백업 이어받기 점검 시 `node --use-env-proxy scripts/sync.js --if-stale --agent antigravity`를 실행합니다.
   - 1차 수집기(GitHub Actions 또는 Codex)가 이미 정상 완료했으면 `{"ok":true,"skipped":"fresh",...}` 1줄만 반환하고 즉시 종료합니다.
   - 미실행(`stale: true`) 또는 오류 수집처(`failedSources`)가 감지되면 자동으로 증분 수집을 이어받아 완료합니다.
3. `matches`가 양수이면 당첨 후보 건수만 알리고 개인정보나 공고 전문은 출력하지 않습니다.

## 2. OpenAI Sites (Codex 호환 절차)
1. `LUCKYPICK_SYNC_TOKEN`이 설정되지 않은 기존 OpenAI Sites 환경에서는 `GET /api/report` 호출 후 `writer_challenge` 테이블 `id=1` 행의 `nonce`를 `LUCKYPICK_WRITE_NONCE` 환경변수로 전달하여 `node --use-env-proxy scripts/sync.js --agent codex`를 단 1회 실행합니다.
2. 인증값과 `nonce`는 화면·파일·명령 인수에 남기지 않습니다.
