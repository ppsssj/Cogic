# 05. Task Results (W1 = docs/demo-workspace 사본, 소스 무변경)
Axis A = 답 회수, Axis B = 정보 전달. 모든 항목은 실제 VS Code UI(CDP 구동)에서 직접 실행한 결과. 증거: `screenshots/`, `raw/`.
**실행 범위 한계(사후 투명 기록):** W2(Hono)는 모든 도구에서 **미실행 → UNVERIFIED**. 클린 프로필 반복(R)도 **미실행**. 도구당 1회 실행 결과이다. CoGraph·CodeMap·Trace의 S5는 문서상 런타임 기능이 없어 NOT_APPLICABLE로 두되 "문서 기반"으로 표기한다.

## VS Code 기본 (직접 실행)
- S1: Go to Symbol/breadcrumb로 파일 내 구조 확인 — COMPLETE(파일 범위) / MANUAL. 폴더·프로젝트 단위 조감은 Explorer 수동.
- S2: Call Hierarchy 수신=placeOrder, 송신=4 callee 모두 — COMPLETE(관계) / INTERACTIVE. 인자→매개변수 대응은 Signature Help와 호출부 대조 필요 — PARTIAL / MANUAL.
- S3: compareDemo 송신 계층 확장 2단계로 두 경로 복원 — COMPLETE / INTERACTIVE(수동 확장). 방향 토글이 호출 간 유지되어 첫 시도는 수신 방향으로 오루트됨(절차 난점, `raw/b-S2S4.json`).
- S4: F12, Alt+Left로 이전 위치 복귀 — COMPLETE / DIRECT.
- S5: 중단점 + 호출 스택 2회 정지(addVat←checkoutCart←anonymous) — COMPLETE(관측 프레임) / DIRECT. 정적 그래프와 연결 없음; 미관측 분기는 MANUAL.
- S6: 뷰 전환 수동(편집기↔사이드바 뷰↔스택).

## Cogic (직접 실행)
- S1: 기본 Auto→symbol 레벨, depth 0에서 폴더2/파일1/코드2 노드; depth1/2에서 파일 레벨(폴더9·파일11 / 10·12) — COMPLETE / INTERACTIVE. **부정 결과:** depth 0 기본 화면에서 priceCart 등 메서드는 클래스 안에 접혀 있어 바로 보이지 않음(`raw/c-S1.json`).
- S2: priceCart 선택 → Inspector에 Relations 15(수신3·송신12)와 `Parameter mapping` 9건(items←cart.items, subtotal←subtotal, couponCode←couponCode, region←cart.region, amount←discounted + shipping, taxRate←TAX_RATE 등) — COMPLETE / DIRECT(선택 후). 기대 매핑 전부 일치(`raw/c-S2-relations.inspector.txt`).
- S3: Path 패널 START checkoutCart / END addVat → 대표 경로 2개(직접, quoteShipping 경유) 표시 — COMPLETE / INTERACTIVE.
- S4: 관계 행 클릭 → 그래프 선택, 소스 아이콘 클릭 → discount.ts 열림(Ln 3, 선택 영역) — COMPLETE / INTERACTIVE. **부정 결과:** 행 클릭만으로는 편집기가 이동하지 않음(별도 아이콘 필요). 좌표 기반 클릭 사용.
- S5: Runtime/Compare로 동일 조건 실행 → Static+Runtime 1, Static Only 2, Runtime Only 0, Uncertain 4 — PARTIAL (미관측 quoteShipping 분기를 "Static only"로 구분 표시, 단 샘플링 한계 문구 명시; Uncertain 4건은 해석 필요) / INTERACTIVE.
- S6: 하나의 웹뷰 내 Static/Compare/Runtime 탭 + 편집기 동기 — 직접 관측.
- 한계: 노드 선택에 좌표 클릭 사용, 렌더 대기 약 1.5–5초.

