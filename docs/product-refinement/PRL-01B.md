# PRL-01B — Lifecycle Defect Remediation

기준: `feat/product-refinement`의 `f975a07254feb83e4731e980993f32a7b8713ed0` (시작 시 clean, `github`와 동일), Draft PR #116. 범위는 [PRL-01A](PRL-01A.md)의 PRL-D1과 PRL-D2다. C1–C4와 사용자 취소 UI는 변경하지 않았다.

| 수정 | Commit SHA |
|---|---|
| PRL-D1 | `39a8ef104345a175be7d4da8d14d35c029bc38f9` |
| PRL-D2 | `f1dac3f98d2d33475e0a6a557957c2652ea820de` |

**판정:** D1·D2는 합성 경합 테스트에서 수정을 확인했다. 실제 VS Code·DAP 통합은 **NOT_RUN**이다.

## 1. 수정 전 재현 근거

PRL-01A의 `todo` 4개에 더해, 수정 전 코드에서 새 테스트를 먼저 실행했다.

| 원본 | 실패 |
|---|---|
| [d1-before.tap](../../e2e/prl-01b/evidence/d1-before.tap) | D1 신규 6개 + D1 `todo` 3개. 열린 패널 대조군은 통과 |
| [d2-before.tap](../../e2e/prl-01b/evidence/d2-before.tap) | D2 신규 5개(T01, T03, T05 두 경우, T09) + D2 `todo` 1개 |

PRL-01A의 `evidence/lifecycle.tap`은 그대로 보존했다.

하네스는 가짜 패널의 message·dispose 이벤트를 패널별로 분리했고, `Selection`·`TextEditorRevealType`을 추가했다. 전자는 이전 패널과 새 패널의 격리를 검증하기 위한 것이다. 후자가 없어 `openLocation` 테스트가 처음에는 reveal 전 예외로 잘못 통과했다. 고친 뒤 열린 패널 대조군과 함께 수정 전 실패를 확인했다.

## 2. 변경과 설계 판단

### D1 — `CodeGraphPanel.ts`

| 계약 | 구현 |
|---|---|
| 즉시 disposed 전환, 요청 무효화 | `onDidDispose`의 첫 동작 `cancelOutstandingWork`: `disposed`, active sequence, `analysisGeneration`, `selectionOrder`, pending selection |
| 협력적 취소 | 기존 `isCancelled` 검사가 새 값을 관측 |
| 새 작업 차단 | message handler, `postAnalysis`, `postAnalysisForFile` 진입 검사. 진입 검사가 없으면 새 요청이 취소되지 않은 sequence를 얻는다 |
| 게시 차단 | 모든 게시를 `post`로 통일. disposed면 `panel.webview`에 접근하지 않는다 |
| 편집기 조작 | 파일 선택은 `selectionOrder`로 `showTextDocument` 미호출. `openLocation`은 늦게 열린 편집기의 선택·reveal 생략 |

예외를 catch해 숨기지 않았다. 취소와 게시 차단은 서로 다른 테스트가 검증한다. 기존 breakpoint·watcher 정리 순서는 유지했다.

한계: 이미 VS Code에 전달된 `showTextDocument`와 실행 중인 동기 TypeScript 연산은 철회하지 않는다. 종료 전에 사용자가 저장 대화상자에서 고른 Export 파일은 그대로 기록하고 결과 게시만 생략한다.

### D2 — `runtimeDebug.ts`, `runtimeObservationLifecycle.ts`

- `stopEventId`는 `RuntimeDebugBridge` **인스턴스 전체**에서 단조 증가한다(`++this.nextStopEventId`). 세션별 값이 아니다. 패널마다 bridge가 하나다. 같은 stop을 다시 읽으면 같은 ID다.
- **경계:** 관찰이 활성화되는 시점, 즉 breakpoint 등록 직후 같은 동기 구간의 최신 ID. 그 이하의 stop은 snapshot이 언제 만들어지든 무시한다. 수신 시각은 사용하지 않는다.
- **초기화 중 stop 정책:** endpoint 해석·breakpoint 등록 중에 도착한 stop은 응답이 늦어도 제외한다. 요청 시작 시점의 stop 집합은 이 경계에 포함되므로 값을 따로 저장하지 않았다.
- **재시작:** 활성화할 때마다 경계를 새로 읽는다.
- **영향:** Start 위치에 이미 정지한 채 관찰을 시작하면 `Waiting for Start`에 머문다. 실행을 계속해 Start에 다시 도달해야 수집한다.
- 경계는 확장 호스트가 `stopped` 이벤트를 받은 순서 기준이다. 활성화 직후 도착한 이벤트는 새 stop으로 처리한다.

