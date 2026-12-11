# 02. v0.2.0 제품 아키텍처 (소스 기준)

기준 `v0.2.0` (`ef26a8a`). 파일 경로는 모두 이 태그의 경로다. **이번 감사에서 확인한 범위:** 파일 목록·export 시그니처·`protocol.ts`·캐시 상수·CHANGELOG. 함수 본문 전체를 읽은 것은 아니므로, 논문에 쓰기 전에 해당 모듈의 본문 확인이 필요하다(★).

## 0. R01.1 검증 상태

남은 ★ 표시는 R01.1에서도 본문 확인하지 않은 항목이다.

| 항목 | 상태 |
|---|---|
| Semantic graph model(protocol.ts 타입, 5 edge/6 node) | **VERIFIED**(소스 직접 열람) |
| 분석 요청·캐시 생명주기 | **부분 VERIFIED**: 요청 ID·`cancelAnalysis`·`explicitAnalysis` 억제, 문서 변경/저장 → `invalidateCachesForFiles`, 파일 생성/삭제·tsconfig·소스 watcher, 설정 변경 시 무효화, 결과 캐시 `MAX_ANALYSIS_RESULT_CACHE_ENTRIES=40`(`CodeGraphPanel.ts:48`), `AnalysisSession`+`oldProgram`(`analyze.ts:126-250, 533`), 적응형 SourceFile 용량. **미확인**: 무효화 경로별 정확성·결과 캐시 키 구성 |
| Semantic Zoom 표현 | **VERIFIED**: `SemanticLod = folder/file/symbol/detail`, Auto/Manual, 줌 임계값은 "provisional, not tuned optima"(`semanticZoom.ts`); 폴더는 노드 종류가 아니라 투영 ID `folder:<path>`(`semanticProjection.ts`) |
| Static/Runtime Compare 의미 | **VERIFIED**: `projectObservation`(`graphDebugger/observationProjection.ts`) — `scopedEdges` 집합 안에서 observed / uncertain / staticOnly(=관측 안 됨), `runtime-only`는 `runtime:` 접두 overlay 간선, 비-mapped 관계는 후보 노드 기반 `uncertain`. `mapping.status = mapped/ambiguous/unmapped`(`runtimeObservationTypes.ts`) |
| Extension Host/Webview | **VERIFIED(구조 수준)**: `CodeGraphPanel`↔webview 메시지(`protocol.ts`), 렌더러 2종 공존. 메시지 전수 검토 안 함 |

## 1. 구성도

```mermaid
flowchart LR
  subgraph EH[Extension Host]
    EXT[extension.ts] --> PANEL[panel/CodeGraphPanel.ts]
    PANEL --> AN[analyzer/index.ts: analyzeActiveFile / analyzeWorkspaceActive]
    AN --> AZ[analyzer/analyze.ts: TS Program + TypeChecker]
    AZ --> AD[analyzer/adapters: react vue express nest]
    PANEL --> DEPTH[analyzer/depth.ts: analyzeWorkspaceDepth]
    PANEL --> RT[panel/runtimeDebug.ts + runtime/*: DAP sampling]
    PANEL --> EXP[panel/exportProvenanceHost.ts: Git provenance]
  end
  subgraph WV[Webview React]
    APP[App.tsx] --> SP[shared/semanticProjection + semanticZoom]
    SP --> LAY[shared/canvasLayout]
    LAY --> RTE[shared/edgeRoute, obstacleRoute, routeRefiner]
    RTE --> GL[webgl/scene.ts PixiGraphCanvas - default]
    RTE --> RF[components/CanvasPane.tsx React Flow - fallback]
    APP --> INS[components/Inspector.tsx]
    APP --> GD[GraphDebuggerControls + src/graphDebugger/*]
    APP --> ARCH[src/architecture/*]
    APP --> EXPC[export/exportController + shared/export*]
  end
  PANEL -- "postMessage GraphPayload (shared/protocol.ts)" --> APP
  APP -- "openLocation, observe requests" --> PANEL
```

## 2. Static Analysis
| 항목 | 근거 |
|---|---|
| 진입점 | `src/extension.ts` → `src/panel/CodeGraphPanel.ts` (1873줄) |
| 요청 | `analyzeActiveFile`, `analyzeWorkspaceActive` (`src/analyzer/index.ts:36,54`); 요청 소유/취소 `shared/requestOwnership.ts`, `depth.ts:18 throwIfAnalysisCancelled` |
| Program/TypeChecker | `src/analyzer/analyze.ts:396 analyzeWithWorkspace`, `createProgram` `:345`(활성 파일 단독), `:533`(`oldProgram` 사용)/`:545`. TypeChecker는 Program마다 새로 얻음(공유 안 함, P12-A 결정) |
| Workspace 해석 | tsconfig paths/project references, barrel, dynamic import (P0 evidence A02; ★ v0.2.0 재확인 필요) |
| Framework adapter | `src/analyzer/adapters/{react,vue,express,nest}.ts`, 계약 `adapters/types.ts` |
| Depth 확장 | `depth.ts: collectDepthExpansionFiles, analyzeWorkspaceDepth, mergeTracePayload, pruneGraphToFile`; Depth 2는 P12-B 이후 Program session으로 이전 Program 재사용(P12 문서; ★ 코드 위치 미확인) |
| 캐시 | SourceFile cache: `analyze.ts:42 MAX_DISK_SOURCE_FILE_CACHE_ENTRIES=800`, **적응형** `max(800, ceil(1.1N)+200)`, 상한 `ADAPTIVE_MAX_ENTRIES=4400` (`:46-64`). 결과 캐시·파일 목록 캐시와 설정 `cogic.analysisCache.enabled`는 `CodeGraphPanel.ts:50-75, 889-896`. 활성 파일은 디스크 캐시를 거치지 않음(P0 B02) |
| 무효화 | `CodeGraphPanel.ts:654-775`: 문서 변경/저장, 파일 생성/삭제, 설정 변경, 소스·tsconfig 감시자 → `invalidateCachesForFiles`/`invalidateAndPostWorkspaceFiles` |

