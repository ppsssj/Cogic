# PRI-01B — Runtime Comparison Semantic Presentation

기준은 v0.2.0에서 이어진 `63ab4031eb9b7935660382ab3f958622a5d88ec4`다. `C:\dev\p13\cogic-refinement`의 `feat/product-refinement`에서 작업했다. 기존 [Draft PR #116](https://github.com/ppsssj/Cogic/pull/116)의 후속 커밋이다.

## A. 변경 전후 UI 계약

Compare의 기존 요약은 관계 수치 세 개와 **Uncertain observations**를 한 목록에 배치했고 표본이 없어도 0을 표시했다. 이제 **Relation comparison**에는 Static + Runtime, Static Only, Runtime Only가 있다. **Observation uncertainty**에는 Unresolved observation relations와 Candidate static edges가 있다. Compare가 판정하는 범위는 현재 GraphPayload에서 Start/End 및 Depth로 정한 정적 호출 경로다.

초기에는 Runtime에서 관찰을 시작할 수 있다는 상태를 표시한다. 호환 표본이 비어 있거나 scope가 맞지 않으면 **No compatible stack samples yet.**와 대시를 표시한다. 호환 표본이 있고 관계 레코드가 없는 경우에는 해당 안내와 계산된 수치를 표시한다. 예를 들어 scope에 정적 간선이 세 개면 0 / 3 / 0 / 0 / 0이다. Incomplete는 현 scope에 남은 표본 수와 종료 사유를 표시한다. Cancelled 상태는 현재 request/session/scope가 일치할 때만 표시하며, 보관된 스냅샷과 간선 수치는 표시에서 제외한다.

Runtime 탭은 **Stack samples**, **Capture mode**, **Runtime Only**를 표시한다. 기존 `runtime-only observations` 수치는 발생 횟수가 아닌 중복 제거된 overlay 수였다. 선택 상세에서 어느 집합에도 속하지 않는 간선을 Runtime Only로 표시하던 fallback을 수정했다. 이제 실제 overlay ID만 Runtime Only로 표시하고 나머지는 **Outside comparison scope**로 표시한다. 기존 caller/callee 선언 이동 버튼은 같은 endpoint ID를 사용한다.

Graph Debugger Inspector는 기존 컨트롤을 계속 렌더링한다. Compare 범례는 초록 Static + Runtime, 파랑 Static Only, 보라 점선 Runtime Only, 호박색 Candidate static edge를 설명한다. 집계 표시 간선은 원본 중 확정 관찰이 우선이고, 다음은 후보 간선이다. 원본 멤버별 상태는 선택 상세에서 읽는다. Canvas의 색과 스타일 로직은 그대로다.

## B. 변경 파일 및 함수

| 파일 | 변경 |
|---|---|
| `src/shared/runtimeComparisonPresentation.ts` | UI와 HTML이 공유하는 두 구역의 이름, 지표 및 정의. `incompleteObservationReason`이 기존 종료 사유 코드에 대응하는 문구를 제공한다. |
| `webview-ui/src/components/GraphDebuggerControls.tsx`, `GraphDebuggerControls.css` | `GraphDebuggerControls`의 요약·범례·상태·선택 상세. `ComparisonMetric`과 `metricValue`는 기존 projection 숫자를 표시하고, `selectionMetric`은 실제 집합/overlay ID로 상태를 결정한다. 좁은 Inspector에서 라벨이 줄바꿈되는 목록을 사용한다. |
| `webview-ui/src/App.tsx` | 현재 scope의 terminal 상태는 표시 경로에만 전달한다. 기존 `scopedObservation`과 projection 생성 조건은 유지한다. `buildExportContext`는 Incomplete 사유를 HTML 경로에 보낸다. Export 상태 키는 그 사유를 반영한다. |
| `webview-ui/src/export/exportController.ts` | `runExport`는 사유를 HTML writer에 별도로 전달한다. |
| `src/shared/exportReport.ts` | `analysisHtml` 및 `buildReportHtml`의 표·정의·빈 표본 안내. |
| `src/shared/exportSnapshot.ts` | Compare의 사람이 읽는 `limitations` 문구를 갱신했다. |
| `webview-ui/scripts/runtime-comparison.test.mjs`, `src/test/exportSnapshot.test.ts` | 고정 scope의 분류, React 정적 렌더링, HTML/JSON 검증과 기존 보고서 단언 갱신. |

## C. 모집단

| 구역 | 지표 | 단위 |
|---|---|---|
| 관계 비교 | Static + Runtime | 현재 scope에서 stack sample이 확정한 고유 정적 간선 ID |
| 관계 비교 | Static Only | 현 표본에서 확정되거나 불확실 후보로 분류되지 않은 원본 정적 간선 ID. 표본 밖의 실행 여부는 알 수 없다. |
| 관계 비교 | Runtime Only | 매핑된 단방향 caller–callee 쌍. 같은 방향의 반복 표본은 하나의 overlay ID를 쓴다. |
| 관찰 불확실성 | Unresolved observation relations | endpoint 쌍의 매핑이 미확정인 관찰 관계 레코드 발생 수. 여러 snapshot에서 반복될 수 있다. |
| 관찰 불확실성 | Candidate static edges | 미확정 레코드에 대응할 수 있는 고유 정적 간선 ID. 확정 관찰된 간선은 제외한다. |

미확정 관계 하나에 후보 간선이 여러 개일 수 있고 여러 미확정 관계가 하나의 후보 간선을 가리킬 수도 있다. 두 수치는 별도로 표시한다. 후보 없는 관계 레코드는 발생 수에만 포함된다.

## D. 단위 테스트 및 정적 렌더링

고정 정적 scope는 e1, e2, e3이며 calls와 constructs를 포함한다. 수치 순서는 Static + Runtime / Static Only / Runtime Only / Unresolved observation relations / Candidate static edges다.

| 사례 | 결과 |
|---|---|
| T1 한 레코드가 두 후보를 가리킴 | PASS · 0 / 1 / 0 / 1 / 2 |
| T2 두 레코드가 한 후보를 가리킴 | PASS · 0 / 2 / 0 / 2 / 1 |
| T3 후보 e1의 확정 관찰 | PASS · 1 / 1 / 0 / 1 / 1. 표본 순서를 바꿔도 동일 |
| T4 후보 없는 unmapped 레코드 | PASS · 0 / 3 / 0 / 1 / 0. overlay 없음 |
| T5 같은 방향의 Runtime Only 반복, 반대 방향 대조 | PASS · 0 / 3 / 1 / 0 / 0. 반대 방향을 더하면 overlay 2개. 원래 overlay ID 확인 |
| T6 초기 및 빈 호환 표본 | PASS · 초기/Waiting 제목, 대시 및 빈 표본 안내 |
| T7 표본은 있고 관계 없음 | PASS · 0 / 3 / 0 / 0 / 0 및 관계 없는 표본 안내 |
| T8 Cancelled 및 Incomplete | PASS · 취소 projection 거부, Runtime/Compare 대시, Incomplete 사유 및 부분 수치, 0 표본 분기 |
| T9 scope 및 세션 교체 | PASS · revision, Depth, 각 endpoint, request 및 session을 각각 바꾸면 기존 표본/overlay 제외. 새 호환 입력의 수치 표시 |
| T10 선택 상세 | PASS · 범위 밖, 후보, 확정, Static Only, overlay 및 caller/callee 버튼 SSR 확인 |
| T11 UI/HTML | PASS · 동일 fixture 1 / 1 / 1 / 2 / 1. Runtime HTML에 Compare 전용 두 수치 미표시 |
| T12 JSON 및 분류 계약 | PASS · 기존 observation 키·수치·토폴로지, 미관찰 상태 직렬화와 표시 대시 확인 |

새 테스트는 14개 통과했다. 기존 runtimeObservation, callPathAnalysis, callPathVisualization, endpointPicking, exportSnapshot, architectureMetrics, architectureView, inspectorSelection 등 8개 테스트 파일의 63개 사례도 통과했다. 변경된 제품 TS/TSX 6개 파일의 구문 변환과 `git diff --check`가 통과했다.

## E. 기존 분류 보존

기준 커밋과 대조해 `src/analyzer/`, `src/runtime/`, `src/graphDebugger/`, `src/shared/protocol.ts`, `CanvasPane.tsx`의 diff가 비어 있음을 확인했다. 정적 경로, calls/constructs 범위, 매핑, 표본 상한, 기존 관찰 소유권, 세 정적 ID 집합, overlay key와 생성 규칙을 그대로 사용한다. 테스트는 기대 수치 외에도 원본 ID, 집합의 서로소 분할, 방향별 overlay ID, 입력 graph 불변성을 검사했다.

## F. Export

HTML은 Compare에 두 구역을 표시하고 Runtime 보고서에서 Static Only와 Candidate static edges를 생략한다. 기존 `frames that could not be mapped`는 관계 레코드의 정확한 정의로 바꿨다. 호환 표본이 비어 있으면 HTML의 표에는 대시를 표시한다. Incomplete 사유는 기존 사유 코드에 대한 고정 문구로 HTML에 전달한다.

JSON은 `cogic.export.v2`와 `analysis.observation`의 기존 필드·값을 유지한다. 유효한 projection이 없을 때는 기존처럼 observation 항목을 생략한다. 호환 상태에서 표본이 0개인 경우에도 기존 숫자를 직렬화한다. Incomplete 사유는 JSON에 추가하지 않았다. `limitations`의 표시 문구만 변경됐다. 기존 HTML 안전성, CSP 및 휴대 가능한 ID 검증도 통과했다.

## G. Phase E 하네스 인계

- Compare의 기존 `Uncertain observations`를 `Unresolved observation relations`와 `Candidate static edges`로 나눠 추출한다. 전자는 레코드 수, 후자는 고유 후보 간선 수다. 하나의 정답 수로 합산하지 않는다.
- `Static Only`와 `Runtime Only`의 라벨은 유지됐다. Runtime 탭은 기존 `runtime-only observations` 대신 `Runtime Only`를 쓴다. Static Only를 미실행으로 해석하는 판정은 수정한다.
- Compare의 기존 `.graphDebuggerSummary` 및 숫자 우선 정규식은 새 그룹 구조에 맞춰 바꾼다. 예를 들어 `e2e/webgl-compare/run.mjs`의 DAP→Compare 검사는 `dl[aria-label="Relation comparison"] [data-metric="matchesStatic"] dd`에서 수치만 읽을 수 있다. 불확실성은 `dl[aria-label="Observation uncertainty"]`의 `unresolvedObservations`와 `possiblyObservedStaticRelations`를 각각 읽는다.
- 상세에서 기존 `Uncertain`은 `Candidate static edge`다. `[data-edge-id]`로 원본 ID를 대조한다. 화면 집계 간선의 색 하나를 모든 원본 멤버의 상태로 사용하지 않는다. 초기 대시를 0으로 파싱하지 않는다.
- 기존 하네스, v0.2.0 시연, Phase D 및 비교 파일럿 결과는 그대로 보존했다. Phase E 실행은 없었다.

## H. 미실행 항목 및 위험

시작 가용 메모리는 1,046 MiB였다. 보호선은 기존 700MB이며 실제 판단에는 700 MiB(734,003,200 bytes)를 사용했다. 이전 소규모 분석에서 615 MiB가 관측된 점을 고려해 예상 피크가 작은 테스트를 순차 실행했다. 주요 테스트 묶음의 전후 가용량은 1,096–1,126 MiB였다. 이 값은 구간 내 최저 메모리 측정값이 아니다.

VS Code 실 UI 및 DAP E2E, 실제 renderer 색/집계 확인, 전체 빌드·타입 검사, workspace 분석 재실행은 NOT_RUN이다. `runtimeObservationLifecycle.test.ts`는 경량 Node 러너에서 VS Code 호스트 API를 사용할 수 없어 로드 단계에서 중단됐다. 실제 취소 및 세션 교체의 이벤트 타이밍은 이 스위트의 결과로 검증하지 못했다. 호환성 함수와 표시 fixture에서는 해당 상태의 개별 계약을 확인했다. 기존 세션 소유권 규칙에 따라 현재 세션에 속하지 않는 Incomplete/Cancelled 상태는 화면에서도 제외된다.

## I. PRI-01A 회귀

`reference-context.test.mjs`의 12개 사례와 기존 Architecture/Inspector 선택/Export 단위 테스트가 통과했다. PRI-01A 제품 파일과 검증 기록에는 변경이 없다. 기존 W1 Cart 분석과 실 UI의 검증 상태는 [PRI-01A 보고서](PRI-01A.md)에 기록된 범위를 유지한다.
