# PRA-02 — Product Refinement Design

## A. 작업 기준과 판정

| 항목 | 확인 결과 |
|---|---|
| 작업 경로 및 Git 최상위 | `C:\dev\p13\cogic-refinement` |
| 브랜치 | `feat/product-refinement`, 추적 ref `github/main` |
| HEAD | `7d9ec5c4c9a840a5edaf25a073da12535ca91d1f` (`P25-D: 0.2.0 release report and Marketplace install smoke`) |
| 제품 기준 | `package.json`의 v0.2.0, 시작 시 작업 트리 clean |
| 원격 | `github`는 `https://github.com/ppsssj/Cogic.git`, `origin`은 이전 `cogic-p4.bundle`. 로컬 설정으로 확인 |
| PRA-01 증거 | 기준 트리 및 이전 작업 경로의 docs/e2e에서 원본을 찾지 못했다. 이 문서는 사용자 요청서와 현 소스로 확인한 범위를 바탕으로 작성한 PRA-02 설계이며, PRA-01 전수 진단의 재구성본은 별도로 작성하지 않았다. |

Program Comprehension 목적에서 정합성 → 가독성 → 성능 순으로 판단한다. I01과 I12는 실제 표시 의미 결함, I02는 UX 후보, I09는 검증 공백, I04는 환경 차단과 원인 계측 과제다. P24-C2의 캐시 복원 시각 보존은 이미 반영된 결함 수정으로 취급한다. 나머지 후보의 원래 정의와 판정은 PRA-01 원본이 확인되기 전까지 보류한다.

## B–C. PRI-01A / I01 참조 관계

### 선택

| 안 | 장점 | 비용과 판정 |
|---|---|---|
| A. 기존 Reads / Captures + 타입 예외 | 익숙한 레이블과 배치, 최소 변경 | 공통 제목이 읽기·캡처를 암시한다. 혼합 및 미상 문맥에도 예외 설명이 필요하다. |
| B. References + 행마다 문맥 | 관계의 방향과 문맥을 독립적으로 읽을 수 있다. 여러 문맥을 가진 간선도 행과 집계가 하나다. | 기존 문구를 기대하는 하네스와 스크린샷 갱신이 필요하다. **채택.** |
| C. Type References / Value References 분리 | 문맥별 탐색이 빠르다. | 혼합 간선의 중복, 별도 혼합·미상 그룹, 합계 해석 문제가 생긴다. 현재 Inspector의 방향·검색 모델 위에 그룹을 더한다. |

### 확정 표시 계약

선택 노드가 source이면 **References From This Node**, target이면 **Referenced By**. 본문은 항상 원래 방향인 **A references B.**로 표시한다. 자기 간선은 현재 source 우선 규칙에 따라 outgoing 한 행으로 표시한다. 각 행의 문맥 배지는 아래 규칙으로 결정한다. 방향과 문맥은 색에 의존하지 않고 텍스트로 읽을 수 있어야 한다.

| `referenceContexts` | 기본 배지 | 기대 행 수 |
|---|---|---|
| type만 | Type | 1 |
| value만 | Value | 1 |
| type 및 value | Type + Value | 1 |
| unknown만, 빈 배열, 필드 없음 | Unknown context | 1 |
| 알려진 값과 unknown 공존 | 알려진 값의 배지와 보조 설명 `Some reference contexts are unknown.` | 1 |

배지 설명은 각각 `Reference in a type context.`, `Reference in a value context.`, `References in both type and value contexts.`, `No type or value context is available.`로 한다. 순서와 반복 값은 표시를 바꾸지 않는다. `reducer`와 `initializer`는 기존 역할 설명을 유지하고 `Reference role: …`로 구분한다. 그 외 기존 참조 label은 `Analyzer label: …`로 표시한다. edge ID, kind, source/target, analyzer 및 graph merge 출력을 보존한다. 합계는 기존 scope의 간선 ID 기준이다. 동일 endpoint의 별개 ID와 다른 kind는 개별 관계로 유지한다.

