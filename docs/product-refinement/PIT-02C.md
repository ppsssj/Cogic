# PIT-02C — React Flow Canvas Visibility Recovery

- 일자: 2026-12-14
- 기준: `feat/product-refinement` @ `1613434c09c40b587a50c705a94e2f49524c2160` (Draft PR #116)
- 환경: Windows 11, 설치본 VS Code, React Flow 11.11.4, aggregate-inspector fixture, `cogic.renderer=reactflow`

## 1. 상태

**원인 확정, 수정 적용. 검증은 부분 완료입니다.**
원래 재현 조건(키보드 + Source 버튼, Semantic Zoom OFF)은 확인했습니다. 마우스, Target 버튼, Semantic Zoom ON, WebGL 회귀, 집계 전체 suite는 **실행하지 않았습니다**(§5).

## 2. 원인

React Flow 내부 코드를 임시로 계측해(`e2e/pit-02c/instrument.py`, 실행 후 원복) 실패·성공 시점을 기록했습니다.

실패 트레이스의 끝(`rf-trace-blank.json`):

```
measure n=33                              # 33개 노드의 크기를 내부 상태에 기록
setNodes n=33 withDims=0 hadDims=33       # 약 2ms 안에 크기 없는 노드 배열로 덮어씀
render init=False x33                     # 이후 이벤트 없음
```

1. Cogic은 노드를 controlled prop으로 넘기면서 `onNodesChange`가 없어, 측정된 `width/height`를 노드에 돌려주지 않았습니다.
2. React Flow의 `createNodeInternals`는 받은 노드로 내부 상태를 다시 만들므로, 갱신 때마다 크기가 사라지고 다시 측정해야 합니다.
3. 측정과 덮어쓰기가 React의 다음 렌더 전에 모두 일어나면, 노드 컴포넌트는 `initialized=true`를 한 번도 보지 못합니다. 값이 `false → false`라 재관찰 effect(`[hidden, initialized, hasHandleBounds]`)가 실행되지 않습니다.
4. DOM 크기는 그대로라 `ResizeObserver`도 다시 알리지 않습니다. 노드는 `visibility: hidden`으로 남고 Fit Graph로도 복구되지 않습니다.

성공한 실행은 마지막 `measure` 뒤에 렌더가 끼어든 경우입니다. 즉 타이밍 경합입니다. 분석기, 카메라, 그래프 데이터 문제는 아닙니다(33개 노드 ID와 부모 관계는 그대로, `hidden` 속성 0).
`setNodes`가 연달아 일어나는 개별 계기(선택, 소스 이동의 editor 이벤트 등)는 따로 분리해 분석하지 않았습니다.

## 3. 수정 (`webview-ui/src/components/CanvasPane.tsx`)

- `onNodesChange`의 `dimensions` 변경만 `measuredSizes` 상태에 저장합니다. 값이 같으면 상태를 바꾸지 않습니다.
- 호환(React Flow) 렌더러에 넘기는 노드에 저장한 크기를 붙입니다. 중간에 크기가 지워져도 상태 갱신이 다음 `setNodes`에서 되돌립니다.
- runtime debugger 모드에만 있던 같은 목적의 일회성 복사(`rfRef.getNodes()`)는 이것으로 대체했습니다.

강제 재마운트, timeout, 강제 표시는 쓰지 않았습니다. WebGL과 PNG export 경로의 입력(`graphDebuggerDisplayNodes`)은 바꾸지 않았고, `src/`(분석기 포함)는 변경이 없습니다. 타입 검사(`tsc -b`)와 해당 파일 eslint는 통과했습니다.

## 4. 반복 검증

`e2e/pit-02a/probe-member-click.mjs`, `PANEL_WAIT_MS=500`, 순차 실행. 판정은 클릭 8초 뒤 `visibility:hidden` 노드 수입니다.

| 실행 | 빈 캔버스 | Fit Graph 뒤에도 빈 캔버스 |
|---|---|---|
| 수정 전: 초기 조사(계측 포함) | 4/11 | 4/11 |
| 수정 전: 대조(수정만 제거하고 재빌드) | **6/10** | 6/10 |
| 수정 후 | **0/12** | 0/12 |

수정 후 12회 모두 Inspector 항목 2개가 유지되고 편집기에 대상 파일(`a.ts`)이 열렸으며, Fit Graph 후 33개 노드가 모두 보였습니다(C07, C08). 실패율 약 50%인 결함이 12회 연속 나타나지 않을 우연 확률은 낮지만, 확률적 검증이지 증명은 아닙니다. 결정적 단위 테스트는 만들지 못했습니다.

측정 순서 안의 주의: 대조는 수정 후 실행 다음에 했고, 순서를 섞지 않았습니다. probe는 판정 뒤 의도적으로 중단하므로 `stages.jsonl`의 probe 단계는 모두 `FAIL`로 기록됩니다. 판정은 `runs.json`을 봐야 합니다.

## 5. 검증 계약

| ID | 결과 |
|---|---|
| C01 재현 | 확인 |
| C02 전후 대조 | 확인 |
| C03 키보드 | 확인 |
| C04 마우스 | **미실행** |
| C05 Source/Target | Source만 확인, Target **미실행** |
| C06 Semantic Zoom ON/OFF | OFF만 확인, ON **미실행** |
| C07 측정·표시 복구 | 확인 |
| C08 그래프·Inspector 유지 | 확인(키보드 + Source) |
| C09 WebGL 회귀 | **미실행** (코드상 입력 불변) |
| C10 Aggregate drill-down | **미실행** |

C04–C06 실행을 백그라운드로 시작했지만, 시스템 메모리 부족으로 Claude Code가 빌드 단계에서 중지했습니다. 한 회도 실행되지 않았고 다시 시작하지 않았습니다. 따라서 로컬 webview 빌드 산출물은 신뢰하지 말고 `npm run build:all`로 다시 만들어야 합니다.

## 6. 남은 위험

- 저장한 크기는 그래프가 바뀌어도 남습니다. 같은 ID의 노드가 화면 밖에서 크기가 바뀌면, 다시 마운트되어 측정되기 전까지 이전 크기가 culling에 쓰입니다.
- 크기 상태 갱신으로 React Flow 렌더러의 렌더가 늘 수 있습니다. 큰 그래프 성능은 측정하지 않았습니다.
- Fit Graph 진동, PRL-C1, 타입 캐시 무효화, GitGuardian 실패는 범위 밖이며 그대로입니다. Fit Graph 진동과의 관련성은 확인하지 않았습니다.

## 7. 증거

`pit-02c-evidence/`: 실행별 요약(`runs.json`), 단계 기록, 실패·성공 트레이스(비식별화 사본). 원본과 스크린샷은 git에서 제외한 `e2e/pit-02c/raw/`에 있습니다.

## 8. 잔여 검증 재개 (2026-12-14, 기준 `c8a20d1`) — 메모리 기준 위반으로 중단

**잔여 검증은 완료하지 못했습니다.** 위 §1–§7은 그대로 보존합니다. §5의 빌드 산출물 주의는 아래 재빌드로 해소됐습니다.

### 실행한 것

- 시작 상태: 가용 2685 MiB, 잔류 테스트 프로세스 없음.
- `npm run build:all`: 정상 종료(최저 1271 MiB). 산출물은 모두 새로 생성됐고 번들에 `dimensions` 처리 코드가 포함된 것을 확인했습니다.
- 마우스 + Source(Semantic Zoom OFF): 1·2회차 빈 캔버스 없음(클릭 후 0/8, Fit Graph 후 0/33, Inspector·`a.ts` 유지).
- 3회차: 가용 메모리 **671 MiB**로 떨어져 가드가 `MEMORY_GUARD`로 중단했습니다. 판정 자료가 아닙니다. 재시도하지 않았고 이후 검증을 모두 중단했습니다. 중단 뒤 VS Code와 probe 프로세스는 남지 않았습니다.

메모리가 떨어진 원인은 확인하지 않았습니다. 앞선 1·2회차의 최저치는 1331–1376 MiB였습니다.

### 검증 상태

| 항목 | 상태 |
|---|---|
| C04 마우스 | **부분** — Source 2회만(간헐 결함의 해결 근거로는 부족) |
| C05 Target, C06 Semantic Zoom ON | 미실행 |
| C09 WebGL 회귀, C10 Aggregate 전체 suite, 전체 단위 테스트 | 미실행 |
| 크기 변경 갱신, 그래프 갱신·Root 전환, RF↔WebGL 전환 | 미실행 |
| 결정적 회귀 테스트 | 추가하지 않음 |

### 코드 검토 (실행 검증 아님)

- **제거된 노드의 측정값 누적:** `measuredSizes`는 항목을 지우지 않으므로 webview가 살아 있는 동안 누적됩니다. 상한은 본 적 있는 서로 다른 노드 ID 수이고 항목은 숫자 2개입니다. 메모리 영향은 측정하지 않았습니다.
- **같은 ID의 크기 변경:** 마운트된 노드는 `ResizeObserver`가 새 크기를 알려 갱신됩니다. 화면 밖(culling)에 있던 노드는 다시 마운트될 때까지 이전 크기를 씁니다. Root 전환 후에도 같습니다.
- **RF↔WebGL 전환:** 상태는 `CanvasPane`에 남습니다. React Flow가 다시 마운트되면 노드를 새로 관찰하므로 다시 측정될 것으로 읽힙니다.

이 검토에서 확정한 결함은 없어 코드는 바꾸지 않았습니다. PR #116은 Draft로 유지하며, C04–C06·C09·C10과 단위 테스트가 끝나기 전에는 검증 완료로 보지 않습니다.
