# PIT-02E — Renderer-independent Framing and Semantic Zoom Consistency

- 일자: 2026-12-14
- 기준: `feat/product-refinement` @ `c5c4f34` (Draft PR #116)
- 환경: Windows 11, 설치본 VS Code, fixture `e2e/aggregate-inspector/fixture`, depth 2

## 1. 결론

두 렌더러가 하나의 framing 정책을 씁니다. 실행한 시나리오에서는 두 렌더러 모두 반복 Fit이 같은 결과였고, Semantic Zoom ON/OFF 각각에서 주요 값(초기, Root 변경 뒤, OFF 전 시나리오)이 렌더러 간에 일치했습니다. Fit 직후 축소가 더 세밀한 level로 가는 현상은 없어졌습니다.

**큰 그래프는 검증하지 않았고, 이 설계는 큰 그래프에서 Fit 비용을 늘립니다**(§6).

## 2. 원인

- **WebGL 진동은 렌더러 전환 때문이 아닙니다.** 한 번도 전환하지 않은 WebGL에서도 Root 변경·해제 뒤 file(0.37–0.39) ↔ symbol(0.50–0.53)을 교대했습니다(`before-webgl.json`).
- 원인은 React Flow와 같습니다. level이 배치를 정하고, 배치의 fit zoom이 다시 level을 정하는데, 일부 그래프·접힘 상태에는 고정점이 없습니다.
- 기동 직후 안정적이었던 것은 그 배치의 fit zoom(0.448)이 마침 file 구간 안에 있었기 때문입니다.
- 전환 시 수명주기: level 상태와 hysteresis는 `CanvasPane`의 controller 하나에 남고 카메라는 그대로 복원됩니다. PIT-02D는 전환 시 고정을 풀어, 같은 화면이 다른 level이 될 수 있었습니다.
- **해제 뒤 반대 방향 전환:** folder로 고정한 화면의 zoom(0.737)은 symbol 구간이라, 해제 후 축소 한 번에 더 세밀한 symbol이 됐습니다(`before-reactflow.json`, nudge).

## 3. 설계 검토

| 안 | 멱등·결정성 | 작은 그래프 | 판단 |
|---|---|---|---|
| PIT-02D를 WebGL에 복제(현재 level 유지, 세밀하게 하지 않음) | 멱등하지만 이전 조작에 따라 결과가 다름 | folder에서 Fit하면 작아도 folder | 기각 |
| Fit 중에만 LOD 고정 | 해제 뒤 재진동 | — | 기각 |
| 모든 level의 배치를 미리 계산해 고름 | 충족 | 충족 | 배치 계산이 렌더 파이프라인에 묶여 있어 큰 리팩터링 필요. 기각 |
| **고정 시작점(Symbol)에서 단계적으로 결정** | 충족(이력 무관) | symbol 유지 | **채택** |

## 4. 수정

**공통 정책** (`src/shared/semanticZoom.ts`)
- `framingStep`: Symbol에서 시작해, 자기 fit zoom에서 읽을 수 없는 level이면 한 단계씩 내립니다(Symbol → File → Folder, 최대 2번). 충분히 크면 Detail입니다.
- 방향 규칙: 확대는 level을 거칠게 만들지 않고, 축소는 세밀하게 만들지 않으며, zoom이 그대로면(이동) level도 그대로입니다. framing 뒤뿐 아니라 **모든 사용자 zoom에 적용**됩니다. 평소에는 hysteresis와 결과가 같습니다.

**CanvasPane**
- level이 정해질 때까지 배치를 한 단계씩 바꾸고, 정해지면 카메라를 **한 번만** 옮깁니다.
- 카메라 적용만 다릅니다: WebGL은 자체 `fitView`, React Flow는 배치 box에 대한 `fitBounds`.
- 고정은 렌더러를 바꿔도 유지합니다(PIT-02D의 전환 시 해제를 제거). 해제 조건은 PIT-02D와 같습니다.
- Semantic Zoom OFF, 수동 level, 선택 고정 중에는 level을 건드리지 않고 카메라만 맞춥니다.

시간 지연이나 SZ 비활성화는 쓰지 않았습니다. 분석기, 그래프 모델, `useMeasuredNodes`는 바꾸지 않았습니다.

## 5. 검증

### 5.1 전후 비교 (`e2e/pit-02e/fit.mjs`, SZ ON)

| 시나리오 | 전 WebGL | 전 React Flow | 후 (두 렌더러) |
|---|---|---|---|
| 초기 | 0.448 file | 0.737 folder | 0.448 file |
| 확대·축소·버튼 뒤 Fit | 0.448 file | 0.737 folder | 0.448 file |
| Root 변경·해제 뒤 Fit | **file↔symbol 교대** | 0.767 file | 0.767 file |
| 전환 뒤 WebGL Fit | **교대** | — | 0.767 file |
| 노드 선택 뒤 Fit | 0.48 symbol | 0.259 symbol | 0.48 symbol |
| Fit 뒤 축소 1–2단 | file 유지 | **folder → symbol** | file 유지 |
| Fit 뒤 확대 2단 | symbol | symbol | symbol(0.50에서) |

SZ OFF: 두 렌더러가 모든 시나리오에서 같은 zoom이었고 반복에 변화가 없었습니다. **수정 전 OFF 대조는 실행하지 않았습니다**(OFF에서는 코드 경로가 이전과 같습니다).

모든 반복 Fit과 무입력 구간에서 표시 노드 ID 목록이 같았고, 선택 상태의 Inspector 내용이 유지됐습니다.

### 5.2 회귀

| 항목 | 결과 |
|---|---|
| framing 결정적 테스트(음성 대조 포함) + 기존 SZ 테스트 | 30 pass |
| 전체 단위 테스트 | 514 pass |
| PRN·PRV·측정값 hook Node 테스트 | 20 pass |
| lint | 오류 0 |
| 빈 캔버스(키보드 3, 마우스+SZ ON 3) | 0/6 |
| WebGL drill-down | 15/15 |
| aggregate suite | 42 통과, 1 실패(삭제된 Trace 버튼 구간, 이전과 동일) |

## 6. 사용자 동작 변화와 남은 위험

**동작 변화**
- Fit Graph와 자동 framing은 이전 level과 무관하게 같은 결과를 냅니다. PIT-02D의 "Fit은 세밀하게 하지 않음"은 없어졌고, folder로 보던 작은 그래프는 Fit하면 다시 상세해집니다.
- React Flow의 첫 화면이 folder(0.737)에서 file(0.448)로 바뀌어 WebGL과 같아졌습니다.
- framing 직후 level이 zoom 구간보다 거칠 수 있습니다(예: 0.737에서 file). 축소하면 유지되고, 확대 첫 단계에서 symbol로 갑니다. folder에서라면 한 번에 두 단계를 건너뛸 수 있습니다.
- 방향 규칙은 선택 해제 같은 다른 고정 해제 뒤에도 적용됩니다.

**남은 위험·미검증**
- **큰 그래프:** Fit 한 번에 Symbol 배치를 먼저 만들고 File, Folder로 내려갈 수 있어, 이전보다 배치·렌더가 최대 2번 늘고 중간 화면이 잠깐 보일 수 있습니다. 수백 노드 이상에서 시간·메모리·깜빡임을 **측정하지 않았습니다.** 메모리 여유가 전체 단위 테스트에서 1020 MiB까지 내려간 환경이라 큰 그래프 실행은 하지 않았습니다.
- 깜빡임은 작은 fixture에서도 화면으로 관찰·측정하지 않았습니다. 최종 상태만 확인했습니다.
- 다른 언어 구성·monorepo, Alt 기하 확대와 Fit의 조합, 런타임 디버거·Trace 중 Fit은 확인하지 않았습니다.
- 관계 ID 목록을 전후로 덤프해 비교하지는 않았습니다(그래프 모델은 바꾸지 않았고 aggregate 검사에 의존).
- PRL-C1, 타입 캐시 무효화, GitGuardian은 범위 밖이며 그대로입니다.

## 7. 증거

`pit-02e-evidence/`(비식별화 사본), 원본은 git에서 제외한 `e2e/pit-02e/raw/`. 메모리 중단은 없었습니다. 사용자 프로그램은 종료하지 않았습니다.
