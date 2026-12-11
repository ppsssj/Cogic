# 14. Figure Evidence (논문 레이아웃·번호 미확정)
공통 메타데이터: Product v0.2.0 `ef26a8a`(재빌드 VSIX, 격리 프로필), Workspace `docs/demo-workspace` 복사본, Renderer WebGL(기본), 환경 Windows 11 · 1920×1032 · VS Code 로컬 · 다크 테마(동일 Figure 내 동일), 단일 실행. 원본 PNG 무가공(크롭 없음). 로컬 사용자명·절대 경로 노출 검사: PNG 육안 확인(Chat 패널 제거, 창 제목 `demo-workspace [Administrator]`만 노출) + 텍스트/JSON 치환.
| Fig | 후보 파일 | Root/Depth/Level | 기대 | 관찰 | Evidence | 한계 | 논문 용도 |
|---|---|---|---|---|---|---|---|
| F1 아키텍처 | `architecture/PAPER_ARCHITECTURE.mmd`, `figures/architecture/F1_EVIDENCE_MAP.md` | — | 구성요소·데이터 흐름 | 모듈 근거 연결(V/C/L) | E01, 02 문서 | 함수 본문 미검증 부분은 도식화 안 함 | 시스템 개요 |
| F2 다중 스케일 | `raw/f2-multiscale/{0-folder,1-file,2-symbol,3-detail}.png` + `*.geometry.json` | checkout.ts / 1 / 4레벨 | 레벨별 표현 변화 | 간선 17/24/42/42 | E12, E24, **E27** | Fit 화면이라 Symbol에서 글자 작음(확대 샷은 `f3-relation/0-zoomed.png`) | C1 |
| F3 관계 탐색 | `raw/f3-relation/1-priceCart-selected.png`(Inspector+인자 라벨), `2-relations.png`, `4-source-jump.png`(소스 선택 30–35행) | checkout.ts / 1 / Symbol | 선택·관계·인자 매핑·원본 | 모두 관찰 | E07, E19, **E28** | 패널 후보를 한 그림에 합칠 때 편집 필요, PARAM FLOW 미확장 | C2 |
| F4 Static/Runtime/Compare | `raw/f4-compare/1-static.png`, `3-observing.png`/`5-completed.png`(Runtime), `6-compare.png`, `8-callstack-vscode.png` | compareDemo.ts / 1 / Symbol, START checkoutCart END addVat | 동일 범위의 세 화면 | **실제 DAP 관측 기반**(Node 디버그) | E16, **E29, E30** | Runtime Only/Uncertain 간선 없음 | C3 |
| 보조 | `raw/multifocus/1-multifocus.png` 등 | — | Focus 2 nodes | 관찰 | **E31** | — | D2 |
| 실패 보존 | `f4-compare/nopause.png` | — | — | 첫 F5가 다른 launch 설정 실행(중단점 미적중) | — | 환경 설정 문제 | 논문 사용 안 함 |
## F5 기술 평가 소재 (새 실험 없음, 버전·환경 혼합 금지)
| 소재 | 값(원 출처 그대로) | 버전/환경 | 원시 위치 |
|---|---|---|---|
| E02 분석 캐시 | A: OFF 795.75 → SF-only 221.37 ms(−72.2%, CI 71.2–74.2); cold SF-only −20.3%(CI 9.4–27.0). 그룹 A P-orig는 일시적 시스템 간섭 있음, P-robust −70.3%·그룹 B와 구분 | pre-0.1.0 분석기, Cogic d9faa02 + Zod e6b6ab3 + 합성 | `docs/thesis-experiments/data/exp-02` (브랜치 `research/p14e-contract-freeze`) |
| E05 적응형 캐시 | active-edit 중앙값 hono 2823.7→1220.1 ms 등 4개 프로젝트, 대조 query +6.0% | **0.0.6**(v0.2.0 아님) | `docs/thesis-experiments/p11-real-world/data/` |
| E13 라우팅 성능 | 650노드 합성 rebuild p95 85.9–89.1 → 25.6–25.9 ms | v0.2.0 코드, 합성 | `docs/p18/p18c1/PERFORMANCE-COMPARISON.md` |
| E24–E26 | R04/R02/R01 결과 | v0.2.0 스크립트 | `evaluation/raw/r04,r02,r01/out` |
서로 다른 버전·환경(E02 vs E05 vs E13)은 하나의 그래프 축에 합치지 않고 별도 패널로 제시한다.
