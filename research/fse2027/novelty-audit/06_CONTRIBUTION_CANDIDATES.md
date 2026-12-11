# 06. Contribution Candidates (Phase E) — 기존 C1–C3에 비종속
공통 한계: 문헌 확인이 스니펫 수준(03 참조)이라 모든 "선행연구와의 차이"는 잠정이다.

## K1. 관계 보존 투영 계약 (Relation-preserving projection contract)
- 분류: **PROMISING BUT UNDER-VALIDATED** (종류: 데이터 모델/의미 계약)
- 문제: 접힘·줌으로 추상화한 뷰에서도 집계 간선이 원본 관계로 환원 가능하고 개수 의미가 모호하지 않게.
- 구현 근거: semanticProjection.ts(분석 그래프 불변, members 보존), checkEdgePartition(모든 관계가 drawn/internal/excluded 중 정확히 하나), checkDrawnEdgeKinds, aggregateEdges(count=고유 관계 ID 수), edgeFocus(member 기반 가시성).
- 최근접 선행: 다중 수준 호출 행렬(집계), ExplorViz, SHriMP. 차이(잠정): 분할 불변식을 실행형 검사로 정의하고 줌·포커스·두 렌더러 전반에 일관 적용. 단순 조합을 넘어서는 부분: 불변식이라는 *계약*.
- 기존 검증: 단위 테스트에서 partition 검사 호출(edgeFocus/layoutTransition 테스트). 실제 대형 그래프에서 위반 0건인지의 체계적 보고는 확인하지 못함.
- 미검증: 사용자가 관계 환원 가능성을 활용하는지, 오류 탐지 효과.
- 반대 근거: 집계 시 member 보존은 흔한 구현일 수 있음(선행 미조사). 불변식 검사는 형식 증명이 아님.
- 예상 반론: "엔지니어링 위생일 뿐 새로운 기법이 아니다."
- 활용: 논문의 중심 기술 서술 후보(기능이 아닌 속성으로 서술 가능).

## K2. 증거 상태가 붙은 실행-정적 귀속 (Evidence-attributed runtime-to-static mapping)
- 분류: **PROMISING BUT UNDER-VALIDATED** (분석/표현)
- 문제: 샘플링된 DAP 스택을 정적 관계에 귀속하되 불확실성을 숨기지 않는다.
- 구현 근거: mapRuntimeFrame(범위 포함 최소 span, 이름 무시, mapped/ambiguous/unmapped), buildRuntimeObservation(관계 분류 matches-static/runtime-only/unresolved, 증거 `observed-stack-adjacency`), projectObservation(uncertain 후보 간선 별도 범주), compatibleObservation(revision·depth·끝점 일치 때만), UI 문구 "static only ≠ 미실행".
- 최근접: Holmes & Notkin(정적/동적 간선 분할), Lhoták(차이 분석), Dbux(전수 계측). 차이(잠정): IDE 디버거 샘플을 쓰고 매핑 실패를 범주로 보존, 정적 도달성 범위 내에서 상호작용. 더 약한 점: 전수 증거 아님.
- 기존 검증: R06-A 단일 실행(4 샘플 모두 매핑, Static+Runtime 1/Static Only 2/Runtime Only 0/Uncertain 4), 런타임 생명주기 테스트. 정확도/재현율 평가 없음.
- 미검증: 매핑 정확도, ambiguous 발생 빈도, 사용자가 uncertain을 올바르게 해석하는지.
- 반대: 문제 정의가 기존 정적-동적 대조와 동일할 수 있음; 샘플링으로 인한 낮은 커버리지.
- 반론: "Holmes & Notkin 이후 새로울 것 없음."

## K3. 단일 그래프 정체성 위의 다중 뷰 (Shared identity across views)
- 분류: **INTEGRATION CONTRIBUTION**
- 근거: 동일 노드/간선 ID가 투영·줌·포커스·경로·런타임·지표에 쓰임; resolveExternalDuplicates가 공통 전처리, 이름 비교 금지·증명 가능 시에만 병합·ambiguous 보존.
- 선행: 협응 다중 뷰 일반(미조사). 차이: 정체성 규칙의 명시와 반복 버그 수렴 이력(추론). 증거: 통합 테스트 존재(확인 범위 제한).
- 반론: 좋은 소프트웨어 설계이지 연구 기여가 아니다. 단독 주장 곤란, K1·K2의 기반으로 서술.

## K4. 렌더러 비의존 기하 모델과 지표, 레이아웃 부정 결과
- 분류: **ENGINEERING CONTRIBUTION** (부정 결과 보고는 INSUFFICIENT EVIDENCE)
- 근거: edgeRoute.ts 공유 앵커/경로, geometryMetrics(길이·꺾임·교차·겹침), C2/C3 실험(ELK −38% 교차 +86% 면적, refined 채택 보류). 사후 임계값이라 holdout 필요하다고 문서가 인정. 사용자 평가 없음.

## K5. 컴파일러 시그니처 기반 인자→매개변수 관계 데이터
- 분류: **INSUFFICIENT EVIDENCE**(선행 조사 안 함). 정보는 R06-B에서 직접 UI로 관측됨(Cogic만 제공)이나, 연구적 신규성은 데이터플로 시각화 문헌 미조사로 판단 불가.

## K6. Semantic Zoom 4레벨/히스테리시스 — **ALREADY ESTABLISHED IN PRIOR WORK(개념)**, 구현은 ENGINEERING. 임계값은 "잠정".
## K7. Architecture Health 지표 — **ALREADY ESTABLISHED**(Martin 지표, Tarjan SCC). 신규 지표 없음.
## K8. 내보내기 메모리 원인(CSS 변수 86%) — **ENGINEERING**, 일반 통찰이나 학술 기여 낮음.
## K9. Provenance 상태 규칙(추측 금지) — **ENGINEERING / INSUFFICIENT EVIDENCE**.
