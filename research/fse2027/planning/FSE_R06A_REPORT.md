# FSE-R06-A 보고서 — Live Demonstration Verification & Figure Evidence
판정: **READY WITH DEMONSTRATION GAPS** (Figure 원본 PNG와 라이브 근거는 확보; Runtime Only/Uncertain 간선·Hono 라이브·Export 라이브 미확보).
브랜치 `research/fse2027-r01`; 직전 결과 `22fcc49`. 제품 소스·main·태그 변경 없음(워크트리의 `node_modules`/`webview-ui/node_modules`는 기존 worktree의 junction이며 커밋 제외).
## 1. 실제 VS Code 제품에서 완료한 검증
v0.2.0 VSIX(재빌드, 소스는 태그 동일)를 격리 프로필에 설치해 실제 입력으로: Graph Generate, 4레벨 전환·왕복, 심볼 선택·Inspector·인자 매핑·소스 이동, Focus/Multi-Focus와 레벨 전환, Static 경로, Architecture Health 열림 (`12_LIVE_DEMONSTRATION_RESULTS.md`).
## 2. 실제 DAP에서 확인한 검증
실제 Node 디버그 세션(중단점+스텝, 4 샘플 모두 mapped)에서 Compare = 1 Static+Runtime / 2 Static Only / 0 Runtime Only. 실행·stop·스택·매핑·투영·화면 6층을 분리 기록.
## 3. R1/R2/R4와 연결되는 새 근거
R4: 라이브 간선 수 17/24/42/42가 투영 계산과 일치(E27). R2: Node 스택 대신 실제 DAP에서 Static+Runtime/Static Only 분류 재확인(E30); Runtime Only·Uncertain은 라이브 미재현. R1: demo T4형 관계·인자 매핑이 UI에서 재현(E28); Hono Depth 차이는 라이브 미검증.
## 4. 재사용한 기존 자료
R04/R02/R01 결과, `08_DEMONSTRATION_CANDIDATES`, 02/03 아키텍처 문서, P23 capture-tools(스크립트 구조 재사용; 경로 치환), P25 smoke(Export 근거는 새로 만들지 않음).
## 5. 확보한 Figure 목록 / 6. 용도
`figures/14_FIGURE_EVIDENCE.md`: F1(Mermaid+근거 지도, C 전체 개요), F2(4레벨 PNG, C1), F3(Inspector/인자/소스, C2), F4(Static·Runtime·Compare·Call Stack, C3), 보조(Multi-Focus), F5(수치 출처 표; 새 실험 없음).
## 7. 실패·미검증
- 첫 F5가 다른 launch 설정을 실행해 중단점 미적중(`nopause.png`, 환경 문제; 설정 순서 변경 후 재실행. 이 변경은 작업 복사본에만 적용).
- PARAM FLOW 패널 확장 실패(UNVERIFIED), Runtime Only/Uncertain 간선 라이브 미재현, Hono 라이브 미시도, Export 라이브 미수행, Architecture Health 스크린샷 폐기(내부 ID에 로컬 경로).
- UI 라벨 "Uncertain observations"는 unmapped-frame 관계 수(의미 불일치 소지).
- 단일 실행·`COGIC_E2E_OBSERVABILITY` 훅 사용·VSIX 해시가 P25 RC와 다름.
## 8. 실제 시연 가능 범위
Screencast 장면 1–6(`13_SCREENCAST_STORYBOARD.md`)은 실제 제품에서 수행 가능함을 확인. Runtime Only 장면은 불가(재현 안 됨).
## 9. 논문 사용 가능 주장
"탐색 흐름(구조→관계→경로→실제 디버거 관측 비교)이 하나의 TypeScript 예제에서 실제 제품으로 수행되었다"; "라이브 표시가 투영 모델 수와 일치"; "관측된 호출은 Static+Runtime, 샘플에 없는 정적 경로는 Static Only(관측 안 됨)로 구분 표시". 기여 판정은 C1/C2/C3 모두 PARTIALLY SUPPORTED 유지(독창성 판단 없음).
## 10. 사용 불가 주장
이해·생산성·시간·인지 부하 개선, Runtime Only/Uncertain의 실제 DAP 검증, 중간 실행 전부 관측, Hono 라이브, Export 라이브 검증, 정확도.
