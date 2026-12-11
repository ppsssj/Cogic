# 06. Comparison Matrix (직접 실행 결과만; 순위·종합 점수 없음)

W2(Hono)는 전 도구 UNVERIFIED(미실행). 클린 프로필 반복 미실행.

| Tool | Task | Answer recovery | Information delivery | Exploration procedure | Evidence | Limitations |
|---|---|---|---|---|---|---|
| VS Code built-in | S2 관계 | COMPLETE(관계)/PARTIAL(인자매핑) | INTERACTIVE/MANUAL | Call Hierarchy 방향 토글, Signature Help 수동 대조 | screenshots/b-S2-*.png | 인자↔매개변수는 호출부 수동 대조; 토글 방향이 유지되어 오루트 시도 있었음 |
| VS Code built-in | S3 경로 | COMPLETE | INTERACTIVE | 송신 계층 수동 확장 2단계 | raw/b-S3.json | 분기 조건/미관측 분기 표시 없음 |
| VS Code built-in | S4 소스 이동 | COMPLETE | DIRECT | F12, Alt+Left | screenshots/b-S4-definition.png |  |
| VS Code built-in | S5 런타임 | COMPLETE(관측 프레임) | DIRECT | 중단점+호출 스택 2회 정지 | screenshots/b-S5-*.png | 정적 그래프와 연결 없음 |
| Cogic | S1 구조 | COMPLETE | INTERACTIVE | Depth/레벨 전환(symbol→file) | screenshots/c-S1-*.png | 기본 화면에서 메서드는 클래스에 접힘 |
| Cogic | S2 관계/인자 | COMPLETE | DIRECT(선택 후) | 노드 선택→Inspector Relations/Parameter mapping 9건 | raw/c-S2-relations.inspector.txt | 관계 행 15개 목록은 길어 스크롤 필요 |
| Cogic | S3 경로 | COMPLETE | INTERACTIVE | START/END 지정→대표 경로 2개 | raw/ (s3 패널 텍스트) | Pick Start/End 단계 필요 |
| Cogic | S4 소스 이동 | COMPLETE | INTERACTIVE | 관계 행 클릭→소스 아이콘 클릭 | screenshots/c-S4-source-jump.png | 행 클릭만으로는 편집기 미이동 |
| Cogic | S5 런타임 | PARTIAL | INTERACTIVE | Runtime/Compare 동일 조건 | screenshots/c-S5-compare.png; raw/c-S5-compare.panel.txt | Uncertain 4건 해석 필요; 샘플링 한계 |
| Trace Function Flow | S1 구조 | NOT_APPLICABLE(문서) | NOT_OBSERVED | - |  | 함수 단위 도구 |
| Trace Function Flow | S2 관계 | NOT_RECOVERED(priceCart, 1회) | NOT_OBSERVED | quick-pick은 checkout()만 제시→No outgoing calls | screenshots/t-S2-trace-checkout.png | 클래스 private 메서드 지원 여부 미확인(미지원 단정 안 함); 인자 매핑 없음 |
| Trace Function Flow | S3 경로 | COMPLETE | DIRECT | checkoutCart 추적 | screenshots/t-S3-trace-checkoutCart-clean.png; raw/t-S3-webview-clean.txt | 클린 상태 재실행 일치 |
| Trace Function Flow | S4 소스 이동 | COMPLETE | INTERACTIVE | 노드 클릭→패널(호출 지점 스니펫)→Open in Editor | screenshots/t-S4-after-node-click.png | 호출 지점 스니펫은 강점 |
| Trace Function Flow | S5 런타임 | NOT_APPLICABLE(문서) | NOT_OBSERVED | - |  |  |
| CoGraph | S1 구조 | COMPLETE | DIRECT | Visualize Project | screenshots/g-S1-maximized.png | 노드 이름 잘림 |
| CoGraph | S2 관계 | PARTIAL | INTERACTIVE | 필터→팝업 called by/calls 목록 | raw/g-S2-priceCart.txt; screenshots/g-S2-priceCart-popup.png | 인자 매핑 없음; 호출 7(중복 포함, 원인 미확인); 파일 외 호출 기본 숨김 |
| CoGraph | S3 경로 | UNVERIFIED | NOT_OBSERVED | 미실행 |  |  |
| CoGraph | S4 소스 이동 | COMPLETE | INTERACTIVE | Open function/Open file | screenshots/g-S4-open-function.png |  |
| CoGraph | S5 런타임 | NOT_APPLICABLE(문서) | NOT_OBSERVED | - |  |  |
| Context Graph | S1–S6 | ENVIRONMENT_BLOCKED | NOT_OBSERVED | UI 활성화, 그래프 생성 시 win32-x64 워커 없음 | raw: 오류 문구 §04 | 플랫폼 제약, 결함 단정 아님 |
| CodeMap Visualizer | S1 구조 | COMPLETE | INTERACTIVE | File/Workspace call graph(32노드·18엣지) | screenshots/m-S1-*.png | 노드 작음; 0% typed 표시 |
| CodeMap Visualizer | S2–S4 | UNVERIFIED | NOT_OBSERVED | 미실행 |  |  |
| CodeMap Visualizer | S5 | NOT_APPLICABLE(규칙: Copilot 서술 미사용) | NOT_OBSERVED | - |  |  |

## 논문용 축약표 (W1, 단일 실행; 직접 실행 vs 문서 기반 구분)
| Tool | Structural context | Relation exploration | Call paths | Source navigation | Runtime evidence | Exploration continuity |
|---|---|---|---|---|---|---|
| VS Code built-in | 파일 내(수동) | 계층 탐색(인자 수동) | 수동 확장 | 직접 | 호출 스택(정적 연결 없음) | 뷰 전환 수동 |
| Cogic | 다중 레벨 | 인스펙터(인자 매핑) | START/END 경로 | 간접(아이콘) | Compare(샘플링) | 단일 웹뷰 내 전환 |
| Trace Function Flow | N/A(문서) | 함수 단위(priceCart 미회수) | 직접 표시 | 패널+호출지점 | N/A(문서) | 그래프↔편집기 |
| CoGraph | 폴더/파일 지도 | 팝업 목록(인자 없음) | 미실행 | 팝업 버튼 | N/A(문서) | 단일 뷰 |
| Context Graph | BLOCKED | BLOCKED | BLOCKED | BLOCKED | BLOCKED | BLOCKED |
| CodeMap Visualizer | 파일/워크스페이스 그래프 | 미실행 | 미실행 | 미실행 | N/A(규칙) | 미실행 |
