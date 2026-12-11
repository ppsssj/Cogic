# 01. 비교 평가 프로토콜 (실행 전 고정)
목적: 동일 과제에서 각 도구가 제공하는 정보·표현·탐색 절차·근거 접근 방식의 **차이를 기술**한다. 우월성·시간·이해도·생산성·인지 부하 주장 없음. 종합 점수·순위 없음.
## 환경
Windows 11 Pro 10.0.26100, Intel i5-9400F, 8GB, VS Code 1.149.0 x64(설치본), Node v24.12.0, 창 1920×1032 최대화, 다크 테마. 도구마다 새 `--user-data-dir`/`--extensions-dir`에 해당 확장만 설치(Cogic도 동일). 기본 내장 확장은 모든 프로필에서 동일하게 활성(TS 언어 기능 포함). Chat 패널 닫기 등 UI 정리는 모든 도구에 동일 적용. 도구는 순차 실행(메모리). 각 도구의 공식 사용 방법(README/Quick start)을 먼저 읽고 그대로 사용하며, 정상적인 도구 설정은 허용·기록한다. Cogic Depth는 **도구 기본값에서 출발**하고, 필요한 경우 그 이유를 기록하며 Depth 1과 2를 둘 다 기록한다(Cogic에만 유리한 값을 고르지 않는다).
## 공통 코드
W1: `docs/demo-workspace`(작업 복사본, 무수정; 본 저장소 `ef26a8a` 기준; `src/app/checkout.ts`, `src/debug/compareDemo.ts`, `src/pricing/*`, `src/shipping/*`). W2: Hono `cd50668`(`C:/dev/p11/projects/hono`의 읽기 전용 복사 또는 직접; 파일 변경 금지)의 cookie: `src/helper/cookie/index.ts`, `src/utils/cookie.ts`. 소스 SHA는 실행 시 `raw/`에 기록. W2는 메모리 때문에 **도구당 1회**, 실패/차단 시 ENVIRONMENT_BLOCKED로 기록하고 대체 프로젝트를 쓰지 않는다.
## 과제 (질문은 `02_COMMON_SCENARIOS.md`, 기대 관계는 `03_EXPECTED_RELATIONS.md`)
S1 구조 정향, S2 관계·인자 대응, S3 호출 경로, S4 소스 이동·이어가기, S5 런타임 관찰, S6 교차 뷰. 특정 Cogic 기능명은 성공 조건이 아니다.
## 판정
축 A 답 회수: COMPLETE / PARTIAL / NOT_RECOVERED / UNVERIFIED / ENVIRONMENT_BLOCKED / NOT_APPLICABLE. 축 B 제공 방식: DIRECT / INTERACTIVE / MANUAL / NOT_OBSERVED. 수동 조합으로 답을 얻으면 실패가 아니다(축 A에 반영, 축 B=MANUAL). "문서에 없다"를 미지원으로 쓰지 않고, 실행 실패는 ENVIRONMENT_BLOCKED/UNVERIFIED로 구분한다.
- COMPLETE: 해당 과제 기대 항목 전부 확인. PARTIAL: 일부(확인/미확인 항목 기록). NOT_RECOVERED: 정의된 탐색 절차를 다 했음에도 확인 못함. ENVIRONMENT_BLOCKED: 설치·활성화·분석 단계에서 도구가 동작 못함(오류 화면·로그 보존), 이것은 기능 미지원이 아니다.
## 탐색 절차·제한
도구당 과제별 연구자가 공식 문서로 파악한 정상 절차를 수행한다. 상한: 도구·워크로드당 **20분**(초과 시 현 상태 기록 후 중단 → 확인한 것만 PARTIAL). 수동 탐색(호출 계층 반복 확장, 코드 읽기)은 허용하며 `Exploration procedure`에 기록. 조작 수는 연구자가 수행한 절차의 기록일 뿐 사용자 성능 지표가 아니다.
## S5 디버깅 입력
`compareDemo.ts`, "Run compare demo"(Node 직접 실행), 줄 38 `const grandTotal = checkoutCart(` 중단점, 입력은 코드의 고정 카트(subtotal 76 < 500). 지원 도구는 이 조건에서만 관찰. 분기 `quoteShipping`은 실행되지 않는 것이 기대. 실행 관찰이 없는 도구는 정적 결과까지만 기록(NOT_APPLICABLE). Runtime Only/Uncertain은 자연 발생 시에만 기록.
## 증거
도구·과제별: 시작 화면, 주요 중간 화면, 최종 화면(PNG, 1920×1032 원본), 오류 화면, 도구 버전·설정, 재현 절차(`raw/<tool>/steps.md`). 로컬 사용자명·절대 경로·인증 정보 노출 시 해당 PNG 폐기(폐기 사실 기록). 실제 UI가 실행되지 않으면 API로 대체하지 않는다(보조 API 자료는 `raw/aux/`에 분리).
## 반복
도구·과제 성공 결과는 가능한 한 **새 프로필**에서 W1 1회 반복(S1–S3). 불가능하면 단일 실행으로 보고.
## 사후 개정
규칙 변경 시 원래 결과 보존, `05_TASK_RESULTS.md`에 "사후 개정" 절로 기재.
## Threats to validity
연구자(저자)가 도구를 직접 조작(숙련도 편향: Cogic에 가장 익숙); 도구마다 분석 범위 정의가 다름; 소규모 W1·단일 W2; UI 자동화/수동 조작이 도구별로 다를 수 있음; Marketplace 버전은 계속 갱신됨; 기대 관계는 소스에서 도출한 제한 과제용이며 정확도 평가가 아님; 도구 목적 차이(예: 실행 흐름 vs 의존성 지도).
