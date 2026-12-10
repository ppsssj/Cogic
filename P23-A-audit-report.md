# P23-A 독립 사전 릴리스 감사

> **2026-12-08 추가 감사:** 아래의 최초 중간 기록은 보존했다. 최종 판정과 후속 검토 결과는 파일 끝의 「추가 감사 및 최종 판정」이 우선한다.

감사 기준: `8cb6ae46c5712f79c21a641c97808144372cc625` → `5a566f3ab21391d1dc38079beef27de18dfc5e1c`, 브랜치 `feat/p22-unified-graph-debugger`. 시작 시 작업 트리는 깨끗했다. 이 보고서는 완료된 전체 감사가 아니다. 아래의 미검토 범위를 완료하기 전 Feature Freeze 승인을 권고하지 않는다. 제품 코드 변경이나 테스트 실행은 하지 않았다. 판단은 소스 추적과 명시된 기존 CI 로그에 근거한다.

## Confirmed defect

### P23-01 — High: 중단점 재사용 조건 누락
- 위치: `src/runtime/runtimeObservationLifecycle.ts:63`, `:208`–`:215`.
- 조건: 시작/종료 실행 위치의 같은 파일·줄에 비활성, 조건부, hit-count, logpoint 또는 다른 열 위치의 사용자 SourceBreakpoint가 존재한다.
- 기대/실제: 관측에 필요한 무조건 중단이 보장되어야 하나, 구현은 파일과 줄만 비교해 그 중단점을 재사용하고 별도 중단점을 만들지 않는다. 해당 중단점이 실행을 중단하지 않거나 조건이 충족되지 않으면 관측은 시작/완료되지 않는다. 동일 줄의 다른 열도 구별하지 않는다.
- 영향: Runtime 관측이 Waiting for Start에 머물거나 End 도달 후 완료되지 않을 수 있다. 기존 사용자 중단점 자체는 삭제하지 않는다.
- 근거/재현: 코드 경로로 확인, 실제 DAP 재현은 미실시. `src/test/runtimeObservationLifecycle.test.ts:217`의 사용자 중단점은 중간 지점이며 `:235`–`:236`은 양 endpoint가 소유됨을 확인한다. 따라서 endpoint의 기존 중단점 재사용은 검증하지 않는다.
- 최소 방향: 안전하게 재사용 가능한 활성 무조건 중단점 및 열 정책을 명확히 판정하고, 충돌 시 사용자에게 설명하거나 독립적인 관측 수단을 마련한다. 사용자 중단점을 수정·삭제하지 않는다.
- Feature Freeze 차단: 예.

### P23-02 — High: Compare 분류의 정적 범위 불일치
- 위치: `src/runtime/runtimeObservation.ts:106`–`:155`, `src/graphDebugger/observationProjection.ts:51`–`:64`, `webview-ui/src/App.tsx:1542`–`:1575`, `webview-ui/src/components/GraphDebuggerControls.tsx:105` 부근.
- 조건: Start와 End 사이 경로 외의 정적 호출이 관측 스택에 들어간다. 예: 외부 호출자 → Start 또는 End에 이르지 않는 분기.
- 기대/실제: 비교 분류는 동일한 분석 집합을 기준으로 해야 한다. `staticOnly`는 Start→End 경로의 `scopedEdges`만 대상으로 하지만 `observed`는 전체 graph에서 매칭한 `staticEdgeIds`를 무조건 추가한다. 결과적으로 경로 밖 관계가 Static + Runtime 수치와 시각화에 포함된다. 전체 graph에 정적 관계가 있는 경로 밖 호출을 runtime-only로 보지도 않는다.
- 영향: 서로 다른 모집단의 합계와 색상이 비교 결과를 오도한다. 범위 밖 호출은 유용한 관측일 수 있으나 현재 UI에서 범위 차이를 설명하지 않는다.
- 근거/재현: 코드상 확인, UI 재현 미실시. `src/test/runtimeObservation.test.ts:126`은 `payload.edges` 전체를 scopedEdges로 넘겨 이 차이를 검증하지 않는다.
- 최소 방향: 비교 기준을 명시하고 모든 분류에 동일한 edge 집합을 적용하거나 범위 밖 관측을 별도 명시한다. 경계 밖 관계를 포함한 assertion을 추가한다.
- Feature Freeze 차단: 예.