세션·스레드·중복 ID·revision 검사는 유지했다. Runtime Compare 분류, 관계 ID, 정적 경로 분석, Export 스키마는 변경하지 않았다.

## 3. 검증 결과

| D1 | 결과 |
|---|---|
| T01 `isCancelled()` 참 / T02 active 폐기 / T03 expand 폐기 | PASS |
| T04 파일 선택·코드 위치 열기 중 종료 | PASS |
| T05 예약 분석·대기 메시지 (열린 패널 대조 포함) | PASS |
| T06 게시 시도 없음 / T07 재생성 / T08 breakpoint 정리 / T09 정상 동작 | PASS |

T05의 예약 타이머는 수정 전에도 해제됐다. 수정 전 실패 부분은 종료 후 도착한 메시지다. T08은 기존 `L05`, `L10` 테스트를 사용했다.

| D2 | 결과 |
|---|---|
| T01 이전 stop / T02 프레임 변경 / T03 새 stop / T04 중복 | PASS |
| T05 초기화 중 stop (응답이 활성화 전·후) | PASS |
| T06 다른 세션 / T07 스레드 / T08 재시작 / T09 이전 revision / T10 Start–End | PASS |

T02·T04·T10은 기존 PRL-01A 테스트를 사용했다.

PRL-01A의 `todo` 4개(D1 3개, D2 1개)는 단언을 바꾸지 않고 일반 테스트로 전환했다. 남은 `todo`는 PRL-C1 하나다.

## 4. 회귀와 음성 대조

| 실행 | 결과 |
|---|---|
| PRL 전체 (01A 27개 + 01B 추가 18개) | 45개 중 44 PASS, 1 TODO. [after.tap](../../e2e/prl-01b/evidence/after.tap) |
| `p12dOwnership`, `p12dCancellation`, `p12dSelectionOrder`, `runtimeObservation`, `traceExit`, `workflowPolicy` (임시 번들) | 63 PASS |
| PRI-01B `runtime-comparison.test.mjs` | 14 PASS |
| 변경 호스트 파일과 import 대상의 `tsc --noEmit` | 오류 없음 (최저 가용 1,258MiB) |

| 일시 제거한 로직 | 실패 |
|---|---|
| D2 stop 경계 | 6 |
| D1 요청 무효화·취소 | 4 |
| D1 게시 차단 | 5 |

실행 방법은 PRL-01A §5와 같다. 다른 worktree의 설치된 의존성을 사용했고 설치·빌드는 하지 않았다. 가용 메모리가 한때 약 325MiB(WSL 등 외부 프로세스)여서 타입 검사를 미뤘고, 회복 후 실행했다. 그동안에는 경량 테스트만 실행했다. 사용자 프로세스는 종료하지 않았다.

## 5. 남은 문제

- **PRL-C1:** `todo` 유지. 실제 VS Code 이벤트 순서 미확인.
- **PRL-C2–C4:** 코드 검토 후보 그대로.
- **사용자 분석 취소 UI:** 없음.
- **GitGuardian:** 기존 PRV-01A fixture 경보로 실패 상태. 우회하거나 변경하지 않았다.

## 6. 통합 검증 공백

NOT_RUN: 전체 빌드, 전체 타입 검사와 lint, `runtimeObservationLifecycle.test.ts`(실제 DAP), VS Code 통합, 두 renderer, Export E2E, cache hit, 메모리 회복, Multi-root, Submodule, W3. Phase E는 실행하지 않았다.

동일 HEAD 빌드에서 확인할 항목: 분석 중 패널 종료 후 편집기와 `request.*` 로그(D1), Start에 정지한 상태의 관찰 시작과 프레임 선택, 이어서 새 stop 수집(D2), 실제 DAP 테스트.
