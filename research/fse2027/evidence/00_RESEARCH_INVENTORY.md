# 00. 연구 자료 인벤토리

조사일 2026-12-11. 기준 제품: `v0.2.0` (`ef26a8a`, PR #115 병합). 기존 논문용 별도 브랜치(`fse*`, `paper*`)는 **없었다.** 신규 `research/fse2027-r01`만 만들었다.

## 1. 저장소·브랜치·worktree

| 위치 | 내용 | 비고 |
|---|---|---|
| `github/main`, tag `v0.0.6`, `v0.1.0`, `v0.2.0` | 제품 | v0.1.0→v0.2.0 커밋 326개 |
| `github/research/thesis-p1a … p1l`, `thesis-p2-exp02`, `thesis-p3-exp03`, `docs/thesis-p0-baseline-experimental-design` | 졸업논문 실험(EXP-01/02/03), Corpus A/B GT, scorer/runner | 마지막 커밋 2026-10-28~31 |
| `research/p4-p10-stable-cache`, `p11-real-world-validation`, `p12a-depth-performance-profiling`, `p13-tool-comparison` | P4–P13 | |
| `research/p14-accuracy-evaluation`, `p14c-accuracy-protocol`, `p14d-semantic-contract`, `p14e-contract-freeze` | P14 | worktree `<LOCAL>\p12e6-product` (d3fb414) |
| `research/p18a-edge-audit`, `p18c2a-layout-lab`, `p18c2a2-direct-layout`, `p18f2-structural-rendering` | P18 연구 | 제품 채택분은 v0.2.0 `docs/p18` |
| `proto/p16-webgl-renderer`, `rc/p17`, `verify/p17g*`, `feat/p17*`, `feat/p18*`, `feat/p19*`, `feat/p20-*`, `feat/p21a-*`, `feat/p22-*` | P16–P22 구현·검증 | 대부분 v0.2.0에 병합 |
| v0.2.0 내 `docs/p23`, `docs/p24`, `docs/p25`, `P23-A-audit-report.md` | P23–P25 QA·export·릴리스 | |
| 불채택 실험 커밋(`c951ccb`, `e7abe4e`, `56c317e`, `f2a60fc`, `f65ea4f`) | P9 렌더링 실험 | 공개 저장소에 없음(로컬만) |

## 2. 로컬 연구 자료 (저장소 밖)

| 경로 | 내용 | 확인 |
|---|---|---|
| `<LOCAL>\research-results` | P5–P10 원본 보고서(`FINAL_RESEARCH_REPORT.md`, `P6_PERFORMANCE_RESULTS.md`, `p5-data`, `p6-data`, `p10-final` …) | 존재 확인. 이번에 본문 대조는 하지 않음 |
| `<LOCAL>\p14-results` | P14-A/B 원시 run (`p14a-main-fdaecd4-20261123.zip` SHA256 `de229b6b…29b2b9`) | 존재 확인 |
| `<LOCAL>\data`, `p12*-*`, `p16-data`, `p18*-e2e*`, `p14e-data` 등 | 성능·E2E 원시 로그, AI 검토 원문(`p14e-data\ai-review-v1\evidence-raw`) | 존재 확인, 비공개. 개인 경로 포함 |
| `<LOCAL>\review-workbench` | 검토·표현 연구 workbench 로컬 저장소. R01.1에서 확인: HEAD `e1e8582` (2026-11-30), 브랜치 `main`/`master`, remote `origin` = private GitHub. `G1_HANDOFF.md`, `P14E_HANDOFF.md`, `private/`(비공개) | 존재 확인. 응답 데이터는 열지 않음 |
| Corpus B 원본 ZIP(193파일) SHA256 `836c7611…eb006` | P1-L 원시 예측 | P14-A가 대조함(기록) |

## 3. 외부 서비스

| 대상 | 상태 |
|---|---|
| GitHub private `ppsssj/cogic-review-workbench` | `gh repo view`로 확인: PRIVATE, 기본 브랜치 `main`, 마지막 push 2026-11-30 |
| Supabase `cogic-review-workbench` (ref 생략) | **접근 시도 → "Database is possibly not accessible"**. 우회하지 않았다. 원인(일시 중지/권한)은 **UNKNOWN**, 응답 존재 여부 **UNKNOWN**. 기록상 TEST 스키마 `wb_test`/`wb_ci`만 있고 `wb_real`은 없다 |
| https://cogic-review-workbench.vercel.app | 루트 URL이 HTTP 200 응답(R01.1에서 확인). 내용·관리자 화면·응답은 열지 않음. 배포 환경은 기록상 TEST |

## 4. 접근 불가·미확인

- 졸업논문 본문/중간보고서(2026-04): 저장소에서 확인하지 못했다. P0가 HISTORICAL로 분류했다.
- IRB 관련 문서: 저장소·`<LOCAL>` 문서 검색(`IRB`, 설문, consent)에서 사용자 평가용 IRB 서류를 찾지 못했다(상세 05). 전체 `<LOCAL>` 문자열 검색은 시간 초과로 일부만 수행했다.
- 선행연구 조사 문서: 별도 문서를 찾지 못했다(`docs/codegraph-product-notes.md`, `graph-to-code-mvp.md`는 제품 노트).
- P13 이후 v0.2.0에 대한 도구 비교 재측정: 없음.

## 5. 중복 집계 방지 메모

- P13 비교 결과는 `research/p13-tool-comparison` 한 곳이며 P14-B·P15 보고서가 요약으로 재인용한다. → E07 하나로 센다.
- P1-L Corpus B 수치는 P1-L, P14-A, P14-C에 반복된다. → E09 하나.
- EXP-02/03 수치는 thesis 브랜치와 `research/p14e-contract-freeze` 사본에 같이 있다(동일 파일). → E02/E03.
- P11 5개 프로젝트 수치는 P12-A/P13이 재인용한다. → E05.