### P23-03 — Medium: Runtime endpoint UI와 실제 실행 조건 불일치
- 위치: `webview-ui/src/App.tsx:1558`–`:1564`, `webview-ui/src/components/GraphDebuggerControls.tsx:52`, `src/runtime/runtimeObservationLifecycle.ts:70`–`:78`.
- 조건: Runtime에서 class, 외부 심볼, 실행 본문이 없는 함수 또는 지원하지 않는 파일의 심볼을 선택한다.
- 기대/실제: 선택 정책은 실제 관측 가능성을 반영해야 한다. UI는 file/interface 외의 노드를 선택할 수 있게 하지만 host는 function/method, 절대 경로, 특정 확장자 및 실행 가능한 소스 위치를 요구한다. 선택 후 Observe에서만 오류가 나온다.
- 영향: 유효한 후보로 보이는 심볼을 선택하고도 관측을 시작할 수 없다.
- 근거/재현: 코드상 확인, UI 재현 미실시. 본문과 현재 파일 상태에 의존하는 조건은 사전 UI 판정만으로 완전히 결정할 수 없다.
- 최소 방향: 모드별 후보 정책을 정렬하고 소스 검증이 필요한 경우 선택 시점 또는 실행 전 명확한 사유를 표시한다.
- Feature Freeze 차단: 예, Runtime 선택 계약을 릴리스 필수로 본다면.

## Potential risk

### P23-04 — Medium: 스냅샷 누적에 따른 전송·투영 비용
- 위치: `src/runtime/runtimeObservationLifecycle.ts:56`, `:311`, `:336`–`:356`; `src/panel/CodeGraphPanel.ts:351`; `src/graphDebugger/observationProjection.ts:31`.
- 조건: 관측 중 다수의 step 또는 breakpoint stop이 발생한다.
- 기대/실제: 매 stop마다 전체 snapshot 배열을 복사해 전체 state를 webview에 전송하며 projection은 전체 누적 snapshot을 다시 순회한다. 총 데이터 처리량은 누적 샘플 수에 대해 이차적으로 증가한다. 각 stop에서 frame별 전체 graph 탐색 및 전체 edge 인덱스 재구성도 수행한다. 1,000개 제한은 상한이지 응답성 보장은 아니다.
- 영향: 큰 그래프 또는 긴 관측에서 UI 지연과 메모리/전송 부담 가능성.
- 근거/재현: 복잡도 분석, 성능 측정 미실시. 과도한 실제 지연이라고 확정하지 않는다.
- 최소 방향: 대표 그래프와 수백 sample에서 전송량 및 지연 측정 후 증분 전송/투영과 인덱스 재사용을 검토한다.
- Feature Freeze 차단: 측정 결과에 따라 결정.

## Test gap

### P23-05 — Medium: React Flow 실패의 원인 미확정
- 위치: `e2e/webgl-compare/run.mjs:376`–`:400`, `:494`–`:546`; CI run `47993469005`.
- 조건: Fit/pan 후 접힌 그룹이 남았으나 탐색기가 클릭 가능한 헤더를 찾지 못한다.
- 기대/실제: 제품의 접근 불가와 테스트 탐색 실패를 구분해야 한다. React Flow harness는 각 헤더의 중앙점 하나에 대해서만 `elementFromPoint`를 검사하고, 전체 그룹 경계에 기반한 pan 탐색 실패를 'headers remain occluded'로 보고한다. WebGL 측은 여러 수평 위치를 시도한다. 중앙이 가려져도 헤더의 다른 부분은 클릭 가능할 수 있다.
- 영향: 이 실패만으로 제품 결함을 확정할 수도, 단순 환경 실패로 무시할 수도 없다. 후속 lifecycle/parity 검증에 대한 증거가 부족하다.
- 근거/재현: 실패 로그의 `findClippedGroup` → `expandAll` 스택과 harness 확인. 당시 좌표별 hit-test 및 스크린샷은 이 감사에서 확보하지 않았다.
- 최소 방향: 실패 artifact의 화면 및 각 헤더의 여러 지점 hit-test를 기록해 실제 사용자 클릭 가능성과 pan 결과를 판정하고 해당 시나리오를 재검증한다.
- Feature Freeze 차단: React Flow 지원 범위에 대한 미해결 검증으로서 예.

### P23-06 — Medium: 실제 UI 카메라와 stale 경계 검증 부족
- 위치: `src/test/runtimeObservation.test.ts:134`–`:153`, `webview-ui/src/App.tsx:1437`–`:1446`, `:1570`–`:1579`.
- 조건: 그래프 재생성, 같은 frame 재선택, Follow off 상태에서 Return 후 사용자 선택 및 renderer 전환.
- 기대/실제: helper assertion은 문자열 조건과 토큰 호환성만 확인하고 실제 카메라 이동과 비동기 효과 순서를 검증하지 않는다. UUID는 graph 객체가 바뀔 때 새 revision을 발행하고 host 측 graph 변경도 invalidate하므로 현재 증거만으로 UUID 자체를 결함으로 판단하지 않는다.
- 영향: 사용자 선택 독립성 및 비동기 경계 회귀가 helper 테스트를 통과할 수 있다.
- 재현: 미실시. 최소 방향: 실제 두 renderer에서 Follow off/on, Return, 수동 이동, 새 frame과 graph 교체를 검증한다.
- Feature Freeze 차단: 관련 UI 동작의 필수 검증 완료 여부에 따름.

