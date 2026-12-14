# PRN-01A — Graph Navigation and Accessibility Verification

## A. 기준 및 기존 기록

| 항목 | 확인 |
|---|---|
| Worktree | `C:\dev\p13\cogic-refinement`, Git 최상위와 일치. 적용되는 `AGENTS.md` 없음. 시작 작업 트리 clean. |
| 기준 HEAD | `feat/product-refinement`의 `d1372ed398c9780ee52a21079c6847c20c4ab7cc` |
| 기준 main / PR | 원격 `github/main` 및 [Draft PR #116](https://github.com/ppsssj/Cogic/pull/116) base는 `7d9ec5c4c9a840a5edaf25a073da12535ca91d1f` (v0.2.0). `origin`은 기존 bundle. |
| 연구 기준 | Program Comprehension, 정합성 → 가독성 → 성능. `ppsssj/COGIC_FSE2027_Tool_Demonstrations`와 다른 worktree는 변경하지 않았다. |

PRA-02 및 PRI-01A/B/C, PRV-01A, PRM-01A의 계약, 변경 파일과 검증 결과를 대조했다. PRA-01 원본은 확보하지 못했다. I03·I05·I11의 범위는 이번 사용자 인계와 기준 브랜치의 코드를 근거로 했다.

- **I03.** P18-D의 경로 기반 라벨 배치와 declutter 개선은 과거 geometry 검증 결과다. 보이는 배지가 실제 포인터를 받는지는 별도 확인이 필요하다. `e2e/aggregate-inspector/run.mjs`는 React Flow DOM 중심이며 분리된 배지의 마우스, 일부 배지의 Enter, zoom 및 원본 멤버를 검사한다. 의도적으로 가려질 수 있는 형제 배지는 해당 분기에서 키보드로 열었다.
- **I05.** P18 및 P23의 Semantic Zoom·카메라·검색 기록은 해당 fixture와 빌드의 결과다. 현재 관심 대상의 실제 가시성과 Inspector 선택이 연속 탐색 중 어떻게 움직이는지는 검증 후보로 유지한다.
- **I11.** P24-C2의 export-viewport PASS 52/52, React Flow F6 레이아웃 PASS 3/3, 네 가지 F6 입력 **UNVERIFIED**, `wc-product` keyboard **UNVERIFIED**를 각 과거 조건에 귀속한다. F6의 WebGL 전용 geometry 호출은 React Flow 하네스 문제였다. P25 릴리스 기록의 해당 공백도 그대로다. 과거 PASS/FAIL을 현재 빌드에 적용하지 않았다.

## B. 현재 구현 및 계약

| 조작 및 결과 | 공통 계약 | WebGL 입력 | React Flow 입력 |
|---|---|---|---|
| 원본 관계와 집계 | `semanticProjection.projectEdges` → `aggregateEdges` → `CanvasPane`의 `edgeSelectionOf` / `selectAggregateWithContext` → `App.selectAggregate` → `AggregatePanel`. 배지 수는 고유 원본 간선 ID 수. | `GraphScene.hitTest/onClick`이 보이고 covered가 아닌 배지를 먼저 검사한다. `declutter`는 그룹 헤더와 큰 배지, overview 정책을 고려한다. | `AggregateEdge/AggregateBadge`의 `EdgeLabelRenderer` native button. `AggregateBadgeScale`이 zoom과 정지 후 declutter를 적용한다. covered 배지는 일반 상태에서 CSS로 pointer events가 꺼지고, focus-visible 또는 선택 상태는 별도 규칙을 따른다. |
| 그룹 헤더와 선 | 헤더/카드, 빈 그룹 몸체, 관계 선을 구분한다. | 배지 검사 뒤 헤더·child·카드, 이후 빈 그룹 몸체 또는 pane의 선 hit-test. 근접한 선 후보를 함께 보고할 수 있다. | 헤더의 DOM 입력과 `CanvasPane.rfGroupBody/rfEdgeAt`의 SVG stroke 탐색. pane·빈 몸체에서 선을 확인하며, 직접 `onEdgeClick`은 Runtime overlay 경로다. 선 겹침 후보를 WebGL처럼 반환하지 않는다. |
| 노드의 검색과 표시 | `App`은 검색 문자열과 submit token을 넘긴다. `CanvasPane.getSearchHitIds`는 이름·종류·파일·signature와 부모를 표시 대상으로 찾는다. Enter는 현재 표시 단계의 일치 노드 또는 대표 그룹에 같은 zoom으로 카메라를 이동한다. 원본 노드 선택은 별도 입력이다. | 화면 좌표는 scene과 실제 canvas에서 관측한다. View 컨트롤과 Edge Focus 사용 가능 여부를 현재 renderer에서 확인한다. | DOM/SVG와 viewport로 관측한다. 공유 Semantic Projection 및 fallback의 레벨 보존과, WebGL 전용 View 컨트롤·Edge Focus UI 제공 여부를 구분한다. |
| 표현 수준과 선택 | `levelGroupState`는 명시적 접힘을 유지한다. 수동 File/Folder에서 그 수준만 열어 둔 임시 상태는 다른 수준으로 가거나 Auto로 돌아오면 버려진다. 원본 선택 ID와 화면 대표 ID는 서로 다를 수 있다. `CanvasPane`은 같은 멤버 집합의 새 aggregate로 선택을 옮기거나, 유지할 수 없으면 관계 선택을 해제한다. | scene의 전이가 끝난 뒤 geometry와 실제 hit를 본다. Auto의 selection hold 등은 현 scope에서 관측한다. | 동일 관계/원본 ID 비교는 가능하다. WebGL 전이·geometry hook이 없는 것을 실패로 판정하지 않는다. |
| 키보드와 포커스 | Inspector의 native 버튼, 멤버별 원본 ID 및 원본 선언 이동은 공통이다. `App`의 Escape는 먼저 relation lens를 닫고, 그다음 selection-owned Focus를 지운다. 입력란 안의 Escape와 명시적 Edge Focus는 이 지우기 동작과 구분한다. | `GraphKeyboard`의 Graph 진입 버튼에서 `syncKeyboardControls`로 노드·멤버·그룹·배지와 route 버튼을 만든다. Enter/Space는 버튼 활성화 경로다. 가려진 배지도 keyboard controls에는 들어갈 수 있다. `positionFocus`는 keyboard target을 viewport 쪽으로 가져온다. | React Flow의 포커스 가능한 노드와 별도 native 배지 버튼을 실제 Tab으로 확인한다. `AggregateBadge.handleFocus`는 키보드에서 화면 밖 배지를 프레임하고, 활성화 후 동일 ID가 1초 안에 다시 마운트되고 body에 포커스가 있을 때 복원을 시도한다. 일반 관계 선에 WebGL과 동일한 별도 keyboard entry를 가정하지 않는다. |
| Focus, source 및 Export | `Inspector`와 `MultiSelectionInspector`에서 현재 노드·관계 및 원본 매핑을 대조한다. `App.openAggregateMember` → `activateGraphNode` → source open 경로. Export Inspector를 연 뒤 저장한 Graph Data의 분석 그래프와 표시 멤버를 같은 scope에서 확인하고 패널을 닫는다. | 선택과 Edge Focus는 별도 상태. 명시적 관계 Focus와 Ctrl/Cmd Multi-Focus를 각각 확인한다. | 지원하는 선택/Inspector 진입을 비교한다. 호환 renderer에서 Edge Focus 전용 버튼이나 WebGL 전용 키보드 route가 없으면 지원 범위로 기록한다. |

## C. 공통 fixture

[실제 analyzer 입력 workspace](../../e2e/prn-01a/fixture/tsconfig.json)는 두 파일, 고정 tsconfig, folder root 및 Depth 2를 사용한다. `fixture.mjs`는 별도 고정 GraphPayload로 file 2개, class 2개, method 1개, function 3개를 제공한다. 원본 후보는 `Navigator.inspect → measure`와 `follow → measure` 호출, `Navigator.inspect → Service` Type 참조, `chooseService → Service` Type + Value 참조다. 모델의 간선 ID는 `call-inspect`, `call-follow`, `ref-type`, `ref-value`다. 파일에 있는 고유 선언과 range에 연결했다. 실제 analyzer가 추가하는 관계와 자체 ID는 향후 회수한다.

두 파일을 접으면 `file-client → file-service`에 calls ×2 및 references ×2 형제 배지가 기대된다. 펼치면 `Navigator.inspect`는 class card의 실제 row이며 File/Folder 표현에서는 파일/폴더로 대표될 수 있다. 배지 근접 및 헤더 교차는 이 모델을 기준으로 상대 배치와 zoom을 바꿔 관찰할 조건이다. 고정 모델은 새 badge나 renderer 기능을 임의로 추가하지 않는다. 실제 화면에서 특정 겹침이 생긴다고 단정하지 않는다.

## D. I03 및 I11 검증 매트릭스

실행 환경 전체는 **ENVIRONMENT_BLOCKED**다. 표의 WebGL과 RF는 실제 제품 입력의 개별 결과다. `pointer.mjs`의 좌표 probe, native mouse click, 결과 검사기를 준비했다. WebGL debug 훅은 좌표·hit 예측의 보조 증거이며 RF는 DOM을 사용한다.

| 사례 | 판정 기준 | WebGL | RF | 이번 오프라인 증거 |
|---|---|---|---|---|
| T01 분리 badge | 개별 시각 표시, center hit, 한 번 눌렀을 때 원본 집계 선택 | NOT_RUN | NOT_RUN | oracle 대조 |
| T02 형제 badge | calls와 references를 각각 누르고 서로의 구성원을 구분 | NOT_RUN | NOT_RUN | 두 sibling의 모델 분리 PASS |
| T03 헤더 인접/겹침 | 실제 겹침과 중심점, 표시/covered 상태, 입력 우선순위 기록 | NOT_RUN | NOT_RUN | 코드 확인. 조건 미성립 시 UNVERIFIED |
| T04 확대·축소 | 같은 원본 badge의 visibility와 입력 대상이 zoom 전후에 맞는지 확인 | NOT_RUN | NOT_RUN | 코드 확인 |
| T05 declutter-hidden | hidden badge 자체는 pointer를 받지 않는지 확인. 같은 집계를 여는 밑의 선과 배지 클릭을 구분 | NOT_RUN | NOT_RUN | 렌더러별 가림 규칙 확인 |
| T06 구성원 | 실제 선택 ID와 현재 Inspector 멤버 ID 전부 동일 | NOT_RUN | NOT_RUN | 집계의 멤버 partition PASS |
| T07 수·kind·방향·문맥 | 모델이 보존되고 선택 panel에 올바른 member 문맥이 나오는지 확인 | NOT_RUN | NOT_RUN | 실제 투영 함수 및 정적 AggregatePanel PASS |
| T08 잘못된 대상 거부 | 다른 badge/헤더/기존 stale selection을 통과시키지 않음 | NOT_RUN | NOT_RUN | 합성 음성 대조 PASS |
| K01 Tab 진입/탐색 | Graph overlay 또는 native DOM에서 실제 Tab으로 노드·그룹·배지에 도달 | NOT_RUN | NOT_RUN | 코드 확인 |
| K02 Enter/Space/관계 | 해당 renderer에서 지원하는 control로 선택한 원본 대상이 Inspector와 일치 | NOT_RUN | NOT_RUN | 코드 확인 |
| K03 포커스 유지/복귀·Escape | 실제 active element, focus-visible과 스크롤/카메라, lens 종료 및 선택 해제를 단계별 확인 | NOT_RUN | NOT_RUN | 코드 확인 |
| K04 source/Export 동등성 | 같은 원본 선언 path/range와 같은 scope의 Graph Data 비교 | NOT_RUN | NOT_RUN | 같은 고정 scope에서 Graph Data 모델 PASS |

## E. I05 연속 탐색 및 실제 결과

공통 기록 필드는 적용된 request/revision, root·Depth, 검색 대상 원본 ID, 선택 노드/관계 ID, 화면 대표와 실제 visibility, Inspector 대상, renderer·viewport·zoom·표현 수준, 명시적 및 투영 그룹 상태, Focus와 Multi-Focus다. revision을 직접 확보하지 못하면 요청과 Export identity만 기록하고 빈 값을 지어내지 않는다.

| 단계 | 판정 |
|---|---|
| 1. Generate 또는 고정 load | Depth 2와 fixture root 검증. 실제 분석 request와 고정 모델은 증거에 별도 표기. |
| 2–4. 검색, 프레이밍, 선택 | `Navigator.inspect` 입력 → Enter로 카메라 이동 확인 → 실제 row 또는 대표를 별도로 관찰 → 보이는 원본 row를 사용자 입력으로 선택하고 Inspector ID 대조. |
| 5–6. 관계/배지와 Focus | 원본 ID 집합으로 선정한 배지를 입력해 Inspector의 전체 구성원을 대조. 원본 관계 Focus와 Ctrl/Cmd Multi-Focus를 구분해 변화 기록. |
| 7–9. Zoom/레벨/그룹/복귀 | Symbol·File·Folder, Auto 전환을 분리하고 명시적 접힘을 적용. 다시 나타난 원본 대상과 LOD 대표, 현재 선택 ID와 원본 멤버 집합을 확인. |
| 10–11. source·Export | 정의 위치를 실제 편집기에서 확인하고 그래프로 돌아옴. 같은 scope에서 Graph Data의 원본 간선/표시 요약, 분석 identity 대조. |

실제 연속 사용자 입력 및 VS Code 통합 실행은 **NOT_RUN**이다. 고정 모델에서는 class member → file/folder 대표 전환, 명시적 접힘의 우선순위, Focus 후 원본 member 수 유지, 같은 모델의 Graph Data 토폴로지가 통과했다. 원본 선택 상태가 유지되면서 원본 row가 가려지는 것은 모델에서 설명 가능한 정책이다. 실제 사용자가 복귀할 때 원래 목표를 쉽게 찾을 수 있는지는 별도 I05 검증 공백이다.

## F. 발견 사항

- **제품 결함:** 이번 단계에서 실제 입력으로 재현한 신규 결함은 없다.
- **의도된 정책:** 숨겨진 원본의 대표 그룹 프레이밍, 수동 수준 내부의 임시 펼침 초기화, 명시적 접힘 보호, 동일 멤버 집합으로만 aggregate 선택을 이전하는 동작을 확인했다.
- **UX 후보:** 검색 Enter 후 대표 그룹만 보이는 경우의 사용자가 느끼는 복귀 비용과 그 시점의 선택/접근 차이를 후속 실험에서 관찰한다.
- **HARNESS_ISSUE:** 과거 React Flow F6에서 WebGL geometry 호출, Focus harness의 모든 group 펼침 가정, PARAM FLOW의 과거 selector 가정은 이미 기록된 하네스 문제다. 현 renderer 미실행을 제품 실패로 바꾸지 않았다.

## G. 누적 diff 및 회귀

실제 `main` 대비 기존 PR 누적 diff에서 analyzer, 관계 생성, Architecture Health 계산, Runtime projection, CanvasPane/scene 및 protocol은 변경되지 않았다. Export v2는 같은 키·수치·관계 serializer를 유지한다. 기존 UI/HTML 표현 변경을 PRI-01A/B/C 계약과 대조했다. PRV-01A는 경로·정의·호출·Export·repo 선행 검사와 음성 대조를 추가했고, PRM-01A는 별도 스크립트 및 700MiB 보호선이다.

| 경량 검증 | 결과 |
|---|---|
| PRN 고정 모델·정적 UI·합성 포인터 oracle | 6 PASS. [원본 TAP](../../e2e/prn-01a/evidence/fixed-model.tap) |
| PRI-01A / PRI-01B / PRI-01C | 각각 12 / 14 / 4 PASS. PRI-01C는 이번에 정적 렌더링만 재실행했다. |
| 기존 projection, semantic zoom, group body, edge focus/hit, selection, Architecture, Export 단위 | 93 PASS |
| PRV-01A | 기본 suite 8 PASS. 선택적 analyzer는 이번 실행에서 SKIP. 실제 cache hit로 집계하지 않는다. |
| PRM-01A | 합성 topology/identity, 안전 중단과 누락 로그/이벤트 조인 PASS. 실측 helper는 재실행하지 않았다. |

**보안 검사.** PRN 시작 HEAD의 GitGuardian Security Checks는 실패했고, 공개 검사 요약은 PRV-01A provenance fixture를 가리켰다. 해당 코드는 로컬 Git fixture에 고정된 모의 userinfo를 넣고, 스냅샷·HTML에서 그 값이 사라지는지 검사한다. 운영 자격 증명이나 원격 인증에 사용하는 값은 코드 검토에서 확인되지 않았다. 검사 실패는 유지되며 비공개 경보 세부 내용은 확인하지 못했다. 문자열은 이 보고서·실행 출력에 재인용하지 않았다.

## H. 환경 차단과 미실행

작업 시작 가용 메모리는 872MiB였다. 경량 테스트 전 확인한 값은 대체로 약 999–1,010MiB였고 후속 테스트 종료 표본은 869MiB였다. PRM의 sampler 부하 및 이전 작은 Chromium 실행에서의 하락 폭을 고려했다. 현재 HEAD와 일치하는 실행 가능한 VS Code 빌드/VSIX를 발견하지 못했다. 로컬 설치 디렉터리는 과거 버전이었다. 두 renderer는 동시에 또는 단독으로 실행하지 않았고, 새 Chromium fixture도 실행하지 않았다. 기존 PRI-01C 격리 브라우저 검증과 PRN의 고정 모델 증거는 별개다.

누적 미실행은 실제 VS Code UI, 실제 DAP 수명주기, 전체 분석 결과의 전후 비교, 두 renderer 통합, 전체 빌드·타입 검사, Export E2E, 큰 프로젝트 및 W3다. Phase E 및 W3의 237개 계획 슬롯에 변경이 없다.

## I. 후속 범위

현재 확인된 코드 경로만으로 제품 수정을 승인할 근거는 없다. 준비된 동일 빌드와 검증된 여유 메모리를 확보하면 소형 fixture에서 각 renderer의 T01–T08과 K01–K04를 순차 실행한다. 그때만 명시적 사용자 입력 후 잘못된 선택, 재현 가능한 포커스 유실 또는 소스 이동 실패를 별도 독립 결함으로 분리한다. GitGuardian fixture 신고는 보안 검사 담당자가 증거를 확인한 뒤 기존 개인정보 테스트의 목적을 유지하는 방식으로 별도 처리한다.

## J. Phase E 인계

[fixture 및 native 입력 드라이버 절차](../../e2e/prn-01a/README.md)에 명령, 현재 selector, renderer별 좌표 원천, evidence 필드를 기록했다. WebGL geometry/hit 훅은 보조 관찰이다. React Flow는 DOM/SVG와 실제 입력을 사용한다. 숨겨진 배지와 선 클릭이 같은 집계를 열 수 있으므로 선택 ID만으로 badge 접근을 판정하지 않는다. 검색 결과의 카메라 이동, 원본 선택, 표시 대표를 각각 한 항목으로 기록한다. 과거 Phase D, v0.2.0 자료와 연구 원자료를 보존했다.