## 3. Graph Model → [03_SEMANTIC_MODEL.md](03_SEMANTIC_MODEL.md)

## 4. Visualization
| 항목 | 근거 |
|---|---|
| Host↔Webview | `shared/protocol.ts`(460줄), `GraphPayload {nodes, edges, fileValueUses?}`, 메시지 `openLocation` 등 |
| 레이아웃 | `shared/canvasLayout.ts`, 적응형/로컬 레이아웃(P17-E, P18-C3B) |
| 공유 geometry/라우팅 | `shared/edgeRoute.ts`, `obstacleRoute.ts`, `routeRefiner.ts`, `pathGeometry.ts`, `edgeAnchors.ts`(P18-B/C1/C3) |
| 렌더러 | WebGL 기본 `webview-ui/src/webgl/*`(`scene.ts` 2507줄), React Flow 폴백 `components/CanvasPane.tsx`(6035줄), 컨텍스트 손실 시 폴백(P16-E) |
| Semantic Zoom | `shared/semanticZoom.ts`, `semanticProjection.ts` — Folder/File/Symbol/Detail 4단계, Edge Focus `edgeFocus.ts`, 전환 `layoutTransition.ts` |
| Focus / Multi-Focus | `shared/focusNeighborhood.ts`, `selectionOrder.ts`, 입력 `inspectorSelection.ts` |
| Inspector | `components/Inspector.tsx`(1978줄), `MultiSelectionInspector.tsx`, `inspectorStructure.ts` |
| Source navigation | `openLocation` 메시지(host가 파일·range를 연다) |

## 5. Graph Debugger
| 항목 | 근거 |
|---|---|
| Static reachability / 대표 경로 | `src/graphDebugger/callPathAnalysis.ts`: `analyzeCallReachability`(forward/reverse), `analyzeCallPaths`, 한도 `CallPathLimits {maxRepresentativePaths, maxPathLength, maxSearchSteps}` |
| DAP | `panel/runtimeDebug.ts`(631줄), `runtime/runtimeObservationLifecycle.ts`(427줄) — VS Code Debug API로 중단점·stack·변수 |
| Frame→symbol | `runtime/runtimeObservation.ts: mapRuntimeFrame, buildRuntimeObservation`, 정책 `runtimeObservationPolicy.ts: isRuntimeEndpointCandidate`(function/method, 절대경로, ts/js 확장자) |
| 비교 의미 | `graphDebugger/observationProjection.ts`: Static+Runtime / Static Only / Runtime Only. P23-B에서 Compare 집합을 `scopedEdges`로 통일 |
| 경계 | CHANGELOG: Runtime은 "debugger stops의 샘플"이며 execution trace가 아니다. Static Only = "그 샘플에서 보이지 않음" |
| 불확실/미매핑 | 매핑 실패 frame은 Unmapped, 모호한 frame은 ambiguous로 다룸(P23-07/08 기록; `shared/runtimeObservationTypes.ts`: mapped/ambiguous/unmapped, R01.1 확인) |

## 6. Architecture Health
`src/architecture/architectureMetrics.ts`: `Level = symbol|file|folder`, `POLICIES = default|value|type|withDataflow`, `analyzeLevel/analyzeArchitecture`, Tarjan SCC(`tarjan`), UnitMetrics(fan-in/out, instability), `Scc`. 입력은 **생성된 그래프**(분석 범위)이며 import 그래프가 아니다(P19-A 기록). 시각화 `architectureVisualization.ts`, 탐색기 `architectureExplorer.ts`.

## 7. Export
`shared/exportSnapshot.ts`(`EXPORT_SCHEMA="cogic.export.v2"`, `ExportMode = explorer|static|runtime|compare|architecture`, `buildExportSnapshot`), `exportPortable.ts`, `exportReport.ts`(독립 HTML, strict CSP), `exportProvenance.ts`(`SourceState = verified|unverified|local-only|modified|unavailable`, Git 원격 URL 파싱), `panel/exportProvenanceHost.ts`(VS Code Git extension, 네트워크 없음). SVG/JPG는 `webview-ui/src/export/exportController.ts`; 불변 스냅샷·일관성 검사는 CHANGELOG 0.2.0. 개인정보 보장·한계는 docs/p24 문서가 정본(★ 본문 미정독).

## 8. 제품에서 제거되었거나 채택되지 않은 것
- 제거: Trace 모드, Scaffold Lab(코드 생성), Download 드롭다운, `codegraph.flow.v1` (CHANGELOG "Removed"). **논문 기능 목록에 넣지 않는다.** (P0 문서의 A09 Trace, A12 Scaffold Lab 등은 v0.2.0에 적용되지 않음.)
- 연구 후 불채택: P9 Fit/전체 렌더 실험(07-rejected-optimizations), 2열 클래스 레이아웃·포트 방향 트랙(P18-C3C/D), TypeChecker 공유(그래프 변동, P12-A), 동적 대시 애니메이션 기본 활성(P15에서 `safe` 정적 대시로 변경).
