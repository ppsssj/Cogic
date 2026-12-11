# 12. Live Demonstration Results (FSE-R06-A)
제품: v0.2.0 (`ef26a8a`) — `fse-r01`에서 재빌드한 VSIX(5,235,942 B, SHA-256 `b79d70ef…b4659a`)를 격리 프로필에 설치. (P25 RC VSIX 5,235,948 B / `3d5e2ceb…`와 바이트가 달라 **동일 아티팩트로 주장하지 않는다**; 소스는 동일 태그.) 환경: Windows 11, 1920×1032, VS Code 로컬 설치, CDP 입력, `COGIC_E2E_OBSERVABILITY=1`(읽기 전용 관찰 훅), 단일 실행(반복 없음). 데이터: `evaluation/raw/r06/data/`, 원본 PNG: `figures/raw/`. 프로토콜: `11_LIVE_DEMONSTRATION_PROTOCOL.md`.
**환경 보정(기록):** 신규 프로필의 Chat 패널을 닫았고, `launch.json`의 설정 순서를 바꿔 "Run compare demo"를 선택(첫 F5는 다른 설정이 실행되어 중단점 미적중 — `figures/raw/f4-compare/nopause.png`, 제품 결함 아님). 작업 복사본의 소스는 무수정.

| 단계 | 결과 | 근거 |
|---|---|---|
| S1 Generate + Folder/File/Symbol/Detail | **PASS** | `figures/raw/f2-multiscale/*`, `levels.json` |
| S2 선택·Inspector·인자 매핑·소스 이동 | **PASS** (PARAM FLOW 접이식 패널은 확장되지 않음 → UNVERIFIED) | `f3-relation/*`, `2-relations.inspector.txt` |
| S3 Static START/END 경로 | **PASS** | `f4-compare/1-static.png`, `static-panel.txt` |
| S4 실제 DAP Runtime + Compare | **PASS** (Runtime Only/Uncertain 간선 재현 못함 — 아래) | `f4-compare/3..8*`, `*.panel.txt` |
| S5 Architecture Health | **PASS(열림만)**; Export **미수행**(P25 smoke 재사용, 새 근거 아님) | `arch-body.txt` (스크린샷은 내부 ID에 로컬 경로가 노출되어 폐기) |
| Hono 라이브 사례 | **UNVERIFIED (미시도, 8GB 제약)** | — |

## Semantic Zoom 라이브 (R4 연계)
demo `checkout.ts`, Depth 1, 동일 창·테마. 레벨별 실제 표시 간선 수(WebGL `geometry().edges`):
| 레벨 | 노드(폴더/파일/코드) | 그려진 간선 | R4 F2-demo-d1의 drawn 수 |
|---|---|---|---|
| Folder | 9/0/0 | 17 | 17 |
| File | 9/11/0 | 24 | 24 |
| Symbol | 9/11/15 | 42 | 42 |
| Detail | 9/11/15 | 42 | 42 |
라이브 표시 수가 R4 투영 계산과 **정확히 일치**(같은 그래프로 확인한 것은 수의 일치까지; 각 간선의 멤버십 일치는 라이브에서 대조하지 않았다 → UNVERIFIED). Folder→File→Symbol→Detail→Folder→Symbol 왕복에서 동일 레벨의 수가 같았다(17/42 재현). 모든 관계가 모든 레벨에 그려지지는 않는다(Folder 17 < Symbol 42; 나머지는 집계·내부 — R4 정책과 일치).
선택 유지: priceCart를 선택한 뒤 File→Folder→File→Symbol 왕복에서 **Inspector의 선택 심볼(CheckoutService.priceCart)은 유지**되고, 캔버스에서는 상위 그룹(파일/폴더)이 선택 강조로 대체되었다가 Symbol에서 클래스 카드(`class CheckoutService`)가 선택 상태로 복귀했다. 메서드 행 자체의 강조 복귀는 geometry로 확인하지 못했다(한계).
Focus/Multi-Focus: Focus 1노드(priceCart) 시 무관 노드 alpha 0.5. 2노드(priceCart + estimateShipping, Ctrl+클릭) 후 레벨 전환에서도 Focus 2 nodes 유지, 표시 간선 Symbol 15 → File 9 → Folder 5 → Symbol 15(비포커스 42/24/17 대비 감소). **Focus 중에는 포커스와 무관한 간선이 그려지지 않는다** — 정보 손실이 아니라 표시 정책이며, 동일 레벨 복귀 시 15로 재현.
Inspector 도달성: priceCart의 Relations 15(incoming 3·outgoing 12), 각 항목에 "Parameter mapping: subtotal <- subtotal" 형식 표시. 소스 이동: Inspector 버튼 → 에디터가 `checkout.ts` 30–35행 선택(상태바 Ln 35, Col 4, 296 selected).

