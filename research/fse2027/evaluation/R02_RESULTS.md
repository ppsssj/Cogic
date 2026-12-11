# R02 결과 — Static/Runtime Compare 분류 계약 충실도

- 프로토콜 `R02_PROTOCOL.md`(871e8ff). 제품 v0.2.0. 하네스 `raw/r02/run-r02.cjs`, 보충 `run-r02-c10b.cjs`; 출력 `raw/r02/out/*.json`.
- **중요: 샘플은 VS Code DAP 세션이 아니라 Node `Error().stack`을 파싱한 프레임**이다. 실행(Node 실제 실행) → 원시 스택 → 프레임 매핑(`buildRuntimeObservation`) → Compare 투영(`projectObservation`) 4층을 분리해 기록했다. DAP 어댑터 동작은 검증하지 않았다(UNVERIFIED).
- 이 실험은 **분류 계약 충실도**이며 동적 precision/recall이 아니다.

## 결과: 사전 정의 검사 17건 중 17 PASS, 3회 반복 결과 동일
| 사례 | 기대 | 관측 |
|---|---|---|
| C1 direct 호출 entry→direct | Static+Runtime | 일치 |
| C2 정적 경로 2개 중 1개 관측 (entry→left) | multi→left 관측, 나머지 범위 밖 | 일치 |
| C2b entry→right | multi→right = Static Only | 일치 |
| C3 도달하나 미실행(dead) | Static Only | 일치 |
| C4 동적 디스패치 handlers[name]() | Runtime Only(dispatch→h1, 정적 calls 간선 없음) | 일치 — *스택 인접이지 직접 호출 증명 아님* |
| C5 콜백(forEach) | cb 대상 Static+Runtime 없음 | 일치(경로 없음: ok=false) |
| C6 분석 범위 밖 정적 관계 | 분류에 나오지 않음 | 일치 |
| C7 동일 범위 노드 2개(합성) | ambiguous → 관련 간선 Uncertain, observed 0 | 일치 |
| C8 소스 없음/미지 파일 프레임(합성) | unmapped, observed 0, unresolved>0 | 일치 |
| C9 START==END | 완료, 간선 0 | 일치 |
| S1/S2 | 분류 집합 ⊂ scoped·상호 배타 / 반복 동일 | 일치 |

Uncertain 간선은 합성 C7에서만 발생(실제 실행 fixture에서는 0). 시나리오당 unresolved(매핑 불가 프레임)=24(런타임/Node 내부 프레임 포함), 제외 처리됨.

## 관찰(채점 외) — C10 async
사전 지정 START=entry, END=asyncLeaf는 정적 경로가 없어 아무것도 관측되지 않음(기대와 무관한 시나리오 설계 결함). **사후 보충**(START=run, END=asyncLeaf, 비채점): 두 간선 모두 Static+Runtime. Node의 `at async` 프레임이 스택에 나타나 이 사례에서는 await 체인이 복원됐다. 일반 async/콜백 한계로 일반화하지 않는다.

## 주장 가능 / 불가
- 가능: "정의된 8개 사례 범주에서 Compare 투영은 사전 정의 분류 계약과 일치했다; 미관측 정적 관계를 'not observed'로, 스택 인접을 '직접 호출 미증명'으로 분리한다."
- 불가: 동적 정확도, DAP 실사용 동작, 다중 스레드·비동기 일반, 실제 실행 trace 완전성(샘플링 정지점만 반영).

## 위협 타당성
Node 스택 ≠ DAP; fixture 소규모·자작(기대값을 내가 정의); 합성 사례는 매핑 로직에 직접 입력; 단일 환경.