| 표면 | 변경 계약 |
|---|---|
| `Inspector.tsx` Selected Node | `selectedNodeEvidence`에 원본 문맥을 전달한다. `getEvidenceHeading`, `describeEdgeReason`, `getEvidenceLabelText` 및 카드 배지를 수정한다. 기존 방향, 검색, hover/focus, source 이동을 유지한다. |
| `AggregatePanel.tsx` | `KIND_MEANING.references`의 `refers to the type`을 `references`로 바꾼다. `edgeById`에서 member ID로 실제 문맥을 찾는다. 단일 관계는 제목 근처에 한 번, 집계는 member마다 표시한다. 서로 다른 Type/Value member를 하나의 혼합 간선처럼 요약하지 않는다. `×N`, 페이징, sibling/overlap, `data-edge-id` 유지. Architecture dependency의 `depends on`과 정책 표시는 유지한다. |
| `MultiSelectionInspector.tsx` | 원본 행과 tooltip에 동일한 문맥 표현을 쓴다. `Relation kind` 필터 값, incoming/outgoing/internal 분류 및 건수 유지. 상세는 기존 AggregatePanel을 재사용한다. |
| Canvas, 툴팁, Export | Canvas의 중립 kind와 edge label, 출처 항목인 HTML의 `Source references`, README의 그래프 관계명은 유지한다. `buildExportSnapshot`의 PortableEdge는 context를 직렬화하지 않으며 HTML/Graph Data는 레거시 Reads/Captures 문구를 쓰지 않는다. 이번 작업은 스키마 확장 없이 기존 HTML·JSON·SVG kind, label, scope, 총계를 보존한다. 내보낸 보고서에서 Type/Value 배지를 제공하는 범위는 별도 과제로 남긴다. |
| Architecture Health | `architectureMetrics.ts`의 정책과 `fileValueUses`, `ArchitectureControls.tsx`의 Type/Value 정책 라벨, `referenced-only` 유지. |

## B–E. PRI-01B / I12 Runtime Compare

`projectObservation`은 snapshot 안의 non-mapped **관계 레코드**마다 `unresolved`를 증가시킨다. 후보는 각 양끝의 후보 노드 조합과 scoped static edges가 만나는 ID 집합이다. 어떤 표본에서 확인된 ID는 후보 집합에서 제거된다. runtime-only는 유효한 mapped source/target 쌍으로 dedup한 overlay다. Compare의 static scope는 start/end에 대한 `graphDebuggerAnalysis.edges`이고 Runtime에서는 전체 현재 그래프를 projection 입력으로 사용한다. 정적 경로 scope, observation 레코드, 화면에 접힌 표시 간선은 각각 단위가 다르다.

| 구역 | 표시 | 정의 및 표시 출처 |
|---|---|---|
| Relation comparison | **Static + Runtime** | `observed.size`. Static relations matched by a stack sample. |
| Relation comparison | **Static Only** | `staticOnly.length`. Static relations with no match or unresolved candidate in these samples. Execution outside the samples is unknown. |
| Relation comparison | **Runtime Only** | `overlay.length`. Unique observed caller–callee pairs classified as runtime-only. |
| Observation uncertainty | **Unresolved observation relations** | `unresolved`. Sampled caller–callee records whose endpoints could not be resolved to a single pair. Repeated records count separately. |
| Observation uncertainty | **Candidate static edges** | `uncertain.size`. Unique static edges in this comparison that could match an unresolved record and have no confirmed match. |

세 비교 수치와 후보 간선은 원본 간선/쌍 단위다. `observed`, `staticOnly`, `uncertain`이 비교 범위의 서로소 정적 ID 분할인지 검증한다. 후보를 비교 섹션에 네 번째 숫자로 반복하지 않는다. 레코드 수와 후보 수의 합계도 제공하지 않는다. `Unresolved observations` 대신 관계 단위를 명시해 frame 수나 snapshot 수로 오인할 여지를 줄인다.

- `GraphDebuggerControls.tsx`의 Compare 요약, 선택 관계 행, legend 및 tooltip에서 위 명칭을 공유한다. Runtime 탭의 `runtime-only observations`도 **Runtime Only**로 정정하고 별도로 stack sample 수를 유지한다. 선택 행의 마지막 fallback을 overlay ID 확인으로 바꾼다. 어느 집합에도 속하지 않는 선택은 비교 상태를 숨기거나 `Outside comparison scope`로 표시한다.
- Graph Debugger Inspector는 `Inspector.tsx`의 전달된 controls를 사용한다. `CanvasPane.tsx`의 표시 간선 색 규칙은 보존한다. 범례는 초록 Static + Runtime, 파랑 Static Only, 보라 점선 Runtime Only, 호박색 Candidate static edge로 맞춘다. 집계 표시 간선은 원본 중 confirmed 우선, 이후 candidate 우선임을 설명한다. 후보 없는 레코드는 별도 overlay가 생기지 않는다. 두 renderer와 export 그림의 색·선 패턴은 실 UI에서 대조한다.
- `App.tsx`의 observation scope/filter와 `buildExportContext`의 수치 원천, `exportSnapshot.ts`의 JSON 키와 수치 계약을 보존한다. `exportReport.ts`의 HTML summary에서 두 구역과 설명을 맞춘다. 기존 HTML의 `frames that could not be mapped`를 relation 기록 정의로 교체한다. Compare 안내문과 limitation 문구도 통일한다. Runtime 보고서에서 Compare 전용 Static Only 및 후보 간선 수를 새로 노출하지 않는다.
- 유효 비교 표본이 없으면 UI에 `No compatible stack samples yet.`를 표시하고 수치는 대시로 처리한다. 호환 상태가 없는 경우 기존 Export의 null observation을 유지한다. 호환 상태가 있으나 표본이 비어 있는 경우 HTML 안내를 같은 방식으로 해석하되 기존 JSON 필드 및 값을 유지한다. 표본이 있으나 관계가 없는 경우와 구분한다.
- `observationForRequest`의 request/session, `compatibleObservation`의 revision/depth/start/end 조건을 유지한다. 취소된 표본은 비교·overlay에 사용하지 않는다. 호환되는 Incomplete에는 `Incomplete`와 사유를 노출하고 수집된 표본만 표시한다. 0 표본이면 Incomplete 상태와 빈 표본 안내를 함께 표시한다.

