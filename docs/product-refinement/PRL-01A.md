# PRL-01A — Lifecycle and Asynchronous Ownership Verification

기준: `feat/product-refinement`의 `dabca46a31cbe5d5e9940fc63cf4c5608ed34c3d` (시작 시 clean, `github` 원격과 동일), Draft PR #116. 대상은 PRA-02의 I08·I10이다. **제품 코드는 변경하지 않았다.**

## 판정

| 구분 | 결과 |
|---|---|
| 합성 상태 전이 (실제 호스트 클래스 + 가짜 `vscode`) | 22 PASS, 0 FAIL, 5 TODO(결함·후보 기록) |
| 실제 VS Code / DAP / Webview 통합 | **NOT_RUN** |
| 확인된 결함 (합성 재현) | PRL-D1, PRL-D2 |
| 순서 가정에 의존하는 후보 | PRL-C1 |
| 코드 검토 후보 (미재현) | PRL-C2 ~ C4 |

## 1. 기존 구현 및 계약

| 위치 | 방어 로직 |
|---|---|
| `requestOwnership.ts`, `traceExit.ts#gateActiveResult` | 최신 사용자 요청 ID·sequence만 그래프를 교체한다. loading은 자신의 소유자만 해제한다. |
| `CodeGraphPanel.ts` | Active 분석은 `latestActiveAnalysisSequence`, expand는 `analysisGeneration`으로 폐기한다. `SelectionOrder`는 늦은 파일 열기를 막는다. |
| `runtimeDebug.ts` + `RuntimeSyncGuard` | 세션 revision과 epoch으로 늦은 `stackTrace` 응답을 버린다. |
| `runtimeObservationLifecycle.ts` | 단일 세션·스레드, `stopEventId` 중복 제거, `revision`으로 비동기 `start` 폐기, 직접 만든 breakpoint만 제거한다. |
| `App.tsx`, `observationProjection.ts` | 관찰은 request ID, session, graph revision, Depth, Start/End가 모두 같을 때만 비교에 쓴다. |

## 2. Runtime Observation 상태 전이

| 입력 | 전이 |
|---|---|
| `start` | 이전 관찰 취소 → `Waiting for Start` (실패 시 `Error`) |
| Start 도달 (breakpoint stop의 최상위 프레임) | `Observing`, 스레드 고정 |
| End 도달 | `Completed` |
| 사용자 취소, 새 그래프, Root/Depth 변경, 소스 변경, 다른 active session | `Cancelled` + 사유 |
| 대상 세션 종료, 표본 1,000개 초과 | `Incomplete` |

이전 세션의 표본이 현재 비교에 들어가는 경로는 확인되지 않았다. 새 `start`는 snapshot을 비우고, 호스트는 session ID를, Webview는 request ID와 session ID를 검사한다. 다만 **같은 세션의 관찰 시작 이전 stop**은 들어올 수 있다(PRL-D2).

## 3. 비동기 요청 소유권

| ID | 시나리오 | 결과 | 증거 수준 |
|---|---|---|---|
| L01 | 역순 완료 | 최신 요청만 게시 | 합성 PASS |
| L02 | 사용자 취소 | 호스트의 `cancelAnalysis`는 동작. **Webview에 보내는 코드가 없어** 사용자는 취소할 수 없다 (`5ef9c28`의 Trace 제거 이후) | 호스트 합성 PASS, UI 부재는 코드 검색 |
| L03 | Root/Depth 변경 | 새 요청이 있으면 이전 결과 폐기. 설정 메시지만으로는 진행 중 분석을 취소하지 않음 | 합성 PASS (관측 동작) |
| L04 | 렌더러 전환 | `canvasRenderer` 메시지는 요청·결과 상태를 바꾸지 않음 | 코드 검토만 |
| L05 | 분석 중 패널 종료 | breakpoint 정리는 정상. 분석은 취소되지 않음 (D1) | 합성 |
| L06 | 종료 후 늦은 응답 | disposed webview에 게시 시도, 파일 선택은 편집기를 열 수 있음 (D1) | 합성 TODO |
| L07 | 재열기 | 새 패널은 자기 요청만 수신 | 합성 PASS |
| L08 | loading 오염 | 이전 요청은 최신 소유자를 해제·교체하지 못함 | 순수 함수 PASS |
| L09 | Inspector/Focus 잔존 | 새 active 결과에서 선택·flow·Inspector 요청 초기화, aggregate는 graph identity로 차단, Edge Focus는 존재하는 ID만 유지 | 코드 검토만 |
| L10 | 관찰과 분석 세대 경합 | 게시되는 새 그래프만 관찰을 취소. 폐기된 분석은 영향 없음. 해석 중 새 그래프가 오면 breakpoint 미등록 | 합성 PASS |

## 4. 경합 재현과 음성 대조

`e2e/prl-01a/`는 실제 `CodeGraphPanel`, `RuntimeDebugBridge`, `RuntimeObservationLifecycle`을 esbuild로 묶어 실행한다. `vscode`, analyzer, webview HTML만 대체한다. 분석·파일 읽기·DAP 응답은 제어 가능한 Promise로, bridge의 30ms debounce는 mock timer로 진행한다. sleep에 의존하지 않는다. `App.tsx`는 렌더링하지 않았다.

방어 로직을 일시적으로 제거한 1회 음성 대조 후 원복했다.

| 제거한 로직 | 실패한 테스트 |
|---|---|
| DAP sync guard | 2 |
| Active stale 검사 | 4 |
| 새 그래프의 observation invalidate | 2 |
| `web-` 요청 소유권 | 1 |

## 5. 실제 테스트 결과