## Trace Function Flow (직접 실행)
- S1: 구조적 조감 기능 없음(함수 단위 추적 도구) — NOT_OBSERVED(문서 기반 NOT_APPLICABLE).
- S2: CodeLens/명령으로 `priceCart`를 선택하는 단계에서 quick-pick이 `checkout()`만 제시(커서가 private 메서드 priceCart였음)하여 checkout 추적 → "No outgoing calls found"(`screenshots/t-S2-trace-checkout.png`). **priceCart 관계는 미회수 → NOT_RECOVERED(1회 시도; 클래스 메서드 지원 여부는 문서에서 확인하지 못했고 "미지원"으로 단정하지 않음).** 인자 매핑 없음.
- S3: compareDemo `checkoutCart` 추적 → 노드 5(checkoutCart, sumLines, applyCoupon, quoteShipping, addVat) + quoteShipping→addVat 간선, 모두 "calls" 라벨 — COMPLETE(경로 2개 복원) / DIRECT. 노드 설명에 `c:\tmp\...` 절대 경로 표시.
- S4: 노드 클릭 → 사이드 패널(이름·위치·호출 지점 `addVat(5 + items.length * 2, 0.1)`) + "Open in Editor →" → compareDemo.ts Ln 22 — COMPLETE / INTERACTIVE. 호출 지점 스니펫은 경쟁 도구의 강점.
- 주의: 첫 시도에서 편집기 dirty 표시(`9+` 오류, 아래 참고). 원인은 추적 단계의 `Ctrl+Right` 입력이 소스에 영향을 준 의심 → 디스크 파일은 원본과 동일함을 `cmp`로 확인, File: Revert 후 클린 상태에서 재실행하여 같은 결과 확인(`raw/t-S3-webview-clean.txt`). 한 번 편집기 텍스트가 변형된 것은 하네스 키 입력 때문이며 도구 결함으로 단정하지 않음.
- S5: 런타임 기능 없음(문서 기반 NOT_APPLICABLE). S6: 그래프↔편집기 2뷰.

## CoGraph (직접 실행, 일부)
- S1: Visualize Project → 폴더 프레임별 파일/함수 수(예: app 1 file·4 fns) — COMPLETE / DIRECT. 
- S2: priceCart 필터(1 match) → 팝업에 소스 일부, "called by 1: placeOrder · calls 7: calculateSubtotal, calculateSubtotal, applyDiscount …", "다른 파일 호출 7개는 숨김(Only calls within a file 필터)" — PARTIAL / INTERACTIVE. 호출 대상은 이름으로 나열되나 인자 매핑 없음; 호출 수 7은 실제 4와 달라 중복/추가 호출을 포함(원인 미확인).
- S3: compareDemo 대상 **미실행 → UNVERIFIED**.
- S4: 팝업의 "Open function"/"Open file" → checkout.ts 열림 — COMPLETE / INTERACTIVE.
- S5: 문서상 런타임 없음(Dynamic은 힘 기반 모션). NOT_APPLICABLE(문서 기반).
- 부정/제한: 기본 설정에서 크로스-파일 호출이 숨겨져 있음. 이 상태 그대로 평가함(설정 튜닝 안 함).

## Context Graph — ENVIRONMENT_BLOCKED (직접 실행)
UI와 명령은 활성화되나 그래프 생성 시 "No usable worker runtime found for win32-x64". 패키지에 darwin-arm64 워커만 포함. 모든 시나리오 ENVIRONMENT_BLOCKED. 도구 결함이 아닌 플랫폼 제약일 수 있음.

## CodeMap Visualizer (직접 실행, 스모크 수준)
- 빌드: 사전 등록 규칙 내 성공. S1: File call graph(9 노드·5 엣지·"0% typed") / Workspace graph(32 노드·18 엣지) 표시 — COMPLETE(구조) / INTERACTIVE. S2–S4: **미실행 → UNVERIFIED**. S5: 문서상 Copilot 서술/프로브 중심, 사용하지 않음(규칙).
- 노드가 작게 렌더되어 읽기 어려움(스크린샷 참고).

## Dbux: 미실행. W2 전 도구: UNVERIFIED.