| 입력 | 기대값 (확정 정적 / Static Only / Runtime Only / unresolved / candidate) |
|---|---|
| 정적 scope e1,e2,e3. 레코드 한 건이 e1,e2 후보 | 0 / 1 / 0 / 1 / 2 |
| e1만 가리키는 미확정 레코드 두 건 | 0 / 2 / 0 / 2 / 1 |
| 첫 사례에 e1 확정 표본 추가 | 1 / 1 / 0 / 1 / 1. 순서를 바꿔도 동일 |
| 후보 없는 unmapped 한 건 | 0 / 3 / 0 / 1 / 0. overlay 없음 |
| 같은 mapped runtime-only 쌍이 여러 표본에 반복 | 0 / 3 / 1 / 0 / 0. 반대 방향은 별개 쌍 |
| 최초 진입, 표본 0, 새 request/session/revision/depth/endpoint | 이전 건수·선택 상태·overlay 제거, 호환 표본 대기. 늦게 도착한 이전 결과 무시 |
| Cancelled / Incomplete | Cancelled는 비교 표본 제외. Incomplete는 이전 scope와 섞이지 않은 해당 표본의 결과 유지 |

`src/test/runtimeObservation.test.ts`의 projection 및 scoped matching 테스트, `runtimeObservationLifecycle.test.ts`의 상태 테스트를 기반으로 위 수치와 overlay ID를 고정한다. UI에서 선택 행과 legend, JSON/HTML의 동일 scope 수치를 교차 비교한다. 현 코드에서 분류 알고리즘 변경을 뒷받침하는 근거는 확인되지 않았다.

## B–E. PRV-01A / I09 Provenance

`GitTracker`와 `collectExportProvenance`가 로컬 VS Code Git API, 열린 문서의 dirty 상태, 파일 mtime을 관찰한다. `sourceStateFor`의 `verified`는 해당 파일의 tracked/clean 상태, 분석 시각 이후 변경에 대한 관찰, 로컬 upstream 정보에 따른 판정이다. 링크 생성은 `buildSourceLink`의 별도 정책을 따른다. 원격 파일 내용 대조와 링크 접근 확인은 계약 밖이다.

### 모든 사례의 전제 assertion

1. 독립 임시 repo, 고정 tsconfig, 고유한 선언과 실제 호출을 가진 작은 fixture를 쓴다. 모든 target마다 디스크에 실재하는 정규화 절대 경로와 예상 소유 repo, repo-relative path, commit, 함수 이름을 기록한다. 미저장 사례도 디스크에는 원본 파일이 있어야 한다.
2. Git tracker가 대상 repo를 관찰하기 시작한 뒤 분석한다. Git 변경을 가한 단계는 실제 API 상태 반영을 확인한 뒤 Export한다. 고정 sleep만으로 변경 관찰을 추정하지 않는다. 자동 분석이나 편집기 전환이 의도치 않게 그래프를 교체했으면 샘플을 무효화한다.
3. 각 분석에서 payload의 대상 **정의 노드와 연결 관계**를 경로/ID로 확인한다. 단순 import 문자열, 참조 placeholder, 폴더 행으로 통과시키지 않는다. 양쪽 root 및 submodule도 같은 검사를 적용한다. 없으면 fixture 실패로 기록하고 상태 assertion은 평가하지 않는다.
4. **Include source provenance**를 켠 Graph Data JSON에서 같은 정의와 관계, `provenance.files`의 정확히 한 파일 항목, 해당 repo 연결, full commit, 파일 state/reason을 확인한다. basename, 전체 상태, `undefined !== "verified"`로 개별 성공을 판정하지 않는다. JSON과 실제 분석 그래프의 portable ID 대응을 확인한다. 링크는 JSON에 직접 저장되지 않으므로 동일 snapshot의 `sourceLinkFor` 결과 또는 HTML에서 노드를 선택한 뒤 렌더된 링크를 검증한다. 기존 하네스의 JSON 파일 행 `x.link` 집계는 링크 검증 증거로 사용하지 않는다.