```powershell
$env:NODE_PATH = "<설치된 webview-ui/node_modules>;<설치된 node_modules>"
node --max-old-space-size=256 --test --test-isolation=none e2e/prl-01a/*.test.mjs
```

- PRL-01A: 27개 중 22 PASS, 5 TODO. [TAP](../../e2e/prl-01a/evidence/lifecycle.tap)
- 기존 순수 단위 `p12dOwnership`, `p12dSelectionOrder`, `p12dCancellation`, `runtimeObservation`, `traceExit`를 임시 번들로 실행: 61 PASS.
- 의존성은 다른 worktree의 설치본을 읽기 전용으로 사용했다(TypeScript 5.9.3, esbuild 0.27.2). 설치·빌드는 하지 않았다.

TODO 테스트는 기대 계약을 단언하며 현재 실패한다. suite는 성공으로 끝나므로 PASS 수에 포함하지 않는다.

## 6. 확인된 결함과 수정 후보

### PRL-D1 — 패널 종료가 진행 중 분석을 취소하지 않는다

- **재현:** 분석 요청 → 분석 대기 중 패널 dispose → 분석 완료.
- **코드:** `CodeGraphPanel.ts`의 `onDidDispose`는 `latestActiveAnalysisSequence`, `analysisGeneration`, `selectionOrder`를 갱신하지 않는다.
- **기대:** 분석 취소, disposed webview 미접근, 편집기 미조작.
- **실제:** `isCancelled()`가 false. `analysisResult`와 `analysisLifecycle` 게시를 시도한다. 선택 파일 열기 대기 중이면 종료 후 `showTextDocument`가 호출된다.
- **영향:** 닫은 뒤에도 분석 CPU·메모리를 쓴다. 가짜 webview의 throw는 VS Code의 disposed 동작을 가정한 것이며 실제 예외 노출은 미확인이다.
- **수정 후보:** dispose에서 세 소유권 값을 모두 전진시키고 `disposed` 플래그로 게시를 차단한다.

### PRL-D2 — 관찰 시작 전 stop이 표본이 될 수 있다

- **재현:** Start 위치에서 이미 정지 → 관찰 시작 → 같은 stop의 스택 프레임 선택.
- **코드:** bridge는 같은 `stopEventId`로 다시 snapshot을 만들고, lifecycle은 자신이 처리한 마지막 ID만 비교한다.
- **기대:** 관찰 시작 이후의 stop만 수집.
- **실제:** `Observing`으로 전이한다. 기록 시각은 재동기화 시각이다.
- **조건:** 같은 세션, 기존 stop의 최상위 프레임이 Start 위치, active stack item 이벤트 발생.
- **수정 후보:** `start` 시점의 bridge `stopEventId`를 저장하고 그 이하를 무시한다. 다중 스레드 정지에서의 ID 관계를 함께 검증한다.

### 후보

| ID | 내용 | 확인할 것 |
|---|---|---|
| PRL-C1 | 세션이 여러 개일 때 active 전환이 terminate보다 먼저 오면 `Incomplete` 대신 `Cancelled`가 된다. | 실제 VS Code 이벤트 순서. 합성 TODO는 그 순서를 가정한다. |
| PRL-C2 | 분석 중 **Reset Graph**(Inspector Context)는 Webview의 요청 소유권을 바꾸지 않는다. 늦은 결과가 비운 그래프를 다시 채울 수 있다. | loading 중 버튼 도달 가능성과 실제 UI 동작 |
| PRL-C3 | 실패·취소된 expand의 파일이 `expandedFilesRef`에 남아 다음 시도가 생략될 수 있다. 새 active 결과나 reset이 지운다. | 실제 실패 후 재시도 |
| PRL-C4 | sidebar와 editor panel이 동시에 관찰하면 한쪽이 만든 breakpoint를 다른 쪽이 재사용하고, 소유자가 먼저 제거할 수 있다. | 두 host의 동시 관찰이 가능한지 |

## 7. 미실행과 환경 차단

가용 메모리는 작업 중 약 1.0–1.15GiB였고 700MiB 보호선을 유지했다. 현재 HEAD와 일치하는 빌드가 없고, 이 checkout에는 `node_modules`가 없다.

NOT_RUN: 전체 빌드·타입 검사, `runtimeObservationLifecycle.test.ts`(실제 DAP), VS Code 통합, 실제 DAP 수명주기, 두 renderer의 입력·상태 복귀, `App.tsx` 렌더링 경합, 실제 cache hit, 종료 후 메모리 회복, Export E2E, Multi-root, Submodule, W3. Phase E는 실행하지 않았고 79개 평가 셀과 237개 계획 슬롯은 변경하지 않았다. GitGuardian 경보는 이 작업 범위가 아니며 상태가 그대로다.

## 8. 후속 통합 검증 조건

동일 HEAD 빌드, 격리 VS Code 프로필, 작은 fixture, 700MiB 위의 검증된 여유가 필요하다.

1. 분석 중 패널을 닫고 host의 `request.*` 로그와 편집기 동작을 확인한다 (D1).
2. Start에서 정지한 상태로 관찰을 시작한 뒤 프레임을 선택한다 (D2).
3. 디버그 세션 두 개에서 대상 세션을 종료하고 이벤트 순서를 기록한다 (C1).
4. 분석 중 Reset Graph, 실패한 expand 재시도, 두 host 동시 관찰 (C2–C4).
5. 기존 실제 DAP 테스트를 실행한다.

권장 순서는 D1 수정, D2 수정(각각 독립 커밋, 해당 TODO를 일반 테스트로 전환), 그다음 통합 검증이다.
