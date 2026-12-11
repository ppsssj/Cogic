# 03. 그래프 의미 모델 (v0.2.0)

R01.1: ★는 대부분 소스로 확인해 해소했다. 확인 내용은 해당 줄에 적었다.

출처: `src/shared/protocol.ts`, `src/architecture/architectureMetrics.ts`, `docs/thesis-experiments/p14e-pilot/contract/SEMANTIC_CONTRACT_C1.md`(branch research/p14e-contract-freeze), P14-E 감사. ★ = 본문 추가 확인 필요.

## 1. 노드 (`GraphNodeKind`, protocol.ts)
`file | function | method | class | interface | external`. `interface`는 `subkind: interface|type|enum`을 가진다. 노드는 `parentId`로 file/class 포함 관계를 갖고, `range`, `signature`, `sig.params/returnType`을 가진다. 폴더는 `GraphNodeKind`에 없다. Folder 레벨은 `semanticProjection.ts`가 만드는 **투영 ID `folder:<path>`**이며 데이터·ID를 바꾸지 않는다(`semanticZoom.ts` 주석). R01.1 확인.

## 2. 간선 (`GraphEdgeKind`)
`calls | constructs | dataflow | updates | references`
| 종류 | 의미(문서 근거) | 주의 |
|---|---|---|
| calls | 호출. React JSX 컴포넌트 사용은 `calls` + `label "jsx"` + `jsx.sites[]`(props 메타데이터, 분석용) | 정적 호출 관계; 실행 순서·횟수 아님 |
| constructs | `new` 생성 | 생성자는 별도 노드가 없고 클래스를 가리킴(P1-L: 선언 줄) |
| dataflow | **인자→매개변수** 전달(`@@arg#i`로 위치 보존). 좁은 정의 | 일반 data-flow 분석이 아님(P14-E 감사 D-4) |
| updates | React/Vue 상태 갱신 | |
| references | 값/타입 참조. `referenceContexts: type|value|unknown` | 초기에는 same-file 한정. PR #64가 v0.2.0 조상에 있음(R01.1 확인). 현재 범위는 코드로 재확인 필요 |

## 3. 정체성·범위
- 노드 ID는 파일 경로+위치 기반(예: `file:c:/…:0`, 활성 파일 스코프). 외부(`external`) 노드는 다른 파일/라이브러리 대상 표현. 중복 외부 노드는 표시용 그래프에서 해소(`resolvedFrom`, P18-B).
- 분석 범위: 활성 파일 + Depth 확장(0–3, 문서 기준). `fileValueUses`: 그래프 노드가 없는 값의 파일 간 사용(import 그래프 아님).
- 포함: 폴더/파일 그룹 — Semantic Zoom이 Folder/File/Symbol/Detail로 투영(`semanticProjection.ts`). 집계 엣지는 `edgeAggregation.ts`.
- 정적/런타임: 런타임 관측은 별도 타입(`runtimeObservationTypes.ts`)이며 정적 edge ID에 매칭하고 원래 ID/payload는 보존(P23-07). 관측 분류: `projectObservation`(`observationProjection.ts`): observed(Static+Runtime), uncertain(비-mapped 관계의 후보 기반), staticOnly(=샘플에서 관측 안 됨), runtime-only(`runtime:` 접두 overlay `calls` 간선); frame 매핑 `mapped/ambiguous/unmapped`. 모든 분류는 `scopedEdges` 집합 안에서만 정의(R01.1 확인).

## 4. 의미 계약 상태
- Semantic Contract **C1**은 AI·사람 검토용으로 고정되었으나 GT v1은 C1 이전에 작성되었고, 감사(C1_RELATION_AUDIT)가 구현 차이 D-1…D-10을 열거했다. C2는 결정되지 않았다.
- 알려진 구현-계약 차이(감사 시점 6ee7784): 데코레이터(S037), JSX props, 익명 콜백 투명성, TS lib 대상 누락 등. R01.1 확인: PR #63(top-level edges), #64(references), #65(coverage), constructor owner/relations, shorthand references, typed React updates는 `v0.2.0`의 조상이고, 커밋 로그에 데코레이터(`65a1def`), default parameter(`e1ad73d`), call/apply/bind/super(`62035b9`), JSX props JP-0(`91317aa`, `84eafea`)가 있다. P14-B(#29)와 ScriptKind(#26)는 squash로 반영(`cdc3196`, `cef96eb`, 코드·테스트 존재). **이 수정들이 C1 차이를 실제로 해소했는지는 probe 재실행 전까지 UNVERIFIED**.
- 논문에서 관계 의미를 정의할 때는 "C1을 구현했다"가 아니라 "계약 C1을 기준으로 평가하려 했고, 구현과의 차이를 문서화했다"가 사실에 맞다.

## 5. Architecture Health 의미
fan-in/out은 **사용 그래프**의 단위(symbol/file/folder) 간 간선 수, file/folder 수준 `instability = fanOut/(fanIn+fanOut)`, symbol 수준은 instability가 아니라 `symbolOutRatio`(같은 식, 명칭 분리; `architectureMetrics.ts`, R01.1 확인), SCC는 Tarjan. 정책(`default/value/type/withDataflow`)이 어떤 edge를 의존으로 볼지 결정한다.