## Accepted limitation / 확인 사항

- Runtime은 실행 전체 trace가 아닌 DAP 정지 시점의 스택 샘플이며, UI가 이를 명시한다. 전체 실행 경로를 추론하지 않는 것은 의도된 제한이다.
- Trace 토글은 제거되고 `webview-ui/src/App.tsx:633`의 `traceMode`는 false로 고정되어 있다. 잔여 분석/렌더링 분기는 광범위하나, 이 확인만으로 일반 분석 회귀를 확정할 수 없다. 모든 메시지 경로에 대한 도달성 검증은 미완료다.
- `Topbar.css:28`은 reduced motion 환경에서 애니메이션 로고로 바꾸지 않는다. 테마와 레이아웃의 실제 시각 검증은 미실시다.

## CI와 증거

- `47993469005`: React Flow, Graph Debugger, depth 3, runtime smoke 환경에서 `collapsed group headers remain occluded`로 실패. 위 P23-05 참조.
- `47993456546`: 후보 SHA의 P22 DAP Canvas 성공. `.github/workflows/p22-dap-canvas.yml`과 `e2e/webgl-compare/run.mjs:4750`–`:4830` 기준 단일 JS fixture에서 Start/End, 한 중간 스택 관계, WebGL 표시, Compare count, React Flow 전환 후 해당 edge 표시 및 완료를 확인한다. disabled/conditional/logpoint, 범위 밖 관측, 대량 sample, 모든 lifecycle을 보장하지 않는다.
- `47993475065`: 후보 SHA의 Review VSIX 패키지 및 검증 성공. 패키지 생성과 checksum 기록을 확인하며 DAP 또는 렌더러 E2E의 대체 증거가 아니다.
- 위 CI는 GitHub Actions 로그와 로컬 workflow/harness를 읽어 확인했다. 로컬 테스트, 장시간 soak, 전체 E2E 재실행은 수행하지 않았다.

## 검토 범위와 남은 작업

실질 추적: `src/runtime/runtimeObservationLifecycle.ts`, `src/runtime/runtimeObservation.ts`, `src/runtime/runtimeSourceLocation.ts`, `src/graphDebugger/observationProjection.ts`, `src/graphDebugger/endpointPicking.ts`, `src/graphDebugger/interaction.ts`, `src/panel/runtimeDebug.ts` 변경부, `src/panel/CodeGraphPanel.ts` 변경부, `webview-ui/src/App.tsx` 관련 부분, `webview-ui/src/components/GraphDebuggerControls.tsx` 변경부, `src/test/runtimeObservation.test.ts`, `src/test/runtimeObservationLifecycle.test.ts` 관련 assertion, `e2e/webgl-compare/run.mjs` 위 CI 관련 부분, `.github/workflows/p22-dap-canvas.yml`, 기존 `.github/workflows/review-vsix.yml`, README 및 Topbar 변경 일부.

미완료: 45개 변경 파일 전체의 줄 단위 감사와 호출 관계 완결; Static 분석 알고리즘 전체 및 alias; host 요청 취소/경합의 전체 상태 전이; 실제 breakpoint 충돌 재현; renderer hit-test, focus, semantic zoom, 가상화와 export 전수 검토; Architecture Health 및 일반 탐색 회귀; Trace 잔여 메시지 도달성; 테마/접근성/레이아웃 실측; 모든 workflow와 assertion 검토; 연구 문서 및 README 전체 정합성; 실패 CI artifact 검증. 따라서 전체 독립 감사 완료를 주장하지 않는다.

## 기준점 대비 전체 변경 파일 목록

