# R02 프로토콜 — Static/Runtime Compare 분류 계약 검증 (측정 전 고정)

- 상태: **PRE-REGISTERED (측정 전)**. 사후 변경은 "사후 개정"으로만 기록한다.
- 대상: `v0.2.0`의 `runtime/runtimeObservation.ts`(`mapRuntimeFrame`, `buildRuntimeObservation`), `graphDebugger/observationProjection.ts`(`projectObservation`), `graphDebugger/callPathAnalysis.ts`, 그리고 실제 `analyzeWorkspaceActive` 출력. 기준선 없음(계약 충실성 검증).

## 1. 연구 질문
Compare 결과가 정의된 분석 범위(`scopedEdges`)와 실제 수집된 관찰 데이터에 따라 일관되게 분류되는가?

## 2. 네 층의 구분 (결과 보고에도 유지)
1. 실제 실행: `fixture/driver.js`를 Node로 실행.
2. 원시 stack sample: 프로그램 안 `snap()`이 기록한 **Node `Error.stack`** 문자열. **VS Code DAP 샘플이 아니다.** DAP 수집 경로(`runtimeDebug.ts`, 중단점 수명주기)는 **실행하지 않는다**(메모리 제약, 기존 CI 증거는 E16 인용만).
3. frame→symbol 매핑: `mapRuntimeFrame` 출력.
4. Compare projection: `projectObservation` 출력.
실행된 모든 관계를 정답으로 보지 않는다. 기대 분류는 **관찰된 stack 인접성과 scoped graph**만으로 아래에 미리 정의한다.

## 3. Fixture와 변환
- `raw/r02/fixture/` (ESM JS: `src/app.js`, `src/probe.js`, `driver.js`). 분석은 v0.2.0 analyzer(`analyzeWorkspaceActive`, active file = `src/app.js`, Depth 1).
- stack → `RuntimeDebugStackFrame`: `at fn (file:///…:L:C)` → `filePath`=file URL, `line=L-1`, `column=C-1`(GraphNode.range와 같은 0-기반 가정; 제품 호스트의 DAP 변환은 검증하지 않음 = 한계), `stackIndex`=순서, 소스 위치 없는 frame(`<anonymous>`, `node:internal`)은 `filePath` 없음. 각 sample 하나가 snapshot 하나. 모든 snapshot을 한 observation 상태로 누적(앱이 하는 방식).
- 범위 함수: `scopedEdges` = `analyzeCallPaths(graph, start, end)`의 `analysis.edges`.

## 4. 사례와 사전 기대 (graded = 판정 대상)
| ID | 사례 | 시나리오 | 기대(graded) |
|---|---|---|---|
| C1 | 단일 직접 호출 `entry→direct` | START=entry, END=direct | entry→direct **Static+Runtime**(observed) |
| C2a | 다중 정적 경로 중 하나 관측 `multi→left` | START=entry, END=left | entry→multi, multi→left 모두 observed, staticOnly 비어 있음 |
| C2b | 관측 안 된 정적 관계 `multi→right`(flag=true라 미실행) | START=entry, END=right | entry→multi observed, **multi→right Static Only** |
| C3 | 실행 불가 분기 `multi→dead` | START=entry, END=dead | entry→multi observed, **multi→dead Static Only** |
| C4 | 정적 간선 없는 동적 dispatch `dispatch→h1` | (임의 scenario) | 관찰 인접성 `h1←dispatch`가 mapped이고 정적 calls 간선이 없으면 **Runtime Only overlay**에 `dispatch→h1` 포함. 정적 간선이 분석기에 있으면 기대를 "Static+Runtime"으로 바꾸지 않고 **불일치로 기록**(분석기 출력이 곧 기준) |
| C5 | callback `forEach(cb)` | START=entry, END=cb | cb←forEach(native)는 unmapped/unresolved. **Static+Runtime 분류가 생기면 안 됨**(mapped 인접성 없음). 정적 entry/viaCallback→cb 간선이 있으면 observed가 아니어야 함 |
| C6 | 범위 밖 관측 | START=entry, END=left | 범위 밖 정적 관계(entry→direct 등 scopedEdges 밖)가 observed/staticOnly/uncertain **어느 쪽에도 포함되지 않음**(P23-02 수정 계약) |
| C7 | Ambiguous frame (합성: 같은 span의 두 노드) | 합성 그래프 | ambiguous 관계 → `uncertain`에 후보 scoped edge 모두, observed 0 |
| C8 | Unmapped frame (합성: 파일 없음 / 알 수 없는 파일 / native) | 합성 | `unmapped`, observed 0, `unresolved` 카운트 증가 |
| C9 | START=END | START=END=entry | 예외 없이 완료, `edgeIds` 비어 있음 |
| C10 | 비동기 | START=entry, END=asyncLeaf | **판정하지 않음(관찰 기록).** async 연속에서 stack이 어떻게 보이는지만 기록 |
추가 sanity: (S1) staticOnly ∩ observed = ∅ ∧ staticOnly ∩ uncertain = ∅ ∧ 모든 분류 ID ⊆ scopedEdges(runtime overlay 제외); (S2) 같은 입력으로 projection 반복 시 동일.

## 5. 지표
기대 분류 일치 수 / 불일치 수 / uncertain·unmapped 수 / 사례별 관찰 기록(frame 목록, 매핑 상태, 관계 분류). **동적 분석의 precision/recall은 계산하지 않는다.**

## 6. 성공·실패·제외
- 사례 PASS: 위 기대 충족. FAIL: 불일치(보존). C10은 UNGRADED. 실행 불가(예: fixture 분석 실패)는 BLOCKED.
- 제외 기준: 없음. 사례를 결과를 보고 추가·삭제하지 않는다.
- 반복: 실제 실행→변환→projection 전체를 3회 반복해 분류 동일성 확인(Node 비결정성 점검).

## 7. 한계
Node `Error.stack` ≠ DAP; 중단점 기반 샘플링 시점이 다르다. Runtime Only는 "매핑된 stack 인접성"이며 직접 호출 증명이 아니다. Static Only는 "이 샘플에서 관측되지 않음"이다. 단일 소형 fixture.