| 시나리오 | fixture 동작과 기대값 |
|---|---|
| 미저장 편집기 버퍼 | clean-tracked `src/main.ts`를 활성 편집기에서 고유 선언/호출로 변경한다. VS Code test driver로 edit하고 dirty 및 disk hash 동일을 확인한다. 패널과 편집기를 별도 그룹에 열고 실제 버퍼가 포함된 그래프를 생성한 뒤 Export한다. 새 선언/호출이 graph와 JSON에 있고 `modified`, unsaved 사유, 링크 없음. |
| 분석 후 저장 | 미저장 버전이 분석된 것을 확인한 뒤 save, 동일 그래프 revision과 analysisAt에서 Export. dirty buffer가 해제되고 디스크/작업 트리 변경이 관찰된다. `modified`, uncommitted-change 사유, 링크 없음. source save 후 새 그래프가 생기면 동일 그래프 시나리오의 증거로 사용하지 않는다. |
| 분석 후 수정 및 되돌림 | clean baseline은 `verified`. 분석 후 tracked 파일 수정·저장 단계에서 `modified`. Git tracker가 dirty를 실제 관찰한 뒤 파일을 복원하고 같은 그래프를 Export한다. clean 전이가 분석 이후인 경우 `modified`, reverted/committed 사유, 링크 없음. P24의 dirty 상태에서 분석하고 복원하는 변형도 유지한다. |
| HEAD 이동 | 파일 바이트와 기존 graph revision을 유지한 채 empty commit. 새 HEAD를 tracker가 확인한 뒤 이전 그래프를 Export한다. 파일은 `modified`, HEAD 변경 사유, 링크 없음. Export repo 정보는 관찰 시점의 새 commit. |
| 실제 결과 cache hit | clean 분석 t0와 JSON 저장 → 소스 손대지 않고 empty commit 및 fixture 로컬 remote-tracking ref 동기화 → 같은 파일/깊이/옵션으로 명시 Generate. 새 요청의 `cache.lookup=hit`, 해당 요청의 Program 생성 없음, 그래프 적용 및 JSON `identity.analysisAt=t0`, 동일 정의/관계 집합, `modified` 및 HEAD 변경 사유를 동시에 확인한다. hit/요청 상관 증거가 없으면 미검증. 단순 replay/이미 적용된 결과 생략과 구분한다. |
| Multi-root | 서로 다른 커밋과 로컬 upstream을 가진 A/B repo를 한 .code-workspace에 연다. 선택한 분석의 A 진입점이 B 선언을 실제 호출하도록 tsconfig/Depth를 고정한다. 동일 basename을 다른 경로에 두어 파일·repo 혼동을 검출한다. 둘 다 clean이면 각 repo에서 `verified` 및 올바른 repo/commit 링크. B 수정 변형에서는 B만 `modified`. portable ID가 다른 root와 충돌하지 않고 절대 경로가 노출되지 않아야 한다. 현 alias 형식은 관찰해 기록한다. |
| Submodule | 로컬 submodule을 초기화하고 child 파일, gitlink, child HEAD를 확인한다. superproject의 entry가 `vendor/sub/lib.ts`의 고유 함수를 실제 호출하고 graph/export에 definition이 포함되도록 depth/include를 조정한다. child를 Git API가 인식하는 양성 사례는 child repo와 child-relative `lib.ts`, child commit을 요구한다. fixture의 child는 의도적으로 upstream 없는 로컬 remote로 설정해 `unverified`/no-upstream을 기대한다. clean upstream까지 설정하는 대조 사례에서 child 기준 `verified`는 유효하다. API 미인식은 양성 fixture의 환경 차단으로 기록하며 별도 음성 사례에선 superproject 기준 verified/link가 없어야 한다. 파일 누락이나 그래프 미포함은 실패다. |

P24 재사용 범위는 `src/test/exportProvenance.test.ts`, `src/test/exportSnapshot.test.ts`, `e2e/p24c/run.mjs`, `e2e/lib/exportInspector.mjs`의 내보내기 구동과 기존 case setup이다. `P24-C2_RELEASE_GATE.md`에는 실제 cache hit 확인 이력이 있다. PRV에서는 요청 ID와 t0를 추가해 재현성을 높인다. P24의 `states()`는 basename으로 축약하고 일부 case는 행이 없을 때도 성공할 수 있다. 특히 `P-submodule`의 파일 없음 허용을 제거하고 full path/소유 repo/정확한 기대 state로 바꾼다. 미저장 편집과 multi-root는 기존 하네스의 검증 공백이다. 제품 수정 여부는 새 fixture의 결과에 따라 따로 판단한다.

