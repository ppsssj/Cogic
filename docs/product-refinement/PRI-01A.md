# PRI-01A — Reference Context Presentation

## 기준

- 작업 경로 `C:\dev\p13\cogic-refinement`, 브랜치 `feat/product-refinement`
- 제품 기준 v0.2.0, `7d9ec5c4c9a840a5edaf25a073da12535ca91d1f`
- [PRA-02 설계](PRA-02.md)는 설계 문서 전용 커밋 `9256d83`에 보존했다. PRA-01 원본은 확보되지 않았다.

## 변경 전후 및 실제 변경 파일

| 파일 | 변경 |
|---|---|
| [Inspector.tsx](../../webview-ui/src/components/Inspector.tsx) | `getEvidenceHeading`의 outgoing 제목을 `Reads / Captures From Here`에서 `References From This Node`로 변경했다. incoming `Referenced By`는 유지했다. `describeEdgeReason`의 일반 참조 설명을 `A references B.`로 표시한다. `getEvidenceLabelText`에서 reducer/initializer는 `Reference role`, 그 외 원래 라벨은 `Analyzer label`로 표시한다. `selectedNodeEvidence`에 원본 문맥을 전달하고 카드에 원본 `data-edge-id`를 추가했다. |
| [ReferenceContext.tsx](../../webview-ui/src/components/ReferenceContext.tsx) | `ReferenceContext`가 원본 문맥을 가시 텍스트와 설명 tooltip으로 표시한다. |
| [AggregatePanel.tsx](../../webview-ui/src/components/AggregatePanel.tsx) | `KIND_MEANING.references`를 `refers to the type`에서 `references`로 변경했다. 단일 관계는 문맥을 요약에 한 번 표시한다. 집계는 기존 `edgeById`의 member ID로 찾아 각 행에 표시한다. Architecture dependency는 기존 `depends on` 표현을 사용한다. |
| [MultiSelectionInspector.tsx](../../webview-ui/src/components/MultiSelectionInspector.tsx) | 행에 `References`와 문맥을 표시한다. direction, kind 필터 값, 합계, 상세 선택 ID와 endpoint tooltip을 유지한다. |
| [Inspector.css](../../webview-ui/src/components/Inspector.css) | 문맥 및 설명을 기존 텍스트 색과 크기 체계에서 줄바꿈할 수 있게 했다. |
| [reference-context.test.mjs](../../webview-ui/scripts/reference-context.test.mjs) | 문맥 조합, 여러 선택 방향, 한 행당 한 ID, 집계 멤버와 Architecture 표현을 React 정적 렌더링으로 검증한다. |

그래프 Canvas의 기존 `references` kind와 연결 표시는 중립적이다. Compare와 Architecture 범례에 일반 references를 읽기/캡처로 정의하는 문구를 확인하지 못했다. Export의 Graph Data와 HTML은 원래 관계 kind·label을 사용한다. HTML의 `Source references`는 Git 출처 항목이다. 이 표면들의 계약을 유지했으며 Export에 문맥 필드를 추가하지 않았다.

## 표시 계약

| 원본 문맥 | 표시 |
|---|---|
| type만 | Type |
| value만 | Value |
| type과 value | Type + Value |
| unknown만, 빈 배열, 문맥 누락 | Unknown context |
| 알려진 문맥과 unknown | 알려진 문맥으로 위 배지를 표시하고 `Some reference contexts are unknown.`을 함께 표시 |

선택 노드가 source이면 outgoing, target이면 incoming이다. 자기 간선은 source 우선으로 outgoing 한 행이다. 설명의 주어와 목적어는 원본 source → target 순서다. reducer/initializer의 역할 설명을 유지한다. 문맥의 순서와 중복 값은 표시와 집계를 바꾸지 않는다. 각 원본 간선은 한 번 집계되고, 같은 endpoint의 별개 ID는 구별한다. 집계의 `×N`은 원본 관계 수다.

## 검증

