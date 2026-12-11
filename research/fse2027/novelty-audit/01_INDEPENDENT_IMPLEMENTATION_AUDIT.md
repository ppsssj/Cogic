# 01. Independent Implementation Audit (Phase A, blind)
방법: `src/`의 핵심 모듈 본문과 타입을 직접 읽음(semanticProjection.ts, edgeAggregation.ts, runtimeObservation.ts, observationProjection.ts, callPathAnalysis.ts, semanticZoom.ts, edgeFocus.ts, analyze.ts 일부, depth.ts, architectureMetrics.ts, geometryMetrics.ts, edgeRoute.ts, exportProvenance.ts). 모든 모듈을 같은 깊이로 읽지는 못했다: 아래 "깊이" 열에 표시.

## 1. 공통 데이터 모델 (가장 중요한 관찰)
`GraphPayload = {nodes, edges, fileValueUses}` (protocol.ts). 노드 ID는 `kind:file:declStart` 형태(analyze.ts mkId), 간선 kind는 calls/constructs/dataflow/updates/references 5종, dataflow 간선 label은 `param <- argText`(formatSafeDataflowLabel, spread tuple 색인·rest 매개변수 처리 포함). 이 하나의 분석 결과가 아래 모든 기능(투영·줌·포커스·경로·런타임 비교·아키텍처 지표·내보내기)의 입력이며, **분석 그래프는 어느 단계에서도 변형되지 않는다**(주석·구조 모두 명시; 표시 그래프는 파생).

## 2. 기능별 감사
| 기능 | 구현(직접 확인) | 입력→출력 | 연결 | 한계 | 일반 구현과 구별되는 점 | 깊이 |
|---|---|---|---|---|---|---|
| 분석기 | TS Compiler API, 체커로 시그니처/호출 해석, 어댑터(express/nest 등), SourceFile 캐시(항목·문자수 예산, 스캔 내성 폴백) | 파일→GraphPayload | 전체 입력 | TS/JS 한정, 동적 디스패치는 정적 해석 한계 | 일반적(컴파일러 API 호출 그래프) | 부분 |
| Depth | depth.ts: 의존 파일로 확장(Depth≥2는 AnalysisSession 공유) | 루트 파일→병합 payload | 모든 뷰의 범위 | "현재 그래프는 프로젝트 전체가 아님"을 UI에 명시 | 범위 한정을 사용자 상태로 노출 | 부분 |
| 외부 중복 해소 | findExternalDuplicates: 정규화 경로+선언 시작+범위 일치+해당 위치 분석 노드가 정확히 1개일 때만 alias, **이름 비교 금지**; 모호하면 그대로 두고 `ambiguous` 기록; 간선에 `resolvedFrom` 보존 | payload→표시 그래프 | 투영, 런타임 매핑, 아키텍처 지표가 공통 호출 | 증명 가능한 경우만 | 보수적 정체성 해소 규칙(명시적 증명 조건) | 직접 |
| Semantic Projection | 관계를 가시 대표(접힌 파일/폴더 그룹, 클래스 카드)로 투영 후 집계. **checkEdgePartition**: 모든 분석 관계 ID가 drawn members / group internal / excluded 중 정확히 하나에 속함을 검사; **checkDrawnEdgeKinds**: 집계가 kind·방향을 섞지 않고 member 끝점 보존 | payload+그룹 상태→DrawnEdge[] | Zoom, Focus, 렌더러 공통 | 불변식은 테스트(edgeFocus/layoutTransition 테스트에서 partition 호출)로 검증 — 외부 형식 증명 아님 | 집계 후에도 관계 단위 추적(members)과 분할 불변식을 코드·테스트로 유지 | 직접 |
| Edge Aggregation | aggregateEdges: 접힌 곳에서만 kind·방향·끝점·핸들 키로 묶음, 고유 관계 ID 수를 count(런타임 호출 수 아님) | VisualEdge[]→DrawnEdge[] | 투영 | count 의미 한정 | 개수의 의미를 명시 | 직접 |
| Semantic Zoom | folder/file/symbol/detail 4레벨, Auto(카메라 줌+이력 히스테리시스 밴드)·Manual, 임계값은 "잠정, 최적 아님"(글자 픽셀 크기 근거) | zoom→level | 투영만 변경, 데이터·ID·카메라 불변 | 임계값 미튜닝 | 줌 레벨을 *데이터 투영 레벨*로 정의하고 불변성을 계약화 | 직접 |
| Edge Focus / Multi-Focus | 포커스 집합(노드 ID·그룹 ID)→scope(원본 관계 ID)→집계 간선은 member 중 하나라도 scope면 가시, count는 전체 유지 | focus→visible edges | 투영 위, 레벨 전환에도 유지 | 표현 상태일 뿐 | 집계 후에도 원본 관계 기준으로 포커스 | 직접 |
| Inspector / Param mapping | 선택 노드의 dataflow 간선 label에서 `param <- arg` 표시 | 노드→관계 목록 | GraphPayload 간선 | 정적 텍스트 대응, 값 아님 | 컴파일러 시그니처 기반 인자-매개변수 정렬을 관계 데이터로 보유 | 부분(분석 함수 확인, UI 미확인) |
| Call path 분석 | callPathAnalysis.ts: Start/End 정적 도달성, 분기·병합 노드, 순환 성분, 대표 경로(제한: 경로 수·길이·탐색 단계, truncated 플래그), 정방향/역방향 도달 후보 | payload+끝점→분석 | Graph Debugger | "현재 depth 그래프" 범위 | 한계·절단을 결과 타입에 명시 | 직접(헤더·타입) |
| 런타임 관찰 | DAP 스택 스냅샷→프레임을 **경로 정규화+소스 범위 포함 최소 span**으로 심볼 매핑(이름 무시), 동률이면 ambiguous, 프레임 인접쌍→관계, 정적 간선과 pair 키로 대응: `matches-static / runtime-only / unresolved`, 증거 종류 `observed-stack-adjacency` | 스택→RuntimeObservation | 정적 그래프 ID 공유 | 샘플링(정지 시점만), 비동기·인라인 프레임 한계 | 실행 증거를 정적 노드 ID에 **매핑 상태 3종과 함께** 귀속 | 직접 |
| Compare 투영 | projectObservation: observed / staticOnly / uncertain(미해결 관계의 후보 caller→callee 정적 간선) / runtime-only overlay | 관찰+scoped edges→분류 | 정적 도달성 간선에 한정 | "static only ≠ 미실행" 문구 | 불확실 범주를 별도로 유지 | 직접 |
| 동기화 보호 | RuntimeSyncGuard(세션·리비전·epoch 단조 토큰)로 비동기 DAP 응답 무효화, compatibleObservation은 그래프 revision·depth·끝점 일치 때만 사용 | - | 런타임 | - | 엔지니어링 | 직접 |
| Architecture Health | 심볼/파일/폴더별 fan-in/out, Martin 불안정도, Tarjan SCC(반복형)+최단 예시 사이클, 점수·임계값 없음 | payload→지표 | 외부 중복 해소 공유 | 표준 지표 | 표준 지표를 동일 그래프에서 계산(새 지표 아님) | 부분 |
| Export / Provenance | 순수 규칙으로 git 사실→provenance 상태(verified/unverified/local-only/modified/unavailable), 정당화될 때만 permalink, 위치·버전 추측 안 함 | 사실→상태 | 내보내기 | git API 의존 | 내보내기 증거의 출처 상태화 | 헤더만 |
| Layout/Routing/WebGL | edgeRoute.ts: 두 렌더러(WebGL·React Flow)가 공유하는 canonical 경로/앵커(P18-B), geometryMetrics(길이·꺾임·장애물 교차·교차·겹침, 격자 근사 선형), obstacleRoute/routeRefiner | 간선→경로·지표 | 렌더러 공통 | 레이아웃 연구 트랙 일부 미채택(문서) | 렌더러 비의존 기하 모델 + 지표 | 헤더만 |