## 실제 DAP Compare (R2와 분리)
시나리오: `compareDemo.ts`, 중단점 38행, F5(실제 Node 디버그), START `checkoutCart`, END `addVat`, 작은 카트(분기 `subtotal > 500` 거짓).
1. 실제 실행: Node가 TS를 직접 실행, VS Code가 38행 중단점에서 정지.
2. DAP stop: Cogic 패널 기록 — 첫 샘플 `breakpoint-stops`, 이후 `user-stepped-stops`(스텝 2회+계속 1회; 시각 09:42:14/16/21/25Z).
3. 스택 프레임: VS Code Call Stack(정지 시점, `8-callstack-vscode.png`): `global.addVat 23:3` ← `global.checkoutCart 34:17` ← `<anonymous> 38:20`.
4. 프레임→심볼: 4개 샘플 모두 해당 함수로 **mapped**(`global.checkoutCart`, `global.sumLines`×2, `global.addVat`; "Matched by exact range").
5. Compare 투영: **1 Static+Runtime / 2 Static Only / 0 Runtime Only / 4 "Uncertain observations"**.
6. 화면: `checkoutCart→addVat` 녹색(관측된 정적 호출), `checkoutCart→quoteShipping`, `quoteShipping→addVat` 파랑(관측 안 됨).
사전 기대(코드에서 도출: 작은 카트는 직접 호출만 지남) = 1/2/0과 일치. 단 관측 표본이 4개 정지점뿐이므로 "관측 안 됨 ≠ 실행 안 됨"이 화면 문구에도 명시됨.
**주의(라벨 의미):** UI 라벨 "Uncertain observations"의 값 4는 `projection.unresolved`(mapped가 아닌 프레임 관계 수; `observationProjection.ts` L36–47, `GraphDebuggerControls.tsx` L97)로, 모호한 후보 *간선*(amber) 수가 아니다. 각 샘플의 최상위 `<anonymous>` 모듈 프레임이 비매핑이어서 샘플당 1건으로 해석하는 것이 일관되나, 관계별 분해는 화면에서 직접 확인하지 못했다. 이 라벨은 독자에게 오해를 줄 수 있어 논문에서는 "unmapped-frame relations"로 설명하고 UI 문구를 그대로 인용할 때 주의한다.
**재현 못한 것:** Runtime Only(매핑된 스택 인접이지만 정적 관계 없음)와 호출 간선 Uncertain(ambiguous 매핑)은 이 시나리오에서 자연 발생하지 않았다. 억지 재현 안 함 → 이 두 범주의 라이브 DAP 근거는 **없음**(R2의 Node 스택·합성 근거만 존재).

## 관계 탐색 (R1 연계)
demo T4 형태(priceCart 직접 호출 4개 + 인자 매핑)가 라이브에서 Inspector Relations로 재현됨(calculateSubtotal/applyDiscount/estimateShipping/addTax와 매핑 라벨). Depth 1에서 완전(demo는 같은 파일 내 호출). Hono의 Depth 1↔2 차이는 라이브로 보지 않았다(스크립트 R1만).

## 주장 가능 / 불가
- 가능: "v0.2.0 제품에서 구조 탐색→관계/인자 확인→소스 이동→정적 경로→실제 디버거 관측 비교가 하나의 작업 흐름에서 수행되었다(demo-workspace, 1회 실행)"; "라이브 Semantic Zoom의 간선 수가 R4 투영 값과 일치"; "실제 Node DAP 세션에서 관측된 호출은 Static+Runtime, 관측되지 않은 정적 경로는 Static Only로 표시되었다".
- 불가: 이해·생산성·시간 효용, Runtime Only/Uncertain 라이브 근거, 정지 사이 실행 전체 관측, Hono 라이브, Export 라이브, 일반화(단일 소규모 fixture·1회).
## 위협 타당성
단일 실행·작은 fixture·훅(`COGIC_E2E_OBSERVABILITY`) 사용·자작 시나리오(기대를 코드에서 도출)·VSIX 재빌드본·UI 오해 소지 라벨.
