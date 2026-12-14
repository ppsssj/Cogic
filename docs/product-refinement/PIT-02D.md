# PIT-02D — React Flow Fit Graph Stability

- 일자: 2026-12-14
- 기준: `feat/product-refinement` @ `d2bb1e8` (Draft PR #116)
- 환경: Windows 11, 설치본 VS Code, fixture `e2e/aggregate-inspector/fixture`, depth 2, 창 1900×1040(크기 변경 시나리오 제외)

## 1. 결론

React Flow의 Fit Graph 진동(0.737 ↔ 0.196)을 고쳤습니다. 측정한 모든 React Flow 시나리오에서 반복 Fit이 같은 level·zoom·화면이 됐고, 캔버스 밖 노드는 0개이며, 입력이 없으면 변하지 않았습니다.

**WebGL에는 별개의 진동이 남아 있습니다**(§6). 수정 전 코드에도 있던 것이고 이번에 바꾸지 않았습니다.

## 2. 원인

PIT-02C 수정 뒤 빌드에서 그대로 재현됐습니다(6회 교대, `before-reactflow-fitloop.json`).

1. Fit은 지금 그려진 배치에 맞춰 zoom을 정합니다.
2. Auto Semantic Zoom은 그 zoom으로 level을 정하고, level이 바뀌면 배치가 바뀝니다.
3. 최종 배치에 다시 맞추는 보정은 WebGL에만 있었습니다.

이 fixture는 Symbol 배치의 fit zoom(0.196)이 Folder 구간이고 Folder 배치의 fit zoom(0.737)이 Symbol 구간입니다. **어느 level도 자기 fit zoom과 일치하지 않아 고정점이 없습니다.** 따라서 재보정 횟수를 늘리는 것으로는 해결되지 않습니다.

## 3. 설계 검토

| 안 | 내용 | 판단 |
|---|---|---|
| A | WebGL의 보정을 React Flow에도 적용 | 고정점이 없으면 2회 제한에서 끊길 뿐이고 다음 Fit에서 다시 뒤집힘. 음성 대조 테스트가 이 성질을 확인 |
| B | Fit 중에만 LOD 고정 | 해제 직후 zoom으로 다시 계산하면 같은 진동. 해제 시점을 시간으로 정해야 함 |
| C | 목표 level을 정한 뒤 framing | 결정적. 채택 |
| D | 기존 SZ의 hold 구조 재사용 | C를 구현하는 수단으로 채택 |

SZ를 React Flow에서 끄는 방법은 채택하지 않았습니다.

## 4. 수정

- `src/shared/semanticZoom.ts`: `framingLod`(목표 level 결정), `holdFraming`/`releaseFraming`.
- `CanvasPane.tsx`(React Flow만): 배치의 box로 fit zoom을 계산해 level을 먼저 정하고 고정한 뒤 `fitBounds`. 배치가 바뀌면 최대 2회 다시 맞춥니다(기존 제한).
  - 측정 크기가 아니라 배치 box를 씁니다. level이 바뀐 직후에는 측정값이 이전 배치의 것일 수 있습니다. `useMeasuredNodes`는 바꾸지 않았습니다.
  - **Fit Graph와 재보정은 level을 더 세밀하게 만들지 않습니다.** 이 조건 때문에 반복 결과가 같습니다.
- 고정 해제: 휠, 확대·축소 버튼, 그룹 접기·펼치기, View 모드 변경, SZ 끄기, 그래프·depth·root 변경, 렌더러 전환.
- WebGL의 framing 경로는 그대로입니다.

구현 중 발견해 고친 것 두 가지:
- 첫 framing은 임시 배치에서 시작해 `symbol`이 고정됐습니다(`initial-framing-trace.json`). 재보정에서 level을 다시 정하도록 했습니다.
- 고정이 WebGL 전환 뒤에도 남아 WebGL 동작이 달라졌습니다. 전환 시 해제합니다.

## 5. 검증

### 5.1 전후 비교 (`e2e/pit-02d/fit.mjs`, Semantic Zoom ON)

각 시나리오에서 Fit 3–6회 뒤 3.5초 무입력 상태를 한 번 더 기록했습니다.

| 시나리오 | 수정 전 | 수정 후 |
|---|---|---|
| 초기 상태에서 6회 | 0.196↔0.737 교대, 일부 화면 밖 | 0.737 folder 고정 |
| 휠 확대+이동 / 휠 축소 / 버튼 확대 뒤 | 교대 | 0.737 folder 고정 |
| 폴더 펼치기·접기 뒤 | 헤더 클릭 실패로 미측정 | 0.448 / 0.486 file 고정 |
| 노드 선택 뒤 | 0.196 symbol 고정 | 0.486 file 고정 |
| 창 1400 / 1100 | 첫 Fit만 다르고 이후 고정 | 첫 Fit부터 고정 |
| Root 변경·해제 뒤 | 0.249↔0.767 교대 | 0.767 file 고정 |
| WebGL 전환 뒤 React Flow 복귀 | 교대 | 0.767 file 고정 |

수정 전 "선택 뒤"가 안정적이었던 것은 선택 고정(selection lock) 때문으로 보입니다(상태를 직접 기록하지는 않았습니다).

Semantic Zoom OFF(수정 후): 모든 시나리오에서 고정, 캔버스 밖 0. **수정 전 OFF 대조는 이번에 실행하지 않았습니다.**

### 5.2 그 밖

| 항목 | 결과 |
|---|---|
| 결정적 테스트 `src/test/semanticZoomFraming.test.ts` | 9개 통과(고정 없이 따라가면 수렴하지 않는 음성 대조 포함) |
| 전체 단위 테스트 | 515 pass |
| PRN·PRV·측정값 hook Node 테스트 | 20 pass |
| lint | 오류 0 |
| 빈 캔버스 재확인(키보드 3, 마우스+SZ ON 3) | 0/6, Inspector·소스 유지 |
| WebGL drill-down | 15/15 |
| 기동 직후 WebGL 반복 Fit | 0.448 고정, 수정 전과 동일 |
| aggregate suite | 42 통과, 1 실패(삭제된 Trace 버튼 구간, PIT-02C와 동일) |

빈 캔버스 재확인과 aggregate suite는 마지막 코드 빌드로 실행했습니다. 이전 진동 확인 중 만든 임시 계측은 실행 뒤 되돌렸습니다.

노드·관계 ID와 Inspector: 수정은 카메라와 표시 level만 다루며 그래프 모델과 ID를 바꾸지 않습니다. 선택 상태의 Fit 뒤에도 선택은 유지됐습니다. 관계 ID 목록의 전후 비교는 aggregate suite의 검사에 의존하고 별도로 덤프하지 않았습니다.

## 6. 남은 문제와 위험

- **WebGL의 진동(기존 결함, 미수정):** React Flow에서 WebGL로 전환한 뒤 Fit을 반복하면 symbol(0.50–0.53) ↔ file(0.39)을 교대합니다. 수정 전·후 모두 재현됐습니다(`switch-webgl`). 기동 직후 WebGL에서는 재현되지 않았습니다. 같은 방식(`holdFraming`)을 적용할 수 있지만 WebGL 동작 보존 조건 때문에 하지 않았습니다.
- **동작 변화:** React Flow의 Fit은 개요 조작이 됩니다. 작은 그래프라도 현재 level이 folder면 Fit 뒤에도 folder입니다. 첫 화면은 수정 전 symbol(일부 화면 밖)에서 folder(전체 표시)로 바뀌었습니다.
- **해제 직후의 도약:** 고정된 folder 화면(0.737)에서 휠을 조금만 움직여도 zoom 기준 level(symbol)로 바뀝니다. 축소 방향이어도 더 세밀해질 수 있습니다.
- 큰 그래프와 monorepo에서의 동작, 창 크기 자체를 바꾸는 중의 Fit은 측정하지 않았습니다.
- PRL-C1, 타입 캐시 무효화, GitGuardian은 범위 밖이며 그대로입니다.

## 7. 증거

`pit-02d-evidence/`(비식별화 사본), 원본은 git에서 제외한 `e2e/pit-02d/raw/`. 메모리 중단은 없었고 최저 가용 메모리는 전체 단위 테스트의 1234 MiB였습니다. 사용자 프로그램은 추가로 종료하지 않았습니다.
