# R01 프로토콜 — Script-based task comparison (측정 전 고정)

- 상태: **PRE-REGISTERED (측정 전)**. 이것은 **사용자 연구가 아니다.** 이해도·생산성·인지 부하·수행 시간 우위를 주장하지 않는다.
- 제품: Cogic `v0.2.0` (`ef26a8a`). 대상: `docs/demo-workspace`, hono `cd50668`(로컬 작업 복사본 `C:\dev\p11\projects\hono`, HEAD 확인 후 사용).

## 1. 연구 질문
같은 프로그램 이해 질문에 답하려면 Cogic v0.2.0과 VS Code 기본 탐색에서 어떤 정보와 절차가 필요한가?

## 2. 조건과 **중요한 한계: 실행 수준**
| 조건 | 실행 방식 | 수준 |
|---|---|---|
| **V (VS Code 기본)** | VS Code 기본 기능(정의로 이동, 모든 참조 찾기, Call Hierarchy)이 사용하는 TypeScript language service 연산을 **프로그램으로 호출**(`getDefinitionAtPosition`, `findReferences`, `provideCallHierarchyOutgoingCalls`에 대응하는 `prepareCallHierarchy`/`provideCallHierarchyOutgoingCalls`). **VS Code UI를 구동하지 않는다.** | API 수준 모사 |
| **C (Cogic v0.2.0)** | 컴파일한 v0.2.0 analyzer(`analyzeWorkspaceActive`/`analyzeWorkspaceDepth`)가 만든 GraphPayload에서 Cogic UI가 쓰는 경로·간선 질의(`analyzeCallPaths`, 간선의 `dataflow`·`@@arg#i` 라벨, 노드 `range`/`file`)를 호출. **웹뷰 UI를 구동하지 않는다.** | 데이터 수준 |
| (추가 도구) Trace Function Flow 등 | **이번에 실행하지 않음 → NOT_RUN**. 기능 부재를 주장하지 않는다. | — |
UI 상호작용(소스 이동 후 복귀, 컨텍스트 유지)은 **측정하지 않는다(UNVERIFIED)**. P13의 UI 결과(E07)는 구버전이라 재사용하지 않는다.

## 3. 과제와 사전 정답
정답은 P13 `stage-b-answer-key.json`(hono) 및 데모 소스의 직접 판독(아래)으로 **측정 전에** 고정한다.
| ID | 질문 | 대상 | 정답 |
|---|---|---|---|
| T1 | 두 함수 사이 정적 호출 경로 | hono H1 `setCookie`(`src/helper/cookie/index.ts:99`) → `_serialize`(`src/utils/cookie.ts:174`) | setCookie→generateCookie→serialize→_serialize (호출 3개) |
| T2 | 인자→매개변수 전달 | H1 `value`의 3 구간(S1 setCookie→generateCookie, S2 generateCookie→serialize, S3 serialize→_serialize) | 3구간 모두 `value`→`value` |
| T3 | 어려운 사례(부정 결과 포함) | hono H2 `Hono.request`(`src/hono-base.ts:518`) → `compose`(`src/compose.ts:15`) | request→fetch→#dispatch→compose (호출 3개). P13에서 모든 도구 실패 사례 |
| T4 | 소속·관련 구성 요소·소스 위치 | demo `CheckoutService.priceCart`(`src/app/checkout.ts:30`) | 직접 호출 4개: calculateSubtotal(pricing/subtotal.ts), applyDiscount(pricing/discount.ts), estimateShipping(shipping/shipping.ts), addTax(pricing/tax.ts); 호출 지점 소스 위치 4개; 인자: `subtotal`→applyDiscount `subtotal`, `couponCode`→`couponCode` |
과제 선택은 P13 정의에서 가져왔고 결과 보기 전에 고정했다. 과제를 추가·삭제하지 않는다(T3 같은 실패 사례 포함).

## 4. 지표 (과제×조건)
1. 자동 제공 여부: **Y**(도구 출력만으로 정답 전체) / **P**(일부) / **N**(없음).
2. 정확성·완전성: 정답 호출/구간 중 복원된 비율, 정답에 없는 추가 항목 수.
3. 필요한 정보 종류와 **수동 소스 판독이 필요한지**(필요하면 "코드 읽기로 해결 가능"으로 따로 표기, 실패 아님).
4. 스크립트 기준 조작 수 = 정의된 질의 단계 수: V는 연산 호출 수(정의/참조/call-hierarchy 요청 1회=1), C는 분석 1회+경로·간선 질의 1회씩. 사람의 실제 비용이 아니다.
5. 실패·환경 차단 기록.
컨텍스트 유지 등 UI 속성은 평가하지 않음(UNVERIFIED).

## 5. 실행·제외·반복
분석은 조건·과제당 1회 + 결정성 확인용 2회 반복(총 3). hono는 Depth 1과 2 각각(T1/T2는 Depth 2에서 정답 경로가 닿는지 확인; 사전에 "경로 노드가 Depth 내에 없으면 해당 Depth에서 N"이라고 정함). 분석 시간은 부수 정보로만 기록하고 비교 지표로 쓰지 않는다. 제외 기준 없음. 실패는 보존.

## 6. 성공·실패
정답 복원율이 기준. "Cogic이 낫다"를 판정하지 않는다 — 사전 기대: C는 T1·T2·T4에서 Y/P, T3에서 P 또는 N(P13 H2 결과); V는 호출 경로는 call hierarchy 반복으로 Y(수동 단계 많음)이나 인자 구간은 P. 이 기대와 다르면 그대로 보고.

## 7. 한계
사용자 연구 아님; UI 미구동; V는 API 모사; 단일 장비; 두 프로젝트; Trace Function Flow 미실행; 조작 수는 스크립트 정의.