- `M	.github/workflows/p20g-remote-validation.yml`
- `A	.github/workflows/p21a-a1-a2-validation.yml`
- `A	.github/workflows/p21a-a3-resource-stability.yml`
- `A	.github/workflows/p22-dap-canvas.yml`
- `A	.github/workflows/p22d2-runtime-observation.yml`
- `M	README.md`
- `A	assets/cogic-loader-white.svg`
- `A	assets/cogic-loader.svg`
- `A	docs/p22/P22-A-focused-architecture-audit.md`
- `A	e2e/p22-runtime-observation/fixture.cjs`
- `A	e2e/unified-toolbar.mjs`
- `M	e2e/webgl-compare/run.mjs`
- `M	scripts/run-vscode-tests.mjs`
- `M	src/graphDebugger/callPathAnalysis.ts`
- `M	src/graphDebugger/callPathVisualization.ts`
- `A	src/graphDebugger/endpointPicking.ts`
- `A	src/graphDebugger/interaction.ts`
- `A	src/graphDebugger/observationProjection.ts`
- `M	src/panel/CodeGraphPanel.ts`
- `M	src/panel/runtimeDebug.ts`
- `A	src/runtime/runtimeObservation.ts`
- `A	src/runtime/runtimeObservationLifecycle.ts`
- `A	src/runtime/runtimeSourceLocation.ts`
- `M	src/shared/protocol.ts`
- `A	src/shared/runtimeObservationTypes.ts`
- `M	src/test/callPathAnalysis.test.ts`
- `M	src/test/callPathVisualization.test.ts`
- `A	src/test/endpointPicking.test.ts`
- `A	src/test/runtimeObservation.test.ts`
- `A	src/test/runtimeObservationLifecycle.test.ts`
- `M	src/webview/html.ts`
- `M	webview-ui/src/App.tsx`
- `M	webview-ui/src/components/CanvasPane.css`
- `M	webview-ui/src/components/CanvasPane.tsx`
- `M	webview-ui/src/components/GraphDebuggerControls.css`
- `M	webview-ui/src/components/GraphDebuggerControls.tsx`
- `M	webview-ui/src/components/Inspector.tsx`
- `M	webview-ui/src/components/Topbar.css`
- `M	webview-ui/src/components/Topbar.tsx`
- `M	webview-ui/src/lib/vscode.ts`
- `M	webview-ui/src/styles/common.css`
- `M	webview-ui/src/styles/responsive.css`
- `M	webview-ui/src/webgl/PixiGraphCanvas.tsx`
- `M	webview-ui/src/webgl/scene.ts`
- `M	webview-ui/src/webgl/webgl.css`

## 추가 감사 및 최종 판정 — 2026-12-08

이후 제품 변경 없이 남은 변경 diff, 관련 소스와 assertion, 지정 실패 CI의 실제 artifact를 검토했다. Feature Freeze는 **보류**한다. P23-01, 02 외에도 아래 P23-07과 P23-08을 차단 결함으로 확인했다. P23-03에서 오류가 보인다고 적은 내용은 P23-08에 의해 정정한다. 이 판정은 후보 SHA에 한정하며, 모든 가능한 환경에서의 무결성이나 성능을 보증하지 않는다.

### Confirmed defect

#### P23-07 — High: 외부 중복 심볼을 Runtime과 Static이 다르게 정규화
- 위치: `src/graphDebugger/callPathAnalysis.ts:139`–`:143`, `src/shared/semanticProjection.ts:70`–`:86`, `src/runtime/runtimeObservation.ts:105`–`:116`, `:136`–`:155`.
- 조건: 서로 다른 파일의 선언을 분석해 같은 선언이 `external`과 실제 function/method 노드로 공존하고, 정적 호출 edge가 external ID를 가리킨다.
- 기대/실제: 같은 선언으로 증명된 외부 ID를 두 분석 모두 같은 선언으로 취급해야 한다. Static은 alias를 해석하지만 Runtime은 원본 edge의 source/target을 색인하고 frame은 실제 선언 노드에 매핑하므로 동일 관계의 정적 edge를 찾지 못한다.
- 영향: 실제 존재하고 관측된 호출이 Runtime Only로 표시되는 동시에 원래 관계는 Static Only로 남을 수 있다. 파일 간 호출 비교의 핵심 의미가 틀린다.
- 근거/재현: 로컬 기존 컴파일 모듈을 이용한 단일 순수 함수 재현에서 Static은 `reachable: true`, `edgeIds: ["a-b"]`였고 동일 프레임 쌍은 `classification: "runtime-only"`, `staticEdgeIds: []`였다. 재현 입력은 `/a`의 함수에서 `/b`의 `external:/b:0`으로 호출하고 `/b`의 실제 `function:/b:0` 선언을 함께 포함했다. 실제 DAP 및 화면 재현은 수행하지 않았다.
- 최소 수정 방향: 동일한 검증된 `resolveExternalDuplicates` alias로 edge 양 끝과 frame 매핑을 정규화하되 원본 edge ID를 유지하고, 파일 간 단위/실제 DAP 회귀 검증을 추가한다.
- Feature Freeze 차단: 예.

