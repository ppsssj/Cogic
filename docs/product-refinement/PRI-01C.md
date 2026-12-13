# PRI-01C — PARAM FLOW Interaction and Accessibility

작업 경로는 `C:\dev\p13\cogic-refinement`, 브랜치는 `feat/product-refinement`다. 기준 HEAD는 `250a8a5737dcb2b5c2d546e23266ed172ca83a08`이며, 구현은 기존 [Draft PR #116](https://github.com/ppsssj/Cogic/pull/116)의 독립 후속 커밋으로 기록한다.

## A. 기존 구현과 개선 범위

`InspectorPanel`에서 `PanelChevron`만 `.panelToggleBtn` 안에 있고 제목 span은 버튼의 sibling이었다. Chevron 토글 자체는 이미 동작했다. 제목과 행의 빈 공간을 눌러도 같은 동작을 할 수 있게 PARAM FLOW의 클릭 영역을 넓혔다.

`cg.inspector.sections`는 기존 저장 키다. flow 기본값은 접힘이며 저장된 값은 `loadSectionState`에서 읽는다. 활성 Flow 미리보기가 있으면 저장된 접힘 상태보다 자동 펼침이 우선했다. 새 구현은 미리보기가 이미 펼친 패널도 사용자가 접을 수 있게 한다. 현재 미리보기의 자동 펼침만 억제하고 관계 Focus는 계속 유지한다. 새 미리보기는 기존처럼 자동으로 패널을 펼칠 수 있다.

## B. DOM 및 이벤트 계약

| 항목 | 변경 전 | 변경 후 |
|---|---|---|
| PARAM FLOW 헤더 | 헤더 → 제목 wrapper → chevron 버튼과 제목 span | 헤더 → 전체 너비의 native button → chevron과 제목 span |
| 클릭 대상 | chevron 버튼 | 제목, chevron, 헤더의 토글 영역 전체 |
| 인접 action | 헤더의 별도 action wrapper | action wrapper는 토글 버튼의 sibling. 현재 PARAM FLOW에는 인접 action이 없다. |
| 토글 처리 | 버튼의 onClick | 버튼의 단일 onClick. 제목 또는 헤더의 별도 이벤트 처리 없음 |
| 상태와 이름 | `aria-expanded`, `Expand PARAM FLOW` 또는 `Collapse PARAM FLOW` | 동일. 하단 배치의 접힌 제목은 `Flow`이며 전체 접근 가능한 이름을 유지 |
| 포커스 | chevron 버튼에 Tab 접근 | 같은 버튼에 Tab 접근. 전환 중 버튼 노드를 유지하고 포커스 표시를 전체 영역에 적용 |

Inspector 전체 접힘은 별도의 기존 동작이다. 이 상태에서는 PARAM FLOW 헤더도 숨겨진다. MultiSelectionInspector의 Internal/External Param Flow는 기존 `details`를 사용한다.

## C. 변경 파일 및 함수

| 파일 | 변경 |
|---|---|
| `webview-ui/src/components/Inspector.tsx` | `InspectorPanel`에 flow 호출부만 사용하는 `fullRowToggle` 옵션을 추가했다. 기존 `PanelChevron`은 방향과 펼침 상태에 따라 같은 아이콘을 렌더링한다. `toggleFlowSection`은 실제 표시 상태의 반대를 기존 저장 상태에 반영한다. `collapsedFlowPreview`는 사용자가 접은 현재 미리보기에 한해 자동 펼침을 억제한다. |
| `webview-ui/src/components/Inspector.css` | flow 헤더 여백을 버튼 영역으로 옮겼다. 기존 간격과 색에 맞춰 제목 줄바꿈, 좁은 너비, 수평 접힘 및 `:focus-visible`을 처리한다. |
| `webview-ui/scripts/param-flow-toggle.test.mjs` | 실제 Inspector를 정적 렌더링해 기본/복원 상태, 제목 구조, 가로 축약, 다른 섹션의 DOM과 기존 흐름 행을 확인한다. |

## D. 접근성 및 클릭 검증

정적 테스트 4개와 격리된 **headless Chromium 실제 브라우저 fixture**를 각각 실행했다. 브라우저 fixture는 실제 Inspector와 CSS에 두 dataflow 간선을 주입한다. Vite나 VS Code는 사용하지 않았다. 브라우저에서 폴링한 `aria-expanded`와 body의 유무를 대조하고, MutationObserver로 입력당 상태 변경 횟수를 셌다.

| 항목 | 정적 확인 | 실제 Chromium 확인 |
|---|---|---|
| T1 초기 펼침/이름 | PASS · 기존 기본값은 접힘. 저장값 `flow:true`와 미리보기에서 펼침, `Collapse PARAM FLOW` | PASS · 기본 접힘에서 펼치고 body와 이름 확인 |
| T2 접힘/aria-expanded | PASS · `false`, `Expand PARAM FLOW`, body 없음 | PASS · 실제 버튼 전환 후 일치 |
| T3 제목, T4 빈 공간, T5 Chevron | DOM 포함 관계 확인 | PASS · 각각 클릭 후 상태 변경 한 건. 빈 공간의 hit target은 버튼 |
| T6 Enter 및 Space | native button 및 단일 click 경로 확인 | PASS · 두 키로 각각 접기/펼치기, 입력당 상태 변경 한 건. Space 접힘 때 viewport와 Inspector 스크롤 위치 동일 |
| T7 Tab, 포커스 유지 | 헤더에 토글 하나 | PASS · Tab으로 토글 도달, `:focus-visible` outline 존재, 접힘과 펼침 후 버튼이 activeElement 유지 |
| T8 인접 action | 토글과 action wrapper가 형제 | PASS · 같은 `InspectorPanel`에 시험용 sibling action을 주입. Tab 이동, Enter/클릭으로 action만 실행. 제품의 Flow에는 action 없음 |
| T9 좁은 Inspector 및 수평 접힘 | PASS · 하단의 축약 `Flow`와 전체 accessible name | PASS · 195px 폭 요청에서 버튼/제목의 가로 오버플로 없음. 하단 접힘에서 `Flow`와 헤더 높이를 채우는 버튼 확인 |
| T10 저장 상태 복원 | PASS · 저장된 true 및 false 각각 확인 | PASS · 브라우저에서 펼침 저장 후 reload하여 복원 |
| T11 다른 섹션 | PASS · Selected Node 제목은 기존 chevron 버튼 밖에 위치. Inspector 전체 숨김 시 flow 헤더 없음 | PASS · Selected Node chevron은 토글. 제목 클릭은 상태 유지 |
| T12 기존 인자 대응/관계 수 | PASS · 주입한 간선 두 개로 두 mapping이 표시 | PASS · 재펼침 후 두 mapping 유지. Flow 선택이 원래 edge ID와 source/target을 Focus에 전달 |

테스트 fixture 내 active preview 강제 펼침, 수동 접기/펼치기, 재표시된 Focus 카드를 확인했다. 브라우저 fixture는 임시 디렉터리에서 기존 esbuild와 캐시된 Playwright/Chromium을 사용했다. 시작 시 시스템 가용량은 948MiB였다. 브라우저 실행은 1,050MiB 이상 여유 확인 후 진행했고, 실행 중 최소 표본은 763MiB였다. 감시 기준 700MiB는 유지했다.

## E. 기능 보존

Flow 계산, 선택한 노드와의 관계 필터, source/target, mapping label, 관계 수, Focus/소스 이동 콜백과 MultiSelectionInspector 흐름은 그대로다. 기존 영속화 키, 기본값, 레이아웃 설정 및 다른 Inspector 헤더의 토글 계약도 유지했다. Flow를 펼치는 기존 자동 동작에서 달라진 부분은 명시적으로 접은 동일 미리보기가 열림 상태를 덮어쓰지 않는다는 점이다.

## F. PRI-01A 및 PRI-01B 회귀

- PRI-01A 참조 표현 SSR 12개 통과. 관계 카드와 Aggregate/MultiSelection 참조 표현은 변경 범위에 없다.
- PRI-01B Runtime Compare/Export fixture 14개 통과. 비교 컨트롤과 HTML/JSON Export 파일에는 변경이 없다.
- 기존 Inspector selection, Architecture metrics/view, Export snapshot 단위 테스트 23개 통과. `git diff --check` 통과.

## G. Phase E 하네스 인계

- `.panel--flow .panelToggleBtn`, `title="PARAM FLOW"`, 동적 accessible name, `aria-expanded`는 유지된다. 기존 선택자를 우선 재사용하고 토글 후 이름과 실제 body의 유무를 함께 확인한다.
- `.panelHeaderTitleText`와 chevron은 같은 버튼의 자식이다. 제목 wrapper의 sibling 구조나 chevron의 직접 부모를 가정하는 선택자는 조정한다.
- 버튼 영역이 제목 행 전체로 넓어졌다. 이전 chevron, 텍스트 및 빈 영역의 고정 좌표는 현 DOM의 bounding box로 재계산한다. 인접 action을 포함하면 action 영역은 따로 계산한다.
- 하네스가 기존 구조를 가정해 locator에 실패하는 경우와 실제 클릭이 상태를 바꾸지 않는 경우를 별도로 기록한다. R06-A와 Phase D의 당시 결과 및 기록은 보존했다. Phase E 실행은 없었다.

## H. 누적 미실행 검증

| 검증 공백 | 상태 |
|---|---|
| PRI-01A·B·C 실제 VS Code UI 및 extension host 상호작용 | NOT_RUN. C의 Chromium fixture는 별도 증거다. |
| 변경 전후 동일 입력 분석 결과 전체 비교 | NOT_RUN. A의 수정 전 W1과 정적 불변식 검증은 기존 보고서 참조. |
| 실제 DAP 수명주기 | NOT_RUN. `runtimeObservationLifecycle.test.ts`가 기존 경량 러너에서 VS Code API를 로드하지 못한 상태를 유지한다. |
| WebGL 및 React Flow의 실제 표현 | NOT_RUN |
| 전체 빌드 및 타입 검사 | NOT_RUN |
| Export E2E | NOT_RUN. HTML/JSON 단위 결과만 통과했다. |

## I. 잔여 위험

격리 fixture는 Chromium의 native 조작과 제품 컴포넌트의 CSS를 검증했다. VS Code webview의 호스트 단축키 충돌, 실제 테마별 포커스 대비 및 제품 그래프의 렌더러 연동은 통합 검증 대상이다. 실제 source navigation과 MultiSelection flow의 전체 클릭 경로는 기존 연결 코드 보존으로 확인했으며 실 UI에서는 실행하지 않았다.
