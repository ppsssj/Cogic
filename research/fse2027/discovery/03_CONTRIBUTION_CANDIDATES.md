# 03. 기여 후보 (R07의 K1–K9와 별개로 다시 세움)

분류: STRONG / PROMISING–UNDER-VALIDATED / INTEGRATION / ENGINEERING / ESTABLISHED / INSUFFICIENT. 이번에도 **STRONG은 없다.**

| ID | 후보 | 근거(확인된 것) | 가장 가까운 선행 | 분류 | 비고 |
|---|---|---|---|---|---|
| N1 | **주장 책임성(claim accountability) 원리**: 화면이 내놓는 모든 주장(간선, 집계, 디버거 일치, 부재 표시)에 되짚을 근거(원래 관계 ID, 정확한 범위, 증거 상태)가 항상 붙고, 버린 것이 있으면 "제외"로 센다 | 분할 불변식(테스트 + 이번 probe 위반 0), 3상태 매핑, 증명 가능할 때만 병합, 출처 규칙, 경고 문구 | ExecWeave(원리), Holmes–Notkin, Lhoták(해석틀), CodEx·call matrices(롤업 일관성, 미확인) | **PROMISING–UNDER-VALIDATED** | 원리는 선행이 있어 **중심 신규성으로는 부적합**. "구현 방법과 사례"로는 가치 |
| N2 | 관계 보존 **투영 계약**(K1 재서술): 계층 집계에서도 모든 관계가 정확히 하나의 범주에 속하고, 초점·확대가 원본 관계 ID로 작동 | `semanticProjection.ts`, 테스트, probe | call matrices·CodEx(스니펫) | PROMISING–UNDER-VALIDATED | 선행 원문 미확인이 최대 위험 |
| N3 | **소스 범위 기반 런타임-정적 매핑 + 불확실 상태** | `runtimeObservation.ts`; 예제에서 "Matched by exact range"(P13 T4) | VS Code Code Map(스택 오버레이), Dbux, Lhoták | PROMISING–UNDER-VALIDATED (신규성 약화) | 실제 프로젝트 정확도 **미측정** |
| N4 | **인자→매개변수 구간별 흐름 간선(`dataflow`)과 탐색 UI** | P13: 비교 3도구 중 유일, 예제 3/3·실과제 3/4. 단 PARAM FLOW 목록 상위 20개에 든 덕에 성공한 경우 있음 | VS Code inlay hint(부분), CodeQL류 데이터 흐름(UI 아님), TFF(부분) | **PROMISING–UNDER-VALIDATED / 실용적 차별점** | 사용자에게 가장 직관적인 "다른 도구에서 얻기 어려운 정보". 광범위 선행 검색은 안 함 |
| N5 | 의미 계약 버전 + 계약 분리 채점 절차(U1) | P14-D 문서, 직접 실행 probe | Murphy–Notkin–Lan(현상), JS call graph 비교 연구(스니펫) | **ENGINEERING / 방법론** (평가 지면용) | 데모 논문 중심으로는 부적합, 별도 지면 후보 |
| N6 | 근거 기반 GT·fail-closed 평가 인프라(U2) | p1a–p1l | SWARM-JS 등 벤치마크(스니펫) | ENGINEERING (평가 자산) | 정확도 BLOCKED. 공개·검토 완료 전 주장 불가 |
| N7 | 실패·기각 기록과 상충관계(U4) + 레이아웃·라우팅·내보내기 메모리 원인 | 원자료 존재 | — | ENGINEERING (경험 보고) | 데모 4쪽에서는 1–2문장 |
| N8 | 통합 공통 그래프 정체성(K3 유지) | 같은 `GraphPayload`를 줌·초점·경로·런타임·구조 지표가 공유 | SCG(정보 모델) | INTEGRATION | 개별 기능 독창성이 낮을 때 데모의 정직한 틀 |
| N9 | 다단계 줌 자체 | — | SHriMP, ExplorViz, CodEx, call matrices | **ALREADY ESTABLISHED** | 중심 주장 금지 |
| N10 | 정적-동적 비교 개념 자체 | — | Lhoták, Holmes–Notkin | ALREADY ESTABLISHED | 중심 주장 금지 |
| N11 | 아키텍처 지표(Fan-in/out, 불안정도, SCC) | 구현 있음 | Martin 지표, Tarjan | ALREADY ESTABLISHED | |
| N12 | 접근성·배포(로컬 실행, MIT, VS Code 네이티브) | LICENSE, grep 확인 | CoGraph 등도 유사 | ENGINEERING / 실용 장점 | 게시 상태 미확인 |
| N13 | 개발 이력 자체(379커밋, 사전 등록·정정 보존) | git | — | INSUFFICIENT (연구 기여 아님, 신뢰성 보조) | |

## 새 후보를 만들며 버린 것
- **"Cogic은 탐색 연속성(D1)을 제공한다":** 줌·초점 중 상태 유지는 구현돼 있으나 사용자 연구나 과제 수행 측정이 없어 **기여로 세울 수 없음**(주장 불가).
- **"Cogic이 다른 도구보다 개발자의 이해를 돕는다":** 근거 없음. 금지.
- **"프레임워크 인식(React/Vue/Express/Nest)이 기여":** 어댑터 4종은 있지만 정확도 BLOCKED이고 유사 도구 조사 없음 → 엔지니어링으로 분류.

## 후보 사이의 관계 [추론]
N1은 N2·N3·(U5)를 하나로 묶는 **상위 원리**이고, N4는 사용자에게 가장 직접 보이는 **차별 능력**이다. 학술적 신규성은 N1·N2·N3 어느 것도 확정하지 못한다. 데모 논문에서는 "새 아이디어"보다 **"선행 원리를 코드 구조 탐색 도구에서 끝까지 구현하고 검증 가능하게 공개했다"**가 정직한 메시지다.