## 3. 기능 사이의 구조적 연결 (독립 관찰)
1. **단일 정체성 공간**: 분석 노드·간선 ID가 투영(members), 줌, 포커스(scope), 경로 분석, 런타임 매핑(`staticEdgeIds`), 아키텍처 지표에서 *같은 ID*로 쓰인다. 각 단계가 새 그래프를 만들지 않고 ID 참조로 파생 상태를 만든다.
2. **외부 중복 해소가 공통 전처리**: 투영, 런타임 관찰, 아키텍처 지표, 경로 분석이 모두 `resolveExternalDuplicates`를 호출 → 서로 다른 뷰가 같은 정체성 규칙을 쓴다(코드 확인).
3. **보수적 증거 규칙의 반복**: (a) 외부 중복은 증명 가능할 때만, (b) 프레임 매핑은 이름이 아닌 범위 포함으로 mapped/ambiguous/unmapped, (c) 불확실 간선은 별도 범주, (d) 집계 개수는 고유 관계 ID 수, (e) provenance는 추측 안 함. 불확실성을 숨기지 않고 타입에 올리는 설계가 일관된다.
4. **불변식의 코드화**: 분할 불변식(checkEdgePartition), kind 비혼합 검사 — 테스트에서 호출됨. 형식 검증이 아니라 실행형 검사.

## 4. 감사자 의견(잠정, 이후 단계에서 반증 대상)
- 개별 구성요소 다수는 표준 기법(TS 체커 호출 그래프, 계층 집계, Tarjan, Martin 지표, DAP 스택 읽기).
- 눈에 띄는 후보는 "하나의 분석 그래프 정체성 위에서 줌·집계·포커스·경로·런타임 비교가 *관계 보존 불변식*과 *증거 상태 분리*를 유지하는 구조". 그러나 이것이 연구 기여인지, 잘 정리된 엔지니어링인지는 문헌 비교 후 판단한다.
- 미조사 영역: Inspector UI 상세, Export 본문, WebGL 셰이더/레이아웃 알고리즘(canvasLayout 645줄), obstacleRoute 본문, 어댑터 세부. 이 영역에 대한 결론은 보류.