#### P23-08 — High: 관측 시작 오류가 Runtime UI에서 숨겨짐
- 위치: `src/runtime/runtimeObservationLifecycle.ts:190`–`:206`, `:253`–`:255`, `:294`–`:301`; `webview-ui/src/App.tsx:1572`, `:2469`; `webview-ui/src/components/GraphDebuggerControls.tsx:86`; `e2e/unified-toolbar.mjs:81` 부근.
- 조건: 활성 debug session에서 endpoint 소스가 없거나 실행 가능한 위치가 없고, 또는 breakpoint 등록이 실패한다.
- 기대/실제: 오류와 사유를 사용자에게 보여야 한다. `setError`는 session ID가 없는 상태를 내보내고, webview는 활성 session ID와 다르다는 이유로 이를 null로 바꾸어 `Ready`를 표시한다. 최초 P23-03의 '실행에서만 오류가 나온다'는 표현은 host 내부 상태에 대한 것이며, 사용자에게 오류가 보인다는 뜻으로 읽어서는 안 된다.
- 영향: Observe 클릭이 아무 반응이 없는 것처럼 보이고 잘못된 endpoint를 고치기 어렵다.
- 근거/재현: 코드 경로 확인, UI 실재현 미실시. toolbar fixture는 `sessionId: "s"`를 인위적으로 넣어 오류 표시를 검증하므로 실제 host의 session 없는 Error 상태를 놓친다.
- 최소 수정 방향: 관측 요청/세션 식별자를 오류에도 보존하고 stale 응답을 구분해 표시한다. host가 실제로 생성한 Error payload를 쓰는 UI assertion을 추가한다.
- Feature Freeze 차단: 예.

### Potential risk

#### P23-09 — Medium: 다중 스레드 DAP stop의 스레드 및 stop ID 결합
- 위치: `src/panel/runtimeDebug.ts:247`–`:269`, `:388`–`:400`, `:437`–`:444`; `src/runtime/runtimeObservationLifecycle.ts:305`–`:310`.
- 조건: 다른 스레드가 정지했으나 VS Code의 activeStackItem이 이전 스레드를 가리키거나, 짧은 간격으로 여러 스레드가 stop한다.
- 기대/실제: stop을 일으킨 스레드의 stack을 해당 stop ID와 결합해야 한다. stop 정보는 session당 하나이며 stackTrace는 stopped thread보다 activeStackItem thread를 우선한다. lifecycle은 thread 일치 여부 검사 전에 stop ID를 소비한다.
- 영향: 잘못된 thread의 스택을 그 stop의 증거로 사용하거나 관측 대상 thread의 stop을 놓칠 수 있다.
- 근거/재현: 코드상 가능한 경합이며 실제 다중 스레드 어댑터 재현 및 VS Code 이벤트 순서 검증은 미실시. 단일 Node fixture 결과를 일반화할 수 없다.
- 최소 수정 방향: stop event별 thread ID를 결합하고 stop에서 유발한 stackTrace에는 그 ID를 우선한다. 다른 thread의 결과로 대상 stop을 소비하지 않도록 테스트한다.
- Feature Freeze 차단: 다중 스레드 디버깅 지원이 릴리스 계약이면 재현·해결 전 차단; 그 외 명시된 제한 결정 필요.

### Test gap / 문서 정합성

#### P23-10 — Medium: 후보 SHA CI의 실제 검증 범위
- 위치: `.github/workflows/p20g-remote-validation.yml`, `.github/workflows/p22-dap-canvas.yml:3`–`:5`, `.github/workflows/p22d2-runtime-observation.yml:3`–`:12`, `:52`–`:56`, `src/test/runtimeObservationLifecycle.test.ts:270`.
- 조건/차이: 후보 SHA에 연결된 실행 목록은 Review VSIX 성공, P22 DAP Canvas 성공, P20-G React Flow 실패의 세 개뿐이다. P20-G에서 전체 Extension Host suite, WebGL scenario 및 성능 측정은 해당 실행 입력으로 건너뛰었다. P22-D.2 workflow는 해당 SHA에서 실행된 기록이 없으며 설령 실행해도 환경 변수 때문에 종료 전 Incomplete, 같은 endpoint, 반복 취소 테스트를 건너뛴다. 두 P22 push workflow의 경로 필터는 관련 모든 shared/UI 파일 변경을 포괄하지 않는다.
- 영향: 개별 PASS를 전체 후보의 통합·자원 안정성 검증으로 해석하면 false confidence가 생긴다.
- 근거: `gh run list --commit 5a566f...` 및 실행 상세, workflow/테스트 분기. 새 CI를 실행하지 않았다.
- 최소 방향: 수정된 후보에 필요한 선택된 검증을 명시적으로 실행하고, 축약 실행과 생략 케이스를 결과에 표시한다. 변경 감지 범위와 수동 실행 정책을 맞춘다.
- Feature Freeze 차단: 필수 시나리오 검증 완료 전 예.

