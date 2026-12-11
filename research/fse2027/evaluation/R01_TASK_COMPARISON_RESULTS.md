# R01 결과 — Script-based task comparison (사용자 연구 아님)

- 프로토콜 `R01_TASK_COMPARISON_PROTOCOL.md`(871e8ff). 하네스 `raw/r01/run-r01.cjs`; 출력 `raw/r01/out/r01-results.json`. 하네스 결함으로 폐기한 중간 실행은 `RUN1-harness-defects`, `RUN2-sighelp-defect`로 보존(원인: 경로 구분자·hono `tsconfig` `"files": []`·signature help 매개변수명 처리 오류; 모두 측정 도구 결함이며 제품 결과 아님).
- **조건 V는 VS Code UI가 아니라 TypeScript language service API 호출**(내장 call hierarchy·signature help의 기반). Trace Function Flow 등 외부 도구는 **미실행**(기능 부재를 주장하지 않음). C = v0.2.0 분석기 GraphPayload + `analyzeCallPaths`(웹뷰가 그리는 데이터; UI 미구동).
- 프로토콜의 T1·T2(hono `value` 인자 흐름)는 하나의 하네스 레코드(T1)에서 함께 측정했다.

| 과제 | V (language service) | C (Cogic v0.2.0) |
|---|---|---|
| T1 setCookie→_serialize 호출 경로 | 도달: 수동 3 요청(호출 계층 확장 3회)으로 경로 복원 | Depth 1: 도달 불가(경로 일부만; 사전 정의대로 N), **Depth 2: 도달, 대표 경로 정답 일치** |
| T2 `value` 인자 3구간 | signature help가 매개변수 *이름*만 제공(구간별 값 흐름 없음) | Depth 2: 3구간 모두 dataflow 간선 존재(라벨에 `value`); Depth 1: 2구간 |
| T3 hono `request`→`compose` | 측정 하네스에서 2 요청 내 미도달(`this.fetch` 경유 호출을 따라가지 못함 — 원인 미분석, V 프록시 한계일 수 있음) | Depth 1: 일부 간선, **Depth 2: 도달, 경로 일치** |
| T4 demo `priceCart` 직접 호출 4개 | 4개 모두 제공(호출 계층 1회) + 매개변수명 | 4개 호출 간선·applyDiscount 인자 dataflow 존재 |

분석 결정성: 3회 반복 그래프 해시 동일. 분석 시간은 부수 정보(`r01-results.json`), 비교 지표 아님.

## 해석 한계(사전 기대와의 관계)
사전 기대(C는 T3에서 P/N 가능)와 달리 Depth 2에서 T3 경로 복원. 이는 Depth 설정에 의존하며 Depth 1에서는 미달. 자동 제공 vs 과제 해결은 분리: V는 사람이 호출 계층을 반복 확장하면 T1/T4를 풀 수 있고(실패 아님), C는 Depth를 맞추면 한 번의 질의로 경로를 제공.

## 주장 가능 / 불가
- 가능: "스크립트 수준에서, 지정 과제의 정답 호출 경로·인자 구간이 Cogic 그래프에서 Depth 2로 복원되었다; language service 기반 V는 일부(T1,T4)를 수동 탐색으로 복원했다."
- 불가: 이해·생산성·인지부하·시간 우월, VS Code UI 대비 우월, 타 도구 기능 부재, 사용자 효용.

## 위협 타당성
4개 과제·2개 코드베이스, V는 UI 아님, 과제 정답을 내가 정함(P13 키 재사용), 조작 횟수는 스크립트 요청 수일 뿐 사람 조작 수 아님, T3 V 실패 원인 미규명.