## B–E. PRM-01A / I04 안전한 메모리 계측

기존 v0.2.0 설치본 또는 준비된 동일 빌드를 별도 VS Code 프로필과 작은 고정 TypeScript fixture에서 사용한다. 예를 들어 두 파일, 세 함수, 고정 Depth와 renderer를 사용하고 cold/warm의 초기 상태를 기록한다. Vite workspace는 재실행하지 않는다. 기존 700MB 안전선을 유지한다. 계측 수집은 바이트로 보관하고 기존 안전선의 단위 구현을 확인한다. 구현을 확인할 수 없는 경우 새 실행에서 보수적으로 700 MiB를 적용한다. 시작 또는 단계 전 여유가 안전선 이하이거나 실행 중 도달하면 다음 분석을 시작하지 않고 진행 중 요청에 지원되는 취소를 시도한다. 중단 시각, 마지막 단계와 최저 관측값을 기록한다. 동기 분석 구간에서 취소 반영 지연과 표본 간 급락 가능성이 있으므로 시작부터 여유가 부족하면 환경 차단으로 남긴다.

| 구분 | 수집 설계 / 한계 |
|---|---|
| Extension Host | Process Explorer로 역할과 PID를 확인하고 PID/시작 시각으로 Working Set과 Private Bytes를 샘플링한다. `payload.ready`의 `process.memoryUsage()`는 Node의 rss/heapUsed/heapTotal/external 등을 별도 열에 둔다. 동일 host의 다른 extension과 native 비용이 포함된다. |
| TypeScript Server | VS Code Process Explorer, command line의 tsserver 구분으로 syntax/semantic 서버를 각각 식별한다. PID별 Working Set/Private Bytes. VS Code의 tsserver와 Cogic host 안의 Program을 구분한다. PID가 안정적으로 매핑되지 않으면 역할 미확인으로 기록한다. |
| Webview Renderer | 테스트 프로필과 대상 webview 렌더러 PID를 대조해 OS 두 지표를 채집한다. 선택적으로 별도 실험에서 DevTools JS heap을 수집할 수 있다. Webview가 renderer를 공유하면 패널 단독 사용량은 산출할 수 없다. |
| GPU 프로세스 | `--type=gpu-process` PID의 OS 두 지표. 이는 GPU 지원 프로세스의 시스템 메모리다. VRAM/shared GPU allocation은 별도 카운터를 사용할 수 있을 때만 따로 기록하고 패널 단위 귀속은 미확인으로 둔다. |
| VS Code 전체 | 테스트 인스턴스 루트 PID와 parent PID/생성 시각 기반으로 모든 descendants를 추적한다. Private Bytes 합계는 전용 커밋 합계, Working Set 합계는 공유 페이지 중복 가능성이 있는 합산값으로 표기한다. PID 재사용과 트리 이탈을 기록한다. |
| 시스템 가용 메모리 | Windows Memory/Available Bytes 또는 기존 paging monitor의 같은 의미 카운터를 일관되게 사용한다. VS Code 프로세스 수치와 별개로 기록하며 중단 판단의 기준으로 쓴다. |

외부 PID sampler와 `COGIC_PIPELINE_PROFILE` JSONL의 clock 및 requestId를 맞춘다. 기존 monitor 참고 파일은 `docs/thesis-experiments/tools/exp03-paging-monitor.ps1`이다. PRM에서는 별도 하네스로 재사용 가능성을 검토한다. 아래 단계마다 timestamp, PID/역할, 값, 샘플 간격과 해당 요청을 보관한다. PID 목록 확인과 초기 baseline 이후에는 낮은 부하로 약 1초 간격부터 검토한다. 더 빠른 샘플은 별도 pilot에서 계측 오버헤드를 비교한 뒤 채택한다.