#### P23-11 — Low: README Runtime 사용 설명이 현재 Inspector 진입 경로를 생략
- 위치: `README.md:118`–`:126`, `webview-ui/src/components/Inspector.tsx:1514`, `:1561`–`:1568`.
- 조건/차이: 문서는 디버그가 pause되면 Inspector가 frame/variables를 보여준다고 설명하지만, 해당 runtime section은 이제 Graph Debugger의 Runtime 모드에서만 렌더링된다. 별도 Graph Debugger/Runtime 선택 안내가 없다.
- 영향: 기존 사용자가 pause 후 일반 Inspector에서 변수를 찾지 못한다. README의 이미지도 이전 흐름을 묘사한다.
- 근거/재현: 조건부 렌더링 및 README 확인, 스크린샷의 최신 여부는 실제 동작으로 재검증하지 않았다.
- 최소 방향: Graph Debugger → Runtime 진입과 Follow 선택, 샘플의 범위를 문서화하고 이미지 정합성을 확인한다.
- Feature Freeze 차단: 문서 릴리스 기준에 따름; 기능 차단 결함은 아님.

### P23-05 React Flow 실패 artifact 추가 판정

실패 run artifact의 `p20g-reactflow/result.json`, `p20ad-error.png` 및 harness를 확인했다. 실패 지점 `run.mjs:4943`은 첫 `expandAll`이 아니라 Runtime smoke 후 원래 파일로 돌아온 **두 번째** `expandAll`이다. 당시 `renderer=reactflow`, Semantic Zoom은 Auto/File, zoom 약 0.220, 분석 노드 7개 중 표시 노드 2개, `displayCollapsedFiles=1`, `explicitCollapsedFiles=[]`였다. 화면에도 매우 작게 축소된 파일/폴더가 보인다. Harness는 매 확장 뒤 Fit을 실행하고, React Flow는 고정 Symbol View 선택이 비활성화되어 있다. 따라서 자동 File LOD가 만들어 낸 접힘과 harness의 모든 그룹 확장 목표가 충돌할 가능성이 이전보다 구체적이다. 그러나 artifact에 각 헤더의 실제 hit-test, 좌표와 클릭 후 상태가 없어 특정 헤더가 제품에서 전혀 조작 불가능했는지 입증하지 못한다. **Harness와 Semantic Zoom 상호작용이 유력한 검증 문제이지만, 제품 결함 배제 또는 단정은 불가**로 유지한다. 실제 동일 조건에서 zoom-in 후 헤더 다점 hit-test와 확장 상태를 수집해야 한다.

### 추가로 확인한 경로와 한계

- Static: forward/reverse는 현재 GraphPayload에서 calls/constructs만 순회하며 JSX calls를 제외한다. pair 분석은 forward/reverse 교집합, 순환 분석 및 제한된 대표 경로를 사용한다. alias 정책은 Static 자체에서 일관되나 P23-07의 Runtime join은 다르다. 현재 Depth는 별도 hop 제한이 아니라 분석에 전달된 graph의 범위를 표시한다.
- 요청과 리소스: active 결과는 sequence와 사용자 요청 소유권으로, expand는 generation으로 stale 결과를 거른다. Runtime 시작 중 취소는 revision 검사를 거치며 완료·취소 시 소유 breakpoint와 watcher를 해제한다. 다만 P23-09의 다중 thread 순서 및 비동기 경계 전체를 실제 DAP에서 검증한 것은 아니다. UUID는 graph 객체 교체마다 새로운 scope를 만들고 host도 graph/depth/root 변경 시 invalidate한다. 현재 증거로 UUID 자체를 결함으로 분류하지 않는다.
- 모드/선택/카메라: Architecture와 Graph Debugger는 상호 배타적으로 전환된다. Runtime Follow는 기본 off이며 Return은 frame key와 별도 token을 사용한다. Graph Debugger 밖 기존 Runtime 카메라 동작은 유지된다. 실제 사용자의 수동 pan과 renderer 교체에 대한 완전한 E2E 증거는 P23-06처럼 남는다.
- 렌더러/Export: 두 renderer가 공통 projection과 Graph Debugger visual을 사용하고, React Flow hit-test는 interaction path를 역순 검사하며 WebGL은 자체 hit index를 사용한다. Runtime overlay는 원본 정적 그래프에 합치지 않고 화면에 추가된다. Export는 semantic suspension 및 `finally` 복원을 수행하고 JSON은 분석 graph를 사용한다. 선택·집계·가상화·export의 모든 조합에 대한 동적 검증은 수행하지 않았다. P23-05는 React Flow 동작의 미해결 증거다.
- Architecture Health 및 일반 탐색: 해당 계산 엔진의 직접 변경은 없으며 전환과 canvas edge selection 경로를 확인했다. 모드 전환 시 Graph Debugger가 해제되고 Architecture view는 현재 graph와 root로 재계산된다. 실제 renderer별 회귀 실행은 이 감사에서 수행하지 않았다.
- Trace: 사용자 토글과 stepper가 제거되어 webview 정상 UI에서는 traceMode가 false다. 내부 protocol/host 분기와 연구 기록은 남아 있다. 일반 메시지 경로에서 trace 요청을 새로 보내는 UI 경로를 찾지 못했으나 남은 코드 전부의 불가능성을 형식적으로 증명한 것은 아니다.
- 성능·리소스: 누적 snapshot 처리 비용은 P23-04, hover의 32개 캐시 제한, DAP 20 frame 제한, observation 1,000 sample 제한과 teardown을 확인했다. 양 renderer의 GPU 자원과 장기 누수, 대규모 그래프의 체감 응답성은 측정하지 않았다.
- Toolbar: CSS는 light/dark/high-contrast 및 reduced-motion 분기를 둔다. `e2e/unified-toolbar.mjs`는 합성 lifecycle과 테마·폭 740을 검사하나, 실제 host 실패 payload와 모든 폭/테마를 증명하지 않는다. README와 이전 연구 문서는 당시 시점의 설명이므로 현행 제품 계약과 구별해 읽어야 한다.
- 사용자가 금지한 로컬 전체 빌드, 무거운 E2E, 스트레스 테스트 및 soak는 실행하지 않았다. 유일한 새 실행 증거는 작은 순수 함수 재현 및 읽기 전용 Git/GitHub 조회다. 실패 artifact는 `C:/temp/cogic-p23-ci/`에 내려받았다.

