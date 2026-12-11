# 08. 데모 시나리오 후보

원칙: 아래는 **계획**이다. "검증됨"은 근거가 있는 항목만 표시했다. 실제 화면에서 이번 감사 중 재현한 것은 없다.

## S1. 인자가 어떤 매개변수로 흘러가는가 (데모 워크스페이스)
- 질문: `priceCart`로 들어간 값이 가격 계산 함수들의 어느 매개변수까지 전달되는가?
- 대상: `docs/demo-workspace/src/app/checkout.ts`, pricing/*(P25 데모 GIF가 `priceCart` 선택을 보여 줌)
- 기능: dataflow 간선(`@@arg#i`), Inspector 구간 표시, Multi-Focus, Source navigation
- 기대 결과: 호출 지점의 인자 → 대상 매개변수 구간 표시, 소스 이동
- 검증 여부: P13에서 구버전으로 "인자 전달 구간 확인"(E07, 예제 3/3), P25 GIF로 v0.2.0 화면 녹화(E19). **v0.2.0 과제 판정은 미수행**
- 경쟁 도구: VS Code(정의 이동 후 읽기), Trace Function Flow(호출식까지)
- Figure: Inspector 화면(`docs/media/param-flow-p23.png`, `inspector-p23.png`)
- Screencast: 가능(`cogic-demo-p25.gif` 존재)
- 한계: dataflow는 인자 바인딩만; 일반 데이터 흐름 아님

## S2. 두 함수 사이 가능한 호출 경로 + 실제 디버깅 관측 비교 (Graph Debugger)
- 질문: Start → End 호출 경로가 정적으로 존재하는가, 디버깅 중 실제로 어떤 관계가 관측됐는가?
- 대상: `docs/demo-workspace/src/debug/compareDemo.ts`, `priceBreakdown.ts`, `.vscode/launch.json`
- 기능: Static reachability / 대표 경로, Runtime Observe Start–End, Compare(Static+Runtime / Static Only / Runtime Only)
- 기대 결과: 관측된 관계는 Static+Runtime, 샘플에 없는 정적 경로는 Static Only(= "관측되지 않음")
- 검증 여부: CI DAP E2E 통과(E16), 데모 GIF 존재. 분류 정확도 평가는 없음(R2)
- 경쟁: VS Code Call Stack은 정확하지만 구조 뷰와 연결 안 됨(E07, 구버전)
- Figure: `graph-debugger-compare.gif`, `graph-debugger-static/runtime.gif`
- Screencast: 가능
- 한계: Runtime은 stop 샘플. Static Only를 "실행되지 않음"으로 읽으면 안 됨. 샘플링 중간 호출 누락 가능

## S3. 큰 코드베이스를 다중 스케일로 탐색하고 결과 공유 (hono + Export)
- 질문: 이 함수가 어떤 파일·폴더 구성요소에 연결되는가? 분석 결과를 동료에게 어떻게 전달하는가?
- 대상: hono(`src/helper/cookie/index.ts`, Depth 1–2; P11/P13 고정 커밋 `cd50668`)
- 기능: Semantic Zoom Folder→File→Symbol→Detail, Focus, Architecture Health(fan-in/out), Export Inspector(HTML Report, Graph Data v2)
- 기대 결과: 폴더 수준에서 구성요소 위치 파악 후 심볼로 줌인, 독립 HTML 보고서로 공유
- 검증 여부: hono 렌더 parity/export는 P16/P24에서 일부 실측(E11, E18). v0.2.0 hono 시나리오 전체는 미수행
- 경쟁: Find All References / 폴더 탐색(구조 관점 없음, 비교 근거 구버전)
- Figure: `semantic-zoom-p23.gif`, `architecture-health-p25.gif`, `export-inspector-p25.gif`, `export-report-p25.png`
- 한계: 메모리 8GB 장비에서 Depth 2 이상 위험; Architecture Health는 사용 그래프 지표이며 품질 점수 아님; H2 유형(클래스 속성 화살표 함수)은 호출 엣지 누락(E07)

## 권고
S1+S2를 데모의 중심(구체 과제 중심), S3은 확장성/공유. 가상 성공 서술 금지; 모든 화면은 `docs/media` 실제 녹화 또는 새로 녹화한 것만 사용.