| 단계 | 관측점과 한계 |
|---|---|
| 1. 실행 전 baseline | 시작 전 30초 시스템 가용 메모리. 해당 인스턴스 PID는 미생성으로 기록. |
| 2. workspace 열기 | 폴더 open 및 idle 시각, host/tsserver/renderer/GPU 시작과 안정 구간. workspace 자동 분석이 발생하면 별도 요청으로 기록. |
| 3. 분석 시작 | Generate 및 `request.begin`을 정렬. 클릭 시각과 host 시작을 별도로 기록. |
| 4. Program 생성 및 분석 | `depth.begin`, `analyzer.program.created`의 createProgramMs, `depth.end`로 구간 표시. 기존 로그에는 모든 구간의 heap 고점이 없으며 외부 샘플 최댓값은 관측 하한이다. |
| 5. GraphPayload 전달 | `payload.ready`, `postMessage.call/resolved`, `analysisResult.received` 및 `applied.active.graph`를 정렬. postMessage 성공은 렌더 완료 신호와 구분한다. IPC 복사에 사용된 바이트는 이 로그만으로 분리 불가. |
| 6. Webview 표시 안정화 | 그래프 적용 뒤 정상 renderer 및 동일 revision의 노드·간선 수와 layout이 연속 관측에서 안정된 시각을 기록. 고정 대기만으로 완료 처리를 하지 않는다. |
| 7. cache hit 및 재분석 | 동일 요청 조건에서 실제 `cache.lookup=hit`와 Program 미생성 확인. 별도 controlled miss에서만 Program 생성 경로를 비교. |
| 8. 취소 | 명시적 분석 취소 요청 시각, lifecycle 및 `request.cancelled/dropped`, 늦은 payload 적용 여부 기록. 관측 전 완료되면 취소 경로 미검증. |
| 9. 패널 종료 | 패널 dispose 또는 닫힘, 관련 PID 생존 및 캐시 정리 시점 기록. 남은 프로세스를 강제 종료하지 않는다. |
| 10. 회복 | 동일 fixture에서 닫기 직전, 닫은 후 30초·60초와 idle 구간을 비교한다. 안전 여유가 있을 때만 같은 조건을 반복해 유지량 추세를 확인한다. |

한 번의 일시 피크, idle 뒤 남는 메모리, 반복마다 누적되는 retained memory를 구분한다. allocator, 캐시, 공유 renderer의 영향 때문에 Working Set이 원복되지 않는 한 번의 측정으로 누수를 판정할 수 없다. 안정 구간의 같은 지표가 반복 증가할 때 heap/객체 보유와 역할별 Private Bytes를 후속 조사한다. SourceFile의 24,000,000 문자 예산과 결과 캐시 40개 제한은 각각 논리적 문자 수와 항목 수다. AST/Program/GraphPayload의 실제 바이트 상한으로 해석할 수 없다. 원인 귀속 전에 캐시 제거·축소, Program 재설계, 렌더러 교체를 결정하지 않는다.

## B–E. PRI-01C / I02 PARAM FLOW

`Inspector.tsx`의 `InspectorPanel`과 flow 호출부를 같은 개발 주기에 다루되 I01과 별도 커밋 및 검증 기록을 사용한다. 현재 `PanelChevron`은 `.panelToggleBtn` 안에 있고 제목은 옆 span이다. flow 섹션에 한해 제목, chevron, 빈 클릭 영역을 포함하는 너비의 단일 native button을 사용한다. 기존 `.panelToggleBtn`과 `title="PARAM FLOW"`, 동적 `Expand/Collapse PARAM FLOW` 접근 가능한 이름, `aria-expanded`를 유지하고 기존 제목 span을 버튼 안에 둔다. 가로 접힘에서 축약 표시 `Flow`도 유지한다. 인접 actions는 버튼의 sibling으로 배치한다. multi-selection의 Internal/External Param Flow는 별도 native details 동작을 그대로 사용한다.

제목 텍스트, 빈 공간, chevron 각각 한 번 클릭 시 한 번 전환되어야 한다. Tab 순서에는 헤더 토글 하나만 있고 focus ring과 상태 전환 후 focus가 유지되어야 한다. Enter와 Space는 native click으로 한 번씩 전환되고 Space가 페이지 스크롤을 유발하지 않아야 한다. 헤더 자체의 onClick이나 별도 keydown 토글은 추가하지 않는다. 인접 action을 마우스와 키보드로 호출할 때 action만 실행되고 접힘 상태와 focus가 의도대로 유지되어야 한다. 좁은/넓은 Inspector와 저장된 접힘 상태, 인접 섹션의 기존 동작까지 회귀 확인한다.

## F. v0.2.0 연구 결과 및 Phase D 인계

같은 fixture/entry, depth, renderer, zoom, scope에서 v0.2.0과 결과를 비교한다. analyzer graph의 node ID·kind·파일·range와 edge ID·kind·source·target·label·referenceContexts, 기존 Architecture 정책별 집계, Runtime projection의 각 ID 집합, Export JSON 스키마를 비교한다. set 순서나 실행별 timestamp는 의미와 함께 정규화하고, 관계 누락이나 중복을 숨기지 않도록 ID 유일성도 확인한다. UI 색·명칭·배치를 별도 비교한다. 역사적 결과와 스크린샷은 해당 릴리스와 과거 하네스의 증거로 유지한다.

### 하네스 인계 목록

PRA-01 원본과 해당 Phase D UI 하네스의 정확한 경로는 확인되지 않았다. 아래는 기준 트리에서 관찰한 셀렉터와 실제 변경 예정 표면으로 만든 인계 목록이다. Phase D 담당자는 현재 하네스의 literal·selector·좌표를 이 목록과 대조한다. P25-D 릴리스 스모크와 EXP-02 Phase D의 캐시 해시 대조에는 각각 별도 근거가 있다.