추가로 검토한 변경 파일: `src/graphDebugger/callPathAnalysis.ts`, `src/graphDebugger/callPathVisualization.ts`, `src/shared/protocol.ts`, `src/shared/runtimeObservationTypes.ts`, `src/test/callPathAnalysis.test.ts`, `src/test/callPathVisualization.test.ts`, `src/test/endpointPicking.test.ts`, `webview-ui/src/components/CanvasPane.tsx`, `CanvasPane.css`, `Inspector.tsx`, `Topbar.tsx`, `Topbar.css`, `GraphDebuggerControls.tsx`, `GraphDebuggerControls.css`, `webview-ui/src/styles/common.css`, `responsive.css`, `webview-ui/src/webgl/PixiGraphCanvas.tsx`, `scene.ts`, `webgl.css`, `webview-ui/src/lib/vscode.ts`, `src/webview/html.ts`, `scripts/run-vscode-tests.mjs`, 변경된 `.github/workflows/` 5개, `e2e/unified-toolbar.mjs`, `e2e/webgl-compare/run.mjs`의 관련 시나리오, `e2e/p22-runtime-observation/fixture.cjs`, `README.md`, `docs/p22/P22-A-focused-architecture-audit.md`, 로고 SVG 변경. 이는 변경 사항과 관련 호출 경로 중심의 검토이며 대형 E2E 파일의 모든 기존 시나리오, 모든 외부 라이브러리 내부, 전체 repository의 무변경 코드에 대한 전수 검토를 뜻하지 않는다.

## P23-B 해결 기록 — 2026-12-08

