# F1 근거 지도 (v0.2.0 `ef26a8a`)
상태: V = `02_PRODUCT_ARCHITECTURE.md`에서 파일·시그니처 확인(R01/R01.1), C = 개념적 묶음, L = 이번 R06-A의 라이브 실행에서 동작 관찰. 함수 본문 전체를 읽지 않았다 — "구현 방식" 단정에는 쓰지 않는다.
| 도식 요소 | 모듈/경로 | 상태 |
|---|---|---|
| Extension Host ↔ Webview 메시지 | `src/panel/CodeGraphPanel.ts`, `src/shared/protocol.ts` | V; L(Generate→그래프, openLocation) |
| Static analysis / TS Program·TypeChecker | `src/analyzer/index.ts`, `depth.ts`, `analyze.ts` | V |
| Framework adapters | `src/analyzer/adapters/{react,vue,express,nest}.ts` | V |
| Analysis caches | `analyze.ts`(SourceFile cache), 결과·파일목록 캐시(`CodeGraphPanel`) | V(부분) |
| GraphPayload | `src/shared/protocol.ts` | V |
| Semantic projection + Zoom | `src/shared/semanticProjection.ts`, `semanticZoom.ts` | V; R4 불변식; L(레벨 전환) |
| Layout / routing | `shared/canvasLayout.ts`, `edgeRoute.ts` 외 | V(파일 수준) |
| Renderer | `webview-ui/src/webgl/*`(기본), `components/CanvasPane.tsx`(폴백) | V; L(WebGL 사용 관찰) |
| Inspector | `webview-ui/src/components/Inspector.tsx` | V; L |
| Graph Debugger | `src/graphDebugger/callPathAnalysis.ts`, `observationProjection.ts`, `webview-ui/.../GraphDebuggerControls.tsx` | V; L |
| Runtime observation / DAP | `src/panel/runtimeDebug.ts`, `src/runtime/*` | V(파일 수준); L(실제 Node DAP 세션) |
| Architecture Health | `src/architecture/architectureMetrics.ts` | V; L(패널 열림) |
| Export | `src/shared/exportSnapshot.ts`, `exportReport.ts`, `src/panel/exportProvenanceHost.ts` | V; 라이브 Export는 이번에 미수행(P25 자료 재사용) |
미확인으로 도식화하지 않은 것: 캐시 무효화 세부 흐름, 렌더러 선택 규칙의 분기, Export 내부 단계.