| 변경 | 영향받을 핸들 | 이관 및 확인 |
|---|---|---|
| I01 명칭 | `Reads / Captures From Here`, `reads from or captures`, `Reference type`, `[data-direction]`의 `refers to the type`, Inspector 전체 텍스트/스냅샷 | 방향과 관계 ID를 확인한 뒤 새 표시 문자열을 검증. `e2e/aggregate-inspector/run.mjs`에서 쓰는 `.panel--aggregate`, `.aggregateItem`, `.aggregateEndBtn`, `.cgAggregateBadge--${kind}[data-count]` 및 기존 DOM 데이터의 역할 유지. |
| I01 레이아웃 | 배지로 늘어난 Inspector 행 높이, 스크롤과 페이지 구간 | 이전 클릭 좌표를 재사용하기 전에 현재 DOM bounding box로 재계산. 좁은 Inspector에서 source/focus 버튼과 행 내용 확인. |
| I12 문구와 레이아웃 | `Uncertain observations`, `Uncertain`, `.graphDebuggerSummary` 전체 문자열/텍스트 위치, legend와 HTML 표 행, 첫 진입 시 0을 기대하는 테스트 | 구역/레이블로 조회하고 동일 scope projection과 대조. Runtime Only 행을 고유 overlay ID로 확인. Canvas 좌표는 fit 후 재확인. `button[aria-label="Graph Debugger"]`, `.inspector`, `select[aria-label="Graph depth"]` 등 P25 smoke 진입점 유지. `e2e/p24c/reports.mjs`와 `experiments/p24a/verify-real-reports.mjs`의 HTML 가정도 점검. |
| I02 클릭 영역 | `.panel--flow .panelToggleBtn`, 제목 span의 부모, chevron 좌표, accessible name, header screenshot | 기존 버튼으로 구역을 특정하고 제목/빈 영역/chevron의 좌표는 현재 rect에서 산출. 동적 name과 `aria-expanded`, 포커스, action 분리 검증. |
| PRV 새 fixture | `e2e/p24c/run.mjs`의 active tab/frame, quick input, Export 전후 focus 및 기존 basename 결과 | 텍스트 편집기/패널을 별도 그룹에 놓고 경로·repo 기반으로 검증한다. Phase D 원본 증거와 새 fixture 결과를 동일 파일에 덮어쓰지 않는다. |
| PRM 계측 | 이벤트 요청 ID, 진행/종료 타이밍 | 기존 벤치마크와 별도 결과를 남긴다. 새 PID 표본과 기존 단일 프로세스 heap 지표를 같은 시계열로 잇지 않는다. |

### 검증 층위와 판정

| 층위 | 이번 단계 및 향후 증거 |
|---|---|
| 정적 코드 확인 | 이번 단계 수행. 소스 데이터 흐름, 레이블 소비처, 테스트/하네스 존재와 단언을 검토했다. |
| 단위 테스트 | 후속 실행. context formatter, graph merge·Architecture 불변식, runtime projection·lifecycle, provenance의 사실 분류와 export mapping. |
| 실제 UI 실행 | 후속 실행. v0.2.0 기준과 변경본의 동일 fixture 비교, WebGL 및 React Flow, 좁은 패널/키보드/텍스트/legend와 상태 표시. |
| E2E | 후속 실행. 실제 VS Code 진입 → 분석 → Inspector/Compare/Flow 또는 Export → 그래프·파일·출력 검증. UI 창만 열린 상태는 통과 증거에 포함하지 않는다. |
| 성능 실측 | PRM의 안전 조건에서만 실행. 계측 자료와 중단·미관측 구간을 보존한다. |
| 사람 이해도 평가 | 미실시. 문구의 계약 일치와 제품 동작을 검증하는 단계다. 이해도 및 생산성 향상 주장의 근거는 별도 사람 대상 평가가 필요하다. |

## G. 작업 순서와 독립 롤백