| 항목 | 상태 및 검증 |
| --- | --- |
| P23-01 | 수정: `runtimeObservationLifecycle.ts`와 `runtimeObservationPolicy.ts`가 같은 줄의 모든 사용자 중단점을 검사하고 비활성·조건·hit count·logpoint·다른 열 충돌을 오류로 처리한다. 사용자 소유 중단점은 변경하지 않는다. 정책 단위 테스트 및 실제 VS Code Extension Host 충돌 테스트 통과. |
| P23-02 | 수정: `observationProjection.ts`에서 Static + Runtime을 동일 `scopedEdges` ID에 제한하고 범위 밖 정적 관측을 Runtime Only로 바꾸지 않는다. 범위 밖 관계 단위 테스트 통과. |
| P23-03 | 수정: Runtime 후보에 함수/메서드, 절대 경로 및 지원 확장자 정책을 공유한다. 실제 파일 내용과 실행 위치는 호스트가 검증하며 실패 사유를 표시한다. Static 후보 규칙은 유지한다. |
| P23-04 | 유지/측정 필요: 매번 전체 누적 state를 전송하고 투영하므로 n개 snapshot에 대한 총 방문량은 최대 n(n+1)/2, n=1000이면 500,500건이다. 이는 복잡도 근거이며 실제 latency 측정이 아니다. 변경 전 대규모 실측과 예산이 없어 성능 결함이나 출시 차단 해소를 선언하지 않는다. |
| P23-05 | Harness 수정 및 원격 React Flow lifecycle 통과. 아래 artifact 근거 및 적용된 사용자 wheel 확대·hit-test 참조. 다른 환경 전체의 동작 보증은 아니다. |
| P23-06 | 미해결 검증 공백: 실제 양 renderer의 Follow/Return과 수동 pan 조합은 이번 경량 로컬 테스트에 포함되지 않는다. |
| P23-07 | 수정: `runtimeObservation.ts`가 Static과 동일한 증명된 외부 alias를 사용해 정적 edge를 조회하되 원래 edge ID와 payload를 보존한다. cross-file 및 ambiguous frame 단위 테스트 통과. |
| P23-08 | 수정: 관측 요청 ID 및 오류 session/scope를 전송하고 webview가 현재 요청·세션·scope만 표시한다. 오래된 요청 및 다른 세션에 대한 단위 테스트 통과. 실제 Inspector/DAP 오류 통합 검증 필요. |
| P23-09 | 부분 수정: stop 유발 동기화는 stopped thread를 우선하고 다른 thread에 stop metadata를 부여하지 않으며 관측 thread가 아닌 snapshot은 stop ID를 소비하지 않는다. thread 선택/결합 단위 테스트 통과. session당 단일 pending stop과 타이머 coalescing의 다중 스레드 실제 adapter 검증은 남는다. |
| P23-10 | 원격 검증 필요: 이전 후보 CI의 제한은 그대로다. 새 SHA의 원격 실행 결과를 별도로 확인해야 한다. |
| P23-11 | 수정: README에 Graph Debugger → Runtime 진입 경로, Follow 및 샘플의 한계를 명시했다. 기존 이미지 갱신 여부는 시각 검증이 필요하다. |

로컬 검증: `npm run compile`, `npx tsc -p webview-ui/tsconfig.app.json --noEmit`, `npx mocha --ui tdd out/test/runtimeObservation.test.js` 18개 통과, `npm run lint:all` 성공(기존 curly 경고 포함). 무거운 로컬 E2E, 전체 빌드, 스트레스 테스트, soak는 수행하지 않았다. 위 수정은 제품 Freeze 승인 또는 배포를 의미하지 않는다.

### 원격 검증과 후속 조사

- `e53a0c3`의 [Runtime Extension Host](https://github.com/ppsssj/Cogic/actions/runs/48001832896)는 실제 사용자 소유 disabled/conditional/hit-count/logpoint 충돌을 포함하여 19개 테스트를 통과했다. 해당 실행은 workflow의 축약 옵션 때문에 Incomplete/반복 취소 시나리오 전체를 실행하지 않는다.
- `de35dbe`의 [DAP-to-Canvas](https://github.com/ppsssj/Cogic/actions/runs/48035719452)는 실제 DAP 관측, WebGL/Compare 및 React Flow 전환을 통과했다. 이후 변경은 React Flow 테스트 Harness에 한정된다. 이전 실행 `48001654537`은 VS Code 다운로드 네트워크 시간 초과로 테스트 시작 전에 실패했다.
- [React Flow 진단 실행](https://github.com/ppsssj/Cogic/actions/runs/48036384500)은 기존 오류를 재현했다. 최종 Fit의 파일 헤더 중앙 hit-test 결과는 헤더 자식 `.cgGroupCount`였으므로 당시 헤더 자체의 불가시성은 입증되지 않았다. Harness는 가상화로 접힌 DOM이 없는 시점에 확대를 건너뛰고, Fit 뒤 hit-test 없이 실패할 수 있었다. `expandAll`이 먼저 사용자 wheel 동작으로 Symbol 줌에 도달하고, React Flow 확장 뒤 자동 재축소를 유발하는 반복 Fit을 피하며, 최종 Fit 후 실제 hit-test를 다시 수행하도록 변경했다. `696bc17`의 후속 [React Flow lifecycle 검증](https://github.com/ppsssj/Cogic/actions/runs/48036972838)은 Runtime smoke를 포함해 통과했다. 이 증거는 해당 fixture에서 Harness 순서가 원인임을 뒷받침하지만 모든 크기와 레이아웃에서의 접근성을 보장하지 않는다.
- P23-04는 이차 누적 처리량의 정적 근거만 있으며 사용자 지연을 실측하지 않았다. 현재 단독으로 확정 성능 결함이나 즉시 차단 항목으로 분류하지 않되, 장시간 실제 관측의 응답성과 메모리 측정은 출시 판단의 잔여 위험이다.