| 테스트 | 결과 | 근거 |
|---|---|---|
| T1 타입 전용, T2 값 전용, T3 혼합 | PASS | React 정적 렌더링에서 가시 라벨 검사 |
| T4 unknown, T5 누락/빈 배열 | PASS | Unknown context 검사 |
| T6 알려진 문맥과 unknown | PASS | Type, Value, Type + Value 각각에 미상 안내가 붙는지 검사 |
| T7 incoming/outgoing | PASS, 단일 Inspector UI는 NOT_RUN | 다중 선택 양방향에서 같은 ID와 `priceCart → Cart` 확인. 단일 Inspector 제목과 기존 source 우선 방향 분기는 코드 검토 |
| T8 중복 방지 | PASS | 다중 선택과 집계 정적 렌더링에서 동일 ID 한 행, 집계 `×3`과 원본별 문맥 확인 |
| T9 관계 선택, Focus 및 소스 이동 | 정적 확인, 상호작용 NOT_RUN | 기존 콜백 및 원본 edge/member ID 흐름 검토. Aggregate source/target 버튼이 올바른 accessible name으로 렌더되는지 검사 |
| T10 Architecture Health | PASS | 기존 architectureMetrics/architectureView에서 type/value 정책, unknown 처리, merge 문맥 검증. 정적 렌더링에서 Architecture dependency 문구 유지 확인 |

새 렌더링 테스트 12개와 기존 Architecture, Inspector selection, Export snapshot 테스트 23개가 통과했다. 설치 없이 기존 의존성을 읽어 실행했다. `git diff --check`도 통과했다.

### 분석 관계 보존

수정 전 같은 checkout에서 작은 Model fixture를 분석했다. `use → Model`은 `[type,value]`, `typeOnly → Model`은 `[type]`, `valueOnly → Model`은 `[value]`였다. set의 관계 수는 3개, Architecture Default/Type/Value의 파일 관계 수는 3/2/2였다. W1 데모의 정적 분석에서는 총 42개 간선 가운데 `CheckoutService.priceCart → Cart (cart.ts)`가 `references` 한 건이며 `referenceContexts=[type]`였다. W1의 Architecture 파일 관계 수는 21/7/14였다.

기준 커밋과 비교해 `src/`의 analyzer, protocol, graph merge, Architecture 정책 및 Export 소스와 데모 fixture는 동일하다. 표시 패치의 diff에서도 기존 간선 개수, direction 및 ID·source·target 전달을 보존했다. 기준 실행의 결과 JSON을 임시 경로에 기록했다. 수정 후 같은 분석을 실행해 JSON 전체를 비교하는 검증은 NOT_RUN이다. 수정 전 짧은 분석에서도 종료 시 615MiB가 관측되어 실제 하한을 넘겼다. 이후 테스트는 700MB 보호선을 유지했고, 같은 분석은 앞선 하락 폭을 감안해 시작 전 여유를 추가 확인한 뒤 보류했다.

## Phase E 인계

- 기존 `Reads / Captures From Here` 문자열 selector 및 정답 추출 규칙은 outgoing의 `References From This Node`와 incoming의 `Referenced By`를 읽도록 조정한다. `reads from or captures`, `Reference type`, `refers to the type`에 의존한 추출도 점검한다.
- 행의 `data-edge-id`로 원본 관계를 특정하고 현재 방향, counterpart, 문맥을 각각 검증한다. Type + Value는 답 두 개나 간선 두 개로 계산하지 않는다. Unknown context는 값 읽기 증거로 사용할 수 없다. Aggregate에서는 기존 `data-relation-count` 및 member `data-edge-id`를 사용한다.
- W1 파일럿은 `priceCart → Cart`가 그대로 포함되고 Type으로 설명되는지를 판정한다. Cart 행의 삭제, 집계 감소, 값 read/capture를 정답으로 처리하는 종전 문구 기반 기준은 사용하지 않는다. 실제 읽기·쓰기 또는 역할이 별도로 확인되는 다른 관계의 기준은 각각 유지한다.
- 문맥 행 추가로 스크롤 위치와 클릭 좌표가 움직일 수 있다. 현재 DOM에 맞춰 좌표를 다시 계산한다. 기존 연구 저장소와 Phase D 결과는 원자료 그대로 보존했다.

## 미실행 및 남은 위험

VS Code 실제 UI에서 W1, 좁은 Inspector, 프로덕션 renderer, 키보드 Focus, source navigation, Export E2E는 NOT_RUN이다. 메모리 상태를 고려해 VS Code 프로세스 추가 실행, 전체 빌드 및 Vite 대형 분석을 유보했다. 정적 렌더링 검증은 실제 줄바꿈과 상호작용을 재현하지 않는다. 작업에서는 I01 표시만 변경했고 Phase E는 실행하지 않았다.
