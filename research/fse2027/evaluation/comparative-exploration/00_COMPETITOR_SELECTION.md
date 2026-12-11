# 00. 경쟁 도구 선정 (FSE-R06-B; 과제 결과 확인 전에 고정)
확인 일자 2026-12-11. 조회: Marketplace 공개 gallery API(식별자·버전·게시일), GitHub 공개 API/README. 조회에 프로젝트·개인 정보를 보내지 않았다.
| 도구 | 공식 배포 | 확인한 버전 | 지원/범위(공식 설명) | 설치 | 최종 포함 여부와 근거 |
|---|---|---|---|---|---|
| Cogic | 본 저장소 | v0.2.0 `ef26a8a`(R06-A와 동일 재빌드 VSIX, SHA-256 `b79d70ef…b4659a`) | TS/JS, 구조·관계·경로·DAP | VSIX | 대상 도구 |
| VS Code 기본 기능 | 내장 | 1.149.0 (`fd90a6deb0…`, x64) | Call Hierarchy, Go to Definition, Find All References, Signature Help, Debug Call Stack | 내장 | 기준선(P13은 1.147.0) |
| Context Graph | Marketplace `context-graph.context-graph` | 0.10.9 (2026-11-10), 설치 수 379 | Python/JS/TS 의존성 그래프 | `code --install-extension` | **포함(smoke 후)**. 패키지 SHA-256 `dc70762a…932c`가 P13과 **동일**이며 `bin/`에 darwin-arm64 worker만 있음. 이 사실은 사전 정보일 뿐이므로 P13 결과를 현재 결과로 간주하지 않고 이 환경에서 다시 smoke test한다 |
| CoGraph | Marketplace `thraenbe.cograph`(표시명 "CoGraph \| Live codebase map") | 1.4.4 (2026-11-12), 1,058 설치, 평점 4.0 | Python·TS·JS·Java·C++, 함수/호출 지도(metro map), 정적 분석 | `code --install-extension` | 포함 |
| CodeMap Visualizer | GitHub `jsatyler93/codemap`(MIT, 마지막 push 2026-04-28), 릴리스 자산 없음, Marketplace 게시 미확인 | HEAD | Python·JS/TS·IDL, 플로우차트·파일/워크스페이스 호출 그래프, 선택적 Copilot 서술(외부 AI 의존), 디버그 프로브 | 소스 빌드 필요 | **시도 규칙(사전)**: 변경 없이 `npm ci --ignore-scripts`+`vsce package`를 한 번 시도하고, 10분 초과·메모리 부족·오류 시 ENVIRONMENT_BLOCKED로 기록. 코드 수정·Copilot 사용 금지 |
| Trace Function Flow | Marketplace `sudopanda.trace-function-flow` | 1.1.1 (2026-06-21), 106 설치, 평점 5.0 | TS/JS/React/Next.js 함수 흐름 | `code --install-extension`(P13과 동일 SHA `f780cdf7…cc33`) | 포함 |
| Dbux | `domiii.github.io/dbux`(200 응답 확인) | 미확인 | JS 계측 기반 실행 분석 | 미확인 | **선택 항목**: Marketplace 설치 smoke만 시도. TS 예제를 JS로 변환하면 공통 코드가 달라지므로 변환·실행은 하지 않으며, 설치/호환이 확인되지 않으면 ENVIRONMENT_BLOCKED/NOT_APPLICABLE로 기록 |
## URL 정정 사항
없음: 제시된 4개 URL의 식별자가 실제와 일치(Marketplace 3건 조회 성공, GitHub 1건 존재). CodeMap은 Marketplace 패키지가 아니라 GitHub 소스이다.
## 선정 원칙
최종 대상은 위 표대로 **지금 확정**하며 과제 결과를 본 뒤 제외하지 않는다. 유료·가입·자격 증명·소스 외부 전송이 필요한 기능은 사용하지 않는다(CodeMap의 Copilot 서술은 사용 금지, Cogic·CoGraph 등의 telemetry 설정은 기본값 존중하되 소스 전송 기능은 미사용).