| 순서 | 범위와 예상 파일 | 의존성 및 롤백 |
|---|---|---|
| 1. PRI-01A | Inspector 세 컴포넌트와 문맥 표시 helper, 필요한 배지 스타일 및 사례 검증. §I 참조. | 기존 graph의 원본 필드를 사용한다. UI 패치와 관련 테스트만 되돌릴 수 있다. |
| 2. PRI-01B | `GraphDebuggerControls.tsx`, 필요시 인접 스타일, `App.tsx` Export 안내, `src/shared/exportReport.ts`, `exportSnapshot.ts` limitation 문구 및 runtime/report 테스트. | PRI-01A와 데이터 의존성 없음. projection과 JSON 스키마를 보존해 표시 패치만 독립 롤백 가능. |
| 3. PRI-01C | `Inspector.tsx`의 flow 토글과 `components/Inspector.css`의 flow 전용 스타일, 버튼 동작 검증. | PRI-01A와 파일을 공유하므로 같은 개발 주기에서 별도 diff/커밋. 참조 카드와 독립 롤백 가능. |
| 4. PRV-01A | `e2e/p24c/run.mjs` 및 별도 소형 fixture/driver, 필요시 `e2e/lib/exportInspector.mjs`의 fixture 구동 보완. | 기존 Extension/Export API와 격리 Git fixture 필요. 검증 자산만 롤백 가능. |
| 5. PRM-01A | 후보 경로 `docs/product-refinement/measure-memory.ps1`의 역할별 sampler와 별도 실행 기록. `pipelineProfile.ts`, `CodeGraphPanel.ts`, `analyze.ts`, `App.tsx`의 기존 계측점을 이용한다. | 준비된 VS Code 빌드, 안전 여유, PID 매핑 필요. 위 PRI/PRV에 논리 의존성 없음. sampler와 실험 기록은 제품과 독립. |

이후 I03·I05·I11은 한 고정 소형 fixture에서 같은 탐색 시퀀스로 검증한다. root 설정 및 depth 고정 → 노드 검색/선택 → 관계 상세/원본 이동 → 돌아와 선택과 scope 복원 → 같은 scope Export 순서로 단계별 ID, 보이는 상태와 증거를 저장한다. 세 ID에 이 탐색 경로의 개별 실패를 귀속하는 판정은 PRA-01의 원래 후보 정의와 대조한 뒤 확정한다.

## H. 실행 환경 및 미확인 사항

이번 작업은 문서와 코드 정적 확인으로 한정했다. 패키지 설치, 빌드, VS Code UI/E2E 실행, Vite 실행·재분석, 프로세스 종료, Phase E 실행은 하지 않았다. 기타 worktree 및 브랜치 변경, 병합, 커밋, PR 생성도 하지 않았다. 따라서 UI 반응, 두 renderer의 legend 대응, 실제 fixture 결과, 기기의 메모리 여유와 장기 회복은 설계 기대값으로 남는다. PRA-01 원본과 Phase D UI 하네스의 정확한 버전 및 좌표도 미확인이다.

## I. PRI-01A 세부 구현 계획

1. `src/test/p19a2Foundation.test.ts`의 `target.ts`에 있는 `Model`과 `main.ts`의 `use`, `typeOnly`, `valueOnly` fixture를 재사용한다. `Model`에서 incoming 관계 3개가 각각 Type + Value, Type, Value로 표시되어야 한다. 별도 Inspector 테스트 payload에 legacy context 누락, 명시적 unknown, 중복 token, 혼합+unknown, 자기 참조, 같은 endpoint의 별도 relation ID를 넣는다.
2. Webview 전용 문맥 formatter 한 곳을 두고 `GraphEdge["referenceContexts"]`만 받아 배지와 설명을 계산한다. 표시 순서는 Type→Value로 고정하고 label의 reducer/initializer와 분리한다. Analyzer, protocol, `src/shared/graphMerge.ts`, `architectureMetrics.ts`에 로직을 추가하지 않는다.
3. `Inspector.tsx`의 `selectedNodeEvidence` 매핑과 `getEvidenceHeading`/ `describeEdgeReason`/ `getEvidenceLabelText`를 좁게 바꾼다. 감싸는 패널 토글이나 flow에는 손대지 않는다. A→B를 A에서 outgoing, B에서 incoming으로 볼 때 같은 edge ID·문맥과 올바른 counterpart/actions가 나타나는지 확인한다. 혼합은 양쪽에서 각 한 행이며 `all`에서도 문맥 확장으로 추가 행이 생기지 않아야 한다.
4. `MultiSelectionInspector.tsx`의 목록과 `AggregatePanel.tsx`의 상세에 같은 formatter를 적용한다. 집계에 Type member 하나와 Value member 하나를 주면 `×2`와 두 member의 서로 다른 배지를 기대한다. 혼합 member 하나의 행도 하나다. lookup에 원본 member가 빠진 데이터에서는 Unknown context로 표시한다. 각 행의 기존 hover/preview, source 열기와 focus ID를 대조한다.
5. 제한된 fixture에서 기준과 수정본의 graph 및 export snapshot을 대조하고 기존 Architecture 테스트를 확인한다. UI에서는 Type, Value, Type + Value, Unknown context 각각을 좁은 Inspector와 양쪽 방향에서 확인한다. Canvas/Export에는 generic references와 원래 label이 유지되어야 한다. 종료 조건은 관계 집합과 정책 수치 일치, 문구·접근 가능한 텍스트 확인, 기존 selector 영향 인계 완료다.
