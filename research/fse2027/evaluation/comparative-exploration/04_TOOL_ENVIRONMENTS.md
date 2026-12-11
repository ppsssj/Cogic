# 04. 도구 환경 (실행 시 채움 — 프로토콜 커밋 시점에는 설치 전)
공통: Windows 11 Pro 26100, i5-9400F/8GB, VS Code 1.149.0, Node v24.12.0, 1920×1032. 도구별 프로필: `<SCRATCH>/prof/<tool>/{ud,ext}`.
설치 결과·활성화·설정은 `05_TASK_RESULTS.md`와 `raw/<tool>/`에 기록한다.

## 실행 시 기록 (결과 커밋)
| 도구 | 버전/출처 | 설치 | 활성화/스모크 |
|---|---|---|---|
| VS Code 기본 | 1.149.0 | 확장 없음 | 정상 |
| Cogic | 0.2.0 (R06-A 재빌드 VSIX, 제품 코드 무변경) | VSIX | 정상 (`COGIC_E2E_OBSERVABILITY=1`은 기하 조회용으로만 사용) |
| Trace Function Flow | 1.1.1 (Marketplace VSIX, SHA f780cdf7…) | VSIX | 정상 |
| CoGraph | 1.4.4 (`code --install-extension`; VSIX 직접 다운로드는 503 → 사유 기록) | 정상 | 정상 |
| Context Graph | 0.10.9 (SHA dc70762a…, P13과 동일) | 정상 | UI 활성화됨, 그러나 "No usable worker runtime found for win32-x64" → **ENVIRONMENT_BLOCKED (플랫폼 바이너리 부재)**. P13 결과를 재사용하지 않고 이번에 재확인함 |
| CodeMap Visualizer | 0.1.3, GitHub 36d9da6c (2026-04-28), `npm ci --ignore-scripts` + `vsce package` 28초 | 사전 등록 규칙 내 성공 | 파일/워크스페이스 호출 그래프 정상 (`raw/codemap-build.log`) |
| Dbux | 선택 항목 — **미실행 (NOT_APPLICABLE/UNVERIFIED, 시간·메모리 제약)** | - | - |

주의: 일부 스크린샷의 작업 폴더 경로는 `c:\tmp\r06b-demo`(개인정보 없음). 사용자 홈 경로가 보이는 스크린샷은 제외함(Context Graph 오류 전체 화면).
